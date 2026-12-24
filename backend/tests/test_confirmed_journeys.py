"""Run from the backend folder: python -m pytest tests"""
import asyncio
import datetime
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.dedup import CleanItinerary, NormalizedLeg  # noqa: E402
from app.scorer import ItineraryScorer  # noqa: E402
from app.train_bus import TrainBusPlanner  # noqa: E402

D1, D2 = "26-12-2026", "27-12-2026"


def seat(status, fare):
    return {"raw_status": status, "prediction": "", "fare": fare, "is_available": status.startswith("AVAILABLE"),
            "is_rac": False, "is_waitlist": "WL" in status, "is_regret": False}


def train(no, frm, to, doj, dep, dur, **classes):
    av = {c.replace("_", ""): seat(*v) for c, v in classes.items()}
    return {"train_number": no, "train_name": no, "from_station": frm, "to_station": to, "departure_time": dep,
            "arrival_time": "", "duration": dur, "doj": doj, "availability": av,
            "fares_by_class": {c: i["fare"] for c, i in av.items()}}


# Real seats seen on 24 Dec 2026.
JP_KOTA = train("19713", "JP", "KOTA", D1, "22:35", "03:25", _2A=("AVAILABLE-0001", 725), SL=("GNWL148/WL100", 185))
KOTA_NMH = train("19816", "KOTA", "NMH", D2, "05:45", "04:03", CC=("AVAILABLE-41", 385), SL=("AVAILABLE-47", 180))


class FakeClient:
    def __init__(self, trains):
        self.trains = trains
        self.asked = []

    async def fetch_trains(self, src, dst, doj, quota="GN"):
        self.asked.append((src, dst, doj))
        return [t for t in self.trains if (t["from_station"], t["to_station"], t["doj"]) == (src, dst, doj)]


def search(trains, max_legs=3):
    client = FakeClient(trains)
    out = asyncio.run(TrainBusPlanner(client).search("NZM", "NMH", D1, mode="trains", max_legs=max_legs))
    return [[(l["train_no"], l["from"]) for l in j["legs"]] for j in out["journeys"]], client


def test_uses_every_station_of_the_starting_city():
    ashram = train("12916", "DEC", "JP", D1, "15:30", "04:45", _2A=("AVAILABLE-1", 770))
    journeys, _ = search([ashram, JP_KOTA, KOTA_NMH])
    assert journeys == [[("12916", "DEC"), ("19713", "JP"), ("19816", "KOTA")]]


def test_prefers_the_station_the_traveller_typed():
    a = train("1", "NZM", "JP", D1, "15:00", "05:15", _2A=("AVAILABLE-1", 770))
    b = train("1", "DEC", "JP", D1, "15:30", "04:45", _2A=("AVAILABLE-1", 770))
    journeys, _ = search([b, a, JP_KOTA, KOTA_NMH])
    assert journeys[0][0] == ("1", "NZM")


def test_an_earlier_train_that_strands_you_does_not_hide_a_later_one():
    first = train("1", "NZM", "JP", D1, "13:00", "05:00", _2A=("AVAILABLE-1", 770))
    # Reaches Kota at 22:50, over 6 hours before the 05:45. The 22:35 reaches it at 02:00.
    early = train("20814", "JP", "KOTA", D1, "19:25", "03:25", _1A=("AVAILABLE-1", 1200))
    journeys, _ = search([first, early, JP_KOTA, KOTA_NMH])
    assert journeys == [[("1", "NZM"), ("19713", "JP"), ("19816", "KOTA")]]


def test_max_legs_is_respected():
    first = train("1", "NZM", "JP", D1, "15:00", "05:15", _2A=("AVAILABLE-1", 770))
    assert search([first, JP_KOTA, KOTA_NMH], max_legs=2)[0] == []


def itinerary(*trains):
    legs = []
    for t in trains:
        dep = datetime.datetime.strptime(f"{t['doj']} {t['departure_time']}", "%d-%m-%Y %H:%M")
        h, m = map(int, t["duration"].split(":"))
        legs.append(NormalizedLeg(
            train_number=t["train_number"], train_name=t["train_name"], from_station=t["from_station"], to_station=t["to_station"],
            dep_datetime=dep, arr_datetime=dep + datetime.timedelta(hours=h, minutes=m), duration_str=t["duration"],
            availability=t["availability"], fares_by_class=t["fares_by_class"]))
    return CleanItinerary(
        itinerary_id="x", route_type="1_TRANSFER", origin="JP", destination="NMH", transit_hub="KOTA", corridor_name="", is_detour=False,
        detour_ratio=1.0, legs=legs, layover_minutes=225, total_duration_minutes=673, transfer_type="", layover_risk="",
        fares_by_class={"SL": 365}, best_fare=365, best_fare_class="SL", irctc_link="https://x/?class=SL&quota=GN")


def test_confirmed_card_shows_the_price_of_confirmed_seats():
    it = ItineraryScorer.rank_itineraries([itinerary(JP_KOTA, KOTA_NMH)])[0]
    assert it.booking_confidence == "CONFIRMED"
    assert (it.best_fare, it.best_fare_class) == (725 + 180, "2A + SL")
    assert "class=2A&" in it.irctc_link


def test_waitlisted_card_keeps_its_fare():
    wl = train("19713", "JP", "KOTA", D1, "22:35", "03:25", SL=("GNWL148/WL100", 185))
    it = ItineraryScorer.rank_itineraries([itinerary(wl, KOTA_NMH)])[0]
    assert (it.best_fare, it.best_fare_class) == (365, "SL")
