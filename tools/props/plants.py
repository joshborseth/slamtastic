"""Grows Stormbreak's palms, banana plants and the vines on its walls. Leaves are real shapes, so crowns look right from below and cost little to draw.

uv run --with numpy,pillow python3 tools/props/plants.py <bark picture> <out folder> [name...]
"""
import io
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shapes import *  # noqa: E402,F403

BARK, OUT, ONLY = sys.argv[1], sys.argv[2], sys.argv[3:]


def png(im): b = io.BytesIO(); im.save(b, 'PNG'); return b.getvalue()
def lerp(a, b, t): return tuple(int(x + (y - x) * t) for x, y in zip(a, b))


# ---- One picture for all leaves. Left half: four tones of a palm's leaflet. Right half: a banana leaf, a spray of green, a spray of flowers. ----
def atlas(size=512, k=3):
    S = size * k; im = Image.new('RGBA', (S, S), (70, 110, 40, 0)); d = ImageDraw.Draw(im); rnd = np.random.default_rng(5); u = S / 8
    for i, (mid, rim) in enumerate((((84, 128, 40), (128, 160, 58)), ((56, 104, 38), (92, 136, 48)), ((118, 146, 50), (168, 176, 78)), ((140, 108, 66), (178, 144, 94)))):
        for x in range(int(u)):
            t = abs(x / u * 2 - 1); d.line([(i * u + x, 0), (i * u + x, S)], fill=(*lerp(mid, rim, .15 + .5 * t if t > .1 else 1), 255))
        for _ in range(60): x = i * u + rnd.random() * u; y = rnd.random() * S; d.line([(x, y), (x, y + S * .2)], fill=(*lerp(mid, rim, rnd.random() * .5), 255), width=k)
    # Banana: ribs run out from the middle, the rim is torn.
    x0, w = S / 2, S / 4; mid = x0 + w / 2
    for y in range(S // 2):
        t = y / S * 2; half = w * .48 * min(1, (math.sin(min(1, t * 1.06) * math.pi) + .12) ** .45); torn = 1 - .55 * (rnd.random() < .3) * rnd.random(); shade_ = .5 + .5 * math.sin(y / S * 190); c = lerp((70, 124, 36), (112, 164, 54), shade_ * .6 + .2)
        if (y // (5 * k)) % 9 == 0: half *= .5
        d.line([(mid - half * torn, y), (mid + half * (1 - (1 - torn) * .6), y)], fill=(*c, 255))
    d.line([(mid, 0), (mid, S / 2)], fill=(176, 190, 96, 255), width=int(5 * k))
    # Sprays: leaves around a few twigs.
    def leaf(cx, cy, a, l, wide, c):
        n = 14; pts = [(cx + math.cos(a) * l * t - math.sin(a) * s * wide * math.sin(t * math.pi) ** .8, cy + math.sin(a) * l * t + math.cos(a) * s * wide * math.sin(t * math.pi) ** .8) for s, ts in ((1, np.linspace(0, 1, n)), (-1, np.linspace(1, 0, n))) for t in ts]
        d.polygon(pts, fill=(*c, 255)); d.line([(cx, cy), (cx + math.cos(a) * l * .9, cy + math.sin(a) * l * .9)], fill=(*lerp(c, (230, 240, 180), .35), 255), width=k)
    for row, (col, tones) in enumerate(((.75, [(62, 104, 34), (84, 132, 42), (108, 152, 52)]), (.75, [(214, 34, 120), (232, 62, 146), (190, 24, 96), (240, 104, 170)]), (.5, [(226, 52, 16), (240, 84, 22), (200, 34, 14), (248, 132, 40)]))):
        box = (S * col, S * min(row, 1) / 2, S / 4, S / 2)
        for _ in range(150 if row == 0 else 170):
            x, y = box[0] + box[2] * (.14 + .72 * rnd.random()), box[1] + box[3] * (.1 + .8 * rnd.random()); a = rnd.random() * 6.283; c = tones[int(rnd.integers(len(tones)))] if row == 0 or rnd.random() > .22 else (76, 120, 40); leaf(x, y, a, S * .034 * (.8 + .5 * rnd.random()), S * (.009 if row == 0 else .0125), c)
    im = im.filter(ImageFilter.GaussianBlur(k * .4)).resize((size, size), Image.LANCZOS)
    # Colour runs on under the holes, so no dark rim shows.
    a = np.array(im).astype(float); solid = a[..., 3] > 128; blur = np.array(Image.fromarray((a * solid[..., None]).astype('uint8')).filter(ImageFilter.GaussianBlur(9))).astype(float); fill = blur[..., :3] / np.maximum(blur[..., 3:], 1) * 255; a[..., :3] = np.where(solid[..., None], a[..., :3], np.where(blur[..., 3:] > 2, np.minimum(fill, 255), (80, 110, 45)))
    return Image.fromarray(a.astype('uint8'))


LEAVES = png(atlas())
def tone(i): return i / 8 + .012, (i + 1) / 8 - .012
BANANA, SPRAY, BLOOM, FLAME = (.5, .75, .5, 1), (.752, .998, .502, .998), (.752, .998, .002, .498), (.502, .748, .002, .498)


def start(name): P = Piece(name); P.skins = dict(leaf=dict(picture=LEAVES, rough=.55, holes=True)); return P


def leaflets(P, line, rnd, rows, long, wide, tones, droop, open_=.95, fold=.35):
    """Two rows of narrow leaves along a rib. `line` holds the rib's points."""
    line = np.asarray(line); n = len(line); t = np.linspace(0, 1, n); pos, nor, uv, idx = [], [], [], []; at = lambda k: np.array([np.interp(k, t, line[:, c]) for c in range(3)])
    for i in range(rows):
        k = .12 + .88 * (i + .5) / rows; p, ahead = at(k), at(min(1, k + .03)); fore = unit(ahead - at(max(0, k - .03))); side = unit(np.cross(fore, vec(0, 1, 0))); up = np.cross(side, fore)
        for s in (-1, 1):
            l = long * (math.sin(math.pi * min(1, .16 + k * .86)) ** .7) * rnd.near(1, .12); w = wide * rnd.near(1, .15); lean = open_ - .45 * k + rnd.near(0, .07); out = unit(side * s * math.sin(lean) + fore * math.cos(lean) + up * (fold + rnd.near(0, .1))); q = p + fore * rnd.near(0, .02)
            u0, u1 = tone(tones[int(rnd.integers(len(tones)))]); m = q + out * l * .5 + vec(0, -droop * l * .1, 0); e = q + out * l * .93 + vec(0, -droop * l * .45, 0); flat = unit(np.cross(out, up)) * w; b = len(pos); nn = unit(up * 1.2 + vec(0, .5, 0) + side * s * .3)
            pos += [q - flat * .35, q + flat * .35, m - flat, m + flat, e]; nor += [nn] * 3 + [unit(nn + out * .3)] * 2; uv += [(u0, .02), (u1, .02), (u0, .5), (u1, .5), ((u0 + u1) / 2, .98)]
            idx += [(b, b + 1, b + 3), (b, b + 3, b + 2), (b + 2, b + 3, b + 4)] if s > 0 else [(b, b + 3, b + 1), (b, b + 2, b + 3), (b + 2, b + 4, b + 3)]
    P.add('leaf', pos, nor, uv, (1, 1, 1), idx)


def frond(top, yaw, pitch, long, sag, n=9):
    """The rib of one palm leaf: up and out, then bent down by its own weight."""
    p, out = [np.array(top, float)], []; a = pitch
    for i in range(n - 1): d = vec(math.cos(yaw) * math.cos(a), math.sin(a), math.sin(yaw) * math.cos(a)); p.append(p[-1] + d * long / (n - 1)); a -= sag * (.35 + 1.3 * i / n) / (n - 1)
    return np.array(p)


def palm(name, high, lean, curve, rnd, fronds=21, long=3.3, r=.17):
    P = start(name); P.skins['bark'] = dict(picture=open(BARK, 'rb').read(), rough=.95); hs = np.linspace(0, 1, 12); x = lean * hs ** curve; pts = np.stack([x, high * hs - .35 * (1 - hs) * 0 - .3 * (hs == 0), .12 * np.sin(hs * 4)], -1); rad = r * (1 - .32 * hs) * (1 + .75 * np.exp(-hs * 14)); rad[1:] *= 1 + .05 * (np.arange(1, 12) % 2)
    trunk(P, pts, rad, .95); top = pts[-1] + vec(0, .05, 0)
    lathe(P, 'leaf', top[0], top[2], [(.12, top[1] - .5), (.2, top[1] - .2), (.17, top[1] + .1), (.02, top[1] + .35)], seg=7, uvr=.05); squash(P, (tone(0)[0], tone(0)[1]))
    for i in range(fronds):
        t = (i + .5) / fronds; yaw = i * 2.39996 + rnd.near(0, .2); pitch = 1.25 - 1.75 * t ** .9 + rnd.near(0, .1); l = long * (.72 + .4 * min(1, t * 2.2)) * rnd.near(1, .08); rib_ = frond(top + vec(math.cos(yaw) * .1, .1 - t * .25, math.sin(yaw) * .1), yaw, pitch, l, .75 + .55 * t + rnd.near(0, .15)); tones = (0, 2) if t < .3 else (0, 1) if t < .8 else (1, 0, 2)
        stalk(P, rib_, .035, 2); leaflets(P, rib_, rnd, 25, .82 * l / 3.3, .034, tones, .7 + t * .9, fold=.5 - .5 * t)
    for i in range(6):  # Old ones hang against the trunk.
        yaw = i * 1.1 + rnd.near(0, .4); rib_ = frond(top + vec(math.cos(yaw) * .12, -.3, math.sin(yaw) * .12), yaw, -.75 + rnd.near(0, .2), long * .62, .75); stalk(P, rib_, .03, 3); leaflets(P, rib_, rnd, 13, .5, .03, (3,), 1.6, .7, -.2)
    for i in range(7): a = i * .9; nut(P, top + vec(math.cos(a) * .24, -.28 - .12 * (i % 2), math.sin(a) * .24), .115, tone(1 if i % 3 else 2))
    return P


def trunk(P, pts, rad, tile):
    n = len(pts); seg = 9; pos, nor, uv, idx = [], [], [], []; long = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
    for i in range(n):
        for j in range(seg + 1): a = j / seg * 2 * math.pi; d = vec(math.cos(a), 0, math.sin(a)); pos.append(pts[i] + d * rad[i]); nor.append(d); uv.append((j / seg, long[i] / tile))
    for i in range(n - 1):
        for j in range(seg): a = i * (seg + 1) + j; idx += [(a, a + seg + 1, a + seg + 2), (a, a + seg + 2, a + 1)]
    P.add('bark', pos, nor, uv, (1, 1, 1), idx)


def stalk(P, line, r, t):
    """A rib: a flat strip bent into a roof, wide at its foot."""
    n = len(line); d = unit(np.gradient(line, axis=0)); side = unit(np.cross(d, vec(0, 1, 0))); up = np.cross(side, d); k = (1 - np.linspace(0, 1, n) * .85)[:, None] * r; pos = np.stack([line - side * k - up * k * .6, line + up * k * .4, line + side * k - up * k * .6], 1); u = tone(t); uv = np.array([[(u[0], i / n), (sum(u) / 2, i / n), (u[1], i / n)] for i in range(n)]); sheet(P, 'leaf', pos, uv, flip=True)


def squash(P, u): P.parts['leaf']['uv'][-1] = np.stack([u[0] + (u[1] - u[0]) * (P.parts['leaf']['uv'][-1][:, 0] % 1), np.clip(P.parts['leaf']['uv'][-1][:, 1], 0, 1)], -1)


def nut(P, at, r, u):
    lathe(P, 'leaf', at[0], at[2], [(r * math.sin(a), at[1] - r * 1.15 * math.cos(a)) for a in np.linspace(.05, 3.09, 6)], seg=7); squash(P, u)


def banana(name, rnd, leaves=9, high=1.1, long=1.9):
    P = start(name)
    for i in range(3 if leaves > 7 else 1):
        a = i * 2.2; foot = vec(math.cos(a) * .3 * (i > 0), 0, math.sin(a) * .3 * (i > 0)); h = high * (1 - .3 * i); tube(P, 'leaf', [foot + vec(0, -.1, 0), foot + vec(.03, h * .6, 0), foot + vec(.05, h, .02)], [.1 - .02 * i, .075, .04], seg=6, caps=False); squash(P, tone(0)); n = leaves if i == 0 else 4
        for j in range(n):
            t = (j + .5) / n; yaw = j * 2.4 + i + rnd.near(0, .3); rib_ = frond(foot + vec(.05, h * (.95 - .2 * t), .02), yaw, 1.35 - .8 * t, long * (1 - .22 * i) * rnd.near(1, .1), 1.5 + .6 * t, 8); d = unit(np.gradient(rib_, axis=0)); side = unit(np.cross(d, vec(0, 1, 0))); up = np.cross(side, d); w = (.27 * long / 1.9) * np.sin(np.linspace(.18, 1, 8) * math.pi * .97)[:, None] ** .6; w[0] = .03
            pos = np.stack([rib_ - side * w + up * w * .35, rib_, rib_ + side * w + up * w * .35], 1); v = np.linspace(.505, .995, 8); uv = np.array([[(BANANA[0] + .005, q), (.625, q), (BANANA[1] - .005, q)] for q in v]); sheet(P, 'leaf', pos, uv, flip=True)
    return P


def vine(name, w, h, rnd, many, look, over=.35, deep=.22):
    """Grows down a wall from its top edge. The wall's face is at z = 0, the plant in front of it (+z), its crown lies `over` metres back."""
    P = start(name)
    pos, nor, uv, idx = [], [], [], []
    for i in range(many):
        t = rnd.random() ** 1.25; edge = .5 + .5 * noise(vec(i * .0 + 5, 0, 0)); x = (rnd.random() - .5) * w * (1 - .35 * t); long = h * (.55 + .45 * (.5 + .5 * float(noise(vec(x * 1.7 + 11, 3.1, 0))))); y = -t * long; z = .03 + deep * (1 - t) * rnd.random(); s = (.34 + .2 * rnd.random()) * (1 - .35 * t)
        if t < .12: z -= over * rnd.random(); y = .05 + .14 * rnd.random()
        a, b = rnd.near(0, .5), rnd.near(0, .7); n = unit(vec(math.sin(b), .35 + .8 * (t < .12) + rnd.near(0, .3), 1)); right = unit(np.cross(vec(0, 1, 0), n)); up = np.cross(n, right); c, q = math.cos(a), math.sin(a); r1, u1 = right * c + up * q, up * c - right * q; p = vec(x, y, z); base = len(pos); box = look if not isinstance(look, list) else look[int(rnd.random() < .42)]
        for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)): pos.append(p + r1 * sx * s / 2 + u1 * sy * s / 2 - n * .05 * abs(sx * sy)); nor.append(unit(n + vec(sx * .3, sy * .2 + .2, 0))); uv.append((box[0] if sx < 0 else box[1], box[2] if sy < 0 else box[3]))
        idx += [(base, base + 1, base + 2), (base, base + 2, base + 3)]
    P.add('leaf', pos, nor, uv, (1, 1, 1), idx); return P


def flame(name, rnd, wide=4.3, high=5.6):
    """The old tree of the yard: a broad, flat crown full of red flowers on a few heavy limbs."""
    P = start(name); P.skins['bark'] = dict(picture=open(BARK, 'rb').read(), rough=.95); tips = []
    def limb(a, d, long, r, depth):
        n = 6; pts = [a]; e = unit(d)
        for i in range(n): e = unit(e + vec(rnd.near(0, .16), rnd.near(.05 if depth < 2 else -.04, .1), rnd.near(0, .16))); pts.append(pts[-1] + e * long / n)
        pts = np.array(pts); trunk(P, pts, np.linspace(r, r * .62, n + 1), 1.1)
        if depth >= 2: tips.extend([pts[3], pts[-1]])
        if depth == 3: return
        k = 5 if depth == 0 else 3 if depth == 1 else 2; base = math.atan2(e[2], e[0]) if depth else rnd.random() * 6
        for i in range(k): t = base + ((i + rnd.near(0, .25)) * 2 * math.pi / k if depth == 0 else (i - (k - 1) / 2) * .85 + rnd.near(0, .15)); up = (.75, .42, .16)[depth]; limb(pts[-1 if depth == 0 or i else -2], vec(math.cos(t), up + rnd.near(0, .12), math.sin(t)), (1.75, 1.6, 1.25)[depth] * rnd.near(1, .15), r * .55, depth + 1)
    limb(vec(0, -.4, 0), vec(.12, 1, .05), 2.9, .36, 0); tips = np.array(tips); mid = tips.mean(0) - vec(0, 1.6, 0); pos, nor, uv, idx = [], [], [], []
    for i in range(880):
        t = tips[int(rnd.integers(len(tips)))]; p = t + vec(rnd.normal() * .5, abs(rnd.normal()) * .3 - .08, rnd.normal() * .5); out = unit(p - mid); s = .52 + .34 * rnd.random(); flat = unit(out * .7 + vec(rnd.near(0, .7), .8, rnd.near(0, .7))); right = unit(np.cross(flat, vec(rnd.near(0, 1), .1, rnd.near(0, 1)))); up = np.cross(flat, right); base = len(pos); box = FLAME if rnd.random() < (.72 if p[1] > t[1] + .05 else .3) else SPRAY
        for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)): pos.append(p + right * sx * s / 2 + up * sy * s / 2 - flat * .07 * (sx * sy > 0)); nor.append(unit(out + vec(0, .45, 0))); uv.append((box[0] if sx < 0 else box[1], box[2] if sy < 0 else box[3]))
        idx += [(base, base + 1, base + 2), (base, base + 2, base + 3)]
    P.add('leaf', pos, nor, uv, (1, 1, 1), idx); return P


def grass(name, rnd, blades, high, wide, tones, spread=.16, lean=.5):
    """A tuft: narrow blades that bend outward."""
    P = start(name); pos, nor, uv, idx = [], [], [], []
    for i in range(blades):
        a = i * 2.39996; r = spread * math.sqrt((i + .5) / blades); foot = vec(math.cos(a) * r, 0, math.sin(a) * r); h = high * rnd.near(1, .35); d = vec(math.cos(a + rnd.near(0, .7)), 0, math.sin(a + rnd.near(0, .7))); k = lean * h * (.35 + r / spread) * rnd.near(1, .4); side = unit(np.cross(d, vec(0, 1, 0))) * wide * rnd.near(1, .25); u0, u1 = tone(tones[int(rnd.integers(len(tones)))]); b = len(pos); n = unit(vec(0, 1, 0) + d * .35)
        pos += [foot - side, foot + side, foot + d * k * .35 + vec(0, h * .6, 0) - side * .8, foot + d * k * .35 + vec(0, h * .6, 0) + side * .8, foot + d * k + vec(0, h, 0)]; nor += [n] * 5; uv += [(u0, .02), (u1, .02), (u0, .55), (u1, .55), ((u0 + u1) / 2, .98)]; idx += [(b, b + 1, b + 3), (b, b + 3, b + 2), (b + 2, b + 3, b + 4)]
    P.add('leaf', pos, nor, uv, (1, 1, 1), idx); return P


MADE = {
    'grass_a': lambda r: grass('grass_a', r, 44, .3, .009, (0, 1, 1), .2), 'grass_b': lambda r: grass('grass_b', r, 40, .55, .011, (0, 1, 2), .17, .6), 'reeds': lambda r: grass('reeds', r, 34, .85, .012, (0, 2, 3), .16, .55),
    'flame': lambda r: flame('flame', r),
    'palm_a': lambda r: palm('palm_a', 6.6, 1.5, 1.8, r), 'palm_b': lambda r: palm('palm_b', 4.6, .35, 1.4, r, 19, 2.9, .16), 'palm_c': lambda r: palm('palm_c', 8.6, 3.4, 1.6, r, 22, 3.5, .18),
    'banana_a': lambda r: banana('banana_a', r), 'banana_b': lambda r: banana('banana_b', r, 6, .6, 1.45),
    'vine_a': lambda r: vine('vine_a', 3.4, 2.6, r, 210, SPRAY), 'vine_b': lambda r: vine('vine_b', 1.9, 1.7, r, 100, SPRAY), 'bloom_a': lambda r: vine('bloom_a', 3.2, 2.2, r, 210, [SPRAY, BLOOM]), 'bloom_b': lambda r: vine('bloom_b', 1.8, 1.4, r, 95, [SPRAY, BLOOM]),
}
for name, make in MADE.items():
    if ONLY and name not in ONLY: continue
    P = make(Rnd(sum(map(ord, name)))); P.write(f'{OUT}/{name}.glb', np.zeros(3)); lo, hi = P.bounds(); print(name, P.tris, 'triangles', np.round(hi - lo, 1).tolist())
