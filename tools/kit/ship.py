"""The ship in Drydock, in pieces that keep the map's own places: its side runs along z = -23.6 from x = -19 to 19, bow to the west.

blender -b --factory-startup -P tools/kit/ship.py -- [name ...]
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import Kit, V, fbm, lin, main  # noqa: E402

HULL, BAND, BOOT, WHITE, DECK, DARK, ORANGE = 0xe4ddcb, 0x0f6f78, 0x7f3022, 0xeae6da, 0x3f6d62, 0x20262a, 0xf0681c
SIDE, MID, BACK, KEEL, TOP = -23.6, -27.6, -31.6, -5.0, 5.2
BOW, STERN = -43.0, 27.0


def width(x, y):
    """How far the skin stands from the middle line at a height: straight between x -19 and 19, a sharp bow that flares, a round stern."""
    full = SIDE - MID
    up = max(0, min(1.6, (y + 1.7) / 7))
    if x < -19:
        t = min(1, (-19 - x) / (-19 - BOW) / stem(y))
        return full * (1 - t ** (1.55 + 1.5 * up)) ** (0.9 - 0.22 * min(1, up)) + 0.02
    if x > 19:
        t = (x - 19) / (STERN - 19)
        low = max(0, min(1, (1.2 - y) / 6))
        return full * max(0, 1 - (0.16 + 0.8 * low) * t ** 2.4)
    return full


def stem(y):
    """How far forward the bow reaches at a height, 1 at the deck: it leans out over the water."""
    return 0.7 + 0.3 * max(0, min(1, (y + 1.7) / 9)) ** 0.8


def along(x, y):
    """For the bow: the same share of the way to the stem at every height, so the skin ends in a clean edge."""
    return x if x >= -19 else -19 + (x + 19) * stem(y)


def sheer(x):
    """The edge of the deck climbs toward the bow."""
    return TOP + (1.0 if x < -19 else 0) * 0 + max(0, (-19 - x) / 24) ** 1.6 * 3.4


def skin(k, x0, x1, nx, s):
    n1, n2 = fbm(5), fbm(9)
    xs = [x0 + (x1 - x0) * i / nx for i in range(nx + 1)]
    levels = [KEEL, -3.4, -1.9, -1.2, -0.4, 0.4, 0.9, 1.05, 1.2, 1.7, 2.6, 3.4, 4.2, 4.8, 5.2]
    rows, cols, wh = [], [], []
    boot, hull, prime = lin(BOOT), lin(HULL), lin(0x9c3b22)
    for y0 in levels:
        row, crow, wrow = [], [], []
        for x in xs:
            y = y0 if y0 < 1.3 else 1.2 + (y0 - 1.2) * (sheer(x) - 1.2) / (TOP - 1.2)
            x = along(x, y)
            row.append((x, y, MID + s * width(x, y)))
            a = 0.5 + 0.5 * n1(x * 0.35, y * 0.5)
            slime = max(0, min(1, (-0.9 - y) / 0.9))
            if y0 < 1.0:
                c = [boot[i] * (1 - 0.75 * slime) + (0.012, 0.035, 0.016)[i] * slime for i in range(3)]
                q = 0.72 - 0.35 * slime - 0.25 * a
            else:
                # Where the yard has begun to paint: patches of red lead with straight edges.
                c, q = list(hull), 0.9 - 0.3 * max(0, a - 0.45)
            crow.append((c[0], c[1], c[2]))
            wrow.append(q)
        rows.append(row)
        cols.append(crow)
        wh.append(wrow)
    # Two skins, so the line between the colours stays sharp.
    cut = levels.index(1.05)
    k.loft('worn', rows[:cut + 1], cols=[[tuple(c) for c in r] for r in cols[:cut] + [cols[cut - 1]]], wholes=wh[:cut] + [wh[cut - 1]], flip=s < 0, col=BOOT)
    k.loft('worn', rows[cut:], cols=[cols[cut + 1]] + cols[cut + 1:], wholes=[wh[cut + 1]] + wh[cut + 1:], flip=s < 0, col=HULL)
    return xs


def belt(k, xs, s, y0, y1, out, col, whole=0.75, at=lambda x: 0):
    """A band that follows the skin."""
    def put(x, y):
        return along(x, y), y, MID + s * (width(along(x, y), y) + out)
    lo, hi = ([put(x, at(x) + y) for x in xs] for y in (y0, y1))
    k.loft('worn', [lo, hi], col, whole, flip=s < 0)
    if out > 0.02:
        for a, up in ((hi, True), (lo, False)):
            inner = [(p[0], p[1], p[2] - s * out) for p in a]
            k.loft('worn', [a, inner] if up else [inner, a], col, whole, flip=s < 0)


def side():
    """The wall players run along: plates, seams, letters, draught marks, streaks, fenders, a rope ladder, pipes that weep."""
    k = Kit(3)
    k.light = True
    skin(k, -19, 19, 40, 1)
    xs = [-19 + i for i in range(39)]
    z = SIDE
    belt(k, xs, 1, -0.03, 0.03, 0.05, 0xd9d2c0, 0.7, lambda x: 4.35)
    belt(k, xs, 1, 0, 0.16, 0.003, WHITE, 0.72, lambda x: 1.05)
    # Seams of the plates: a bead of weld along and up.
    for y in (0.35, 2.05, 3.2):
        k.beam('worn', (-19, y, z + 0.004), (19, y, z + 0.004), 0.018, 0.03, HULL if y > 1 else BOOT, whole=0.55, caps=False)
    for i in range(12):
        x = -17.4 + i * 3.15
        for a, b in ((1.05, 2.05), (2.05, 3.2), (3.2, 5.2)):
            dx = 1.4 if a == 2.05 else 0
            k.beam('worn', (x + dx, a, z + 0.004), (x + dx, b, z + 0.004), 0.018, 0.03, HULL, whole=0.5, caps=False, up=(0, 0, 1))
        k.beam('worn', (x, -1.8, z + 0.004), (x, 1.05, z + 0.004), 0.018, 0.03, BOOT, whole=0.45, caps=False, up=(0, 0, 1))
    # The rubbing strake: half a pipe, dented and rusty.
    k.tube('worn', [(-19.05, 4.78, z + 0.02), (19.05, 4.78, z + 0.02)], 0.11, 0x2a5f66, 8, 0.6)
    # The bulwark above the deck, with holes for water and mooring lines.
    k.box('worn', -19.05, TOP - 0.02, z - 0.03, 19.05, 6.1, z + 0.01, BAND, whole=0.82)
    k.box('worn', -19.05, 6.08, z - 0.12, 19.05, 6.16, z + 0.05, WHITE, 0.02, 0.7)
    for i in range(20):
        x = -18 + i * 1.9
        k.box('worn', x - 0.03, TOP, z - 0.28, x + 0.03, 6.08, z - 0.03, BAND, whole=0.8)
    for x in (-14.6, -5.1, 4.4, 13.9):
        k.box('plate', x - 0.32, 5.26, z + 0.0125, x + 0.32, 5.42, z + 0.014, 0x0a0a0a, skip='k')
        streak(k, x, 5.25, z, 1.9, 0.5)
    for x in (-10.5, 9.0):
        ring(k, x, 5.68, z + 0.012, 0.3, 0.17, WHITE)
        streak(k, x, 5.4, z, 2.6, 0.34)
    # Outlets low on the side, each with its stain.
    for x, y in ((-12.2, 2.75), (-3.3, 1.75), (1.6, 2.4), (11.7, 2.9), (15.4, 1.8)):
        ring(k, x, y, z + 0.02, 0.13, 0.08, 0x8c8478)
        streak(k, x, y - 0.1, z, 1.3, 0.22)
    # Red lead where they have begun to paint, rolled on in blocks.
    for x0, y0, x1, y1 in ((-18.2, 1.35, -16.4, 3.2), (-16.4, 2.05, -14.3, 4.1), (-15.2, 1.35, -14.0, 2.05), (12.0, 3.2, 14.6, 4.6), (13.2, 2.3, 14.0, 3.2)):
        k.box('worn', x0, y0, z + 0.001, x1, y1, z + 0.0045, 0xa8401f, whole=0.86, skip='klrtb')
    # Names and marks.
    k.text('HALCYON BAY', 1.15, -1.2, 3.22, z + 0.004, 0, BAND, whole=0.8, wide=1.32)
    k.text('HARROW', 0.36, 7.65, 2.38, z + 0.004, 0, BAND, whole=0.75, wide=1.2)
    for i, n in enumerate((26, 28, 30, 32, 34, 36, 38, 40, 42, 44)):
        k.text(str(n), 0.17, 17.5, -1.3 + i * 0.34, z + 0.006, 0, WHITE if i < 7 else BAND, whole=0.8, steps=1)
        k.box('worn', 17.72, -1.3 + i * 0.34 - 0.01, z + 0.002, 17.95, -1.3 + i * 0.34 + 0.01, z + 0.006, WHITE if i < 7 else BAND, whole=0.8, skip='klrtb')
    # The load line.
    ring(k, -7.4, 0.55, z + 0.006, 0.26, 0.22, WHITE, True)
    k.box('worn', -7.8, 0.53, z + 0.002, -7.0, 0.57, z + 0.008, WHITE, whole=0.8, skip='klrtb')
    # A pilot ladder and an accommodation of tyres hung as fenders.
    for x in (-16.2, -6.6, 5.6, 14.9):
        tyre(k, x, 0.95, z + 0.2, 0.46)
        tyre(k, x + 0.06, 0.1, z + 0.18, 0.44)
        k.chain('worn', [(x - 0.12, 1.32, z + 0.2), (x, 4.7, z + 0.13)], 0.16, 0.022)
    x = 2.9
    for s in (-1, 1):
        k.rope('canvas', (x + s * 0.24, 5.2, z + 0.05), (x + s * 0.24, 0.1, z + 0.06), 0, 0.016, 0xc9a86a, 5, 1)
    for i in range(15):
        k.box('planks', x - 0.27, 0.2 + i * 0.33, z + 0.02, x + 0.27, 0.235 + i * 0.33, z + 0.12, 0xd8a860)
    # The far side, seen only from the water: plain.
    far = xs[::6] + [19]
    for y0, y1, col in ((KEEL, 1.05, BOOT), (1.05, 5.2, HULL), (5.2, 6.1, BAND)):
        k.loft('worn', [[(x, y, MID - width(x, min(y, 5.2))) for x in far] for y in (y0, (y0 + y1) / 2, y1)], col, 0.75, flip=True)
    return k


def streak(k, x, y, z, long, wide):
    """A stain running down from something that leaks: thin paint over the plates."""
    n = 4
    pts, wh = [], []
    for i in range(n + 1):
        t = i / n
        w = wide * (1 - 0.8 * t) / 2
        for s in (-1, 1):
            pts.append((x + s * w + 0.03 * math.sin(i * 2.1 + x), y - long * t, z + 0.0022))
            wh.append(0.34 + 0.5 * t)
    k.mesh('worn', pts, [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(n)], 0xcdb596, wholes=wh)


def ring(k, x, y, z, r, inner, col, flat=False):
    n = 16
    P = lambda q, d: [(x + math.cos(a) * q, y + math.sin(a) * q, z + d) for a in (i / n * math.tau for i in range(n))]
    a, b = P(r, 0), P(inner, 0)
    k.mesh('worn', a + b, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], col, 0.7)
    if not flat:
        c = P(r * 1.02, -0.05)
        k.mesh('worn', c + a, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], col, 0.6, True)
        k.mesh('plate', P(inner, -0.012), [tuple(range(n))], 0x060606)


def tyre(k, x, y, z, r):
    with k.at(x, y, z, 0, math.pi / 2):
        k.lathe('plate', [(r * 0.55, -0.1), (r * 0.6, -0.14), (r * 0.86, -0.15), (r, -0.09), (r, 0.09), (r * 0.86, 0.15), (r * 0.6, 0.14), (r * 0.55, 0.1), (r * 0.55, -0.1)], 0x222222, 18)


def bow():
    k = Kit(4)
    k.light = True
    for s in (1, -1):
        xs = skin(k, BOW, -19, 26, s)
        belt(k, xs, s, 0, 0.16, 0.004, WHITE, 0.72, lambda x: 1.05)
        # The bulwark grows out of the skin and leans outward with it.
        edge = [(along(x, sheer(x)), sheer(x)) for x in xs]
        lo = [(x, y, MID + s * width(x, y)) for x, y in edge]
        hi = [(x - 0.35 * max(0, (-19 - x) / 24) ** 3, y + 1.0, MID + s * (width(x, y) + 0.02 + 0.22 * min(1, (-19 - x) / 6))) for x, y in edge]
        k.loft('worn', [lo, hi], BAND, 0.82, flip=s < 0)
        k.loft('worn', [[(p[0], p[1], p[2] - s * 0.05) for p in lo], [(p[0], p[1], p[2] - s * 0.05) for p in hi]], BAND, 0.8, flip=s > 0)
        k.tube('worn', hi, 0.06, WHITE, 6, 0.7)
        k.tube('worn', [(along(x, sheer(x) - 0.42), sheer(x) - 0.42, MID + s * (width(along(x, sheer(x) - 0.42), sheer(x) - 0.42) + 0.02)) for x in xs], 0.1, 0x2a5f66, 6, 0.6)
        # The name on the bow, letter by letter along the curve.
        marks = [(c, 0.72, -33.6 + i * 0.92 if s > 0 else -24.4 - i * 0.92, None, BAND) for i, c in enumerate('HALCYON BAY') if c != ' ']
        marks += [(str(26 + i * 2), 0.2, along(-36.5, -1.3 + i * 0.36), -1.3 + i * 0.36, WHITE if i < 7 else BAND) for i in range(10)]
        for word, high, x, y, col in marks:
            p, n = k.stick((x, sheer(x) - 1.35 if y is None else y, MID + s * 9), (0, 0, -s))
            with k.at(p.x, p.y, p.z, math.atan2(n.x, n.z)):
                k.text(word, high, 0, 0, 0, 0, col, whole=0.83, wide=1.15, steps=2 if y is None else 1, pitch=math.asin(-n.y))
        # The anchor in its pocket, and its chain.
        x, y = -34.2, 3.4
        z = MID + s * width(x, y)
        with k.at(x, y, z + s * 0.12, 0 if s > 0 else math.pi):
            with k.at(0, 0, 0, -0.32, 0.35):
                anchor(k, 1.0)
        k.chain('worn', [(x, y + 1.0, z + s * 0.25), (x + 0.1, y + 2.1, z + s * 0.4)], 0.3, 0.05, whole=0.3)
    # The deck, a mast with lamps, winches and a rail at the very front.
    xs = [along(BOW + i * (-19 - BOW) / 12, 8) + (0.3 if i == 0 else 0) for i in range(13)]
    k.loft('worn', [[(x, sheer(x) + 0.02, MID - width(x, sheer(x)) + 0.05) for x in xs], [(x, sheer(x) + 0.02, MID + width(x, sheer(x)) - 0.05) for x in xs]], DECK, 0.7, flip=True)
    k.cyl('worn', -33, 6.6, MID, 14.5, 0.2, WHITE, 10, 0.12)
    k.beam('worn', (-33, 12.6, MID - 1.4), (-33, 12.6, MID + 1.4), 0.12, 0.12, WHITE)
    k.box('worn', -33.3, 14.4, MID - 0.25, -32.8, 14.8, MID + 0.25, DARK, 0.03)
    for z in (-1.3, 0, 1.3):
        k.box('lamp', -33.2, 12.68, MID + z - 0.09, -33.05, 12.9, MID + z + 0.09, 0xfff0d0)
    for s in (-1, 1):
        k.rope('plate', (-33, 13.8, MID), (-39.5, sheer(-39.5) + 1, MID + s * 0.6), 0, 0.02, 0x222222)
        k.rope('plate', (-33, 13.8, MID), (-22, 6.2, MID + s * 3.2), 0.1, 0.02, 0x222222)
        k.cyl('worn', -30.5, sheer(-30.5), MID + s * 1.5, sheer(-30.5) + 0.9, 0.35, ORANGE, 12)
        with k.at(-30.5, sheer(-30.5) + 0.8, MID + s * 1.5, 0, math.pi / 2):
            k.cyl('worn', 0, -0.6, 0, 0.6, 0.42, DARK, 14)
    return k


def anchor(k, size):
    """A stockless anchor, shank up, flukes toward +z."""
    c, w = 0x2c2b2a, 0.45
    k.beam('worn', (0, -0.55 * size, 0), (0, 0.95 * size, 0), 0.2 * size, 0.16 * size, c, 0.02, w)
    k.box('worn', -0.5 * size, -0.75 * size, -0.14 * size, 0.5 * size, -0.45 * size, 0.2 * size, c, 0.05, w)
    for s in (-1, 1):
        k.mesh('worn', [(s * a * size, b * size, d * size) for a, b, d in ((0.3, -0.5, 0.2), (0.56, -0.5, 0.2), (0.62, 0.15, 0.36), (0.44, 0.42, 0.42), (0.3, -0.5, 0.02), (0.56, -0.5, 0.02), (0.62, 0.15, 0.22), (0.44, 0.42, 0.36))],
               [q if s > 0 else q[::-1] for q in ((0, 1, 2, 3), (7, 6, 5, 4), (1, 5, 6, 2), (4, 0, 3, 7), (2, 6, 7, 3))], c, w)
    k.tube('worn', [(0.12 * size * math.cos(a), 1.05 * size + 0.12 * size * math.sin(a), 0) for a in (i / 10 * math.tau for i in range(10))], 0.035 * size, c, 5, w, closed=True)


def stern():
    k = Kit(6)
    k.light = True
    for s in (1, -1):
        xs = skin(k, 19, STERN, 14, s)
        belt(k, xs, s, 0, 0.16, 0.004, WHITE, 0.72, lambda x: 1.05)
        belt(k, xs, s, 0, 0.9, 0.01, BAND, 0.82, lambda x: 5.2)
        k.tube('worn', [(x, 4.78, MID + s * (width(x, 4.78) + 0.02)) for x in xs], 0.11, 0x2a5f66, 6, 0.6)
        k.tube('worn', [(x, 6.12, MID + s * (width(x, 5.9) - 0.03)) for x in xs], 0.06, WHITE, 6, 0.7)
        k.loft('worn', [[(x, y, MID + s * (width(x, y) - 0.05)) for x in xs] for y in (5.2, 6.1)], BAND, 0.8, flip=s > 0)
    # The flat stern.
    ys = [KEEL, -2, 0, 1.05, 2.4, 4, 5.2, 6.1]
    k.loft('worn', [[(STERN, y, MID + width(STERN, y)), (STERN, y, MID), (STERN, y, MID - width(STERN, y))] for y in ys[:4]], BOOT, 0.6, smooth=False)
    k.loft('worn', [[(STERN, y, MID + width(STERN, y)), (STERN, y, MID), (STERN, y, MID - width(STERN, y))] for y in ys[3:]], HULL, 0.8, smooth=False)
    k.text('HALCYON BAY', 0.62, STERN + 0.01, 4.1, MID, math.pi / 2, BAND, whole=0.85)
    k.text('HARROW', 0.36, STERN + 0.01, 3.3, MID, math.pi / 2, BAND, whole=0.85)
    k.loft('worn', [[(x, TOP + 0.02, MID - width(x, 5)) for x in xs], [(x, TOP + 0.02, MID + width(x, 5)) for x in xs]], DECK, 0.7, flip=True)
    for z in (-2.4, 2.4):
        for dx in (0, 0.7):
            k.cyl('worn', 24.2 + dx, TOP, MID + z, TOP + 0.75, 0.17, DARK, 10)
            k.cyl('worn', 24.2 + dx, TOP + 0.62, MID + z, TOP + 0.78, 0.22, DARK, 10)
    k.tube('worn', [(26.6, TOP + 0.9, MID), (26.9, TOP + 3.4, MID)], 0.035, WHITE, 6)
    return k


def windows(k, x0, x1, y0, y1, z, n, out=1, col=WHITE, axis='x'):
    """A row of square ship's windows, rubber round them, with a face toward out * z (or x)."""
    p = (x1 - x0) / n
    for i in range(n):
        a, b = x0 + i * p + p * 0.14, x0 + (i + 1) * p - p * 0.14
        if axis == 'x':
            k.box('glass', a, y0, z, b, y1, z + out * 0.012, 0xffffff)
            for q in ((a - 0.04, y0 - 0.04, b + 0.04, y0), (a - 0.04, y1, b + 0.04, y1 + 0.04), (a - 0.04, y0, a, y1), (b, y0, b + 0.04, y1)):
                k.box('worn', q[0], q[1], z, q[2], q[3], z + out * 0.035, DARK, whole=0.9)
        else:
            k.box('glass', z, y0, a, z + out * 0.012, y1, b, 0xffffff)
            for q in ((a - 0.04, y0 - 0.04, b + 0.04, y0), (a - 0.04, y1, b + 0.04, y1 + 0.04), (a - 0.04, y0, a, y1), (b, y0, b + 0.04, y1)):
                k.box('worn', z, q[1], q[0], z + out * 0.035, q[3], q[2], DARK, whole=0.9)


def port(k, x, y, z, r=0.17):
    ring(k, x, y, z + 0.03, r + 0.05, r, 0x9a7a3a)
    n = 12
    k.mesh('glass', [(x + math.cos(a) * r, y + math.sin(a) * r, z + 0.02) for a in (i / n * math.tau for i in range(n))], [tuple(range(n))], 0xffffff)


def stairs(k, x0, y0, x1, y1, z, w=0.7, col=0xe8b020):
    n = round((y1 - y0) / 0.21)
    for i in range(n):
        t = (i + 0.5) / n
        x = x0 + (x1 - x0) * t
        k.box('tread', x - 0.13, y0 + (y1 - y0) * (i + 1) / n - 0.03, z, x + 0.13, y0 + (y1 - y0) * (i + 1) / n, z + w, 0x9a9c98)
    for d in (0, w):
        k.beam('worn', (x0, y0, z + d), (x1, y1, z + d), 0.05, 0.2, WHITE, whole=0.75)
        k.beam('worn', (x0, y0 + 1, z + d), (x1, y1 + 1, z + d), 0.035, 0.035, col)
        for t in (0, 0.5, 1):
            k.beam('worn', (x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z + d), (x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + 1, z + d), 0.03, 0.03, col)


def house():
    """Everything people live and steer in: four floors that step back, wings, a funnel, masts, boats on davits."""
    k = Kit(7)
    k.light = True
    k.whole = 0.9
    F, B = -24.6, -30.8
    floors = [(6.6, 18.6, 5.2, 8.0, F, B), (7.6, 18.0, 8.0, 10.7, F - 0.5, B), (8.6, 16.6, 10.7, 13.3, F - 0.9, B + 0.3), (8.2, 14.6, 13.3, 15.9, F - 0.9, B + 0.3)]
    for i, (x0, x1, y0, y1, z1, z0) in enumerate(floors):
        k.box('worn', x0, y0, z0, x1, y1, z1, WHITE, whole=0.9, skip='b')
        o = 0.95 if i < 3 else 0.5
        # The deck that sticks out above each floor, with its edge and rail.
        k.box('worn', x0 - o, y1 - 0.02, z0 - 0.3, x1 + o, y1 + 0.1, z1 + o, DECK, whole=0.75)
        k.box('worn', x0 - o - 0.02, y1 - 0.12, z1 + o - 0.02, x1 + o + 0.02, y1 + 0.12, z1 + o + 0.05, WHITE, 0.02, 0.75)
        if i < 3:
            k.rail([(x0 - o + 0.05, y1 + 0.1, z0), (x0 - o + 0.05, y1 + 0.1, z1 + o - 0.05), (x1 + o - 0.05, y1 + 0.1, z1 + o - 0.05), (x1 + o - 0.05, y1 + 0.1, z0)], 1.0, 0.02, WHITE, bars=3, every=1.7, n=4)
        # Pillars under the overhang.
        if i < 2:
            for x in (x0 + 0.4, (x0 + x1) / 2, x1 - 0.4):
                k.beam('worn', (x, y0, z1 + o - 0.12), (x, y1, z1 + o - 0.12), 0.09, 0.09, WHITE)
    # First floor: doors and round windows. Above: square ones.
    for x in (7.4, 9.0, 12.2, 13.6, 15.0, 17.6):
        port(k, x, 6.75, F)
    for x in (10.5, 16.3):
        door(k, x, 5.22, F)
    windows(k, 8.0, 14.0, 9.0, 9.9, F - 0.5, 5)
    door(k, 15.6, 8.1, F - 0.5)
    port(k, 17.1, 9.5, F - 0.5)
    windows(k, 9.0, 16.2, 11.7, 12.5, F - 0.9, 6)
    # The bridge: glass all round under a brow, and wings out to the side.
    windows(k, 8.3, 14.5, 14.45, 15.4, F - 0.9, 7)
    windows(k, F - 6.8, F - 1.0, 14.45, 15.4, 8.2, 6, -1, axis='z')
    k.box('worn', 7.7, 15.9, B, 15.1, 16.15, F - 0.35, ORANGE, 0.03, 0.85)
    k.box('worn', 8.4, 13.3, F - 0.9, 12.6, 14.35, F + 1.0, WHITE, 0.02, 0.88)
    k.box('worn', 8.3, 14.3, F - 0.9, 12.7, 14.4, F + 1.1, ORANGE, 0.02, 0.85)
    k.box('worn', 7.55, 15.6, B + 0.2, 7.62, 15.85, F - 0.4, ORANGE)
    # The funnel, with the company's band.
    k.lathe('worn', [(1.5, 10.7), (1.42, 15.2)], WHITE, 20, 0.85, 17.3, MID + 0.1)
    k.lathe('worn', [(1.43, 15.2), (1.4, 16.6)], ORANGE, 20, 0.85, 17.3, MID + 0.1)
    k.lathe('worn', [(1.4, 16.6), (1.34, 18.3), (1.22, 18.45), (1.0, 18.3), (1.0, 17.6)], DARK, 20, 0.8, 17.3, MID + 0.1)
    for dx, dz in ((-0.4, -0.3), (0.35, -0.2), (0, 0.4)):
        k.cyl('worn', 17.3 + dx, 17.4, MID + 0.1 + dz, 19.1, 0.2, DARK, 10, whole=0.5)
    k.cyl('plate', 17.3, 17.5, MID + 0.1, 17.62, 1.0, 0x0a0a0a, 16)
    k.ladder(17.3, 10.8, MID + 1.68, 17.6, 0.4, WHITE)
    # Masts, domes, aerials. What turns is a prop of its own.
    k.lattice('worn', (11.4, 16.1, MID), (11.4, 21.4, MID), 0.8, 0.8, 6, 0.05, WHITE, 0.9, 0.5)
    k.beam('worn', (11.4, 19.2, MID - 1.7), (11.4, 19.2, MID + 1.7), 0.09, 0.09, WHITE)
    k.box('worn', 10.7, 21.35, MID - 0.6, 12.1, 21.5, MID + 0.6, WHITE)
    for z in (-1.6, -0.8, 0.8, 1.6):
        k.cyl('lamp', 11.4, 19.25, MID + z, 19.45, 0.07, 0xfff0d0, 8)
    for x, z, r in ((9.4, 1.4, 0.75), (13.6, -1.8, 0.5)):
        k.cyl('worn', x, 16.1, MID + z, 16.1 + r * 1.2, r * 0.45, WHITE, 12)
        k.lathe('worn', [(r * math.cos(a), 16.1 + r * 1.9 + r * math.sin(a)) for a in (-1.2, -0.7, -0.2, 0.3, 0.8, 1.2, 1.57)], 0xf4f2ea, 16, 0.98, x, MID + z)
    for x, z, h in ((8.7, -2.6, 4.2), (13.9, 1.9, 5.2), (14.2, -2.8, 3.4)):
        k.tube('worn', [(x, 16.1, MID + z), (x, 16.1 + h, MID + z)], [0.03, 0.012], WHITE, 5)
    for a, b in (((11.4, 21, MID), (17.3, 18.4, MID)), ((11.4, 21, MID), (-14, 11.6, MID))):
        k.rope('plate', a, b, 0.5, 0.012, 0x111111, 4)
    # Stairs between the floors, lifebuoys, boxes.
    stairs(k, 17.2, 8.1, 14.6, 10.8, F - 0.5 + 0.1, 0.62)
    stairs(k, 11.2, 5.22, 13.8, 8.1, F + 0.15, 0.62)
    for x, y, z in ((9.7, 6.3, F + 0.05), (14.4, 9.1, F - 0.44)):
        with k.at(x, y, z, 0, math.pi / 2):
            buoy(k, 0.36)
    for x in (8.0, 18.2):
        k.box('worn', x - 0.35, 5.22, F + 0.1, x + 0.35, 5.9, F + 0.55, ORANGE, 0.03, 0.85)
    k.text('NO SMOKING', 0.62, 12.4, 11.25, F - 0.89, 0, 0xb8281c, whole=0.9, steps=1)
    return k


def buoy(k, r):
    """A lifebuoy, lying flat."""
    n = 24
    for part in range(4):
        for m, (c, a0, a1) in enumerate(((ORANGE, 0.05, 0.75), (WHITE, 0.75, 1.05))):
            q = [part * math.pi / 2 + a0 * math.pi / 2 + (a1 - a0) * math.pi / 2 * i / 4 for i in range(5)]
            k.tube('worn', [(math.cos(a) * r, 0, math.sin(a) * r) for a in q], r * 0.2, c, 8, 0.95, False)


def door(k, x, y, z):
    k.box('worn', x - 0.42, y + 0.18, z, x + 0.42, y + 2.0, z + 0.04, ORANGE, 0.012, 0.85)
    k.box('worn', x - 0.5, y + 0.1, z, x + 0.5, y + 2.08, z + 0.02, 0xc8c4b8, 0, 0.8)
    ring(k, x, y + 1.5, z + 0.05, 0.16, 0.12, 0x9a7a3a, True)
    k.mesh('glass', [(x + math.cos(a) * 0.12, y + 1.5 + math.sin(a) * 0.12, z + 0.045) for a in (i / 10 * math.tau for i in range(10))], [tuple(range(10))], 0xffffff)
    for s in (-1, 1):
        for h in (0.4, 1.0, 1.75):
            k.beam('worn', (x + s * 0.4, y + h, z + 0.055), (x + s * 0.28, y + h, z + 0.055), 0.03, 0.03, DARK)


def lifeboat():
    """A closed lifeboat on its davits: it hangs out over the quay. The origin is at the deck below it."""
    k = Kit(8)
    k.whole = 0.93
    n = 14
    rows = []
    prof = [(0.0, -0.72), (0.42, -0.6), (0.78, -0.25), (0.98, 0.1), (1.02, 0.2), (0.98, 0.3), (0.86, 0.75), (0.55, 1.12), (0.0, 1.25)]
    for j, (w, y) in enumerate(prof):
        row = []
        for i in range(n + 1):
            t = i / n * 2 - 1
            e = max(0, 1 - abs(t) ** (3.2 if y > 0 else 2.4)) ** 0.62
            row.append((t * 3.3, 2.9 + y * (0.9 + 0.1 * e) + (abs(t) ** 3) * 0.28 * (1 if y < 0.3 else 0.2), w * e))
        rows.append(row)
    for s in (1, -1):
        k.loft('worn', [[(x, y, z * s) for x, y, z in r] for r in rows[:4]], 0xe8e2d2, 0.93, flip=s < 0)
        k.loft('worn', [[(x, y, z * s) for x, y, z in r] for r in rows[3:6]], DARK, 0.9, flip=s < 0)
        k.loft('worn', [[(x, y, z * s) for x, y, z in r] for r in rows[5:]], ORANGE, 0.95, flip=s < 0)
        for x in (-1.6, -0.8, 0.0, 0.8, 1.6):
            k.box('glass', x - 0.24, 3.42, s * 0.76, x + 0.24, 3.66, s * 0.955, 0xffffff)
    k.box('worn', -2.6, 3.9, -0.45, -1.5, 4.5, 0.45, ORANGE, 0.1, 0.95)
    k.box('glass', -2.62, 4.08, -0.36, -2.6, 4.36, 0.36, 0xffffff)
    k.box('glass', -2.4, 4.1, -0.455, -1.7, 4.36, 0.455, 0xffffff)
    for x in (-2.1, 2.1):
        k.tube('worn', [(x, 0, -1.7), (x, 3.4, -1.8), (x, 4.9, -1.2), (x, 5.2, -0.2), (x, 5.1, 0.1)], [0.16, 0.15, 0.13, 0.11, 0.09], WHITE, 8, 0.85)
        k.beam('worn', (x, 0.05, -1.7), (x, 2.4, -2.5), 0.12, 0.12, WHITE, whole=0.8)
        k.rope('plate', (x, 5.1, 0.05), (x, 4.0, 0), 0, 0.02, 0x222222, 5, 1)
    k.text('HALCYON BAY 1', 0.22, 0.2, 2.86, 0.975, 0, BAND, whole=0.95, steps=1, pitch=0.35)
    return k


def deck():
    """Between the bow and the house: hatches, a crane that lifts cargo, pipes, vents. Boxes stand here as props of their own."""
    k = Kit(9)
    k.light = True
    k.box('worn', -19, TOP - 0.05, BACK, 19, TOP + 0.02, SIDE, DECK, whole=0.62, skip='b')
    for x0, x1 in ((-17.6, -7.6), (-6.4, 2.6)):
        k.box('worn', x0, TOP, -30.3, x1, TOP + 0.85, -24.7, 0x9a4a2a, 0.03, 0.75)
        n = 6
        for i in range(n):
            a, b = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n
            k.box('worn', a + 0.02, TOP + 0.85, -30.4, b - 0.02, TOP + 0.98, -24.6, 0x9a4a2a, 0.02, 0.7)
    # The deck crane: a white column, a cab, a yellow jib over the hatches.
    x, z = 4.5, MID
    k.cyl('worn', x, TOP, z, 11.2, 0.75, WHITE, 18, 0.68)
    k.cyl('worn', x, 11.2, z, 11.6, 0.95, DARK, 18)
    k.box('worn', x - 0.9, 11.6, z - 1.0, x + 1.3, 13.4, z + 1.0, WHITE, 0.04, 0.85)
    k.box('worn', x - 0.8, 11.7, z + 1.0, x + 0.4, 13.3, z + 2.0, WHITE, 0.03, 0.88)
    k.box('glass', x - 0.82, 12.1, z + 1.1, x - 0.8, 13.0, z + 1.9, 0xffffff)
    k.box('glass', x - 0.7, 12.1, z + 2.0, x + 0.3, 13.0, z + 2.02, 0xffffff)
    k.lattice('worn', (x - 0.9, 12.2, z), (x - 17.5, 19.2, z), 0.95, 0.95, 14, 0.07, 0xf2b01e, 0.85, 0.5)
    k.beam('worn', (x + 0.9, 13.3, z), (x - 0.4, 15.6, z), 0.2, 0.2, WHITE)
    k.beam('worn', (x + 1.2, 13.3, z), (x - 0.4, 15.6, z), 0.2, 0.2, WHITE)
    for d in (-0.2, 0.2):
        k.rope('plate', (x - 0.4, 15.6, z + d), (x - 17.4, 19.4, z + d), 0.05, 0.02, 0x161616, 4, 4)
        k.rope('plate', (x - 17.5, 19.2, z + d), (x - 17.5, 13.0, z + d * 0.5), 0, 0.02, 0x161616, 4, 1)
    k.box('worn', x - 17.75, 12.2, z - 0.25, x - 17.25, 13.0, z + 0.25, 0xf2b01e, 0.05, 0.7)
    k.tube('worn', [(x - 17.5, 12.25, z), (x - 17.5, 11.9, z), (x - 17.3, 11.7, z), (x - 17.35, 11.5, z), (x - 17.55, 11.45, z), (x - 17.7, 11.6, z)], 0.05, DARK, 6, 0.5)
    for i, x in enumerate((-18.4, -7.0, 3.3)):
        k.cyl('worn', x, TOP, -24.4, TOP + 1.0, 0.16, WHITE, 10)
        k.lathe('worn', [(0.16, TOP + 1.0), (0.4, TOP + 1.12), (0.38, TOP + 1.3), (0.1, TOP + 1.42)], WHITE, 12, 0.85, x, -24.4)
    return k


def scanner():
    """The bar on the mast that turns."""
    k = Kit(1)
    k.cyl('worn', 0, 0, 0, 0.35, 0.16, WHITE, 10)
    k.box('worn', -1.5, 0.35, -0.09, 1.5, 0.6, 0.12, WHITE, 0.04, 0.95)
    return k


def lights():
    """What shines on the ship at night: panes a little in front of most of her windows, lamps along the rail and on the masts."""
    k = Kit(9)
    rnd, F, WARM, COLD = k.rnd, -24.6, 0xffc27a, 0xdff2ff
    for x0, x1, y0, y1, z, n in ((8.0, 14.0, 9.0, 9.9, F - 0.5, 5), (9.0, 16.2, 11.7, 12.5, F - 0.9, 6), (8.3, 14.5, 14.45, 15.4, F - 0.9, 7)):
        p = (x1 - x0) / n
        for i in range(n):
            if rnd.random() < 0.72:
                k.box('lamp', x0 + i * p + p * 0.14, y0, z, x0 + (i + 1) * p - p * 0.14, y1, z + 0.02, WARM if y0 < 14 else 0x7fd8c8, skip='klrtb')
    for x in (7.4, 9.0, 12.2, 13.6, 15.0, 17.6):
        if rnd.random() < 0.8:
            k.mesh('lamp', [(x + math.cos(a) * 0.17, 6.75 + math.sin(a) * 0.17, F + 0.03) for a in (i / 10 * math.tau for i in range(10))], [tuple(range(10))], WARM)
    for x in (-17, -12, -7, -2, 3, 8, 13, 18):
        k.box('worn', x - 0.12, 6.0, -23.66, x + 0.12, 6.12, -23.42, DARK, 0.02)
        k.box('lamp', x - 0.09, 5.93, -23.62, x + 0.09, 6.0, -23.44, COLD)
    for x, y, c in ((11.4, 21.75, 0xff3018), (-6.8, 19.7, 0xff3018), (17.3, 19.25, 0xff3018)):
        k.cyl('lamp', x, y, MID, y + 0.22, 0.12, c, 8)
    return k


main({'shiplights': lights, 'shipside': side, 'shipbow': bow, 'shipstern': stern, 'shiphouse': house, 'shipdeck': deck, 'lifeboat': lifeboat, 'scanner': scanner})
