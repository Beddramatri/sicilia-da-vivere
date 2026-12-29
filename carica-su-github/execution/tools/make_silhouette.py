"""SOP 04 — Sagoma della Sicilia per la home: confine OSM della Regione -> site/sicily.json.

Uso: python execution/tools/make_silhouette.py
Dati © OpenStreetMap contributors (ODbL). Si esegue a mano (il confine non cambia).
"""
import json
import math
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
URL = "https://polygons.openstreetmap.fr/get_geojson.py?id=39152&params=0.004000-0.001000-0.001000"
BBOX = (12.0, 36.6, 15.75, 38.85)  # isola principale + Egadi, Eolie, Ustica
TOL = 0.006   # gradi, tolleranza Douglas-Peucker
MIN_RING = 6  # punti minimi di un anello dopo la semplificazione
W = 1000      # larghezza del viewBox


def dp(pts, tol):
    """Douglas-Peucker iterativo."""
    if len(pts) < 3:
        return pts
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        ax, ay = pts[a]; bx, by = pts[b]
        dx, dy = bx - ax, by - ay
        n = math.hypot(dx, dy)
        best, idx = 0.0, -1
        for i in range(a + 1, b):
            px, py = pts[i]
            # anello chiuso (a == b): distanza dal punto, non dalla retta
            d = abs(dy * px - dx * py + bx * ay - by * ax) / n if n else math.hypot(px - ax, py - ay)
            if d > best:
                best, idx = d, i
        if best > tol and idx > 0:
            keep[idx] = True
            stack += [(a, idx), (idx, b)]
    return [p for p, k in zip(pts, keep) if k]


def main() -> int:
    req = urllib.request.Request(URL, headers={"User-Agent": "sicilia-da-vivere/1.0 (open data app)"})
    geo = json.load(urllib.request.urlopen(req, timeout=120))
    x0, y0, x1, y1 = BBOX
    k = math.cos(math.radians((y0 + y1) / 2))
    sx = W / ((x1 - x0) * k)
    h = round((y1 - y0) * sx)
    parts = []
    for poly in geo["coordinates"]:
        outer = poly[0]
        if not all(x0 <= x <= x1 and y0 <= y <= y1 for x, y in outer):
            continue
        ring = dp(outer, TOL)
        if len(ring) < MIN_RING:
            continue
        pts = [(round((x - x0) * k * sx, 1), round((y1 - y) * sx, 1)) for x, y in ring]
        parts.append("M" + "L".join(f"{a},{b}" for a, b in pts) + "Z")
    if not parts:
        print("SILHOUETTE FAIL: nessun poligono")
        return 1
    out = {"bbox": list(BBOX), "k": round(k, 6), "w": W, "h": h, "d": "".join(parts),
           "attribution": "© OpenStreetMap contributors (ODbL)"}
    dest = ROOT / "site" / "sicily.json"
    dest.write_text(json.dumps(out, separators=(",", ":")), encoding="utf-8")
    print(f"SILHOUETTE OK — {len(parts)} anelli, {dest.stat().st_size // 1024} KB, viewBox 0 0 {W} {h}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
