"""
High-Speed Asynchronous Indian Railways Live API Client.
Features connection pooling, in-memory TTL caching, rate-limit semaphore, and retry logic.
"""

import asyncio
import contextvars
import logging
import re
import time
from typing import Any, Dict, List, Tuple
try:
    from MultiFeatures.IndianRailway import confirmtkt
except ImportError:
    class DummyConfirmTkt:
        def Confirmtkt(self):
            return self
        async def available_trains(self, *args, **kwargs): return {}
        async def train_btwn_station(self, *args, **kwargs): return []
        async def check_seat(self, *args, **kwargs): return []
        async def train_schedule(self, *args, **kwargs): return {}
    confirmtkt = DummyConfirmTkt()

logger = logging.getLogger("IrctcAgent.Client")

# What one search has asked for so far: how many lookups, how many failed, and how old the
# oldest answer is. Lets a page say when a result is incomplete and how fresh it really is.
_usage: contextvars.ContextVar = contextvars.ContextVar("lookup_usage", default=None)


def start_usage() -> Dict[str, Any]:
    """Begin counting lookups for the current request. Tasks started from it share the counts."""
    usage = {"searches": 0, "failed": 0, "oldest": time.time()}
    _usage.set(usage)
    return usage


def safe_int_fare(raw_fare: Any) -> int:
    """Safely converts fare string/int to int, default 0."""
    if not raw_fare:
        return 0
    try:
        clean = re.sub(r"[^\d]", "", str(raw_fare))
        return int(clean) if clean else 0
    except Exception:
        return 0


class AsyncTrainClient:
    """
    Optimized client that interfaces with Indian Railways live reservation engine.
    """

    def __init__(self, max_concurrency: int = 15, cache_ttl_seconds: int = 300):
        self._ct = confirmtkt.Confirmtkt()
        self._cache: Dict[str, Tuple[float, List[Dict[str, Any]]]] = {}
        self._semaphore = asyncio.Semaphore(max_concurrency)
        self._cache_ttl = cache_ttl_seconds
        self._lock = asyncio.Lock()
        self._max_entries = 3000

    def _prune_cache(self, now: float) -> None:
        """Drops expired entries, then the oldest ones, to keep memory bounded."""
        for k in [k for k, (ts, _) in self._cache.items() if now - ts >= self._cache_ttl]:
            del self._cache[k]
        overflow = len(self._cache) - self._max_entries
        if overflow > 0:
            for k, _ in sorted(self._cache.items(), key=lambda kv: kv[1][0])[:overflow]:
                del self._cache[k]

    def _cache_key(self, src: str, dest: str, doj: str, quota: str) -> str:
        return f"{src.upper()}:{dest.upper()}:{doj}:{quota.upper()}"

    async def fetch_trains(
        self,
        src: str,
        dest: str,
        doj: str,
        quota: str = "GN",
        retries: int = 2
    ) -> List[Dict[str, Any]]:
        """
        Fetch all trains and real-time seat availability between two stations.
        """
        src = src.upper().strip()
        dest = dest.upper().strip()
        key = self._cache_key(src, dest, doj, quota)

        usage = _usage.get()
        if usage is not None:
            usage["searches"] += 1

        # Check Cache
        now = time.time()
        async with self._lock:
            if key in self._cache:
                timestamp, cached_trains = self._cache[key]
                if (now - timestamp) < self._cache_ttl:
                    if usage is not None:
                        usage["oldest"] = min(usage["oldest"], timestamp)
                    return cached_trains

        async with self._semaphore:
            last_err = None
            for attempt in range(1, retries + 1):
                try:
                    raw_resp = await self._ct.available_trains(src, dest, doj, quota)
                    if not isinstance(raw_resp, dict):
                        raise ValueError("unexpected answer from the train data source")
                    trains = raw_resp.get("trainBtwnStnsList") or []

                    normalized = self._normalize_trains(trains, src, dest, doj)

                    async with self._lock:
                        self._cache[key] = (time.time(), normalized)
                        if len(self._cache) > self._max_entries:
                            self._prune_cache(now)
                    return normalized

                except Exception as e:
                    last_err = e
                    if attempt < retries:
                        await asyncio.sleep(0.3 * attempt)

            if usage is not None:
                usage["failed"] += 1
            logger.warning(f"Could not fetch {src}->{dest} on {doj}: {last_err}")
            return []

    def has_answer(self, src: str, dest: str, doj: str, quota: str = "GN") -> bool:
        """True when the source answered this lookup, even if the answer was "no trains"."""
        return self._cache_key(src, dest, doj, quota) in self._cache

    async def fetch_stops(self, train_no: str, doj: str) -> List[Tuple[str, int]]:
        """The train's stops in order, as (station code, halt in minutes). Empty when unknown."""
        try:
            # Not the library's own train_schedule(): it rejects newer train numbers.
            raw = await self._ct._fetch(
                "api/trains/schedulewithintermediatestn",
                params={"trainNo": train_no, "date": doj, "locale": "en", "session": self._ct._generate_random_hex_string()},
                notSecured=True,
            )
            out = []
            for stop in (raw or {}).get("Schedule") or []:
                halt = re.match(r"\s*(\d+)", str(stop.get("HaltMinutes") or ""))
                if stop.get("StationCode"):
                    out.append((stop["StationCode"], int(halt.group(1)) if halt else 0))
            return out
        except Exception as e:
            logger.warning(f"Could not fetch stops of {train_no}: {e}")
            return []

    def _normalize_trains(
        self,
        trains: List[Dict[str, Any]],
        queried_src: str,
        queried_dest: str,
        doj: str
    ) -> List[Dict[str, Any]]:
        normalized = []
        for t in trains:
            tno = t.get("trainNumber") or t.get("TrainNo")
            tname = t.get("trainName") or t.get("TrainName")
            if not tno:
                continue

            raw_cache = t.get("avaiblitycache") or {}
            class_availability = {}
            fares_by_class = {}

            for cls_code, cinfo in raw_cache.items():
                if not isinstance(cinfo, dict):
                    continue
                raw_status = cinfo.get("Availability") or ""
                prediction = cinfo.get("Prediction") or ""
                fare_int = safe_int_fare(cinfo.get("Fare"))

                if fare_int > 0:
                    fares_by_class[cls_code] = fare_int

                is_avail = False
                is_rac = False
                is_wl = False
                is_regret = False

                upper_status = raw_status.upper().strip()

                # Check waitlist/RAC/regret quota codes FIRST: some upstream statuses
                # (e.g. "PQWL 6/AVAILABLE") loosely contain the word AVAILABLE while the
                # berth is actually still waitlisted, so a naive substring match on
                # "AVAILABLE" alone would misreport a waitlisted seat as confirmed.
                if re.search(r"(GN|PQ|RL|CK|TQ|RS|DQ)?WL\s*-?\d", upper_status):
                    is_wl = True
                elif "REGRET" in upper_status or "NOT AVAILABLE" in upper_status:
                    is_regret = True
                elif "RAC" in upper_status:
                    is_rac = True
                elif re.match(r"^AVAILABLE[-\s]?\d*$", upper_status) or upper_status.startswith("CURR_AVBL"):
                    is_avail = True

                class_availability[cls_code] = {
                    "raw_status": raw_status,
                    "prediction": prediction,
                    "fare": fare_int,
                    "is_available": is_avail,
                    "is_rac": is_rac,
                    "is_waitlist": is_wl,
                    "is_regret": is_regret
                }

            normalized.append({
                "train_number": str(tno),
                "train_name": str(tname),
                "from_station": t.get("fromStnCode") or queried_src,
                "to_station": t.get("toStnCode") or queried_dest,
                "departure_time": t.get("departureTime", "00:00"),
                "arrival_time": t.get("arrivalTime", "00:00"),
                "duration": t.get("duration", "0h 0m"),
                "distance": t.get("distance", 0),
                "doj": doj,
                "availability": class_availability,
                "fares_by_class": fares_by_class
            })

        return normalized
