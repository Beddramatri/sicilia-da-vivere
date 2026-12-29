"""SOP 01 §4 — Eventi (Visit Sicily, siti dei Comuni, eventiesagre, feste ricorrenti Wikidata, Ticketmaster) -> .tmp/events.json

Ogni adattatore è indipendente: se uno fallisce, gli altri proseguono (SOP 00).
Forma normalizzata:
{source, source_id, title, start, end, lat, lon, city, url, summary, image, coord_source, types}
"""
from __future__ import annotations

import concurrent.futures as cf
import datetime as dt
import html
import json
import re
import sys
import time
import urllib.parse

from comuni_events import comuni_events, event_types
from common import http_json, load_env, log, parse_point, qid, read_tmp, slugify, sparql, today, write_tmp

MONTHS = {m: i for i, m in enumerate(
    ["january", "february", "march", "april", "may", "june", "july", "august",
     "september", "october", "november", "december"], start=1)}
MAX_PAGES = 5  # SOP 01 §4: budget crediti / quota


# ---------- 4a. eventiesagre (maviapi) ----------
def eventiesagre(key: str) -> list[dict]:
    out = []
    for page in range(1, MAX_PAGES + 1):
        url = ("https://api.maviapi.com/v1/sites/eventiesagre/events?"
               + urllib.parse.urlencode({"region": "Sicilia", "days": 60, "page": page}))
        res = http_json(url, headers={"Authorization": f"Bearer {key}"}, timeout=120, retries=(5, 15))
        for e in res.get("events") or []:
            if e.get("status") == "cancelled":
                continue
            v = e.get("venue") or {}
            out.append({"source": "eventiesagre", "source_id": str(e.get("id")), "title": e.get("title"),
                        "start": e.get("start"), "end": e.get("end"), "lat": v.get("lat"), "lon": v.get("lng"),
                        "city": v.get("city"), "url": e.get("url"), "summary": e.get("summary"),
                        "image": None, "coord_source": v.get("coordinates_source") or "town"})
        if not res.get("has_more"):
            break
    return out


# ---------- 4b. Feste ricorrenti (Wikidata P837) ----------
FEST_QUERY = """
SELECT ?i ?lit ?len ?dit ?den ?dayLabel ?coord ?locName WHERE {
  ?i wdt:P837 ?day .
  { ?i wdt:P276 ?loc . } UNION { ?i wdt:P131 ?loc . }
  ?loc wdt:P131* wd:Q1460 ; wdt:P625 ?coord .
  ?day rdfs:label ?dayLabel FILTER(lang(?dayLabel) = 'en')
  OPTIONAL { ?loc rdfs:label ?locName FILTER(lang(?locName) = 'it') }
  OPTIONAL { ?i rdfs:label ?lit FILTER(lang(?lit) = 'it') }
  OPTIONAL { ?i rdfs:label ?len FILTER(lang(?len) = 'en') }
  OPTIONAL { ?i schema:description ?dit FILTER(lang(?dit) = 'it') }
  OPTIONAL { ?i schema:description ?den FILTER(lang(?den) = 'en') }
}
"""


def parse_month_day(label: str) -> tuple[int, int] | None:
    """'February 5' o '5 February' -> (2, 5)."""
    s = (label or "").strip().lower()
    m = re.fullmatch(r"([a-z]+)\s+(\d{1,2})", s) or re.fullmatch(r"(\d{1,2})\s+([a-z]+)", s)
    if not m:
        return None
    a, b = m.groups()
    month, day = (a, b) if a.isalpha() else (b, a)
    if month not in MONTHS:
        return None
    return MONTHS[month], int(day)


def next_occurrence(month: int, day: int, ref: dt.date) -> dt.date | None:
    for year in (ref.year, ref.year + 1):
        try:
            d = dt.date(year, month, day)
        except ValueError:  # 29 febbraio in anno non bisestile
            continue
        if d >= ref:
            return d
    return None


def wikidata_festivals() -> list[dict]:
    ref = today()
    out: dict[str, dict] = {}
    for r in sparql(FEST_QUERY):
        md = parse_month_day(r.get("dayLabel"))
        pt = parse_point(r.get("coord"))
        if not md or not pt:
            continue
        d = next_occurrence(*md, ref)
        if not d:
            continue
        q = qid(r["i"])
        if q in out:
            continue
        out[q] = {"source": "wikidata", "source_id": q, "title": r.get("lit") or r.get("len"),
                  "title_en": r.get("len"), "start": d.isoformat(), "end": d.isoformat(),
                  "lat": pt[0], "lon": pt[1], "city": r.get("locName"),
                  "url": f"https://www.wikidata.org/wiki/{q}",
                  "summary": None, "description": {k: v for k, v in (("it", r.get("dit")), ("en", r.get("den"))) if v},
                  "image": None, "coord_source": "town", "recurring": True}
    return list(out.values())


# ---------- 4c. Ticketmaster (attivo solo con chiave) ----------
def ticketmaster(key: str) -> list[dict]:
    out = []
    for page in range(MAX_PAGES):
        url = ("https://app.ticketmaster.com/discovery/v2/events.json?"
               + urllib.parse.urlencode({"countryCode": "IT", "latlong": "37.6,14.0", "radius": 200,
                                         "unit": "km", "size": 200, "page": page, "apikey": key}))
        res = http_json(url, timeout=60, retries=(5, 15))
        for e in (res.get("_embedded") or {}).get("events", []):
            ven = ((e.get("_embedded") or {}).get("venues") or [{}])[0]
            loc = ven.get("location") or {}
            st = (e.get("dates") or {}).get("start") or {}
            en = (e.get("dates") or {}).get("end") or {}
            if (e.get("dates") or {}).get("status", {}).get("code") == "cancelled":
                continue
            imgs = sorted(e.get("images") or [], key=lambda i: -(i.get("width") or 0))
            out.append({"source": "ticketmaster", "source_id": e.get("id"), "title": e.get("name"),
                        "start": st.get("dateTime") or st.get("localDate"),
                        "end": en.get("dateTime") or en.get("localDate"),
                        "lat": float(loc["latitude"]) if loc.get("latitude") else None,
                        "lon": float(loc["longitude"]) if loc.get("longitude") else None,
                        "city": (ven.get("city") or {}).get("name"), "venue": ven.get("name"),
                        "url": e.get("url"), "summary": None,
                        "image": imgs[0]["url"] if imgs else None, "coord_source": "venue"})
        pg = res.get("page") or {}
        if pg.get("number", 0) + 1 >= pg.get("totalPages", 0):
            break
        time.sleep(0.25)  # 5 req/s
    return out


# ---------- 4d. Visit Sicily (solo fatti: titolo, date, luogo, link) ----------
VS_API = "https://www.visitsicily.info/wp-json/wp/v2/"
VS_MAX_PAGES = 15
CAPOLUOGHI = {"agrigento", "caltanissetta", "catania", "enna", "messina", "palermo", "ragusa", "siracusa", "trapani"}


def vs_date(s: str | None) -> str | None:
    """'26/12/2026 17:00' -> '2026-12-26T17:00:00'; '26/12/2026 00:00' -> '2026-12-26' (ora non indicata)."""
    m = re.match(r"(\d{2})/(\d{2})/(\d{4})(?:\s+(\d{2}):(\d{2}))?", s or "")
    if not m:
        return None
    try:
        d = dt.datetime(int(m[3]), int(m[2]), int(m[1]), int(m[4] or 0), int(m[5] or 0))
    except ValueError:
        return None
    return d.date().isoformat() if (d.hour, d.minute) == (0, 0) else d.isoformat()


def vs_places(localizzazione: str | None, luoghi: list[str], comuni: list[dict]) -> list[dict]:
    """Luoghi dell'evento: marker della mappa, altrimenti tassonomia 'luogo' confrontata con i comuni."""
    m = re.search(r'data-map-markers="([^"]*)"', localizzazione or "")
    try:
        markers = json.loads(html.unescape(m[1])) if m else []
    except ValueError:
        markers = []
    out = {}
    for k in markers:
        if not (k.get("lat") and k.get("lng")):
            continue
        name = re.sub(r"^\d{5}\s+", "", (k.get("label") or "").split(",")[0]).strip()
        out.setdefault(slugify(name), {"name": name or None, "lat": float(k["lat"]), "lon": float(k["lng"])})
    if out:
        return list(out.values())
    by_slug = {slugify(c["name"]): c for c in comuni}
    found = [s for s in map(slugify, luoghi) if s in by_slug]
    found = [s for s in found if s not in CAPOLUOGHI] or found
    return [{"name": by_slug[s]["name"], "lat": by_slug[s]["lat"], "lon": by_slug[s]["lon"]} for s in dict.fromkeys(found)]


def vs_normalize(e: dict, luoghi: dict[int, str], comuni: list[dict]) -> list[dict]:
    """Un evento Visit Sicily -> un record per ogni comune (lista vuota = scartato)."""
    acf = e.get("acf") or {}
    start = vs_date(acf.get("dataora_inizio"))
    end = vs_date(acf.get("dataora_fine")) or start
    title = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", html.unescape((e.get("title") or {}).get("rendered") or ""))).strip()
    if not start or end[:10] < start[:10] or not title:
        return []
    names = [luoghi[i] for i in e.get("luogo") or [] if i in luoghi]
    return [{"source": "visitsicily", "source_id": f"{e['id']}-{slugify(p['name'] or 'x')}", "title": title,
             "start": start, "end": end, "lat": p["lat"], "lon": p["lon"], "city": p["name"],
             "url": e.get("link"), "summary": None, "image": None, "coord_source": "town"}
            for p in vs_places(acf.get("localizzazione"), names, comuni)]


def vs_pages(path: str, fields: str) -> list[dict]:
    out = []
    for page in range(1, VS_MAX_PAGES + 1):
        got = http_json(f"{VS_API}{path}?per_page=100&page={page}&_fields={fields}", timeout=60, retries=(5, 15))
        out += got
        if len(got) < 100:
            break
        time.sleep(1)
    return out


def visitsicily() -> list[dict]:
    comuni = read_tmp("comuni.json", default=[])
    luoghi = {x["id"]: html.unescape(x["name"]) for x in vs_pages("luogo", "id,name")}
    time.sleep(1)
    raw = vs_pages("evento-new", "id,link,title,luogo,acf.dataora_inizio,acf.dataora_fine,acf.localizzazione")
    ref = today().isoformat()
    return [r for e in raw for r in vs_normalize(e, luoghi, comuni) if r["end"][:10] >= ref]


def run() -> tuple[list[dict], dict[str, str]]:
    env = load_env()
    events: list[dict] = []
    status: dict[str, str] = {}
    adapters = [("wikidata_festivals", lambda: wikidata_festivals()), ("visitsicily", lambda: visitsicily()),
                ("comuni", lambda: comuni_events(read_tmp("comuni.json", default=[])))]
    if env.get("MAVIAPI_KEY"):
        adapters.append(("eventiesagre", lambda: eventiesagre(env["MAVIAPI_KEY"])))
    else:
        status["eventiesagre"] = "skipped: no key"
    if env.get("TICKETMASTER_API_KEY"):
        adapters.append(("ticketmaster", lambda: ticketmaster(env["TICKETMASTER_API_KEY"])))
    else:
        status["ticketmaster"] = "skipped: no key"  # D10: disattivato finché il probe non è GREEN
    with cf.ThreadPoolExecutor(len(adapters)) as ex:  # fonti indipendenti: una lenta non ferma le altre
        jobs = [(name, ex.submit(fn)) for name, fn in adapters]
    for name, job in jobs:
        try:
            got = job.result()
            for e in got:  # SOP 02: tipi di evento
                e.setdefault("types", ["feste"] if e.get("recurring") else event_types(e.get("title"), e.get("summary")))
            events.extend(got)
            status[name] = f"ok: {len(got)}"
        except Exception as e:  # noqa: BLE001 — adattatori indipendenti
            status[name] = f"error: {str(e)[:150]}"
        log(f"  {name}: {status[name]}")
    return events, status


if __name__ == "__main__":
    ev, st = run()
    write_tmp("events.json", {"events": ev, "status": st})
    log(f"eventi: {len(ev)}")
    sys.exit(0)  # 0 eventi è un esito valido (SOP 00)
