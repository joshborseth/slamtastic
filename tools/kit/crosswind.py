"""Crosswind's own pieces: the transport plane one runs through, the roof of its hangar, and the fence around the field.

blender -b --factory-startup -P tools/kit/crosswind.py -- [name ...]
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import Kit, V, main  # noqa: E402
from dock import DARK, LAMP, STEEL, WHITE, hazard  # noqa: E402

NAVY, SIGNAL, PALE, OLIVE, CONC, RED = 0x1d3a66, 0xd8501c, 0xd9dcd6, 0x8a8f84, 0xcfcabc, 0x9c2f22

# ---- The plane. Its nose looks to -z. Half of what one sees when it is cut across, from the belly to the back. ----
SKIN = [(0, 0.42), (0.9, 0.45), (1.5, 0.62), (1.85, 1.0), (2.0, 1.6), (2.05, 2.2), (2.0, 2.7), (1.86, 3.1), (1.5, 3.6), (0.9, 3.95), (0, 4.1)]
ROOM = [(1.62, 1.0), (1.66, 1.8), (1.66, 2.6), (1.5, 3.2), (1.1, 3.46), (0, 3.55)]
# The hold from the wall of the cockpit to the head of the ramp, the foot of the ramp, the doors on both sides.
FRONT, HEAD, FOOT, DOOR, END = -8.5, 1.0, 5.5, (-6.6, -5.2), 9.6


def above(half, low, n):
    """The part of a profile above a height, as `n` points from there to the top."""
    pts = []
    for (x0, y0), (x1, y1) in zip(half, half[1:]):
        if y1 <= low:
            continue
        if y0 < low:
            t = (low - y0) / (y1 - y0)
            pts.append((x0 + (x1 - x0) * t, low))
        elif not pts:
            pts.append((x0, y0))
        pts.append((x1, y1))
    far = [0]
    for a, b in zip(pts, pts[1:]):
        far.append(far[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
    out = []
    for i in range(n):
        d = far[-1] * i / (n - 1)
        j = max(1, next((j for j, f in enumerate(far) if f >= d - 1e-9), len(far) - 1))
        t = (d - far[j - 1]) / max(1e-9, far[j] - far[j - 1])
        out.append(tuple(pts[j - 1][c] + (pts[j][c] - pts[j - 1][c]) * t for c in (0, 1)))
    return out


def both(half, z):
    """From one lower edge over the back to the other."""
    return [(-x, y, z) for x, y in half] + [(x, y, z) for x, y in half[-2::-1]]


def skin(k, rows, look, flip=False):
    """A skin over rows of points. `look(i, j)` says surface and paint of a patch, or None for a hole."""
    w, pts, by = len(rows[0]), [p for r in rows for p in r], {}
    for i in range(len(rows) - 1):
        for j in range(w - 1):
            what = look(i, j)
            if what:
                a = i * w + j
                q = (a, a + 1, a + w + 1, a + w)
                by.setdefault(what, []).append(q[::-1] if flip else q)
    uv = [((pts[n][2]) / 2, (n % w) * 0.45) for n in range(len(pts))]
    for (mat, col), faces in by.items():
        k.mesh(mat, pts, faces, col, None, True, uv)


def plane():
    k = Kit(911)
    k.light, k.whole = True, 0.84
    n = len(SKIN)

    # Nose and hold: rings from the belly around to the belly.
    def ring(z, wide=1.0, tall=1.0, mid=2.26, drop=0.0):
        half = [(x * wide, mid + (y - 2.26) * tall - drop) for x, y in SKIN]
        return both(half, z)
    nose = [(-12.5, 0.02, 0.02, 1.75), (-12.35, 0.24, 0.2, 1.76), (-11.95, 0.45, 0.4, 1.82), (-11.3, 0.66, 0.6, 1.92), (-10.7, 0.8, 0.74, 2.02), (-9.9, 0.92, 0.9, 2.16), (-9.1, 0.99, 0.985, 2.25)]
    zs = [-8.5, -7.6, DOOR[0], DOOR[1], -4.2, -3.2, -2.2, -1.2, -0.2, HEAD]
    rows = [ring(*r) for r in nose] + [ring(z) for z in zs]
    z_of = [r[0] for r in nose] + zs

    def look(i, j):
        z, h = (z_of[i] + z_of[i + 1]) / 2, min(j, 2 * n - 3 - j)
        if DOOR[0] < z < DOOR[1] and 3 <= h <= 5:
            return None
        # A dark nose, a stripe along the side, a white back.
        if z < -12.0:
            return 'worn', DARK
        if h == 5:
            return 'worn', SIGNAL
        return 'worn', PALE if h >= 6 else NAVY if h <= 2 else PALE
    skin(k, rows, look, True)

    # The panes of the cockpit lie on that skin: `z` along it, `h` up the points of its half, both anywhere between two.
    def on(s, z, h, out=0.014):
        i = max(1, next(i for i, v in enumerate(z_of) if v >= z - 1e-9))
        t, j = (z - z_of[i - 1]) / (z_of[i] - z_of[i - 1]), min(int(h), n - 2)
        a, b = ([r[j][c] + (r[j + 1][c] - r[j][c]) * (h - j) for c in (0, 1)] for r in (rows[i - 1], rows[i]))
        x, y = (a[c] + (b[c] - a[c]) * t for c in (0, 1))
        d = math.hypot(x, y - 2.0) or 1
        return s * -(x + x / d * out), y + (y - 2.0) / d * out, z - out * 0.6
    for s in (-1, 1):
        for (z0, z1, z2, z3), (h0, h1) in [((-10.72, -10.12, -10.72, -10.12), (8.12, 9.82)), ((-10.64, -10.04, -10.56, -9.96), (6.35, 7.95)), ((-9.94, -9.3, -9.86, -9.42), (6.35, 7.75))]:
            g, pts = 6, []
            for a in range(g + 1):
                for c in range(g + 1):
                    u, v = a / g, c / g
                    lo, hi = z0 + (z1 - z0) * u, z2 + (z3 - z2) * u
                    pts.append(on(s, lo + (hi - lo) * v, h0 + (h1 - h0) * v))
            q = [(a * (g + 1) + c, a * (g + 1) + c + 1, (a + 1) * (g + 1) + c + 1, (a + 1) * (g + 1) + c) for a in range(g) for c in range(g)]
            k.mesh('glass', pts, [f if s > 0 else f[::-1] for f in q], 0x23414c, None, True)

    # Over the ramp the skin is a roof whose edges climb toward the tail.
    m, steps = 9, 9
    level = lambda z: 1.0 + 2.1 * (z - HEAD) / (FOOT - HEAD)
    aft = [HEAD + (FOOT - HEAD) * i / steps for i in range(steps + 1)]
    outer = [both(above(SKIN, level(z), m), z) for z in aft]
    inner = [both(above(ROOM, level(z), m), z) for z in aft]
    skin(k, outer, lambda i, j: ('worn', SIGNAL if min(j, 2 * m - 3 - j) == 0 and i < 4 else PALE), True)
    skin(k, inner, lambda i, j: ('worn', OLIVE))
    for s in (0, -1):
        a, b = [r[s] for r in outer], [r[s] for r in inner]
        for i in range(steps):
            q = [a[i], a[i + 1], b[i + 1], b[i]]
            k.mesh('worn', q, [(0, 1, 2, 3) if s else (3, 2, 1, 0)], SIGNAL)
    # The lining of the hold, with holes where the doors are, and what lies between lining and skin there.
    room = [FRONT, -7.6, DOOR[0], DOOR[1], -4.2, -3.2, -2.2, -1.2, -0.2, HEAD]
    lining = [both(ROOM, z) for z in room]
    r = len(ROOM)
    skin(k, lining, lambda i, j: None if room[i] == DOOR[0] and min(j, 2 * r - 3 - j) <= 1 else ('worn', OLIVE))
    for s in (-1, 1):
        for z in DOOR:
            k.beam('worn', (s * 1.98, 0.98, z), (s * 1.98, 2.72, z), 0.1, 0.5, SIGNAL, up=(0, 0, 1))
            k.box('worn', s * 1.6, 1.0, z - 0.05, s * 2.06, 2.7, z + 0.05, SIGNAL)
        k.box('worn', s * 1.58, 2.6, DOOR[0], s * 2.06, 2.72, DOOR[1], SIGNAL)
        k.box('tread', s * 1.6, 0.9, DOOR[0], s * 2.06, 1.0, DOOR[1], STEEL)
        k.box('worn', s * 2.0, 0.86, DOOR[0] - 0.05, s * 2.12, 0.99, DOOR[1] + 0.05, 0xe8b020)
    # Floor with rollers, ribs, the wall to the cockpit with its door.
    k.box('tread', -1.62, 0.86, FRONT, 1.62, 1.0, HEAD, 0x8b928f)
    for x in (-1.0, -0.36, 0.36, 1.0):
        k.box('worn', x - 0.05, 1.0, FRONT + 0.4, x + 0.05, 1.012, HEAD, STEEL)
    k.box('worn', -1.66, 1.0, FRONT - 0.1, 1.66, 3.55, FRONT, OLIVE)
    k.box('worn', -0.42, 1.0, FRONT, 0.42, 2.9, FRONT + 0.03, 0x5d625a, 0.01)
    k.box('worn', 0.24, 1.9, FRONT + 0.03, 0.32, 2.05, FRONT + 0.08, STEEL)
    for x in (-1.05, 1.05):
        k.box('worn', x - 0.3, 1.9, FRONT, x + 0.3, 2.7, FRONT + 0.12, 0x474c46, 0.02)
        for i in range(4):
            k.box('lamp', x - 0.2 + i * 0.12, 2.5, FRONT + 0.12, x - 0.15 + i * 0.12, 2.55, FRONT + 0.125, 0x7fd06a if i % 2 else 0xffb030)
    for z in (-7.6, -6.7, -5.1, -4.2, -3.2, -2.2, -1.2, -0.2, 0.9):
        half = [(x * 0.965, y - 0.03) for x, y in ROOM]
        pts = [V(*p) for p in both(half, z)]
        for a, b in zip(pts, pts[1:]):
            k.beam('worn', a, b, 0.09, 0.07, 0x6c7268, up=(0, 0, 1))
    # Webbing seats folded up against the sides, a rail for the static lines, lamps.
    for s in (-1, 1):
        for i in range(4):
            z = -4.1 + i * 1.0
            k.box('canvas', s * 1.575, 1.5, z + 0.08, s * 1.62, 2.5, z + 0.84, RED, 0.01)
        k.tube('worn', [(s * 0.9, 3.36, FRONT), (s * 0.9, 3.36, HEAD)], 0.025, STEEL, 6)
        k.tube('worn', [(s * 1.42, 3.1, FRONT), (s * 1.42, 3.1, HEAD)], 0.04, 0xd8b23a, 6)
    for z in (-7.2, -4.7, -2.7, -0.7):
        k.box('lamp', -0.32, 3.47, z - 0.07, 0.32, 3.52, z + 0.07, LAMP)

    # The ramp, let down to the ground.
    a = math.atan2(1.0, FOOT - HEAD)
    k.mesh('tread', [(-1.6, 1.0, HEAD), (1.6, 1.0, HEAD), (1.6, 0.015, FOOT + 0.06), (-1.6, 0.015, FOOT + 0.06)], [(3, 2, 1, 0)], 0x8b928f)
    k.mesh('worn', [(-1.6, 0.8, HEAD), (1.6, 0.8, HEAD), (1.6, 0.0, FOOT - 0.4), (-1.6, 0.0, FOOT - 0.4)], [(0, 1, 2, 3)], NAVY)
    for s in (-1, 1):
        q = [(s * 1.6, 1.0, HEAD), (s * 1.6, 0.015, FOOT + 0.06), (s * 1.6, 0.0, FOOT - 0.4), (s * 1.6, 0.8, HEAD)]
        k.mesh('worn', q, [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)], 0xe8b020)
        # What it hangs from.
        k.tube('worn', [(s * 1.5, 2.95, HEAD + 0.6), (s * 1.5, 0.42, HEAD + 2.7)], 0.05, STEEL, 8)
        k.box('worn', s * 1.36, 1.0 - 0.02, HEAD, s * 1.44, 1.012, HEAD + 0.02, STEEL)
    for i in range(12):
        z = HEAD + 0.3 + i * 0.36
        y = 1.0 - (z - HEAD) * math.tan(a)
        k.box('worn', -1.2, y - 0.02, z, 1.2, y + 0.018, z + 0.04, STEEL)

    # The tail: closed from below, up to a thin end.
    base = above(SKIN, 3.1, 7)
    rows, tail = [], [(FOOT, 1.0, 1.0, 0), (6.6, 0.9, 0.95, 0.12), (7.8, 0.66, 0.85, 0.32), (8.9, 0.36, 0.7, 0.6), (END, 0.1, 0.4, 0.95)]
    for z, wide, tall, up in tail:
        rows.append(both([(x * wide, 3.1 + up + (y - 3.1) * tall) for x, y in base], z))
    skin(k, rows, lambda i, j: ('worn', SIGNAL if i >= 1 else PALE), True)
    for i in range(len(rows) - 1):
        a0, a1, b0, b1 = rows[i][0], rows[i][-1], rows[i + 1][0], rows[i + 1][-1]
        k.mesh('worn', [a0, a1, b1, b0], [(0, 1, 2, 3)], SIGNAL if i else PALE)
    e = rows[-1]
    k.mesh('worn', e, [tuple(range(len(e)))[::-1]], SIGNAL)
    k.mesh('worn', [(-1.62, 3.1, FOOT), (1.62, 3.1, FOOT), (1.1, 3.5, FOOT), (-1.1, 3.5, FOOT)], [(3, 2, 1, 0)], OLIVE)

    def wing(p, q, col, tip=None, up=False):
        """A wing from section p to section q: each (place across, z in front, z behind, height, thickness)."""
        def cut(s):
            x, z0, z1, y, t = s
            c, prof = z1 - z0, [(0, 0), (0.08, 0.5), (0.3, 0.72), (0.65, 0.42), (1, 0.02), (0.65, -0.2), (0.3, -0.28), (0.08, -0.24)]
            return [(y + v * t, x, z0 + u * c) if up else (x, y + v * t, z0 + u * c) for u, v in prof]
        a, b = cut(p), cut(q)
        w = len(a)
        flip = (q[0] < p[0]) != up
        fs = [(i, (i + 1) % w, (i + 1) % w + w, i + w) for i in range(w)]
        k.mesh('worn', a + b, [f[::-1] if flip else f for f in fs], col, None, True)
        k.mesh('worn', b, [tuple(range(w))[::-1] if flip else tuple(range(w))], tip or col)
    for s in (-1, 1):
        wing((0, -5.9, -1.9, 4.12, 0.62), (s * 6.2, -5.7, -2.2, 4.2, 0.5), PALE)
        wing((s * 6.2, -5.7, -2.2, 4.2, 0.5), (s * 11.6, -5.0, -2.7, 4.3, 0.3), PALE)
        wing((s * 11.6, -5.0, -2.7, 4.3, 0.3), (s * 13.2, -4.7, -2.9, 4.33, 0.2), SIGNAL)
        k.box('lamp', s * 13.16, 4.28, -4.5, s * 13.3, 4.4, -4.2, 0x35d060 if s > 0 else 0xff3020, 0.02)
        # Its engine, with six blades at rest.
        x, y = s * 5.4, 3.86
        prof = [(-8.15, 0.3), (-7.9, 0.5), (-7.2, 0.6), (-5.8, 0.62), (-4.2, 0.5), (-3.0, 0.26)]
        ringed = [[(x + math.cos(t) * r0, y + math.sin(t) * r0 * 1.05, z) for t in (i / 16 * math.tau for i in range(17))] for z, r0 in prof]
        skin(k, ringed, lambda i, j: ('worn', SIGNAL if i == 1 else PALE if i > 1 else DARK), False)
        k.mesh('worn', ringed[0][:-1], [tuple(range(16))[::-1]], DARK)
        k.mesh('worn', ringed[-1][:-1], [tuple(range(16))], DARK)
        cone = [[(x + math.cos(t) * r0, y + math.sin(t) * r0, z) for t in (i / 12 * math.tau for i in range(13))] for z, r0 in ((-8.75, 0.03), (-8.6, 0.16), (-8.2, 0.25))]
        skin(k, cone, lambda i, j: ('worn', SIGNAL), False)
        for i in range(6):
            t = (i + 0.5) / 6 * math.tau
            c, d = math.cos(t), math.sin(t)
            at = lambda r0, side, z: (x + c * r0 - d * side, y + d * r0 + c * side, z)
            q = [at(0.2, -0.07, -8.42), at(0.2, 0.07, -8.32), at(0.9, 0.14, -8.3), at(1.55, 0.1, -8.34), at(1.62, 0, -8.36), at(1.55, -0.1, -8.38), at(0.9, -0.14, -8.44)]
            for d0, f in ((-0.008, tuple(range(7))), (0.008, tuple(range(7))[::-1])):
                k.mesh('worn', [(a0, b0, c0 + d0) for a0, b0, c0 in q], [f], DARK)
            q = [at(1.42, 0.112, -8.33), at(1.55, 0.1, -8.34), at(1.62, 0, -8.36), at(1.55, -0.1, -8.38), at(1.42, -0.112, -8.39)]
            k.mesh('worn', [(a0, b0, c0 - 0.014) for a0, b0, c0 in q], [tuple(range(5))], 0xe8b020)
            k.mesh('worn', [(a0, b0, c0 + 0.014) for a0, b0, c0 in q], [tuple(range(5))[::-1]], 0xe8b020)
        # The pod its wheels fold into, and the wheels.
        pod = [(-4.1, 0.1, 0.12), (-3.8, 0.45, 0.32), (-3.2, 0.72, 0.46), (-0.4, 0.72, 0.46), (0.3, 0.45, 0.32), (0.8, 0.08, 0.1)]
        ringed = [[(s * (1.72 + max(0, math.cos(t)) * wide), 0.96 + math.sin(t) * tall, z) for t in (-math.pi / 2 + i / 10 * math.pi for i in range(11))] for z, wide, tall in pod]
        skin(k, ringed, lambda i, j: ('worn', NAVY if j < 5 else PALE), s < 0)
        for z in (-2.7, -1.1):
            with k.at(s * 2.06, 0.42, z, 0, 0, math.pi / 2):
                k.lathe('worn', [(0, -0.17), (0.2, -0.17), (0.22, -0.15), (0.38, -0.16), (0.42, -0.1), (0.42, 0.1), (0.38, 0.16), (0.22, 0.15), (0.2, 0.17), (0, 0.17)], 0x232628, 16)
            k.beam('worn', (s * 2.06, 0.42, z), (s * 1.95, 1.0, z), 0.14, 0.14, STEEL)
        # The stabiliser.
        wing((s * 0.15, 7.3, 9.5, 4.28, 0.3), (s * 4.4, 7.9, 9.4, 4.36, 0.16), SIGNAL)
    # The fin.
    wing((4.3, 5.9, 9.5, 0, 0.42), (8.3, 7.9, 9.7, 0, 0.2), SIGNAL, WHITE, up=True)
    # Nose wheels.
    k.beam('worn', (0, 0.4, -10.0), (0, 1.3, -10.0), 0.14, 0.14, STEEL)
    for x in (-0.24, 0.24):
        with k.at(x, 0.34, -10.0, 0, 0, math.pi / 2):
            k.lathe('worn', [(0, -0.12), (0.16, -0.12), (0.3, -0.12), (0.34, -0.07), (0.34, 0.07), (0.3, 0.12), (0.16, 0.12), (0, 0.12)], 0x232628, 14)
    # Its name on both sides, large enough to read from the runway.
    k.text('CROSSWIND', 0.44, 2.06, 1.98, -1.4, math.pi / 2, NAVY)
    k.text('CROSSWIND', 0.44, -2.06, 1.98, -1.4, -math.pi / 2, NAVY)
    k.grime(1.2, 0.72)
    return k


def roof():
    """The hangar's roof: an arch of folded sheet on steel ribs, with panes let in, and both gables. 30 wide (x), 15.5 deep (z from 0), its edge 5 high."""
    k = Kit(912)
    k.light, k.whole = True, 0.72
    HALF, EDGE, RISE, DEEP = 15.0, 5.0, 3.6, 15.5
    R = (HALF ** 2 + RISE ** 2) / (2 * RISE)
    high = lambda x: EDGE + RISE - R + math.sqrt(R * R - x * x)
    n = 24
    xs = [-HALF - 0.35 + (2 * HALF + 0.7) * i / n for i in range(n + 1)]
    y = lambda x: high(max(-HALF, min(HALF, x))) - max(0, abs(x) - HALF) * 0.5
    # Skin above and below. Panes let light in, three bands across the arch.
    bands = [(-0.5, 3.0, 0), (3.0, 4.2, 1), (4.2, 7.2, 0), (7.2, 8.4, 1), (8.4, 11.4, 0), (11.4, 12.6, 1), (12.6, 15.9, 0)]
    for z0, z1, pane in bands:
        for i in range(n):
            a, b = xs[i], xs[i + 1]
            glass = pane and 4 <= i < n - 4 and i % 4 != 3
            if glass:
                # From below they are bright with the sky.
                for lift, order, mat, col in ((0.10, (0, 1, 2, 3), 'glass', 0x9fc4cc), (0.04, (3, 2, 1, 0), 'lamp', 0x5d7078)):
                    k.mesh(mat, [(a, y(a) + lift, z1), (b, y(b) + lift, z1), (b, y(b) + lift, z0), (a, y(a) + lift, z0)], [order], col)
                k.beam('worn', (a, y(a) + 0.07, z0), (a, y(a) + 0.07, z1), 0.06, 0.1, NAVY)
                k.beam('worn', (b, y(b) + 0.07, z0), (b, y(b) + 0.07, z1), 0.06, 0.1, NAVY)
                continue
            for lift, order in ((0.12, (0, 1, 2, 3)), (0.0, (3, 2, 1, 0))):
                k.mesh('corrugated', [(a, y(a) + lift, z1), (b, y(b) + lift, z1), (b, y(b) + lift, z0), (a, y(a) + lift, z0)], [order], 0x9fb0b4 if lift else 0xc4c9c2)
    for z in (-0.5, 15.9):
        for i in range(n):
            a, b = xs[i], xs[i + 1]
            q = [(a, y(a) - 0.05, z), (b, y(b) - 0.05, z), (b, y(b) + 0.2, z), (a, y(a) + 0.2, z)]
            k.mesh('worn', q, [(0, 1, 2, 3), (3, 2, 1, 0)], SIGNAL)
    for s in (-1, 1):
        k.box('worn', s * (HALF + 0.3), EDGE - 0.4, -0.5, s * (HALF + 0.42), EDGE - 0.1, 15.9, SIGNAL)
    # Ribs, each a girder that follows the arch, tied to its neighbours.
    for z in (0.7, 3.6, 7.8, 11.9, 14.8):
        m = 14
        up = [V(-HALF + 0.3 + (2 * HALF - 0.6) * i / m, 0, z) for i in range(m + 1)]
        top = [V(p.x, high(p.x) - 0.08, z) for p in up]
        low = [V(p.x * 0.985, high(p.x) - 0.62, z) for p in up]
        for a, b in zip(top, top[1:]):
            k.beam('worn', a, b, 0.14, 0.09, NAVY)
        for a, b in zip(low, low[1:]):
            k.beam('worn', a, b, 0.12, 0.08, NAVY)
        for i in range(m):
            k.beam('worn', low[i], top[i + 1] if i % 2 else top[i], 0.06, 0.06, NAVY, caps=False)
            k.beam('worn', low[i + 1] if i % 2 == 0 else low[i], top[i] if i % 2 == 0 else top[i + 1], 0.06, 0.06, NAVY, caps=False)
    for x in (-10, -5, 0, 5, 10):
        k.beam('worn', (x, high(x) - 0.1, 0.1), (x, high(x) - 0.1, 15.4), 0.09, 0.12, 0x33506f)
    # Gables: what is above the walls at both ends.
    for z0, z1 in ((0.0, 0.3), (15.2, 15.5)):
        for i in range(n):
            a, b = max(-HALF, xs[i]), min(HALF, xs[i + 1])
            if b <= a:
                continue
            front = [(a, EDGE, z1), (b, EDGE, z1), (b, high(b), z1), (a, high(a), z1)]
            k.mesh('corrugated', front, [(0, 1, 2, 3)], 0xd6d8cf)
            k.mesh('corrugated', [(p[0], p[1], z0) for p in front], [(3, 2, 1, 0)], 0xd6d8cf)
        k.box('worn', -HALF, EDGE - 0.02, z0 - 0.04, HALF, EDGE + 0.16, z1 + 0.04, NAVY)
    k.text('HANGAR 2', 1.5, 0, 6.75, -0.01, math.pi, NAVY)
    # Lamps under the ridge.
    for z in (3.6, 11.9):
        for x in (-8, 0, 8):
            k.tube('worn', [(x, high(x) - 0.6, z), (x, 6.3, z)], 0.02, DARK, 4)
            k.lathe('worn', [(0.36, 6.0), (0.4, 6.0), (0.4, 6.0), (0.12, 6.3), (0.06, 6.35)], NAVY, 14, x=x, z=z)
            k.lathe('lamp', [(0, 5.97), (0.2, 5.98), (0.35, 6.02)], LAMP, 12, x=x, z=z)
    return k


def fence():
    """Three metres of the fence around the field: a low wall, posts that lean outward (-z) at the top, and wires one looks through."""
    k = Kit(913)
    k.light, k.whole = True, 0.8
    k.box('slabwall', -1.5, 0, -0.16, 1.5, 0.95, 0.16, CONC, 0.03)
    k.box('slabwall', -1.5, 0, -0.3, 1.5, 0.22, 0.3, CONC, 0.03)
    for x in (-1.5, 1.5):
        a, b = (x, x + 0.05) if x < 0 else (x - 0.05, x)
        k.box('worn', a, 0.95, -0.06, b, 3.4, 0.06, NAVY)
        k.beam('worn', ((a + b) / 2, 3.38, 0), ((a + b) / 2, 3.95, -0.4), 0.05, 0.1, NAVY)
    for i in range(7):
        y = 1.22 + i * 0.36
        k.box('worn', -1.5, y - 0.014, -0.014, 1.5, y + 0.014, 0.014, 0xaab4b6)
    for i in range(3):
        k.box('worn', -1.5, 3.5 + i * 0.19 - 0.01, -0.1 - i * 0.14, 1.5, 3.5 + i * 0.19 + 0.01, -0.08 - i * 0.14, 0xaab4b6)
    k.box('worn', -1.5, 0.95, -0.05, 1.5, 1.0, 0.05, NAVY)
    k.grime(0.5, 0.7)
    return k


main({'cw_plane': plane, 'cw_roof': roof, 'cw_fence': fence})
