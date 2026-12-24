"""The AI only names stations and chooses journeys. Everything shown comes from live data."""
import asyncio
import datetime
import json
import os
import sys

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import ai_finder as ai  # noqa: E402
from app import main  # noqa: E402
from app.corridor import select_change_stations  # noqa: E402
from app.engine import PublicSearchEngine  # noqa: E402
from tests.test_cheapest_journeys import Client  # noqa: E402
from tests.test_confirmed_journeys import D1, D2, train  # noqa: E402

DIRECT = train("12963", "NZM", "NMH", D1, "19:00", "09:00", _2A=("AVAILABLE-30", 1500))
SLOW = train("19999", "NZM", "NMH", D1, "06:30", "14:00", SL=("AVAILABLE-2", 400))
# A change at Ratlam, which the normal search doesn't try for this trip.
TO_RTM = train("12903", "NZM", "RTM", D1, "07:00", "08:00", SL=("AVAILABLE-9", 200))
FROM_RTM = train("19328", "RTM", "NMH", D1, "17:00", "02:00", SL=("AVAILABLE-9", 100))
ALL = [DIRECT, SLOW, TO_RTM, FROM_RTM]


@pytest.fixture(autouse=True)
def clock(monkeypatch):
    ist = datetime.timezone(datetime.timedelta(hours=5, minutes=30))
    monkeypatch.setattr(ai, "now_ist", lambda: datetime.datetime(2026, 12, 24, 10, 0, tzinfo=ist))


def improve(stations, picks, trains=ALL, cls=None):
    asked = []

    async def ask(system, user, schema):
        asked.append(user)
        said = stations if system == ai.STATIONS_PROMPT else picks
        if isinstance(said, Exception):
            raise said
        return said

    engine = PublicSearchEngine(Client(trains))

    async def run():
        known = [engine._serialize_itin(i) for i in await engine.search_all("NZM", "NMH", D1)]
        return known, await ai.AiFinder(engine, ask=ask).improve("NZM", "NMH", D1, "GN", cls, known)

    known, out = asyncio.run(run())
    return known, out, asked


def test_a_station_named_by_the_ai_brings_a_new_journey():
    assert "RTM" not in [h.station_code for h in select_change_stations("NZM", "NMH")]
    known, out, _ = improve({"stations": ["RTM"]}, {"picks": []})
    assert {len(r["legs"]) for r in known} == {1}
    assert [[l["train_no"] for l in r["legs"]] for r in out["routes"]] == [["12903", "19328"]]
    assert out["routes"][0]["best_fare"] == 300 and out["status"] == "ok"


def test_stations_that_cannot_work_are_dropped():
    # Unknown code, already checked, the start's own city, far out of the way, not text.
    _, out, _ = improve({"stations": ["ZZZZ", "KOTA", "NDLS", "MAS", 5, None, "rtm", "RTM"]}, {"picks": []})
    assert [s["code"] for s in out["stations"]] == ["RTM"]


def test_picks_show_only_reasons_true_of_that_journey():
    _, out, asked = improve({"stations": []}, {"picks": [
        {"id": 1, "reasons": ["LOWEST_FARE", "QUICKEST", "FREE_FOOD"]}, {"id": 1, "reasons": []},
        {"id": 99, "reasons": ["DIRECT"]}, {"id": "2", "reasons": []}, "x"]})
    assert "1. direct; leaves 2026-12-26 19:00" in asked[1]
    assert len(out["picks"]) == 1
    assert out["picks"][0]["id"].startswith("DIR-12963") and out["picks"][0]["reasons"] == ["Quickest with confirmed seats"]


def test_reasons_come_from_the_data():
    known, _, _ = improve({"stations": []}, {"picks": []})
    why = {x["route"]["legs"][0]["train_no"]: x["why"] for x in ai.facts(known, None, datetime.datetime(2026, 12, 24))}
    assert why["19999"]["LOWEST_FARE"] == "Lowest fare with confirmed seats"
    assert why["12963"]["MANY_SEATS"] == "30 or more seats left at this fare"
    assert "MANY_SEATS" not in why["19999"] and "DAYTIME" in why["19999"]


def test_night_waits_and_last_seats_are_pointed_out():
    first = train("1", "NZM", "KOTA", D1, "16:00", "06:00", SL=("AVAILABLE-3", 100), _2A=("AVAILABLE-90", 900))
    second = train("2", "KOTA", "NMH", D2, "03:30", "04:00", SL=("AVAILABLE-40", 100))
    _, out, _ = improve({"stations": []}, {"picks": [{"id": 1, "reasons": ["CHEAPER"]}, {"id": 2, "reasons": []}]}, trains=[DIRECT, first, second])
    notes = [p["cautions"] for p in out["picks"] if p["id"].startswith("CONN")]
    assert notes == [["5h 30m wait at Kota during the night", "Only 3 seats left at this fare"]]


def test_a_waitlist_is_never_picked_over_confirmed_seats():
    wl = train("11111", "NZM", "NMH", D1, "08:00", "05:00", SL=("GNWL 9/WL 4", 90))
    known, _, _ = improve({"stations": []}, {"picks": []}, trains=[DIRECT, SLOW, wl])
    rows = ai.facts(known, None, datetime.datetime(2026, 12, 24))
    assert len(known) == 3 and {x["route"]["legs"][0]["train_no"] for x in rows} == {"12963", "19999"}


def test_the_chosen_class_decides():
    known, _, _ = improve({"stations": []}, {"picks": []})
    assert [x["fare"] for x in ai.facts(known, "2A", datetime.datetime(2026, 12, 24))] == [1500]


def test_trains_that_have_left_are_not_picked():
    known, _, _ = improve({"stations": []}, {"picks": []})
    assert len(ai.facts(known, None, datetime.datetime(2026, 12, 26, 12))) == 1


@pytest.mark.parametrize("bad", [ai.AiUnavailable("down"), {}, {"stations": "RTM", "picks": 7}])
def test_a_broken_model_changes_nothing(bad):
    known, out, _ = improve(bad, bad)
    assert len(known) == 2 and out["routes"] == [] and out["picks"] == []


def test_the_same_trains_are_added_only_when_better():
    a = {"legs": [{"train_no": "1", "dep_date": "d"}], "booking_confidence": "CONFIRMED", "best_fare": 500}
    assert ai.new_journeys([{**a}], [a]) == []
    assert ai.new_journeys([{**a, "best_fare": 400}, {**a, "best_fare": 450}], [a]) == [{**a, "best_fare": 400}]
    assert ai.new_journeys([{**a, "booking_confidence": "REGRET"}], []) == []


def test_off_without_a_key():
    assert asyncio.run(main.ai_search("NZM", "NMH", D1, "GN", None)) == {"status": "off"}
    assert asyncio.run(main.ai_towns("NZM", "NMH")) == []


def test_the_next_model_is_asked_when_one_is_over_its_limit(monkeypatch):
    from aiohttp import web
    seen = []

    async def answer(request):
        body = await request.json()
        seen.append((body["model"], request.headers["Authorization"]))
        if body["model"] == "a":
            return web.Response(status=429, headers={"retry-after": "30"})
        return web.json_response({"choices": [{"message": {"content": json.dumps({"stations": ["RTM"]})}}]})

    async def run():
        app = web.Application()
        app.router.add_post("/chat/completions", answer)
        runner = web.AppRunner(app)
        await runner.setup()
        site = web.TCPSite(runner, "127.0.0.1", 0)
        await site.start()
        port = site._server.sockets[0].getsockname()[1]
        monkeypatch.setenv("SEARCH_AI_KEY", "k")
        monkeypatch.setenv("SEARCH_AI_URL", f"http://127.0.0.1:{port}")
        monkeypatch.setenv("SEARCH_AI_MODELS", "a,b")
        monkeypatch.setenv("NO_PROXY", "127.0.0.1")
        monkeypatch.setenv("no_proxy", "127.0.0.1")
        try:
            model = ai.Model()
            for _ in range(2):
                assert await model.ask("s", "u", {}) == {"stations": ["RTM"]}
            model._calls["b"] += [ai.time.time()] * ai.PER_DAY
            with pytest.raises(ai.AiUnavailable):
                await model.ask("s", "u", {})
        finally:
            await runner.cleanup()

    asyncio.run(run())
    assert seen == [("a", "Bearer k"), ("b", "Bearer k"), ("b", "Bearer k")]


def test_the_long_search_also_changes_at_named_towns():
    from app.train_bus import TrainBusPlanner
    planner = TrainBusPlanner(Client(ALL))
    codes = lambda more: [p.code for p in planner._places(None, "NZM", "NMH", True, more)]  # noqa: E731
    assert set(codes(["RTM", "ZZZZ", "KOTA"])) - set(codes([])) == {"RTM"}
