"""What makes Foundry an ironworks: the furnace, runners of iron, the ladle on its crane, wagons, control rooms, and the works outside.

blender -b --factory-startup -P tools/kit/foundry.py -- [name ...]
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import Kit, V, fbm, main  # noqa: E402
from yard import flight  # noqa: E402
from dock import DARK, LAMP, ORANGE, STEEL, TEAL, TINT, WHITE, YELLOW, hazard  # noqa: E402

HOT, IRON, SOOT = 0xfff0e0, 0x3b3937, 0x211e1c


def chamfer(hx, hz, c, y):
    """Eight corners of a box with its edges cut, going round."""
    return [(-hx + c, y, hz), (hx - c, y, hz), (hx, y, hz - c), (hx, y, -hz + c), (hx - c, y, -hz), (-hx + c, y, -hz), (-hx, y, -hz + c), (-hx, y, hz - c), (-hx + c, y, hz)]


def band(k, mat, hx, hz, c, y0, y1, out, col, whole=0.5):
    """A belt around a chamfered box, `out` proud of it, closed above and below."""
    k.loft(mat, [chamfer(hx, hz, c, y0), chamfer(hx + out, hz + out, c + out * 0.4, y0)], col, whole, smooth=False)
    k.loft(mat, [chamfer(hx + out, hz + out, c + out * 0.4, y0), chamfer(hx + out, hz + out, c + out * 0.4, y1)], col, whole, smooth=False)
    k.loft(mat, [chamfer(hx + out, hz + out, c + out * 0.4, y1), chamfer(hx, hz, c, y1)], col, whole, smooth=False)


def furnace():
    """The hearth in the hall: 4.6 by 3.8 at its foot, 4.4 high, then a stack that goes through the roof at 8 and ends at 13.
    Its middle is at x 0, z -0.3. Tap holes at both long sides."""
    k = Kit(81)
    k.light = True
    k.whole = 0.6
    with k.at(0, 0, -0.3):
        k.loft('redbrick', [chamfer(2.18, 1.78, 0.45, y) for y in (0.0, 2.35)], 0xd8b8a0, smooth=False)
        band(k, 'worn', 2.18, 1.78, 0.45, 0.0, 0.28, 0.12, SOOT)
        for y in (0.9, 1.6):
            band(k, 'worn', 2.18, 1.78, 0.45, y - 0.07, y + 0.07, 0.045, IRON)
        band(k, 'worn', 2.05, 1.72, 0.4, 2.35, 2.62, 0.26, IRON, 0.6)
        k.loft('worn', [chamfer(2.05, 1.72, 0.4, 2.62), chamfer(2.05, 1.72, 0.4, 4.15)], TINT, 0.62, smooth=False)
        band(k, 'worn', 2.05, 1.72, 0.4, 4.15, 4.4, 0.25, IRON, 0.6)
        k.loft('worn', [chamfer(2.05, 1.72, 0.4, 4.4), chamfer(1.6, 1.25, 0.35, 4.55)], TINT, 0.5, smooth=False)
        # Iron posts that keep the brick from bursting, with bolts through every belt.
        heads = []
        for sx in (-1, 1):
            for z in (-1.1, 1.1):
                k.box('worn', sx * 2.17, 0.28, z - 0.09, sx * 2.3, 2.36, z + 0.09, IRON, 0.012, 0.55)
                heads += [((sx * 2.3, y, z), (sx, 0, 0)) for y in (0.5, 0.9, 1.6, 2.1)]
            for x in (1.42,):
                for sz in (-1, 1):
                    k.box('worn', sx * x - 0.09, 0.28, sz * 1.77, sx * x + 0.09, 2.36, sz * 1.9, IRON, 0.012, 0.55)
                    heads += [((sx * x, y, sz * 1.9), (0, 0, sz)) for y in (0.5, 0.9, 1.6, 2.1)]
        for i in range(9):
            for sz in (-1, 1):
                heads += [((-1.7 + i * 0.425, y, sz * 1.98), (0, 0, sz)) for y in (2.48, 4.28)]
        for i in range(7):
            for sx in (-1, 1):
                heads += [((sx * 2.31, y, -1.35 + i * 0.45), (sx, 0, 0)) for y in (2.48, 4.28)]
        k.bolts('worn', heads, 0.035, STEEL, 0.6)
        # The pipe that brings the blast, and its elbows into the hearth.
        ring = [(math.cos(a) * 2.62, 3.4, math.sin(a) * 2.22) for a in (i / 24 * math.tau for i in range(24))]
        k.tube('worn', ring, 0.26, 0xb8c0c0, 12, 0.72, closed=True)
        for i in range(10):
            a = (i + 0.5) / 10 * math.tau
            c, n = math.cos(a), math.sin(a)
            k.tube('worn', [(c * 2.62, 3.4, n * 2.22), (c * 2.5, 2.92, n * 2.1), (c * 1.95, 2.74, n * 1.6)], 0.1, 0xb8c0c0, 8, 0.62)
            k.tube('worn', [(c * 2.56, 3.1, n * 2.17), (c * 2.52, 3.0, n * 2.12)], 0.14, IRON, 8, 0.5)
            k.tube('worn', [(c * 2.1, 2.79, n * 1.74), (c * 2.02, 2.76, n * 1.67)], 0.15, 0xb06a35, 8, 0.8)
        # Copper coolers in rows over the shell, with their little pipes.
        for y in (4.78, 5.22, 5.66, 6.1):
            t = (y - 4.55) / 2
            hx, hz = 1.6 - 0.25 * t, 1.25 - 0.2 * t
            for sz in (-1, 1):
                for i in range(6):
                    x = (-1 + i * 0.4) * (hx - 0.42)
                    k.box('worn', x - 0.09, y - 0.05, sz * (hz - 0.02), x + 0.09, y + 0.05, sz * (hz + 0.09), 0xb06a35, 0, 0.85, 'f' if sz < 0 else 'k')
                    k.tube('worn', [(x - 0.05, y, sz * (hz + 0.07)), (x - 0.05, y + 0.06, sz * (hz + 0.17)), (x - 0.05, y + 0.36, sz * (hz + 0.12))], 0.018, STEEL, 4, 0.7, False)
            for sx in (-1, 1):
                for i in range(4):
                    z = (-1 + i * 0.667) * (hz - 0.4)
                    k.box('worn', sx * (hx - 0.02), y - 0.05, z - 0.09, sx * (hx + 0.09), y + 0.05, z + 0.09, 0xb06a35, 0, 0.85)
                    k.tube('worn', [(sx * (hx + 0.07), y, z), (sx * (hx + 0.17), y + 0.06, z), (sx * (hx + 0.12), y + 0.36, z)], 0.018, STEEL, 4, 0.7, False)
        # The stack.
        k.loft('worn', [chamfer(1.6, 1.25, 0.35, 4.55), chamfer(1.35, 1.05, 0.35, 6.55)], TINT, 0.66, smooth=False)
        band(k, 'worn', 1.35, 1.05, 0.36, 6.42, 6.62, 0.16, IRON)
        k.loft('worn', [chamfer(1.35, 1.05, 0.36, 6.62), chamfer(0.98, 0.98, 0.4, 6.7)], IRON, smooth=False)
        k.lathe('worn', [(1.0, 6.6), (0.95, 9.0), (0.85, 13.0)], TINT, 16, 0.62)
        for y in (8.3, 9.8, 11.3, 12.8):
            k.lathe('worn', [(0.8, y), (1.06, y), (1.06, y), (1.06, y + 0.14), (1.06, y + 0.14), (0.8, y + 0.14)], IRON, 16, 0.5)
        for s in (-1, 1):
            with k.at(0, 0, s * 1.78, 0 if s > 0 else math.pi):
                # The tap hole: an iron arch, bright inside.
                k.box('worn', -1.15, 0.28, 0.0, -0.8, 1.95, 0.2, IRON, 0.03)
                k.box('worn', 0.8, 0.28, 0.0, 1.15, 1.95, 0.2, IRON, 0.03)
                k.box('worn', -1.15, 1.75, 0.0, 1.15, 2.05, 0.24, IRON, 0.03)
                k.box('molten', -0.8, 0.34, 0.0, 0.8, 1.75, 0.03, HOT, skip='k')
                for x in (-0.55, -0.28, 0, 0.28, 0.55):
                    k.beam('worn', (x, 0.3, 0.09), (x, 1.76, 0.09), 0.05, 0.05, SOOT, whole=0.4)
                k.box('worn', -0.6, 0.1, 0.0, 0.6, 0.31, 0.3, SOOT, 0.02, 0.4)
                for x in (-0.36, 0.28):
                    k.box('worn', x, 0.2, 0.0, x + 0.08, 0.42, 0.42, SOOT, 0.015, 0.4)
                # What runs out of it, over the lip and into the floor.
                fall = [(0.36, 0.02), (0.35, 0.24), (0.31, 0.37), (0.2, 0.44), (-0.2, 0.52)]
                k.loft('molten', [[(-0.28, y, z), (0.28, y, z)] for y, z in fall], HOT, smooth=True, flip=True)
        for s in (-1, 1):
            with k.at(s * 2.18, 0, 0, s * math.pi / 2):
                k.box('worn', -0.7, 0.5, 0, 0.7, 1.9, 0.1, IRON, 0.02)
                k.box('worn', -0.55, 0.62, 0.1, 0.55, 1.78, 0.16, TINT, 0.03, 0.55)
                k.tube('worn', [(0.3 + 0.17 * math.cos(a), 1.2 + 0.17 * math.sin(a), 0.26) for a in (i / 12 * math.tau for i in range(12))], 0.022, 0xc23a1c, 5, 0.7, closed=True)
                k.tube('worn', [(0.3, 1.2, 0.1), (0.3, 1.2, 0.27)], 0.03, STEEL, 6)
                for x in (-1.3, 1.3):
                    k.cyl('worn', x, 2.0, 0.05, 2.25, 0.13, WHITE, 12)
    return k


def top():
    """The head of the furnace above the roof: from y 0 (at 13 in the map) up 17 metres: platforms, a bell, pipes that lead down and away."""
    k = Kit(82)
    k.light = True
    k.whole = 0.7
    k.lathe('worn', [(1.0, 0), (2.6, 2.2), (2.6, 2.2), (2.6, 5.4), (2.6, 5.4), (1.5, 7.2), (1.5, 9.0)], TINT, 20)
    for y in (2.2, 3.8, 5.4):
        k.lathe('worn', [(2.68, y - 0.1), (2.68, y + 0.1)], IRON, 20)
    for y, r in ((2.0, 3.9), (5.5, 3.7), (9.0, 2.6)):
        n = 16
        k.lathe('worn', [(1.2, y - 0.06), (r, y - 0.06), (r, y - 0.06), (r, y + 0.04), (r, y + 0.04), (1.2, y + 0.04)], IRON, n, 0.55)
        for i in range(n):
            a, b = i / n * math.tau, (i + 1) / n * math.tau
            p, q = V(math.cos(a) * r, y, math.sin(a) * r), V(math.cos(b) * r, y, math.sin(b) * r)
            k.beam('worn', p, p + V(0, 1.1, 0), 0.05, 0.05, YELLOW, caps=False)
            for h in (0.55, 1.1):
                k.beam('worn', p + V(0, h, 0), q + V(0, h, 0), 0.05, 0.05, YELLOW, caps=False)
    k.lathe('worn', [(1.5, 9.0), (2.0, 10.2), (2.0, 12.4), (2.0, 12.4), (0.9, 13.4), (0.7, 13.4)], 0xb8c0c0, 18)
    k.lathe('worn', [(0.45, 13.4), (0.45, 16.4), (0.6, 16.4), (0.6, 17.0)], SOOT, 12)
    # Down-pipes: up out of the head, over, and down to the roof on both sides.
    for s in (-1, 1):
        k.tube('worn', [(s * 1.3, 11.2, 0), (s * 2.6, 13.2, 0), (s * 4.4, 13.4, 0), (s * 5.6, 12.0, 0), (s * 7.6, 1.0, 0.4), (s * 7.9, -4.6, 0.4)], 0.62, 0xb8c0c0, 12, 0.7)
        for t in (3.0, 7.0):
            x = s * (7.55 - (t - 1.0) * 0.18)
            k.beam('worn', (s * 2.4, t, 0), (x, t, 0.35), 0.18, 0.18, IRON)
    for a in (0.6, 2.2, 3.8, 5.4):
        k.lattice('worn', (math.cos(a) * 3.3, -4.8, math.sin(a) * 3.0), (math.cos(a) * 3.1, 5.3, math.sin(a) * 3.0), 0.5, 0.5, 9, 0.06, IRON, 0.6)
    with k.at(0, 0, 2.7):
        k.ladder(0, 2.1, 0.0, 5.4, 0.45, YELLOW)
    k.box('lamp', -0.15, 17.0, -0.15, 0.15, 17.25, 0.15, 0xff4020)
    # The number of the furnace, on a plate that faces the yards.
    for yaw in (math.pi / 2, -math.pi / 2):
        with k.at(math.sin(yaw) * 2.66, 3.4, 0, yaw):
            k.text('3', 2.2, 0, 0.4, 0.06, 0, WHITE, whole=0.85, wide=1.2)
    return k


def runner(long, cover):
    """A channel of iron in the floor, `long` along z, 0.7 wide, flowing toward +z. The floor is at y 0, the iron 0.16 below."""
    def build():
        k = Kit(int(long * 10) + (7 if cover else 0))
        k.whole = 0.5
        h = long / 2
        k.mesh('molten', [(-0.26, -0.16, h), (0.26, -0.16, h), (0.26, -0.16, -h), (-0.26, -0.16, -h)], [(0, 1, 2, 3)], HOT, uv=[(0, 0), (0.35, 0), (0.35, long / 1.5), (0, long / 1.5)])
        for s in (-1, 1):
            k.mesh('redbrick', [(s * 0.26, -0.16, h), (s * 0.34, 0.0, h), (s * 0.34, 0.0, -h), (s * 0.26, -0.16, -h)], [(3, 2, 1, 0) if s < 0 else (0, 1, 2, 3)], 0x8a6a58)
            k.box('worn', s * 0.33, -0.05, -h, s * 0.47, 0.03, h, IRON, 0.01)
            n = max(1, round(long / 0.8))
            for i in range(n):
                k.cyl('worn', s * 0.4, 0.03, -h + (i + 0.5) * long / n, 0.045, 0.025, STEEL, 6)
        if cover:
            n = round(long / 0.14)
            for i in range(n + 1):
                z = -h + long * i / n
                k.box('worn', -0.36, -0.01, z - 0.018, 0.36, 0.035, z + 0.018, SOOT, whole=0.55)
            for x in (-0.12, 0.12):
                k.box('worn', x - 0.012, -0.02, -h, x + 0.012, 0.028, h, SOOT)
        return k
    return build


def pool():
    """Where runners meet: a square basin of iron, 1.6 wide, under a heavy grate."""
    k = Kit(84)
    k.whole = 0.5
    k.mesh('molten', [(-0.7, -0.16, 0.7), (0.7, -0.16, 0.7), (0.7, -0.16, -0.7), (-0.7, -0.16, -0.7)], [(0, 1, 2, 3)], HOT, uv=[(0, 0), (0.9, 0), (0.9, 0.9), (0, 0.9)])
    for yaw in range(4):
        with k.at(0, 0, 0, yaw * math.pi / 2):
            k.box('worn', -0.86, -0.05, 0.7, 0.86, 0.03, 0.86, IRON, 0.01)
            k.mesh('redbrick', [(-0.7, -0.16, 0.7), (0.7, -0.16, 0.7), (0.7, 0.0, 0.72), (-0.7, 0.0, 0.72)], [(0, 1, 2, 3)], 0x8a6a58)
    for i in range(11):
        z = -0.7 + i * 0.14
        k.box('worn', -0.72, -0.01, z - 0.02, 0.72, 0.035, z + 0.02, SOOT, whole=0.55)
    for x in (-0.35, 0, 0.35):
        k.box('worn', x - 0.02, -0.03, -0.72, x + 0.02, 0.028, 0.72, SOOT)
    return k


def ladle():
    """A great pot of iron on its yoke, 2.5 across, hung from a crane: y 0 is the rail, the pot ends 3.05 below."""
    k = Kit(85)
    k.whole = 0.62
    # The crane it hangs from spans z +-3.3.
    for x in (-0.85, 0.85):
        k.box('worn', x - 0.14, 0.08, -3.3, x + 0.14, 0.5, 3.3, YELLOW, 0.02, 0.75)
        with k.at(x, 0, 0, math.pi / 2 if x > 0 else -math.pi / 2):
            hazard(k, -1.0, 0.1, 0.141, 1.0, 0.48, 6)
    for s in (-1, 1):
        k.box('worn', -1.2, 0.0, s * 3.3 - 0.16, 1.2, 0.36, s * 3.3 + 0.16, YELLOW, 0.03, 0.75)
    k.box('worn', -0.75, 0.42, -0.8, 0.75, 0.72, 0.8, DARK, 0.04)
    k.tube('worn', [(-0.6, 0.95, 0), (0.6, 0.95, 0)], 0.3, YELLOW, 14, 0.8)
    for s in (-1, 1):
        for d in (-0.06, 0.06):
            k.tube('plate', [(s * 1.36 + d, 0.1, 0), (s * 1.36 + d, -0.45, 0)], 0.03, SOOT, 5)
        k.box('worn', s * 1.42 - 0.09, -1.75, -0.17, s * 1.42 + 0.09, -0.4, 0.17, IRON, 0.02, 0.45)
        k.box('worn', s * 1.42 - 0.12, -1.72, -0.28, s * 1.42 + 0.12, -1.3, 0.28, IRON, 0.03, 0.45)
        k.tube('worn', [(s * 1.1, -1.5, 0), (s * 1.6, -1.5, 0)], 0.14, STEEL, 12)
    k.box('worn', -1.5, -0.56, -0.2, 1.5, -0.26, 0.2, YELLOW, 0.03, 0.75)
    with k.at(0, 0, 0):
        hazard(k, -1.1, -0.54, 0.203, 1.1, -0.28, 7)
    pot = [(0.0, -3.05), (0.78, -3.05), (0.98, -2.9), (1.16, -1.05)]
    k.lathe('worn', pot, IRON, 24, 0.45)
    k.lathe('worn', [(1.16, -1.05), (1.27, -1.05), (1.27, -1.05), (1.27, -0.84), (1.27, -0.84), (1.1, -0.84), (1.1, -0.84), (1.05, -1.1)], SOOT, 24, 0.5)
    for y in (-2.45, -1.75):
        r = 0.98 + (y + 2.9) * 0.0973
        k.lathe('worn', [(r, y - 0.09), (r + 0.06, y - 0.09), (r + 0.06, y - 0.09), (r + 0.06, y + 0.09), (r + 0.06, y + 0.09), (r, y + 0.09)], STEEL, 24, 0.35)
    for i in range(12):
        a = (i + 0.5) / 12 * math.tau
        c, n = math.cos(a), math.sin(a)
        k.beam('worn', (c * 1.02, -2.72, n * 1.02), (c * 1.17, -1.05, n * 1.17), 0.07, 0.05, IRON, 0, 0.4, caps=False)
    disc = [(math.cos(a), math.sin(a)) for a in (i / 24 * math.tau for i in range(24))]
    k.mesh('molten', [(c * 1.06, -1.02, n * 1.06) for c, n in disc], [tuple(range(24))[::-1]], HOT, uv=[(0.5 + 0.55 * c, 0.5 + 0.55 * n) for c, n in disc])
    # A lip on each side with a dribble that never quite cooled.
    for s in (-1, 1):
        with k.at(0, 0, 0, 0 if s > 0 else math.pi):
            k.mesh('worn', [(-0.28, -0.84, 1.2), (0.28, -0.84, 1.2), (0.0, -0.88, 1.6), (0, -1.25, 1.22)], [(0, 2, 1), (0, 3, 2), (2, 3, 1), (0, 1, 2)], IRON, 0.3)
            k.tube('molten', [(0.0, -0.85, 1.2), (0.0, -0.84, 1.5), (0.0, -1.0, 1.52), (0.02, -1.5, 1.3), (0.0, -2.0, 1.2)], [0.09, 0.08, 0.06, 0.04, 0.012], HOT, 6)
    k.tube('worn', [(1.62, -1.5 + 0.36 * math.cos(a), 0.36 * math.sin(a)) for a in (i / 16 * math.tau for i in range(16))], 0.03, 0xc23a1c, 6, 0.8, closed=True)
    for a in (0.0, math.pi / 3, 2 * math.pi / 3):
        k.tube('worn', [(1.62, -1.5 - 0.36 * math.cos(a), -0.36 * math.sin(a)), (1.62, -1.5 + 0.36 * math.cos(a), 0.36 * math.sin(a))], 0.018, 0xc23a1c, 5, 0.8)
    return k


def wagon():
    """An ore wagon full to the brim: 6.1 along x, 2.44 wide, 2.6 to the top of its load."""
    k = Kit(86)
    k.light = True
    k.whole = 0.86
    L, W = 3.05, 1.22
    k.box('worn', -L + 0.1, 0.72, -0.75, L - 0.1, 0.98, 0.75, SOOT, 0.02, 0.5)
    for x in (-1.9, 1.9):
        for s in (-1, 1):
            k.box('worn', x - 0.75, 0.42, s * 0.82 - 0.06, x + 0.75, 0.72, s * 0.82 + 0.06, IRON, 0.03, 0.5)
            for dx in (-0.48, 0.48):
                with k.at(x + dx, 0.38, s * 0.72, 0, math.pi / 2):
                    k.lathe('worn', [(0.0, -0.06), (0.1, -0.07), (0.1, -0.07), (0.3, -0.05), (0.38, -0.05), (0.38, 0.05), (0.38, 0.05), (0.3, 0.03), (0.1, 0.07), (0.0, 0.06)], STEEL, 16, 0.3)
        k.beam('worn', (x - 0.48, 0.38, -0.8), (x - 0.48, 0.38, 0.8), 0.08, 0.08, STEEL)
        k.beam('worn', (x + 0.48, 0.38, -0.8), (x + 0.48, 0.38, 0.8), 0.08, 0.08, STEEL)
    for s in (-1, 1):
        with k.at(0, 0, s * W, 0 if s > 0 else math.pi):
            k.mesh('worn', [(-L, 1.2, -0.02), (L, 1.2, -0.02), (L, 2.5, -0.02), (-L, 2.5, -0.02)], [(0, 1, 2, 3)], TINT)
            k.mesh('worn', [(-L + 0.25, 0.95, -0.42), (L - 0.25, 0.95, -0.42), (L, 1.2, -0.02), (-L, 1.2, -0.02)], [(0, 1, 2, 3)], TINT, 0.5)
            for i in range(9):
                x = -L + 0.06 + i * (2 * L - 0.12) / 8
                k.box('worn', x - 0.05, 1.18, -0.03, x + 0.05, 2.5, 0.05 if i % 8 else 0.02, TINT, 0.008)
            k.box('worn', -L - 0.02, 2.42, -0.05, L + 0.02, 2.56, 0.04, TINT, 0.015, 0.5)
            k.box('worn', -2.0, 1.7, -0.02, -0.24, 2.2, 0.062, TINT, 0.008)
            k.text('CALDER', 0.34, -1.12, 1.95, 0.064, 0, WHITE, whole=0.9, steps=1)
            k.text('No. 27', 0.2, 1.12, 1.95, -0.012, 0, WHITE, whole=0.9, steps=1)
        with k.at(s * L, 0, 0, s * math.pi / 2):
            k.mesh('worn', [(-W, 0.95, -0.02), (W, 0.95, -0.02), (W, 2.5, -0.02), (-W, 2.5, -0.02)], [(0, 1, 2, 3)], TINT)
            for x in (-0.8, 0, 0.8):
                k.box('worn', x - 0.05, 0.95, -0.03, x + 0.05, 2.5, 0.04, TINT, 0.008)
            k.box('worn', -W - 0.02, 2.42, -0.05, W + 0.02, 2.56, 0.04, TINT, 0.015, 0.5)
            k.box('worn', -0.12, 0.72, 0, 0.12, 0.95, 0.16, STEEL, 0.02, 0.4)
            for x in (-0.55, 0.55):
                with k.at(x, 0.84, 0.0, 0, math.pi / 2):
                    k.cyl('worn', 0, 0.0, 0, 0.18, 0.06, STEEL, 8)
                    k.cyl('worn', 0, 0.18, 0, 0.22, 0.15, STEEL, 12)
    # Ore, level enough to stand on.
    f = fbm(6)
    rows = []
    for j in range(9):
        z = -W + 0.04 + (2 * W - 0.08) * j / 8
        rows.append([(-L + 0.04 + (2 * L - 0.08) * i / 22, 2.5 + 0.075 * f(i * 0.8, j * 0.9) + (0.02 if 0 < j < 8 else -0.04), z) for i in range(23)])
    k.loft('ore', rows, 0x7a5a48, smooth=False, flip=True)
    return k


def screen(k, x0, y0, x1, y1, z, kind):
    """A lit picture tube or panel that faces +z."""
    k.box('worn', x0 - 0.05, y0 - 0.05, z - 0.3, x1 + 0.05, y1 + 0.05, z - 0.005, 0xb9b39c, 0.03, 0.95)
    k.box('lamp', x0, y0, z - 0.02, x1, y1, z, (0x0c3a2c, 0x0a2838, 0x33200a)[kind % 3], skip='k')
    w, h = x1 - x0, y1 - y0
    c = (0x40ffb0, 0x60d0ff, 0xffb040)[kind % 3]
    r = k.rnd
    if kind % 3 == 0:
        n = 14
        p = [(x0 + w * i / n, y0 + h * (0.5 + 0.3 * math.sin(i * 1.1) * r.uniform(0.4, 1))) for i in range(n + 1)]
        for a, b in zip(p, p[1:]):
            k.beam('lamp', (*a, z + 0.002), (*b, z + 0.002), 0.012, 0.012, c, caps=False)
        for i in range(1, 4):
            k.box('lamp', x0, y0 + h * i / 4 - 0.002, z, x1, y0 + h * i / 4 + 0.002, z + 0.001, 0x1a6a4c, skip='klrtb')
    elif kind % 3 == 1:
        for i in range(7):
            k.box('lamp', x0 + w * (0.08 + i * 0.13), y0 + h * 0.12, z, x0 + w * (0.16 + i * 0.13), y0 + h * (0.12 + 0.7 * r.random()), z + 0.002, c if i % 3 else 0xff6040, skip='klrtb')
    else:
        for i in range(6):
            k.box('lamp', x0 + w * 0.08, y0 + h * (0.12 + i * 0.13), z, x0 + w * r.uniform(0.4, 0.92), y0 + h * (0.18 + i * 0.13), z + 0.002, c, skip='klrtb')


def room():
    """A control room behind glass, to look into: 3.9 wide along x, 2.5 high, 2.1 deep behind its front at z 0. White tiles, desks, screens, a clock."""
    k = Kit(87)
    k.light = True
    W, H, D = 1.95, 2.62, 2.1
    lampc = 0xe8f4ff
    # Walls, floor and ceiling face inward.
    tile = 0xf2f5ee
    k.mesh('tiles', [(-W, 0, -D), (W, 0, -D), (W, H, -D), (-W, H, -D)], [(0, 1, 2, 3)], tile)
    k.mesh('tiles', [(-W, 0, 0), (-W, 0, -D), (-W, H, -D), (-W, H, 0)], [(0, 1, 2, 3)], tile)
    k.mesh('tiles', [(W, 0, -D), (W, 0, 0), (W, H, 0), (W, H, -D)], [(0, 1, 2, 3)], tile)
    k.mesh('floor', [(-W, 0.02, 0), (W, 0.02, 0), (W, 0.02, -D), (-W, 0.02, -D)], [(0, 1, 2, 3)], 0xc8b8a0)
    k.mesh('plaster', [(-W, H, -D), (W, H, -D), (W, H, 0), (-W, H, 0)], [(0, 1, 2, 3)], 0xe8e4d8)
    k.box('worn', -W, 0.95, -D, W, 1.05, -D + 0.02, TEAL, whole=1)
    k.box('lamp', -1.7, H - 0.05, -1.6, 1.7, H - 0.02, -0.5, 0x8c949c)
    for x in (-1.7, -0.57, 0.57, 1.7):
        k.box('worn', x - 0.04, H - 0.07, -1.64, x + 0.04, H, -0.46, WHITE, whole=1)
    for z in (-1.6, -1.05, -0.5):
        k.box('worn', -1.74, H - 0.07, z - 0.04, 1.74, H, z + 0.04, WHITE, whole=1)
    # Desk along the back with screens above, gauges between.
    k.box('worn', -1.8, 0.05, -D + 0.02, 1.8, 0.74, -D + 0.55, 0x7fa08c, 0.02, 0.92)
    k.mesh('worn', [(-1.8, 0.74, -D + 0.6), (1.8, 0.74, -D + 0.6), (1.8, 1.0, -D + 0.2), (-1.8, 1.0, -D + 0.2)], [(0, 1, 2, 3)], 0x92b39e, 0.95)
    r = k.rnd
    for i in range(24):
        x, t = -1.65 + (i % 12) * 0.3, 0.25 + 0.4 * (i // 12)
        y, z = 0.74 + 0.26 * t, -D + 0.6 - 0.4 * t
        c = (0xff5030, 0x50ff90, 0xffc040, 0xe8e4d8)[r.randrange(4)]
        k.box('lamp' if c != 0xe8e4d8 else 'worn', x - 0.035, y, z - 0.035, x + 0.035, y + 0.035, z + 0.035, c)
    for i, x in enumerate((-1.35, -0.45, 0.45, 1.35)):
        screen(k, x - 0.32, 1.25, x + 0.32, 1.75, -D + 0.42, i + 1)
    for x in (-0.9, 0.0, 0.9):
        with k.at(x, 1.95, -D + 0.03, 0, math.pi / 2):
            k.cyl('worn', 0, 0, 0, 0.05, 0.13, DARK, 14)
            k.cyl('lamp', 0, 0.05, 0, 0.052, 0.11, 0x8a8468, 14)
        k.beam('worn', (x, 1.95, -D + 0.09), (x + 0.07, 2.02, -D + 0.09), 0.012, 0.012, 0xc23a1c)
    # A desk in front, a chair, papers, a mug, a coat on a hook.
    k.box('worn', -1.75, 0.70, -0.62, 0.2, 0.75, -0.12, 0xb98a52, 0.01, 1)
    for x in (-1.7, 0.1):
        k.box('worn', x, 0.02, -0.58, x + 0.05, 0.7, -0.16, DARK)
    k.box('worn', -0.75, 0.75, -0.5, -0.45, 0.765, -0.22, 0xf4f0e4, whole=1)
    k.cyl('worn', -0.2, 0.75, -0.35, 0.85, 0.04, 0xc23a1c, 10, whole=1)
    k.box('worn', 0.65, 0.42, -0.95, 1.1, 0.48, -0.5, 0x2f6a70, 0.02, 1)
    k.box('worn', 0.65, 0.48, -0.53, 1.1, 0.95, -0.48, 0x2f6a70, 0.02, 1)
    k.cyl('worn', 0.87, 0.02, -0.72, 0.42, 0.03, STEEL, 8)
    k.cyl('worn', 0.87, 0.02, -0.72, 0.05, 0.24, DARK, 10)
    k.box('worn', 1.72, 1.1, -1.3, 1.93, 1.95, -0.95, 0xc77a2a, 0.06, 1)
    # Its front: a steel frame with glass, open enough to see in.
    k.box('worn', -W - 0.05, 0, -0.02, W + 0.05, 0.85, 0.1, TINT, 0.02)
    k.box('worn', -W - 0.05, H - 0.2, -0.02, W + 0.05, H + 0.05, 0.1, TINT, 0.02)
    for x in (-W, -0.65, 0.65, W):
        k.box('worn', x - 0.05, 0.85, 0.0, x + 0.05, H - 0.2, 0.09, TINT, 0.01)
    k.box('worn', -W, 1.98, 0.02, W, 2.03, 0.07, TINT)
    k.box('worn', -W - 0.1, 0.82, -0.02, W + 0.1, 0.9, 0.16, STEEL, 0.01)
    return k


def ingots():
    """Pigs of iron stacked crosswise on a pallet: 2.6 long, 0.9 deep, 1.16 high."""
    k = Kit(88)
    rnd = k.rnd
    for x in (-0.9, 0, 0.9):
        k.box('timber', x - 0.08, 0, -0.44, x + 0.08, 0.12, 0.44, 0x9c7040)

    def pig(x0, y, z0, x1, z1, along):
        e = rnd.uniform(-0.015, 0.015)
        lo, hi = 0.0, 0.035
        p = [(x0 + lo, y, z0 + lo), (x1 - lo, y, z0 + lo), (x1 - lo, y, z1 - lo), (x0 + lo, y, z1 - lo), (x0 + hi, y + 0.125, z0 + hi), (x1 - hi, y + 0.125, z0 + hi), (x1 - hi, y + 0.125, z1 - hi), (x0 + hi, y + 0.125, z1 - hi)]
        p = [(a + e, b, c - e) for a, b, c in p]
        k.mesh('worn', p, [(3, 2, 6, 7), (1, 0, 4, 5), (0, 3, 7, 4), (2, 1, 5, 6), (4, 7, 6, 5)], (0x35393c, 0x41464a, 0x2b2a29)[rnd.randrange(3)], rnd.uniform(0.45, 0.85))
    for j in range(8):
        y = 0.12 + j * 0.13
        if j % 2 == 0:
            for i in range(5):
                for s in range(2):
                    pig(-1.3 + s * 1.31, y, -0.45 + i * 0.18, -1.3 + s * 1.31 + 1.28, -0.45 + i * 0.18 + 0.165, 'x')
        else:
            for i in range(13):
                pig(-1.3 + i * 0.2, y, -0.45, -1.3 + i * 0.2 + 0.185, 0.45, 'z')
    return k


def mold():
    """A row of moulds with cooling iron in them: 1.8 by 1.8, 1.26 high, like the cover it stands for."""
    k = Kit(89)
    k.whole = 0.5
    k.box('worn', -0.9, 0, -0.9, 0.9, 0.24, 0.9, IRON, 0.03)
    for i in (-1, 1):
        for j in (-1, 1):
            x, z = i * 0.44, j * 0.44
            k.loft('worn', [[(x + dx * w, y, z + dz * w) for dx, dz in ((-1, 1), (1, 1), (1, -1), (-1, -1), (-1, 1))] for y, w in ((0.24, 0.4), (1.1, 0.36), (1.26, 0.39))], TINT, smooth=False)
            k.loft('worn', [[(x + dx * w, y, z + dz * w) for dx, dz in ((-1, 1), (1, 1), (1, -1), (-1, -1), (-1, 1))] for y, w in ((1.26, 0.39), (1.26, 0.28), (1.12, 0.27))], SOOT, smooth=False)
            hot = (0xffffff, 0xb06a50, 0x703828, 0xd89070)[(i + 1) + (j + 1) // 2]
            k.mesh('molten', [(x - 0.28, 1.14, z + 0.28), (x + 0.28, 1.14, z + 0.28), (x + 0.28, 1.14, z - 0.28), (x - 0.28, 1.14, z - 0.28)], [(0, 1, 2, 3)], hot, uv=[(0, 0), (0.4, 0), (0.4, 0.4), (0, 0.4)])
            for s in (-1, 1):
                k.tube('worn', [(x + s * 0.38, 0.7, z), (x + s * 0.5, 0.7, z)], 0.045, STEEL, 7)
    return k


def cooler():
    """A cooling tower, 60 metres high, 44 wide at its foot."""
    k = Kit(90)
    k.light = True
    prof = []
    for i in range(13):
        t = i / 12
        y = 4 + 56 * t
        prof.append((13.2 * math.sqrt(1 + ((t - 0.74) / 0.54) ** 2 * 0.98), y))
    k.lathe('concrete', prof, 0xc9cbc6, 36, smooth=True)
    k.lathe('concrete', [(r - 0.4, y) for r, y in prof[-3:]][::-1], 0x8f918c, 36)
    k.lathe('concrete', [(prof[-1][0], 60), (prof[-1][0] + 0.5, 60.2), (prof[-1][0] + 0.5, 61), (prof[-1][0] - 0.4, 61)], 0xd8dad4, 36)
    for i in range(36):
        a, b = i / 36 * math.tau, (i + 0.5) / 36 * math.tau
        r = prof[0][0]
        k.beam('concrete', (math.cos(a) * (r + 1.2), 0, math.sin(a) * (r + 1.2)), (math.cos(b) * r, 4.2, math.sin(b) * r), 0.6, 0.6, 0xb9bbb6, caps=False)
        k.beam('concrete', (math.cos(a + 0.17) * (r + 1.2), 0, math.sin(a + 0.17) * (r + 1.2)), (math.cos(b) * r, 4.2, math.sin(b) * r), 0.6, 0.6, 0xb9bbb6, caps=False)
    return k


def chimney():
    """A brick chimney with iron bands, 38 metres."""
    k = Kit(91)
    k.light = True
    k.lathe('redbrick', [(2.0, 0), (2.0, 3), (1.75, 3.2), (1.25, 35)], 0xffffff, 18)
    k.lathe('redbrick', [(1.25, 35), (1.6, 36), (1.6, 37.2), (1.6, 37.2), (1.1, 37.4), (1.0, 36)], 0xe0c8b8, 18)
    for y in range(6, 35, 4):
        r = 1.75 - 0.5 * (y - 3.2) / 31.8
        k.lathe('worn', [(r + 0.04, y), (r + 0.04, y + 0.2)], IRON, 18, 0.4)
    with k.at(0, 0, 1.75, 0, -0.0157):
        k.ladder(0, 3, 0.05, 34, 0.4, IRON, r=0.02)
    return k


def conveyor():
    """A closed belt on a girder bridge, 34 metres along x, rising from y 0 to y 9."""
    k = Kit(92)
    k.whole = 0.6
    a, b = V(0, 0, 0), V(34, 9, 0)
    k.lattice('worn', a, b, 2.4, 2.4, 14, 0.12, IRON)
    d = (b - a) / 17
    for i in range(17):
        p, q = a + d * (i + 0.04), a + d * (i + 0.96)
        for s in (-1, 1):
            if (i + (s > 0)) % 5 == 3:
                continue
            k.mesh('corrugated', [(p.x, p.y - 0.4, s * 1.3), (q.x, q.y - 0.4, s * 1.3), (q.x, q.y + 1.3, s * 1.3), (p.x, p.y + 1.3, s * 1.3)], [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0), (3, 2, 1, 0) if s > 0 else (0, 1, 2, 3)], TINT)
        k.mesh('corrugated', [(p.x, p.y + 1.3, 1.4), (q.x, q.y + 1.3, 1.4), (q.x, q.y + 1.75, 0), (p.x, p.y + 1.75, 0)], [(0, 1, 2, 3)], TINT)
        k.mesh('corrugated', [(p.x, p.y + 1.3, -1.4), (q.x, q.y + 1.3, -1.4), (q.x, q.y + 1.75, 0), (p.x, p.y + 1.75, 0)], [(3, 2, 1, 0)], TINT)
    return k


def trestle():
    """Legs for a pipe bridge or a belt, 10 high, 2.4 wide in z."""
    k = Kit(93)
    k.whole = 0.6
    for s in (-1, 1):
        k.beam('worn', (0, 0, s * 1.8), (0, 10, s * 1.1), 0.3, 0.3, IRON)
    for i in range(4):
        y0, y1 = i * 2.5, (i + 1) * 2.5
        w0, w1 = 1.8 - 0.07 * y0, 1.8 - 0.07 * y1
        k.beam('worn', (0, y0, -w0), (0, y1, w1), 0.1, 0.1, IRON, caps=False)
        k.beam('worn', (0, y0, w0), (0, y1, -w1), 0.1, 0.1, IRON, caps=False)
        k.beam('worn', (0, y1, -w1), (0, y1, w1), 0.16, 0.16, IRON)
    return k


def chains():
    """Five chains of different lengths with hooks and a ring, hung from y 0, along x."""
    k = Kit(94)
    for i, (x, l) in enumerate(((-0.9, 1.6), (-0.45, 2.3), (0.0, 1.2), (0.5, 2.0), (0.95, 1.4))):
        k.chain('worn', [(x, 0, 0), (x, -l, 0)], 0.13, 0.02, whole=0.35, n=3, m=6)
        if i % 2:
            k.tube('worn', [(x, -l, 0), (x, -l - 0.1, 0), (x + 0.09, -l - 0.2, 0), (x + 0.05, -l - 0.33, 0), (x - 0.07, -l - 0.32, 0), (x - 0.1, -l - 0.22, 0)], [0.03, 0.03, 0.04, 0.04, 0.03, 0.012], STEEL, 6, 0.4)
        else:
            k.tube('worn', [(x + 0.11 * math.cos(a), -l - 0.1 + 0.11 * math.sin(a), 0) for a in (j / 12 * math.tau for j in range(12))], 0.022, STEEL, 5, 0.4, closed=True)
    return k


def siren():
    """A warning lamp in a cage, on a wall that faces +z."""
    k = Kit(95)
    k.box('worn', -0.12, -0.16, 0, 0.12, 0.12, 0.06, DARK, 0.02)
    with k.at(0, 0, 0.14):
        k.cyl('worn', 0, -0.12, 0, -0.05, 0.1, DARK, 12)
        k.lathe('lamp', [(0.075, -0.05), (0.08, 0.08), (0.05, 0.14), (0.0, 0.16)], 0xff5a18, 12)
        for i in range(6):
            a = i / 6 * math.tau
            k.tube('worn', [(math.cos(a) * 0.1, -0.06, math.sin(a) * 0.1), (math.cos(a) * 0.105, 0.1, math.sin(a) * 0.105), (0, 0.21, 0)], 0.007, STEEL, 4, caps=False)
    return k


def grid():
    """The walkway of the gallery: 26 along x, z -1.4 to 1.4, its top at y 0, open mesh over beams."""
    k = Kit(96)
    k.light = True
    k.whole = 0.6
    for z in (-1.36, 1.36):
        k.box('worn', -13, -0.24, z - 0.04, 13, 0.02, z + 0.04, TINT, 0.01)
    for i in range(27):
        x = -13 + i
        k.box('worn', x - 0.03, -0.2, -1.34, x + 0.03, -0.05, 1.34, TINT)
    for i in range(260):
        x = -12.95 + i * 0.1
        k.box('worn', x - 0.008, -0.045, -1.33, x + 0.008, 0.0, 1.33, 0x8a8f90, whole=0.55, skip='bfk')
    for i in range(9):
        z = -1.2 + i * 0.3
        k.box('worn', -13, -0.03, z - 0.01, 13, -0.004, z + 0.01, 0x8a8f90, whole=0.55, skip='blr')
    return k


def track():
    """Six metres of railway along x: dark sleepers in ballast, two rails 1.5 apart, bright where wheels run."""
    k = Kit(97)
    f = fbm(97)
    rows = [[(-3 + 6 * i / 24, h + 0.02 * f(i * 0.9, j * 3.1), z) for i in range(25)] for j, (z, h) in enumerate(((-1.75, -0.02), (-1.35, 0.03), (-0.5, 0.035), (0.5, 0.035), (1.35, 0.03), (1.75, -0.02)))]
    k.loft('ore', rows, 0x8a7f76, smooth=True, flip=True)
    for i in range(8):
        x = -3 + 0.375 + i * 0.75
        k.box('timber', x - 0.12, 0, -1.2, x + 0.12, 0.075, 1.2, 0x6a5444, 0.012, skip='b')
        for z in (-0.75, 0.75):
            k.box('worn', x - 0.09, 0.075, z - 0.14, x + 0.09, 0.09, z + 0.14, IRON, whole=0.3, skip='b')
    for z in (-0.75, 0.75):
        k.box('worn', -3, 0.09, z - 0.065, 3, 0.105, z + 0.065, IRON, whole=0.2, skip='blr')
        k.box('worn', -3, 0.105, z - 0.012, 3, 0.17, z + 0.012, IRON, whole=0.2, skip='blrt')
        k.box('metal', -3, 0.17, z - 0.035, 3, 0.2, z + 0.035, 0xb8bcc0, skip='blr')
    return k


def gate():
    """The gate of the works: two leaves of steel in a frame, 7 wide and 5 high, facing +z, never open."""
    k = Kit(98)
    k.light = True
    k.whole = 0.72
    for x in (-3.5, 3.5):
        k.box('worn', x - 0.18, 0, -0.1, x + 0.18, 5.3, 0.28, IRON, 0.02)
    k.box('worn', -3.9, 5.0, -0.1, 3.9, 5.42, 0.34, IRON, 0.03)
    k.tube('worn', [(-3.9, 4.86, 0.26), (3.9, 4.86, 0.26)], 0.05, STEEL, 8)
    for s in (-1, 1):
        with k.at(1.66 * s, 0, 0):
            for i in range(6):
                k.box('worn', -1.62 + i * 0.54, 0.1, 0.02, -1.62 + i * 0.54 + 0.52, 4.8, 0.06, TINT, 0.008, 0.78, 'kb')
            for y in (0.12, 1.55, 3.1, 4.6):
                k.box('worn', -1.64, y, 0.06, 1.64, y + 0.2, 0.13, TINT, 0.012, 0.68, 'k')
            for a, b in (((-1.5, 0.35, 0.09), (1.5, 1.55, 0.09)), ((-1.5, 3.1, 0.09), (1.5, 1.75, 0.09)), ((-1.5, 3.3, 0.09), (1.5, 4.6, 0.09))):
                k.beam('worn', a, b, 0.14, 0.06, TINT, 0, 0.7, caps=False)
            hazard(k, -1.62, 0.34, 0.066, 1.62, 0.72, 8)
            for x in (-1.1, 1.1):
                k.box('worn', x - 0.14, 4.6, 0.12, x + 0.14, 5.0, 0.2, IRON, 0.01, 0.6)
                with k.at(x, 4.94, 0.2, 0, math.pi / 2):
                    k.cyl('worn', 0, 0, 0, 0.08, 0.13, STEEL, 12)
            # A little door for people in the right leaf.
            if s > 0:
                k.box('worn', -0.6, 0.12, 0.06, 0.5, 2.25, 0.15, TINT, 0.015, 0.8, 'k')
                k.box('worn', -0.5, 1.3, 0.15, 0.4, 2.1, 0.165, 0x1c2428, 0.01, 1, 'k')
                k.tube('worn', [(0.36, 0.95, 0.15), (0.36, 0.95, 0.22), (0.22, 0.95, 0.22)], 0.018, STEEL, 6, 0.9)
    k.box('worn', -0.07, 0.1, 0.05, 0.07, 4.8, 0.11, IRON, 0.01, 0.6)
    return k


def holder():
    """A gas holder: a drum of plates in a ring of iron columns, 34 across and 30 high."""
    k = Kit(99)
    k.light = True
    k.whole = 0.7
    k.lathe('worn', [(14, 0), (14, 9.5), (14, 9.5), (13.4, 9.8), (13.4, 9.8), (13.4, 18.5), (13.4, 18.5), (9, 20.4), (0, 21.2)], TINT, 40)
    for y in (3.2, 6.4, 12.8, 15.6):
        r = 14 if y < 9 else 13.4
        k.lathe('worn', [(r, y - 0.12), (r + 0.16, y - 0.12), (r + 0.16, y - 0.12), (r + 0.16, y + 0.12), (r + 0.16, y + 0.12), (r, y + 0.12)], IRON, 40)
    n = 18
    at = lambda i, y, r=16.4: V(math.cos(i / n * math.tau) * r, y, math.sin(i / n * math.tau) * r)
    for i in range(n):
        k.beam('worn', at(i, 0), at(i, 30), 0.55, 0.55, IRON)
        for y in (10, 20, 30):
            k.beam('worn', at(i, y - 0.3), at(i + 1, y - 0.3), 0.4, 0.55, IRON, caps=False)
        for y in (10, 20):
            k.beam('worn', at(i, y), at(i + 1, y + 9.4), 0.12, 0.12, IRON, caps=False)
            k.beam('worn', at(i + 1, y), at(i, y + 9.4), 0.12, 0.12, IRON, caps=False)
    return k


def shed():
    """A long brick hall with a roof like the teeth of a saw: 42 along x, 16 deep, 13 high, its face toward +z."""
    k = Kit(100)
    k.light = True
    n = 7
    w = 42 / n
    k.box('redbrick', -21, 0, -16, 21, 8.6, 0, 0xffffff, skip='bt')
    k.box('concrete', -21.2, 8.5, -16.2, 21.2, 8.9, 0.2, 0xc8c0ae)
    for i in range(n):
        x = -21 + i * w
        for z, turn in ((0.02, 1), (-16.02, -1)):
            k.mesh('redbrick', [(x, 8.9, z), (x + w, 8.9, z), (x, 12.6, z)], [(0, 1, 2) if turn > 0 else (2, 1, 0)])
        # The gables stand against the sky wherever one looks: pale coping, a window, a stone band.
        for z in (0.16, -16.16):
            k.beam('concrete', (x - 0.1, 12.86, z), (x + w - 0.1, 9.06, z), 0.5, 0.3, 0xe2d6bc)
        k.box('concrete', x - 0.14, 8.9, -0.1, x + 0.2, 13.0, 0.36, 0xe2d6bc)
        k.box('concrete', x + 0.62, 9.32, 0.0, x + 2.98, 9.5, 0.22, 0xe2d6bc)
        k.box('lamp' if i in (2, 5) else 'glass', x + 0.75, 9.5, 0.0, x + 2.85, 10.82, 0.06, 0x8a6a34 if i in (2, 5) else 0x9fc4d0, skip='kb')
        for j in range(4):
            k.box('worn', x + 0.75 + j * 0.7 - 0.04, 9.5, 0.06, x + 0.75 + j * 0.7 + 0.04, 10.86, 0.14, 0x2f8f86, whole=0.8)
        for j in range(3):
            k.box('worn', x + 0.71, 9.5 + j * 0.66 - 0.04, 0.06, x + 2.89, 9.5 + j * 0.66 + 0.04, 0.14, 0x2f8f86, whole=0.8)
        k.mesh('corrugated', [(x, 12.7, 0.3), (x + w, 8.9, 0.3), (x + w, 8.9, -16.3), (x, 12.7, -16.3)], [(0, 1, 2, 3)], TINT)
        k.mesh('glass', [(x, 8.9, -16), (x, 8.9, 0), (x, 12.5, 0), (x, 12.5, -16)], [(0, 1, 2, 3)], 0x9fc4d0)
        for j in range(9):
            k.box('worn', x - 0.06, 8.9, -16 + j * 2 - 0.05, x + 0.02, 12.6, -16 + j * 2 + 0.05, IRON)
        k.box('redbrick', x + 0.2, 0, 0, x + 0.9, 8.5, 0.35, 0xe8d8cc)
        k.box('lamp' if i in (1, 4) else 'glass', x + 1.7, 2.6, 0.0, x + 5.0, 7.0, 0.04, 0x8a6a34 if i in (1, 4) else 0x9fc4d0, skip='kb')
        for j in range(5):
            k.box('worn', x + 1.7 + j * 0.82 - 0.04, 2.6, 0.04, x + 1.7 + j * 0.82 + 0.04, 7.0, 0.1, IRON)
        for j in range(4):
            k.box('worn', x + 1.66, 2.6 + j * 1.46 - 0.04, 0.04, x + 5.04, 2.6 + j * 1.46 + 0.04, 0.1, IRON)
        k.box('concrete', x + 1.4, 7.0, 0, x + 5.3, 7.4, 0.2, 0xc8c0ae)
    return k


def stair():
    """Steel steps two metres wide, 3.42 up over 5.8 metres: the top at z 0, the foot at z 5.8. Closed below."""
    k = Kit(101)
    k.light = True
    k.whole = 0.75
    flight(k, 1.0, 3.42, 0.0, 5.8, False)
    for s in (-1, 1):
        k.mesh('corrugated', [(s * 0.98, 0, 0), (s * 0.98, 0, 5.75), (s * 0.98, 3.36, 0)], [(0, 1, 2) if s < 0 else (2, 1, 0)], TINT)
        k.beam('worn', (s * 1.034, 0.17, 5.8), (s * 1.034, 3.5, 0.0), 0.012, 0.07, YELLOW, whole=0.7)
        k.box('worn', s * 1.0 - 0.05, 0, 0.0, s * 1.0 + 0.05, 3.4, 0.1, TINT, 0.01)
        k.box('worn', s * 0.96, 0, 0.0, s * 1.04, 0.2, 5.6, SOOT, 0.01, 0.6)
    k.mesh('corrugated', [(1, 0, 0), (-1, 0, 0), (-1, 3.4, 0), (1, 3.4, 0)], [(0, 1, 2, 3)], TINT)
    return k


def main_pipe():
    """Ten metres of the pipe that carries gas from the furnace, along x, 1.1 across, its middle at y 0. With flanges, bands and a walk of rungs."""
    k = Kit(102)
    k.light = True
    k.whole = 0.78
    n = 18
    rows = [[(x, 0.55 * math.cos(a), 0.55 * math.sin(a)) for a in (i / n * math.tau for i in range(n + 1))] for x in (-5, -2.5, 0, 2.5, 5)]
    k.loft('worn', rows, TINT)
    for x in (-5, -1.67, 1.67, 5):
        w = 0.05 if abs(x) < 5 else 0.09
        r = 0.6 if abs(x) < 5 else 0.72
        x0, x1 = max(-5, x - w), min(5, x + w)
        ring = lambda q, g: [(q, g * math.cos(a), g * math.sin(a)) for a in (i / n * math.tau for i in range(n + 1))]
        k.loft('worn', [ring(x0, 0.54), ring(x0, r)], IRON, smooth=False)
        k.loft('worn', [ring(x0, r), ring(x1, r)], IRON)
        k.loft('worn', [ring(x1, r), ring(x1, 0.54)], IRON, smooth=False)
        if abs(x) == 5:
            k.bolts('worn', [((x0 if x > 0 else x1, 0.65 * math.cos(a), 0.65 * math.sin(a)), (-1 if x > 0 else 1, 0, 0)) for a in (i / 12 * math.tau for i in range(12))], 0.035, STEEL)
    k.rail([(-5, 0.55, 0.32), (5, 0.55, 0.32)], 0.9, 0.018, YELLOW, every=2.5, bars=1, n=5)
    for i in range(20):
        k.box('worn', -4.75 + i * 0.5, 0.54, -0.18, -4.68 + i * 0.5, 0.58, 0.18, STEEL)
    return k


def heap():
    """A heap of coal against a wall, 5 wide, 3 deep toward +z, 1.7 high."""
    k = Kit(103)
    f = fbm(103)
    rows = []
    for j in range(9):
        z = 3.0 * j / 8
        row = []
        for i in range(17):
            x = -2.6 + 5.2 * i / 16
            h = 1.75 * max(0, 1 - (abs(x) / 2.5) ** 1.5) * max(0, 1 - z / 2.8) ** 0.85
            row.append((x + 0.1 * f(i * 1.7, j * 2.1), max(-0.05, h + 0.16 * f(i * 0.9, j * 1.1) * min(1, h * 2) - 0.03), z))
        rows.append(row)
    k.loft('ore', rows, TINT, smooth=False, flip=True)
    r = k.rnd
    for i in range(26):
        x, z, s = r.uniform(-2.6, 2.6), r.uniform(1.6, 3.4), r.uniform(0.04, 0.11)
        k.box('ore', x - s, 0, z - s, x + s * r.uniform(0.6, 1.3), s * 1.2, z + s, TINT, s * 0.4)
    return k


def buffer():
    """The end of the line: a red beam on iron struts, facing +x."""
    k = Kit(104)
    k.whole = 0.65
    k.box('worn', -0.16, 0.75, -1.25, 0.12, 1.15, 1.25, 0xb8341f, 0.03)
    k.box('worn', 0.121, 0.86, -1.2, 0.126, 1.04, 1.2, WHITE, whole=0.75)
    for z in (-0.75, 0.75):
        k.beam('worn', (0, 0.1, z), (0, 1.0, z), 0.14, 0.14, IRON)
        k.beam('worn', (-1.15, 0.12, z), (-0.1, 0.95, z), 0.13, 0.13, IRON)
        with k.at(0.12, 0.95, z, 0, 0, -math.pi / 2):
            k.lathe('worn', [(0.09, 0), (0.09, 0.18), (0.09, 0.18), (0.2, 0.2), (0.2, 0.27), (0, 0.3)], STEEL, 14, 0.5)
    k.box('lamp', -0.09, 1.16, -0.09, 0.09, 1.34, 0.09, 0xff4a20)
    return k


def canopy():
    """A little roof over a door, 3.9 along x, 1.3 out toward +z, its wall end at y 0."""
    k = Kit(105)
    k.light = True
    k.whole = 0.75
    a = -0.32
    with k.at(-1.95, 0, 0, 0, 0):
        k.mesh('corrugated', [(0, -0.34, 1.35), (3.9, -0.34, 1.35), (3.9, 0.02, 0), (0, 0.02, 0)], [(0, 1, 2, 3)], TINT, uv=[(0, 0), (1.6, 0), (1.6, 0.56), (0, 0.56)])
        k.mesh('corrugated', [(0, -0.36, 1.35), (3.9, -0.36, 1.35), (3.9, 0.0, 0), (0, 0.0, 0)], [(3, 2, 1, 0)], TINT, uv=[(0, 0), (1.6, 0), (1.6, 0.56), (0, 0.56)])
    for x in (-1.9, -0.65, 0.65, 1.9):
        k.beam('worn', (x, -0.06, 0), (x, -0.4, 1.32), 0.06, 0.08, IRON)
        k.beam('worn', (x, -0.85, 0.03), (x, -0.33, 1.0), 0.05, 0.05, IRON)
        k.box('worn', x - 0.06, -0.95, 0, x + 0.06, 0.05, 0.05, IRON)
    k.box('worn', -1.97, -0.46, 1.3, 1.97, -0.34, 1.37, TINT, 0.01)
    return k


MODELS = {'gasmain': main_pipe, 'heap': heap, 'buffer': buffer, 'canopy': canopy, 'stair': stair, 'track': track, 'gate': gate, 'holder': holder, 'shed': shed, 'furnace': furnace, 'furnacetop': top, 'runner4': runner(4, False), 'grate4': runner(4, True), 'grate2': runner(2, True), 'pool': pool, 'ladle': ladle, 'wagon': wagon, 'controlroom': room, 'ingots': ingots, 'mold': mold,
          'cooler': cooler, 'chimney': chimney, 'conveyor': conveyor, 'trestle': trestle, 'chains': chains, 'siren': siren, 'walkway': grid}
if __name__ == '__main__':
    main(MODELS)
