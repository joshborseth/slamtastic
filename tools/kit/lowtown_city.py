"""Lowtown's houses and the city behind them: windows, balconies, neon signs, roofs, the station hall, towers with their lights on.

blender -b --factory-startup -P tools/kit/lowtown_city.py -- [name ...]
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import Kit, main  # noqa: E402
from lowtown import BLACK, BLUE, COLD, DARK, GOLD, GREEN, IRON, MAGENTA, RED, TEAL, TINT, WARM, WHITE, ball, dim, framed, neon, ring, tube, words  # noqa: E402


# ---- Windows: their middle at 0, the wall behind them at z 0, 1.5 wide and 1.7 high ----
def pane(k, glow, w=0.75, h=0.85):
    """A window in its frame. The map tints the frame."""
    framed(k, 'worn', -w, -h, w, h, 0, 0.07, 0.09, TINT, 0.008)
    k.box('concrete', -w - 0.16, -h - 0.17, 0, w + 0.16, -h - 0.07, 0.2, 0xb8b2a6, 0.015)
    k.box('lamp' if glow else 'glass', -w, -h, 0.012, w, h, 0.02, glow or 0x9ab0bc, skip='k')
    k.box('worn', -0.022, -h, 0.02, 0.022, h, 0.06, TINT)
    k.box('worn', -w, h * 0.36, 0.02, w, h * 0.36 + 0.04, 0.06, TINT)


def lt_win_home():
    """Somebody is at home: warm light, curtains, a plant on the sill."""
    k = Kit(951)
    pane(k, dim(0xffc070, 0.2))
    n = 9
    for s in (-1, 1):
        rows = [[(s * (0.74 - 0.34 * i / n), y, 0.03 + 0.012 * math.sin(i * 2.1)) for i in range(n + 1)] for y in (-0.84, 0.84)]
        k.loft('lamp', rows, dim(0xd86a4a, 0.13), flip=s > 0)
    k.box('plain', -0.2, -0.85, 0.09, 0.12, -0.7, 0.19, 0x9a4a2a, 0.01)
    for i in range(9):
        a = i * 2.4
        k.mesh('plain', [(-0.04, -0.7, 0.14), (-0.04 + math.cos(a) * 0.16, -0.52 + (i % 3) * 0.06, 0.14 + math.sin(a) * 0.05), (-0.04 + math.cos(a + 0.5) * 0.12, -0.6, 0.14 + math.sin(a + 0.5) * 0.06)], [(0, 1, 2), (2, 1, 0)], 0x3a7a3a)
    return k


def lt_win_blind():
    """A blind three quarters down, blue light under it: somebody watches a screen."""
    k = Kit(952)
    pane(k, dim(0x6ac8ff, 0.16))
    for i in range(14):
        y = 0.82 - i * 0.075
        k.box('lamp', -0.72, y - 0.055, 0.024, 0.72, y, 0.034, dim(0x7a98b0, 0.09))
    return k


def lt_win_dark():
    """Nobody at home, or asleep."""
    k = Kit(953)
    pane(k, None)
    rows = [[(-0.74 + 1.48 * i / 14, y, 0.024 + 0.008 * math.sin(i * 1.9)) for i in range(15)] for y in (-0.2, 0.84)]
    k.loft('plain', rows, 0x3a4a5a)
    return k


def lt_win_party():
    """A room with pink light and people in it."""
    k = Kit(954)
    pane(k, dim(0xff5ab0, 0.24))
    for x, h in ((-0.4, 0.42), (0.02, 0.3), (0.45, 0.5)):
        k.box('plain', x - 0.17, -0.85, 0.022, x + 0.17, h - 0.4, 0.026, 0x14080f)
        k.mesh('plain', [(x + math.cos(a) * 0.1, h - 0.27 + math.sin(a) * 0.13, 0.026) for a in (j / 8 * math.tau for j in range(8))], [tuple(range(8))], 0x14080f)
    return k


def lt_balcony():
    """A balcony for one window: 2.6 wide, one metre deep, washing on a line, a chair, a box of flowers. Its floor is at 0, the wall at z 0."""
    k = Kit(955)
    k.whole = 0.78
    rnd = k.rnd
    k.box('concrete', -1.3, -0.16, 0, 1.3, 0, 1.0, 0xa8a49a, 0.015)
    for x in (-1.27, 1.27):
        for z in (0.33, 0.66):
            k.tube('worn', [(x, 0, z), (x, 1.0, z)], 0.01, TINT, 4, caps=False)
        k.tube('worn', [(x, 1.0, 0), (x, 1.0, 0.97)], 0.02, TINT, 5)
    for i in range(17):
        x = -1.27 + 2.54 * i / 16
        k.tube('worn', [(x, 0, 0.97), (x, 1.0, 0.97)], 0.01, TINT, 4, caps=False)
    k.tube('worn', [(-1.27, 1.0, 0.97), (1.27, 1.0, 0.97)], 0.02, TINT, 5)
    k.box('plain', -0.9, 0.62, 0.98, 0.2, 0.82, 1.16, 0x7a4a34, 0.01)
    for i in range(16):
        x, y = rnd.uniform(-0.85, 0.15), rnd.uniform(0.84, 1.0)
        c = (0x3a7a3a, 0x4a8a3a, 0xe04a7a, 0x3a7a3a, 0xf0c040)[i % 5]
        ball(k, 'plain', x, y, 1.07 + rnd.uniform(-0.05, 0.05), rnd.uniform(0.04, 0.07), c, 5, 3)
    k.tube('plain', [(-1.2, 1.75, 0.8), (0, 1.69, 0.8), (1.2, 1.75, 0.8)], 0.006, 0xd8d8d0, 3)
    for i, (x, w, h, c) in enumerate(((-0.9, 0.36, 0.5, 0xe8e4da), (-0.4, 0.3, 0.6, 0x3a6a9a), (0.1, 0.42, 0.44, 0xd85a4a), (0.62, 0.34, 0.56, 0xe8c050))):
        for f in (False, True):
            k.loft('canvas', [[(x + w * (j / 4 - 0.5), y, 0.8 + 0.02 * math.sin(j * 2 + i)) for j in range(5)] for y in (1.71 - h, 1.71)], c, flip=f)
    return k


# ---- Roofs ----
def lt_tank():
    """A water tank on legs: 2.4 wide, 4.6 high."""
    k = Kit(956)
    k.whole = 0.7
    for x in (-0.8, 0.8):
        for z in (-0.8, 0.8):
            k.beam('worn', (x * 1.15, 0, z * 1.15), (x, 2.0, z), 0.1, 0.1, IRON)
    for a, b in (((-1, -1), (1, -1)), ((1, -1), (1, 1)), ((1, 1), (-1, 1)), ((-1, 1), (-1, -1))):
        k.beam('worn', (a[0] * 0.9, 0.3, a[1] * 0.9), (b[0] * 0.82, 1.8, b[1] * 0.82), 0.04, 0.04, IRON, caps=False)
        k.beam('worn', (b[0] * 0.9, 0.3, b[1] * 0.9), (a[0] * 0.82, 1.8, a[1] * 0.82), 0.04, 0.04, IRON, caps=False)
    k.box('worn', -1.0, 1.96, -1.0, 1.0, 2.08, 1.0, IRON)
    k.lathe('timber', [(1.15, 2.08), (1.2, 3.9)], 0x7a5a44, 20)
    for y in (2.3, 2.9, 3.5, 3.8):
        k.lathe('worn', [(1.2, y), (1.225, y + 0.02), (1.225, y + 0.06), (1.2, y + 0.08)], 0x5a5450, 20)
    k.lathe('worn', [(1.3, 3.88), (0.0001, 4.6)], 0x4a5458, 20)
    k.lathe('worn', [(0.0001, 3.87), (1.3, 3.88)], 0x4a5458, 20)
    return k


def lt_aerials():
    """What sticks up from a roof: aerials, a dish, pipes with caps. 3 wide, 4.5 high."""
    k = Kit(957)
    k.whole = 0.7
    for x, h in ((-1.2, 4.4), (0.3, 3.4), (1.2, 2.6)):
        k.tube('metal', [(x, 0, 0), (x, h, 0)], 0.022, 0x8a9094, 5)
        for i in range(5):
            y = h - 0.1 - i * 0.16
            w = 0.5 - i * 0.05
            k.tube('metal', [(x - w, y, 0), (x + w, y, 0)], 0.01, 0x9aa0a4, 4)
        k.tube('metal', [(x, h - 0.9, -0.4), (x, h - 0.9, 0.5)], 0.012, 0x9aa0a4, 4)
    with k.at(0.75, 1.2, 0.2, 0.5, -0.9):
        k.lathe('worn', [(0.0001, 0.0), (0.3, 0.05), (0.52, 0.18), (0.52, 0.18), (0.3, 0.07), (0.0001, 0.02)], 0xd8dad4, 16)
        k.tube('metal', [(0, 0.02, 0), (0, 0.4, 0)], 0.012, 0x8a9094, 4)
    k.tube('worn', [(0.75, 0, 0), (0.75, 1.2, 0.1)], 0.03, 0x8a9094, 6)
    for x, h in ((-0.5, 1.3), (-0.1, 1.0)):
        k.cyl('worn', x, 0, 0.5, h, 0.12, 0x9a9e9c, 10)
        k.lathe('worn', [(0.2, h + 0.08), (0.0001, h + 0.26)], 0x7a7e7c, 10, None, x, 0.5)
        k.lathe('worn', [(0.0001, h + 0.07), (0.2, h + 0.08)], 0x7a7e7c, 10, None, x, 0.5)
    return k


def lt_billboard():
    """A picture on a roof with lamps along its foot: 9 wide, 4.4 high on a frame, seen from +z. A can of milk, a moon, somebody awake."""
    k = Kit(958)
    k.whole = 0.7
    for x in (-3.8, -1.3, 1.3, 3.8):
        k.beam('worn', (x, 0, -0.1), (x, 5.2, -0.1), 0.12, 0.12, IRON)
        k.beam('worn', (x, 0, -1.7), (x, 4.2, -0.15), 0.09, 0.09, IRON)
    k.box('worn', -4.6, 0.9, -0.05, 4.6, 5.5, 0.08, 0x2a3236, 0.02)
    k.box('lamp', -4.45, 1.05, 0.08, 4.45, 5.35, 0.09, dim(0x2a3a9a, 0.2))
    # Night over a town, drawn with flat shapes.
    for i in range(22):
        x, w, h = -4.45 + i * 0.405, 0.4, 0.5 + 0.55 * k.rnd.random()
        k.box('lamp', x, 1.05, 0.09, x + w, 1.05 + h, 0.094, dim(0x18123a, 0.3))
        for j in range(3):
            if k.rnd.random() < 0.6:
                k.box('lamp', x + 0.08 + 0.1 * j, 1.05 + h * 0.6, 0.094, x + 0.14 + 0.1 * j, 1.14 + h * 0.6, 0.098, dim(WARM, 0.35))
    k.mesh('lamp', [(p[0], p[1], 0.095) for p in ring(-2.6, 3.9, 0.95)], [tuple(range(20))], dim(0xfff0c0, 0.42))
    k.mesh('lamp', [(p[0], p[1], 0.1) for p in ring(-2.2, 4.1, 0.86)], [tuple(range(20))], dim(0x2a3a9a, 0.2))
    k.box('lamp', 2.5, 1.7, 0.095, 3.9, 4.6, 0.12, dim(0xf4f4ff, 0.34))
    k.box('lamp', 2.5, 2.4, 0.12, 3.9, 3.7, 0.124, dim(MAGENTA, 0.36))
    k.box('lamp', 2.6, 4.6, 0.095, 3.8, 4.75, 0.12, dim(0x9ad0ff, 0.3))
    words(k, 'MOON', 0.3, 3.2, 3.28, 0.125, 0, 0xffffff, 'lamp', 'round', steps=1)
    words(k, 'MILK', 0.3, 3.2, 2.76, 0.125, 0, 0xffffff, 'lamp', 'round', steps=1)
    words(k, 'Sleep is for', 0.5, 0.45, 3.95, 0.1, 0, dim(0xfff0d0, 0.6), 'lamp', 'script', steps=2)
    words(k, 'tomorrow', 0.62, 0.45, 2.95, 0.1, 0, dim(0xff8ad0, 0.7), 'lamp', 'script', steps=2)
    for x in (-3.4, -1.1, 1.1, 3.4):
        k.tube('worn', [(x, 0.95, 0.05), (x, 0.8, 0.5), (x, 0.85, 0.75)], 0.025, IRON, 5)
        k.box('lamp', x - 0.16, 0.86, 0.7, x + 0.16, 0.92, 0.84, COLD)
    return k


# ---- Neon ----
def lt_neon_comet():
    """LUCKY COMET over the arcade's doors: 8 wide, 2.6 high, its middle at 0, the wall at z 0."""
    k = Kit(959)
    k.whole = 0.9
    k.lattice('worn', (-3.9, -1.0, 0.2), (3.9, -1.0, 0.2), 0.14, 0.14, 16, 0.016, IRON)
    k.lattice('worn', (-3.9, 0.75, 0.2), (3.9, 0.75, 0.2), 0.14, 0.14, 16, 0.016, IRON)
    neon(k, 'LUCKY', 0.8, -2.1, 0.12, 0.34, 0, MAGENTA, 0.034)
    neon(k, 'COMET', 0.8, -1.2, -0.9, 0.34, 0, TEAL, 0.034)
    # The comet itself: a star with five long tails that sweep over the letters.
    cx, cy = 2.75, 0.2
    star = [(cx + math.cos(a) * r, cy + math.sin(a) * r, 0.36) for a, r in ((math.pi / 2 + i * math.pi / 5, 0.72 if i % 2 == 0 else 0.31) for i in range(10))]
    k.mesh('lamp', star, [(0, 1, 9), (2, 3, 1), (4, 5, 3), (6, 7, 5), (8, 9, 7), (1, 3, 5, 7, 9)], dim(0xffd040, 0.7))
    tube(k, [(cx + (x - cx) * 1.2, cy + (y - cy) * 1.2, 0.37) for x, y, _ in star], GOLD, 0.026, True)
    for i, c in enumerate((GOLD, 0xff8a3a, MAGENTA, 0x9a5aff, TEAL)):
        tube(k, [(cx - 0.25 - 0.1 * i - t * (6.1 - i * 0.55), cy + 0.72 - i * 0.1 + math.sin(min(1, t * 1.25) * math.pi * 0.62) * (0.62 - i * 0.075), 0.34) for t in (j / 14 for j in range(15))], c, 0.026)
    return k


def lt_neon_bubble():
    """BUBBLE & SPIN over the laundrette: 5.4 wide, 1.7 high, its middle at 0, the wall at z 0."""
    k = Kit(960)
    k.whole = 0.9
    k.box('worn', -2.7, -0.62, 0.02, 2.7, 0.62, 0.16, 0x12444c, 0.02)
    framed(k, 'worn', -2.7, -0.62, 2.7, 0.62, 0.02, 0.04, 0.2, 0xd8dedc)
    words(k, 'Bubble & Spin', 0.56, 0.42, 0.14, 0.17, 0, 0x8af0ff, 'lamp', 'script', 0.03, steps=2)
    neon(k, 'COIN WASH   OPEN ALL NIGHT', 0.15, 0.42, -0.42, 0.18, 0, 0xffffff, 0.011, n=4)
    for x, y, r, c in ((-2.15, -0.1, 0.36, TEAL), (-1.98, 0.36, 0.16, 0x8af0ff), (-2.5, 0.42, 0.15, 0xffffff), (-2.2, 0.72, 0.22, 0x8af0ff), (-1.86, 0.88, 0.12, TEAL), (2.5, 0.66, 0.16, 0x8af0ff), (2.34, 0.92, 0.1, 0xffffff)):
        tube(k, ring(x, y, r, 0.21, 16), c, 0.018, True)
        tube(k, ring(x, y, r * 0.62, 0.21, 5, 1.9, 2.7), 0xffffff, 0.012)
    return k


def lt_neon_noodles():
    """LONG NIGHT NOODLES: a bowl with steam and three words, 5.4 wide, 1.9 high, its middle at 0, the wall at z 0."""
    k = Kit(961)
    k.whole = 0.9
    k.box('timber', -2.7, -0.62, 0.02, 2.7, 0.62, 0.14, 0x4a1a14, 0.02)
    framed(k, 'timber', -2.7, -0.62, 2.7, 0.62, 0.02, 0.05, 0.18, 0xb8783a)
    words(k, 'LONG NIGHT', 0.26, 0.72, 0.32, 0.15, 0, 0xffc860, 'lamp', 'block', 0.02, 0.03, steps=1)
    words(k, 'NOODLES', 0.46, 0.72, -0.22, 0.15, 0, 0xff5030, 'lamp', 'block', 0.02, 0.03, steps=1)
    c = (-1.86, -0.08)
    tube(k, [(c[0] + math.cos(a) * 0.55, c[1] + math.sin(a) * 0.42, 0.2) for a in (math.pi + i / 12 * math.pi for i in range(13))], 0xff5030, 0.022, True)
    tube(k, [(c[0] - 0.3, c[1] - 0.44, 0.2), (c[0] + 0.3, c[1] - 0.44, 0.2)], 0xff5030, 0.022)
    for i in range(3):
        tube(k, [(c[0] - 0.28 + i * 0.28 + 0.07 * math.sin(t * 6 + i), c[1] + 0.12 + t * 0.85, 0.2) for t in (j / 9 for j in range(10))], 0xfff0e0, 0.016)
    for s in (0, 0.1):
        tube(k, [(c[0] + 0.1 + s, c[1] + 0.05, 0.24), (c[0] + 0.75 + s * 0.6, c[1] + 0.72, 0.24)], 0xffc860, 0.016)
    return k


def lt_neon_park():
    """The parking deck's sign, 3.2 wide and 3.4 high: a P in a ring, PARK, an arrow that points to +x. Its foot at 0, read from +z and from -z."""
    k = Kit(962)
    k.whole = 0.85
    for x in (-0.9, 0.9):
        k.beam('worn', (x, 0, 0), (x, 3.0, 0), 0.1, 0.1, IRON)
    k.box('worn', -1.6, 0.5, -0.1, 1.6, 1.3, 0.1, 0x14305a, 0.02)
    for s in (-1, 1):
        yaw = 0 if s > 0 else math.pi
        k.mesh('worn', [(p[0], p[1], s * 0.1) for p in ring(0, 2.35, 0.98, 0, 28)], [tuple(range(28))[::s]], 0x14305a)
        tube(k, ring(0, 2.35, 0.94, s * 0.13, 28), BLUE, 0.03, True)
        tube(k, ring(0, 2.35, 0.82, s * 0.13, 28), COLD, 0.016, True)
        words(k, 'P', 1.05, 0, 2.35, s * 0.1, yaw, 0xffffff, 'lamp', 'block', 0.03, 0.03, steps=2)
        words(k, 'PARK', 0.42, -0.42, 0.9, s * 0.1, yaw, 0xffffff, 'lamp', 'block', 0.02, 0.02, steps=1)
        tube(k, [(0.55, 0.9, s * 0.13), (1.4, 0.9, s * 0.13)], GOLD, 0.03)
        tube(k, [(1.12, 1.14, s * 0.13), (1.4, 0.9, s * 0.13), (1.12, 0.66, s * 0.13)], GOLD, 0.03)
    for i in range(28):
        a, b = ring(0, 2.35, 0.98, 0, 28)[i], ring(0, 2.35, 0.98, 0, 28)[(i + 1) % 28]
        k.mesh('worn', [(a[0], a[1], -0.1), (b[0], b[1], -0.1), (b[0], b[1], 0.1), (a[0], a[1], 0.1)], [(0, 1, 2, 3)], 0x14305a)
    return k


def upright(seed, text, col, edge, w=0.95, font='block'):
    """A sign that stands out from a wall and is read from both sides: letters under each other on a dark box, a tube around it. The wall at z 0, its middle at 0."""
    k = Kit(seed)
    k.whole = 0.86
    high = 0.6
    h = len(text) * high * 1.12 / 2 + 0.2
    z = 0.35 + w / 2
    k.box('worn', -0.12, -h, z - w / 2, 0.12, h, z + w / 2, 0x1a1f28, 0.02)
    for y in (-h * 0.7, h * 0.7):
        k.box('worn', -0.04, y - 0.04, 0, 0.04, y + 0.04, z - w / 2, IRON)
    for s in (-1, 1):
        q = [(s * 0.14, a, b) for a, b in ((-h + 0.07, z - w / 2 + 0.07), (-h + 0.07, z + w / 2 - 0.07), (h - 0.07, z + w / 2 - 0.07), (h - 0.07, z - w / 2 + 0.07))]
        tube(k, q, edge, 0.018, True, 4)
        words(k, text, high, s * 0.121, 0, z, s * math.pi / 2, col, 'lamp', font, 0.006, steps=1, down=True)
    return k


def lt_up_hotel():
    """HOTEL"""
    return upright(963, 'HOTEL', 0xff5a4a, TEAL)


def lt_up_songs():
    """SONGS"""
    return upright(964, 'SONGS', MAGENTA, GOLD)


def lt_up_baths():
    """BATHS"""
    return upright(965, 'BATHS', 0x5ad8ff, 0xffffff)


def lt_up_tea():
    """TEA"""
    return upright(966, 'TEA', GREEN, WARM)


def lt_up_radio():
    """RADIO"""
    return upright(967, 'RADIO', GOLD, MAGENTA)


def lt_flat_open():
    """OPEN in a ring, one metre wide, its middle at 0, on glass or a wall at z 0."""
    k = Kit(968)
    neon(k, 'OPEN', 0.22, 0, 0, 0.03, 0, RED, 0.014)
    tube(k, ring(0, 0, 0.28, 0.035, 20, rx=0.52), TEAL, 0.014, True)
    return k


def lt_flat_arrow():
    """An arrow of bulbs, 1.6 wide, that points to +x and dips there. The wall at z 0."""
    k = Kit(969)
    k.whole = 0.85
    pts = [(-0.8 + 1.3 * t, 0.36 * math.sin(t * math.pi) + 0.1) for t in (i / 10 for i in range(11))]
    for a, b in zip(pts, pts[1:]):
        k.mesh('worn', [(a[0], a[1] - 0.12, 0.08), (b[0], b[1] - 0.12, 0.08), (b[0], b[1] + 0.12, 0.08), (a[0], a[1] + 0.12, 0.08)], [(0, 1, 2, 3)], 0xb02420)
    k.mesh('worn', [(0.32, -0.02, 0.08), (0.62, -0.42, 0.08), (0.86, 0.1, 0.08), (0.5, 0.3, 0.08)], [(0, 1, 2, 3)], 0xb02420)
    for i, (x, y) in enumerate(pts):
        ball(k, 'lamp', x, y, 0.1, 0.035, GOLD if i % 2 else WARM, 6, 3)
    for x, y in ((0.46, 0.0), (0.6, -0.28), (0.74, 0.06), (0.58, 0.18)):
        ball(k, 'lamp', x, y, 0.1, 0.035, WARM, 6, 3)
    return k


# ---- Houses that stand in the street ----
def lt_hall():
    """The ticket hall under the railway: 2.6 by 8.8, 4 high, seen from -x and +x. Its glass shaft goes up to the platform."""
    k = Kit(970)
    k.light = True
    k.whole = 0.88
    k.box('slabwall', -1.3, 0, -4.4, 1.3, 0.3, 4.4, 0x8f948f, 0.02)
    k.box('tiles', -1.24, 0.3, -4.34, 1.24, 3.5, 4.34, 0xe8e6da)
    k.box('worn', -1.3, 3.5, -4.4, 1.3, 4.0, 4.4, 0x1d4a50, 0.03)
    k.box('worn', -1.42, 3.92, -4.52, 1.42, 4.0, 4.52, 0x1d4a50, 0.01)
    for s in (-1, 1):
        yaw = s * math.pi / 2
        for z in (-4.32, -2.2, 2.2, 4.32):
            k.box('tiles', s * 1.24, 0.3, z - 0.08 if abs(z) < 4 else z - 0.02, s * 1.3, 3.5, z + 0.08 if abs(z) < 4 else z + 0.02, 0x2a8a88)
        k.box('tiles', s * 1.24, 1.5, -4.34, s * 1.262, 1.62, 4.34, 0x2a8a88)
        k.box('lamp', s * 1.301, 3.56, -4.3, s * 1.312, 3.9, 4.3, dim(0xf4f8ec, 0.3))
        with k.at(0, 0, 0, yaw):
            words(k, 'MARROW STREET', 0.24, 0, 3.73, 1.313, 0, 0x0e2a30, 'plain', 'block', steps=2)
            for x in (-3.7, 3.7):
                k.mesh('lamp', [(p[0], p[1], 1.313) for p in ring(x, 3.73, 0.13, 0, 14)], [tuple(range(14))], dim(MAGENTA, 0.6))
            # Three machines for tickets, a window with a clerk's lamp, a plan of the line.
            for i in range(3):
                x = -1.5 + i * 0.95
                k.box('worn', x - 0.36, 0.4, 1.24, x + 0.36, 2.3, 1.3, (0x2a6a9a, 0x2a6a9a, 0xb0452a)[i], 0.01)
                k.box('lamp', x - 0.26, 1.5, 1.3, x + 0.26, 1.95, 1.303, dim((TEAL, TEAL, GOLD)[i], 0.4))
                k.box('plate', x - 0.2, 0.7, 1.3, x + 0.2, 0.92, 1.302, BLACK)
                k.box('lamp', x + 0.1, 1.2, 1.3, x + 0.24, 1.36, 1.303, dim(GREEN, 0.5))
                words(k, 'TICKETS', 0.08, x, 2.13, 1.302, 0, WHITE, 'plain', 'block', steps=1)
            framed(k, 'worn', 1.25, 1.1, 2.05, 2.3, 1.24, 0.05, 0.05, 0x1d4a50)
            k.box('lamp', 1.25, 1.1, 1.242, 2.05, 2.3, 1.25, dim(0xffd8a0, 0.34))
            k.box('plain', 1.5, 1.1, 1.25, 1.8, 1.5, 1.252, 0x201812)
            k.mesh('plain', [(p[0], p[1], 1.253) for p in ring(1.65, 1.62, 0.13, 0, 10)], [tuple(range(10))], 0x201812)
            framed(k, 'worn', -4.0, 0.95, -2.5, 2.55, 1.24, 0.04, 0.04, 0x1d4a50)
            k.box('lamp', -4.0, 0.95, 1.242, -2.5, 2.55, 1.25, dim(0xf4f4ea, 0.3))
            for i, c in enumerate((MAGENTA, 0x1a9c94, GOLD)):
                p = [(-3.9, 1.3 + i * 0.4), (-3.5, 1.3 + i * 0.4), (-3.2, 1.9 - i * 0.2), (-2.6, 1.9 - i * 0.2)]
                for a, b in zip(p, p[1:]):
                    k.mesh('plain', [(a[0], a[1] - 0.025, 1.254), (b[0], b[1] - 0.025, 1.254), (b[0], b[1] + 0.025, 1.254), (a[0], a[1] + 0.025, 1.254)], [(0, 1, 2, 3)], dim(c, 0.9))
                    k.mesh('plain', [(q[0], q[1], 1.256) for q in ring(b[0], b[1], 0.05, 0, 8)], [tuple(range(8))], 0xffffff)
            # The way up is shut behind bars.
            k.box('lamp', 2.45, 0.3, 1.242, 4.05, 2.7, 1.246, dim(0xffe0b0, 0.13))
            for i in range(9):
                k.box('worn', 2.45 + i * 0.2 - 0.015, 0.3, 1.25, 2.45 + i * 0.2 + 0.015, 2.7, 1.28, 0x26343a)
            for y in (0.5, 1.5, 2.5):
                k.box('worn', 2.45, y, 1.25, 4.05, y + 0.05, 1.285, 0x26343a)
            framed(k, 'worn', 2.45, 0.3, 4.05, 2.7, 1.24, 0.06, 0.06, 0x1d4a50)
            words(k, 'TRAINS', 0.2, 3.25, 3.0, 1.262, 0, 0x1d4a50, 'plain', 'block', steps=1)
    # The shaft: frames and panes, light inside.
    k.box('lamp', -0.7, 4.0, 0.2, 0.7, 7.6, 1.8, dim(0xffe6c0, 0.12), skip='tb')
    for x in (-0.75, 0.75):
        for z in (0.15, 1.0, 1.85):
            k.box('worn', x - 0.05, 4.0, z - 0.05, x + 0.05, 7.6, z + 0.05, 0x1d4a50)
    for y in (4.0, 5.2, 6.4, 7.5):
        k.box('worn', -0.8, y, 0.1, 0.8, y + 0.1, 1.9, 0x1d4a50)
    k.grime(0.5, 0.6)
    return k


def lt_garage():
    """Two lock-ups back to back: 2.2 by 6, 3 high, their doors at -x and +x."""
    k = Kit(971)
    k.light = True
    k.whole = 0.75
    k.box('brick', -1.08, 0, -2.98, 1.08, 2.8, 2.98, 0xc8c0b8)
    k.box('concrete', -1.1, 2.72, -3.0, 1.1, 3.0, 3.0, 0xa0a29c, 0.02)
    for s in (-1, 1):
        with k.at(0, 0, 0, s * math.pi / 2):
            for i, c in enumerate((0x2a7a80, 0xb0407a)):
                x = -1.45 + i * 2.9
                k.box('shutter', x - 1.15, 0.05, 1.085, x + 1.15, 2.3, 1.1, c)
                framed(k, 'worn', x - 1.15, 0.0, x + 1.15, 2.3, 1.06, 0.06, 0.05, 0x394246)
                words(k, '%d' % (7 + i + (s > 0) * 2), 0.26, x - 0.9, 2.52, 1.082, 0, WHITE, 'plain', 'block', steps=1)
            k.box('worn', -0.12, 2.3, 1.08, 0.12, 2.5, 1.2, DARK, 0.01)
            k.box('lamp', -0.09, 2.27, 1.1, 0.09, 2.3, 1.19, 0xffe0b0)
    return k


# ---- The city behind it all ----
DAY = [False]
STONE = (0xc8b8a0, 0xa8a49c, 0xb08a70, 0x98a4a8, 0xd0c4b0, 0x9a7868, 0x8a98a0)


def block(k, rnd, x, z, w, d, h, wall, share=0.4, floor=3.1, bay=2.6):
    """A house of many floors. Lit windows only on the sides that look at the middle of the map. By day it is stone with a band of glass on every floor."""
    if DAY[0]:
        wall = STONE[int(abs(x * 7 + z * 13)) % 7]
    k.box('plain', x - w / 2, -3, z - d / 2, x + w / 2, h, z + d / 2, wall, skip='b')
    k.box('plain', x - w / 2 - 0.3, h, z - d / 2 - 0.3, x + w / 2 + 0.3, h + 0.7, z + d / 2 + 0.3, dim(wall, 0.8), skip='b')
    warm = (0xffc070, 0xffb050, 0xffe0b0, 0xd8f0ff, 0xffa060, 0x9ae0ff)
    sides = [('x', -1 if x > 0 else 1, d, z), ('z', -1 if z > 0 else 1, w, x)]
    for ax, s, wide, mid in sides:
        n, m = max(1, int(wide / bay)), int((h - 2) / floor)
        step = wide / n
        for j in range(m):
            y = 1.2 + j * floor
            i = 0
            while i < n:
                if rnd.random() > share:
                    i += 1
                    continue
                run = 1 if rnd.random() < 0.75 else min(n - i, rnd.randint(2, 4))
                a, b = mid - wide / 2 + (i + 0.18) * step, mid - wide / 2 + (i + run - 0.18) * step
                c = dim(rnd.choice(warm), rnd.uniform(0.06, 0.3))
                if ax == 'x':
                    u = x + s * (w / 2 + 0.05)
                    q = [(u, y, a), (u, y, b), (u, y + 1.7, b), (u, y + 1.7, a)]
                    f = (0, 1, 2, 3) if s < 0 else (3, 2, 1, 0)
                else:
                    u = z + s * (d / 2 + 0.05)
                    q = [(a, y, u), (b, y, u), (b, y + 1.7, u), (a, y + 1.7, u)]
                    f = (0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)
                # The same dice by day, so that the same houses stand there.
                if not DAY[0]:
                    k.mesh('lamp', q, [f], c)
                i += run
        if DAY[0]:
            glass = (0x3a5060, 0x4a6474, 0x5a6a70)[int(abs(x + z)) % 3]
            for j in range(m):
                y, a, b = 1.2 + j * floor, mid - wide / 2 + 0.8, mid + wide / 2 - 0.8
                if ax == 'x':
                    u = x + s * (w / 2 + 0.05)
                    k.mesh('plain', [(u, y, a), (u, y, b), (u, y + 1.7, b), (u, y + 1.7, a)], [(0, 1, 2, 3) if s < 0 else (3, 2, 1, 0)], glass)
                else:
                    u = z + s * (d / 2 + 0.05)
                    k.mesh('plain', [(a, y, u), (b, y, u), (b, y + 1.7, u), (a, y + 1.7, u)], [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)], glass)
            for i in range(1, n // 2):
                a = mid - wide / 2 + i * wide / (n // 2)
                if ax == 'x':
                    k.box('plain', min(x + s * w / 2, x + s * (w / 2 + 0.3)), 0, a - 0.35, max(x + s * w / 2, x + s * (w / 2 + 0.3)), h, a + 0.35, wall, skip='b')
                else:
                    k.box('plain', a - 0.35, 0, min(z + s * d / 2, z + s * (d / 2 + 0.3)), a + 0.35, h, max(z + s * d / 2, z + s * (d / 2 + 0.3)), wall, skip='b')


def lt_city():
    """Everything between the walls of the map and the skyline: streets of houses 15 to 45 metres high, 45 to 130 metres out."""
    k = Kit(972)
    rnd = random.Random(7)
    walls = (0x2a2f3c, 0x342e38, 0x26303a, 0x3a3436, 0x2c2a3a)
    neon = (MAGENTA, TEAL, GOLD, 0xff5030, BLUE, GREEN)
    for r, many, lo, hi, sh in ((58, 24, 14, 26, 0.36), (90, 26, 20, 40, 0.32), (128, 28, 26, 60, 0.28)):
        for i in range(many):
            a = (i + rnd.uniform(-0.25, 0.25)) / many * math.tau
            x, z = math.cos(a) * r * 1.12, math.sin(a) * r
            # The railway leaves east and west.
            if abs(z) < 13:
                continue
            w, d, h = rnd.uniform(10, 17), rnd.uniform(10, 16), rnd.uniform(lo, hi)
            block(k, rnd, x, z, w, d, h, rnd.choice(walls), sh)
            if rnd.random() < 0.42:
                # A sign down the corner that faces the map.
                c = rnd.choice(neon)
                u, v = x - math.copysign(w / 2 + 0.4, x), z - math.copysign(d / 2 + 0.4, z)
                y = h * rnd.uniform(0.4, 0.6)
                g = rnd.uniform(4, 9)
                k.box('plain', u - 0.5, y, v - 0.5, u + 0.5, y + g, v + 0.5, 0x12141a)
                for t in range(int(g / 1.3)):
                    k.box('lamp', u - 0.56, y + 0.35 + t * 1.3, v - 0.56, u + 0.56, y + 1.2 + t * 1.3, v + 0.56, dim(c, 0.55))
            elif rnd.random() < 0.3:
                k.box('plain', x - 1, h, z - 1, x + 1, h + 3, z + 1, 0x1c1e26)
                k.box('lamp', x - 0.2, h + 3, z - 0.2, x + 0.2, h + 3.5, z + 0.2, RED)
    return k


def lt_skyline():
    """The tall ones, 180 to 330 metres out: rows of light, edges of neon, red lamps on top."""
    k = Kit(973)
    rnd = random.Random(23)
    for i in range(46):
        a = (i + rnd.uniform(-0.3, 0.3)) / 46 * math.tau
        r = rnd.uniform(190, 320)
        x, z = math.cos(a) * r, math.sin(a) * r
        # Room for the tower in the north-east.
        if -1.25 < math.atan2(z, x) < -0.75:
            r *= 1.25
            x, z = math.cos(a) * r, math.sin(a) * r
        h = rnd.uniform(60, 130) * (0.75 if r < 230 else 1.05)
        w, d = rnd.uniform(18, 32), rnd.uniform(18, 32)
        block(k, rnd, x, z, w, d, h, rnd.choice((0x232a3a, 0x2a2838, 0x1f2c38)), 0.3, floor=5.2, bay=5.0)
        if i % 4 == 0:
            c = (TEAL, MAGENTA, 0x8a6aff, WARM)[i // 4 % 4]
            u, v = x - math.copysign(w / 2 + 0.3, x), z - math.copysign(d / 2 + 0.3, z)
            k.box('lamp', u - 0.5, h * 0.15, v - 0.5, u + 0.5, h, v + 0.5, dim(c, 0.6))
        if i % 3 == 0:
            k.box('plain', x - 0.6, h, z - 0.6, x + 0.6, h + 16, z + 0.6, 0x20242c)
            k.box('lamp', x - 0.9, h + 16, z - 0.9, x + 0.9, h + 17.8, z + 0.9, RED)
    return k


def by_day(make):
    """The same houses in the morning: stone, dark glass, signs that still burn a little."""
    DAY[0] = True
    k = make()
    DAY[0] = False
    return k


def lt_city_day():
    return by_day(lt_city)


def lt_skyline_day():
    return by_day(lt_skyline)


def lt_tower():
    """The city's tower, 165 high on three legs: a lens of glass at two thirds with a bar in it, rings of light, a red lamp on its needle. Its foot at 0."""
    k = Kit(974)
    legs = 3
    for i in range(legs):
        a = i / legs * math.tau + 0.4
        path = [(math.cos(a) * r, y, math.sin(a) * r) for y, r in ((0, 26), (18, 16), (40, 9.5), (70, 5.6), (104, 3.6))]
        for p, q in zip(path, path[1:]):
            k.beam('plain', p, q, 2.6, 2.6, 0x5a6270)
        for p, q in zip(path, path[1:]):
            k.beam('lamp', (p[0] * 1.06, p[1], p[2] * 1.06), (q[0] * 1.06, q[1], q[2] * 1.06), 0.5, 0.5, dim(TEAL, 0.9))
    k.cyl('plain', 0, 30, 0, 108, 3.0, 0x4a5264, 18, 2.4)
    for y in range(34, 104, 7):
        k.lathe('lamp', [(3.4, y), (3.4, y + 0.8)], dim(MAGENTA if y % 2 else 0xb060ff, 0.7), 18)
    # The lens.
    k.lathe('plain', [(3, 104), (11, 109), (14.5, 112)], 0x5a6270, 32)
    k.lathe('lamp', [(14.6, 112), (14.9, 113)], TEAL, 32)
    k.lathe('lamp', [(14.6, 113), (14.2, 117)], dim(0xffd8a0, 0.42), 32)
    for i in range(32):
        a = i / 32 * math.tau
        k.beam('plain', (math.cos(a) * 14.75, 113, math.sin(a) * 14.75), (math.cos(a) * 14.35, 117, math.sin(a) * 14.35), 0.4, 0.4, 0x3a4252, caps=False)
    k.lathe('lamp', [(14.3, 117), (14.0, 118)], MAGENTA, 32)
    k.lathe('plain', [(14.2, 118), (9, 121.5), (3.6, 123)], 0x5a6270, 32)
    k.lathe('lamp', [(7.4, 122.6), (7.2, 123.6)], dim(TEAL, 0.8), 24)
    k.cyl('plain', 0, 122, 0, 132, 2.6, 0x4a5264, 14, 1.8)
    for y in (125, 128, 131):
        k.lathe('lamp', [(2.9, y), (2.9, y + 0.7)], dim(0xffffff, 0.6), 14)
    k.cyl('plain', 0, 132, 0, 164, 1.0, 0xb8b0b0, 10, 0.25)
    for y in (138, 146, 154):
        k.lathe('lamp', [(1.2, y), (1.2, y + 1.4)], dim(RED, 0.8), 10)
    ball(k, 'lamp', 0, 165, 0, 0.9, RED, 8, 5)
    return k


if __name__ == '__main__':
    main({f.__name__: f for f in (lt_win_home, lt_win_blind, lt_win_dark, lt_win_party, lt_balcony, lt_tank, lt_aerials, lt_billboard, lt_neon_comet, lt_neon_bubble, lt_neon_noodles, lt_neon_park, lt_up_hotel, lt_up_songs, lt_up_baths, lt_up_tea, lt_up_radio, lt_flat_open, lt_flat_arrow, lt_hall, lt_garage, lt_city, lt_skyline, lt_city_day, lt_skyline_day, lt_tower)})
