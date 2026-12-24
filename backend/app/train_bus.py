"""
Mixed train + bus journey finder, with 1 to 5 legs in any order.

The idea is the same as the train route finder, on a bigger graph:
  * Places (nodes): your start, your destination, and a handful of towns between them
    where trains and buses meet (big rail junctions on the way, and railway towns that
    the bus network links to your start or destination).
  * Links (edges): live trains between two places (same data as the rest of the app,
    with seats and fares), and government buses between two places (published state
    transport timetables, see bus.py; no live seats).
  * Places are ordered by how far along the way they are, so every leg moves you closer.
    That makes the search a one-way graph, solved in one pass for each first departure:
    keep the ways on that no other beats on both arrival time and train fare, for each
    number of legs used so far. So the quickest and the cheapest are both found.

Modes:
  * "mixed": journeys that use at least one train and at least one bus.
  * "emergency" ("Reach anyhow"): any mix, including all-train and all-bus, but every
    train leg must have a confirmed seat available right now. Bus legs can't be
    confirmed (no live bus seat data), so each one lists backup buses.
  * "trains": train-only journeys of 2 to 5 legs, every train with a confirmed seat. The train
    results page uses this for "more changes" when direct and one-change trains are full.
    With a via station (the "Via station" page) every journey also changes trains there.
"""

import asyncio
import datetime
import logging
import math
from bisect import bisect_left, bisect_right
from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Sequence, Set, Tuple

try:
    from app.bus import BusDeparture, BusTimetable, get_bus_timetable, redbus_link, STOP_STATION_KM
    from app.client import AsyncTrainClient
    from app.corridor import select_corridor_hubs, select_rail_hubs
    from app.engine import OTHER_STATION_SAVING, cheapest_seat, generate_irctc_link, parse_duration_to_minutes
    from app.rail_metadata import classify_train
    from app.stations import STATIONS_BY_CODE, get_cluster_station_codes, haversine_distance
    from app.timeutil import now_ist
except ImportError:
    from backend.app.bus import BusDeparture, BusTimetable, get_bus_timetable, redbus_link, STOP_STATION_KM
    from backend.app.client import AsyncTrainClient
    from backend.app.corridor import select_corridor_hubs, select_rail_hubs
    from backend.app.engine import OTHER_STATION_SAVING, cheapest_seat, generate_irctc_link, parse_duration_to_minutes
    from backend.app.rail_metadata import classify_train
    from backend.app.stations import STATIONS_BY_CODE, get_cluster_station_codes, haversine_distance
    from backend.app.timeutil import now_ist

logger = logging.getLogger("IrctcAgent.TrainBus")

MAX_LEGS = 5
MAX_TOWNS = 9            # change towns considered between start and destination
MAX_DETOUR = 1.5
MIN_TRAIN_KM = 35.0
MIN_BUS_KM = 25.0
MAX_BUS_KMPH = 70.0      # straight-line speed; anything faster is a timetable error
MAX_WAIT_MIN = 12 * 60   # longest wait between two legs; long routes often need a night's wait
MAX_CITY_STATIONS = 6    # stations tried per end of a train-only search (Delhi has 6)
TRAINS_ONLY_TOWNS = 10   # change towns considered in a train-only search, plus one close to each end
VIA_TOWNS = 6            # with a via station: towns considered on each side of it
VIA_MAX_WAIT_MIN = 18 * 60  # longest wait at the via station, the same as via.py
CHANGE_PENALTY_MIN = 40  # a change "costs" this much when ranking
MAX_RESULTS = 200
MAX_PER_BACKBONE = 3     # journeys listed on the same trains with different buses
MAX_BUS_ONLY = 20
EMERGENCY_LEAD_MIN = 30  # emergency journeys leave at least this long from now


def _station(code: str):
    return STATIONS_BY_CODE.get((code or "").upper())


def _city(code: str) -> str:
    s = _station(code)
    return (s.city or s.name).strip() if s else code


def _title(x: str) -> str:
    """Bus timetables often SHOUT ("CHARBAGH"); show them like the rest of the app."""
    return x.title() if x.isupper() else x


def _fmt_dur(minutes: float) -> str:
    h, m = divmod(max(0, int(minutes)), 60)
    return f"{h}h {m:02d}m" if h else f"{m}m"


def _km(a, b) -> float:
    return haversine_distance(a.lat, a.lon, b.lat, b.lon)


def _confirmed(train: Dict[str, Any]) -> bool:
    return any(c.get("is_available") for c in (train.get("availability") or {}).values())


def _seat_kind(train: Dict[str, Any]) -> str:
    av = train.get("availability") or {}
    if any(c.get("is_available") for c in av.values()):
        return "CONFIRMED"
    if any(c.get("is_rac") for c in av.values()):
        return "RAC"
    if any(c.get("is_waitlist") for c in av.values()):
        return "WAITLIST"
    return "UNKNOWN"


@dataclass
class Place:
    key: str                      # "O", "D" or a station code
    code: str                     # station code shown to people
    city: str
    progress: float               # 0 at the start, 1 at the destination
    stations: List[str]           # station codes used for train searches
    stops: Dict[int, float]       # bus stop -> km from the station
    max_wait: int = MAX_WAIT_MIN  # longest wait for the next leg here, in minutes


Way = Tuple[Optional[datetime.datetime], int, Optional[tuple]]
NO_FARE = 10 ** 5  # stands in for a fare the source didn't give, so it never looks cheap


class Front:
    """Ways that no other way beats on both arrival and fare: later arrivals are always cheaper."""
    __slots__ = ("ways", "arrs")

    def __init__(self):
        self.ways: List[Way] = []
        self.arrs: List[datetime.datetime] = []

    def beats(self, arr: datetime.datetime, fare: int) -> bool:
        """Whether some way kept arrives by then for no more money."""
        i = bisect_right(self.arrs, arr)
        return i > 0 and self.ways[i - 1][1] <= fare

    def add(self, arr: datetime.datetime, fare: int, path: tuple) -> None:
        if self.beats(arr, fare):
            return
        i = j = bisect_left(self.arrs, arr)
        while j < len(self.ways) and self.ways[j][1] >= fare:
            j += 1
        self.ways[i:j] = [(arr, fare, path)]
        self.arrs[i:j] = [arr]


@dataclass
class Leg:
    mode: str                     # "train" or "bus"
    frm: str                      # place keys
    to: str
    dep: datetime.datetime
    arr: datetime.datetime
    train: Optional[Dict[str, Any]] = None
    bus: Optional[BusDeparture] = None
    fare: int = 0                 # cheapest confirmed seat of a train; bus fares aren't known
    sure: bool = True             # a train with a confirmed seat, or a bus

    def __post_init__(self):
        if self.train:
            self.fare = cheapest_seat(self.train) or NO_FARE
            self.sure = _confirmed(self.train)

    def ident(self) -> str:
        if self.mode == "train":
            return f"T{self.train['train_number']}@{self.dep:%m%d%H%M}{self.train['from_station']}-{self.train['to_station']}"
        return f"B{self.bus.trip}@{self.dep:%m%d%H%M}"


class TrainBusPlanner:
    def __init__(self, client: AsyncTrainClient):
        self.client = client

    # ---------- places ----------

    def _places(self, bus: Optional[BusTimetable], origin: str, dest: str, trains_only: bool = False, more: Sequence[str] = ()) -> List[Place]:
        o, d = _station(origin), _station(dest)
        direct = max(_km(o, d), 1.0)

        def make(key: str, code: str, stations: List[str], stop_km: float) -> Place:
            s = _station(code)
            p = 0.0 if key == "O" else 1.0 if key == "D" else _km(o, s) / (_km(o, s) + _km(s, d))
            stops = bus.stops_near_station(code, stop_km) if bus else {}
            return Place(key, code, _city(code), p, stations, stops)

        # Train-only search: every station of the city. A train's seats depend on where you board:
        # 12916 to Jaipur can be full from New Delhi and still have a seat from Delhi Cantt.
        ends = MAX_CITY_STATIONS if trains_only else 3
        places = [
            make("O", origin, get_cluster_station_codes(origin)[:ends], 8.0),
            make("D", dest, get_cluster_station_codes(dest)[:ends], 8.0),
        ]
        if direct < 40:
            return places

        own = set(get_cluster_station_codes(origin)) | set(get_cluster_station_codes(dest))
        candidates: Dict[str, float] = {}  # station code -> score (lower is better)

        # Big rail junctions on the way (where a train-to-train change works). Train-only
        # journeys use the busiest junctions spread along the route: a small junction on the
        # straight line rarely has a confirmed seat onward.
        if trains_only:
            hubs = select_rail_hubs(origin, dest, max_hubs=TRAINS_ONLY_TOWNS)
        else:
            hubs = select_corridor_hubs(origin, dest, max_hubs=6)
            hubs += [h for h in select_rail_hubs(origin, dest, max_hubs=5, near_ends=False) if h.station_code not in {x.station_code for x in hubs}]
        for i, h in enumerate(hubs):
            candidates[h.station_code] = (0.01 * i) if trains_only else h.detour_ratio + 0.02 * i

        # Railway towns the bus network links to the start or the destination.
        if bus and places[0].stops:
            for code, sc in self._bus_towns(bus, bus.onward_stops(set(places[0].stops)), o, d, own):
                candidates[code] = min(candidates.get(code, 9), sc)
        if bus and places[1].stops:
            for code, sc in self._bus_towns(bus, bus.inbound_stops(set(places[1].stops)), o, d, own):
                candidates[code] = min(candidates.get(code, 9), sc)

        chosen, cities = [], set()
        for code, _sc in sorted(candidates.items(), key=lambda kv: kv[1]):
            s = _station(code)
            if not s or code in own:
                continue
            if s.city.lower() in cities:
                continue
            if min(_km(o, s), _km(s, d)) < (MIN_TRAIN_KM if trains_only else 30):
                continue
            if (_km(o, s) + _km(s, d)) / direct > MAX_DETOUR:
                continue
            cities.add(s.city.lower())
            chosen.append(code)
            if len(chosen) >= (TRAINS_ONLY_TOWNS + 2 if trains_only else MAX_TOWNS):
                break
        # Towns named by the caller (see ai_finder.py) come on top of these.
        for code in more:
            s = _station(code)
            if not s or not s.lat or code in own or s.city.lower() in cities or min(_km(o, s), _km(s, d)) < MIN_TRAIN_KM:
                continue
            cities.add(s.city.lower())
            chosen.append(code)
        for code in chosen:
            places.append(make(code, code, [code], STOP_STATION_KM))
        return places

    @staticmethod
    def _via_places(origin: str, via: str, dest: str, whole_city: bool = False) -> List[Place]:
        """Places for a train-only search that must change at one station: the start (0), towns on
        the way to the via station, the via station (0.5), towns on the way on, the destination (1).
        Only links that stop at or start from 0.5 cross the middle, see _linked."""
        # Exactly the station chosen, unless the traveller picked "City - All Stations".
        via_codes = [c for c in (get_cluster_station_codes(via) if whole_city else [via]) if c not in (origin, dest)]

        def end(key: str, code: str, p: float) -> Place:
            stations = [c for c in get_cluster_station_codes(code) if c not in via_codes][:MAX_CITY_STATIONS]
            return Place(key, code, _city(code), p, stations, {})

        places = [end("O", origin, 0.0), end("D", dest, 1.0), Place("VIA", via, _city(via), 0.5, via_codes, {}, VIA_MAX_WAIT_MIN)]
        own = {c for x in (origin, via, dest) for c in get_cluster_station_codes(x)}
        for side, (a, b) in enumerate(((origin, via), (via, dest))):
            sa, sb = _station(a), _station(b)
            for h in select_rail_hubs(a, b, max_hubs=VIA_TOWNS):
                s = _station(h.station_code)
                if not s or s.code in own:
                    continue
                d1, d2 = _km(sa, s), _km(s, sb)
                if min(d1, d2) < MIN_TRAIN_KM:
                    continue
                # The same town can be on both sides (Kota on the way to Jaipur and back).
                places.append(Place(f"{side + 1}:{s.code}", s.code, _city(s.code), 0.5 * (side + d1 / (d1 + d2)), [s.code], {}))
        return places

    @staticmethod
    def _linked(a: Place, b: Place, has_via: bool) -> bool:
        """Whether a train from a to b can be part of a train-only journey."""
        if b.progress <= a.progress or (a.key == "O" and b.key == "D"):
            return False
        if has_via and a.progress < 0.5 < b.progress:
            return False  # skips the via station
        # Your own via station may be close to an end; other changes this close are pointless.
        by_choice = "VIA" in (a.key, b.key) and (a.key == "O" or b.key == "D")
        return by_choice or _km(_station(a.code), _station(b.code)) >= MIN_TRAIN_KM

    def _bus_towns(self, bus: BusTimetable, stops: Dict[int, int], o, d, own: Set[str]) -> List[Tuple[str, float]]:
        direct = max(_km(o, d), 1.0)
        found: Dict[str, Tuple[float, int, bool]] = {}
        for stop, n in stops.items():
            hit = bus.station_for_stop(stop)
            if not hit or hit[0] in own:
                continue
            s = _station(hit[0])
            if not s:
                continue
            det = (_km(o, s) + _km(s, d)) / direct
            if det > MAX_DETOUR:
                continue
            prev = found.get(hit[0])
            found[hit[0]] = (det, (prev[1] if prev else 0) + n, s.is_major_junction)
        scored = [(c, det - 0.05 * math.log1p(n) - (0.12 if j else 0)) for c, (det, n, j) in found.items()]
        scored.sort(key=lambda x: x[1])
        return scored[:5]

    # ---------- links ----------

    async def _train_links(self, places: List[Place], day: datetime.date, quota: str, mode: str) -> Tuple[Dict[Tuple[str, str], List[Leg]], Dict[str, int]]:
        """Fetch live trains for every forward pair of places, in parallel."""
        queries = []
        start = _station(places[0].code)

        def dates_from(p: Place) -> List[str]:
            """Every date someone starting on the day could be waiting for a train here."""
            if p.key == "O":
                return [day.strftime("%d-%m-%Y")]
            km = _km(start, _station(p.code))
            first, last = int(km / 100 // 24), 1 + int((km / 45) // 24)
            return [(day + datetime.timedelta(days=i)).strftime("%d-%m-%Y") for i in range(first, last + 1)]

        for a in places:
            for b in places:
                if b.progress <= a.progress or a.key == b.key:
                    continue
                if a.key == "O" and b.key == "D" and mode == "mixed":
                    continue  # a direct train is the normal train search
                sa, sb = _station(a.code), _station(b.code)
                if not sa or not sb or _km(sa, sb) < MIN_TRAIN_KM:
                    continue
                dates = dates_from(a)
                for src in a.stations:
                    for dst in b.stations:
                        for dt in dates:
                            queries.append((a.key, b.key, src, dst, dt))
        results = await asyncio.gather(*(self.client.fetch_trains(q[2], q[3], q[4], quota) for q in queries), return_exceptions=True)
        links: Dict[Tuple[str, str], List[Leg]] = {}
        seen = set()
        stats = {"train_searches": len(queries), "searches_answered": 0, "trains_seen": 0, "trains_confirmed": 0}
        cached = getattr(self.client, "_cache", {})
        for q, res in zip(queries, results):
            if isinstance(res, Exception):
                continue
            if res or f"{q[2]}:{q[3]}:{q[4]}:{quota.upper()}" in cached:
                stats["searches_answered"] += 1
            for t in res:
                try:
                    dep = datetime.datetime.strptime(f"{t['doj']} {t['departure_time']}", "%d-%m-%Y %H:%M")
                except (KeyError, ValueError):
                    continue
                key = (q[0], q[1], t["train_number"], dep)
                if key in seen:
                    continue
                seen.add(key)
                stats["trains_seen"] += 1
                if _confirmed(t):
                    stats["trains_confirmed"] += 1
                if mode == "emergency" and not _confirmed(t):
                    continue
                arr = dep + datetime.timedelta(minutes=parse_duration_to_minutes(t.get("duration", "")))
                links.setdefault((q[0], q[1]), []).append(Leg("train", q[0], q[1], dep, arr, train=t))
        for lst in links.values():
            lst.sort(key=lambda l: l.dep)
        logger.info("Train + bus: %d train searches, %d linked pairs", len(queries), len(links))
        return links, stats

    async def _onward_trains(self, places: List[Place], day: datetime.date, quota: str, max_legs: int) -> Tuple[Dict[Tuple[str, str], List[Leg]], Dict[str, int]]:
        """Confirmed trains for a train-only search, town by town along the way.

        Trains out of a town are fetched only for the days you can actually be there, worked out
        from the confirmed trains that reach it. So a long trip gets its third or fourth day,
        and towns nobody can reach cost no searches."""
        order = sorted(places, key=lambda p: p.progress)
        links: Dict[Tuple[str, str], List[Leg]] = {}
        # place -> [(leg that got you there, how many trains it took)]
        reached: Dict[str, List[Tuple[Leg, int]]] = {p.key: [] for p in places}
        stats = {"train_searches": 0, "searches_answered": 0, "trains_seen": 0, "trains_confirmed": 0}
        buffer = datetime.timedelta(minutes=60)
        has_via = "VIA" in reached

        def trains_after(p: Place) -> int:
            """The fewest trains still needed from here."""
            return 0 if p.key == "D" else 2 if has_via and p.progress < 0.5 else 1

        for a in order:
            if a.key == "D":
                continue
            longest = datetime.timedelta(minutes=a.max_wait)
            queries = []
            for b in order:
                if not self._linked(a, b, has_via):
                    continue
                days: Set[datetime.date] = {day} if a.key == "O" else set()
                for leg, n in reached[a.key]:
                    # The last train allowed has to end at the destination.
                    if n + 1 + trains_after(b) <= max_legs:
                        lo, hi = (leg.arr + buffer).date(), (leg.arr + longest).date()
                        days |= {lo, hi}
                queries += [(b, src, dst, d) for src in a.stations for dst in b.stations for d in sorted(days)]
            results = await asyncio.gather(
                *(self.client.fetch_trains(src, dst, d.strftime("%d-%m-%Y"), quota) for _b, src, dst, d in queries), return_exceptions=True
            )
            stats["train_searches"] += len(queries)
            found: Dict[str, Dict[Tuple[str, str, str, datetime.datetime], Leg]] = {}
            seen = set()
            cached = getattr(self.client, "_cache", {})
            for (b, src, dst, d), res in zip(queries, results):
                if isinstance(res, Exception):
                    continue
                # An empty list means "no trains" or a failed call; only real answers are cached.
                if res or f"{src}:{dst}:{d:%d-%m-%Y}:{quota.upper()}" in cached:
                    stats["searches_answered"] += 1
                for t in res:
                    try:
                        dep = datetime.datetime.strptime(f"{t['doj']} {t['departure_time']}", "%d-%m-%Y %H:%M")
                    except (KeyError, ValueError):
                        continue
                    minutes = parse_duration_to_minutes(t.get("duration", ""))
                    if minutes <= 0:
                        continue
                    # A search can return trains of a nearby station: only the chosen one counts.
                    if (a.key == "VIA" and t["from_station"] not in a.stations) or (b.key == "VIA" and t["to_station"] not in b.stations):
                        continue
                    if (b.key, t["train_number"], dep) not in seen:
                        seen.add((b.key, t["train_number"], dep))
                        stats["trains_seen"] += 1
                        stats["trains_confirmed"] += _confirmed(t)
                    if _confirmed(t):
                        key = (t["train_number"], t["from_station"], t["to_station"], dep)
                        found.setdefault(b.key, {})[key] = Leg("train", a.key, b.key, dep, dep + datetime.timedelta(minutes=minutes), train=t)
            for b in order:
                if b.key not in found:
                    continue
                legs = list(found[b.key].values())
                if a.key == "O" or b.key == "D":
                    legs = self._one_boarding(legs, a, b)
                legs.sort(key=lambda l: l.dep)
                links[(a.key, b.key)] = legs
                for l in legs:
                    if a.key == "O":
                        reached[b.key].append((l, 1))
                        continue
                    used = [n for prev, n in reached[a.key]
                            if n < max_legs and prev.arr + buffer <= l.dep <= prev.arr + longest and self._walkable(prev, l)]
                    if used:
                        reached[b.key].append((l, min(used) + 1))
        logger.info("Train-only: %d train searches, %d linked pairs", stats["train_searches"], len(links))
        return links, stats

    @staticmethod
    def _one_boarding(legs: List[Leg], a: Place, b: Place) -> List[Leg]:
        """The same train can stop at several stations of a city. Keep one entry for it, at the
        station the traveller typed when that one has a seat, and a second one when another
        station has a clearly lower fare."""
        def rank(l: Leg) -> int:
            frm, to = l.train["from_station"], l.train["to_station"]
            return (a.stations.index(frm) if frm in a.stations else 99) + (b.stations.index(to) if to in b.stations else 99)

        same: Dict[Tuple[str, datetime.date], List[Leg]] = {}
        for l in legs:
            same.setdefault((l.train["train_number"], l.dep.date()), []).append(l)
        out = []
        for options in same.values():
            main = min(options, key=rank)
            cheap = min(options, key=lambda l: (l.fare, rank(l)))
            out.append(main)
            if cheap.fare + OTHER_STATION_SAVING <= main.fare:
                out.append(cheap)
        return out

    def _bus_options(self, bus: BusTimetable, a: Place, b: Place, lo: datetime.datetime, hi: datetime.datetime) -> List[Leg]:
        if not a.stops or not b.stops:
            return []
        sa, sb = _station(a.code), _station(b.code)
        expected = _km(sa, sb) if sa and sb else 0.0
        out = []
        for r in bus.rides(set(a.stops), set(b.stops), lo, hi):
            km = haversine_distance(bus.stop_lat[r.from_stop], bus.stop_lon[r.from_stop], bus.stop_lat[r.to_stop], bus.stop_lon[r.to_stop])
            if km < max(MIN_BUS_KM * 0.8, 0.6 * expected):
                continue
            if (r.arr - r.dep).total_seconds() / 60 < max(15.0, km * 60 / MAX_BUS_KMPH):
                continue
            out.append(Leg("bus", a.key, b.key, r.dep, r.arr, bus=r))
        return out

    @staticmethod
    def _walkable(prev: Leg, nxt: Leg) -> bool:
        """A change of trains must be at the same station, or another one in the same town
        with time to get across: a search can return a train to a nearby city's station."""
        a, b = prev.train["to_station"], nxt.train["from_station"]
        if a == b:
            return True
        sa, sb = _station(a), _station(b)
        if not sa or not sb or not sa.lat or not sb.lat:
            return False
        km = _km(sa, sb)
        return km <= 12 and (nxt.dep - prev.arr).total_seconds() / 60 >= 60 + 4 * km

    @staticmethod
    def _buffer(prev: Leg, nxt_mode: str, place: Place) -> int:
        """Minutes needed to change at a place."""
        if prev.mode == "train" and nxt_mode == "train":
            return 60  # trains run late; an hour at the same station is the least we suggest
        if prev.mode == "bus" and nxt_mode == "bus":
            return 20
        # Between the station and the bus stand.
        km = place.stops.get(prev.bus.to_stop, 2.0) if prev.mode == "bus" else 2.0
        return int(max(45, 30 + km * 4))

    # ---------- the search ----------

    async def search(self, origin_code: str, dest_code: str, doj: str, quota: str = "GN", mode: str = "mixed", max_legs: int = MAX_LEGS,
                     via: Optional[str] = None, via_city: bool = False, more_towns: Sequence[str] = ()) -> Dict[str, Any]:
        """via: train-only journeys of 3 or more trains that change at this station (two-train ones
        come from via.py). via_city: any station of that city will do.
        more_towns: stations to change at on top of the usual ones."""
        origin_code, dest_code = origin_code.upper(), dest_code.upper()
        via = via.upper() if via else None
        mode = "trains" if via else mode if mode in ("emergency", "trains") else "mixed"
        max_legs = max(2, min(MAX_LEGS, int(max_legs or MAX_LEGS)))
        day = datetime.datetime.strptime(doj, "%d-%m-%Y").date()
        if not _station(origin_code) or not _station(dest_code) or (via and not _station(via)):
            return {"mode": mode, "journeys": [], "places": [], "bus_data_available": False}

        # "trains": train-only journeys with 2 to 5 legs where every train has a confirmed seat.
        bus = None if mode == "trains" else await asyncio.to_thread(get_bus_timetable)
        if via:
            places = self._via_places(origin_code, via, dest_code, via_city)
        else:
            places = await asyncio.to_thread(self._places, bus, origin_code, dest_code, mode == "trains", more_towns)
        by_key = {p.key: p for p in places}
        order = sorted(places, key=lambda p: p.progress)
        if mode == "trains":
            trains, stats = await self._onward_trains(places, day, quota, max_legs)
        else:
            trains, stats = await self._train_links(places, day, quota, mode)

        start_lo = datetime.datetime.combine(day, datetime.time())
        start_hi = start_lo + datetime.timedelta(hours=23, minutes=59)
        # Nothing that has already left. "Reach anyhow" also leaves time to get to the station.
        lead = datetime.timedelta(minutes=EMERGENCY_LEAD_MIN if mode == "emergency" else 0)
        start_lo = max(start_lo, now_ist().replace(tzinfo=None) + lead)

        # Every link, sorted by departure, worked out once per pair of places.
        horizon_lo = start_lo
        trip_km = _km(_station(origin_code), _station(dest_code))
        horizon_hi = datetime.datetime.combine(day, datetime.time()) + datetime.timedelta(days=2 + int((trip_km / 45) // 24))
        links: Dict[Tuple[str, str], List[Leg]] = {}
        for a in order:
            for b in order:
                if b.progress <= a.progress or a.key == "D":
                    continue
                lst = list(trains.get((a.key, b.key), []))
                if bus:
                    lst += self._bus_options(bus, a, b, horizon_lo, horizon_hi)
                if lst:
                    lst.sort(key=lambda l: l.dep)
                    links[(a.key, b.key)] = lst
        link_deps = {k: [l.dep for l in v] for k, v in links.items()}
        buses = {}
        for k, v in links.items():
            only = [l for l in v if l.mode == "bus"]
            buses[k] = ([l.dep for l in only], only)

        # The best ways on from a leg, with exactly k more legs that include the given kinds:
        # every one that no other beats on both arrival time and train fare. So the quickest, the
        # cheapest and the good trades between them are all kept. Keeping only the earliest
        # arrival at each town would be quicker but can strand you: reaching Kota at 16:00 means
        # too long a wait for the 05:45, reaching it at 02:00 doesn't. What can follow depends
        # only on the leg itself, so each is worked out once.
        # A way is (arrival, fare of its trains, (first leg, the way after it)).
        onward: Dict[Tuple[int, int, frozenset, bool], List[Way]] = {}
        shortest = datetime.timedelta(minutes=20)  # bus to bus
        end_here: List[Way] = [(None, 0, None)]

        def best_onward(leg: Leg, k: int, need: frozenset, sure: bool) -> List[Way]:
            """sure: use only trains with a confirmed seat."""
            if k == 0:
                return end_here if leg.to == "D" and not need else []
            if leg.to == "D" or len(need) > k:
                return []
            memo = (id(leg), k, need, sure)
            if memo in onward:
                return onward[memo]
            a, best = by_key[leg.to], Front()
            hi = leg.arr + datetime.timedelta(minutes=a.max_wait)
            ready = {m: leg.arr + datetime.timedelta(minutes=self._buffer(leg, m, a)) for m in ("train", "bus")}
            for b in order:
                lst = links.get((a.key, b.key))
                if not lst or (k == 1) != (b.key == "D"):
                    continue
                for i in range(bisect_left(link_deps[(a.key, b.key)], leg.arr + shortest), len(lst)):
                    c = lst[i]
                    if c.dep > hi:
                        break
                    if c.dep < ready[c.mode] or (sure and not c.sure) or best.beats(c.arr, c.fare):
                        continue
                    if leg.mode == "train" and c.mode == "train" and not self._walkable(leg, c):
                        continue
                    for arr, fare, path in best_onward(c, k - 1, need - {c.mode}, sure):
                        best.add(arr or c.arr, c.fare + fare, (c, path))
            onward[memo] = best.ways
            return best.ways

        # First legs: every train or bus leaving the start on the day. Buses to the same place
        # are thinned to one per half hour (the one that arrives first), which keeps the search fast.
        o = by_key["O"]
        firsts: List[Leg] = []
        for p in order:
            if p.key == "O":
                continue
            slots: Dict[Tuple[str, int], Leg] = {}
            for l in links.get(("O", p.key), []):
                if not (start_lo <= l.dep <= start_hi):
                    continue
                if l.mode == "train":
                    firsts.append(l)
                    continue
                slot = (l.mode, int(l.dep.timestamp() // 1800))
                if slot not in slots or l.arr < slots[slot].arr:
                    slots[slot] = l
            firsts += slots.values()

        found: Dict[str, List[Leg]] = {}
        both = frozenset(("train", "bus")) if mode == "mixed" else frozenset()
        # Mixed journeys may use waitlisted trains, but one of those must not hide a journey
        # where every train is confirmed, so look for those on their own as well.
        for sure in ((False, True) if mode == "mixed" else (False,)):
            for first in firsts:
                if sure and not first.sure:
                    continue
                for k in range(0 if mode == "emergency" else 2 if via else 1, max_legs):
                    for _arr, _fare, path in best_onward(first, k, both - {first.mode}, sure):
                        legs = [first]
                        while path:
                            legs.append(path[0])
                            path = path[1]
                        found["|".join(l.ident() for l in legs)] = legs

        kept = self._undominated(list(found.values()), by_size=mode == "trains")
        journeys, left_out = self._thin([self._journey(legs, by_key, bus, quota, mode, buses) for legs in kept])
        journeys.sort(key=lambda j: j["score"])
        if len(journeys) > MAX_RESULTS:
            # The cheapest of each number of legs always stays.
            cheap: Dict[int, Dict[str, Any]] = {}
            for j in sorted((j for j in journeys if j["train_fare"] and j["all_trains_confirmed"]), key=lambda j: j["train_fare"]):
                cheap.setdefault(j["leg_count"], j)
            keep = {j["id"] for j in cheap.values()}
            room = MAX_RESULTS - len(keep)
            others = [j for j in journeys if j["id"] not in keep][:room]
            left_out += len(journeys) - len(others) - len(keep)
            journeys = sorted(others + list(cheap.values()), key=lambda j: j["score"])
        for i, j in enumerate(journeys):
            j["rank"] = i + 1

        return {
            "mode": mode,
            "journeys": journeys,
            "places": [
                {"code": p.code, "name": _station(p.code).name if _station(p.code) else p.code, "city": p.city, "bus_stops": len(p.stops)}
                for p in order if p.key not in ("O", "D", "VIA")
            ],
            "bus_data_available": bus is not None,
            # What was checked, so the page can say why nothing was found.
            "checked": dict(stats, towns=len({p.code for p in order if p.key not in ("O", "D", "VIA")}), left_out=left_out),
            "bus_stops_near_origin": len(o.stops),
            "bus_stops_near_destination": len(by_key["D"].stops),
            "source": {
                "name": bus.source.get("name") if bus else None,
                "url": bus.source.get("url") if bus else None,
                "updated": (bus.source.get("catalog_generated") or bus.generated) if bus else None,
            },
        }

    # ---------- shaping results ----------

    @staticmethod
    def _undominated(found: List[List[Leg]], by_size: bool = False) -> List[List[Leg]]:
        """Drop a journey when another leaves no earlier, arrives no later, costs no more, uses no
        more legs and is at least as sure (confirmed trains, no more buses).

        by_size compares journeys only with others of the same number of trains. The traveller
        picks that number (Max trains 3, 4 or 5), so a 4-train journey is listed even when a
        3-train one is just as good."""
        rows = [(l[-1].arr, len(l), sum(x.fare for x in l), -l[0].dep.timestamp(), not all(x.sure for x in l),
                 sum(x.mode == "bus" for x in l), i) for i, l in enumerate(found)]
        rows.sort()
        keep: Dict[int, List[Tuple]] = {}
        out = []
        for r in rows:
            rivals = keep.get(r[1], []) if by_size else [k for n, ks in keep.items() if n <= r[1] for k in ks]
            if any(k[2] <= r[2] and k[3] <= r[3] and k[4] <= r[4] and k[5] <= r[5] for k in rivals):
                continue
            keep.setdefault(r[1], []).append(r)
            out.append(found[r[6]])
        return out

    @staticmethod
    def _thin(keep: List[Dict[str, Any]]) -> Tuple[List[Dict[str, Any]], int]:
        """Keep a few journeys built on the same trains, so the list isn't one train with many
        buses. Also returns how many were left out."""
        per_backbone: Dict[str, int] = {}
        out = []
        bus_only = left = 0
        for j in sorted(keep, key=lambda j: j["score"]):
            if not j["train_legs"]:
                bus_only += 1
                if bus_only > MAX_BUS_ONLY:
                    left += 1
                    continue
            trains = ",".join(l["train_no"] for l in j["legs"] if l["mode"] == "train")
            backbone = trains or j["pattern"] + j["dep"][:13]
            if per_backbone.get(backbone, 0) >= MAX_PER_BACKBONE:
                left += 1
                continue
            per_backbone[backbone] = per_backbone.get(backbone, 0) + 1
            out.append(j)
        return out, left

    def _journey(self, legs: List[Leg], places: Dict[str, Place], bus: Optional[BusTimetable], quota: str, mode: str, buses: Dict[Tuple[str, str], Tuple[List, List[Leg]]]) -> Dict[str, Any]:
        out_legs = []
        for i, l in enumerate(legs):
            if l.mode == "train":
                out_legs.append(self._train_leg(l, quota))
            else:
                out_legs.append(self._bus_leg(l, places, bus, legs[i + 1] if i + 1 < len(legs) else None, buses[(l.frm, l.to)]))
        changes = []
        for i in range(len(legs) - 1):
            a, b = legs[i], legs[i + 1]
            p = places[a.to]
            gap_km, stop_name = 0.0, None
            if a.mode != b.mode and bus:
                stop = a.bus.to_stop if a.mode == "bus" else b.bus.from_stop
                gap_km = round(p.stops.get(stop, 2.0), 1)
                stop_name = _title(bus.stop_names[stop])
            elif a.mode == "train" and a.train["to_station"] != b.train["from_station"]:
                sa, sb = _station(a.train["to_station"]), _station(b.train["from_station"])
                gap_km = round(_km(sa, sb), 1) if sa and sb else 0.0
            wait = (b.dep - a.arr).total_seconds() / 60
            changes.append({
                "code": p.code,
                "city": p.city,
                "name": _station(p.code).name if _station(p.code) else p.code,
                "from_mode": a.mode,
                "to_mode": b.mode,
                "wait_minutes": int(wait),
                "wait_str": _fmt_dur(wait),
                "transfer_km": gap_km,
                "bus_stop": stop_name,
            })
        trains = [x for x in out_legs if x["mode"] == "train"]
        total = int((legs[-1].arr - legs[0].dep).total_seconds() / 60)
        all_conf = bool(trains) and all(x["seat_kind"] == "CONFIRMED" for x in trains)
        fare = sum(x["best_fare"] for x in trains) if trains and all(x["best_fare"] > 0 for x in trains) else 0
        n_bus = sum(1 for x in out_legs if x["mode"] == "bus")
        # Ranking: journey time, plus a cost for each change, bus leg and unconfirmed train.
        # In an emergency a bus seat can't be confirmed, so buses rank below confirmed trains.
        score = total + CHANGE_PENALTY_MIN * len(changes) + (90 if mode == "emergency" else 20) * n_bus
        score += sum(0 if x["seat_kind"] == "CONFIRMED" else 240 if x["seat_kind"] == "RAC" else 600 for x in trains)
        return {
            "id": "J-" + "-".join(l.ident() for l in legs),
            "pattern": "_".join(x["mode"].upper() for x in out_legs),
            "modes": [x["mode"] for x in out_legs],
            "leg_count": len(out_legs),
            "change_count": len(changes),
            "legs": out_legs,
            "changes": changes,
            "dep": out_legs[0]["dep"],
            "arr": out_legs[-1]["arr"],
            "total_minutes": total,
            "total_str": _fmt_dur(total),
            "train_fare": fare,
            "all_trains_confirmed": all_conf,
            "has_bus": n_bus > 0,
            "bus_legs": n_bus,
            "train_legs": len(trains),
            "score": round(score, 1),
            "rank": 0,
        }

    def _train_leg(self, l: Leg, quota: str) -> Dict[str, Any]:
        t = l.train
        fares = t.get("fares_by_class") or {}
        av = t.get("availability") or {}
        conf_classes = [c for c, i in av.items() if i.get("is_available")]
        pick = [c for c in conf_classes if fares.get(c)] or [c for c in fares]
        best_cls = min(pick, key=lambda c: fares.get(c, 1e9)) if pick else None
        st_from, st_to = _station(t["from_station"]), _station(t["to_station"])
        return {
            "mode": "train",
            "train_no": t["train_number"],
            "train_name": t["train_name"],
            "category": classify_train(t["train_number"], t["train_name"]),
            "from": t["from_station"],
            "to": t["to_station"],
            "from_name": st_from.name if st_from else t["from_station"],
            "to_name": st_to.name if st_to else t["to_station"],
            "dep": l.dep.strftime("%Y-%m-%dT%H:%M"),
            "arr": l.arr.strftime("%Y-%m-%dT%H:%M"),
            "duration": _fmt_dur((l.arr - l.dep).total_seconds() / 60),
            "seats": {c: i.get("raw_status") for c, i in av.items() if i.get("raw_status")},
            "chances": {c: i.get("prediction") for c, i in av.items() if i.get("prediction") and i.get("is_waitlist")},
            "fares": fares,
            "best_fare": fares.get(best_cls, 0) if best_cls else 0,
            "best_class": best_cls,
            "confirmed_classes": conf_classes,
            "booking_link": generate_irctc_link(t["train_number"], l.dep.strftime("%d-%m-%Y"), t["from_station"], t["to_station"], best_cls or "SL", quota),
            "seat_kind": _seat_kind(t),
        }

    def _bus_leg(self, l: Leg, places: Dict[str, Place], bus: BusTimetable, nxt: Optional[Leg], same_way: Tuple[List, List[Leg]]) -> Dict[str, Any]:
        r = l.bus
        info = bus.trip_info(r.trip)
        a, b = places[l.frm], places[l.to]
        # Backup buses: later buses on the same stretch that still make the next leg.
        latest = (nxt.dep - datetime.timedelta(minutes=30)) if nxt else r.arr + datetime.timedelta(hours=4)
        backups, seen = [], {(r.dep, r.trip)}
        deps, options = same_way
        for alt in options[bisect_left(deps, r.dep + datetime.timedelta(minutes=10)):]:
            if len(backups) == 3 or alt.dep > r.dep + datetime.timedelta(hours=6):
                break
            if alt.arr > latest or (alt.dep, alt.bus.trip) in seen:
                continue
            seen.add((alt.dep, alt.bus.trip))
            backups.append(alt)
        return {
            "mode": "bus",
            **info,
            "route_name": _title(info["route_name"]),
            "from_stop": _title(bus.stop_names[r.from_stop]),
            "to_stop": _title(bus.stop_names[r.to_stop]),
            "from_city": a.city,
            "to_city": b.city,
            "dep": l.dep.strftime("%Y-%m-%dT%H:%M"),
            "arr": l.arr.strftime("%Y-%m-%dT%H:%M"),
            "duration": _fmt_dur((l.arr - l.dep).total_seconds() / 60),
            "seat_kind": "NOT_LIVE",
            "private_link": redbus_link(a.city, b.city, l.dep.date()),
            "backups": [
                {
                    "dep": x.dep.strftime("%Y-%m-%dT%H:%M"),
                    "arr": x.arr.strftime("%Y-%m-%dT%H:%M"),
                    "operator": bus.trip_info(x.bus.trip)["operator"],
                    "from_stop": _title(bus.stop_names[x.bus.from_stop]),
                }
                for x in backups
            ],
        }
