"""SOP 05 — Assembla il sito pubblicabile: site/ + data/ -> .tmp/_site/ (deterministico, solo stdlib).

Uso:  python execution/tools/assemble_site.py [cartella_destinazione]
Exit 1 se manca un file obbligatorio.
"""
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
REQUIRED = ["index.html", "app.js", "hours.js", "planner.js", "annuzza.js", "annuzza-ui.js", "sicily.json", "styles.css", "sw.js", "manifest.webmanifest",
            "fonts/rakkas.woff", "fonts/figtree.woff", "fonts/OFL-Rakkas.txt", "fonts/OFL-Figtree.txt",
            "brand/shapes.json", "brand/mascotte.svg", "icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png",
            "vendor/maplibre-gl-4.7.1.js", "vendor/maplibre-gl-4.7.1.css", "vendor/maplibre-LICENSE.txt",
            "i18n/it.json", "i18n/en.json", "data/meta.json", "data/comuni.json"]


def assemble(dest: Path) -> list[str]:
    if dest.exists():
        shutil.rmtree(dest)
    shutil.copytree(ROOT / "site", dest, ignore=shutil.ignore_patterns("community*"))  # SOP 07: prova solo locale
    shutil.copytree(ROOT / "data", dest / "data")
    (dest / ".nojekyll").write_text("")  # Pages: servire i file così come sono
    missing = [f for f in REQUIRED if not (dest / f).is_file()]
    if not any((dest / "data" / "places").glob("*.json")):
        missing.append("data/places/*.json")
    missing += [f"DA NON PUBBLICARE: {p.name}" for p in dest.rglob("community*")]
    return missing


def main() -> int:
    dest = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else ROOT / ".tmp" / "_site"
    missing = assemble(dest)
    if missing:
        print("ASSEMBLE FAIL — problemi:", ", ".join(missing))
        return 1
    n = sum(1 for _ in dest.rglob("*") if _.is_file())
    print(f"ASSEMBLE OK — {n} file in {dest}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
