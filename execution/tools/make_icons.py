"""Genera site/icons/{icon.svg, icon-192.png, icon-512.png} dal logo Beddra Matri (site/brand/shapes.json). Solo stdlib.
Uso: python execution/tools/make_icons.py   (dopo make_brand.py)
Icona "maskable": fondo pieno e trinacria dentro la zona sicura (cerchio dell'80%).
"""
import json
import re
import struct
import zlib
from pathlib import Path

SITE = Path(__file__).resolve().parents[2] / "site"
OUT = SITE / "icons"
BLUE, WHITE = (0x00, 0x80, 0xC7), (0xFF, 0xFF, 0xFF)
FILL = .62  # lato del disegno rispetto all'icona


def polygons(d: str) -> list[list[tuple[float, float]]]:
    """Tracciato SVG (M, L, C, Z assoluti) -> poligoni."""
    polys, cur = [], []
    for cmd, args in re.findall(r"([MLCZ])([^MLCZ]*)", d):
        n = [float(v) for v in re.findall(r"-?\d*\.?\d+", args)]
        if cmd == "M":
            cur = [(n[0], n[1])]
            polys.append(cur)
        elif cmd == "L":
            cur.append((n[0], n[1]))
        elif cmd == "C":
            (x0, y0), (x1, y1, x2, y2, x3, y3) = cur[-1], n
            for i in range(1, 13):
                t = i / 12
                u = 1 - t
                cur.append((u**3 * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t**3 * x3,
                            u**3 * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t**3 * y3))
    return polys


def paint(rows: list[list[list[float]]], polys, color, size: int, ss: int = 4) -> None:
    """Riempimento nonzero con copertura esatta in orizzontale e `ss` righe per pixel in verticale."""
    edges = [(a, b) for p in polys for a, b in zip(p, p[1:] + p[:1]) if a[1] != b[1]]
    for sy in range(size * ss):
        y = (sy + .5) / ss
        hits = sorted((a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1]), 1 if b[1] > a[1] else -1)
                      for a, b in edges if min(a[1], b[1]) <= y < max(a[1], b[1]))
        wind, row = 0, rows[sy // ss]
        for (x, w), nxt in zip(hits, hits[1:]):
            wind += w
            if not wind:
                continue
            x0, x1 = max(0, x), min(size, nxt[0])
            for px in range(int(x0), min(size, int(x1) + 1)):
                cov = max(0, min(x1, px + 1) - max(x0, px)) / ss
                if cov:
                    row[px][3 if color is WHITE else 4] += cov


def png(size: int, shapes, tf) -> bytes:
    rows = [[[0, 0, 0, 0.0, 0.0] for _ in range(size)] for _ in range(size)]
    for role, d in shapes:
        paint(rows, [[tf(p, size) for p in poly] for poly in polygons(d)], WHITE if role == "c" else BLUE, size)
    raw = bytearray()
    for row in rows:
        raw.append(0)
        for px in row:
            a = max(0, min(1, px[3]) - min(1, px[4]))  # bianco meno occhi e bocca (colore di fondo)
            raw += bytes(round(BLUE[i] + (WHITE[i] - BLUE[i]) * a) for i in range(3))

    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(bytes(raw), 9)) + chunk(b"IEND", b""))


def main() -> None:
    logo = json.loads((SITE / "brand/shapes.json").read_text("utf-8"))["logo"]
    marks = [logo["p"][i] for i in logo["mark"]]
    x, y, w, h = logo["box"]
    k = FILL / max(w, h)
    ox, oy = (1 - w * k) / 2 - x * k, (1 - h * k) / 2 - y * k
    OUT.mkdir(parents=True, exist_ok=True)
    body = "".join(f'<path fill="{"#fff" if r == "c" else "#0080C7"}" d="{d}"/>' for r, d in marks)
    (OUT / "icon.svg").write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#0080C7"/>'
                                  f'<g transform="translate({ox * 64:.3f} {oy * 64:.3f}) scale({k * 64:.4f})">{body}</g></svg>', "utf-8")
    for s in (192, 512):
        (OUT / f"icon-{s}.png").write_bytes(png(s, marks, lambda p, n: ((p[0] * k + ox) * n, (p[1] * k + oy) * n)))
        print(f"icon-{s}.png")


if __name__ == "__main__":
    main()
