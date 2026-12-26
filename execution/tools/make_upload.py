"""SOP 05 — Prepara la cartella da trascinare su GitHub dal browser (senza Git).

Uso: python execution/tools/make_upload.py   ->  carica-su-github/
Solo i file elencati in INCLUDE; si ferma se trova una chiave di .env o troppi file.
"""
from __future__ import annotations

import re
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "carica-su-github"
INCLUDE = [".github", "architecture", "execution", "site", ".gitignore", ".env.example"]
SKIP = re.compile(r"(^|/)(__pycache__/|\.env$|[^/]*community[^/]*$)")  # la Community è solo una prova locale (SOP 07)
MAX_FILES, MAX_MB = 100, 25  # limiti del caricamento dal browser


def secrets() -> list[bytes]:
    f = ROOT / ".env"
    if not f.exists():
        return []
    vals = re.findall(r"^\s*[A-Z_][A-Z0-9_]*\s*=\s*(\S+)", f.read_text(encoding="utf-8"), re.M)
    return [v.strip("\"'").encode() for v in vals if len(v.strip("\"'")) >= 8]


def main() -> int:
    files = []
    for name in INCLUDE:
        p = ROOT / name
        files += [x for x in sorted(p.rglob("*")) if x.is_file()] if p.is_dir() else [p]
    files = [f for f in files if not SKIP.search(f.relative_to(ROOT).as_posix())]
    keys = secrets()
    for f in files:
        blob = f.read_bytes()
        if any(k in blob for k in keys):
            print(f"ERRORE: {f.relative_to(ROOT)} contiene una chiave di .env. Cartella NON creata.")
            return 1
        if len(blob) > MAX_MB * 1024 * 1024:
            print(f"ERRORE: {f.relative_to(ROOT)} supera {MAX_MB} MB.")
            return 1
    if len(files) > MAX_FILES:
        print(f"ERRORE: {len(files)} file, il browser ne accetta {MAX_FILES} per volta.")
        return 1
    if OUT.exists():
        shutil.rmtree(OUT)
    for f in files:
        dst = OUT / f.relative_to(ROOT)
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(f, dst)
    print(f"UPLOAD OK — {len(files)} file in {OUT}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
