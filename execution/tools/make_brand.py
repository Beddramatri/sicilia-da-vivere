"""SOP 04 (v3, D28) — Prepara la grafica Beddra Matri per l'app dai file originali del brand (solo lettura, solo stdlib).

Uso:  python execution/tools/make_brand.py "<cartella Rebranding>"
Scrive: site/brand/shapes.json (maioliche e logo), site/brand/mascotte.svg, site/fonts/{rakkas,figtree}.woff + licenze.
Le icone si generano poi con make_icons.py. Si rilancia solo se cambiano i file del brand.
"""
import json
import re
import struct
import sys
import zipfile
import zlib
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from vector_pdf import pages, path_d, shapes  # noqa: E402

SITE = Path(__file__).resolve().parents[2] / "site"
# griglia della prima metà di pagina 2 del PDF: rosso (a) + arancio (b) + crema (c)
XS, YS, SIDE = (96, 397, 698, 998), (1335, 1034, 734, 433, 131), 300
NAMES = ["carretto", "chiesa", "agrume", "punti", "petali", "stella", "sole", "cerchi", "ficudinnia", "fiore",
         "ombrellone", "luna", "sarde", "etna", "quadrifoglio", "ruota", "trinacria", "rosa", "onde", "foglia"]
ROLE = {"#FFF6E3": "c", "#F8A81B": "b"}  # il resto è il colore principale "a"


def tiles(pdf: Path) -> dict:
    # la pagina con il gruppo rosso è quella dove il rosso è più usato
    page = max((shapes(p) for p in pages(pdf)), key=lambda s: sum(x["fill"] == "#990100" for x in s))
    res = {}
    for i, name in enumerate(NAMES):
        x0, y0 = XS[i % 4], YS[i // 4]
        own = [x for x in page if x0 - 4 < (x["bbox"][0] + x["bbox"][2]) / 2 < x0 + SIDE + 4
               and y0 - 4 < (x["bbox"][1] + x["bbox"][3]) / 2 < y0 + SIDE + 4]
        bg = next((x for x in own if x["bbox"][2] - x["bbox"][0] > SIDE - 1.5 and x["bbox"][3] - x["bbox"][1] > SIDE - 1.5), None)
        ox, oy = (bg["bbox"][0], bg["bbox"][3]) if bg else (x0, y0 + SIDE)
        res[name] = [[ROLE.get(x["fill"], "a"), path_d(x["segs"], ox, oy, 100 / SIDE)] for x in own]
    # nel file del brand il monte è fatto di due triangoli accostati e a schermo si vedeva la giuntura (D30)
    left, right = (next(i for i, (r, d) in enumerate(res["etna"]) if r == "a" and i >= n) for n in (1, 2))
    x0, x1, top = "M0,99.78L49.89,0", "L99.78,99.78Z", res["etna"]
    if not (top[left][1].startswith(x0) and top[right][1].endswith(x1)):
        sys.exit("MAKE_BRAND FAIL — la maiolica dell'Etna è cambiata, controllare i due triangoli")
    top[left][1] = x0 + x1
    del top[right]
    return res


def logo(ai: Path) -> dict:
    """Il logo è il gruppo bianco in basso nei manifesti "Detti", con occhi e bocca nel colore di fondo."""
    s = shapes(pages(ai)[0])
    last = [x for x in s if x["bbox"][0] > 465 and x["bbox"][2] < 615 and 950 < x["bbox"][1] and x["bbox"][3] < 1115]
    x0, y1 = min(x["bbox"][0] for x in last), max(x["bbox"][3] for x in last)
    w, h = max(x["bbox"][2] for x in last) - x0, y1 - min(x["bbox"][1] for x in last)
    k = 100 / max(w, h)
    mark = [i for i, x in enumerate(last) if x["bbox"][0] > 493 and x["bbox"][2] < 592 and 975 < x["bbox"][1] and x["bbox"][3] < 1080]
    mb = [last[i]["bbox"] for i in mark]
    mx, my = min(b[0] for b in mb), max(b[3] for b in mb)
    box = [(mx - x0) * k, (y1 - my) * k, (max(b[2] for b in mb) - mx) * k, (my - min(b[1] for b in mb)) * k]
    return {"w": round(w * k, 1), "h": round(h * k, 1), "mark": mark, "box": [round(v, 1) for v in box],  # solo trinacria, senza scritta
            "p": [["c" if x["fill"] == "#FFFFFF" else "a", path_d(x["segs"], x0, y1, k)] for x in last]}


def woff(ttf: bytes) -> bytes:
    """TTF -> WOFF 1.0 (tabelle compresse con zlib): stesso carattere, file più leggero."""
    flavor, n = struct.unpack(">4sH", ttf[:6])
    entries, body, sfnt, off = [], b"", 12 + 16 * n, 44 + 20 * n
    for i in range(n):
        tag, csum, o, length = struct.unpack(">4sLLL", ttf[12 + 16 * i:28 + 16 * i])
        raw = ttf[o:o + length]
        z = zlib.compress(raw, 9)
        data = z if len(z) < length else raw
        entries.append(struct.pack(">4sLLLL", tag, off + len(body), len(data), length, csum))
        body += data + b"\0" * (-len(data) % 4)
        sfnt += length + (-length % 4)
    head = struct.pack(">4s4sLHHLHHLLLLL", b"wOFF", flavor, off + len(body), n, 0, sfnt, 1, 0, 0, 0, 0, 0, 0)
    return head + b"".join(entries) + body


def mascot(src: Path) -> str:
    s = src.read_text("utf-8")
    s = re.sub(r"<image.*?</image>|<!--.*?-->", "", s, flags=re.S)  # immagine collegata, non serve
    s = re.sub(r'<rect x="-51"[^>]*/>', "", s)  # fondo verde acqua
    return re.sub(r">\s+<", "><", s)


def main(src: Path) -> None:
    (SITE / "brand").mkdir(exist_ok=True)
    vec = src / "Beddra_Matri_vettoriali"
    data = {"tiles": tiles(vec / "Beddra_Matri_tutte_le_maioliche.pdf"),
            "logo": logo(src / "Beddra_Matri_Detti_Def/File Adobe/Beddra_Matri_Detti_Blu_def.ai")}
    empty = [k for k, v in data["tiles"].items() if len(v) < 2]
    if empty or len(data["logo"]["p"]) < 8:
        sys.exit(f"MAKE_BRAND FAIL — disegni non trovati: {empty or 'logo'}")
    (SITE / "brand/shapes.json").write_text(json.dumps(data, separators=(",", ":")), "utf-8")
    (SITE / "brand/mascotte.svg").write_text(mascot(vec / "Maioliche_semplici/Mascotte/mascotte.svg"), "utf-8")
    with zipfile.ZipFile(src / "Font/Beddra_Matri_font.zip") as z:
        for name, out in (("Rakkas-Regular.ttf", "rakkas.woff"), ("Figtree-Variable.ttf", "figtree.woff")):
            (SITE / "fonts" / out).write_bytes(woff(z.read(f"Beddra_Matri_font/{name}")))
        for f in ("Rakkas", "Figtree"):
            (SITE / f"fonts/OFL-{f}.txt").write_bytes(z.read(f"Beddra_Matri_font/{f}_OFL.txt"))
    for p in [*(SITE / "brand").iterdir(), *(SITE / "fonts").iterdir()]:
        print(f"{p.stat().st_size:>8} {p.relative_to(SITE)}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(Path(sys.argv[1]))
