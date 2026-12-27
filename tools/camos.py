"""Makes the camouflages for guns, out of nothing but numbers: every picture repeats without a seam.

uv run --with pillow --with numpy --with scipy --with opencv-python-headless python3 tools/camos.py [name ...]
`<name>.webp` holds colour, and in its alpha what glows or drifts. `<name>_n.webp` holds bumps in red and green, roughness in blue, metal in alpha.
How each one moves is in client/gfx/gunskin.ts.
"""
import os
import sys

import cv2
import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates
from scipy.spatial import cKDTree

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'guns', 'camo')
N = 1024
Y, X = np.mgrid[0:N, 0:N].astype('f4') / N
hexed = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]) ** 2.2
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
mix = lambda a, b, k: a + (b - a) * (k[..., None] if np.ndim(k) == 2 and np.ndim(a + b) != 2 else k)
flat = lambda rgb: np.ones((N, N, 1)) * np.asarray(rgb, float)
blur = lambda a, s: cv2.GaussianBlur(np.pad(a.astype('f4'), [(64, 64), (64, 64)] + [(0, 0)] * (a.ndim - 2), 'wrap'), (0, 0), s)[64:-64, 64:-64]


def fbm(seed, lo=1, hi=200, slope=1.6, stretch=(1, 1)):
    """Lumps of every size from `lo` to `hi` times across, 0 to 1."""
    r = np.random.RandomState(seed); fy, fx = np.fft.fftfreq(N, 1 / N)[:, None] * stretch[1], np.fft.rfftfreq(N, 1 / N)[None] * stretch[0]; f = np.hypot(fx, fy)
    a = np.where((f >= lo) & (f <= hi), 1 / np.maximum(f, 1) ** slope, 0); n = np.fft.irfft2(a * np.exp(2j * np.pi * r.rand(*a.shape)) * r.rayleigh(size=a.shape), (N, N)); n /= n.std() + 1e-12
    return np.clip(n / 5 + .5, 0, 1).astype('f4')


def warp(a, dx, dy):
    if a.ndim == 3:
        return np.dstack([warp(a[..., i], dx, dy) for i in range(a.shape[2])])
    return map_coordinates(a, [(Y + dy) * N, (X + dx) * N], order=1, mode='grid-wrap')


def cells(n, seed, sx=1., sy=1.):
    """The nearest and second nearest of `n` scattered points: distances, which one, and the way to it."""
    r = np.random.RandomState(seed); p = r.rand(n, 2)
    for _ in range(6):  # Spreads them out a little, so none are slivers.
        t = cKDTree(p, boxsize=1); d, i = t.query(p, 4); push = np.zeros_like(p)
        for k in range(1, 4):
            v = p - p[i[:, k]]; v -= np.round(v); push += v / (d[:, k:k + 1] ** 2 * n + .2)
        p = (p + push * .12 / np.sqrt(n)) % 1
    d, i = cKDTree(p, boxsize=1).query(np.stack([X, Y], 2).reshape(-1, 2).astype(float) % 1, 2); d, i = d.reshape(N, N, 2), i.reshape(N, N, 2)
    v = np.stack([X, Y], 2) - p[i[..., 0]]; v -= np.round(v)
    w = p[i[..., 1]] - p[i[..., 0]]; w -= np.round(w); edge = (np.sum(w * w, 2) / 2 - np.sum(v * w, 2)) / (np.linalg.norm(w, axis=2) + 1e-9)
    return d[..., 0], edge, i[..., 0], v


class Sheet:
    """A canvas twice as fine to draw shapes on. What leaves one side comes back in on the other."""
    def __init__(self, deep=1):
        self.a = np.zeros((2 * N, 2 * N, deep), 'f4')

    def poly(self, p, v):
        self.put(p, lambda q: cv2.fillPoly(self.a, [q], v if np.ndim(v) else [float(v)], cv2.LINE_AA, 4))

    def line(self, p, wide, v=1.):
        self.put(p, lambda q: cv2.polylines(self.a, [q], False, v if np.ndim(v) else [float(v)], max(1, int(round(wide * 2 * N))), cv2.LINE_AA, 4), wide)

    def dot(self, c, r, v=1.):
        a = np.linspace(0, 2 * np.pi, 24, endpoint=False); self.poly(np.array(c) + r * np.stack([np.cos(a), np.sin(a)], 1), v)

    def put(self, p, how, more=0.):
        p = np.asarray(p, float)
        for ox in (-1, 0, 1):
            for oy in (-1, 0, 1):
                q = p + (ox, oy)
                if (q.max(0) > -more).all() and (q.min(0) < 1 + more).all():
                    how(np.round(q * 2 * N * 16).astype(np.int32))

    def done(self):
        a = cv2.resize(self.a, (N, N), interpolation=cv2.INTER_AREA); return a


def save(name, rgb, alpha=0., height=None, rough=.5, metal=0., tilt=None, size=N, deep=1., q=88, qn=86):
    """`rgb` in linear light. `height` in thousandths of the picture's width makes the bumps, or `tilt` says them outright."""
    fill = lambda v: np.broadcast_to(np.asarray(v, 'f4'), (N, N))
    g = np.zeros((N, N, 2)) if tilt is None else tilt.copy()
    if height is not None:
        h = height * N / 1000 * deep; g += np.dstack([(np.roll(h, 1, 1) - np.roll(h, -1, 1)) / 2, (np.roll(h, 1, 0) - np.roll(h, -1, 0)) / 2])
    g = g / np.sqrt(1 + (g ** 2).sum(2, keepdims=True))
    c = np.clip(rgb, 0, 1) ** (1 / 2.2)
    for tail, a, quality in (('', np.dstack([c, fill(alpha)]), q), ('_n', np.dstack([g * .5 + .5, fill(rough), fill(metal)]), qn)):
        im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype('u1'))
        if size != N:
            im = im.resize((size, size), Image.BOX)
        f = f'{OUT}/{name}{tail}.webp'; im.save(f, quality=quality, method=6, alpha_quality=80, exact=True); print(os.path.basename(f), os.path.getsize(f) // 1024, 'KB')


# ---- What lies on every gun, whatever it wears: grain, hairline scratches and stains.
def fine():
    r = np.random.RandomState(3); s = Sheet()
    for _ in range(420):
        p, a, l = r.rand(2), r.normal(0, .5) + (np.pi / 2 if r.rand() < .3 else 0), r.exponential(.09); t = np.linspace(0, 1, 6)[:, None]
        s.line(p + (np.array([np.cos(a), np.sin(a)]) + t * r.normal(0, .15, 2)) * t * l, .0005, r.uniform(.3, 1))
    scratch = s.done(); grain = fbm(1, 60, 400, .4); peel = fbm(2, 14, 60, 1); h = grain * .35 + peel * .5 - scratch * .35
    g = np.dstack([(np.roll(h, 1, 1) - np.roll(h, -1, 1)), (np.roll(h, 1, 0) - np.roll(h, -1, 0))]) * 2.2
    a = np.dstack([np.clip(g * .5 + .5, 0, 1), np.clip(fbm(7, 24, 300, .7) - scratch * .4, 0, 1), fbm(4, 2, 40, 1.5)])
    im = Image.fromarray((a * 255 + .5).astype('u1')).resize((512, 512), Image.BOX); im.save(f'{OUT}/fine.webp', quality=90, method=6, exact=True); print('fine', os.path.getsize(f'{OUT}/fine.webp') // 1024, 'KB')


# ---- In the gun's own colour: here middle grey means that colour, and the rest is lighter or darker than it.
SELF = .2159


def painted(name, k, tones):
    """`k` says which tone lies where. Each is sprayed on, so it stands a hair above the one below."""
    rgb = np.zeros((N, N, 3)); h = np.zeros((N, N))
    for i, t in enumerate(tones):
        m = step(.35, .65, cv2.resize((k == i).astype('f4'), (N, N), interpolation=cv2.INTER_AREA)); rgb = mix(rgb, flat(np.array(t) * SELF), m); h = np.maximum(h, m * i)
    save(name, rgb * (.92 + .16 * fbm(9, 3, 60, 1.2))[..., None], 0, blur(h, .8) * .12, .5, 0, size=1024, q=82)


def big(a): return cv2.resize(np.pad(a, 8, 'wrap'), None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)[16:-16, 16:-16]


def woodland():
    k = np.zeros((2 * N, 2 * N), int); wx, wy = (fbm(60, 6, 60, 1.6) - .5) * .11, (fbm(61, 6, 60, 1.6) - .5) * .11
    for i, (seed, at) in enumerate(((11, .55), (12, .6), (13, .66)), 1):
        k[big(warp(fbm(seed, 2, 9, 1.2, (1.7, 1)), wx, wy)) > at] = i
    painted('woodland', k, [(1.05, 1.05, 1.0), (.55, .4, .26), (1.9, 1.95, 1.4), (.1, .1, .1)])


def digital():
    small = lambda a, n: np.kron(a.reshape(N // n, n, N // n, n).mean((1, 3)), np.ones((2 * n, 2 * n))); k = np.zeros((2 * N, 2 * N), int)
    for i, (seed, at, n) in enumerate(((21, .53, 32), (22, .6, 32), (23, .645, 16)), 1):
        a = small(fbm(seed, 2, 10, 1.1, (1.6, 1)) + (fbm(seed + 50, 20, 64, .3) - .5) * .28, n); k[a > at] = i
    painted('digital', k, [(1.0, 1.0, 1.0), (.42, .42, .42), (2.05, 2.05, 2.0), (.1, .1, .11)])


def tiger():
    n = warp(fbm(31, 3, 20, 1.3, (3.4, .9)), (fbm(32, 2, 12, 1.5) - .5) * .5, (fbm(33, 3, 26, 1.5) - .5) * .16); n2 = warp(fbm(34, 3, 20, 1.3, (3.4, .9)), (fbm(32, 2, 12, 1.5) - .5) * .5, (fbm(33, 3, 26, 1.5) - .5) * .16)
    k = np.zeros((2 * N, 2 * N), int); k[big(n2) > .57] = 1; k[big(n2) < .36] = 2; k[big(abs(n - .5)) < .042] = 3; k[big(n) > .66] = 3
    painted('tiger', k, [(1.45, 1.3, 1.0), (.8, .68, .5), (2.15, 1.85, 1.3), (.07, .07, .08)])


def splinter():
    r = np.random.RandomState(41); s = Sheet(); s.a[:] = 0
    for i, (n, l) in enumerate(((26, .34), (22, .28), (18, .24), (26, .12))):
        for _ in range(n):
            c, a = r.rand(2), r.choice([.32, -.55, 1.2, 2.4]) + r.normal(0, .1); d, e = np.array([np.cos(a), np.sin(a)]), np.array([-np.sin(a), np.cos(a)]); w = l * r.uniform(.3, .55)
            s.poly([c - d * l * r.uniform(.7, 1), c + e * w * r.uniform(.3, .7) - d * l * .1, c + d * l * r.uniform(.6, 1), c - e * w * r.uniform(.1, .6)], (1, 2, 3, 0)[i])
    painted('splinter', np.round(s.a[..., 0]).astype(int), [(1.0, 1.0, 1.02), (.36, .37, .4), (2.1, 2.12, 2.15), (.1, .1, .11)])


# ---- Showpieces.
def discs(seed, sizes, gap=1.02):
    r = np.random.RandomState(seed); out = []
    for size, tries in sizes:
        for _ in range(tries):
            c = r.rand(2)
            if all(np.linalg.norm((c - o[0] + .5) % 1 - .5) > (size + o[1]) * gap for o in out):
                out.append((c, size))
    return out


def gold():
    r = np.random.RandomState(5); top, vein = Sheet(), Sheet()
    def leaf(p, a, l, w, bend):
        t = np.linspace(0, 1, 14); mid = np.array(p) + np.stack([np.cos(a + bend * t), np.sin(a + bend * t)], 1) * (t * l)[:, None]; side = np.stack([-np.sin(a + bend * t * 1.5), np.cos(a + bend * t * 1.5)], 1) * (np.sin(np.pi * t ** .75) * w)[:, None]
        top.poly(np.concatenate([mid + side, (mid - side)[::-1]]), 1.); vein.line(mid[1:-2], .0011)
    for c, size in discs(5, ((.17, 400), (.1, 600), (.06, 900), (.032, 1500))):
        hand, a0, turns = r.choice([-1, 1]), r.uniform(0, 6.28), 2.1 if size > .05 else 1.4; t = np.linspace(0, 1, 90); rad = size * (1 - t) ** .8 * .92 + size * .06; a = a0 + hand * t * turns * 2 * np.pi
        p = c + np.stack([np.cos(a), np.sin(a)], 1) * rad[:, None]
        for i in range(89):
            top.line(p[i:i + 2], size * (.11 * (1 - t[i]) ** .5 + .03))
        top.dot(p[-1], size * .13); vein.dot(p[-1], size * .05)
        for i in range(2, 74, 7 if size > .05 else 12):
            out = np.arctan2(*(p[i] - c)[::-1]); leaf(p[i], out + hand * 1.0, size * .34 * (1 - t[i] * .75), size * .085 * (1 - t[i] * .6), -hand * .9)
            leaf(p[i], out + np.pi + hand * -1.1, size * .2 * (1 - t[i]), size * .05 * (1 - t[i] * .6), hand * .8)
    # Polished plate with the scrolls standing in it: dark lines around them and along the leaves, and the ground between their turns punched and blackened.
    t, v = top.done(), vein.done(); near = blur(t, 2.4); line = np.clip(step(.10, .42, near) * (1 - step(.55, .95, t)) + v * .8, 0, 1); ground = step(.05, .22, blur(t, 11)) * (1 - step(.02, .25, near)); punch = ground * (.45 + .55 * step(.35, .6, fbm(52, 90, 240, 0)))
    dark = np.clip(line + punch * .85, 0, 1); rgb = mix(flat((.80, .37, .062)), flat((1, .60, .19)), t) * (.88 + .22 * fbm(53, 2, 20))[..., None]
    save('gold', mix(rgb, flat((.055, .018, .004)), dark * .95), 0, np.minimum(blur(t, 2.2), t) * 2.2 - dark * 1.2, .15 + .08 * t + .4 * dark + .07 * fbm(54, 4, 120, 1), 1 - .12 * (1 - dark))


def damascus():
    # Layers of steel folded over each other: they run along the barrel, bend together, and part around knots. Fire has blued the steel in clouds.
    f = np.asarray(Y * 58 + (fbm(71, 1, 4, 1.7) - .5) * 22 + (fbm(72, 5, 24, 1.8) - .5) * 3, 'f8')
    for c, size in discs(74, ((.05, 26), (.03, 50))):
        d = np.stack([X, Y], 2) - c + .5; d = d % 1 - .5; f += np.exp(-((d[..., 0] / 2.6) ** 2 + d[..., 1] ** 2) / size ** 2 * 2.5) * 3.6
    # No two layers are alike: some are wide and pale, some only a hair, some nearly vanish.
    which = np.floor(f).astype(int) % 58; r = np.random.RandomState(79); wide, pale = r.uniform(.25, .75, 58)[which], r.uniform(.35, 1, 58)[which]; t = f % 1
    line = step(0, .12, t) * (1 - step(wide, wide + .16, t)) * pale; hair = .5 + .5 * np.sin(2 * np.pi * (f * 5 + fbm(76, 4, 30) * 2)); k = np.clip(line * .8 + hair * .2, 0, 1)
    heat = fbm(75, 1, 5, 1.3); steps = ((.0, (.50, .50, .49)), (.46, (.53, .50, .45)), (.56, (.66, .46, .23)), (.63, (.46, .27, .32)), (.70, (.28, .22, .48)), (.80, (.13, .28, .56)), (1., (.27, .47, .56)))
    tone = np.dstack([np.interp(heat, [x for x, _ in steps], [c[i] for _, c in steps]) for i in range(3)])
    save('damascus', tone * (.15 + .42 * k)[..., None] * (.86 + .28 * fbm(77, 30, 300, .4, (.25, 2)))[..., None], 0, blur(k, 1) * .5, .40 - .2 * k + .1 * fbm(78, 8, 200, .8), 1)


def forged_carbon():
    r = np.random.RandomState(81); n = 1500; which = Sheet(); turn = r.uniform(0, np.pi, n); lean = r.normal(0, 1, n)
    for i in range(n):
        c, l, w = r.rand(2), r.uniform(.035, .085), r.uniform(.009, .02); d = np.array([np.cos(turn[i]), np.sin(turn[i])]); e = np.array([-d[1], d[0]]); s = r.uniform(-.4, .4, 2) * w
        q = np.array([c - d * l - e * w + d * s[0], c + d * l - e * w + d * s[1], c + d * l + e * w - d * s[0], c - d * l + e * w - d * s[1]])
        which.put(q, lambda p: cv2.fillPoly(which.a, [p], [float(i + 1)], cv2.LINE_8, 4))
    k = which.a[::2, ::2, 0].astype(int) - 1; k[k < 0] = 0; a = turn[k]; u = (X * -np.sin(a) + Y * np.cos(a)) * N
    seedy = np.random.RandomState(82).rand(4096); fibre = seedy[(np.floor(u / 1.6).astype(int) * 7 + k * 131) % 4096] * .6 + seedy[(np.floor(u / 5).astype(int) * 3 + k * 17) % 4096] * .4
    foil = r.rand(n)[k] < .045; edge = blur((abs(k - np.roll(k, 1, 1)) + abs(k - np.roll(k, 1, 0)) > 0).astype('f4'), .9)
    shade = (.012 + .11 * r.rand(n)[k] ** 2.2) * (.55 + .9 * fibre); rgb = np.where(foil[..., None], np.array((.95, .5, .2)) * (.7 + .3 * fibre)[..., None], shade[..., None] * np.array((.95, 1, 1.08)))
    tilt = np.dstack([np.cos(a + np.pi / 2), np.sin(a + np.pi / 2)]) * (lean[k] * .16 + (fibre - .5) * .22)[..., None]
    save('forged_carbon', rgb * (1 - edge * .7)[..., None], 0, None, np.where(foil, .25, .34), np.where(foil, 1, .75), tilt)


def oil_slick():
    a = fbm(91, 1, 6, 1.7); d = .34; w = warp(a, (fbm(92, 1, 7, 1.6) - .5) * d, (fbm(93, 1, 7, 1.6) - .5) * d); w = warp(w, (w - .5) * .3, (fbm(94, 2, 12, 1.7) - .5) * .2)
    save('oil_slick', flat((.02, .02, .026)), step(.1, .9, w), w * 14 + fbm(95, 5, 40, 1.8) * 1.2, .13 + .14 * fbm(96, 3, 60, 1.2), 1, size=512, q=80)


def cracks(n, seed, wide, bend=.05, fine_=.012):
    dx, dy = (fbm(seed + 1, 2, 14, 1.5) - .5) * bend + (fbm(seed + 2, 14, 90, 1.2) - .5) * fine_, (fbm(seed + 3, 2, 14, 1.5) - .5) * bend + (fbm(seed + 4, 14, 90, 1.2) - .5) * fine_
    _, e, i, _ = cells(n, seed); e = warp(e, dx, dy); i = map_coordinates(i, [(Y + dy) * N, (X + dx) * N], order=0, mode='grid-wrap'); return 1 - step(wide * .25, wide, e), e, i


def ember():
    a, e, _ = cracks(34, 101, .011); b, e2, _ = cracks(190, 111, .005); hot = step(.42, .6, fbm(121, 2, 9, 1.4)); b *= step(.45, .58, fbm(122, 2, 14, 1.2))
    crack = np.maximum(a * (.55 + .45 * hot), b * .8 * hot); halo = np.exp(-e / .016) * .33 * hot + np.exp(-e2 / .006) * .12 * hot
    rock = fbm(123, 5, 300, 1.05); h = np.minimum(e, .03) * 160 + rock * 4.5 + np.minimum(e2, .012) * 90; ash = step(.52, .72, fbm(124, 4, 120, .9)) * .6
    rgb = flat((.018, .016, .017)) * (.5 + 1.3 * rock)[..., None] + flat((.10, .092, .088)) * (ash * step(.01, .035, e))[..., None] + flat((.2, .012, 0)) * halo[..., None]
    save('ember', rgb, np.clip(crack + halo, 0, 1), h - crack * 3, .78 + .2 * rock - .3 * step(.03, .05, e) * fbm(125, 3, 20), 0)


def stars(seed, n, big_):
    r = np.random.RandomState(seed); a = np.zeros((N, N), 'f4'); m = 30
    pad = np.zeros((N + 2 * m, N + 2 * m), 'f4'); gy, gx = np.mgrid[-m:m + 1, -m:m + 1]
    for i in range(n):
        x, y = r.randint(0, N, 2); f = r.power(.35) if i > big_ else 1.; w = .8 + f * .9; s = np.exp(-(gx ** 2 + gy ** 2) / (2 * w * w)) * (.25 + .75 * f)
        if i < big_:
            s = s + np.exp(-abs(gx) / 7.) * np.exp(-(gy / .8) ** 2) * .8 + np.exp(-abs(gy) / 7.) * np.exp(-(gx / .8) ** 2) * .8 + np.exp(-np.hypot(gx, gy) / 5) * .22
        pad[y:y + 2 * m + 1, x:x + 2 * m + 1] += s
    pad[m:2 * m] += pad[-m:]; pad[-2 * m:-m] += pad[:m]; pad[:, m:2 * m] += pad[:, -m:]; pad[:, -2 * m:-m] += pad[:, :m]
    a = pad[m:-m, m:-m]; return np.clip(a, 0, 1)


def nebula():
    w = lambda a, s, d: warp(a, (fbm(s, 1, 9, 1.6) - .5) * d, (fbm(s + 1, 1, 9, 1.6) - .5) * d)
    a, b, c = (w(fbm(131 + i, 1, 160, 1.45), 141 + 3 * i, .3) for i in range(3)); dust = step(.44, .68, w(fbm(138, 2, 200, 1.4), 151, .2))
    rgb = flat((.006, .004, .022)) + flat((.30, .02, .62)) * step(.46, .8, a)[..., None] ** 1.7 + flat((1, .16, .36)) * step(.56, .86, a * .6 + b * .45)[..., None] ** 1.7 + flat((.02, .35, .85)) * step(.52, .84, b)[..., None] ** 1.5 + flat((1, .62, .25)) * step(.66, .92, a * .5 + c * .55)[..., None]
    save('nebula', rgb * (1 - .85 * dust)[..., None] * (.6 + .8 * fbm(139, 8, 200, .9))[..., None], stars(150, 1100, 16), None, .3, 0, q=84)


def tide():
    dx, dy = (fbm(161, 2, 9, 1.8) - .5) * .13, (fbm(162, 2, 9, 1.8) - .5) * .13
    net = lambda n, s, w: warp(np.exp(-cells(n, s)[1] / w), dx, dy); a = np.clip(net(40, 163, .012) * .95 + net(90, 164, .006) * .45 * fbm(165, 2, 8), 0, 1)
    deep = fbm(166, 1, 6, 1.5); rgb = mix(flat((.0, .045, .10)), flat((.0, .34, .40)), step(.3, .72, deep)) + flat((.12, .5, .46)) * (blur(a, 5) * .35)[..., None]
    save('tide', rgb, a, fbm(167, 3, 22, 2.0) * 16 + blur(a, 2.5) * 2, .16, .1, q=84)


def neon_grid():
    nx, ny = 7, 8; best = None
    u, v = X * nx, Y * ny; d = np.full((N, N), 9.); d2 = d.copy(); who = np.zeros((N, N), int)
    for row in range(-1, ny + 1):
        for col in range(-1, nx + 1):
            cx, cy = col + (.5 if row % 2 else 0) + .25, row + .5; q = np.hypot(u - cx, (v - cy) * .866); m = q < d
            d2 = np.where(m, d, np.minimum(d2, q)); who = np.where(m, (row % ny) * nx + col % nx, who); d = np.minimum(d, q)
    e = (d2 - d) / 2; line = 1 - step(.022, .036, e); inner = (1 - step(.006, .014, abs(e - .13))) * .5; r = np.random.RandomState(171); tone = r.rand(nx * ny)[who]; full = (r.rand(nx * ny)[who] < .14) * step(.16, .2, e) * .4
    scan = .5 + .5 * np.sin(Y * N * np.pi / 3); glow = np.clip(np.maximum.reduce([line, inner * (tone > .35), full * (.6 + .4 * scan)]) + np.exp(-e / .04) * .10, 0, 1)
    save('neon_grid', flat((.010, .012, .030)) * (.6 + 1.6 * tone)[..., None], glow, step(.03, .1, e) * 1.6 - step(.115, .13, e) * .8, .22 + .16 * tone, .6, q=82)


def aurora():
    r = np.random.RandomState(181); rgb = np.zeros((N, N, 3)); total = np.zeros((N, N)); x = X * 2 * np.pi
    for i in range(5):
        base = (i + .5) / 5 + .07 * np.sin(x + r.uniform(0, 6)) + .045 * np.sin(2 * x + r.uniform(0, 6)) + .02 * np.sin(5 * x + r.uniform(0, 6)); up = (base - Y) % 1; l = r.uniform(.22, .36)
        ray = .45 + .55 * step(.3, .75, warp(fbm(190 + i, 5, 90, .9, (1, 60)), np.zeros_like(X), up * .02)); k = np.exp(-up / l * 1.7) * step(0, .012, up) * ray * (.55 + .45 * np.sin(x * 2 + i * 2.1)) * step(.75, .5, up)
        hue = mix(mix(flat((.04, 1, .42)), flat((.02, .55, 1)), step(.1, .4, up / l)), flat((.62, .10, 1)), step(.4, 1.05, up / l)); rgb += hue * k[..., None]; total += k
    save('aurora', rgb / np.maximum(total, .03)[..., None] * np.clip(total * 3, 0, 1)[..., None], np.clip(total, 0, 1), None, .2, 0, q=86)


def blossom(s, c, size, a0, tone, lines):
    for i in range(5):
        a = a0 + i * 2 * np.pi / 5; t = np.linspace(-1, 1, 15); rad = size * (1 - .16 * np.exp(-(t / .16) ** 2)) * (1 - .55 * abs(t) ** 2.6); th = a + t * .56
        s.poly(np.concatenate([[c], np.array(c) + np.stack([np.cos(th), np.sin(th)], 1) * rad[:, None]]), tone)
        for q in (-.22, 0, .22):
            d = np.array([np.cos(a + q), np.sin(a + q)]); lines.line([c + d * size * .2, c + d * size * (.62 if q == 0 else .5)], size * .025); lines.dot(c + d * size * (.64 if q == 0 else .52), size * .035)
        lines.line([c + size * .16 * np.array([np.cos(a + .63), np.sin(a + .63)]), c + size * .72 * np.array([np.cos(a + .63), np.sin(a + .63)])], size * .03)
    lines.dot(c, size * .1)


def cherry_lacquer():
    r = np.random.RandomState(203); g, pale, lines = Sheet(), Sheet(), Sheet()
    for _ in range(6):
        p, a = r.rand(2), r.uniform(-.7, .7) + (np.pi if r.rand() < .5 else 0); path = [p]
        for i in range(26):
            a += r.normal(0, .23); p = p + .021 * np.array([np.cos(a), np.sin(a)]); path.append(p)
            if i % 6 == 4:
                b, q, twig = a + r.choice([-1, 1]) * r.uniform(.5, .9), p, [p]
                for _ in range(6):
                    b += r.normal(0, .2); q = q + .014 * np.array([np.cos(b), np.sin(b)]); twig.append(q)
                for j in range(6):
                    g.line(twig[j:j + 2], .0042 * (1 - j / 8))
        for j in range(26):
            g.line(path[j:j + 2], .009 * (1 - j / 34))
    for c, size in discs(204, ((.075, 26), (.052, 60), (.034, 60)), 1.05):
        s = g if r.rand() < .72 else pale; blossom(s, c, size, r.uniform(0, 6), 1., lines)
        if s is pale: blossom(g, c, size, 0, 0., Sheet()) if False else None
    for _ in range(90):
        c, a, l = r.rand(2), r.uniform(0, 6.28), r.uniform(.008, .016); d, e = np.array([np.cos(a), np.sin(a)]), np.array([-np.sin(a), np.cos(a)]); g.poly([c - d * l, c - e * l * .5, c + d * l * .8 - e * l * .15, c + d * l * .7, c + d * l * .8 + e * l * .15, c + e * l * .5], 1.)
    g, p, v = g.done(), pale.done(), lines.done(); dust = step(.80, .88, fbm(205, 200, 420, 0)) * step(.45, .7, fbm(206, 2, 7)); m = np.clip(np.maximum(g, p), 0, 1); deep = fbm(207, 1, 8, 1.4)
    rgb = mix(flat((.30, .004, .010)), flat((.62, .014, .022)), step(.3, .7, deep)); rgb = mix(rgb, flat((1, .60, .2)), np.clip(g + dust * .8, 0, 1)); rgb = mix(rgb, flat((.96, .78, .74)), p); rgb = mix(rgb, flat((.33, .05, .03)), v * m * .9)
    save('cherry_lacquer', rgb, 0, blur(m, 1.4) * 1.6 - v * m, .30 - .08 * m, np.clip(.45 + m * .55 + dust * .5, 0, 1))


def circuit():
    r = np.random.RandomState(211); n = 64; used = np.zeros((n, n), bool); metal, live, pads, chips = Sheet(), Sheet(), Sheet(), Sheet(); at = lambda q: (np.array(q) + .5) / n
    for _ in range(9):
        x, y = r.randint(0, n, 2); w, h = r.choice([5, 7, 9], 2)
        if used[np.ix_(np.arange(y - 1, y + h + 1) % n, np.arange(x - 1, x + w + 1) % n)].any(): continue
        used[np.ix_(np.arange(y, y + h) % n, np.arange(x, x + w) % n)] = True; a, b = np.array([x, y]) / n, np.array([x + w, y + h]) / n
        chips.poly([a, (b[0], a[1]), b, (a[0], b[1])], 1.)
        for i in range(w): [pads.poly([at((x + i, yy)) + np.array(o) * .0038 for o in ((-1, -1.8), (1, -1.8), (1, 1.8), (-1, 1.8))], 1.) for yy in (y - .7, y + h - .3)]
    ways = [(1, 0), (1, 1), (0, 1), (-1, 1), (-1, 0), (-1, -1), (0, -1), (1, -1)]
    for i in range(900):
        x, y = r.randint(0, n, 2)
        if used[y % n, x % n]: continue
        d = r.choice([0, 0, 0, 4, 4, 4, 1, 3, 5, 7, 2, 6]); path = [(x, y)]; used[y % n, x % n] = True
        for _ in range(r.randint(4, 26)):
            for turn in ((0, 1, -1) if r.rand() < .86 else (1, -1, 0)):
                dx, dy = ways[(d + turn) % 8]; X1, Y1 = path[-1][0] + dx, path[-1][1] + dy
                if not used[Y1 % n, X1 % n]:
                    d = (d + turn) % 8; path.append((X1, Y1)); used[Y1 % n, X1 % n] = True; break
            else: break
        if len(path) < 3: continue
        s, wide = (live, .0042) if r.rand() < .2 else (metal, .0036); s.line([at(q) for q in path], wide)
        for q in (path[0], path[-1]): pads.dot(at(q), .0058); (live if s is live else metal).dot(at(q), .0044)
    m, l, p, c = metal.done(), live.done(), pads.done(), chips.done(); hole = p * 0; cop = np.clip(np.maximum(m, p) - l * .9, 0, 1); top = np.maximum.reduce([m, l, p])
    rgb = mix(flat((.004, .040, .030)) * (.7 + .6 * fbm(212, 2, 40))[..., None], flat((.012, .11, .075)), blur(top, 3) * .6); rgb = mix(rgb, flat((1, .58, .2)), cop); rgb = mix(rgb, flat((.012, .013, .015)), c); rgb = mix(rgb, flat((.05, .5, .3)), l * (1 - c))
    save('circuit', rgb, np.clip(l * (1 - c) + blur(l, 5) * .22, 0, 1), blur(top, 1) * 1.6 + blur(c, 1.2) * 4, np.where(c > .5, .5, .32 - .1 * cop), np.clip(cop * (1 - c), 0, 1), q=84)


def prism():
    _, e, i, v = cells(30, 221); r = np.random.RandomState(222); a = np.arctan2(v[..., 1], v[..., 0]); sides = r.randint(5, 8, 30)[i]; off = r.uniform(0, 6.28, 30)[i]; k = np.floor((a + off) / (2 * np.pi) * sides); mid = (k + .5) / sides * 2 * np.pi - off
    table = np.hypot(v[..., 0], v[..., 1]) < .022 + .02 * r.rand(30)[i]; who = np.where(table, i * 11, i * 11 + 1 + k.astype(int) % 9) % 4096; rnd = r.rand(4096)[who]
    tilt = np.dstack([np.cos(mid), np.sin(mid)]) * np.where(table, 0, .20 + .16 * rnd)[..., None]; seam = 1 - step(.0008, .0026, e)
    save('prism', flat((.03, .03, .045)) * (.6 + rnd)[..., None] + flat((.6, .6, .65)) * (seam * .5)[..., None], np.clip(rnd * .92 + seam * .0, 0, 1), None, .10 + .1 * seam, .92, tilt * (1 - seam)[..., None], q=90)


def bolt(s, glow, p, a, l, wide, r, deep=0):
    path = [np.array(p)]
    for i in range(int(l / .016)):
        a += r.normal(0, .42); a2 = a; p = path[-1] + .016 * np.array([np.cos(a2), np.sin(a2)]); path.append(p)
        if deep < 2 and r.rand() < .16: bolt(s, glow, p, a + r.choice([-1, 1]) * r.uniform(.5, 1.), l * r.uniform(.2, .45), wide * .55, r, deep + 1)
        a += (path[0][0] * 0)
    for i in range(len(path) - 1):
        s.line(path[i:i + 2], wide * (1 - .7 * i / len(path)))


def storm():
    r = np.random.RandomState(231); s = Sheet()
    for _ in range(5): bolt(s, None, r.rand(2), r.uniform(0, 6.28), .62, .0055, r)
    b = s.done(); billow = lambda q: 1 - abs(fbm(q, 2, 200, 1.35) * 2 - 1) ** .8; w = .22; c = warp(billow(232), (fbm(233, 1, 8, 1.6) - .5) * w, (fbm(234, 1, 8, 1.6) - .5) * w) * .6 + fbm(235, 1, 60, 1.6) * .5
    k = step(.45, 1.02, c); rgb = mix(flat((.006, .009, .022)), flat((.13, .17, .30)), k ** 1.5) + flat((.10, .06, .30)) * (step(.5, .75, fbm(236, 1, 5)) * k)[..., None] * .6 + flat((.2, .3, .6)) * (blur(b, 10) * .9)[..., None]
    save('storm', rgb, np.clip(b * .95 + blur(b, 3.5) * .55 + blur(b, 12) * .5, 0, 1), None, .4, 0, q=84)


def kintsugi():
    a, e, i = cracks(17, 241, .0085, .11, .006); b, e2, _ = cracks(60, 251, .0045, .09, .006); some = step(.5, .56, fbm(252, 1, 6)); seam = np.clip(np.maximum(a, b * some), 0, 1); hair = cracks(700, 261, .0011, .02, .01)[0] * step(.42, .6, fbm(253, 2, 9)) * .5
    r = np.random.RandomState(242); tone = r.rand(17)[i]; glaze = mix(flat((.80, .775, .70)), flat((.60, .70, .70)), step(.35, .75, fbm(254, 1, 7))); ink = np.zeros((N, N)); s = Sheet()
    for c, size in discs(256, ((.12, 14), (.07, 40)), 1.1):
        for q in np.linspace(1, .25, 5): t = np.linspace(0, 2 * np.pi, 60); s.line(np.array(c) + np.stack([np.cos(t), np.sin(t)], 1) * size * q, size * .045)
    dark = (tone < .3); wave = s.done(); rgb = np.where(dark[..., None], mix(flat((.012, .035, .16)), flat((.55, .6, .7)), wave * .75), mix(glaze, flat((.03, .09, .33)), wave * (tone > .62) * .85)) * (1 - hair * .55)[..., None]; rgb = mix(rgb, flat((1, .66, .22)), seam)
    save('kintsugi', rgb, 0, np.minimum(blur(seam, 2) * 1.2, 1) * 2.6 + fbm(255, 2, 14, 2) * 4, .22 + .06 * seam + .15 * seam * fbm(257, 20, 120, .5), seam, q=86)


def riot():
    r = np.random.RandomState(271); s = Sheet(3); pal = [hexed(h) for h in ('ff1f6b', '00c2ff', 'ffd400', '111318', 'f4f1ea', '7a2bff', '19e38a', 'ff6a00')]; s.a[:] = pal[3]
    def splat(c, size, v):
        t = np.linspace(0, 2 * np.pi, 80, endpoint=False); k = np.random.RandomState(r.randint(1e6)); rad = np.ones(80)
        for _ in range(7): rad += k.uniform(.2, .8) * np.exp(-((t - k.uniform(0, 6.28) + np.pi) % (2 * np.pi) - np.pi) ** 2 / .012)
        s.poly(np.array(c) + np.stack([np.cos(t), np.sin(t)], 1) * (rad * size)[:, None], v)
        for _ in range(16): q, l = k.uniform(0, 6.28), size * k.uniform(1.4, 3.1); s.dot(np.array(c) + np.array([np.cos(q), np.sin(q)]) * l, size * k.uniform(.03, .16), v)
    for i in range(16):
        c, a, w, l = r.rand(2), r.uniform(-.5, .5), r.uniform(.04, .09), r.uniform(.2, .42); d, e = np.array([np.cos(a), np.sin(a)]), np.array([-np.sin(a), np.cos(a)]); v = pal[[0, 1, 2, 5, 7, 4, 6, 0][i % 8]]
        for q in np.linspace(-1, 1, 22): o, z = r.uniform(-.05, .05, 2); s.line([c - d * (l + o) + e * w * q, c + d * (l * r.uniform(.8, 1.1) + z) + e * w * q], w * .11, v)
    for i in range(9): splat(r.rand(2), r.uniform(.03, .055), pal[[2, 0, 1, 4, 6, 7, 5, 0, 3][i]])
    for i in range(7):
        c, v = r.rand(2), pal[[3, 4, 2, 3, 0, 4, 1][i]]
        for x in range(-7, 8):
            for y in range(-7, 8):
                q = np.hypot(x, y) / 7.5
                if q < 1: s.dot(c + np.array([x + .5 * (y % 2), y * .866]) * .0135, .0058 * (1 - q) ** .6, v)
    for i in range(5):
        c, z, v = r.rand(2), r.uniform(.05, .08), pal[[2, 4, 1, 0, 2][i]]; b = np.array([(.1, -1), (-.55, .15), (-.05, .15), (-.25, 1), (.55, -.2), (.08, -.2), (.4, -1)]); a = r.uniform(-.5, .5); m = np.array([[np.cos(a), -np.sin(a)], [np.sin(a), np.cos(a)]]); s.poly(c + (b * 1.22) @ m.T * z, pal[3]); s.poly(c + b @ m.T * z, v)
    for i in range(6):
        c, a, w = r.rand(2), r.choice([0, np.pi]), r.uniform(.016, .024); d = np.array([np.cos(a), np.sin(a)]); e = np.array([0, 1])
        for j in range(4): o = c + d * j * w * 1.7; s.poly([o - e * w * 1.6, o + d * w - e * w * 1.6, o + d * w * 2.1, o + d * w + e * w * 1.6, o + e * w * 1.6, o + d * w * 1.1], pal[[4, 2, 0, 3, 1, 4][i]])
    save('riot', s.done() * (.88 + .2 * fbm(272, 20, 300, .5))[..., None], 0, fbm(273, 10, 200, .9) * 1.2, .38, 0, q=84)


ALL = [fine, woodland, digital, tiger, splinter, gold, damascus, forged_carbon, oil_slick, ember, nebula, tide, neon_grid, aurora, cherry_lacquer, circuit, prism, storm, kintsugi, riot]
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for f in ALL:
        if len(sys.argv) < 2 or f.__name__ in sys.argv[1:]:
            f()
