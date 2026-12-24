"""Server-rendered route pages, city pages and the route index."""

from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import urlencode

from .catalog import CITIES, City, route_slug
from .layout import (
    abs_url, esc, fmt_checked, fmt_journey_date, fmt_mins, fmt_rupees, page,
)
from .store import CLASS_NAMES, CLASS_ORDER, route_store

try:
    from app.stations import STATIONS_BY_CODE, CITY_CLUSTERS
except ImportError:  # pragma: no cover
    from backend.app.stations import STATIONS_BY_CODE, CITY_CLUSTERS


def stn_name(code: str) -> str:
    s = STATIONS_BY_CODE.get((code or "").upper())
    if not s:
        return code or ""
    name = s.name.split(" - ")[0].strip()
    if name.isupper():
        name = name.title().replace(" Jn", " Junction")
    return name


def stn_label(code: str) -> str:
    return f"{stn_name(code)} ({code})"


def search_link(a: City, b: City, trains: Optional[int] = None) -> str:
    q = {"from": a.code, "to": b.code}
    if trains:
        q["trains"] = str(trains)
    return "/?" + urlencode(q)


def _cls_sort(c: str) -> int:
    return CLASS_ORDER.index(c) if c in CLASS_ORDER else 99


def _status_text(info: Dict[str, Any]) -> str:
    raw = (info.get("status") or "").strip()
    kind = info.get("kind")
    if kind == "avail":
        num = raw.split("-")[-1].lstrip("0") if "-" in raw else ""
        return f"Available {num}".strip()
    if kind == "rac":
        return raw.replace("/", " / ")
    if kind == "wl":
        return raw.split("/")[-1].strip() if "/" in raw else raw
    if kind == "regret":
        return "Regret (full)"
    return ""


def _class_chips(classes: Dict[str, Dict[str, Any]], with_status: bool = True) -> str:
    out = []
    for c in sorted(classes, key=_cls_sort):
        info = classes[c]
        bits = [esc(c)]
        if info.get("fare"):
            bits.append(fmt_rupees(info["fare"]))
        st = _status_text(info) if with_status else ""
        if st:
            bits.append(esc(st))
        kind = info.get("kind") if with_status else ""
        out.append(f'<span class="chip {esc(kind or "")}" title="{esc(CLASS_NAMES.get(c, c))}">{" · ".join(bits)}</span>')
    return f'<div class="chips">{"".join(out)}</div>' if out else '<span class="muted small">No class data</span>'


def _day_tag(days: int) -> str:
    if days <= 0:
        return ""
    return f' <span class="code">(+{days} day{"s" if days > 1 else ""})</span>'


def _hub_list(hub_counts: Dict[str, int], dest_code: str, origin_code: str, limit: int = 6) -> List[str]:
    hubs = [h for h, _ in sorted(hub_counts.items(), key=lambda kv: -kv[1]) if h not in (dest_code, origin_code)]
    return hubs[:limit]


def _class_summary(directs: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    rows: Dict[str, Dict[str, Any]] = {}
    for t in directs:
        for c, info in (t.get("classes") or {}).items():
            r = rows.setdefault(c, {"cls": c, "trains": 0, "avail": 0, "rac": 0, "wl": 0, "regret": 0, "fares": []})
            r["trains"] += 1
            k = info.get("kind")
            if k in ("avail", "rac", "wl", "regret"):
                r[k] += 1
            if info.get("fare"):
                r["fares"].append(int(info["fare"]))
    return sorted(rows.values(), key=lambda r: _cls_sort(r["cls"]))


def _unique_trains(directs: List[Dict[str, Any]], main_code: str) -> List[Dict[str, Any]]:
    """One row per train. A train that calls at two stations of the same city (say Old Delhi
    and Anand Vihar) shows up twice upstream; keep the main station, else the earliest."""
    best: Dict[str, Dict[str, Any]] = {}
    for t in sorted(directs, key=lambda t: t.get("dep") or "99"):
        no = str(t.get("no") or "")
        cur = best.get(no)
        if cur is None or (t.get("from") == main_code and cur.get("from") != main_code):
            best[no] = t
    return sorted(best.values(), key=lambda t: t.get("dep") or "99")


def _varied_connections(conns: List[Dict[str, Any]], limit: int = 6) -> List[Dict[str, Any]]:
    """Best option through each different junction first, then fill up with the rest."""
    picked, seen_hubs = [], set()
    for c in conns:
        key = tuple(c.get("hubs") or [])
        if key not in seen_hubs:
            seen_hubs.add(key)
            picked.append(c)
    for c in conns:
        if len(picked) >= limit:
            break
        if c not in picked:
            picked.append(c)
    return picked[:limit]


def _confidence_badge(conf: str) -> str:
    if conf == "CONFIRMED":
        return '<span class="badge ok">Every train had seats</span>'
    if conf == "RAC":
        return '<span class="badge mid">RAC on at least one train</span>'
    if conf == "WAITLIST":
        return '<span class="badge no">Waitlist on at least one train</span>'
    return ""


# ---------------------------------------------------------------------------
# Route page
# ---------------------------------------------------------------------------

def render_route(a: City, b: City, data: Dict[str, Any]) -> str:
    path = f"/trains/{route_slug(a.slug, b.slug)}"
    directs = _unique_trains(data.get("directs") or [], a.code)
    complete = bool(data.get("directs_complete"))
    jd = fmt_journey_date(data.get("journey_date") or "")
    checked = fmt_checked(data.get("checked_at"))
    conns = _varied_connections(data.get("connections") or [])
    hubs = _hub_list(data.get("hub_counts") or {}, b.code, a.code)
    durations = [t["mins"] for t in directs if t.get("mins")]
    fastest = min((t for t in directs if t.get("mins")), key=lambda t: t["mins"], default=None)
    class_rows = _class_summary(directs)
    low_by_class = {r["cls"]: min(r["fares"]) for r in class_rows if r["fares"]}
    trains_with_seats = sum(1 for t in directs if any((i.get("kind") == "avail") for i in (t.get("classes") or {}).values()))

    # ---- Intro, built only from the data we have --------------------------------
    intro: List[str] = []
    if directs and complete:
        intro.append(f"For travel on <b>{esc(jd)}</b>, we found <b>{len(directs)} direct train{'s' if len(directs) != 1 else ''}</b> from {esc(a.name)} to {esc(b.name)}.")
    elif directs:
        intro.append(f"Here are direct trains from {esc(a.name)} to {esc(b.name)} that showed up in a search for <b>{esc(jd)}</b>. The list may not be complete, so open the live search to see every train.")
    else:
        intro.append(f"No direct train came up from {esc(a.name)} to {esc(b.name)} in our last check (travel date {esc(jd)}).")
    if fastest:
        intro.append(f"The quickest takes <b>{fmt_mins(fastest['mins'])}</b> ({esc(fastest['no'])} {esc((fastest['name'] or '').title())})")
        if len(durations) > 1 and max(durations) != min(durations):
            intro[-1] += f", and the slowest takes {fmt_mins(max(durations))}."
        else:
            intro[-1] += "."
    if low_by_class:
        bits = [f"{fmt_rupees(v)} in {CLASS_NAMES.get(c, c)}" for c, v in sorted(low_by_class.items(), key=lambda kv: kv[1])][:3]
        intro.append("The lowest fares that day were " + ", ".join(bits) + ".")
    if hubs:
        intro.append(f"If the direct trains are full, people most often change at {', '.join(esc(stn_name(h)) for h in hubs[:3])}.")

    # ---- Quick facts ------------------------------------------------------------
    facts = []
    if directs and complete:
        facts.append((str(len(directs)), "direct trains on the day checked"))
    if fastest:
        facts.append((fmt_mins(fastest["mins"]), "quickest direct journey"))
    if directs:
        facts.append((f"{trains_with_seats} of {len(directs)}", "direct trains had a confirmed seat in some class"))
    if "SL" in low_by_class:
        facts.append((fmt_rupees(low_by_class["SL"]), "lowest Sleeper fare seen"))
    elif "3A" in low_by_class:
        facts.append((fmt_rupees(low_by_class["3A"]), "lowest AC 3 Tier fare seen"))
    if data.get("connections_confirmed"):
        facts.append((str(data["connections_confirmed"]), "one-change journeys with seats on both trains"))
    facts_html = "".join(f'<div class="fact"><b>{esc(v)}</b><span>{esc(k)}</span></div>' for v, k in facts)

    # ---- Direct trains table ----------------------------------------------------
    if directs:
        rows = []
        for t in directs:
            rows.append(
                "<tr>"
                f'<td><span class="tn">{esc(t["no"])}</span><br>{esc((t.get("name") or "").title())}</td>'
                f'<td>{esc(t.get("dep"))}<br><span class="code">{esc(t.get("from"))}</span></td>'
                f'<td>{esc(t.get("arr"))}{_day_tag(int(t.get("days") or 0))}<br><span class="code">{esc(t.get("to"))}</span></td>'
                f'<td>{esc(fmt_mins(t.get("mins") or 0))}</td>'
                f'<td>{_class_chips(t.get("classes") or {})}</td>'
                "</tr>"
            )
        directs_html = (
            f'<h2 id="direct">Direct trains from {esc(a.name)} to {esc(b.name)}</h2>'
            f'<p class="muted small">Seats and fares for travel on {esc(jd)}, checked on {esc(checked)}. '
            "Green means a confirmed seat was available, amber is RAC, red is waitlist or full. "
            "Some trains do not run every day.</p>"
            '<div class="card scroll"><table class="tbl"><thead><tr><th>Train</th><th>Departs</th><th>Arrives</th><th>Time</th><th>Classes, fare and seats</th></tr></thead>'
            f'<tbody>{"".join(rows)}</tbody></table></div>'
        )
    else:
        directs_html = ""

    # ---- Seats by class ---------------------------------------------------------
    class_html = ""
    if class_rows and complete:
        trs = []
        for r in class_rows:
            fares = r["fares"]
            fare_txt = (fmt_rupees(min(fares)) if min(fares) == max(fares) else f"{fmt_rupees(min(fares))} to {fmt_rupees(max(fares))}") if fares else ""
            trs.append(
                f'<tr><td><b>{esc(CLASS_NAMES.get(r["cls"], r["cls"]))}</b> <span class="code">{esc(r["cls"])}</span></td>'
                f'<td>{r["trains"]}</td><td>{r["avail"]}</td><td>{r["rac"]}</td><td>{r["wl"] + r["regret"]}</td><td>{fare_txt}</td></tr>'
            )
        best = max(class_rows, key=lambda r: (r["avail"] / r["trains"]) if r["trains"] else 0)
        tip = ""
        if best["avail"]:
            tip = (f"<p>On that day, <b>{esc(CLASS_NAMES.get(best['cls'], best['cls']))}</b> had seats on the most trains "
                   f"({best['avail']} of {best['trains']}). Availability changes daily and fills up fast close to the date, "
                   "so treat this as a snapshot, not a promise.</p>")
        class_html = (
            f'<h2 id="classes">Which classes had seats</h2>{tip}'
            '<div class="card scroll"><table class="tbl"><thead><tr><th>Class</th><th>Trains with this class</th><th>Seats available</th><th>RAC</th><th>Waitlist or full</th><th>Fare range</th></tr></thead>'
            f'<tbody>{"".join(trs)}</tbody></table></div>'
        )

    # ---- Connections ------------------------------------------------------------
    conn_html = ""
    if conns:
        cards = []
        for c in conns[:6]:
            legs_html = []
            for i, l in enumerate(c.get("legs") or []):
                if i > 0:
                    prev = c["legs"][i - 1]
                    same = prev.get("to") == l.get("from")
                    where = f"at {esc(stn_name(l.get('from')))}" if same else f"from {esc(stn_label(prev.get('to')))} to {esc(stn_label(l.get('from')))} (different stations)"
                    legs_html.append(f'<div class="wait">Change trains {where}{" · wait " + fmt_mins(c.get("layover")) if c.get("layover") and len(c["legs"]) == 2 else ""}</div>')
                legs_html.append(
                    f'<div class="leg"><span class="tn">{esc(l.get("no"))}</span> {esc((l.get("name") or "").title())}'
                    f' <span>{esc(l.get("from"))} {esc(l.get("dep"))} → {esc(l.get("to"))} {esc(l.get("arr"))}</span></div>'
                    f'{_class_chips(l.get("classes") or {})}'
                )
            fare = f" · cheapest {fmt_rupees(c['fare'])} ({esc(c.get('fare_class'))})" if c.get("fare") else ""
            via = " and ".join(esc(stn_name(h)) for h in c.get("hubs") or [])
            cards.append(
                f'<div class="card"><h3 style="margin-top:0">Via {via}{_confidence_badge(c.get("confidence") or "")}</h3>'
                f'{"".join(legs_html)}<p class="small muted" style="margin:8px 0 0">Total {fmt_mins(c.get("mins") or 0)}{fare}</p></div>'
            )
        cdate = fmt_journey_date(data.get("conn_journey_date") or "")
        hubs_txt = ""
        if hubs:
            hubs_txt = ("<p>Places where these journeys change trains: "
                        + ", ".join(f"<b>{esc(stn_name(h))}</b> <span class='code'>{esc(h)}</span>" for h in hubs) + ".</p>")
        conn_html = (
            f'<h2 id="one-change">{esc(a.name)} to {esc(b.name)} with one change</h2>'
            "<p>When every direct train is waitlisted, two trains with confirmed seats are often the better trip. "
            f"These examples came from a Safarnama search for {esc(cdate)}"
            f"{' (' + str(data.get('connections_total')) + ' connecting options were found in total)' if data.get('connections_total') else ''}. "
            "Seats change by the hour, so check them live before you book.</p>"
            f"{hubs_txt}{''.join(cards)}"
            '<p class="note">Book both trains as a <b>connecting journey</b> on IRCTC (link the two PNRs). '
            'If the first train runs late and you miss the second, linked tickets give you a refund route for the second one. '
            '<a href="/guides/connecting-journey-two-trains">How connecting journeys work</a>.</p>'
        )

    # ---- Two changes and no-seat help ---------------------------------------------
    two_change_html = (
        f'<h2 id="two-changes">{esc(a.name)} to {esc(b.name)} confirmed seat with 2 changes</h2>'
        "<p>Big apps show you the direct trains and stop there. Safarnama can also build journeys of three trains where "
        "<b>every train has a confirmed seat</b>, by trying junctions along the way. It is a longer trip with two changes, "
        "but it is a real seat instead of a waitlist number that may never clear.</p>"
        f'<a class="btn" href="{esc(search_link(a, b, 3))}">Find {esc(a.name)} to {esc(b.name)} journeys with up to 3 trains</a>'
        '<p class="small muted">The search runs live, so results show today\'s seats. Leave at least an hour between trains, '
        'more on long routes where delays build up. <a href="/guides/confirmed-seat-with-changes">Tips for journeys with changes</a>.</p>'
    )
    no_seat_html = (
        f'<h2 id="no-seat">What to do if no {esc(a.name)} to {esc(b.name)} train is confirmed</h2>'
        '<ol class="steps">'
        f'<li><b>Search with changes.</b> Open the <a href="{esc(search_link(a, b))}">live search</a>: it checks direct trains, same-train splits and one-change journeys together.</li>'
        "<li><b>Try nearby stations.</b> The search already looks at every station of a big city, and the results show when boarding a stop earlier or getting off later frees up a seat.</li>"
        '<li><b>Tatkal.</b> Booking opens the day before the journey: 10:00 for AC classes and 11:00 for Sleeper. Your IRCTC account must be Aadhaar-verified. <a href="/guides/tatkal-booking-time-rules">Tatkal guide</a>.</li>'
        '<li><b>Keep a waitlisted ticket only if its chance is good,</b> and plan a backup. <a href="/guides/waitlist-not-confirmed-what-to-do">What to do when the waitlist does not clear</a>.</li>'
        f'<li><b>Train + Bus.</b> On the Safarnama home page, the Train + Bus tab mixes trains with government bus timetables. <a href="/trains/to/{esc(b.slug)}">More ways to reach {esc(b.name)}</a>.</li>'
        "</ol>"
    )

    # ---- Related links ----------------------------------------------------------
    pub = set(route_store.published_pairs())
    related = []
    if (b.slug, a.slug) in pub:
        related.append(f'<li><a href="/trains/{route_slug(b.slug, a.slug)}">{esc(b.name)} to {esc(a.name)} trains</a> (return)</li>')
    from_a = [y for (x, y) in pub if x == a.slug and y != b.slug][:8]
    to_b = [x for (x, y) in pub if y == b.slug and x != a.slug][:8]
    related += [f'<li><a href="/trains/{route_slug(a.slug, y)}">{esc(a.name)} to {esc(CITIES[y].name)}</a></li>' for y in from_a]
    related += [f'<li><a href="/trains/{route_slug(x, b.slug)}">{esc(CITIES[x].name)} to {esc(b.name)}</a></li>' for x in to_b]
    related.append(f'<li><a href="/trains/to/{esc(b.slug)}">How to reach {esc(b.name)} when no train is confirmed</a></li>')
    related_html = f'<h2>Related routes</h2><ul class="links">{"".join(related)}</ul>'

    # ---- FAQ (answers only from the data) ----------------------------------------
    faqs: List[Tuple[str, str]] = []
    if directs and complete:
        faqs.append((f"How many direct trains run from {a.name} to {b.name}?",
                     f"Our last check, for travel on {jd}, found {len(directs)} direct trains. Some trains run only on certain days of the week, so the number can differ by date."))
    if fastest:
        faqs.append((f"What is the fastest train from {a.name} to {b.name}?",
                     f"In our last check the quickest was {fastest['no']} {fastest['name'].title()}, taking about {fmt_mins(fastest['mins'])}."))
    if low_by_class:
        c, v = min(low_by_class.items(), key=lambda kv: kv[1])
        faqs.append((f"What is the cheapest fare from {a.name} to {b.name}?",
                     f"The lowest fare we saw for {jd} was {fmt_rupees(v)} in {CLASS_NAMES.get(c, c)}. Fares on some premium trains change with demand, so check the live fare before booking."))
    if hubs:
        faqs.append((f"Where can I change trains between {a.name} and {b.name}?",
                     f"Connecting journeys on this route most often change at {', '.join(stn_name(h) for h in hubs[:4])}. Book both trains as a connecting journey on IRCTC so the tickets are linked."))
    faqs.append((f"Can I get a confirmed seat from {a.name} to {b.name} with 2 changes?",
                 "Often, yes. Safarnama's search can build journeys of up to five trains where every train has a confirmed seat. Use the live search and set Max trains to 3."))
    faq_html = "<h2>Questions people ask</h2>" + "".join(
        f"<details><summary>{esc(q)}</summary><p>{esc(ans)}</p></details>" for q, ans in faqs
    )
    faq_ld = {
        "@context": "https://schema.org", "@type": "FAQPage",
        "mainEntity": [{"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": ans}} for q, ans in faqs],
    }

    stations_html = _city_stations_html(a, b)

    body = (
        f'<h1>{esc(a.name)} to {esc(b.name)} trains</h1>'
        f'<p class="lead">{" ".join(intro)}</p>'
        f'<div class="facts">{facts_html}</div>' if facts_html else
        f'<h1>{esc(a.name)} to {esc(b.name)} trains</h1><p class="lead">{" ".join(intro)}</p>'
    )
    body += (
        f'<a class="btn" href="{esc(search_link(a, b))}">Check live seats: {esc(a.name)} to {esc(b.name)}</a>'
        f'<a class="btn ghost" href="#two-changes">Confirmed seat with changes</a>'
        f"{directs_html}{class_html}{conn_html}{two_change_html}{no_seat_html}{stations_html}{faq_html}{related_html}"
    )

    n = len(directs)
    title = f"{a.name} to {b.name} Trains: Timings, Fares & Confirmed Seat Options | Safarnama"
    if len(title) > 70:
        title = f"{a.name} to {b.name} Trains: Times, Fares & Seats | Safarnama"
    if len(title) > 70:
        title = f"{a.name} to {b.name} Trains: Times, Fares & Seats"
    desc_bits = []
    if n and complete:
        desc_bits.append(f"{n} direct trains from {a.name} to {b.name}")
    else:
        desc_bits.append(f"Trains from {a.name} to {b.name}")
    if fastest:
        desc_bits.append(f"fastest {fmt_mins(fastest['mins'])}")
    if "SL" in low_by_class:
        desc_bits.append(f"Sleeper from {fmt_rupees(low_by_class['SL'])}")
    desc = ", ".join(desc_bits) + ". See which classes have seats and confirmed journeys with 1 or 2 changes."
    return page(
        path=path, title=title, description=desc[:300], body=body,
        crumbs=[("Home", "/"), ("Train routes", "/trains"), (f"{a.name} to {b.name}", path)],
        json_ld=[faq_ld],
    )


def _city_stations_html(a: City, b: City) -> str:
    parts = []
    for c in (a, b):
        cl = next((v for v in CITY_CLUSTERS.values() if c.code in v["stations"]), None)
        if cl and len(cl["stations"]) > 1:
            names = ", ".join(f"{esc(stn_name(s))} ({esc(s)})" for s in cl["stations"])
            parts.append(f"<li><b>{esc(c.name)}</b>: {names}. Safarnama searches all of them at once.</li>")
    if not parts:
        return ""
    return "<h2>Stations covered</h2><ul class='list'>" + "".join(parts) + "</ul>"


# ---------------------------------------------------------------------------
# City page: how to reach X when no train is confirmed
# ---------------------------------------------------------------------------

def destination_cities() -> List[str]:
    seen = []
    for _, y in route_store.published_pairs():
        if y not in seen:
            seen.append(y)
    return seen


def render_destination(b: City) -> str:
    path = f"/trains/to/{b.slug}"
    pub = route_store.published_pairs()
    origins = [x for (x, y) in pub if y == b.slug]
    from_b = [y for (x, y) in pub if x == b.slug]
    hub_total: Dict[str, int] = {}
    rows = []
    for x in origins:
        snap = route_store.snapshot(x, b.slug)
        for h, n in (snap.get("hub_counts") or {}).items():
            if h not in (b.code, CITIES[x].code):
                hub_total[h] = hub_total.get(h, 0) + n
        top = _hub_list(snap.get("hub_counts") or {}, b.code, CITIES[x].code, 3)
        rows.append(
            f'<tr><td><a href="/trains/{route_slug(x, b.slug)}">{esc(CITIES[x].name)} to {esc(b.name)}</a></td>'
            f'<td>{", ".join(esc(stn_name(h)) for h in top) or "<span class=muted>Mostly direct trains</span>"}</td>'
            f'<td><a href="{esc(search_link(CITIES[x], b, 3))}">Live search</a></td></tr>'
        )
    top_hubs = [h for h, _ in sorted(hub_total.items(), key=lambda kv: -kv[1])][:8]
    cl = next((v for v in CITY_CLUSTERS.values() if b.code in v["stations"]), None)
    stations = ""
    if cl and len(cl["stations"]) > 1:
        stations = (f"<h2>{esc(b.name)} has more than one station</h2><p>"
                    + ", ".join(f"<b>{esc(stn_name(s))}</b> ({esc(s)})" for s in cl["stations"])
                    + ". A train that is full to one of them can have seats to another. Safarnama searches all of them in one go.</p>")
    hubs_html = ""
    if top_hubs:
        hubs_html = (f"<h2>Where people change trains for {esc(b.name)}</h2>"
                     "<p>Across our searches into the city, these junctions came up most often as the place to change. "
                     "A big junction has many trains going on, so it is a good place to look for a seat on the last leg.</p><ol>"
                     + "".join(f"<li><b>{esc(stn_name(h))}</b> <span class='code'>{esc(h)}</span></li>" for h in top_hubs) + "</ol>")
    body = (
        f"<h1>How to reach {esc(b.name)} by train when no seat is confirmed</h1>"
        f'<p class="lead">Every direct train to {esc(b.name)} waitlisted? You still have options. This page pulls together '
        f"the places people change trains for {esc(b.name)}, the other stations in the city, and a step-by-step plan.</p>"
        "<h2>A plan that usually works</h2><ol class='steps'>"
        "<li><b>Search with changes, not only direct trains.</b> Two trains with confirmed seats beat one waitlisted ticket. Safarnama's search shows both side by side.</li>"
        "<li><b>Allow up to 3 trains.</b> In the results, set Max trains to 3. Only journeys where every train has a seat are shown.</li>"
        "<li><b>Keep enough time between trains.</b> At least an hour, more on long routes. Book them as a connecting journey on IRCTC so the PNRs are linked.</li>"
        '<li><b>Try Tatkal the day before.</b> AC at 10:00, Sleeper at 11:00, with an Aadhaar-verified IRCTC account. <a href="/guides/tatkal-booking-time-rules">Tatkal guide</a>.</li>'
        '<li><b>Use Vikalp when you book a waitlisted ticket,</b> so IRCTC can move you to another train with seats. <a href="/guides/waitlist-not-confirmed-what-to-do">More on waitlists</a>.</li>'
        "<li><b>Mix in a government bus</b> for the last stretch with Safarnama's Train + Bus tab.</li></ol>"
        f"{stations}{hubs_html}"
        f"<h2>Routes to {esc(b.name)}</h2>"
        '<div class="card scroll"><table class="tbl"><thead><tr><th>Route</th><th>Common places to change</th><th></th></tr></thead>'
        f'<tbody>{"".join(rows)}</tbody></table></div>'
    )
    if from_b:
        body += f"<h2>Trains from {esc(b.name)}</h2><ul class='links'>" + "".join(
            f'<li><a href="/trains/{route_slug(b.slug, y)}">{esc(b.name)} to {esc(CITIES[y].name)}</a></li>' for y in from_b) + "</ul>"
    return page(
        path=path,
        title=f"How to Reach {b.name} by Train When No Seat Is Confirmed | Safarnama",
        description=f"No confirmed train to {b.name}? See where people change trains, other {b.name} stations, and journeys with 1 or 2 changes where every train has a seat.",
        body=body,
        crumbs=[("Home", "/"), ("Train routes", "/trains"), (f"Reach {b.name}", path)],
    )


# ---------------------------------------------------------------------------
# Index of all routes
# ---------------------------------------------------------------------------

def render_index() -> str:
    pub = route_store.published_pairs()
    by_origin: Dict[str, List[str]] = {}
    for x, y in pub:
        by_origin.setdefault(x, []).append(y)
    groups = []
    for x in sorted(by_origin, key=lambda s: CITIES[s].name):
        links = "".join(
            f'<li><a href="/trains/{route_slug(x, y)}">{esc(CITIES[x].name)} to {esc(CITIES[y].name)}</a></li>'
            for y in sorted(by_origin[x], key=lambda s: CITIES[s].name)
        )
        groups.append(f'<h2 id="from-{esc(x)}">Trains from {esc(CITIES[x].name)}</h2><ul class="links">{links}</ul>')
    dests = destination_cities()
    dest_links = "".join(
        f'<li><a href="/trains/to/{esc(y)}">Reach {esc(CITIES[y].name)}</a></li>' for y in sorted(dests, key=lambda s: CITIES[s].name)
    )
    body = (
        "<h1>Train routes</h1>"
        f'<p class="lead">{len(pub)} busy routes across India, each with its direct trains, journey times, fares, which classes had seats, '
        "and journeys with one or two changes for when the direct trains are full.</p>"
        '<a class="btn" href="/">Search any route live</a>'
        f'<h2>When no train is confirmed</h2><ul class="links">{dest_links}</ul>'
        + "".join(groups)
    )
    return page(
        path="/trains",
        title="Train Routes: Timings, Fares and Confirmed Seat Options | Safarnama",
        description=f"{len(pub)} popular Indian Railways routes with direct trains, journey times, fares, seat availability by class, and confirmed journeys with changes.",
        body=body,
        crumbs=[("Home", "/"), ("Train routes", "/trains")],
    )
