"""What everything in Halden is made with: walls with holes in them, snow that lies on roofs, and icicles."""
import math
import random

from kit import fbm

ICE = 0xd3e6f2


def open_wall(k, mat, col, z0, z1, x0, x1, y0, y1, holes=(), whole=None, skip=''):
    """A wall along x with openings (x0, x1, y0, y1) in it, made of as few boxes as it takes."""
    holes = [h for h in holes if h[1] > x0 and h[0] < x1 and h[3] > y0 and h[2] < y1]
    cuts = sorted({x0, x1, *(max(x0, h[0]) for h in holes), *(min(x1, h[1]) for h in holes)})
    start = x0

    def put(a, b, c, d):
        if b - a > 0.005 and d - c > 0.005:
            k.box(mat, a, c, z0, b, d, z1, col, whole=whole, skip=skip)
    for a, b in zip(cuts, cuts[1:]):
        over = sorted((h for h in holes if h[0] < (a + b) / 2 < h[1]), key=lambda h: h[2])
        if not over:
            continue
        put(start, a, y0, y1)
        start, y = b, y0
        for h in over:
            put(a, b, y, max(y0, h[2]))
            y = min(y1, h[3])
        put(a, b, y, y1)
    put(start, x1, y0, y1)


def quilt(k, x0, x1, z0, z1, base, thick, seed=1, step=0.5, over=0.05, bare=None):
    """A blanket of snow over x0..x1 and z0..z1 that lies on `base(x, z)`: full in the middle, round at its rim, uneven. `bare(x, z)` thins it (0 to 1)."""
    n = fbm(seed)
    nx, nz = max(3, round((x1 - x0) / step)), max(3, round((z1 - z0) / step))
    # Two rows close to each rim make the round edge.
    line = lambda a, b, m: [a - over, a + 0.02, a + min(0.18, (b - a) / 6)] + [a + (b - a) * i / m for i in range(1, m)] + [b - min(0.18, (b - a) / 6), b - 0.02, b + over]
    xs, zs = line(x0, x1, nx), line(z0, z1, nz)

    def lift(i, m):
        e = min(i, m - 1 - i)
        return (-0.25, 0.45, 0.85)[e] if e < 3 else 1
    rows = []
    for i, x in enumerate(xs):
        row = []
        for j, z in enumerate(zs):
            e = min(lift(i, len(xs)), lift(j, len(zs)))
            t = thick * e * (1 + 0.45 * n(x * 1.1, z * 1.1)) if e > 0 else thick * e
            if bare:
                t *= bare(x, z)
            cx, cz = min(x1, max(x0, x)), min(z1, max(z0, z))
            row.append((x + 0.05 * n(z * 1.7 + 9, x), base(cx, cz) + t, z + (0.05 * n(x * 1.7, z + 5) if e < 1 else 0)))
        rows.append(row)
    k.loft('snow', rows)


def icicles(k, p, q, many, long, seed=1, skip=(), r=0.018):
    """Icicles along an edge from p to q: in clusters, most of them short. `skip` leaves out stretches of x."""
    rnd = random.Random(seed)
    for i in range(many):
        t = rnd.random()
        x, y, z = (a + (b - a) * t for a, b in zip(p, q))
        if any(a < x < b for a, b in skip):
            continue
        m = long * (0.4 + 2.6 * rnd.random() ** 3) * (0.5 + 0.5 * math.sin(t * 19 + seed) ** 2)
        w = r * (0.7 + m)
        a0 = rnd.random() * 6
        ring = [(x + math.cos(a0 + a) * w, y + 0.01, z + math.sin(a0 + a) * w) for a in (0, math.tau / 4, math.tau / 2, math.tau * 3 / 4)]
        k.mesh('plain', ring + [(x, y - m, z)], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], ICE, smooth=True)
