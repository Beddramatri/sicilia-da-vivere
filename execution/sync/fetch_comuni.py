"""SOP 01 §1 — Comuni siciliani da Wikidata -> .tmp/comuni.json"""
from __future__ import annotations

import sys

from common import in_sicily, log, parse_point, qid, slugify, sparql, write_tmp

QUERY = """
SELECT ?c ?it ?coord ?prov ?provName ?sigla WHERE {
  ?c wdt:P31 wd:Q747074; wdt:P131+ wd:Q1460; wdt:P625 ?coord .
  ?c rdfs:label ?it FILTER(lang(?it) = 'it')
  OPTIONAL {
    ?c wdt:P131+ ?prov . ?prov wdt:P131 wd:Q1460 .
    OPTIONAL { ?prov wdt:P395 ?sigla . }
    OPTIONAL { ?prov rdfs:label ?provName FILTER(lang(?provName) = 'it') }
  }
}
"""

# Tabella fissa delle 9 province (SOP 01 §1). Fallback quando P395 manca (es. CL).
PROVINCE = {"agrigento": "AG", "caltanissetta": "CL", "catania": "CT", "enna": "EN", "messina": "ME",
            "palermo": "PA", "ragusa": "RG", "siracusa": "SR", "trapani": "TP"}
VALID_SIGLE = set(PROVINCE.values())


def norm_sigla(s: str | None, prov_name: str | None = None) -> str | None:
    """'IT-AG' / 'AG' -> 'AG'; altrimenti ricava dal nome provincia; valori non siciliani -> None."""
    if s:
        s = s.strip().upper().removeprefix("IT-")
        if s in VALID_SIGLE:
            return s
    name = (prov_name or "").casefold()
    for key, sig in PROVINCE.items():
        if key in name:
            return sig
    return None


def run() -> list[dict]:
    rows = sparql(QUERY)
    by_item: dict[str, dict] = {}
    for r in rows:
        pt = parse_point(r.get("coord"))
        if not pt or not in_sicily(*pt):
            continue
        q = qid(r["c"])
        cur = by_item.get(q)
        if cur is None:
            by_item[q] = cur = {"qid": q, "name": r["it"], "lat": round(pt[0], 5), "lon": round(pt[1], 5),
                                "provincia": None}
        sig = norm_sigla(r.get("sigla"), r.get("provName"))
        if sig and not cur["provincia"]:
            cur["provincia"] = sig
    comuni = sorted(by_item.values(), key=lambda c: (c["name"].casefold(), c["qid"]))
    # id = slug; collisione -> suffisso provincia (SOP 01 §1)
    seen: dict[str, int] = {}
    for c in comuni:
        seen[slugify(c["name"])] = seen.get(slugify(c["name"]), 0) + 1
    for c in comuni:
        s = slugify(c["name"])
        c["id"] = f"{s}-{(c['provincia'] or c['qid']).lower()}" if seen[s] > 1 else s
    return comuni


FRAZ_QUERY = """
SELECT ?f ?coord ?c WHERE {
  VALUES ?cls { wd:Q18413256 wd:Q486972 wd:Q5084 wd:Q532 wd:Q23442 }
  ?f wdt:P31 ?cls ; wdt:P625 ?coord ; wdt:P131 ?c .
  ?c wdt:P31 wd:Q747074 ; wdt:P131+ wd:Q1460 .
}
"""


def frazioni(comuni: list[dict]) -> list[dict]:
    """Riferimenti aggiuntivi per assegnare il comune (SOP 00, lezione 2026-12-08: isole minori)."""
    by_qid = {c["qid"]: c["id"] for c in comuni}
    out = {}
    for r in sparql(FRAZ_QUERY):
        pt = parse_point(r.get("coord"))
        cid = by_qid.get(qid(r["c"]))
        if pt and cid and in_sicily(*pt):
            out.setdefault(qid(r["f"]), {"qid": qid(r["f"]), "lat": round(pt[0], 5), "lon": round(pt[1], 5),
                                         "comune_id": cid})
    return sorted(out.values(), key=lambda f: int(f["qid"][1:]))


if __name__ == "__main__":
    comuni = run()
    write_tmp("comuni.json", comuni)
    if comuni:
        try:
            fr = frazioni(comuni)
            write_tmp("frazioni.json", fr)
            log(f"frazioni: {len(fr)}")
        except Exception as e:  # noqa: BLE001 — non bloccante
            write_tmp("frazioni.json", [])
            log(f"frazioni: errore ({str(e)[:120]}) — si usano solo i centri comunali")
    log(f"comuni: {len(comuni)} (senza sigla provincia: {sum(1 for c in comuni if not c['provincia'])})")
    sys.exit(0 if comuni else 1)
