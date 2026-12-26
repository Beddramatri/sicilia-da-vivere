"""Genera site/icons/icon-192.png e icon-512.png (stesso disegno di icon.svg). Solo stdlib.
Uso: python execution/tools/make_icons.py
"""
import math
import struct
import zlib
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / "site" / "icons"
# palette v2 (Figma): cielo, sole, mare blu, schiuma bianca — nomi delle variabili invariati
TERRA, LEMON, SEA, CREAM = (0x0A, 0xA9, 0xFF), (0xF7, 0xC6, 0x31), (0x01, 0x5E, 0xA1), (0xFF, 0xFF, 0xFF)


def wave(x: float, base: float) -> float:
    # onda morbida come nel path SVG (coordinate 0..64)
    return base + 2.2 * math.sin(x / 64 * 2 * math.pi * 1.25 + 0.6)


def pixel(x: float, y: float):
    # Icona "maskable": sfondo pieno (niente angoli trasparenti), contenuto nella safe zone.
    if y >= wave(x, 40):
        if abs(y - wave(x, 47)) < 1.3:
            return CREAM
        return SEA
    if (x - 32) ** 2 + (y - 27) ** 2 <= 13 ** 2:
        return LEMON
    return TERRA


def png(size: int) -> bytes:
    ss = 3  # supersampling per bordi morbidi
    rows = bytearray()
    for py in range(size):
        rows.append(0)
        for px in range(size):
            acc = [0, 0, 0]
            for sy in range(ss):
                for sx in range(ss):
                    c = pixel((px + (sx + .5) / ss) * 64 / size, (py + (sy + .5) / ss) * 64 / size)
                    acc[0] += c[0]; acc[1] += c[1]; acc[2] += c[2]
            rows += bytes(v // (ss * ss) for v in acc)

    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(bytes(rows), 9)) + chunk(b"IEND", b""))


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for s in (192, 512):
        (OUT / f"icon-{s}.png").write_bytes(png(s))
        print(f"icon-{s}.png")
