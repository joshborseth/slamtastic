"""Halden's station: what the walls of the hall wear outside and in, its glass roof, the clocks, the platform's roof, the goods shed and the clock tower.

Everything is written where it stands on the map. blender -b --factory-startup -P tools/kit/halden_station.py -- [name ...]
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import Kit, main  # noqa: E402
from snow import icicles, quilt  # noqa: E402

TINT, STONE, PALE, IRON, BRASS, GREEN, GLOW, DIAL, WOOD, DARK = 0xffffff, 0xbfc4c6, 0xe6e4dc, 0x2b3a38, 0xc09a4e, 0x2c4d44, 0xffd49a, 0xfff0d2, 0x8a5a36, 0x1d2224
# The openings of the front, as in shared/maps/halden.house.ts: along it, and from where to where up.
DOORS, SIGHTS = [(-1.8, 1, 1, 3.8), (4.4, 6.4, 1, 3.8)], [(-7, -5.4, 2, 3.4), (2, 3.6, 2, 3.4)]
CAFE = [(8.7, 10.3, 2, 3.3), (11.1, 13, 1, 3.6)]
ABOVE = [(-6.6, -4.8, 5.6, 7.4), (-3.4, -1.6, 5.6, 7.4), (0.4, 2.2, 5.6, 7.4), (4.2, 6, 5.6, 7.4)]
TOP, Z0, Z1 = 9, -21, -9.5


def jambs(k, hole, z, out=0.07, col=STONE, sill=True, mat='ashlar'):
    """Stones up both sides of an opening, long and short by turns, and a sill under a window. The wall's face is at z and looks toward +z."""
    x0, x1, y0, y1 = hole
    n = max(3, round((y1 - y0) / 0.38))
    for i in range(n):
        a, b = y0 + (y1 - y0) * i / n, y0 + (y1 - y0) * (i + 1) / n
        w = 0.3 if i % 2 else 0.2
        k.box(mat, x0 - w, a + 0.006, z, x0, b - 0.006, z + out, col, 0.015)
        k.box(mat, x1, a + 0.006, z, x1 + w, b - 0.006, z + out, col, 0.015)
    if sill and y0 > 1.3:
        k.box(mat, x0 - 0.34, y0 - 0.16, z, x1 + 0.34, y0, z + out + 0.08, col, 0.02)


def lintel(k, hole, z, out=0.08, col=STONE, mat='ashlar', high=0.34):
    """Wedges over an opening, the middle one proud."""
    x0, x1, _, y1 = hole
    n = 7
    for i in range(n):
        lean = (i - n / 2) * 0.05, (i + 1 - n / 2) * 0.05
        a, b = x0 - 0.1 + (x1 - x0 + 0.2) * i / n, x0 - 0.1 + (x1 - x0 + 0.2) * (i + 1) / n
        o, h = (out + 0.05, high + 0.08) if i == n // 2 else (out, high)
        q = [(a + 0.005, y1), (b - 0.005, y1), (b - 0.005 + lean[1], y1 + h), (a + 0.005 + lean[0], y1 + h)]
        pts = [(x, y, z + o) for x, y in q] + [(x, y, z) for x, y in q]
        k.mesh(mat, pts, [(0, 1, 2, 3), (1, 5, 6, 2), (4, 0, 3, 7), (3, 2, 6, 7), (5, 1, 0, 4)], col)


def round_top(k, x0, x1, y, z, out=0.08, col=STONE, mat='ashlar', lit=TINT, ring=0.26, bars=5):
    """A half round over an opening: glass between iron spokes under a ring of stones."""
    r, x, n = (x1 - x0) / 2, (x0 + x1) / 2, 9
    p = lambda a, q, zz: (x - math.cos(a) * q, y + math.sin(a) * q, zz)
    for i in range(n):
        a, b = math.pi * i / n + 0.006, math.pi * (i + 1) / n - 0.006
        o, rr = (out + 0.05, r + ring + 0.08) if i == n // 2 else (out, r + ring)
        q = [p(a, r, z + o), p(b, r, z + o), p(b, rr, z + o), p(a, rr, z + o), p(a, r, z), p(b, r, z), p(b, rr, z), p(a, rr, z)]
        k.mesh(mat, q, [(0, 1, 2, 3), (6, 7, 3, 2), (4, 5, 1, 0), (7, 4, 0, 3), (5, 6, 2, 1)], col)
    fan = [(x, y, z + 0.012)] + [p(math.pi * i / 16, r, z + 0.012) for i in range(17)]
    k.mesh('lamp', fan, [(0, i + 2, i + 1) for i in range(16)], lit)
    for i in range(1, bars + 1):
        a = math.pi * i / (bars + 1)
        k.beam('worn', p(a, 0.2 * r, z + 0.03), p(a, r, z + 0.03), 0.035, 0.03, IRON)
    for q in (0.2 * r, 0.62 * r, r - 0.02):
        k.tube('worn', [p(math.pi * i / 12, q, z + 0.03) for i in range(13)], 0.02, IRON, 4, caps=False)
    k.box('worn', x0, y - 0.0, z, x1, y + 0.05, z + 0.06, IRON)


def quoins(k, x, y0, y1, z, s, col=STONE, mat='ashlar', out=0.06):
    """Big stones up a corner at x. `s` says on which side of it the wall is: 1 toward +x."""
    n = round((y1 - y0) / 0.46)
    for i in range(n):
        a, b = y0 + (y1 - y0) * i / n, y0 + (y1 - y0) * (i + 1) / n
        w = 0.62 if i % 2 else 0.4
        k.box(mat, x - s * out, a + 0.008, z - 0.3, x + s * w, b - 0.008, z + out, col, 0.02)


def cornice(k, x0, x1, y, z, col=PALE, mat='plaster', teeth=True, ends=True):
    """A stepped moulding under a roof's edge, 0.45 high and as deep."""
    e = 0.0 if not ends else 0.12
    k.box(mat, x0 - e * 0.4, y, z - 0.1, x1 + e * 0.4, y + 0.1, z + 0.1, col, 0.012)
    k.box(mat, x0 - e, y + 0.22, z - 0.1, x1 + e, y + 0.34, z + 0.3, col, 0.015)
    k.box(mat, x0 - e * 1.6, y + 0.34, z - 0.1, x1 + e * 1.6, y + 0.45, z + 0.42, col, 0.02)
    if teeth:
        n = round((x1 - x0) / 0.36)
        for i in range(n):
            x = x0 + (x1 - x0) * (i + 0.5) / n
            k.box(mat, x - 0.08, y + 0.1, z, x + 0.08, y + 0.22, z + 0.2, col, skip='kt')


def dial(k, x, y, z, r, lit=TINT, rim=BRASS, bars=0x1a1c1e):
    """A clock's face that looks toward +z: it shines, with bars for the hours."""
    n = 36
    k.mesh('lamp', [(x, y, z)] + [(x + math.cos(a) * r, y + math.sin(a) * r, z) for a in (i / n * math.tau for i in range(n))], [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)], lit)
    for i in range(60):
        a, big = i / 60 * math.tau, i % 5 == 0
        w, r0, r1 = (0.034 if i % 15 == 0 else 0.022, 0.72, 0.93) if big else (0.008, 0.88, 0.93)
        c, s = math.cos(a), math.sin(a)
        q = [(x + c * r * rr - s * w * r * t, y + s * r * rr + c * w * r * t, z + 0.004) for rr, t in ((r0, -1), (r1, -1), (r1, 1), (r0, 1))]
        k.mesh('plain', q, [(0, 1, 2, 3)], bars)
    with k.at(x, y, z, 0, math.pi / 2):
        k.lathe('metal', [(r * 1.1, -0.12), (r * 1.1, 0.0), (r * 1.07, 0.07), (r * 1.07, 0.07), (r * 0.98, 0.05), (r * 0.98, 0.05), (r * 0.98, -0.04)], rim, 36)


def station():
    """The hall's front and its western side, the cafe, and the goods between: all the stonework that stands proud of the walls."""
    k = Kit(51)
    k.light, k.whole = True, 0.8
    z = Z1
    # A plinth of rough blocks between the doors.
    for a, b in ((-8, -1.8), (1, 4.4), (6.4, 8), (8, 11.1), (13, 14)):
        k.box('ashlar', a + (0.3 if a in (1, 6.4, 13) else 0), 1, z, b - (0.3 if b in (-1.8, 4.4, 11.1) else 0), 1.55, z + 0.07, STONE, 0.02)
        k.box('ashlar', a + (0.3 if a in (1, 6.4, 13) else 0), 1.55, z, b - (0.3 if b in (-1.8, 4.4, 11.1) else 0), 1.62, z + 0.1, PALE, 0.02)
    for h in DOORS + SIGHTS + CAFE:
        jambs(k, h, z)
        lintel(k, h, z)
    for h in ABOVE:
        jambs(k, h, z)
        round_top(k, h[0], h[1], h[3], z)
    # Between the floors, and pilasters up to the frieze.
    k.box('ashlar', -8.05, 4.72, z, 8.05, 4.98, z + 0.14, PALE, 0.03)
    k.box('ashlar', -8.03, 5.2, z, 8.03, 5.3, z + 0.09, PALE, 0.02)
    for x in (-4.1, -0.6, 3.2):
        k.box('ashlar', x - 0.26, 5.3, z, x + 0.26, 8.3, z + 0.1, PALE, 0.02)
        k.box('ashlar', x - 0.34, 8.12, z, x + 0.34, 8.3, z + 0.16, PALE, 0.02)
    quoins(k, -8, 1, 8.3, z, 1)
    quoins(k, 8, 5.2, 8.3, z, -1)
    k.box('plaster', -8.04, 8.3, z, 8.04, 8.86, z + 0.05, PALE)
    cornice(k, -8, 8, 8.86, z)
    # The name of the place in brass, left and right of the clock.
    for x, words in ((-5.2, 'HALDEN'), (4.0, 'HALDEN')):
        k.text(words, 0.36, x, 8.58, z + 0.06, 0, 0x5a4426, 'metal', 1, 0.0, wide=1.25)
        k.text(words, 0.36, x, 8.585, z + 0.075, 0, BRASS, 'metal', 1, 0.0, wide=1.25)
    # The clock stands on the cornice between two volutes, under a round gable.
    cx, cy = -0.6, 10.75
    k.box('ashlar', cx - 1.75, 9.3, z - 0.5, cx + 1.75, 9.62, z + 0.3, PALE, 0.03)
    k.box('ashlar', cx - 1.5, 9.62, z - 0.45, cx + 1.5, 11.6, z + 0.12, STONE, 0.03)
    rim = [(cx + math.cos(a) * 1.72, 11.3 + math.sin(a) * 1.05) for a in (math.pi * i / 14 for i in range(15))]
    for depth, col, grow in ((0.12, STONE, 0.86), (0.34, PALE, 1.0)):
        q = [(cx + (x - cx) * grow, 11.3 + (y - 11.3) * grow) for x, y in rim]
        if grow < 1:
            k.mesh('ashlar', [(x, y, z + depth) for x, y in q], [tuple(range(15))], col)
        else:
            inner = [(cx + (x - cx) * 0.86, 11.3 + (y - 11.3) * 0.86) for x, y in rim]
            k.loft('ashlar', [[(x, y, z - 0.5) for x, y in q], [(x, y, z + depth) for x, y in q], [(x, y, z + depth) for x, y in inner], [(x, y, z + 0.1) for x, y in inner]], col, smooth=False)
    for s in (-1, 1):
        k.box('ashlar', cx + s * 1.5 - 0.24, 9.62, z - 0.45, cx + s * 1.5 + 0.24, 11.32, z + 0.22, PALE, 0.03)
        k.box('ashlar', cx + s * 1.62 - 0.32, 11.3, z - 0.5, cx + s * 1.62 + 0.32, 11.46, z + 0.36, PALE, 0.03)
        curl = [(cx + s * (1.8 + 1.5 * t), 9.3 + 1.55 * (1 - t) ** 2.2 + 0.12 * math.sin(t * 6)) for t in (i / 10 for i in range(11))]
        front = [(x, y, z + 0.1) for x, y in curl] + [(cx + s * 3.3, 9.3, z + 0.1), (cx + s * 1.8, 9.3, z + 0.1)]
        k.mesh('ashlar', front, [tuple(range(13)) if s < 0 else tuple(range(13))[::-1]], STONE)
        k.mesh('ashlar', [(x, y, z - 0.3) for x, y, _ in front], [tuple(range(13)) if s > 0 else tuple(range(13))[::-1]], STONE)
        k.loft('ashlar', [[(x, y, z - 0.3) for x, y in curl], [(x, y, z + 0.12) for x, y in curl]], PALE, flip=s > 0)
    dial(k, cx, cy, z + 0.14, 1.12)
    quilt(k, cx - 1.7, cx + 1.7, z - 0.5, z + 0.3, lambda x, zz: 11.3 + 1.05 * max(0, 1 - ((x - cx) / 1.74) ** 2) ** 0.5, 0.2, 31, 0.35)
    for a, b, s in ((-8.1, cx - 3.3, 4), (cx + 3.3, 8.1, 5)):
        quilt(k, a, b, z - 0.4, z + 0.36, lambda x, zz: 9.3, 0.22, s, 0.5)
    icicles(k, (-8.1, 9.2, z + 0.42), (8.1, 9.2, z + 0.42), 90, 0.2, 9)
    # The cafe's own front: a dark band with its name, a striped edge of snow over it.
    k.box('worn', 8.15, 3.98, z, 13.95, 4.62, z + 0.1, GREEN, 0.02, 0.85)
    k.text('CAFE  CORVIN', 0.34, 11.05, 4.3, z + 0.105, 0, BRASS, 'metal', 1, wide=1.15)
    cornice(k, 8.1, 14, 4.75, z, teeth=False)
    quoins(k, 14, 1, 4.7, z, -1)
    # The side toward the gap, and the back wall of the gap.
    with k.at(-8, 0, 0, -math.pi / 2):
        for h in ((-18.4, -16.4, 1, 3.5), (-13.5, -11.7, 4.6, 7)):
            jambs(k, h, 0, sill=False)
            lintel(k, h, 0)
        cornice(k, -21, Z1, 8.86, 0)
        k.box('ashlar', -21, 5.2, 0, -13.8, 5.3, 0.08, PALE, 0.02)
        icicles(k, (-21, 9.2, 0.42), (-9.6, 9.2, 0.42), 50, 0.2, 12)
    # Tall windows high up on both short sides, over the cafe's roof and over the stairs.
    for side, yaw, rows in ((8, math.pi / 2, (18.6, 15.25, 11.9)), (-8, -math.pi / 2, (-19.2, -16.4))):
        with k.at(side, 0, 0, yaw):
            for m in rows:
                h = (m - 0.75, m + 0.75, 5.75, 7.15)
                k.box('lamp', h[0], h[2], 0, h[1], h[3], 0.015, TINT, skip='lrtbk')
                for t in (-0.25, 0.25):
                    k.box('worn', m + t - 0.02, h[2], 0, m + t + 0.02, h[3], 0.045, IRON)
                for y in (6.2, 6.68):
                    k.box('worn', h[0], y - 0.02, 0, h[1], y + 0.02, 0.04, IRON)
                jambs(k, h, 0)
                round_top(k, h[0], h[1], h[3], 0)
    with k.at(8, 0, 0, math.pi / 2):
        cornice(k, 9.6, 21, 8.86, 0)
        icicles(k, (9.6, 9.2, 0.42), (21, 9.2, 0.42), 50, 0.2, 14)
    # Down from the gutters.
    for x in (-7.7, 7.75):
        k.tube('worn', [(x, 8.8, z + 0.3), (x, 8.5, z + 0.14), (x, 1.1, z + 0.14)], 0.055, IRON, 8, 0.6)
    k.grime(0.6, 0.72, 1.0)
    return k


def arc(z):
    """How high the glass roof is over the hall."""
    t = (z - (Z0 + Z1) / 2) / ((Z1 - Z0) / 2)
    return TOP + 0.35 + 3.3 * math.sqrt(max(0, 1 - t * t * 0.985))


def vault():
    """The hall's roof: six iron arches, bars between them, clear glass that is only bars, and snow where it still lies."""
    k = Kit(52)
    k.whole = 0.75
    xs, m = [-7.9, -4.74, -1.58, 1.58, 4.74, 7.9], 12
    zs = [Z0 + 0.1 + (Z1 - Z0 - 0.2) * (1 - math.cos(math.pi * i / m)) / 2 for i in range(m + 1)]
    edge = [(z, arc(z)) for z in zs]
    for x in xs:
        deep = 0.62
        low = [(z * 0.94 + (Z0 + Z1) / 2 * 0.06, y - deep) for z, y in edge]
        for a, b in zip(edge, edge[1:]):
            k.beam('worn', (x, a[1], a[0]), (x, b[1], b[0]), 0.16, 0.08, GREEN)
        for a, b in zip(low, low[1:]):
            k.beam('worn', (x, a[1], a[0]), (x, b[1], b[0]), 0.12, 0.07, GREEN)
        for i in range(m):
            k.beam('worn', (x, edge[i][1], edge[i][0]), (x, low[i + 1][1], low[i + 1][0]), 0.05, 0.05, GREEN, caps=False)
            k.beam('worn', (x, edge[i + 1][1], edge[i + 1][0]), (x, low[i + 1][1], low[i + 1][0]), 0.05, 0.05, GREEN, caps=False)
        # Its foot, on a bracket at the wall, and the tie across.
        k.tube('worn', [(x, 8.95, Z0 + 0.5), (x, 8.95, Z1 - 0.5)], 0.022, IRON, 6)
        for z, s in ((Z0 + 0.4, 1), (Z1 - 0.4, -1)):
            k.beam('worn', (x, 7.7, z), (x, 8.95, z + s * 0.75), 0.1, 0.1, GREEN)
            k.box('worn', x - 0.11, 7.5, z - 0.05, x + 0.11, 9.35, z + 0.12, GREEN, 0.01)
    for z, y in edge[1:-1]:
        k.beam('worn', (-7.9, y + 0.03, z), (7.9, y + 0.03, z), 0.07, 0.1, GREEN)
    for j in range(5):
        for t in (1, 2, 3):
            x = xs[j] + (xs[j + 1] - xs[j]) * t / 4
            for a, b in zip(edge, edge[1:]):
                k.beam('worn', (x, a[1] + 0.05, a[0]), (x, b[1] + 0.05, b[0]), 0.035, 0.04, 0x52635e, caps=False)
    # Snow: all of the lowest rows, and patches higher up. From below it lets a little light through.
    for j in range(5):
        for i in range(m):
            rim = min(i, m - 1 - i)
            if not (rim == 0 or (rim == 1 and k.rnd.random() < 0.8) or k.rnd.random() < (0.45 if i < m / 2 else 0.12)):
                continue
            x0, x1, a, b = xs[j] + 0.04, xs[j + 1] - 0.04, edge[i], edge[i + 1]
            n = 5
            rows = []
            for u in range(n + 1):
                x = x0 + (x1 - x0) * u / n
                rows.append([(x, a[1] + (b[1] - a[1]) * v + 0.07 + (0.16 + 0.05 * k.rnd.random()) * math.sin(math.pi * min(1, max(0, v))) ** 0.5 * (0.5 if u in (0, n) else 1), a[0] + (b[0] - a[0]) * v) for v in (0, 0.12, 0.5, 0.88, 1)])
            k.loft('snow', rows)
            k.mesh('lamp', [(x0, a[1] + 0.055, a[0]), (x1, a[1] + 0.055, a[0]), (x1, b[1] + 0.055, b[0]), (x0, b[1] + 0.055, b[0])], [(0, 1, 2, 3)], TINT)
    # The round ends: spokes on a ring, open between.
    for x in (-7.8, 7.8):
        mid = (Z0 + Z1) / 2
        k.box('worn', x - 0.08, 9.0, Z0 + 0.4, x + 0.08, 9.14, Z1 - 0.4, GREEN)
        for i in range(1, m):
            z, y = edge[i]
            k.beam('worn', (x, 9.1, mid + (z - mid) * 0.3), (x, y, z), 0.05, 0.06, GREEN, caps=False)
        for f in (0.5, 0.78):
            k.tube('worn', [(x, 9.1 + (y - 9.1) * f, mid + (z - mid) * f) for z, y in edge], 0.025, GREEN, 5, caps=False)
    icicles(k, (-7.8, 9.3, Z1 - 0.3), (7.8, 9.3, Z1 - 0.3), 30, 0.16, 3)
    return k


def hall():
    """Inside the hall: pillars and beams of the gallery with its iron railing, the board of departures, pilasters, and a painted arch over the stairs."""
    k = Kit(53)
    k.light, k.whole = True, 0.8
    lo, hi = 4.3, 4.6
    # The edge of the gallery, and its railing: thin iron with a brass rail.
    k.box('ashlar', -7.6, lo - 0.14, -14.62, 5.42, hi + 0.02, -14.44, PALE, 0.02)
    k.box('ashlar', 5.36, lo - 0.14, -20.6, 5.5, hi + 0.02, -14.44, PALE, 0.02)
    for a, b, ax in ((-7.6, 5.44, 'x'), (-18.9, -14.46, 'z')):
        at = (lambda t, y: (t, y, -14.46)) if ax == 'x' else (lambda t, y: (5.44, y, t))
        k.tube('metal', [at(a, 5.62), at(b, 5.62)], 0.032, BRASS, 8)
        for y in (4.72, 5.42):
            k.beam('worn', at(a, y), at(b, y), 0.03, 0.03, IRON, caps=False)
        n = round((b - a) / 0.62)
        for i in range(n):
            t0, t1 = a + (b - a) * i / n, a + (b - a) * (i + 1) / n
            k.beam('worn', at(t0, hi), at(t0, 5.6), 0.03, 0.03, IRON, caps=False)
            mid, w = (t0 + t1) / 2, (t1 - t0) / 2
            k.tube('worn', [at(mid + math.cos(q) * w * 0.7, 5.07 + math.sin(q) * 0.3) for q in (c / 10 * math.tau for c in range(10))], 0.011, IRON, 4, caps=False, closed=True)
            k.beam('worn', at(t0, 4.75), at(t1, 5.4), 0.014, 0.014, IRON, caps=False)
            k.beam('worn', at(t1, 4.75), at(t0, 5.4), 0.014, 0.014, IRON, caps=False)
    # Pillars: stone below, a carved head, brackets under the beam.
    for x in (-1.2, 1.8, 5.2):
        k.box('ashlar', x - 0.26, 1, -14.58, x + 0.26, 1.35, -14.06, PALE, 0.02)
        k.box('ashlar', x - 0.23, 3.85, -14.55, x + 0.23, 3.95, -14.09, PALE, 0.02)
        k.box('ashlar', x - 0.29, 4.08, -14.61, x + 0.29, 4.18, -14.03, PALE, 0.02)
        for s in (-1, 1):
            k.beam('worn', (x + s * 0.2, 3.6, -14.32), (x + s * 0.85, 4.28, -14.32), 0.05, 0.08, IRON)
            k.tube('worn', [(x + s * (0.2 + 0.36 * (1 - math.cos(q))), 3.75 + 0.42 * math.sin(q), -14.32) for q in (0, 0.4, 0.8, 1.2, 1.5)], 0.02, IRON, 5, caps=False)
    # Beams under the gallery, with a boarded ceiling.
    for x in (-6.1, -4.3, -2.6, -1.2, 0.3, 1.8, 3.5, 5.2, 6.8):
        k.box('worn', x - 0.06, lo - 0.16, -14.44, x + 0.06, lo, -9.95, GREEN, skip='tfk')
    # Pilasters and a moulding along the back and the short walls, up to the feet of the roof.
    for x in (-6.4, -1.58, 1.58):
        for y0, y1, w, o in ((1, 1.5, 0.34, 0.14), (1.5, 7.3, 0.26, 0.09), (7.3, 7.55, 0.36, 0.16)):
            k.box('ashlar', x - w, y0, -20.6, x + w, y1, -20.6 + o, PALE, 0.02)
    k.box('ashlar', -7.6, 7.55, -20.6, 7.6, 7.75, -20.4, PALE, 0.02)
    k.box('ashlar', -7.6, 7.55, -10.1, 7.6, 7.75, -9.9, PALE, 0.02)
    for s, a, b in ((-1, -20.6, -9.9), (1, -20.6, -9.9)):
        x = s * 7.6
        k.box('ashlar', min(x, x - s * 0.2), 7.55, a, max(x, x - s * 0.2), 7.75, b, PALE, 0.02)
        for z in ((-15.6, -11.0) if s < 0 else (-18.2, -13.4)):
            k.box('ashlar', min(x, x - s * 0.1), 1, z - 0.26, max(x, x - s * 0.1), 7.55, z + 0.26, PALE, 0.02)
    # Blind arches on the back wall over the stairs, painted with the line the trains take.
    x = -4
    if x:
        q = [(x + math.cos(a) * 1.7, 5.2 + math.sin(a) * 1.5) for a in (math.pi * i / 14 for i in range(15))]
        k.mesh('plaster', [(px, py, -20.585) for px, py in [(x + 1.7, 2.6), *q, (x - 1.7, 2.6)]], [tuple(range(17))], 0x9fb8bf)
        # Peaks in three colours, one before the other.
        for col, base, tops, o in ((0xdfe9ec, 3.4, ((-1.6, 4.6), (-0.9, 5.7), (-0.3, 5.0), (0.5, 6.1), (1.2, 5.1), (1.6, 4.9)), 0.004), (0x7f9aa6, 3.0, ((-1.6, 4.2), (-1.0, 4.9), (-0.2, 4.1), (0.7, 4.8), (1.6, 4.0)), 0.007), (0x2f5a50, 2.62, ((-1.65, 3.3), (-0.6, 3.75), (0.3, 3.3), (1.1, 3.8), (1.65, 3.2)), 0.010)):
            pts = [(x + tops[0][0], base, -20.585 + o), *((x + a, b, -20.585 + o) for a, b in tops), (x + tops[-1][0], base, -20.585 + o)]
            k.mesh('plaster', pts, [tuple(range(len(pts)))[::-1]], col)
            if base > 2.62:
                k.mesh('plaster', [(x + tops[0][0], 2.62, -20.585 + o), (x + tops[-1][0], 2.62, -20.585 + o), (x + tops[-1][0], base, -20.585 + o), (x + tops[0][0], base, -20.585 + o)], [(0, 1, 2, 3)], col)
        k.text('CORVIN PASS', 0.3, x, 2.95, -20.57, 0, 0xf2e8c8, 'plaster', 1, wide=1.1)
        for i in range(14):
            a, b = math.pi * i / 14, math.pi * (i + 1) / 14
            k.beam('ashlar', (x + math.cos(a) * 1.78, 5.2 + math.sin(a) * 1.58, -20.55), (x + math.cos(b) * 1.78, 5.2 + math.sin(b) * 1.58, -20.55), 0.16, 0.12, PALE)
        for s in (-1, 1):
            k.box('ashlar', x + s * 1.78 - 0.08, 2.5, -20.6, x + s * 1.78 + 0.08, 5.2, -20.48, PALE, 0.01)
        k.box('ashlar', x - 1.95, 2.42, -20.6, x + 1.95, 2.56, -20.44, PALE, 0.02)
    # The board of departures hangs from the gallery's edge: rows of letters that flap.
    x0, x1, y0, y1, z = -3.9, -1.5, 4.72, 5.98, -14.5
    k.box('worn', x0, y0, z - 0.14, x1, y1, z - 0.02, DARK, 0.02, 0.9)
    k.box('worn', x0 - 0.05, y1 - 0.02, z - 0.18, x1 + 0.05, y1 + 0.06, z + 0.02, BRASS, 0.01, 0.9)
    k.box('worn', x0 - 0.05, y0 - 0.06, z - 0.18, x1 + 0.05, y0 + 0.02, z + 0.02, BRASS, 0.01, 0.9)
    lines = (('07:42', 'LOWER VALLEY', '1'), ('08:05', 'CORVIN PASS', '2'), ('08:30', 'GLACIER', '-'), ('09:14', 'NORTHGATE', '1'), ('09:50', 'LAKE LINE', '2'))
    with k.at(0, 0, 2 * z - 0.16, math.pi):
        k.text('DEPARTURES', 0.13, -(x0 + x1) / 2, y1 - 0.12, z, 0, 0xf0c050, 'plain', 1, 0.0)
        for i, row in enumerate(lines):
            y = y1 - 0.33 - i * 0.2
            k.box('worn', -x1 + 0.06, y - 0.085, z - 0.012, -x0 - 0.06, y + 0.085, z - 0.004, 0x2a2f31, whole=1, skip='k')
            for word, x in zip(row, (-x1 + 0.12, -x1 + 0.62, -x0 - 0.2)):
                k.text(word, 0.095, x, y, z, 0, 0xf2efe4 if i != 2 else 0xe0604a, 'plain', 1, 0.0, 'left', 0.92)
    k.grime(0.5, 0.75, 1.0)
    return k


MODELS = {'hd_station': station, 'hd_vault': vault, 'hd_hall': hall}
if __name__ == '__main__':
    main(MODELS)
