"""Halden's hotel, its big snowy gable and what is inside; the roofs over both platforms; the goods shed, the cable car's house and the clock tower.

Everything is written where it stands on the map, the hotel's side in the station's numbers. blender -b --factory-startup -P tools/kit/halden_hotel.py -- [name ...]
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from halden_station import ABOVE, BRASS, CAFE, DARK, DOORS, GLOW, GREEN, IRON, PALE, SIGHTS, STONE, TINT, Z0, Z1, cornice, dial, jambs, lintel, quoins  # noqa: E402
from kit import Kit, main  # noqa: E402
from snow import icicles, quilt  # noqa: E402

LARCH, DEEP, SHUT, CREAM, RED = 0xc79a72, 0x7a4c2c, 0x2f5d4a, 0xefe6d0, 0x9a2f26


def frame(k, hole, z, col=DEEP, mat='timber', wide=0.16, out=0.09):
    """Beams around an opening in a wall whose face is at z."""
    x0, x1, y0, y1 = hole
    for a in (x0 - wide, x1):
        k.box(mat, a, y0 - (wide if y0 > 1.3 else 0), z, a + wide, y1 + wide, z + out, col, 0.012)
    k.box(mat, x0 - wide - 0.08, y1, z, x1 + wide + 0.08, y1 + wide + 0.02, z + out + 0.04, col, 0.012)
    if y0 > 1.3:
        k.box(mat, x0 - wide - 0.08, y0 - wide, z, x1 + wide + 0.08, y0 - 0.0, z + out + 0.06, col, 0.012)


def shutters(k, hole, z, col=SHUT):
    """A pair of open shutters, with a painted cross of light wood."""
    x0, x1, y0, y1 = hole
    w = (x1 - x0) * 0.42
    for a in (x0 - 0.18 - w, x1 + 0.18):
        k.box('timber', a, y0 - 0.05, z + 0.02, a + w, y1 + 0.05, z + 0.075, col, 0.008)
        for y in (y0 + 0.12, y1 - 0.2):
            k.box('timber', a + 0.03, y, z + 0.075, a + w - 0.03, y + 0.09, z + 0.1, CREAM)
        k.beam('timber', (a + 0.07, y0 + 0.2, z + 0.085), (a + w - 0.07, y1 - 0.2, z + 0.085), 0.07, 0.02, CREAM, caps=False)


def carved(k, x0, x1, y0, y1, z, col=DEEP):
    """A balustrade of boards with a cut waist, between two rails, that faces +z."""
    k.box('timber', x0, y1 - 0.09, z - 0.05, x1, y1, z + 0.09, col, 0.015)
    k.box('timber', x0, y0, z - 0.03, x1, y0 + 0.09, z + 0.07, col, 0.015)
    n = max(1, round((x1 - x0) / 0.24))
    for i in range(n):
        a, w = x0 + (x1 - x0) * (i + 0.5) / n, (x1 - x0) / n * 0.47
        h = y1 - y0 - 0.18
        prof = [(1, 0), (1, 0.14), (0.45, 0.26), (0.9, 0.42), (0.9, 0.58), (0.45, 0.74), (1, 0.86), (1, 1)]
        right = [(a + w * p, y0 + 0.09 + h * t) for p, t in prof]
        left = [(a - w * p, y0 + 0.09 + h * t) for p, t in prof]
        for j in range(len(prof) - 1):
            q = [(*left[j], z + 0.035), (*right[j], z + 0.035), (*right[j + 1], z + 0.035), (*left[j + 1], z + 0.035)]
            k.mesh('timber', q + [(x, y, z) for x, y, _ in q], [(0, 1, 2, 3), (5, 4, 7, 6)], LARCH)


def gable(x):
    """The hotel's roof over x: its ridge runs toward the train."""
    return 13.7 - abs(x) * 0.56


def hotel():
    """The front of the hotel: stone and lime below, larch above, shutters, a carved balcony, its name, and the gable over it all."""
    k = Kit(61)
    k.light, k.whole = True, 0.8
    z = Z1
    for a, b in ((-8, -2.1), (1.3, 4.1), (6.7, 10.8), (13.3, 14)):
        k.box('granite', a, 1, z, b, 1.75, z + 0.1, 0xffffff, 0.04)
    for h in DOORS + SIGHTS + CAFE:
        frame(k, h, z, out=0.12 if h[2] < 1.5 else 0.09)
    for h in SIGHTS:
        shutters(k, h, z)
    for h in ABOVE:
        frame(k, h, z + 0.0)
    # Beams between the floors, their ends carved, and the balcony that hangs before the boards.
    k.box('timber', -8.1, 4.62, z, 8.1, 4.86, z + 0.16, DEEP, 0.02)
    k.box('timber', -8.1, 7.86, z, 8.1, 8.06, z + 0.14, DEEP, 0.02)
    carved(k, -7.9, 7.9, 4.86, 5.58, z + 0.42)
    k.box('planks', -7.9, 4.78, z, 7.9, 4.86, z + 0.5, 0xb08a66)
    for x in (-7.8, -4.1, -0.6, 3.2, 7.8):
        k.box('timber', x - 0.09, 4.86, z, x + 0.09, 8.7, z + 0.12, DEEP, 0.01)
        k.beam('timber', (x, 4.3, z + 0.04), (x, 4.75, z + 0.48), 0.13, 0.13, DEEP)
        k.box('timber', x - 0.07, 4.78, z + 0.36, x + 0.07, 5.66, z + 0.5, DEEP, 0.01)
    # Flower boxes under snow.
    for a, b in ((-6.7, -4.7), (0.3, 2.3)):
        quilt(k, a, b, z + 0.38, z + 0.56, lambda x, zz: 5.58, 0.12, int(a * 3 + 60), 0.4, 0.03)
    # The short sides have rooms too: some are awake.
    for side, yaw, rows, y0, y1 in ((8, math.pi / 2, (19, 15.6, 12.2), 7.2, 8.2), (-8, -math.pi / 2, (-19.2, -16.6), 5.6, 6.9)):
        with k.at(side, 0, 0, yaw):
            for i, m in enumerate(rows):
                h = (m - 0.55, m + 0.55, y0, y1)
                k.box('lamp', h[0], y0, 0, h[1], y1, 0.015, TINT if i != 1 else 0x141a20, skip='lrtbk')
                k.box('timber', m - 0.025, y0, 0.0, m + 0.025, y1, 0.04, CREAM)
                k.box('timber', h[0], (y0 + y1) / 2 - 0.025, 0, h[1], (y0 + y1) / 2 + 0.025, 0.04, CREAM)
                frame(k, h, 0)
                shutters(k, h, 0)
    # Round logs that cross at the corners.
    for x, s in ((-8, -1), (8, 1)):
        for i in range(14):
            y = 5.0 + i * 0.26
            with k.at(x + s * 0.05, y, z - 0.12, 0, math.pi / 2):
                k.lathe('logs', [(0.125, -0.2), (0.125, 0.4), (0.125, 0.4), (0, 0.41)], 0xb08060, 9)
    # Its name on a board.
    k.box('timber', -4.6, 8.14, z + 0.1, 3.4, 8.86, z + 0.2, 0x4a2e1c, 0.02)
    k.text('HOTEL  CORVIN', 0.42, -0.6, 8.5, z + 0.205, 0, 0xf0c878, 'metal', 1, wide=1.3)
    # The gable: boards, a row of windows with light in them, a small balcony.
    n = 16
    top = [(x, gable(x) - 0.3) for x in (-8.0 + 16.0 * i / n for i in range(n + 1))]
    for (a, ya), (b, yb) in zip(top, top[1:]):
        k.mesh('larch', [(a, 9.0, z), (b, 9.0, z), (b, yb, z), (a, ya, z)], [(0, 1, 2, 3)], 0xd0a27a)
    for x in (-2.6, 0, 2.6):
        k.box('lamp', x - 0.5, 9.75, z + 0.01, x + 0.5, 11.0, z + 0.02, TINT, skip='lrtbk')
        frame(k, (x - 0.5, x + 0.5, 9.75, 11.0), z)
        k.box('timber', x - 0.02, 9.75, z + 0.02, x + 0.02, 11.0, z + 0.05, CREAM)
        k.box('timber', x - 0.5, 10.4, z + 0.02, x + 0.5, 10.44, z + 0.05, CREAM)
        # A curtain at each side of the light.
        for s in (-1, 1):
            k.mesh('canvas', [(x + s * 0.5, 9.78, z + 0.024), (x + s * 0.27, 9.78, z + 0.024), (x + s * 0.2, 10.4, z + 0.024), (x + s * 0.1, 10.97, z + 0.024), (x + s * 0.5, 10.97, z + 0.024)], [(0, 1, 2, 3, 4) if s < 0 else (4, 3, 2, 1, 0)], 0xb04a3a)
    carved(k, -3.6, 3.6, 9.0, 9.62, z + 0.5)
    k.box('planks', -3.6, 8.94, z, 3.6, 9.02, z + 0.6, 0xb08a66)
    for x in (-3.5, 0, 3.5):
        k.beam('timber', (x, 8.5, z + 0.05), (x, 8.95, z + 0.55), 0.13, 0.13, DEEP)
    # Struts under the roof's overhang.
    for x in (-7.7, -5.2, 5.2, 7.7):
        y = gable(x) - 0.42
        k.beam('timber', (x, y - 1.5, z + 0.05), (x, y, z + 1.5), 0.16, 0.16, DEEP)
        k.beam('timber', (x, y, z - 0.2), (x, y, z + 1.75), 0.2, 0.2, DEEP)
    k.beam('timber', (0, gable(0) - 0.5, z - 0.2), (0, gable(0) - 0.5, z + 1.8), 0.24, 0.26, DEEP)
    k.grime(0.6, 0.75, 1.0)
    return k


def hotelroof():
    """The snowy roof of the hotel, with its carved barge boards, two chimneys, and the lower roof over the dining room."""
    k = Kit(62)
    k.whole = 0.8
    front, back, w = Z1 + 1.8, Z0 - 0.6, 9.5
    for s in (-1, 1):
        q = [(0, gable(0), front), (s * w, gable(w), front), (s * w, gable(w), back), (0, gable(0), back)]
        k.mesh('rooftile', q, [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)], 0x8a8078)
        k.mesh('planks', [(x, y - 0.26, z) for x, y, z in q], [(3, 2, 1, 0) if s > 0 else (0, 1, 2, 3)], 0xa88460)
        k.beam('timber', (0, gable(0) - 0.12, front), (s * w, gable(w) - 0.12, front), 0.1, 0.34, DEEP, up=(0, 1, 0))
        k.beam('timber', (s * w, gable(w) - 0.14, front), (s * w, gable(w) - 0.14, back), 0.1, 0.24, DEEP)
        icicles(k, (s * w, gable(w) - 0.2, back), (s * w, gable(w) - 0.2, front), 70, 0.3, 5 + s, r=0.022)
        for i in range(17):
            x, d = s * (0.4 + i * 0.55), 0.2
            k.mesh('timber', [(x - 0.2, gable(x - 0.2) - 0.28, front + 0.03), (x + 0.2, gable(x + 0.2) - 0.28, front + 0.03), (x, gable(x) - 0.28 - d, front + 0.03)], [(2, 1, 0)], CREAM)
    for s in (-1, 1):
        for i in range(26):
            x = s * (0.6 + 8.6 * k.rnd.random())
            icicles(k, (x, gable(x) - 0.3, front), (x + 0.1, gable(x + 0.1) - 0.3, front), 1, 0.16, i * 7 + s)
    quilt(k, -w, w, back, front, lambda x, z: gable(x) + 0.02 - 0.12 * max(0, 1 - abs(x) / 0.6), 0.55, 41, 0.9, 0.12)
    # The lower roof leans on the hotel's side.
    lean = lambda x: 6.7 - (x - 8) * 0.2
    k.mesh('rooftile', [(8, lean(8), Z0 - 0.3), (8, lean(8), Z1 + 0.5), (14.7, lean(14.7), Z1 + 0.5), (14.7, lean(14.7), Z0 - 0.3)], [(0, 1, 2, 3)], 0x8a8078)
    k.mesh('planks', [(8, lean(8) - 0.2, Z0 - 0.3), (8, lean(8) - 0.2, Z1 + 0.5), (14.7, lean(14.7) - 0.2, Z1 + 0.5), (14.7, lean(14.7) - 0.2, Z0 - 0.3)], [(3, 2, 1, 0)], 0xa88460)
    k.mesh('larch', [(8, 5.0, Z1), (14, 5.0, Z1), (14, lean(14) - 0.1, Z1), (8, lean(8) - 0.1, Z1)], [(0, 1, 2, 3)], 0xd0a27a)
    k.mesh('larch', [(14, 5.0, Z1), (14, 5.0, Z0), (14, lean(14) - 0.1, Z0), (14, lean(14) - 0.1, Z1)], [(0, 1, 2, 3)], 0xd0a27a)
    k.beam('timber', (8, lean(8) - 0.1, Z1 + 0.5), (14.7, lean(14.7) - 0.1, Z1 + 0.5), 0.08, 0.26, DEEP)
    k.beam('timber', (14.7, lean(14.7) - 0.1, Z1 + 0.5), (14.7, lean(14.7) - 0.1, Z0 - 0.3), 0.08, 0.26, DEEP)
    quilt(k, 8.05, 14.7, Z0 - 0.3, Z1 + 0.5, lambda x, z: lean(x) + 0.02, 0.45, 43, 0.9, 0.1)
    icicles(k, (14.72, lean(14.7) - 0.2, Z0), (14.72, lean(14.7) - 0.2, Z1 + 0.4), 50, 0.26, 8)
    for x, z, h in ((-4.6, -17.2, 14.2), (3.9, -13.4, 14.6)):
        k.box('granite', x - 0.55, gable(x) - 1, z - 0.45, x + 0.55, h, z + 0.45, 0xffffff, 0.03)
        k.box('granite', x - 0.68, h, z - 0.58, x + 0.68, h + 0.16, z + 0.58, 0xffffff, 0.03)
        for a in (-0.36, 0.36):
            k.box('granite', x + a - 0.1, h + 0.16, z - 0.4, x + a + 0.1, h + 0.55, z + 0.4, 0xffffff)
        k.box('granite', x - 0.6, h + 0.55, z - 0.5, x + 0.6, h + 0.64, z + 0.5, 0xffffff)
        quilt(k, x - 0.6, x + 0.6, z - 0.5, z + 0.5, lambda a, b: h + 0.64, 0.22, int(x) + 50, 0.4, 0.04)
    return k


def inn():
    """Inside the hotel: posts and beams of the gallery with its carved boards, a fireplace of round stones, beams under the ceiling, keys behind the desk."""
    k = Kit(63)
    k.light, k.whole = True, 0.8
    for x in (-1.2, 1.8, 5.2):
        k.box('timber', x - 0.18, 1, -14.5, x + 0.18, 4.3, -14.14, DEEP, 0.03)
        k.box('granite', x - 0.27, 1, -14.59, x + 0.27, 1.4, -14.05, 0xffffff, 0.03)
        for s in (-1, 1):
            k.beam('timber', (x + s * 0.1, 3.4, -14.32), (x + s * 0.95, 4.2, -14.32), 0.15, 0.15, DEEP)
        k.beam('timber', (x, 3.5, -14.2), (x, 4.2, -13.4), 0.14, 0.14, DEEP)
    k.box('timber', -7.6, 4.1, -14.62, 5.46, 4.62, -14.4, DEEP, 0.02)
    k.box('timber', 5.34, 4.1, -20.6, 5.52, 4.62, -14.4, DEEP, 0.02)
    carved(k, -7.6, 5.44, 4.66, 5.64, -14.46)
    with k.at(5.44, 0, 0, -math.pi / 2):
        carved(k, -18.9, -14.46, 4.66, 5.64, 0)
    for x in (-6.4, -4.9, -3.4, -1.9, -0.4, 1.1, 2.6, 4.1, 5.6, 7.0):
        k.box('timber', x - 0.09, 4.12, -14.4, x + 0.09, 4.3, -9.95, 0x8a5a36, skip='tfk')
    # Heavy beams under the ceiling, on posts along the walls.
    for x in (-7.2, -3.6, 0, 3.6, 7.2):
        k.box('timber', x - 0.15, 8.55, -20.6, x + 0.15, 8.95, -9.9, DEEP, 0.02)
        for z, s in ((-20.6, 1), (-9.9, -1)):
            k.beam('timber', (x, 7.5, z + s * 0.08), (x, 8.55, z + s * 1.1), 0.15, 0.15, DEEP)
    for z in (-18, -15.2, -12.4):
        k.box('timber', -7.6, 8.75, z - 0.12, 7.6, 9.0, z + 0.12, 0x8a5a36, 0.02)
    # Panelling along the walls.
    k.box('larch', -7.6, 1, -20.6, 7.6, 2.2, -20.57, 0xb8885e)
    k.box('timber', -7.6, 2.2, -20.6, 7.6, 2.28, -20.53, DEEP, 0.01)
    for i in range(17):
        x = -7.5 + 15 * i / 16
        k.box('timber', x - 0.03, 1, -20.6, x + 0.03, 2.2, -20.55, DEEP)
    # The fireplace: 2.4 by 1.6, 2.5 high, open toward the stairs' side and toward the front; the chimney goes on up.
    x0, x1, z0, z1, y0 = 0.8, 3.2, -17.3, -15.7, 1.0
    k.box('granite', x0 - 0.12, y0, z0 - 0.3, x1 + 0.12, y0 + 0.22, z1 + 0.42, 0xffffff, 0.04)
    for a, b in ((x0, x0 + 0.45), (x1 - 0.45, x1)):
        k.box('granite', a, y0 + 0.22, z0, b, y0 + 1.5, z1, 0xffffff, 0.05)
    k.box('granite', x0 + 0.45, y0 + 0.22, z0, x1 - 0.45, y0 + 1.5, z0 + 0.42, 0x9a9490, 0.02)
    k.box('granite', x0, y0 + 1.5, z0, x1, y0 + 2.4, z1, 0xffffff, 0.05)
    k.box('timber', x0 - 0.15, y0 + 1.42, z1 - 0.1, x1 + 0.15, y0 + 1.62, z1 + 0.3, DEEP, 0.03)
    k.loft('granite', [[(x, y, z) for x, z in ((a0, b1), (a1, b1), (a1, b0), (a0, b0), (a0, b1))] for a0, a1, b0, b1, y in ((x0, x1, z0, z1, y0 + 2.4), (1.5, 2.5, -17, -16, y0 + 3.3), (1.5, 2.5, -17, -16, 9.0))], 0xffffff, smooth=False)
    k.box('worn', x0 + 0.46, y0 + 0.23, z0 + 0.43, x1 - 0.46, y0 + 0.26, z1 - 0.1, 0x14100e)
    for i, (x, zz, a) in enumerate(((1.75, -16.35, 0.3), (2.2, -16.3, -0.4), (1.98, -16.5, 0.05))):
        with k.at(x, y0 + 0.36 + (0.14 if i == 2 else 0), zz, a, 0, math.pi / 2):
            k.lathe('logs', [(0, -0.38), (0.085, -0.38), (0.085, -0.38), (0.08, 0.38), (0.08, 0.38), (0, 0.38)], 0x5a4030, 8)
    # Embers and flames are the map's own (`fire` in halden.house.ts), so that they move.
    # What hangs over it: crossed skis and a horn.
    for s in (-1, 1):
        k.beam('timber', (2 - s * 0.75, y0 + 1.75, z1 + 0.03), (2 + s * 0.7, y0 + 3.15, z1 + 0.03 - 0.0), 0.09, 0.025, 0xc08a50)
    # Pigeonholes with keys behind the desk, on the side wall.
    with k.at(-7.6, 0, 0, math.pi / 2):
        a0, a1 = 11.6, 13.4
        k.box('timber', a0, 1.9, 0, a1, 3.3, 0.05, 0x6a4028)
        for i in range(8):
            for j in range(5):
                x, y = a0 + 0.12 + i * 0.2, 2.02 + j * 0.24
                k.box('timber', x, y, 0.05, x + 0.18, y + 0.02, 0.14, DEEP, skip='k')
                k.box('timber', x, y + 0.02, 0.05, x + 0.015, y + 0.22, 0.14, DEEP, skip='k')
                if (i * 3 + j) % 4:
                    k.box('metal', x + 0.08, y + 0.07, 0.05, x + 0.105, y + 0.16, 0.07, BRASS)
        k.box('timber', a0 - 0.05, 3.3, 0, a1 + 0.05, 3.38, 0.2, DEEP)
        k.text('RECEPTION', 0.16, (a0 + a1) / 2, 3.55, 0.01, 0, 0xf0c878, 'metal', 1, wide=1.2)
    return k


def post_iron(k, x, z, y1):
    """A thin fluted pillar of cast iron with leaves under its head and four arms."""
    k.lathe('worn', [(0.22, 1), (0.22, 1.12), (0.22, 1.12), (0.17, 1.18), (0.14, 1.3), (0.14, 1.75), (0.14, 1.75), (0.17, 1.78), (0.17, 1.84), (0.12, 1.88), (0.1, 2.0), (0.085, 3.5), (0.12, 3.56), (0.1, 3.62), (0.16, 3.78), (0.16, 3.78), (0.13, 3.8), (0.1, 3.84), (0.1, y1)], TINT, 14, x=x, z=z)
    for yaw in (0, math.pi / 2, math.pi, -math.pi / 2):
        with k.at(x, 0, z, yaw):
            k.tube('worn', [(0.09, 3.6, 0), (0.22, 3.98, 0), (0.55, 4.24, 0), (1.05, y1 - 0.06, 0)], 0.03, TINT, 6)
            k.tube('worn', [(0.34 + math.cos(a) * r, 4.2 + math.sin(a) * r, 0) for a, r in ((t * 0.7, 0.13 - t * 0.011) for t in range(11))], 0.014, TINT, 5, caps=False)


def canopy():
    """The station's roof over platform 1: iron pillars and girders, boards, a pointed fringe along its edge, snow and icicles."""
    k = Kit(64)
    k.light, k.whole = True, 0.8
    x0, x1, z0, z1, y = -8, 14, Z1, -4.4, 4.5
    for x in (-4.4, 0.2, 4.8, 9.4):
        post_iron(k, x, -6.4, 4.32)
        k.beam('worn', (x, 4.4, z0), (x, 4.4, z1), 0.08, 0.16, TINT)
    k.box('worn', x0, 4.3, -6.46, x1, 4.46, -6.34, TINT)
    for x in (-6.7, -2.1, 2.5, 7.1, 11.7, 13.9):
        k.beam('worn', (x, 4.42, z0), (x, 4.42, z1), 0.06, 0.1, TINT)
    k.box('planks', x0, 4.47, z0, x1, 4.52, z1, 0xd8c8a8, turn=1)
    k.box('worn', x0, 4.42, z1 - 0.03, x1, 4.64, z1 + 0.03, TINT, 0.01)
    n = 110
    for i in range(n):
        a, b = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n
        q = [(a + 0.012, 4.42, z1 + 0.01), (a + 0.012, 4.2, z1 + 0.01), ((a + b) / 2, 4.1, z1 + 0.01), (b - 0.012, 4.2, z1 + 0.01), (b - 0.012, 4.42, z1 + 0.01)]
        k.mesh('worn', q, [(0, 1, 2, 3, 4), (4, 3, 2, 1, 0)], TINT if i % 2 else 0xe6e0cc)
    for x, s in ((x0, -1), (x1, 1)):
        for i in range(24):
            a, b = z0 + (z1 - z0) * i / 24, z0 + (z1 - z0) * (i + 1) / 24
            k.mesh('worn', [(x, 4.45, a), (x, 4.2, a + 0.01), (x, 4.1, (a + b) / 2), (x, 4.2, b - 0.01), (x, 4.45, b)], [(0, 1, 2, 3, 4), (4, 3, 2, 1, 0)], TINT if i % 2 else 0xe6e0cc)
    quilt(k, x0, x1, z0 + 0.1, z1, lambda x, z: 4.52, 0.34, 71, 0.8, 0.07)
    icicles(k, (x0, 4.44, z1 + 0.05), (x1, 4.44, z1 + 0.05), 130, 0.17, 6)
    return k


def veranda():
    """The hotel's roof over platform 2: posts and braces of larch, a carved edge, more snow."""
    k = Kit(65)
    k.light, k.whole = True, 0.8
    x0, x1, z0, z1 = -8, 14, Z1, -4.4
    for x in (-4.4, 0.2, 4.8, 9.4):
        k.box('timber', x - 0.12, 1, -6.52, x + 0.12, 4.2, -6.28, DEEP, 0.02)
        k.box('granite', x - 0.2, 1, -6.6, x + 0.2, 1.3, -6.2, 0xffffff, 0.03)
        for dx, dz in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            k.beam('timber', (x + dx * 0.08, 3.3, -6.4 + dz * 0.08), (x + dx * 0.85, 4.12, -6.4 + dz * 0.85), 0.12, 0.12, DEEP)
    k.box('timber', x0 - 0.1, 4.14, -6.52, x1 + 0.1, 4.36, -6.28, DEEP, 0.02)
    for i in range(23):
        x = x0 + (x1 - x0) * i / 22
        k.box('timber', x - 0.06, 4.34, z0, x + 0.06, 4.47, z1 + 0.16, 0x8a5a36)
    k.box('planks', x0, 4.47, z0, x1, 4.52, z1, 0xc49a70)
    k.box('timber', x0, 4.36, z1 + 0.02, x1, 4.6, z1 + 0.07, DEEP, 0.01)
    n = 72
    for i in range(n):
        x, w = x0 + (x1 - x0) * (i + 0.5) / n, (x1 - x0) / n / 2
        q = [(x - w, 4.38, z1 + 0.08)] + [(x + math.cos(a) * w * 0.95, 4.34 + math.sin(a) * w * 1.1, z1 + 0.08) for a in (math.pi + math.pi * j / 6 for j in range(7))] + [(x + w, 4.38, z1 + 0.08)]
        k.mesh('timber', q, [tuple(range(9)), tuple(range(9))[::-1]], CREAM)
    quilt(k, x0, x1, z0 + 0.1, z1, lambda x, z: 4.52, 0.44, 73, 0.8, 0.1)
    icicles(k, (x0, 4.4, z1 + 0.1), (x1, 4.4, z1 + 0.1), 120, 0.2, 7)
    return k


def goods():
    """The goods shed's outside: battens, a door that slides on a rail, a jib to lift with, and its iron roof under snow."""
    k = Kit(66)
    k.light, k.whole = True, 0.7
    z = -10.5
    door, sight = (-18.2, -15.2, 1, 3.9), (-13.8, -12.2, 2, 3.2)
    for i in range(27):
        x = -20.9 + i * 0.38
        under = sight[0] - 0.1 < x < sight[1] + 0.1
        if under:
            k.box('timber', x - 0.03, 1, z, x + 0.03, 1.85, z + 0.035, TINT)
        k.box('timber', x - 0.03, 3.95 if door[0] - 0.1 < x < door[1] + 0.1 else 3.35 if under else 1, z, x + 0.03, 5.2, z + 0.035, TINT)
    frame(k, sight, z, 0x4a3222)
    for a in (door[0] - 0.18, door[1]):
        k.box('timber', a, 1, z, a + 0.18, 3.95, z + 0.08, 0x4a3222, 0.01)
    # The door, pushed aside to the west, with its cross of beams.
    k.beam('worn', (-21, 4.1, z + 0.12), (-14.6, 4.1, z + 0.12), 0.05, 0.1, IRON)
    d0, d1 = -20.95, -18.3
    k.box('planks', d0, 1.05, z + 0.08, d1, 3.98, z + 0.14, 0x9a8468, turn=1)
    for y in (1.1, 2.45, 3.8):
        k.box('timber', d0, y, z + 0.14, d1, y + 0.14, z + 0.18, 0x5a3c28)
    for a, b in (((d0 + 0.1, 1.2), (d1 - 0.1, 2.45)), ((d0 + 0.1, 2.6), (d1 - 0.1, 3.8))):
        k.beam('timber', (*a, z + 0.16), (*b, z + 0.16), 0.13, 0.04, 0x5a3c28)
    for x in (d0 + 0.4, d1 - 0.4):
        k.box('worn', x - 0.05, 3.9, z + 0.1, x + 0.05, 4.2, z + 0.2, IRON)
    k.box('timber', -14.95, 4.25, z, -11.35, 4.95, z + 0.07, 0x26352f, 0.01)
    k.text('GOODS', 0.46, -13.15, 4.6, z + 0.075, 0, 0xf0e8d2, 'peeling', 1, wide=1.25)
    # The jib over the door.
    k.beam('worn', (-16.7, 5.0, z - 0.1), (-16.7, 5.0, z + 2.3), 0.12, 0.2, 0xc8961e)
    k.beam('worn', (-16.7, 4.2, z), (-16.7, 4.95, z + 1.3), 0.08, 0.08, 0xc8961e)
    k.chain('worn', [(-16.7, 4.9, z + 2.1), (-16.7, 4.15, z + 2.1)], 0.1, 0.014)
    # The other sides.
    with k.at(-21, 0, 0, -math.pi / 2):
        for i in range(27):
            x = -20.7 + i * 0.38
            k.box('timber', x - 0.03, 3.95 if -17.6 < x < -14 else 1, 0, x + 0.03, 5.2, 0.035, TINT)
        frame(k, (-17.4, -14.2, 1, 3.9), 0, 0x4a3222)
    # A roof with its ridge along the tracks.
    ridge, eave, mid = 7.5, 5.25, -15.6
    high = lambda zz: ridge - abs(zz - mid) * (ridge - eave) / 6.0
    for s in (-1, 1):
        a, b = mid, mid + s * 6.1
        k.mesh('corrugated', [(-21.7, high(a), a), (-10.9, high(a), a), (-10.9, high(b), b), (-21.7, high(b), b)], [(3, 2, 1, 0) if s > 0 else (0, 1, 2, 3)], 0x8d999e)
        k.mesh('planks', [(-21.7, high(a) - 0.12, a), (-10.9, high(a) - 0.12, a), (-10.9, high(b) - 0.12, b), (-21.7, high(b) - 0.12, b)], [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)], 0x9a7a58)
        k.beam('timber', (-21.7, high(b) - 0.06, b), (-10.9, high(b) - 0.06, b), 0.06, 0.2, 0x5a3c28)
        icicles(k, (-21.6, high(b) - 0.12, b), (-11, high(b) - 0.12, b), 60, 0.24, 9 + s)
        for x, f in ((-21.7, -1), (-10.9, 1)):
            k.beam('timber', (x, high(a) - 0.06, a), (x, high(b) - 0.06, b), 0.06, 0.24, 0x5a3c28)
    for x, f in ((-21, -1), (-11, 1)):
        q = [(x, 5.2, mid - 5.1), (x, 5.2, mid + 5.1), (x, high(mid + 5.1) - 0.1, mid + 5.1), (x, ridge - 0.1, mid), (x, high(mid - 5.1) - 0.1, mid - 5.1)]
        k.mesh('timber', q, [(0, 1, 2, 3, 4) if f < 0 else (4, 3, 2, 1, 0)], TINT)
        with k.at(x + f * 0.02, 6.2, mid, f * math.pi / 2):
            k.box('lamp', -0.4, -0.35, 0, 0.4, 0.35, 0.01, 0x584028, skip='lrtbk')
            frame(k, (-0.4, 0.4, -0.35, 0.35), 0, 0x4a3222)
    quilt(k, -21.7, -10.9, mid - 6.1, mid + 6.1, lambda x, zz: high(zz) - 0.1 * max(0, 1 - abs(zz - mid) / 0.5), 0.42, 81, 0.9, 0.09)
    k.grime(0.8, 0.65, 1.0)
    return k


def cable():
    """The cable car's house: white concrete with a steel gallery on its roof, the great wheel under a hood, and the ropes that leave over the back wall."""
    k = Kit(67)
    k.light, k.whole = True, 0.8
    z = -10.5
    door, sight = (-18.2, -15.2, 1, 3.9), (-13.8, -12.2, 2, 3.2)
    k.box('worn', -21.05, 1, z, door[0] - 0.12, 1.5, z + 0.04, 0xc23a28, whole=0.75)
    k.box('worn', door[1] + 0.12, 1, z, -10.95, 1.5, z + 0.04, 0xc23a28, whole=0.75)
    for h in (door, sight):
        for a in (h[0] - 0.12, h[1]):
            k.box('worn', a, h[2], z, a + 0.12, h[3] + 0.12, z + 0.07, 0x3f4a50, 0.01)
        k.box('worn', h[0] - 0.12, h[3], z, h[1] + 0.12, h[3] + 0.12, z + 0.07, 0x3f4a50, 0.01)
    k.box('worn', -20.9, 4.18, z, -11.1, 4.95, z + 0.1, 0xc23a28, 0.02, 0.85)
    k.text('CORVIN CABLE', 0.44, -16, 4.57, z + 0.105, 0, 0xf6f0e0, whole=0.95, wide=1.35)
    with k.at(-21, 0, 0, -math.pi / 2):
        for a in (-17.52, -14.2):
            k.box('worn', a, 1, 0, a + 0.12, 4.02, 0.07, 0x3f4a50)
        k.box('worn', -17.52, 3.9, 0, -14.08, 4.02, 0.07, 0x3f4a50)
    # The flat roof, its edge, its rail.
    k.box('concrete', -21.4, 5.0, -21, -10.9, 5.42, z + 0.5, 0xd8dadb, 0.03)
    quilt(k, -21.3, -11, -20.9, z + 0.4, lambda x, zz: 5.42, 0.3, 91, 0.9, 0.03, bare=lambda x, zz: 0.35 if -19.5 < x < -12.6 and zz < -13 else 1)
    k.rail([(-21.3, 5.42, -20.8), (-21.3, 5.42, z + 0.4), (-11, 5.42, z + 0.4), (-11, 5.42, -20.8)], col=0xe0a51c)
    icicles(k, (-21.3, 5.02, z + 0.5), (-11, 5.02, z + 0.5), 60, 0.22, 21)
    # The hood over the wheel: a steel frame with a ribbed roof, open toward the mountain.
    x0, x1, z0, z1 = -19, -13, -20.8, -13.4
    for x in (x0, x1):
        for zz in (z0, z1):
            k.box('worn', x - 0.14, 5.42, zz - 0.14, x + 0.14, 9.0, zz + 0.14, 0x3f4a50, 0.02)
        k.beam('worn', (x, 9.0, z0), (x, 9.7, z1), 0.2, 0.3, 0x3f4a50)
        k.beam('worn', (x, 6.0, z1), (x, 8.8, z0 + 2.5), 0.1, 0.1, 0x3f4a50)
    for zz, y in ((z0, 9.0), (z1, 9.7)):
        k.beam('worn', (x0, y, zz), (x1, y, zz), 0.2, 0.3, 0x3f4a50)
    k.mesh('corrugated', [(x0 - 0.5, 9.15, z0 - 0.6), (x1 + 0.5, 9.15, z0 - 0.6), (x1 + 0.5, 9.95, z1 + 0.5), (x0 - 0.5, 9.95, z1 + 0.5)], [(3, 2, 1, 0), (0, 1, 2, 3)], 0xc23a28)
    k.box('slabwall', x0, 5.42, z1, x1, 8.2, z1 + 0.12, 0xe2e4e4)
    k.box('lamp', x0 + 0.5, 8.25, z1 + 0.02, x1 - 0.5, 9.2, z1 + 0.05, TINT)
    for i in range(9):
        x = x0 + 0.5 + (x1 - x0 - 1) * i / 8
        k.box('worn', x - 0.04, 8.2, z1, x + 0.04, 9.4, z1 + 0.09, 0x3f4a50)
    quilt(k, x0 - 0.5, x1 + 0.5, z0 - 0.6, z1 + 0.5, lambda x, zz: 9.17 + 0.8 * (zz - z0 + 0.6) / (z1 - z0 + 1.1), 0.36, 95, 0.8, 0.07)
    icicles(k, (x0 - 0.5, 9.9, z1 + 0.5), (x1 + 0.5, 9.9, z1 + 0.5), 40, 0.26, 23)
    # The wheel lies flat, four metres across; ropes run off it to the south.
    with k.at(-16, 7.5, -17):
        k.lathe('worn', [(1.8, -0.14), (2.05, -0.14), (2.05, -0.14), (1.95, 0), (2.05, 0.14), (2.05, 0.14), (1.8, 0.14), (1.8, 0.14), (1.8, -0.14)], 0xe0a51c, 40, 0.6)
        for i in range(8):
            with k.at(yaw=i / 8 * math.tau):
                k.box('worn', 0.2, -0.05, -0.07, 1.85, 0.05, 0.07, 0xe0a51c, whole=0.6)
        k.lathe('worn', [(0, -0.4), (0.32, -0.4), (0.32, -0.4), (0.32, 0.5), (0.32, 0.5), (0, 0.6)], 0x3f4a50, 18, 0.7)
        k.box('worn', -0.3, -2.1, -0.3, 0.3, -0.35, 0.3, 0x3f4a50, 0.03)
    k.grime(0.6, 0.75, 1.0)
    return k


def tower():
    """The clock tower behind the station: granite, louvres, four shining faces and a steep hat of copper under snow. 24 metres."""
    k = Kit(68)
    k.whole = 0.75
    x, z, w = -9.6, -23.6, 1.85
    k.box('granite', x - w, 0, z - w, x + w, 15.4, z + w, 0xffffff)
    for yaw in (0, math.pi / 2, math.pi, -math.pi / 2):
        with k.at(x, 0, z, yaw):
            quoins(k, -w, 4, 15.2, w, 1)
            for y in (8.6, 11.0):
                k.box('ashlar', -w - 0.08, y, w - 0.1, w + 0.08, y + 0.2, w + 0.12, PALE, 0.02)
            k.box('worn', -0.5, 9.2, w + 0.01, 0.5, 10.6, w + 0.03, DARK)
            for i in range(7):
                k.beam('timber', (-0.5, 9.32 + i * 0.19, w + 0.05), (0.5, 9.32 + i * 0.19, w + 0.05), 0.04, 0.14, 0x5c6a66)
            jambs(k, (-0.5, 0.5, 9.2, 10.6), w)
            lintel(k, (-0.5, 0.5, 9.2, 10.6), w)
            dial(k, 0, 13.2, w + 0.06, 1.32)
            cornice(k, -w, w, 15.2, w)
            # Hands that stand still up here: nobody can tell from the yard.
            for a, long, wide in ((math.pi / 2 - 7.7 / 12 * math.tau, 0.72, 0.11), (math.pi / 2 - 0.7 * math.tau, 1.12, 0.07)):
                k.beam('plain', (-math.cos(a) * 0.2, 13.2 - math.sin(a) * 0.2, w + 0.09), (math.cos(a) * long, 13.2 + math.sin(a) * long, w + 0.09), 0.02, wide, 0x14171a)
    rows = [(2.35, 15.65), (2.0, 16.1), (1.2, 18.4), (0.55, 21.0), (0.0, 23.2)]
    n = 8
    ring = lambda r, y: [(x + math.cos(a) * r * 1.08, y, z + math.sin(a) * r * 1.08) for a in (math.pi / 8 + i / n * math.tau for i in range(n + 1))]
    k.loft('worn', [ring(r, y) for r, y in rows], 0x4f7a6c, 0.6, False, flip=True)
    k.loft('snow', [ring(r, y) for r, y in ((2.42, 15.68), (2.3, 15.95), (1.75, 16.75), (1.3, 17.9), (1.22, 18.2))], smooth=False, flip=True)
    k.lathe('metal', [(0.03, 23), (0.03, 24.6), (0, 24.7)], BRASS, 8, x=x, z=z)
    k.lathe('metal', [(0, 23.3), (0.16, 23.45), (0, 23.6)], BRASS, 10, x=x, z=z)
    # A vane: a tail to the west, a point to the east.
    k.beam('metal', (x - 0.6, 24.1, z), (x + 0.5, 24.1, z), 0.03, 0.05, BRASS)
    for q in ([(x + 0.85, 24.1, z), (x + 0.45, 24.26, z), (x + 0.45, 23.94, z)], [(x - 0.45, 24.1, z), (x - 0.95, 24.32, z), (x - 0.95, 23.88, z)]):
        k.mesh('metal', q, [(0, 1, 2), (2, 1, 0)], BRASS)
    icicles(k, (x - 2, 15.6, z + w + 0.42), (x + 2, 15.6, z + w + 0.42), 24, 0.3, 3)
    return k


MODELS = {'hd_hotel': hotel, 'hd_hotelroof': hotelroof, 'hd_inn': inn, 'hd_canopy': canopy, 'hd_veranda': veranda, 'hd_goods': goods, 'hd_cable': cable, 'hd_tower': tower}
if __name__ == '__main__':
    main(MODELS)
