"""
Checks that /api/search tells "provider unavailable" apart from "no trains",
and only reports a data timestamp that came from a real lookup.

Run from backend/:  python -m pytest tests -q
The upstream provider is replaced with a fake, so no network is needed.
All train data below is test fixture data, not real availability.
"""
import os
import sys

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import main  # noqa: E402

FIXTURE_TRAIN = {
    "trainNumber": "00001",
    "trainName": "FIXTURE EXPRESS",
    "fromStnCode": "NDLS",
    "toStnCode": "MMCT",
    "departureTime": "16:55",
    "arrivalTime": "08:35",
    "duration": "15:40",
    "distance": 1386,
    "avaiblitycache": {
        "3A": {"Availability": "AVAILABLE-0042", "Prediction": "", "Fare": "2445"},
        "SL": {"Availability": "GNWL 31/WL 18", "Prediction": "", "Fare": "925"},
    },
}


class FakeProvider:
    def __init__(self, mode):
        self.mode = mode

    async def available_trains(self, src, dest, doj, quota):
        if self.mode == "down":
            raise ConnectionError("Cannot connect to the internet")
        if self.mode == "partial" and (src, dest) != ("NDLS", "MMCT"):
            raise ConnectionError("timeout")
        if self.mode == "empty":
            return {"trainBtwnStnsList": []}
        if (src, dest) == ("NDLS", "MMCT"):
            return {"trainBtwnStnsList": [FIXTURE_TRAIN]}
        return {"trainBtwnStnsList": []}


@pytest.fixture
def api(monkeypatch):
    def make(mode):
        client = main.engine.client
        monkeypatch.setattr(client, "_ct", FakeProvider(mode))
        client._cache.clear()
        main.search_cache._store.clear()
        return TestClient(main.app)
    return make


def _search(tc, date):
    return tc.get("/api/search", params={"from": "NDLS", "to": "MMCT", "date": date, "quota": "GN"})


def test_provider_down_is_not_reported_as_no_trains(api):
    r = _search(api("down"), "2030-01-10")
    assert r.status_code == 503
    body = r.json()
    assert body["status"] == "provider_error"
    assert body["provider"]["state"] == "unavailable"
    assert body["provider"]["data_as_of"] is None


def test_empty_answer_is_no_trains_with_real_timestamp(api):
    r = _search(api("empty"), "2030-01-11")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "success"
    assert body["routes"] == []
    assert body["provider"]["state"] == "ok"
    assert body["provider"]["data_as_of"]


def test_partial_outage_is_flagged(api):
    r = _search(api("partial"), "2030-01-12")
    body = r.json()
    assert body["status"] == "success"
    assert body["provider"]["state"] == "partial"
    assert 0 < body["provider"]["failed_lookups"] < body["provider"]["lookups"]
    assert any(leg["train_no"] == "00001" for rt in body["routes"] for leg in rt["legs"])


def test_ok_results_carry_timestamp(api):
    body = _search(api("ok"), "2030-01-13").json()
    assert body["provider"]["state"] == "ok"
    assert body["provider"]["data_as_of"].endswith("Z")
    assert body["total_confirmed"] >= 1


def test_multi_date_marks_unknown_when_provider_down(api):
    r = api("down").get("/api/availability/multi-date", params={"from": "NDLS", "to": "MMCT", "start_date": "20-01-2030", "days": 2})
    assert r.status_code == 200, r.text
    for item in r.json()["dates"]:
        assert item["data_available"] is False
        assert item["status_label"] == "UNKNOWN"


def test_multi_date_ok(api):
    r = api("ok").get("/api/availability/multi-date", params={"from": "NDLS", "to": "MMCT", "start_date": "22-01-2030", "days": 2})
    for item in r.json()["dates"]:
        assert item["data_available"] is True
        assert item["confirmed_trains"] == 1


def test_legs_carry_full_station_names(api):
    body = _search(api("ok"), "2030-01-14").json()
    leg = body["routes"][0]["legs"][0]
    assert leg["from"] == "NDLS" and leg["from_name"] == "New Delhi"
    assert leg["to_name"]
