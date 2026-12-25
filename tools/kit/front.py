"""The gun room of the fort: the place behind the menus. A vault open to the sea, a terrace in front of it, and what stands inside.

blender -b --factory-startup -P tools/kit/front.py -- [name ...]
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import Kit, TILE, V, fbm, lin, main  # noqa: E402

TILE.update(fort=2.8, sandstone=2.5, flag=3.6, timber=2.1, cloth=0.6)
# Half the width of the room, where its vault begins, how much higher it goes.
WIDE, SPRING, RISE = 3.6, 2.05, 2.55
# The end wall and the arch in it.
END, THICK, HOLE, FOOT = -4.5, 1.1, 2.1, 1.95
BACK, EDGE = 6.4, -10.2
# Walls go this far below the floor, so no light shows under them.
SUNK = -0.08
STONE, IRON = 0xd4d2dc, 0x2a2724


def vault(x):
    return SPRING + RISE * math.sqrt(max(0, 1 - (x / WIDE) ** 2))


def arch(x):
    return FOOT + math.sqrt(max(0, HOLE ** 2 - x * x))


def tone(c, k, warm=0):
    r, g, b = lin(c) if isinstance(c, int) else c
    return r * k * (1 + warm), g * k, b * k * (1 - warm)


def sheet(k, mat, at, uv, ns, nt, col, flip=False):
    """A skin over s and t from 0 to 1. `at` gives places, `uv` metres on the surface, `col` the paint at a place."""
    tile, pts, uvs, cols = TILE[mat], [], [], []
    for j in range(nt + 1):
        for i in range(ns + 1):
            p = at(i / ns, j / nt)
            pts.append(p)
            u = uv(i / ns, j / nt)
            uvs.append((u[0] / tile, u[1] / tile))
            cols.append(col(p))
    w = ns + 1
    faces = [(j * w + i, j * w + i + 1, j * w + i + w + 1, j * w + i + w) for j in range(nt) for i in range(ns)]
    k.mesh(mat, pts, [f[::-1] for f in faces] if flip else faces, 0x808080, None, True, uvs, None, cols)


def block(k, mat, c, soft, col, jit=0.0, skip=()):
    """One dressed stone between eight corners c[i][j][l], with worn edges and its own piece of the picture. `skip` names the faces
    nobody sees by axis and end: (0, 1) is the one at i = 1."""
    r, tile = k.rnd, TILE[mat]
    c = [[[V(*c[i][j][l]) + V(r.uniform(-jit, jit), r.uniform(-jit, jit), r.uniform(-jit, jit)) for l in (0, 1)] for j in (0, 1)] for i in (0, 1)]
    pts, uvs, ix = [], [], {}
    off = {(a, s): (r.random() * 9, r.random() * 9) for a in range(3) for s in (0, 1)}
    for i in (0, 1):
        for j in (0, 1):
            for l in (0, 1):
                me, idx = c[i][j][l], (i, j, l)
                ways = [c[1 - i][j][l] - me, c[i][1 - j][l] - me, c[i][j][1 - l] - me]
                for a in range(3):
                    b, d = [x for x in range(3) if x != a]
                    p = me + ways[b].normalized() * min(soft, ways[b].length / 3) + ways[d].normalized() * min(soft, ways[d].length / 3)
                    # Its two edges on this face, measured from the corner where both begin.
                    lu, lv = ways[b].length, ways[d].length
                    o = off[a, idx[a]]
                    ix[i, j, l, a] = len(pts)
                    pts.append(p)
                    uvs.append(((o[0] + (lu if idx[b] else 0)) / tile, (o[1] + (lv if idx[d] else 0)) / tile))
    mid = sum((V(*p) for p in pts), V(0, 0, 0)) / len(pts)

    def out(q):
        a, b, d = (V(*pts[i]) for i in q[:3])
        return q if (b - a).cross(d - a).dot(sum((V(*pts[i]) for i in q), V(0, 0, 0)) / len(q) - mid) > 0 else q[::-1]
    faces = []
    for a in range(3):
        b, d = [x for x in range(3) if x != a]
        for s in (0, 1):
            q = []
            for u, w in ((0, 0), (1, 0), (1, 1), (0, 1)):
                n = [0, 0, 0]
                n[a], n[b], n[d] = s, u, w
                q.append(ix[(*n, a)])
            if (a, s) not in skip:
                faces.append(out(q))
    for a, b in ((0, 1), (0, 2), (1, 2)):
        o = 3 - a - b
        for u in (0, 1):
            for w in (0, 1):
                n0, n1 = [0, 0, 0], [0, 0, 0]
                n0[a] = n1[a] = u
                n0[b] = n1[b] = w
                n1[o] = 1
                faces.append(out([ix[(*n0, a)], ix[(*n1, a)], ix[(*n1, b)], ix[(*n0, b)]]))
    for i in (0, 1):
        for j in (0, 1):
            for l in (0, 1):
                faces.append(out([ix[i, j, l, a] for a in range(3)]))
    k.mesh(mat, pts, faces, col, uv=uvs)


def cube(x0, y0, z0, x1, y1, z1):
    return [[[(x, y, z) for z in (z0, z1)] for y in (y0, y1)] for x in (x0, x1)]


def stones(k, x0, y0, z0, x1, y1, z1, long, along='x', soft=0.022, col=STONE, gap=-0.008):
    """A row of dressed stones. They reach a little into each other: only their worn edges make the joint, and nothing shines through."""
    a0, a1 = (x0, x1) if along == 'x' else (z0, z1) if along == 'z' else (y0, y1)
    n = max(1, round((a1 - a0) / long))
    cuts = [a0] + [a0 + (a1 - a0) * (i + k.rnd.uniform(-0.12, 0.12)) / n for i in range(1, n)] + [a1]
    for p, q in zip(cuts, cuts[1:]):
        b = dict(x0=x0, y0=y0, z0=z0, x1=x1, y1=y1, z1=z1)
        b[along + '0'], b[along + '1'] = p + gap / 2, q - gap / 2
        ax = 'xyz'.index(along)
        block(k, 'sandstone', cube(**b), soft, tone(col, k.rnd.uniform(0.74, 1.08), k.rnd.uniform(-0.03, 0.06)), 0.004, ((ax, 0), (ax, 1), (1, 0)))


def round_arch(k, half, foot, deep, z0, z1, n, col=STONE, high=None, soft=0.022, skip=0.0):
    """Wedges in a half circle (or a half ellipse `high` metres tall) from foot to foot."""
    high = half if high is None else high
    p = lambda a, o: (math.cos(a) * (half + o), foot + math.sin(a) * (high + o))
    for i in range(n):
        a, b = math.pi * i / n - 0.002, math.pi * (i + 1) / n + 0.002
        key = i == n // 2
        o0, o1 = (-0.02, deep + 0.07) if key else (0, deep)
        z = 0.035 if key else k.rnd.uniform(-0.006, 0.01)
        c = [[[(*p(t, o), y) for y in (z0 - z, z1 + z)] for o in (o0, o1)] for t in (a, b)]
        block(k, 'sandstone', c, soft, tone(col, k.rnd.uniform(0.76, 1.1), k.rnd.uniform(-0.03, 0.06)), 0.004, ((0, 0), (0, 1), (1, 1)))


def aged(seed, wet=0.0, soot=()):
    """Paint for old walls: darker at the foot, patches of tone, green where it is damp, black above lamps."""
    n, m = fbm(seed), fbm(seed + 7)

    def f(p):
        x, y, z = p
        a, b = n(x * 0.9 + z * 0.7, y * 0.9), m(z * 0.5 - x * 0.4, y * 1.7)
        k = 0.92 + 0.16 * a + 0.08 * b
        k *= 1 - 0.42 * max(0, 1 - max(0, y) / 0.9) ** 1.6
        for q, r in soot:
            d = math.hypot(x - q[0], (z - q[2]), max(0, q[1] - y) * 3, (y - q[1]) * 0.35 if y > q[1] else 0)
            k *= 1 - 0.55 * max(0, 1 - d / r) ** 1.4
        g = wet * max(0, 1 - y / 1.6) * max(0, 0.5 + b)
        return k * (0.64 - 0.22 * g), k * (0.75 + 0.02 * g), k * (0.96 - 0.42 * g), 1
    return f


def pillow(k, x, y, z, yaw, long=0.56, high=0.17, deep=0.32, col=0x9c8b66, roll=0.0):
    """A sandbag that has lain under others."""
    n, m, r = 14, 9, k.rnd
    f, tint = fbm(r.randrange(10 ** 6)), tone(col, r.uniform(0.75, 1.1), r.uniform(-0.04, 0.05))
    sg = lambda v, e: math.copysign(abs(v) ** e, v)
    pts, uv = [], []
    for j in range(m + 1):
        b = -math.pi / 2 + math.pi * j / m
        for i in range(n + 1):
            a = math.tau * i / n
            u, w, h = sg(math.cos(b), 0.55) * sg(math.cos(a), 0.6), sg(math.cos(b), 0.55) * sg(math.sin(a), 0.6), sg(math.sin(b), 0.7)
            s = 1 + 0.035 * f(u * 3 + h, w * 3)
            sag = 1 - 0.22 * abs(u) ** 3
            pts.append((u * long / 2 * s, (h * high / 2 * sag + 0.008 * f(u * 5, w * 5 + h)), w * deep / 2 * s))
            uv.append((i / n * 1.4, j / m * 0.5))
    w = n + 1
    with k.at(x, y + high / 2, z, yaw, 0, roll):
        k.mesh('cloth', pts, [(j * w + i, (j + 1) * w + i, (j + 1) * w + i + 1, j * w + i + 1) for j in range(m) for i in range(n)], tint, None, True, uv)
        # The tied end.
        k.tube('cloth', [(long / 2 * 0.93, 0, 0), (long / 2 * 1.02, 0.005, 0.0), (long / 2 * 1.16, 0.012, 0.01)], [0.05, 0.018, 0.045], tint, 7, None, False)


def bags(k, x, z, yaw, rows, across=3):
    with k.at(x, 0, z, yaw):
        for j in range(rows):
            n = across - (j % 2)
            for i in range(n):
                pillow(k, (i - (n - 1) / 2) * 0.55 + k.rnd.uniform(-0.03, 0.03), j * 0.155, k.rnd.uniform(-0.03, 0.03), k.rnd.uniform(-0.09, 0.09) + (math.pi if k.rnd.random() < 0.5 else 0), roll=k.rnd.uniform(-0.03, 0.03))


def plank(k, x0, y0, z0, x1, y1, z1, col=0x9a8872, along='x', soft=0.006):
    """A board with the grain along it: the boards of the picture stand upright, so it is turned for the others."""
    c = tone(col, k.rnd.uniform(0.72, 1.12), k.rnd.uniform(-0.04, 0.06))
    r = k.rnd.uniform(0, 5)
    size = {'x': x1 - x0, 'y': y1 - y0, 'z': z1 - z0}[along]
    a, b = {'x': (y1 - y0, z1 - z0), 'y': (x1 - x0, z1 - z0), 'z': (x1 - x0, y1 - y0)}[along]
    # Built upright, then laid down.
    from mathutils import Matrix
    turn = {'y': Matrix.Identity(3), 'x': Matrix(((0, 1, 0), (1, 0, 0), (0, 0, -1))), 'z': Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))}[along]
    mid = V((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
    old = k.m
    k.m = k.m @ Matrix.Translation(mid) @ turn.to_4x4() @ Matrix.Translation(V(-r, -r, 0))
    k.box('timber', r - a / 2, r - size / 2, -b / 2, r + a / 2, r + size / 2, b / 2, c, soft)
    k.m = old


def niche(k, side, z0, z1, foot, rise, deep, seed):
    """An arched recess in a side wall. Its rim is dressed stone."""
    x, half, mid = side * WIDE, (z1 - z0) / 2, (z0 + z1) / 2
    paint = aged(seed, 0.3)
    top = lambda z: foot + rise * math.sqrt(max(0, 1 - ((z - mid) / half) ** 2))
    z = lambda s: mid - half * math.cos(s * math.pi)
    # Back, then the skin of the hole from one foot over the top to the other.
    sheet(k, 'fort', lambda s, t: (x + side * deep, SUNK + (top(z(s)) - SUNK) * t, z(s)), lambda s, t: (z(s), top(z(s)) * t), 16, 6, paint, side < 0)
    path = [(z0, foot * i / 4 if i else SUNK) for i in range(4)] + [(z(i / 14), top(z(i / 14))) for i in range(15)] + [(z1, foot * (3 - i) / 4 if i < 3 else SUNK) for i in range(4)]
    run = [0]
    for a, b in zip(path, path[1:]):
        run.append(run[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
    n = len(path) - 1
    sheet(k, 'fort', lambda s, t: (x + side * deep * t, path[round(s * n)][1], path[round(s * n)][0]), lambda s, t: (run[round(s * n)], deep * t), n, 2, paint, side > 0)
    m = 11
    for i in range(m):
        a, b = math.pi * i / m - 0.004, math.pi * (i + 1) / m + 0.004
        c = [[[(xx, foot + math.sin(t) * (rise + o), mid + math.cos(t) * (half + o)) for t in (a, b)] for o in (-0.012, 0.22 + (0.04 if i == m // 2 else 0))] for xx in sorted((x + side * 0.2, x - side * 0.035))]
        block(k, 'sandstone', c, 0.018, tone(STONE, k.rnd.uniform(0.76, 1.1), k.rnd.uniform(-0.03, 0.06)), 0.004, ((2, 0), (2, 1), (0, side > 0)))
    for e, s in ((z0, -1), (z1, 1)):
        for i in range(4):
            w = 0.46 if i % 2 else 0.3
            block(k, 'sandstone', cube(min(x + side * 0.2, x - side * 0.035), foot * i / 4 - 0.004 if i else SUNK, min(e - s * 0.012, e + s * w), max(x + side * 0.2, x - side * 0.035), foot * (i + 1) / 4 + 0.004, max(e - s * 0.012, e + s * w)), 0.018, tone(STONE, k.rnd.uniform(0.74, 1.06), k.rnd.uniform(-0.03, 0.06)), 0.004, ((1, 0), (1, 1), (0, side > 0)))


NICHE = ((-1, -2.55, -0.35, 1.3, 0.42, 0.75), (1, -2.75, -0.55, 1.3, 0.42, 0.75))


def side_wall(k, side, seed):
    """A side wall with its recess left open, in strips along the room."""
    x, paint, rough = side * WIDE, aged(seed, 0.8, [((side * WIDE, 2.2, 1.6), 1.6)]), fbm(seed + 3)
    _, z0, z1, foot, rise, _ = NICHE[0 if side < 0 else 1]
    half, mid = (z1 - z0) / 2, (z0 + z1) / 2
    out = lambda y, z: x + side * (0.012 * rough(z * 1.7, y * 1.7)) * min(1, y * 3, (SPRING - y) * 6 + 0.02)
    hole = lambda z: foot + rise * math.sqrt(max(0, 1 - ((z - mid) / half) ** 2))
    for a, b, low, n in ((END, z0, lambda z: SUNK, 4), (z0, z1, hole, 16), (z1, BACK, lambda z: SUNK, 12)):
        zz = (lambda s, a=a, b=b: a + (b - a) * s) if n != 16 else (lambda s: mid - half * math.cos(s * math.pi))
        yy = lambda s, t, low=low, zz=zz: low(zz(s)) + (SPRING - low(zz(s))) * t
        sheet(k, 'fort', lambda s, t: (out(yy(s, t), zz(s)), yy(s, t), zz(s)), lambda s, t: (zz(s), yy(s, t)), n, 5, paint, side < 0)


def room():
    k = Kit(11)
    lamp = [((-2.6, 3.0, 1.6), 1.9)]
    # Vault.
    paint, rough = aged(3, 0, lamp), fbm(5)
    ang = lambda s: math.pi * s
    arc = [0]
    pt = lambda s: (WIDE * math.cos(ang(s)), SPRING + RISE * math.sin(ang(s)))
    for i in range(1, 25):
        a, b = pt((i - 1) / 24), pt(i / 24)
        arc.append(arc[-1] + math.hypot(a[0] - b[0], a[1] - b[1]))
    length = BACK - END

    def skin(s, t):
        x, y = pt(s)
        d = 0.03 * rough(x * 1.2 + 9, (END + length * t) * 1.2 + y) * math.sin(ang(s)) ** 0.5
        return x * (1 + d / 3.6), y + d, END + length * t
    sheet(k, 'fort', skin, lambda s, t: (END + length * t, arc[round(s * 24)]), 24, 22, paint, True)
    # Ribs on pilasters, with a base and a cap.
    for z in (END + 0.62, 0.55, 5.2):
        w = 0.27
        round_arch(k, WIDE - 0.2, SPRING, 0.3, z - w, z + w, 17, high=RISE - 0.2)
        for s in (-1, 1):
            a, b = sorted((s * WIDE + s * 0.1, s * (WIDE - 0.2)))
            y = 0.24
            while y < SPRING - 0.3:
                h = min(k.rnd.uniform(0.3, 0.42), SPRING - 0.16 - y)
                if SPRING - 0.16 - y - h < 0.16:
                    h = SPRING - 0.16 - y
                block(k, 'sandstone', cube(a, y - 0.004, z - w, b, y + h + 0.004, z + w), 0.02, tone(STONE, k.rnd.uniform(0.7, 1.06), k.rnd.uniform(-0.03, 0.06)), 0.004, ((1, 0), (1, 1), (0, s > 0)))
                y += h
            c, d = sorted((s * WIDE + s * 0.1, s * (WIDE - 0.29)))
            block(k, 'sandstone', cube(c, SPRING - 0.16, z - w - 0.07, d, SPRING + 0.02, z + w + 0.07), 0.03, tone(STONE, 0.95), 0.003)
            block(k, 'sandstone', cube(c, SUNK, z - w - 0.07, d, 0.24, z + w + 0.07), 0.035, tone(STONE, 0.62), 0.003)
    for i, s in enumerate((-1, 1)):
        side_wall(k, s, 21 + i)
        n = NICHE[i]
        niche(k, *n[:1], *n[1:], seed=31 + i)
        # A string course where the vault begins.
        for a, b in ((END + 0.95, 0.2), (0.9, 4.85)):
            x0, x1 = sorted((s * (WIDE + 0.05), s * (WIDE - 0.07)))
            stones(k, x0, SPRING - 0.1, a, x1, SPRING + 0.02, b, 0.8, 'z', 0.014)

    # The end wall. Nobody sees it from the terrace.
    paint = aged(41, 0.7)
    for a, b, low, n in ((-WIDE - 0.12, -HOLE, lambda x: SUNK, 9), (-HOLE, HOLE, arch, 20), (HOLE, WIDE + 0.12, lambda x: SUNK, 9)):
        xx = (lambda s, a=a, b=b: a + (b - a) * s) if n == 9 else (lambda s: -HOLE * math.cos(s * math.pi))
        yy = lambda s, t, low=low, xx=xx: low(xx(s)) + (vault(xx(s)) + 0.45 - low(xx(s))) * t
        sheet(k, 'fort', lambda s, t: (xx(s), yy(s, t), END), lambda s, t: (xx(s), yy(s, t)), n, 7, paint)
    round_arch(k, HOLE, FOOT, 0.42, END - THICK - 0.045, END + 0.045, 19)
    for s in (-1, 1):
        y, i = 0, 0
        while y < FOOT - 0.05:
            h = min(0.33, FOOT - y)
            w = 0.62 if i % 2 else 0.42
            for a, b in ((END - THICK - 0.045, END - THICK / 2), (END - THICK / 2, END + 0.045)):
                x0, x1 = sorted((s * HOLE, s * (HOLE + (w if (i + (a > END - 1)) % 2 else 0.42))))
                block(k, 'sandstone', cube(x0, y - 0.004 if y else SUNK, a, x1, y + h + 0.004, b), 0.022, tone(STONE, k.rnd.uniform(0.72, 1.06) * (0.8 if y < 0.3 else 1), k.rnd.uniform(-0.03, 0.06)), 0.004, ((1, 0), (1, 1), (0, s > 0), (2, a < END - 1)))
            y += h
            i += 1
        # An impost where the arch begins.
        x0, x1 = sorted((s * (HOLE - 0.05), s * (HOLE + 0.5)))
        block(k, 'sandstone', cube(x0, FOOT - 0.02, END - THICK - 0.09, x1, FOOT + 0.13, END + 0.09), 0.025, tone(STONE, 0.98), 0.003)
    # Behind the camera.
    sheet(k, 'fort', lambda s, t: (-WIDE + 2 * WIDE * s, vault(-WIDE + 2 * WIDE * s) * t, BACK), lambda s, t: (WIDE * 2 * s, vault(-WIDE + 2 * WIDE * s) * t), 14, 5, paint, True)

    # Floor, inside and out on the terrace.
    lie, damp = fbm(51), fbm(52)

    def ground(p):
        x, y, z = p
        k1 = 0.86 + 0.2 * lie(x * 0.8, z * 0.8)
        near = min(1, max(0, 1 - (WIDE - abs(x)) / 0.5)) if END < z < BACK else 0
        g = max(0, damp(x * 0.7, z * 0.7)) * (0.5 if z > END else 0.9)
        k1 *= 1 - 0.4 * near
        return k1 * (0.8 - 0.18 * g), k1 * (0.88 + 0.03 * g), k1 * (0.98 - 0.3 * g), 1
    # The strip in the arch lies a little lower and reaches under both others, so no light shows between them.
    for a, b, w, nx, nz, low in ((END, BACK, WIDE + 0.85, 16, 20, 0.012), (END - THICK - 0.1, END + 0.1, HOLE + 0.02, 8, 2, 0.03), (EDGE, END - THICK, 6.2, 18, 8, 0.012)):
        sheet(k, 'flag', lambda s, t: (-w + 2 * w * s, 0.012 * lie((-w + 2 * w * s) * 1.4, (a + (b - a) * t) * 1.4) - low, b + (a - b) * t), lambda s, t: (-w + 2 * w * s, a + (b - a) * t), nx, nz, ground)
    # A low parapet with a gap for the gun.
    for x0, x1 in ((-6.2, -1.25), (1.25, 6.2)):
        for j, (y0, y1, o) in enumerate(((-0.6, 0.34, 0), (0.34, 0.66, 0.02), (0.66, 0.82, -0.05))):
            stones(k, x0 - (o if x0 < 0 else -o), y0, EDGE - 0.75 + o, x1 + o * 0.5, y1, EDGE - o, 0.7 + 0.12 * j, 'x', 0.03, STONE)
    stones(k, -1.3, -0.6, EDGE - 0.75, 1.3, 0.02, EDGE, 0.86, 'x', 0.03)
    for s in (-1, 1):
        x0, x1 = sorted((s * 6.2, s * 6.9))
        stones(k, x0, -0.6, EDGE, x1, 0.66, END - THICK, 0.9, 'z', 0.03)
        stones(k, x0 - 0.05, 0.66, EDGE, x1 + 0.05, 0.82, END - THICK, 1.1, 'z', 0.03)
    return k


def rack():
    """A rack for long guns against a wall that faces +x: two rails with notches, a foot board, pegs."""
    k = Kit(5)
    oak = 0x8c7a66
    for z in (-0.92, 0.92):
        plank(k, 0.0, 0.0, z - 0.045, 0.09, 1.62, z + 0.045, oak, 'y')
        plank(k, 0.0, 0.0, z - 0.045, 0.42, 0.09, z + 0.045, oak, 'x')
        k.beam('timber', (0.36, 0.08, z), (0.08, 0.62, z), 0.05, 0.06, tone(oak, 0.9), 0.004)
    plank(k, 0.0, 1.5, -1.0, 0.05, 1.68, 1.0, oak, 'z')
    plank(k, 0.0, 0.1, -0.88, 0.38, 0.14, 0.88, oak, 'z')
    plank(k, 0.36, 0.1, -0.92, 0.4, 0.2, 0.92, oak, 'z')
    # Notches that hold the barrels.
    for i in range(7):
        z = -0.9 + 0.3 * i
        plank(k, 0.05, 1.02, z - 0.1 if i else z, 0.16, 1.1, z + 0.1 if i < 6 else z, oak, 'z')
    plank(k, 0.03, 1.0, -0.92, 0.06, 1.12, 0.92, oak, 'z')
    for i in range(8):
        k.tube('timber', [(0.04, 1.59, -0.84 + 0.24 * i), (0.14, 1.615, -0.84 + 0.24 * i)], 0.012, tone(oak, 0.8), 7)
    k.bolts('plain', [((0.05, y, z), (1, 0, 0)) for y in (1.55, 1.64) for z in (-0.92, 0.92)], 0.012, IRON)
    return k


def bench():
    """A workbench two metres long, against a wall that faces -x, with a stand that holds a gun by its middle."""
    k = Kit(8)
    oak = 0x9a8872
    for i in range(5):
        plank(k, -0.42 + i * 0.165, 0.84, -1.08, -0.42 + i * 0.165 + 0.159, 0.9, 1.08, oak, 'z', 0.008)
    for z in (-0.96, 0.96):
        for x in (-0.34, 0.32):
            plank(k, x - 0.045, 0, z - 0.045, x + 0.045, 0.84, z + 0.045, oak, 'y', 0.008)
        plank(k, -0.34, 0.72, z - 0.03, 0.32, 0.84, z + 0.03, oak, 'x')
        plank(k, -0.34, 0.2, z - 0.025, 0.32, 0.29, z + 0.025, oak, 'x')
    for x in (-0.36, 0.34):
        plank(k, x - 0.02, 0.7, -0.96, x + 0.02, 0.84, 0.96, oak, 'z')
    for i in range(4):
        plank(k, -0.36 + i * 0.18, 0.29, -1.0, -0.36 + i * 0.18 + 0.17, 0.315, 1.0, oak, 'z')
    # Boards on the wall behind it, with pegs for tools.
    for i in range(4):
        plank(k, 0.44, 1.06 + i * 0.17, -0.98, 0.465, 1.06 + i * 0.17 + 0.163, 0.98, 0x7a6b5a, 'z')
    for z in (-0.86, 0.86):
        plank(k, 0.465, 1.0, z - 0.04, 0.49, 1.8, z + 0.04, 0x7a6b5a, 'y')
    # Work cloth, with a stitched seam.
    k.box('cloth', -0.38, 0.9, -0.62, 0.2, 0.904, 0.62, 0x4a5540, 0.002)
    return k


def stand():
    """Two forks on a foot: a gun lies in them, muzzle toward -z."""
    k = Kit(9)
    oak = 0x6f6152
    plank(k, -0.05, 0, -0.19, 0.05, 0.022, 0.19, oak, 'z')
    for z in (-0.17, 0.17):
        plank(k, -0.08, 0, z - 0.02, 0.08, 0.02, z + 0.02, oak, 'x')
        plank(k, -0.018, 0.02, z - 0.012, 0.018, 0.13, z + 0.012, oak, 'y', 0.004)
        for s in (-1, 1):
            k.beam('timber', (s * 0.012, 0.118, z), (s * 0.036, 0.17, z), 0.022, 0.012, tone(oak, 0.9), 0.003, up=(0, 0, 1))
    return k


def sandbags():
    k = Kit(14)
    bags(k, 0, 0, 0, 4, 4)
    bags(k, -0.86, 0.5, math.pi / 2, 3, 2)
    return k


def rod():
    """What a banner hangs from: a pole on two iron arms, 1.2 metres wide, against a wall that faces +z."""
    k = Kit(4)
    k.tube('timber', [(-0.62, 0, 0.16), (0.62, 0, 0.16)], 0.018, 0x7a6a58, 8)
    for s in (-1, 1):
        k.tube('timber', [(s * 0.62, 0, 0.16), (s * 0.66, 0, 0.16)], [0.018, 0.034], 0xb98a3a, 8)
        k.tube('plain', [(s * 0.48, -0.1, 0.0), (s * 0.48, -0.06, 0.1), (s * 0.48, -0.02, 0.16)], 0.009, IRON, 6)
        k.tube('plain', [(s * 0.48, 0, 0.0), (s * 0.48, 0, 0.18)], 0.009, IRON, 6)
        k.box('plain', s * 0.48 - 0.02, -0.14, 0, s * 0.48 + 0.02, 0.05, 0.012, IRON, 0.003)
    return k


def rope():
    """What the lantern in the arch hangs from: two metres of rope with a hook, from its top down."""
    k = Kit(6)
    k.tube('cloth', [(0, 0, 0), (0.004, -0.9, 0.003), (0, -1.9, 0)], 0.009, 0x8c7a58, 6)
    k.tube('plain', [(0, 0.12, 0), (0, 0, 0)], 0.012, IRON, 6)
    k.tube('plain', [(0, -1.9, 0), (0.0, -1.94, 0.0), (0.022, -1.965, 0), (0.0, -1.985, 0), (-0.018, -1.965, 0)], 0.005, IRON, 6)
    return k


def light():
    """A rock out at sea with a lighthouse on it: the landmark. Two needles of rock beside it. Seen from far, so few faces."""
    k = Kit(77)

    def crag(x, z, r, high, seed, lean=0.0, rows=11, n=26, flat=0.0, long=1.0):
        """A rock in steps, as the sea leaves them. `flat` is how much of its top is level."""
        f, g, h = fbm(seed), fbm(seed + 1), fbm(seed + 2)
        rowsp, cols = [], []
        for j in range(rows + 1):
            t = j / rows
            y = -3 + (high + 3) * t
            row, cc = [], []
            for i in range(n + 1):
                a = math.tau * (i % n) / n
                s, c = math.sin(a), math.cos(a)
                ledge = (t * 4.3 + 0.5 * f(c * 1.3, s * 1.3)) % 1
                w = r * (flat + (1 - flat) * (1 - t) ** 0.72) * (1 + 0.2 * f(c * 1.1, s * 1.1) + 0.2 * abs(g(c * 2.7, s * 2.7 + t * 1.5)) + 0.12 * (0.5 - ledge) + 0.07 * h(c * 7, s * 7 + t * 9))
                row.append((x + c * w * long + lean * t * high, y + (0.9 * h(c * 3, s * 3 + t) if j < rows else 0.3 * h(c * 3, s * 3)), z + s * w))
                green = max(0, t - 0.8) * 3.4 * (0.6 + 0.6 * h(c * 2, s * 2))
                k1 = (0.5 + 0.35 * t) * (0.8 + 0.4 * ledge) + 0.1 * h(c * 5, t * 9)
                cc.append((k1 * (0.4 - 0.24 * green), k1 * (0.29 - 0.02 * green), k1 * (0.2 - 0.13 * green), 1) if y > 0.8 else (0.05, 0.05, 0.04, 1))
            rowsp.append(row)
            cols.append(cc)
        k.loft('plain', rowsp, smooth=False, cols=cols, flip=True)
        top = rowsp[-1][:-1]
        mid = sum((V(*p) for p in top), V(0, 0.35, 0)) / n
        k.mesh('plain', [mid] + top, [(0, i % n + 1, i + 2 if i + 2 <= n else 1)[::-1] for i in range(n)], (0.09, 0.12, 0.035))
    crag(-3, 0, 25, 14.6, 5, 0, flat=0.5, long=1.25)
    crag(-35, 7, 11, 6, 8, flat=0.3, long=1.6)
    crag(31, -9, 7, 25, 12, -0.08, 13, flat=0.24)
    crag(43, 2, 5, 12, 15, 0.12, flat=0.2)
    crag(37, 6, 6, 4, 19, 0, 7, flat=0.2, long=1.7)
    # The tower: white with two red bands, a gallery, the lamp room and its cap.
    y = 14.4
    r = lambda t: 2.9 - 1.0 * t
    H = 19
    for i in range(6):
        a, b = i / 6, (i + 1) / 6
        k.lathe('plain', [(r(a), y + H * a), (r(b), y + H * b)], 0xb23a26 if i in (1, 3, 5) else 0xf2ece0, 20, None, 1.5, 0)
    top = y + H
    k.lathe('plain', [(1.9, top - 0.6), (2.7, top), (2.7, top), (2.7, top + 0.3), (2.7, top + 0.3), (1.4, top + 0.3)], 0xe8e0d0, 20, None, 1.5, 0)
    k.lathe('plain', [(2.55, top + 1.35), (2.62, top + 1.35), (2.62, top + 1.45), (2.55, top + 1.45)], 0x33302c, 16, None, 1.5, 0)
    for i in range(12):
        a = i / 12 * math.tau
        k.beam('plain', (1.5 + math.cos(a) * 2.58, top + 0.3, math.sin(a) * 2.58), (1.5 + math.cos(a) * 2.58, top + 1.4, math.sin(a) * 2.58), 0.07, 0.07, 0x33302c, caps=False)
    k.lathe('glow', [(0.9, top + 0.6), (1.1, top + 1.6), (0.9, top + 2.5)], 0xffffff, 12, None, 1.5, 0)
    for i in range(8):
        a = i / 8 * math.tau
        k.beam('plain', (1.5 + math.cos(a) * 1.4, top + 0.3, math.sin(a) * 1.4), (1.5 + math.cos(a) * 1.4, top + 2.9, math.sin(a) * 1.4), 0.11, 0.11, 0x33302c, caps=False)
    k.lathe('plain', [(1.85, top + 2.8), (1.6, top + 3.3), (0.7, top + 4.3), (0.15, top + 4.7), (0.12, top + 5.7), (0, top + 5.8)], 0xa8341f, 16, None, 1.5, 0)
    # The keeper's house and its wall.
    k.box('plain', -11, y - 0.6, -3, -4, y + 3.4, 3, 0xefe7d8, 0.05)
    k.mesh('plain', [(-11.4, y + 3.3, -3.5), (-3.6, y + 3.3, -3.5), (-3.6, y + 5.3, 0), (-11.4, y + 5.3, 0), (-11.4, y + 3.3, 3.5), (-3.6, y + 3.3, 3.5)], [(0, 3, 2, 1), (3, 4, 5, 2)], 0x9a4a2c)
    k.mesh('plain', [(-11, y + 3.3, -3), (-11, y + 3.3, 3), (-11, y + 5.1, 0), (-4, y + 3.3, -3), (-4, y + 3.3, 3), (-4, y + 5.1, 0)], [(0, 1, 2), (3, 5, 4)], 0xefe7d8)
    for x in (-9.4, -5.6):
        k.box('glow', x - 0.4, y + 1.3, 3.0, x + 0.4, y + 2.4, 3.03)
    return k


main({'front_room': room, 'front_rack': rack, 'front_bench': bench, 'front_stand': stand, 'front_bags': sandbags, 'front_rod': rod, 'front_rope': rope, 'front_light': light})
