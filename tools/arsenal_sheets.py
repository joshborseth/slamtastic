"""Paints one sheet per gun out of the sheets the parts came with. Runs after tools/arsenal.py.

uv run --with pillow --with numpy --with opencv-python-headless --with numba --with fonttools --with brotli python3 -I tools/arsenal_sheets.py <folder with the .glb files> <work folder> [gun ...]
`<gun>_base` holds colour, and in its alpha where the player's paint goes: there the colour is only light and dark around the middle grey.
`<gun>_nor` holds the bumps. `<gun>_arm` holds shade, roughness, metal, and in its alpha how worn an edge is.
Makers' names, logos and calibres are rubbed out here (`scrub` in arsenal_plan.py), and our own small marks go on.
"""
import importlib.util
import io
import json
import os
import struct
import sys

import cv2
import numpy as np
from fontTools.ttLib import TTFont
from numba import njit
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('plan', f'{HERE}/arsenal_plan.py'); plan = importlib.util.module_from_spec(spec); spec.loader.exec_module(plan)
SRC, WORK = sys.argv[1:3]
OUT = f'{HERE}/../public/guns'
KEEP, PAINT, PAINT_METAL, PAINT_TAN, GLASS, BRASS, BLACK = range(7)
MIDDLE = 0.214  # the linear light of sRGB grey 128
to_light = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
to_srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 1e-9, None) ** (1 / 2.4) - .055)
blur = lambda a, s: cv2.GaussianBlur(a, (0, 0), s)
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


def pictures(src, material):
    """Colour, shade-roughness-metal and bumps of one material, 0 to 1."""
    b = open(f"{SRC}/{next(f for f in os.listdir(SRC) if f.startswith(src))}", 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n])
    m = next(m for m in j['materials'] if m['name'] == material); p = m['pbrMetallicRoughness']
    def pic(t):
        v = j['bufferViews'][j['images'][j['textures'][t['index']]['source']]['bufferView']]; at = 28 + n + v.get('byteOffset', 0)
        return np.asarray(Image.open(io.BytesIO(b[at:at + v['byteLength']])).convert('RGB')).astype('f4') / 255
    base, arm, nor = pic(p['baseColorTexture']), pic(p['metallicRoughnessTexture']).copy(), pic(m['normalTexture'])
    if 'occlusionTexture' not in m:
        arm[..., 0] = 1
    return base, arm, nor


def scrub(base, arm, nor, rects):
    """Fills in whatever stands out from its surroundings inside each box."""
    h, w = base.shape[:2]
    for x0, y0, x1, y1 in rects:
        a, b, c, d = int(x0 * w), int(y0 * h), int(np.ceil(x1 * w)), int(np.ceil(y1 * h)); m = 14
        A, B, C, D = max(0, a - m), max(0, b - m), min(w, c + m), min(h, d + m)
        stray = np.zeros((D - B, C - A), 'f4')
        for img, k in ((base, 5), (arm[..., 1:], 5), (nor, 9)):
            cut = img[B:D, A:C]; stray = np.maximum(stray, np.stack([abs(cut[..., i] - cv2.medianBlur((cut[..., i] * 255).astype('u1'), 31) / 255.) for i in range(cut.shape[2])]).max(0) * k)
        hit = np.zeros(stray.shape, 'u1'); hit[b - B:d - B, a - A:c - A] = (stray > .2)[b - B:d - B, a - A:c - A]
        hit = cv2.dilate(hit, np.ones((5, 5), 'u1')); inside = np.zeros_like(hit); inside[max(0, b - B - 2):d - B + 2, max(0, a - A - 2):c - A + 2] = 1; hit &= inside
        for img in (base, arm, nor):
            fill = cv2.inpaint((img[B:D, A:C] * 255).astype('u1'), hit, 5, cv2.INPAINT_TELEA).astype('f4') / 255
            grain = np.random.RandomState(1).normal(0, .012, hit.shape)[..., None].astype('f4') if img is base else 0
            img[B:D, A:C] = np.where(hit[..., None] > 0, fill + grain, img[B:D, A:C])


@njit(cache=False)
def draw(uv, p, which, at, w, h):
    """Which triangle and which place on the gun every texel shows. Texels just outside an edge count too."""
    for i in range(len(uv)):
        a, b, c = uv[i]; d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(d) < 1e-9:
            continue
        slack = 1.3 * max(abs(b[1] - c[1]) + abs(c[0] - b[0]), abs(c[1] - a[1]) + abs(a[0] - c[0]), abs(a[1] - b[1]) + abs(b[0] - a[0])) / abs(d)
        slack = min(slack, .5)
        for y in range(max(0, int(min(a[1], b[1], c[1]) - 2)), min(h, int(max(a[1], b[1], c[1]) + 3))):
            for x in range(max(0, int(min(a[0], b[0], c[0]) - 2)), min(w, int(max(a[0], b[0], c[0]) + 3))):
                q0 = ((b[1] - c[1]) * (x + .5 - c[0]) + (c[0] - b[0]) * (y + .5 - c[1])) / d; q1 = ((c[1] - a[1]) * (x + .5 - c[0]) + (a[0] - c[0]) * (y + .5 - c[1])) / d; q2 = 1 - q0 - q1
                low = min(q0, q1, q2)
                if low < -slack or (low < 0 and which[y, x] >= 0):
                    continue
                which[y, x] = i
                for k in range(3):
                    at[y, x, k] = q0 * p[i, 0, k] + q1 * p[i, 1, k] + q2 * p[i, 2, k]


@njit(cache=False)
def noise(p, size, seed):
    """Soft lumps through space, 0 to 1."""
    out = np.zeros(p.shape[:2], np.float32)
    for y in range(p.shape[0]):
        for x in range(p.shape[1]):
            total = 0.; k = .5; s = 1. / size
            for o in range(4):
                q0, q1, q2 = p[y, x, 0] * s + 91.7 * (o + seed), p[y, x, 1] * s + 17.3 * seed, p[y, x, 2] * s + 5.1 * o
                i, j, l = int(np.floor(q0)), int(np.floor(q1)), int(np.floor(q2)); f0, f1, f2 = q0 - i, q1 - j, q2 - l; f0 = f0 * f0 * (3 - 2 * f0); f1 = f1 * f1 * (3 - 2 * f1); f2 = f2 * f2 * (3 - 2 * f2); v = 0.
                for c in range(8):
                    a, b, d = c & 1, (c >> 1) & 1, c >> 2
                    n = ((i + a) * 374761393 + (j + b) * 668265263 + (l + d) * 1274126177) & 0xffffffff; n = ((n ^ (n >> 13)) * 1103515245) & 0xffffffff; n = (n ^ (n >> 16)) & 0xffff
                    v += n / 65535. * (f0 if a else 1 - f0) * (f1 if b else 1 - f1) * (f2 if d else 1 - f2)
                total += v * k; k *= .5; s *= 2.
            out[y, x] = total / .9375
    return out


def edges(uv, p, w, h):
    """How near each texel is to an outward edge of the metal, as a line about a millimetre wide."""
    n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]); area = np.linalg.norm(n, axis=1) + 1e-15; n /= area[:, None]; mid = p.mean(1)
    e1, e2 = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]; dense = np.sqrt(abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]) / area)
    key = np.unique(np.round(p.reshape(-1, 3) * 2e4).astype(int), axis=0, return_inverse=True)[1].reshape(-1, 3); by = {}
    for i, t in enumerate(key):
        for a in range(3):
            b = (a + 1) % 3; by.setdefault((min(t[a], t[b]), max(t[a], t[b])), []).append((i, a, b))
    out = np.zeros((h, w), 'f4')
    for two in by.values():
        if len(two) != 2:
            continue
        (i, a, b), (j, c, d) = two; bend = 1 - n[i] @ n[j]
        if bend < .12 or (mid[j] - mid[i]) @ n[i] > 0:
            continue
        for t, x, y in ((i, a, b), (j, c, d)):
            thick = max(1, int(round(dense[t] * .0011))); line = np.zeros(1)
            q = [tuple(int(round(v * 16)) for v in uv[t, z]) for z in (x, y)]
            cv2.line(out, q[0], q[1], float(min(1, .45 + bend * .8)), thick, cv2.LINE_AA, 4)
    return out


def font(size):
    f = TTFont(f'{HERE}/../public/font/cond-600.woff2'); f.flavor = None; b = io.BytesIO(); f.save(b); b.seek(0)
    return ImageFont.truetype(b, size)


def marks(texts, at, facing):
    """Where our own letters are, 0 to 1. `L` reads from the gun's left, `R` from its right."""
    out = np.zeros(at.shape[:2], 'f4'); f = font(96)
    for text, side, y, z, tall in texts:
        x0, y0, x1, y1 = f.getbbox(text); pic = Image.new('L', (x1 - x0 + 16, y1 - y0 + 16)); ImageDraw.Draw(pic).text((8 - x0, 8 - y0), text, 255, font=f); pic = np.asarray(pic).astype('f4') / 255
        k = (y1 - y0) / tall; way = -1 if side == 'L' else 1
        u, v = (at[..., 1] - y) * way * k + pic.shape[1] / 2, (z - at[..., 2]) * k + pic.shape[0] / 2
        ok = (u > 0) & (u < pic.shape[1]) & (v > 0) & (v < pic.shape[0]) & (facing[..., 0] * way > .8)
        if not ok.any():
            print('  no room for', text, side); continue
        # Only the outermost skin carries letters: whatever lies behind it stays blank.
        far = at[..., 0] * way; i, j = (u[ok] / 4).astype(int), (v[ok] / 4).astype(int); top = np.full((pic.shape[0] // 4 + 2, pic.shape[1] // 4 + 2), -9.); np.maximum.at(top, (j, i), far[ok]); top = cv2.dilate(top, np.ones((3, 3)))
        ok[ok] = far[ok] > top[j, i] - .0012
        out = np.maximum(out, np.where(ok, cv2.remap(cv2.GaussianBlur(pic, (0, 0), 1.2), u.astype('f4'), v.astype('f4'), cv2.INTER_LINEAR), 0))
    return out


def save(name, a, quality, alpha=100):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype('u1')); f = f'{OUT}/{name}.webp'
    im.save(f, quality=quality, method=6, alpha_quality=alpha, exact=True, **({'use_sharp_yuv': True} if a.shape[2] == 3 else {}))
    print('  ', name, im.size, os.path.getsize(f) // 1024, 'KB')


def make(name):
    g = plan.GUNS[name]; w, h = g['atlas']; d = np.load(f'{WORK}/{name}.npz'); kind, piece = d['kind'], d['piece']
    p = d['p'] / d['size'] + d['origin']; uv = np.stack([d['u'][..., 0] * w, (1 - d['u'][..., 1]) * h], 2)
    base, arm, nor = np.zeros((h, w, 3), 'f4'), np.zeros((h, w, 3), 'f4'), np.full((h, w, 3), .5, 'f4')
    for (src, mat, x, y, a, b), rects in zip(g['slots'], g['scrub']):
        pics = [q.copy() for q in pictures(src, mat)]; scrub(*pics, plan.RMR_SCRUB if rects == 'rmr' else rects)
        for sheet, q in zip((base, arm, nor), pics):
            sheet[y:y + b, x:x + a] = np.clip(cv2.resize(q, (a, b), interpolation=cv2.INTER_AREA if a < q.shape[1] else cv2.INTER_CUBIC), 0, 1)
    which, at = np.full((h, w), -1), np.zeros((h, w, 3), 'f4'); draw(uv, p, which, at, w, h)
    near = cv2.distanceTransformWithLabels((which < 0).astype('u1'), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)[1]; own = np.zeros(near.max() + 1, int); own[near[which >= 0]] = np.flatnonzero(which.reshape(-1) >= 0); own = own[near]
    which, at = which.reshape(-1)[own], at.reshape(-1, 3)[own]
    face = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]); face /= np.linalg.norm(face, axis=1, keepdims=True) + 1e-15; facing = face[which]
    light = to_light(base); grey = light @ np.array([.3, .59, .11], 'f4'); k = kind[which]
    tan = (base[..., 0] - base[..., 2] > .09)
    paint = np.where(k == PAINT, 1., np.where(k == PAINT_METAL, step(.35, .6, arm[..., 2]), np.where(k == PAINT_TAN, blur(cv2.morphologyEx(tan.astype('u1'), cv2.MORPH_CLOSE, np.ones((5, 5))).astype('f4'), .8), 0))).astype('f4')
    # Under paint only what sets a spot apart from its surroundings counts: scratches, dirt, soft shade.
    soft = blur(grey * paint, 24) / (blur(paint, 24) + 1e-4); ratio, soft_all = np.clip(grey / (soft + 1e-4), .35, 2.2), blur(grey, 24)
    out = light * (1 - paint[..., None]) + (ratio * MIDDLE * paint)[..., None]
    rough, metal, shade = arm[..., 1], arm[..., 2], arm[..., 0]
    for y0, y1, z in g.get('unshade', []):
        shade[(facing[..., 2] > .9) & (at[..., 2] > z) & (at[..., 1] > y0) & (at[..., 1] < y1)] = 1
    glass = k == GLASS; out[glass] = (.012, .014, .018); rough[glass] = .06; metal[glass] = .9; paint[glass] = 0
    plastic = k == BLACK; rough[plastic] = np.maximum(rough[plastic], .34); out[plastic] = (.021, .0215, .023) * (np.clip(grey[plastic] / (soft_all[plastic] + 1e-4), .5, 1.8) * (1 - metal[plastic]) + grey[plastic] * 18 * metal[plastic])[:, None]
    # The heads of red shells are brass too, and bullets are copper.
    own_piece = piece[which]; brass = (k == BRASS) | (np.isin(own_piece, g.get('shells', [])) & (base[..., 0] < base[..., 1] * 2)); copper = np.isin(own_piece, g.get('copper', []))
    out[brass] = np.where(copper[brass][:, None], (.50, .20, .085), (.54, .325, .115)) * np.clip(ratio[brass], .7, 1.2)[..., None]; metal[brass] = 1; rough[brass] = .26 + .12 * (1 - np.clip(ratio[brass], .5, 1)); paint[brass] = 0
    # Outward edges, from the shape and from the bumps, broken up so no two wear alike.
    n = nor[..., :2] * 2 - 1; bump = np.maximum(*[cv2.Sobel(blur(n[..., 0], s), cv2.CV_32F, 1, 0) - cv2.Sobel(blur(n[..., 1], s), cv2.CV_32F, 0, 1) for s in (1.2, 2.4)])
    line = blur(edges(uv, p, w, h), 1.); lumps, big = noise(at, .012, 3), noise(at, .07, 8)
    wear = np.clip(line * 1.15 + step(.25, 1.6, bump) * .8, 0, 1) * step(.25, .75, lumps * .6 + big * .4) + step(.66, .8, lumps) * step(.5, .7, big) * .25
    wear[glass | brass] = 0
    text = marks(g['text'], at, facing); cut = blur(text, .7)
    nor[..., 0] += cv2.Sobel(cut, cv2.CV_32F, 1, 0) * .16; nor[..., 1] -= cv2.Sobel(cut, cv2.CV_32F, 0, 1) * .16
    ink = text * (.55 + .45 * step(.3, .5, noise(at, .0025, 5))) * .9; out = out * (1 - ink[..., None]) + np.array([.52, .52, .49]) * ink[..., None]; paint = paint * (1 - ink); metal *= 1 - ink; rough[:] = rough * (1 - ink) + .55 * ink; wear *= 1 - ink
    v = nor * 2 - 1; v[..., 2] = np.sqrt(np.clip(1 - (v[..., :2] ** 2).sum(2), .01, 1)); nor = v * .5 + .5
    sheets = np.dstack([to_srgb(out), paint]), nor, np.dstack([shade, rough, metal, wear]); print(name)
    # No gun takes more of the graphics card than another. The pistol is small in the hand, so it gets less.
    slim = min(1, (g.get('most', 4.2e6) / (w * h)) ** .5); w, h = (int(round(q * slim / 16)) * 16 for q in (w, h))
    if slim < 1:
        sheets = [cv2.resize(q.astype('f4'), (w, h), interpolation=cv2.INTER_AREA) for q in sheets]
    save(f'{name}_base', sheets[0], 86, 80); save(f'{name}_nor', sheets[1], 90); half = lambda a, x, y: cv2.resize(a.astype('f4'), (x, y), interpolation=cv2.INTER_AREA)
    save(f'{name}_arm', half(sheets[2], w // 2, h // 2), 84, 70)
    if name not in plan.SINGLE:
        for q, a, n_ in zip((80, 86, 80), sheets, ('base', 'nor', 'arm')):
            save(f'{name}_far_{n_}', half(a, w // 4, h // 4), q, 70)


if __name__ == '__main__':
    for gun in sys.argv[3:] or plan.GUNS:
        make(gun)
