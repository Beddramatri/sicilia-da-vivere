"""SOP 01 §4e — Eventi dai siti ufficiali dei Comuni (titolo, date, luogo, link e prime frasi della descrizione) e SOP 02 — tipi di evento.

Legge solo i siti elencati in architecture/comuni_feeds.json (generato da execution/tools/find_comuni_feeds.py).
"""
from __future__ import annotations

import concurrent.futures as cf
import datetime as dt
import email.utils
import functools
import html
import json
import re
import time
import unicodedata
import urllib.parse
import urllib.request

from common import ROOT, USER_AGENT, log, slugify, today
from fetch_texts import shorten

FEEDS_FILE = ROOT / "architecture" / "comuni_feeds.json"
TYPES_FILE = ROOT / "architecture" / "event_types.json"
FEED_PATH = "/?post_type=evento&feed=rss2"
MAX_AGE_DAYS, MAX_SPAN_DAYS, WORKERS, TIMEOUT = 365, 183, 24, 12
MAX_BYTES = 1_500_000
IT_MONTHS = {m: i for i, m in enumerate(
    ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto",
     "settembre", "ottobre", "novembre", "dicembre"], start=1)}


# ---------- tipi (SOP 02) ----------
def fold(s: str) -> str:
    s = unicodedata.normalize("NFKD", s or "").lower().replace("\u2019", "'")
    return "".join(c for c in s if not unicodedata.combining(c))


@functools.lru_cache(maxsize=1)
def type_rules() -> tuple[re.Pattern, dict[str, re.Pattern]]:
    raw = json.loads(TYPES_FILE.read_text(encoding="utf-8"))
    comp = lambda words: re.compile(r"\b(?:" + "|".join(words) + ")")  # noqa: E731
    return comp(raw["exclude"]), {k: comp(v) for k, v in raw["types"].items()}


def is_administrative(*texts: str) -> bool:
    return bool(type_rules()[0].search(fold(" | ".join(t for t in texts if t))))


def event_types(*texts: str) -> list[str]:
    s = fold(" | ".join(t for t in texts if t))
    return [k for k, rx in type_rules()[1].items() if rx.search(s)]


# ---------- lettura di feed e pagine (funzioni pure, testate) ----------
def clean(fragment: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^<>]*>", " ", fragment))).strip()


def parse_feed(xml: str, host: str, ref: dt.date) -> dict[str, str]:
    """{indirizzo: titolo} delle pagine evento dello stesso sito, pubblicate negli ultimi MAX_AGE_DAYS giorni."""
    out = {}
    for item in re.findall(r"<item>(.*?)</item>", xml, re.S):
        link = re.search(r"<link>\s*(\S+?)\s*</link>", item)
        if not link:
            continue
        url = html.unescape(link[1])
        u = urllib.parse.urlsplit(url)
        same = (u.hostname or "").removeprefix("www.") == host.removeprefix("www.")
        if u.scheme != "https" or not same or not re.search(r"/event[io]/", u.path):
            continue
        ttl = re.search(r"<title>(.*?)</title>", item, re.S)
        title = clean(re.sub(r"<!\[CDATA\[|\]\]>", "", html.unescape(ttl[1]))) if ttl else ""
        d = re.search(r"<pubDate>\s*(\w[^<]*)</pubDate>", item)
        try:
            pub = email.utils.parsedate_to_datetime(d[1]).date() if d else None
        except ValueError:
            pub = None
        if pub and (ref - pub).days <= MAX_AGE_DAYS:
            out.setdefault(url, title)
    return out


def _iso(day: str, clock: str) -> str | None:
    try:
        d = dt.datetime.strptime(day + clock, "%Y%m%d%H%M%S")
    except ValueError:
        return None
    return d.date().isoformat() if clock[:4] == "0000" else d.isoformat()


def parse_dates(page: str, header: str) -> tuple[str, str] | None:
    """Calendario -> testata. Mai dal titolo o dal testo libero."""
    start = end = None
    m = re.search(r"[?&;]dates=(\d{8})T(\d{6})(?:/|%2F)(?:(\d{8})T(\d{6}))?(?=[&\"'])", page)
    if m:
        start = _iso(m[1], m[2])
        # Lezione 2026-12-26: senza fine dichiarata alcuni siti scrivono nel calendario l'ora attuale
        invented = "Inizio evento" in page and "Fine evento" not in page
        end = _iso(m[3], m[4]) if m[3] and not invented else start
    else:
        day = r"(\d{1,2}) (" + "|".join(IT_MONTHS) + r") (\d{4})"
        h = re.search(rf"\bdal {day}(?: al {day})?", header, re.I)
        if h:
            g = h.groups()
            mk = lambda a: _iso(f"{a[2]}{IT_MONTHS[a[1].lower()]:02d}{int(a[0]):02d}", "000000")  # noqa: E731
            start = mk(g[:3])
            end = mk(g[3:]) if g[3] else start
    if not start or not end:
        return None
    if end[11:16] in ("23:55", "23:59"):  # valori predefiniti del modello di sito: ora non indicata
        end = end[:10]
    span = (dt.date.fromisoformat(end[:10]) - dt.date.fromisoformat(start[:10])).days
    if not 0 <= span <= MAX_SPAN_DAYS:
        return None
    return start, end if end[:10] > start[:10] or end > start else start


def page_header(page: str, title: str) -> str:
    """Testo subito dopo il titolo dell'evento. Lezione 2026-12-26: in molti siti il primo h1 è il riquadro "Cerca"."""
    for m in re.finditer(r"<(h[12])\b[^>]*>(.*?)</\1>", page, re.S):
        if fold(clean(m[2])) == fold(title):
            return clean(re.split(r"Condividi|<!--", page[m.end():m.end() + 6000])[0])[:600]
    return ""


RESERVED = re.compile(r"diritti\s+riservati|riproduzione\s+riservata|all\s+rights\s+reserved|(?:©|&copy;|copyright)\s*(?:\d{4}\s*)?-?\s*comune", re.I)


def page_text(page: str, header: str, title: str) -> str | None:
    """SOP 01 §6: riassunto + prime frasi di "Cos'è". None se la pagina riserva i diritti."""
    if RESERVED.search(html.unescape(page)):
        return None
    day = r"\d{1,2}(?:°)? \w+ \d{4}"
    lead = re.sub(rf"^.*?\b(?:dal|il giorno) {day}(?: al {day})?", "", header, count=1, flags=re.I)
    lead = re.split(r"Strumenti della pagina|https?://", lead)[0].strip(" -–·")
    body = ""
    i = page.find('id="cos-e"')
    if i > 0:
        part = re.split(r'</section>|</article>|<(?:section|article)\b|id="(?:luogo|date-e-orari|costi)"', page[page.find(">", i) + 1:i + 9000])[0]
        body = " ".join(clean(x) for x in re.findall(r"<p\b[^>]*>(.*?)</p>", part, re.S))
    same = lambda a, b: fold(re.sub(r"\W+", "", a)) in fold(re.sub(r"\W+", "", b))  # noqa: E731
    if same(lead, title) or same(lead, body):
        lead = ""
    if lead and lead[-1] not in ".!?…":
        lead += "."
    body = " ".join(x for x in re.split(r"(?<=[.!?])\s+", body) if not re.search(r"https?://|clicca|scaric|\blink\b", x, re.I))
    return shorten(f"{lead} {body}".strip())


def parse_page(page: str, url: str, title: str, comune: dict) -> dict | None:
    """Una pagina evento -> record normalizzato, oppure None (scartato)."""
    header = page_header(page, title)
    declared = " ".join(x.replace("-", " ") if x.startswith("consiglio") else x for x in dict.fromkeys(
        re.findall(r"/tip[oi][_-](?:di-)?event[io]/([\w-]{1,60})", page)))
    if not title or is_administrative(title, declared):
        return None
    dates = parse_dates(page, header)
    if not dates:
        return None
    venue = None
    i = page.find('id="luogo"')
    if i > 0:
        v = re.search(r'class="card-title[^"]*"[^>]*>(.*?)</h\d>', page[i:i + 2500].split("</section>")[0], re.S)
        venue = (clean(v[1]) if v else "") or None
        if venue and (len(venue) > 120 or fold(venue) == fold(title) or "non specificat" in fold(venue)):
            venue = None
    slug = urllib.parse.unquote(urllib.parse.urlsplit(url).path.rstrip("/").rsplit("/", 1)[-1])
    return {"source": "comune", "source_id": f"{comune['id']}-{slugify(slug)[:80]}", "title": title,
            "start": dates[0], "end": dates[1], "lat": comune["lat"], "lon": comune["lon"], "city": comune["name"],
            "venue": venue, "url": url, "summary": page_text(page, header, title), "image": None, "coord_source": "town",
            "types": event_types(title, declared.replace("-", " ") + " " + declared, header)}


# ---------- rete ----------
def _get(url: str) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
        return r.read(MAX_BYTES).decode("utf-8", "replace")


def read_site(site: dict, comune: dict, ref: dt.date) -> tuple[list[dict], int, str | None]:
    """Un sito: una richiesta alla volta, con pausa. Restituisce (eventi, pagine lette, errore)."""
    pause = max(1.0, site.get("crawl_delay") or 0)
    try:
        links = parse_feed(_get(f"https://{site['host']}{FEED_PATH}"), site["host"], ref)
    except Exception as e:  # noqa: BLE001 — un sito che non risponde non ferma gli altri
        return [], 0, str(e)[:80]
    out, failed = [], 0
    for url, title in links.items():
        time.sleep(pause)
        try:
            rec = parse_page(_get(url), url, title, comune)
        except Exception:  # noqa: BLE001
            failed += 1
            continue
        if rec and rec["end"][:10] >= ref.isoformat():
            out.append(rec)
    return out, len(links), f"{failed} pagine non lette" if failed else None


def comuni_events(comuni: list[dict]) -> list[dict]:
    sites = json.loads(FEEDS_FILE.read_text(encoding="utf-8"))["sites"]
    by_id = {c["id"]: c for c in comuni}
    sites = [s for s in sites if s["comune_id"] in by_id]
    ref = today()
    with cf.ThreadPoolExecutor(WORKERS) as ex:
        res = list(ex.map(lambda s: read_site(s, by_id[s["comune_id"]], ref), sites))
    dead = [s["host"] for s, r in zip(sites, res) if r[2] and not r[1]]
    log(f"  siti dei Comuni: {len(sites)} letti, {len(dead)} senza risposta, {sum(r[1] for r in res)} pagine")
    if sites and len(dead) == len(sites):
        raise RuntimeError("nessun sito comunale raggiungibile")
    return [e for r in res for e in r[0]]
