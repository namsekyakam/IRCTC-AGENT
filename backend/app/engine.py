"""
Universal Asynchronous Search Pipeline for Indian Railways.
Provides both direct execution and real-time streaming (SSE) search with dynamic hub discovery.
"""

import asyncio
import datetime
import logging
import re
from bisect import bisect_left
from typing import Any, AsyncGenerator, Dict, List, Optional, Tuple

try:
    from app.client import AsyncTrainClient
    from app.corridor import CorridorHub, select_change_stations
    from app.dedup import (
        CleanItinerary,
        NormalizedLeg,
    )
    from app.scorer import ItineraryScorer
    from app.stations import (
        STATIONS_BY_CODE,
        get_cluster_station_codes,
        haversine_distance,
    )
    from app.rail_metadata import classify_train
except ImportError:
    from backend.app.client import AsyncTrainClient
    from backend.app.corridor import CorridorHub, select_change_stations
    from backend.app.dedup import (
        CleanItinerary,
        NormalizedLeg,
    )
    from backend.app.scorer import ItineraryScorer
    from backend.app.stations import (
        STATIONS_BY_CODE,
        get_cluster_station_codes,
        haversine_distance,
    )
    from backend.app.rail_metadata import classify_train

try:
    from app.timeutil import now_ist
except ImportError:
    from backend.app.timeutil import now_ist

logger = logging.getLogger("IrctcAgent.Engine")


def parse_duration_to_minutes(dur_str: str) -> int:
    """Parse duration strings like '18h 45m', '8h', '45m' into integer minutes."""
    if not dur_str:
        return 0
    hours = 0
    minutes = 0
    h_match = re.search(r"(\d+)\s*h", dur_str, re.IGNORECASE)
    m_match = re.search(r"(\d+)\s*m", dur_str, re.IGNORECASE)
    if h_match:
        hours = int(h_match.group(1))
    if m_match:
        minutes = int(m_match.group(1))
    if not h_match and not m_match:
        colon_match = re.match(r"^(\d{1,2}):(\d{2})$", dur_str.strip())
        if colon_match:
            hours = int(colon_match.group(1))
            minutes = int(colon_match.group(2))
    return hours * 60 + minutes


def normalize_date_ddmmyyyy(date_str: str) -> str:
    """Normalizes any date string (YYYY-MM-DD, DD-MM-YYYY, YYYY/MM/DD, DD/MM/YYYY) into DD-MM-YYYY."""
    if not date_str:
        return now_ist().strftime("%d-%m-%Y")
    clean = str(date_str).strip().replace("/", "-")
    parts = clean.split("-")
    if len(parts) == 3:
        if len(parts[0]) == 4:  # YYYY-MM-DD
            return f"{parts[2].zfill(2)}-{parts[1].zfill(2)}-{parts[0]}"
        elif len(parts[2]) == 4:  # DD-MM-YYYY
            return f"{parts[0].zfill(2)}-{parts[1].zfill(2)}-{parts[2]}"
    return clean


def generate_irctc_link(
    train_no: str,
    doj: str,
    src: str,
    dest: str,
    cls: str = "3A",
    quota: str = "GN",
    boarding_stn: Optional[str] = None
) -> str:
    """Constructs official direct IRCTC e-ticketing URL with pre-filled journey details."""
    clean_doj = normalize_date_ddmmyyyy(doj)
    parts = clean_doj.split("-")
    dt_compact = f"{parts[2]}{parts[1]}{parts[0]}" if len(parts) == 3 else clean_doj
    clean_no = "".join(filter(str.isdigit, str(train_no))) or str(train_no)
    url = f"https://www.irctc.co.in/nget/booking?trainNo={clean_no}&date={dt_compact}&from={src}&to={dest}&class={cls}&quota={quota}"
    if boarding_stn and boarding_stn != src:
        url += f"&boardingStn={boarding_stn}"
    return url


MAX_CITY_STATIONS = 6      # stations of the starting city to look from
MIN_CHANGE = 60            # trains run late; an hour at the same station is the least we suggest
MAX_CHANGE = 12 * 60
OTHER_STATION_SAVING = 50  # rupees another station of the city must save to be suggested
MAX_SAME_TRAIN_HALT = 60   # the same number leaving within this time is the same train going on
MAX_SPLIT_STOPS = 14       # stops tried when splitting one train into two tickets
MAX_CONNECTIONS = 400      # one-change journeys sent to the page; the page says when there were more
MAX_CONFIRMED = 1000       # but when more than that have confirmed seats, up to this many are sent


def seat_level(train: Dict[str, Any]) -> int:
    """0 a confirmed seat in some class, 1 RAC, 2 a waitlist you can still join, 3 no booking."""
    seats = (train.get("availability") or {}).values()
    for level, flag in enumerate(("is_available", "is_rac", "is_waitlist")):
        if any(c.get(flag) for c in seats):
            return level
    return 3


def cheapest_seat(train: Dict[str, Any]) -> int:
    """The lowest fare of a class with a confirmed seat, or of any class when none is confirmed.
    0 when the source gives no fare."""
    fares = train.get("fares_by_class") or {}
    sure = [fares[c] for c, i in (train.get("availability") or {}).items() if i.get("is_available") and fares.get(c, 0) > 0]
    return min(sure or [f for f in fares.values() if f > 0], default=0)


def _timed(train: Dict[str, Any]) -> Optional[Tuple[Dict[str, Any], datetime.datetime, datetime.datetime]]:
    """A train with its real departure and arrival, or None when the source gives no usable times."""
    try:
        dep = datetime.datetime.strptime(f"{train['doj']} {train['departure_time']}", "%d-%m-%Y %H:%M")
    except (KeyError, ValueError):
        return None
    minutes = parse_duration_to_minutes(train.get("duration", ""))
    return (train, dep, dep + datetime.timedelta(minutes=minutes)) if minutes > 0 else None


def station_km(a: str, b: str) -> Optional[float]:
    sa, sb = STATIONS_BY_CODE.get(a), STATIONS_BY_CODE.get(b)
    if not sa or not sb or not sa.lat or not sb.lat:
        return None
    return haversine_distance(sa.lat, sa.lon, sb.lat, sb.lon)


def can_change(here: str, there: str, wait: int) -> bool:
    """Is this wait enough to change trains? Another station must be in the same city or close by."""
    if here == there:
        return MIN_CHANGE <= wait <= MAX_CHANGE
    km = station_km(here, there)
    if km is None or (km > 15 and there not in get_cluster_station_codes(here)):
        return False
    return max(120, 60 + 4 * km) <= wait <= MAX_CHANGE


class PublicSearchEngine:
    """
    Universal search engine for any origin and destination pair across India.
    """

    def __init__(self, client: Optional[AsyncTrainClient] = None):
        self.client = client or AsyncTrainClient()

    async def search_direct_trains(
        self,
        origin_code: str,
        dest_code: str,
        doj: str,
        quota: str = "GN"
    ) -> List[CleanItinerary]:
        """Direct trains between any stations of the two cities. Nothing is left out: a train
        that stops at several stations of a city gets one card for the station typed, and a
        second one when another station has better seats or a clearly lower fare."""
        doj = normalize_date_ddmmyyyy(doj)
        origins = get_cluster_station_codes(origin_code)
        dests = get_cluster_station_codes(dest_code)
        results = await asyncio.gather(
            *(self.client.fetch_trains(src, dst, doj, quota) for src in origins for dst in dests), return_exceptions=True
        )

        found: Dict[Tuple, Tuple[Dict[str, Any], datetime.datetime, datetime.datetime]] = {}
        for res in results:
            if isinstance(res, Exception):
                continue
            for t in res:
                timed = _timed(t)
                if timed:
                    found[(t["train_number"], t["from_station"], t["to_station"], timed[1])] = timed

        def station_rank(t: Dict[str, Any]) -> int:
            a, b = t["from_station"], t["to_station"]
            return (origins.index(a) if a in origins else 50) + (dests.index(b) if b in dests else 50)

        by_train: Dict[str, List] = {}
        for x in found.values():
            by_train.setdefault(x[0]["train_number"], []).append(x)

        out: List[CleanItinerary] = []
        for options in by_train.values():
            options.sort(key=lambda x: x[1])
            runs: List[List] = []
            for x in options:  # the same number again much later is another day's train
                if runs and x[1] - runs[-1][0][1] < datetime.timedelta(hours=6):
                    runs[-1].append(x)
                else:
                    runs.append([x])
            for run in runs:
                main = min(run, key=lambda x: (station_rank(x[0]), x[1]))
                best = min(run, key=lambda x: (seat_level(x[0]), station_rank(x[0]), x[1]))
                out.append(self._direct(main, run, quota))
                if seat_level(best[0]) == 0 == seat_level(main[0]):
                    cheap = min(run, key=lambda x: (seat_level(x[0]), cheapest_seat(x[0]) or 10**5, station_rank(x[0])))
                    if cheapest_seat(cheap[0]) and cheapest_seat(cheap[0]) + OTHER_STATION_SAVING <= cheapest_seat(main[0]):
                        out.append(self._direct(cheap, run, quota, board_at=main))
                elif seat_level(best[0]) < seat_level(main[0]):
                    out.append(self._direct(best, run, quota, board_at=main))
        return out

    @staticmethod
    def _leg(x) -> NormalizedLeg:
        t, dep, arr = x
        return NormalizedLeg(
            train_number=t["train_number"], train_name=t["train_name"],
            from_station=t["from_station"], to_station=t["to_station"],
            dep_datetime=dep, arr_datetime=arr, duration_str=t["duration"],
            availability=t["availability"], fares_by_class=t["fares_by_class"],
        )

    def _direct(self, x, run: List, quota: str, board_at=None) -> CleanItinerary:
        t, dep, arr = x
        fares = t["fares_by_class"]
        best_cls = min(fares, key=fares.get) if fares else "None"
        leg = self._leg(x)
        leg.alt_from_stations = sorted({o[0]["from_station"] for o in run} - {t["from_station"]})
        leg.alt_to_stations = sorted({o[0]["to_station"] for o in run} - {t["to_station"]})
        # Booking from an earlier stop and boarding later works only when this very train also
        # calls at the traveller's station afterwards, on the way to the same place.
        later = bool(board_at) and board_at[1] > dep and board_at[0]["to_station"] == t["to_station"]
        here = board_at[0]["from_station"] if later else None
        return CleanItinerary(
            itinerary_id=f"{'PTBEYOND' if later else 'DIR'}-{t['train_number']}-{t['from_station']}-{t['to_station']}-{dep:%Y%m%d%H%M}",
            route_type="POINT_BEYOND" if later else "DIRECT",
            origin=here or t["from_station"],
            destination=t["to_station"],
            transit_hub=None,
            corridor_name=f"Book from {t['from_station']}, board at {here}" if later else "Direct Line",
            is_detour=False,
            detour_ratio=1.0,
            legs=[leg],
            layover_minutes=0,
            total_duration_minutes=int((arr - dep).total_seconds() // 60),
            transfer_type="Direct Journey",
            layover_risk="None",
            fares_by_class=fares,
            best_fare=fares.get(best_cls, 0),
            best_fare_class=best_cls,
            booking_origin=t["from_station"] if later else None,
            boarding_station=here,
            lifehack_type="POINT_BEYOND" if later else None,
            lifehack_tip=(
                f"This train has better or cheaper seats when the ticket starts at {t['from_station']}. Book from there and set your boarding station to {here} on IRCTC."
                if later else None
            ),
            irctc_link=generate_irctc_link(t["train_number"], t["doj"], t["from_station"], t["to_station"], best_cls, quota, boarding_stn=here),
        )

    async def search_transfer_trains(
        self,
        origin_code: str,
        dest_code: str,
        doj: str,
        quota: str = "GN",
        corridor_hubs: Optional[List[CorridorHub]] = None,
        directs: Optional[List[CleanItinerary]] = None,
        report: Optional[Dict[str, Any]] = None,
    ) -> List[CleanItinerary]:
        """Journeys with one change, and one train booked as two tickets when that finds seats."""
        doj = normalize_date_ddmmyyyy(doj)
        if corridor_hubs is None:
            corridor_hubs = select_change_stations(origin_code, dest_code)
        if not corridor_hubs:
            return []
        origins = get_cluster_station_codes(origin_code)[:MAX_CITY_STATIONS]
        # The data source already returns trains to nearby stations of the city asked for.
        dests = get_cluster_station_codes(dest_code)[:2]
        ends = set(get_cluster_station_codes(origin_code)) | set(get_cluster_station_codes(dest_code))

        async def fetch(pairs):
            res = await asyncio.gather(*(self.client.fetch_trains(a, b, d, quota) for _h, a, b, d in pairs), return_exceptions=True)
            out: Dict[str, Dict[Tuple, Tuple]] = {}
            for (h, _a, _b, _d), trains in zip(pairs, res):
                if isinstance(trains, Exception):
                    continue
                for t in trains:
                    x = _timed(t) if seat_level(t) < 3 else None
                    if x:
                        out.setdefault(h, {})[(t["train_number"], t["from_station"], t["to_station"], x[1])] = x
            return {h: list(v.values()) for h, v in out.items()}

        hubs = {h.station_code: h for h in corridor_hubs if h.station_code not in ends}
        first = await fetch([(h, src, h, doj) for h in hubs for src in origins])
        pairs = []
        for h, xs in first.items():
            days = {(x[2] + datetime.timedelta(minutes=m)).strftime("%d-%m-%Y") for x in xs for m in (0, MAX_CHANGE)}
            pairs += [(h, h, dst, d) for dst in dests for d in sorted(days)]
        second = await fetch(pairs)

        def typed(x, y) -> int:
            a, b = x[0]["from_station"], y[0]["to_station"]
            return (origins.index(a) if a in origins else 50) + (dests.index(b) if b in dests else 50)

        # Trains that already have a confirmed seat all the way don't need splitting.
        whole = {(l.train_number) for it in directs or [] for l in it.legs if any(c.get("is_available") for c in l.availability.values())}
        joined: Dict[Tuple, Tuple] = {}
        for h, xs in first.items():
            ys = sorted(second.get(h, []), key=lambda y: y[1])
            starts = [y[1] for y in ys]
            for x in xs:
                for y in ys[bisect_left(starts, x[2]):]:
                    wait = int((y[1] - x[2]).total_seconds() // 60)
                    if wait > MAX_CHANGE:
                        break
                    t1, t2 = x[0], y[0]
                    here, there = t1["to_station"], t2["from_station"]
                    level = max(seat_level(t1), seat_level(t2))
                    split = here == there and t1["train_number"] == t2["train_number"] and wait <= MAX_SAME_TRAIN_HALT
                    if split:
                        if level > 1 or t1["train_number"] in whole:
                            continue
                    elif t1["train_number"] == t2["train_number"] or not can_change(here, there, wait):
                        continue
                    # The same two trains can meet at several stations: keep the best seats,
                    # then no change of station, then the lowest fare. Another station of the
                    # city than the one typed has to save a useful amount.
                    key = (t1["train_number"], x[1].date(), t2["train_number"], y[2].date(), split)
                    away = typed(x, y)
                    cost = (cheapest_seat(t1) or 10**5) + (cheapest_seat(t2) or 10**5) + (OTHER_STATION_SAVING if away else 0)
                    rank = (level, here != there, cost, away, -wait if wait < 120 else wait)
                    if key not in joined or rank < joined[key][0]:
                        joined[key] = (rank, h, x, y, wait, split)

        # Every confirmed journey first, then RAC, then waitlisted, quickest first within each.
        order = sorted(joined.values(), key=lambda j: (j[0][0], j[3][2] - j[2][1]))
        confirmed = sum(1 for j in order if j[0][0] == 0)
        room = max(MAX_CONNECTIONS, min(MAX_CONFIRMED, confirmed))
        if report is not None:
            report["left_out"] = max(0, len(order) - room)
            report["left_out_confirmed"] = max(0, confirmed - room)
        return [self._connection(hubs[h], x, y, wait, split, quota) for _r, h, x, y, wait, split in order[:room]]

    def _connection(self, hub: CorridorHub, x, y, wait: int, split: bool, quota: str) -> CleanItinerary:
        t1, t2 = x[0], y[0]
        here, there = t1["to_station"], t2["from_station"]
        same = here == there
        f1, f2 = t1["fares_by_class"], t2["fares_by_class"]
        fares = {c: f1[c] + f2[c] for c in f1 if f1[c] > 0 and f2.get(c, 0) > 0}
        if fares:
            best_cls = min(fares, key=fares.get)
            best = fares[best_cls]
        else:  # no class on both trains; with a fare missing there is no total to show
            best_cls, best = "Mixed", (min(f1.values()) + min(f2.values()) if f1 and f2 else 0)
        km = 0.0 if same else round(station_km(here, there) or 0.0, 1)
        if split:
            transfer, risk = f"Stay in Same Train (Split at {here})", "None"
        else:
            transfer = f"Same Station Transfer ({here})" if same else f"Cross-City Transfer ({here} \u2192 {there})"
            risk = "Tight Layover (<2 hrs)" if wait < 120 else "Long Layover (>7 hrs)" if wait > 420 else "Comfortable Layover"
        link_cls = best_cls if best_cls != "Mixed" else (min(f1, key=f1.get) if f1 else "3A")
        return CleanItinerary(
            itinerary_id=f"{'SPLIT' if split else 'CONN'}-{here}-{there}-{t1['train_number']}-{t1['from_station']}-{x[1]:%m%d%H%M}-{t2['train_number']}-{t2['to_station']}-{y[1]:%m%d%H%M}",
            route_type="SAME_TRAIN_SPLIT" if split else "1_TRANSFER",
            origin=t1["from_station"],
            destination=t2["to_station"],
            transit_hub=hub.station_code,
            corridor_name=f"{hub.city} ({hub.station_code}) Corridor",
            is_detour=hub.is_detour and not split,
            detour_ratio=1.0 if split else hub.detour_ratio,
            legs=[self._leg(x), self._leg(y)],
            layover_minutes=wait,
            total_duration_minutes=int((y[2] - x[1]).total_seconds() // 60),
            transfer_type=transfer,
            layover_risk=risk,
            fares_by_class=fares,
            best_fare=best,
            best_fare_class=best_cls,
            inter_station_transfer=not same,
            hub_distance_km=km,
            recommended_cab_mins=0 if same else max(20, int(km * 2.5 + 15)),
            split_station=here if split else None,
            lifehack_type="SAME_TRAIN_SPLIT" if split else None,
            lifehack_tip=(
                f"The ticket for the whole trip isn't confirmed, but this train has seats when booked as two tickets, split at {here}. "
                "You stay on the same train and may need to change seats there."
                if split else None
            ),
            # Opens the first ticket. The second one is booked from its own class tiles.
            irctc_link=generate_irctc_link(t1["train_number"], t1["doj"], t1["from_station"], here, link_cls, quota),
        )

    async def find_vacancy_and_hops(
        self,
        train_no: str,
        origin_code: str,
        dest_code: str,
        doj: str,
        quota: str = "GN"
    ) -> Dict[str, Any]:
        """
        Finds live seat availability for a specific train between two stations,
        plus any same-train split seat-hopping suggestions through corridor hubs.
        """
        doj = normalize_date_ddmmyyyy(doj)
        clean_no = "".join(filter(str.isdigit, str(train_no))) or str(train_no)

        trains = [t for t in await self.client.fetch_trains(origin_code, dest_code, doj, quota) if t["train_number"] == clean_no]
        # The source also returns this train at nearby stations: take the stations asked for when it stops there.
        matched = min(trains, key=lambda t: (t["from_station"] != origin_code) + (t["to_station"] != dest_code), default=None)
        hops: List[Dict[str, Any]] = []
        checked = 0

        if matched:
            src, dst = matched["from_station"], matched["to_station"]
            stops = await self._split_stops(clean_no, src, dst, doj)
            firsts = await asyncio.gather(*(self.client.fetch_trains(src, h, doj, quota) for h in stops), return_exceptions=True)

            async def second(stop: str, res):
                """The same train from this stop onward, on the date it really gets there."""
                m1 = next((x for x in map(_timed, res if isinstance(res, list) else [])
                           if x and x[0]["train_number"] == clean_no and x[0]["from_station"] == src and x[0]["to_station"] == stop), None)
                if not m1 or seat_level(m1[0]) > 1:
                    return None
                latest = m1[2] + datetime.timedelta(minutes=MAX_SAME_TRAIN_HALT)
                for day in sorted({m1[2].date(), latest.date()}):
                    for y in map(_timed, await self.client.fetch_trains(stop, dst, day.strftime("%d-%m-%Y"), quota)):
                        if y and y[0]["train_number"] == clean_no and y[0]["from_station"] == stop and m1[2] <= y[1] <= latest:
                            return m1, y
                return None

            pairs = await asyncio.gather(*(second(h, r) for h, r in zip(stops, firsts)), return_exceptions=True)
            checked = len(stops)
            for stop, pair in zip(stops, pairs):
                if not pair or isinstance(pair, Exception):
                    continue
                m1, m2 = pair[0][0], pair[1][0]

                def level(m, cls: str) -> int:
                    a = m["availability"].get(cls) or {}
                    return 0 if a.get("is_available") else 1 if a.get("is_rac") else 9

                # The best seats on each part; one class for both parts when that is as good.
                classes = min(
                    ((a, b) for a in m1["availability"] for b in m2["availability"]),
                    key=lambda p: (max(level(m1, p[0]), level(m2, p[1])), p[0] != p[1],
                                   m1["fares_by_class"].get(p[0], 1e6) + m2["fares_by_class"].get(p[1], 1e6)),
                    default=None,
                )
                if not classes or max(level(m1, classes[0]), level(m2, classes[1])) > 1:
                    continue
                c1, c2 = classes
                stn = STATIONS_BY_CODE.get(stop)
                hops.append({
                    "hub_code": stop,
                    "hub_name": stn.name if stn else stop,
                    "class": c1,
                    "confirmed": max(level(m1, c1), level(m2, c2)) == 0,
                    "leg1": {"from": m1["from_station"], "to": m1["to_station"], "class": c1, "status": m1["availability"][c1]["raw_status"]},
                    "leg2": {"from": m2["from_station"], "to": m2["to_station"], "class": c2, "status": m2["availability"][c2]["raw_status"]},
                })
            hops.sort(key=lambda h: not h["confirmed"])

        return {
            "train_number": clean_no,
            "train_name": matched["train_name"] if matched else None,
            "found": matched is not None,
            "from_station": matched["from_station"] if matched else origin_code,
            "to_station": matched["to_station"] if matched else dest_code,
            "date": doj,
            "departure_time": matched["departure_time"] if matched else None,
            "arrival_time": matched["arrival_time"] if matched else None,
            "duration": matched["duration"] if matched else None,
            "availability": matched["availability"] if matched else {},
            "fares_by_class": matched["fares_by_class"] if matched else {},
            "seat_hops": hops,
            "stops_checked": checked,
        }

    async def _split_stops(self, train_no: str, src: str, dst: str, doj: str) -> List[str]:
        """Stops of this train between two stations, longest halts first (big stations have
        their own seat quota), at most MAX_SPLIT_STOPS of them."""
        stops = await self.client.fetch_stops(train_no, doj)
        codes = [c for c, _h in stops]
        if src in codes and dst in codes and codes.index(src) < codes.index(dst):
            between = stops[codes.index(src) + 1:codes.index(dst)]
            return [c for c, _h in sorted(between, key=lambda x: -x[1])[:MAX_SPLIT_STOPS]]
        return [h.station_code for h in select_change_stations(src, dst)]

    async def search_all(
        self,
        origin_code: str,
        dest_code: str,
        doj: str,
        quota: str = "GN",
        preferred_class: Optional[str] = None,
        report: Optional[Dict[str, Any]] = None,
    ) -> List[CleanItinerary]:
        """Executes full search and returns scored, deduplicated itineraries."""
        doj = normalize_date_ddmmyyyy(doj)
        directs = await self.search_direct_trains(origin_code, dest_code, doj, quota)
        connections = await self.search_transfer_trains(origin_code, dest_code, doj, quota, directs=directs, report=report)
        combined = directs + connections
        return ItineraryScorer.rank_itineraries(combined, preferred_class)

    async def stream_search(
        self,
        origin_code: str,
        dest_code: str,
        doj: str,
        quota: str = "GN"
    ) -> AsyncGenerator[Dict[str, Any], None]:
        """
        Progressive streaming generator emitting Server-Sent Events (SSE).
        Yields direct trains immediately, then corridor updates as they are found.
        """
        doj = normalize_date_ddmmyyyy(doj)
        corridor_hubs = select_change_stations(origin_code, dest_code)

        yield {
            "type": "init",
            "origin": origin_code.upper(),
            "destination": dest_code.upper(),
            "date": doj,
            "corridor_hubs": [
                {"code": h.station_code, "name": h.station_name, "city": h.city, "detour": h.detour_ratio}
                for h in corridor_hubs
            ]
        }

        # Step 1: Direct Trains Immediate Emission (<0.5s)
        directs = await self.search_direct_trains(origin_code, dest_code, doj, quota)
        scored_directs = ItineraryScorer.rank_itineraries(directs)
        yield {
            "type": "direct_trains",
            "count": len(scored_directs),
            "routes": [self._serialize_itin(it, quota=quota) for it in scored_directs]
        }

        # Step 2: Search connecting hubs and lifehacks
        all_itins = directs + await self.search_transfer_trains(origin_code, dest_code, doj, quota, corridor_hubs, directs)
        ranked = ItineraryScorer.rank_itineraries(all_itins)

        confirmed_count = sum(1 for it in ranked if it.booking_confidence == "CONFIRMED")
        lowest_fare = min((it.best_fare for it in ranked if it.best_fare > 0), default=0)

        yield {
            "type": "complete",
            "total_evaluated": len(ranked),
            "confirmed_count": confirmed_count,
            "lowest_fare": lowest_fare,
            "routes": [self._serialize_itin(it, quota=quota) for it in ranked]
        }

    def _serialize_itin(self, it: CleanItinerary, quota: str = "GN") -> Dict[str, Any]:
        first_leg = it.legs[0] if it.legs else None
        last_leg = it.legs[-1] if it.legs else None

        primary_cat = "SUPERFAST"
        if first_leg:
            primary_cat = classify_train(first_leg.train_number, first_leg.train_name).get("category", "SUPERFAST")

        irctc_link = it.irctc_link
        if not irctc_link and first_leg and last_leg:
            irctc_link = generate_irctc_link(
                train_no=first_leg.train_number,
                doj=first_leg.dep_datetime.strftime("%d-%m-%Y"),
                src=first_leg.from_station,
                dest=last_leg.to_station,
                cls=it.best_fare_class.split(" + ")[0] if it.best_fare_class and it.best_fare_class != "None" else "3A",
                quota=quota
            )

        return {
            "id": it.itinerary_id,
            "rank": it.recommendation_rank,
            "score": it.score,
            "type": it.route_type,
            "origin": it.origin,
            "destination": it.destination,
            "hub": it.transit_hub or "Direct",
            "corridor": it.corridor_name,
            "is_detour": it.is_detour,
            "detour_ratio": it.detour_ratio,
            "transfer_type": it.transfer_type,
            "inter_station_transfer": it.inter_station_transfer,
            "hub_distance_km": it.hub_distance_km,
            "recommended_cab_mins": it.recommended_cab_mins,
            "confirmation_probability": it.confirmation_probability,
            "layover_risk": it.layover_risk,
            "layover_minutes": it.layover_minutes,
            "layover_str": it.layover_str,
            "total_duration_minutes": it.total_duration_minutes,
            "total_duration_str": it.total_duration_str,
            "best_fare": it.best_fare,
            "best_fare_class": it.best_fare_class,
            "fares_by_class": it.fares_by_class,
            "booking_confidence": it.booking_confidence,
            "summary": it.status_summary,
            "primary_category": primary_cat,
            "lifehack_type": it.lifehack_type,
            "lifehack_tip": it.lifehack_tip,
            "booking_origin": it.booking_origin,
            "boarding_station": it.boarding_station,
            "split_station": it.split_station,
            "irctc_link": irctc_link,
            "legs": [
                {
                    "train_no": l.train_number,
                    "train_name": l.train_name,
                    "category": classify_train(l.train_number, l.train_name),
                    "from": l.from_station,
                    "to": l.to_station,
                    "departure": l.dep_formatted,
                    "arrival": l.arr_formatted,
                    "dep_time_only": l.dep_datetime.strftime("%H:%M"),
                    "arr_time_only": l.arr_datetime.strftime("%H:%M"),
                    "day_of_journey": l.dep_datetime.strftime("%a, %d %b"),
                    "dep_date": l.dep_datetime.strftime("%Y-%m-%d"),
                    "arr_date": l.arr_datetime.strftime("%Y-%m-%d"),
                    "from_name": STATIONS_BY_CODE[l.from_station].name if l.from_station in STATIONS_BY_CODE else None,
                    "to_name": STATIONS_BY_CODE[l.to_station].name if l.to_station in STATIONS_BY_CODE else None,
                    "duration": l.duration_str,
                    "alt_from": l.alt_from_stations,
                    "alt_to": l.alt_to_stations,
                    "seats": {
                        cls: cinfo["raw_status"]
                        for cls, cinfo in l.availability.items()
                        if cinfo.get("raw_status")
                    },
                    # ConfirmTkt's own estimate for waitlisted classes, e.g. "78% Chance".
                    "chances": {
                        cls: cinfo["prediction"]
                        for cls, cinfo in l.availability.items()
                        if cinfo.get("prediction") and cinfo.get("is_waitlist")
                    },
                    "fares": l.fares_by_class
                }
                for l in it.legs
            ]
        }
