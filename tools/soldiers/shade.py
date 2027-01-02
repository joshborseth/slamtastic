"""The sums of tools/soldiers/shade.ts, which see. Called by it: <folder with the corners> <folder of the soldiers>

Writes two things into the corners: how open each one is (byte 31), and what kind of piece it belongs to (upper half of byte 28). Into the dyed parts of the colour pictures, which were plain grey, it puts three: the shade in green, and how much more red and blue there is than that says how rubbed and how dusty a spot is.
"""
import glob
import json
import sys
import time
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import trimesh
from PIL import Image
from scipy.ndimage import gaussian_filter as G
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from trimesh.ray.ray_pyembree import RayMeshIntersector

CORNERS, OUT = sys.argv[1:3]
RAYS, REACH, BADGE = 128, .3, 255
# What a piece of kit is, as `PIECE` in client/gfx/soldier/paint.ts reads it. Only what is dyed like the vest asks for it.
CARRIER, POUCH, SHOULDER, BACK, SHELL, PACK = range(6)
# The sheet of operators.py. Its pack is painted like a vest and not like the other packs, which are darker.
OWN = 11
# The sheet of bodies.py: whoever wears it says what each piece is.
SAID = 12
parts = {}
for name, more in json.load(open(f'{CORNERS}/parts.json')).items():
    raw = np.fromfile(f'{CORNERS}/{name}.corners', np.uint8).reshape(-1, 32)
    nor = raw[:, 8:11].copy().view('i1').astype(float)
    parts[name] = dict(raw=raw, co=raw[:, :6].copy().view('<i2') / 16000, nor=nor / (np.linalg.norm(nor, axis=1, keepdims=True) + 1e-9), tri=np.fromfile(f'{CORNERS}/{name}.near', '<u4').reshape(-1, 3).astype(int), **more)


def kind(name):
    return next((k for k in ('face', 'head', 'mask', 'pack') if name.startswith(k)), 'body')


USUAL = {k: next((n for n in sorted(parts) if kind(n) == k), None) for k in ('body', 'face')}


def round_it(name):
    """What stands round a part whoever wears it: everybody has a body and a face."""
    k, out = kind(name), [(name, 0)]
    if k != 'body' and USUAL['body']:
        b = parts[USUAL['body']]
        # What is on the back is moved out to where the back ends, see wardrobe.ts.
        out.append((USUAL['body'], .176 - b['back'] if k == 'pack' and b.get('back') else 0))
    # Somebody in one piece has a head already.
    if k != 'face' and USUAL['face'] and not (k == 'body' and parts[name]['co'][:, 1].max() > 1.72):
        out.append((USUAL['face'], 0))
    return out


def opened(name):
    """How much of the sky above each corner nothing stands in, near things counting most. Each ray starts somewhere on the triangles round the corner, so one that lies under a strap does not blacken all of a wide triangle."""
    p, rng = parts[name], np.random.default_rng(1)
    co, nor, tri, n = p['co'], p['nor'], p['tri'], len(p['co'])
    V, T, at = [], [], 0
    for other, dz in round_it(name):
        q = parts[other]
        V.append(q['co'] + [0, 0, dz])
        # Sewn-on badges lie on the cloth and hide nothing.
        T.append(q['tri'][q['raw'][q['tri'][:, 0], 28] != BADGE] + at)
        at += len(q['co'])
    world = RayMeshIntersector(trimesh.Trimesh(np.concatenate(V), np.concatenate(T), process=False))
    owner = tri.ravel()
    order = np.argsort(owner, kind='stable')
    many = np.bincount(owner, minlength=n)
    first = np.r_[0, np.cumsum(many)[:-1]]
    mid = co[tri].mean(1)
    light = np.zeros(n)
    for _ in range(RAYS):
        # Somewhere up to a third of the way in, and never more than 15 mm.
        t = np.where(many > 0, order[np.minimum(first + (rng.random(n) * np.maximum(many, 1)).astype(int), len(order) - 1)] // 3, 0)
        step = (mid[t] - co) * (many > 0)[:, None] * rng.random((n, 1)) * .5
        step *= np.minimum(1, .015 / (np.linalg.norm(step, axis=1, keepdims=True) + 1e-9))
        d = rng.normal(size=(n, 3))
        d = d / np.linalg.norm(d, axis=1, keepdims=True) + nor
        d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-9
        o = co + step + nor * .003
        loc, ray, _ = world.intersects_location(o, d, multiple_hits=False)
        far = np.full(n, 9.)
        far[ray] = np.linalg.norm(loc - o[ray], axis=1)
        light += np.clip(far / REACH, 0, 1) ** .6
    light /= RAYS
    # Both sides of a seam get the same.
    _, who = np.unique(np.c_[np.round(co * 2000), np.round(nor * 3)].astype(int), axis=0, return_inverse=True)
    who = who.ravel()
    light = (np.bincount(who, light) / np.bincount(who))[who]
    sewn = p['raw'][:, 28] == BADGE
    light[sewn] = np.maximum(light[sewn], .6)
    return np.clip(light, .05, 1)


def pieces(name):
    """Carrier, pouch, shoulder, back or helmet: told by where a piece lies and how large it is, since nothing else says so once it is packed."""
    p = parts[name]
    co, tri, n = p['co'], p['tri'], len(p['co'])
    out = np.zeros(n, int)
    k = kind(name)
    if k == 'mask':
        return out + POUCH
    if k == 'pack' and p['raw'][0, 28] & 15 != OWN:
        return out + PACK
    if k not in ('body', 'head', 'pack'):
        return out
    _, key = np.unique(np.round(co * 400).astype(int), axis=0, return_inverse=True)
    key = key.ravel()
    e = np.r_[key[tri[:, :2]], key[tri[:, 1:]]]
    lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (key.max() + 1,) * 2), directed=False)[1][key]
    lo, hi = np.full((lab.max() + 1, 3), 9.), np.full((lab.max() + 1, 3), -9.)
    np.minimum.at(lo, lab, co)
    np.maximum.at(hi, lab, co)
    size, mid = hi - lo, (hi + lo) / 2
    if k == 'head':
        # The bowl of a helmet is what spans the whole head; straps, rails and lamps hang on it.
        shell = (size[:, 0] > .17) & (size[:, 2] > .2) & (size[:, 1] > .09)
        what = np.where(shell, SHELL, POUCH) if p['cap_'] else np.zeros(len(size), int)
        return what[lab]
    if k == 'pack':
        return np.where(size[:, 0] > .2, CARRIER, POUCH)[lab]
    chest = (mid[:, 1] > 1.05) & (mid[:, 1] < 1.45) & (size[:, 0] > .22) & (size[:, 1] > .24)
    # Straps and their padding, or a yoke from one shoulder to the other.
    pad = (mid[:, 1] > 1.42) & ((np.abs(mid[:, 0]) > .07) & (size[:, 0] < .12) | (size[:, 0] > .3)) & (size[:, 2] > .2) & (size[:, 1] < .25)
    collar = (mid[:, 1] > 1.52) & (np.abs(mid[:, 0]) < .07) & (size[:, 0] > .1)
    what = np.where(chest | collar, CARRIER, np.where(pad, SHOULDER, POUCH))[lab]
    # Some vests go round the body in one piece.
    return np.where(chest[lab] & (np.where(size[lab, 2] > .25, co[:, 2], mid[lab, 2]) > .04), BACK, what)


def rubbed(name):
    """Takes the shade out of a picture and puts three in: see above. What was done before is left alone."""
    path = f'{OUT}/{name}_c.webp'
    im = Image.open(path)
    if im.info.get('xmp') == b'worn':
        return f'{name}: done before'
    c = np.asarray(im.convert('RGB'), np.float32) / 255
    m = np.asarray(Image.open(f'{OUT}/{name}_m.webp').convert('L'), np.float32) / 255
    s = np.asarray(Image.open(f'{OUT}/{name}_n.webp').convert('L'), np.float32) / 255
    h, w = m.shape[0] // 2, c.shape[0]
    big = lambda a: np.repeat(np.repeat(a, w // h, 0), w // h, 1)
    dyed = big(np.clip(m[:h, :h] + m[:h, h:] + m[h:, :h], 0, 1))
    if (dyed > .5).mean() < .005:
        return f'{name}: nothing dyed'
    nx, ny = s[:, :w] * 2 - 1, s[:, w:] * 2 - 1
    nz = np.sqrt(np.clip(1 - nx * nx - ny * ny, .08, 1))
    # The surface the slopes were made from. Jumps between patches that lie side by side in the picture only would look like edges.
    gx, gy = np.clip(-nx / nz, -1.6, 1.6), np.clip(ny / nz, -1.6, 1.6)
    fx, fy = np.fft.fftfreq(w)[None] * 2 * np.pi, np.fft.fftfreq(w)[:, None] * 2 * np.pi
    F = (-1j * fx * np.fft.fft2(gx) - 1j * fy * np.fft.fft2(gy)) / np.maximum(fx * fx + fy * fy, 1e-9)
    F[0, 0] = 0
    high = np.fft.ifft2(F).real.astype(np.float32)
    ridge = np.clip(high - G(high, 2.5), 0, None) * .9 + np.clip(high - G(high, 7), 0, None) * .28
    hollow = np.clip(G(high, 5) - G(high, .7), 0, None) * .5 + np.clip(G(high, 14) - G(high, 2), 0, None) * .16
    rng = np.random.default_rng(3)
    dice = lambda k: (lambda a: a / a.std())(G(rng.normal(size=(w, w)).astype(np.float32), k, mode='wrap'))
    # Nothing is rubbed evenly all along an edge.
    worn = np.clip(G(ridge, .6) * (1 + .55 * dice(5) + .35 * dice(1.3)) - .1, 0, 1)
    shade = c @ np.array([.3, .59, .11], np.float32)
    dust = np.clip(G(hollow, 1.5) * (1 + .4 * dice(7)) - .05, 0, 1)
    new = np.stack([shade + worn * (1 - shade) * .75, shade, shade + dust * (1 - shade) * .75], -1)
    new = np.where(dyed[..., None] > .5, new, c)
    Image.fromarray((np.clip(new, 0, 1) * 255 + .5).astype(np.uint8)).save(path, quality=88, method=6, xmp=b'worn')
    k = dyed > .9
    return f'{name}: rubbed {worn[k].mean():.3f}, dusty {dust[k].mean():.3f}'


if __name__ == '__main__':
    since = time.time()
    for name, p in parts.items():
        # A field cap or a beanie is no helmet, but their bands are not straps either.
        p['cap_'] = kind(name) == 'head' and len(p['tri']) > 2000
    with ThreadPoolExecutor(4) as pool:
        for name, light in zip(parts, pool.map(opened, parts)):
            p = parts[name]
            raw, badge = p['raw'], p['raw'][:, 28] == BADGE
            what = pieces(name)
            raw[:, 31] = np.round(light * 255)
            badge |= raw[:, 28] & 15 == SAID
            raw[~badge, 28] = (raw[~badge, 28] & 15) | (what[~badge] << 4)
            raw.tofile(f'{CORNERS}/{name}.corners')
            print(f'{name}: light', *np.quantile(light, [.05, .25, .5, .9]).round(2), ' pieces', *np.bincount(what, minlength=6), flush=True)
        for said in pool.map(rubbed, sorted(f.split('/')[-1][:-7] for f in glob.glob(f'{OUT}/*_m.webp'))):
            print(said, flush=True)
    print(f'{time.time() - since:.0f} seconds')
