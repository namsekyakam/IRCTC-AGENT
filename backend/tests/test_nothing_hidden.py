"""Nothing found may be dropped silently, and what is shown must be true for that ticket."""
import asyncio

from app import client as client_module
from app.client import AsyncTrainClient, start_usage
from app.engine import PublicSearchEngine, can_change
from app.train_bus import TrainBusPlanner
from tests.test_confirmed_journeys import D1, D2, FakeClient, train


class Client(FakeClient):
    stops = []

    async def fetch_stops(self, train_no, doj):
        return self.stops


def normal(trains, a="NZM", b="NMH", report=None, stops=()):
    c = Client(trains)
    c.stops = list(stops)
    engine = PublicSearchEngine(c)
    return [engine._serialize_itin(it) for it in asyncio.run(engine.search_all(a, b, D1, report=report))]


def test_connections_never_push_direct_trains_out():
    directs = [train(f"1{i:04}", "NZM", "NMH", D1, f"{i % 24:02}:15", "12:00", SL=("GNWL50/WL20", 400)) for i in range(30)]
    first = [train(f"2{i:04}", "NZM", "KOTA", D1, f"{i % 6:02}:05", "05:00", SL=("AVAILABLE-5", 200)) for i in range(30)]
    second = [train(f"3{i:04}", "KOTA", "NMH", D1, f"{13 + i % 5}:05", "04:00", SL=("AVAILABLE-5", 200)) for i in range(30)]
    report = {}
    routes = normal(directs + first + second, report=report)
    assert sum(r["type"] == "DIRECT" for r in routes) == 30
    shown = [r for r in routes if r["type"] == "1_TRANSFER"]
    assert len(shown) + report["left_out"] == 900 and report["left_out_confirmed"] == 0
    assert len({r["id"] for r in routes}) == len(routes)


def test_waitlisted_connection_without_a_prediction_is_listed():
    routes = normal([train("1", "NZM", "KOTA", D1, "05:00", "05:00", SL=("GNWL50/WL20", 200)),
                     train("2", "KOTA", "NMH", D1, "13:00", "04:00", SL=("AVAILABLE-5", 200))])
    assert [r["booking_confidence"] for r in routes] == ["WAITLIST"]


def test_board_later_tip_only_when_the_train_calls_at_your_station():
    from_ndls = train("9", "NDLS", "NMH", D1, "10:00", "12:00", SL=("AVAILABLE-5", 400))
    only_there = normal([from_ndls])
    assert [r["type"] for r in only_there] == ["DIRECT"] and only_there[0]["origin"] == "NDLS"
    both = normal([from_ndls, train("9", "NZM", "NMH", D1, "10:20", "11:40", SL=("GNWL50/WL20", 400))])
    assert {(r["type"], r["boarding_station"]) for r in both} == {("DIRECT", None), ("POINT_BEYOND", "NZM")}


def test_split_uses_the_day_the_train_reaches_the_stop():
    whole = train("7", "NZM", "NMH", D1, "20:00", "12:00", SL=("GNWL50/WL20", 400))
    one = train("7", "NZM", "KOTA", D1, "20:00", "06:00", SL=("AVAILABLE-5", 200))
    wrong_day = train("7", "KOTA", "NMH", D1, "02:10", "05:50", SL=("AVAILABLE-9", 200))
    right_day = train("7", "KOTA", "NMH", D2, "02:10", "05:50", SL=("RAC 4", 200))
    right_day["availability"]["SL"].update(is_available=False, is_rac=True)
    trains = [whole, one, wrong_day, right_day]
    split = [r for r in normal(trains) if r["type"] == "SAME_TRAIN_SPLIT"]
    assert len(split) == 1 and split[0]["booking_confidence"] == "RAC" and split[0]["legs"][1]["dep_date"] == "2026-12-27"
    # The first ticket ends where the train is split, not at the final destination.
    assert "&to=KOTA&" in split[0]["irctc_link"]

    c = Client(trains)
    c.stops = [("NZM", 0), ("KOTA", 10), ("NMH", 0)]
    out = asyncio.run(PublicSearchEngine(c).find_vacancy_and_hops("7", "NZM", "NMH", D1))
    assert out["stops_checked"] == 1
    assert [(h["hub_code"], h["confirmed"], h["leg2"]["status"]) for h in out["seat_hops"]] == [("KOTA", False, "RAC 4")]


def test_executive_chair_car_counts_as_confirmed():
    routes = normal([train("8", "NZM", "NMH", D1, "06:00", "08:00", EC=("AVAILABLE-5", 1500), CC=("GNWL9/WL4", 800))])
    assert (routes[0]["booking_confidence"], routes[0]["best_fare"], routes[0]["best_fare_class"]) == ("CONFIRMED", 1500, "EC")


def test_changing_station_needs_a_nearby_station_and_time():
    assert can_change("NDLS", "NZM", 180)
    assert not can_change("NDLS", "NZM", 70)
    assert not can_change("NDLS", "KOTA", 600)


def lookups(answer):
    """One real client lookup against a fake source."""
    c = AsyncTrainClient()

    class Source:
        async def available_trains(self, *a):
            if isinstance(answer, Exception):
                raise answer
            return answer

    c._ct = Source()

    async def run():
        usage = start_usage()
        got = await c.fetch_trains("NZM", "KOTA", D1, retries=1)
        return usage, got, c.has_answer("NZM", "KOTA", D1)

    return asyncio.run(run())


def test_a_failed_lookup_is_counted_and_no_trains_is_not_a_failure():
    usage, got, known = lookups(OSError("down"))
    assert (usage["searches"], usage["failed"], got, known) == (1, 1, [], False)
    usage, got, known = lookups({"trainBtwnStnsList": None})
    assert (usage["failed"], got, known) == (0, [], True)
    assert client_module._usage.get() is None


def test_mixed_journeys_have_a_train_and_a_bus():
    c = Client([train("1", "JP", "KOTA", D1, "05:00", "04:00", SL=("AVAILABLE-5", 200)),
                train("2", "KOTA", "NMH", D1, "13:00", "04:00", SL=("AVAILABLE-5", 200))])
    out = asyncio.run(TrainBusPlanner(c).search("JP", "NMH", D1, mode="mixed"))
    assert all({"train", "bus"} <= set(j["modes"]) for j in out["journeys"])
    anyhow = asyncio.run(TrainBusPlanner(c).search("JP", "NMH", D1, mode="emergency"))
    assert any(j["modes"] == ["train", "train"] for j in anyhow["journeys"])



def test_chat_cards_keep_direct_trains():
    from app.agent.tools import MAX_CHAT_ROUTES, pick_cards
    routes = [{"type": "1_TRANSFER", "n": i} for i in range(200)] + [{"type": "DIRECT", "n": i} for i in range(200, 230)]
    shown = pick_cards(routes)
    assert len(shown) == MAX_CHAT_ROUTES and sum(r["type"] == "DIRECT" for r in shown) == 30
    assert [r["n"] for r in shown] == sorted(r["n"] for r in shown)


def test_seat_alert_reads_the_station_it_was_set_for():
    from app.watchdog import watchdog_manager
    c = Client([])

    async def both(*a):
        return [train("9", "NDLS", "NMH", D1, "10:00", "12:00", SL=("AVAILABLE-5", 400)),
                train("9", "NZM", "NMH", D1, "10:20", "11:40", SL=("GNWL50/WL20", 400))]

    c.fetch_trains = both
    alert = {"train_no": "9", "from_stn": "NZM", "to_stn": "NMH", "doj": D1, "travel_class": "SL"}
    out = asyncio.run(watchdog_manager.check_alerts(c, [alert]))
    assert (out[0]["status"], out[0]["last_seen_seats"]) == ("ACTIVE", "GNWL50/WL20")


def test_change_stations_keep_the_ones_on_the_straight_line():
    from app.corridor import select_change_stations, select_corridor_hubs
    for a, b in (("NZM", "NMH"), ("PRYJ", "NDLS"), ("LKO", "JP"), ("GHY", "MAS")):
        picked = {h.station_code for h in select_change_stations(a, b)}
        assert {h.station_code for h in select_corridor_hubs(a, b) if h.detour_ratio <= 2} <= picked
        assert len(picked) <= 14
    assert all(h.detour_ratio <= 2 for h in select_change_stations("ST", "BCT"))


def test_max_trains_4_lists_four_train_journeys_even_when_three_is_as_quick():
    a = train("1", "NZM", "MTJ", D1, "05:00", "02:00", SL=("AVAILABLE-1", 100))
    b = train("2", "MTJ", "JP", D1, "09:00", "03:00", SL=("AVAILABLE-1", 100))
    c = train("3", "JP", "KOTA", D1, "14:00", "03:00", SL=("AVAILABLE-1", 100))
    d = train("4", "KOTA", "NMH", D1, "20:00", "04:00", SL=("AVAILABLE-1", 100))
    e = train("5", "MTJ", "KOTA", D1, "09:30", "06:00", SL=("AVAILABLE-1", 100))
    out = asyncio.run(TrainBusPlanner(Client([a, b, c, d, e])).search("NZM", "NMH", D1, mode="trains", max_legs=5))
    assert sorted([l["train_no"] for l in j["legs"]] for j in out["journeys"]) == [["1", "2", "3", "4"], ["1", "5", "4"]]


def test_seat_finder_allows_a_different_class_on_each_part():
    c = Client([train("7", "NZM", "NMH", D1, "05:00", "12:00", SL=("GNWL50/WL20", 400)),
                train("7", "NZM", "KOTA", D1, "05:00", "06:00", SL=("AVAILABLE-5", 200), _1A=("GNWL2/WL1", 900)),
                train("7", "KOTA", "NMH", D1, "11:10", "05:50", SL=("GNWL9/WL8", 200), _1A=("AVAILABLE-1", 900))])
    c.stops = [("NZM", 0), ("KOTA", 10), ("NMH", 0)]
    hop = asyncio.run(PublicSearchEngine(c).find_vacancy_and_hops("7", "NZM", "NMH", D1))["seat_hops"][0]
    assert (hop["confirmed"], hop["leg1"]["class"], hop["leg2"]["class"]) == (True, "SL", "1A")
