"""
Train + Bus journey finder.

Same idea as the train route finder (one change at a junction), but the change is between a
train and a government bus:
  * Train then bus: a train to a town, then a bus on to your destination.
  * Bus then train: a bus to a railway town, then a train on.
  * Bus all the way: a direct government bus, when one runs.

Train legs use the same live seat and fare data as the rest of the app. Bus legs come from
published state transport timetables (see bus.py): no live seats, no fares.
"""

import asyncio
import datetime
import logging
import math
from typing import Any, Dict, List, Optional, Set, Tuple

try:
    from app.bus import BusDeparture, BusTimetable, get_bus_timetable, redbus_link
    from app.client import AsyncTrainClient
    from app.engine import generate_irctc_link, parse_duration_to_minutes
    from app.rail_metadata import classify_train
    from app.stations import STATIONS_BY_CODE, get_cluster_station_codes, haversine_distance
except ImportError:
    from backend.app.bus import BusDeparture, BusTimetable, get_bus_timetable, redbus_link
    from backend.app.client import AsyncTrainClient
    from backend.app.engine import generate_irctc_link, parse_duration_to_minutes
    from backend.app.rail_metadata import classify_train
    from backend.app.stations import STATIONS_BY_CODE, get_cluster_station_codes, haversine_distance

logger = logging.getLogger("IrctcAgent.TrainBus")

MAX_HUBS_PER_SIDE = 5
MAX_DETOUR = 1.45
MIN_BUS_KM = 30.0       # shorter bus legs are local hops, not a real change
MAX_BUS_KM = 420.0
MIN_TRAIN_KM = 40.0
MAX_BUS_KMPH = 70.0     # straight-line speed; anything faster is a timetable error
MAX_WAIT_MIN = 6 * 60   # longest sensible wait between the train and the bus


def _station(code: str):
    return STATIONS_BY_CODE.get((code or "").upper())


def _city(code: str) -> str:
    s = _station(code)
    return (s.city or s.name).strip() if s else code


def _title(x: str) -> str:
    """Bus timetables often SHOUT ("CHARBAGH"); show them like the rest of the app."""
    return x.title() if x.isupper() else x


def _transfer_minutes(km_apart: float) -> int:
    """Time to get between the station and the bus stand, plus a margin to buy a ticket."""
    return int(max(45, 30 + km_apart * 4))


def _seat_kind(train: Dict[str, Any]) -> str:
    av = train.get("availability") or {}
    if any(c.get("is_available") for c in av.values()):
        return "CONFIRMED"
    if any(c.get("is_rac") for c in av.values()):
        return "RAC"
    if any(c.get("is_waitlist") for c in av.values()):
        return "WAITLIST"
    return "UNKNOWN"


def _ride_km(bus: BusTimetable, r: BusDeparture) -> float:
    return haversine_distance(bus.stop_lat[r.from_stop], bus.stop_lon[r.from_stop], bus.stop_lat[r.to_stop], bus.stop_lon[r.to_stop])


def _real_ride(bus: BusTimetable, r: BusDeparture, expected_km: float) -> bool:
    """Skip buses that only cover a small part of the gap (a hop between two nearby stops), and
    timetable rows whose times can't be right (faster than a bus can go)."""
    km = _ride_km(bus, r)
    if km < max(MIN_BUS_KM * 0.8, 0.6 * expected_km):
        return False
    minutes = (r.arr - r.dep).total_seconds() / 60
    return minutes >= max(15.0, km * 60 / MAX_BUS_KMPH)


def _fmt_dur(minutes: int) -> str:
    h, m = divmod(max(0, int(minutes)), 60)
    return f"{h}h {m:02d}m" if h else f"{m}m"


class TrainBusPlanner:
    def __init__(self, client: AsyncTrainClient):
        self.client = client

    # ---------- choosing change towns ----------

    def _rank_hubs(
        self,
        bus: BusTimetable,
        candidate_stops: Dict[int, int],
        origin_code: str,
        dest_code: str,
        bus_side: str,  # "end" = bus is the second leg, "start" = bus is the first leg
    ) -> List[Tuple[str, List[int], float]]:
        """Pick the railway towns where a train and a bus meet, best first.

        Returns (station code, bus stops at that station, detour ratio).
        """
        o, d = _station(origin_code), _station(dest_code)
        if not o or not d:
            return []
        direct = haversine_distance(o.lat, o.lon, d.lat, d.lon)
        if direct < 40:
            return []
        own = set(get_cluster_station_codes(origin_code)) | set(get_cluster_station_codes(dest_code))

        hubs: Dict[str, Dict[str, Any]] = {}
        for stop, n_patterns in candidate_stops.items():
            hit = bus.station_for_stop(stop)
            if not hit:
                continue
            code, _km = hit
            if code in own:
                continue
            s = _station(code)
            if not s:
                continue
            d_os = haversine_distance(o.lat, o.lon, s.lat, s.lon)
            d_sd = haversine_distance(s.lat, s.lon, d.lat, d.lon)
            train_km, bus_km = (d_os, d_sd) if bus_side == "end" else (d_sd, d_os)
            if train_km < MIN_TRAIN_KM or not (MIN_BUS_KM <= bus_km <= MAX_BUS_KM):
                continue
            detour = (d_os + d_sd) / direct
            if detour > MAX_DETOUR:
                continue
            h = hubs.setdefault(code, {"stops": [], "patterns": 0, "detour": detour, "junction": s.is_major_junction})
            h["stops"].append(stop)
            h["patterns"] += n_patterns

        def score(item):
            code, h = item
            # Low detour, many buses, big junctions (more trains stop there).
            return h["detour"] - 0.05 * math.log1p(h["patterns"]) - (0.12 if h["junction"] else 0)

        ranked = sorted(hubs.items(), key=score)
        # One hub per city: skip a second station in the same town.
        out, seen_cities = [], set()
        for code, h in ranked:
            city = _city(code).lower()
            if city in seen_cities:
                continue
            seen_cities.add(city)
            out.append((code, h["stops"], round(h["detour"], 3)))
            if len(out) >= MAX_HUBS_PER_SIDE:
                break
        return out

    # ---------- building results ----------

    def _train_leg(self, t: Dict[str, Any], dep: datetime.datetime, arr: datetime.datetime, quota: str) -> Dict[str, Any]:
        fares = t.get("fares_by_class") or {}
        best_cls = min(fares, key=fares.get) if fares else None
        return {
            "mode": "train",
            "train_no": t["train_number"],
            "train_name": t["train_name"],
            "category": classify_train(t["train_number"], t["train_name"]),
            "from": t["from_station"],
            "to": t["to_station"],
            "from_name": _station(t["from_station"]).name if _station(t["from_station"]) else t["from_station"],
            "to_name": _station(t["to_station"]).name if _station(t["to_station"]) else t["to_station"],
            "dep": dep.strftime("%Y-%m-%dT%H:%M"),
            "arr": arr.strftime("%Y-%m-%dT%H:%M"),
            "duration": _fmt_dur((arr - dep).total_seconds() / 60),
            "seats": {c: i.get("raw_status") for c, i in (t.get("availability") or {}).items() if i.get("raw_status")},
            "fares": fares,
            "best_fare": fares.get(best_cls, 0) if best_cls else 0,
            "best_class": best_cls,
            "booking_link": generate_irctc_link(
                t["train_number"], dep.strftime("%d-%m-%Y"), t["from_station"], t["to_station"], best_cls or "SL", quota
            ),
            "seat_kind": _seat_kind(t),
        }

    def _bus_leg(self, bus: BusTimetable, r: BusDeparture, from_city: str, to_city: str) -> Dict[str, Any]:
        info = bus.trip_info(r.trip)
        return {
            "mode": "bus",
            **info,
            "route_name": _title(info["route_name"]),
            "from_stop": _title(bus.stop_names[r.from_stop]),
            "to_stop": _title(bus.stop_names[r.to_stop]),
            "dep": r.dep.strftime("%Y-%m-%dT%H:%M"),
            "arr": r.arr.strftime("%Y-%m-%dT%H:%M"),
            "duration": _fmt_dur((r.arr - r.dep).total_seconds() / 60),
            "private_link": redbus_link(from_city, to_city, r.dep.date()),
        }

    # ---------- the search ----------

    async def search(self, origin_code: str, dest_code: str, doj: str, quota: str = "GN") -> Dict[str, Any]:
        origin_code, dest_code = origin_code.upper(), dest_code.upper()
        day = datetime.datetime.strptime(doj, "%d-%m-%Y").date()
        bus = await asyncio.to_thread(get_bus_timetable)
        if bus is None:
            return {"journeys": [], "hubs": [], "bus_data_available": False}

        near_o = await asyncio.to_thread(bus.stops_near_station, origin_code)
        near_d = await asyncio.to_thread(bus.stops_near_station, dest_code)

        # Change towns, found from the bus network itself.
        tb_hubs = self._rank_hubs(bus, await asyncio.to_thread(bus.inbound_stops, set(near_d)), origin_code, dest_code, "end") if near_d else []
        bt_hubs = self._rank_hubs(bus, await asyncio.to_thread(bus.onward_stops, set(near_o)), origin_code, dest_code, "start") if near_o else []

        o_stations = get_cluster_station_codes(origin_code)
        d_stations = get_cluster_station_codes(dest_code)
        next_day = (day + datetime.timedelta(days=1)).strftime("%d-%m-%Y")

        # Ask for trains to and from every change town at once.
        queries: List[Tuple[str, str, str, str, str]] = []  # (kind, hub, src, dst, date)
        for hub, _stops, _det in tb_hubs:
            for src in o_stations:
                for hs in get_cluster_station_codes(hub):
                    queries.append(("TB", hub, src, hs, doj))
        for hub, _stops, _det in bt_hubs:
            for hs in get_cluster_station_codes(hub):
                for dst in d_stations:
                    queries.append(("BT", hub, hs, dst, doj))
                    queries.append(("BT", hub, hs, dst, next_day))
        results = await asyncio.gather(*(self.client.fetch_trains(q[2], q[3], q[4], quota) for q in queries), return_exceptions=True)
        trains_by: Dict[Tuple[str, str], List[Dict[str, Any]]] = {}
        for q, res in zip(queries, results):
            if isinstance(res, Exception) or not res:
                continue
            trains_by.setdefault((q[0], q[1]), []).extend(res)

        journeys: List[Dict[str, Any]] = []
        o_city, d_city = _city(origin_code), _city(dest_code)

        def timing(t: Dict[str, Any]) -> Optional[Tuple[datetime.datetime, datetime.datetime]]:
            try:
                dep = datetime.datetime.strptime(f"{t['doj']} {t['departure_time']}", "%d-%m-%Y %H:%M")
            except (KeyError, ValueError):
                return None
            return dep, dep + datetime.timedelta(minutes=parse_duration_to_minutes(t.get("duration", "")))

        # Train, then bus.
        o_stn, d_stn = _station(origin_code), _station(dest_code)

        def km_between(code_a: str, stn_b) -> float:
            a = _station(code_a)
            return haversine_distance(a.lat, a.lon, stn_b.lat, stn_b.lon) if a and stn_b else 0.0

        for hub, stops, detour in tb_hubs:
            hub_stops = set(stops)
            seen_trains = set()
            gap = km_between(hub, d_stn)
            for t in trains_by.get(("TB", hub), []):
                tm = timing(t)
                if not tm or t["train_number"] in seen_trains:
                    continue
                dep, arr = tm
                best: Optional[Tuple[BusDeparture, int]] = None
                for r in bus.rides(hub_stops, set(near_d), arr + datetime.timedelta(minutes=45), arr + datetime.timedelta(minutes=MAX_WAIT_MIN)):
                    if not _real_ride(bus, r, gap):
                        continue
                    st = bus.station_for_stop(r.from_stop)
                    gap_km = st[1] if st else 2.0
                    if r.dep < arr + datetime.timedelta(minutes=_transfer_minutes(gap_km)):
                        continue
                    if best is None or r.arr < best[0].arr:
                        best = (r, gap_km)
                if not best:
                    continue
                seen_trains.add(t["train_number"])
                r, gap_km = best
                journeys.append(self._journey("TRAIN_BUS", hub, detour, self._train_leg(t, dep, arr, quota),
                                              self._bus_leg(bus, r, _city(hub), d_city), dep, r.arr,
                                              int((r.dep - arr).total_seconds() / 60), gap_km, _transfer_minutes(gap_km)))

        # Bus, then train.
        for hub, stops, detour in bt_hubs:
            hub_stops = set(stops)
            seen_trains = set()
            gap = km_between(hub, o_stn)
            for t in trains_by.get(("BT", hub), []):
                tm = timing(t)
                if not tm or t["train_number"] + t["doj"] in seen_trains:
                    continue
                dep, arr = tm
                # The bus has to leave on the journey date and reach the town in time.
                lo = max(datetime.datetime.combine(day, datetime.time()), dep - datetime.timedelta(hours=14))
                hi = datetime.datetime.combine(day, datetime.time(23, 59))
                best = None
                for r in bus.rides(set(near_o), hub_stops, lo, hi):
                    if not _real_ride(bus, r, gap):
                        continue
                    st = bus.station_for_stop(r.to_stop)
                    gap_km = st[1] if st else 2.0
                    need = _transfer_minutes(gap_km)
                    if r.arr > dep - datetime.timedelta(minutes=need):
                        continue
                    if (dep - r.arr).total_seconds() / 60 > MAX_WAIT_MIN:
                        continue
                    if best is None or r.dep > best[0].dep:
                        best = (r, gap_km)
                if not best:
                    continue
                seen_trains.add(t["train_number"] + t["doj"])
                r, gap_km = best
                journeys.append(self._journey("BUS_TRAIN", hub, detour, self._bus_leg(bus, r, o_city, _city(hub)),
                                              self._train_leg(t, dep, arr, quota), r.dep, arr,
                                              int((dep - r.arr).total_seconds() / 60), gap_km, _transfer_minutes(gap_km)))

        # Bus all the way (government buses).
        direct_buses = []
        if near_o and near_d:
            start = datetime.datetime.combine(day, datetime.time())
            seen = set()
            for r in sorted(bus.rides(set(near_o), set(near_d), start, start + datetime.timedelta(hours=23, minutes=59)), key=lambda x: x.dep):
                key = (r.dep, bus.trip_route[r.trip])
                if key in seen or not _real_ride(bus, r, km_between(origin_code, d_stn)):
                    continue
                seen.add(key)
                direct_buses.append(r)
        for r in direct_buses[:12]:
            leg = self._bus_leg(bus, r, o_city, d_city)
            journeys.append({
                "id": f"BUS-{r.trip}-{r.dep:%Y%m%d%H%M}",
                "kind": "BUS_ONLY",
                "hub": None,
                "legs": [leg],
                "dep": leg["dep"],
                "arr": leg["arr"],
                "total_minutes": int((r.arr - r.dep).total_seconds() / 60),
                "total_str": _fmt_dur((r.arr - r.dep).total_seconds() / 60),
                "wait_minutes": 0,
                "train_fare": 0,
                "seat_kind": "BUS",
            })

        order = {"CONFIRMED": 0, "RAC": 1, "WAITLIST": 2, "UNKNOWN": 3, "BUS": 1}
        journeys.sort(key=lambda j: (order.get(j["seat_kind"], 3), j["total_minutes"]))

        return {
            "journeys": journeys[:60],
            "hubs": [
                {"code": h, "name": _station(h).name if _station(h) else h, "city": _city(h), "side": side}
                for side, lst in (("TRAIN_BUS", tb_hubs), ("BUS_TRAIN", bt_hubs)) for h, _s, _d in lst
            ],
            "bus_data_available": True,
            "bus_stops_near_origin": len(near_o),
            "bus_stops_near_destination": len(near_d),
            "source": {
                "name": bus.source.get("name"),
                "url": bus.source.get("url"),
                "updated": bus.source.get("catalog_generated") or bus.generated,
            },
        }

    def _journey(self, kind, hub, detour, leg1, leg2, start, end, wait, gap_km, transfer_mins) -> Dict[str, Any]:
        train = leg1 if leg1["mode"] == "train" else leg2
        hub_stn = _station(hub)
        total = int((end - start).total_seconds() / 60)
        return {
            "id": f"{kind}-{hub}-{train['train_no']}-{leg1['dep']}",
            "kind": kind,
            "hub": {
                "code": hub,
                "name": hub_stn.name if hub_stn else hub,
                "city": _city(hub),
                "bus_stop": leg2["from_stop"] if leg2["mode"] == "bus" else leg1["to_stop"],
                "transfer_km": gap_km,
                "transfer_minutes": transfer_mins,
                "detour": detour,
            },
            "legs": [leg1, leg2],
            "dep": leg1["dep"],
            "arr": leg2["arr"],
            "total_minutes": total,
            "total_str": _fmt_dur(total),
            "wait_minutes": wait,
            "wait_str": _fmt_dur(wait),
            "train_fare": train["best_fare"],
            "seat_kind": train["seat_kind"],
        }
