"""The Range's own story in steel and concrete: the rocket on its stand, range control, a tank that has been shot at for years, nets, boards, a rig for jet packs.

blender -b --factory-startup -P tools/kit/range.py -- [name ...]
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import Kit, V, fbm, main  # noqa: E402
from dock import DARK, LAMP, ORANGE, STEEL, WHITE, YELLOW, hazard  # noqa: E402

NAVY, SIGNAL, CONC, OLIVE, SAND = 0x1d3a66, 0xd8431c, 0xcfcabc, 0x5d6b3a, 0xb59a68
ring = lambda x, z, r, n, off=0.0: [(x + math.cos(off + i / n * math.tau) * r, z + math.sin(off + i / n * math.tau) * r) for i in range(n)]


def launch():
    """The rocket ALDER 2 on its stand, 62 high. It is only seen from far, so everything is thick. The tower stands to its left."""
    k = Kit(301)
    k.whole = 0.86
    # The stand: a table on four legs over a flame trench, steps of concrete around it.
    for x0, x1, z0, z1, h in ((-19, 15, -11, 11, 1.6), (-15, 11, -9, 9, 3.0)):
        k.box('slabwall', x0, -2, z0, x1, h, z1, CONC, 0.1)
    for x in (-5.6, 5.6):
        for z in (-5.6, 5.6):
            k.beam('slabwall', (x * 1.25, 2.6, z * 1.25), (x, 9.6, z), 2.0, 2.0, CONC)
    k.box('worn', -7.4, 9.4, -7.4, 7.4, 11, 7.4, YELLOW, 0.1)
    hazard(k, -7.4, 9.4, 7.41, 7.4, 11, 18)
    k.lathe('worn', [(0, 11.2), (2.6, 11.2), (1.3, 12.6), (1.5, 13.4)], DARK, 20)
    # The body, stage by stage.
    k.lathe('worn', [(2.9, 13.2), (2.9, 30), (2.9, 30)], WHITE, 28)
    k.lathe('worn', [(2.93, 14.2), (2.93, 15.6)], SIGNAL, 28)
    k.lathe('worn', [(2.96, 29.6), (2.96, 32), (2.4, 33.4)], NAVY, 28)
    k.lathe('worn', [(2.4, 33.2), (2.4, 45), (2.4, 45)], WHITE, 28)
    k.lathe('worn', [(2.43, 43.2), (2.43, 44.8)], SIGNAL, 28)
    k.lathe('worn', [(2.4, 45), (2.75, 46.2), (2.75, 50), (2.35, 53), (1.4, 56), (0.5, 57.6), (0, 57.9)], WHITE, 28)
    k.lathe('worn', [(1.44, 55.95), (0.52, 57.65), (0, 57.95)], SIGNAL, 28)
    # Roll marks: black quarters one can see turning.
    for i in range(4):
        a = i * math.pi / 2 + 0.2
        k.lathe('worn', [(2.925, 18), (2.925, 23)] if i % 2 else [(2.925, 23), (2.925, 28)], DARK, 6, part=0.25, start=a)
    # Four fins.
    for i in range(4):
        with k.at(yaw=i * math.pi / 2 + math.pi / 4):
            k.mesh('worn', [(2.8, 13.4, 0.14), (5.4, 12.2, 0.05), (5.4, 15.4, 0.05), (2.8, 21, 0.14), (2.8, 13.4, -0.14), (5.4, 12.2, -0.05), (5.4, 15.4, -0.05), (2.8, 21, -0.14)],
                   [(0, 1, 2, 3), (7, 6, 5, 4), (1, 5, 6, 2), (2, 6, 7, 3), (0, 4, 5, 1)], SIGNAL if i % 2 else WHITE)
    for i, c in enumerate('ALDER'):
        k.text(c, 1.9, 0, 42 - i * 2.35, 2.42, 0, NAVY)
    k.text('2', 3.6, 0, 26.4, 2.95, 0, SIGNAL)
    # The tower, red and white by storeys, with a floor and an arm to the rocket at each stage.
    tx, w, foot, storeys = -10.4, 5.0, 3.0, 13
    for i in range(storeys):
        y0, y1, c = foot + i * 4.3, foot + (i + 1) * 4.3, SIGNAL if i % 2 == 0 else WHITE
        legs = [(tx - w / 2, -w / 2), (tx + w / 2, -w / 2), (tx + w / 2, w / 2), (tx - w / 2, w / 2)]
        for j, (x, z) in enumerate(legs):
            u, v = legs[(j + 1) % 4]
            k.beam('worn', (x, y0, z), (x, y1, z), 0.42, 0.42, c, caps=False)
            k.beam('worn', (x, y1, z), (u, y1, v), 0.3, 0.3, c, caps=False)
            k.beam('worn', (x, y0, z) if i % 2 else (u, y0, v), (u, y1, v) if i % 2 else (x, y1, z), 0.2, 0.2, c, caps=False)
        if i % 2:
            k.box('worn', tx - w / 2 - 0.9, y1 - 0.12, -w / 2 - 0.9, tx + w / 2 + 0.9, y1 + 0.1, w / 2 + 0.9, STEEL)
            k.rail([(tx - w / 2 - 0.8, y1 + 0.1, w / 2 + 0.8), (tx + w / 2 + 0.8, y1 + 0.1, w / 2 + 0.8)], 1.2, 0.05, YELLOW, every=3, n=4)
    k.box('worn', tx - 1.3, foot, -1.4, tx + 1.1, foot + 55, 1.0, 0x93a2aa, 0.05)
    for y, reach in ((20.2, 2.9), (28.8, 2.9), (37.4, 2.4), (46, 2.7)):
        k.lattice('worn', (tx + w / 2, y + 0.9, 0), (-reach + 0.2, y + 0.9, 0), 1.7, 1.9, 4, 0.16, SIGNAL)
        k.box('worn', tx + w / 2, y - 0.15, -0.8, -reach + 0.2, y + 0.02, 0.8, STEEL)
        k.box('worn', -reach - 0.3, y - 0.3, -1.0, -reach + 0.4, y + 2.2, 1.0, DARK, 0.05)
    # A crane on top, and a rod for the lightning.
    top = foot + storeys * 4.3
    k.lattice('worn', (tx - 5, top + 2, 0), (tx + 13, top + 2, 0), 1.3, 1.5, 9, 0.16, YELLOW)
    k.box('worn', tx - 1.6, top, -1.6, tx + 1.6, top + 1.4, 1.6, NAVY, 0.05)
    k.box('worn', tx - 6.4, top + 0.6, -1.2, tx - 4, top + 3.2, 1.2, DARK, 0.05)
    k.tube('worn', [(tx, top + 2.6, 0), (tx, top + 11, 0)], 0.12, WHITE, 6)
    k.box('lamp', tx - 0.35, top + 11, -0.35, tx + 0.35, top + 11.7, 0.35, 0xff2a10, 0.1)
    k.rope('worn', (tx + 11, top + 1.2, 0), (0.2, 58, 0), 0, 0.06, DARK, 4, 1)
    # Tanks and pipes at its feet, two masts and strong lamps.
    for x, z, r in ((21, -2, 3.6), (21, 7, 2.6)):
        k.lathe('worn', [(0, r * 2 + 1.6), (r * 0.7, r * 1.72 + 1.6), (r, r + 1.6), (r * 0.7, r * 0.28 + 1.6), (0, 1.6)], WHITE, 20, x=x, z=z)
        for px, pz in ring(x, z, r * 0.8, 6):
            k.tube('worn', [(px, -1, pz), (px, r + 1.6, pz)], 0.16, STEEL, 5)
        k.tube('worn', [(x, 2.2, z), (x - 6, 2.2, z), (8, 2.4, z * 0.6)], 0.3, 0xb9c2c6, 6)
    k.lathe('worn', [(0, 19.6), (3.4, 17.6), (3.4, 12.6), (0, 11)], NAVY, 18, x=-24, z=-6)
    k.lathe('worn', [(3.43, 14.4), (3.43, 15.8)], WHITE, 18, x=-24, z=-6)
    for px, pz in ring(-24, -6, 2.8, 5):
        k.tube('worn', [(px * 1.0, -1, pz), (px, 14, pz)], 0.2, STEEL, 5)
    for x in (-30, 27):
        k.lattice('worn', (x, -1, 4), (x, 40, 4), 2.6, 2.6, 10, 0.2, WHITE, taper=0.35, up=(0, 0, 1))
        k.tube('worn', [(x, 40, 4), (x, 49, 4)], 0.13, SIGNAL, 5)
        for y in (12, 26):
            k.box('worn', x - 1.8, y - 0.7, 5.4, x + 1.8, y + 0.7, 5.9, DARK, 0.05)
            for i in range(3):
                k.box('lamp', x - 1.6 + i * 1.15, y - 0.5, 5.9, x - 0.7 + i * 1.15, y + 0.5, 5.95, LAMP)
    k.grime(6, 0.7, 3)
    return k


def control():
    """Range control: a concrete block that stands behind the wall, its upper floor all glass. 15 wide, it looks to -z."""
    k = Kit(307)
    k.whole = 0.82
    k.box('slabwall', -7.5, -1, -2.2, 7.5, 4.6, 5, CONC, 0.12)
    k.box('worn', -8.3, 4.6, -3.2, 8.3, 4.95, 5.6, NAVY, 0.04)
    k.box('worn', -8.3, 4.95, -3.24, 8.3, 5.1, -3.1, YELLOW)
    # The upper room: glass that leans outward, a post at each pane.
    lean = lambda y: -1.5 - (y - 5) * 0.32
    k.box('worn', -6.6, 4.95, -1.4, 6.6, 5.9, 4.4, WHITE, 0.03)
    k.box('worn', -6.6, 5.9, 4.2, 6.6, 7.9, 4.4, WHITE)
    n = 8
    for i in range(n):
        x0, x1 = -6.6 + 13.2 * i / n, -6.6 + 13.2 * (i + 1) / n
        k.mesh('glass', [(x1, 5.9, lean(5.9)), (x0, 5.9, lean(5.9)), (x0, 7.9, lean(7.9)), (x1, 7.9, lean(7.9))], [(0, 1, 2, 3)], 0x4f8f9c)
        k.beam('worn', (x0, 5.8, lean(5.8) - 0.03), (x0, 7.95, lean(7.95) - 0.03), 0.12, 0.12, NAVY)
    k.beam('worn', (6.6, 5.8, lean(5.8) - 0.03), (6.6, 7.95, lean(7.95) - 0.03), 0.12, 0.12, NAVY)
    for s in (-1, 1):
        a = [(s * 6.6, 5.9, lean(5.9)), (s * 6.6, 5.9, 4.3), (s * 6.6, 7.9, 4.3), (s * 6.6, 7.9, lean(7.9))]
        k.mesh('glass', a, [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)], 0x4f8f9c)
    k.box('worn', -7.4, 7.9, -3.4, 7.4, 8.4, 5, SIGNAL, 0.05)
    k.box('worn', -7.0, 8.4, -2.6, 7.0, 8.55, 4.6, 0xb9c2c6)
    k.text('RANGE CONTROL', 0.62, 0, 5.42, -1.41, math.pi, NAVY)
    hazard(k, -7.5, 1.9, -2.22, 7.5, 2.3, 30, out=-0.002)
    k.rail([(-8.2, 4.95, -3.05), (8.2, 4.95, -3.05)], 1.05, 0.03, YELLOW)
    # Air plant, two dishes, aerials, a siren.
    k.box('worn', 2.2, 8.5, 0, 5, 9.7, 2.4, 0x93a2aa, 0.05)
    for i in range(6):
        k.box('worn', 2.35, 8.7 + i * 0.15, -0.03, 4.85, 8.77 + i * 0.15, 0.02, DARK)
    for x, y, r, yaw in ((-4.6, 10.3, 1.5, 2.6), (-1.2, 9.6, 0.9, 3.6)):
        k.tube('worn', [(x, 8.4, 1), (x, y, 1)], 0.12, WHITE, 8)
        with k.at(x, y, 1, yaw, -0.45):
            with k.at(0, 0, 0.2, 0, math.pi / 2):
                k.lathe('worn', [(0, 0), (r * 0.5, r * 0.08), (r * 0.85, r * 0.26), (r, r * 0.4), (r * 0.98, r * 0.42), (r * 0.8, r * 0.28), (r * 0.45, r * 0.12), (0, r * 0.05)], WHITE, 20)
                k.tube('worn', [(0, 0, 0), (0, r * 0.7, 0)], 0.04, SIGNAL, 5)
    for x, h in ((6.2, 5.5), (-6.2, 7.5), (0.6, 4)):
        k.tube('worn', [(x, 8.4, 3.6), (x, 8.4 + h, 3.6)], 0.045, WHITE, 5)
        for i in range(3):
            y = 8.4 + h - 0.3 - i * 0.55
            k.beam('worn', (x - 0.7 + i * 0.12, y, 3.6), (x + 0.7 - i * 0.12, y, 3.6), 0.03, 0.03, WHITE)
    k.grime(1.6, 0.62)
    return k


def hulk():
    """An old tank the guns have been set by: 6.4 long, its nose to +x, rings painted on the side."""
    k = Kit(311)
    k.whole = 0.3
    body = 0x525c38
    for s in (-1, 1):
        # The run of the track, with wheels inside it.
        outer = [(-2.9, 0.62), (-2.55, 1.02), (2.5, 1.02), (3.0, 0.72), (2.9, 0.44), (2.3, 0.0), (-2.2, 0.0), (-2.8, 0.3)]
        z0, z1 = s * 1.02, s * 1.56
        a, b = min(z0, z1), max(z0, z1)
        n, pts = len(outer), [(x, y, a) for x, y in outer] + [(x, y, b) for x, y in outer]
        k.mesh('rust', pts, [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)], 0x8a7a68)
        inner = [(x * 0.96, 0.09 + (y * 0.84)) for x, y in outer]
        m = len(inner)
        pts = [(x, y, z) for z in (a, b) for x, y in outer] + [(x, y, z) for z in (a, b) for x, y in inner]
        k.mesh('rust', pts, [f for i in range(m) for f in ((i, (i + 1) % m, 2 * m + (i + 1) % m, 2 * m + i), (3 * m + i, 3 * m + (i + 1) % m, m + (i + 1) % m, m + i))], 0x6a5c4e)
        for x in [2.2, 2.55] + [-2.1 + i * 0.36 for i in range(12)]:
            k.box('rust', x, -0.03, a - 0.02, x + 0.1, 0.02, b + 0.02, 0x54483c)
        for i in range(6):
            if (s, i) == (1, 4):
                continue
            with k.at(-1.95 + i * 0.8, 0.38, s * 1.3, 0, math.pi / 2):
                k.lathe('worn', [(0, -0.2), (0.15, -0.2), (0.3, -0.14), (0.34, -0.2), (0.34, 0.2), (0.3, 0.14), (0.15, 0.2), (0, 0.2)], body, 14)
        # Skirts, one plate gone and one hanging.
        for i, x in enumerate((-2.7, -1.35, 0, 1.35)):
            if (s, i) == (1, 2):
                continue
            with k.at(x + 0.65, 1.3, s * 1.6, 0, 0, 0.13 if (s, i) == (-1, 1) else 0):
                k.box('worn', -0.66, -0.62, -0.02, 0.66, 0.02, 0.02, body, 0.01)
        k.box('worn', -3.0, 1.2, min(s * 1.0, s * 1.66), 2.9, 1.27, max(s * 1.0, s * 1.66), body)
    # The hull: sides, a sloped nose, the engine deck.
    side = [(-3.0, 0.5), (-3.1, 1.3), (-2.7, 1.42), (1.7, 1.42), (3.1, 0.98), (2.6, 0.42)]
    n, w = len(side), 1.0
    k.mesh('worn', [(x, y, -w) for x, y in side] + [(x, y, w) for x, y in side], [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [((i + 1) % n, i, i + n, (i + 1) % n + n) for i in range(n)], body)
    for i in range(7):
        k.box('worn', -2.7 + i * 0.17, 1.42, -0.8, -2.62 + i * 0.17, 1.46, 0.8, DARK)
    # The turret, turned a little, its gun hanging.
    with k.at(0.2, 1.42, 0, -0.32):
        low, high = [(-1.5, -0.95), (0.5, -1.1), (1.45, -0.6), (1.45, 0.6), (0.5, 1.1), (-1.5, 0.95)], [(-1.35, -0.75), (0.4, -0.85), (1.0, -0.45), (1.0, 0.45), (0.4, 0.85), (-1.35, 0.75)]
        k.mesh('worn', [(x, 0.05, z) for x, z in low] + [(x, 0.72, z) for x, z in high], [(i + 6, (i + 1) % 6 + 6, (i + 1) % 6, i) for i in range(6)] + [tuple(range(11, 5, -1))], body)
        k.lathe('worn', [(0.42, 0.7), (0.42, 0.9), (0.36, 0.92), (0.34, 0.8), (0, 0.8)], body, 16, x=-0.4, z=-0.3)
        with k.at(-0.4, 0.92, -0.72, 0, -1.2):
            k.lathe('worn', [(0, 0), (0.38, 0), (0.38, 0.06), (0, 0.08)], body, 16)
        k.box('worn', 1.0, 0.16, -0.3, 1.6, 0.56, 0.3, body, 0.06)
        k.tube('worn', [(1.5, 0.36, 0), (4.2, 0.08, 0)], 0.09, body, 10)
        k.tube('worn', [(4.1, 0.09, 0), (4.5, 0.05, 0)], 0.13, DARK, 10)
        k.box('worn', -2.1, 0.16, -0.7, -1.4, 0.55, 0.7, body, 0.04)
        for s in (-1, 1):
            k.text('07', 0.42, -0.6, 0.4, s * 0.93, 0 if s > 0 else math.pi, WHITE, whole=0.7)
    # Rings to aim at on both sides, and holes where somebody did.
    for s in (-1, 1):
        for r, c in ((0.5, WHITE), (0.36, SIGNAL), (0.22, WHITE), (0.09, SIGNAL)):
            pts = [(-1.9 + math.cos(t) * r, 0.98 + math.sin(t) * min(r, 0.31), s * (1.625 + (0.5 - r) * 0.02)) for t in [i / 24 * math.tau for i in range(24)]]
            k.mesh('worn', pts, [tuple(range(24)) if s > 0 else tuple(range(23, -1, -1))], c, 0.72)
        for i in range(16):
            x, y = k.rnd.uniform(-2.9, 2.0), k.rnd.uniform(0.75, 1.28)
            k.tube('worn', [(x, y, s * 1.6), (x, y, s * 1.645)], k.rnd.uniform(0.022, 0.05), 0x14110f, 6, 1)
    k.grime(0.5, 0.6)
    return k


def nets():
    """A camouflage net over four poles, 7 by 4.4, 2.9 high in the middle. The leaves are cut out as shapes, so light falls through it."""
    k = Kit(313)
    f = fbm(31)
    W, D = 3.5, 2.2
    def high(x, z):
        u, v = abs(x) / W, abs(z) / D
        return 2.45 + 0.5 * (1 - u) * (1 - v) + 0.16 * math.cos(u * math.pi * 2) * (1 - v) - 0.62 * max(0, u - 0.86) / 0.14 * (1 - v * 0.8) - 0.5 * max(0, v - 0.86) / 0.14 * (1 - u * 0.8) + 0.05 * f(x * 1.7, z * 1.7)
    for sx in (-1, 0, 1):
        for sz in (-1, 1):
            k.tube('worn', [(sx * 3.1, 0, sz * 1.9), (sx * 3.1, high(sx * 3.1, sz * 1.9) + 0.06, sz * 1.9)], 0.035, OLIVE, 6)
            k.rope('worn', (sx * 3.1, high(sx * 3.1, sz * 1.9), sz * 1.9), (sx * 3.7, 0.02, sz * 2.75), 0, 0.012, SAND, 4, 1)
    for i in range(9):
        x = -W + i * W / 4
        k.tube('worn', [(x, high(x, z), z) for z in [-D + j * D / 4 for j in range(9)]], 0.01, 0x4a4a30, 3, caps=False)
    for j in range(7):
        z = -D + j * D / 3
        k.tube('worn', [(x, high(x, z), z) for x in [-W + i * W / 5 for i in range(11)]], 0.01, 0x4a4a30, 3, caps=False)
    cols = (0x5f7a34, 0x47602c, 0x7f8f45, 0x8d7a4a, 0x3a4f2a, 0x6f8a3c)
    nx, nz = 40, 26
    for i in range(nx):
        for j in range(nz):
            x, z = -W + 2 * W * (i + 0.5 + k.rnd.uniform(-0.35, 0.35)) / nx, -D + 2 * D * (j + 0.5 + k.rnd.uniform(-0.35, 0.35)) / nz
            if f(x * 0.9 + 7, z * 0.9) < -0.42 or k.rnd.random() < 0.08:
                continue
            c = cols[int((f(x * 0.55, z * 0.55 + 3) * 0.9 + 0.5) * 5.99) % 6]
            a, r, t = k.rnd.uniform(0, 6.28), k.rnd.uniform(0.15, 0.27), k.rnd.uniform(-0.05, 0.05)
            u, v = (math.cos(a) * r, math.sin(a) * r), (-math.sin(a) * r * 0.6, math.cos(a) * r * 0.6)
            y = high(x, z)
            k.mesh('canvas', [(x + u[0], y + t, z + u[1]), (x + v[0], y - 0.03, z + v[1]), (x - u[0], y - t - 0.05, z - u[1]), (x - v[0], y + 0.02, z - v[1])], [(3, 2, 1, 0)], c, 1)
    return k


def board():
    """The board for the briefing: the valley drawn on it, pinned photographs, a red thread. 2.6 wide, it looks to +z."""
    k = Kit(317)
    k.whole = 0.85
    for x in (-1.2, 1.2):
        k.box('timber', x - 0.05, 0, -0.05, x + 0.05, 2.25, 0.05, 0x9a7a52, 0.008)
        k.beam('timber', (x, 0.9, -0.03), (x, 0.02, -0.6), 0.06, 0.06, 0x8a6a45)
    k.box('planks', -1.35, 0.85, 0.02, 1.35, 2.2, 0.07, 0xb08a5a, 0.008)
    k.box('worn', -1.25, 0.93, 0.07, 0.35, 2.12, 0.075, 0xe6dcbc)
    # Contour lines of the valley, the lanes and the course on it.
    for r, c in ((0.52, 0x8a9a5a), (0.42, 0x9aa86a), (0.3, 0xa8a070), (0.17, 0xb89a6a)):
        pts = [(-0.72 + math.cos(t) * r * (1.25 + 0.12 * math.sin(3 * t)), 1.54 + math.sin(t) * r * (0.94 + 0.1 * math.cos(2 * t + r * 5)), 0.077 + (0.55 - r) * 0.004) for t in [i / 28 * math.tau for i in range(28)]]
        k.mesh('painted', pts, [tuple(range(28))], c, 1)
    k.box('painted', -1.05, 1.36, 0.079, -0.72, 1.62, 0.08, 0x2f5f95)
    k.box('painted', -0.7, 1.36, 0.079, -0.36, 1.62, 0.08, 0xd06a2a)
    k.text('ALDER', 0.09, -0.95, 2.02, 0.076, 0, NAVY, 'painted')
    for x, y, a, c in ((0.62, 1.9, 0.06, 0x6f8a9a), (1.05, 1.82, -0.08, 0x8a7a5a), (0.6, 1.48, -0.04, 0x5a6a4a), (1.03, 1.36, 0.1, 0x9a8a72), (0.68, 1.08, 0.03, 0x54606a)):
        with k.at(x, y, 0.08, 0, 0, a):
            k.box('painted', -0.17, -0.14, 0, 0.17, 0.14, 0.004, 0xf4f0e4)
            k.box('painted', -0.15, -0.09, 0.004, 0.15, 0.12, 0.006, c)
            k.box('painted', -0.15, -0.09, 0.006, 0.15, 0.0, 0.007, 0x3c4638)
            k.box('painted', -0.012, 0.1, 0.006, 0.012, 0.124, 0.024, SIGNAL)
    for p, q in (((-0.88, 1.5), (0.62, 1.99)), ((-0.53, 1.5), (0.6, 1.57)), ((-0.4, 1.3), (0.68, 1.17)), ((0.62, 1.99), (1.05, 1.91))):
        k.beam('painted', (*p, 0.1), (*q, 0.1), 0.006, 0.006, SIGNAL, caps=False)
    k.box('worn', -1.42, 2.2, -0.1, 1.42, 2.25, 0.3, NAVY)
    k.box('lamp', -0.9, 2.17, 0.14, 0.9, 2.2, 0.2, LAMP)
    return k


def shotup():
    """Steel men who have done their duty, leaning on one another against a wall behind them (-z). 3 wide."""
    k = Kit(319)
    k.whole = 0.55
    man = [(-0.12, 0), (-0.25, 0), (-0.25, 0.95), (-0.31, 1.0), (-0.31, 1.42), (-0.12, 1.5), (-0.13, 1.76), (-0.06, 1.84), (0.06, 1.84), (0.13, 1.76), (0.12, 1.5), (0.31, 1.42), (0.31, 1.0), (0.25, 0.95), (0.25, 0)]
    for i, (x, z, lean, roll, c) in enumerate(((-1.15, 0.0, -0.2, 0.05, SIGNAL), (-0.55, 0.06, -0.2, -0.07, WHITE), (0.1, 0.02, -0.21, 0.04, 0x2f6fae), (0.62, 0.1, -0.24, -0.1, SIGNAL), (1.2, 0.04, -0.2, 0.1, WHITE))):
        with k.at(x, 0, z + 0.05, 0, lean, roll):
            n = len(man)
            k.mesh('worn', [(px, py, 0.012) for px, py in man] + [(px, py, -0.012) for px, py in man], [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))] + [(j, (j + 1) % n, (j + 1) % n + n, j + n) for j in range(n)], c)
            for r, cc in ((0.2, WHITE if c != WHITE else NAVY), (0.13, c), (0.06, WHITE if c != WHITE else NAVY)):
                k.mesh('worn', [(math.cos(t) * r, 1.18 + math.sin(t) * r, 0.0135 + (0.2 - r) * 0.012) for t in [j / 18 * math.tau for j in range(18)]], [tuple(range(18))], cc)
            for j in range(11):
                px, py = k.rnd.gauss(0, 0.12), k.rnd.gauss(1.2, 0.22)
                k.tube('worn', [(px, py, 0.01), (px, py, 0.02)], k.rnd.uniform(0.014, 0.026), 0x120f0d, 6, 1)
    return k


def rig():
    """Where jet packs run before anybody flies them: a frame on a blast plate, a pack in chains, hoses to a console. 2.6 wide, it looks to +z."""
    k = Kit(323)
    k.whole = 0.75
    k.box('tread', -1.4, 0, -1.0, 1.4, 0.05, 1.0, 0x8b9090, 0.01)
    for s in (-1, 1):
        for z in (-0.8, 0.8):
            k.beam('worn', (s * 1.25, 0.03, z), (s * 0.95, 2.5, 0), 0.09, 0.09, YELLOW)
        k.beam('worn', (s * 1.17, 0.75, -0.55), (s * 1.17, 0.75, 0.55), 0.06, 0.06, YELLOW)
    k.beam('worn', (-1.15, 2.5, 0), (1.15, 2.5, 0), 0.13, 0.16, YELLOW)
    k.box('worn', -0.3, 2.56, -0.02, 0.3, 2.8, 0.02, WHITE, 0.01)
    k.text('TEST 4', 0.13, 0, 2.68, 0.021, 0, SIGNAL)
    # The pack.
    k.box('worn', -0.24, 1.2, -0.13, 0.24, 1.86, 0.1, 0x3a4348, 0.05)
    k.box('worn', -0.17, 1.5, 0.1, 0.17, 1.78, 0.15, SIGNAL, 0.02)
    for s in (-1, 1):
        k.lathe('worn', [(0, 1.98), (0.09, 1.93), (0.12, 1.85), (0.12, 1.3), (0.09, 1.22), (0.07, 1.18), (0.13, 1.0), (0.11, 1.0), (0.05, 1.16)], WHITE, 14, x=s * 0.36)
        k.lathe('worn', [(0.123, 1.7), (0.123, 1.62)], NAVY, 14, x=s * 0.36)
        k.box('metal', s * 0.36 - 0.03, 1.4, 0.11, s * 0.36 + 0.03, 1.56, 0.14, 0xc8ccd0, 0.01)
        k.chain('metal', [(s * 0.2, 1.86, 0), (s * 0.5, 2.44, 0)], 0.08, 0.012, 0xa8a49c, 1)
        k.chain('metal', [(s * 0.36, 1.2, 0), (s * 1.1, 0.75, 0)], 0.08, 0.012, 0xa8a49c, 1)
    # The console and what feeds it.
    k.box('worn', 1.75, 0, -0.3, 2.35, 0.95, 0.3, 0x5d6b6e, 0.03)
    k.mesh('worn', [(1.75, 0.95, 0.3), (2.35, 0.95, 0.3), (2.35, 1.3, -0.25), (1.75, 1.3, -0.25)], [(0, 1, 2, 3)], DARK)
    for i, c in enumerate((0x35e06a, 0xffb02a, 0xff3a1c)):
        k.box('lamp', 1.85 + i * 0.17, 1.08, 0.1, 1.94 + i * 0.17, 1.13, 0.16, c)
    k.rope('worn', (1.76, 0.7, 0), (0.3, 1.3, -0.12), 0.45, 0.025, DARK, 6, 14)
    k.rope('worn', (1.76, 0.6, 0.1), (0.36, 1.35, -0.12), 0.6, 0.02, SIGNAL, 6, 14)
    for z in (-0.72, -0.45):
        k.lathe('worn', [(0, 1.32), (0.07, 1.3), (0.12, 1.2), (0.12, 0.02), (0, 0.02)], 0x3f86c4 if z < -0.6 else 0x3d8a52, 12, x=2.55, z=z)
    k.grime(0.3, 0.6)
    return k


def sock():
    """A windsock on its mast, 7.5 high; it blows to +x."""
    k = Kit(329)
    k.whole = 0.85
    k.box('slabwall', -0.4, -0.2, -0.4, 0.4, 0.25, 0.4, CONC, 0.03)
    k.tube('worn', [(0, 0.2, 0), (0, 7.5, 0)], 0.06, WHITE, 8)
    k.box('lamp', -0.07, 7.5, -0.07, 0.07, 7.66, 0.07, 0xff2a10, 0.02)
    n, rows = 14, []
    for i in range(11):
        t = i / 10
        rows.append((0.12 + t * 2.7, 7.1 - 0.5 * t * t, 0.42 - 0.2 * t + 0.02 * math.sin(i * 2.1)))
    for i, (a, b) in enumerate(zip(rows, rows[1:])):
        c = SIGNAL if i // 2 % 2 == 0 else WHITE
        pts = [(x, y + math.cos(t) * r, math.sin(t) * r) for x, y, r in (a, b) for t in [j / n * math.tau for j in range(n)]]
        out = [(j, (j + 1) % n, (j + 1) % n + n, j + n) for j in range(n)]
        k.mesh('canvas', pts, out + [f[::-1] for f in out], c, 1)
    return k


MODELS = {'rg_launch': launch, 'rg_control': control, 'rg_hulk': hulk, 'rg_net': nets, 'rg_board': board, 'rg_shotup': shotup, 'rg_rig': rig, 'rg_sock': sock}
if __name__ == '__main__':
    main(MODELS)
