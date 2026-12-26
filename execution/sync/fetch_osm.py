"""SOP 01 §2 — Elementi OSM della Sicilia via Overpass -> .tmp/osm.json"""
from __future__ import annotations

import json
import re
import sys
import time

from common import http, load_mapping, log, write_tmp

ENDPOINTS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
]


def build_queries(mapping: dict) -> dict[str, str]:
    """Una query per chiave OSM, con i valori di tutte le regole di quella chiave."""
    by_key: dict[str, list[str]] = {}
    for rule in mapping["osm_rules"]:
        by_key.setdefault(rule["key"], []).extend(rule["values"])
    queries = {}
    for key, values in by_key.items():
        rx = "|".join(re.escape(v) for v in sorted(set(values)))
        queries[key] = (
            '[out:json][timeout:180];'
            'area["ISO3166-2"="IT-82"]->.s;'
            f'nwr["{key}"~"^({rx})$"]["name"](area.s);'
            'out center tags;'
        )
    return queries


def overpass(query: str) -> list[dict]:
    errors = []
    for ep in ENDPOINTS:
        try:
            raw = http(ep, data={"data": query}, timeout=240, retries=(5, 15))
            res = json.loads(raw.decode("utf-8"))
            if "remark" in res and "runtime error" in res["remark"]:
                raise RuntimeError(res["remark"][:200])
            return res.get("elements", [])
        except Exception as e:  # noqa: BLE001 — si passa all'istanza successiva
            errors.append(f"{ep.split('/')[2]}: {str(e)[:150]}")
            log(f"  overpass {ep.split('/')[2]} KO -> prossima istanza")
    raise RuntimeError("Tutte le istanze Overpass hanno fallito: " + " | ".join(errors))


def slim(el: dict) -> dict | None:
    lat = el.get("lat") or (el.get("center") or {}).get("lat")
    lon = el.get("lon") or (el.get("center") or {}).get("lon")
    if lat is None or lon is None:
        return None
    return {"type": el["type"], "id": el["id"], "lat": lat, "lon": lon, "tags": el.get("tags", {})}


def run() -> list[dict]:
    mapping = load_mapping()
    seen: dict[str, dict] = {}
    for i, (key, q) in enumerate(build_queries(mapping).items()):
        if i:
            time.sleep(2)  # SOP 01: pausa tra le query
        els = overpass(q)
        kept = 0
        for el in els:
            s = slim(el)
            if s:
                seen.setdefault(f"{s['type']}/{s['id']}", s)
                kept += 1
        log(f"  {key}: {len(els)} elementi ({kept} con coordinate)")
    return sorted(seen.values(), key=lambda e: (e["type"], e["id"]))


if __name__ == "__main__":
    els = run()
    write_tmp("osm.json", els)
    log(f"osm: {len(els)} elementi unici")
    sys.exit(0 if els else 1)
