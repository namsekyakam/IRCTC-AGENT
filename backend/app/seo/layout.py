"""Shared HTML shell for the server-rendered pages (route pages, city pages, guides)."""

import html
import json
import os
from datetime import datetime, timezone, timedelta
from typing import Any, Dict, List, Optional, Tuple

SITE_URL = os.getenv("SITE_URL", "https://irctc-agent.onrender.com").rstrip("/")
SITE_NAME = "Safarnama"
IST = timezone(timedelta(hours=5, minutes=30))


def esc(v: Any) -> str:
    return html.escape(str(v if v is not None else ""), quote=True)


def abs_url(path: str) -> str:
    return SITE_URL + path


def fmt_mins(m: int) -> str:
    if not m:
        return ""
    h, mm = divmod(int(m), 60)
    return f"{h}h {mm:02d}m" if h else f"{mm}m"


def fmt_rupees(n: int) -> str:
    """Indian digit grouping: 1,23,456."""
    s = str(int(n))
    if len(s) <= 3:
        return "₹" + s
    head, tail = s[:-3], s[-3:]
    parts = []
    while len(head) > 2:
        parts.insert(0, head[-2:])
        head = head[:-2]
    if head:
        parts.insert(0, head)
    return "₹" + ",".join(parts + [tail])


def fmt_journey_date(ddmmyyyy: str) -> str:
    try:
        return datetime.strptime(ddmmyyyy, "%d-%m-%Y").strftime("%a %d %b %Y").replace(" 0", " ")
    except Exception:
        return ddmmyyyy or ""


def fmt_checked(iso: Optional[str]) -> str:
    if not iso:
        return ""
    try:
        dt = datetime.fromisoformat(iso.replace("Z", "+00:00")).astimezone(IST)
        return dt.strftime("%d %b %Y").lstrip("0")
    except Exception:
        return ""


def iso_date(iso: Optional[str]) -> str:
    try:
        return datetime.fromisoformat((iso or "").replace("Z", "+00:00")).astimezone(IST).strftime("%Y-%m-%d")
    except Exception:
        return datetime.now(IST).strftime("%Y-%m-%d")


CSS = """
:root{--bg:#F4F6F9;--card:#fff;--border:#E2E7EE;--chip:#EEF1F5;--text:#1B2942;--muted:#5F6B7E;--primary:#3153DA;--psoft:#EDF1FD;--green:#1D6B47;--gsoft:#E7F3EC;--amber:#94590F;--asoft:#FDF4E6;--red:#A61F15;--rsoft:#FDECEA;color-scheme:light dark}
@media (prefers-color-scheme:dark){:root{--bg:#0F141C;--card:#161D28;--border:#283244;--chip:#202939;--text:#E7ECF4;--muted:#A3AEBF;--primary:#8EA2F0;--psoft:#1E2A4A;--green:#6BCB9C;--gsoft:#14301F;--amber:#E6AD5C;--asoft:#2E2311;--red:#F2958B;--rsoft:#3A1B18}}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--text);font:16px/1.6 Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif}
a{color:var(--primary)}a:hover{text-decoration-thickness:2px}
.skip{position:absolute;left:-999px}.skip:focus{left:8px;top:8px;background:var(--card);padding:8px 12px;z-index:9}
header.top{background:var(--card);border-bottom:1px solid var(--border)}
.wrap{max-width:1040px;margin:0 auto;padding:0 18px}
.top .wrap{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:64px;flex-wrap:wrap}
.logo img{height:34px;width:auto;display:block}.logo .lt{display:none}
@media (prefers-color-scheme:dark){.logo .dk{display:none}.logo .lt{display:block}}
nav.main a{margin-left:16px;font-weight:600;text-decoration:none;color:var(--text);font-size:15px}nav.main a:first-child{margin-left:0}
nav.main a.cta{background:var(--primary);color:#fff;padding:8px 14px;border-radius:999px}
@media (prefers-color-scheme:dark){nav.main a.cta{color:#0F141C}}
.crumbs{font-size:14px;color:var(--muted);margin:18px 0 6px}.crumbs a{color:var(--muted)}
h1{font-size:clamp(26px,4.4vw,38px);line-height:1.2;margin:6px 0 12px;letter-spacing:-.01em}
h2{font-size:22px;line-height:1.3;margin:34px 0 10px}h3{font-size:18px;margin:22px 0 6px}
.lead{font-size:18px;color:var(--text);max-width:760px}
.muted{color:var(--muted)}.small{font-size:14px}
.card{background:var(--card);border:1px solid var(--border);border-radius:14px;padding:18px 20px;margin:14px 0}
.facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:18px 0}
.fact{background:var(--card);border:1px solid var(--border);border-radius:12px;padding:12px 14px}
.fact b{display:block;font-size:20px}.fact span{font-size:13px;color:var(--muted)}
.btn{display:inline-block;background:var(--primary);color:#fff;font-weight:700;text-decoration:none;padding:12px 18px;border-radius:12px;margin:6px 8px 6px 0}
.btn.ghost{background:var(--psoft);color:var(--primary)}
@media (prefers-color-scheme:dark){.btn{color:#0F141C}.btn.ghost{color:var(--primary)}}
.tbl{width:100%;border-collapse:collapse;font-size:15px}
.tbl th,.tbl td{padding:10px 8px;border-bottom:1px solid var(--border);text-align:left;vertical-align:top}
.tbl th{font-size:13px;color:var(--muted);font-weight:600;white-space:nowrap}
.scroll{overflow-x:auto;-webkit-overflow-scrolling:touch}
.tn{font-weight:700}.code{color:var(--muted);font-size:13px}
.chips{display:flex;flex-wrap:wrap;gap:6px}
.chip{display:inline-block;font-size:12.5px;padding:3px 8px;border-radius:8px;background:var(--chip);white-space:nowrap}
.chip.avail{background:var(--gsoft);color:var(--green)}.chip.rac{background:var(--asoft);color:var(--amber)}
.chip.wl,.chip.regret{background:var(--rsoft);color:var(--red)}
.leg{display:flex;gap:10px;align-items:baseline;flex-wrap:wrap;margin:4px 0}
.wait{font-size:14px;color:var(--amber);margin:2px 0 2px 2px}
.badge{display:inline-block;font-size:12px;font-weight:700;padding:2px 8px;border-radius:999px;margin-left:6px}
.badge.ok{background:var(--gsoft);color:var(--green)}.badge.mid{background:var(--asoft);color:var(--amber)}.badge.no{background:var(--rsoft);color:var(--red)}
ol.steps li,ul.list li{margin:6px 0}
.note{background:var(--asoft);border:1px solid color-mix(in srgb,var(--amber) 30%,transparent);border-radius:12px;padding:12px 14px;font-size:15px}
.links{columns:3 220px;column-gap:24px;padding-left:18px}.links li{break-inside:avoid;margin:4px 0}
details{background:var(--card);border:1px solid var(--border);border-radius:12px;padding:12px 16px;margin:8px 0}
summary{font-weight:700;cursor:pointer}
article.guide{max-width:760px}article.guide p,article.guide li{font-size:17px}
.sources li{font-size:14px;margin:4px 0;word-break:break-word}
footer.bot{border-top:1px solid var(--border);margin-top:48px;background:var(--card);font-size:14px;color:var(--muted)}
footer.bot .wrap{padding-top:22px;padding-bottom:22px}footer.bot a{color:var(--primary)}
.pill{display:inline-block;font-size:12px;font-weight:700;padding:2px 9px;border-radius:999px;background:var(--psoft);color:var(--primary);margin-right:6px}
"""


def page(
    *,
    path: str,
    title: str,
    description: str,
    body: str,
    crumbs: Optional[List[Tuple[str, str]]] = None,
    json_ld: Optional[List[Dict[str, Any]]] = None,
    og_type: str = "website",
) -> str:
    url = abs_url(path)
    crumbs = crumbs or []
    ld = list(json_ld or [])
    if crumbs:
        ld.append({
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
                {"@type": "ListItem", "position": i + 1, "name": name, "item": abs_url(href)}
                for i, (name, href) in enumerate(crumbs)
            ],
        })
    ld_html = "".join(
        '<script type="application/ld+json">' + json.dumps(x, ensure_ascii=False).replace("</", "<\\/") + "</script>"
        for x in ld
    )
    crumb_html = ""
    if crumbs:
        parts = [f'<a href="{esc(h)}">{esc(n)}</a>' for n, h in crumbs[:-1]] + [esc(crumbs[-1][0])]
        crumb_html = f'<nav class="crumbs" aria-label="Breadcrumb">{" › ".join(parts)}</nav>'
    return f"""<!doctype html>
<html lang="en-IN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(title)}</title>
<meta name="description" content="{esc(description)}">
<link rel="canonical" href="{esc(url)}">
<meta name="robots" content="index, follow, max-image-preview:large">
<meta property="og:site_name" content="{SITE_NAME}">
<meta property="og:type" content="{og_type}">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(description)}">
<meta property="og:url" content="{esc(url)}">
<meta property="og:image" content="{SITE_URL}/og-image.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:locale" content="en_IN">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#3153DA">
<link rel="icon" type="image/png" href="/safarnama-favicon.png">
<link rel="apple-touch-icon" href="/safarnama-apple-touch-icon.png">
<style>{CSS}</style>
{ld_html}
</head>
<body>
<a class="skip" href="#content">Skip to content</a>
<header class="top"><div class="wrap">
<a class="logo" href="/" aria-label="Safarnama home"><img class="dk" src="/safarnama-logo.png" alt="Safarnama" width="146" height="34"><img class="lt" src="/safarnama-logo-light.png" alt="" width="146" height="34"></a>
<nav class="main" aria-label="Main"><a href="/trains">Train routes</a><a href="/guides">Guides</a><a class="cta" href="/">Search trains</a></nav>
</div></header>
<main id="content" class="wrap">
{crumb_html}
{body}
</main>
<footer class="bot"><div class="wrap">
<p><strong>Safarnama is an independent information site.</strong> It is not affiliated with, endorsed by or run by IRCTC or Indian Railways. Tickets are booked only on the official <a href="https://www.irctc.co.in" rel="noopener">IRCTC website or app</a>. Seat status and fares change all the time: always check live before you book.</p>
<p><a href="/">Search trains</a> · <a href="/trains">All train routes</a> · <a href="/guides">Travel guides</a></p>
<p>Designed by Aditya Meghwal · <a href="https://www.instagram.com/adityameghwall/" rel="noopener">@adityameghwall</a> · Version 6 · Still under development</p>
</div></footer>
</body>
</html>"""
