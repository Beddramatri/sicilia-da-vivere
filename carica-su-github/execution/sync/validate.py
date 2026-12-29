"""SOP 03 — Validazione del payload. Uso: python validate.py [dir]  (default .tmp/data). Exit 1 = non promuovere."""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

from build import CATEGORIES, event_is_past, parse_date
from common import DATA, TMP, in_sicily, today

REQUIRED = ["id", "category", "name", "lat", "lon", "comune_id", "source", "updated_at"]
MIN_COUNTS = {"restaurant": 1000, "bar": 1000, "attraction": 500}
MAX_DROP = 0.30
EVENT_TYPES = {"feste", "sport", "cultura", "natura", "giovani", "bambini", "conferenze"}  # SOP 02 (D27)


def validate(d: Path, previous_meta: Path | None = None) -> list[str]:
    errs: list[str] = []
    ref = today()
    try:
        meta = json.loads((d / "meta.json").read_text(encoding="utf-8"))
        comuni = json.loads((d / "comuni.json").read_text(encoding="utf-8"))
    except Exception as e:  # noqa: BLE001
        return [f"file mancanti o illeggibili: {e}"]

    if meta.get("schema_version") != 1:
        errs.append("meta.schema_version != 1")
    if not re.match(r"\d{4}-\d{2}-\d{2}T", meta.get("generated_at", "")):
        errs.append("meta.generated_at non ISO")
    if not meta.get("sources"):
        errs.append("meta.sources vuoto")
    if set(meta.get("counts", {})) != set(CATEGORIES):
        errs.append("meta.counts non ha le 6 categorie")

    if not 385 <= len(comuni) <= 395:
        errs.append(f"comuni: {len(comuni)} fuori da 385–395")
    ids = [c["id"] for c in comuni]
    if len(ids) != len(set(ids)):
        errs.append("comuni: id duplicati")
    for c in comuni:
        if not in_sicily(c["lat"], c["lon"]):
            errs.append(f"comune {c['id']} fuori bbox")
    comune_ids = set(ids)

    seen: set[str] = set()
    totals = {k: 0 for k in CATEGORIES}
    for f in sorted((d / "places").glob("*.json")):
        cid = f.stem
        if cid not in comune_ids:
            errs.append(f"places/{f.name}: comune sconosciuto")
            continue
        for r in json.loads(f.read_text(encoding="utf-8")):
            rid = r.get("id", "?")
            missing = [k for k in REQUIRED if r.get(k) in (None, "")]
            if missing:
                errs.append(f"{rid}: campi mancanti {missing}")
                continue
            if not (r["source"].get("id") and r["source"].get("url")):
                errs.append(f"{rid}: source incompleta")
            if r["category"] not in CATEGORIES:
                errs.append(f"{rid}: categoria {r['category']}")
                continue
            totals[r["category"]] += 1
            if rid in seen:
                errs.append(f"{rid}: id duplicato")
            seen.add(rid)
            if r["comune_id"] != cid:
                errs.append(f"{rid}: comune_id {r['comune_id']} != file {cid}")
            if not in_sicily(r["lat"], r["lon"]):
                errs.append(f"{rid}: fuori bbox")
            is_ev = r["category"] == "event"
            if is_ev != (r.get("event") is not None):
                errs.append(f"{rid}: category/event incoerenti")
            if is_ev and event_is_past(r["event"].get("start"), r["event"].get("end"), ref):
                errs.append(f"{rid}: evento passato")
            if is_ev and r.get("event") and not set(r["event"].get("types") or []) <= EVENT_TYPES:
                errs.append(f"{rid}: tipo di evento sconosciuto")
            ts = r.get("text_source")
            if r["source"].get("id") == "comune" and (r.get("image") or (r.get("description") and not ts)):
                errs.append(f"{rid}: dai siti dei Comuni mai foto, e testi solo con la fonte")
            if ts and not (ts.get("name") and ts.get("url") and all(u.startswith("https://") for u in ts["url"].values())
                           and set(ts["url"]) <= set(r.get("description") or {}) and (ts.get("license") or ts["name"] != "Wikipedia")):
                errs.append(f"{rid}: text_source incompleta")
            desc = r.get("description")
            if desc is not None and (not isinstance(desc, dict) or not desc or not set(desc) <= {"it", "en"}
                                     or not all(isinstance(v, str) and v.strip() for v in desc.values())):
                errs.append(f"{rid}: description non valida")
            img = r.get("image")
            if img is not None:  # CLAUDE.md §2bis: mai immagini senza attribuzione
                if not (isinstance(img, dict) and img.get("url") and img.get("license") and img.get("source_url")):
                    errs.append(f"{rid}: immagine senza licenza/fonte")
                elif "wikimedia" in img["url"] and not img.get("author"):
                    errs.append(f"{rid}: immagine Commons senza autore")
            if parse_date(r["updated_at"]) is None:
                errs.append(f"{rid}: updated_at non valido")

    if totals != meta.get("counts"):
        errs.append(f"meta.counts {meta.get('counts')} != conteggio reale {totals}")
    for k, mn in MIN_COUNTS.items():
        if totals[k] < mn:
            errs.append(f"soglia: {k}={totals[k]} < {mn}")
    if previous_meta and previous_meta.exists():
        prev = sum(json.loads(previous_meta.read_text(encoding="utf-8")).get("counts", {}).values())
        cur = sum(totals.values())
        if prev and cur < prev * (1 - MAX_DROP):
            errs.append(f"calo totale {prev} -> {cur} (> {int(MAX_DROP * 100)}%)")
    return errs


if __name__ == "__main__":
    target = Path(sys.argv[1]) if len(sys.argv) > 1 else TMP / "data"
    errors = validate(target, DATA / "meta.json")
    for e in errors[:50]:
        print("  ✗", e)
    if len(errors) > 50:
        print(f"  … altri {len(errors) - 50} errori")
    print(f"VALIDATE {'FAIL' if errors else 'PASS'} ({len(errors)} errori) — {target}")
    sys.exit(1 if errors else 0)
