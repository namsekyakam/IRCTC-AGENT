"""
IRCTC AGENT Seat Watchdog & Train Charting Preparation Engine.
Tracks chart preparation timelines (1st Chart: 20:00 previous evening or 10 hrs before, 2nd Chart @ 30mins)
and manages subscriber seat availability watchdogs.
"""

from datetime import datetime, timedelta
import uuid
from typing import Any, Dict, List
try:
    from app.timeutil import now_ist
except ImportError:
    from backend.app.timeutil import now_ist


class WatchdogManager:
    """
    Seat alerts. Alerts live in the visitor's own browser; the server only checks
    them on request and never keeps a shared list, so one visitor can never see
    another visitor's alerts.
    """

    def subscribe(
        self,
        train_no: str,
        doj: str,
        from_stn: str,
        to_stn: str,
        travel_class: str = "3A",
        quota: str = "GN",
        target_status: str = "AVAILABLE",
        **_ignored: Any,
    ) -> Dict[str, Any]:
        """Builds a normalized alert record for the browser to keep."""
        return {
            "id": f"WD-{uuid.uuid4().hex[:8].upper()}",
            "train_no": str(train_no).strip(),
            "doj": doj,
            "from_stn": str(from_stn).upper().strip(),
            "to_stn": str(to_stn).upper().strip(),
            "travel_class": str(travel_class).upper().strip(),
            "quota": str(quota).upper().strip() or "GN",
            "target_status": "RAC" if str(target_status).upper() == "RAC" else "AVAILABLE",
            "created_at": now_ist().isoformat(),
            "status": "ACTIVE",
            "last_checked": None,
            "last_seen_seats": "Not checked yet",
        }

    async def check_alerts(self, client, alerts: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """Checks live seat status for the given alerts (at most 20) and flags any that are met."""
        results = []
        for raw in alerts[:20]:
            if not isinstance(raw, dict):
                continue
            alert = self.subscribe(
                train_no=raw.get("train_no", ""),
                doj=raw.get("doj", ""),
                from_stn=raw.get("from_stn", ""),
                to_stn=raw.get("to_stn", ""),
                travel_class=raw.get("travel_class", "3A"),
                quota=raw.get("quota", "GN"),
                target_status=raw.get("target_status", "AVAILABLE"),
            )
            alert["id"] = str(raw.get("id") or alert["id"])[:40]
            alert["created_at"] = raw.get("created_at") or alert["created_at"]
            if not alert["train_no"] or not alert["from_stn"] or not alert["to_stn"]:
                continue
            try:
                trains = await client.fetch_trains(alert["from_stn"], alert["to_stn"], alert["doj"], alert["quota"])
                same = [t for t in trains if str(t.get("train_number")) == alert["train_no"]]
                # The source also returns the train at nearby stations, where seats can differ.
                target_train = min(
                    same,
                    key=lambda t: (t.get("from_station") != alert["from_stn"]) + (t.get("to_station") != alert["to_stn"]),
                    default=None,
                )
                alert["last_checked"] = now_ist().isoformat()
                if target_train:
                    avail = target_train.get("availability", {}).get(alert["travel_class"], {})
                    alert["last_seen_seats"] = avail.get("raw_status") or "Not available"
                    is_target_met = (
                        (alert["target_status"] == "AVAILABLE" and avail.get("is_available")) or
                        (alert["target_status"] == "RAC" and (avail.get("is_available") or avail.get("is_rac")))
                    )
                    if is_target_met:
                        alert["status"] = "TRIGGERED"
                        alert["triggered_at"] = now_ist().isoformat()
                else:
                    answered = client.has_answer(alert["from_stn"], alert["to_stn"], alert["doj"], alert["quota"])
                    alert["last_seen_seats"] = "Train not found on this date" if answered else "Could not check right now"
            except Exception:
                alert["last_checked"] = now_ist().isoformat()
                alert["last_seen_seats"] = "Could not check right now"
            results.append(alert)
        return results


def calculate_charting_status(
    departure_time_str: str,
    journey_date_str: str
) -> Dict[str, Any]:
    """
    Computes Indian Railways charting preparation status (rules in force since 30 Dec 2025):
    - 1st Chart: trains leaving 05:01-14:00 get their chart at 20:00 the previous evening;
      all other trains get it 10 hours before departure.
    - 2nd Chart: Final chart generated about 30 minutes before departure.
    - Current Booking: Counter open between 1st & 2nd chart for unsold berths.
    All times are Indian Standard Time.
    """
    try:
        dep_dt = datetime.strptime(f"{journey_date_str} {departure_time_str}", "%d-%m-%Y %H:%M")
    except Exception:
        # Fallback to today if format error
        dep_dt = now_ist() + timedelta(hours=12)

    now = now_ist()
    dep_minutes = dep_dt.hour * 60 + dep_dt.minute
    if 5 * 60 < dep_minutes <= 14 * 60:
        first_chart_dt = (dep_dt - timedelta(days=1)).replace(hour=20, minute=0, second=0, microsecond=0)
    else:
        first_chart_dt = dep_dt - timedelta(hours=10)
    second_chart_dt = dep_dt - timedelta(minutes=30)

    mins_to_dep = int((dep_dt - now).total_seconds() / 60)
    mins_to_chart1 = int((first_chart_dt - now).total_seconds() / 60)

    is_first_chart = now >= first_chart_dt
    is_second_chart = now >= second_chart_dt
    is_current_booking = is_first_chart and not is_second_chart

    if is_second_chart:
        status_code = "CHART_FINALIZED"
        status_label = "Final Chart Prepared"
        tip = "Train departure is imminent (within 30 mins). Chart is closed."
    elif is_current_booking:
        status_code = "CURRENT_BOOKING_OPEN"
        status_label = "Current Reservation Open"
        tip = "First chart prepared! Vacant berths are now bookable online at flat base fare."
    else:
        status_code = "CHARTING_PENDING"
        hours_left = max(0, round(mins_to_chart1 / 60, 1))
        status_label = f"Chart 1 in {hours_left} hrs"
        tip = f"First chart will be generated at {first_chart_dt.strftime('%H:%M (%d %b)')}."

    return {
        "scheduled_departure": dep_dt.strftime("%d-%b %H:%M"),
        "first_chart_time": first_chart_dt.strftime("%d-%b %H:%M"),
        "second_chart_time": second_chart_dt.strftime("%d-%b %H:%M"),
        "is_first_chart_prepared": is_first_chart,
        "is_second_chart_prepared": is_second_chart,
        "is_current_booking_open": is_current_booking,
        "minutes_to_departure": mins_to_dep,
        "minutes_to_first_chart": mins_to_chart1,
        "status_code": status_code,
        "status_label": status_label,
        "guidance_tip": tip
    }


# Global watchdog manager singleton
watchdog_manager = WatchdogManager()
