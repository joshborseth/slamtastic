"""Builds what only the Range has: its firs, the mountains around it, the radar station, and the steel and concrete of the training ground.

uv run --with numpy,pillow python3 tools/props/range.py <folder with the fir twig pictures> <out folder> [name...]
Writes <out>/rg_*.glb, which tools/props/range.json turns into props.
"""
import io
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shapes import *  # noqa: E402,F403

FIR, OUT, ONLY = sys.argv[1], sys.argv[2], sys.argv[3:]
TILE.update(worn=2, slabwall=3, concrete=3, container=2.6, metal=2, lamp=1, tread=1.1)
# Paint on steel says in its fourth number how whole it is (0.45 is nearly fresh).
def steel(h, whole=.45): return hexa(h, whole)
WHITE, NAVY, YELLOW, BLACK, GREY, SIGNAL, SKY = steel(0xe9e6db), steel(0x1d3a66), steel(0xf0b51e), steel(0x23282b), steel(0x77807f), steel(0xd8431c), steel(0x3f86c4)
CONCRETE, PALE = hexa(0xd8d4c8), hexa(0xf2efe6)

PIECES = {}
def piece(fn): PIECES[fn.__name__] = fn; return fn
def png(a): b = io.BytesIO(); Image.fromarray(np.clip(a, 0, 255).astype('uint8')).save(b, 'PNG'); return b.getvalue()
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


# ---- Firs. One picture of whole boughs, put together from photographed twigs, then boughs in whorls around a trunk. ----
def boughs():
    diff, alpha = Image.open(f'{FIR}/fir_tree_01_twig_diff_2k.jpg').convert('RGB'), Image.open(f'{FIR}/fir_tree_01_twig_alpha_2k.png').convert('L').resize((2048, 2048))
    sheet_ = Image.merge('RGBA', (*diff.split(), alpha)); cuts = [(612, 800, 1336, 1592), (1280, 900, 1990, 1704), (1330, 60, 1990, 760), (380, 70, 900, 640)]; twigs = [sheet_.crop(c) for c in cuts]; roots = [(.47, .98), (.47, .98), (.55, .97), (.45, .98)]
    out = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0)); rnd = np.random.default_rng(11)
    # Two boughs, one above the other. The stem runs from the left edge to the right.
    for row in range(2):
        bough = Image.new('RGBA', (1024, 512), (0, 0, 0, 0)); d = ImageDraw.Draw(bough); mid = 256
        items = [(x, s) for x in np.linspace(70, 900, 15 if row == 0 else 12) for s in (-1, 1)]
        for x, s in items:
            t = x / 1024; long = (300 - 190 * t ** 1.4) * rnd.uniform(.8, 1.12) * (1 if x > 150 else .7); k = int(rnd.integers(len(twigs))); tw = twigs[k]; f = long / tw.height * 1.25; tw = tw.resize((max(8, int(tw.width * f)), max(8, int(tw.height * f))), Image.LANCZOS)
            # Darker toward the trunk, fresh green at the tips.
            a = np.asarray(tw).astype(float); a[..., :3] *= np.array([1.0, 1.05, .9]) * (.62 + .62 * t) * rnd.uniform(.88, 1.12); tw = Image.fromarray(np.clip(a, 0, 255).astype('uint8'))
            pad = max(tw.size) * 2; big = Image.new('RGBA', (pad, pad), (0, 0, 0, 0)); rx, ry = roots[k]; big.paste(tw, (int(pad / 2 - rx * tw.width), int(pad / 2 - ry * tw.height))); paste(bough, big.rotate(-90 + s * (58 - 26 * t + rnd.uniform(-8, 8)), Image.BICUBIC, center=(pad / 2, pad / 2)), x - pad / 2, mid - pad / 2)
        tip = twigs[0].resize((230, 250), Image.LANCZOS).rotate(-90, expand=True); paste(bough, tip, 770, mid - 108)
        d.line([(0, mid), (840, mid)], fill=(74, 58, 42, 255), width=9); d.line([(0, mid - 2), (700, mid - 2)], fill=(104, 84, 62, 255), width=3)
        out.paste(bough, (0, row * 512))
    a = np.asarray(out).astype(float); hard = a[..., 3] > 96; blur = np.asarray(Image.fromarray((a * hard[..., None]).astype('uint8')).filter(ImageFilter.GaussianBlur(10))).astype(float); fill = blur[..., :3] / np.maximum(blur[..., 3:], 1) * 255
    a[..., :3] = np.where(hard[..., None], a[..., :3], np.where(blur[..., 3:] > 2, np.minimum(fill, 255), (52, 66, 34)))
    # The lowest strip is bark for the trunk, so a whole tree is one picture and one draw.
    bark = np.asarray(Image.open(f'{FIR}/fir_tree_01_bark_diff_2k.jpg').convert('RGB').resize((1024, 1024), Image.LANCZOS)).astype(float)
    return a, bark


def paste(under, over, x, y):
    x, y = int(round(x)), int(round(y)); l, t = max(0, -x), max(0, -y); r, b = min(over.width, under.width - x), min(over.height, under.height - y)
    if r > l and b > t: under.alpha_composite(over.crop((l, t, r, b)), (x + l, y + t))


_fir = None
def fir_skins():
    global _fir
    if _fir is None: a, bark = boughs(); _fir = dict(leaf=dict(picture=png(a), rough=.8, holes=True), bark=dict(picture=png(bark[:512, :512]), rough=.95))
    return _fir


def fir(P, rnd, high, wide, bare=.12, gap=.5, per=6):
    P.skins = fir_skins(); lean = np.array([rnd.near(0, .02), 0, rnd.near(0, .02)]); axis = lambda y: vec(lean[0] * y, y, lean[2] * y)
    r0 = .035 + high * .017; ys = np.linspace(-.3, high * .97, 7); pts = np.array([axis(y) for y in ys]); seg = 7
    pos, nor, uv, idx = [], [], [], []
    for i, y in enumerate(ys):
        for j in range(seg + 1): a = j / seg * 2 * math.pi; d = vec(math.cos(a), 0, math.sin(a)); pos.append(pts[i] + d * (r0 * (1 - y / high * .93) + (.12 * r0 / .1 * .3 if i == 0 else 0))); nor.append(d); uv.append((j / seg * 2, y / 1.4))
    for i in range(len(ys) - 1):
        for j in range(seg): a = i * (seg + 1) + j; idx += [(a, a + seg + 2, a + 1), (a, a + seg + 1, a + seg + 2)]
    P.add('bark', pos, nor, uv, (1, 1, 1, 0), idx)
    y = high * bare; k = 0
    while y < high * .985:
        t = (y - high * bare) / (high * (1 - bare)); long = wide * ((1 - t) ** .82) * (.72 + .28 * min(1, t / .1)) + .12; n = max(3, round(per * (1 - t * .45)))
        for j in range(n):
            a = j / n * 2 * math.pi + k * 2.4 + rnd.near(0, .25); l = long * rnd.uniform(.82, 1.12); out_ = vec(math.cos(a), 0, math.sin(a)); side = vec(-math.sin(a), 0, math.cos(a)); up = .42 - .75 * (1 - t) * rnd.uniform(.8, 1.15); row = int(rnd.integers(2)); half = l * .27 * rnd.uniform(.9, 1.15); base = axis(y + rnd.near(0, gap * .3)); pos, nor, uv, idx = [], [], [], []
            # Three steps outward: rises a little, then hangs, and lifts again at the tip.
            for i, u in enumerate((0, .4, .78, 1)):
                c = base + out_ * l * u + vec(0, l * (up * u - .3 * (1 - t) * u * u + .26 * max(0, u - .6)), 0)
                for s in (-1, 0, 1):
                    pos.append(c + side * s * half + vec(0, -abs(s) * half * .42, 0)); nor.append(unit(out_ * (.35 + .5 * u) + vec(0, .85, 0) + side * s * .4)); uv.append((u * .985 + .005, 1 - (row * .5 + .25 + s * .245)))
            for i in range(3):
                for s in (0, 1): q = i * 3 + s; idx += [(q, q + 1, q + 4), (q, q + 4, q + 3)]
            P.add('leaf', pos, nor, uv, (1, 1, 1, 0), idx)
        y += gap * (1 - t * .52); k += 1
    # A leader on top.
    top = axis(high * .97)
    for a in (0, 2.1, 4.2): d = vec(math.cos(a), 0, math.sin(a)) * .16; P.add('leaf', [top - d, top + d, top - d + vec(0, .62, 0), top + d + vec(0, .62, 0)], [vec(0, 1, 0)] * 4, [(.55, .52), (.55, .98), (.99, .52), (.99, .98)], (1, 1, 1, 0), [(0, 1, 3), (0, 3, 2)])


@piece
def fir_a(P, rnd): fir(P, rnd, 11.5, 2.5, .1, .56, 7)
@piece
def fir_b(P, rnd): fir(P, rnd, 8.2, 1.95, .08, .5, 6)
@piece
def fir_c(P, rnd): fir(P, rnd, 4.2, 1.3, .06, .36, 6)


# ---- The mountains: a real range, measured from the air, bent into a ring around the valley and mirrored. A picture painted from all its detail goes on a much simpler shape. ----
RANGE = dict(zoom=13, tiles=(1569, 2978, 12, 17))
def heights():
    """Elevation in metres (U.S. Geological Survey, public domain), 13.8 m a pixel, west to the left. Fetched once."""
    path = f'{FIR}/range.npy'
    if not os.path.exists(path):
        import urllib.request
        x0, y0, nx, ny = RANGE['tiles']; rows = []
        for j in range(ny): rows.append(np.hstack([(lambda a: a[..., 0] * 256. + a[..., 1] + a[..., 2] / 256 - 32768)(np.asarray(Image.open(io.BytesIO(urllib.request.urlopen(urllib.request.Request(f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{RANGE['zoom']}/{x0 + i}/{y0 + j}.png", headers={'User-Agent': 'asset-fetch/1.0'}), timeout=60).read())).convert('RGB')).astype(np.float32)) for i in range(nx)]))
        np.save(path, np.vstack(rows).astype(np.float32))
    return np.load(path)
MID, R0, R1, KNOLL = (15., -15.), 118.0, 700.0, (70, -200, 34)
# The stretch of the range that is used, in pixels of that picture: from where to where, and where its foot runs.
FROM, TO, FEET, PIXEL = 1364., 3244., ((880, 2030), (1240, 1960), (1660, 1810), (2020, 1800), (2300, 1790), (2640, 1680), (2820, 1500), (3120, 1370), (3460, 1290), (3900, 1100)), 13.8
ALONG = (TO - FROM) * PIXEL / (2 * math.pi)
def lookup(H, r, q):
    """How high the range is above its valley, in metres of its own, at a radius and a turn (0..1, 0.5 is north). Distances grow with the radius just as its size does, so nothing is squeezed."""
    def one(y):
        x = np.interp(y, *zip(*FEET)) + 26 - np.log(np.maximum(r, 1) / R0) * ALONG / PIXEL
        x = np.clip(x, 0, H.shape[1] - 1.01); yy = np.clip(y, 0, H.shape[0] - 1.01); i, j = np.floor(x).astype(int), np.floor(yy).astype(int); fx, fy = x - i, yy - j
        return (H[j, i] * (1 - fx) + H[j, i + 1] * fx) * (1 - fy) + (H[j + 1, i] * (1 - fx) + H[j + 1, i + 1] * fx) * fy
    y = FROM + q * (TO - FROM); a = one(y); near = smooth(.93, 1., q); return np.where(near > 0, a * (1 - near) + one(y - (TO - FROM)) * near, a) - 2065
# How high it stands: tallest to the north, where everybody looks, low where the sun comes from.
stands = lambda q: 1.12 - .5 * smooth(.16, .42, np.abs(((q - .5 + .5) % 1) - .5))
# Two rows of foothills in front of it, so near and far slide past each other when one runs.
def hills(r, q):
    t = q * 2 * math.pi; one, two = np.clip(.15 + .6 * np.sin(5 * t + 1.1) + .5 * np.sin(9 * t + 4), 0, 1), np.clip(.1 + .6 * np.sin(6 * t + 3.4) + .5 * np.sin(11 * t + 1), 0, 1)
    return 13 * one * np.exp(-((r - 152 - 9 * np.sin(3 * t)) / 17) ** 2) + 27 * two * np.exp(-((r - 224 - 14 * np.sin(4 * t + 2)) / 27) ** 2)
def alps(H, x, z):
    r = np.hypot(x - MID[0], z - MID[1]); q = (np.arctan2(z - MID[1], x - MID[0]) - math.pi / 2) / (2 * math.pi) % 1; e = lookup(H, r, q); h = (np.maximum(e, 0) * r / ALONG * stands(q) + hills(r, q)) * smooth(R0 - 4, R0 + 26, r)
    k = np.hypot(x - KNOLL[0], z - KNOLL[1]); top = KNOLL[2] + 1.5; w = smooth(76, 19, k); return h * (1 - w) + np.maximum(h, top) * w if np.ndim(h) else h, e, q
def blur(a, k): g = np.exp(-np.arange(-3 * k, 3 * k + 1) ** 2 / (2. * k * k)); g /= g.sum(); f = lambda v: np.convolve(np.pad(v, 3 * k, 'edge'), g, 'valid'); return np.apply_along_axis(f, 1, np.apply_along_axis(f, 0, a))


def clumps(x, y, z): return fbm(np.stack([x / 40, z / 40, y / 26], -1), 4)
def wooded(E, f1, steep, more=0.): return smooth(960 + 300 * f1, 760 + 300 * f1, E) * smooth(50, 40, steep) * smooth(-.24, -.1, f1 + more + .1)


# ---- The wood on the near slopes: thousands of firs, each a flat picture that looks at the valley. ----
def portrait(high, wide, w, h, seed, **more):
    """A fir seen from the front, drawn from its mesh: colours with light from above, and what is empty."""
    q = Piece('x'); fir(q, Rnd(seed), high, wide, **more); W2, H2 = w * 2, h * 2; col, deep = np.zeros((H2, W2, 4)), np.full((H2, W2), -1e9); sun = unit(vec(-.35, .75, .55))
    for mat, p in q.parts.items():
        pic = np.asarray(Image.open(io.BytesIO(q.skins[mat]['picture'])).convert('RGBA')).astype(float); ph, pw = pic.shape[:2]
        pos, nor, uv, idx = np.concatenate(p['pos']), unit(np.concatenate(p['nor'])), np.concatenate(p['uv']), np.concatenate(p['idx'])
        sx, sy = (pos[:, 0] / (wide * 2.2) + .5) * W2, (1 - pos[:, 1] / (high * 1.06)) * H2
        for t in idx:
            x, y = sx[t], sy[t]; x0, x1, y0, y1 = max(0, int(x.min())), min(W2 - 1, int(x.max()) + 1), max(0, int(y.min())), min(H2 - 1, int(y.max()) + 1); area = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0])
            if x1 <= x0 or y1 <= y0 or abs(area) < 1e-6: continue
            X, Y = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5); b = ((X - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (Y - y[0])) / area; c = ((x[1] - x[0]) * (Y - y[0]) - (X - x[0]) * (y[1] - y[0])) / area; a = 1 - b - c
            z = a * pos[t[0], 2] + b * pos[t[1], 2] + c * pos[t[2], 2]; u = a[..., None] * uv[t[0]] + b[..., None] * uv[t[1]] + c[..., None] * uv[t[2]]; tex = pic[((1 - u[..., 1]) % 1 * ph).astype(int) % ph, (u[..., 0] % 1 * pw).astype(int) % pw]
            on = (a >= 0) & (b >= 0) & (c >= 0) & (tex[..., 3] > 100) & (z > deep[y0:y1, x0:x1]); lit_ = (.5 + .75 * max(0, float(nor[t].mean(0) @ sun))) * np.clip(.62 + .3 * z / wide, .3, 1.05)
            col[y0:y1, x0:x1][on] = np.c_[tex[on][:, :3] * lit_[on][:, None], np.full(on.sum(), 255.)]; deep[y0:y1, x0:x1][on] = z[on]
    # Halved, and the empty part takes the colour next to it, so no edge turns dark.
    n = col.reshape(h, 2, w, 2, 4).sum((1, 3)); full = n[..., 3:]; pic = np.concatenate([n[..., :3] / np.maximum(full, 1) * 255, full / 4], -1); wide_ = np.asarray(Image.fromarray(np.clip(np.concatenate([n[..., :3] / 4, full / 4], -1), 0, 255).astype('uint8')).filter(ImageFilter.GaussianBlur(9))).astype(float)
    return np.where(full > 0, pic, np.concatenate([np.clip(wide_[..., :3] / np.maximum(wide_[..., 3:], 1) * 255, 0, 255) * (wide_[..., 3:] > 0) + np.array([26, 40, 18]) * (wide_[..., 3:] == 0), np.zeros_like(full)], -1))


@piece
def forest(P, rnd):
    kinds = [(13., 3.0, 11, dict(bare=.08, gap=.56, per=7)), (10.5, 2.1, 12, dict(bare=.05, gap=.5, per=6)), (12., 2.5, 13, dict(bare=.16, gap=.62, per=6)), (8., 2.2, 14, dict(bare=.04, gap=.46, per=7))]
    P.skins = dict(wood=dict(picture=png(np.concatenate([portrait(h, w, 256, 512, s, **more) for h, w, s, more in kinds], 1)), rough=.9, holes=True)); H = blur(heights(), 2); cx, cz = MID; n = 26000
    # More of them close by: there each one shows.
    r, a = R0 + 5 + 225 * rnd.uniform(0, 1, n) ** 1.25, rnd.uniform(0, 2 * math.pi, n); x, z = cx + np.cos(a) * r, cz + np.sin(a) * r; y, E, _ = alps(H, x, z); e = 1.5; steep = np.degrees(np.arctan(np.hypot(alps(H, x + e, z)[0] - alps(H, x - e, z)[0], alps(H, x, z + e)[0] - alps(H, x, z - e)[0]) / (2 * e)))
    f1 = clumps(x, y, z); keep = (wooded(E, f1, steep) > rnd.uniform(.1, 1, n)) & (np.hypot(x - KNOLL[0], z - KNOLL[1]) > 34) & (rnd.uniform(0, 1, n) < .62); keep &= ~((np.abs(x + 26) < 30) & (z < -100) & (z > -150))
    for x, y, z, k, s, t, f in zip(x[keep], y[keep], z[keep], rnd.integers(0, 4, keep.sum()), rnd.uniform(.7, 1.25, keep.sum()), rnd.uniform(.72, 1.25, keep.sum()), f1[keep]):
        high, wide = kinds[k][0] * 1.06 * s, kinds[k][1] * 1.1 * s; to = unit(vec(cx - x, 0, cz - z)); side = vec(-to[2], 0, to[0]) * (1 if t > 1 else -1); foot, tint = vec(x, y - .5 - wide * math.tan(math.radians(20)) * .5, z), np.clip(np.array([1 + .25 * f, 1, 1 - .2 * f]) * t * .78, 0, 1)
        P.add('wood', [foot - side * wide, foot + side * wide, foot + side * wide + vec(0, high, 0), foot - side * wide + vec(0, high, 0)], [unit(to * .5 + vec(0, .55, 0) + side * s_ * .55 + vec(0, up, 0)) for s_, up in ((-1, 0), (1, 0), (1, .5), (-1, .5))], [(k / 4 + .004, .002), (k / 4 + .246, .002), (k / 4 + .246, .998), (k / 4 + .004, .998)], (*tint, 0), [(0, 1, 2), (0, 2, 3)] if t <= 1 else [(1, 0, 3), (1, 3, 2)])


@piece
def peaks(P, rnd):
    W, H_ = 4096, 1024; cx, cz = MID; H = heights()
    # The front gets more of the picture than the back: `ang` maps 0..1 around the circle.
    u = np.linspace(0, 1, 4001); w = 1 + 1.1 * np.exp(-((u - .5) / .23) ** 2); cum = np.r_[0, np.cumsum((w[1:] + w[:-1]) / 2)]; cum /= cum[-1]; ang = lambda t: (np.interp(t, cum, u) * 2 * math.pi) + math.pi / 2
    rad = lambda v: R0 * (R1 / R0) ** v
    U, V = np.meshgrid((np.arange(W) + .5) / W, 1 - (np.arange(H_) + .5) / H_); A, R = ang(U), rad(V); X, Z = cx + np.cos(A) * R, cz + np.sin(A) * R; Y, E, _ = alps(H, X, Z)
    # What the survey is too coarse for: gullies and boulders.
    f1, f2 = clumps(X, Y, Z), fbm(np.stack([X / R * 60, Y / 4, Z / R * 60], -1), 3); f3 = fbm(np.stack([X / R * 170, Y / 9, Z / R * 170], -1), 2)
    e = .8; hx, hz = (alps(H, X + e, Z)[0] - alps(H, X - e, Z)[0]) / (2 * e), (alps(H, X, Z + e)[0] - alps(H, X, Z - e)[0]) / (2 * e); n = unit(np.stack([-hx, np.ones_like(hx), -hz], -1)); steep = np.degrees(np.arccos(np.clip(n[..., 1], -1, 1)))
    # Crowns too small to stand there on their own: a stipple as fine as the picture.
    grain = rnd.normal(0, 1, X.shape); grain = (grain + np.roll(grain, 1, 0) + np.roll(grain, 1, 1)) / 3.4
    # What lies where, by its true height and how steep it is.
    band = .5 + .5 * np.sin(Y * 1.1 + f1 * 5 + X * .05); rock = np.stack([.142 + .055 * band, .126 + .046 * band, .122 + .038 * band], -1) * (1 + .5 * f2 + .25 * f3)[..., None]; warm = smooth(-.1, .5, f1)[..., None]; rock = rock * (1 + warm * np.array([.12, 0, -.1]))
    scree = np.array([.2, .185, .168]) * (1 + .3 * f2)[..., None]; meadow = np.array([.095, .15, .022]) * (1 + .35 * f1 + .2 * f2)[..., None]; wood = np.array([.017, .042, .017]) * np.clip(1 + 1.5 * grain + .5 * f1, .4, 2)[..., None]
    lay = lambda c, over, k: c * (1 - np.clip(k, 0, 1)[..., None]) + over * np.clip(k, 0, 1)[..., None]
    c = lay(rock, scree, smooth(36, 28, steep + f2 * 6)); c = lay(c, meadow, smooth(1180 + 260 * f1, 900 + 260 * f1, E) * smooth(38, 28, steep + f2 * 8))
    trees = wooded(E, f1, steep + 5 * f2, .2 * grain); c = lay(c, wood, trees)
    # Snow lies in the high hollows and on whatever is not too steep, longer on the side away from the sun.
    hollow = Y - np.stack([soft(Y, 9)], 0)[0]; away = n @ unit(vec(-.62, 0, -.5)); snow = smooth(1000, 1260, E + 330 * f1 + away * 240 - hollow * 60) * smooth(59, 46, steep + 11 * f2 + 5 * f3); c = lay(c, np.array([.84, .88, .95]) * (1 + .04 * f2)[..., None], snow)
    # The light of the fine shapes goes into the picture: the simple mesh has none of them.
    sun = unit(vec(.62, .5, .5)); big = unit(np.stack([soft(n[..., i], 6) for i in range(3)], -1)); fine, flat = np.clip(n @ sun, 0, 1) * .85 + .15, np.clip(big @ sun, 0, 1) * .85 + .15; c = c * np.clip(fine / flat, .3, 1.8)[..., None] * np.clip(1 + hollow * .05, .5, 1.25)[..., None]
    pic = np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 1e-6, 1) ** (1 / 2.4) - .055) * 255; P.skins = dict(alps=dict(picture=png(pic), rough=.95))
    # The mesh, without what nobody in the valley can see.
    S = blur(H, 2); nu, nv = 460, 92; us, vs = np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv); T, RR = np.meshgrid(ang(us), rad(vs)); q = np.stack([cx + np.cos(T) * RR, np.zeros_like(T), cz + np.sin(T) * RR], -1); q[..., 1] = alps(S, q[..., 0], q[..., 2])[0]; q[:, -1] = q[:, 0]; q[0, :, 1] -= 6
    seen = np.zeros((nv, nu + 1), bool)
    for ex, ey, ez in ((0, 4, 6), (50, 9, -10), (31, 9, -38), (20, 6, 12), (-20, 6, -40), (60, 4, 12)):
        el = (q[..., 1] - ey) / np.hypot(q[..., 0] - ex, q[..., 2] - ez); top = np.maximum.accumulate(el, 0); seen |= el >= np.r_[np.full((1, nu + 1), -9.), top[:-1]] - .02
    # Normals from the same shape, taken a little wider than a cell.
    e2 = q[..., :1][..., 0] * 0 + RR * .012; gx, gz = (alps(S, q[..., 0] + e2, q[..., 2])[0] - alps(S, q[..., 0] - e2, q[..., 2])[0]) / (2 * e2), (alps(S, q[..., 0], q[..., 2] + e2)[0] - alps(S, q[..., 0], q[..., 2] - e2)[0]) / (2 * e2); nn = unit(np.stack([-gx, np.ones_like(gx), -gz], -1)); uv = np.stack(np.broadcast_arrays(us[None, :], vs[:, None]), -1)
    i, j = np.meshgrid(np.arange(nv - 1), np.arange(nu), indexing='ij'); a = (i * (nu + 1) + j).ravel(); keep = (seen[:-1, :-1] | seen[1:, :-1] | seen[:-1, 1:] | seen[1:, 1:]).ravel(); a = a[keep]; idx = np.r_[np.c_[a, a + nu + 1, a + nu + 2], np.c_[a, a + nu + 2, a + 1]]; pos = q.reshape(-1, 3); wrong = np.cross(pos[idx[:, 1]] - pos[idx[:, 0]], pos[idx[:, 2]] - pos[idx[:, 0]])[:, 1] < 0; idx[wrong] = idx[wrong][:, ::-1]
    used, back = np.unique(idx, return_inverse=True); P.add('alps', pos[used], nn.reshape(-1, 3)[used], uv.reshape(-1, 2)[used], (1, 1, 1, 0), back.reshape(-1, 3))


def soft(a, k):
    """Blurs numbers, not colours."""
    x = np.arange(-3 * k, 3 * k + 1); g = np.exp(-x * x / (2. * k * k)); g /= g.sum(); a = np.pad(a, ((3 * k, 3 * k), (0, 0)), 'edge'); a = np.apply_along_axis(lambda v: np.convolve(v, g, 'valid'), 0, a); a = np.pad(a, ((0, 0), (3 * k, 3 * k)), 'wrap'); return np.apply_along_axis(lambda v: np.convolve(v, g, 'valid'), 1, a)


# ---- The station on its knoll: three white domes, a mast, and huts. ----
@piece
def station(P, rnd):
    y = KNOLL[2] + 1.5; cx, cz = KNOLL[0], KNOLL[1]
    def dome(x, z, r, foot):
        lathe(P, 'worn', x, z, [(r * .72, y - 3), (r * .72, y + foot), (r * .8, y + foot), (r * .8, y + foot + .5)], WHITE, 24); lathe(P, 'worn', x, z, [(r * .735, y + foot - 1.2), (r * .735, y + foot - .5)], SIGNAL, 24)
        # Panels of a ball: each a little lighter or darker than the next.
        rows, seg = 11, 22; c = vec(x, y + foot + .45 + r * .62, z)
        for i in range(rows):
            t0, t1 = -.68 + (math.pi / 2 + .68) * i / rows, -.68 + (math.pi / 2 + .68) * (i + 1) / rows
            for j in range(seg):
                a0, a1 = (j + (i % 2) * .5) / seg * 2 * math.pi, (j + 1 + (i % 2) * .5) / seg * 2 * math.pi; q = [c + r * vec(math.cos(t) * math.cos(a), math.sin(t), math.cos(t) * math.sin(a)) for t, a in ((t0, a0), (t1, a0), (t1, a1), (t0, a1))]; m = unit(sum(q) / 4 - c); P.add('painted', q, [m] * 4, [(0, 0), (0, .3), (.3, .3), (.3, 0)], shade(hexa(0xf6f7f5), rnd.near(.97, .06)), [(0, 1, 2), (0, 2, 3)])
    dome(cx, cz, 8.4, 4.4); dome(cx - 15.5, cz + 4, 4.6, 2.4); dome(cx + 14, cz + 5.5, 3.6, 5.2)
    for x, z, w, d, h in ((cx - 6.5, cz + 8, 9, 4, 3.2), (cx + 6, cz + 9.5, 6.5, 3.6, 2.8)):
        block(P, 'worn', (x - w / 2, y - 3, z - d / 2), (x + w / 2, y + h, z + d / 2), NAVY, .05); block(P, 'worn', (x - w / 2 - .25, y + h, z - d / 2 - .25), (x + w / 2 + .25, y + h + .3, z + d / 2 + .25), WHITE, .04)
        for i in range(int(w // 1.7)): block(P, 'glass', (x - w / 2 + .5 + i * 1.7, y + 1.2, z + d / 2), (x - w / 2 + 1.6 + i * 1.7, y + 2.2, z + d / 2 + .04), (.6, .7, .8, 0), .01)
    mast(P, cx + 22.5, cz + 1, y - 2, 34, 1.5, rnd)
    for i in range(16): a = i / 16 * 2 * math.pi; x, z = cx + math.cos(a) * 27, cz + math.sin(a) * 15; tube(P, 'painted', [(x, y - 6, z), (x, y + 1.6, z)], .07, GREY, 5)


def mast(P, x, z, y0, high, wide, rnd):
    """A lattice mast in red and white, with drums and rods on it."""
    n = round(high / 2.2); at = lambda i, s: vec(x + s[0] * wide * (1 - .72 * i / n), y0 + i * high / n, z + s[1] * wide * (1 - .72 * i / n)); legs = ((-1, -1), (1, -1), (1, 1), (-1, 1))
    for i in range(n):
        c = SIGNAL if i // 2 % 2 else WHITE
        for k, s in enumerate(legs):
            t = legs[(k + 1) % 4]; beamy(P, at(i, s), at(i + 1, s), .16, c); beamy(P, at(i, s), at(i + 1, t), .08, c); beamy(P, at(i + 1, s), at(i + 1, t), .08, c)
    top = y0 + high; tube(P, 'worn', [(x, top - .5, z), (x, top + 5, z)], .07, WHITE, 6); block(P, 'lamp', (x - .14, top + 5, z - .14), (x + .14, top + 5.3, z + .14), hexa(0xff2a10), .03)
    for y, a, r in ((top - 4, .4, 1.1), (top - 8.5, 2.2, 1.35), (top - 13, 5.2, 1.0)):
        o = vec(math.cos(a), 0, math.sin(a)); m = frame(vec(x, y, z) + o * (wide * .6 + .2), o); q = Piece('x'); lathe(q, 'painted', 0, 0, [(0, .28), (r * .7, .32), (r, .5), (r, 0), (0, 0)], hexa(0xeceee9), 18)
        turn_ = np.array([[0, 1, 0], [1, 0, 0], [0, 0, -1]], float); P.take(q, np.c_[m[:, :3] @ turn_, m[:, 3]])
def beamy(P, a, b, w, col): d = np.linalg.norm(np.subtract(b, a)); block(P, 'worn', (-d / 2, -w / 2, -w / 2), (d / 2, w / 2, w / 2), col, 0.0001, frame((np.add(a, b)) / 2, np.subtract(b, a)))


# ---- Concrete and steel of the ground itself ----
@piece
def twall(P, rnd):
    """Two blast walls side by side: 3 m wide, 3.6 high, their faces toward -z and +z."""
    for k in (0, 1):
        x0, x1 = -1.5 + k * 1.5 + .008, -1.5 + (k + 1) * 1.5 - .008; prof = [(-.45, 0), (-.45, .3), (-.36, .36), (-.14, .92), (-.1, 3.56), (-.06, 3.6), (.06, 3.6), (.1, 3.56), (.14, .92), (.36, .36), (.45, .3), (.45, 0)]; tone = rnd.near(1, .05)
        for (za, ya), (zb, yb) in zip(prof, prof[1:]):
            n = unit(vec(0, zb - za, -(yb - ya)) * -1); n = -n if n[2] * (za + zb) < 0 and abs(n[2]) > .1 else n; n = vec(0, abs(n[1]), n[2]) if ya >= .3 else n
            pos = [(x0, ya, za), (x1, ya, za), (x1, yb, zb), (x0, yb, zb)]; quad(P, 'slabwall', pos, n, shade(CONCRETE, tone))
        for x, s in ((x0, -1), (x1, 1)):
            c = [(x, y, z) for z, y in prof]; P.add('slabwall', c, [(s, 0, 0)] * len(c), [(z / 3, y / 3) for z, y in prof], shade(CONCRETE, tone * .8), tri_fan(c, s))
        tube(P, 'worn', [((x0 + x1) / 2 - .09, 3.58, 0), ((x0 + x1) / 2 - .07, 3.74, 0), ((x0 + x1) / 2 + .07, 3.74, 0), ((x0 + x1) / 2 + .09, 3.58, 0)], .013, BLACK, 5)
def quad(P, mat, pos, n, col):
    p = np.array(pos, float); idx = [(0, 1, 2), (0, 2, 3)]; idx = idx if np.dot(np.cross(p[1] - p[0], p[2] - p[0]), n) > 0 else [(0, 2, 1), (0, 3, 2)]; t = TILE.get(mat, 1); a = int(np.argmax(np.abs(n))); u = p[:, [(2, 1), (0, 2), (0, 1)][a]] / t; P.add(mat, p, [n] * 4, u, col, idx)
def tri_fan(c, s):
    # The outline bulges at the foot, so it is cut into its foot and its stem.
    n = len(c); foot = [(0, 1, 10), (0, 10, 11), (1, 2, 9), (1, 9, 10), (2, 3, 8), (2, 8, 9), (3, 4, 7), (3, 7, 8), (4, 5, 6), (4, 6, 7)]; p = np.array(c, float); return [t if np.dot(np.cross(p[t[1]] - p[t[0]], p[t[2]] - p[t[0]]), (s, 0, 0)) > 0 else (t[0], t[2], t[1]) for t in foot]


@piece
def canopy(P, rnd):
    """The roof over half of the firing line: 10.8 wide, from z -4.4 to 4.4, 3.3 clear, 3.62 at its top."""
    w, d = 5.4, 4.4
    for x in (-w + .35, 0, w - .35):
        for z in (-d + 1.1, d - .5):
            block(P, 'worn', (x - .09, 0, z - .09), (x + .09, 3.05, z + .09), WHITE, .012); block(P, 'worn', (x - .11, .02, z - .11), (x + .11, 1.05, z + .11), YELLOW, .012); block(P, 'worn', (x - .2, 0, z - .2), (x + .2, .03, z + .2), BLACK, .006)
            for i in range(2): block(P, 'worn', (x - .113, .2 + i * .42, z - .113), (x + .113, .41 + i * .42, z + .113), BLACK, .004)
        # A beam that thins toward the front, and its knee.
        for z0, z1 in ((-d, 0), (0, d)): block(P, 'worn', (x - .06, 3.05, z0), (x + .06, 3.3, z1), NAVY, .01)
        for s, z in ((1, -d + 1.1), (-1, d - .5)): beamy(P, (x, 2.45, z), (x, 3.06, z + s * .62), .08, NAVY)
    for z in np.linspace(-d + .25, d - .25, 7): block(P, 'worn', (-w, 3.3, z - .04), (w, 3.38, z + .04), GREY, .006)
    # Ribbed sheet, seen from below and above.
    n = 72; xs = np.linspace(-w, w, n * 2 + 1); wave = np.where((np.arange(n * 2 + 1) // 2) % 2 == 0, 0, .05)
    for y, flip, col in ((3.4, True, hexa(0xdfe3e2)), (3.42, False, hexa(0xb9c4c9))): sheet(P, 'painted', [[(x, y + h, z) for x, h in zip(xs, wave)] for z in (d, -d)], col=col, flip=flip)
    for z, s in ((-d, -1), (d, 1)): block(P, 'worn', (-w - .05, 3.02, z - .05), (w + .05, 3.6, z + .05), NAVY, .02); block(P, 'worn', (-w - .055, 3.02, z - .055), (w + .055, 3.09, z + .055), YELLOW, .01)
    for x in (-w, w): block(P, 'worn', (x - .05, 3.02, -d), (x + .05, 3.6, d), NAVY, .02)
    # Long lamps under the sheet.
    for x in (-2.7, 2.7):
        for z in (-1.6, 1.8): block(P, 'worn', (x - .62, 3.2, z - .07), (x + .62, 3.28, z + .07), GREY, .01); block(P, 'lamp', (x - .58, 3.17, z - .045), (x + .58, 3.2, z + .045), hexa(0xfff0cc), .005)


@piece
def bench(P, rnd):
    """A shooting bench: 3.2 wide, 1.05 high, half a metre deep, its back toward -z."""
    block(P, 'planks', (-1.6, .99, -.25), (1.6, 1.05, .25), hexa(0xd9b98c), .01); block(P, 'worn', (-1.62, .95, -.27), (1.62, .99, .27), BLACK, .006)
    block(P, 'worn', (-1.54, .06, -.2), (1.54, .95, .2), NAVY, .01)
    for x in (-1.54, -.52, .52, 1.54): block(P, 'worn', (x - .035, 0, -.24), (x + .035, .95, .24), WHITE, .008)
    for x in (-1.03, 0, 1.03):
        for z in (-.205, .205): block(P, 'worn', (x - .44, .14, z - .012), (x + .44, .86, z + .012), shade(NAVY, 1.35), .01); block(P, 'worn', (x - .12, .72, z - .024), (x + .12, .76, z + .024), YELLOW, .004)
    block(P, 'canvas', (-1.5, 1.05, -.2), (1.5, 1.056, .2), hexa(0x3a4046), .002)


@piece
def gate(P, rnd):
    """The way to the course: 6 m of opening along z, 3.6 high, a sign beam over it."""
    for z in (-3.18, 3.18):
        block(P, 'worn', (-.2, 0, z - .18), (.2, 4.7, z + .18), YELLOW, .02)
        for i in range(5): block(P, 'worn', (-.205, .12 + i * .5, z - .185), (.205, .37 + i * .5, z + .185), BLACK, .004)
        block(P, 'worn', (-.32, 0, z - .3), (.32, .05, z + .3), GREY, .01)
    block(P, 'worn', (-.16, 3.6, -3.36), (.16, 4.7, 3.36), NAVY, .02)
    for y in (3.6, 4.62): block(P, 'worn', (-.19, y, -3.4), (.19, y + .08, 3.4), YELLOW, .01)
    for z in (-2.4, 2.4): block(P, 'lamp', (-.07, 4.72, z - .14), (.07, 4.92, z + .14), hexa(0xffb020), .02); block(P, 'worn', (-.09, 4.68, z - .17), (.09, 4.73, z + .17), BLACK, .005)


@piece
def runwall(P, rnd):
    """A wall to run along: 10 long, 4.5 high from -0.1, 0.6 thick. Its panels take the paint of the map."""
    for z in (-1, 1):
        for i in range(8):
            for y0, y1 in ((.42, 1.72), (1.74, 3.04), (3.06, 4.3)):
                x0 = -5 + i * 1.25; block(P, 'worn', (x0 + .012, y0, z * .24), (x0 + 1.238, y1, z * .29), steel(0xffffff, .97), .012)
                for bx in (.08, 1.17):
                    for by in (y0 + .08, y1 - .08): c = [(x0 + bx + a * .02, by + b * .02, z * .2925) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; quad(P, 'worn', c, (0, 0, z), BLACK)
        # Arrows, one after the other, the way one runs.
        for i in range(7):
            c = -4.2 + i * 1.4
            for s in (-1, 1): pts = [(c - .28, 2.39 + s * .02), (c + .06, 2.39 + s * .02), (c - .3, 2.39 + s * .58), (c - .64, 2.39 + s * .58)]; p3 = np.array([(x, y, z * .2935) for x, y in pts]); quad(P, 'painted', p3 if s * z > 0 else p3[::-1], (0, 0, z), hexa(0xf6f3ea))
    block(P, 'slabwall', (-5, -.1, -.3), (5, .42, .3), CONCRETE, .03); block(P, 'worn', (-5, .42, -.22), (5, 4.32, .22), BLACK, .005); block(P, 'worn', (-5.0, 4.3, -.3), (5.0, 4.4, .3), YELLOW, .015)
    for x in (-5, 5): block(P, 'worn', (x - .03, .42, -.3), (x + .03, 4.34, .3), YELLOW, .012)


@piece
def silo(P, rnd):
    """The round tower: 2.8 m from its middle, 5.2 high."""
    r = 2.8; seg = 48
    lathe(P, 'slabwall', 0, 0, [(r + .12, -.2), (r + .12, .34), (r + .03, .42), (r, .42), (r, 3.0)], CONCRETE, seg); lathe(P, 'slabwall', 0, 0, [(r, 4.2), (r, 4.98), (r + .1, 5.02), (r + .1, 5.2), (r - .3, 5.2)], CONCRETE, seg)
    # A belt of squares, yellow and black.
    for y0, y1, k in ((3.0, 3.6, 0), (3.6, 4.2, 1)):
        for j in range(24): lathe(P, 'slabwall', 0, 0, [(r, y0), (r, y1)], (hexa(0xf0b51e) if (j + k) % 2 else hexa(0x24292c)), 2, j / 24 * 2 * math.pi, (j + 1) / 24 * 2 * math.pi, uvr=.9)
    lathe(P, 'tread', 0, 0, [(r - .28, 5.2), (0, 5.2)], hexa(0x8d9698), seg)
    # Hoops and a ladder.
    for y in (.9, 1.9, 2.9): lathe(P, 'worn', 0, 0, [(r, y), (r + .035, y), (r + .035, y + .1), (r, y + .1)], GREY, seg)
    for s in (-.24, .24): tube(P, 'worn', [(s, .2, r + .16), (s, 5.6, r + .16), (s, 5.6, r - .3), (s, 5.2, r - .34)], .024, YELLOW, 6)
    for i in range(17): tube(P, 'worn', [(-.24, .45 + i * .3, r + .16), (.24, .45 + i * .3, r + .16)], .015, YELLOW, 5)


@piece
def crib(P, rnd):
    """Old sleepers stacked along the foot of a bank: 4 long, 0.95 high."""
    for i, (y, z) in enumerate(((.12, 0), (.35, -.03), (.58, -.06), (.81, -.09))): beam(P, (-2 + rnd.near(0, .05), y, z), (2 + rnd.near(0, .05), y, z), .26, .225, rnd, shade(hexa(0x8a6b4c), rnd.near(1, .14)), (0, 0, 1))
    for x in (-1.55, 0, 1.55): beam(P, (x, -.3, .2), (x, 1.12, .12), .15, .15, rnd, hexa(0x6f553c)); block(P, 'worn', (x - .085, .82, .02), (x + .085, .9, .22), BLACK, .006)


@piece
def marker(P, rnd):
    """A board that says how far it is: 1.5 by 0.72, its face at z = 0.045, the middle 1.6 up."""
    for x in (-.55, .55): block(P, 'worn', (x - .035, -.2, -.05), (x + .035, 1.98, .0), GREY, .008)
    block(P, 'worn', (-.75, 1.24, 0), (.75, 1.96, .03), YELLOW, .012); block(P, 'worn', (-.69, 1.3, .03), (.69, 1.9, .04), NAVY, .006)


@piece
def tower(P, rnd):
    """The tower of whoever runs the range: 4 by 4, floor at 6.2, with glass all round and a flag."""
    for x in (-1.6, 1.6):
        for z in (-1.6, 1.6): tube(P, 'worn', [(x * 1.35, -.3, z * 1.35), (x, 6.1, z)], .11, WHITE, 8); lathe(P, 'slabwall', x * 1.35, z * 1.35, [(.38, -.3), (.38, .22), (.3, .28), (0, .28)], CONCRETE, 12)
    for y0, y1 in ((.4, 3.2), (3.2, 6.0)):
        f = lambda y: 1.35 - .35 * y / 6.1
        for a, b in (((-1.6, -1.6), (1.6, -1.6)), ((1.6, -1.6), (1.6, 1.6)), ((1.6, 1.6), (-1.6, 1.6)), ((-1.6, 1.6), (-1.6, -1.6))):
            p = lambda c, y: vec(c[0] * f(y), y, c[1] * f(y)); beamy(P, p(a, y0), p(b, y1), .07, GREY); beamy(P, p(b, y0), p(a, y1), .07, GREY); beamy(P, p(a, y1), p(b, y1), .1, WHITE)
    block(P, 'worn', (-2.5, 6.1, -2.5), (2.5, 6.28, 2.5), NAVY, .02); block(P, 'tread', (-2.45, 6.28, -2.45), (2.45, 6.3, 2.45), hexa(0x8d9698), .004)
    # A rail around it, the cabin, its windows leaning out.
    for s in (-1, 1):
        for y in (6.8, 7.3): tube(P, 'worn', [(-2.42, y, s * 2.42), (2.42, y, s * 2.42)], .025, YELLOW, 6); tube(P, 'worn', [(s * 2.42, y, -2.42), (s * 2.42, y, 2.42)], .025, YELLOW, 6)
        for t in np.linspace(-2.42, 2.42, 5): tube(P, 'worn', [(t, 6.28, s * 2.42), (t, 7.3, s * 2.42)], .022, YELLOW, 6); tube(P, 'worn', [(s * 2.42, 6.28, t), (s * 2.42, 7.3, t)], .022, YELLOW, 6)
    block(P, 'worn', (-1.6, 6.28, -1.6), (1.6, 7.25, 1.6), WHITE, .02); block(P, 'worn', (-1.61, 6.95, -1.61), (1.61, 7.1, 1.61), SIGNAL, .01)
    for a in range(4):
        m = turn((0, 0, 0), a * math.pi / 2); q = np.array([(-1.55, 7.25, 1.55), (1.55, 7.25, 1.55), (1.72, 8.5, 1.72), (-1.72, 8.5, 1.72)]) @ m[:, :3].T; n = unit(vec(0, -.13, 1)) @ m[:, :3].T; quad(P, 'glass', q, n, (.75, .9, 1, 0))
        for x0, x1 in ((-1.58, -1.75), (0, 0), (1.58, 1.75)): a_, b_ = vec(x0, 7.25, 1.56) @ m[:, :3].T, vec(x1, 8.5, 1.74) @ m[:, :3].T; beamy(P, a_, b_, .07, WHITE)
    block(P, 'worn', (-2.15, 8.5, -2.15), (2.15, 8.72, 2.15), NAVY, .03); block(P, 'worn', (-2.17, 8.5, -2.17), (2.17, 8.56, 2.17), YELLOW, .01)
    tube(P, 'worn', [(1.5, 8.7, -1.5), (1.5, 12.6, -1.5)], .035, WHITE, 6); lathe(P, 'metal', 1.5, -1.5, [(0, 12.72), (.07, 12.66), (.07, 12.6), (0, 12.56)], hexa(0xe0b050), 8)
    for x, z in ((-1.4, 1.95), (1.4, 1.95)): block(P, 'worn', (x - .3, 8.74, z - .12), (x + .3, 9.14, z + .1), GREY, .02); block(P, 'lamp', (x - .26, 8.78, z + .1), (x + .26, 9.1, z + .12), hexa(0xfff2d8), .004)
    # The ladder up.
    for x in (-.25, .25): tube(P, 'worn', [(x, .1, 2.62), (x, 7.4, 2.62)], .025, YELLOW, 6)
    for i in range(22): tube(P, 'worn', [(-.25, .4 + i * .31, 2.62), (.25, .4 + i * .31, 2.62)], .014, YELLOW, 5)


@piece
def pole(P, rnd):
    """A flagpole, 9 m. The flag hangs on the +x side from 8.7 down."""
    lathe(P, 'slabwall', 0, 0, [(.5, -.2), (.5, .22), (.42, .3), (0, .3)], CONCRETE, 16); tube(P, 'worn', [(0, .2, 0), (0, 4.5, 0), (0, 9, 0)], [.07, .055, .04], WHITE, 10); lathe(P, 'metal', 0, 0, [(0, 9.14), (.08, 9.08), (.08, 9.0), (0, 8.96)], hexa(0xe0b050), 10); rope(P, (.09, 1.2, 0), (.06, 8.8, 0), .008, 0, n=3)


@piece
def hut(P, rnd):
    """A long wooden barrack, 12 by 5.4: only seen from outside."""
    x0, x1, z0, z1 = -6, 6, -2.7, 2.7; red, trim = hexa(0x9c3a24), hexa(0xe9e2d0)
    block(P, 'slabwall', (x0 - .05, -1, z0 - .05), (x1 + .05, .3, z1 + .05), CONCRETE, .03)
    for z, s in ((z0, -1), (z1, 1)):
        for i in range(56): x = x0 + (i + .5) * (x1 - x0) / 56; plank(P, (x, .3, z), (x, 2.75, z), .2, .04, rnd, shade(red, rnd.near(1, .13)), up=(0, 0, s))
        for i in range(5): c = -4.6 + i * 2.3; block(P, 'timber', (c - .62, 1.0, z - .06 * 1), (c + .62, 2.2, z + .06), trim, .01); block(P, 'glass', (c - .52, 1.1, z - .07), (c + .52, 2.1, z + .07), (.8, .95, 1.1, 0), .004); block(P, 'timber', (c - .02, 1.1, z - .08), (c + .02, 2.1, z + .08), trim, .004)
    for x, s in ((x0, -1), (x1, 1)):
        for i in range(26):
            z = z0 + (i + .5) * (z1 - z0) / 26; plank(P, (x, .3, z), (x, 2.75 + (2.7 - abs(z)) * .78, z), .22, .04, rnd, shade(red, rnd.near(1, .13)), up=(s, 0, 0))
        block(P, 'timber', (x - .07, .3, -.55), (x + .07, 2.3, .55), trim, .01)
    # A roof of shingles, and a chimney.
    for s in (-1, 1): sheet(P, 'timber', [[(x, 4.95 - k * 3.3 * .78 + .06, s * k * 3.3) for x in np.linspace(x0 - .5, x1 + .5, 14)] for k in (1, .75, .5, .25, 0)], col=hexa(0x6a5a4c), flip=s < 0); block(P, 'timber', (x0 - .52, 2.3, s * 3.3 - .04), (x1 + .52, 2.46, s * 3.3 + .04), trim, .01)
    for x in (x0 - .5, x1 + .5):
        for s in (-1, 1): beam(P, (x, 5.0, 0), (x, 2.42, s * 3.3), .06, .22, rnd, trim, (1, 0, 0))
    block(P, 'slabwall', (2.6, 3.5, -.9), (3.3, 5.9, -.2), hexa(0xb9ada0), .03); tube(P, 'worn', [(2.95, 5.9, -.55), (2.95, 6.5, -.55)], .12, BLACK, 8)


def main():
    os.makedirs(OUT, exist_ok=True)
    for name, fn in PIECES.items():
        if ONLY and name not in ONLY: continue
        P = Piece('rg_' + name); fn(P, Rnd(sum(map(ord, name)) * 7 + 3)); lo, hi = P.bounds(); P.write(f'{OUT}/rg_{name}.glb', np.zeros(3)); print(f'{name:10} {P.tris:7} triangles  {len(P.parts)} surfaces  {np.round(hi - lo, 2).tolist()}', flush=True)


if __name__ == '__main__': main()
