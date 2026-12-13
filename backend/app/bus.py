"""
Government bus timetables for the Train + Bus finder.

The data file (data/bus_timetable.json.gz) is built by scripts/build_bus_data.py from the
open India_GTFS project, which turns the timetables that state transport corporations
publish into GTFS. It is unofficial and some times are estimates, so everything built from
it is labelled as a published timetable to check before travel.

The file is loaded on first use (not at start-up) and kept in compact arrays, because the
server is small.
"""

import base64
import datetime
import gzip
import json
import logging
import os
import re
import threading
from array import array
from bisect import bisect_left
from dataclasses import dataclass
from typing import Dict, Iterator, List, Optional, Set, Tuple
from urllib.parse import quote

try:
    from app.stations import STATIONS_BY_CODE, STATIONS_DATA, Station, haversine_distance, get_cluster_station_codes
except ImportError:
    from backend.app.stations import STATIONS_BY_CODE, STATIONS_DATA, Station, haversine_distance, get_cluster_station_codes

logger = logging.getLogger("IrctcAgent.Bus")

DATA_PATH = os.path.join(os.path.dirname(__file__), "data", "bus_timetable.json.gz")

# A bus stop this close to a railway station counts as "at" that station.
STOP_STATION_KM = 4.0
# Bus stops this close to the station you picked count as your town.
TOWN_RADIUS_KM = 8.0


def _ints(b64: str) -> array:
    arr = array("i")
    arr.frombytes(base64.b64decode(b64))
    return arr


@dataclass
class BusDeparture:
    """One bus trip, from one stop to a later stop, on a real calendar day."""
    trip: int
    from_stop: int
    to_stop: int
    dep: datetime.datetime
    arr: datetime.datetime


class BusTimetable:
    def __init__(self, path: str = DATA_PATH):
        with gzip.open(path, "rt", encoding="utf-8") as f:
            raw = json.load(f)
        self.generated: str = raw.get("generated", "")
        self.source: Dict = raw.get("source", {})
        self.feeds: List[Dict] = raw["feeds"]
        self.stop_names: List[str] = [s[0] for s in raw["stops"]]
        self.stop_lat = array("d", (s[1] for s in raw["stops"]))
        self.stop_lon = array("d", (s[2] for s in raw["stops"]))
        self.routes: List[list] = raw["routes"]  # [feed_idx, label, bus_class]
        self.pat_start = _ints(raw["pat_start"])
        self.pat_stops = _ints(raw["pat_stops"])
        self.pat_offs = _ints(raw["pat_offs"])
        self.trip_pat = _ints(raw["trip_pat"])
        self.trip_start = _ints(raw["trip_start"])
        self.trip_route = _ints(raw["trip_route"])
        self.trip_days = _ints(raw["trip_days"])
        del raw

        n_pat = len(self.pat_start) - 1
        # Trips are sorted by pattern, so each pattern owns one run of trips.
        self.pat_trips = array("i", (bisect_left(self.trip_pat, p) for p in range(n_pat + 1)))

        # Which patterns pass each stop.
        by_stop: Dict[int, array] = {}
        for p in range(n_pat):
            for i in range(self.pat_start[p], self.pat_start[p + 1]):
                by_stop.setdefault(self.pat_stops[i], array("i")).append(p)
        self.stop_pats = by_stop

        # 0.1 degree grid of stops for "near this place" lookups.
        self.grid: Dict[Tuple[int, int], array] = {}
        for i in range(len(self.stop_names)):
            self.grid.setdefault((int(self.stop_lat[i] * 10), int(self.stop_lon[i] * 10)), array("i")).append(i)

        self._stop_station: Dict[int, Optional[Tuple[str, float]]] = {}
        logger.info("Bus timetable loaded: %d trips, %d patterns, %d stops", len(self.trip_pat), n_pat, len(self.stop_names))

    # ---------- places ----------

    def stops_near(self, lat: float, lon: float, km: float) -> Dict[int, float]:
        """Stop index -> distance in km, for every stop within km of a point."""
        out: Dict[int, float] = {}
        reach = int(km / 11) + 1
        ci, cj = int(lat * 10), int(lon * 10)
        for di in range(-reach, reach + 1):
            for dj in range(-reach, reach + 1):
                for s in self.grid.get((ci + di, cj + dj), ()):
                    d = haversine_distance(lat, lon, self.stop_lat[s], self.stop_lon[s])
                    if d <= km:
                        out[s] = d
        return out

    def stops_near_station(self, code: str, km: float = TOWN_RADIUS_KM) -> Dict[int, float]:
        """Stops near a station, or near any station of its city (Delhi, Mumbai ...)."""
        out: Dict[int, float] = {}
        for c in get_cluster_station_codes(code):
            stn = STATIONS_BY_CODE.get(c)
            if not stn or not stn.lat:
                continue
            for s, d in self.stops_near(stn.lat, stn.lon, km).items():
                if s not in out or d < out[s]:
                    out[s] = d
        return out

    def station_for_stop(self, stop: int) -> Optional[Tuple[str, float]]:
        """The railway station a bus stop serves (code, km apart), if one is close enough."""
        if stop in self._stop_station:
            return self._stop_station[stop]
        best: Optional[Tuple[float, str, float]] = None
        name = self.stop_names[stop].lower()
        first_word = re.split(r"[\s(,/-]+", name)[0] if name else ""
        for stn in _stations_near(self.stop_lat[stop], self.stop_lon[stop], STOP_STATION_KM):
            d = haversine_distance(self.stop_lat[stop], self.stop_lon[stop], stn.lat, stn.lon)
            score = d / STOP_STATION_KM
            if stn.is_major_junction:
                score -= 1.5
            if first_word and len(first_word) >= 3 and (stn.city or stn.name).lower().startswith(first_word):
                score -= 1.0
            if best is None or score < best[0]:
                best = (score, stn.code, d)
        res = (best[1], round(best[2], 1)) if best else None
        self._stop_station[stop] = res
        return res

    # ---------- trips ----------

    def trip_info(self, trip: int) -> Dict:
        feed = self.feeds[self.routes[self.trip_route[trip]][0]]
        _, label, bus_class = self.routes[self.trip_route[trip]]
        return {
            "operator": feed["name"],
            "operator_full": feed.get("full_name") or feed["name"],
            "state": feed.get("state", ""),
            "route_name": label,
            "bus_class": bus_class,
            "book_url": feed.get("book_url", ""),
            "estimated_times": bool(self.trip_days[trip] & 256),
        }

    def runs_on(self, trip: int, day: datetime.date) -> bool:
        return bool(self.trip_days[trip] & (1 << day.weekday()))

    def rides(
        self,
        from_stops: Set[int],
        to_stops: Set[int],
        dep_after: datetime.datetime,
        dep_before: datetime.datetime,
    ) -> Iterator[BusDeparture]:
        """Every bus leaving a from_stop in the time window and later reaching a to_stop."""
        patterns: Set[int] = set()
        for s in from_stops:
            pats = self.stop_pats.get(s)
            if pats:
                patterns.update(pats)
        for p in patterns:
            a, b = self.pat_start[p], self.pat_start[p + 1]
            seq = self.pat_stops[a:b]
            i_from = next((i for i, s in enumerate(seq) if s in from_stops), None)
            if i_from is None:
                continue
            i_to = next((i for i in range(len(seq) - 1, i_from, -1) if seq[i] in to_stops), None)
            if i_to is None:
                continue
            # pat_offs holds (arrival, departure) per pattern stop.
            off_dep = self.pat_offs[2 * (a + i_from) + 1]
            off_arr = self.pat_offs[2 * (a + i_to)]
            for t in range(self.pat_trips[p], self.pat_trips[p + 1]):
                start = self.trip_start[t]
                # The trip may have started a day or two before it reaches this stop.
                first_day = (dep_after - datetime.timedelta(minutes=start + off_dep)).date()
                last_day = (dep_before - datetime.timedelta(minutes=start + off_dep)).date()
                day = first_day
                while day <= last_day:
                    if self.runs_on(t, day):
                        base = datetime.datetime.combine(day, datetime.time())
                        dep = base + datetime.timedelta(minutes=start + off_dep)
                        if dep_after <= dep <= dep_before:
                            yield BusDeparture(t, seq[i_from], seq[i_to], dep, base + datetime.timedelta(minutes=start + off_arr))
                    day += datetime.timedelta(days=1)

    def onward_stops(self, from_stops: Set[int]) -> Dict[int, int]:
        """Stops reachable by one bus from any from_stop -> number of patterns reaching them."""
        seen: Dict[int, int] = {}
        pats: Set[int] = set()
        for s in from_stops:
            if s in self.stop_pats:
                pats.update(self.stop_pats[s])
        for p in pats:
            seq = self.pat_stops[self.pat_start[p]:self.pat_start[p + 1]]
            i_from = next((i for i, s in enumerate(seq) if s in from_stops), None)
            if i_from is None:
                continue
            for s in seq[i_from + 1:]:
                seen[s] = seen.get(s, 0) + 1
        return seen

    def inbound_stops(self, to_stops: Set[int]) -> Dict[int, int]:
        """Stops from which one bus reaches a to_stop -> number of patterns."""
        seen: Dict[int, int] = {}
        pats: Set[int] = set()
        for s in to_stops:
            if s in self.stop_pats:
                pats.update(self.stop_pats[s])
        for p in pats:
            seq = self.pat_stops[self.pat_start[p]:self.pat_start[p + 1]]
            i_to = next((i for i in range(len(seq) - 1, -1, -1) if seq[i] in to_stops), None)
            if i_to is None:
                continue
            for s in seq[:i_to]:
                seen[s] = seen.get(s, 0) + 1
        return seen


# ---------- station grid (for stop -> station) ----------

_STN_GRID: Dict[Tuple[int, int], List[Station]] = {}


def _stations_near(lat: float, lon: float, km: float) -> List[Station]:
    if not _STN_GRID:
        for s in STATIONS_DATA:
            if s.lat and s.lon:
                _STN_GRID.setdefault((int(s.lat * 10), int(s.lon * 10)), []).append(s)
    out = []
    ci, cj = int(lat * 10), int(lon * 10)
    for di in (-1, 0, 1):
        for dj in (-1, 0, 1):
            for s in _STN_GRID.get((ci + di, cj + dj), ()):
                if haversine_distance(lat, lon, s.lat, s.lon) <= km:
                    out.append(s)
    return out


# ---------- shared instance ----------

_instance: Optional[BusTimetable] = None
_lock = threading.Lock()


def get_bus_timetable() -> Optional[BusTimetable]:
    global _instance
    if _instance is None:
        with _lock:
            if _instance is None:
                if not os.path.exists(DATA_PATH):
                    logger.warning("Bus timetable file missing: %s", DATA_PATH)
                    return None
                _instance = BusTimetable()
    return _instance


def redbus_link(from_city: str, to_city: str, day: datetime.date) -> str:
    """redBus search page for private buses between two towns (opens their site)."""
    def slug(x: str) -> str:
        x = re.sub(r"\(.*?\)", "", x or "")
        x = re.sub(r"\b(jn|junction|cantt|central|city|bus stand|bus station|new|road)\b", "", x, flags=re.I)
        return re.sub(r"[^a-z0-9]+", "-", x.strip().lower()).strip("-")
    a, b = slug(from_city), slug(to_city)
    url = f"https://www.redbus.in/bus-tickets/{a}-to-{b}"
    return url + f"?fromCityName={quote(from_city.strip())}&toCityName={quote(to_city.strip())}&onward={day.strftime('%d-%b-%Y')}"
