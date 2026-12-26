"""SOP 01 §5 — Autore e licenza delle immagini Commons -> .tmp/images.json  {filename: {...}}"""
from __future__ import annotations

import html
import re
import sys
import time
import urllib.parse

from common import http_json, log, read_tmp, write_tmp

API = "https://commons.wikimedia.org/w/api.php"
BATCH = 50


def filename_from_url(u: str) -> str | None:
    m = re.search(r"Special:FilePath/(.+)$", u or "")
    return urllib.parse.unquote(m.group(1)).replace("_", " ") if m else None


def strip_html(s: str | None) -> str | None:
    if not s:
        return None
    t = html.unescape(re.sub(r"<[^>]+>", "", s))
    t = re.sub(r"\s+", " ", t).strip()
    return t or None


def run() -> dict[str, dict]:
    places = read_tmp("wikidata_places.json", default=[]) or []
    places += list((read_tmp("wikidata_linked.json", default={}) or {}).values())  # arricchimento OSM
    names = sorted({n for p in places if (n := filename_from_url(p.get("image")))})
    out: dict[str, dict] = {}
    for i in range(0, len(names), BATCH):
        chunk = names[i:i + BATCH]
        url = API + "?" + urllib.parse.urlencode({
            "action": "query", "prop": "imageinfo", "iiprop": "url|extmetadata", "iiurlwidth": 640,
            "format": "json", "formatversion": 2, "titles": "|".join(f"File:{n}" for n in chunk)})
        res = http_json(url, timeout=60, retries=(5, 15))
        norm = {n["to"]: n["from"] for n in res.get("query", {}).get("normalized", [])}
        for page in res.get("query", {}).get("pages", []):
            info = (page.get("imageinfo") or [None])[0]
            if not info:
                continue
            meta = info.get("extmetadata") or {}
            author = strip_html((meta.get("Artist") or {}).get("value"))
            lic = strip_html((meta.get("LicenseShortName") or {}).get("value"))
            if not author or not lic:
                continue  # SOP 01 §5: niente immagini senza attribuzione completa
            title = norm.get(page["title"], page["title"]).removeprefix("File:")
            img_url = (info.get("thumburl") or info.get("url") or "").split("?")[0]  # via parametri utm_ di tracciamento
            out[title] = {"url": img_url, "author": author[:200], "license": lic,
                          "license_url": (meta.get("LicenseUrl") or {}).get("value"),
                          "source_url": info.get("descriptionurl")}
        time.sleep(2)  # lezione 2026-12-08: con 1 s Commons ha risposto 429 tre volte
        if (i // BATCH) % 20 == 0:
            log(f"  immagini {min(i + BATCH, len(names))}/{len(names)}")
    return out


if __name__ == "__main__":
    imgs = run()
    write_tmp("images.json", imgs)
    log(f"immagini con attribuzione completa: {len(imgs)}")
    sys.exit(0)
