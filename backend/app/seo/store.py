"""
Train data behind the route pages, kept cheap for the upstream data source.

Three layers, newest first:
  1. Direct trains fetched by this server: one upstream call per route, at most once a day,
     and only when a page is actually opened. A daily cap and a small concurrency limit stop
     a search-engine crawl from turning into a flood of calls.
  2. The latest real search a visitor ran for that pair on Safarnama (reused for free).
  3. A snapshot saved in the repository (data/route_snapshots.json.gz), so every page has
     content even right after a restart, when nothing has been fetched yet.

Nothing here invents numbers: every time, fare and seat status shown on a page comes from one
of these layers, with the date it was checked.
"""

import asyncio
import gzip
import json
import logging
import os
import re
import time
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

from .catalog import ALL_PAIRS, CITIES, CITY_BY_CODE

logger = logging.getLogger("IrctcAgent.SEO")

IST = timezone(timedelta(hours=5, minutes=30))
SNAPSHOT_PATH = os.path.join(os.path.dirname(__file__), "data", "route_snapshots.json.gz")

LIVE_TTL_SECONDS = 24 * 3600          # refresh a route's direct trains at most once a day
DAILY_FETCH_CAP = 400                 # upstream calls per day for all route pages together
FIRST_FETCH_TIMEOUT = 6.0             # how long a page waits when it has no direct-train list at all
CLASS_ORDER = ["1A", "2A", "3A", "3E", "CC", "EC", "SL", "2S", "EA", "EV", "VS"]
CLASS_NAMES = {
    "1A": "First AC", "2A": "AC 2 Tier", "3A": "AC 3 Tier", "3E": "AC 3 Economy",
    "CC": "AC Chair Car", "EC": "Executive Chair Car", "SL": "Sleeper", "2S": "Second Sitting",
    "EA": "Executive Anubhuti", "EV": "Vistadome AC", "VS": "Vistadome Non-AC",
}


def classify_status(raw: str) -> str:
    """Same rules as the main search: 'avail', 'rac', 'wl', 'regret' or 'unknown'."""
    s = (raw or "").upper().strip()
    if not s:
        return "unknown"
    if re.search(r"(GN|PQ|RL|CK|TQ|RS|DQ)?WL\s*-?\d", s):
        return "wl"
    if "REGRET" in s or "NOT AVAILABLE" in s:
        return "regret"
    if "RAC" in s:
        return "rac"
    if re.match(r"^AVAILABLE[-\s]?\d*$", s) or s.startswith("CURR_AVBL"):
        return "avail"
    return "unknown"


def parse_duration_minutes(raw: Any) -> int:
    s = str(raw or "").strip().lower()
    m = re.match(r"^(\d+):(\d{2})$", s)
    if m:
        return int(m.group(1)) * 60 + int(m.group(2))
    m = re.match(r"^(?:(\d+)\s*h)?\s*(?:(\d+)\s*m)?$", s)
    if m and (m.group(1) or m.group(2)):
        return int(m.group(1) or 0) * 60 + int(m.group(2) or 0)
    return 0


def _hhmm_to_min(t: str) -> Optional[int]:
    m = re.match(r"^(\d{1,2}):(\d{2})", str(t or ""))
    if not m:
        return None
    return int(m.group(1)) * 60 + int(m.group(2))


def _days_between(d1: str, d2: str) -> int:
    try:
        return (datetime.strptime(d2, "%Y-%m-%d") - datetime.strptime(d1, "%Y-%m-%d")).days
    except Exception:
        return 0


# ---------------------------------------------------------------------------
# Turning upstream data into a compact snapshot
# ---------------------------------------------------------------------------

def _classes_from(seats: Dict[str, str], fares: Dict[str, int]) -> Dict[str, Dict[str, Any]]:
    out: Dict[str, Dict[str, Any]] = {}
    for cls in set(seats or {}) | set(fares or {}):
        raw = (seats or {}).get(cls) or ""
        fare = int((fares or {}).get(cls) or 0)
        out[cls] = {"status": raw, "kind": classify_status(raw), "fare": fare}
    return out


def snapshot_from_search(payload: Dict[str, Any]) -> Dict[str, Any]:
    """Compacts an /api/search result (directs it found + connections)."""
    directs: List[Dict[str, Any]] = []
    connections: List[Dict[str, Any]] = []
    for r in payload.get("routes") or []:
        legs = r.get("legs") or []
        if r.get("type") == "DIRECT" and len(legs) == 1:
            l = legs[0]
            directs.append({
                "no": l.get("train_no"), "name": l.get("train_name"),
                "from": l.get("from"), "to": l.get("to"),
                "dep": l.get("dep_time_only"), "arr": l.get("arr_time_only"),
                "days": _days_between(l.get("dep_date") or "", l.get("arr_date") or ""),
                "mins": int(r.get("total_duration_minutes") or 0),
                "classes": _classes_from(l.get("seats") or {}, l.get("fares") or {}),
            })
        elif len(legs) >= 2:
            connections.append({
                "hubs": [l.get("to") for l in legs[:-1]],
                "same_station": not r.get("inter_station_transfer"),
                "mins": int(r.get("total_duration_minutes") or 0),
                "layover": int(r.get("layover_minutes") or 0),
                "confidence": r.get("booking_confidence") or "",
                "fare": int(r.get("best_fare") or 0),
                "fare_class": r.get("best_fare_class") or "",
                "legs": [{
                    "no": l.get("train_no"), "name": l.get("train_name"),
                    "from": l.get("from"), "to": l.get("to"),
                    "dep": l.get("dep_time_only"), "arr": l.get("arr_time_only"),
                    "dep_date": l.get("dep_date"), "arr_date": l.get("arr_date"),
                    "classes": _classes_from(l.get("seats") or {}, l.get("fares") or {}),
                } for l in legs],
            })
    # Hubs across every connection found, so the page can say where people change.
    hub_counts: Dict[str, int] = {}
    for c in connections:
        for h in c["hubs"]:
            if h:
                hub_counts[h] = hub_counts.get(h, 0) + 1
    # Keep the connections that are most useful to read: confirmed first, then quicker.
    rank = {"CONFIRMED": 0, "RAC": 1, "WAITLIST": 2}
    connections.sort(key=lambda c: (rank.get(c["confidence"], 3), c["mins"] or 99999))
    return {
        "checked_at": payload.get("_checked_at") or payload.get("fetched_at") or datetime.now(timezone.utc).isoformat(),
        "journey_date": payload.get("date") or "",
        "directs": directs,
        "connections": _varied(connections, 10),
        "connections_total": len(connections),
        "connections_confirmed": sum(1 for c in connections if c["confidence"] == "CONFIRMED"),
        "hub_counts": hub_counts,
    }


def _varied(connections: List[Dict[str, Any]], limit: int) -> List[Dict[str, Any]]:
    """Best option through each different junction first, then the next best ones."""
    out, seen = [], set()
    for c in connections:
        k = tuple(c["hubs"])
        if k not in seen:
            seen.add(k)
            out.append(c)
    for c in connections:
        if len(out) >= limit:
            break
        if c not in out:
            out.append(c)
    rank = {"CONFIRMED": 0, "RAC": 1, "WAITLIST": 2}
    out = out[:limit]
    out.sort(key=lambda c: (rank.get(c["confidence"], 3), c["mins"] or 99999))
    return out


def directs_from_live(trains: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Compacts AsyncTrainClient.fetch_trains output (every direct train for one date)."""
    out = []
    for t in trains or []:
        mins = parse_duration_minutes(t.get("duration"))
        dep = str(t.get("departure_time") or "")[:5]
        dep_min = _hhmm_to_min(dep)
        days = (dep_min + mins) // 1440 if (dep_min is not None and mins) else 0
        avail = t.get("availability") or {}
        seats = {c: (v or {}).get("raw_status") or "" for c, v in avail.items()}
        out.append({
            "no": str(t.get("train_number") or ""), "name": str(t.get("train_name") or ""),
            "from": t.get("from_station"), "to": t.get("to_station"),
            "dep": dep, "arr": str(t.get("arrival_time") or "")[:5],
            "days": int(days), "mins": mins,
            "classes": _classes_from(seats, t.get("fares_by_class") or {}),
        })
    return out


# ---------------------------------------------------------------------------
# The store
# ---------------------------------------------------------------------------

class RouteStore:
    def __init__(self) -> None:
        self.snapshots: Dict[str, Dict[str, Any]] = {}
        self._live: Dict[Tuple[str, str], Dict[str, Any]] = {}
        self._from_users: Dict[Tuple[str, str], Dict[str, Any]] = {}
        self._client = None
        self._sem = asyncio.Semaphore(2)
        self._inflight: Dict[Tuple[str, str], asyncio.Task] = {}
        self._budget_day = ""
        self._budget_used = 0
        self._load_snapshots()

    def set_client(self, client: Any) -> None:
        self._client = client

    def _load_snapshots(self) -> None:
        try:
            with gzip.open(SNAPSHOT_PATH, "rt", encoding="utf-8") as f:
                self.snapshots = json.load(f)
        except FileNotFoundError:
            self.snapshots = {}
        except Exception as e:
            logger.warning(f"Could not read route snapshots: {e}")
            self.snapshots = {}

    # Which pairs get a page -------------------------------------------------
    def published_pairs(self) -> List[Tuple[str, str]]:
        out = []
        for a, b in ALL_PAIRS:
            snap = self.snapshots.get(f"{a}--{b}")
            if snap and (snap.get("directs") or snap.get("connections")):
                out.append((a, b))
        return out

    def is_published(self, a: str, b: str) -> bool:
        snap = self.snapshots.get(f"{a}--{b}")
        return bool(snap and (snap.get("directs") or snap.get("connections")))

    # Free data from real searches ----------------------------------------------
    def record_search(self, src: str, dst: str, payload: Dict[str, Any]) -> None:
        a, b = CITY_BY_CODE.get(src), CITY_BY_CODE.get(dst)
        if not a or not b or not self.is_published(a.slug, b.slug):
            return
        if (payload.get("quota") or "GN").upper() != "GN":
            return
        try:
            snap = snapshot_from_search(payload)
            if snap["directs"] or snap["connections"]:
                self._from_users[(a.slug, b.slug)] = snap
        except Exception as e:
            logger.debug(f"Could not reuse search for route page: {e}")

    # Budgeted upstream fetch -------------------------------------------------
    def _take_budget(self) -> bool:
        today = datetime.now(IST).strftime("%Y-%m-%d")
        if today != self._budget_day:
            self._budget_day, self._budget_used = today, 0
        if self._budget_used >= DAILY_FETCH_CAP:
            return False
        self._budget_used += 1
        return True

    async def _fetch_live(self, a: str, b: str) -> None:
        if self._client is None:
            return
        src, dst = CITIES[a].code, CITIES[b].code
        doj = (datetime.now(IST) + timedelta(days=7)).strftime("%d-%m-%Y")
        async with self._sem:
            if not self._take_budget():
                return
            try:
                trains = await self._client.fetch_trains(src, dst, doj, "GN")
            except Exception as e:
                logger.info(f"Route page fetch failed {src}-{dst}: {e}")
                return
        if trains:
            self._live[(a, b)] = {
                "ts": time.time(),
                "checked_at": datetime.now(timezone.utc).isoformat(),
                "journey_date": doj,
                "directs": directs_from_live(trains),
            }

    def _start_fetch(self, a: str, b: str) -> asyncio.Task:
        key = (a, b)
        task = self._inflight.get(key)
        if task is None or task.done():
            task = asyncio.create_task(self._fetch_live(a, b))
            self._inflight[key] = task
            task.add_done_callback(lambda _t, k=key: self._inflight.pop(k, None))
        return task

    async def get_route(self, a: str, b: str) -> Dict[str, Any]:
        """Data for one route page. Waits for the upstream only when there is no full
        direct-train list at all; otherwise answers at once and refreshes in the background."""
        live = self._live.get((a, b))
        if live is None or time.time() - live["ts"] > LIVE_TTL_SECONDS:
            task = self._start_fetch(a, b)
            if live is None:
                try:
                    await asyncio.wait_for(asyncio.shield(task), timeout=FIRST_FETCH_TIMEOUT)
                except Exception:
                    pass
                live = self._live.get((a, b))

        base = self._from_users.get((a, b)) or self.snapshots.get(f"{a}--{b}") or {}
        result = {
            "connections": base.get("connections") or [],
            "connections_total": base.get("connections_total") or 0,
            "connections_confirmed": base.get("connections_confirmed") or 0,
            "hub_counts": base.get("hub_counts") or {},
            "conn_checked_at": base.get("checked_at"),
            "conn_journey_date": base.get("journey_date"),
        }
        if live:
            result.update(directs=live["directs"], directs_complete=True,
                          checked_at=live["checked_at"], journey_date=live["journey_date"])
        else:
            result.update(directs=base.get("directs") or [], directs_complete=False,
                          checked_at=base.get("checked_at"), journey_date=base.get("journey_date"))
        return result

    def snapshot(self, a: str, b: str) -> Dict[str, Any]:
        """Saved data only (no upstream call), for index and city pages."""
        live = self._live.get((a, b))
        base = self._from_users.get((a, b)) or self.snapshots.get(f"{a}--{b}") or {}
        return {
            "directs": (live or {}).get("directs") or base.get("directs") or [],
            "directs_complete": bool(live),
            "connections": base.get("connections") or [],
            "hub_counts": base.get("hub_counts") or {},
        }


route_store = RouteStore()
