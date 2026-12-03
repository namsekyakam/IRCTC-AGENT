"""
FastAPI Server for Public Universal IRCTC Agent & Smart Pathfinder.
Provides REST and Server-Sent Events (SSE) streaming APIs, station autocomplete,
and serves the React production web application.
"""

import asyncio
import json
import logging
import os
import sys
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional

_current_dir = os.path.dirname(os.path.abspath(__file__))
_backend_dir = os.path.dirname(_current_dir)
_root_dir = os.path.dirname(_backend_dir)
for p in [_root_dir, _backend_dir, _current_dir]:
    if p not in sys.path:
        sys.path.insert(0, p)

from dotenv import load_dotenv
load_dotenv()
load_dotenv(os.path.join(_backend_dir, ".env"))

from fastapi import FastAPI, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles

try:
    from app.engine import PublicSearchEngine
    from app.stations import STATIONS_DATA, search_stations
    from app.cache import search_cache, schedule_cache, multidate_cache
    from app.watchdog import watchdog_manager, calculate_charting_status
    from app.rail_metadata import ALL_QUOTAS, TRAIN_CATEGORIES, calculate_fare_breakdown
    from app.agent import IrctcAgentOrchestrator, get_mcp_tools_manifest, execute_mcp_tool
except ImportError:
    from backend.app.engine import PublicSearchEngine
    from backend.app.stations import STATIONS_DATA, search_stations
    from backend.app.cache import search_cache, schedule_cache, multidate_cache
    from backend.app.watchdog import watchdog_manager, calculate_charting_status
    from backend.app.rail_metadata import ALL_QUOTAS, TRAIN_CATEGORIES, calculate_fare_breakdown
    from backend.app.agent import IrctcAgentOrchestrator, get_mcp_tools_manifest, execute_mcp_tool

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("IrctcAgent.API")

app = FastAPI(
    title="IRCTC AGENT API",
    description="Public High-Performance Indian Railways Route & Live Seat Discovery Agent",
    version="2.0.0"
)

agent_orchestrator = IrctcAgentOrchestrator()

cors_origins_env = os.getenv("CORS_ORIGINS", "*")
allowed_origins = ["*"] if cors_origins_env == "*" else [o.strip() for o in cors_origins_env.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_origin_regex=r"https?://.*",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["*"],
)


@app.middleware("http")
async def cors_headers_middleware(request, call_next):
    origin = request.headers.get("origin") or "*"
    if request.method == "OPTIONS":
        headers = {
            "Access-Control-Allow-Origin": origin,
            "Access-Control-Allow-Credentials": "true",
            "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS, PATCH",
            "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Requested-With, Accept, Origin",
            "Access-Control-Max-Age": "86400",
        }
        return JSONResponse(content={"ok": True}, status_code=200, headers=headers)

    response = await call_next(request)
    if origin and origin != "*":
        response.headers["Access-Control-Allow-Origin"] = origin
        response.headers["Access-Control-Allow-Credentials"] = "true"
        response.headers["Access-Control-Allow-Methods"] = "GET, POST, PUT, DELETE, OPTIONS, PATCH"
        response.headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization, X-Requested-With, Accept, Origin"
    return response


@app.options("/{full_path:path}")
async def universal_preflight_handler(full_path: str):
    """Fallback explicit preflight responder for gateways and reverse proxies."""
    return JSONResponse(
        content={"ok": True},
        status_code=200,
        headers={
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Credentials": "true",
            "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS, PATCH",
            "Access-Control-Allow-Headers": "*",
            "Access-Control-Max-Age": "86400",
        },
    )

engine = PublicSearchEngine()


@app.get("/api/health")
async def health_check():
    return {"status": "ok", "service": "IRCTC Universal Pathfinder", "version": "2.0.0"}


@app.get("/api/stations/search")
async def autocomplete_stations(q: str = Query("", description="Station search query")):
    """Autocomplete search for any Indian railway station code, name, or city."""
    if not q or len(q.strip()) < 1:
        return []
    return search_stations(q, limit=10)


@app.get("/api/stations/popular")
async def get_popular_stations():
    """Returns top popular starting hubs for quick selection."""
    popular_codes = ["NDLS", "CSMT", "SBC", "HWH", "MAS", "SC", "ADI", "PUNE", "JU", "JP", "CNB", "PNBE"]
    results = []
    for s in STATIONS_DATA:
        if s.code in popular_codes:
            results.append({
                "code": s.code,
                "name": s.name,
                "city": s.city,
                "state": s.state,
                "cluster": s.cluster_id
            })
    return results


def normalize_date_ddmmyyyy(date_str: str) -> str:
    """Normalizes any date input (YYYY-MM-DD, DD-MM-YYYY, YYYY/MM/DD, DD/MM/YYYY) into DD-MM-YYYY."""
    if not date_str:
        return datetime.now().strftime("%d-%m-%Y")
    clean = str(date_str).strip().replace("/", "-")
    parts = clean.split("-")
    if len(parts) == 3:
        if len(parts[0]) == 4:  # YYYY-MM-DD
            return f"{parts[2].zfill(2)}-{parts[1].zfill(2)}-{parts[0]}"
        elif len(parts[2]) == 4:  # DD-MM-YYYY
            return f"{parts[0].zfill(2)}-{parts[1].zfill(2)}-{parts[2]}"
    return clean


@app.get("/api/search")
async def search_routes(
    from_stn: str = Query(..., alias="from", description="Origin station code e.g. JU or NDLS"),
    to_stn: str = Query(..., alias="to", description="Destination station code e.g. SBC or CSMT"),
    date: str = Query(..., description="Date of journey in DD-MM-YYYY or YYYY-MM-DD format"),
    quota: str = Query("GN", description="Quota code: GN, TQ, etc."),
    preferred_class: Optional[str] = Query(None, alias="class", description="Preferred class code e.g. 3A, 2A, SL")
):
    """
    Standard synchronous REST search endpoint returning scored and deduplicated routes.
    """
    src = from_stn.upper().strip()
    dst = to_stn.upper().strip()
    if src == dst:
        return JSONResponse(status_code=400, content={"status": "error", "message": "Origin and destination stations cannot be the same."})

    norm_date = normalize_date_ddmmyyyy(date)
    cache_key = f"{src}:{dst}:{norm_date}:{quota.upper()}:{preferred_class or 'ALL'}"
    cached = await search_cache.get(cache_key)
    if cached:
        return cached

    try:
        ranked = await engine.search_all(
            origin_code=src,
            dest_code=dst,
            doj=norm_date,
            quota=quota,
            preferred_class=preferred_class
        )

        serialized = [engine._serialize_itin(it, quota=quota) for it in ranked[:60]]
        confirmed_count = sum(1 for it in ranked if it.booking_confidence == "CONFIRMED")
        lowest_fare = min((it.best_fare for it in ranked if it.best_fare > 0), default=0)

        res_payload = {
            "status": "success",
            "origin": src,
            "destination": dst,
            "date": norm_date,
            "total_evaluated": len(ranked),
            "total_confirmed": confirmed_count,
            "lowest_fare": lowest_fare,
            # When this availability data was fetched from the source (UTC, ISO-8601).
            # Cached responses keep the original time so the UI can show real freshness.
            "fetched_at": datetime.now(timezone.utc).isoformat(),
            "routes": serialized
        }
        await search_cache.set(cache_key, res_payload, ttl=300)
        return res_payload
    except Exception as e:
        logger.exception("Search error")
        return JSONResponse(status_code=500, content={"status": "error", "message": str(e)})


@app.get("/api/search/stream")
async def stream_search_routes(
    from_stn: str = Query(..., alias="from"),
    to_stn: str = Query(..., alias="to"),
    date: str = Query(...),
    quota: str = Query("GN")
):
    """
    High-performance Server-Sent Events (SSE) streaming search.
    Instantly returns direct trains within 300ms, then streams connecting routes as they are found.
    """
    src = from_stn.upper().strip()
    dst = to_stn.upper().strip()
    if src == dst:
        return JSONResponse(status_code=400, content={"status": "error", "message": "Origin and destination stations cannot be the same."})

    norm_date = normalize_date_ddmmyyyy(date)

    async def event_generator():
        try:
            async for event in engine.stream_search(src, dst, norm_date, quota):
                yield f"data: {json.dumps(event)}\n\n"
        except Exception as e:
            logger.exception("Streaming error")
            yield f"data: {json.dumps({'type': 'error', 'message': str(e)})}\n\n"

    return StreamingResponse(event_generator(), media_type="text/event-stream")


_ct_instance = None
_SCHEDULE_CACHE = {}


def _get_ct_instance():
    global _ct_instance
    if _ct_instance is None:
        from MultiFeatures.IndianRailway import confirmtkt
        _ct_instance = confirmtkt.Confirmtkt()
    return _ct_instance


@app.get("/api/trains/{train_no}/schedule")
async def get_train_schedule(train_no: str, date: Optional[str] = Query(None)):
    """Fetch complete station stops, arrival/departure, halts, and platforms for a train."""
    clean_no = "".join(filter(str.isdigit, train_no))
    if not clean_no:
        return JSONResponse(status_code=400, content={"error": "Invalid train number"})

    use_date = normalize_date_ddmmyyyy(date) if date else datetime.now().strftime("%d-%m-%Y")
    cache_key = f"{clean_no}_{use_date}"
    cached = await schedule_cache.get(cache_key)
    if cached:
        return cached

    try:
        ct = _get_ct_instance()
        # Bypass the library's own train_schedule() validation: it checks against a
        # static hardcoded train-number list that is missing newer trains (e.g. some
        # Vande Bharat numbers), incorrectly rejecting real, currently-running trains.
        schedule_params = {
            "trainNo": clean_no,
            "date": use_date,
            "locale": "en",
            "session": ct._generate_random_hex_string(),
        }
        raw = await ct._fetch("api/trains/schedulewithintermediatestn", params=schedule_params, notSecured=True)
        if not raw or not isinstance(raw, dict):
            return JSONResponse(status_code=404, content={"error": "Schedule not found"})

        raw_sched = raw.get("Schedule") or []
        stops = []
        for s in raw_sched:
            stops.append({
                "code": s.get("StationCode"),
                "name": s.get("StationName"),
                "arrival": s.get("ArrivalTime") or "--:--",
                "departure": s.get("DepartureTime") or "--:--",
                "halt": s.get("HaltMinutes") or "",
                "platform": s.get("ExpectedPlatformNo") or "",
                "distance_km": s.get("Distance") or "0",
                "day": s.get("Day") or 1,
                "lat": s.get("Latitude"),
                "lon": s.get("Longitude"),
            })

        result = {
            "train_no": str(raw.get("TrainNo") or clean_no),
            "train_name": raw.get("TrainName") or "",
            "source": raw.get("Source") or raw.get("SourceCode"),
            "destination": raw.get("Destination") or raw.get("DestinationCode"),
            "total_duration": raw.get("TotalDuration") or "",
            "has_pantry": bool(raw.get("HasPantry")),
            "punctuality_rating": raw.get("PunctualityRating"),
            "food_rating": raw.get("FoodRating"),
            "cleanliness_rating": raw.get("CleanlinessRating"),
            "stops": stops
        }
        await schedule_cache.set(cache_key, result, ttl=86400)
        return result
    except Exception as e:
        logger.exception("Schedule lookup error")
        return JSONResponse(status_code=500, content={"error": str(e)})


@app.get("/api/trains/{train_no}/live-status")
async def get_live_train_status(train_no: str, date: Optional[str] = Query(None)):
    """Fetch real-time running status: current station, delay, departed/terminated state."""
    clean_no = "".join(filter(str.isdigit, train_no))
    if not clean_no:
        return JSONResponse(status_code=400, content={"error": "Invalid train number"})

    use_date = normalize_date_ddmmyyyy(date) if date else datetime.now().strftime("%d-%m-%Y")

    try:
        ct = _get_ct_instance()
        # Bypass the library's own validation for the same reason as the schedule lookup above.
        params = {
            "trainno": clean_no,
            "doj": use_date,
            "locale": "en",
            "session": ct._generate_random_hex_string(),
        }
        raw = await ct._fetch("api/trains/livestatusall", params=params, notSecured=True)
        if not raw or not isinstance(raw, dict):
            return JSONResponse(status_code=404, content={"error": "Live status not found"})

        stations = raw.get("stations") or []
        stops = [
            {
                "code": s.get("stnCode"),
                "name": s.get("stnCodeName"),
                "scheduled_arrival": s.get("schArrTime") or "",
                "scheduled_departure": s.get("schDepTime") or "",
                "actual_arrival": s.get("actArr") or "",
                "actual_departure": s.get("actDep") or "",
                "delay_minutes": max(s.get("delayArr") or 0, s.get("delayDep") or 0),
                "platform": s.get("ExpectedPlatformNo") or "",
                "has_arrived": bool(s.get("arr")),
                "has_departed": bool(s.get("dep")),
            }
            for s in stations
        ]

        return {
            "train_no": clean_no,
            "departed": bool(raw.get("departed")),
            "terminated": bool(raw.get("terminated")),
            "current_station_code": raw.get("curStn"),
            "current_station_name": raw.get("curStnName"),
            "last_updated": raw.get("lastUpdated"),
            "stops": stops,
        }
    except Exception as e:
        logger.exception("Live status lookup error")
        return JSONResponse(status_code=500, content={"error": str(e)})


@app.get("/api/availability/multi-date")
async def get_multi_date_availability(
    from_stn: str = Query(..., alias="from"),
    to_stn: str = Query(..., alias="to"),
    start_date: str = Query(..., description="DD-MM-YYYY or YYYY-MM-DD format"),
    days: int = Query(5, ge=1, le=7),
    quota: str = Query("GN")
):
    """
    Checks direct availability across 5 consecutive travel dates in parallel.
    Provides instant multi-date comparison strip.
    """
    src = from_stn.upper().strip()
    dst = to_stn.upper().strip()
    norm_start_date = normalize_date_ddmmyyyy(start_date)

    md_cache_key = f"{src}:{dst}:{norm_start_date}:{days}:{quota.upper()}"
    cached = await multidate_cache.get(md_cache_key)
    if cached:
        return cached

    try:
        start_dt = datetime.strptime(norm_start_date, "%d-%m-%Y")
    except Exception:
        return JSONResponse(status_code=400, content={"error": "Invalid date format. Use DD-MM-YYYY or YYYY-MM-DD"})

    date_objs = [start_dt + timedelta(days=i) for i in range(days)]
    date_strs = [d.strftime("%d-%m-%Y") for d in date_objs]

    tasks = [
        engine.client.fetch_trains(src, dst, d_str, quota)
        for d_str in date_strs
    ]
    results = await asyncio.gather(*tasks, return_exceptions=True)

    summary = []
    for d_obj, d_str, trains in zip(date_objs, date_strs, results):
        if isinstance(trains, Exception) or not trains:
            trains_list = []
        else:
            trains_list = trains

        confirmed_count = 0
        rac_count = 0
        min_fare = 999999
        best_status = "NO DIRECT TRAINS" if not trains_list else "WL / CLOSED"

        for t in trains_list:
            avail = t.get("availability") or {}
            fares = t.get("fares_by_class") or {}
            for f in fares.values():
                if 0 < f < min_fare:
                    min_fare = f

            has_avail = any(c.get("is_available") for c in avail.values())
            has_rac = any(c.get("is_rac") for c in avail.values())

            if has_avail:
                confirmed_count += 1
                best_status = "AVAILABLE"
            elif has_rac:
                rac_count += 1
                if best_status != "AVAILABLE":
                    best_status = "RAC"

        summary.append({
            "date": d_str,
            "iso_date": d_obj.strftime("%Y-%m-%d"),
            "day_name": d_obj.strftime("%a"),
            "formatted_display": d_obj.strftime("%d %b"),
            "total_direct_trains": len(trains_list),
            "confirmed_trains": confirmed_count,
            "rac_trains": rac_count,
            "status_label": best_status,
            "lowest_fare": min_fare if min_fare != 999999 else 0
        })

    response_data = {
        "from": src,
        "to": dst,
        "quota": quota,
        "dates": summary
    }
    await multidate_cache.set(md_cache_key, response_data, ttl=300)
    return response_data


@app.get("/api/charting/status")
async def get_charting_status(
    dep_time: str = Query(..., description="Train departure time HH:MM"),
    date: str = Query(..., description="Journey date DD-MM-YYYY or YYYY-MM-DD")
):
    """Calculates 1st & 2nd chart preparation timeline and current booking vacancy window."""
    norm_date = normalize_date_ddmmyyyy(date)
    return calculate_charting_status(dep_time, norm_date)


_TRAIN_SEARCH_CACHE: Dict[str, Any] = {}


@app.get("/api/trains/search")
async def search_trains_by_name_or_number(q: str = Query("", description="Train number or name query")):
    """Autocomplete search for a train by number or name."""
    query = q.strip()
    if len(query) < 2:
        return []
    cache_key = query.lower()
    if cache_key in _TRAIN_SEARCH_CACHE:
        return _TRAIN_SEARCH_CACHE[cache_key]
    try:
        ct = _get_ct_instance()
        raw = await ct.train_search(query)
        results = [
            {"train_number": str(item.get("Key", "")).strip(), "train_name": str(item.get("Value", "")).strip()}
            for item in (raw or [])
            if item.get("Key")
        ][:10]
        _TRAIN_SEARCH_CACHE[cache_key] = results
        return results
    except Exception as e:
        logger.warning(f"Train search failed for '{query}': {e}")
        return []


def _first(d: dict, *keys):
    """First non-empty value among the given keys."""
    for k in keys:
        v = d.get(k)
        if v not in (None, "", [], {}):
            return v
    return None


def _normalize_pnr_passengers(raw: dict) -> list:
    """
    ConfirmTkt returns passengers as a list of objects (field names vary a little between
    responses). Turn them into a flat, predictable list so the frontend never has to render
    a raw object. Values are passed through as received; nothing is guessed.
    """
    items = _first(raw, "PassengerStatus", "PassengerStatusList", "passengerList")
    if isinstance(items, str):
        return [{"number": 1, "booking_status": None, "current_status": items, "coach": None, "berth": None, "prediction": None}]
    if not isinstance(items, list):
        return []
    out = []
    for i, p in enumerate(items, start=1):
        if not isinstance(p, dict):
            out.append({"number": i, "booking_status": None, "current_status": str(p), "coach": None, "berth": None, "prediction": None})
            continue
        out.append({
            "number": _first(p, "Number", "PassengerNo", "passengerSerialNumber") or i,
            "booking_status": _first(p, "BookingStatusNew", "BookingStatus", "bookingStatusDetails"),
            "current_status": _first(p, "CurrentStatusNew", "CurrentStatus", "currentStatusDetails"),
            "coach": _first(p, "CurrentCoachId", "Coach", "BookingCoachId"),
            "berth": _first(p, "CurrentBerthNo", "Berth", "BookingBerthNo"),
            "prediction": _first(p, "ConfirmTktStatus", "Prediction"),
        })
    return out


def _friendly_pnr_error(msg: str) -> str:
    low = (msg or "").lower()
    if "flushed" in low or "not yet generated" in low:
        return "This PNR wasn't found. It may be mistyped, not generated yet, or too old (Indian Railways removes PNRs some time after the journey)."
    if "invalid" in low:
        return "This PNR number isn't valid. Check the 10 digits on your ticket."
    return msg or "PNR not found"


@app.get("/api/pnr/{pnr}")
async def get_pnr_status(pnr: str):
    """Looks up PNR status: train, journey, boarding point, chart status, and passenger status."""
    clean_pnr = "".join(filter(str.isdigit, pnr))
    if len(clean_pnr) != 10:
        return JSONResponse(status_code=400, content={"error": "PNR must be a 10-digit number"})

    try:
        ct = _get_ct_instance()
        raw = await ct.pnr_info(int(clean_pnr))
    except Exception as e:
        logger.exception("PNR lookup error")
        return JSONResponse(
            status_code=502,
            content={"error": "The PNR service didn't respond. Please try again in a minute.", "detail": str(e)[:200]},
        )

    if not isinstance(raw, dict) or not raw:
        return JSONResponse(status_code=502, content={"error": "The PNR service returned an empty answer. Please try again in a minute."})
    if raw.get("Error"):
        return JSONResponse(status_code=404, content={"error": _friendly_pnr_error(str(raw.get("Error")))})

    passengers = _normalize_pnr_passengers(raw)
    if not raw.get("TrainNo") and not passengers:
        return JSONResponse(status_code=404, content={"error": "No details were returned for this PNR."})

    return {
        "pnr": clean_pnr,
        "train_no": raw.get("TrainNo"),
        "train_name": raw.get("TrainName"),
        "doj": raw.get("Doj") or raw.get("DateOfJourney"),
        "from_station": raw.get("From") or raw.get("SourceDoj"),
        "to_station": raw.get("To"),
        "boarding_point": raw.get("BoardingPoint") or raw.get("BoardingStationName"),
        "reservation_upto": raw.get("ReservationUpto") or raw.get("ReservationUptoName"),
        "travel_class": raw.get("Class"),
        "quota": raw.get("Quota"),
        "chart_prepared": bool(raw.get("ChartPrepared")),
        "passenger_count": raw.get("PassengerCount") or len(passengers) or None,
        "passengers": passengers,
        "departure_time": raw.get("DepartureTime"),
        "arrival_time": raw.get("ArrivalTime"),
        "platform": raw.get("ExpectedPlatformNo"),
        "booking_fare": raw.get("BookingFare"),
        "ticket_fare": raw.get("TicketFare"),
        "checked_at": datetime.now(timezone.utc).isoformat(),
    }


@app.get("/api/vacancy-finder")
async def vacancy_finder(
    train_no: str = Query(..., description="Train number e.g. 12951"),
    from_stn: str = Query(..., alias="from", description="Boarding station code"),
    to_stn: str = Query(..., alias="to", description="Destination station code"),
    date: str = Query(..., description="Journey date"),
    quota: str = Query("GN", description="Quota code: GN, TQ, etc.")
):
    """
    Finds live seat availability for a specific train plus same-train split
    seat-hopping suggestions through corridor hub stations.
    """
    src = from_stn.upper().strip()
    dst = to_stn.upper().strip()
    if src == dst:
        return JSONResponse(status_code=400, content={"status": "error", "message": "Origin and destination stations cannot be the same."})

    norm_date = normalize_date_ddmmyyyy(date)
    try:
        result = await engine.find_vacancy_and_hops(train_no, src, dst, norm_date, quota)
        if result.get("found") and result.get("departure_time"):
            result["charting_status"] = calculate_charting_status(result["departure_time"], norm_date)
        else:
            result["charting_status"] = None
        return result
    except Exception as e:
        logger.exception("Vacancy finder error")
        return JSONResponse(status_code=500, content={"status": "error", "message": str(e)})


@app.post("/api/watchdog/subscribe")
async def subscribe_watchdog(payload: dict):
    """Subscribes an alert for seat availability changes on a train."""
    raw_doj = payload.get("doj", "")
    norm_doj = normalize_date_ddmmyyyy(raw_doj)
    return watchdog_manager.subscribe(
        train_no=payload.get("train_no", ""),
        doj=norm_doj,
        from_stn=payload.get("from_stn", ""),
        to_stn=payload.get("to_stn", ""),
        travel_class=payload.get("travel_class", "3A"),
        quota=payload.get("quota", "GN"),
        target_status=payload.get("target_status", "AVAILABLE"),
        notify_channel=payload.get("notify_channel", "browser_push"),
        contact=payload.get("contact", "")
    )


@app.get("/api/watchdog/list")
async def list_watchdogs():
    """Returns active watchlist alert subscriptions."""
    return {"alerts": watchdog_manager.list_alerts()}


@app.delete("/api/watchdog/{alert_id}")
async def delete_watchdog(alert_id: str):
    """Removes an active seat watchdog alert."""
    return {"success": watchdog_manager.remove_alert(alert_id)}


@app.post("/api/watchdog/check")
async def trigger_watchdog_check():
    """Checks live seat status for active watchdog subscriptions."""
    updated = await watchdog_manager.check_all(engine.client)
    return {"checked_count": len(updated), "alerts": updated}


@app.get("/api/quotas")
async def get_all_quotas():
    """Returns all 8 supported Indian Railways quotas and booking rules."""
    return {"quotas": list(ALL_QUOTAS.values())}


@app.get("/api/trains/categories")
async def get_train_categories():
    """Returns available train type filters."""
    return {"categories": TRAIN_CATEGORIES}


@app.get("/api/fares/breakdown")
async def get_fare_breakdown(
    fare: int = Query(..., description="Total fare amount in INR"),
    travel_class: str = Query("3A", alias="class", description="Class code e.g. 3A, 2A, SL")
):
    """Calculates official IRCTC fare breakdown (base fare, reservation fee, superfast, GST)."""
    return calculate_fare_breakdown(fare, travel_class)


# ==========================================
# AGENTIC AI & MCP ENDPOINTS
# ==========================================

@app.get("/api/agent/models")
async def get_agent_models():
    """Returns available AI providers and model recommendations."""
    return {
        "providers": [
            {
                "id": "ollama",
                "name": "Ollama / Cloud Ollama",
                "description": "High performance local/cloud inference (Default: gemma4:31b)",
                "default": True,
                "requiresKey": False,
                "endpointDefault": "http://localhost:11434/v1",
                "models": ["gemma4:31b", "llama3.2", "qwen2.5", "mistral"]
            },
            {
                "id": "auto",
                "name": "Smart IRCTC Engine (Free / No Key Required)",
                "description": "Fast heuristic NLP agent executing live railway search tools directly",
                "default": False,
                "requiresKey": False
            },
            {
                "id": "gemini",
                "name": "Google Gemini",
                "description": "Gemini 2.5 Flash / Pro (Google AI Studio Key)",
                "default": False,
                "requiresKey": True,
                "models": ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-pro"]
            },
            {
                "id": "openai",
                "name": "OpenAI",
                "description": "GPT-4o / GPT-4o-mini (OpenAI API Key)",
                "default": False,
                "requiresKey": True,
                "models": ["gpt-4o-mini", "gpt-4o"]
            }
        ]
    }


@app.post("/api/agent/chat")
async def chat_with_agent(payload: dict):
    """
    Streaming SSE chat endpoint for the IRCTC Agent Copilot.
    Receives chat messages and user LLM configuration (BYOK).
    Streams thought steps, delta tokens, and final itinerary cards.
    """
    messages = payload.get("messages") or []
    config = payload.get("config") or {}

    async def event_generator():
        try:
            async for event in agent_orchestrator.stream_chat(messages, config):
                yield f"data: {json.dumps(event)}\n\n"
        except Exception as e:
            logger.exception("Agent chat streaming failed")
            yield f"data: {json.dumps({'type': 'error', 'message': str(e)})}\n\n"

    return StreamingResponse(event_generator(), media_type="text/event-stream")


@app.get("/api/agent/mcp/tools")
async def get_mcp_tools():
    """Returns MCP tools manifest for external agents (Claude, Cursor, etc.)."""
    return {"tools": get_mcp_tools_manifest()}


@app.post("/api/agent/mcp/call")
async def call_mcp_tool(payload: dict):
    """Executes an MCP tool call directly."""
    name = payload.get("name", "")
    args = payload.get("arguments", {})
    return await execute_mcp_tool(name, args)


# Mount React production build if available
dist_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "frontend", "dist")
if os.path.exists(dist_dir):
    app.mount("/", StaticFiles(directory=dist_dir, html=True), name="frontend")


if __name__ == "__main__":
    import uvicorn
    port = int(os.getenv("X_ZOHO_CATALYST_LISTEN_PORT", os.getenv("PORT", 8000)))
    uvicorn.run(app, host="0.0.0.0", port=port)
