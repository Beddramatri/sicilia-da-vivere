"""SOP 02 — Normalizzazione, dedup, assegnazione comune -> .tmp/data/ (schema v1, CLAUDE.md §2)"""
from __future__ import annotations

import datetime as dt
import json
import re
import shutil
import sys
import urllib.parse

from common import TMP, haversine_km, in_sicily, load_mapping, log, read_tmp, today
from fetch_texts import article_key

MAX_COMUNE_KM = 25  # SOP 00 / D13
CATEGORIES = ["restaurant", "bar", "nightlife", "event", "attraction", "discover"]

SOURCES_META = {
    "osm": {"license": "ODbL", "attribution": "© OpenStreetMap contributors", "url": "https://www.openstreetmap.org/copyright"},
    "wikipedia": {"license": "CC BY-SA 4.0", "attribution": "Wikipedia", "url": "https://it.wikipedia.org"},
    "wikidata": {"license": "CC0", "attribution": "Wikidata", "url": "https://www.wikidata.org"},
    "visitsicily": {"license": "—", "attribution": "Visit Sicily – Regione Siciliana", "url": "https://www.visitsicily.info"},
    "comune": {"license": "—", "attribution": "Siti ufficiali dei Comuni siciliani", "url": "https://docs.italia.it/italia/piano-triennale-ict/codice-amministrazione-digitale-docs/it/v2026-04-20/_rst/capo5_sezione1_art52.html"},
    "eventiesagre": {"license": "—", "attribution": "eventiesagre.it", "url": "https://www.eventiesagre.it"},
    "ticketmaster": {"license": "Ticketmaster ToS", "attribution": "Ticketmaster", "url": "https://www.ticketmaster.it"},
}


# ---------- helpers puri (testati in tests/test_build.py) ----------
def classify_osm(tags: dict, rules: list[dict]) -> tuple[str, str] | None:
    for rule in rules:
        v = tags.get(rule["key"])
        if v in rule["values"]:
            return rule["category"], v
    return None


def subcategory_osm(tags: dict, trigger_value: str) -> str:
    cuisine = (tags.get("cuisine") or "").split(";")[0].strip()
    return cuisine or trigger_value


def parse_date(s: str | None) -> dt.date | None:
    if not s:
        return None
    m = re.match(r"(\d{4})-(\d{2})-(\d{2})", s)
    if not m:
        m2 = re.fullmatch(r"(\d{4})", s.strip())
        return dt.date(int(m2.group(1)), 12, 31) if m2 else None
    try:
        return dt.date(*map(int, m.groups()))
    except ValueError:
        return None


def osm_is_closed(tags: dict, markers: list[str], ref: dt.date) -> bool:
    if any(k in tags for k in markers):
        return True
    end = parse_date(tags.get("end_date"))
    if end and end < ref:
        return True
    return (tags.get("opening_hours") or "").strip().lower() == "closed"


def event_is_past(start: str | None, end: str | None, ref: dt.date) -> bool:
    d = parse_date(end) or parse_date(start)
    return d is None or d < ref


def commons_image(u: str | None, images: dict) -> dict | None:
    """Immagine Commons con attribuzione completa, altrimenti None (CLAUDE.md §2bis)."""
    from fetch_images import filename_from_url
    name = filename_from_url(u) if u else None
    return images.get(name) if name else None


def norm_title(t: str) -> str:
    return re.sub(r"\W+", " ", (t or "").casefold()).strip()


FRAZ_FAR_KM, FRAZ_OTHER_KM = 25, 10  # SOP 00, lezione 2026-12-09


def plausible_frazioni(comuni: list[dict], frazioni: list[dict]) -> list[dict]:
    """Scarta le frazioni lontane dal proprio comune ma vicine al centro di un altro (errori di Wikidata)."""
    by_id = {c["id"]: c for c in comuni}
    out = []
    for f in frazioni:
        own = by_id.get(f["comune_id"])
        if not own:
            continue
        if haversine_km(f["lat"], f["lon"], own["lat"], own["lon"]) > FRAZ_FAR_KM and any(
                c["id"] != own["id"] and haversine_km(f["lat"], f["lon"], c["lat"], c["lon"]) <= FRAZ_OTHER_KM
                for c in comuni):
            continue
        out.append(f)
    return out


class ComuneIndex:
    """Comune del riferimento più vicino: centri comunali + frazioni (D13 rivista, SOP 00).
    Griglia 0.25° per non confrontare ogni punto con migliaia di riferimenti."""

    def __init__(self, comuni: list[dict], frazioni: list[dict] | None = None):
        self.by_id = {c["id"]: c for c in comuni}
        refs = [(c["lat"], c["lon"], c["id"]) for c in comuni]
        refs += [(f["lat"], f["lon"], f["comune_id"]) for f in plausible_frazioni(comuni, frazioni or [])]
        self.grid: dict[tuple[int, int], list[tuple]] = {}
        for ref in refs:
            self.grid.setdefault((int(ref[0] * 4), int(ref[1] * 4)), []).append(ref)

    def nearest(self, lat: float, lon: float) -> tuple[dict | None, float]:
        gy, gx = int(lat * 4), int(lon * 4)
        best, best_d = None, float("inf")
        for r in (1, 2):  # raggio 1 cella (~25 km), poi 2
            for dy in range(-r, r + 1):
                for dx in range(-r, r + 1):
                    for rlat, rlon, cid in self.grid.get((gy + dy, gx + dx), []):
                        d = haversine_km(lat, lon, rlat, rlon)
                        if d < best_d or (d == best_d and cid < best):
                            best, best_d = cid, d
            if best is not None:
                break
        return (self.by_id[best] if best else None), best_d


# ---------- testi e caratteristiche (SOP 02, D29) ----------
HAS_RULES = [("outdoor_seating", {"yes", "sidewalk", "terrace", "patio", "garden", "veranda", "pedestrian_zone"}, "outdoor"),
             ("takeaway", {"yes"}, "takeaway"), ("takeaway", {"only"}, "takeaway_only"), ("delivery", {"yes"}, "delivery"),
             ("internet_access", {"wlan", "yes"}, "wifi"), ("diet:vegetarian", {"yes", "only"}, "vegetarian"),
             ("diet:vegan", {"yes", "only"}, "vegan"), ("reservation", {"yes", "recommended"}, "booking"),
             ("reservation", {"required", "only"}, "booking_required"), ("wheelchair", {"yes", "designated"}, "wheelchair"),
             ("wheelchair", {"limited"}, "wheelchair_limited"), ("wheelchair", {"no"}, "wheelchair_no"),
             ("fee", {"no"}, "free"), ("fee", {"yes"}, "paid")]
BEACH = {"sand": "sand", "fine_gravel": "pebbles", "gravel": "pebbles", "pebblestone": "pebbles"}


def osm_details(tags: dict) -> dict:
    out: dict = {}
    cuisine = [c.strip() for c in (tags.get("cuisine") or "").split(";") if re.fullmatch(r"[a-z_]+", c.strip())][:4]
    if cuisine:
        out["cuisine"] = cuisine
    has = [code for key, vals, code in HAS_RULES if tags.get(key) in vals]
    if tags.get("natural") == "beach" and tags.get("surface") in BEACH:
        has.append(BEACH[tags["surface"]])
    if has:
        out["has"] = has
    if re.fullmatch(r"\d{2,4}(\.\d+)?", tags.get("ele") or "") and tags.get("natural") in ("peak", "volcano"):
        out["ele"] = round(float(tags["ele"]))
    return out


def add_wiki_text(rec: dict, refs: list[str | None], articles: dict) -> None:
    """Prime frasi di Wikipedia al posto della descrizione breve, lingua per lingua, con la fonte."""
    urls = {}
    for ref in refs:
        key = article_key(ref)
        art = articles.get(key) if key else None
        if art and key[:2] not in urls:
            urls[key[:2]] = art["url"]
            rec["description"] = {**(rec["description"] or {}), key[:2]: art["text"]}
    if urls:
        rec["text_source"] = {"name": "Wikipedia", "license": "CC BY-SA 4.0", "url": urls}


# ---------- build ----------
def build(comuni, osm, wd, events_blob, mapping, ref: dt.date, frazioni=None, images=None, linked=None, articles=None):
    stamp, articles = ref.isoformat(), articles or {}
    idx = ComuneIndex(comuni, frazioni)
    dropped = {"no_name": 0, "closed": 0, "no_category": 0, "out_of_bbox": 0, "far_from_comune": 0,
               "past_event": 0, "duplicate": 0}
    records: dict[str, dict] = {}

    def place(rec: dict) -> None:
        if not rec["name"] or rec["lat"] is None or rec["lon"] is None:
            dropped["no_name"] += 1
            return
        if not in_sicily(rec["lat"], rec["lon"]):
            dropped["out_of_bbox"] += 1
            return
        c, d = idx.nearest(rec["lat"], rec["lon"])
        if c is None or d > MAX_COMUNE_KM:
            dropped["far_from_comune"] += 1
            return
        rec["comune_id"] = c["id"]
        rec["lat"], rec["lon"] = round(rec["lat"], 6), round(rec["lon"], 6)
        if rec["id"] in records:
            dropped["duplicate"] += 1
            return
        records[rec["id"]] = rec

    # Wikidata (indice per dedup)
    wd_classes = mapping["wikidata_classes"]
    wd_by_qid = {}
    for w in wd:
        cls = next((c for c in w["classes"] if c in wd_classes), None)
        if cls:
            wd_by_qid[w["qid"]] = (w, wd_classes[cls])

    # OSM
    merged_qids = set()
    for el in osm:
        tags = el["tags"]
        if osm_is_closed(tags, mapping["osm_closed_markers"], ref):
            dropped["closed"] += 1
            continue
        cl = classify_osm(tags, mapping["osm_rules"])
        if not cl:
            dropped["no_category"] += 1
            continue
        cat, trig = cl
        addr = ", ".join(p for p in [" ".join(x for x in [tags.get("addr:street"), tags.get("addr:housenumber")] if x),
                                      tags.get("addr:city")] if p) or None
        rec = {
            "id": f"osm:{el['type']}/{el['id']}", "category": cat, "subcategory": subcategory_osm(tags, trig),
            "name": tags.get("name:it") or tags.get("name"), "description": None, "comune_id": None,
            "lat": el["lat"], "lon": el["lon"], "address": addr, "opening_hours": tags.get("opening_hours"),
            "contacts": {"website": tags.get("website") or tags.get("contact:website"),
                         "phone": tags.get("phone") or tags.get("contact:phone")},
            "image": None, "event": None,
            "source": {"id": "osm", "url": f"https://www.openstreetmap.org/{el['type']}/{el['id']}"},
            "updated_at": stamp,
        }
        q = tags.get("wikidata")
        if q not in wd_by_qid and q in (linked or {}):  # SOP 02 arricchimento
            lk = linked[q]
            rec["description"] = lk["description"] or None
            rec["image"] = commons_image(lk["image"], images or {})
            rec["contacts"]["website"] = rec["contacts"]["website"] or lk["website"]
            rec["source"]["id"] = "osm+wikidata"
        if q in wd_by_qid:  # SOP 02 dedup
            w, wc = wd_by_qid[q]
            merged_qids.add(q)
            rec.update({
                "id": f"wd:{q}", "category": wc["category"], "subcategory": wc["sub"],
                "name": w["label"].get("it") or w["label"].get("en"),
                "description": w["description"] or None, "image": commons_image(w["image"], images or {}),
                "source": {"id": "osm+wikidata", "url": f"https://www.wikidata.org/wiki/{q}"},
            })
            rec["contacts"]["website"] = rec["contacts"]["website"] or w["website"]
        add_wiki_text(rec, [*(wd_by_qid[q][0]["wikipedia"].values() if q in wd_by_qid else ()), tags.get("wikipedia")], articles)
        if det := osm_details(tags):
            rec["details"] = det
        place(rec)

    # Wikidata non già fusi
    for q, (w, wc) in wd_by_qid.items():
        if q in merged_qids:
            continue
        rec = {
            "id": f"wd:{q}", "category": wc["category"], "subcategory": wc["sub"],
            "name": w["label"].get("it") or w["label"].get("en"), "description": w["description"] or None,
            "comune_id": None, "lat": w["lat"], "lon": w["lon"], "address": None, "opening_hours": None,
            "contacts": {"website": w["website"], "phone": None}, "image": commons_image(w["image"], images or {}), "event": None,
            "source": {"id": "wikidata", "url": f"https://www.wikidata.org/wiki/{q}"}, "updated_at": stamp,
        }
        add_wiki_text(rec, list(w["wikipedia"].values()), articles)
        place(rec)

    # Eventi
    seen_ev = set()
    for e in events_blob.get("events", []):
        if event_is_past(e.get("start"), e.get("end"), ref):
            dropped["past_event"] += 1
            continue
        desc = e.get("description") or ({"it": e["summary"]} if e.get("summary") else None)
        rec = {
            "id": f"{e['source']}:{e['source_id']}", "category": "event", "subcategory": "recurring" if e.get("recurring") else None,
            "name": e.get("title"), "description": desc or None, "comune_id": None,
            "lat": e.get("lat"), "lon": e.get("lon"), "address": e.get("venue"), "opening_hours": None,
            "contacts": {"website": None, "phone": None}, "image": ({"url": e["image"], "author": None, "license": e["source"], "license_url": None, "source_url": e.get("url")} if e.get("image") else None),
            "event": {"start": e.get("start"), "end": e.get("end") or e.get("start"),
                      "location_precision": e.get("coord_source"), "types": e.get("types") or []},
            "source": {"id": e["source"], "url": e.get("url")}, "updated_at": stamp,
        }
        if e["source"] == "comune" and desc:
            rec["text_source"] = {"name": f"Comune di {e['city']}", "license": None, "url": {"it": e["url"]}}
        before = len(records)
        place(rec)
        if len(records) > before:
            key = (norm_title(rec["name"]), (rec["event"]["start"] or "")[:10], rec["comune_id"])
            if key in seen_ev:
                del records[rec["id"]]
                dropped["duplicate"] += 1
            seen_ev.add(key)

    # Raggruppa per comune, ordinamento deterministico (SOP 02)
    by_comune: dict[str, list[dict]] = {}
    for r in records.values():
        by_comune.setdefault(r["comune_id"], []).append(r)
    for lst in by_comune.values():
        lst.sort(key=lambda r: (CATEGORIES.index(r["category"]), r["name"].casefold(), r["id"]))

    comuni_out = []
    for c in sorted(comuni, key=lambda c: (c["name"].casefold(), c["id"])):
        lst = by_comune.get(c["id"], [])
        counts = {k: sum(1 for r in lst if r["category"] == k) for k in CATEGORIES}
        comuni_out.append({"id": c["id"], "name": c["name"], "provincia": c["provincia"],
                           "lat": c["lat"], "lon": c["lon"], "counts": counts})
    totals = {k: sum(c["counts"][k] for c in comuni_out) for k in CATEGORIES}
    return comuni_out, by_comune, totals, dropped


def main() -> int:
    ref = today()
    comuni = read_tmp("comuni.json")
    osm = read_tmp("osm.json")
    if not comuni or not osm:
        log("ERRORE: comuni.json o osm.json mancanti in .tmp (passi bloccanti, SOP 00)")
        return 1
    wd = read_tmp("wikidata_places.json", default=None)
    ev = read_tmp("events.json", default={"events": [], "status": {}})
    comuni_out, by_comune, totals, dropped = build(comuni, osm, wd or [], ev, load_mapping(), ref,
                                                   frazioni=read_tmp("frazioni.json", default=[]), images=read_tmp("images.json", default={}),
                                                   linked=read_tmp("wikidata_linked.json", default={}),
                                                   articles=(texts := read_tmp("texts.json", default={}) or {}).get("articles"))

    now = dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")
    status = {"osm": f"ok: {len(osm)}", "wikidata": f"ok: {len(wd)}" if wd is not None else "error: missing"}
    status["wikipedia"] = f"ok: {len(texts['articles'])}" if texts.get("articles") else "error: missing"
    status.update({"visitsicily": ev["status"].get("visitsicily", "n/a"),
                   "comune": ev["status"].get("comuni", "n/a"),
                   "eventiesagre": ev["status"].get("eventiesagre", "n/a"),
                   "ticketmaster": ev["status"].get("ticketmaster", "n/a")})
    meta = {
        "generated_at": now, "schema_version": 1,
        "sources": [dict(id=k, status=status.get(k, "n/a"), fetched_at=now, **v) for k, v in SOURCES_META.items()],
        "counts": totals, "dropped": dropped,
    }
    out = TMP / "data"
    if out.exists():
        shutil.rmtree(out)
    (out / "places").mkdir(parents=True)
    (out / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    (out / "comuni.json").write_text(json.dumps(comuni_out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    (out / "comuni_texts.json").write_text(json.dumps(texts.get("towns", {}), ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    for cid, lst in by_comune.items():
        (out / "places" / f"{cid}.json").write_text(json.dumps(lst, ensure_ascii=False, separators=(",", ":")),
                                                    encoding="utf-8")
    log(f"build: {sum(totals.values())} record in {len(by_comune)} comuni · {totals} · scartati {dropped}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
