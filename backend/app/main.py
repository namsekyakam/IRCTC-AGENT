"""
FastAPI Server for Public Universal IRCTC Agent & Smart Pathfinder.
Provides REST and Server-Sent Events (SSE) streaming APIs, station autocomplete,
and serves the React production web application.
"""

import asyncio
import json
import logging
import os
import re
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
try:
    from app.timeutil import now_ist
except ImportError:
    from backend.app.timeutil import now_ist
load_dotenv()
load_dotenv(os.path.join(_backend_dir, ".env"))

from fastapi import FastAPI, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles

try:
    from app.client import start_usage
    from app.ai_finder import AiFinder, AiUnavailable
    from app.engine import PublicSearchEngine
    from app.train_bus import TrainBusPlanner
    from app.via import ViaStationPlanner
    from app.stations import STATIONS_DATA, search_stations
    from app.cache import search_cache, schedule_cache, multidate_cache
    from app.watchdog import watchdog_manager, calculate_charting_status
    from app.rail_metadata import ALL_QUOTAS, TRAIN_CATEGORIES, calculate_fare_breakdown
    from app.agent import IrctcAgentOrchestrator, get_mcp_tools_manifest, execute_mcp_tool
except ImportError:
    from backend.app.client import start_usage
    from backend.app.ai_finder import AiFinder, AiUnavailable
    from backend.app.engine import PublicSearchEngine
    from backend.app.train_bus import TrainBusPlanner
    from backend.app.via import ViaStationPlanner
    from backend.app.stations import STATIONS_DATA, search_stations
    from backend.app.cache import search_cache, schedule_cache, multidate_cache
    from backend.app.watchdog import watchdog_manager, calculate_charting_status
    from backend.app.rail_metadata import ALL_QUOTAS, TRAIN_CATEGORIES, calculate_fare_breakdown
    from backend.app.agent import IrctcAgentOrchestrator, get_mcp_tools_manifest, execute_mcp_tool

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("IrctcAgent.API")

app = FastAPI(
    title="Safarnama API",
    description="Public High-Performance Indian Railways Route & Live Seat Discovery Agent",
    version="2.0.0"
)

agent_orchestrator = IrctcAgentOrchestrator()

cors_origins_env = os.getenv("CORS_ORIGINS", "*")
allowed_origins = ["*"] if cors_origins_env == "*" else [o.strip() for o in cors_origins_env.split(",") if o.strip()]

app.add_middleware(GZipMiddleware, minimum_size=2000)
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
    # The page itself must never be cached, so a new deploy shows up on the next visit.
    # Built files under /assets/ have a content hash in their names, so they can be cached for good.
    path = request.url.path
    if path.startswith("/assets/"):
        response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
    elif not path.startswith("/api/") and "text/html" in (response.headers.get("content-type") or ""):
        response.headers["Cache-Control"] = "no-cache"
    elif not path.startswith("/api/") and "Cache-Control" not in response.headers:
        # Logos, icons and the manifest keep fixed names, so browsers must re-check them
        # (a cheap ETag check) instead of guessing how long to keep an old copy.
        response.headers["Cache-Control"] = "no-cache"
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

def seat_time(usage) -> str:
    """When the oldest seat data in this answer was read from the source."""
    return datetime.fromtimestamp(usage["oldest"], timezone.utc).isoformat()


engine = PublicSearchEngine()
MAX_VIA = 400  # journeys sent for one via-station search; the page says when there were more
train_bus_planner = TrainBusPlanner(engine.client)
via_planner = ViaStationPlanner(engine.client)
ai_finder = AiFinder(engine)
AI_TOWNS = 4  # stations named by the AI that the long train-only search adds; each one adds many lookups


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
        return now_ist().strftime("%d-%m-%Y")
    clean = str(date_str).strip().replace("/", "-")
    parts = clean.split("-")
    if len(parts) == 3:
        if len(parts[0]) == 4:  # YYYY-MM-DD
            return f"{parts[2].zfill(2)}-{parts[1].zfill(2)}-{parts[0]}"
        elif len(parts[2]) == 4:  # DD-MM-YYYY
            return f"{parts[0].zfill(2)}-{parts[1].zfill(2)}-{parts[2]}"
    return clean


def journey_date_error(norm_date: str) -> Optional[str]:
    """Returns a friendly message if the journey date is not a real date or is already in the past (IST)."""
    try:
        d = datetime.strptime(norm_date, "%d-%m-%Y").date()
    except ValueError:
        return "Please choose a valid journey date."
    if d < now_ist().date() - timedelta(days=1):
        return "That journey date is in the past. Please choose today or a later date."
    return None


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
    date_err = journey_date_error(norm_date)
    if date_err:
        return JSONResponse(status_code=400, content={"status": "error", "message": date_err})
    cache_key = f"{src}:{dst}:{norm_date}:{quota.upper()}:{preferred_class or 'ALL'}"
    cached = await search_cache.get(cache_key)
    if cached:
        return cached

    try:
        usage, report = start_usage(), {}
        ranked = await engine.search_all(
            origin_code=src,
            dest_code=dst,
            doj=norm_date,
            quota=quota,
            preferred_class=preferred_class,
            report=report,
        )

        serialized = [engine._serialize_itin(it, quota=quota) for it in ranked]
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
            # When the oldest availability data here was fetched from the source (UTC, ISO-8601).
            # Cached responses keep the original time so the UI can show real freshness.
            "fetched_at": seat_time(usage),
            # Lookups the source didn't answer, and one-change journeys beyond what the page gets.
            "checked": {"searches": usage["searches"], "failed": usage["failed"], **report},
            # The page asks /api/search/ai next when this is true.
            "ai": ai_finder.on,
            "routes": serialized
        }
        # Don't hold on to an incomplete answer: the next try may get through.
        if not usage["failed"]:
            await search_cache.set(cache_key, res_payload, ttl=180)
        return res_payload
    except Exception as e:
        logger.exception("Search error")
        return JSONResponse(status_code=500, content={"status": "error", "message": str(e)})


@app.get("/api/search/ai")
async def ai_search(
    from_stn: str = Query(..., alias="from", description="Origin station code"),
    to_stn: str = Query(..., alias="to", description="Destination station code"),
    date: str = Query(..., description="Journey date"),
    quota: str = Query("GN", description="Quota code"),
    preferred_class: Optional[str] = Query(None, alias="class", description="Class every train must have"),
):
    """What the AI adds to the normal search for the same trip: journeys through more stations and
    up to three picks. The page asks for this after it has shown the normal results."""
    if not ai_finder.on:
        return {"status": "off"}
    base = await search_routes(from_stn, to_stn, date, quota, preferred_class)
    if isinstance(base, JSONResponse):
        return base
    src, dst, doj, quota = base["origin"], base["destination"], base["date"], quota.upper()
    cache_key = f"ai:{src}:{dst}:{doj}:{quota}:{preferred_class or 'ALL'}"
    cached = await search_cache.get(cache_key)
    if cached:
        return cached
    try:
        usage = start_usage()
        found = await ai_finder.improve(src, dst, doj, quota, preferred_class, base["routes"])
        payload = {**found, "fetched_at": seat_time(usage), "failed_lookups": usage["failed"]}
        if found["status"] == "ok" and not usage["failed"]:
            await search_cache.set(cache_key, payload, ttl=180)
        return payload
    except Exception:
        logger.exception("AI search error")
        return JSONResponse(status_code=500, content={"status": "error", "message": "The AI check failed."})


async def ai_towns(src: str, dst: str) -> list:
    """Stations named by the AI for the long train-only search. Empty when it is off or fails."""
    if not ai_finder.on:
        return []
    try:
        return (await ai_finder.stations(src, dst))[:AI_TOWNS]
    except AiUnavailable as e:
        logger.warning("AI stations: %s", e)
        return []


@app.get("/api/search/via")
async def search_via_station(
    from_stn: str = Query(..., alias="from", description="Origin station code"),
    via_stn: str = Query(..., alias="via", description="Station where the traveller wants to change trains"),
    to_stn: str = Query(..., alias="to", description="Destination station code"),
    date: str = Query(..., description="Journey date"),
    quota: str = Query("GN", description="Quota code"),
    preferred_class: Optional[str] = Query(None, alias="class", description="Preferred class code"),
    via_city: bool = Query(False, description="Any station of the via city will do"),
):
    """Journeys that go through one chosen station, confirmed seats first."""
    src, via, dst = (c.upper().strip() for c in (from_stn, via_stn, to_stn))
    if src == dst:
        return JSONResponse(status_code=400, content={"status": "error", "message": "Origin and destination stations cannot be the same."})
    if via in (src, dst):
        return JSONResponse(status_code=400, content={"status": "error", "message": "The via station must be different from where you start and finish."})
    norm_date = normalize_date_ddmmyyyy(date)
    date_err = journey_date_error(norm_date)
    if date_err:
        return JSONResponse(status_code=400, content={"status": "error", "message": date_err})
    cache_key = f"via:{src}:{via}:{int(via_city)}:{dst}:{norm_date}:{quota.upper()}:{preferred_class or 'ALL'}"
    cached = await search_cache.get(cache_key)
    if cached:
        return cached
    try:
        usage = start_usage()
        found = await via_planner.search(src, via, dst, norm_date, quota.upper(), preferred_class, whole_city=via_city)
        ranked, checked = found["itineraries"], found["checked"]
        payload = {
            "status": "success",
            "origin": src,
            "via": via,
            "destination": dst,
            "date": norm_date,
            "total_evaluated": len(ranked),
            "total_confirmed": sum(1 for it in ranked if it.booking_confidence == "CONFIRMED"),
            "lowest_fare": min((it.best_fare for it in ranked if it.best_fare > 0), default=0),
            "fetched_at": seat_time(usage),
            "checked": {**checked, "failed": usage["failed"], "left_out": max(0, len(ranked) - MAX_VIA)},
            "routes": [engine._serialize_itin(it, quota=quota) for it in ranked[:MAX_VIA]],
        }
        # Don't hold on to an incomplete answer: the next try may get through.
        if not usage["failed"]:
            await search_cache.set(cache_key, payload, ttl=180)
        return payload
    except Exception as e:
        logger.exception("Via station search error")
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
    date_err = journey_date_error(norm_date)
    if date_err:
        return JSONResponse(status_code=400, content={"status": "error", "message": date_err})

    async def event_generator():
        try:
            async for event in engine.stream_search(src, dst, norm_date, quota):
                yield f"data: {json.dumps(event)}\n\n"
        except Exception as e:
            logger.exception("Streaming error")
            yield f"data: {json.dumps({'type': 'error', 'message': str(e)})}\n\n"

    return StreamingResponse(event_generator(), media_type="text/event-stream")


_ct_instance = None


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

    use_date = normalize_date_ddmmyyyy(date) if date else now_ist().strftime("%d-%m-%Y")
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

    use_date = normalize_date_ddmmyyyy(date) if date else now_ist().strftime("%d-%m-%Y")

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
    # An empty list can be "no trains" or a lookup that failed; only real answers are cached.
    answered = [engine.client.has_answer(src, dst, d_str, quota) for d_str in date_strs]

    summary = []
    for d_obj, d_str, trains, known in zip(date_objs, date_strs, results, answered):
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
            "status_label": best_status if known else "UNKNOWN",
            "unknown": not known,
            "lowest_fare": min_fare if min_fare != 999999 else 0
        })

    response_data = {
        "from": src,
        "to": dst,
        "quota": quota,
        "dates": summary
    }
    if all(answered):
        await multidate_cache.set(md_cache_key, response_data, ttl=180)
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
        if len(_TRAIN_SEARCH_CACHE) > 2000:
            _TRAIN_SEARCH_CACHE.clear()
        _TRAIN_SEARCH_CACHE[cache_key] = results
        return results
    except Exception as e:
        logger.warning(f"Train search failed for '{query}': {e}")
        return []


@app.get("/api/pnr/{pnr}")
async def get_pnr_status(pnr: str):
    """Looks up PNR status: train, journey, boarding point, chart status, and passenger status."""
    clean_pnr = "".join(filter(str.isdigit, pnr))
    if len(clean_pnr) != 10:
        return JSONResponse(status_code=400, content={"error": "PNR must be a 10-digit number"})

    try:
        ct = _get_ct_instance()
        raw = await ct.pnr_info(int(clean_pnr))
        if not raw or not isinstance(raw, dict) or raw.get("Error"):
            message = raw.get("Error") if isinstance(raw, dict) else None
            return JSONResponse(status_code=404, content={"error": message or "PNR not found"})

        return {
            "pnr": clean_pnr,
            "train_no": raw.get("TrainNo"),
            "train_name": raw.get("TrainName"),
            "doj": raw.get("Doj"),
            "from_station": raw.get("From"),
            "to_station": raw.get("To"),
            "boarding_point": raw.get("BoardingPoint") or raw.get("BoardingStationName"),
            "travel_class": raw.get("Class"),
            "chart_prepared": bool(raw.get("ChartPrepared")),
            "passenger_count": raw.get("PassengerCount"),
            "passenger_status": raw.get("PassengerStatus"),
            "departure_time": raw.get("DepartureTime"),
            "arrival_time": raw.get("ArrivalTime"),
            "platform": raw.get("ExpectedPlatformNo"),
            "booking_fare": raw.get("BookingFare"),
            "ticket_fare": raw.get("TicketFare"),
        }
    except Exception as e:
        logger.exception("PNR lookup error")
        return JSONResponse(status_code=500, content={"error": str(e)})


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
    date_err = journey_date_error(norm_date)
    if date_err:
        return JSONResponse(status_code=400, content={"status": "error", "message": date_err})
    try:
        result = await engine.find_vacancy_and_hops(train_no, src, dst, norm_date, quota)
        if not result.get("found") and not engine.client.has_answer(src, dst, norm_date, quota):
            return JSONResponse(status_code=503, content={"status": "error", "message": "The railway data source did not answer. Please try again in a minute."})
        if result.get("found") and result.get("departure_time"):
            result["charting_status"] = calculate_charting_status(result["departure_time"], norm_date)
        else:
            result["charting_status"] = None
        return result
    except Exception as e:
        logger.exception("Vacancy finder error")
        return JSONResponse(status_code=500, content={"status": "error", "message": str(e)})


@app.get("/api/train-bus")
async def train_bus_search(
    from_stn: str = Query(..., alias="from", description="Origin station code"),
    to_stn: str = Query(..., alias="to", description="Destination station code"),
    date: str = Query(..., description="Journey date"),
    quota: str = Query("GN", description="Quota code for the train legs"),
    mode: str = Query("mixed", description="'mixed' (at least one train and one bus), 'emergency' (any mix, confirmed train seats only) or 'trains' (trains only, every leg confirmed)"),
    max_legs: int = Query(5, ge=2, le=5, description="Most legs in one journey (2 to 5)"),
    via_stn: Optional[str] = Query(None, alias="via", description="Trains only: every journey changes at this station (3 or more trains)"),
    via_city: bool = Query(False, description="Any station of the via city will do"),
):
    """
    Mixed journeys of 2 to 5 legs, trains and government buses in any order.
    Train legs carry live seats and fares; bus legs come from published state transport timetables.
    """
    src = from_stn.upper().strip()
    dst = to_stn.upper().strip()
    if src == dst:
        return JSONResponse(status_code=400, content={"status": "error", "message": "Origin and destination cannot be the same."})
    norm_date = normalize_date_ddmmyyyy(date)
    date_err = journey_date_error(norm_date)
    if date_err:
        return JSONResponse(status_code=400, content={"status": "error", "message": date_err})
    via = (via_stn or "").upper().strip() or None
    if via in (src, dst):
        return JSONResponse(status_code=400, content={"status": "error", "message": "The via station must be different from where you start and finish."})
    mode = "trains" if via else mode.lower() if mode.lower() in ("emergency", "trains") else "mixed"
    cache_key = f"trainbus:{mode}:{via or ''}:{int(via_city)}:{max_legs}:{src}:{dst}:{norm_date}:{quota.upper()}"
    cached = await search_cache.get(cache_key)
    if cached:
        return cached
    try:
        usage = start_usage()
        result = await train_bus_planner.search(src, dst, norm_date, quota.upper(), mode=mode, max_legs=max_legs, via=via, via_city=via_city,
                                                 more_towns=await ai_towns(src, dst) if mode == "trains" and not via else ())
        payload = {
            "status": "success",
            "origin": src,
            "destination": dst,
            "date": norm_date,
            "fetched_at": seat_time(usage),
            **result,
        }
        payload["checked"] = {**(result.get("checked") or {}), "failed": usage["failed"]}
        # Emergency results go stale fast (seats sell out), so keep them for one minute.
        if not usage["failed"]:
            await search_cache.set(cache_key, payload, ttl=60 if mode == "emergency" else 180)
        return payload
    except Exception as e:
        logger.exception("Train + bus search error")
        return JSONResponse(status_code=500, content={"status": "error", "message": str(e)})


@app.post("/api/watchdog/subscribe")
async def subscribe_watchdog(payload: dict):
    """Creates a seat alert record. The browser keeps it; nothing personal is stored on the server."""
    return watchdog_manager.subscribe(
        train_no=payload.get("train_no", ""),
        doj=normalize_date_ddmmyyyy(payload.get("doj", "")),
        from_stn=payload.get("from_stn", ""),
        to_stn=payload.get("to_stn", ""),
        travel_class=payload.get("travel_class", "3A"),
        quota=payload.get("quota", "GN"),
        target_status=payload.get("target_status", "AVAILABLE"),
    )


@app.post("/api/watchdog/check")
async def trigger_watchdog_check(payload: Optional[dict] = None):
    """Checks live seat status for the alerts the browser sends (it keeps its own list)."""
    alerts = (payload or {}).get("alerts") or []
    if not isinstance(alerts, list):
        return JSONResponse(status_code=400, content={"error": "alerts must be a list"})
    updated = await watchdog_manager.check_alerts(engine.client, alerts)
    return {"checked_count": len(updated), "alerts": updated}


RAILMAP_DIR = os.path.join(os.path.dirname(__file__), "data", "railmap")


@app.get("/api/railmap/{version}/{name}.json")
async def railmap_data(version: str, name: str):
    """
    Timetable and track files for the live train map (built by frontend/scripts/build-railmap.mjs).
    They are stored compressed and sent as they are, so the server does no work for them. The
    version is in the address, so browsers keep them and only download again after an update.
    """
    path = os.path.join(RAILMAP_DIR, f"{name}.json.br")
    if not re.fullmatch(r"[a-z0-9-]+", name) or not os.path.isfile(path):
        return JSONResponse(status_code=404, content={"status": "error", "message": "No such map file."})
    return FileResponse(
        path,
        media_type="application/json",
        headers={"Content-Encoding": "br", "Cache-Control": "public, max-age=31536000, immutable"},
    )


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


class SiteFiles(StaticFiles):
    """The built website. Files that never change under the same name are kept by the browser."""

    def file_response(self, full_path, *args, **kwargs):
        response = super().file_response(full_path, *args, **kwargs)
        folder = os.path.relpath(full_path, dist_dir).split(os.sep)[0]
        if folder == "assets":
            response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        elif folder in ("photos", "map-art"):
            response.headers["Cache-Control"] = "public, max-age=604800"
        return response


if os.path.exists(dist_dir):
    app.mount("/", SiteFiles(directory=dist_dir, html=True), name="frontend")


if __name__ == "__main__":
    import uvicorn
    port = int(os.getenv("X_ZOHO_CATALYST_LISTEN_PORT", os.getenv("PORT", 8000)))
    uvicorn.run(app, host="0.0.0.0", port=port)
