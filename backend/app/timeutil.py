"""Indian Standard Time helpers.

The server runs in UTC (Render), but train times, journey dates and "today"
are all Indian time. Using datetime.now() directly is 5h30m behind IST, which
made "today" wrong after 18:30 UTC and put chart times off by 5.5 hours.
"""

from datetime import datetime, timedelta, timezone

IST = timezone(timedelta(hours=5, minutes=30), name="IST")


def now_ist() -> datetime:
    """Current Indian time as a naive datetime (comparable with parsed train times)."""
    return datetime.now(IST).replace(tzinfo=None)
