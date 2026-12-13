"""
Builds backend/app/data/bus_timetable.json.gz, the government bus timetables used by
the Train + Bus finder.

Source: the open India_GTFS project (https://github.com/reclaimchennai/India_GTFS), which
turns the timetables that state transport corporations publish into GTFS. It is unofficial:
some times between big towns are estimates and the project states no licence, so the app
labels these as published timetables to check before travel.

To keep the file small (it is loaded into memory on a small server), a bus trip keeps only
its first and last stop and the stops within a few km of a railway station: those are the
only places where a train and a bus can meet, or where a journey can start or end.

Run from the repo root:  python backend/scripts/build_bus_data.py [download_dir]
"""

import base64
import csv
import datetime
import gzip
import io
import json
import math
import os
import sys
import urllib.request
import zipfile
from array import array

REPO_RAW = "https://raw.githubusercontent.com/reclaimchennai/India_GTFS/main/"
CATALOG = REPO_RAW + "feeds.json"

# Intercity / statewide government bus feeds (city-only feeds are left out).
FEED_IDS = [
    "apsrtc", "apsts", "astc", "bsrtc", "gsrtc", "hr", "hrtc", "jksrtc", "ksrtc",
    "kerala-ksrtc", "msrtc", "manipur-mst", "mizoram-mst", "pepsu", "punbus", "rjrtc",
    "snt", "tnstc", "tgsrtc", "upsrtc", "utc", "wbtc",
]

# Where each corporation sells tickets (shown as "Book on ..." in the app).
BOOKING_URLS = {
    "apsrtc": "https://www.apsrtconline.in/",
    "apsts": "https://apsts.arunachal.gov.in/",
    "astc": "https://astc.assam.gov.in/",
    "bsrtc": "https://bsrtc.bihar.gov.in/",
    "gsrtc": "https://gsrtc.in/",
    "hr": "https://hartrans.gov.in/",
    "hrtc": "https://online.hrtchp.com/",
    "jksrtc": "https://jksrtc.co.in/",
    "ksrtc": "https://ksrtc.in/",
    "kerala-ksrtc": "https://onlineksrtcswift.com/",
    "msrtc": "https://npublic.msrtcors.com/",
    "manipur-mst": "https://manipurstatetransport.mn.gov.in/",
    "mizoram-mst": "https://transport.mizoram.gov.in/",
    "pepsu": "https://www.pepsuonline.com/",
    "punbus": "https://www.punbusonline.com/",
    "rjrtc": "https://rsrtconline.rajasthan.gov.in/",
    "snt": "https://snt.sikkim.gov.in/",
    "tnstc": "https://www.tnstc.in/",
    "tgsrtc": "https://www.tgsrtcbus.in/",
    "upsrtc": "https://www.upsrtconline.co.in/",
    "utc": "https://utconline.uk.gov.in/",
    "wbtc": "https://wbtconline.in/",
}

SHORT_NAMES = {
    "apsrtc": "APSRTC", "apsts": "APSTS", "astc": "ASTC", "bsrtc": "BSRTC", "gsrtc": "GSRTC",
    "hr": "Haryana Roadways", "hrtc": "HRTC", "jksrtc": "JKRTC", "ksrtc": "KSRTC Karnataka",
    "kerala-ksrtc": "KSRTC Kerala", "msrtc": "MSRTC", "manipur-mst": "Manipur ST",
    "mizoram-mst": "Mizoram ST", "pepsu": "PRTC", "punbus": "PUNBUS", "rjrtc": "RSRTC",
    "snt": "SNT Sikkim", "tnstc": "TNSTC / SETC", "tgsrtc": "TGSRTC", "upsrtc": "UPSRTC",
    "utc": "Uttarakhand Transport", "wbtc": "WBTC",
}

MIN_TRIP_KM = 25.0       # shorter trips are town or city buses
NEAR_STATION_KM = 5.0    # a bus stop this close to a station is a possible meeting point

HERE = os.path.dirname(os.path.abspath(__file__))
STATIONS_JSON = os.path.join(HERE, "..", "app", "data", "stations_full.json")
OUT = os.path.join(HERE, "..", "app", "data", "bus_timetable.json.gz")


def hav(lat1, lon1, lat2, lon2):
    p = math.pi / 180
    a = math.sin((lat2 - lat1) * p / 2) ** 2 + math.cos(lat1 * p) * math.cos(lat2 * p) * math.sin((lon2 - lon1) * p / 2) ** 2
    return 2 * 6371.0 * math.asin(math.sqrt(a))


def to_min(t):
    h, m, s = (t.split(":") + ["0", "0"])[:3]
    return int(h) * 60 + int(m) + (1 if int(s) >= 30 else 0)


class StationGrid:
    def __init__(self, stations):
        self.cells = {}
        for s in stations:
            if not s.get("lat") or not s.get("lon"):
                continue
            key = (int(s["lat"] * 10), int(s["lon"] * 10))
            self.cells.setdefault(key, []).append((float(s["lat"]), float(s["lon"])))

    def near(self, lat, lon, km):
        ci, cj = int(lat * 10), int(lon * 10)
        for di in (-1, 0, 1):
            for dj in (-1, 0, 1):
                for (a, b) in self.cells.get((ci + di, cj + dj), ()):
                    if hav(lat, lon, a, b) <= km:
                        return True
        return False


def fetch(url, dest):
    if os.path.exists(dest):
        return dest
    print("downloading", url)
    with urllib.request.urlopen(url, timeout=120) as r, open(dest, "wb") as f:
        f.write(r.read())
    return dest


def main():
    dl_dir = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, ".bus_cache")
    os.makedirs(dl_dir, exist_ok=True)
    catalog = json.load(open(fetch(CATALOG, os.path.join(dl_dir, "feeds.json"))))
    by_id = {f["id"]: f for f in catalog["feeds"]}
    grid = StationGrid(json.load(open(STATIONS_JSON)))

    out_feeds, out_stops, out_routes, out_trips = [], [], [], []
    stop_index = {}

    for fid in FEED_IDS:
        meta = by_id.get(fid)
        if not meta or not meta.get("download"):
            print("skip (not in catalog)", fid)
            continue
        z = zipfile.ZipFile(fetch(meta["download"], os.path.join(dl_dir, fid + ".zip")))

        def rows(name):
            if name not in z.namelist():
                return []
            return csv.DictReader(io.TextIOWrapper(z.open(name), "utf-8-sig"))

        feed_idx = len(out_feeds)
        src = meta.get("source") or {}
        out_feeds.append({
            "id": fid,
            "name": SHORT_NAMES.get(fid, fid.upper()),
            "full_name": (meta.get("agencies") or [meta["name"]])[0],
            "state": meta.get("state", ""),
            "book_url": BOOKING_URLS.get(fid, ""),
            "note": meta.get("note") or "",
            "source": src.get("name") or "",
        })

        stops = {}
        for r in rows("stops.txt"):
            try:
                stops[r["stop_id"]] = (r["stop_name"].strip(), float(r["stop_lat"]), float(r["stop_lon"]))
            except (ValueError, KeyError):
                pass

        services = {}
        for r in rows("calendar.txt"):
            mask = 0
            for i, d in enumerate(["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]):
                if r.get(d) == "1":
                    mask |= 1 << i
            services[r["service_id"]] = (mask, r.get("start_date", ""), r.get("end_date", ""))

        routes = {}
        for r in rows("routes.txt"):
            label = (r.get("route_long_name") or r.get("route_short_name") or "").strip()
            desc = (r.get("route_desc") or "").strip()
            bus_class = desc.split(":", 1)[1].strip() if desc.lower().startswith("class:") else ""
            routes[r["route_id"]] = (label, bus_class)

        trip_meta = {}
        for r in rows("trips.txt"):
            trip_meta[r["trip_id"]] = (r["route_id"], r.get("service_id", ""))

        st = {}
        for r in rows("stop_times.txt"):
            try:
                st.setdefault(r["trip_id"], []).append((
                    int(r["stop_sequence"]), r["stop_id"],
                    to_min(r["arrival_time"] or r["departure_time"]),
                    to_min(r["departure_time"] or r["arrival_time"]),
                    r.get("timepoint", "1") != "0",
                ))
            except (ValueError, KeyError):
                pass

        route_idx = {}
        kept = 0
        for tid, seq in st.items():
            if tid not in trip_meta or len(seq) < 2:
                continue
            seq.sort()
            seq = [s for s in seq if s[1] in stops]
            if len(seq) < 2:
                continue
            a, b = stops[seq[0][1]], stops[seq[-1][1]]
            if hav(a[1], a[2], b[1], b[2]) < MIN_TRIP_KM:
                continue
            rid, sid = trip_meta[tid]
            mask, _start, _end = services.get(sid, (127, "", ""))
            if mask == 0:
                continue

            keep = []
            for i, s in enumerate(seq):
                nm, la, lo = stops[s[1]]
                if i == 0 or i == len(seq) - 1 or grid.near(la, lo, NEAR_STATION_KM):
                    keep.append(s)
            # Drop repeated stops at the same place (same name back to back).
            slim = []
            for s in keep:
                if slim and stops[slim[-1][1]][0] == stops[s[1]][0]:
                    continue
                slim.append(s)
            if len(slim) < 2:
                continue

            if rid not in route_idx:
                label, cls = routes.get(rid, ("", ""))
                route_idx[rid] = len(out_routes)
                out_routes.append([feed_idx, label, cls])

            stop_ids, times = [], []
            estimated = 0
            for s in slim:
                key = (fid, s[1])
                if key not in stop_index:
                    nm, la, lo = stops[s[1]]
                    stop_index[key] = len(out_stops)
                    out_stops.append([nm, round(la, 5), round(lo, 5)])
                stop_ids.append(stop_index[key])
                times.extend([s[2], s[3]])
                if not s[4]:
                    estimated = 1
            out_trips.append([route_idx[rid], mask, estimated, stop_ids, times])
            kept += 1
        print(f"{fid}: kept {kept} trips")

    # Many buses run the same stops with the same gaps at different start times, so store each
    # distinct stop pattern once and give every trip a pattern and a start time.
    pattern_index, pat_stops, pat_offs, pat_start = {}, array("i"), array("i"), array("i", [0])
    trips_sorted = []
    for route, mask, est, stop_ids, times in out_trips:
        base = times[0]
        key = (tuple(stop_ids), tuple(t - base for t in times))
        if key not in pattern_index:
            pattern_index[key] = len(pattern_index)
            pat_stops.extend(stop_ids)
            pat_offs.extend(key[1])
            pat_start.append(len(pat_stops))
        trips_sorted.append((pattern_index[key], base, route, mask, est))
    trips_sorted.sort()

    def b64(arr):
        return base64.b64encode(arr.tobytes()).decode("ascii")

    data = {
        "format": 2,
        "generated": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d"),
        "source": {
            "name": "India_GTFS (reclaim.city)",
            "url": "https://github.com/reclaimchennai/India_GTFS",
            "catalog_generated": catalog.get("generated"),
            "licence": "None stated by the source; shared for public-interest use. Unofficial.",
        },
        "feeds": out_feeds,
        "stops": out_stops,
        "routes": out_routes,
        # int32 little-endian arrays, base64 encoded
        "pat_start": b64(pat_start),
        "pat_stops": b64(pat_stops),
        "pat_offs": b64(pat_offs),      # arrival, departure minutes after the trip's start, per stop
        "trip_pat": b64(array("i", [t[0] for t in trips_sorted])),
        "trip_start": b64(array("i", [t[1] for t in trips_sorted])),   # minutes after midnight
        "trip_route": b64(array("i", [t[2] for t in trips_sorted])),
        "trip_days": b64(array("i", [t[3] | (t[4] << 8) for t in trips_sorted])),  # bit 0 = Monday; bit 8 = times estimated
    }
    with gzip.open(OUT, "wt", encoding="utf-8", compresslevel=9) as f:
        json.dump(data, f, separators=(",", ":"), ensure_ascii=False)
    print(f"wrote {OUT}: {len(trips_sorted)} trips, {len(pattern_index)} patterns, {len(out_stops)} stops, "
          f"{len(pat_stops)} pattern stops, {os.path.getsize(OUT)//1024} KB")


if __name__ == "__main__":
    main()
