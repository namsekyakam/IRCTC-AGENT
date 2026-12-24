"""
Via station search: journeys that change (or split the ticket) at the station the traveller chose.

The normal search picks junctions by itself, so the change can be anywhere. Here the
traveller names the station, and every journey returned goes through it.
"""

import asyncio
import datetime
from typing import Any, Dict, List, Optional, Tuple

try:
    from app.dedup import CleanItinerary, NormalizedLeg
    from app.engine import generate_irctc_link, normalize_date_ddmmyyyy, parse_duration_to_minutes
    from app.scorer import ItineraryScorer
    from app.stations import STATIONS_BY_CODE, get_cluster_station_codes, haversine_distance
    from app.timeutil import now_ist
except ImportError:
    from backend.app.dedup import CleanItinerary, NormalizedLeg
    from backend.app.engine import generate_irctc_link, normalize_date_ddmmyyyy, parse_duration_to_minutes
    from backend.app.scorer import ItineraryScorer
    from backend.app.stations import STATIONS_BY_CODE, get_cluster_station_codes, haversine_distance
    from backend.app.timeutil import now_ist

# The traveller asked for this station, so a longer wait there is allowed than in the normal search.
MIN_CHANGE = 60
MIN_CHANGE_OTHER_STATION = 210
MAX_CHANGE = 18 * 60
# A stop this long or shorter with the same train number is the same train going on.
MAX_SAME_TRAIN_HALT = 60

FARE_CLASSES = ["3A", "2A", "SL", "3E", "1A", "CC", "2S", "EC"]
CONFIDENCE_ORDER = {"CONFIRMED": 0, "RAC": 1, "WAITLIST": 2, "REGRET": 3}

TimedTrain = Tuple[Dict[str, Any], datetime.datetime, datetime.datetime]


def _has(train: Dict[str, Any], *flags: str) -> bool:
    return any(c.get(f) for c in train["availability"].values() for f in flags)


def _bookable(train: Dict[str, Any]) -> bool:
    """Confirmed, RAC, or a waitlist with a known chance: the same rule as the normal search."""
    return _has(train, "is_available", "is_rac") or any(
        c.get("is_waitlist") and "Chance" in (c.get("prediction") or "") for c in train["availability"].values()
    )


class ViaStationPlanner:
    def __init__(self, client):
        self.client = client

    async def _trains(self, pairs: List[Tuple[str, str, str]], quota: str) -> Tuple[List[TimedTrain], int]:
        """Trains with real departure and arrival times, and how many of the searches got an answer."""
        results = await asyncio.gather(
            *(self.client.fetch_trains(s, d, day, quota) for s, d, day in pairs), return_exceptions=True
        )
        out: Dict[Tuple[str, str, str, datetime.datetime], TimedTrain] = {}
        answered = 0
        for (src, dst, day), res in zip(pairs, results):
            if isinstance(res, Exception):
                continue
            # fetch_trains returns [] both for "no trains" and for a failed call, but only caches real answers.
            if res or self.client._cache_key(src, dst, day, quota) in self.client._cache:
                answered += 1
            for t in res:
                try:
                    dep = datetime.datetime.strptime(f"{t['doj']} {t['departure_time']}", "%d-%m-%Y %H:%M")
                except (KeyError, ValueError):
                    continue
                minutes = parse_duration_to_minutes(t["duration"])
                if minutes <= 0:
                    continue
                out[(t["train_number"], t["from_station"], t["to_station"], dep)] = (t, dep, dep + datetime.timedelta(minutes=minutes))
        return list(out.values()), answered

    async def search(
        self,
        origin: str,
        via: str,
        dest: str,
        doj: str,
        quota: str = "GN",
        preferred_class: Optional[str] = None,
        whole_city: bool = False,
    ) -> Dict[str, Any]:
        """whole_city: the traveller chose "City - All Stations", so any station of that city will do."""
        doj = normalize_date_ddmmyyyy(doj)
        via_codes = get_cluster_station_codes(via) if whole_city else [via]
        via_codes = [c for c in via_codes if c not in (origin, dest)]
        origins = [c for c in get_cluster_station_codes(origin) if c not in via_codes]
        dests = [c for c in get_cluster_station_codes(dest) if c not in via_codes]

        first, answered1 = await self._trains([(o, v, doj) for o in origins for v in via_codes], quota)
        now = now_ist()
        # A search can return trains of a nearby station: only the chosen station counts.
        first = [x for x in first if x[0]["to_station"] in via_codes and x[1] > now]
        first_ok = [x for x in first if _bookable(x[0])]

        # With no train to the station yet, still check onward trains so the page can say what is missing.
        base = datetime.datetime.strptime(doj, "%d-%m-%Y")
        days = {x[2].date() for x in first} or {base.date()}
        days |= {d + datetime.timedelta(days=1) for d in days}
        pairs2 = [(v, d, day.strftime("%d-%m-%Y")) for v in via_codes for d in dests for day in sorted(days)]
        second, answered2 = await self._trains(pairs2, quota)
        second = [x for x in second if x[0]["from_station"] in via_codes]
        second_ok = [x for x in second if _bookable(x[0])]

        found = []
        for a in first_ok:
            for b in second_ok:
                it = self._join(a, b, via, doj, quota)
                if it:
                    found.append(it)

        ranked = self._one_per_train_pair(ItineraryScorer.rank_itineraries(found, preferred_class), origin, dest)
        return {
            "itineraries": ranked,
            "checked": {
                "searches": len(origins) * len(via_codes) + len(pairs2),
                "answered": answered1 + answered2,
                "first_trains": len({x[0]["train_number"] for x in first}),
                "first_confirmed": len({x[0]["train_number"] for x in first if _has(x[0], "is_available")}),
                "second_trains": len({x[0]["train_number"] for x in second}),
                "second_confirmed": len({x[0]["train_number"] for x in second if _has(x[0], "is_available")}),
            },
        }

    @staticmethod
    def _join(a: TimedTrain, b: TimedTrain, via: str, doj: str, quota: str) -> Optional[CleanItinerary]:
        t1, dep1, arr1 = a
        t2, dep2, arr2 = b
        wait = int((dep2 - arr1).total_seconds() // 60)
        if wait < 0 or wait > MAX_CHANGE:
            return None
        here, there = t1["to_station"], t2["from_station"]
        same_station = here == there
        same_train = same_station and t1["train_number"] == t2["train_number"] and wait <= MAX_SAME_TRAIN_HALT
        if not same_train and wait < (MIN_CHANGE if same_station else MIN_CHANGE_OTHER_STATION):
            return None

        km, cab = 0.0, 0
        if not same_station:
            sa, sb = STATIONS_BY_CODE.get(here), STATIONS_BY_CODE.get(there)
            if sa and sb and sa.lat and sb.lat:
                km = round(haversine_distance(sa.lat, sa.lon, sb.lat, sb.lon), 1)
                cab = max(20, int(km * 2.5 + 15))

        f1, f2 = t1["fares_by_class"], t2["fares_by_class"]
        fares = {c: f1[c] + f2[c] for c in FARE_CLASSES if f1.get(c, 0) > 0 and f2.get(c, 0) > 0}
        if fares:
            best_cls = min(fares, key=fares.get)
            best_fare = fares[best_cls]
        else:
            # Different classes on each train. Without a fare for both trains there is no total to show.
            best_cls = "Mixed"
            best_fare = min(f1.values()) + min(f2.values()) if f1 and f2 else 0

        if same_train:
            transfer, risk = f"Stay in Same Train (Split at {here})", "None"
        else:
            transfer = f"Same Station Transfer ({here})" if same_station else f"Cross-City Transfer ({here} \u2192 {there})"
            risk = "Tight Layover (<2 hrs)" if wait < 120 else "Long Layover (>7 hrs)" if wait > 420 else "Comfortable Layover"

        legs = [
            NormalizedLeg(
                train_number=t["train_number"], train_name=t["train_name"],
                from_station=t["from_station"], to_station=t["to_station"],
                dep_datetime=dep, arr_datetime=arr, duration_str=t["duration"],
                availability=t["availability"], fares_by_class=t["fares_by_class"],
            )
            for t, dep, arr in (a, b)
        ]
        link_cls = best_cls if best_cls != "Mixed" else (min(f1, key=f1.get) if f1 else "3A")
        stn = STATIONS_BY_CODE.get(via)
        return CleanItinerary(
            itinerary_id=f"VIA-{here}-{there}-{t1['train_number']}-{t1['from_station']}-{dep1:%d%H%M}-{t2['train_number']}-{t2['to_station']}-{dep2:%d%H%M}",
            route_type="SAME_TRAIN_SPLIT" if same_train else "1_TRANSFER",
            origin=t1["from_station"],
            destination=t2["to_station"],
            transit_hub=here,
            corridor_name=f"Via {stn.name if stn else via} ({via})",
            is_detour=False,
            # The traveller chose this way round, so it is not marked down as a detour.
            detour_ratio=1.0,
            legs=legs,
            layover_minutes=wait,
            total_duration_minutes=int((arr2 - dep1).total_seconds() // 60),
            transfer_type=transfer,
            layover_risk=risk,
            fares_by_class=fares,
            best_fare=best_fare,
            best_fare_class=best_cls,
            inter_station_transfer=not same_station,
            hub_distance_km=km,
            recommended_cab_mins=cab,
            split_station=here if same_train else None,
            # Opens the first ticket. The second one is booked from its own class tiles.
            irctc_link=generate_irctc_link(t1["train_number"], doj, t1["from_station"], here, link_cls, quota),
        )

    @staticmethod
    def _one_per_train_pair(ranked: List[CleanItinerary], origin: str, dest: str) -> List[CleanItinerary]:
        """One card for the same two trains, even if they can be boarded at several stations of a city:
        the best seats win, then the stations the traveller actually typed."""
        def key(it):
            return tuple((leg.train_number, day) for leg, day in ((it.legs[0], it.legs[0].arr_datetime.date()), (it.legs[1], it.legs[1].dep_datetime.date())))

        def quality(it):
            return (CONFIDENCE_ORDER.get(it.booking_confidence, 9), it.inter_station_transfer,
                    (it.origin != origin) + (it.destination != dest), -it.score)

        best: Dict[Any, CleanItinerary] = {}
        for it in ranked:
            k = key(it)
            if k not in best or quality(it) < quality(best[k]):
                best[k] = it
        # Confirmed journeys always come first here: that is what this search is for.
        out = sorted(best.values(), key=lambda it: (CONFIDENCE_ORDER.get(it.booking_confidence, 9), -it.score))
        for i, it in enumerate(out, start=1):
            it.recommendation_rank = i
        return out
