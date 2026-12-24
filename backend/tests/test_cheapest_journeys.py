"""The cheapest confirmed journey is found and listed, not only the quickest."""
import asyncio
import datetime
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.corridor import select_rail_hubs  # noqa: E402
from app.engine import PublicSearchEngine  # noqa: E402
from app.train_bus import MAX_RESULTS, Front, TrainBusPlanner  # noqa: E402
from tests.test_confirmed_journeys import D1, D2, JP_KOTA, KOTA_NMH, train  # noqa: E402


class Client:
    def __init__(self, trains):
        self.trains = trains
        self._cache = {}

    def _cache_key(self, *a):
        return a

    async def fetch_trains(self, src, dst, doj, quota="GN"):
        return [t for t in self.trains if (t["from_station"], t["to_station"], t["doj"]) == (src, dst, doj)]

    async def fetch_stops(self, *a):
        return []


def journeys(trains, a="NZM", b="NMH", **kw):
    out = asyncio.run(TrainBusPlanner(Client(trains)).search(a, b, D1, mode="trains", max_legs=5, **kw))
    return out["journeys"]


def fares(trains, **kw):
    return {tuple(l["train_no"] for l in j["legs"]): j["train_fare"] for j in journeys(trains, **kw)}


def test_delhi_to_neemuch_through_rewari():
    """The case reported on 24 Dec 2026: a dear quick train to Jaipur hid two cheap ones."""
    got = fares([
        train("12916", "DEC", "JP", D1, "15:30", "04:45", _1A=("AVAILABLE-1", 1270)),
        train("14030", "DEC", "RE", D1, "09:50", "02:25", SL=("AVAILABLE-7", 150)),
        train("09002", "RE", "JP", D1, "16:50", "04:25", SL=("AVAILABLE-20", 430)),
        JP_KOTA, KOTA_NMH])
    assert got[("12916", "19713", "19816")] == 2175
    assert got[("14030", "09002", "19713", "19816")] == 1485


def test_a_slower_cheaper_train_is_kept_beside_the_quickest():
    got = fares([
        train("12916", "DEC", "JP", D1, "08:30", "04:45", SL=("AVAILABLE-1", 300)),
        train("1", "JP", "KOTA", D1, "15:00", "03:00", _1A=("AVAILABLE-1", 1500)),
        train("2", "JP", "KOTA", D1, "18:00", "05:00", SL=("AVAILABLE-1", 185)),
        train("3", "KOTA", "NMH", D1, "20:00", "04:00", SL=("AVAILABLE-1", 180)), KOTA_NMH])
    assert got == {("12916", "1", "3"): 1980, ("12916", "2", "19816"): 665}


def test_five_minutes_is_not_enough_to_change():
    assert fares([train("12249", "NZM", "JP", D1, "17:00", "05:30", SL=("AVAILABLE-1", 200)), JP_KOTA, KOTA_NMH]) == {}


def test_the_cheaper_station_of_the_city_is_used():
    got = {(j["legs"][0]["from"], j["train_fare"]) for j in journeys([
        train("12916", "NZM", "JP", D1, "15:00", "05:15", _2A=("AVAILABLE-1", 770)),
        train("12916", "DEC", "JP", D1, "15:30", "04:45", SL=("AVAILABLE-1", 230)), JP_KOTA, KOTA_NMH])}
    assert got == {("DEC", 1135)}


def test_a_missing_fare_never_looks_cheapest():
    front = Front()
    a, b = datetime.datetime(2026, 12, 26, 10), datetime.datetime(2026, 12, 26, 12)
    front.add(b, 500, ("b",))
    front.add(a, 10 ** 5, ("a",))
    assert [w[2] for w in front.ways] == [("a",), ("b",)]
    front.add(a, 400, ("c",))
    assert [w[2] for w in front.ways] == [("c",)]


def test_the_cheapest_stays_when_the_list_is_cut():
    many = [train(str(i), "NZM", "KOTA", D1, f"{i // 60:02}:{i % 60:02}", "05:00", _1A=("AVAILABLE-1", 3000 - i)) for i in range(60, 60 + MAX_RESULTS + 60)]
    slow = train("9999", "NZM", "KOTA", D1, "00:10", "20:00", SL=("AVAILABLE-1", 90))
    late = [train(f"L{i}", "KOTA", "NMH", D2, f"05:{i:02}", "04:00", SL=("AVAILABLE-1", 100)) for i in range(2)]
    out = fares(many + [slow] + late)
    assert min(out.values()) == 190


def test_normal_search_offers_the_cheaper_station():
    trains = [train("12963", "NZM", "NMH", D1, "19:00", "09:00", _2A=("AVAILABLE-1", 1500)),
              train("12963", "DEC", "NMH", D1, "19:20", "08:40", SL=("AVAILABLE-1", 400))]
    out = asyncio.run(PublicSearchEngine(Client(trains)).search_all("NZM", "NMH", D1))
    assert {(i.legs[0].from_station, i.best_fare) for i in out} == {("NZM", 1500), ("DEC", 400)}


def test_junctions_near_an_end_are_added_not_swapped():
    hubs = [h.station_code for h in select_rail_hubs("NDLS", "NMH", max_hubs=10)]
    assert "RE" in hubs and {"JP", "KOTA", "COR", "AII"} <= set(hubs)
