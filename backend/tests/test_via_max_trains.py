"""Via station with 3 to 5 trains: every journey changes at the station the traveller chose."""
import asyncio

from app.train_bus import TrainBusPlanner
from tests.test_confirmed_journeys import D1, D2, JP_KOTA, KOTA_NMH, FakeClient, train

DEC_JP = train("12916", "DEC", "JP", D1, "15:30", "04:45", _2A=("AVAILABLE-1", 770))


def via(trains, station="JP", max_legs=5, city=False, a="NZM", b="NMH"):
    client = FakeClient(trains)
    out = asyncio.run(TrainBusPlanner(client).search(a, b, D1, max_legs=max_legs, via=station, via_city=city))
    return [[l["train_no"] for l in j["legs"]] for j in out["journeys"]], out, client


def test_three_trains_through_the_chosen_station():
    journeys, out, _ = via([DEC_JP, JP_KOTA, KOTA_NMH], max_legs=3)
    assert journeys == [["12916", "19713", "19816"]]
    assert "JP" in [c["code"] for c in out["journeys"][0]["changes"]]


def test_the_extra_change_can_come_before_the_chosen_station():
    a = train("1", "NZM", "JP", D1, "06:00", "05:00", SL=("AVAILABLE-5", 200))
    journeys, _, _ = via([a, JP_KOTA, KOTA_NMH], station="KOTA", max_legs=3)
    assert journeys == [["1", "19713", "19816"]]


def test_journeys_that_miss_the_station_are_not_listed():
    skip = [train("1", "NZM", "KOTA", D1, "06:00", "05:00", SL=("AVAILABLE-5", 200)),
            train("2", "KOTA", "RTM", D1, "13:00", "04:00", SL=("AVAILABLE-5", 200)),
            train("3", "RTM", "NMH", D1, "19:00", "02:30", SL=("AVAILABLE-5", 200))]
    assert via(skip)[0] == []
    assert via(skip, station="RTM")[0] == [["1", "2", "3"]]


def test_two_train_journeys_are_left_to_the_normal_via_list():
    trains = [DEC_JP, train("5", "JP", "NMH", D1, "22:00", "08:00", SL=("AVAILABLE-5", 300))]
    assert via(trains)[0] == []


def test_exact_station_unless_the_whole_city_was_chosen():
    trains = [train("1", "JP", "NDLS", D1, "05:00", "04:30", SL=("AVAILABLE-5", 200)),
              train("2", "NDLS", "MB", D1, "11:00", "05:00", SL=("AVAILABLE-5", 200)),
              train("3", "MB", "LKO", D1, "18:00", "01:30", SL=("AVAILABLE-5", 200))]
    # A search for Hazrat Nizamuddin can answer with a New Delhi train; that is not the station asked for.
    assert via(trains, "NZM", a="JP", b="LKO")[0] == []
    assert via(trains, "NZM", a="JP", b="LKO", city=True)[0] == [["1", "2", "3"]]


def test_waits_up_to_18_hours_only_at_the_chosen_station():
    first = train("1", "NZM", "JP", D1, "02:00", "05:00", SL=("AVAILABLE-5", 200))  # 15h35 at Jaipur
    assert via([first, JP_KOTA, KOTA_NMH], max_legs=3)[0] == [["1", "19713", "19816"]]
    late = train("9", "KOTA", "NMH", D2, "15:00", "04:00", SL=("AVAILABLE-5", 180))  # 13h at Kota
    assert via([first, JP_KOTA, late], max_legs=3)[0] == []


def test_a_waitlisted_train_is_never_part_of_a_journey():
    full = train("12916", "DEC", "JP", D1, "15:30", "04:45", SL=("GNWL20/WL9", 200))
    assert via([full, JP_KOTA, KOTA_NMH])[0] == []


def test_max_trains_is_respected():
    assert via([DEC_JP, JP_KOTA, KOTA_NMH], max_legs=2)[0] == []
