"""
AI inside the normal train search (this is not the chat assistant).

The language model does two jobs, and only these two:
  1. It names more stations where a change of train could work. The rules in corridor.py look at
     big junctions near the straight line; the model knows which lines trains really use.
  2. It chooses up to three journeys out of the ones found, weighing price, time and comfort.

It never supplies facts. Every station it names is checked against the station list, every train,
seat, fare and time comes from the live search, and a reason shown for a pick is one this file
worked out from that data. A made-up station or journey is dropped.

Off unless SEARCH_AI_KEY is set. When the model is slow, over its limit or wrong, the normal
results are not touched.
"""

import asyncio
import datetime
import json
import logging
import os
import re
import time
from typing import Any, Awaitable, Callable, Dict, List, Optional, Tuple

import aiohttp

try:
    from app.cache import TTLCache
    from app.client import seat_kind
    from app.corridor import FEEDER_HUBS, RAIL_HUBS, CorridorHub, select_change_stations
    from app.engine import PublicSearchEngine
    from app.scorer import ItineraryScorer
    from app.stations import STATIONS_BY_CODE, get_cluster_station_codes, haversine_distance
    from app.timeutil import now_ist
except ImportError:
    from backend.app.cache import TTLCache
    from backend.app.client import seat_kind
    from backend.app.corridor import FEEDER_HUBS, RAIL_HUBS, CorridorHub, select_change_stations
    from backend.app.engine import PublicSearchEngine
    from backend.app.scorer import ItineraryScorer
    from backend.app.stations import STATIONS_BY_CODE, get_cluster_station_codes, haversine_distance
    from backend.app.timeutil import now_ist

logger = logging.getLogger("IrctcAgent.AiFinder")

MAX_STATIONS = 6       # stations taken from the model for one trip; each costs several live lookups
MAX_DETOUR = 1.9       # further round than the normal search goes, but not absurd
MIN_KM = 25
MAX_NEW = 100          # extra journeys sent to the page; the answer says when there were more
MAX_CHOICES = 30       # journeys shown to the model to choose from
MAX_PICKS = 3
ANSWER_SECONDS = 12    # longest wait for one answer from the model
PER_MINUTE, PER_DAY = 10, 100  # calls to each model: Groq's free plan (console.groq.com/docs/rate-limits)
DAY = 86400

Ask = Callable[[str, str, Dict[str, Any]], Awaitable[Dict[str, Any]]]


class AiUnavailable(Exception):
    """The model gave no usable answer. The normal results stand on their own."""


class Model:
    """Chat models behind any OpenAI-style address (Groq unless told otherwise). Each model has
    its own free allowance, so when one is used up the next one is asked."""

    def __init__(self) -> None:
        self.key = os.getenv("SEARCH_AI_KEY", "").strip()
        self.url = os.getenv("SEARCH_AI_URL", "https://api.groq.com/openai/v1").rstrip("/")
        names = os.getenv("SEARCH_AI_MODELS", "openai/gpt-oss-120b,openai/gpt-oss-20b")
        self.names = [n.strip() for n in names.split(",") if n.strip()]
        self._calls: Dict[str, List[float]] = {n: [] for n in self.names}
        self._rest_until: Dict[str, float] = {}

    def _free(self, name: str) -> bool:
        now = time.time()
        calls = self._calls[name] = [t for t in self._calls[name] if now - t < DAY]
        return now >= self._rest_until.get(name, 0) and len(calls) < PER_DAY and sum(now - t < 60 for t in calls) < PER_MINUTE

    async def ask(self, system: str, user: str, schema: Dict[str, Any]) -> Dict[str, Any]:
        """The model's answer as a JSON object. Raises AiUnavailable."""
        try:
            return await asyncio.wait_for(self._ask_each(system, user, schema), ANSWER_SECONDS)
        except (aiohttp.ClientError, asyncio.TimeoutError, KeyError, IndexError, TypeError, ValueError) as e:
            raise AiUnavailable(f"{type(e).__name__}: {e}") from e

    async def _ask_each(self, system: str, user: str, schema: Dict[str, Any]) -> Dict[str, Any]:
        for name in self.names:
            if not self._free(name):
                continue
            self._calls[name].append(time.time())
            body = {
                "model": name,
                "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
                "temperature": 0.2,
                "max_completion_tokens": 2000,
                "response_format": {"type": "json_schema", "json_schema": {"name": "answer", "strict": True, "schema": schema}},
            }
            if "gpt-oss" in name:
                body["reasoning_effort"] = "low"
            async with aiohttp.ClientSession(trust_env=True) as http:
                async with http.post(f"{self.url}/chat/completions", json=body, headers={"Authorization": f"Bearer {self.key}"}) as r:
                    if r.status == 429:
                        wait = r.headers.get("retry-after", "")
                        self._rest_until[name] = time.time() + (float(wait) if re.fullmatch(r"\d+(\.\d+)?", wait) else 60)
                        continue
                    if r.status != 200:
                        raise AiUnavailable(f"HTTP {r.status}: {(await r.text())[:200]}")
                    answer = json.loads((await r.json())["choices"][0]["message"]["content"])
            if not isinstance(answer, dict):
                raise AiUnavailable("not a JSON object")
            return answer
        raise AiUnavailable("every model is over its limit")


def _object(**fields: Any) -> Dict[str, Any]:
    return {"type": "object", "properties": fields, "required": list(fields), "additionalProperties": False}


STATIONS_SCHEMA = _object(stations={"type": "array", "items": {"type": "string"}})
PICKS_SCHEMA = _object(picks={"type": "array", "items": _object(
    id={"type": "integer"}, reasons={"type": "array", "items": {"type": "string"}})})

STATIONS_PROMPT = f"""You know the Indian Railways network: which lines long-distance trains use, and where they stop.
A traveller needs a journey with one change of train. Junctions already checked are listed. Name up to {MAX_STATIONS} OTHER stations, best first, where:
- trains from the start really stop, and trains to the destination really stop, on lines that trains use (not just near the straight line on a map);
- the two sets of trains are different or more frequent than at the junctions already checked, so new journeys can appear.
Prefer stations where many trains halt. Use official station codes. The listed options are only ideas: you may name other stations.
Answer with JSON: {{"stations": ["CODE", ...]}}"""

PICKS_PROMPT = f"""You help a train traveller in India choose. Each line is one real journey with facts worked out from live data.
Choose up to {MAX_PICKS} journeys that a sensible friend would recommend, best first. Weigh total time, fare, number of changes, waiting time, hours of travel and the "watch out" notes TOGETHER:
a small saving is not worth many extra hours, and a slightly longer journey can be worth it if it is much cheaper or has no change.
Make the choices different from each other, so each suits another kind of traveller. If only one or two are good, choose fewer.
For each, give the journey number as "id" and the one to three facts from ITS OWN line that matter most, copied exactly as "reasons" (the words in capitals).
Answer with JSON: {{"picks": [{{"id": 1, "reasons": ["DIRECT"]}}]}}"""


# ---------- stations ----------

def _name(code: str) -> str:
    s = STATIONS_BY_CODE.get(code)
    return f"{s.name.title()} ({code})" if s else code


def _change_at(code: str, src: str, dst: str) -> Optional[CorridorHub]:
    """The station as a place to change, or None when it can't be one for this trip."""
    s, o, d = (STATIONS_BY_CODE.get(c) for c in (code, src, dst))
    if not s or not o or not d or not all(x.lat and x.lon for x in (s, o, d)):
        return None
    if code in get_cluster_station_codes(src) or code in get_cluster_station_codes(dst):
        return None
    direct = max(haversine_distance(o.lat, o.lon, d.lat, d.lon), 1.0)
    a, b = haversine_distance(o.lat, o.lon, s.lat, s.lon), haversine_distance(s.lat, s.lon, d.lat, d.lon)
    ratio = (a + b) / direct
    if min(a, b) < MIN_KM or ratio > MAX_DETOUR:
        return None
    return CorridorHub(s.code, s.name, s.city, s.state, round(ratio, 3), round(a + b, 1), "SECONDARY", ratio > 1.3)


# ---------- facts about journeys ----------

def _seats(leg: Dict[str, Any], cls: Optional[str]) -> Tuple[int, int]:
    """(0 confirmed, 1 RAC, 2 waitlist, 3 none; confirmed seats left in the class that gives the price)."""
    seats = {c: x for c, x in (leg.get("seats") or {}).items() if not cls or c == cls}
    kinds = {c: seat_kind(x) for c, x in seats.items()}
    level = min((("available", "rac", "waitlist").index(k) for k in kinds.values() if k in ("available", "rac", "waitlist")), default=3)
    if level:
        return level, 0
    fares = leg.get("fares") or {}
    priced = min((c for c in kinds if kinds[c] == "available"), key=lambda c: fares.get(c) or 10 ** 6)
    left = re.search(r"(\d+)\s*$", seats[priced])
    return 0, int(left.group(1)) if left else 0


def _fare(route: Dict[str, Any], cls: Optional[str]) -> int:
    if not cls:
        return route.get("best_fare") or 0
    fares = [(l.get("fares") or {}).get(cls, 0) for l in route["legs"]]
    return sum(fares) if all(fares) else 0


def _span(minutes: int) -> str:
    h, m = divmod(int(minutes), 60)
    return f"{h}h {m:02d}m" if h and m else f"{h}h" if h else f"{m}m"


def _cautions(route: Dict[str, Any], level: int, left: int) -> List[str]:
    """What the traveller should know before choosing this journey. Always shown with a pick."""
    out = []
    legs, wait = route["legs"], route.get("layover_minutes") or 0
    if len(legs) > 1 and route["type"] != "SAME_TRAIN_SPLIT":
        town = STATIONS_BY_CODE.get(legs[0]["to"])
        place = re.sub(r"\s+(junction|jn)\.?$", "", town.name, flags=re.I).title() if town else legs[0]["to"]
        arrives = datetime.datetime.strptime(f"{legs[0]['arr_date']} {legs[0]['arr_time_only']}", "%Y-%m-%d %H:%M")
        night = any((arrives + datetime.timedelta(minutes=m)).hour < 5 for m in range(0, wait + 1, 30))
        if route.get("inter_station_transfer"):
            out.append(f"Change from {legs[0]['to']} to {legs[1]['from']} station, {_span(wait)} between trains")
        elif wait < 90:
            out.append(f"Only {_span(wait)} to change at {place}")
        elif wait >= 180 and night:
            out.append(f"{_span(wait)} wait at {place} during the night")
        elif wait > 300:
            out.append(f"{_span(wait)} wait at {place}")
    if level == 0 and 0 < left <= 5:
        out.append(f"Only {left} {'seat' if left == 1 else 'seats'} left at this fare")
    return out


def facts(routes: List[Dict[str, Any]], cls: Optional[str], now: datetime.datetime) -> List[Dict[str, Any]]:
    """Journeys worth choosing from, each with what is true about it. Only the surest kind of seat
    on offer counts: with confirmed journeys around, nobody is pointed to a waitlist."""
    rows = []
    for r in routes:
        legs = r.get("legs") or []
        minutes = r.get("total_duration_minutes") or 0
        if not legs or minutes <= 0:
            continue
        first, last = legs[0], legs[-1]
        leaves = datetime.datetime.strptime(f"{first['dep_date']} {first['dep_time_only']}", "%Y-%m-%d %H:%M")
        if leaves <= now:
            continue
        seats = [_seats(l, cls) for l in legs]
        rows.append({
            "route": r, "level": max(s[0] for s in seats), "left": min(s[1] for s in seats), "fare": _fare(r, cls),
            "minutes": minutes, "leaves": leaves.hour, "arrives": int(last["arr_time_only"][:2]),
            "nights": (datetime.date.fromisoformat(last["arr_date"]) - leaves.date()).days,
        })
    level = min((x["level"] for x in rows), default=3)
    rows = [x for x in rows if x["level"] == level] if level < 3 else []
    if not rows:
        return []

    seat = ("confirmed seats", "RAC seats", "waitlisted seats")[level]
    quickest = min(rows, key=lambda x: (x["minutes"], x["fare"] or 10 ** 6))
    cheapest = min((x["fare"] for x in rows if x["fare"]), default=0)
    for x in rows:
        r, why = x["route"], {}
        kind, wait = r["type"], r.get("layover_minutes") or 0
        if x["fare"] and x["fare"] == cheapest:
            why["LOWEST_FARE"] = f"Lowest fare with {seat}"
        elif x["fare"] and quickest["fare"] - x["fare"] >= 50:
            why["CHEAPER"] = f"₹{quickest['fare'] - x['fare']:,} cheaper than the quickest" + (
                f", {_span(x['minutes'] - quickest['minutes'])} longer" if x["minutes"] > quickest["minutes"] else "")
        if x["minutes"] == quickest["minutes"]:
            why["QUICKEST"] = f"Quickest with {seat}"
        if kind in ("DIRECT", "POINT_BEYOND"):
            why["DIRECT"] = "No change of train"
        elif kind == "SAME_TRAIN_SPLIT":
            why["SAME_TRAIN"] = "One train on two tickets"
        elif 120 <= wait <= 300 and not r.get("inter_station_transfer"):
            why["EASY_CHANGE"] = f"{_span(wait)} to change, at the same station"
        if x["leaves"] >= 18 and x["nights"] == 1 and 5 <= x["arrives"] <= 11:
            why["OVERNIGHT"] = "Travels overnight, arrives in the morning"
        elif 6 <= x["leaves"] <= 21 and 6 <= x["arrives"] <= 21 and x["nights"] == 0:
            why["DAYTIME"] = "Travels by day"
        if level == 0 and x["left"] >= 20:
            why["MANY_SEATS"] = f"{x['left']} or more seats left at this fare"
        x["why"] = why
        x["cautions"] = _cautions(r, level, x["left"])
    return rows


def _choices(rows: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """A short list that still holds the best of every kind."""
    orders = [
        sorted(rows, key=lambda x: -(x["route"].get("score") or 0)),
        sorted(rows, key=lambda x: x["minutes"]),
        sorted((x for x in rows if x["fare"]), key=lambda x: (x["fare"], x["minutes"])),
        sorted((x for x in rows if "DIRECT" in x["why"]), key=lambda x: x["minutes"]),
    ]
    out: Dict[str, Dict[str, Any]] = {}
    for i in range(len(rows)):
        for order in orders:
            if i < len(order) and len(out) < MAX_CHOICES:
                out.setdefault(order[i]["route"]["id"], order[i])
    return list(out.values())


def _line(n: int, x: Dict[str, Any]) -> str:
    r = x["route"]
    first, last = r["legs"][0], r["legs"][-1]
    how = {"DIRECT": "direct", "POINT_BEYOND": "direct", "SAME_TRAIN_SPLIT": "one train, two tickets"}.get(
        r["type"], f"change at {r['legs'][0]['to']}, wait {_span(r.get('layover_minutes') or 0)}")
    return (f"{n}. {how}; leaves {first['dep_date']} {first['dep_time_only']}, arrives {last['arr_date']} {last['arr_time_only']}; "
            f"total {_span(x['minutes'])}; {'Rs ' + str(x['fare']) if x['fare'] else 'fare unknown'}; watch out: {'; '.join(x['cautions']) or 'nothing'}; "
            f"facts: {', '.join(x['why']) or 'none'}")


def _trains(route: Dict[str, Any]) -> Tuple:
    return tuple((l["train_no"], l["dep_date"]) for l in route["legs"])


def new_journeys(found: List[Dict[str, Any]], known: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Journeys the normal search doesn't have: other trains, or the same trains changing at a
    station where the seats are surer or cheaper."""
    rank = {"CONFIRMED": 0, "RAC": 1, "WAITLIST": 2}

    def worth(r: Dict[str, Any]) -> Tuple[int, int]:
        return rank.get(r["booking_confidence"], 3), r["best_fare"] or 10 ** 6

    best: Dict[Tuple, Tuple[int, int]] = {}
    for r in known:
        k = _trains(r)
        best[k] = min(best.get(k, (9, 0)), worth(r))
    out = []
    for r in sorted(found, key=worth):
        k = _trains(r)
        if worth(r)[0] < 3 and worth(r) < best.get(k, (9, 0)):
            best[k] = worth(r)
            out.append(r)
    return out


class AiFinder:
    def __init__(self, engine: PublicSearchEngine, model: Optional[Model] = None, ask: Optional[Ask] = None):
        self.engine = engine
        self.model = model or Model()
        self._ask: Ask = ask or self.model.ask
        self._on = bool(ask or self.model.key)
        # Which stations suit a trip doesn't depend on the date, so one answer lasts a week.
        self._stations = TTLCache(default_ttl_seconds=7 * DAY, max_items=2000)

    @property
    def on(self) -> bool:
        return self._on

    async def stations(self, src: str, dst: str) -> List[str]:
        """More stations to change at, named by the model and checked here. Raises AiUnavailable."""
        key = f"{src}:{dst}"
        kept = await self._stations.get(key)
        if kept is not None:
            return kept
        done = {c for h in select_change_stations(src, dst) for c in get_cluster_station_codes(h.station_code)}
        ideas = []
        for code in dict.fromkeys(list(RAIL_HUBS) + FEEDER_HUBS):
            hub = _change_at(code, src, dst) if code not in done else None
            if hub:
                ideas.append(hub)
        ideas.sort(key=lambda h: h.detour_ratio)
        answer = await self._ask(
            STATIONS_PROMPT,
            f"Start: {_name(src)}\nDestination: {_name(dst)}\nAlready checked: {', '.join(sorted(done)) or 'none'}\n"
            f"Ideas: {', '.join(_name(h.station_code) for h in ideas[:45]) or 'none'}",
            STATIONS_SCHEMA,
        )
        named = answer.get("stations")
        out: List[str] = []
        for x in named if isinstance(named, list) else []:
            code = str(x).upper().strip()
            if code not in done and _change_at(code, src, dst):
                out.append(code)
                done.update(get_cluster_station_codes(code))
        out = out[:MAX_STATIONS]
        logger.info("AI stations for %s: %s (named %s)", key, out, named)
        await self._stations.set(key, out)
        return out

    async def extra_journeys(self, src: str, dst: str, doj: str, quota: str, cls: Optional[str], codes: List[str]) -> List[Dict[str, Any]]:
        hubs = [h for h in (_change_at(c, src, dst) for c in codes) if h]
        if not hubs:
            return []
        directs = await self.engine.search_direct_trains(src, dst, doj, quota)
        found = await self.engine.search_transfer_trains(src, dst, doj, quota, corridor_hubs=hubs, directs=directs)
        return [self.engine._serialize_itin(i, quota=quota) for i in ItineraryScorer.rank_itineraries(found, cls)]

    async def pick(self, routes: List[Dict[str, Any]], cls: Optional[str]) -> List[Dict[str, Any]]:
        """Up to three journeys chosen by the model, with reasons worked out here. Raises AiUnavailable."""
        choices = _choices(facts(routes, cls, now_ist().replace(tzinfo=None)))
        if len(choices) < 2:
            return []  # nothing to choose between
        answer = await self._ask(PICKS_PROMPT, "\n".join(_line(i + 1, x) for i, x in enumerate(choices)), PICKS_SCHEMA)
        out: Dict[str, Dict[str, Any]] = {}
        for p in answer.get("picks") if isinstance(answer.get("picks"), list) else []:
            n = p.get("id") if isinstance(p, dict) else None
            if not isinstance(n, int) or not 1 <= n <= len(choices):
                continue
            x = choices[n - 1]
            said = p.get("reasons") if isinstance(p.get("reasons"), list) else []
            true = [w for w in dict.fromkeys(said) if isinstance(w, str) and w in x["why"]] or list(x["why"])
            out.setdefault(x["route"]["id"], {"id": x["route"]["id"], "reasons": [x["why"][w] for w in true[:3]], "cautions": x["cautions"]})
        return list(out.values())[:MAX_PICKS]

    async def improve(self, src: str, dst: str, doj: str, quota: str, cls: Optional[str], known: List[Dict[str, Any]]) -> Dict[str, Any]:
        """Everything the AI adds to one search. Never raises for a model problem."""
        failed, codes, extra = False, [], []
        try:
            codes = await self.stations(src, dst)
            extra = new_journeys(await self.extra_journeys(src, dst, doj, quota, cls, codes), known)
        except AiUnavailable as e:
            logger.warning("AI stations: %s", e)
            failed = True
        sent = extra[:MAX_NEW]
        picks: List[Dict[str, Any]] = []
        try:
            picks = await self.pick(known + sent, cls)
        except AiUnavailable as e:
            logger.warning("AI picks: %s", e)
            failed = True
        return {
            "status": "partial" if failed else "ok",
            "stations": [{"code": c, "name": STATIONS_BY_CODE[c].name} for c in codes],
            "routes": sent,
            "left_out": len(extra) - len(sent),
            "picks": picks,
        }
