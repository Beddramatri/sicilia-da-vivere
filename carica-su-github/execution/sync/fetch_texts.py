"""SOP 01 §6 — Prime frasi di Wikipedia (CC BY-SA 4.0) per luoghi e comuni -> .tmp/texts.json

{"articles": {"it:Titolo": {"text", "url"}}, "towns": {comune_id: {"it": {...}, "en": {...}}}}
"""
from __future__ import annotations

import re
import sys
import time
import urllib.parse

from common import http_json, log, read_tmp, write_tmp

BATCH, PAUSE = 20, 7  # 20 = massimo di Wikipedia; oltre circa 10 richieste al minuto risponde 429 (2026-12-29)
CACHE, CACHE_DAYS = "texts_cache.json", 7
MIN_CHARS, MAX_CHARS = 40, 420
LANGS = ("it", "en")


# ---------- funzioni pure (testate) ----------
PHON = re.compile(r"\s*\((?=[^()]*(?:\bAFI\b|\bIPA\b|pronun|ˈ|siciliano|gallo-?italico|Sicilian\b|arbëresh|Arbëresh))[^()]*(?:\([^()]*\)[^()]*)*\)", re.I)


def shorten(text: str, limit: int = MAX_CHARS) -> str | None:
    """Frasi intere fino a `limit` caratteri; se già la prima è più lunga, si taglia a fine parola con '…'."""
    text = PHON.sub("", text or "")  # pronuncia e nomi in altre lingue dopo il titolo: in una scheda sono solo rumore
    t = re.sub(r"\s+", " ", re.sub(r"\(\s*[;,]?\s*\)|\[[^\]]*\]", "", text or "")).strip()
    t = re.sub(r"\s+([,.;:])", r"\1", t)
    if len(t) < MIN_CHARS:
        return None
    out = ""
    for s in re.split(r"(?<=[a-zà-ù0-9)»”\"]{2}[.!?])\s+(?=[A-ZÀ-Ù«“\"])", t):
        if len(out) + len(s) + 1 > limit:
            break
        out = f"{out} {s}".strip()
    return out or t[:limit].rsplit(" ", 1)[0].rstrip(",;: ") + "…"


def article_key(url_or_tag: str | None) -> str | None:
    """'https://it.wikipedia.org/wiki/Duomo_di_Enna' o 'it:Duomo di Enna' -> 'it:Duomo di Enna'."""
    s = (url_or_tag or "").strip()
    m = re.match(r"https?://(it|en)\.wikipedia\.org/wiki/([^?#]+)$", s) or re.match(r"(it|en):([^#|]+)$", s)
    return f"{m[1]}:{urllib.parse.unquote(m[2]).replace('_', ' ').strip()}" if m else None


# ---------- rete ----------
def extracts(lang: str, titles: list[str], cache: dict) -> None:
    """Aggiunge a cache {chiave: {text, url, at}} (text None = nessun testo utile) e salva a ogni blocco."""
    for i in range(0, len(titles), BATCH):
        chunk = titles[i:i + BATCH]
        res = http_json(f"https://{lang}.wikipedia.org/w/api.php?" + urllib.parse.urlencode({
            "action": "query", "prop": "extracts|info|pageprops", "inprop": "url", "ppprop": "disambiguation",
            "exintro": 1, "explaintext": 1, "exlimit": BATCH, "redirects": 1, "maxlag": 5,
            "format": "json", "formatversion": 2, "titles": "|".join(chunk)}), timeout=60, retries=(5, 15))
        q = res.get("query", {})
        step = {x["from"]: x["to"] for x in q.get("normalized", []) + q.get("redirects", [])}
        pages = {p["title"]: p for p in q.get("pages", [])}
        for t in chunk:
            end = t
            for _ in range(3):
                end = step.get(end, end)
            p = pages.get(end) or {}
            text = None if "disambiguation" in p.get("pageprops", {}) else shorten(p.get("extract"))
            cache[f"{lang}:{t}"] = {"text": text, "url": p.get("fullurl"), "at": time.time()}
        write_tmp(CACHE, cache)
        time.sleep(PAUSE)


def town_titles(comuni: list[dict]) -> dict[str, dict[str, str]]:
    """{comune_id: {"it": titolo, "en": titolo}} dai collegamenti di Wikidata."""
    out, by_q = {}, {c["qid"]: c["id"] for c in comuni}
    qs = list(by_q)
    for i in range(0, len(qs), 50):
        res = http_json("https://www.wikidata.org/w/api.php?" + urllib.parse.urlencode({
            "action": "wbgetentities", "props": "sitelinks", "sitefilter": "itwiki|enwiki", "format": "json",
            "ids": "|".join(qs[i:i + 50])}), timeout=60, retries=(5, 15))
        for q, e in (res.get("entities") or {}).items():
            out[by_q[q]] = {k[:2]: v["title"] for k, v in (e.get("sitelinks") or {}).items()}
        time.sleep(PAUSE)
    return out


def run() -> dict:
    keys = {article_key(u) for p in read_tmp("wikidata_places.json", default=[]) or [] for u in p["wikipedia"].values()}
    keys |= {article_key(e["tags"].get("wikipedia")) for e in read_tmp("osm.json", default=[]) or []}
    towns = town_titles(read_tmp("comuni.json", default=[]) or [])
    keys |= {f"{lang}:{t}" for v in towns.values() for lang, t in v.items()}
    oldest = time.time() - CACHE_DAYS * 86400
    cache = {k: v for k, v in (read_tmp(CACHE, default={}) or {}).items() if v["at"] > oldest}
    todo = {lang: sorted(k[3:] for k in keys if k and k.startswith(lang + ":") and k not in cache) for lang in LANGS}
    log(f"  articoli da leggere: {({k: len(v) for k, v in todo.items()})}")
    try:
        for lang in LANGS:  # in sequenza: il limite di Wikipedia vale per tutte le lingue insieme
            extracts(lang, todo[lang], cache)
    except Exception as e:  # noqa: BLE001 — si usa quanto già letto, il resto al prossimo sync
        log(f"  ⚠ raccolta interrotta: {str(e)[:140]}")
    articles = {k: {"text": v["text"], "url": v["url"]} for k, v in cache.items() if k in keys and v["text"]}
    return {"articles": articles, "towns": {cid: t for cid, v in towns.items()
            if (t := {lang: articles[f"{lang}:{x}"] for lang, x in v.items() if f"{lang}:{x}" in articles})}}


if __name__ == "__main__":
    res = run()
    write_tmp("texts.json", res)
    log(f"testi di Wikipedia: {len(res['articles'])} articoli, {len(res['towns'])} comuni")
    sys.exit(0 if res["articles"] else 1)
