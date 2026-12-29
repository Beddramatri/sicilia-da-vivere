"""Legge i tracciati vettoriali di un PDF / .ai compatibile PDF (solo stdlib). Usato da make_brand.py (SOP 04).

Supporta solo ciò che serve ai file del brand: tracciati pieni, colori RGB, trasformazioni, ritagli. Testi e tratti ignorati.
"""
from __future__ import annotations

import re
import zlib
from pathlib import Path


def _objects(path: Path) -> dict[int, tuple[bytes, bytes | None]]:
    raw, objs = path.read_bytes(), {}
    for m in re.finditer(rb"(\d+) 0 obj(.*?)endobj", raw, re.S):
        s = re.search(rb"stream\r?\n(.*?)\r?\n?endstream", m[2], re.S)
        head, data = (m[2][:s.start()], s[1]) if s else (m[2], None)
        if data is not None and b"FlateDecode" in head:
            try:
                data = zlib.decompressobj().decompress(data)
            except zlib.error:
                data = None
        objs[int(m[1])] = (head, data)
    return objs


def pages(path: Path) -> list[str]:
    objs = _objects(path)
    out = []
    for _, (head, _) in sorted(objs.items()):
        if not re.search(rb"/Type\s*/Page\b", head):
            continue
        c = re.search(rb"/Contents\s*(\[[^\]]*\]|\d+ 0 R)", head)
        out.append("\n".join((objs[int(n)][1] or b"").decode("latin1") for n in re.findall(rb"(\d+) 0 R", c[1])))
    return out


def _mul(a, b):
    return (a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3],
            a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5])


def shapes(content: str) -> list[dict]:
    """[{fill, segs, rule, clips, bbox}] in coordinate di pagina (y verso l'alto)."""
    content = re.sub(r"\((?:\\.|[^()\\])*\)|<[0-9A-Fa-f\s]*>|\[[^\]]*\]", " ", content)
    ctm, fill, clips, stack = (1, 0, 0, 1, 0, 0), "#000000", (), []
    segs, cur, nums, pend, out = [], (0, 0), [], None, []

    def pt(x, y):
        return (ctm[0] * x + ctm[2] * y + ctm[4], ctm[1] * x + ctm[3] * y + ctm[5])

    for tok in content.split():
        try:
            nums.append(float(tok))
            continue
        except ValueError:
            pass
        n, nums = nums, []
        if tok == "q":
            stack.append((ctm, fill, clips))
        elif tok == "Q" and stack:
            ctm, fill, clips = stack.pop()
        elif tok == "cm":
            ctm = _mul(n[-6:], ctm)
        elif tok in ("rg", "scn", "sc") and len(n) >= 3:
            fill = "#" + "".join(f"{round(v * 255):02X}" for v in n[-3:])
        elif tok == "g":
            fill = "#" + f"{round(n[-1] * 255):02X}" * 3
        elif tok == "m":
            cur = tuple(n[-2:]); segs.append(("M", pt(*cur)))
        elif tok == "l":
            cur = tuple(n[-2:]); segs.append(("L", pt(*cur)))
        elif tok == "c":
            segs.append(("C", pt(*n[0:2]), pt(*n[2:4]), pt(*n[4:6]))); cur = tuple(n[4:6])
        elif tok == "v":
            segs.append(("C", pt(*cur), pt(*n[0:2]), pt(*n[2:4]))); cur = tuple(n[2:4])
        elif tok == "y":
            segs.append(("C", pt(*n[0:2]), pt(*n[2:4]), pt(*n[2:4]))); cur = tuple(n[2:4])
        elif tok == "h":
            segs.append(("Z",))
        elif tok == "re":
            x, y, w, h = n[-4:]
            segs += [("M", pt(x, y)), ("L", pt(x + w, y)), ("L", pt(x + w, y + h)), ("L", pt(x, y + h)), ("Z",)]
        elif tok in ("W", "W*"):
            pend = "evenodd" if tok == "W*" else "nonzero"
        elif tok in ("f", "f*", "F", "n", "S", "s", "B", "b"):
            if tok in ("f", "f*", "F", "B", "b") and segs:
                xs = [p[0] for s in segs for p in s[1:]]
                ys = [p[1] for s in segs for p in s[1:]]
                out.append({"fill": fill, "segs": segs, "rule": "evenodd" if tok == "f*" else "nonzero", "clips": clips,
                            "bbox": (min(xs), min(ys), max(xs), max(ys))})
            if pend and segs:
                clips = clips + (tuple(segs),)
            segs, pend = [], None
    return out


def path_d(segs, x0: float, y1: float, k: float = 1) -> str:
    """Tracciato SVG: origine in alto a sinistra in (x0, y1), y verso il basso."""
    f = lambda v: f"{v:.2f}".rstrip("0").rstrip(".").replace("-0.", "-.") if abs(v) >= .005 else "0"  # noqa: E731
    return "".join(s[0] + " ".join(f"{f((p[0] - x0) * k)},{f((y1 - p[1]) * k)}" for p in s[1:]) for s in segs)
