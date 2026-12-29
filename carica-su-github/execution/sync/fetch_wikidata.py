"""SOP 01 §3 — Luoghi siciliani da Wikidata -> .tmp/wikidata_places.json"""
from __future__ import annotations

import sys

from common import in_sicily, load_mapping, log, parse_point, qid, read_tmp, sparql, write_tmp

TEMPLATE = """
SELECT ?i ?cls ?coord ?lit ?len ?dit ?den ?img ?web ?wit ?wen WHERE {
  VALUES ?cls { %s }
  ?i wdt:P31 ?cls ; wdt:P131+ wd:Q1460 ; wdt:P625 ?coord .
  OPTIONAL { ?i rdfs:label ?lit FILTER(lang(?lit) = 'it') }
  OPTIONAL { ?i rdfs:label ?len FILTER(lang(?len) = 'en') }
  OPTIONAL { ?i schema:description ?dit FILTER(lang(?dit) = 'it') }
  OPTIONAL { ?i schema:description ?den FILTER(lang(?den) = 'en') }
  OPTIONAL { ?i wdt:P18 ?img }
  OPTIONAL { ?i wdt:P856 ?web }
  OPTIONAL { ?wit schema:about ?i ; schema:isPartOf <https://it.wikipedia.org/> }
  OPTIONAL { ?wen schema:about ?i ; schema:isPartOf <https://en.wikipedia.org/> }
}
"""


def query_classes(classes: list[str]) -> list[dict]:
    return sparql(TEMPLATE % " ".join(f"wd:{c}" for c in classes), timeout=240)


def run() -> list[dict]:
    order = list(load_mapping()["wikidata_classes"].keys())
    try:
        rows = query_classes(order)
    except Exception as e:  # noqa: BLE001 — SOP 01 §3: una classe alla volta
        log(f"  query unica fallita ({str(e)[:120]}) -> una classe alla volta")
        rows = []
        for c in order:
            rows.extend(query_classes([c]))
    items: dict[str, dict] = {}
    for r in rows:
        pt = parse_point(r.get("coord"))
        if not pt or not in_sicily(*pt):
            continue
        q = qid(r["i"])
        it = items.setdefault(q, {"qid": q, "classes": [], "lat": pt[0], "lon": pt[1],
                                  "label": {}, "description": {}, "image": None, "website": None,
                                  "wikipedia": {}})
        c = qid(r["cls"])
        if c not in it["classes"]:
            it["classes"].append(c)
        for lang, lk, dk, wk in (("it", "lit", "dit", "wit"), ("en", "len", "den", "wen")):
            if r.get(lk):
                it["label"].setdefault(lang, r[lk])
            if r.get(dk):
                it["description"].setdefault(lang, r[dk])
            if r.get(wk):
                it["wikipedia"].setdefault(lang, r[wk])
        it["image"] = it["image"] or r.get("img")
        it["website"] = it["website"] or r.get("web")
    out = [i for i in items.values() if i["label"]]  # SOP 01 §3: senza label -> scarto
    for i in out:  # ordine classi = ordine del mapping (priorità)
        i["classes"].sort(key=lambda c: order.index(c) if c in order else 999)
    return sorted(out, key=lambda i: int(i["qid"][1:]))


LINKED_TEMPLATE = """
SELECT ?i ?dit ?den ?img ?web WHERE {
  VALUES ?i { %s }
  OPTIONAL { ?i schema:description ?dit FILTER(lang(?dit) = 'it') }
  OPTIONAL { ?i schema:description ?den FILTER(lang(?den) = 'en') }
  OPTIONAL { ?i wdt:P18 ?img }
  OPTIONAL { ?i wdt:P856 ?web }
}
"""
LINKED_BATCH = 300


def linked(places: list[dict]) -> dict[str, dict]:
    """SOP 02 'Arricchimento': dati Wikidata per i tag OSM wikidata=Q… non già tra i luoghi."""
    have = {p["qid"] for p in places}
    osm = read_tmp("osm.json", default=[]) or []
    qids = sorted({q for e in osm if (q := e["tags"].get("wikidata", "")).startswith("Q") and q[1:].isdigit()} - have,
                  key=lambda q: int(q[1:]))
    out: dict[str, dict] = {}
    for i in range(0, len(qids), LINKED_BATCH):
        chunk = qids[i:i + LINKED_BATCH]
        for r in sparql(LINKED_TEMPLATE % " ".join(f"wd:{q}" for q in chunk), timeout=240):
            q = qid(r["i"])
            it = out.setdefault(q, {"qid": q, "description": {}, "image": None, "website": None})
            if r.get("dit"):
                it["description"].setdefault("it", r["dit"])
            if r.get("den"):
                it["description"].setdefault("en", r["den"])
            it["image"] = it["image"] or r.get("img")
            it["website"] = it["website"] or r.get("web")
    return {q: v for q, v in out.items() if v["description"] or v["image"]}


if __name__ == "__main__":
    places = run()
    write_tmp("wikidata_places.json", places)
    try:
        lk = linked(places)
        write_tmp("wikidata_linked.json", lk)
        log(f"wikidata collegati a OSM (arricchimento): {len(lk)}")
    except Exception as e:  # noqa: BLE001 — arricchimento non bloccante
        write_tmp("wikidata_linked.json", {})
        log(f"arricchimento fallito ({str(e)[:120]}) — si procede senza")
    log(f"wikidata: {len(places)} luoghi (con descrizione it: {sum(1 for p in places if 'it' in p['description'])}, "
        f"en: {sum(1 for p in places if 'en' in p['description'])})")
    sys.exit(0 if places else 1)
