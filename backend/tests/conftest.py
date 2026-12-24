"""The tests use fixed journey dates, so the clock is fixed too: 24 Dec 2026, 10:00 in India."""
import datetime

import pytest

from app import train_bus


@pytest.fixture(autouse=True)
def fixed_clock(monkeypatch):
    ist = datetime.timezone(datetime.timedelta(hours=5, minutes=30))
    monkeypatch.setattr(train_bus, "now_ist", lambda: datetime.datetime(2026, 12, 24, 10, 0, tzinfo=ist))
