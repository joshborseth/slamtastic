"""Lowtown indoors and out the back: the arcade's machines, the laundrette, the noodle bar, the yard behind them and the parking deck.

blender -b --factory-startup -P tools/kit/lowtown_in.py -- [name ...]
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import Kit, lin, main  # noqa: E402
from lowtown import BLACK, BLUE, COLD, DARK, GOLD, GREEN, IRON, MAGENTA, RED, TEAL, TINT, WARM, ball, dim, words  # noqa: E402

# ---- The arcade ----
SPRITES = {
    'mole': ('..xxxx..', '.xxxxxx.', 'x.xxxx.x', 'xxxxxxxx', 'xx.xx.xx', '.xxxxxx.', '.x.xx.x.', 'xx....xx'),
    'rocket': ('...xx...', '..xxxx..', '..x..x..', '..xxxx..', '.xxxxxx.', 'xxxxxxxx', 'x.xxxx.x', '...xx...'),
    'snail': ('.....x.x', '.xxx.xxx', 'xx.xxx.x', 'x.x.xxxx', 'xx.xx.xx', '.xxxxxx.', 'xxxxxxx.', 'xxxxxxxx'),
    'robot': ('.xxxxxx.', '.x.xx.x.', '.xxxxxx.', '...xx...', 'xxxxxxxx', 'x.xxxx.x', '..x..x..', '.xx..xx.'),
    'fish': ('....x...', '..xxxx.x', '.xxxxxxx', 'xx.xxxx.', 'xxxxxxx.', '.xxxxxxx', '..xxxx.x', '....x...'),
}
GAMES = (('STAR MOLE', 'mole', 0x6a2ad0, GOLD), ('MOON HAULER', 'rocket', 0x147a8a, 0xff7a3a), ('TURBO SNAIL', 'snail', 0xc02a6a, GREEN), ('ROBO CHEF', 'robot', 0x2a50c0, 0xff5ab0), ('DEEP DINER', 'fish', 0x0f8a6a, 0x5ad8ff))


def cab(k, w, game, h=1.9):
    """A cabinet with its back at z 0 and its front at z 0.8, `w` wide."""
    name, sprite, body, ink = GAMES[game % 5]
    side = [(0, 0.06), (0, h), (0.56, h), (0.62, h - 0.24), (0.44, h - 0.3), (0.36, 1.02), (0.76, 0.9), (0.79, 0.8), (0.64, 0.7), (0.64, 0.06)]
    hw = w / 2 - 0.01
    k.mesh('plain', [(-hw, y, z) for z, y in side], [tuple(range(10))[::-1]], dim(body, 0.9))
    k.mesh('plain', [(hw, y, z) for z, y in side], [tuple(range(10))], dim(body, 0.9))
    k.box('plate', -hw + 0.02, 0, 0.03, hw - 0.02, 0.06, 0.6, BLACK)
    for i, (a, b) in enumerate(zip(side, side[1:] + side[:1])):
        if i in (0, 9):
            continue
        k.mesh('plain', [(-hw, a[1], a[0]), (hw, a[1], a[0]), (hw, b[1], b[0]), (-hw, b[1], b[0])], [(0, 1, 2, 3)[::-1]], (0x15171c, 0x15171c, 0x101216, 0x101216, 0x15171c, 0x22252c, 0x15171c, 0x15171c, dim(body, 0.35), 0)[i])
    k.mesh('plain', [(-hw, 0.06, 0), (hw, 0.06, 0), (hw, h, 0), (-hw, h, 0)], [(3, 2, 1, 0)], 0x15171c)
    # A bright line along both flanks, a comet on each.
    for s in (-1, 1):
        for p, q in ((3, 4), (4, 5), (5, 6)):
            a, b = side[p], side[q]
            k.beam('lamp', (s * hw, a[1], a[0]), (s * hw, b[1], b[0]), 0.016, 0.016, ink, up=(1, 0, 0))
    # The board on top, the screen, the panel.
    with k.at(0, h - 0.12, 0.592, 0, 0.245):
        k.box('lamp', -hw + 0.04, -0.095, 0, hw - 0.04, 0.095, 0.012, dim(ink, 0.34))
        words(k, name, min(0.1, 0.78 * w / len(name)), 0, 0, 0.013, 0, 0xffffff, 'lamp', 'round', steps=1)
    with k.at(0, 1.04, 0.372, 0, 0.143):
        k.box('lamp', -hw + 0.07, 0, 0, hw - 0.07, 0.5, 0.01, dim(body, 0.18))
        px = 0.034
        for r, row in enumerate(SPRITES[sprite]):
            c = 0
            while c < 8:
                n = c
                while n < 8 and row[n] == 'x':
                    n += 1
                if n > c:
                    k.mesh('lamp', [((c - 4) * px, 0.4 - r * px, 0.012), ((n - 4) * px, 0.4 - r * px, 0.012), ((n - 4) * px, 0.4 - (r + 1) * px, 0.012), ((c - 4) * px, 0.4 - (r + 1) * px, 0.012)], [(3, 2, 1, 0)], dim(ink, 0.8))
                c = n + 1
        for i in range(5):
            k.mesh('lamp', [(-0.24 + i * 0.1, 0.05, 0.012), (-0.18 + i * 0.1, 0.05, 0.012), (-0.18 + i * 0.1, 0.085, 0.012), (-0.24 + i * 0.1, 0.085, 0.012)], [(0, 1, 2, 3)], dim(TEAL if i < 3 else RED, 0.6))
    with k.at(0, 0.965, 0.55, 0, 0.29):
        for x in ((-0.2, 0.2) if w > 0.9 else (-0.18,)):
            k.tube('plain', [(x, 0, 0), (x, 0.07, 0)], 0.009, 0x9aa0a6, 5)
            ball(k, 'plain', x, 0.09, 0, 0.026, RED if x < 0 else BLUE, 7, 4)
            for i in range(3):
                k.cyl('lamp', x + 0.08 + i * 0.05, 0, -0.02 + (i % 2) * 0.05, 0.014, 0.017, (GOLD, GREEN, MAGENTA)[i], 8, caps='t')
    k.box('plain', -0.16, 0.26, 0.64, 0.16, 0.6, 0.648, 0x0c0d10)
    for x in (-0.07, 0.07):
        k.box('lamp', x - 0.03, 0.48, 0.648, x + 0.03, 0.54, 0.655, dim(0xff8a2a, 0.8))


def lt_cabs():
    """Four cabinets back to back: 1.6 by 2, 1.9 high, played from -x and +x."""
    k = Kit(931)
    for i, (s, z) in enumerate(((1, -0.5), (1, 0.5), (-1, -0.5), (-1, 0.5))):
        with k.at(0, 0, z, s * math.pi / 2):
            cab(k, 1.0, i)
    return k


def lt_cabpair():
    """Two cabinets side by side: 1.6 wide, played from +z, their backs at z -0.45."""
    k = Kit(932)
    for i, x in enumerate((-0.4, 0.4)):
        with k.at(x, 0, -0.45):
            cab(k, 0.8, i + 3)
    return k


def lt_cabtrio():
    """Three cabinets side by side: 2.1 wide, played from +z, their backs at z -0.45."""
    k = Kit(933)
    for i, x in enumerate((-0.7, 0, 0.7)):
        with k.at(x, 0, -0.45):
            cab(k, 0.7, i * 2)
    return k


def lt_pushers():
    """Two machines full of coins that slide toward an edge: 1.6 by 2, 1.3 high, flat on top."""
    k = Kit(934)
    rnd = k.rnd
    for s in (-1, 1):
        with k.at(0, 0, s * 0.5):
            k.box('plate', -0.74, 0, -0.44, 0.74, 0.08, 0.44, BLACK)
            k.box('plain', -0.79, 0.08, -0.49, 0.79, 0.66, 0.49, 0x7a1f8a if s > 0 else 0x1a5a9a, 0.02)
            k.box('metal', -0.8, 0.66, -0.5, 0.8, 0.72, 0.5, 0xc8a050, 0.01)
            k.box('plain', -0.8, 1.2, -0.5, 0.8, 1.3, 0.5, 0x1a1c22, 0.02)
            for x in (-1, 1):
                for z in (-1, 1):
                    k.box('metal', x * 0.79, 0.72, z * 0.49, x * 0.755, 1.2, z * 0.455, 0xd0a860)
            for i, y in enumerate((0.74, 0.82)):
                k.box('metal', -0.74, 0.72, -0.44 + i * 0.3, 0.74, y, 0.44, 0x8a7a50, skip='b')
            for i in range(60):
                x, z = rnd.uniform(-0.7, 0.7), rnd.uniform(-0.12, 0.42)
                k.cyl('metal', x, 0.82, z, 0.832 + rnd.random() * 0.01, 0.035, 0xffc84a, 7, caps='t')
            for q in ((-0.76, 1.195, -0.47, 0.76, 1.2, -0.43), (-0.76, 1.195, 0.43, 0.76, 1.2, 0.47)):
                k.box('lamp', *q, dim(0xffe8b8, 0.9))
            for x in (-1, 1):
                k.box('lamp', x * 0.791, 1.215, -0.46, x * 0.803, 1.285, 0.46, dim(GOLD, 0.5))
                words(k, 'COIN TIDE', 0.055, x * 0.804, 1.25, 0, x * math.pi / 2, 0xffffff, 'lamp', 'round', steps=1)
                for i in range(5):
                    k.box('lamp', x * 0.79, 0.2 + i * 0.08, -0.4 + i * 0.03, x * 0.794, 0.225 + i * 0.08, 0.4 - i * 0.03, dim(MAGENTA if s > 0 else TEAL, 0.75))
                k.box('plain', x * 0.79, 0.46, 0.3, x * 0.81, 0.62, 0.42, 0x15171c)
    return k


def lt_prizes():
    """The counter where tickets turn into toys: 2.4 by 1.2, 1.2 high, glass in front and behind."""
    k = Kit(935)
    rnd = k.rnd
    k.box('plate', -1.14, 0, -0.54, 1.14, 0.08, 0.54, BLACK)
    k.box('plain', -1.19, 0.08, -0.59, 1.19, 0.42, 0.59, 0x4a1f7a, 0.015)
    k.box('metal', -1.2, 0.42, -0.6, 1.2, 0.46, 0.6, 0xb8bec2, 0.008)
    k.box('plain', -1.2, 1.12, -0.6, 1.2, 1.2, 0.6, 0x24262e, 0.015)
    k.box('lamp', -1.12, 1.1, -0.5, 1.12, 1.12, -0.42, dim(COLD, 0.8))
    k.box('lamp', -1.12, 1.1, 0.42, 1.12, 1.12, 0.5, dim(COLD, 0.8))
    k.box('plain', -1.16, 0.46, -0.03, 1.16, 1.12, 0.03, 0xe8dff4)
    for x in (-1, 0, 1):
        for z in (-1, 1):
            k.box('metal', x * 1.185 - 0.015, 0.46, z * 0.585 - 0.015, x * 1.185 + 0.015, 1.12, z * 0.585 + 0.015, 0xb8bec2)
    for s in (-1, 1):
        k.box('plain', -1.14, 0.76, s * 0.05, 1.14, 0.775, s * 0.42, 0xc8c0d8)
        for row, y in enumerate((0.46, 0.775)):
            for i in range(9):
                c = (0xff8ab8, 0x5ad0e0, 0xffd84a, 0x9a7af0, 0x7ae08a, 0xff8a4a, 0xf4f0ea)[(i * 3 + row + (s > 0)) % 7]
                x, z, r = -1.0 + i * 0.25, s * rnd.uniform(0.2, 0.3), rnd.uniform(0.055, 0.08)
                ball(k, 'plain', x, y + r, z, r, c, 7, 4)
                ball(k, 'plain', x, y + r * 2.4, z, r * 0.72, c, 7, 4)
                for e in (-1, 1):
                    ball(k, 'plain', x + e * r * 0.6, y + r * 3.1, z, r * 0.28, c, 5, 3)
                    k.box('plain', x + e * r * 0.3 - 0.006, y + r * 2.45, z + s * r * 0.66, x + e * r * 0.3 + 0.006, y + r * 2.6, z + s * r * 0.74, BLACK)
        words(k, 'PRIZES', 0.2, 0, 0.25, s * 0.592, 0 if s > 0 else math.pi, GOLD, 'lamp', 'round', steps=1)
    # Whoever fights over the arcade sees the lid from above all the time: printed for both sides, what a toy costs, and tickets somebody left.
    flat = lambda x, z, yaw=0, up=0: k.at(x, 1.2 + up, z, yaw, -math.pi / 2)
    rim = [(-1.13, -0.53), (1.13, -0.53), (1.13, 0.53), (-1.13, 0.53)]
    k.mesh('plain', [(x * a, 1.203, z * b) for a, b in ((1, 1), (0.985, 0.968)) for x, z in rim], [(i, 4 + i, 4 + (i + 1) % 4, (i + 1) % 4) for i in range(4)], GOLD)
    k.mesh('plain', [(x * 0.985, 1.203, z * 0.968) for x, z in rim], [(3, 2, 1, 0)], 0x3a1868)
    for s in (-1, 1):
        with flat(0, s * 0.37, 0 if s > 0 else math.pi):
            words(k, 'TICKETS FOR TOYS', 0.12, 0, 0, 0, 0, 0xf4e6c8, 'plain', 'round', 0.007, steps=1)
        for i, (n, c) in enumerate((('10', 0x2fb4c4), ('25', 0xe8568f), ('50', 0xe89a2c), ('99', 0x55b868))):
            with flat(s * (-0.91 + i * 0.52), 0, 0 if s > 0 else math.pi):
                ring = [(math.cos(a), math.sin(a)) for a in (j / 28 * math.tau for j in range(28))]
                k.mesh('plain', [(u * 0.115, v * 0.115, 0.007) for u, v in ring], [tuple(range(28))], c)
                words(k, n, 0.095, 0, 0, 0, 0, 0x1c1030, 'plain', 'round', 0.011, steps=1)
    for x, z, yaw, n in ((0.98, 0.33, 0.5, 4), (-0.93, -0.36, -0.35, 5)):
        for i in range(n):
            with flat(x, z, yaw, 0.012):
                a = -0.09 + i * 0.066 - (n - 4) * 0.02
                k.mesh('plain', [(a, -0.03, 0), (a + 0.06, -0.03, 0), (a + 0.066, 0, 0), (a + 0.06, 0.03, 0), (a, 0.03, 0), (a, 0, 0)], [tuple(range(6))], (0xf08a3a, 0xf4b45a)[i % 2])
    return k


# ---- The laundrette ----
def drum(k, x, y, z, r, inside, glow, wide, low, high, rim=0xc4cacc, n=16):
    """The front of a machine from `low` to `high`, `wide` to either side, that faces +z, and a round door in it: behind the door a steel drum full of holes, and washing in a heap."""
    deep, hole, turn = r * 1.25, r * 0.97, [i / n * math.tau for i in range(n)]
    edge = []
    for a in turn:
        c, s = math.cos(a), math.sin(a)
        f = min(wide / abs(c) if abs(c) > 1e-6 else 9, (high - y if s > 0 else y - low) / abs(s) if abs(s) > 1e-6 else 9)
        edge.append((x + c * f, y + s * f, z))
    corner = [min(range(n), key=lambda i: math.hypot(edge[i][0] - u, edge[i][1] - v)) for u in (x - wide, x + wide) for v in (low, high)]
    for i, (u, v) in zip(corner, ((u, v) for u in (x - wide, x + wide) for v in (low, high))):
        edge[i] = (u, v, z)
    k.mesh('worn', edge + [(x + math.cos(a) * r, y + math.sin(a) * r, z) for a in turn], [(n + i, i, (i + 1) % n, n + (i + 1) % n) for i in range(n)], 0xeaeeed, 0.97)
    with k.at(x, y, z, 0, math.pi / 2):
        k.lathe('metal', [(r * 1.22, 0.0), (r * 1.22, 0.035), (r * 1.1, 0.05), (hole, 0.03), (hole, -0.02)], rim, n + 2, None)
    # The drum lights itself a little, or it would be as bright inside as the room: dark at the back, a lamp behind the rim above.
    warm = lin(glow or 0x5a7078)
    shade = lambda a, d: tuple(c * (0.05 + 0.24 * (1 - d) * (0.6 + 0.4 * math.sin(a)) * (1.5 if glow else 0.55)) for c in warm)
    ring = lambda d, q=1.0: [(x + math.cos(a) * hole * q, y + math.sin(a) * hole * q, z - 0.02 - deep * d) for a in turn]
    pts = ring(0) + ring(0.5) + ring(1) + ring(1.06, 0.45)
    cols = [shade(a, d) for d in (0, 0.45, 0.8, 0.62) for a in turn]
    k.mesh('lamp', pts, [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(3) for i in range(n)] + [tuple(range(3 * n, 4 * n))], cols=cols)
    for d in (0.35, 0.7):
        for i in range(n):
            a = (i + (0.5 if d > 0.5 else 0)) / n * math.tau
            if -2.6 < a - math.tau < -0.5:
                continue
            c, s, w = math.cos(a), math.sin(a), 0.011
            q = [(x + c * hole * 0.985 - s * e * w, y + s * hole * 0.985 + c * e * w, z - 0.02 - deep * (d + f)) for e, f in ((-1, 0), (1, 0), (1, 0.07), (-1, 0.07))]
            k.mesh('lamp', q, [(0, 1, 2, 3)], cols=[tuple(v * 0.12 for v in shade(a, d))] * 4)
    # The washing: rumpled cloths, one over the other, highest at the back.
    for i in range(3):
        m, rows, col = 10, 3, lin(inside[i % len(inside)])
        cx, cz, top = x + (i - 1) * r * 0.46, z - 0.05 - deep * (0.62 - 0.2 * i % 0.45), y - r * (0.12 + 0.2 * (i % 2))
        pts, cols = [], []
        for j in range(rows + 1):
            for t in range(m):
                # Every other corner is a fold: further in and darker.
                a, fold = t / m * math.tau, k.rnd.uniform(0.55, 0.8) if t % 2 and j else 1
                q = (0.08, 0.62, 1.1, 1.15)[j] * fold
                h = (0, -0.06, -0.3, -0.75)[j] * r * k.rnd.uniform(0.6, 1.3)
                u, v = cx + math.cos(a) * r * 0.5 * q * k.rnd.uniform(0.8, 1.15), top + h
                far = math.hypot(u - x, v - y) / (hole * 0.97)
                if far > 1:
                    u, v = x + (u - x) / far, y + (v - y) / far
                pts.append((u, v, cz + math.sin(a) * deep * 0.3 * q))
                shine = k.rnd.uniform(0.8, 1.2) * fold ** 2.5
                cols.append(tuple(c * w * shine * (0.34, 0.3, 0.16, 0.05)[j] * (1.0 if glow else 0.6) for c, w in zip(col, (1, 0.93, 0.86) if glow else (0.9, 1, 1))))
        k.mesh('lamp', pts, [(j * m + t, j * m + (t + 1) % m, (j + 1) * m + (t + 1) % m, (j + 1) * m + t) for j in range(rows) for t in range(m)] + [tuple(reversed(range(m)))], cols=cols)


def lt_washers():
    """Seven washing machines on either side of a shelf: 4.8 by 1.3, 1.2 high."""
    k = Kit(936)
    cols = (0xd8506a, 0x4a8ac8, 0xe8d8b0, 0x5aa078, 0x8a6ab0, 0xe8a040)
    for s in (-1, 1):
        with k.at(0, 0, 0, 0 if s > 0 else math.pi):
            for i in range(7):
                x = -2.05 + i * 0.684
                k.box('worn', x - 0.335, 0.05, 0.02, x + 0.335, 1.0, 0.6, 0xeef1f0, 0.015, 0.97, skip='f')
                k.box('plain', x - 0.32, 0.82, 0.6, x + 0.32, 0.98, 0.612, 0x1f8f94)
                with k.at(x + 0.2, 0.9, 0.612, 0, math.pi / 2):
                    k.cyl('metal', 0, 0, 0, 0.025, 0.04, 0xd8dcde, 10, caps='t')
                k.box('lamp', x - 0.26, 0.87, 0.612, x - 0.06, 0.93, 0.617, dim(GREEN if (i + s) % 3 else 0xff7a2a, 0.45))
                drum(k, x, 0.45, 0.6, 0.19, [cols[(i * 2 + j) % 6] for j in range(3)], 0xbfe8f0 if (i + s) % 3 else None, 0.32, 0.065, 0.985)
    k.box('plate', -2.36, 0, -0.55, 2.36, 0.06, 0.55, BLACK)
    k.box('plain', -2.4, 1.0, -0.2, 2.4, 1.18, 0.2, 0xd8dedc)
    k.box('plain', -2.4, 1.15, -0.3, 2.4, 1.2, 0.3, 0x1f8f94, 0.01)
    for i in range(4):
        x = -1.9 + i * 1.2
        k.box('plain', x - 0.07, 1.2, -0.05, x + 0.07, 1.38, 0.05, (0x2a7ad0, 0xe85a2a, 0x3aa05a, 0xd83a7a)[i], 0.01)
    return k


def lt_dryers():
    """Dryers two high along a wall: 5.3 wide, 0.8 deep, 1.9 high, their backs at z -0.4."""
    k = Kit(937)
    cols = (0xd8506a, 0x4a8ac8, 0xe8d8b0, 0x5aa078, 0x8a6ab0, 0xe8a040)
    k.box('plate', -2.6, 0, -0.36, 2.6, 0.08, 0.34, BLACK)
    for i in range(7):
        x = -2.65 + (i + 0.5) * 5.3 / 7
        k.box('worn', x - 0.372, 0.08, -0.4, x + 0.372, 1.9, 0.38, 0xe6ebea, 0.012, 0.97, skip='f')
        for j, y in enumerate((0.5, 1.3)):
            on = (i * 2 + j * 3) % 5 < 3
            drum(k, x, y, 0.38, 0.235, [cols[(i + j * 2 + n) % 6] for n in range(3)], 0xffc080 if on else None, 0.36, *((0.092, 0.9) if j == 0 else (0.9, 1.888)))
            k.box('plain', x - 0.33, y + 0.31, 0.38, x + 0.33, y + 0.4, 0.388, 0x1f8f94)
            k.box('lamp', x - 0.28, y + 0.335, 0.388, x - 0.1, y + 0.375, 0.392, dim(RED if on else GREEN, 0.5))
    return k


def lt_folding():
    """A table for folding, with baskets and shirts: 1.8 by 0.9, 0.9 high."""
    k = Kit(938)
    k.box('plain', -0.9, 0.82, -0.45, 0.9, 0.88, 0.45, 0xf0ece0, 0.015)
    k.box('plain', -0.86, 0.1, -0.4, 0.86, 0.82, 0.4, 0x1f8f94, 0.01)
    k.box('plate', -0.82, 0, -0.36, 0.82, 0.1, 0.36, BLACK)
    for i, (x, z) in enumerate(((-0.6, 0.1), (-0.25, -0.14), (0.1, 0.12))):
        for j in range(2 + i % 2):
            k.box('plain', x - 0.14, 0.88 + j * 0.035, z - 0.12, x + 0.14, 0.912 + j * 0.035, z + 0.12, (0xe05a6a, 0xf4f0e6, 0x3a6aa8, 0xe8b040, 0x6aa884)[(i * 2 + j) % 5], 0.012)
    with k.at(0.56, 0.88, 0):
        for y in (0, 0.07, 0.14, 0.2):
            k.box('plain', -0.24, y, -0.2, 0.24, y + 0.03, 0.2, 0xf0c040)
    return k


# ---- The noodle bar ----
def bowl(k, x, y, z, col, soup=0xc8702a, r=0.09):
    k.lathe('plain', [(r * 0.45, y), (r * 0.85, y + r * 0.45), (r, y + r * 0.85), (r, y + r * 0.85), (r * 0.9, y + r * 0.8), (0.0001, y + r * 0.72)], col, 12, None, x, z)
    k.cyl('plain', x, y + r * 0.72, z, y + r * 0.74, r * 0.86, soup, 10, caps='t')


def lt_noodlebar():
    """The counter one eats at: 4.8 by 0.9, 1.15 high. Guests sit at +z."""
    k = Kit(939)
    k.box('timber', -2.36, 0.1, -0.4, 2.36, 1.08, 0.36, 0x7a2a1f, 0.01)
    k.box('plate', -2.3, 0, -0.34, 2.3, 0.1, 0.3, BLACK)
    k.box('timber', -2.4, 1.08, -0.45, 2.4, 1.15, 0.45, 0xb8783a, 0.015, turn=1)
    n = 17
    for i in range(n):
        x = -2.3 + 4.6 * i / (n - 1)
        for s in (-1, 1):
            k.box('timber', x - 0.03, 0.1, 0.36 if s > 0 else -0.4, x + 0.03, 1.08, 0.385 if s > 0 else -0.425, 0xc08a4a)
    k.box('lamp', -2.34, 1.05, 0.39, 2.34, 1.075, 0.41, dim(WARM, 0.8))
    k.tube('metal', [(-2.3, 0.2, 0.42), (2.3, 0.2, 0.42)], 0.02, 0xc79a4a, 6)
    for i in range(5):
        x = -1.95 + i * 0.95
        bowl(k, x, 1.15, 0.2, (0xe8eef0, 0x2a6a8a, 0xc83a2a)[i % 3])
        k.tube('plain', [(x + 0.02, 1.235, 0.32), (x + 0.12, 1.25, 0.1)], 0.005, 0xc8a060, 4)
        k.tube('plain', [(x + 0.04, 1.235, 0.32), (x + 0.15, 1.25, 0.1)], 0.005, 0xc8a060, 4)
        k.cyl('plain', x + 0.42, 1.15, 0.0, 1.27, 0.035, (0xb02818, 0x3a2a20)[i % 2], 8)
        k.cyl('timber', x + 0.42, 1.15, -0.14, 1.25, 0.045, 0xb98a4a, 10)
        for q in range(4):
            k.tube('plain', [(x + 0.4 + q * 0.012, 1.2, -0.14), (x + 0.385 + q * 0.024, 1.36, -0.15 + q * 0.01)], 0.004, 0xd8b070, 3)
    return k


def lt_kitchen():
    """Stoves, pots and shelves along a wall: 5.4 wide, 0.8 deep, 1.9 high, its back at z -0.4."""
    k = Kit(940)
    k.box('plate', -2.6, 0, -0.34, 2.6, 0.1, 0.3, BLACK)
    k.box('metal', -2.7, 0.1, -0.4, 2.7, 0.88, 0.36, 0xa8b0b2, 0.012)
    k.box('metal', -2.7, 0.88, -0.4, 2.7, 0.94, 0.4, 0xc0c8ca, 0.01)
    k.box('metal', -2.7, 0.94, -0.4, 2.7, 1.9, -0.36, 0x98a0a2)
    for i in range(6):
        x = -2.7 + (i + 0.5) * 0.9
        k.box('metal', x - 0.42, 0.18, 0.36, x + 0.42, 0.8, 0.375, 0xb4bcbe, 0.006)
        k.tube('metal', [(x - 0.3, 0.72, 0.4), (x + 0.3, 0.72, 0.4)], 0.012, 0xd8dcde, 5)
    for i, (x, r, h) in enumerate(((-2.2, 0.24, 0.42), (-1.6, 0.2, 0.3), (-0.95, 0.26, 0.36), (1.95, 0.22, 0.34))):
        k.cyl('plate', x, 0.94, 0.02, 0.98, r * 0.9, BLACK, 12)
        k.lathe('metal', [(r, 0.98), (r, 0.98 + h), (r * 1.04, 1.0 + h)], 0xd0d6d8, 20, None, x, 0.02)
        k.cyl('plain', x, 0.96 + h, 0.02, 0.965 + h, r * 0.98, 0xc8a060 if i % 2 else 0x9a5a2a, 16, caps='t')
        for s in (-1, 1):
            k.tube('metal', [(x + s * r, 0.9 + h, -0.05), (x + s * (r + 0.05), 0.9 + h, 0.02), (x + s * r, 0.9 + h, 0.09)], 0.01, 0xb0b8ba, 5)
        for j in range(8):
            a = j / 8 * math.tau
            k.box('lamp', x + math.cos(a) * r * 0.7 - 0.012, 0.96, 0.02 + math.sin(a) * r * 0.7 - 0.012, x + math.cos(a) * r * 0.7 + 0.012, 0.978, 0.02 + math.sin(a) * r * 0.7 + 0.012, dim(BLUE, 0.9))
    k.box('timber', -0.4, 0.94, -0.28, 1.3, 0.98, 0.3, 0xd8b078, 0.006)
    for i in range(7):
        k.box('plain', -0.3 + i * 0.09, 0.98, -0.1, -0.24 + i * 0.09, 1.02, 0.16, (0x5a9a3a, 0xf0e8d0, 0xe06a2a)[i % 3], 0.008)
    for y in (1.36, 1.64):
        k.box('metal', -0.5, y, -0.36, 2.66, y + 0.02, -0.08, 0xb0b8ba)
        for i in range(12):
            x = -0.36 + i * 0.25
            if (i + round(y * 10)) % 4:
                for j in range(3):
                    k.lathe('plain', [(0.045, y + 0.02 + j * 0.03), (0.09, y + 0.07 + j * 0.03), (0.082, y + 0.07 + j * 0.03)], (0xe8eef0, 0x2a6a8a, 0xe8eef0)[(i + j) % 3], 10, None, x, -0.22)
            else:
                k.cyl('plain', x, y + 0.02, -0.22, y + 0.2, 0.05, (0xb03020, 0x3a6a3a, 0xd8a030)[i % 3], 9)
    # A shelf of light under the wall, and tickets of what somebody ordered.
    k.box('lamp', -2.66, 1.84, -0.36, 2.66, 1.88, -0.3, dim(0xffe8c0, 0.85))
    for i in range(6):
        k.box('plain', -2.3 + i * 0.27, 1.6 - (i % 2) * 0.02, -0.355, -2.14 + i * 0.27, 1.78, -0.35, 0xf4eeda)
    return k


def lt_table():
    """A table by the window with a bench on either side: 1.8 by 1.2, 0.9 high."""
    k = Kit(941)
    k.box('timber', -0.9, 0.84, -0.34, 0.9, 0.9, 0.34, 0xb8783a, 0.012, turn=1)
    for x in (-0.7, 0.7):
        k.box('timber', x - 0.05, 0, -0.26, x + 0.05, 0.84, 0.26, 0x6a3a20, 0.008)
    for s in (-1, 1):
        k.box('timber', -0.88, 0.44, s * 0.4, 0.88, 0.5, s * 0.6, 0x8a2a20, 0.01, turn=1)
        for x in (-0.7, 0.7):
            k.box('timber', x - 0.04, 0, s * 0.44, x + 0.04, 0.44, s * 0.56, 0x6a3a20)
    for i, (x, z) in enumerate(((-0.45, 0.16), (0.35, -0.14))):
        bowl(k, x, 0.9, z, (0xe8eef0, 0x2a6a8a)[i])
    k.cyl('plain', 0.0, 0.9, 0, 1.02, 0.034, 0xb02818, 8)
    k.cyl('timber', 0.1, 0.9, 0.05, 1.0, 0.04, 0xb98a4a, 9)
    return k


# ---- Out the back ----
def lt_bins():
    """Three bins on wheels: 1.8 by 1.4, 1.3 high."""
    k = Kit(942)
    k.whole = 0.86
    for i, x in enumerate((-0.6, 0, 0.6)):
        col = (0x2a6a48, 0x2f5a80, 0x54595c)[i]
        with k.at(x, 0, 0, (0.04, -0.06, 0.02)[i]):
            rows = [[(u * a, y, v * b) for u, v in ((-1, 1), (1, 1), (1, -1), (-1, -1), (-1, 1))] for y, a, b in ((0.1, 0.22, 0.5), (1.12, 0.285, 0.64))]
            k.loft('plain', rows, col, smooth=False, flip=False)
            k.box('plain', -0.295, 1.12, -0.66, 0.295, 1.17, 0.66, dim(col, 0.85), 0.01)
            k.loft('plain', [[(-0.29, 1.17, z), (0, 1.17 + h, z), (0.29, 1.17, z)] for z, h in ((0.66, 0.02), (0.3, 0.11), (-0.4, 0.12), (-0.66, 0.05))], dim(col, 0.95), smooth=False)
            k.box('plain', -0.12, 0.6, 0.55, 0.12, 0.8, 0.61, 0xd8dcd8)
            for z in (-0.45, 0.45):
                k.box('plate', -0.24, 0, z - 0.08, 0.24, 0.14, z + 0.08, BLACK)
    return k


def lt_transformer():
    """What feeds the neon: 1.8 by 2.6, 2.1 high, ribs all round, a warning on its doors."""
    k = Kit(943)
    k.whole = 0.75
    k.box('concrete', -0.9, 0, -1.3, 0.9, 0.16, 1.3, 0x8a8c88, 0.02)
    k.box('worn', -0.8, 0.16, -1.2, 0.8, 1.98, 1.2, TINT, 0.02)
    k.box('worn', -0.9, 1.98, -1.3, 0.9, 2.1, 1.3, TINT, 0.03)
    for s in (-1, 1):
        for i in range(12):
            z = -1.12 + i * 0.204
            k.box('worn', s * 0.8, 0.3, z - 0.025, s * 0.89, 1.86, z + 0.025, TINT)
        with k.at(0, 0, 0, 0 if s > 0 else math.pi):
            for x in (-0.38, 0.38):
                k.box('worn', x - 0.35, 0.26, 1.2, x + 0.35, 1.9, 1.225, TINT, 0.008)
                for j in range(5):
                    k.box('plate', x - 0.24, 1.45 + j * 0.07, 1.226, x + 0.24, 1.48 + j * 0.07, 1.228, BLACK)
            k.mesh('plain', [(-0.55, 0.86, 1.23), (-0.21, 0.86, 1.23), (-0.38, 1.16, 1.23)], [(0, 1, 2)], 0xf0c020)
            k.mesh('plain', [(-0.4, 0.98, 1.234), (-0.33, 0.98, 1.234), (-0.37, 0.89, 1.234), (-0.34, 1.02, 1.234), (-0.42, 1.0, 1.234), (-0.37, 1.1, 1.234)], [(0, 1, 5), (0, 2, 1)], BLACK)
            k.box('lamp', 0.3, 1.24, 1.226, 0.36, 1.3, 1.24, GREEN)
    k.grime(0.8, 0.5)
    return k


def lt_aircon():
    """A cooler on two brackets: 0.95 wide, 0.4 deep, 0.75 high, its middle 0, the wall at z 0."""
    k = Kit(944)
    k.whole = 0.82
    for x in (-0.36, 0.36):
        k.box('worn', x - 0.02, -0.4, 0, x + 0.02, -0.36, 0.46, IRON)
        k.beam('worn', (x, -0.62, 0.01), (x, -0.4, 0.4), 0.025, 0.025, IRON)
    k.box('worn', -0.47, -0.36, 0.06, 0.47, 0.36, 0.42, 0xd2d4cc, 0.02)
    with k.at(-0.1, 0, 0.42, 0, math.pi / 2):
        k.lathe('plate', [(0.3, 0.004), (0.0, 0.004)], 0x15181a, 18)
        k.lathe('worn', [(0.32, 0), (0.32, 0.03), (0.29, 0.03), (0.29, 0)], 0xb8bab2, 18)
        for i in range(3):
            k.lathe('worn', [(0.08 + i * 0.08, 0.02), (0.09 + i * 0.08, 0.02)], 0x9a9c96, 14)
        for i in range(4):
            with k.at(0, 0.012, 0, i * math.pi / 2):
                k.mesh('worn', [(0.03, 0, -0.03), (0.27, 0, -0.1), (0.27, 0.01, 0.06), (0.03, 0.01, 0.03)], [(3, 2, 1, 0)], 0x6a6e6c)
    for i in range(6):
        k.box('plate', 0.28, -0.24 + i * 0.08, 0.421, 0.42, -0.2 + i * 0.08, 0.424, 0x3a3e40)
    k.tube('plain', [(0.4, -0.3, 0.2), (0.4, -0.45, 0.12), (0.4, -0.9, 0.04), (0.4, -1.8, 0.04)], 0.016, 0xd8d4c8, 5)
    return k


def lt_vent():
    """A fat pipe up a wall from a kitchen, with bends and a hood: 7 high, the wall at z 0."""
    k = Kit(945)
    k.whole = 0.8
    for y in range(7):
        k.cyl('worn', 0, y * 0.95 + 0.4, 0.34, y * 0.95 + 1.33, 0.22, 0xaeb6b6, 12, caps='')
        k.lathe('worn', [(0.22, y * 0.95 + 1.3), (0.245, y * 0.95 + 1.32), (0.245, y * 0.95 + 1.36), (0.22, y * 0.95 + 1.38)], 0x8e9696, 12, None, 0, 0.34)
    k.box('worn', -0.3, 0.0, 0, 0.3, 0.5, 0.62, 0xa4acac, 0.02)
    k.tube('worn', [(0, 7.0, 0.34), (0, 7.3, 0.36), (0, 7.45, 0.55), (0, 7.45, 0.8)], 0.22, 0xaeb6b6, 12)
    for y in (1.6, 3.9, 6.1):
        k.box('worn', -0.26, y, 0, 0.26, y + 0.05, 0.4, IRON)
    return k


def lt_booth():
    """The attendant's cabin: 1.4 square, 2.4 high, a window on each side and a light on top."""
    k = Kit(946)
    k.whole = 0.9
    k.box('concrete', -0.7, 0, -0.7, 0.7, 0.14, 0.7, 0x8a8c88, 0.02)
    k.box('worn', -0.68, 0.14, -0.68, 0.68, 1.02, 0.68, TINT, 0.015)
    for x in (-1, 1):
        for z in (-1, 1):
            k.box('worn', x * 0.69, 1.0, z * 0.69, x * 0.6, 2.16, z * 0.6, TINT)
    k.box('worn', -0.7, 2.14, -0.7, 0.7, 2.4, 0.7, TINT, 0.03)
    k.box('plain', -0.5, 0.96, -0.5, 0.5, 1.02, 0.5, 0x3a4448)
    k.box('lamp', -0.4, 2.12, -0.4, 0.4, 2.14, 0.4, dim(0xf0f6e8, 0.8))
    k.box('plain', -0.2, 1.02, -0.3, 0.12, 1.3, -0.1, 0x202428)
    k.box('lamp', -0.17, 1.05, -0.1, 0.09, 1.27, -0.095, dim(TEAL, 0.4))
    for yaw in range(4):
        with k.at(0, 0, 0, yaw * math.pi / 2):
            k.box('glass', -0.6, 1.02, 0.64, 0.6, 2.14, 0.655, 0x88a8a8)
            k.box('worn', -0.6, 0.98, 0.62, 0.6, 1.04, 0.695, DARK)
            k.box('lamp', -0.62, 2.2, 0.701, 0.62, 2.34, 0.708, dim(GOLD, 0.42))
            words(k, 'PAY HERE', 0.1, 0, 2.27, 0.709, 0, 0x101418, 'plain', 'block', steps=1)
            for i in range(6):
                q = -0.6 + i * 0.2
                k.mesh('plain', [(q, 0.3, 0.684), (q + 0.1, 0.3, 0.684), (q + 0.2, 0.5, 0.684), (q + 0.1, 0.5, 0.684)], [(0, 1, 2, 3)], 0xf0c020 if i % 2 else BLACK)
    return k


def lt_barrier():
    """A gate for cars, its arm up: the box 0.35 square and 1 high, the arm 3 long and leaning away along x."""
    k = Kit(947)
    k.box('worn', -0.17, 0, -0.17, 0.17, 1.0, 0.17, 0xf0b020, 0.02)
    k.box('plate', -0.19, 0, -0.19, 0.19, 0.08, 0.19, BLACK)
    k.box('lamp', -0.1, 1.0, -0.06, 0.1, 1.06, 0.06, dim(RED, 0.9))
    with k.at(0, 0.88, 0.2, 0, 0, 1.25):
        for i in range(8):
            k.box('plain', i * 0.4 - 0.2, -0.045, -0.02, i * 0.4 + 0.2, 0.045, 0.02, 0xe8e4da if i % 2 else 0xd02a20)
        k.box('lamp', 2.9, -0.03, -0.03, 2.98, 0.03, 0.03, RED)
    return k


def lt_tube():
    """A strip lamp under a ceiling, 1.5 long along x, hanging from 0."""
    k = Kit(948)
    k.box('worn', -0.76, -0.06, -0.09, 0.76, 0, 0.09, 0xc8ccc8, 0.01)
    for z in (-0.045, 0.045):
        k.tube('lamp', [(-0.72, -0.085, z), (0.72, -0.085, z)], 0.02, TINT, 6)
    for x in (-0.74, 0.74):
        k.box('worn', x - 0.02, -0.11, -0.08, x + 0.02, 0, 0.08, 0x9aa09c)
    return k


def lt_pendant():
    """A lamp of folded paper on a long cord: hangs from 0 to -1.3. The map tints it."""
    k = Kit(949)
    k.tube('plain', [(0, 0, 0), (0, -0.92, 0)], 0.007, BLACK, 4)
    k.lathe('lamp', [(0.04, -0.9), (0.16, -0.94), (0.24, -1.08), (0.22, -1.2), (0.12, -1.28), (0.03, -1.3)], TINT, 14)
    for y, r in ((-0.96, 0.18), (-1.08, 0.243), (-1.2, 0.223)):
        k.lathe('plain', [(r, y - 0.005), (r + 0.004, y), (r, y + 0.005)], 0x5a2a18, 14)
    return k


# ---- What hangs on the walls ----
def flat(k, x, y, z, r, col, n=24, mat='plain', ry=None):
    """A disc of paint on a wall that looks toward +z."""
    k.mesh(mat, [(x, y, z)] + [(x + math.cos(a) * r, y + math.sin(a) * (ry or r), z) for a in (math.tau * i / n for i in range(n))], [(0, i + 1, (i + 1) % n + 1) for i in range(n)], col)


def band(k, x, y, z, r0, r1, col, a0=0.0, a1=math.tau, n=28, lean=0.0, squash=1.0, mat='plain'):
    """A flat ring or a piece of one, squashed and leaning if asked."""
    pts = []
    for i in range(n + 1):
        a = a0 + (a1 - a0) * i / n
        for r in (r0, r1):
            u, v = math.cos(a) * r, math.sin(a) * r * squash
            pts.append((x + u * math.cos(lean) - v * math.sin(lean), y + u * math.sin(lean) + v * math.cos(lean), z))
    k.mesh(mat, pts, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(n)], col)


def pixels(k, name, x, y, z, size, col, deep=0.03, mat='plain'):
    """One of the games' creatures as high as a man, each dot a tile on the wall."""
    rows = SPRITES[name]
    for j, row in enumerate(rows):
        for i, c in enumerate(row):
            if c == 'x':
                u, v = x + (i - 4) * size, y + (3 - j) * size
                k.box(mat, u + 0.012, v + 0.012, z, u + size - 0.012, v + size - 0.012, z + deep, col, 0, None, 'z0')


def nails(k, x, y):
    """Four nails that hold it, and a surface of ours: props.py keeps the paint of a prop that has one."""
    for u in (-x, x):
        for v in (-y, y):
            k.box('worn', u - 0.03, v - 0.03, 0, u + 0.03, v + 0.03, 0.02, IRON)


def stars(k, x0, y0, x1, y1, z, many, seed):
    r = random.Random(seed)
    for i in range(many):
        x, y, s, c = r.uniform(x0, x1), r.uniform(y0, y1), r.uniform(0.03, 0.09), r.choice((0xffe27a, 0xfff6e0, 0x8af0ff, 0xff8ad0))
        k.mesh('plain', [(x + math.cos(a) * (s * (2.2 if j % 2 == 0 else 0.7)), y + math.sin(a) * (s * (2.2 if j % 2 == 0 else 0.7)), z) for j, a in ((j, math.tau * j / 8) for j in range(8))], [tuple(range(8))], c)


def lt_mural_ring():
    """Painted on a wall, 5.8 by 3, its middle at 0: a planet with a ring, a small moon, a snail that eats stars."""
    k = Kit(970)
    flat(k, -1.2, 0, 0.01, 1.2, 0xff8a4a, 32)
    band(k, -1.2, 0, 0.014, 0.0, 1.2, 0xe8603a, -2.6, 0.5, 20)
    band(k, -1.2, 0, 0.018, 0.3, 0.52, 0xffb878, 1.0, 2.8, 12)
    for a0, a1, z in ((math.pi, math.tau, 0.024), (0, math.pi, 0.006)):
        band(k, -1.2, 0, z, 1.55, 1.75, 0xffe27a, a0, a1, 24, 0.32, 0.3)
        band(k, -1.2, 0, z, 1.8, 2.05, 0x3ae0d0, a0, a1, 24, 0.32, 0.3)
    flat(k, 0.75, 1.0, 0.01, 0.32, 0xc8b8ff, 20)
    flat(k, 0.85, 1.08, 0.014, 0.08, 0x9a86e0, 10)
    flat(k, 0.62, 0.9, 0.014, 0.11, 0x9a86e0, 10)
    pixels(k, 'snail', 2.05, -0.45, 0, 0.19, 0x3ae0d0)
    stars(k, -2.8, -1.45, 2.8, 1.5, 0.008, 16, 4)
    nails(k, 2.9, 1.55)
    return k


def lt_mural_rocket():
    """Painted on a wall, 5.8 by 3, its middle at 0: a rocket that leaves a trail of three colours round a moon."""
    k = Kit(971)
    flat(k, 1.7, 0.35, 0.01, 0.95, 0xffe27a, 32)
    for x, y, r in ((1.35, 0.7, 0.2), (2.05, 0.5, 0.14), (1.7, -0.1, 0.26), (1.15, 0.2, 0.1)):
        flat(k, x, y, 0.014, r, 0xe0b04a, 14)
    for i, c in enumerate((0xff4aa8, 0xff8a4a, 0x3ae0d0)):
        band(k, 0.2, -2.6, 0.012, 2.3 + i * 0.2, 2.48 + i * 0.2, c, 1.75, 2.75, 18)
    pixels(k, 'rocket', -0.1, 0.05, 0, 0.2, 0xfff6e0)
    pixels(k, 'fish', -2.0, 0.75, 0, 0.11, 0xff8ad0)
    stars(k, -2.8, -1.2, 2.8, 1.5, 0.008, 16, 9)
    nails(k, 2.9, 1.55)
    return k


def lt_scores():
    """The board with the best of the week, 2.2 by 1.5, its middle at 0, the wall at z 0."""
    k = Kit(972)
    k.box('plate', -1.1, -0.75, 0, 1.1, 0.75, 0.07, 0x1a1430, 0.015)
    k.box('lamp', -1.03, 0.42, 0.07, 1.03, 0.68, 0.078, dim(MAGENTA, 0.12))
    words(k, 'BEST OF THE WEEK', 0.11, 0, 0.55, 0.08, 0, 0xffe27a, 'lamp', 'block', steps=1)
    for i, (who, many, c) in enumerate((('GRANNY MO', '918 400', 0xffd040), ('TWO THUMBS', '902 150', 0x5af0e0), ('MISS CLAW', '877 700', 0xff7ac0), ('NIGHT BUS', '640 020', 0xc8b8ff), ('SOUP', '12', 0xc8b8ff))):
        y = 0.26 - i * 0.21
        words(k, str(i + 1), 0.09, -0.94, y, 0.08, 0, dim(c, 0.8), 'lamp', 'block', steps=1)
        words(k, who, 0.09, -0.3, y, 0.08, 0, dim(c, 0.8), 'lamp', 'block', steps=1)
        words(k, many, 0.09, 0.68, y, 0.08, 0, dim(c, 0.8), 'lamp', 'block', steps=1)
    return k


def lt_mirrorball():
    """A ball of small mirrors on a rod: hangs from 0 to -1.5."""
    k = Kit(973)
    k.tube('metal', [(0, 0, 0), (0, -0.9, 0)], 0.012, 0x9aa0a4, 5)
    n, rows = 16, 9
    for j in range(rows):
        a, b = math.pi * j / rows, math.pi * (j + 1) / rows
        for i in range(n):
            u, v, c = math.tau * i / n, math.tau * (i + 1) / n, (0xf4f6ff, 0xb8c0d8, 0xe0a8e8, 0x9ae0e8)[(i * 7 + j * 5) % 4]
            k.mesh('plain', [(math.sin(p) * math.cos(q) * 0.3, -1.2 + math.cos(p) * 0.3, math.sin(p) * math.sin(q) * 0.3) for p, q in ((a, u), (a, v), (b, v), (b, u))], [(0, 1, 2, 3)], c)
    return k


def lt_shelf():
    """A shelf over the dryers, 2.6 wide, 0.9 high, the wall at z 0: folded towels, boxes of soap, a plant that likes the damp."""
    k = Kit(974)
    r = random.Random(3)
    for y in (0.0, 0.48):
        k.box('timber', -1.3, y, 0, 1.3, y + 0.03, 0.32, 0xb8946a, 0.004)
        x = -1.22
        while x < 1.0:
            if r.random() < 0.5:
                w = 0.3
                for i in range(r.randint(2, 4)):
                    k.box('canvas', x + r.uniform(0, 0.02), y + 0.03 + i * 0.085, 0.03, x + w, y + 0.11 + i * 0.085, 0.29, r.choice((0xe8f0ec, 0x3ab0a8, 0xf0a0b8, 0xf0c860, 0x7a9ad0)), 0.03)
            else:
                w = 0.17
                k.box('plain', x, y + 0.03, 0.06, x + w, y + 0.31, 0.2, r.choice((0xd83a5a, 0x2a7ad0, 0xf0b030)), 0.004)
                k.box('plain', x + 0.02, y + 0.12, 0.2, x + w - 0.02, y + 0.23, 0.203, 0xfff6e0)
            x += w + 0.07
    for x in (-1.1, 1.1):
        k.beam('metal', (x, -0.22, 0.01), (x, 0.0, 0.28), 0.02, 0.02, 0x3a4448)
    return k


def lt_menu():
    """What there is to eat, 3.4 by 1.1, its middle at 0, the wall at z 0: three lit pictures of bowls and wooden tags in a row."""
    k = Kit(975)
    for i, (x, soup, top, name) in enumerate(((-1.15, 0xc8702a, 0x7ab84a, 'LONG NIGHT'), (0, 0xa83a1a, 0xf0c040, 'RED EYE'), (1.15, 0xe0c088, 0xe05a4a, 'EARLY BIRD'))):
        k.box('timber', x - 0.54, 0.02, 0, x + 0.54, 0.62, 0.05, 0x4a2418, 0.008)
        k.box('lamp', x - 0.5, 0.06, 0.05, x + 0.5, 0.58, 0.056, dim(0xffe0b0, 0.1))
        flat(k, x, 0.36, 0.06, 0.2, 0xf4efe4, 22)
        flat(k, x, 0.36, 0.063, 0.165, soup, 20)
        for j in range(5):
            band(k, x - 0.05 + j * 0.012, 0.35, 0.065, 0.05 + j * 0.016, 0.056 + j * 0.016, 0xf6e2a0, 0.6, 4.2, 8)
        flat(k, x + 0.07, 0.4, 0.067, 0.055, 0xfff6e0, 12)
        flat(k, x + 0.07, 0.4, 0.069, 0.026, 0xf0a020, 10)
        flat(k, x - 0.02, 0.26, 0.067, 0.035, top, 8)
        words(k, name, 0.06, x, 0.115, 0.06, 0, 0x5a1a10, 'plain', 'block', steps=1)
    k.tube('timber', [(-1.68, -0.08, 0.04), (1.68, -0.08, 0.04)], 0.018, 0x7a4a2a, 6)
    for i, name in enumerate(('DUMPLING', 'EGG', 'GREENS', 'EXTRA HOT', 'RICE', 'TEA', 'PICKLE', 'SEAWEED', 'MORE')):
        x = -1.52 + i * 0.38
        k.box('timber', x - 0.15, -0.5, 0.03, x + 0.15, -0.1, 0.05, 0xd8b078 if i % 3 else 0xb84a2a, 0.004)
        words(k, name, 0.05, x, -0.3, 0.052, 0, 0x2a1408 if i % 3 else 0xfff0d0, 'plain', 'block', wide=0.72, steps=1)
    return k


def poly(k, z, col, pts, mat='plain'):
    """A flat shape on the wall, its corners counted against the clock."""
    k.mesh(mat, [(x, y, z) for x, y in pts], [tuple(range(len(pts)))], col)


def lt_paint_moth():
    """Painted on a house, 7.6 by 5.4, its middle at 0, the wall at z 0: a blue moth before the moon."""
    k = Kit(976)
    flat(k, 0, 0.55, 0.004, 2.45, 0xf0d890, 40)
    flat(k, 0.7, 1.4, 0.006, 0.42, 0xdcbf74, 18)
    flat(k, -1.1, -0.4, 0.006, 0.3, 0xdcbf74, 16)
    for s in (-1, 1):
        def side(z, col, pts):
            poly(k, z, col, [(x * s, y) for x, y in (pts if s > 0 else pts[::-1])])
        # The hind wing, then the fore wing over it, each with a pale hem and an eye.
        side(0.010, 0x1c3a6a, [(0.1, 0.1), (0.6, -1.1), (1.3, -1.7), (2.1, -1.55), (2.5, -0.8), (2.2, 0.1), (1.0, 0.5)])
        side(0.013, 0x3a78c0, [(0.12, 0.1), (0.66, -0.98), (1.32, -1.5), (1.98, -1.38), (2.3, -0.76), (2.02, 0.04), (1.0, 0.42)])
        side(0.016, 0x1c3a6a, [(0.1, 0.2), (1.2, 0.0), (2.5, 0.0), (3.4, 0.7), (3.75, 1.9), (3.3, 2.4), (1.9, 1.9), (0.7, 1.2), (0.1, 0.8)])
        side(0.019, 0x4a98dc, [(0.14, 0.28), (1.2, 0.12), (2.44, 0.13), (3.24, 0.78), (3.56, 1.88), (3.24, 2.22), (1.94, 1.76), (0.76, 1.1), (0.14, 0.74)])
        side(0.022, 0x8ad0f0, [(1.5, 0.4), (2.4, 0.42), (3.0, 0.98), (3.2, 1.7), (2.2, 1.5), (1.5, 0.98)])
        for x, y, r in ((2.35, 1.0, 0.34), (1.55, -0.72, 0.28)):
            flat(k, x * s, y, 0.025, r, 0xf4f0e0, 18)
            flat(k, x * s, y, 0.028, r * 0.72, 0xd8405a, 16)
            flat(k, x * s, y, 0.031, r * 0.36, 0x141c30, 12)
        band(k, 0.42 * s, 0.98, 0.034, 0.5, 0.56, 0x1c2840, *((2.0, 3.4) if s > 0 else (-0.3, 1.14)), 10)
    flat(k, 0, 0.2, 0.034, 0.22, 0x1c2840, 18, ry=1.0)
    flat(k, 0, 0.95, 0.037, 0.2, 0x2a3c5c, 14)
    words(k, 'OPEN TILL THE BIRDS', 0.44, 0, -2.4, 0.004, 0, 0x2a4a6a, 'plain', 'block', steps=1)
    nails(k, 3.7, 2.6)
    return k


def lt_column():
    """The pillar in the middle of the market: 1.3 square, 2.7 high. A stone foot, on each side a lit sheet (a map, two bills, the hours), and a clock with four faces on top."""
    k = Kit(983)
    ink, frame = 0x14202c, 0x1c6a68
    k.box('concrete', -0.65, 0, -0.65, 0.65, 0.42, 0.65, 0xb8b4aa, 0.03)
    k.box('worn', -0.6, 0.42, -0.6, 0.6, 2.06, 0.6, frame, 0.02)
    k.box('worn', -0.65, 2.02, -0.65, 0.65, 2.18, 0.65, frame, 0.02)
    k.box('worn', -0.42, 2.18, -0.42, 0.42, 2.66, 0.42, ink, 0.03)
    k.box('worn', -0.5, 2.64, -0.5, 0.5, 2.7, 0.5, frame, 0.02)
    for s in (-1, 1):
        for t in (-1, 1):
            k.box('worn', s * 0.65, 0.42, t * 0.65, s * 0.57, 2.04, t * 0.57, frame, 0.012)
    for i in range(4):
        with k.at(yaw=i * math.pi / 2):
            k.box('lamp', -0.55, 2.06, 0.651, 0.55, 2.14, 0.656, dim(0xff3a8a if i % 2 else 0x20d0c0, 0.7))
            flat(k, 0, 2.42, 0.424, 0.21, 0xf4ecd8, 24)
            for h in range(12):
                a = h * math.pi / 6
                k.box('plain', math.sin(a) * 0.175 - 0.008, 2.42 + math.cos(a) * 0.175 - 0.008, 0.426, math.sin(a) * 0.175 + 0.008, 2.42 + math.cos(a) * 0.175 + 0.008, 0.428, ink)
            poly(k, 0.43, ink, [(-0.012, 2.42), (0.012, 2.42), (0.07, 2.52), (0.052, 2.53)])
            poly(k, 0.432, ink, [(-0.009, 2.415), (0.009, 2.425), (-0.075, 2.565), (-0.09, 2.555)])
    # What is printed on a sheet lets the lamp behind it through in its own colour.
    lit = lambda c: dim(c, 0.4)
    # The town as a plan: houses between the lanes, the canal, the line with its stops, and where one stands.
    k.box('lamp', -0.53, 0.52, 0.602, 0.53, 1.96, 0.61, lit(0xd4e0d2))
    block = lambda x0, y0, x1, y1, c, z=0.611, cut=0.02: poly(k, z, lit(c), [(x0 + cut, y0), (x1 - cut, y0), (x1, y0 + cut), (x1, y1 - cut), (x1 - cut, y1), (x0 + cut, y1), (x0, y1 - cut), (x0, y0 + cut)], 'lamp')
    block(-0.53, 1.76, 0.53, 1.96, ink, cut=0.0)
    words(k, 'LOWTOWN', 0.125, 0, 1.86, 0.613, 0, lit(0xfff4dc), 'lamp', 'block', steps=1)
    poly(k, 0.611, lit(0x3a86a8), [(-0.53, 0.86), (-0.3, 0.84), (-0.08, 0.92), (0.2, 0.9), (0.53, 0.98), (0.53, 1.03), (0.2, 0.95), (-0.08, 0.97), (-0.3, 0.89), (-0.53, 0.91)], 'lamp')
    house, shop, park = 0x8a9a9c, 0xd8782e, 0x5c9a4c
    for x0, y0, x1, y1, c in (
        (-0.5, 1.58, -0.34, 1.73, house), (-0.31, 1.62, -0.14, 1.73, shop), (-0.11, 1.62, 0.08, 1.73, house), (0.11, 1.58, 0.28, 1.73, park), (0.31, 1.62, 0.5, 1.73, house),
        (-0.5, 1.4, -0.34, 1.55, shop), (-0.31, 1.4, -0.18, 1.59, house), (0.18, 1.4, 0.28, 1.55, house), (0.31, 1.4, 0.38, 1.59, shop), (0.41, 1.4, 0.5, 1.59, house),
        (-0.5, 1.07, -0.38, 1.23, house), (-0.35, 1.07, -0.18, 1.23, park), (0.18, 1.1, 0.34, 1.23, shop), (0.37, 1.12, 0.5, 1.23, house),
        (-0.5, 0.71, -0.33, 0.81, house), (-0.3, 0.71, -0.12, 0.81, house), (-0.09, 0.71, 0.1, 0.87, shop), (0.13, 0.71, 0.3, 0.86, house), (0.33, 0.71, 0.5, 0.9, park)):
        block(x0, y0, x1, y1, c)
    block(-0.14, 1.09, 0.14, 1.58, 0xf0c24a)
    poly(k, 0.6125, lit(0xc8285e), [(-0.53, 1.285), (0.53, 1.285), (0.53, 1.335), (-0.53, 1.335)], 'lamp')
    for x in (-0.42, -0.24, 0.24, 0.42):
        flat(k, x, 1.31, 0.614, 0.016, lit(0xffffff), 8, 'lamp')
    flat(k, 0, 1.31, 0.6145, 0.062, lit(0xffffff), 18, 'lamp')
    flat(k, 0, 1.31, 0.616, 0.042, lit(0xe02a2a), 16, 'lamp')
    words(k, 'YOU ARE HERE', 0.062, 0, 0.61, 0.611, 0, lit(0xb8242a), 'lamp', 'block', steps=1)
    with k.at(yaw=math.pi / 2):
        k.box('lamp', -0.53, 0.52, 0.602, 0.53, 1.96, 0.61, lit(0x4a2470))
        flat(k, 0, 1.38, 0.612, 0.36, lit(0xffc24a), 28, 'lamp')
        flat(k, 0.12, 1.45, 0.614, 0.3, lit(0x4a2470), 28, 'lamp')
        for x, y in ((-0.4, 1.8), (0.4, 1.02), (0.3, 1.82), (-0.42, 1.06)):
            flat(k, x, y, 0.612, 0.018, lit(0xffffff), 6, 'lamp')
        words(k, 'ALL NIGHT', 0.135, 0, 0.84, 0.612, 0, lit(0xffe6b0), 'lamp', 'block', wide=0.86, steps=1)
        words(k, 'TILL THE FIRST TRAIN', 0.055, 0, 0.66, 0.612, 0, lit(0x7af0e0), 'lamp', 'block', steps=1)
    with k.at(yaw=math.pi):
        k.box('lamp', -0.53, 0.52, 0.602, 0.53, 1.96, 0.61, lit(0xe8d6ae))
        for i, (day, hours) in enumerate((('FISH', '9 - 4'), ('FRUIT', '8 - 2'), ('TOYS', '7 - 1'), ('SOUP', 'ALWAYS'))):
            k.box('lamp', -0.47, 1.4 - i * 0.22, 0.611, 0.47, 1.57 - i * 0.22, 0.613, lit((0x2a8a9a, 0x5a9a3a, 0x8a4ab8, 0xc8402a)[i]))
            words(k, day, 0.085, -0.25, 1.485 - i * 0.22, 0.614, 0, lit(0xffffff), 'lamp', 'block', steps=1)
            words(k, hours, 0.065 if len(hours) > 5 else 0.08, 0.25, 1.485 - i * 0.22, 0.614, 0, lit(0xffffff), 'lamp', 'block', steps=1)
        words(k, 'OPEN', 0.17, 0, 1.78, 0.611, 0, lit(0xb0302a), 'lamp', 'block', steps=1)
    with k.at(yaw=-math.pi / 2):
        k.box('lamp', -0.53, 0.52, 0.602, 0.53, 1.96, 0.61, lit(0x14808e))
        for i in range(5):
            r = 0.44 - i * 0.075
            flat(k, 0, 1.36, 0.612 + i * 0.002, r, lit((0xff4a8a, 0xffe6d0)[i % 2]), 26, 'lamp')
        words(k, 'RING THE BELL', 0.092, 0, 0.8, 0.612, 0, lit(0xffffff), 'lamp', 'block', wide=0.9, steps=1)
        words(k, 'WIN A FISH', 0.075, 0, 0.64, 0.612, 0, lit(0xffd24a), 'lamp', 'block', steps=1)
    k.grime(0.4, 0.5)
    return k


def lt_paint_bowl():
    """Painted on a house, 7.6 by 5.4, its middle at 0, the wall at z 0: a bowl of noodles as big as a car, and good advice."""
    k = Kit(977)
    flat(k, 0, 0.4, 0.004, 2.5, 0xf0a840, 40)
    for i in range(4):
        band(k, -1.2 + i * 0.7, 1.75 + (i % 2) * 0.25, 0.007, 0.3, 0.42, 0xf8e8c8, -1.4, 1.4, 12)
        band(k, -1.2 + i * 0.7 + 0.02, 1.05 + (i % 2) * 0.25, 0.007, 0.3, 0.42, 0xf8e8c8, 1.75, 4.5, 12)
    # The bowl: half a disc on a foot, a stripe of waves, soup in its mouth.
    n = 24
    poly(k, 0.010, 0xb83022, [(-2.5, 0.3)] + [(math.cos(a) * 2.5, 0.3 + math.sin(a) * 2.1) for a in (math.pi + math.pi * i / n for i in range(n + 1))][1:])
    poly(k, 0.009, 0x7a1c18, [(-0.9, -2.05), (0.9, -2.05), (0.9, -1.6), (-0.9, -1.6)])
    flat(k, 0, 0.3, 0.013, 2.5, 0xf4ead8, 36, ry=0.5)
    flat(k, 0, 0.3, 0.016, 2.3, 0xc8702a, 36, ry=0.4)
    for i in range(9):
        band(k, -1.0 + i * 0.13, 0.24 + (i % 3) * 0.04, 0.019, 0.42, 0.48, 0xf8e0a0, 0.2, 2.9, 12, squash=0.5)
    flat(k, 1.1, 0.36, 0.022, 0.5, 0xfdf6e6, 20, ry=0.2)
    flat(k, 1.12, 0.37, 0.025, 0.22, 0xf09a20, 14, ry=0.1)
    for x in (-1.9, -1.55, 0.5):
        flat(k, x, 0.3, 0.022, 0.16, 0x5a9a40, 10, ry=0.08)
    for i in range(9):
        band(k, -1.92 + i * 0.48, -0.62, 0.013, 0.17, 0.24, 0xf4d070, 0.0, math.pi, 10)
    for x, lean in ((0, 0.0), (0.28, 0.06)):
        poly(k, 0.028, 0x5a2a18, [(0.5 + x, 0.45), (0.62 + x, 0.42), (3.2 + x + lean, 2.5), (3.08 + x + lean, 2.56)])
    words(k, 'EAT NOW.  SLEEP LATER.', 0.4, 0, -2.42, 0.004, 0, 0xb83022, 'plain', 'block', steps=1)
    nails(k, 3.7, 2.6)
    return k


def lt_tanks():
    """Live fish for sale: a rack of six lit tanks, 2 wide, 0.8 deep and 1.9 high, seen from both sides. A stone foot, wet at the bottom."""
    k = Kit(991)
    rnd = k.rnd
    k.box('concrete', -1, 0, -0.4, 1, 0.3, 0.4, 0xa8aca6, 0.02)
    for y in (0.3, 1.02, 1.74):
        k.box('worn', -1, y, -0.4, 1, y + 0.08, 0.4, 0x1f3a44, 0.01)
    for x in (-0.97, -0.33, 0.33, 0.97):
        for z in (-0.365, 0.365):
            k.box('worn', x - 0.03, 0.3, z - 0.03, x + 0.03, 1.82, z + 0.03, 0x1f3a44)
    k.box('worn', -1.002, 1.82, -0.36, 1.002, 1.9, 0.36, 0x14262e, 0.02)
    # The game's glass is dark: only the ends have some, the fronts stay open.
    for x in (-0.985, 0.985):
        k.box('glass', x - 0.006, 0.38, -0.34, x + 0.006, 1.74, 0.34, 0x9adfe0)
    for i in range(6):
        x, y, card = -0.65 + (i % 3) * 0.65, 0.38 + (i // 3) * 0.72, ('3 A BAG', 'LUCKY', '5 EACH', 'BIG ONES', 'SHY', '2 A BAG')[i]
        for s in (1, -1):
            with k.at(yaw=0 if s > 0 else math.pi):
                u, w = x * s, 0.05 + 0.0165 * len(card)
                tank(k, rnd, i, u, y)
                k.box('lamp', u - 0.27, y + 0.625, 0.1, u + 0.27, y + 0.64, 0.3, dim(0xd8fff4, 0.8))
                k.box('timber', u - w, y - 0.07, 0.401, u + w, y + 0.01, 0.41, 0xf2ead0)
                words(k, card, 0.04, u, y - 0.03, 0.411, 0, 0xb0302a, 'plain', 'block', steps=1)
    k.grime(0.5, 0.5)
    return k


def tank(k, rnd, i, u, y):
    """What is in a tank, 0.65 wide and 0.6 high, its glass at z 0.34. It lights itself: the lamp hangs over it, and what is further back drowns in the colour of the water."""
    water, wide, back, front = lin((0x1a9aae, 0x2a6ad0, 0x14a07c, 0x2a7ec8, 0x12a090, 0x3a58c8)[i]), 0.325, 0.02, 0.335
    high = lambda b: max(0.0, min(1.0, (b - y) / 0.6))

    def lit(col, b, z, much=1.0):
        """Paint at a height and a depth in the water."""
        far = 0.62 * (1 - (z - back) / (front - back)) ** 1.3
        sun = 0.2 + 0.62 * high(b) ** 1.4
        return tuple((c * (1 - far) * much + w * far * 0.7) * sun for c, w in zip(col, water))

    def sheet(pts, n, cols):
        """A net of `n` columns, row by row from the bottom."""
        k.mesh('lamp', pts, [(q, q + 1, q + n + 2, q + n + 1) for j in range(len(pts) // (n + 1) - 1) for q in range(j * (n + 1), j * (n + 1) + n)], cols=cols)

    # The water at the back, with shafts of light in it, and the walls between two tanks.
    n, m = 12, 5
    pts = [(u - wide + 2 * wide * a / n, y + 0.6 * b / m, back) for b in range(m + 1) for a in range(n + 1)]
    sheet(pts, n, [tuple(w * (0.1 + 0.62 * high(p[1]) ** 1.5 * (0.75 + 0.6 * max(0, math.sin((p[0] - u + (p[1] - y) * 0.35) * 23 + i)))) for w in water) for p in pts])
    for e in (-1, 1):
        if abs(u + e * wide) < 0.9:
            q = [(u + e * (wide - 0.004), y + 0.6 * b, z) for b in (0, 0.5, 1) for z in ((back, front) if e > 0 else (front, back))]
            sheet(q if e < 0 else [q[j ^ 1] for j in range(6)], 1, [tuple(w * (0.07 + 0.3 * high(p[1]) ** 1.4) for w in water) for p in (q if e < 0 else [q[j ^ 1] for j in range(6)])])
    # Gravel, heaped toward the back, with stones on it.
    sand = lin((0xd8c090, 0xa890c8, 0xe8e0d0)[i % 3])
    n = 8
    rise = [[y + 0.035 + 0.075 * (1 - j / 3) + rnd.uniform(-0.01, 0.014) for _ in range(n + 1)] for j in range(4)]
    pts = [(u - wide + 2 * wide * a / n, y if j == 4 else rise[j][a], back + (front - back) * min(j, 3) / 3) for j in range(4, -1, -1) for a in range(n + 1)]
    sheet(pts, n, [tuple(c * (0.55 if j == 4 else 1.0) for c in lit(sand, y + 0.22, p[2], rnd.uniform(0.7, 1.25))) for p, j in zip(pts, (j for j in range(4, -1, -1) for _ in range(n + 1)))])
    for j in range(3):
        a, z, r = u + rnd.uniform(-0.24, 0.24), rnd.uniform(0.12, 0.27), rnd.uniform(0.03, 0.055)
        ring = [(a + math.cos(t / 7 * math.tau) * r * 1.3, y + 0.07 + math.sin(t / 7 * math.tau) * r * (0.9 if t < 4 else 0.4), z) for t in range(7)]
        stone = lin(rnd.choice((0x6a7078, 0x8a7a68, 0x5a5a6a)))
        k.mesh('lamp', ring, [tuple(range(7))], cols=[lit(stone, p[1] + (p[1] - y - 0.07) * 6, z) for p in ring])
    # Weed: tufts of blades that lean with the current.
    for j in range(5):
        a, z, c = u - 0.26 + j * 0.13 + rnd.uniform(-0.03, 0.03), rnd.uniform(0.06, 0.26), lin((0x2f9a3a, 0x86c83a, 0xc8483a, 0x3aa86a)[(i + j * j) % 4])
        for _ in range(3):
            h, lean, thick, at = rnd.uniform(0.14, 0.42), rnd.uniform(-0.09, 0.09), rnd.uniform(0.008, 0.014), a + rnd.uniform(-0.03, 0.03)
            pts = [(at + lean * t * t + 0.012 * math.sin(t * 6 + at * 40) + e * thick * (1 - t ** 3), y + 0.06 + h * t, z + 0.004 * e) for t in (0, 0.35, 0.7, 1) for e in (-1, 1)]
            sheet(pts, 1, [lit(c, p[1] + 0.12, z, 0.45 + 0.9 * (p[1] - y - 0.06) / h) for p in pts])
    # Fish of one or two kinds to a tank, all of a shoal the same way.
    kinds = (0xff7a2a, 0xffd23a, 0xff4a7a, 0xf4f0e4, 0x5ae8f0, 0xe03a2a)
    big, shoal = i == 3, rnd.choice((-1, 1))
    for j in range(4 if big else 8):
        L, way, c = rnd.uniform(0.075, 0.095) if big else rnd.uniform(0.034, 0.056), shoal if rnd.random() < 0.8 else -shoal, lin(kinds[(i + (j % 2) * 3) % 6])
        a, b, z = u + rnd.uniform(-0.22, 0.22), y + 0.17 + 0.36 * ((j * 0.38 + rnd.uniform(0, 0.12)) % 1), 0.08 + (front - 0.1) * j / (4 if big else 8)
        tilt = rnd.uniform(-0.25, 0.25)

        def part(pts, d, paint):
            """`paint` gives colour and brightness for a spot on the fish: -1 is its belly, 1 its back."""
            p = [(a + way * (p * math.cos(tilt) - q * math.sin(tilt)) * L, b + (p * math.sin(tilt) + q * math.cos(tilt)) * L) for p, q in pts]
            cols = [lit(*((lambda col, much: (col, b, z, much))(*paint(q, r)))) for q, r in pts]
            order = range(len(p)) if way > 0 else range(len(p) - 1, -1, -1)
            k.mesh('lamp', [(p[o][0], p[o][1], z + d) for o in order], [tuple(range(len(p)))], cols=[cols[o] for o in order])
        pale = tuple(min(1, v * 0.5 + 0.5) for v in c)
        fin = lambda p, q: (pale, 0.75)
        part([(-0.75, 0.02), (-1.25, 0.42), (-1.08, 0), (-1.25, -0.42)][::-1], -0.001, fin)
        part([(0.25, 0.34), (-0.1, 0.62), (-0.45, 0.5), (-0.5, 0.18)], -0.002, fin)
        part([(0.1, -0.34), (-0.4, -0.18), (-0.36, -0.52)][::-1], -0.002, fin)
        body = [(1, 0.02), (0.72, 0.24), (0.3, 0.38), (-0.2, 0.32), (-0.82, 0.08), (-0.82, -0.06), (-0.2, -0.32), (0.3, -0.36), (0.74, -0.2)]
        part(body, 0, lambda p, q: (c if q > -0.1 else pale, 1.35 if q > 0.2 else 0.9 if q > -0.1 else 0.62))
        if (i + j % 2 * 3) % 6 in (0, 3, 5):
            part([(0.42, 0.36), (0.28, 0.38), (0.24, -0.36), (0.38, -0.35)], 0.001, lambda p, q: (lin(0xfff8ec if (i + j % 2 * 3) % 6 != 3 else 0xe84a2a), 1.0))
        flat(k, a + way * L * 0.66, b + L * 0.08 + math.sin(tilt) * L * 0.66 * 1, z + 0.002, L * 0.11, 0x050608, 6, 'lamp')
    # Air comes up in one corner.
    for j in range(7):
        flat(k, u + (0.2 if i % 2 else -0.2) + 0.012 * math.sin(j * 2.3), y + 0.13 + j * 0.062, 0.2, 0.004 + 0.0011 * j, lit(lin(0xd8f8ff), y + 0.3 + j * 0.05, 0.3), 5, 'lamp')
    # The surface, from above and as a bright line at the glass.
    top = [(u - wide, y + 0.6, front), (u + wide, y + 0.6, front), (u + wide, y + 0.6, back), (u - wide, y + 0.6, back)]
    k.mesh('lamp', top, [(0, 1, 2, 3)], tuple(w * 0.5 + 0.03 for w in water))
    k.mesh('lamp', [(u - wide, y + 0.592, front), (u + wide, y + 0.592, front), (u + wide, y + 0.6, front), (u - wide, y + 0.6, front)], [(0, 1, 2, 3)], dim(0xd8fff4, 0.4))


if __name__ == '__main__':
    main({f.__name__: f for f in (lt_cabs, lt_cabpair, lt_cabtrio, lt_pushers, lt_prizes, lt_washers, lt_dryers, lt_folding, lt_noodlebar, lt_kitchen, lt_table, lt_bins, lt_transformer, lt_aircon, lt_vent, lt_booth, lt_barrier, lt_tube, lt_pendant, lt_mural_ring, lt_mural_rocket, lt_scores, lt_mirrorball, lt_shelf, lt_menu, lt_paint_moth, lt_paint_bowl, lt_column, lt_tanks)})
