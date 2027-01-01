"""What the steps share: the skeleton, how much larger than life it is, and small helpers for meshes and pictures."""
import glob
import os
import sys

import numpy as np

ASSETS, RAW = sys.argv[1:3] if '--' not in sys.argv else sys.argv[sys.argv.index('--') + 1:][:2]
FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky']
# name, the scan's own name, parent
BONES = [('hips', 'Pelvis', None), ('waist', 'Spine', 'hips'), ('ribs', 'Spine1', 'waist'), ('chest', 'Spine2', 'ribs'), ('neck', 'Neck', 'chest'), ('head', 'Head', 'neck'),
         ('eyeR', 'REye', 'head'), ('eyeL', 'LEye', 'head'), ('lidR', 'REyeBlinkTop', 'head'), ('lidL', 'LEyeBlinkTop', 'head'), ('jaw', 'MJaw', 'head')]
for s in 'RL':
    BONES += [(f'clav{s}', f'{s} Clavicle', 'chest'), (f'arm{s}', f'{s} UpperArm', f'clav{s}'), (f'fore{s}', f'{s} Forearm', f'arm{s}'), (f'hand{s}', f'{s} Hand', f'fore{s}')]
    for i, f in enumerate(FINGERS):
        BONES += [(f'{f}{s}{k + 1}', f'{s} Finger{i}{k or ""}', f'{f}{s}{k}' if k else f'hand{s}') for k in range(3)]
for s in 'RL':
    BONES += [(f'leg{s}', f'{s} Thigh', 'hips'), (f'shin{s}', f'{s} Calf', f'leg{s}'), (f'foot{s}', f'{s} Foot', f'shin{s}'), (f'toe{s}', f'{s} Toe0', f'foot{s}')]
# Not in the scans: the hollow under each arm. It goes half the way with the arm, and up into the shoulder: `armpits` in client/gfx/soldier/rig.ts.
BONES += [(f'pit{s}', f'{s} Pit', 'chest') for s in 'RL']
NAMES = [b[0] for b in BONES]
B = {n: i for i, n in enumerate(NAMES)}
PARENT = [-1 if b[2] is None else B[b[2]] for b in BONES]
# Bones of the face we do not move go along with these.
FACE = {'MBottomLip': 'jaw', 'MTongue': 'jaw', 'LMouthBottom': 'jaw', 'RMouthBottom': 'jaw'}


def game(p):
    """The scans look along -y with z up. We look along -z with y up, right hand at +x."""
    p = np.asarray(p, float)
    return np.stack([-p[..., 0], p[..., 2], p[..., 1]], -1)


def person(who):
    d = dict(np.load(f'{RAW}/{who}.npz'))
    names = [str(b).replace('Bip01 ', '') for b in d['bones']]
    to = [B[NAMES[[b[1] for b in BONES].index(n)]] if n in [b[1] for b in BONES] else B[FACE.get(n, 'head')] for n in names]
    W = np.zeros((len(d['co']), len(BONES)), np.float32)
    for i, t in enumerate(to):
        W[:, t] += d['W'][:, i]
    d['W'] = W / np.maximum(W.sum(1, keepdims=True), 1e-6)
    d['co'], d['nor'], heads = game(d['co']), game(d['nor']), game(d['heads'])
    if 'blink' in d:
        d['blink'] = game(d['blink'])
    d['rest'] = np.array([heads[names.index(b[1])] if b[1] in names else heads[names.index('Head')] for b in BONES])
    d['who'], d['dir'] = who, glob.glob(f'{ASSETS}/rocketbox/src/Avatars/*/{who}/Textures')[0]
    return d


# A little larger than life, about each joint: hands and boots, or they would look lost at the ends of wide sleeves and trousers. Arms, shins and neck say where the next joint is, and the poses, the feet and the hit boxes count on those: leave them alone.
HEAD, HAND, BOOT = 1.015, 1.045, 1.04
SCALE = {n: HEAD for n in ('head', 'eyeR', 'eyeL', 'lidR', 'lidL', 'jaw')} | {'neck': 1.04}
for s in 'RL':
    SCALE |= {f'arm{s}': (1.05, 1.02, 1.05), f'fore{s}': (1.05, 1.02, 1.06), f'hand{s}': HAND, f'foot{s}': BOOT, f'toe{s}': BOOT, f'shin{s}': (1.04, 1, 1.04)}
    SCALE |= {f'{f}{s}{k}': HAND for f in FINGERS for k in (1, 2, 3)}
SCALES = np.array([np.broadcast_to(SCALE.get(n, 1.0), 3) for n in NAMES], float)
WIDER = 0.013


def grown(rest):
    """Where the joints are once everything has grown."""
    out = rest.copy()
    for i, p in enumerate(PARENT):
        if p < 0:
            continue
        out[i] = out[p] + (rest[i] - rest[p]) * SCALES[p]
        if NAMES[i][:3] == 'arm':
            out[i, 0] += np.sign(rest[i, 0]) * WIDER
    return out


FACES_BY_EYE = {'head', 'eyeR', 'eyeL', 'lidR', 'lidL', 'jaw'}
MALE = person('Military_Male_04')['rest']
REST = grown(MALE)
for s, k in (('R', 1), ('L', -1)):
    REST[B[f'pit{s}']] = REST[B[f'arm{s}']] + [-.065 * k, -.055, 0]


def fit(co, W, rest):
    """Moves a part from the skeleton it was made for onto ours."""
    out = np.zeros_like(co)
    # Heads go by the eyes, so that everybody looks out of the same helmet.
    eyes, ours = (rest[B['eyeR']] + rest[B['eyeL']]) / 2, (REST[B['eyeR']] + REST[B['eyeL']]) / 2
    for i, name in enumerate(NAMES):
        w = W[:, i]
        k = w > 0
        if k.any():
            a, b = (eyes, ours) if name in FACES_BY_EYE else (rest[i], REST[i])
            out[k] += w[k, None] * ((co[k] - a) * SCALES[i] + b)
    return out


def rigid(co, bone):
    W = np.zeros((len(co), len(BONES)), np.float32)
    W[:, B[bone]] = 1
    return W


def lin(c):
    return np.where(c <= .04045, c / 12.92, ((np.maximum(c, 0) + .055) / 1.055) ** 2.4).astype(np.float32)


def srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055).astype(np.float32)


def islands(key):
    """Groups triangles that share corners. `key` gives each corner a number."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    n, e = key.max() + 1, np.r_[key[:, :2], key[:, 1:]]
    lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)), directed=False)[1][key[:, 0]]
    return np.unique(lab, return_inverse=True)[1]


def picture(path, size=None, crop=None):
    from PIL import Image
    im = Image.open(path).convert('RGB')
    if crop:
        im = im.crop(crop)
    if size:
        im = im.resize(size, Image.LANCZOS)
    return np.asarray(im).astype(np.float32) / 255


def height(n):
    """The surface that a map of normals was made from, in texels."""
    nz = np.clip(n[..., 2], .25, 1)
    gx, gy = -n[..., 0] / nz, n[..., 1] / nz
    h, w = gx.shape
    fx, fy = np.fft.fftfreq(w)[None] * 2 * np.pi, np.fft.fftfreq(h)[:, None] * 2 * np.pi
    F = (-1j * fx * np.fft.fft2(gx) - 1j * fy * np.fft.fft2(gy)) / np.maximum(fx * fx + fy * fy, 1e-9)
    F[0, 0] = 0
    return np.fft.ifft2(F).real.astype(np.float32)


def creases(n, deep=1.0):
    """Light in the open, dark in the folds: 1 is flat ground."""
    from scipy.ndimage import gaussian_filter as G
    h, s = height(n), 0
    for sig, k in ((1.2, .55), (2.5, .2), (6, .1), (16, .05), (40, .02)):
        s = s + np.clip((G(h, sig * .35) - G(h, sig)) * k * deep, -.5, .28)
    return np.exp(np.clip(s, -1.3, .45))


MADE = f'{RAW}/../made'
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/soldiers')
os.makedirs(MADE, exist_ok=True)
os.makedirs(OUT, exist_ok=True)
SKIN, METAL, TEAM, LAMP, EYE, KNIT = 1, 2, 4, 8, 16, 32


def tangle(d, end):
    """The triangles of one material as their own mesh, their islands numbered from the largest down, and corners in pixels of its picture, 2000 across."""
    m = next(i for i, n in enumerate(d['mats']) if str(n).endswith('_' + end))
    k = d['tm'] == m
    tv, tl = d['tv'][k], d['tl'][k]
    key = np.unique(np.c_[tv.reshape(-1), np.round(d['uv'][tl.reshape(-1)] * 8192).astype(int)], axis=0, return_inverse=True)[1].reshape(-1, 3)
    lab = islands(key)
    ids, count = np.unique(lab, return_counts=True)
    rank = np.empty(len(ids), int)
    rank[ids[np.argsort(-count)]] = np.arange(len(ids))
    return tv, tl, rank[lab]


def part(d, tv, tl, isle, place, layer, kind=0, metres=True):
    """Welds corners that are alike. Whatever has a skeleton of its own is moved onto ours. `place` puts the uv, 0..1 from the top left, on the big sheet."""
    v, l = tv.reshape(-1), tl.reshape(-1)
    uv = d['uv'][l] * [1, -1] + [0, 1]
    co, W = fit(d['co'], d['W'], d['rest']) if 'rest' in d else d['co'], d['W']
    nor = d['nor'][l]
    # Patterns are laid on in metres, each island at its own scale and from its own corner, as a tailor would cut them.
    A, a = co[tv], uv.reshape(-1, 3, 2)
    big = np.linalg.norm(np.cross(A[:, 1] - A[:, 0], A[:, 2] - A[:, 0]), axis=1)
    e, f = a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]
    flat = np.abs(e[:, 0] * f[:, 1] - e[:, 1] * f[:, 0])
    n = isle.max() + 1
    size = np.sqrt(np.bincount(isle, big, n) / np.maximum(np.bincount(isle, flat, n), 1e-9))
    rng = np.random.default_rng(7)
    shift = rng.uniform(-1, 1, (n, 2))
    who = np.repeat(isle, 3)
    cuv = (uv - .5) * np.clip(size, .05, 3)[who, None] + shift[who]
    row = np.c_[v, np.round(uv * 16384), np.round(nor * 40), who].astype(int)
    _, first, inv = np.unique(row, axis=0, return_index=True, return_inverse=True)
    kinds = np.broadcast_to(kind, len(tv)) if np.ndim(kind) else np.full(len(tv), kind)
    return dict(co=co[v[first]], nor=nor[first], uv=place(uv[first]), cuv=cuv[first], W=W[v[first]], tri=inv.reshape(-1, 3), layer=np.full(len(first), layer), kind=np.repeat(kinds, 3)[first], isle=who[first])


def join(*parts):
    at, out = 0, {k: [] for k in parts[0]}
    for p in parts:
        for k in out:
            out[k].append(p[k] + at if k == 'tri' else p[k])
        at += len(p['co'])
    return {k: np.concatenate(v) for k, v in out.items()}


def keep(p, yes):
    """Leaves out triangles, and the corners nobody uses any more."""
    tri = p['tri'][yes]
    used = np.unique(tri)
    to = np.full(len(p['co']), -1)
    to[used] = np.arange(len(used))
    return {k: to[tri] if k == 'tri' else v[used] for k, v in p.items()}


def save(name, p, **more):
    np.savez_compressed(f'{MADE}/{name}.npz', **p, **more)
    print(f'{name}: {len(p["tri"])} triangles, {len(p["co"])} corners')


def quad(q):
    """Where a quarter of the sheet is: 0 top left, 1 top right, 2 below left, 3 below right."""
    return lambda uv: (uv + [q % 2, q // 2]) / 2


def drawn(shape, polys, value=1):
    """Fills polygons given in pixels."""
    from PIL import Image, ImageDraw
    im = Image.new('L', shape[::-1])
    dr = ImageDraw.Draw(im)
    for p in polys:
        dr.polygon([tuple(x) for x in p], fill=value, outline=value)
    return np.asarray(im)


def spread(ids):
    """Lets every filled pixel's number run out over the empty ones around it, so nothing bleeds in at the seams."""
    from scipy.ndimage import distance_transform_edt
    i = distance_transform_edt(ids == 0, return_distances=False, return_indices=True)
    return ids[tuple(i)]


def write(name, colour, normal, rough, mask):
    """One tile of 1024 pixels: colours; the two slopes side by side; cloth, vest, gear and roughness as four quarters."""
    from PIL import Image
    n = 1024
    b = lambda a: (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)
    half = lambda a: a.reshape(n // 2, 2, n // 2, 2).mean((1, 3))
    assert colour.shape == (n, n, 3), colour.shape
    Image.fromarray(b(colour)).save(f'{OUT}/{name}_c.webp', quality=84, method=6)
    Image.fromarray(b(np.concatenate([normal[..., 0], normal[..., 1]], 1)), 'L').save(f'{OUT}/{name}_n.webp', quality=80, method=6)
    m = [half(mask[..., k]) for k in range(3)] + [half(rough)]
    Image.fromarray(b(np.concatenate([np.concatenate(m[:2], 1), np.concatenate(m[2:], 1)], 0)), 'L').save(f'{OUT}/{name}_m.webp', quality=80, method=6)
