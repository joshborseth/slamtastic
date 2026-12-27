"""Small things both yards use: crates, columns, sliding doors, rope masts, sandbags, lamps.

blender -b --factory-startup -P tools/kit/stores.py -- [name ...]
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import Kit, V, fbm, lin, main  # noqa: E402
from dock import DARK, LAMP, ORANGE, STEEL, TEAL, TINT, WHITE, YELLOW, hazard  # noqa: E402

PINE = (0xf0c078, 0xe3ae62, 0xd79f55, 0xf6cb88)


def crate(w, h, d, seed, words):
    """A shipping crate of boards in a frame, `w` along x."""
    def build():
        k = Kit(seed)
        rnd = k.rnd

        def face(wide, tall):
            n = max(3, round(tall / 0.2))
            for i in range(n):
                y0, y1 = tall * i / n + 0.004, tall * (i + 1) / n - 0.004
                k.box('timber', 0.02, y0, -0.05, wide - 0.02, y1, -0.022 + rnd.uniform(-0.004, 0.004), PINE[rnd.randrange(4)], skip='klr')
            for x in (0, wide - 0.11):
                k.box('timber', x, 0, -0.03, x + 0.11, tall, 0, 0xc9914e, 0.006, skip='k')
            for y in (0, tall - 0.11):
                k.box('timber', 0.11, y, -0.03, wide - 0.11, y + 0.11, -0.002, 0xd39c58, 0.006, skip='k')
            m = max(1, round(wide / 1.3))
            for i in range(1, m):
                k.box('timber', wide * i / m - 0.055, 0.11, -0.03, wide * i / m + 0.055, tall - 0.11, -0.002, 0xc9914e, 0.006, skip='k')
            for x in (0.055, wide - 0.055):
                for y in (0.05, tall / 2, tall - 0.05):
                    k.box('worn', x - 0.012, y - 0.012, 0, x + 0.012, y + 0.012, 0.004, STEEL, whole=0.5, skip='k')
        for yaw, wide, off in ((0, w, d / 2), (math.pi, w, d / 2), (math.pi / 2, d, w / 2), (-math.pi / 2, d, w / 2)):
            with k.at(math.sin(yaw) * off, 0, math.cos(yaw) * off, yaw):
                with k.at(-wide / 2, 0, 0):
                    face(wide, h)
                if wide == w:
                    y = h * 0.58
                    k.text(words[0], h * (0.13 if w > 2 else 0.17), 0 if w < 2 else -w * 0.333, y, -0.015, 0, 0x23282b, 'canvas', 1, steps=1)
                    k.text(words[1], h * 0.07, 0 if w < 2 else -w * 0.333, y - h * 0.17, -0.015, 0, 0x23282b, 'canvas', 1, steps=1)
                    if w > 2:
                        arrow(k, w * 0.333, h * 0.5, h * 0.3)
        n = round(d / 0.2)
        for i in range(n):
            k.box('timber', -w / 2 + 0.01, h - 0.03, -d / 2 + d * i / n + 0.004, w / 2 - 0.01, h, -d / 2 + d * (i + 1) / n - 0.004, PINE[rnd.randrange(4)], skip='b')
        return k
    return build


def arrow(k, x, y, s):
    for dx in (-0.45 * s, 0.45 * s):
        k.mesh('canvas', [(x + dx - 0.12 * s, y - 0.5 * s, -0.016), (x + dx + 0.12 * s, y - 0.5 * s, -0.016), (x + dx + 0.12 * s, y + 0.1 * s, -0.016), (x + dx + 0.3 * s, y + 0.1 * s, -0.016), (x + dx, y + 0.5 * s, -0.016), (x + dx - 0.3 * s, y + 0.1 * s, -0.016), (x + dx - 0.12 * s, y + 0.1 * s, -0.016)], [(0, 1, 2, 3, 4, 5, 6)], 0xc23a1c)


def column():
    """A column of riveted steel in a painted jacket: 0.6 square, 6.7 high."""
    k = Kit(71)
    k.whole = 0.78
    k.box('worn', -0.3, 0, -0.3, 0.3, 1.25, 0.3, YELLOW, 0.02, 0.66)
    for yaw in range(4):
        with k.at(0, 0, 0, yaw * math.pi / 2):
            hazard(k, -0.28, 0.12, 0.3, 0.28, 1.15, 2)
            k.box('worn', -0.25, 1.25, 0.2, 0.25, 6.4, 0.25, TINT, skip='kblr')
            for s in (-1, 1):
                k.box('worn', s * 0.23 - 0.05, 1.25, 0.18, s * 0.23 + 0.05, 6.4, 0.28, TINT, 0.008, skip='b')
            for i in range(5):
                k.box('worn', -0.18, 1.7 + i * 1.0, 0.25, 0.18, 1.82 + i * 1.0, 0.268, TINT, skip='k')
    k.box('worn', -0.38, 6.36, -0.38, 0.38, 6.72, 0.38, TINT, 0.02)
    return k


def slidedoor():
    """A sliding door on its rail, 3.3 wide and 2.85 high, hung on a wall that faces +z. The map tints it."""
    k = Kit(72)
    k.whole = 0.72
    with k.at(-1.6, 0.06, 0.12):
        k.ribs('worn', 3.2, 2.7, 0.3, 0.03, TINT, 3)
    k.box('worn', -1.65, 0.04, 0.05, 1.65, 0.18, 0.15, TINT, 0.01)
    k.box('worn', -1.65, 2.68, 0.05, 1.65, 2.82, 0.15, TINT, 0.01)
    for x in (-1.65, 1.53):
        k.box('worn', x, 0.04, 0.05, x + 0.12, 2.82, 0.15, TINT, 0.01)
    k.beam('worn', (-1.5, 0.2, 0.135), (1.5, 2.66, 0.135), 0.12, 0.03, TINT, up=(0, 0, 1))
    k.box('worn', -1.9, 2.9, 0.02, 5.2, 3.0, 0.16, DARK, 0.01, 0.6)
    for x in (-1.2, 1.2):
        k.box('worn', x - 0.05, 2.75, 0.08, x + 0.05, 2.98, 0.13, STEEL)
        with k.at(x, 2.98, 0.1, 0, math.pi / 2):
            k.cyl('worn', 0, -0.03, 0, 0.03, 0.09, STEEL, 12, whole=0.5)
    k.box('worn', 1.3, 1.0, 0.15, 1.36, 1.4, 0.21, STEEL, 0.01, 0.4)
    return k


def ropemast():
    """What a rope hangs from: two poles that lean together, 3.1 high, a drum and a lamp. The rope leaves toward -z at y 2.9."""
    k = Kit(73)
    k.whole = 0.8
    k.box('worn', -0.95, 0, -0.1, 0.95, 0.1, 0.3, DARK, 0.02, 0.5)
    for s in (-1, 1):
        k.tube('worn', [(s * 0.8, 0.05, 0.1), (s * 0.14, 3.05, 0.02)], 0.06, YELLOW, 8)
        k.tube('worn', [(s * 0.62, 0.05, 0.75), (s * 0.1, 2.9, 0.06)], 0.035, DARK, 6)
    k.box('worn', -0.24, 2.78, -0.08, 0.24, 3.16, 0.12, DARK, 0.03)
    with k.at(0, 2.9, -0.12, 0, 0, math.pi / 2):
        k.lathe('worn', [(0.12, -0.05), (0.09, -0.02), (0.09, 0.02), (0.12, 0.05)], STEEL, 14, 0.6)
    k.box('lamp', -0.08, 3.16, -0.03, 0.08, 3.27, 0.07, 0x50ffb0)
    return k


def pillow(k, x, y, z, yaw, long, high, deep, col, tied):
    """A full sandbag that has lain under others: flat above and below, its sides bulge, and it is darker where it lies in the shade of its neighbours."""
    n, m, r = 12, 6, k.rnd
    f, worn = fbm(r.randrange(10 ** 6)), r.uniform(0.8, 1.08)
    soft = lambda v, e: math.copysign(abs(v) ** e, v)
    rows, cols = [], []
    for j in range(m + 1):
        b = -math.pi / 2 + math.pi * j / m
        row, paint = [], []
        for i in range(n + 1):
            a = math.tau * (i % n) / n
            u, w, h = soft(math.cos(b), 0.5) * soft(math.cos(a), 0.62), soft(math.cos(b), 0.5) * soft(math.sin(a), 0.62), soft(math.sin(b), 0.66)
            s = 1 + 0.05 * f(u * 2.5 + h, w * 2.5)
            row.append((u * long / 2 * s, h * high / 2 * (1 - 0.2 * abs(u) ** 3) + 0.012 * f(u * 4, w * 4 + h), w * deep / 2 * s))
            dim = 0.45 + 0.55 * min(1, max(0, (h + 1) / 1.1)) ** 0.8
            paint.append(tuple(c * worn * dim * (1 + 0.1 * f(u * 6 + 3, h * 4 + w)) for c in lin(col)))
        rows.append(row)
        cols.append(paint)
    with k.at(x, y + high / 2, z, yaw + r.uniform(-0.06, 0.06), 0, r.uniform(-0.035, 0.035)):
        k.loft('canvas', rows, 0x808080, None, True, cols, flip=True)
        if tied:
            k.tube('canvas', [(long / 2 * 0.92, 0, 0), (long / 2 * 1.01, 0.004, 0), (long / 2 * 1.13, 0.01, 0.008)], [0.05, 0.02, 0.048], col, 6, None, False)


def bagwall(long, deep, courses, seed, step=0.152):
    """Sandbags laid like bricks, two behind each other, the ends bound with bags laid across."""
    k = Kit(seed)
    r, cols = k.rnd, (0xc9b182, 0xb8a06f, 0xd6c094, 0xa8946a)
    # No light between the bags.
    k.box('canvas', -long / 2 + 0.16, 0, -deep / 2 + 0.14, long / 2 - 0.16, step * (courses - 1) + 0.03, deep / 2 - 0.14, 0x4a3f2c)
    n = round(long / 0.6)
    for j in range(courses):
        odd, top = j % 2, j == courses - 1
        for z in (0,) if top else (-deep / 4, deep / 4):
            for i in range(n - odd):
                pillow(k, (i - (n - 1 - odd) / 2) * long / n + r.uniform(-0.015, 0.015), j * step, z + r.uniform(-0.012, 0.012), math.pi * r.randrange(2), long / n + 0.05, step + 0.045, deep * (0.62 if top else 0.52),
                       cols[r.randrange(4)], r.random() < 0.35)
        if odd:
            for s in (-1, 1):
                pillow(k, s * (long / 2 - 0.15), j * step, 0, math.pi / 2, deep + 0.02, step + 0.045, 0.33, cols[r.randrange(4)], False)
    return k


def sandwall():
    """2.4 long, 0.75 deep, 1.1 high."""
    return bagwall(2.4, 0.75, 7, 74)


def sb_bags(long, seed):
    """The same for Stormbreak, where they wear baked light."""
    def build():
        k = bagwall(long, 0.7, 7, seed, 0.145)
        k.light = True
        return k
    return build


def highbay():
    """A big lamp of a hall on its chain, light down. Hung from y 0."""
    k = Kit(75)
    k.chain('worn', [(0, 0, 0), (0, -0.5, 0)], 0.1, 0.012, whole=0.6, n=3, m=6)
    k.cyl('worn', 0, -0.78, 0, -0.5, 0.11, DARK, 12)
    k.lathe('worn', [(0.42, -1.2), (0.4, -1.12), (0.2, -0.88), (0.11, -0.76)], TINT, 20, 0.9)
    k.lathe('worn', [(0.11, -0.8), (0.19, -0.9), (0.39, -1.13), (0.41, -1.2)], WHITE, 20, 0.98)
    k.lathe('lamp', [(0.0, -1.16), (0.12, -1.1), (0.14, -1.0), (0.08, -0.86)], LAMP, 12)
    return k


def tote():
    """A tank of a thousand litres: a white plastic bottle in a cage on a pallet. 1.2 by 1.0, 1.16 high."""
    k = Kit(76)
    for x in (-0.5, 0, 0.5):
        k.box('timber', x - 0.07, 0, -0.5, x + 0.07, 0.1, 0.5, PINE[1], 0.004)
    k.box('worn', -0.6, 0.1, -0.5, 0.6, 0.13, 0.5, STEEL, 0.006, 0.8)
    k.box('worn', -0.565, 0.135, -0.465, 0.565, 1.06, 0.465, TINT, 0.07, 1)
    for y in (0.32, 0.55, 0.78):
        k.box('worn', -0.572, y, -0.472, 0.572, y + 0.05, 0.472, TINT, 0.012, 1, 'tb')
    k.cyl('worn', 0, 1.06, 0, 1.1, 0.11, 0xb8341f, 14, whole=1)
    k.cyl('worn', 0, 1.1, 0, 1.125, 0.09, 0xb8341f, 14, whole=1)
    k.tube('worn', [(0.3, 0.2, 0.46), (0.3, 0.2, 0.53)], 0.045, 0x2a2d30, 8, 1)
    k.beam('worn', (0.24, 0.26, 0.52), (0.36, 0.26, 0.52), 0.02, 0.012, 0xb8341f, 0, 1)
    r = 0.011
    ring = lambda y: [(-0.59, y, -0.49), (0.59, y, -0.49), (0.59, y, 0.49), (-0.59, y, 0.49)]
    for y in (0.15, 0.3, 0.46, 0.62, 0.78, 0.94, 1.1):
        k.tube('worn', ring(y), r if y < 1.1 else 0.016, STEEL, 5, 0.85, False, True)
    for i in range(8):
        x = -0.59 + 1.18 * i / 7
        for z in (-0.49, 0.49):
            k.tube('worn', [(x, 0.13, z), (x, 1.1, z)], r, STEEL, 5, 0.85, False)
    for i in range(1, 6):
        z = -0.49 + 0.98 * i / 6
        for x in (-0.59, 0.59):
            k.tube('worn', [(x, 0.13, z), (x, 1.1, z)], r, STEEL, 5, 0.85, False)
    for z, yaw in ((0.505, 0), (-0.505, math.pi)):
        k.box('worn', -0.32, 0.6, z - 0.004, 0.08, 0.86, z + 0.004, WHITE, whole=0.95)
        k.text('COOLANT', 0.06, -0.12 * math.cos(yaw), 0.76, z + 0.006 * math.cos(yaw), yaw, 0x23282b, whole=1, steps=1)
        k.text('NO DRINKING WATER', 0.028, -0.12 * math.cos(yaw), 0.67, z + 0.006 * math.cos(yaw), yaw, 0xb8341f, whole=1, steps=1)
    k.grime(0.5, 0.75)
    return k


MODELS = {'tote': tote, 'crate34': crate(3.4, 1.2, 1.2, 61, ('HARROW BAY', 'HANDLE WITH CARE')), 'crate12': crate(1.2, 1.2, 1.2, 62, ('ENGINE', 'KEEP DRY')), 'crate09': crate(0.9, 0.9, 0.8, 63, ('PUMP', 'NO. 4')),
          'column': column, 'slidedoor': slidedoor, 'ropemast': ropemast, 'sandwall': sandwall, 'sb_bags_a': sb_bags(2.2, 75), 'sb_bags_b': sb_bags(1.6, 76), 'highbay': highbay}
if __name__ == '__main__':
    main(MODELS)
