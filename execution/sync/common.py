"""Utility condivise dai tool di sync (SOP 00). Solo stdlib."""
from __future__ import annotations

import datetime as dt
import json
import math
import os
import re
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TMP = ROOT / ".tmp"
DATA = ROOT / "data"
MAPPING_FILE = ROOT / "architecture" / "category_mapping.json"

USER_AGENT = "SiciliaGuidaPWA/0.1 (open-source tourism guide)"
RETRY_WAITS = (5, 15, 45)  # SOP 00
SICILY_BBOX = (35.4, 38.9, 11.8, 15.8)  # lat_min, lat_max, lon_min, lon_max (SOP 02)
SPARQL_URL = "https://query.wikidata.org/sparql"


def log(msg: str) -> None:
    print(f"[{dt.datetime.now():%H:%M:%S}] {msg}", flush=True)


def load_env() -> dict[str, str]:
    """Legge .env (se esiste) e lo sovrappone alle variabili d'ambiente."""
    env = {k: v for k, v in os.environ.items()}
    f = ROOT / ".env"
    if f.exists():
        for line in f.read_text(encoding="utf-8").splitlines():
            m = re.match(r"^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)$", line)
            if m and m.group(2).strip():
                env[m.group(1)] = m.group(2).strip()
    return env


class TooLongWait(RuntimeError):
    """Il server chiede di attendere più di max_wait: meglio passare al fallback."""


def http(url: str, *, data: dict | None = None, headers: dict | None = None,
         timeout: int = 120, retries: tuple = RETRY_WAITS, max_wait: int = 3600) -> bytes:
    """GET (o POST form se data) con retry su 429/5xx/timeout."""
    body = urllib.parse.urlencode(data).encode() if data is not None else None
    hdrs = {"User-Agent": USER_AGENT, "Accept": "application/json"}
    hdrs.update(headers or {})
    last: Exception | None = None
    retry_after = 0
    for attempt, wait in enumerate((0,) + tuple(retries)):
        wait = max(wait, retry_after) if attempt else 0
        if wait:
            log(f"  retry {attempt}/{len(retries)} tra {wait}s ({last})")
            time.sleep(wait)
        try:
            req = urllib.request.Request(url, data=body, headers=hdrs)
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            last = e
            if e.code != 429 and e.code < 500:
                raise
            # Lezione 2026-12-07: WDQS in outage risponde 429 "1 req / min" -> rispettare Retry-After,
            # minimo 65s su 429 (SOP 00).
            retry_after = 65 if e.code == 429 else 0
            ra = e.headers.get("Retry-After") if e.headers else None
            if ra and ra.isdigit():
                retry_after = max(retry_after, int(ra) + 1)
            if retry_after > max_wait:
                raise TooLongWait(f"Retry-After {retry_after}s > {max_wait}s: {e}")
        except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
            last = e
            retry_after = 0
    raise RuntimeError(f"HTTP fallito dopo i retry: {url[:120]} -> {last}")


def http_json(url: str, **kw):
    return json.loads(http(url, **kw).decode("utf-8"))


SPARQL_MIN_INTERVAL = 61  # s tra due query WDQS (fair-use + regola outage 1 req/min)
QLEVER_URL = "https://qlever.dev/api/wikidata"  # mirror pubblico gratuito (Uni Freiburg), verificato 2026-12-07
SPARQL_PREFIXES = """PREFIX wd: <http://www.wikidata.org/entity/>
PREFIX wdt: <http://www.wikidata.org/prop/direct/>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX schema: <http://schema.org/>
"""
_last_sparql = 0.0
_wdqs_down = False  # dopo un fallimento WDQS, il resto del sync usa direttamente QLever


def sparql(query: str, timeout: int = 180) -> list[dict]:
    """WDQS (max 1 query/61s) -> fallback QLever. Prefissi espliciti (QLever li richiede)."""
    global _last_sparql, _wdqs_down
    q = SPARQL_PREFIXES + query
    hdr = {"Accept": "application/sparql-results+json"}
    res = None
    if not _wdqs_down:
        gap = time.monotonic() - _last_sparql
        if _last_sparql and gap < SPARQL_MIN_INTERVAL:
            time.sleep(SPARQL_MIN_INTERVAL - gap)
        _last_sparql = time.monotonic()
        try:
            url = SPARQL_URL + "?" + urllib.parse.urlencode({"query": q, "format": "json"})
            res = http_json(url, headers=hdr, timeout=timeout, retries=(5, 65), max_wait=120)
        except Exception as e:  # noqa: BLE001 — qualunque errore WDQS -> fallback
            log(f"  WDQS non disponibile ({str(e)[:140]}) -> fallback QLever")
            _wdqs_down = True
    if res is None:
        res = http_json(QLEVER_URL, data={"query": q}, headers=hdr, timeout=timeout)
    return [{k: v["value"] for k, v in b.items()} for b in res["results"]["bindings"]]


def qid(uri: str | None) -> str | None:
    return uri.rsplit("/", 1)[-1] if uri else None


def parse_point(wkt: str) -> tuple[float, float] | None:
    """'Point(lon lat)' (WDQS) o 'POINT(lon lat)' (QLever) -> (lat, lon)."""
    m = re.match(r"point\(\s*([-\d.eE]+)\s+([-\d.eE]+)\s*\)", (wkt or "").strip(), re.IGNORECASE)
    return (float(m.group(2)), float(m.group(1))) if m else None


def slugify(text: str) -> str:
    t = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    t = re.sub(r"[^a-zA-Z0-9]+", "-", t).strip("-").lower()
    return t or "x"


def haversine_km(lat1, lon1, lat2, lon2) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def in_sicily(lat: float, lon: float) -> bool:
    a, b, c, d = SICILY_BBOX
    return a <= lat <= b and c <= lon <= d


def today() -> dt.date:
    return dt.date.today()


def write_tmp(name: str, obj) -> Path:
    TMP.mkdir(parents=True, exist_ok=True)
    p = TMP / name
    p.write_text(json.dumps(obj, ensure_ascii=False), encoding="utf-8")
    return p


def read_tmp(name: str, default=None):
    p = TMP / name
    if not p.exists():
        return default
    return json.loads(p.read_text(encoding="utf-8"))


def load_mapping() -> dict:
    return json.loads(MAPPING_FILE.read_text(encoding="utf-8"))
