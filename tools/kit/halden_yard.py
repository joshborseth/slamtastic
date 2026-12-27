"""What stands around Halden: rock faces, tunnel mouths, a post bus, a snowcat, sheds, huts, luggage, the cable car and its ropes, lamps, houses far off.

Each stands on 0 around its own middle unless it says otherwise. blender -b --factory-startup -P tools/kit/halden_yard.py -- [name ...]
"""
import math
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from halden_station import BRASS, DARK, GLOW, GREEN, IRON, STONE, TINT, dial  # noqa: E402
from kit import Kit, V, fbm, lin, main  # noqa: E402
from snow import icicles, quilt  # noqa: E402

DEEP, LARCH, CREAM, RED, PINE, POST, STEEL = 0x7a4c2c, 0xc79a72, 0xefe6d0, 0xb0301f, 0x2f6a4c, 0xe8ab14, 0x8a9094


def rock(seed, long=17.0, high=10.5):
    """A rock face that looks toward +z, its middle at x 0: ledges, clefts, and a brow of snow on top."""
    k = Kit(seed)
    k.light = True
    a, b, c = fbm(seed), fbm(seed + 1), fbm(seed + 2)
    nx, ny = round(long / 0.42), 30

    def spot(i, j):
        x, y = -long / 2 + long * i / nx, high * j / ny
        # Steps of about two metres with a ledge on top, and long clefts.
        t = (y + 1.5 * a(x * 0.42, y * 0.25) + 0.25 * x) / 2.6
        step = (1 - t % 1) ** 2.4 * 0.5 * (0.6 + 0.6 * abs(c(x * 0.3, math.floor(t) * 3.1))) + y * 0.07
        z = 1.0 - step * 1.5 - 1.1 * abs(b(x * 0.5, y * 0.12)) ** 0.7 - 0.28 * c(x * 1.5, y * 1.3) - max(0, y - high * 0.75) * 0.3
        end = min(1, (long / 2 - abs(x)) / 0.8 + 0.4)
        return (x + 0.16 * c(y, x), y - 0.1 if j == 0 else y + 0.14 * b(x * 1.3, y * 1.2), z * end if z < 0 else min(0.85, z))
    rows = [[spot(i, j) for i in range(nx + 1)] for j in range(ny + 1)]
    # What lies flat enough carries snow.
    w, pts = nx + 1, [V(*p) for r in rows for p in r]
    faces = {'cliff': [], 'snow': []}
    for j in range(ny):
        for i in range(nx):
            p, q, r, o = j * w + i, j * w + i + 1, (j + 1) * w + i + 1, (j + 1) * w + i
            for t in ((p, q, r), (p, r, o)) if (i + j) % 2 else ((p, q, o), (q, r, o)):
                n = (pts[t[1]] - pts[t[0]]).cross(pts[t[2]] - pts[t[0]]).normalized()
                faces['snow' if n.y > 0.45 + 0.12 * a(i * 0.9, j * 0.7) else 'cliff'].append(t)
    # The rock knows how near a ledge is: snow blows over its edge there (`LEDGED` in client/gfx/materials.ts), so no edge of a triangle shows.
    white = {i for t in faces['snow'] for i in t}
    for mat, f in faces.items():
        k.mesh(mat, [tuple(p) for p in pts], f, 0xaab2bb if mat == 'cliff' else 0xffffff, smooth=mat == 'snow', wholes=[float(i in white) for i in range(len(pts))])
    top = rows[-1]
    k.loft('snow', [[(x, y - 0.35, z + 0.2) for x, y, z in top], [(x, y + 0.12, z + 0.3) for x, y, z in top], [(x, y + 0.42, z + 0.05) for x, y, z in top], [(x, y + 0.62, z - 1.0) for x, y, z in top], [(x, y + 0.8, z - 3.4) for x, y, z in top]])
    # Snow that slid to its foot.
    d = fbm(seed + 5)
    foot = [[(x, y, z) for x in np.linspace(-long / 2, long / 2, 26) for y, z in [((0.02 if m == 0 else (0.3 + 0.24 * d(x * 0.6, 1)) * (m / 3)), (1.05 + 0.45 * d(x * 0.5, 7)) * (1 - m / 3) - 0.18 * (m == 3))]] for m in range(4)]
    k.loft('snow', foot)
    for i in range(5):
        x = -long / 2 + 1.5 + k.rnd.random() * (long - 3)
        y = 4 + k.rnd.random() * 5
        icicles(k, (x - 0.7, y, 0.1), (x + 0.7, y, 0.1), 14, 0.4, i + seed, r=0.03)
    return k


def portal():
    """The mouth of a railway tunnel that looks toward +z: an arch 5.2 wide and 5.4 high in a wall of granite, with a black way in behind it."""
    k = Kit(71)
    k.light = True
    r, y0, w, top = 2.6, 2.8, 4.4, 7.4
    n = 13
    p = lambda a, q: (-math.cos(a) * q, y0 + math.sin(a) * q)
    for i in range(n):
        a, b = math.pi * i / n + 0.004, math.pi * (i + 1) / n - 0.004
        rr, o = (3.35, 0.32) if i == n // 2 else (3.15, 0.24)
        q = [(*p(a, r), o), (*p(b, r), o), (*p(b, rr), o), (*p(a, rr), o), (*p(a, r), -0.6), (*p(b, r), -0.6), (*p(b, rr), -0.1), (*p(a, rr), -0.1)]
        k.mesh('ashlar', q, [(0, 1, 2, 3), (6, 7, 3, 2), (4, 5, 1, 0), (7, 4, 0, 3), (5, 6, 2, 1)], STONE)
    # The wall around the arch: strips that go straight up from it, and what is left on both sides.
    for i in range(16):
        A, B = p(math.pi * i / 16, 3.1), p(math.pi * (i + 1) / 16, 3.1)
        k.mesh('granite', [(*A, 0.12), (*B, 0.12), (B[0], top, 0.12), (A[0], top, 0.12)], [(0, 1, 2, 3)], 0xffffff)
    for s in (-1, 1):
        k.box('granite', s * 3.1, y0, -0.1, s * w, top, 0.12, 0xffffff)
    for s in (-1, 1):
        for i in range(6):
            wide = 0.75 if i % 2 else 0.55
            k.box('ashlar', s * r, i * 0.467, -0.6, s * (r + wide), i * 0.467 + 0.455, 0.24, STONE, 0.02)
        k.box('granite', s * (r + 0.5), 0, -0.1, s * w, y0, 0.12, 0xffffff)
        k.box('granite', s * w, 0, -0.4, s * (w + 0.8), 6.4, 0.3, 0xffffff, 0.04)
        k.box('ashlar', s * (w - 0.1), 6.4, -0.4, s * (w + 0.9), 6.62, 0.4, STONE, 0.03)
        quilt(k, min(s * (w - 0.1), s * (w + 0.9)), max(s * (w - 0.1), s * (w + 0.9)), -0.4, 0.4, lambda x, z: 6.62, 0.24, 3 + s, 0.3, 0.04)
    k.box('ashlar', -w, top, -0.4, w, top + 0.3, 0.34, STONE, 0.03)
    quilt(k, -w, w, -0.5, 0.36, lambda x, z: top + 0.3, 0.34, 17, 0.5, 0.05)
    # The slope over it, between the rocks to both sides.
    quilt(k, -6.3, 6.3, -6, -0.3, lambda x, z: top + 0.1 + (-0.3 - z) * 0.72, 0.3, 27, 0.8, 0.0)
    icicles(k, (-w, top, 0.34), (w, top, 0.34), 60, 0.34, 4, r=0.024)
    icicles(k, (-1.2, y0 + 2.2, 0.1), (1.2, y0 + 2.2, 0.1), 26, 0.4, 6, r=0.026)
    k.text('1911', 0.42, 0, 6.72, 0.125, 0, 0x3c4246, 'granite', 1)
    # The winter doors: two leaves of boards that leave the arch open over them, snow blown against their foot.
    for s in (-1, 1):
        for i in range(9):
            x0, x1 = sorted((s * (0.03 + i * 0.285), s * (0.305 + i * 0.285)))
            k.box('planks', x0, 0.1, -0.24, x1, 2.96 + (0.03 if i % 3 else 0), -0.18, (0x8c6a4c, 0x7a5a40, 0x9a7858)[(i * 7 + (s > 0)) % 3], 0.008, turn=1)
        for y in (0.55, 2.45):
            k.box('planks', *sorted((s * 0.03, s * 2.58))[:1], y - 0.1, -0.18, sorted((s * 0.03, s * 2.58))[1], y + 0.1, -0.12, 0x6a4c36, 0.01)
            k.box('worn', *sorted((s * 1.5, s * 2.6))[:1], y - 0.05, -0.12, sorted((s * 1.5, s * 2.6))[1], y + 0.05, -0.1, IRON, 0.004)
        k.beam('planks', (s * 0.2, 0.65, -0.15), (s * 2.4, 2.35, -0.15), 0.05, 0.2, 0x6a4c36, up=(0, 0, 1))
        k.tube('metal', [(s * 0.14, 1.36, -0.12), (s * 0.14, 1.36, -0.04), (s * 0.14, 1.68, -0.04), (s * 0.14, 1.68, -0.12)], 0.016, IRON, 6)
    k.box('worn', -0.7, 1.12, -0.14, 0.7, 1.24, -0.05, IRON, 0.01)
    quilt(k, -r, r, -0.24, 1.5, lambda x, z: 0.5 * max(0, 1 - (z + 0.24) / 1.5) ** 1.6 - 0.1, 0.13, 23, 0.5, 0.0)
    # Behind it: the vault, black with soot, a niche, one lamp far in.
    ring = [(-r, 0.0), *[p(math.pi * i / 12, r) for i in range(13)], (r, 0.0)]
    k.loft('concrete', [[(x, y, z) for x, y in ring] for z in (-0.5, -4, -8, -13)], 0x4a4a4a, flip=True)
    k.mesh('plain', [(x, y, -13) for x, y in ring], [tuple(range(len(ring)))[::-1]], 0x030405)
    k.box('snow', -r, -0.1, -6, r, 0.06, 0.2, 0xffffff, skip='lrbk')
    k.box('concrete', -r, -0.1, -13, r, 0.05, -6, 0x2a2a2a, skip='lrbf')
    k.box('lamp', -2.5, 3.0, -7.3, -2.36, 3.3, -7.0, 0xffb060)
    k.box('worn', -2.6, 2.95, -7.4, -2.45, 3.4, -6.9, IRON)
    return k


def bus():
    """A post bus of the fifties, snowed in: 2.6 wide, 7 long, its nose toward +z."""
    k = Kit(72)
    k.light, k.whole = True, 0.8
    side = [(-3.45, 0.55), (-3.5, 1.4), (-3.45, 2.2), (-3.3, 2.7), (2.6, 2.75), (2.95, 2.55), (3.2, 1.75), (3.45, 1.55), (3.5, 1.0), (3.45, 0.55)]
    W = 1.24
    for s in (-1, 1):
        q = [(s * W, y, z) for z, y in side]
        k.mesh('worn', q, [tuple(range(len(q))) if s > 0 else tuple(range(len(q)))[::-1]], POST, 0.8)
    k.loft('worn', [[(-W, y, z) for z, y in side], [(W, y, z) for z, y in side]], POST, smooth=False)
    roof = [(-1.26, 2.62), (-1.1, 2.84), (-0.6, 2.95), (0, 2.98), (0.6, 2.95), (1.1, 2.84), (1.26, 2.62)]
    k.loft('worn', [[(x, y + (0 if -3.4 < z < 2.7 else -0.18), z) for x, y in roof] for z in (-3.44, -3.2, 2.6, 2.9)], CREAM, smooth=True, flip=True)
    k.box('worn', -1.26, 0.35, -3.3, 1.26, 0.6, 3.3, IRON, 0.03, 0.5)
    for s in (-1, 1):
        k.box('worn', s * W, 1.36, -3.42, s * (W + 0.012), 1.44, 3.0, DARK)
        for i in range(6):
            z0 = -3.05 + i * 0.93
            if s > 0 and i == 4:
                k.box('worn', W, 0.6, z0, W + 0.012, 2.5, z0 + 0.82, 0xd79a10, 0, 0.7)
            k.box('worn', s * W, 1.62, z0, s * (W + 0.015), 2.42, z0 + 0.82, DARK, 0.0)
            k.box('glass', s * (W + 0.015), 1.68, z0 + 0.05, s * (W + 0.02), 2.36, z0 + 0.77, 0x9fb4bc)
        for z in (-2.2, 2.1):
            with k.at(s * (W - 0.12), 0.46, z, 0, 0, math.pi / 2):
                k.lathe('worn', [(0.3, -0.13), (0.47, -0.13), (0.47, -0.13), (0.47, 0.13), (0.47, 0.13), (0.3, 0.13)], 0x1c1d1e, 18, 0.6)
                # The hub in its own colour, or the wheel looks like a hole.
                k.lathe('worn', [(0.3, 0.13), (0.1, 0.16), (0, 0.16)] if s < 0 else [(0, -0.16), (0.1, -0.16), (0.3, -0.13)], 0xb8a682, 18, 0.6)
            k.tube('worn', [(s * (W + 0.02), 0.46 + math.sin(a) * 0.56, z + math.cos(a) * 0.56) for a in (math.pi * i / 10 for i in range(11))], 0.045, POST, 6)
        with k.at(s * 0.86, 1.16, 3.46):
            with k.at(pitch=math.pi / 2):
                k.lathe('metal', [(0.17, -0.02), (0.18, 0.06), (0.15, 0.08)], STEEL, 16)
                k.lathe('lamp', [(0.15, 0.06), (0, 0.09)], 0x9a8c70, 14)
        # The windscreen in two panes.
        q = [(s * 0.06, 1.84, 3.21), (s * 1.14, 1.84, 3.21), (s * 1.1, 2.5, 2.99), (s * 0.06, 2.5, 2.99)]
        k.mesh('glass', [(x, y, z + 0.012) for x, y, z in q], [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)], 0x9fb4bc)
    for i in range(7):
        k.box('metal', -0.5, 0.86 + i * 0.09, 3.48, 0.5, 0.9 + i * 0.09, 3.53, STEEL)
    k.box('worn', -1.28, 0.5, 3.45, 1.28, 0.68, 3.58, STEEL, 0.03, 0.6)
    k.box('worn', -1.28, 0.5, -3.6, 1.28, 0.68, -3.47, STEEL, 0.03, 0.6)
    k.box('worn', -0.75, 2.5, 2.98, 0.75, 2.76, 3.04, DARK, 0.02)
    k.text('CORVIN PASS', 0.15, 0, 2.63, 3.045, 0, 0xf6f0e0, wide=1.1)
    for s, yaw in ((1, math.pi / 2), (-1, -math.pi / 2)):
        k.text('ALPINE POST', 0.28, s * (W + 0.014), 1.05, -0.44, yaw, DARK, wide=1.2)
    k.box('worn', -0.95, 0.95, -3.53, 0.95, 1.3, -3.49, 0xd79a10, 0.01)
    k.box('glass', -0.9, 1.75, -3.5, 0.9, 2.35, -3.47, 0x9fb4bc)
    quilt(k, -1.12, 1.12, -3.35, 2.75, lambda x, z: 2.72 + 0.22 * (1 - (x / 1.26) ** 2), 0.3, 27, 0.5, 0.08)
    quilt(k, -1.0, 1.0, 3.0, 3.42, lambda x, z: 1.72 - (z - 3.0) * 0.4, 0.1, 28, 0.3, 0.02)
    k.grime(0.7, 0.6)
    return k


def snowcat():
    """A machine that grooms the snow: green cabin on wide tracks, a blade in front (+z). 2.6 wide, 5.8 long, 2.9 high. Not red like the vests: people come out from behind it."""
    k = Kit(73)
    k.light, k.whole = True, 0.72
    for s in (-1, 1):
        x0, x1 = s * 0.52, s * 1.28
        loop = [(-1.9, 0.02), (1.6, 0.02), (2.0, 0.24), (2.08, 0.52), (1.9, 0.82), (1.5, 0.95), (-1.8, 0.95), (-2.15, 0.78), (-2.25, 0.45), (-2.12, 0.16)]
        ring = loop + [loop[0]]
        k.loft('worn', [[(min(x0, x1), y, z) for z, y in ring], [(max(x0, x1), y, z) for z, y in ring]], 0x26282a, 0.4, False, flip=True)
        k.mesh('worn', [(x1, y, z) for z, y in loop], [tuple(range(10)) if s < 0 else tuple(range(10))[::-1]], 0x1a1c1d, 0.4)
        k.mesh('worn', [(x0, y, z) for z, y in loop], [tuple(range(10)) if s > 0 else tuple(range(10))[::-1]], 0x0a1c1d, 0.4)
        for z in (-1.65, -0.85, -0.05, 0.75, 1.5):
            with k.at(x1, 0.42, z, 0, 0, math.pi / 2):
                k.lathe('worn', [(0, -0.05), (0.3, -0.05), (0.3, -0.05), (0.3, 0.05), (0.3, 0.05), (0, 0.05)], 0x24563d if z != 1.5 else STEEL, 14, 0.5)
        for a, b in zip(loop, loop[1:] + loop[:1]):
            n = max(1, round(math.dist(a, b) / 0.22))
            for i in range(n):
                z, y = a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n
                d = math.hypot(z + 0.05, (y - 0.48) * 3) or 1
                k.beam('worn', (min(x0, x1), y + (y - 0.48) / d * 0.06, z + (z * 0.25) / d * 0.06), (max(x0, x1), y + (y - 0.48) / d * 0.06, z + (z * 0.25) / d * 0.06), 0.05, 0.05, STEEL, whole=0.4)
    k.box('worn', -1.2, 0.95, -2.3, 1.2, 1.5, 1.7, PINE, 0.06)
    k.box('worn', -1.15, 1.5, -2.3, 1.15, 1.95, -0.7, PINE, 0.06)
    for i in range(6):
        k.box('worn', -0.9, 1.56 + i * 0.06, -2.33, 0.9, 1.59 + i * 0.06, -2.29, IRON)
    base, high = [(-1.12, -0.7), (1.12, -0.7), (1.12, 1.45), (-1.12, 1.45)], [(-1.0, -0.62), (1.0, -0.62), (1.0, 0.95), (-1.0, 0.95)]
    rows = [[(x, y, z) for x, z in (*q, q[0])] for q, y in ((base, 1.5), (high, 2.7))]
    k.loft('glass', rows, 0x8fa8b2, smooth=False, flip=True)
    for i in range(4):
        k.beam('worn', (base[i][0], 1.5, base[i][1]), (high[i][0], 2.7, high[i][1]), 0.1, 0.1, PINE)
    for s in (-1, 1):
        k.beam('worn', (s * 1.12, 1.5, 0.3), (s * 1.0, 2.7, 0.2), 0.07, 0.07, PINE)
        k.box('metal', s * 1.05, 1.95, 1.3, s * 1.28, 2.3, 1.36, IRON)
    k.box('worn', -1.08, 2.68, -0.75, 1.08, 2.82, 1.1, CREAM, 0.05)
    for x in (-0.8, -0.3, 0.3, 0.8):
        k.box('worn', x - 0.12, 2.72, 1.08, x + 0.12, 2.9, 1.2, IRON, 0.02)
        k.box('lamp', x - 0.09, 2.74, 1.2, x + 0.09, 2.88, 1.21, 0xb8a888)
    k.cyl('worn', -0.95, 1.9, -1.0, 2.85, 0.07, IRON, 10, whole=0.3)
    # The blade.
    prof = [(2.62, 0.04), (2.52, 0.35), (2.5, 0.65), (2.6, 0.95), (2.78, 1.1)]
    k.loft('worn', [[(x, y, z) for z, y in prof] for x in (-1.3, 1.3)], PINE, 0.45, flip=True)
    k.loft('worn', [[(x, y, z - 0.04) for z, y in prof] for x in (-1.3, 1.3)], IRON, 0.4)
    for s in (-1, 1):
        k.beam('worn', (s * 0.45, 0.6, 1.6), (s * 0.45, 0.5, 2.5), 0.14, 0.16, PINE)
        k.tube('metal', [(s * 0.25, 1.2, 1.7), (s * 0.25, 0.8, 2.5)], 0.05, STEEL, 8)
    k.box('worn', -1.25, 0.5, -2.85, 1.25, 0.8, -2.3, IRON, 0.05, 0.4)
    for yaw, s in ((math.pi / 2, 1), (-math.pi / 2, -1)):
        k.text('CORVIN', 0.24, s * 1.205, 1.22, -0.6, yaw, CREAM, wide=1.2)
    quilt(k, -1.05, 1.05, -0.7, 1.05, lambda x, z: 2.82, 0.22, 33, 0.4, 0.05)
    quilt(k, -1.1, 1.1, -2.25, -0.8, lambda x, z: 1.95, 0.24, 34, 0.4, 0.04)
    k.grime(0.6, 0.6)
    return k


def logpile():
    """Trunks between posts: 2.6 wide, 3 high, 7 long, along z."""
    k = Kit(74)
    k.light = True
    y, rows = 0.0, [(0.27, 5), (0.25, 5), (0.26, 5), (0.24, 5), (0.24, 5), (0.22, 5)]
    for j, (r, n) in enumerate(rows):
        for i in range(n):
            x = -1.28 + r + (2.56 - 2 * r) * i / (n - 1)
            z0, z1, rr = -3.44 - k.rnd.random() * 0.08, 3.44 + k.rnd.random() * 0.08, r * (0.98 + k.rnd.random() * 0.06)
            with k.at(x, y + r, 0, 0, math.pi / 2):
                k.lathe('logs', [(rr, z0), (rr * 0.96, z1)], (0x9a7a5c, 0x8a6a4c, 0x7a624c)[k.rnd.randrange(3)], 11, board=2 + (i + 3 * j) % 7)
                for a, s in ((z0, -1), (z1, 1)):
                    q = [(math.cos(t) * rr, a, math.sin(t) * rr) for t in (m / 11 * math.tau for m in range(11))]
                    k.mesh('timber', q, [tuple(range(11)) if s < 0 else tuple(range(11))[::-1]], 0xd8b078)
                    k.mesh('plain', [(c[0] * 0.3, a + s * 0.002, c[2] * 0.3) for c in q], [tuple(range(11)) if s < 0 else tuple(range(11))[::-1]], 0xa87c48)
        y += r * 1.97
    for s in (-1, 1):
        for z in (-2.4, 0, 2.4):
            k.box('timber', s * 1.28, 0, z - 0.07, s * 1.36, 3.05, z + 0.07, DEEP, 0.01)
    quilt(k, -1.28, 1.28, -3.4, 3.4, lambda x, z: y - 0.06, 0.26, 44, 0.6, 0.06)
    return k


def snowshed():
    """A shed for shovels and salt, 2.6 by 5.8, long along z: boards, a door in its side toward +x, a lean roof."""
    k = Kit(75)
    k.light = True
    x, z = 1.28, 2.88
    k.box('timber', -x, 0, -z, x, 2.35, z, 0x7a5a44)
    for i in range(16):
        t = -z + 2 * z * i / 15
        for s in (-1, 1):
            k.box('timber', s * x, 0, t - 0.03, s * (x + 0.03), 2.4, t + 0.03, 0x6a4a36)
    for i in range(8):
        t = -x + 2 * x * i / 7
        for s in (-1, 1):
            k.box('timber', t - 0.03, 0, s * z, t + 0.03, 2.4, s * (z + 0.03), 0x6a4a36)
    k.box('planks', x + 0.02, 0.1, -0.7, x + 0.07, 2.1, 0.7, 0x9a4434, turn=1)
    for y in (0.4, 1.7):
        k.box('worn', x + 0.07, y, -0.7, x + 0.09, y + 0.08, 0.4, IRON)
    high = lambda q: 2.72 + q * 0.13
    k.mesh('corrugated', [(-x - 0.2, high(-x - 0.2), -z - 0.2), (x + 0.2, high(x + 0.2), -z - 0.2), (x + 0.2, high(x + 0.2), z + 0.2), (-x - 0.2, high(-x - 0.2), z + 0.2)], [(3, 2, 1, 0), (0, 1, 2, 3)], 0x7a8a90)
    k.mesh('timber', [(-x, 2.35, z), (x, 2.35, z), (x, high(x), z), (-x, high(-x), z), (-x, 2.35, -z), (x, 2.35, -z), (x, high(x), -z), (-x, high(-x), -z)], [(0, 1, 2, 3), (5, 4, 7, 6), (1, 5, 6, 2), (4, 0, 3, 7)], 0x7a5a44)
    quilt(k, -x - 0.2, x + 0.2, -z - 0.2, z + 0.2, lambda a, b: high(a), 0.3, 53, 0.6, 0.06)
    icicles(k, (-x - 0.22, high(-x - 0.2) - 0.02, -z), (-x - 0.22, high(-x - 0.2) - 0.02, z), 36, 0.2, 3)
    # Two shovels and skis against the wall.
    for a in (1.3, 1.7):
        k.tube('timber', [(x + 0.32, 0.1, a), (x + 0.08, 1.5, a + 0.05)], 0.018, LARCH, 6)
        k.box('worn', x + 0.27, 0.02, a - 0.14, x + 0.31, 0.42, a + 0.14, STEEL, whole=0.4)
    k.text('1', 0.4, x + 0.075, 1.25, 0, math.pi / 2, CREAM, 'peeling', 1)
    return k


def hut(shop):
    """A hut on a platform, 2.6 by 2.3 and 2.7 high, with a hatch toward +z."""
    k = Kit(76 + shop)
    k.light = True
    x, z = 1.28, 1.13
    wood, trim = (0x9a5a38, CREAM) if shop else (0x3a6a58, CREAM)
    k.box('timber', -x, 0, -z, x, 2.5, z, wood, 0.01)
    for a in (-x, x - 0.1):
        for b in (-z - 0.02, z - 0.08):
            k.box('timber', a - 0.02 if a < 0 else a, 0, b, a + 0.12, 2.5, b + 0.1, trim, 0.01)
    # The hatch: a lit window over a counter, with a flap held up.
    k.box('timber', -0.95, 1.05, z, 0.95, 1.13, z + 0.12, DEEP, 0.01)
    k.box('lamp', -0.85, 1.14, z + 0.004, 0.85, 1.9, z + 0.008, TINT, skip='lrtbk')
    for a in (-0.9, 0.86, -0.02):
        k.box('timber', a, 1.1, z, a + 0.04, 1.95, z + 0.05, trim)
    if shop:
        for i, c in enumerate((0xb03a24, 0x2f5a40, 0xd8a83a, 0xb03a24, 0x7a4a2c, 0x2f5a40)):
            k.cyl('plain', -0.7 + i * 0.28, 1.14, z + 0.03, 1.34 + (i % 3) * 0.05, 0.05, c, 8)
    k.box('timber', -1.0, 1.95, z, 1.0, 2.02, z + 0.1, trim)
    k.box('timber', -0.95, 2.08, z, 0.95, 2.4, z + 0.04, 0x26352f if not shop else 0x5a2a1c, 0.01)
    k.text('HOT SOUP' if shop else 'TICKETS', 0.2, 0, 2.24, z + 0.045, 0, 0xf0d8a0, 'plain', 1, wide=1.2)
    for s, yaw in ((1, math.pi / 2), (-1, -math.pi / 2)):
        with k.at(s * x, 0, 0, yaw):
            k.box('lamp', -0.45, 1.2, 0.004, 0.45, 1.95, 0.008, TINT, skip='lrtbk')
            for a in (-0.49, -0.02, 0.45):
                k.box('timber', a, 1.16, 0, a + 0.04, 1.99, 0.04, trim)
            k.box('timber', -0.55, 1.1, 0, 0.55, 1.17, 0.08, trim)
            k.box('timber', -0.55, 1.95, 0, 0.55, 2.02, 0.06, trim)
    # A hipped roof with snow, and a small pipe.
    out = [(-x - 0.3, z + 0.35), (x + 0.3, z + 0.35), (x + 0.3, -z - 0.3), (-x - 0.3, -z - 0.3), (-x - 0.3, z + 0.35)]
    k.loft('timber', [[(a, 2.42, b) for a, b in out], [(a, 2.52, b) for a, b in out], [(a * 0.3, 2.72, b * 0.2) for a, b in out]], DEEP, smooth=False)
    k.mesh('timber', [(a, 2.42, b) for a, b in out[:4]], [(0, 1, 2, 3), (3, 2, 1, 0)], DEEP)
    quilt(k, -x - 0.28, x + 0.28, -z - 0.28, z + 0.33, lambda a, b: 2.54 + 0.17 * max(0, 1 - max(abs(a) / 1.5, abs(b) / 1.4)), 0.2, 60 + shop, 0.45, 0.04)
    icicles(k, (-x - 0.3, 2.44, z + 0.36), (x + 0.3, 2.44, z + 0.36), 26, 0.12, 8 + shop)
    k.cyl('worn', 0.8, 2.6, -0.6, 3.15, 0.07, IRON, 10, whole=0.3)
    k.cyl('worn', 0.8, 3.12, -0.6, 3.2, 0.12, IRON, 10, whole=0.3)
    k.grime(0.5, 0.7)
    return k


def inside(shop):
    """What one sees through the windows of `hut`, a hand's breadth before their glow: what stands about, curtains. Lit by itself, so it looks like a room and not like paint on the glass."""
    k = Kit(176 + shop)
    shade = lambda col, much: tuple(v * much for v in lin(col))
    amber, dark = 0xffb45c, shade(0x3a1c0c, 0.35)
    x, z = 1.28, 1.13

    def flat(pts, d, col, foot=1.0, shadow=0.0):
        """`foot` is how bright it is at its foot against its top. `shadow` is how far it hangs before the wall: what it keeps the lamp from."""
        low, high = min(b for _, b in pts), max(b for _, b in pts)
        if shadow:
            flat([(a + shadow * 0.7, max(1.14, b - shadow)) for a, b in pts], d - 0.0015, shade(amber, 0.075))
        k.mesh('lamp', [(a, b, d) for a, b in pts], [tuple(range(len(pts)))], cols=[tuple(v * (foot + (1 - foot) * (b - low) / (high - low)) for v in col) for _, b in pts])

    def glow(a0, b0, a1, b1, d, at, wide, low, high, n, m):
        """The wall at the back, brightest around its lamp."""
        pts = [(a0 + (a1 - a0) * i / n, b0 + (b1 - b0) * j / m, d) for j in range(m + 1) for i in range(n + 1)]
        k.mesh('lamp', pts, [(q, q + 1, q + n + 2, q + n + 1) for j in range(m) for q in range(j * (n + 1), j * (n + 1) + n)], cols=[shade(amber, low + (high - low) * math.exp(-((p[0] - at[0]) ** 2 + (p[1] - at[1]) ** 2) / wide ** 2)) for p in pts])

    def disc(a, b, r, d, col, n=12, tall=1.0, foot=1.0, shadow=0.0):
        flat([(a + math.cos(i / n * math.tau) * r, b + math.sin(i / n * math.tau) * r * tall) for i in range(n)], d, col, foot, shadow)

    def plate(a0, b0, a1, b1, d, col, foot=1.0, shadow=0.0):
        flat([(a0, b0), (a1, b0), (a1, b1), (a0, b1)], d, col, foot, shadow)

    with k.at(0, 0, z):
        glow(-0.86, 1.14, 0.86, 1.9, 0.012, (-0.3 if shop else 0.3, 1.8), 0.42, 0.08, 0.36, 14, 7)
        if shop:
            # Pans and ladles on a rail, two pots, one of them steams, mugs on hooks. Nobody is in there: players would shoot at a shape like that.
            plate(-0.8, 1.79, -0.06, 1.802, 0.02, dark)
            for i, r in enumerate((0.085, 0.065, 0.05)):
                q, c = -0.692 + i * 0.19, shade((0xb86a3a, 0x5a5c60, 0xb86a3a)[i], 0.2)
                plate(q - 0.007, 1.62, q + 0.007, 1.79, 0.021, dark)
                disc(q, 1.6, r, 0.022, c, 14, foot=0.3, shadow=0.03)
                disc(q, 1.6, r * 0.8, 0.023, tuple(v * 0.45 for v in c), 14, foot=2.2)
            for a in (-0.16, -0.1):
                plate(a, 1.56, a + 0.012, 1.79, 0.021, dark)
                disc(a + 0.006, 1.54, 0.028, 0.022, shade(0xc8ced2, 0.26), 8, foot=0.35, shadow=0.02)
            # Two pots: a lid with a knob, handles, a shine down one side.
            for a0, a1, top, c in ((-0.6, -0.22, 1.3, 0xb03a24), (0.14, 0.56, 1.4, 0x8a9094)):
                plate(a0 - 0.04, top - 0.07, a1 + 0.04, top - 0.045, 0.0215, dark)
                plate(a0, 1.14, a1, top, 0.022, shade(c, 0.2), foot=0.35, shadow=0.03)
                plate(a0 + 0.05, 1.16, a0 + 0.08, top - 0.02, 0.0225, shade(c, 0.42), foot=0.3)
                plate(a0 - 0.02, top - 0.02, a1 + 0.02, top + 0.008, 0.023, shade(c, 0.36), foot=0.5)
                disc((a0 + a1) / 2, top + 0.02, 0.022, 0.023, shade(c, 0.36), 8, foot=0.4)
            # Mugs on their hooks.
            for i in range(4):
                a, c = 0.09 + i * 0.19, shade((0xb03a24, 0xe8dcc0, 0x2f5a40, 0xd8a83a)[i], 0.26)
                disc(a + 0.09, 1.775, 0.028, 0.0235, c, 8, foot=0.4)
                disc(a + 0.09, 1.775, 0.016, 0.0238, shade(amber, 0.1), 8)
                plate(a, 1.735, a + 0.085, 1.82, 0.024, c, foot=0.4, shadow=0.02)
                plate(a, 1.805, a + 0.085, 1.82, 0.0245, tuple(v * 1.5 for v in c))
        else:
            # The rack of tickets, a clock, a picture of the line, a green lamp on the desk. Nobody is in there: players would shoot at a shape like that.
            disc(0.36, 1.66, 0.135, 0.02, shade(0x6a4028, 0.2), 18, foot=0.4, shadow=0.035)
            disc(0.36, 1.66, 0.112, 0.021, shade(0xfff0d2, 0.42), 18, foot=0.7)
            for i in range(12):
                a = i / 12 * math.tau
                disc(0.36 + math.sin(a) * 0.092, 1.66 + math.cos(a) * 0.092, 0.007 if i % 3 else 0.011, 0.0215, dark, 4)
            flat([(0.355, 1.66), (0.365, 1.66), (0.365, 1.74), (0.355, 1.74)], 0.022, dark)
            flat([(0.36, 1.654), (0.41, 1.684), (0.407, 1.692), (0.355, 1.665)], 0.022, dark)
            # The picture: a sky, two ranges with snow on them, a red train on its bridge.
            plate(0.555, 1.32, 0.825, 1.8, 0.0195, shade(0x6a4028, 0.2), foot=0.5, shadow=0.03)
            plate(0.575, 1.34, 0.805, 1.78, 0.02, shade(0x5a9ac0, 0.26), foot=2.4)
            flat([(0.575, 1.46), (0.805, 1.46), (0.805, 1.56), (0.75, 1.65), (0.7, 1.58), (0.64, 1.69), (0.575, 1.56)], 0.0205, shade(0x5a7a94, 0.2), foot=1.6)
            flat([(0.606, 1.625), (0.625, 1.632), (0.64, 1.615), (0.655, 1.638), (0.668, 1.632), (0.64, 1.69)], 0.0207, shade(0xfff4e4, 0.34))
            flat([(0.725, 1.614), (0.75, 1.62), (0.772, 1.61), (0.75, 1.65)], 0.0207, shade(0xfff4e4, 0.34))
            flat([(0.575, 1.34), (0.805, 1.34), (0.805, 1.45), (0.72, 1.5), (0.65, 1.44), (0.575, 1.49)], 0.021, shade(0x2f5a40, 0.18), foot=0.5)
            plate(0.575, 1.4, 0.805, 1.408, 0.0212, dark)
            plate(0.61, 1.41, 0.75, 1.436, 0.0214, shade(0xc2452c, 0.34), foot=0.6)
            for i in range(4):
                plate(0.62 + i * 0.034, 1.42, 0.638 + i * 0.034, 1.43, 0.0216, shade(amber, 0.4))
            # Every kind of ticket in a hole of its own, dark at the back, the stack at its foot.
            plate(-0.83, 1.29, -0.11, 1.85, 0.0195, shade(0x6a4028, 0.17), foot=0.5, shadow=0.03)
            for i in range(7):
                for j in range(4):
                    a, b, high = -0.79 + i * 0.094, 1.335 + j * 0.124, 0.045 + 0.035 * ((i * 5 + j * 3) % 4) / 3
                    plate(a, b, a + 0.078, b + 0.1, 0.021, dark)
                    plate(a + 0.008, b, a + 0.07, b + high, 0.022, shade((0xe8b23a, 0xe6dcc4, 0xc2452c, 0x4a8a6a)[(i * 3 + j * 5) % 4], 0.26), foot=0.45)
                    plate(a + 0.008, b + high - 0.008, a + 0.07, b + high, 0.0222, shade(0xfff0d2, 0.3))
            flat([(-0.01, 1.36), (0.17, 1.36), (0.12, 1.46), (0.04, 1.46)], 0.024, shade(0x3ac07a, 0.42), foot=1.5, shadow=0.03)
            plate(0.074, 1.14, 0.086, 1.36, 0.023, shade(0xc8a04a, 0.2))
            disc(0.08, 1.165, 0.06, 0.0235, shade(0xc8a04a, 0.16), 10, 0.3)
        # What lies on the counter, and a blind that is half rolled up.
        plate(-0.86, 1.14, 0.86, 1.165, 0.026, shade(0x5a3420, 0.12))
        plate(-0.86, 1.86, 0.86, 1.9, 0.026, shade(0x2f5a40 if not shop else 0x9a3a24, 0.2))
    for s, yaw in ((1, math.pi / 2), (-1, -math.pi / 2)):
        with k.at(s * x, 0, 0, yaw):
            glow(-0.45, 1.2, 0.45, 1.95, 0.012, (0, 1.8), 0.4, 0.1, 0.32, 6, 6)
            # Curtains drawn to the sides, a row of pleats each, and a short one across the top.
            for e in (-1, 1):
                for i in range(4):
                    a, w = 0.45 - i * 0.052, 0.052
                    q = [(e * a, 1.2), (e * (a - w), 1.2), (e * (a - w * (1.0 if i < 3 else 1.5)), 1.95), (e * a, 1.95)]
                    flat(q if e < 0 else q[::-1], 0.02 + 0.004 * (i % 2), shade(0xc2452c if shop else 0x4a8a6a, 0.22 if i % 2 else 0.15))
            for i in range(8):
                a = -0.45 + i * 0.1125
                flat([(a, 1.84), (a + 0.05625, 1.81), (a + 0.1125, 1.84), (a + 0.1125, 1.95), (a, 1.95)], 0.028, shade(0xf0e4c8 if i % 2 else (0xc2452c if shop else 0x4a8a6a), 0.24))
            # A plant, or a kettle.
            plate(-0.1, 1.2, 0.06, 1.31, 0.022, shade(0x9a4a2a, 0.14))
            for i in range(5):
                a = -0.02 + (i - 2) * 0.05
                flat([(-0.03, 1.31), (0.0, 1.31), (a + 0.015, 1.44 + 0.03 * (i % 2)), (a - 0.015, 1.45 + 0.03 * (i % 2))], 0.021, shade(0x3a7a3a, 0.14))
    return k


def trunk(k, x, y, z, w, h, d, col, yaw=0.0, bands=2):
    with k.at(x, y, z, yaw):
        k.box('timber', -w / 2, 0, -d / 2, w / 2, h, d / 2, col, 0.025)
        for i in range(bands):
            a = -w / 2 + w * (i + 1) / (bands + 1)
            k.box('worn', a - 0.025, -0.0, -d / 2 - 0.008, a + 0.025, h + 0.008, d / 2 + 0.008, 0x3a2a1e, whole=0.8)
        k.box('worn', -w / 2 - 0.004, h * 0.68, -d / 2 - 0.004, w / 2 + 0.004, h * 0.7, d / 2 + 0.004, 0x2a1e16, whole=0.8)
        for s in (-1, 1):
            k.box('metal', -0.05, h * 0.6, s * (d / 2 + 0.01) - 0.008, 0.05, h * 0.74, s * (d / 2 + 0.01) + 0.008, BRASS)
            k.tube('worn', [(-0.1, h * 0.5, s * (d / 2 + 0.01)), (-0.08, h * 0.42, s * (d / 2 + 0.04)), (0.08, h * 0.42, s * (d / 2 + 0.04)), (0.1, h * 0.5, s * (d / 2 + 0.01))], 0.012, 0x3a2a1e, 5)


def trunks():
    """A pile of trunks and cases: 1.7 by 1.75, 1.25 high."""
    k = Kit(78)
    trunk(k, -0.38, 0, -0.35, 0.92, 0.62, 1.02, 0x5a3a26)
    trunk(k, 0.46, 0, -0.42, 0.74, 0.7, 0.88, 0x2f4a40, bands=1)
    trunk(k, -0.4, 0, 0.52, 0.88, 0.66, 0.66, 0x7a4a2a)
    trunk(k, 0.42, 0, 0.44, 0.8, 0.6, 0.82, 0x6a2a24, bands=1)
    trunk(k, -0.34, 0.62, -0.38, 0.86, 0.36, 0.8, 0x8a6a44, 0.08, 1)
    trunk(k, 0.44, 0.7, -0.44, 0.7, 0.3, 0.6, 0x4a2e20, -0.1, 1)
    trunk(k, -0.36, 0.66, 0.5, 0.78, 0.34, 0.56, 0x34424e, -0.06, 1)
    trunk(k, 0.4, 0.6, 0.44, 0.7, 0.42, 0.7, 0x9a7a50, 0.05, 1)
    trunk(k, -0.1, 0.99, 0.0, 0.62, 0.24, 0.46, 0x7a3424, 0.4, 1)
    return k


def cart():
    """A porter's cart, 1.0 by 2.2, loaded to 1.3."""
    k = Kit(79)
    k.whole = 0.6
    k.box('planks', -0.86, 0.42, -1.08, 0.86, 0.5, 1.08, 0xa88058)
    for s in (-1, 1):
        k.box('worn', s * 0.86, 0.36, -1.1, s * 0.92, 0.54, 1.1, 0x2f5a48)
        for z in (-0.72, 0.72):
            with k.at(s * 0.74, 0.22, z, 0, 0, math.pi / 2):
                k.lathe('worn', [(0, -0.03), (0.17, -0.03), (0.17, -0.03), (0.22, -0.03), (0.22, 0.03), (0.22, 0.03), (0, 0.03)], 0x3a3f42, 14, 0.5)
    for z in (-1.1, 1.1):
        for x in (-0.8, 0, 0.8):
            k.tube('worn', [(x, 0.5, z), (x, 1.28, z)], 0.022, 0x2f5a48, 6)
        k.tube('worn', [(-0.8, 1.28, z), (0.8, 1.28, z)], 0.022, 0x2f5a48, 6)
        k.tube('worn', [(-0.8, 0.9, z), (0.8, 0.9, z)], 0.018, 0x2f5a48, 6)
    trunk(k, -0.4, 0.5, -0.5, 0.82, 0.44, 1.04, 0x6a4028)
    trunk(k, 0.42, 0.5, -0.52, 0.76, 0.48, 0.98, 0x34424e, bands=1)
    trunk(k, -0.38, 0.5, 0.54, 0.84, 0.5, 0.96, 0x4a2e20)
    trunk(k, 0.44, 0.5, 0.52, 0.74, 0.42, 1.0, 0x8a6a44, bands=1)
    trunk(k, -0.36, 0.94, -0.5, 0.74, 0.32, 0.84, 0x7a3424, 0.06, 1)
    trunk(k, 0.4, 0.98, -0.5, 0.7, 0.28, 0.8, 0x9a7a50, -0.08, 1)
    trunk(k, 0.1, 1.0, 0.54, 1.3, 0.26, 0.6, 0x2f4a40, 0.03, 2)
    return k


def seat():
    """A platform bench, back to back: 2.2 long, 0.8 deep, 0.95 high."""
    k = Kit(80)
    for x in (-0.95, 0, 0.95):
        k.box('worn', x - 0.03, 0, -0.03, x + 0.03, 0.92, 0.03, IRON)
        for s in (-1, 1):
            k.tube('worn', [(x, 0.02, s * 0.36), (x, 0.22, s * 0.3), (x, 0.4, s * 0.36), (x, 0.42, s * 0.05)], 0.022, IRON, 6)
    for s in (-1, 1):
        for i in range(4):
            k.box('timber', -1.08, 0.42, s * (0.08 + i * 0.085), 1.08, 0.46, s * (0.08 + i * 0.085 + 0.07), 0x8a4a2e, 0.008)
        for i in range(4):
            k.box('timber', -1.08, 0.52 + i * 0.105, s * 0.03, 1.08, 0.6 + i * 0.105, s * 0.06, 0x8a4a2e, 0.008)
    return k


def grit():
    """A box of grit for the platform, 1.4 by 1.8 and 1.3 high."""
    k = Kit(81)
    k.whole = 0.6
    k.box('worn', -0.68, 0.08, -0.88, 0.68, 0.98, 0.88, 0xd8a01c, 0.03)
    k.box('worn', -0.6, 0, -0.8, 0.6, 0.1, 0.8, IRON)
    k.loft('worn', [[(-0.72, 1.0, z), (-0.7, 1.24, z), (0.2, 1.22, z), (0.72, 1.0, z)] for z in (-0.92, 0.92)], 0xc08c14, 0.55, False, flip=True)
    for z, s in ((-0.92, -1), (0.92, 1)):
        k.mesh('worn', [(-0.72, 1.0, z), (-0.7, 1.24, z), (0.2, 1.22, z), (0.72, 1.0, z)], [(0, 1, 2, 3) if s < 0 else (3, 2, 1, 0)], 0xc08c14, 0.55)
    for yaw in (math.pi / 2, -math.pi / 2):
        k.text('GRIT', 0.34, 0.685 * (1 if yaw > 0 else -1), 0.55, 0, yaw, DARK, whole=0.8, wide=1.2)
    quilt(k, -0.7, 0.7, -0.9, 0.9, lambda x, z: 1.22 if x < 0.2 else 1.22 - (x - 0.2) * 0.42, 0.14, 7, 0.3, 0.03)
    k.grime(0.4, 0.6)
    return k


def sleepers():
    """A stack of old sleepers under snow: 2.2 long, 1.6 deep, 1.3 high."""
    k = Kit(82)
    for j in range(5):
        for i in range(5):
            if j % 2:
                x = -1.08 + 0.12 + i * 0.48
                k.box('planks', x - 0.12, j * 0.24, -0.78, x + 0.14, j * 0.24 + 0.225, 0.78, (0x5a4638, 0x6a5444)[i % 2], 0.015, turn=0)
            else:
                z = -0.66 + i * 0.33
                k.box('planks', -1.08, j * 0.24, z - 0.13, 1.08, j * 0.24 + 0.225, z + 0.13, (0x6a5444, 0x54402f)[i % 2], 0.015, turn=1)
    quilt(k, -1.08, 1.08, -0.78, 0.78, lambda x, z: 1.19, 0.18, 12, 0.4, 0.04)
    return k


def kiosk():
    """The paper stand in the hall: 2.4 by 1.6, 2.5 high, open toward +z, with a small clock over it."""
    k = Kit(83)
    k.light, k.whole = True, 0.85
    x, z = 1.18, 0.78
    k.box('timber', -x, 0, -z, x, 1.02, z, 0x2c4d44, 0.02)
    for i in range(5):
        a = -1.06 + i * 0.44
        k.box('timber', a, 0.16, z, a + 0.36, 0.86, z + 0.02, 0x376256, 0.008)
    k.box('timber', -x - 0.04, 1.0, -z - 0.04, x + 0.04, 1.07, z + 0.1, DEEP, 0.015)
    k.box('timber', -x, 1.07, -z, x, 2.2, -z + 0.08, 0x6a4028)
    for a in (-x, x - 0.07):
        k.box('timber', a, 1.07, -z, a + 0.07, 2.2, z, 0x2c4d44)
    k.box('timber', -x - 0.1, 2.2, -z - 0.08, x + 0.1, 2.3, z + 0.2, 0x2c4d44, 0.02)
    k.box('timber', -x - 0.04, 2.3, -z, x + 0.04, 2.5, z + 0.1, 0x376256, 0.02)
    k.text('PAPERS  TOBACCO', 0.13, 0, 2.4, z + 0.105, 0, BRASS, 'metal', 1, wide=1.15)
    k.box('lamp', -0.9, 2.17, -0.1, 0.9, 2.195, 0.05, GLOW)
    # Papers and jars, shelf over shelf.
    cols = (0xe8e0cc, 0xc84a34, 0xd8c89a, 0x3a6a8a, 0xe0b040, 0x4a7a58)
    for j in range(3):
        y = 1.12 + j * 0.34
        k.box('timber', -x + 0.07, y - 0.03, -z + 0.08, x - 0.07, y, -z + 0.42, DEEP)
        for i in range(9):
            a = -1.0 + i * 0.235
            k.box('plain', a, y, -z + 0.12, a + 0.17, y + 0.24, -z + 0.16 + 0.05 * (i % 2), cols[(i * 2 + j) % 6])
    for i in range(6):
        a = -1.05 + i * 0.36
        k.box('plain', a, 1.07, z - 0.42, a + 0.28, 1.1 + 0.04 * (i % 3), z - 0.04, (0xe8e4d8, 0xd8d0bc, 0xe0dccf)[i % 3])
        k.box('plain', a + 0.03, 1.101 + 0.04 * (i % 3), z - 0.4, a + 0.25, 1.103 + 0.04 * (i % 3), z - 0.32, 0x2a2a2a)
    for s in (-1, 1):
        for i in range(3):
            k.box('plain', s * (x + 0.005), 1.2 + i * 0.32, -0.5, s * (x + 0.012), 1.46 + i * 0.32, 0.5, cols[(i + (s > 0) * 2) % 6])
    return k


def papers():
    """What is printed on the papers of `kiosk`: covers on its shelves, front pages on its counter. A hair before them, so that the stand keeps its light."""
    k = Kit(177)
    bold, soft = (0x2a2c30, 0xc84a34, 0x2f5f86, 0xe8b23a, 0x3f7a55, 0xf2ead8), (0x7a7770, 0x8c8880)

    def lie(pts, col, at):
        k.mesh('plain', [at(a, b) for a, b in pts], [tuple(range(len(pts)))], col)

    def plate(a0, b0, a1, b1, col, at):
        lie([(a0, b0), (a1, b0), (a1, b1), (a0, b1)], col, at)

    for j in range(3):
        for i in range(9):
            own = (i * 2 + j) % 6
            a, b, z, n = -1.0 + i * 0.235, 1.12 + j * 0.34, -0.78 + 0.162 + 0.05 * (i % 2), i * 5 + j * 7
            at = lambda q, r, d=0.0: (a + q, b + r, z + d)
            one, two = [c for m, c in enumerate(bold) if m not in ((5, 1, 5, 2, 3, 4)[own],)][n % 5], bold[(n * 3 + 1) % 6]
            # A title across the top, a picture, two lines at the foot.
            plate(0.012, 0.188, 0.158 - 0.02 * (n % 3), 0.226, one, at)
            plate(0.012, 0.05, 0.158, 0.176, two, at)
            up = lambda q, r: at(q, r, 0.0008)
            c = bold[(n * 3 + 3) % 6]
            if n % 4 == 0:
                lie([(0.02, 0.054), (0.15, 0.054), (0.11, 0.13), (0.092, 0.1), (0.062, 0.155)], c, up)
            elif n % 4 == 1:
                lie([(0.085 + math.cos(t / 9 * math.tau) * 0.042, 0.112 + math.sin(t / 9 * math.tau) * 0.042) for t in range(9)], c, up)
            elif n % 4 == 2:
                for m in range(3):
                    plate(0.026 + m * 0.042, 0.06, 0.052 + m * 0.042, 0.09 + 0.028 * ((m + n) % 3), c, up)
            else:
                lie([(0.02, 0.07), (0.15, 0.13), (0.15, 0.16), (0.02, 0.1)], c, up)
            plate(0.012, 0.03, 0.13, 0.038, one, at)
            plate(0.012, 0.014, 0.1, 0.022, one, at)
    for i in range(6):
        a, y = -1.05 + i * 0.36, 1.1 + 0.04 * (i % 3) + 0.0015
        at = lambda q, r: (a + q, y, 0.74 - r)
        # Under the headline that is there: a picture and columns of print. One reads them from the front.
        side = 0.028 if i % 2 else 0.15
        plate(side, 0.13, side + 0.102, 0.25, (0x4a5258, 0x5a4a3c, 0x3c4a44)[i % 3], at)
        lie([(side, 0.13), (side + 0.102, 0.13), (side + 0.07, 0.19), (side + 0.045, 0.165), (side + 0.02, 0.21)], 0xb4b0a4, lambda q, r: (a + q, y + 0.0006, 0.74 - r))
        for m in range(6):
            q = 0.028 if side > 0.1 else 0.146
            plate(q, 0.14 + m * 0.019, q + (0.106 if m else 0.07), 0.148 + m * 0.019, soft[m % 2], at)
        for m in range(4):
            for q in (0.028, 0.146):
                plate(q, 0.03 + m * 0.02, q + (0.106 if m else 0.08), 0.038 + m * 0.02, soft[(m + 1) % 2], at)
    # The boards at both ends of the stand: enamel with a rim, a small picture and what is sold.
    tea = [(-0.05, 0.04), (-0.036, -0.04), (0.036, -0.04), (0.05, 0.04)]
    peak = [(-0.09, -0.05), (-0.035, 0.05), (0.0, -0.002), (0.028, 0.032), (0.09, -0.05)]
    card = [(-0.07, -0.045), (0.07, -0.045), (0.07, 0.045), (-0.07, 0.045)]
    drop = [(math.cos(t / 10 * math.tau) * 0.048, math.sin(t / 10 * math.tau) * 0.048) for t in range(10)]
    for s, rows in ((1, (('CORVIN POST', 0xc23a28, card), ('CHOCOLATE', 0xf2ead8, peak), ('SKI PASSES', 0x24303a, peak))), (-1, (('HOT TEA', 0x2f5f86, tea), ('SWEETS', 0xf2ead8, drop), ('POSTCARDS', 0x3f5a44, card)))):
        for m, (word, ink, sign) in enumerate(rows):
            with k.at(s * 1.1935, 1.33 + m * 0.32, 0, s * math.pi / 2):
                for u0, v0, u1, v1 in ((-0.48, -0.115, 0.48, -0.107), (-0.48, 0.107, 0.48, 0.115), (-0.48, -0.107, -0.472, 0.107), (0.472, -0.107, 0.48, 0.107)):
                    k.mesh('plain', [(u0, v0, 0), (u1, v0, 0), (u1, v1, 0), (u0, v1, 0)], [(0, 1, 2, 3)], ink)
                k.mesh('plain', [(u - 0.36, v, 0) for u, v in sign], [tuple(range(len(sign)))], ink)
                k.text(word, 0.1, 0.09, 0, 0, 0, ink, 'plain', 1, 0, wide=1.1, steps=1)
    return k


def desk():
    """A long counter: 2 by 0.8, 0.95 high, with a brass rail and a lamp. Its front looks toward +z."""
    k = Kit(84)
    k.light = True
    k.box('timber', -0.98, 0, -0.34, 0.98, 0.88, 0.34, 0x6a3f26, 0.01)
    for i in range(4):
        a = -0.92 + i * 0.47
        k.box('timber', a, 0.14, 0.34, a + 0.4, 0.76, 0.365, 0x8a5636, 0.012)
        k.box('timber', a, 0.14, -0.365, a + 0.4, 0.76, -0.34, 0x8a5636, 0.012)
    k.box('timber', -1.02, 0.88, -0.4, 1.02, 0.95, 0.4, 0x4a2a18, 0.015)
    k.tube('metal', [(-0.95, 0.2, 0.43), (0.95, 0.2, 0.43)], 0.018, BRASS, 7)
    k.box('plain', -0.5, 0.95, -0.15, -0.1, 0.975, 0.15, 0xe8e0cc)
    k.lathe('metal', [(0.07, 0.95), (0.02, 0.98), (0.012, 1.2), (0.012, 1.24)], BRASS, 10, x=0.6)
    k.lathe('lamp', [(0.15, 1.2), (0.06, 1.33), (0, 1.33)], 0x3f8a5c, 14, x=0.6)
    k.lathe('metal', [(0.05, 0.955), (0.045, 0.99), (0, 1.0)], BRASS, 10, x=0.15, z=0.1)
    return k


def bar():
    """The bar of the cafe: 2.8 by 0.8, 1.1 high, with a coffee machine and glasses."""
    k = Kit(85)
    k.light, k.whole = True, 0.85
    k.box('larch', -1.38, 0, -0.36, 1.38, 1.02, 0.34, 0xb07a50, 0.01)
    for i in range(7):
        a = -1.36 + i * 0.395
        k.box('timber', a, 0.1, 0.34, a + 0.34, 0.9, 0.36, 0x5a3420, 0.01)
    k.box('granite', -1.42, 1.02, -0.4, 1.42, 1.1, 0.42, 0x5a6064, 0.015)
    k.tube('metal', [(-1.35, 0.2, 0.46), (1.35, 0.2, 0.46)], 0.022, BRASS, 8)
    # Enamel and glass, not metal: in a room bare metal has nothing to mirror and is black.
    k.box('plain', -0.35, 1.1, -0.3, 0.4, 1.52, 0.1, 0xc4c8c4, 0.04)
    k.box('worn', -0.36, 1.32, 0.1, 0.41, 1.44, 0.16, RED, 0.02)
    k.box('plain', -0.36, 1.32, -0.33, 0.41, 1.44, -0.29, 0x9a2f26, 0.01)
    for x in (-0.15, 0.2):
        k.tube('metal', [(x, 1.3, 0.1), (x, 1.28, 0.2), (x, 1.24, 0.22)], 0.02, BRASS, 6)
    k.lathe('plain', [(0.14, 1.52), (0.06, 1.58), (0, 1.62)], BRASS, 12, x=0.02, z=-0.1)
    for i in range(9):
        x, z = 0.62 + (i % 5) * 0.12, -0.2 + (i // 5) * 0.12
        k.lathe('plain', [(0.03, 1.1), (0.04, 1.19), (0.036, 1.19), (0.026, 1.115), (0, 1.115)], 0xf2eee4, 8, x=x, z=z)
    for i in range(5):
        k.lathe('plain', [(0.045, 1.1), (0.045, 1.3), (0.016, 1.38), (0.016, 1.44)], (0x3a5a34, 0x7a3a1c, 0x3a5a34, 0xb0862c, 0x40322a)[i], 8, x=-1.2 + i * 0.13, z=-0.2)
    return k


def buffet():
    """A cupboard with a marble top, 0.8 by 2.2, 1.3 high, its front toward +x."""
    k = Kit(86)
    k.light = True
    k.box('timber', -0.38, 0, -1.08, 0.36, 1.22, 1.08, 0x7a4a30, 0.02)
    for i in range(4):
        z = -1.0 + i * 0.505
        k.box('timber', 0.36, 0.12, z, 0.385, 0.78, z + 0.46, 0x94603e, 0.012)
        k.box('timber', 0.36, 0.84, z, 0.385, 1.12, z + 0.46, 0x94603e, 0.012)
        k.box('metal', 0.385, 0.95, z + 0.2, 0.41, 0.99, z + 0.26, BRASS)
    k.box('granite', -0.4, 1.22, -1.1, 0.4, 1.28, 1.1, 0xc8ccd0, 0.012)
    for i in range(6):
        y = 1.31 + 0.036 * (i % 3)
        k.lathe('plain', [(0.08, 1.28), (0.12, y), (0.115, y), (0.075, 1.29), (0, 1.29)], 0xf0ece0, 12, x=-0.12 + 0.2 * (i % 2), z=-0.85 + i * 0.3)
    return k


def rack():
    """Shelves of goods, 1.2 by 3.4, 2.4 high, open toward +x and -x."""
    k = Kit(87)
    k.light, k.whole = True, 0.5
    for z in (-1.66, 0, 1.66):
        for x in (-0.55, 0.55):
            k.box('worn', x - 0.04, 0, z - 0.04, x + 0.04, 2.4, z + 0.04, 0x3a5a6a)
        k.beam('worn', (-0.55, 0.3, z), (0.55, 1.5, z), 0.03, 0.03, 0x3a5a6a, caps=False)
    for j, y in enumerate((0.08, 0.86, 1.64)):
        k.box('planks', -0.6, y, -1.7, 0.6, y + 0.06, 1.7, 0xa88868)
        z = -1.6
        while z < 1.35:
            w = 0.36 + 0.4 * k.rnd.random()
            w = min(w, 1.62 - z)
            c = (0xa07a50, 0x7a5a3a, 0x8a8a80, 0x4a5a4a, 0x9a4a34)[k.rnd.randrange(5)]
            k.box('timber' if c != 0x8a8a80 else 'canvas', -0.56, y + 0.06, z, 0.56, y + 0.06 + 0.52 + 0.16 * k.rnd.random(), z + w - 0.03, c, 0.03)
            z += w
    return k


def rackgoods():
    """What makes crates and bales of the boxes on `rack`: battens, ropes, labels, on both open sides. Apart from it, so that the shelves keep their light."""
    k, rnd = Kit(187), Kit(87).rnd
    k.whole = 0.5
    for j, y in enumerate((0.08, 0.86, 1.64)):
        z = -1.6
        while z < 1.35:
            # The same dice as in `rack`, or the battens would hang beside their crates.
            w = min(0.36 + 0.4 * rnd.random(), 1.62 - z)
            c, high = (0xa07a50, 0x7a5a3a, 0x8a8a80, 0x4a5a4a, 0x9a4a34)[rnd.randrange(5)], 0.52 + 0.16 * rnd.random()
            a, b, low, top = z, z + w - 0.03, y + 0.06, y + 0.06 + high
            edge = sum(int(((c >> q) & 255) * 0.72) << q for q in (16, 8, 0))
            for s in (-1, 1):
                x = lambda out: s * (0.555 + out)
                side = lambda mat, o, y0, z0, y1, z1, col: k.box(mat, min(x(0), x(o)), y0, z0, max(x(0), x(o)), y1, z1, col, skip='l' if s > 0 else 'r')
                if c == 0x8a8a80:
                    for m in (0.3, 0.7):
                        side('canvas', 0.022, low + 0.01, a + (b - a) * m - 0.012, top - 0.01, a + (b - a) * m + 0.012, 0x6a5232)
                    side('canvas', 0.024, low + high * 0.5 - 0.012, a + 0.02, low + high * 0.5 + 0.012, b - 0.02, 0x6a5232)
                else:
                    for y0 in (low + 0.035, top - 0.115):
                        side('timber', 0.022, y0, a + 0.012, y0 + 0.08, b - 0.012, edge)
                    for z0 in (a + 0.012, b - 0.082):
                        side('timber', 0.018, low + 0.115, z0, top - 0.115, z0 + 0.07, edge)
                if w > 0.42 and (j + s + int(w * 40)) % 3:
                    # A label, a little askew, with an address on it.
                    m, n = (a + b) / 2, low + high * (0.52 if c != 0x8a8a80 else 0.7)
                    with k.at(x(0.026 if c == 0x8a8a80 else 0.006), n, m, s * math.pi / 2, 0, 0.06 * ((int(w * 90) % 3) - 1)):
                        k.mesh('plain', [(-0.085, -0.055, 0), (0.085, -0.055, 0), (0.085, 0.055, 0), (-0.085, 0.055, 0)], [(0, 1, 2, 3)], 0xe6dcc0)
                        for q, (y0, long) in enumerate(((0.022, 0.12), (-0.002, 0.09), (-0.026, 0.105))):
                            k.mesh('plain', [(-0.065, y0, 0.004), (-0.065 + long, y0, 0.004), (-0.065 + long, y0 + 0.012, 0.004), (-0.065, y0 + 0.012, 0.004)], [(0, 1, 2, 3)], 0xb03a28 if not q else 0x4a4640)
            z += w
    return k


def motor():
    """The engine that drives the ropes: 1.4 by 1.8, 1.25 high."""
    k = Kit(88)
    k.light, k.whole = True, 0.7
    k.box('concrete', -0.7, 0, -0.9, 0.7, 0.2, 0.9, 0x9a9c9e, 0.02)
    with k.at(0, 0.68, -0.3, 0, math.pi / 2):
        k.lathe('worn', [(0, -0.56), (0.4, -0.54), (0.46, -0.48), (0.46, -0.48), (0.46, 0.4), (0.46, 0.4), (0.4, 0.46), (0.12, 0.48), (0.12, 0.62)], 0x2f6a5a, 22, 0.7)
        for i in range(12):
            a = i / 12 * math.tau
            k.beam('worn', (math.cos(a) * 0.47, -0.42, math.sin(a) * 0.47), (math.cos(a) * 0.47, 0.34, math.sin(a) * 0.47), 0.03, 0.05, 0x2f6a5a)
    with k.at(0, 0.68, 0.55, 0, math.pi / 2):
        k.lathe('worn', [(0, -0.12), (0.56, -0.12), (0.56, -0.12), (0.5, 0), (0.56, 0.12), (0.56, 0.12), (0, 0.12)], 0xe0a51c, 28, 0.6)
    k.box('worn', -0.6, 0.2, 0.75, 0.6, 1.24, 0.88, 0x8f979b, 0.02)
    k.box('worn', -0.66, 0.2, -0.88, -0.5, 1.2, 0.0, 0x8f979b, 0.02)
    k.box('worn', 0.5, 0.2, -0.88, 0.66, 1.2, 0.0, 0x8f979b, 0.02)
    k.box('worn', -0.66, 1.16, -0.88, 0.66, 1.24, 0.88, 0x2f6a5a, 0.02)
    for i, c in enumerate((0xb03020, 0x3a8a4a, 0xe0a51c)):
        k.box('lamp', -0.3 + i * 0.25, 0.9, 0.88, -0.2 + i * 0.25, 1.0, 0.89, c)
    return k


def chair(k, x, z, yaw, col=0x7a4a2c):
    with k.at(x, 0, z, yaw):
        for a in (-0.18, 0.18):
            k.beam('timber', (a, 0, 0.18), (a * 0.9, 0.45, 0.17), 0.035, 0.035, col)
            k.beam('timber', (a, 0, -0.2), (a * 0.95, 0.95, -0.24), 0.035, 0.035, col)
        k.box('timber', -0.21, 0.43, -0.2, 0.21, 0.47, 0.21, col, 0.012)
        for y in (0.6, 0.74, 0.88):
            k.box('timber', -0.18, y, -0.245, 0.18, y + 0.07, -0.215, col, 0.006)


def table():
    """A round table with two chairs, 0.8 across and 0.76 high; the chairs reach to 0.75 in x."""
    k = Kit(130)
    k.lathe('worn', [(0.26, 0), (0.24, 0.04), (0.04, 0.08), (0.035, 0.68), (0.16, 0.72)], IRON, 14, 0.8)
    k.lathe('timber', [(0, 0.72), (0.39, 0.72), (0.39, 0.72), (0.4, 0.74), (0.39, 0.76), (0.39, 0.76), (0, 0.76)], 0x8a5636, 20)
    chair(k, -0.55, 0.08, math.pi / 2)
    chair(k, 0.56, -0.05, -math.pi / 2 + 0.2)
    k.lathe('plain', [(0.03, 0.765), (0.045, 0.83), (0.041, 0.83), (0.03, 0.81), (0, 0.81)], 0xf0ece0, 10, x=-0.18, z=0.05)
    k.lathe('plain', [(0.075, 0.761), (0.07, 0.768), (0, 0.766)], 0xf0ece0, 10, x=-0.18, z=0.05)
    k.lathe('lamp', [(0, 0.78), (0.03, 0.8), (0.03, 0.87), (0, 0.88)], 0xb07838, 8, x=0.02, z=-0.12)
    k.lathe('plain', [(0.05, 0.76), (0.05, 0.79), (0, 0.79)], 0x3a5a48, 10, x=0.02, z=-0.12)
    k.box('plain', 0.08, 0.762, 0.05, 0.3, 0.768, 0.2, 0xe4dcc4)
    return k


def sofa(wide):
    """Leather on a frame of oak, `wide` across, 0.85 deep and high, its front toward +z."""
    k = Kit(131)
    w = wide / 2
    for x in (-w + 0.06, w - 0.06):
        for z in (-0.34, 0.34):
            k.box('timber', x - 0.03, 0, z - 0.03, x + 0.03, 0.16, z + 0.03, DEEP)
    k.box('canvas', -w, 0.14, -0.42, w, 0.34, 0.4, 0x6a3320, 0.04)
    n = max(1, round((wide - 0.4) / 0.62))
    for i in range(n):
        a, b = -w + 0.17 + (wide - 0.34) * i / n, -w + 0.17 + (wide - 0.34) * (i + 1) / n
        k.box('canvas', a + 0.01, 0.32, -0.2, b - 0.01, 0.47, 0.41, 0x7a3c26, 0.05)
        k.box('canvas', a + 0.01, 0.42, -0.36, b - 0.01, 0.84, -0.16, 0x74381f, 0.06)
    k.box('canvas', -w, 0.3, -0.42, w, 0.8, -0.3, 0x62301e, 0.05)
    for s in (-1, 1):
        k.box('canvas', s * (w - 0.17), 0.3, -0.42, s * w, 0.62, 0.4, 0x6a3320, 0.06)
    return k


def stove():
    """A tiled stove with a bench around its foot: 1.1 by 1.1, 2.2 high."""
    k = Kit(132)
    k.light = True
    k.box('tiles', -0.55, 0, -0.55, 0.55, 0.42, 0.55, 0x3f7a62, 0.02)
    k.box('timber', -0.58, 0.42, -0.58, 0.58, 0.48, 0.58, DEEP, 0.015)
    k.box('tiles', -0.42, 0.48, -0.5, 0.42, 1.62, 0.34, 0x468a70, 0.025)
    k.box('tiles', -0.48, 1.62, -0.55, 0.48, 1.74, 0.4, 0x3f7a62, 0.03)
    k.box('tiles', -0.34, 1.74, -0.46, 0.34, 2.12, 0.24, 0x468a70, 0.025)
    k.box('tiles', -0.39, 2.12, -0.5, 0.39, 2.2, 0.29, 0x3f7a62, 0.02)
    k.box('worn', -0.17, 0.12, 0.55, 0.17, 0.36, 0.575, IRON, 0.01)
    k.box('glow', -0.1, 0.17, 0.576, 0.1, 0.2, 0.579, 0xffffff)
    for i in range(3):
        for j in range(4):
            k.box('tiles', -0.36 + i * 0.25, 0.56 + j * 0.26, 0.34, -0.14 + i * 0.25, 0.78 + j * 0.26, 0.36, 0x539a80, 0.02)
    k.tube('worn', [(0, 2.2, -0.2), (0, 3.0, -0.2), (0, 3.2, -0.45), (0, 3.2, -0.6)], 0.075, IRON, 10, 0.7)
    return k


def skis():
    """A rack on a wall at z 0 with seven pairs of skis, 1.7 wide and 2 high."""
    k = Kit(133)
    for y in (0.55, 1.4):
        k.box('timber', -0.85, y, 0, 0.85, y + 0.09, 0.06, DEEP, 0.01)
    for i in range(7):
        x, c, h = -0.72 + i * 0.24, (0xb0301f, 0x2f5a7a, 0xe0b040, 0x2f5d4a, 0xe8e0d0, 0xb0301f, 0x34424e)[i], 1.72 + 0.12 * ((i * 5) % 3)
        for d in (-0.05, 0.05):
            k.loft('plain', [[(x + d - 0.036, y, z), (x + d + 0.036, y, z)] for y, z in ((0.02, 0.24), (0.9, 0.13), (h - 0.2, 0.08), (h - 0.05, 0.11), (h, 0.17))], c, smooth=False)
            k.box('metal', x + d - 0.03, 0.85, 0.135, x + d + 0.03, 1.0, 0.17, STEEL)
        k.tube('plain', [(x + 0.11, 0.05, 0.2), (x + 0.11, 1.25, 0.1)], 0.009, 0x2a2a2a, 5)
    return k


def lamp():
    """A lamp for the platform: an iron post with two glass globes on curled arms, 3.9 high."""
    k = Kit(89)
    k.whole = 0.8
    k.lathe('worn', [(0.2, 0), (0.2, 0.08), (0.2, 0.08), (0.13, 0.16), (0.1, 0.5), (0.1, 0.5), (0.13, 0.54), (0.08, 0.6), (0.05, 2.9), (0.05, 2.9), (0.08, 2.94), (0.04, 3.0), (0.03, 3.85), (0.0, 3.92)], TINT, 12)
    for s in (-1, 1):
        k.tube('worn', [(0, 3.0, 0), (s * 0.22, 3.05, 0), (s * 0.42, 3.3, 0), (s * 0.5, 3.52, 0), (s * 0.42, 3.62, 0)], 0.022, TINT, 6)
        k.lathe('lamp', [(0, 3.0), (0.1, 3.03), (0.155, 3.14), (0.14, 3.26), (0.06, 3.33)], GLOW, 14, x=s * 0.42)
        k.lathe('worn', [(0.09, 3.31), (0.09, 3.36), (0.03, 3.42), (0.02, 3.6)], TINT, 10, x=s * 0.42)
        k.lathe('snow', [(0.1, 3.37), (0.08, 3.43), (0, 3.45)], n=8, x=s * 0.42)
    return k


def pendant():
    """A lamp that hangs: its glass at 0, its rod up to 1.2."""
    k = Kit(90)
    k.tube('metal', [(0, 0.2, 0), (0, 1.2, 0)], 0.012, BRASS, 6, caps=False)
    k.lathe('worn', [(0.285, 0.05), (0.3, 0.06), (0.3, 0.06), (0.08, 0.22), (0.03, 0.26)], TINT, 18, 0.9)
    k.lathe('plain', [(0, 0.21), (0.07, 0.2), (0.285, 0.05)], 0xe6dcc4, 18)
    k.lathe('lamp', [(0, -0.09), (0.09, -0.06), (0.12, 0.02), (0.1, 0.1)], GLOW, 12)
    return k


def wheelamp():
    """A chandelier made of a wagon's wheel, 2 m wide, its rim at 0, chains up to 1.6."""
    k = Kit(91)
    k.lathe('timber', [(0.92, -0.06), (1.0, -0.06), (1.0, -0.06), (1.0, 0.06), (1.0, 0.06), (0.92, 0.06), (0.92, 0.06), (0.92, -0.06)], DEEP, 28)
    k.lathe('worn', [(1.005, -0.05), (1.005, 0.05)], IRON, 28, 0.5)
    k.lathe('timber', [(0, -0.12), (0.14, -0.12), (0.14, -0.12), (0.14, 0.14), (0.14, 0.14), (0, 0.14)], DEEP, 12)
    for i in range(8):
        a = i / 8 * math.tau
        c, s = math.cos(a), math.sin(a)
        k.beam('timber', (c * 0.13, 0, s * 0.13), (c * 0.93, 0, s * 0.93), 0.05, 0.05, DEEP, caps=False)
        k.cyl('worn', c * 0.96, 0.06, s * 0.96, 0.1, 0.05, IRON, 8)
        k.cyl('plain', c * 0.96, 0.1, s * 0.96, 0.2, 0.026, 0xf2ead6, 7)
        k.lathe('lamp', [(0, 0.2), (0.03, 0.24), (0.022, 0.3), (0, 0.35)], GLOW, 7, x=c * 0.96, z=s * 0.96)
    for i in range(4):
        a = math.pi / 4 + i / 4 * math.tau
        k.chain('worn', [(math.cos(a) * 0.95, 0.06, math.sin(a) * 0.95), (0, 1.6, 0)], 0.09, 0.01, m=5)
    return k


def hallclock():
    """The clock in the middle of the hall: a drum 1.7 wide with a face on both sides, on a rod. Its middle is at 0."""
    k = Kit(92)
    k.whole = 0.85
    with k.at(pitch=math.pi / 2):
        k.lathe('worn', [(0.86, -0.2), (0.95, -0.2), (0.95, -0.2), (0.98, 0), (0.95, 0.2), (0.95, 0.2), (0.86, 0.2)], GREEN, 36)
    for yaw in (0, math.pi):
        with k.at(yaw=yaw):
            dial(k, 0, 0, 0.17, 0.82)
    k.tube('worn', [(0, 0.95, 0), (0, 4.2, 0)], 0.035, GREEN, 8)
    k.lathe('metal', [(0.16, 0.95), (0.05, 1.06), (0.1, 1.18), (0, 1.25)], BRASS, 12)
    for s in (-1, 1):
        k.tube('metal', [(s * (0.05 + 0.5 * math.sin(t * 1.5)), 1.5 - 0.62 * t, 0) for t in (i / 8 for i in range(9))], 0.018, BRASS, 6)
    k.lathe('metal', [(0, -1.2), (0.06, -1.1), (0.12, -0.96)], BRASS, 12)
    return k


def hand(long, wide):
    """A clock's hand of length 1 that lies flat and points toward -z: a map tilts it up against the face and lets it turn."""
    k = Kit(93)
    q = [(-wide, 0, 0.16), (wide, 0, 0.16), (wide * 0.8, 0, -long * 0.72), (0, 0, -long), (-wide * 0.8, 0, -long * 0.72)]
    k.mesh('metal', [(x, 0.0, z) for x, _, z in q], [(0, 1, 2, 3, 4)], 0x14171a)
    k.mesh('metal', [(x, 0.0, z) for x, _, z in q], [(4, 3, 2, 1, 0)], 0x14171a)
    k.lathe('metal', [(0.05, -0.004), (0.05, 0.012), (0.05, 0.012), (0, 0.014)], 0x14171a, 12)
    return k


def cabin():
    """A cabin of the cable car: 2.4 by 3.4, its roof at -2.2, hung from a carriage at 0 that runs along z."""
    k = Kit(94)
    k.whole = 0.85
    y0, y1 = -5.0, -2.3
    k.box('worn', -1.2, y0, -1.7, 1.2, y0 + 1.05, 1.7, RED, 0.12)
    k.box('glass', -1.17, y0 + 1.05, -1.67, 1.17, y1 - 0.18, 1.67, 0xa8c0ca, 0.1)
    k.box('worn', -1.2, y1 - 0.2, -1.7, 1.2, y1, 1.7, CREAM, 0.08)
    for x in (-1.18, 1.18):
        for z in (-1.66, -0.56, 0.56, 1.66):
            k.box('worn', x - 0.04, y0 + 1.0, z - 0.04, x + 0.04, y1 - 0.1, z + 0.04, RED)
    for z in (-1.68, 1.68):
        k.box('worn', -0.04, y0 + 1.0, z - 0.04, 0.04, y1 - 0.1, z + 0.04, RED)
    for s, yaw in ((1, math.pi / 2), (-1, -math.pi / 2)):
        k.text('2', 0.6, s * 1.205, y0 + 0.55, 0.9, yaw, CREAM)
        k.text('CORVIN', 0.28, s * 1.205, y0 + 0.55, -0.5, yaw, CREAM, wide=1.2)
    k.beam('worn', (0, y1, -0.5), (0, -0.2, 0), 0.14, 0.14, IRON)
    k.beam('worn', (0, y1, 0.5), (0, -0.2, 0), 0.14, 0.14, IRON)
    k.box('worn', -0.12, -0.25, -0.9, 0.12, -0.02, 0.9, IRON, 0.03)
    for z in (-0.75, -0.25, 0.25, 0.75):
        with k.at(0, 0.04, z, 0, 0, math.pi / 2):
            k.lathe('worn', [(0, -0.06), (0.16, -0.06), (0.12, 0), (0.16, 0.06), (0, 0.06)], STEEL, 12)
    quilt(k, -1.15, 1.15, -1.65, 1.65, lambda x, z: y1, 0.18, 9, 0.5, 0.03)
    return k


def pylon():
    """A pylon of the cable car: a lattice mast 24 high with two arms at its top, across x. The ropes lie on the arms at x -2 and 2."""
    k = Kit(95)
    k.whole = 0.5
    k.lattice('worn', (0, 0, 0), (0, 23, 0), 3.4, 3.4, 9, 0.1, 0x8a9094, taper=0.32)
    k.box('worn', -2.9, 23, -0.4, 2.9, 23.5, 0.4, 0x8a9094)
    for s in (-1, 1):
        k.beam('worn', (s * 0.5, 21.4, 0), (s * 2.6, 23.1, 0), 0.14, 0.14, 0x8a9094)
        k.loft('worn', [[(s * 2 - 0.12, 23.72 - 0.09 * z * z, z), (s * 2 + 0.12, 23.72 - 0.09 * z * z, z)] for z in (-1.6, -0.8, 0, 0.8, 1.6)], RED, 0.7, flip=True)
        k.beam('worn', (s * 2, 23.5, -1), (s * 2, 23.6, 1), 0.1, 0.14, 0x8a9094)
    k.box('concrete', -2.2, -1.5, -2.2, 2.2, 0.3, 2.2, 0xb0b4b6)
    quilt(k, -2.9, 2.9, -0.35, 0.35, lambda x, z: 23.5, 0.16, 5, 0.5, 0.02)
    return k


# From the wheel on the roof over the pylon's arms and on up the mountain, in the station's numbers.
ROPE = [(7.5, -19.0), (37.7, -62.0), (118.0, -205.0)]


def ropes():
    k = Kit(96)
    for x in (-18, -14):
        for (ya, za), (yb, zb) in zip(ROPE, ROPE[1:]):
            k.rope('worn', (x, ya, za), (x, yb, zb), 0.25, 0.045 if za > -30 else 0.09, IRON, 4, 6, 0.6)
    return k


def house(kind):
    """A chalet for the slopes across the valley: stone foot, dark boards, deep snow on its roof, light in its windows."""
    k = Kit(97 + kind)
    w, d, h, r = ((5, 4.2, 4.6, 3.0), (4, 5, 3.8, 2.5), (3.2, 3.2, 3, 2.1))[kind]
    k.box('granite', -w, -2, -d, w, 1.6, d, 0xb8c0c6)
    k.box('larch', -w, 1.6, -d, w, h, d, 0x9a6a48)
    out = 1.0
    for s in (-1, 1):
        q = [(-w - out, h - 0.35, s * (d + out)), (w + out, h - 0.35, s * (d + out)), (w + out, h + r, 0), (-w - out, h + r, 0)]
        k.mesh('snow', [(x, y + 0.45, z) for x, y, z in q], [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)])
        k.mesh('planks', q, [(3, 2, 1, 0) if s > 0 else (0, 1, 2, 3)], 0x6a4a34)
        k.mesh('snow', [q[0], q[1], (q[1][0], q[1][1] + 0.45, q[1][2]), (q[0][0], q[0][1] + 0.45, q[0][2])], [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)])
    for s in (-1, 1):
        x = s * w
        k.mesh('larch', [(x, h, -d), (x, h, d), (x, h + r * d / (d + out), 0)], [(0, 1, 2) if s < 0 else (2, 1, 0)], 0x9a6a48)
        X = s * (w + out)
        k.mesh('snow', [(X, h - 0.35, -d - out), (X, h + r, 0), (X, h - 0.35, d + out), (X, h + 0.1, d + out), (X, h + r + 0.45, 0), (X, h + 0.1, -d - out)], [(0, 1, 4, 5) if s < 0 else (5, 4, 1, 0), (1, 2, 3, 4) if s < 0 else (4, 3, 2, 1)])
        with k.at(x, 0, 0, s * math.pi / 2):
            for a in (-d * 0.55, 0, d * 0.55):
                for y in ((0.5, 2.2) if h < 4 else (0.4, 2.3)):
                    k.box('lamp', a - 0.42, y, 0.02, a + 0.42, y + 1.0, 0.04, TINT if (a > 0) == (y < 1) or a == 0 else 0x141a20, skip='lrtbk')
            k.box('timber', -d, 1.9, 0, d, 2.0, 0.7, DEEP)
            k.box('timber', -d, 2.5, 0.62, d, 2.6, 0.7, DEEP)
    for s in (-1, 1):
        with k.at(0, 0, s * d, 0 if s > 0 else math.pi):
            for a in (-w * 0.6, 0, w * 0.6):
                k.box('lamp', a - 0.45, 2.2, 0.02, a + 0.45, 3.2 if h > 3.5 else 2.9, 0.04, TINT if a >= 0 else 0x141a20, skip='lrtbk')
    k.box('granite', w * 0.3, h, -0.4, w * 0.3 + 0.9, h + r + 1.2, 0.5, 0xb8c0c6)
    k.box('snow', w * 0.3 - 0.05, h + r + 1.2, -0.45, w * 0.3 + 0.95, h + r + 1.45, 0.55)
    return k


def frosted():
    """The Range's picture of four firs, side by side, in winter: fuller, colder, and with snow on every bough."""
    im = bpy.data.images.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/props/t/7d4c990729e2.webp'))
    w, h = im.size
    a = np.array(im.pixels[:]).reshape(h, w, 4)[::-1]

    def soft(x, r):
        for ax in (0, 1):
            x = np.moveaxis(x, ax, 0)
            s = np.cumsum(np.concatenate([np.repeat(x[:1], r + 1, 0), x, np.repeat(x[-1:], r, 0)]), 0)
            x = np.moveaxis((s[2 * r + 1:] - s[:-2 * r - 1]) / (2 * r + 1), 0, ax)
        return x
    clump = soft(np.random.default_rng(5).random((h, w)), 3)
    clump = (clump - clump.mean()) / clump.std()
    # Between the boughs it is dark, not empty.
    full = np.maximum(a[..., 3], np.clip((soft(soft(a[..., 3], 5), 5) - 0.4) * 6, 0, 1))
    green = np.where(a[..., 3:] > 0.4, a[..., :3] * (0.6, 0.72, 0.82), (0.05, 0.085, 0.085))
    # A bough with nothing right above it carries snow.
    over = np.mean([np.vstack([np.zeros((n, w)), a[:-n, :, 3]]) for n in (3, 5, 7, 9, 12)], 0)
    lay = np.clip(soft(np.clip((0.62 - over + clump * 0.13) * 3.2, 0, 1) * (a[..., 3] > 0.3), 1) * 1.5, 0, 1)[..., None]
    return np.dstack([green * (1 - lay) + np.array((0.8, 0.86, 0.94)) * lay, full])


def valley():
    """The sides of the valley around the place, from 47 by 31 metres off its middle to 300: snow, grey rock where it is steep, and some four thousand firs."""
    k = Kit(120)
    a, b = fbm(121), fbm(122)

    def ground(x, z):
        d = math.hypot(max(0, abs(x) - 47), max(0, abs(z) - 31))
        # Steep to the north and the south; along the tracks it stays low, so that the peaks far off are seen.
        h = 12 + max(0, abs(z) - 31) * 0.5 + max(0, abs(x) - 47) * 0.16
        return h - 1.2 * max(0, 1 - d / 4) + (a(x * 0.03, z * 0.03) * 13 + b(x * 0.11, z * 0.11) * 2.6) * min(1, d / 40)
    n, rings, rows = 72, [0, 5, 12, 21, 32, 46, 63, 84, 110, 142, 182, 230, 290], []
    cols = []
    for d in rings:
        row, c = [], []
        for i in range(n + 1):
            t = i / n * math.tau
            # A rounded box that grows outward.
            ux, uz = math.cos(t), math.sin(t)
            e = min(47 / max(1e-6, abs(ux)), 31 / max(1e-6, abs(uz)))
            x, z = ux * e, uz * e
            f = math.hypot(x, z)
            x, z = x + x / f * d, z + z / f * d
            row.append((x, ground(x, z), z))
            r = 0.5 + 0.5 * b(x * 0.16, z * 0.16)
            c.append((0.80, 0.85, 0.93) if r < 0.82 else (0.30, 0.33, 0.38))
        rows.append(row)
        cols.append(c)
    k.loft('snow', rows, cols=cols, flip=False)
    # Firs from afar are cards that look toward the place, each a quarter of the picture: how high and how wide.
    k.pics['firs'] = frosted()
    kinds = ((13.8, 6.6), (11.1, 4.6), (12.7, 5.5), (8.5, 4.8))
    done = 0
    while done < 4400:
        t, d = k.rnd.random() * math.tau, 3 + 230 * k.rnd.random() ** 1.5
        ux, uz = math.cos(t), math.sin(t)
        e = min(47 / max(1e-6, abs(ux)), 31 / max(1e-6, abs(uz)))
        x, z = ux * (e + d), uz * (e + d)
        y = ground(x, z)
        if a(x * 0.05 + 3, z * 0.05) < -0.25 + 0.6 * k.rnd.random() - 0.4 or y > 105 or (abs(x - 16) < 7 and z > 0):
            continue
        done += 1
        i, size, shade = k.rnd.randrange(4), 0.75 + 0.5 * k.rnd.random(), 0.6 + 0.4 * k.rnd.random()
        h, w = kinds[i][0] * size, kinds[i][1] * size / 2
        # Turned a little out of line, or the whole slope would catch the sun as one.
        q = math.atan2(-z, -x) + (k.rnd.random() - 0.5) * 0.9
        sx, sz = -math.sin(q) * w, math.cos(q) * w
        u = [i / 4 + 0.004, i / 4 + 0.246][::1 if k.rnd.random() < 0.5 else -1]
        k.mesh('firs', [(x + sx, y - 0.7, z + sz), (x - sx, y - 0.7, z - sz), (x - sx, y - 0.7 + h, z - sz), (x + sx, y - 0.7 + h, z + sz)], [(0, 1, 2, 3)], uv=[(u[0], 0.002), (u[1], 0.002), (u[1], 0.998), (u[0], 0.998)], cols=[(shade,) * 3] * 4)
    return k


def bank(seed):
    """Snow that somebody shovelled aside: 4 long, 0.9 deep, up to 0.45 high, its back to a wall at z 0."""
    k = Kit(seed)
    n = fbm(seed)
    rows = []
    for i in range(15):
        x = -2 + 4 * i / 14
        end = min(1, (2 - abs(x)) / 0.55) ** 0.6
        rows.append([(x, max(-0.03, h * end * (1 + 0.5 * n(x * 1.6, z * 2)) - 0.03 * (h == 0)), z * (0.75 + 0.25 * end) * (1 + 0.16 * n(x * 1.3, 3))) for h, z in ((0, -0.02), (0.34, -0.02), (0.4, 0.14), (0.36, 0.34), (0.2, 0.6), (0.06, 0.84), (0, 0.98))])
    k.loft('snow', rows)
    return k


MODELS = {'hd_rock_a': lambda: rock(201), 'hd_rock_b': lambda: rock(205), 'hd_portal': portal, 'hd_bus': bus, 'hd_snowcat': snowcat, 'hd_logpile': logpile, 'hd_snowshed': snowshed, 'hd_hut': lambda: hut(0), 'hd_stall': lambda: hut(1), 'hd_hut_in': lambda: inside(0), 'hd_stall_in': lambda: inside(1),
          'hd_trunks': trunks, 'hd_cart': cart, 'hd_seat': seat, 'hd_grit': grit, 'hd_sleepers': sleepers, 'hd_kiosk': kiosk, 'hd_papers': papers, 'hd_desk': desk, 'hd_bar': bar, 'hd_buffet': buffet, 'hd_rack': rack, 'hd_rackgoods': rackgoods, 'hd_motor': motor, 'hd_lamp': lamp,
          'hd_pendant': pendant, 'hd_wheelamp': wheelamp, 'hd_clock': hallclock, 'hd_hour': lambda: hand(0.62, 0.055), 'hd_minute': lambda: hand(0.9, 0.036), 'hd_cabin': cabin, 'hd_pylon': pylon, 'hd_ropes': ropes,
          'hd_house_a': lambda: house(0), 'hd_house_b': lambda: house(1), 'hd_house_c': lambda: house(2), 'hd_table': table, 'hd_sofa': lambda: sofa(1.9), 'hd_armchair': lambda: sofa(0.95), 'hd_stove': stove, 'hd_skis': skis, 'hd_valley': valley, 'hd_bank_a': lambda: bank(301), 'hd_bank_b': lambda: bank(302)}
if __name__ == '__main__':
    main(MODELS)
