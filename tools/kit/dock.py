"""What stands on the quay of Drydock: cranes, stores, lamps, a bridge, platforms, and the town across the water.

blender -b --factory-startup -P tools/kit/dock.py -- [name ...]
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import Kit, V, fbm, main  # noqa: E402

TINT, WHITE, DARK, STEEL, YELLOW, ORANGE, TEAL = 0xffffff, 0xe4ddcb, 0x22282b, 0x8a9094, 0xf2b01e, 0xf0741a, 0x0f6f78
LAMP = 0xfff0d0


def hazard(k, x0, y0, z, x1, y1, n, out=0.002):
    """Black bars that lean, on something yellow that faces +z."""
    w = (x1 - x0) / n
    h = y1 - y0
    for i in range(n):
        a = x0 + i * w
        q = [(max(x0, min(x1, a + dx)), y, z + out) for dx, y in ((0, y0), (w * 0.5, y0), (w * 0.5 + min(h, w * 0.5), y1), (min(h, w * 0.5), y1))]
        k.mesh('worn', q, [(0, 1, 2, 3)], 0x191a1b, 0.8)


def portal():
    """A gantry on rails, legs at x +-4 and z +-3.25, open below."""
    k = Kit(11)
    k.light = True
    k.whole = 0.82
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * 4, sz * 3.25
            # Wheels in their frame, then the leg, wide at the top.
            k.box('worn', x - 0.95, 0.34, z - 0.26, x + 0.95, 0.86, z + 0.26, TINT, 0.03, 0.7)
            k.box('worn', x - 1.06, 0.3, z - 0.18, x - 0.95, 0.6, z + 0.18, YELLOW, 0.02)
            k.box('worn', x + 0.95, 0.3, z - 0.18, x + 1.06, 0.6, z + 0.18, YELLOW, 0.02)
            for dx in (-0.62, -0.02, 0.58):
                with k.at(x + dx + 0.02, 0.27, z, 0, math.pi / 2):
                    k.lathe('worn', [(0.05, -0.3), (0.13, -0.3), (0.13, -0.3), (0.27, -0.27), (0.27, 0.27), (0.27, 0.27), (0.13, 0.3), (0.05, 0.3)], STEEL, 14, 0.35)
            k.box('worn', x - 0.3, 0.86, z - 0.3, x + 0.3, 2.3, z + 0.3, YELLOW, 0.03, 0.7)
            for yaw in (0, math.pi / 2, math.pi, -math.pi / 2):
                with k.at(x, 0, z, yaw):
                    hazard(k, -0.27, 0.95, 0.3, 0.27, 2.2, 2)
            rows = [[(x + dx * w, y, z + dz * w) for dx, dz in ((-1, 1), (1, 1), (1, -1), (-1, -1), (-1, 1))] for y, w in ((2.3, 0.3), (6.4, 0.38), (7.6, 0.52))]
            k.loft('worn', rows, TINT, smooth=False)
            k.box('worn', x - 0.42, 2.22, z - 0.42, x + 0.42, 2.34, z + 0.42, TINT, 0.02)
            for dy in (3.6, 5.2):
                k.box('worn', x - 0.4, dy, z - 0.4, x + 0.4, dy + 0.06, z + 0.4, TINT)
    for sz in (-1, 1):
        k.box('worn', -4.7, 7.6, sz * 3.25 - 0.45, 4.7, 8.7, sz * 3.25 + 0.45, TINT, 0.04)
        k.beam('worn', (-4, 6.0, sz * 3.25), (-1.6, 7.65, sz * 3.25), 0.3, 0.3, TINT)
        k.beam('worn', (4, 6.0, sz * 3.25), (1.6, 7.65, sz * 3.25), 0.3, 0.3, TINT)
        for x in range(-4, 5):
            k.box('worn', x * 1.05 - 0.03, 7.62, sz * 3.72, x * 1.05 + 0.03, 8.68, sz * 3.69, TINT)
    for sx in (-1, 1):
        k.box('worn', sx * 4 - 0.4, 7.7, -2.8, sx * 4 + 0.4, 8.6, 2.8, TINT, 0.04)
        k.beam('worn', (sx * 4, 6.0, -3.25), (sx * 4, 7.7, -1.5), 0.26, 0.26, TINT)
        k.beam('worn', (sx * 4, 6.0, 3.25), (sx * 4, 7.7, 1.5), 0.26, 0.26, TINT)
        k.beam('worn', (sx * 1.4, 7.7, -2.8), (sx * 1.4, 7.7, 2.8), 0.4, 0.8, TINT)
    k.box('tread', -4.9, 8.7, -4.1, 4.9, 8.76, 4.1, 0x8d9296)
    k.rail([(-4.85, 8.76, -4.05), (-4.85, 8.76, 4.05), (4.85, 8.76, 4.05), (4.85, 8.76, -4.05), (-4.85, 8.76, -4.05)], 1.05, 0.024, YELLOW, every=1.6, n=4)
    # A ladder up one leg, lamps under the frame.
    with k.at(4.0, 0, 3.72):
        k.ladder(0, 2.4, 0, 8.7, 0.45, YELLOW, cage=True)
    for x in (-3, 3):
        k.box('worn', x - 0.3, 7.44, 3.5, x + 0.3, 7.6, 3.8, DARK, 0.02)
        k.box('lamp', x - 0.26, 7.42, 3.53, x + 0.26, 7.45, 3.77, LAMP)
    for s in (0, math.pi):
        with k.at(0, 0, 0, s):
            k.box('worn', -1.7, 7.72, 3.705, 1.7, 8.58, 3.72, WHITE, whole=0.85)
            k.text('HARROW BAY', 0.46, 0, 8.15, 3.722, 0, TEAL, whole=0.85, wide=1.1)
    return k


def portaltop():
    """The part of a quay crane that turns: engine house, cab, jib toward -z, weights behind. Its floor is at y 0."""
    k = Kit(12)
    k.whole = 0.84
    k.cyl('worn', 0, 0, 0, 0.5, 1.9, DARK, 24)
    k.cyl('worn', 0, 0.5, 0, 0.9, 1.6, TINT, 24)
    k.box('worn', -1.7, 0.9, -2.2, 1.7, 1.2, 4.4, TINT, 0.03)
    k.box('worn', -1.5, 1.2, -0.4, 1.5, 3.7, 3.6, WHITE, 0.05, 0.86)
    k.box('worn', -1.62, 3.68, -0.55, 1.62, 3.8, 3.75, TINT, 0.03)
    for s in (-1, 1):
        for i in range(7):
            k.box('plate', s * 1.5, 1.7 + i * 0.13, 1.9, s * 1.53, 1.76 + i * 0.13, 3.1, 0x33383a)
        k.box('worn', s * 1.5, 1.2, 0.2, s * 1.53, 3.1, 1.0, TINT, whole=0.8)
        k.box('worn', s * 1.505, 3.2, -0.38, s * 1.52, 3.45, 3.58, ORANGE)
    k.box('worn', -1.75, 1.0, 3.6, 1.75, 2.7, 4.7, DARK, 0.06, 0.7)
    with k.at(0, 0, 4.7):
        k.box('worn', -1.7, 1.2, 0, 1.7, 1.7, 0.012, YELLOW)
        hazard(k, -1.7, 1.2, 0.012, 1.7, 1.7, 6)
    # The cab sits forward on the left, glass on three sides.
    with k.at(-2.25, 1.0, -1.5):
        k.box('worn', -0.75, 0, -0.9, 0.75, 0.75, 0.9, TINT, 0.04)
        k.box('glass', -0.72, 0.75, -0.87, 0.72, 1.85, 0.87, TINT)
        for x in (-0.72, 0.72):
            for z in (-0.87, 0, 0.87):
                k.beam('worn', (x, 0.75, z), (x, 1.85, z), 0.07, 0.07, TINT)
        k.box('worn', -0.85, 1.85, -1.05, 0.85, 1.97, 0.95, WHITE, 0.03)
    # The jib and what holds it.
    foot, tip = V(0, 1.6, -2.0), V(0, 15.2, -17.5)
    d = (tip - foot).normalized()
    k.lattice('worn', foot, foot + d * 4, 1.0, 0.5, 3, 0.075, TINT, taper=1.5)
    a = foot + d * 4
    k.lattice('worn', a, tip, 1.5, 0.95, 13, 0.07, TINT, taper=0.42)
    k.box('worn', -0.35, tip.y - 0.35, tip.z - 0.5, 0.35, tip.y + 0.3, tip.z + 0.2, YELLOW, 0.03)
    with k.at(0, tip.y, tip.z - 0.45, 0, 0, math.pi / 2):
        k.cyl('worn', 0, -0.1, 0, 0.1, 0.42, DARK, 16)
    top = V(0, 8.4, 1.6)
    for s in (-1, 1):
        k.beam('worn', (s * 1.2, 1.2, -0.6), (s * 0.35, 8.4, 1.6), 0.22, 0.22, TINT)
        k.beam('worn', (s * 1.2, 1.2, 3.4), (s * 0.35, 8.4, 1.6), 0.22, 0.22, TINT)
        k.rope('plate', (s * 0.3, 8.4, 1.6), (s * 0.3, tip.y + 0.2, tip.z + 0.4), 0.25, 0.035, 0x1c1e1f, 4, 8)
        k.rope('plate', (s * 0.18, 8.4, 1.6), (s * 0.4, foot.y + d.y * 12, foot.z + d.z * 12), 0.12, 0.03, 0x1c1e1f, 4, 6)
    k.beam('worn', (-0.5, 8.4, 1.6), (0.5, 8.4, 1.6), 0.3, 0.3, TINT)
    k.beam('worn', (-0.8, 5.0, 2.4 - 1.5), (0.8, 5.0, 2.4 - 1.5), 0.12, 0.12, TINT)
    k.cyl('lamp', 0, 8.55, 1.6, 8.75, 0.1, 0xff5030, 8)
    return k


def hook():
    """A hook block on its ropes, hung from y 0, about 9 metres long."""
    k = Kit(13)
    for x in (-0.16, 0.16):
        k.tube('plate', [(x, 0, 0), (x, -8, 0)], 0.022, 0x1c1e1f, 4, caps=False)
    k.box('worn', -0.3, -8.75, -0.17, 0.3, -8.0, 0.17, YELLOW, 0.05, 0.75)
    for z in (-0.172, 0.172):
        with k.at(0, 0, z, 0 if z > 0 else math.pi):
            hazard(k, -0.26, -8.62, 0, 0.26, -8.4, 3)
    k.tube('worn', [(0, -8.75, 0), (0, -9.05, 0), (0.17, -9.2, 0), (0.2, -9.42, 0), (0.04, -9.6, 0), (-0.17, -9.5, 0), (-0.2, -9.34, 0)], [0.07, 0.07, 0.08, 0.09, 0.08, 0.06, 0.02], 0x33302c, 8, 0.4)
    return k


def shore():
    """A ship-to-shore crane, far off: legs astride, a boom far over the water toward -z. 45 metres high."""
    k = Kit(14)
    for sx in (-1, 1):
        for z in (0, 15):
            k.box('worn', sx * 7 - 0.7, 0, z - 0.7, sx * 7 + 0.7, 27, z + 0.7, TINT, 0.05)
            k.box('worn', sx * 7 - 2.2, 0, z - 0.8, sx * 7 + 2.2, 1.6, z + 0.8, DARK)
        k.beam('worn', (sx * 7, 14, 0), (sx * 7, 14, 15), 1.0, 1.4, TINT)
        k.beam('worn', (sx * 7, 2, 15), (sx * 7, 14, 0.4), 0.5, 0.5, TINT)
        k.beam('worn', (sx * 7, 14, 15), (sx * 7, 27, 0.4), 0.5, 0.5, TINT)
        k.beam('worn', (sx * 7, 27, 0), (sx * 1.2, 45, 3), 0.8, 0.8, TINT)
        k.beam('worn', (sx * 7, 27, 15), (sx * 1.2, 45, 3), 0.6, 0.6, TINT)
        k.lattice('worn', (sx * 2.4, 28.4, 26), (sx * 2.4, 28.4, -42), 0.9, 2.0, 18, 0.16, TINT)
    for z in (0, 15):
        k.box('worn', -7.7, 26, z - 0.8, 7.7, 28, z + 0.8, TINT, 0.05)
        k.box('worn', -7, 13.3, z - 0.5, 7, 14.7, z + 0.5, TINT)
    for z in range(-42, 27, 8):
        k.box('worn', -2.4, 27.2, z - 0.2, 2.4, 27.6, z + 0.2, TINT)
    k.box('worn', -3.6, 29.4, 14, 3.6, 33.2, 23, WHITE, 0.1)
    k.box('worn', -1.6, 24.4, -14, 1.6, 27, -11, WHITE, 0.1)
    for sx in (-1, 1):
        for z in (-20, -40):
            k.beam('worn', (sx * 1.2, 45, 3), (sx * 2.4, 29.3, z), 0.16, 0.16, TINT)
        k.beam('worn', (sx * 1.2, 45, 3), (sx * 2.4, 29.3, 25), 0.16, 0.16, TINT)
    k.box('worn', -1.6, 44.6, 2.4, 1.6, 45.6, 3.6, TINT)
    k.box('lamp', -0.2, 45.6, 2.8, 0.2, 46, 3.2, 0xff4020)
    return k


def cabledrum():
    """A wooden drum with thick cable, lying on its rims, axle along x. 1.7 metres high."""
    k = Kit(15)
    R, W = 0.85, 0.52
    with k.at(0, R, 0, 0, 0, math.pi / 2):
        for s in (-1, 1):
            y = s * W
            for i in range(9):
                a, b = -R + i * 2 * R / 9 + 0.008, -R + (i + 1) * 2 * R / 9 - 0.008
                n = 5
                edge = lambda x: math.sqrt(max(0, R * R - x * x))
                xs = [a + (b - a) * j / n for j in range(n + 1)]
                top = [(x, y + s * 0.04, edge(x)) for x in xs] + [(x, y + s * 0.04, -edge(x)) for x in reversed(xs)]
                bot = [(x, y - s * 0.04, z) for x, _, z in top]
                m = len(top)
                c = (0xd8a860, 0xc99a58, 0xe0b46c)[i % 3]
                k.mesh('timber', top + bot, [tuple(range(m)) if s > 0 else tuple(range(m))[::-1], tuple(range(m, 2 * m))[::-1] if s > 0 else tuple(range(m, 2 * m))] + [((j, m + j, m + (j + 1) % m, (j + 1) % m) if s > 0 else (j, (j + 1) % m, m + (j + 1) % m, m + j)) for j in range(m)], c, turn=1)
            k.lathe('worn', [(R + 0.012, y - 0.045), (R + 0.012, y + 0.045)], DARK, 28, 0.5)
            k.lathe('worn', [(0.2, y), (0.2, y + 0.055), (0.0, y + 0.055)] if s > 0 else [(0.0, y - 0.055), (0.2, y - 0.055), (0.2, y)], DARK, 14, 0.4)
            for j in range(6):
                a = j / 6 * math.tau
                k.cyl('worn', math.cos(a) * 0.52, min(y, y + s * 0.07), math.sin(a) * 0.52, max(y, y + s * 0.07), 0.025, STEEL, 6)
        # The cable in turns.
        prof = []
        for i in range(17):
            y0 = -W + 0.04 + i * (2 * W - 0.08) / 17
            h = (2 * W - 0.08) / 17
            prof += [(0.6, y0 + 0.002), (0.632, y0 + h * 0.3), (0.632, y0 + h * 0.7), (0.6, y0 + h - 0.002)]
        k.lathe('plate', prof, TINT, 26)
    return k


def propeller():
    """A ship's screw of bronze on two baulks, shaft along z, 3 metres across."""
    k = Kit(16)
    C = 0xe0a04a
    with k.at(0, 1.72, 0.1, 0, 0.0):
        with k.at(0, 0, 0, 0, math.pi / 2):
            k.lathe('metal', [(0.0, -0.36), (0.13, -0.34), (0.2, -0.22), (0.27, 0.05), (0.29, 0.34), (0.29, 0.34), (0.16, 0.34), (0.16, 0.34), (0.14, 0.42), (0.0, 0.44)], C, 24)
        for b in range(4):
            with k.at(0, 0, 0, 0, 0, b * math.pi / 2 + 0.5):
                front, back = [], []
                for i in range(9):
                    r = 0.2 + i / 8 * 1.32
                    t = i / 8
                    w = 0.2 + 0.72 * math.sin(math.pi * min(1, t * 0.92 + 0.06)) ** 0.8 * (1 if t < 0.98 else 0.4)
                    twist = 1.05 - 0.75 * t
                    row, rob = [], []
                    for j in range(7):
                        s = j / 6 * 2 - 1
                        c = s * w * 0.62 + 0.18 * t * t
                        thick = 0.05 * (1 - t * 0.75) * (1 - s * s) + 0.006
                        x, z = c * math.cos(twist), c * math.sin(twist)
                        nx, nz = -math.sin(twist), math.cos(twist)
                        y = math.sqrt(max(0.0, r * r - x * x))
                        row.append((x + nx * thick, y, z + nz * thick))
                        rob.append((x - nx * thick, y, z - nz * thick))
                    front.append(row)
                    back.append(rob)
                k.loft('metal', front, C)
                k.loft('metal', back, 0xb98436, flip=True)
    for z in (-0.35, 0.45):
        k.box('timber', -0.95, 0, z - 0.12, 0.95, 0.22, z + 0.12, 0xc9975a, 0.012)
    for s in (-1, 1):
        k.box('timber', s * 0.5 - 0.1, 0.22, -0.5, s * 0.5 + 0.1, 0.42, 0.6, 0xd8a860, 0.012)
        k.mesh('timber', [(s * 0.6, 0.42, -0.3), (s * 0.95, 0.42, -0.3), (s * 0.6, 0.8, -0.3), (s * 0.6, 0.42, 0.45), (s * 0.95, 0.42, 0.45), (s * 0.6, 0.8, 0.45)], [q if s > 0 else q[::-1] for q in ((0, 2, 1), (3, 4, 5), (1, 2, 5, 4), (0, 3, 5, 2))], 0xb9874c)
    return k


def bollard():
    """Two posts of cast iron with a figure of eight of blue rope."""
    k = Kit(17)
    k.box('worn', -0.6, 0, -0.26, 0.6, 0.08, 0.26, DARK, 0.03, 0.4)
    for s in (-1, 1):
        k.lathe('worn', [(0.19, 0.08), (0.16, 0.14), (0.15, 0.46), (0.19, 0.52), (0.2, 0.56), (0.17, 0.6), (0, 0.62)], YELLOW, 16, 0.55, s * 0.33)
    pts = []
    for i in range(49):
        a = i / 16 * math.tau
        s = 1 if (i // 8) % 2 == 0 else -1
        pts.append((0.33 * math.cos(a / 2) * 1.0 + 0.19 * math.cos(a / 2), 0.17 + i * 0.0048, 0.2 * math.sin(a)))
    k.tube('canvas', pts, 0.028, 0x2f7fb0, 5, 1)
    k.tube('canvas', [(0.5, 0.36, 0.05), (0.72, 0.12, 0.2), (0.95, 0.03, 0.14), (1.15, 0.03, -0.12), (0.95, 0.03, -0.3), (0.72, 0.03, -0.1), (0.9, 0.05, 0.12), (1.2, 0.03, 0.25)], 0.028, 0x2f7fb0, 5, 1)
    return k


def tower():
    """A mast of girders with eight floodlights, 15 metres."""
    k = Kit(18)
    k.light = True
    k.box('concrete', -0.75, 0, -0.75, 0.75, 0.45, 0.75, 0xd0cabc, 0.04)
    k.lattice('worn', (0, 0.45, 0), (0, 13.6, 0), 0.95, 0.95, 11, 0.06, TINT, 0.75, 0.62)
    k.box('worn', -1.2, 13.6, -0.7, 1.2, 13.68, 0.7, DARK)
    k.rail([(-1.2, 13.68, -0.7), (1.2, 13.68, -0.7), (1.2, 13.68, 0.7), (-1.2, 13.68, 0.7), (-1.2, 13.68, -0.7)], 0.9, 0.02, YELLOW, n=4)
    for y in (14.0, 14.75):
        k.beam('worn', (-1.7, y, 0.75), (1.7, y, 0.75), 0.08, 0.08, TINT)
        for i in range(4):
            with k.at(-1.35 + i * 0.9, y + 0.02, 0.98, 0, 0.45):
                k.box('worn', -0.33, -0.26, -0.18, 0.33, 0.26, 0.1, DARK, 0.04)
                k.box('lamp', -0.28, -0.21, 0.1, 0.28, 0.21, 0.115, LAMP)
    k.ladder(0, 0.5, -0.5, 13.6, 0.4, YELLOW, r=0.015)
    k.box('worn', -0.28, 0.6, 0.45, 0.28, 1.5, 0.7, TEAL, 0.02)
    return k


def quaylamp():
    """A bent lamp post with a tin shade, light toward +z."""
    k = Kit(19)
    k.lathe('worn', [(0.17, 0), (0.17, 0.35), (0.12, 0.45), (0.075, 0.5), (0.06, 4.3)], TINT, 12, 0.75)
    k.tube('worn', [(0, 4.2, 0), (0, 4.75, 0.05), (0, 5.05, 0.3), (0, 5.1, 0.7), (0, 4.98, 0.95)], 0.045, TINT, 8, 0.75)
    with k.at(0, 4.62, 0.98):
        k.lathe('worn', [(0.38, 0.0), (0.36, 0.06), (0.08, 0.26), (0.05, 0.38)], TINT, 18, 0.85)
        k.lathe('worn', [(0.07, 0.24), (0.34, 0.05), (0.37, 0.0)], WHITE, 18, 0.95)
        k.lathe('lamp', [(0.0, -0.06), (0.08, -0.03), (0.11, 0.06), (0.08, 0.16)], LAMP, 10)
    return k


def fender():
    """Three tractor tyres on chains, to hang on a wall that faces +z, top at y 0."""
    k = Kit(20)
    for i in range(3):
        with k.at(0.03 * (i % 2), -0.75 - i * 0.86, 0.17, 0, math.pi / 2):
            k.lathe('plate', [(0.25, -0.12), (0.42, -0.15), (0.45, -0.1), (0.45, 0.1), (0.42, 0.15), (0.25, 0.12)], 0x1b1c1d, 18)
            k.lathe('plate', [(0.25, 0.12), (0.22, 0.0), (0.25, -0.12)], 0x0e0f10, 18)
            for j in range(14):
                a = j / 14 * math.tau
                k.beam('plate', (math.cos(a) * 0.445, -0.12, math.sin(a) * 0.445), (math.cos(a + 0.12) * 0.445, 0.12, math.sin(a + 0.12) * 0.445), 0.05, 0.05, 0x242628, up=(math.cos(a), 0, math.sin(a)))
    for s in (-1, 1):
        k.chain('worn', [(s * 0.3, 0.02, 0.05), (s * 0.12, -0.5, 0.1)], 0.16, 0.02, whole=0.3, n=3, m=6)
    return k


def kerb():
    """A steel edge for the quay, 3 metres along x, yellow and black."""
    k = Kit(21)
    n = 10
    for i in range(n):
        k.box('worn', -1.5 + i * 0.3, 0, -0.14, -1.2 + i * 0.3, 0.19, 0.14, YELLOW if i % 2 else 0x1c1e1f, 0, 0.68, ('' if i == 0 else 'l') + ('' if i == n - 1 else 'r'))
    for x in (-1.2, 0, 1.2):
        k.cyl('worn', x, 0.19, 0, 0.21, 0.05, STEEL, 8, whole=0.4)
    return k


def pipes():
    """A strapped bundle of steel pipes on baulks: 2.2 long, 0.8 deep, 1.15 high."""
    k = Kit(22)
    for x in (-0.75, 0.75):
        k.box('timber', x - 0.06, 0, -0.4, x + 0.06, 0.12, 0.4, 0xc9975a)
    r = 0.098
    row = 0
    y = 0.12 + r
    while y + r < 1.16:
        n = 4 if row % 2 == 0 else 3
        for i in range(n):
            z = (i - (n - 1) / 2) * r * 2.04
            e = k.rnd.uniform(-0.05, 0.05)
            c = (0x2f7f86, 0x2f7f86, 0xa8562c, 0xa8562c)[(row // 2) % 4]
            with k.at(0, y, z, math.pi / 2):
                k.tube('worn', [(0, 0, -1.08 + e), (0, 0, 1.08 + e)], r, c, 12, 0.7, False)
                for s in (-1, 1):
                    q = [(math.cos(a) * rr, math.sin(a) * rr, s * 1.08 + e) for rr in (r, r * 0.84) for a in (j / 12 * math.tau for j in range(12))]
                    fs = [(j, (j + 1) % 12, 12 + (j + 1) % 12, 12 + j) for j in range(12)]
                    k.mesh('worn', q, fs if s < 0 else [f[::-1] for f in fs], STEEL, 0.5)
                    k.mesh('plate', [(p[0], p[1], p[2] - s * 0.05) for p in q[12:]], [tuple(range(12)) if s > 0 else tuple(range(12))[::-1]], 0x050505)
        y += r * 1.78
        row += 1
    top = y - r * 1.78 + r
    for x in (-0.6, 0.6):
        k.beam('plate', (x, 0.1, 0.415), (x, top, 0.36), 0.04, 0.012, YELLOW, up=(0, 0, 1))
        k.beam('plate', (x, 0.1, -0.415), (x, top, -0.36), 0.04, 0.012, YELLOW, up=(0, 0, 1))
        k.beam('plate', (x, top + 0.006, -0.36), (x, top + 0.006, 0.36), 0.04, 0.012, YELLOW)
    return k


def timber():
    """Baulks of new timber under steel straps: 3 long, 0.8 deep, 1.2 high."""
    k = Kit(23)
    for x in (-1.1, 0, 1.1):
        k.box('timber', x - 0.07, 0, -0.4, x + 0.07, 0.12, 0.4, 0x9c7040)
    rows, h = 4, 0.265
    for j in range(rows):
        for i in range(3):
            e = k.rnd.uniform(-0.05, 0.05)
            z = -0.4 + i * 0.267
            c = (0xf0c078, 0xe3ae62, 0xd79f55, 0xf6cb88)[k.rnd.randrange(4)]
            y = 0.12 + j * (h + 0.005)
            k.box('timber', -1.46 + e, y, z + 0.004, 1.46 + e, y + h, z + 0.263, c, 0.012)
            for s in (-1, 1):
                k.box('worn', s * (1.462) + e - 0.0, y + 0.03, z + 0.03, s * 1.466 + e, y + h - 0.03, z + 0.236, (0xc23a1c if s > 0 else 0x2f7f86), whole=0.9)
    y = 0.12 + rows * (h + 0.005)
    for x in (-0.95, 0.95):
        for s in (-1, 1):
            k.box('plate', x - 0.02, 0.1, s * 0.402, x + 0.02, y, s * 0.408, 0x22282b)
        k.box('plate', x - 0.02, y, -0.408, x + 0.02, y + 0.006, 0.408, 0x22282b)
    return k


def drape(k, x0, x1, z0, z1, high, col, seed, skirt=0.1, sag=0.05, n=22, m=12):
    """A tarpaulin over something box-shaped, with folds, tied at the bottom."""
    f = fbm(seed)
    hx, hz, cx, cz = (x1 - x0) / 2, (z1 - z0) / 2, (x0 + x1) / 2, (z0 + z1) / 2
    rows = []
    span_x, span_z = hx + high - skirt, hz + high - skirt

    def fall(s, half, rest):
        a = abs(s)
        sg = 1 if s > 0 else -1
        if a <= half:
            return s, 0
        return sg * (half + 0.012), a - half
    for j in range(m + 1):
        v = (j / m * 2 - 1) * span_z
        row = []
        for i in range(n + 1):
            u = (i / n * 2 - 1) * span_x
            x, dx = fall(u, hx, 0)
            z, dz = fall(v, hz, 0)
            y = high - max(dx, dz)
            down = max(dx, dz) / (high - skirt)
            if dx > 0 and dz > 0:
                # The corner folds out like an envelope.
                q = min(dx, dz)
                if dx > dz:
                    z += (1 if v > 0 else -1) * q * 0.12
                else:
                    x += (1 if u > 0 else -1) * q * 0.12
            fold = 0.028 * f(u * 2.6 + v, v * 2.2) * (0.4 + down)
            if dx == 0 and dz == 0:
                y += 0.03 * f(u * 1.7, v * 1.7) - sag * (1 - (u / hx) ** 2) * (1 - (v / hz) ** 2)
            elif dx >= dz:
                x += (1 if u > 0 else -1) * (0.03 + fold + 0.03 * down)
            else:
                z += (1 if v > 0 else -1) * (0.03 + fold + 0.03 * down)
            row.append((cx + x, max(0.02, y), cz + z))
        rows.append(row)
    k.loft('canvas', rows, col, flip=True)
    k.loft('canvas', rows, col)


def tarp():
    """Cargo under a tarpaulin with rope across: 2.2 long, 0.8 deep, 1.15 high. The map tints the tarpaulin."""
    k = Kit(24)
    k.box('timber', -1.08, 0, -0.39, 1.08, 0.1, 0.39, 0xc9975a)
    k.box('timber', -1.02, 0.1, -0.34, 1.02, 1.05, 0.34, 0xb98a52)
    drape(k, -1.04, 1.04, -0.36, 0.36, 1.12, TINT, 4, 0.16)
    for x in (-0.62, 0.02, 0.66):
        k.tube('canvas', [(x, 0.12, 0.45), (x, 0.7, 0.44), (x, 1.1, 0.4), (x + 0.01, 1.135, 0.3), (x, 1.12, 0), (x, 1.135, -0.3), (x, 1.1, -0.4), (x, 0.7, -0.44), (x, 0.12, -0.45)], 0.014, 0xe8dcc0, 5, 1)
    return k


def bigtarp():
    """A tall load under a tarpaulin on pallets: 2.4 long, 1.5 deep, 1.9 high."""
    k = Kit(25)
    k.box('timber', -1.2, 0, -0.75, 1.2, 0.13, 0.75, 0xc9975a)
    drape(k, -1.12, 1.12, -0.68, 0.68, 1.85, TINT, 9, 0.2, 0.02, 26, 18)
    for x in (-0.7, 0.7):
        k.tube('canvas', [(x, 0.12, 0.82), (x, 1.0, 0.79), (x, 1.82, 0.73), (x, 1.9, 0.55), (x, 1.87, 0), (x, 1.9, -0.55), (x, 1.82, -0.73), (x, 1.0, -0.79), (x, 0.12, -0.82)], 0.016, 0xe8dcc0, 5, 1)
    k.tube('canvas', [(-1.24, 1.0, 0.76), (1.24, 1.02, 0.76), (1.24, 1.02, -0.76), (-1.24, 1.0, -0.76), (-1.24, 1.0, 0.76)], 0.016, 0xe8dcc0, 5, 1)
    return k


def jersey():
    """A concrete wall to shield traffic, 2.8 long, 0.8 deep at its foot, 1.2 high, with a painted band."""
    k = Kit(26)
    prof = [(0.4, 0), (0.4, 0.1), (0.33, 0.16), (0.17, 0.42), (0.13, 1.12), (0.09, 1.2)]
    for x0, x1 in ((-1.4, -0.01), (0.01, 1.4)):
        for s in (1, -1):
            for (z0, y0), (z1, y1) in zip(prof, prof[1:]):
                q = [(x0, y0, s * z0), (x1, y0, s * z0), (x1, y1, s * z1), (x0, y1, s * z1)]
                painted = y0 >= 0.42 and y1 <= 1.13
                k.mesh('concrete', q, [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)], TINT)
                if painted:
                    n = 6
                    for i in range(n):
                        a, w = x0 + (i + 0.0) * (x1 - x0) / n, (x1 - x0) / n
                        f = lambda t: s * (z0 + (z1 - z0) * t + 0.003)
                        yy = lambda t: y0 + (y1 - y0) * t
                        for c, off in ((0xf2b01e, 0), (0x1c1e1f, 0.5)):
                            p = [(min(x1, a + w * off), yy(0.42), f(0.42)), (min(x1, a + w * (off + 0.5)), yy(0.42), f(0.42)), (min(x1, a + w * (off + 0.8)), yy(0.86), f(0.86)), (min(x1, a + w * (off + 0.3)), yy(0.86), f(0.86))]
                            k.mesh('worn', p, [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)], c, 0.62)
        k.box('concrete', x0, 1.199, -0.09, x1, 1.2, 0.09, TINT, skip='lrbfk')
        for x, s in ((x0, -1), (x1, 1)):
            q = [(x, y, z) for z, y in prof] + [(x, y, -z) for z, y in reversed(prof)]
            k.mesh('concrete', q, [tuple(range(len(q)))[::-1] if s > 0 else tuple(range(len(q)))], TINT)
    for x in (-0.7, 0.7):
        k.tube('worn', [(x - 0.1, 1.18, 0), (x - 0.1, 1.3, 0), (x + 0.1, 1.3, 0), (x + 0.1, 1.18, 0)], 0.014, 0x7a4a2c, 5, 0.2)
    # Years on a road: grey, and dark where wheels throw dirt at it.
    k.grime(0.8, 0.4)
    k.shade(lambda p, c: (c[0] * 0.7, c[1] * 0.67, c[2] * 0.61, c[3]))
    return k


def coils():
    """Three coils of sheet steel in a cradle: 3.2 long, 0.8 deep, 1.2 high."""
    k = Kit(27)
    for z in (-0.26, 0.26):
        k.box('timber', -1.6, 0, z - 0.09, 1.6, 0.13, z + 0.09, 0xc9975a)
    for i in range(3):
        x, r = -1.06 + i * 1.06, 0.525
        c = (0x9aa4a8, 0xb06a3c, 0x9aa4a8)[i]
        w = (0.75, 0.25, 0.65)[i]
        with k.at(x, 0.13 + r, 0, 0, math.pi / 2):
            k.lathe('worn', [(r, -0.4), (r, 0.4)], c, 22, w)
            for s in (-1, 1):
                prof = []
                for j in range(5):
                    a = r - j * (r - 0.22) / 5
                    prof += [(a, s * 0.4), (a - (r - 0.22) / 10, s * (0.4 - 0.014))]
                prof.append((0.22, s * 0.4))
                k.lathe('worn', prof if s > 0 else prof[::-1], c, 22, w)
            k.lathe('worn', [(0.22, 0.4), (0.22, -0.4)], c, 18, 0.3)
            k.lathe('plate', [(r + 0.006, -0.03), (r + 0.006, 0.03)], 0x22282b, 26)
        for s in (-1, 1):
            k.mesh('timber', [(x + s * 0.16, 0.13, -0.3), (x + s * 0.42, 0.13, -0.3), (x + s * 0.42, 0.28, -0.3), (x + s * 0.16, 0.13, 0.3), (x + s * 0.42, 0.13, 0.3), (x + s * 0.42, 0.28, 0.3)], [q if s > 0 else q[::-1] for q in ((0, 2, 1), (3, 4, 5), (0, 3, 5, 2), (1, 2, 5, 4))], 0xb98a52)
    return k


MODELS = {'portal': portal, 'portaltop': portaltop, 'hook': hook, 'shore': shore, 'cabledrum': cabledrum, 'propeller': propeller, 'bollard': bollard, 'floodtower': tower, 'quaylamp': quaylamp,
          'fender': fender, 'kerb': kerb, 'pipes': pipes, 'timber': timber, 'tarp': tarp, 'bigtarp': bigtarp, 'jersey': jersey, 'coils': coils}
if __name__ == '__main__':
    main(MODELS)
