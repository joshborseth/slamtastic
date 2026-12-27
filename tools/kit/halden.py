"""Halden's train: the coach one walks through, the engine, the snow plough and two loaded wagons.

blender -b --factory-startup -P tools/kit/halden.py -- [name ...]
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import Kit, main  # noqa: E402
from snow import icicles, open_wall, quilt  # noqa: E402

TINT, RED, CREAM, BRASS, IRON, GREEN, WOOD, PALE, YELLOW, GLOW = 0xffffff, 0x8a2620, 0xe2d5b3, 0xb98f45, 0x25292c, 0x23493c, 0xa06a3e, 0xd9d3c4, 0xe0a51c, 0xffd9a0
# The same numbers as in shared/maps/halden.rails.ts.
DOORS = [(-5.6, -4.2), (4.2, 5.6)]
PANES = [(-6.6, -6), (-3.65, -2.15), (-1.75, -0.25), (0.25, 1.75), (2.15, 3.65), (6, 6.6)]
FLOOR, EAVES = 1.05, 3.25


def arch(wide, low, high, n=10):
    """The curve of a coach's roof, from -z to +z."""
    return [(-wide * math.cos(math.pi * i / n), low + (high - low) * math.sin(math.pi * i / n) ** 0.62) for i in range(n + 1)]


def vault(k, mat, curve, x0, x1, col, down=False, cuts=1, whole=None):
    k.loft(mat, [[(x0 + (x1 - x0) * i / cuts, y, z) for z, y in curve] for i in range(cuts + 1)], col, whole, flip=down)


def coach_half(k):
    """All that stands on the side toward -z. The other side is the same, turned half a circle."""
    doors, panes = [(a, b, FLOOR, 3.1) for a, b in DOORS], [(a, b, 2.02, 2.95) for a, b in PANES]
    open_wall(k, 'worn', RED, -1.45, -1.4, -7, 7, FLOOR - 0.33, 1.94, doors, 0.72)
    open_wall(k, 'worn', CREAM, -1.45, -1.4, -7, 7, 1.94, 3.02, doors + panes, 0.76)
    open_wall(k, 'worn', RED, -1.45, -1.4, -7, 7, 3.02, EAVES, doors, 0.72)
    # Inside: boards below the windows, varnished frames above.
    open_wall(k, 'larch', 0xc9a078, -1.4, -1.35, -7, 7, FLOOR, 1.96, doors)
    open_wall(k, 'timber', 0xb98a5c, -1.4, -1.35, -7, 7, 1.96, EAVES, doors + panes)
    for y in (1.92, 3.04):
        for a, b in ((-7, -5.6), (-4.2, 4.2), (5.6, 7)):
            k.box('metal', a, y, -1.468, b, y + 0.025, -1.45, BRASS)
    for a, b in PANES:
        for y in (1.985, 2.95):
            k.box('metal', a - 0.03, y, -1.475, b + 0.03, y + 0.035, -1.33, BRASS)
        for x in (a - 0.03, b):
            k.box('metal', x, 2.02, -1.475, x + 0.03, 2.95, -1.33, BRASS)
    for a, b in DOORS:
        for x in (a - 0.05, b):
            k.box('worn', x, 0.8, -1.49, x + 0.05, 3.15, -1.31, IRON, whole=0.7)
            k.tube('metal', [(x + 0.025, 1.5, -1.5), (x + 0.025, 1.55, -1.56), (x + 0.025, 2.45, -1.56), (x + 0.025, 2.5, -1.5)], 0.014, BRASS, 6)
        k.box('worn', a - 0.05, 3.1, -1.49, b + 0.05, 3.16, -1.31, IRON, whole=0.7)
        # The step to the platform.
        k.box('tread', a, 0.9, -1.77, b, 1.02, -1.42, 0x777c80)
        # Its sliding door, pushed all the way back.
        k.box('worn', b + 0.06 if a < 0 else a - 0.5, 1.12, -1.35, b + 0.5 if a < 0 else a - 0.06, 3.06, -1.325, 0x9a5a34, whole=0.8)
    for x in (-6.9, -3.9, -1.95, 0, 1.95, 3.9, 6.9):
        k.box('worn', x - 0.03, 0.76, -1.462, x + 0.03, 1.92, -1.45, RED, whole=0.6)
    k.text('1', 0.5, 3.0, 1.5, -1.452, math.pi, BRASS, 'metal', 1)
    k.text('CORVIN PASS RAILWAY', 0.16, 0, 3.135, -1.452, math.pi, BRASS, 'metal', 1, wide=1.25)
    # Skirt and running gear: snow hides most of it.
    k.box('worn', -7, 0.6, -1.38, 7, 0.76, -1.28, IRON, whole=0.4)
    # The end, with its shut gangway.
    k.box('worn', 6.9, FLOOR - 0.33, -1.45, 7, EAVES, 1.45, RED, whole=0.72)
    k.box('worn', 7, 1.1, -0.45, 7.07, 3.0, 0.45, IRON, 0.02, 0.7)
    k.box('timber', 6.86, FLOOR, -1.35, 6.9, EAVES, 1.35, 0xb98a5c)
    k.box('metal', 7.0, 1.3, -1.2, 7.05, 1.34, -0.6, BRASS)
    # Partition with a glazed top, and two benches back to the wall between the windows.
    k.box('larch', 3.92, FLOOR, -1.35, 4, 2.1, -0.3, 0xc9a078)
    k.box('timber', 3.9, 2.1, -1.35, 4.02, 2.16, -0.3, 0x8a5a34)
    k.box('timber', 3.92, 2.16, -1.35, 4, EAVES, -1.2, 0x8a5a34)
    k.box('glass', 3.95, 2.16, -1.2, 3.97, 3.05, -0.4, 0x9fb4b8)
    k.box('timber', 3.92, 2.16, -0.4, 4, EAVES, -0.3, 0x8a5a34)
    k.box('timber', 3.92, 3.05, -1.2, 4, EAVES, -0.4, 0x8a5a34)
    for x in (0.5, 2.3):
        k.box('larch', x, FLOOR, -1.35, x + 0.1, 2.02, -0.35, 0xb98860)
        k.box('canvas', x + 0.1, 1.52, -1.33, x + 0.2, 1.98, -0.38, 0x2f5a4a, 0.04)
        k.box('timber', x - 0.02, 2.0, -1.35, x + 0.14, 2.08, -0.33, 0x8a5a34, 0.02)
        k.box('larch', x + 0.1, FLOOR, -1.33, x + 0.58, 1.38, -0.38, 0xa8764c)
        k.box('canvas', x + 0.1, 1.38, -1.33, x + 0.6, 1.52, -0.36, 0x2f5a4a, 0.05)
        k.cyl('metal', x + 0.06, 2.06, -0.36, 2.16, 0.025, BRASS, 8)
    # Racks for the luggage.
    for a, b in ((-4.1, -0.1), (0.1, 3.9)):
        for z in (-1.3, -1.16, -1.02):
            k.tube('metal', [(a, 3.08, z), (b, 3.08, z)], 0.012, BRASS, 5, caps=False)
        for x in (a + 0.1, (a + b) / 2, b - 0.1):
            k.beam('metal', (x, 3.02, -1.35), (x, 3.09, -1.0), 0.02, 0.03, BRASS)
    for x, w, c in ((-3.2, 0.62, 0x6a4024), (-1.2, 0.5, 0x3a4a3a), (1.1, 0.7, 0x7a5230)):
        k.box('timber', x, 3.09, -1.32, x + w, 3.09 + 0.16, -1.02, c, 0.03)


def coach():
    """The first-class coach: 14 metres, two doors a side, all its windows down."""
    k = Kit(41)
    k.light, k.whole = True, 0.8
    for yaw in (0, math.pi):
        with k.at(yaw=yaw):
            coach_half(k)
    k.box('planks', -7, 0.9, -1.4, 7, FLOOR, 1.4, 0xb8906a)
    k.box('canvas', -6.8, FLOOR, -0.3, 6.8, FLOOR + 0.012, 0.3, 0x7a2a26)
    outer = arch(1.56, EAVES - 0.06, 3.7)
    vault(k, 'worn', outer, -7.12, 7.12, 0x5a6064, cuts=4, whole=0.7)
    vault(k, 'timber', arch(1.36, EAVES - 0.05, 3.42), -6.9, 6.9, 0xe6dcc4, True, 4)
    for x, s in ((-7.12, -1), (7.12, 1)):
        q = [(x, y, z) for z, y in outer]
        k.mesh('worn', q, [tuple(range(len(q))), tuple(range(len(q)))[::-1]], RED, 0.7)
    for z in (-1, 1):
        k.box('worn', -7.12, EAVES - 0.1, z * 1.56 - 0.02, 7.12, EAVES - 0.04, z * 1.56 + 0.02, 0x4a4f52)
    for x in (-5, -1.8, 1.8, 5):
        k.lathe('metal', [(0.02, 3.4), (0.02, 3.26), (0.12, 3.24), (0.12, 3.24), (0.13, 3.2)], BRASS, 12, x=x)
        k.lathe('lamp', [(0.0, 3.08), (0.08, 3.1), (0.115, 3.16), (0.11, 3.22)], GLOW, 12, x=x)
    for x in (-5.9, -2.9, 0, 2.9, 5.9):
        k.cyl('worn', x, 3.66, 0.0, 4.0, 0.13, 0x3f4548, 10, whole=0.5)
        k.cyl('worn', x, 3.98, 0.0, 4.05, 0.2, 0x3f4548, 10, whole=0.5)
    quilt(k, -7.1, 7.1, -1.42, 1.42, lambda x, z: EAVES - 0.06 + (3.7 - EAVES + 0.06) * max(0, 1 - (z / 1.56) ** 2) ** 0.5, 0.2, 7, 0.6)
    for z in (-1.57, 1.57):
        icicles(k, (-7, EAVES - 0.08, z), (7, EAVES - 0.08, z), 46, 0.09, 3, skip=[(a - 0.1, b + 0.1) for a, b in DOORS])
    return k


def wheels(k, places, r=0.42):
    for x in places:
        for z in (-0.78, 0.78):
            with k.at(x, r - 0.32, z, 0, math.pi / 2):
                k.lathe('worn', [(0.08, -0.08), (r, -0.06), (r, -0.06), (r, 0.06), (r, 0.06), (0.08, 0.08)], 0x55504a, 16, 0.2)


def buffers(k, x, y=0.35):
    """Two buffers and a hook, toward +x."""
    k.box('worn', x - 0.14, y - 0.2, -1.4, x, y + 0.2, 1.4, 0x9a2a20, 0.02, 0.6)
    for z in (-0.88, 0.88):
        with k.at(x, y, z, 0, 0, -math.pi / 2):
            k.lathe('worn', [(0.1, 0), (0.1, 0.18), (0.06, 0.2), (0.06, 0.28), (0.06, 0.28), (0.2, 0.29), (0.2, 0.29), (0.19, 0.34), (0, 0.36)], 0x3a3f42, 16, 0.4)
    k.beam('worn', (x, y, 0), (x + 0.2, y - 0.06, 0), 0.06, 0.12, IRON, whole=0.3)


def lampeye(k, x, y, z, r=0.15):
    """A headlight that looks toward +x."""
    with k.at(x, y, z, 0, 0, -math.pi / 2):
        k.lathe('worn', [(0, -0.12), (r, -0.12), (r, -0.12), (r * 1.1, 0.06), (r * 1.1, 0.06), (r * 0.92, 0.07)], IRON, 16, 0.8)
        k.lathe('lamp', [(r * 0.92, 0.05), (r * 0.5, 0.075), (0, 0.085)], GLOW, 14)


def engine():
    """An electric engine, a box on wheels: 6.65 long, 3 wide, front toward +x. Its foot is the snow at 0."""
    k = Kit(42)
    k.light, k.whole = True, 0.76
    L, W, H = 3.0, 1.44, 2.88
    k.box('worn', -L, 0.12, -W, L, 0.5, W, IRON, 0.02, 0.5)
    k.box('worn', -L, 0.5, -W, L, 1.42, W, GREEN, 0.05)
    k.box('worn', -L, 1.38, -W, L, 1.66, W, CREAM, 0.05, 0.8)
    k.box('worn', -L, 1.62, -W, L, H, W, GREEN, 0.05)
    k.loft('worn', [[(x * a, y, z * a) for x, z in ((-L - 0.06, W + 0.05), (L + 0.06, W + 0.05), (L + 0.06, -W - 0.05), (-L - 0.06, -W - 0.05), (-L - 0.06, W + 0.05))] for y, a in ((H, 1), (H + 0.07, 1), (H + 0.2, 0.93))], 0x50565a, 0.6, False)
    k.mesh('worn', [(x, H, z) for x, z in ((-L - 0.06, W + 0.05), (L + 0.06, W + 0.05), (L + 0.06, -W - 0.05), (-L - 0.06, -W - 0.05))], [(3, 2, 1, 0)], 0x50565a, 0.6)
    k.mesh('worn', [(x * 0.93, H + 0.2, z * 0.93) for x, z in ((-L - 0.06, W + 0.05), (L + 0.06, W + 0.05), (L + 0.06, -W - 0.05), (-L - 0.06, -W - 0.05))], [(0, 1, 2, 3)], 0x50565a, 0.6)
    for yaw in (0, math.pi):
        with k.at(yaw=yaw):
            # The front: two windows with their hoods, a door between lamps.
            for z in (-0.85, 0.85):
                k.box('worn', L, 1.78, z - 0.46, L + 0.03, 2.62, z + 0.46, CREAM, 0.01)
                k.box('glass', L + 0.03, 1.84, z - 0.4, L + 0.036, 2.56, z + 0.4, 0x8fa4aa)
                k.beam('worn', (L + 0.05, 1.86, z + 0.2), (L + 0.05, 2.36, z - 0.12), 0.02, 0.02, IRON)
                lampeye(k, L + 0.04, 0.98, z, 0.17)
            k.box('worn', L, 0.52, -0.33, L + 0.03, 2.6, 0.33, GREEN, 0.02, 0.6)
            k.box('glass', L + 0.03, 1.84, -0.24, L + 0.036, 2.5, 0.24, 0x8fa4aa)
            lampeye(k, L + 0.02, 2.77, 0, 0.13)
            buffers(k, L)
            # A side: grilles, a door with its steps and rails, plates.
            for x in (-1.1, 0, 1.1):
                k.box('worn', x - 0.45, 1.75, W, x + 0.45, 2.55, W + 0.02, 0x1f3f34, whole=0.7)
                for i in range(9):
                    k.box('worn', x - 0.4, 1.8 + i * 0.08, W + 0.02, x + 0.4, 1.83 + i * 0.08, W + 0.045, 0x2f5a48, whole=0.6)
            k.box('worn', 2.0, 0.55, W, 2.75, 2.62, W + 0.025, GREEN, 0.01, 0.6)
            k.box('glass', 2.12, 1.8, W + 0.025, 2.63, 2.5, W + 0.03, 0x8fa4aa)
            for x in (1.92, 2.83):
                k.tube('metal', [(x, 0.6, W + 0.0), (x, 0.65, W + 0.07), (x, 2.3, W + 0.07), (x, 2.35, W)], 0.016, BRASS, 6)
            for y in (0.02, 0.3):
                k.box('tread', 2.05, y, W, 2.7, y + 0.03, W + 0.05, 0x777c80)
            k.box('metal', -2.6, 0.8, W, -1.9, 1.1, W + 0.02, BRASS)
            k.text('14', 0.2, -2.25, 0.95, W + 0.021, 0, 0x7a1f1a, whole=1)
            k.text('CORVIN PASS', 0.2, 0, 1.0, W + 0.002, 0, BRASS, 'metal', 1, wide=1.2)
            k.box('worn', -2.9, -0.1, W - 0.25, 2.9, 0.14, W - 0.1, IRON, whole=0.3)
    # On the roof: the folded current collector, its insulators, a horn.
    for x in (-1.2, 1.2):
        for z in (-0.7, 0.7):
            k.lathe('tiles', [(0.05, H + 0.18), (0.09, H + 0.22), (0.05, H + 0.26), (0.09, H + 0.3), (0.04, H + 0.36)], 0x8a3a28, 10, x=x, z=z)
    for z in (-0.7, 0.7):
        k.tube('worn', [(-1.4, H + 0.38, z), (1.4, H + 0.38, z)], 0.025, 0x9a2a20, 6)
        k.beam('worn', (-1.2, H + 0.4, z), (0.9, H + 0.55, z * 0.75), 0.035, 0.035, 0x9a2a20)
        k.beam('worn', (1.2, H + 0.42, z), (-0.9, H + 0.57, z * 0.75), 0.035, 0.035, 0x9a2a20)
    k.box('metal', -0.95, H + 0.56, -0.95, -0.8, H + 0.6, 0.95, 0xb06a3c)
    k.box('metal', 0.8, H + 0.56, -0.95, 0.95, H + 0.6, 0.95, 0xb06a3c)
    quilt(k, -L, L, -W, W, lambda x, z: H + 0.17, 0.17, 9, 0.5)
    for s in (-1, 1):
        icicles(k, (-L, H, s * (W + 0.05)), (L, H, s * (W + 0.05)), 26, 0.12, 5 + s)
    k.grime(0.7, 0.6)
    return k


def plough():
    """The rotary snow plough: a cabin, and in front (+x) a square mouth with the wheel that throws the snow. 6.65 long, 3 wide."""
    k = Kit(43)
    k.light, k.whole = True, 0.66
    body, dark = 0xc8641e, 0x8a3a14
    k.box('worn', -3.3, 0.12, -1.35, 1.7, 0.55, 1.35, IRON, 0.02, 0.4)
    k.box('worn', -3.3, 0.55, -1.42, 1.3, 2.86, 1.42, body, 0.05)
    k.box('worn', -3.4, 2.86, -1.5, 1.4, 2.98, 1.5, 0x4a4f52, 0.03)
    for s in (-1, 1):
        for x in (-2.7, -1.6, 0.2):
            k.box('worn', x - 0.42, 1.68, s * 1.42 - 0.02, x + 0.42, 2.6, s * 1.42 + 0.02, dark, whole=0.7)
            k.box('glass', x - 0.34, 1.76, s * 1.44 - 0.006, x + 0.34, 2.52, s * 1.44 + 0.006, 0x8fa4aa)
        k.box('worn', -1.05, 0.6, s * 1.42 - 0.02, -0.35, 2.6, s * 1.42 + 0.02, dark, whole=0.6)
        for i in range(12):
            x0 = -3.2 + i * 0.38
            k.mesh('worn', [(x0, 0.62, s * 1.424), (x0 + 0.19, 0.62, s * 1.424), (x0 + 0.38, 0.92, s * 1.424), (x0 + 0.19, 0.92, s * 1.424)], [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)], YELLOW if i % 2 else IRON, 0.7)
    with k.at(yaw=math.pi):
        buffers(k, 3.18)
    # The mouth: a frame that widens toward the snow, its cheeks, and the wheel within.
    def ring(x, w, y0, y1):
        return [(x, y0, w), (x, y0, -w), (x, y1, -w), (x, y1, w), (x, y0, w)]
    k.loft('worn', [ring(1.3, 1.2, 0.3, 2.7), ring(2.1, 1.44, 0.05, 3.0), ring(3.3, 1.5, 0.0, 3.2)], body, 0.5, False)
    k.loft('worn', [ring(3.3, 1.5, 0.0, 3.2), ring(2.3, 1.38, 0.12, 2.94)], 0x3a3f42, 0.3, False)
    k.box('worn', 2.2, 0.1, -1.4, 2.3, 2.96, 1.4, 0x3a3f42, whole=0.25)
    for a, b in (((3.32, 0, -1.5), (3.32, 3.2, -1.5)), ((3.32, 0, 1.5), (3.32, 3.2, 1.5)), ((3.32, 3.2, -1.5), (3.32, 3.2, 1.5)), ((3.32, 0.03, -1.5), (3.32, 0.03, 1.5))):
        k.beam('worn', a, b, 0.09, 0.09, YELLOW, whole=0.45)
    with k.at(2.5, 1.55, 0, 0, 0, -math.pi / 2):
        k.lathe('worn', [(0.34, 0), (0.34, 0.3), (0.34, 0.3), (0.2, 0.52), (0, 0.6)], 0x9a2a20, 20, 0.5)
        k.lathe('worn', [(1.36, 0.0), (1.36, 0.42), (1.36, 0.42), (1.3, 0.42), (1.3, 0.42), (1.3, 0.0)], 0x5a5f62, 36, 0.35)
        for i in range(10):
            a = i / 10 * math.tau
            with k.at(yaw=a):
                k.loft('worn', [[(0.3, 0.02, -0.02), (1.3, 0.02, -0.1)], [(0.3, 0.3, 0.05), (1.3, 0.42, 0.2)]], 0xa04a20 if i % 2 else 0x8f9498, 0.35, False)
                k.loft('worn', [[(0.3, 0.02, -0.02), (1.3, 0.02, -0.1)], [(0.3, 0.3, 0.05), (1.3, 0.42, 0.2)]], 0x5a5f62, 0.3, False, flip=True)
    # Where the snow flies out, and the lamp of the driver.
    k.box('worn', 1.5, 2.95, -0.5, 2.3, 3.35, 0.5, body, 0.05, 0.5)
    k.beam('worn', (1.9, 3.3, 0.1), (2.1, 3.75, 0.75), 0.7, 0.5, dark, whole=0.5)
    for z in (-1.05, 1.05):
        lampeye(k, 1.5, 3.12, z, 0.15)
    k.cyl('worn', -2.4, 2.95, 0.7, 3.5, 0.12, IRON, 12, whole=0.3)
    quilt(k, -3.35, 1.3, -1.46, 1.46, lambda x, z: 2.96, 0.2, 13, 0.6)
    for s in (-1, 1):
        icicles(k, (-3.3, 2.88, s * 1.5), (1.3, 2.88, s * 1.5), 22, 0.14, 17 + s)
    k.grime(0.8, 0.6)
    return k


def flat(k):
    """The wagon itself: 5.9 long, 2.8 wide, its deck at 0.42."""
    k.box('worn', -2.9, 0.1, -1.36, 2.9, 0.34, 1.36, 0x5a3a2a, 0.02, 0.4)
    k.box('planks', -2.92, 0.34, -1.38, 2.92, 0.42, 1.38, 0xa88868)
    for x in (-2.6, -1.3, 0, 1.3, 2.6):
        for z in (-1.38, 1.38):
            k.box('worn', x - 0.05, 0.16, z - 0.03, x + 0.05, 2.5, z + 0.03, 0x5a3a2a, 0.01, 0.4)


def logwagon():
    """A wagon of tree trunks between stakes, 2.58 high."""
    k = Kit(44)
    k.light, k.whole = True, 0.6
    flat(k)
    rows = [(0.24, 5), (0.235, 5), (0.23, 5), (0.225, 5)]
    y = 0.42
    for j, (r, n) in enumerate(rows):
        for i in range(n):
            z = -1.32 + r + (2.64 - 2 * r) * i / (n - 1)
            x0, x1 = -2.9 - k.rnd.random() * 0.03, 2.9 + k.rnd.random() * 0.03
            rr = r * (0.98 + k.rnd.random() * 0.05)
            with k.at(0, y + r, z, 0, 0, -math.pi / 2):
                k.lathe('logs', [(rr, x0), (rr * 0.97, x1)], (0x9a7a5c, 0x8a6a4c, 0x7a624c)[k.rnd.randrange(3)], 11, board=2 + (i + 3 * j) % 7)
                for a, s in ((x0, -1), (x1, 1)):
                    q = [(math.cos(t) * rr, a, math.sin(t) * rr) for t in (m / 11 * math.tau for m in range(11))]
                    k.mesh('timber', q, [tuple(range(11)) if s < 0 else tuple(range(11))[::-1]], 0xd8b078)
        y += r * 2 - 0.0
    for x in (-1.7, 1.7):
        k.chain('worn', [(x, 0.5, -1.4), (x, 2.3, -1.4)], 0.1, 0.014)
        k.chain('worn', [(x, 0.5, 1.4), (x, 2.3, 1.4)], 0.1, 0.014)
    quilt(k, -2.9, 2.9, -1.36, 1.36, lambda x, z: 2.26 + 0.0 * x, 0.32, 21, 0.9)
    return k


def tarpwagon():
    """A wagon with a load under canvas, tied down, 2.58 high."""
    k = Kit(45)
    k.light, k.whole = True, 0.6
    flat(k)
    n, rows = 24, []
    prof = [(1.36, 0.42), (1.37, 0.9), (1.35, 1.5), (1.34, 2.05), (1.2, 2.3), (0.8, 2.42), (0.3, 2.5), (-0.3, 2.5), (-0.8, 2.42), (-1.2, 2.3), (-1.34, 2.05), (-1.35, 1.5), (-1.37, 0.9), (-1.36, 0.42)]
    for i in range(n + 1):
        x = -2.88 + 5.76 * i / n
        tie = min(abs(x - t) for t in (-2.1, -0.7, 0.7, 2.1))
        pull = 0.05 * max(0, 1 - tie / 0.25)
        rows.append([(x, y - pull * (1 if y > 2 else 0.2) + 0.012 * math.sin(x * 9 + z * 5), z * (1 - pull * 0.55) + 0.014 * math.sin(x * 11 + y * 6)) for z, y in prof])
    k.loft('canvas', rows, TINT, flip=True)
    for i, s in ((0, -1), (n, 1)):
        k.mesh('canvas', rows[i], [tuple(range(len(prof)))[::-s]], TINT)
    for x in (-2.1, -0.7, 0.7, 2.1):
        k.tube('canvas', [(x, y - 0.03 if y > 2 else y, z * 0.985) for z, y in prof], 0.018, 0xc8b48a, 5, caps=False)
    quilt(k, -2.85, 2.85, -1.2, 1.2, lambda x, z: 2.26 + 0.2 * max(0, 1 - (z / 1.25) ** 2) ** 0.5, 0.14, 23, 0.5)
    return k


MODELS = {'hd_coach': coach, 'hd_engine': engine, 'hd_plough': plough, 'hd_logwagon': logwagon, 'hd_tarpwagon': tarpwagon}
if __name__ == '__main__':
    main(MODELS)
