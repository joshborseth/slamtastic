"""The camouflages of winners: one in the spirit of each division, a wreath, and what falls from the roof after a final. Made like the others, with the brushes of camos.py.

uv run --with pillow --with numpy --with scipy --with opencv-python-headless python3 tools/camos_trophy.py [name ...]
"""
import sys

import numpy as np

from camos import N, X, Y, Sheet, blur, cells, discs, fbm, flat, mix, save, step, warp

line_ = lambda seed, n=4096: np.random.RandomState(seed).rand(n).astype('f4')


def soft(seed, x):
    """Random hills along a line."""
    r = line_(seed); i = np.floor(x).astype(int); k = x - i; k = k * k * (3 - 2 * k); return r[i % 4096] * (1 - k) + r[(i + 1) % 4096] * k


def ramp(t, stops):
    return np.dstack([np.interp(t, [s[0] for s in stops], [s[1][i] for s in stops]) for i in range(3)])


def cast_iron():
    # Beaten with a round hammer while it was red, then left out in the rain.
    a, e, i, _ = cells(170, 301); b, _, _, _ = cells(640, 302); pit = np.clip(a / .062, 0, 1.2) ** 2; small = np.clip(b / .032, 0, 1.2) ** 2; sand = fbm(303, 40, 300, .8); h = blur(pit * 7 + small * 2.2, 1.2) + sand * 1.1
    rust = step(.50, .66, fbm(304, 2, 40, 1.3)) * step(.25, .62, fbm(305, 20, 300, .8)) * (1 - .75 * step(.55, 1, pit)); high = step(.55, 1.05, pit * .7 + small * .35)
    iron = flat((.070, .071, .076)) * (.55 + .4 * sand + 1.1 * high)[..., None]; rgb = mix(iron, flat((.19, .058, .016)) * (.45 + 1.1 * fbm(306, 10, 200, 1))[..., None], rust * .92)
    save('cast_iron', rgb, 0, h, (.46 + .22 * sand - .22 * high + .4 * rust), 1 - rust, q=78, qn=58)


def cold_steel():
    # The rings a spinning felt leaves on polished steel, each laid half over the last.
    n = 14; u, v = X * n, Y * n; top = np.full((N, N), -1.); r, th, who = np.zeros((N, N)), np.zeros((N, N)), np.zeros((N, N), int)
    for order, (dj, di) in enumerate([(j, i) for j in (-1, 0, 1) for i in (-1, 0, 1)]):
        cj, ci = np.floor(v) + dj + .5, np.floor(u) + di + .5; d = np.hypot(u - ci, v - cj); m = d < .80
        r, th, who, top = np.where(m, d, r), np.where(m, np.arctan2(v - cj, u - ci), th), np.where(m, (cj % n).astype(int) * n + (ci % n).astype(int), who), np.where(m, order, top)
    turn = line_(311)[who] * 6.28; groove = soft(312, r * 34 + who * 53) * .6 + soft(313, r * 90 + who * 37) * .4; slope = (soft(312, r * 34 + who * 53 + .5) - soft(312, r * 34 + who * 53 - .5)) * .20 + (soft(313, r * 90 + who * 37 + .5) - soft(313, r * 90 + who * 37 - .5)) * .12
    rim = step(.70, .79, r); fan = .5 + .5 * np.cos(2 * th + turn * .15); cloud = fbm(314, 1, 6, 1.5); tone = mix(flat((.40, .45, .50)), flat((.27, .38, .52)), step(.35, .7, cloud))
    save('cold_steel', tone * (.52 + .38 * groove + .42 * fan ** 2)[..., None] * (1 - .55 * rim)[..., None], 0, None, .17 + .12 * groove + .2 * rim, 1, np.dstack([np.cos(th), np.sin(th)]) * (slope + rim * .12)[..., None], q=86)


def cobalt_bloom():
    # Glaze in which crystals grew while it cooled: needles from one middle, a pale rim, deep blue between them.
    r = np.random.RandomState(321); rgb = mix(flat((.003, .018, .13)), flat((.004, .06, .34)), step(.3, .7, fbm(322, 1, 9, 1.5))); shine = np.zeros((N, N)); tilt = np.zeros((N, N, 2)); wob = (fbm(323, 4, 40, 1.4) - .5) * .5
    for k, (c, size) in enumerate(discs(324, ((.15, 40), (.095, 120), (.06, 260), (.035, 500)), .80)):
        d = np.stack([X, Y], 2) - c + .5; d = d % 1 - .5; q = np.hypot(d[..., 0], d[..., 1]) / size * (1 + wob * .5); a = np.arctan2(d[..., 1], d[..., 0]) + wob * .5; on = q < 1
        needle = soft(330 + k, (a / 6.2832 + .5) * 46) * .55 + soft(400 + k, (a / 6.2832 + .5) * 150) * .45; bundle = soft(500 + k, (a / 6.2832 + .5) * 9); body = np.where(on, (1 - step(.86, 1, q)) * (.25 + .75 * needle) * (.45 + .75 * bundle) * (.35 + .65 * q), 0); rim = np.where(on, np.exp(-((q - .93) / .035) ** 2), 0)
        rgb = mix(rgb, mix(flat((.004, .035, .30)), flat((.16, .38, .95)), np.clip(body * 1.1, 0, 1) ** 1.4), np.where(on, np.clip(.35 + body, 0, 1) * (1 - step(.95, 1, q)), 0)); rgb = mix(rgb, flat((.45, .70, 1)), rim * .5); shine = np.maximum(shine, body); s = np.where(on, (needle - .5) * .34, 0); tilt += np.dstack([-np.sin(a), np.cos(a)]) * s[..., None]
    save('cobalt_bloom', rgb, 0, None, .20 - .08 * shine, np.clip(.25 + shine * .8, 0, 1), tilt, q=88, qn=74)


def titanium_scale():
    # Scales, each coloured by a flame held to its tip.
    nx, ny = 11, 18; u, v = X * nx, Y * ny; best = np.full((N, N), -9.); q, who, cu, cv = np.zeros((N, N)), np.zeros((N, N), int), np.zeros((N, N)), np.zeros((N, N))
    for dj in (2, 1, 0, -1):
        row = np.floor(v) + dj
        for di in (-1, 0, 1):
            ci = np.floor(u - .5 * (row % 2)) + di + .5 + .5 * (row % 2); du, dv = (u - ci), (v - row) * nx / ny * 1.0; d = np.hypot(du * 1.02, dv * .86); m = (d < .66) & (dv > -.02)
            q, who, cu, cv = np.where(m, d / .66, q), np.where(m, (row % ny).astype(int) * nx + (np.floor(ci) % nx).astype(int), who), np.where(m, du, cu), np.where(m, dv, cv)
    heat = np.clip(q * .92 + (fbm(341, 1, 5, 1.5) - .5) * .85 + (line_(342)[who] - .5) * .16, 0, 1); rgb = ramp(heat, ((.0, (.40, .37, .34)), (.22, (.62, .40, .13)), (.42, (.62, .16, .16)), (.58, (.36, .08, .46)), (.74, (.07, .14, .62)), (.9, (.05, .42, .70)), (1, (.30, .66, .66))))
    edge = step(.90, 1, q); keel = np.exp(-(cu / .035) ** 2) * (1 - step(.7, .95, q)); brush = fbm(343, 30, 400, .3, (2.5, .2))
    save('titanium_scale', rgb * (.66 + .5 * brush)[..., None] * (1 - .8 * edge)[..., None], 0, blur(q ** 2 * 6.5 * (1 - edge) + keel * 1.6 + edge * 1, .8), .24 + .12 * brush + .3 * edge, 1, q=86)


def osmium():
    # The heaviest metal there is, grown into splinters, with light deep in the cracks.
    _, e, i, v = cells(150, 351, 1, 1); _, e2, i2, v2 = cells(620, 352); r = np.random.RandomState(353); turn, lean = r.uniform(0, 6.28, 5000), r.uniform(.1, .34, 5000); part = step(.45, .55, fbm(354, 2, 6)) > .5; k = np.where(part, i2 + 200, i); edge = np.where(part, np.minimum(e2, e), e)
    tilt = np.dstack([np.cos(turn[k]), np.sin(turn[k])]) * lean[k][..., None]; seam = 1 - step(.001, .0045, edge); hot = step(.48, .66, fbm(355, 1, 7, 1.3)); glow = np.clip(seam * hot + np.exp(-edge / .008) * .32 * hot, 0, 1); tone = r.rand(5000)[k] ** 2
    rgb = mix(flat((.018, .014, .034)), flat((.14, .10, .24)), tone) * (.7 + .5 * fbm(356, 20, 300, .6))[..., None]; save('osmium', mix(rgb, flat((.10, .03, .26)), glow * .8), glow, None, .16 + .24 * r.rand(5000)[k], .95, tilt * (1 - seam)[..., None], q=86)


def iridium():
    # A map of hills: thin lines of the same height, every fifth one strong.
    f = warp(fbm(361, 1, 5, 1.7), (fbm(362, 2, 8, 1.7) - .5) * .06, (fbm(363, 2, 8, 1.7) - .5) * .06) * 34; gy, gx = np.gradient(np.pad(f, 1, 'wrap')); slope = np.hypot(gx, gy)[1:-1, 1:-1] + 1e-4; d = abs(f - np.round(f)) / slope; fifth = np.round(f).astype(int) % 5 == 0
    thin = (1 - step(.7, 1.9, d)) * .42; bold = (1 - step(1.5, 3.2, d)) * fifth; g = np.clip(np.maximum(thin, bold) + blur(bold, 5) * .28, 0, 1); level = np.floor(f); tone = (level % 5) / 5
    rgb = mix(flat((.006, .034, .036)), flat((.02, .13, .125)), tone) * (.75 + .5 * fbm(364, 30, 300, .4, (2, .3)))[..., None]; save('iridium', mix(rgb, flat((.05, .5, .42)), np.maximum(thin, bold) * .7), g, blur(level, .8) * .9, .26 + .1 * tone, .85, q=86)


def slammer():
    # Flames, the way they are painted on fast cars: drops with a round head that trail off in a curl, yellow at the head and red at the tip, a thin pale line round each.
    r = np.random.RandomState(371); wide, body, heat = Sheet(), Sheet(), Sheet()
    def lick(x0, y0, l, w, curl, up):
        t = np.linspace(0, 1, 60); x = x0 + t * l; y = y0 + up * t ** 1.5 + curl * np.sin(t * 5.4) * t ** .7; half = w * np.sin(np.pi * t ** .42) ** .8 * (1 - .35 * t); p = np.stack([x, y], 1); d = np.gradient(p, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); m = np.stack([-d[:, 1], d[:, 0]], 1)
        for s, more in ((wide, .0044), (body, 0)):
            h = (half + more)[:, None]; q = np.concatenate([p + m * h, (p - m * h)[::-1]]); s.poly(q - (more, 0), 1.)
        for j in range(59):
            heat.line(p[j:j + 2], half[j] * 2.2 + .006, float(np.clip(t[j] * 1.2 - .08, .01, 1)))
    n = 6
    for k, x0 in enumerate((.0, .33, .67)):
        for i in range(n):
            y0 = (i + k / 3) / n + r.uniform(-.012, .012); lick(x0 + r.uniform(-.05, .05), y0, r.uniform(.36, .50), r.uniform(.026, .036), r.choice([-1, 1]) * r.uniform(.018, .034), r.uniform(-.03, .03))
    o, b, t = wide.done(), body.done(), blur(heat.done(), 4); fleck = step(.80, .9, fbm(372, 200, 420, 0)); black = flat((.007, .007, .009)) + flat((.10, .07, .02)) * (fleck * .55)[..., None]
    fire = ramp(np.clip(t + (fbm(373, 2, 20, 1.3) - .5) * .22, 0, 1), ((0, (1, .76, .03)), (.35, (1, .48, .012)), (.7, (.88, .13, .01)), (1, (.42, .014, .01)))); rgb = mix(mix(black, flat((.92, .90, .84)), o), fire, b)
    save('slammer', rgb, 0, blur(o, 1.2) * .5, .30, np.clip(fleck * (1 - o) * .8, 0, 1), q=84)


def laurel():
    # Green enamel over turned silver, with wreaths of gold.
    r = np.random.RandomState(381); gold, vein = Sheet(), Sheet(); lean = np.zeros((N, N))
    def leaf(p, a, l):
        t = np.linspace(0, 1, 12); d, e = np.array([np.cos(a), np.sin(a)]), np.array([-np.sin(a), np.cos(a)]); mid = np.array(p) + d * (t * l)[:, None]; side = e * (np.sin(np.pi * t ** .8) * l * .23)[:, None]; gold.poly(np.concatenate([mid + side, (mid - side)[::-1]]), 1.); vein.line([p + d * l * .12, p + d * l * .86], l * .045)
    for c, size in discs(382, ((.15, 60), (.095, 120), (.058, 300)), 1.0):
        a0 = r.uniform(-.5, .5) - np.pi / 2
        for s in (-1, 1):
            n = 9; t = np.linspace(.12, 2.55, 40); ring = np.array(c) + np.stack([np.cos(a0 + np.pi + s * t), np.sin(a0 + np.pi + s * t)], 1) * size * .74
            for j in range(39):
                gold.line(ring[j:j + 2], size * .035)
            for j in range(n):
                q = .25 + 2.2 * j / (n - 1); p = np.array(c) + size * .74 * np.array([np.cos(a0 + np.pi + s * q), np.sin(a0 + np.pi + s * q)]); way = a0 + np.pi + s * (q + np.pi / 2)
                for o in (-.62, .62):
                    leaf(p, way + o, size * (.34 - .012 * j))
        a = a0 + np.arange(11) * np.pi / 5; rad = np.where(np.arange(11) % 2, .16, .38) * size; gold.poly(np.array(c) + np.stack([np.cos(a), np.sin(a)], 1)[:-1] * rad[:-1, None], 1.)
    g, v = gold.done(), vein.done(); wave = .5 + .5 * np.sin(2 * np.pi * (Y * 46 + .55 * np.sin(2 * np.pi * X * 9)) + 2.2 * np.sin(2 * np.pi * (X * 5 + Y * 3))); deep = fbm(383, 1, 7, 1.5)
    rgb = mix(flat((.002, .030, .016)), flat((.006, .125, .058)), step(.25, .75, deep) * .6 + wave * .4); rgb = mix(rgb, flat((1, .62, .20)) * (1 - .55 * v)[..., None], g); save('laurel', rgb, 0, blur(g, 1.3) * 2.2 - v * 1.2 + wave * .35 * (1 - g), .20 + .06 * g, np.clip(.3 + g, 0, 1), q=87)


def confetti():
    # What comes down when the cup goes up: foil and ribbons on black lacquer.
    r = np.random.RandomState(391); pal = [np.array(q) for q in ((1, .66, .20), (.80, .82, .86), (1, .30, .02), (.95, .93, .88), (1, .78, .04), (.05, .42, .95))]; s, m, lean = Sheet(3), Sheet(), Sheet(2)
    for i in range(16):
        p, a, l, w, v = r.rand(2), r.uniform(0, 6.28), r.uniform(.12, .22), r.uniform(.010, .016), pal[r.randint(6)]; t = np.linspace(0, 1, 46); d, e = np.array([np.cos(a), np.sin(a)]), np.array([-np.sin(a), np.cos(a)]); wave = np.sin(t * r.uniform(14, 22)); path = p + d * (t * l)[:, None] + e * (wave * .016)[:, None]
        for j in range(45):
            k = .42 + .58 * abs(np.cos(t[j] * 18)); s.line(path[j:j + 2], w, tuple(float(q) for q in v * k)); m.line(path[j:j + 2], w); lean.line(path[j:j + 2], w, (float(.5 + .3 * wave[j]), .5))
    for i in range(620):
        c, a, w, h = r.rand(2), r.uniform(0, 6.28), r.uniform(.007, .013), r.uniform(.004, .010); d, e = np.array([np.cos(a), np.sin(a)]), np.array([-np.sin(a), np.cos(a)]); q = [c - d * w - e * h, c + d * w - e * h, c + d * w + e * h, c - d * w + e * h]; v = pal[r.choice(6, p=(.30, .22, .16, .12, .13, .07))] * r.uniform(.5, 1.)
        s.poly(q, tuple(float(z) for z in v)); m.poly(q, 1.); lean.poly(q, (float(r.uniform(.2, .8)), float(r.uniform(.2, .8))))
    rgb, k, t = s.done(), np.clip(m.done(), 0, 1), lean.done(); dust = step(.84, .92, fbm(392, 200, 420, 0)) * step(.4, .7, fbm(393, 1, 6)); base = flat((.008, .008, .011)) + flat((.55, .36, .10)) * (dust * .6)[..., None]
    save('confetti', mix(base, rgb / np.maximum(k, .05)[..., None], k), 0, None, .24 - .06 * k, np.clip(k + dust, 0, 1), (t - .5 * k[..., None]) * .9 + np.dstack([np.zeros((N, N))] * 2), q=86)


ALL = [cast_iron, cold_steel, cobalt_bloom, titanium_scale, osmium, iridium, slammer, laurel, confetti]
if __name__ == '__main__':
    for f in ALL:
        if len(sys.argv) < 2 or f.__name__ in sys.argv[1:]:
            f()
