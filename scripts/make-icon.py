#!/usr/bin/env python3
"""Generate LilGree Agent's original geometric icon. Pure stdlib (runs in CI on win/mac)."""
import math, os, struct, zlib

S = 1024
K = S / 512  # scale factor vs original 512 design
top, mid, bot = (10, 132, 255), (94, 92, 230), (191, 90, 242)
rows = []
cx = cy = S / 2
for y in range(S):
    row = bytearray(b"\x00")
    t = y / S
    if t < 0.55:
        base = tuple(int(top[i] + (mid[i] - top[i]) * t / 0.55) for i in range(3))
    else:
        base = tuple(int(mid[i] + (bot[i] - mid[i]) * (t - 0.55) / 0.45) for i in range(3))
    for x in range(S):
        # rounded-square alpha
        r, m = 110*K, 20*K
        dx = max(m + r - x, x - (S - m - r), 0)
        dy = max(m + r - y, y - (S - m - r), 0)
        a = 0 if (x < m or x >= S - m or y < m or y >= S - m or dx * dx + dy * dy > r * r) else 255
        col = base
        d = math.hypot(x - cx, y - cy)
        if abs(d - 165*K) < 7*K or abs(d - 128*K) < 5*K:      # orbit rings
            col = (255, 255, 255)
        for ang in (25, 145, 265):                     # satellite dots
            sx, sy = cx + 165*K * math.cos(math.radians(ang)), cy + 165*K * math.sin(math.radians(ang))
            if math.hypot(x - sx, y - sy) < 20*K:
                col = (255, 255, 255)
        if d < 62*K and not (x > cx + 18*K and abs(y - cy) < 14*K and x < cx + 70*K):  # core disc w/ G notch
            col = (255, 255, 255)
        if d < 40*K:
            col = base
        if cx < x < cx + 66*K and abs(y - cy) < 13*K and d >= 40*K:  # G bar
            col = (255, 255, 255)
        row += bytes((*col, a))
    rows.append(bytes(row))

def chunk(tag, data):
    c = struct.pack(">I", len(data)) + tag + data
    return c + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

png = (b"\x89PNG\r\n\x1a\n"
       + chunk(b"IHDR", struct.pack(">IIBBBBB", S, S, 8, 6, 0, 0, 0))
       + chunk(b"IDAT", zlib.compress(b"".join(rows), 9))
       + chunk(b"IEND", b""))
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "build", "icon.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
with open(out, "wb") as f:
    f.write(png)
print("wrote", out, len(png), "bytes")
