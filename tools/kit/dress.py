"""What makes a yard look worked in: ropes, hoses, nets, scaffolds, gas bottles, machines that sell drinks.

blender -b --factory-startup -P tools/kit/dress.py -- [name ...]
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import Kit, V, fbm, main  # noqa: E402
from dock import DARK, STEEL, TEAL, TINT, WHITE, YELLOW, hazard  # noqa: E402

BLACK, HEMP, RED, BLUE, GREEN = 0x141516, 0xc9a26a, 0xc8321f, 0x1f62a8, 0x2f8a56
smooth = lambda t: t * t * (3 - 2 * t)


def ropecoil():
    """A mooring line laid down in a ring, its end thrown over it. The map tints it."""
    k = Kit(301)
    rnd = k.rnd
    pts = []
    for i in range(190):
        a = i / 26 * math.tau
        lay, turn = divmod(i / 26, 2.4)
        r = 0.36 + 0.1 * abs(turn - 1.2) + rnd.uniform(-0.006, 0.006)
        pts.append((math.cos(a) * r, 0.035 + lay * 0.058 + rnd.uniform(-0.004, 0.004), math.sin(a) * r))
    k.tube('canvas', pts, 0.033, TINT, 6)
    k.tube('canvas', [(0.4, 0.22, 0.1), (0.2, 0.25, 0.2), (0.0, 0.24, 0.38), (-0.1, 0.12, 0.6), (-0.05, 0.036, 0.85), (0.15, 0.034, 1.1), (0.5, 0.034, 1.25), (0.8, 0.034, 1.1)], 0.033, TINT, 6)
    k.tube('canvas', [(0.8, 0.034, 1.1), (0.88, 0.034, 1.05)], 0.038, RED, 6)
    return k


def hose():
    """A hose on the ground in lazy bends, about five metres along x, with brass at its ends. The map tints it."""
    k = Kit(302)
    pts = [V(-2.5 + 5 * t, 0.034, 0.5 * math.sin(t * 9) * (1 - 0.4 * t) + 0.16 * math.sin(t * 23)) for t in (i / 60 for i in range(61))]
    k.tube('canvas', pts, 0.034, TINT, 7)
    for p, q in ((pts[0], pts[1]), (pts[-1], pts[-2])):
        d = (p - q).normalized()
        k.tube('metal', [p - d * 0.05, p + d * 0.09], 0.046, 0xc79a4a, 10)
    return k


def hosereel():
    """A fire hose on its reel, hung on a wall behind it (z 0), 1.1 high."""
    k = Kit(303)
    k.box('worn', -0.42, 0.0, 0.0, 0.42, 1.05, 0.05, RED, 0.015, 0.85)
    with k.at(0, 0.52, 0.2, 0, math.pi / 2):
        k.lathe('worn', [(0.0, -0.12), (0.4, -0.12), (0.4, -0.12), (0.4, -0.1), (0.4, -0.1), (0.14, -0.1), (0.14, -0.1), (0.14, 0.1), (0.14, 0.1), (0.4, 0.1), (0.4, 0.1), (0.4, 0.12), (0.4, 0.12), (0.0, 0.12)], RED, 20, 0.85)
        for i in range(4):
            k.tube('canvas', [(math.cos(a / 18 * math.tau) * (0.2 + 0.045 * i), 0.07 - 0.046 * j, math.sin(a / 18 * math.tau) * (0.2 + 0.045 * i)) for j in range(1) for a in range(18)], 0.026, 0xe9dcc0, 5, closed=True)
    k.beam('worn', (0, 0.52, 0.04), (0, 0.52, 0.36), 0.05, 0.05, STEEL)
    k.tube('canvas', [(0.32, 0.5, 0.2), (0.34, 0.2, 0.22), (0.3, -0.2, 0.2), (0.32, -0.32, 0.18)], 0.026, 0xe9dcc0, 6)
    k.tube('metal', [(0.32, -0.32, 0.18), (0.32, -0.46, 0.17)], [0.034, 0.018], 0xc79a4a, 8)
    return k


def net():
    """A cargo net thrown over something 1.2 high: three metres wide, its foot on the ground before it (z 0 is the face it hangs on)."""
    k = Kit(304)
    n = fbm(5)
    # Along the net from behind the top edge, over it and down to the ground.
    def at(u, w):
        s = w * 3.0
        if s < 0.8:
            p = V(0, 1.21, -0.8 + s)
        elif s < 1.95:
            t = (s - 0.8) / 1.15
            p = V(0, 1.21 - 1.17 * t, 0.03 + 0.16 * smooth(t))
        else:
            p = V(0, 0.03, 0.2 + s - 1.95)
        x = -1.5 + 3 * u
        return V(x + 0.05 * n(u * 5, w * 6), p.y + 0.012 * n(u * 9 + 3, w * 7), p.z + (0.06 * n(u * 6, w * 5 + 2) if s > 0.8 else 0) + (0.25 * n(u * 3 + 7, 1) * max(0, w - 0.75) * 4))
    for i in range(16):
        k.tube('canvas', [at(i / 15, j / 22) for j in range(23)], 0.011 if 0 < i < 15 else 0.022, TINT, 4, caps=False)
    for j in range(16):
        k.tube('canvas', [at(i / 15, j / 15) + V(0, 0.008, 0.004) for i in range(16)], 0.011 if 0 < j < 15 else 0.022, TINT, 4, caps=False)
    return k


def scaffold():
    """Two bays of scaffolding, 5 metres along x, 1.1 deep and 6.4 high, its back to a wall behind z 0. Tubes, planks, a ladder."""
    k = Kit(305)
    rnd = k.rnd
    k.whole = 0.62
    xs, zs = (-2.5, 0, 2.5), (0.12, 1.2)
    for x in xs:
        for z in zs:
            k.tube('worn', [(x, 0.04, z), (x, 6.9 if z > 1 else 6.5, z)], 0.026, 0xb9c0c2, 7)
            k.box('worn', x - 0.09, 0, z - 0.09, x + 0.09, 0.03, z + 0.09, STEEL, whole=0.4)
            k.box('timber', x - 0.2, -0.0, z - 0.14, x + 0.2, 0.02, z + 0.14, 0xb98a50)
    for y in (2.1, 4.2, 6.3):
        for z in zs:
            k.tube('worn', [(-2.7, y, z + 0.05), (2.7, y, z + 0.05)], 0.026, YELLOW, 7)
        for x in xs:
            k.tube('worn', [(x + 0.05, y - 0.05, -0.05), (x + 0.05, y - 0.05, 1.42)], 0.026, 0xb9c0c2, 7)
            for z in zs:
                k.box('worn', x - 0.045, y - 0.09, z - 0.04, x + 0.09, y + 0.04, z + 0.09, STEEL, 0.01, 0.35)
        for i in range(5):
            a = rnd.uniform(-0.15, 0.1)
            k.box('timber', -2.7 + a, y + 0.03, 0.12 + i * 0.225, 2.72 + a, y + 0.07, 0.33 + i * 0.225, (0xd9a862, 0xc8955a, 0xe2b878)[i % 3])
        for h in (0.55, 1.05):
            if y < 6:
                k.tube('worn', [(-2.6, y + h, 1.25), (2.6, y + h, 1.25)], 0.024, YELLOW, 6)
        k.box('timber', -2.6, y + 0.07, 1.22, 2.6, y + 0.22, 1.25, 0xe0b070)
    for a, b in (((-2.5, 0.2), (0, 2.1)), ((2.5, 2.2), (0, 4.2)), ((-2.5, 4.3), (0, 6.3)), ((0, 0.2), (2.5, 2.1))):
        k.tube('worn', [(a[0], a[1], 1.27), (b[0], b[1], 1.27)], 0.024, 0xb9c0c2, 6)
    with k.at(1.5, 0, 1.0, 0, -0.12):
        k.ladder(0, 0, 0, 2.5, 0.42, 0xb9c0c2)
    k.cyl('worn', -1.8, 2.17, 0.6, 2.43, 0.14, BLUE, 12)
    k.cyl('worn', -1.4, 2.17, 0.75, 2.39, 0.12, WHITE, 12)
    return k


def gasrack():
    """Eight tall gas bottles chained into a cage, 1.7 wide."""
    k = Kit(306)
    for i in range(8):
        x, z = -0.6 + (i % 4) * 0.4, -0.16 + (i // 4) * 0.33
        c = (0x2c6fb0, 0xd8d2c4, 0x2f8a56, 0xd8a020, 0xb8321f, 0x3d4447, 0x2c6fb0, 0xd8a020)[i]
        k.lathe('worn', [(0.0, 0.08), (0.115, 0.08), (0.115, 0.08), (0.12, 1.28), (0.108, 1.38), (0.07, 1.46), (0.035, 1.5)], c, 14, 0.85, x, z)
        k.lathe('worn', [(0.05, 1.48), (0.06, 1.5), (0.06, 1.66), (0.04, 1.7), (0, 1.7)], WHITE if i % 3 else 0x3a3e40, 8, 0.8, x, z)
    k.box('worn', -0.88, 0, -0.38, 0.88, 0.08, 0.38, YELLOW, 0.01, 0.6)
    for x in (-0.84, 0.84):
        for z in (-0.34, 0.34):
            k.beam('worn', (x, 0.05, z), (x, 1.75 if z < 0 else 1.05, z), 0.05, 0.05, YELLOW, whole=0.6)
        k.beam('worn', (x, 1.03, -0.34), (x, 1.03, 0.34), 0.04, 0.04, YELLOW, whole=0.6)
    for y in (0.62, 1.7):
        k.beam('worn', (-0.84, y, -0.34), (0.84, y, -0.34), 0.04, 0.04, YELLOW, whole=0.6)
    k.chain('worn', [(-0.84, 1.0, 0.36), (-0.3, 0.86, 0.38), (0.3, 0.86, 0.38), (0.84, 1.0, 0.36)], 0.07, 0.008, 0x8a8f90, 0.7, 3, 6)
    k.box('worn', -0.3, 1.35, -0.385, 0.3, 1.68, -0.37, WHITE, whole=0.9)
    k.text('NO FLAMES', 0.09, 0, 1.52, -0.386, math.pi, RED, whole=0.95, steps=1)
    return k


def vending():
    """A machine that sells cans, lit from inside, its back to a wall: 0.95 wide, 1.9 high, its front at z 0.8."""
    k = Kit(307)
    k.whole = 0.92
    k.box('worn', -0.475, 0.06, 0.02, 0.475, 1.9, 0.74, TINT, 0.03)
    k.box('plate', -0.45, 0, 0.06, 0.45, 0.08, 0.7, BLACK)
    # The window with three rows of cans, the bright board above it, a slot below.
    k.box('plate', -0.4, 0.62, 0.70, 0.2, 1.42, 0.745, 0x0c1a22)
    k.box('lamp', -0.43, 1.5, 0.735, 0.43, 1.84, 0.765, 0x2fb6c8, 0.01)
    k.text('ICE CALM', 0.17, 0, 1.69, 0.766, 0, 0xffffff, 'lamp', 1, steps=2)
    k.text('COLD AS THE BAY', 0.055, 0, 1.55, 0.766, 0, 0xd9f6ff, 'lamp', 1, steps=1)
    for j in range(3):
        y = 0.68 + j * 0.25
        k.box('lamp', -0.39, y - 0.02, 0.746, 0.19, y - 0.005, 0.755, 0xbfe9f2)
        for i in range(5):
            c = (0x2fb6c8, 0xe2542a, 0xf2c23a, 0x3fae6a, 0xe8e4da)[(i + j) % 5]
            k.cyl('metal', -0.33 + i * 0.115, y, 0.775, y + 0.17, 0.04, c, 10, caps='t')
    k.box('worn', -0.43, 0.58, 0.74, 0.23, 0.62, 0.84, 0xb9c0c2, whole=0.9)
    k.box('worn', -0.43, 1.42, 0.74, 0.23, 1.46, 0.84, 0xb9c0c2, whole=0.9)
    for x in (-0.43, 0.2):
        k.box('worn', x, 0.6, 0.74, x + 0.03, 1.44, 0.84, 0xb9c0c2, whole=0.9)
    k.box('worn', 0.27, 0.95, 0.735, 0.42, 1.4, 0.76, 0x23282b, 0.008)
    for i in range(6):
        k.box('lamp', 0.3, 1.32 - i * 0.055, 0.76, 0.39, 1.35 - i * 0.055, 0.768, 0xffd98a if i else 0x62f08a)
    k.box('plate', -0.28, 0.24, 0.735, 0.28, 0.46, 0.75, BLACK)
    k.box('worn', -0.3, 0.46, 0.735, 0.3, 0.49, 0.78, 0xb9c0c2)
    return k


def lockers():
    """Six steel lockers against a wall, 1.8 wide, two of them open a hand. The map tints them."""
    k = Kit(308)
    k.box('worn', -0.92, 0.0, 0.0, 0.92, 1.95, 0.42, 0x4a5356, whole=0.8, skip='f')
    k.box('plate', -0.9, 0.1, 0.0, 0.9, 1.93, 0.02, 0x14181a, skip='k')
    k.box('worn', -0.92, 0.0, 0.0, 0.92, 0.1, 0.45, 0x3a4144, whole=0.6)
    for i in range(6):
        x = -0.9 + i * 0.3
        with k.at(x + 0.005, 0.12, 0.42, -0.5 if i == 1 else -0.22 if i == 4 else 0):
            k.box('worn', 0, 0, 0, 0.29, 1.8, 0.025, TINT, 0.008, 0.84)
            for j in range(4):
                k.box('plate', 0.07, 1.52 + j * 0.05, 0.0255, 0.22, 1.535 + j * 0.05, 0.026, BLACK)
            k.box('worn', 0.235, 0.85, 0.025, 0.26, 1.0, 0.05, STEEL, whole=0.8)
            k.box('worn', 0.09, 1.3, 0.0255, 0.2, 1.38, 0.027, WHITE, whole=0.9)
    k.box('worn', -0.5, 1.95, 0.05, 0.1, 2.2, 0.4, 0xb98a50, 0.01)
    return k


def bench():
    """Where people sit between shifts: a table with two benches, mugs, a lunch box, 1.8 along x."""
    k = Kit(309)
    rnd = k.rnd
    for i in range(4):
        k.box('timber', -0.9, 0.72, -0.36 + i * 0.185, 0.9, 0.76, -0.36 + i * 0.185 + 0.17, (0xd9a862, 0xc8955a, 0xe2b878, 0xcf9d5c)[i], 0.006)
    for s in (-1, 1):
        for i in range(2):
            k.box('timber', -0.9, 0.42, s * 0.62 - 0.14 + i * 0.145, 0.9, 0.455, s * 0.62 - 0.14 + i * 0.145 + 0.135, (0xd9a862, 0xc8955a)[i], 0.006)
        for x in (-0.7, 0.7):
            k.beam('worn', (x, 0, s * 0.68), (x, 0.72, s * 0.22), 0.05, 0.05, TINT)
            k.beam('worn', (x, 0.4, 0), (x, 0.4, s * 0.74), 0.05, 0.04, TINT)
    for x, z, c in ((-0.5, 0.12, RED), (0.2, -0.2, WHITE), (0.62, 0.1, BLUE)):
        k.lathe('worn', [(0.0, 0.762), (0.04, 0.762), (0.04, 0.762), (0.042, 0.86), (0.036, 0.86), (0.034, 0.79), (0, 0.79)], c, 12, 0.95, x, z)
    k.box('worn', -0.2, 0.76, 0.02, 0.1, 0.9, 0.22, YELLOW, 0.02, 0.9)
    k.tube('worn', [(-0.12, 0.9, 0.12), (-0.1, 0.95, 0.12), (0.0, 0.95, 0.12), (0.02, 0.9, 0.12)], 0.01, DARK, 5)
    return k


def paint():
    """Cans of paint, a tray, a roller, spots of colour on a board: 1.1 metres across, nothing higher than 0.4."""
    k = Kit(310)
    k.box('timber', -0.6, 0.0, -0.4, 0.6, 0.02, 0.4, 0xc9a26a)
    n = fbm(9)
    for x, z, r, c in ((-0.3, -0.1, 0.16, 0x1f9a8a), (0.24, 0.16, 0.12, 0xe2542a), (0.05, -0.24, 0.09, 0xf2c23a)):
        k.mesh('worn', [(x + math.cos(a) * r * (1 + 0.35 * n(a * 1.3, x)), 0.0225, z + math.sin(a) * r * (1 + 0.35 * n(a * 1.3, x))) for a in (-i / 14 * math.tau for i in range(14))], [tuple(range(14))], c, 1)
    for x, z, h, r, c, lid in ((-0.38, 0.12, 0.3, 0.13, 0x1f9a8a, 0), (-0.12, 0.2, 0.3, 0.13, 0xf2ede0, 1), (0.4, -0.12, 0.3, 0.13, 0xe2542a, 0), (0.42, 0.18, 0.2, 0.09, 0xf2c23a, 1), (0.12, -0.02, 0.2, 0.09, 0x1f62a8, 0)):
        k.cyl('worn', x, 0.022, z, h, r, 0xb9c0c2, 14, caps='')
        k.cyl('worn', x, 0.06, z, h - 0.05, r + 0.003, c, 14, whole=0.92, caps='')
        k.cyl('worn', x, h - 0.03 if not lid else h - 0.005, z, h - 0.02 if not lid else h + 0.005, r - (0.004 if not lid else -0.004), c if not lid else 0xb9c0c2, 14, whole=1, caps='t')
        k.tube('plate', [(x - r, h - 0.03, z), (x - r * 0.7, h + 0.06, z + 0.03), (x, h + 0.1, z + 0.05), (x + r * 0.7, h + 0.06, z + 0.03), (x + r, h - 0.03, z)], 0.004, 0x8a8f90, 3)
    k.tube('canvas', [(-0.06, 0.07, -0.3), (0.18, 0.07, -0.3)], 0.04, 0xe2542a, 10)
    k.tube('worn', [(0.2, 0.07, -0.3), (0.24, 0.07, -0.3), (0.24, 0.05, -0.12), (0.3, 0.03, 0.02)], 0.007, STEEL, 5)
    k.tube('worn', [(0.3, 0.03, 0.02), (0.38, 0.03, 0.03)], 0.016, YELLOW, 6)
    return k


def drain():
    """A grille of iron in a concrete frame, flush with the ground: 3 metres along x."""
    k = Kit(311)
    for s in (-1, 1):
        k.box('worn', -1.5, -0.05, s * 0.2, 1.5, 0.008, s * 0.16, 0x4a4e50, whole=0.6)
    for i in range(38):
        x = -1.48 + i * 0.08
        k.box('worn', x - 0.012, -0.05, -0.165, x + 0.012, 0.006, 0.165, 0x3f4344, whole=0.6, skip='bkf')
    k.box('plate', -1.5, -0.06, -0.17, 1.5, -0.045, 0.17, 0x050606)
    return k


def manhole():
    """A round iron lid in its ring, flush with the ground, 0.8 across."""
    k = Kit(312)
    k.lathe('worn', [(0.44, -0.01), (0.42, 0.009), (0.35, 0.009), (0.345, -0.01), (0.335, -0.01), (0.33, 0.006), (0.33, 0.006), (0.0, 0.006)], 0x4a4e50, 26, 0.7)
    for i in range(-3, 4):
        for j in range(-3, 4):
            if math.hypot(i, j) < 3.3:
                k.box('worn', i * 0.085 - 0.028, 0.006, j * 0.085 - 0.012, i * 0.085 + 0.028, 0.011, j * 0.085 + 0.012, 0x6a6e70, whole=0.6, skip='b')
    return k


def sling():
    """A load on its way up: two crates and drums on a pallet in a net, hung from a point at y 0, 4.6 metres below it."""
    k = Kit(313)
    y = -4.4
    for i in range(3):
        k.box('timber', -0.8, y - 0.2, -0.62 + i * 0.5, 0.8, y - 0.1, -0.5 + i * 0.5, 0xb98a50)
    for i in range(7):
        k.box('timber', -0.82, y - 0.1, -0.66 + i * 0.19, 0.82, y - 0.06, -0.66 + i * 0.19 + 0.17, 0xd9a862)
    k.box('timber', -0.78, y - 0.06, -0.6, 0.1, y + 0.72, 0.55, 0xe3ae62, 0.02)
    k.box('timber', -0.7, y + 0.72, -0.5, -0.05, y + 1.2, 0.3, 0xd39c58, 0.02)
    for x, z, c in ((0.42, -0.3, BLUE), (0.42, 0.28, YELLOW)):
        k.lathe('worn', [(0.29, y - 0.05), (0.29, y + 0.84), (0.29, y + 0.84), (0.0, y + 0.84)], c, 16, 0.75, x, z)
        for h in (0.25, 0.52):
            k.lathe('worn', [(0.29, y + h - 0.02), (0.305, y + h), (0.29, y + h + 0.02)], c, 16, 0.7, x, z)
    for sx in (-1, 1):
        for sz in (-1, 1):
            k.tube('canvas', [(sx * 0.82, y - 0.14, sz * 0.62), (sx * 0.84, y + 0.72, sz * 0.62), (sx * 0.72, y + 1.3, sz * 0.5), (0, -0.25, 0)], 0.018, 0xe2542a, 5)
    k.tube('worn', [(0, -0.3, 0), (0, 0.0, 0)], 0.05, STEEL, 8, 0.5)
    return k


def fan():
    """A big wall fan in its cage: 2.2 square, the wall behind z 0. The blades are a model of their own."""
    k = Kit(314)
    for a, b in (((-1.1, 0), (1.1, 0.12)), ((-1.1, 2.08), (1.1, 2.2)), ((-1.1, 0.12), (-0.98, 2.08)), ((0.98, 0.12), (1.1, 2.08))):
        k.box('worn', a[0], a[1], 0, b[0], b[1], 0.42, TINT, 0.012, 0.7)
    with k.at(0, 1.1, 0.4, 0, math.pi / 2):
        for r in (0.18, 0.38, 0.58, 0.78, 0.96):
            k.tube('worn', [(math.cos(a / 28 * math.tau) * r, 0, math.sin(a / 28 * math.tau) * r) for a in range(28)], 0.01, YELLOW, 4, 0.7, closed=True)
        for i in range(8):
            a = i / 8 * math.pi
            k.beam('worn', (math.cos(a) * 0.98, 0.012, math.sin(a) * 0.98), (-math.cos(a) * 0.98, 0.012, -math.sin(a) * 0.98), 0.016, 0.012, YELLOW, whole=0.7)
    k.box('plate', -0.98, 0.12, 0.0, 0.98, 2.08, 0.02, 0x06080a, skip='k')
    return k


def blades():
    """The blades of `fan`, about the middle, turning around y."""
    k = Kit(315)
    k.lathe('worn', [(0.0, -0.08), (0.15, -0.08), (0.15, 0.0), (0.13, 0.05), (0.0, 0.07)], STEEL, 14, 0.6)
    for i in range(5):
        with k.at(0, 0, 0, i / 5 * math.tau):
            q = [(0.12, 0.05, -0.1), (0.5, 0.06, -0.2), (0.88, 0.05, -0.24), (0.12, -0.05, 0.1), (0.5, -0.05, 0.18), (0.88, -0.03, 0.16)]
            k.mesh('worn', q, [(0, 3, 4, 1), (1, 4, 5, 2), (1, 4, 3, 0), (2, 5, 4, 1)], 0x8f989a, 0.55, True)
    return k


main({f.__name__: f for f in (ropecoil, hose, hosereel, net, scaffold, gasrack, vending, lockers, bench, paint, drain, manhole, sling, fan, blades)})
