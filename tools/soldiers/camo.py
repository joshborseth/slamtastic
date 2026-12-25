"""Camouflage patterns as outlines: how far each spot is inside or outside of a patch, so the shader can draw them in any colours and sharp from up close. Everything repeats without a seam.

uv run --with numpy,scipy,pillow python3 -I tools/soldiers/camo.py
"""
import os

import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter as G, map_coordinates

N, REACH = 512, 11
rng = np.random.default_rng(11)
Y, X = np.mgrid[0:N, 0:N] / N


def noise(sx, sy=None):
    a = G(rng.standard_normal((N, N)), (sy or sx, sx), mode='wrap')
    return (a - a.mean()) / a.std()


def bent(a, k, s):
    """Pushes a picture about, so nothing in it runs straight."""
    return map_coordinates(a, [Y * N + noise(s) * k, X * N + noise(s) * k], order=1, mode='grid-wrap')


def outline(m):
    """Distance to the edge in pixels, three times over so that it repeats."""
    t = np.tile(m, (3, 3))
    d = distance_transform_edt(t) - distance_transform_edt(~t)
    return np.clip(d[N:2 * N, N:2 * N] / REACH / 2 + .5, 0, 1)


def most(a, part):
    return a > np.quantile(a, 1 - part)


def specks(m, least):
    """Leaves out crumbs."""
    return G(m.astype(float), least, mode='wrap') > .5


def woodland():
    a = [bent(noise(26, 17) + .55 * noise(9, 7), 15, 14) for _ in range(3)]
    return [specks(most(a[0], .42), 2), specks(most(a[1], .24), 2), specks(most(a[2], .2), 2)]


def digital():
    out = []
    for part, s in ((.42, 15), (.25, 12), (.2, 11)):
        a = noise(s * 1.7, s) + .55 * noise(5) + .35 * noise(2.6)
        small = a.reshape(96 * 0 + N // 4, 4, N // 4, 4).mean((1, 3))
        out.append(np.kron(most(small, part), np.ones((4, 4), bool)))
    return out


def tiger():
    def stripes(seed, part):
        bend = noise(70, 26) * 3.1 + noise(26, 12) * .9
        a = np.sin(2 * np.pi * (Y * 9 + seed) + bend) + .5 * noise(34, 5)
        return specks(most(a, part) & most(noise(60, 10) + .5 * noise(20, 6), .86), 1.6)
    return [stripes(.1, .5), stripes(.55, .27), stripes(.9, .13)]


def splinter():
    def shards(count, part):
        """The plane cut up by straight lines between random points."""
        p = rng.random((count, 2))
        near, who = np.full((N, N), 9.), np.zeros((N, N), int)
        turn = rng.uniform(0, np.pi, count)
        for i, (px, py) in enumerate(p):
            dx, dy = (X - px + .5) % 1 - .5, (Y - py + .5) % 1 - .5
            c, s = np.cos(turn[i]), np.sin(turn[i])
            d = np.abs(dx * c + dy * s) * 1.0 + np.abs(-dx * s + dy * c) * .42
            k = d < near
            near[k], who[k] = d[k], i
        pick = rng.permutation(count) < count * part
        return pick[who]
    return [shards(54, .42), shards(60, .24), shards(70, .2)]


def fleck():
    out = []
    for part, big in ((.4, 15), (.22, 13), (.16, 12)):
        where = noise(big)
        dots = noise(3.4) * .9 + noise(2.2) * .4
        out.append(specks(most(where * .85 + dots, part), 1.1))
    return out


def brush():
    out = []
    for part, tilt in ((.4, .16), (.24, -.2), (.18, .1)):
        a = noise(64, 8) + .42 * noise(52, 2.4)
        k = np.sin(2 * np.pi * X) * tilt * N * .16
        a = map_coordinates(a, [Y * N + k, X * N], order=1, mode='grid-wrap')
        ends = noise(30, 3.2)
        out.append(specks(most(a + ends * .35, part), .9))
    return out


def contour():
    a = bent(noise(34) + .4 * noise(15), 6, 20)
    line = lambda k, w: np.abs((a * k) % 1 - .5) < w
    grade = np.hypot(*np.gradient(a)) * N
    thin = np.abs((a * 3.2) % 1 - .5) < np.clip(grade * 3.2 / N * 2.4, .02, .3)
    return [thin, most(noise(40), .3), thin & most(a, .2)]


def hexes():
    n = 14
    q = np.stack([X * n, Y * n * 2 / np.sqrt(3) * (np.sqrt(3) / 2) * 16 / 14], -1)
    rows = 16
    best, who = np.full((N, N), 9.), np.zeros((N, N), int)
    for r in range(rows):
        for c in range(n):
            cx, cy = (c + .5 * (r % 2)) / n, r / rows
            dx, dy = ((X - cx + .5) % 1 - .5) * n, ((Y - cy + .5) % 1 - .5) * rows * .866
            d = np.hypot(dx, dy)
            k = d < best
            best[k], who[k] = d[k], r * n + c
    # The seam between two cells is where the nearest and the next one are as far.
    second = np.full((N, N), 9.)
    for r in range(rows):
        for c in range(n):
            cx, cy = (c + .5 * (r % 2)) / n, r / rows
            dx, dy = ((X - cx + .5) % 1 - .5) * n, ((Y - cy + .5) % 1 - .5) * rows * .866
            d = np.where(who == r * n + c, 9, np.hypot(dx, dy))
            second = np.minimum(second, d)
    inside = second - best > .1
    field = noise(30)
    tone = np.array([field[int((k // n) / rows * N) % N, int((k % n + .5 * (k // n % 2)) / n * N) % N] for k in range(rows * n)]) + rng.standard_normal(rows * n) * .6
    order = np.argsort(np.argsort(tone)) / len(tone)
    return [inside & (order[who] < .36), inside & (order[who] > .84), ~inside]


rows = [np.concatenate([outline(m) for m in f()], 1) for f in (woodland, digital, tiger, splinter, fleck, brush, contour, hexes)]
here = os.path.dirname(os.path.abspath(__file__))
Image.fromarray((np.concatenate(rows, 0) * 255 + .5).astype(np.uint8), 'L').save(f'{here}/../../public/soldiers/camo.webp', quality=82, method=6)
if __import__('sys').argv[1:]:
    c = [np.array(k) / 255 for k in ((104, 108, 74), (92, 70, 48), (36, 36, 30), (170, 160, 122))]
    show = []
    for r in rows:
        f = np.stack(np.split(r, 3, 1), -1)
        w = np.clip((f - .5) * 12 + .5, 0, 1)
        o = np.broadcast_to(c[0], (N, N, 3))
        for k in range(3):
            o = o * (1 - w[..., k:k + 1]) + c[k + 1] * w[..., k:k + 1]
        show.append(o)
    Image.fromarray((np.concatenate([np.concatenate(show[:4], 1), np.concatenate(show[4:], 1)], 0) * 255).astype(np.uint8)).save(__import__('sys').argv[1])
