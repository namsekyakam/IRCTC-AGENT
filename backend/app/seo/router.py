"""
Routes for the pages search engines read: /trains, /trains/<a>-to-<b>, /trains/to/<city>,
/guides, /guides/<slug>, /sitemap.xml and /robots.txt. All of them are plain HTML made on the
server, so they show up fully without running any JavaScript.
"""

from datetime import datetime
from typing import List, Tuple

from fastapi import APIRouter
from fastapi.responses import HTMLResponse, PlainTextResponse, Response

from .catalog import CITIES, parse_route_slug, route_slug
from .guides import GUIDES, UPDATED, UPDATED_TEXT
from .layout import IST, SITE_URL, abs_url, esc, iso_date, page
from .pages import destination_cities, render_destination, render_index, render_route
from .store import route_store

router = APIRouter()

PAGE_CACHE_HEADERS = {"X-Robots-Tag": "index, follow"}


def _not_found(message: str) -> HTMLResponse:
    body = (f"<h1>Page not found</h1><p class='lead'>{esc(message)}</p>"
            '<p><a class="btn" href="/">Search trains</a> <a class="btn ghost" href="/trains">All train routes</a></p>')
    html = page(path="/404", title="Page not found | Safarnama", description=message, body=body)
    html = html.replace('<meta name="robots" content="index, follow, max-image-preview:large">', '<meta name="robots" content="noindex">')
    return HTMLResponse(html, status_code=404)


@router.get("/trains", response_class=HTMLResponse, include_in_schema=False)
@router.get("/trains/", response_class=HTMLResponse, include_in_schema=False)
async def trains_index():
    return HTMLResponse(render_index(), headers=PAGE_CACHE_HEADERS)


@router.get("/trains/to/{city}", response_class=HTMLResponse, include_in_schema=False)
async def trains_to_city(city: str):
    slug = city.lower().strip("/")
    if slug not in CITIES or slug not in destination_cities():
        return _not_found("We don't have a page for that city yet. You can still search any route live.")
    return HTMLResponse(render_destination(CITIES[slug]), headers=PAGE_CACHE_HEADERS)


@router.get("/trains/{slug}", response_class=HTMLResponse, include_in_schema=False)
async def train_route(slug: str):
    pair = parse_route_slug(slug.lower().strip("/"))
    if not pair or not route_store.is_published(*pair):
        return _not_found("We don't have a page for that route yet. You can still search it live.")
    if slug != slug.lower():
        return Response(status_code=301, headers={"Location": f"/trains/{slug.lower()}"})
    a, b = pair
    data = await route_store.get_route(a, b)
    return HTMLResponse(render_route(CITIES[a], CITIES[b], data), headers=PAGE_CACHE_HEADERS)


# --------------------------------------------------------------------------- guides

def _render_guide_index() -> str:
    items = "".join(
        f'<div class="card"><h2 style="margin:0 0 4px"><a href="/guides/{g.slug}">{esc(g.h1)}</a></h2>'
        f'<p style="margin:0" class="muted">{esc(g.description)}</p></div>'
        for g in GUIDES.values()
    )
    body = ("<h1>Train travel guides</h1>"
            '<p class="lead">Plain-English guides to booking Indian Railways tickets: Tatkal, refunds, waitlists, charts, quotas '
            f"and how to get a confirmed seat by changing trains. Rules checked against official sources on {UPDATED_TEXT}.</p>{items}")
    return page(path="/guides", title="Train Travel Guides: Tatkal, Refunds, Waitlist and More | Safarnama",
                description="Clear guides to Indian Railways booking rules in 2026: Tatkal timing, refunds, waitlist, chart preparation, quotas and connecting journeys.",
                body=body, crumbs=[("Home", "/"), ("Guides", "/guides")])


@router.get("/guides", response_class=HTMLResponse, include_in_schema=False)
@router.get("/guides/", response_class=HTMLResponse, include_in_schema=False)
async def guides_index():
    return HTMLResponse(_render_guide_index(), headers=PAGE_CACHE_HEADERS)


@router.get("/guides/{slug}", response_class=HTMLResponse, include_in_schema=False)
async def guide_page(slug: str):
    g = GUIDES.get(slug.lower().strip("/"))
    if not g:
        return _not_found("That guide doesn't exist.")
    path = f"/guides/{g.slug}"
    sources = "".join(f'<li><a href="{esc(u)}" rel="noopener nofollow">{esc(t)}</a></li>' for t, u in g.sources)
    related = "".join(f'<li><a href="/guides/{r}">{esc(GUIDES[r].h1)}</a></li>' for r in g.related if r in GUIDES)
    body = (
        f'<article class="guide"><h1>{esc(g.h1)}</h1>'
        f'<p class="small muted"><span class="pill">Guide</span>Last checked {UPDATED_TEXT}. Rules change: confirm on IRCTC before you rely on a detail.</p>'
        f"{g.body}"
        f'<h2>Sources</h2><ol class="sources">{sources}</ol>'
        f'<h2>Related guides</h2><ul class="list">{related}</ul></article>'
    )
    ld = {
        "@context": "https://schema.org", "@type": "Article",
        "headline": g.h1, "description": g.description,
        "datePublished": UPDATED, "dateModified": UPDATED,
        "mainEntityOfPage": abs_url(path),
        "author": {"@type": "Organization", "name": "Safarnama", "url": SITE_URL},
        "publisher": {"@type": "Organization", "name": "Safarnama", "logo": {"@type": "ImageObject", "url": f"{SITE_URL}/safarnama-icon-512.png"}},
        "image": f"{SITE_URL}/og-image.png",
    }
    return HTMLResponse(page(path=path, title=g.title, description=g.description, body=body,
                             crumbs=[("Home", "/"), ("Guides", "/guides"), (g.h1, path)],
                             json_ld=[ld], og_type="article"), headers=PAGE_CACHE_HEADERS)


# --------------------------------------------------------------------------- sitemap, robots

@router.get("/sitemap.xml", include_in_schema=False)
async def sitemap():
    today = datetime.now(IST).strftime("%Y-%m-%d")
    urls: List[Tuple[str, str]] = [("/", today), ("/trains", today), ("/guides", UPDATED)]
    urls += [(f"/guides/{s}", UPDATED) for s in GUIDES]
    for a, b in route_store.published_pairs():
        snap = route_store.snapshots.get(f"{a}--{b}") or {}
        urls.append((f"/trains/{route_slug(a, b)}", iso_date(snap.get("checked_at"))))
    urls += [(f"/trains/to/{c}", today) for c in destination_cities()]
    body = "".join(f"<url><loc>{esc(abs_url(p))}</loc><lastmod>{d}</lastmod></url>" for p, d in urls)
    xml = f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{body}</urlset>'
    return Response(xml, media_type="application/xml", headers={"Cache-Control": "public, max-age=3600"})


@router.get("/robots.txt", include_in_schema=False)
async def robots():
    return PlainTextResponse(
        "User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: " + SITE_URL + "/sitemap.xml\n",
        headers={"Cache-Control": "public, max-age=3600"},
    )
