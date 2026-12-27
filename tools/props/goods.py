"""Builds Stormbreak's market goods, army gear and the island across the bay.

uv run --with numpy,pillow python3 tools/props/goods.py <out folder> [name...]
"""
import io
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shapes import *  # noqa: E402,F403

OUT = sys.argv[1]; ONLY = sys.argv[2:]
PINE, OAK, GREY, IRON, OLIVE, SAND = (hexa(h) for h in (0xb8966e, 0x7d6148, 0x9c8f80, 0x2f2c29, 0x59603c, 0xb7a27a))
MADE = {}
def made(fn): MADE[fn.__name__] = fn; return fn
def png(im): b = io.BytesIO(); im.save(b, 'PNG'); return b.getvalue()


def ball(P, x, y, z, r, col, seg=8, mat='whitewash', long=1.0):
    ts = np.linspace(-math.pi / 3, math.pi / 2, 5); lathe(P, mat, x, z, [(max(.002, r * math.cos(t)), y + r * long * math.sin(t)) for t in ts], col, seg)


def tray(P, rnd, w=.62, d=.44, h=.2):
    """A shallow box of thin boards."""
    for s in (-1, 1):
        for y in (.055, .15): plank(P, (-w / 2, y, s * d / 2), (w / 2, y, s * d / 2), .085, .012, rnd, shade(PINE, rnd.near(1.05, .15)), up=(0, 0, 1)); plank(P, (s * w / 2, y, -d / 2), (s * w / 2, y, d / 2), .085, .012, rnd, shade(PINE, rnd.near(1, .15)), up=(1, 0, 0))
        for e in (-1, 1): block(P, 'timber', (s * (w / 2 - .03), 0, e * (d / 2 - .03)), (s * (w / 2 - .005), h + .02, e * (d / 2 - .005)), shade(PINE, .8), .003)
    block(P, 'timber', (-w / 2, .0, -d / 2), (w / 2, .02, d / 2), shade(PINE, .6), .003)


def fruit(P, rnd, r, tones, long=1.0, w=.62, d=.44):
    """Fills a tray, heaped in the middle."""
    nx, nz = int((w - .04) / (r * 2)), int((d - .04) / (r * 2))
    for layer, y in ((0, .13), (1, .13 + r * 1.35)):
        for i in range(nx - layer * 2 + (layer == 1)):
            for k in range(nz - layer): ball(P, (i - (nx - layer * 2 + (layer == 1) - 1) / 2) * r * 2 + rnd.near(0, r * .15), y + rnd.near(0, r * .15), (k - (nz - layer - 1) / 2) * r * 2 + rnd.near(0, r * .15), r * rnd.near(1, .08), shade(tones[int(rnd.integers(len(tones)))], rnd.near(1, .15)), 6, long=long)


@made
def oranges(P, rnd): tray(P, rnd); fruit(P, rnd, .047, [hexa(0xe8841a), hexa(0xf09a22), hexa(0xd8701a)])
@made
def limes(P, rnd): tray(P, rnd); fruit(P, rnd, .04, [hexa(0x7fa326), hexa(0x98b52e), hexa(0x5f8c22)])
@made
def mangoes(P, rnd): tray(P, rnd); fruit(P, rnd, .055, [hexa(0xd2452a), hexa(0xe8a02a), hexa(0xc83a34), hexa(0xe0702a)], .85)
@made
def coconuts(P, rnd): tray(P, rnd, .7, .5); fruit(P, rnd, .085, [hexa(0x6a4a30), hexa(0x7c5a3a), hexa(0x8fae4a)], 1.05, .7, .5)


@made
def fish(P, rnd):
    """A tray of the morning's catch on ice."""
    tray(P, rnd, .8, .46); g = np.array([[(x, .15 + .018 * noise(vec(x * 14, 0, z * 14)), z) for x in np.linspace(-.38, .38, 16)] for z in np.linspace(.21, -.21, 9)]); sheet(P, 'whitewash', g, col=hexa(0xdfeef2))
    for i in range(7):
        x = -.33 + i * .11; a = rnd.near(0, .1); l = rnd.near(.34, .03); c = [hexa(0x8fa4ae), hexa(0xc8785e), hexa(0xa9b4b0)][i % 3]; Q = Piece('q'); ts = np.linspace(0, 1, 8); pts = [(0, .02, (t - .5) * l) for t in ts]; r = [.004, .026, .036, .036, .03, .02, .01, .005]; tube(Q, 'metal', pts, r, c, 8)
        for s in (-1, 1): sheet(Q, 'metal', np.array([[(0, .02, l / 2 - .02), (0, .02 + s * .02, l / 2 + .03)], [(.004, .021, l / 2 - .02), (.004, .02 + s * .05, l / 2 + .06)]]), col=c, two=True)
        P.take(Q, turn((x, .165, rnd.near(0, .015)), a))


def spice(P, rnd, x, z, r, h, col, sack=0xb79a6a):
    """An open sack with a heap of colour in it."""
    c = hexa(sack); lathe(P, 'canvas', x, z, [(r * .86, 0), (r * 1.02, h * .3), (r * .98, h * .75), (r * .9, h * .94), (r * 1.0, h), (r * .98, h * 1.03), (r * .86, h * .98)], shade(c, rnd.near(1, .1)), 14)
    lathe(P, 'whitewash', x, z, [(r * .9, h * .96), (r * .6, h * 1.1), (r * .25, h * 1.27), (.004, h * 1.33)], col, 14)


@made
def spices(P, rnd):
    """Four sacks of spice, the brightest thing on the market."""
    for x, z, r, h, c in ((-.3, .05, .2, .42, 0xc8371c), (.12, .12, .19, .38, 0xe2a01c), (.5, .02, .18, .4, 0x6e8a2a), (.1, -.27, .2, .5, 0x9a3a12)): spice(P, rnd, x, z, r, h, hexa(c))


@made
def pots(P, rnd):
    """Clay jars, one with a blue band."""
    for x, z, k, c, b in ((-.3, 0, 1, 0xb8683c, 0x2c6fa8), (.22, .1, .72, 0xc27a4a, 0xc27a4a), (.05, -.32, .85, 0xa65a34, 0xe6d3a8)):
        prof = [(.12, 0), (.21, .12), (.27, .3), (.255, .45), (.17, .6), (.115, .66), (.115, .74), (.15, .78), (.15, .8), (.1, .78), (.09, .6)]; cols = np.array([hexa(b) if .28 < y < .47 else hexa(c) for _, y in prof]); lathe(P, 'whitewash', x, z, [(r * k, y * k) for r, y in prof], cols, 18)


def woven(seed, pal, w=192, h=320):
    """A rug: borders, diamonds and zigzags in few colours, a little uneven like hand work."""
    n = np.zeros((h, w, 3)); y, x = np.mgrid[0:h, 0:w]; fx, fy = np.abs(x - w / 2 + .5), np.abs(y - h / 2 + .5); edge = np.minimum(w / 2 - fx, h / 2 - fy); col = lambda i: np.array([(pal[i] >> 16) & 255, (pal[i] >> 8) & 255, pal[i] & 255], float); n[:] = col(0)
    d = (fx / 34 + np.abs((y % 80) - 40) / 40); k = np.floor(d * 5).astype(int) % 4
    for i in range(4): n[k == i] = col([0, 1, 2, 3][i])
    zig = (np.abs((y + 6) % 24 - 12) + 0); band = (edge > 16) & (edge < 32); n[band] = col(1); n[band & (np.abs(edge - 18 - zig * .9) < 2.5)] = col(3); n[(edge >= 32) & (edge < 36)] = col(2); n[(edge >= 12) & (edge <= 16)] = col(2); n[edge < 12] = col(0); n[(edge < 8) & (edge > 5)] = col(3)
    r = np.random.default_rng(seed); n *= (1 + .10 * (r.random((h, 1, 1)) - .5) + .14 * (r.random((h, w, 1)) - .5) + .07 * np.sin(y * math.pi / 1.0)[..., None]); return Image.fromarray(np.clip(n, 0, 255).astype('uint8'))


RUGS = [(0x8c2420, 0xd9b36a, 0x23405e, 0xe9dcc0), (0x1f4d63, 0xd8c79c, 0xb8482a, 0xe8b24a)]
def rugs():
    im = Image.new('RGB', (512, 512))
    for i, p in enumerate(RUGS): im.paste(woven(i, p).resize((256, 512), Image.LANCZOS), (i * 256, 0))
    return png(im)


def rug(P, i, g):
    """`g` is a grid of points, rows from the foot up."""
    P.skins = dict(rug=dict(picture=rugs(), rough=.95)); nv, nu = np.asarray(g).shape[:2]; uv = np.array([[((i + .01 + .98 * u / (nu - 1)) / 2, v / (nv - 1)) for u in range(nu)] for v in range(nv)]); sheet(P, 'rug', g, uv, two=True)


@made
def rug_a(P, rnd): rug(P, 0, [[(x, 1.0 - 2.1 * (1 - v) + .02 * math.sin(x * 9), .05 + .03 * math.sin(x * 7 + v * 2) * (1 - v) + .02 * math.sin(v * 5)) for x in np.linspace(-.62, .62, 13)] for v in np.linspace(0, 1, 9)])
@made
def rug_b(P, rnd):
    """Hung over a parapet: half in front, a hand's width behind."""
    line = [(-1.35, .06), (-1.0, .08), (-.6, .055), (-.25, .05), (-.03, .045), (.02, .0), (.02, -.2), (.015, -.42), (-.1, -.5), (-.4, -.5)]; rug(P, 1, [[(x, y + .008 * math.sin(x * 8), z + .012 * math.sin(x * 11 + y * 5) * (y < -.1)) for x in np.linspace(-.6, .6, 11)] for y, z in line])


@made
def raft(P, rnd):
    """The rubber boat the camp landed with: 4.6 long, an engine at its stern (-x)."""
    rub, dark = hexa(0x3f4a4c), hexa(0x24282a); r = .25
    line = [(-2.3, .34, -.78), (-1.4, .33, -.8), (0, .33, -.8), (1.0, .36, -.76), (1.7, .44, -.55), (2.1, .55, -.25), (2.2, .6, 0), (2.1, .55, .25), (1.7, .44, .55), (1.0, .36, .76), (0, .33, .8), (-1.4, .33, .8), (-2.3, .34, .78)]
    tube(P, 'painted', line, [.12, r, r, r, r * .98, r * .94, r * .92, r * .94, r * .98, r, r, r, .12], rub, 12)
    for a, b in ((1, 2), (2, 3), (9, 10), (10, 11)):
        m = (vec(*line[a]) + vec(*line[b])) / 2; tube(P, 'painted', [m - (.07, 0, 0), m + (.07, 0, 0)], r + .006, dark, 12, False)
    for s in (-1, 1): rope(P, (-1.6, .56, s * .9), (1.2, .6, s * .86), .014, .06, hexa(0xc9b48a)); block(P, 'painted', (-1.9, .3, s * 1.03), (1.2, .37, s * 1.06), hexa(0xc9c4b4), .01)
    sheet(P, 'painted', np.array([[(x, .16 + max(0, x - .6) ** 2 * .1, z * max(.1, 1 - max(0, x - .9) ** 2 * .5)) for x in np.linspace(-2.1, 2.0, 10)] for z in np.linspace(.7, -.7, 5)]), col=hexa(0x55605c))
    block(P, 'planks', (-2.12, .1, -.62), (-2.02, .66, .62), hexa(0x8a8a80), .01); plank(P, (-.7, .5, -.72), (-.7, .5, .72), .26, .04, rnd, hexa(0x6f7468)); plank(P, (.5, .5, -.72), (.5, .5, .72), .26, .04, rnd, hexa(0x6f7468))
    Q = Piece('q'); block(Q, 'painted', (-.17, .3, -.14), (.17, .72, .14), hexa(0x1f2426), .07); block(Q, 'painted', (-.171, .52, -.142), (.171, .56, .142), hexa(0xb8431f), .06); block(Q, 'painted', (-.07, -.35, -.05), (.09, .32, .05), hexa(0x2f3436), .03); block(Q, 'painted', (-.2, -.36, -.015), (.12, -.3, .015), hexa(0x2f3436), .01); tube(Q, 'painted', [(.1, .5, 0), (.62, .62, .06)], .025, dark, 6); P.take(Q, turn((-2.24, .22, 0), 0, 0, 0))
    block(P, 'canvas', (-1.8, .18, -.45), (-1.2, .5, .1), OLIVE, .06); block(P, 'canvas', (-.2, .18, -.3), (.3, .42, .35), shade(OLIVE, 1.2), .06)


@made
def aerial(P, rnd):
    """A field radio mast: 8 m, on a tripod, with guys and a dish."""
    pole = hexa(0x8a8f86)
    for y0, y1, r in ((0, 3, .05), (3, 5.6, .04), (5.6, 8, .028)): tube(P, 'painted', [(0, y0, 0), (0, y1, 0)], r, pole, 8); lathe(P, 'painted', 0, 0, [(r + .02, y1 - .12), (r + .02, y1)], IRON, 8)
    for k in range(3):
        a = k * 2.094 + .4; c, s = math.cos(a), math.sin(a); tube(P, 'painted', [(0, 1.3, 0), (c * .75, .02, s * .75)], .025, pole, 6); rope(P, (0, 5.5, 0), (c * 2.3, 0, s * 2.3), .008, .05, hexa(0x4a4a44), 4, 6); block(P, 'painted', (c * 2.3 - .03, -.1, s * 2.3 - .03), (c * 2.3 + .03, .12, s * 2.3 + .03), hexa(0xd8a23c), .005)
    for k in range(4): a = k * 1.571; tube(P, 'painted', [(0, 7.6, 0), (math.cos(a) * .7, 7.2, math.sin(a) * .7)], .01, IRON, 4); tube(P, 'painted', [(0, 7.75, 0), (math.cos(a) * .3, 8.4, math.sin(a) * .3)], .008, IRON, 4)
    Q = Piece('q'); lathe(Q, 'painted', 0, 0, [(.01, 0), (.2, .025), (.36, .09), (.42, .14), (.42, .15), (.36, .105), (.2, .04), (.01, .015)], hexa(0xa8ab9a), 18); tube(Q, 'painted', [(0, .02, 0), (0, .32, 0)], .015, IRON, 6); lathe(Q, 'painted', 0, 0, [(.005, .3), (.04, .3), (.04, .36), (.005, .36)], IRON, 8)
    P.take(Q, np.c_[np.array([[1, 0, 0], [0, .35, .94], [0, -.94, .35]]).T, (0, 4.4, .1)]); block(P, 'painted', (-.16, .55, -.3), (.16, 1.0, -.08), hexa(0x4c5340), .02); tube(P, 'painted', [(0, .9, -.1), (.05, 2, -.07), (.03, 4.3, .0)], .012, IRON, 4)


def leafnet(size=512):
    """Camouflage net: scraps of cloth on a mesh, holes between them."""
    k = 2; S = size * k; im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im); r = np.random.default_rng(3)
    for t in range(0, S, S // 32): d.line([(t, 0), (t, S)], fill=(92, 92, 66, 255), width=3 * k // 2); d.line([(0, t), (S, t)], fill=(92, 92, 66, 255), width=3 * k // 2)
    tones = [(104, 112, 62), (78, 92, 48), (134, 122, 78), (96, 84, 54), (122, 128, 74)]
    for _ in range(520):
        x, y = r.random(2) * S; c = tones[int((math.sin(x / S * 6.283 * 2) + math.cos(y / S * 6.283 * 2 + 1) + r.random() * 1.6) * 1.1) % 5]; a = r.random() * 3.14; l, w = S * (.028 + .03 * r.random()), S * (.012 + .012 * r.random())
        for ox in (-S, 0, S):
            for oy in (-S, 0, S):
                if -100 < x + ox < S + 100 and -100 < y + oy < S + 100: d.polygon([(x + ox + math.cos(a) * l * p - math.sin(a) * w * q, y + oy + math.sin(a) * l * p + math.cos(a) * w * q) for p, q in ((-1, -.4), (-.3, -1), (.2, -.5), (1, -.8), (.8, .3), (.3, 1), (-.2, .5), (-.9, .9))], fill=(*[int(v * (.85 + .3 * r.random())) for v in c], 255))
    a = np.array(im.filter(ImageFilter.GaussianBlur(k * .3)).resize((size, size), Image.LANCZOS)); low = a[..., 3] < 90; a[low, :3] = (98, 100, 60); return png(Image.fromarray(a))


@made
def camo(P, rnd):
    """A camouflage net over five poles: 6 by 5, 3 high. Dappled shade below. Its edge stays above heads: one shoots through it, so it must not hide who stands behind it, nor cover the eyes of who walks out."""
    P.skins = dict(net=dict(picture=leafnet(), rough=.95, holes=True)); poles = [(-2.4, 2.72, -1.9), (2.4, 2.8, -1.9), (-2.4, 2.75, 1.9), (2.4, 2.68, 1.9), (0, 3.25, 0)]; xs, zs = np.linspace(-3.3, 3.3, 23), np.linspace(2.8, -2.8, 19)
    def high(x, z):
        w = [1 / (.12 + (x - px) ** 2 + (z - pz) ** 2) for px, _, pz in poles]; y = sum(a * p[1] for a, p in zip(w, poles)) / sum(w); near = min(math.hypot(x - p[0], z - p[2]) for p in poles); out = max(0, abs(x) - 2.4) + max(0, abs(z) - 1.9)
        return y - .16 * min(1, near) ** 1.2 - out * .13 + .05 * float(noise(vec(x * 1.7, 0, z * 1.7)))
    g = np.array([[(x, high(x, z), z) for x in xs] for z in zs]); uv = np.array([[(x / 1.3, z / 1.3) for x in xs] for z in zs]); sheet(P, 'net', g, uv)
    P.skins['pole'] = dict(picture=png(Image.new('RGB', (8, 8), (96, 92, 78))), rough=.8)
    for x, y, z in poles[:4]: tube(P, 'pole', [(x, -.2, z), (x, y + .08, z)], .03, (1, 1, 1), 6)


@made
def hedgehog(P, rnd):
    """Three steel beams crossed: keeps boats off a beach."""
    for d in ((1, .9, .25), (-1, .9, .3), (.05, .9, -1.1)): e = unit(vec(*d)); block(P, 'rust', (-.95, -.07, -.06), (.95, .07, .06), (1, 1, 1), .012, frame(vec(0, .72, 0), e))
    lathe(P, 'rust', 0, 0, [(.01, .6), (.17, .62), (.17, .82), (.01, .84)], (1, 1, 1), 6)


@made
def charts_(P, rnd):
    """A table with the map of the island on it, weighted with stones."""
    for x in (-.75, .75):
        for z in (-.4, .4): beam(P, (x, 0, z), (x, .74, z), .07, .07, rnd, OAK, (1, 0, 0))
    for z in np.linspace(-.42, .42, 5): plank(P, (-.95, .76, z), (.95, .76, z), .2, .035, rnd, shade(PINE, rnd.near(.85, .12)))
    beam(P, (-.75, .3, -.4), (.75, .3, -.4), .05, .06, rnd, OAK)
    im = Image.new('RGB', (384, 256), (222, 208, 172)); d = ImageDraw.Draw(im); r = np.random.default_rng(9); a = np.linspace(0, 6.283, 60); blob = lambda k: [(200 + math.cos(t) * k * (1 + .16 * math.sin(3 * t + 1) + .1 * math.sin(5 * t)), 128 + math.sin(t) * k * .66 * (1 + .12 * math.sin(4 * t))) for t in a]
    d.rectangle((0, 0, 384, 256), fill=(176, 202, 200)); [d.polygon(blob(k), fill=c) for k, c in ((112, (206, 220, 200)), (96, (226, 208, 160)), (84, (188, 190, 128)), (60, (164, 172, 104)), (36, (146, 150, 88)))]
    for t in range(0, 384, 32): d.line([(t, 0), (t, 256)], fill=(120, 130, 120)); d.line([(0, t), (384, t)], fill=(120, 130, 120))
    d.line([(60, 40), (130, 90), (190, 120), (250, 160)], fill=(178, 40, 28), width=4); d.ellipse((240, 150, 262, 172), outline=(178, 40, 28), width=4); d.line([(330, 220), (290, 170), (262, 162)], fill=(36, 76, 140), width=4)
    P.skins = dict(chart=dict(picture=png(im), rough=.9)); sheet(P, 'chart', np.array([[(x, .782 + (.05 * max(0, abs(x) - .5) ** 1.5 * 2), z) for x in np.linspace(-.62, .62, 9)] for z in (.36, 0, -.36)]), np.array([[(u, v) for u in np.linspace(0, 1, 9)] for v in (0, .5, 1)]))


# ---- The island across the bay. ----
@made
def isle(P, rnd):
    """Green slopes that rise to a broken cone, 420 wide. Its picture is painted from the front, the way the fort sees it."""
    W, D, nx, nz = 420, 150, 90, 26; xs, zs = np.linspace(-W / 2, W / 2, nx), np.linspace(D * .62, -D * .38, nz)
    def high(x, z):
        x, z = np.asarray(x, float), np.asarray(z, float); u = x / (W / 2); body = np.clip(1 - np.abs(u) ** 2.2, 0, 1); peak = 78 * np.exp(-((x + 38) / 58) ** 2 - ((z + 12) / 46) ** 2) + 46 * np.exp(-((x - 62) / 50) ** 2 - ((z + 4) / 38) ** 2) + 26 * np.exp(-((x + 128) / 44) ** 2 - ((z - 2) / 30) ** 2) + 15 * np.exp(-((x - 148) / 40) ** 2 - (z / 26) ** 2)
        crater = 20 * np.exp(-((x + 40) / 15) ** 2 - ((z + 14) / 20) ** 2); p = np.stack([x * .022, z * .022, x * 0], -1); ridge = 1 - np.abs(fbm(p + 3, 4)) * 1.7; q = np.stack([x * .07, z * .05, x * 0 + 4], -1); shore = np.clip((z - D * .62) / -(D * .3), 0, 1) ** .7
        return (peak * (.62 + .5 * ridge) - crater + 6 * fbm(q, 3)) * shore * np.clip(body * 3, 0, 1) + 3 * shore - 4 * (1 - np.clip(body * 6, 0, 1)) - 1.5
    X, Z = np.meshgrid(xs, zs); Y = high(X, Z); g = np.stack([X, Y, Z], -1); top = 88.0
    # Painted at the size it is seen: jungle in dabs, bare rock where it is steep, a line of sand, a few white houses.
    w, h = 2048, 512; px = np.linspace(-W / 2, W / 2, w); hs = high(np.broadcast_to(px, (60, w)), np.broadcast_to(np.linspace(D * .62, -D * .38, 60)[:, None], (60, w))); im = np.zeros((h, w, 3)); r = np.random.default_rng(4); zz = np.linspace(D * .62, -D * .38, 60); py = (1 - (np.arange(h) + .5) / h) * top
    first = np.argmax(np.maximum.accumulate(hs, 0)[None] >= py[:, None, None], 1); gx = np.gradient(hs, px, axis=1); gz = np.gradient(hs, zz, axis=0); cols = np.arange(w)
    for j in range(h):
        k = first[j]; k0 = np.maximum(k - 1, 0); f = np.clip((py[j] - hs[k0, cols]) / np.maximum(hs[k, cols] - hs[k0, cols], .01), 0, 1); sx, sz = (q[k0, cols] * (1 - f) + q[k, cols] * f for q in (gx, gz)); n = 1 / np.sqrt(1 + sx ** 2 + sz ** 2); steep = np.clip((np.hypot(sx, sz) - 1.05) * 1.8, 0, 1); lit = np.clip((sx * .55 + sz * -.35 + .75) * n, .25, 1.3); P0 = np.stack([px * .35, np.full(w, py[j] * .5), zz[k] * .3], -1); dab = noise(P0) * .5 + noise(P0 * 2.3) * .5; rockn = noise(np.stack([px * .16, np.full(w, py[j] * .09), px * 0], -1))
        green = np.array([64, 104, 42]) * (1 + .42 * dab)[:, None] + np.array([26, 20, 4]) * np.clip(noise(P0 * .13), 0, 1)[:, None]; stone = np.array([150, 128, 100]) * (1 + .2 * rockn + .1 * dab)[:, None]; s = np.clip(steep + .25 * rockn - .1, 0, 1)[:, None]; c = (green * (1 - s) + stone * s) * lit[:, None]; sand = np.clip((3.2 + 1.5 * noise(np.stack([px * .06, px * 0, px * 0], -1)) - py[j]) / .8, 0, 1)[:, None]; im[j] = c * (1 - sand) + np.array([226, 205, 160]) * sand
    pic = Image.fromarray(np.clip(im, 0, 255).astype('uint8')); d = ImageDraw.Draw(pic)
    for _ in range(46):
        x = r.normal(1190, 70) if r.random() < .75 else r.normal(640, 50); y = h - 1 - (3.6 + r.random() ** 1.6 * 13) / top * h; s = 3 + r.random() * 4; d.rectangle((x, y - s, x + s * 1.7, y), fill=[(238, 230, 212), (226, 206, 176), (214, 150, 120)][int(r.integers(3))]); d.polygon([(x - 1, y - s), (x + s * .85, y - s * 1.7), (x + s * 1.7 + 1, y - s)], fill=(164, 78, 52))
    P.skins = dict(isle=dict(picture=png(pic), rough=1)); uv = np.stack([(X + W / 2) / W, np.clip(Y / top, .004, .996)], -1); sheet(P, 'isle', g, uv, flip=False)


def main():
    os.makedirs(OUT, exist_ok=True)
    for name, fn in MADE.items():
        name = name.rstrip('_')
        if ONLY and name not in ONLY: continue
        P = Piece('sb_' + name); fn(P, Rnd(sum(map(ord, name)) * 5 + 3)); lo, hi = P.bounds(); P.write(f'{OUT}/sb_{name}.glb', np.zeros(3)); print(f'{name:12} {P.tris:7} triangles  {np.round(hi - lo, 2).tolist()}')


main()
