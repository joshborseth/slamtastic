"""Shipping containers, 6.1 by 2.44 by 2.6 metres, long along x, doors toward +x. White paint: the map tints it.

blender -b --factory-startup -P tools/kit/boxes.py -- [name ...]
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import Kit, V, fbm, main  # noqa: E402

L, W, H = 3.05, 1.22, 2.6
STEEL, RUBBER = 0x8d9296, 0x1c1d1e
PAINT = 0xffffff
STENCIL = 0xf4f0e4


def dents(seed, deep=0.05, many=5):
    k = Kit(seed).rnd
    spots = [(k.uniform(0.3, 5.7), k.uniform(0.3, 2.2), k.uniform(0.25, 0.6), k.uniform(0.3, 1) * deep) for _ in range(many)]
    n = fbm(seed)
    return lambda x, y: -sum(d * math.exp(-((x - a) ** 2 + (y - b) ** 2) / r / r) for a, b, r, d in spots) + 0.004 * n(x * 1.3, y * 1.3)


def frame(k, x0=-L, x1=L):
    """Corner posts, rails and the eight castings that cranes grab."""
    p, o = 0.13, 0.012
    for sx, x in ((-1, x0), (1, x1)):
        for sz in (-1, 1):
            a, b = x + sx * o, x - sx * p
            c, d = sz * (W + o), sz * (W - 0.11)
            k.box('worn', a, 0.12, c, b, H - 0.12, d, PAINT, 0.014, 0.66)
            for y in (0, H - 0.118):
                k.box('worn', x + sx * (o + 0.012), y, sz * (W + o + 0.01), x - sx * 0.178, y + 0.118, sz * (W - 0.162), PAINT, 0.012, 0.5)
                k.box('plate', x - sx * 0.05, y + 0.032, sz * (W + o + 0.0115), x - sx * 0.12, y + 0.086, sz * (W + o - 0.03), 0x101010)
                k.box('plate', x + sx * (o + 0.0135), y + 0.032, sz * (W - 0.05), x, y + 0.086, sz * (W - 0.11), 0x101010)
    for sz in (-1, 1):
        k.box('worn', x0 + 0.17, 0.005, sz * (W + 0.008), x1 - 0.17, 0.155, sz * (W - 0.06), PAINT, 0.012, 0.6)
        k.box('worn', x0 + 0.17, H - 0.085, sz * (W + 0.008), x1 - 0.17, H - 0.02, sz * (W - 0.06), PAINT, 0.01, 0.7)
        # Pockets for a forklift.
        for x in (-1.02, 1.02):
            k.box('plate', x - 0.18, 0.02, sz * (W + 0.0095), x + 0.18, 0.13, sz * (W - 0.05), 0x141414)
    for sx, x in ((-1, x0), (1, x1)):
        k.box('worn', x + sx * 0.008, 0.01, -W + 0.11, x - sx * 0.1, 0.13, W - 0.11, PAINT, 0.012, 0.55)
        k.box('worn', x + sx * 0.008, H - 0.12, -W + 0.11, x - sx * 0.1, H - 0.01, W - 0.11, PAINT, 0.012, 0.7)


def sides(k, seed, back=False):
    for s, yaw in ((1, 0), (-1, math.pi)):
        with k.at(-L * s + 0.12 * s, 0.15, s * (W - 0.006), yaw):
            k.ribs('worn', 2 * L - 0.24, H - 0.24, col=PAINT, rows=6, whole=0.87, dent=dents(seed + s))
    if back:
        with k.at(-L + 0.012, 0.12, -W + 0.11, -math.pi / 2):
            k.ribs('worn', 2 * W - 0.22, H - 0.24, 0.25, col=PAINT, rows=5, whole=0.86, dent=dents(seed + 5, 0.04, 2))


def roof(k, seed):
    d = dents(seed + 9, 0.035, 4)
    with k.at(-L + 0.1, H - 0.022, W - 0.05, 0, -math.pi / 2):
        k.ribs('worn', 2 * L - 0.2, 2 * W - 0.1, 0.21, 0.02, PAINT, 3, 0.83, d)


def leaf(k, w, hinge):
    """One door from its hinge, `w` wide toward +x, facing +z, from y 0 to its height. `hinge` is 1 or -1: which side the bars sit."""
    h = H - 0.27
    k.box('worn', 0, 0, -0.045, w, h, 0, PAINT, 0.01, 0.78)
    # Four pressed panels.
    n = 5
    for i in range(n):
        y0, y1 = 0.09 + i * (h - 0.1) / n, 0.09 + (i + 1) * (h - 0.1) / n - 0.075
        k.box('worn', 0.09, y0, 0.0, w - 0.09, y1, 0.022, PAINT, 0.02, 0.8, 'k')
    # Rubber all round.
    for a in ((0.0, 0, 0.018, h), (w - 0.018, 0, w, h), (0, 0, w, 0.02), (0, h - 0.02, w, h)):
        k.box('plate', a[0], a[1], -0.02, a[2], a[3], 0.012, RUBBER)
    for i in range(4):
        y = 0.22 + i * (h - 0.44) / 3
        k.box('worn', -0.05, y - 0.05, -0.02, 0.1, y + 0.05, 0.03, PAINT, 0, 0.6)
        k.tube('worn', [(-0.03, y - 0.075, 0.02), (-0.03, y + 0.075, 0.02)], 0.022, PAINT, 5, 0.5)
    for x in (w * 0.36, w * 0.8):
        k.tube('worn', [(x, -0.07, 0.055), (x, h + 0.07, 0.055)], 0.017, STEEL, 6, 0.62, False)
        for y in (-0.05, h + 0.05):
            k.box('worn', x - 0.045, y - 0.035, 0.0, x + 0.045, y + 0.035, 0.075, STEEL, 0, 0.5)
        for y in (0.36, 1.0, h - 0.38):
            k.box('worn', x - 0.05, y - 0.03, 0.0, x + 0.05, y + 0.03, 0.078, PAINT, 0, 0.6)
        # The handle, folded down along the door.
        d = -1 if x > w / 2 else 1
        k.beam('worn', (x, 0.98, 0.075), (x + d * 0.36, 0.93, 0.085), 0.035, 0.016, STEEL, 0, 0.55)
        k.box('worn', x + d * 0.3 - 0.05, 0.86, 0.02, x + d * 0.3 + 0.05, 0.98, 0.07, PAINT, 0, 0.6)


def doors(k):
    for s in (-1, 1):
        with k.at(L - 0.035, 0.135, s * (W - 0.115), math.pi / 2):
            if s < 0:
                with k.at(0, 0, 0, 0, 0, 0, (-1, 1, 1)):
                    flip(k, lambda: leaf(k, W - 0.12, 1))
            else:
                leaf(k, W - 0.12, 1)


def flip(k, fn):
    """Runs fn inside a mirrored place: faces are turned so they still look outward."""
    at = len(k.f)
    fn()
    k.f[at:] = [(m, row[::-1], *rest) for m, row, *rest in k.f[at:]]


def papers(k, code, kind='22G1'):
    """What every box carries: its number, what it weighs, a few stickers."""
    a, b = code.split('|')
    y = math.pi / 2
    k.text(a, 0.13, L, 2.13, -0.56, y, STENCIL, out=0.0, steps=1)
    k.text(b, 0.13, L, 1.96, -0.56, y, STENCIL, out=0.0, steps=1)
    for i, t in enumerate(('GROSS 30480 KG', 'TARE 2230 KG')):
        k.text(t, 0.06, L, 1.56 - i * 0.1, -0.56, y, STENCIL, out=0.0, steps=1)
    for s, yaw in ((1, 0), (-1, math.pi)):
        k.text(a + ' ' + b, 0.12, s * 2.1, 2.24, s * W, yaw, STENCIL, out=0.0, steps=1)
        k.text(kind, 0.1, s * 2.45, 2.08, s * W, yaw, STENCIL, out=0.0, steps=1)


def closed(seed, code, brand):
    k = Kit(seed)
    k.light = True
    frame(k)
    sides(k, seed, True)
    roof(k, seed)
    doors(k)
    k.box('worn', -L + 0.05, 0.03, -W + 0.07, L - 0.08, 0.06, W - 0.07, 0x3a3a3a, whole=0.3, skip='lrfk')
    papers(k, code)
    brand(k)
    k.grime(0.6, 0.62)
    return k


def both(k, fn):
    for s, yaw in ((1, 0), (-1, math.pi)):
        with k.at(0, 0, 0, yaw):
            fn(s)


def northwind():
    def brand(k):
        both(k, lambda s: (k.text('NORTHWIND', 0.74, -0.3, 1.28, W, 0, STENCIL, out=0.0), k.box('worn', -2.6, 0.72, W - 0.004, 1.9, 0.79, W + 0.001, STENCIL, whole=0.68)))
    return closed(11, 'NWDU 204118|6', brand)


def kestrel():
    def brand(k):
        def side(s):
            # Three wing strokes and a name.
            for i in range(3):
                k.mesh('worn', [(-2.3 + i * 0.2, 0.95 + i * 0.22, W + 0.001), (-1.1 + i * 0.16, 1.25 + i * 0.2, W + 0.001), (-1.2 + i * 0.16, 1.37 + i * 0.2, W + 0.001), (-2.2 + i * 0.2, 1.08 + i * 0.22, W + 0.001)], [(0, 1, 2, 3)], STENCIL, 0.7)
            k.text('KESTREL', 0.56, 0.85, 1.42, W, 0, STENCIL, out=0.0)
            k.text('LINE', 0.3, 0.12, 0.92, W, 0, STENCIL, out=0.0)
        both(k, side)
    return closed(23, 'KSTU 771403|2', brand)


def sable():
    def brand(k):
        def side(s):
            k.text('SABLE', 1.05, 0.1, 1.26, W, 0, STENCIL, out=0.0, wide=1.15)
            for i in range(5):
                k.mesh('worn', [(-2.75 + i * 0.13, 0.3, W + 0.001), (-2.68 + i * 0.13, 0.3, W + 0.001), (-2.38 + i * 0.13, 2.3, W + 0.001), (-2.45 + i * 0.13, 2.3, W + 0.001)], [(0, 1, 2, 3)], STENCIL, 0.7)
        both(k, side)
    return closed(37, 'SBLU 318850|9', brand)


def plain():
    def brand(k):
        both(k, lambda s: k.text('HARROW BAY LEASING', 0.2, -1.3, 1.9, W, 0, STENCIL, out=0.0))
    return closed(41, 'HBYU 550912|4', brand)


def tunnel(long, name, leaves):
    """Open at both ends, planks inside. Some keep a door, folded back against the side."""
    def make():
        k = Kit(int(long * 10))
        k.light = True
        half = long / 2
        n = round(long / (2 * L))
        for i in range(n):
            with k.at(-half + L * (2 * i + 1)):
                frame(k)
                sides(k, 51 + i)
                roof(k, 51 + i)
                # The inside: the same folds from behind, under a ceiling, over planks.
                for s, yaw in ((1, math.pi), (-1, 0)):
                    with k.at(L * s - 0.1 * s, 0.15, s * (W - 0.094), yaw):
                        k.ribs('worn', 2 * L - 0.2, H - 0.27, col=0xd8d4c8, rows=2, whole=0.87)
                k.box('worn', -L + 0.03, H - 0.125, -W + 0.05, L - 0.03, H - 0.11, W - 0.05, 0xc8c4b8, whole=0.86, skip='lrtfk')
                # Boards of every age, some of them new, and steel plates screwed down where everybody walks.
                for j in range(7):
                    z, a = -W + 0.06 + j * (2 * W - 0.12) / 7, -L + 0.02
                    while a < L - 0.05:
                        e = min(L - 0.02, a + k.rnd.uniform(1.4, 2.6))
                        e = L - 0.02 if L - e < 0.5 else e
                        k.box('timber', a, 0.06, z + 0.005, e - 0.008, 0.121 + k.rnd.uniform(0, 0.006), z + (2 * W - 0.12) / 7 - 0.005, k.rnd.choice((0xb08a5a, 0x8d6c48, 0x9c8262, 0x6f5842, 0xc9a672)), skip='bfk')
                        a = e
                for j in range(4):
                    a, b = -L + 0.06 + j * (2 * L - 0.12) / 4, -L + 0.06 + (j + 1) * (2 * L - 0.12) / 4 - 0.02
                    if (i, j) != (0, 2):
                        k.box('tread', a, 0.12, -0.44, b, 0.136, 0.44, 0x8f9594, skip='b')
                        k.bolts('worn', [((x, 0.136, z), (0, 1, 0)) for x in (a + 0.07, b - 0.07) for z in (-0.38, 0.38)], 0.016, 0x4c5052)
                    for s in (-1, 1):
                        k.box('worn', a, 0.13, s * 0.47, b, 0.1372, s * 0.5, 0xe8b020, whole=0.7, skip='b')
                for x in (-1.6, 1.6):
                    k.box('worn', x - 0.02, H - 0.15, -W + 0.06, x + 0.02, H - 0.11, W - 0.06, 0xd8d4c8, whole=0.6)
                # Rings to lash a load to, a cable with its boxes along the ceiling, tubes in cages.
                for s in (-1, 1):
                    for x in (-2.3, -0.8, 0.8, 2.3):
                        k.tube('worn', [(x + math.cos(t) * 0.05, 0.34 + math.sin(t) * 0.05, s * (W - 0.125)) for t in [q / 10 * math.tau for q in range(10)]], 0.009, 0x8a8f90, 5, 0.6, False, True)
                k.tube('worn', [(-L + 0.05, H - 0.16, W - 0.2), (L - 0.05, H - 0.16, W - 0.2)], 0.016, 0x2c3234, 5, caps=False)
                for x in (-1.5, 1.5):
                    k.box('worn', x - 0.42, H - 0.175, W - 0.42, x + 0.42, H - 0.125, W - 0.24, 0xe6e2d6, 0.01, 0.9)
                    k.box('lamp', x - 0.38, H - 0.195, W - 0.37, x + 0.38, H - 0.172, W - 0.29, 0xd9e6ea)
                    for q in range(5):
                        k.box('worn', x - 0.4 + q * 0.2 - 0.006, H - 0.21, W - 0.4, x - 0.4 + q * 0.2 + 0.006, H - 0.17, W - 0.26, 0x2c3234)
        if leaves:
            for s in (1, -1):
                for e in (1, -1):
                    if (s, e) in leaves:
                        # Hinge at the corner post, the leaf lies back along the side.
                        with k.at(e * (half + 0.02), 0.135, s * (W + 0.07), 0):
                            if e > 0:
                                with k.at(0, 0, 0.0, 0, 0, 0, (-1, 1, s)):
                                    if s > 0:
                                        flip(k, lambda: leaf(k, W - 0.12, 1))
                                    else:
                                        leaf(k, W - 0.12, 1)
                            else:
                                with k.at(0, 0, 0.0, 0, 0, 0, (1, 1, s)):
                                    if s < 0:
                                        flip(k, lambda: leaf(k, W - 0.12, 1))
                                    else:
                                        leaf(k, W - 0.12, 1)
        both(k, lambda s: k.text('LONGHAUL', 0.6, -half + 2.3 if long > 7 else -0.2, 1.3, W, 0, STENCIL, out=0.0))
        k.grime(0.5, 0.65)
        return k
    return make


main({'boxnorth': northwind, 'boxkestrel': kestrel, 'boxsable': sable, 'boxplain': plain, 'boxopen': tunnel(6.1, 'boxopen', [(1, 1)]), 'boxlong': tunnel(12.2, 'boxlong', [(1, -1), (-1, 1)])})
