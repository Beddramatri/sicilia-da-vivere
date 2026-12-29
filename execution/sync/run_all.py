"""Livello N (Navigation) — SOP 00. Esegue i tool nell'ordine fisso e promuove /data/ solo se validate passa.

Uso:  python execution/sync/run_all.py
"""
from __future__ import annotations

import shutil
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from common import DATA, TMP, log  # noqa: E402

STEPS = [  # (script, bloccante)
    ("fetch_comuni.py", True),
    ("fetch_osm.py", True),
    ("fetch_wikidata.py", False),
    ("fetch_images.py", False),
    ("fetch_events.py", False),
    ("fetch_texts.py", False),
    ("build.py", True),
    ("validate.py", True),
]


def main() -> int:
    for script, blocking in STEPS:
        log(f"▶ {script}")
        rc = subprocess.call([sys.executable, str(HERE / script)], cwd=HERE)
        if rc != 0:
            if blocking:
                log(f"✗ {script} fallito (exit {rc}) — STOP. /data/ invariato.")
                return 1
            log(f"⚠ {script} fallito (exit {rc}) — non bloccante, si prosegue")
            stale = {"fetch_wikidata.py": "wikidata_places.json", "fetch_images.py": "images.json",
                     "fetch_events.py": "events.json", "fetch_texts.py": "texts.json"}.get(script)
            if stale:
                (TMP / stale).unlink(missing_ok=True)  # niente dati vecchi spacciati per nuovi
    # promozione atomica-ish: data.new -> swap
    new, old = DATA.with_name("data.new"), DATA.with_name("data.old")
    for p in (new, old):
        if p.exists():
            shutil.rmtree(p)
    shutil.copytree(TMP / "data", new)
    if DATA.exists():
        DATA.rename(old)
    new.rename(DATA)
    if old.exists():
        shutil.rmtree(old)
    log(f"✓ /data/ aggiornato")
    return 0


if __name__ == "__main__":
    sys.exit(main())
