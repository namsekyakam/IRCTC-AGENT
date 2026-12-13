"""
Builds app/seo/data/route_snapshots.json.gz, the saved data behind the route pages.

Two steps:
  fetch  Runs one normal Safarnama search per route against a running Safarnama server,
         slowly (one at a time, with a pause), and saves each answer in a folder.
  build  Compacts the saved answers into the snapshot file.

    python scripts/build_route_snapshots.py fetch --server https://irctc-agent.onrender.com --out /tmp/route-raw
    python scripts/build_route_snapshots.py build --raw /tmp/route-raw

Re-run it every few months so the connecting journeys stay current. Live direct-train data
is refreshed by the server itself (at most once a day per route), so this file is only the
fallback and the source of the connecting-journey examples.
"""

import argparse
import datetime
import glob
import gzip
import json
import os
import sys
import time
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
BACKEND = os.path.dirname(HERE)
sys.path.insert(0, BACKEND)

from app.seo.catalog import ALL_PAIRS, CITIES  # noqa: E402
from app.seo.store import SNAPSHOT_PATH, snapshot_from_search  # noqa: E402


def fetch(server: str, out: str, pause: float, days_ahead: int) -> None:
    os.makedirs(out, exist_ok=True)
    date = (datetime.date.today() + datetime.timedelta(days=days_ahead)).strftime("%d-%m-%Y")
    for a, b in ALL_PAIRS:
        path = os.path.join(out, f"{a}--{b}.json")
        if os.path.exists(path):
            continue
        url = f"{server.rstrip('/')}/api/search?from={CITIES[a].code}&to={CITIES[b].code}&date={date}"
        for attempt in range(4):
            try:
                with urllib.request.urlopen(url, timeout=90) as r:
                    data = json.load(r)
                data["_checked_at"] = datetime.datetime.now(datetime.timezone.utc).isoformat()
                with open(path, "w") as f:
                    json.dump(data, f)
                print(a, b, len(data.get("routes") or []), flush=True)
                break
            except Exception as e:  # back off on errors and rate limits
                print("error", a, b, e, flush=True)
                time.sleep(90 * (attempt + 1))
        time.sleep(pause)


def build(raw: str) -> None:
    out = {}
    for path in sorted(glob.glob(os.path.join(raw, "*--*.json"))):
        key = os.path.basename(path)[:-5]
        a, b = key.split("--")
        if a not in CITIES or b not in CITIES:
            continue
        with open(path) as f:
            payload = json.load(f)
        if payload.get("status") != "success":
            continue
        snap = snapshot_from_search(payload)
        if snap["directs"] or snap["connections"]:
            out[key] = snap
    os.makedirs(os.path.dirname(SNAPSHOT_PATH), exist_ok=True)
    with gzip.open(SNAPSHOT_PATH, "wt", encoding="utf-8") as f:
        json.dump(out, f, separators=(",", ":"), ensure_ascii=False)
    print(f"wrote {len(out)} routes to {SNAPSHOT_PATH} ({os.path.getsize(SNAPSHOT_PATH) // 1024} KB)")


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    sub = p.add_subparsers(dest="cmd", required=True)
    f = sub.add_parser("fetch")
    f.add_argument("--server", default="https://irctc-agent.onrender.com")
    f.add_argument("--out", required=True)
    f.add_argument("--pause", type=float, default=6.0)
    f.add_argument("--days-ahead", type=int, default=7)
    bld = sub.add_parser("build")
    bld.add_argument("--raw", required=True)
    args = p.parse_args()
    if args.cmd == "fetch":
        fetch(args.server, args.out, args.pause, args.days_ahead)
    else:
        build(args.raw)
