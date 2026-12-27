"""Step 2. The four outfits: takes the printed camouflage out of the uniforms, marks what is cloth, vest and gear, paints out every name and flag, and hangs carriers, belts and pouches on them.

uv run --with numpy,scipy,pillow python3 -I tools/soldiers/kits.py <assets folder> <scratch folder> [which]
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from scipy.ndimage import gaussian_filter as G
from common import *
from worn import measure, settle

CLOTH, VEST, GEAR = 1, 2, 3
R = lambda a, b: set(range(a, b + 1))
box = lambda x0, y0, x1, y1: [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
# Whose clothes there are, and on which sheet. Islands by number, polygons in pixels of a sheet 1932 across. `out` is painted over. Badges are centre, width, height and turn in degrees.
SCANS = {
    0: dict(who='Military_Male_03', drop={10, 11, 16, 27, 33, 55, 56, 58, 40, 44}, skin={12, 13}, camo={3, 4, 5, 6, 7, 15, 17, 18, 41, 52}, printed={14, 22, 36, 38, 21, 19, 20, 29, 30},
         gear={0, 1, 8, 9, 25, 26, 37, 39, 53, 54, 14, 57, 28, 36, 22, 21, 38}, vest={2, 19, 20, 23, 24, 29, 30, 45, 59, 60, 31, 32, 34, 35, 42, 43, 46, 47, 48, 49, 50, 51},
         also=[(GEAR, [(330, 425), (420, 408), (505, 425), (528, 440), (528, 540), (480, 610), (430, 632), (345, 600), (325, 520)]), (GEAR, [(1410, 415), (1500, 405), (1600, 420), (1610, 470), (1605, 560), (1560, 625), (1500, 635), (1430, 600), (1405, 540)]),
               (GEAR, [(15, 428), (275, 420), (330, 415), (330, 450), (275, 463), (15, 465)]), (GEAR, [(15, 498), (265, 500), (335, 515), (335, 545), (260, 538), (15, 540)]),
               (GEAR, [(1600, 425), (1915, 430), (1915, 468), (1600, 465)]), (GEAR, [(1600, 520), (1700, 490), (1915, 500), (1915, 540), (1700, 535), (1600, 550)])],
         out=[[(312, 940), (436, 996), (375, 1158), (238, 1108)], [(1498, 998), (1622, 940), (1700, 1112), (1556, 1172)], box(935, 676, 1042, 736), box(1070, 1790, 1140, 1868)],
         patch=(335, 1052, 128, 128, 22), side=(1600, 1052, 128, 128, -22)),
    1: dict(who='Military_Male_06', skin=set(), camo={0, 2, 3, 4, 5, 6, 14, 15, 16}, gear=R(7, 13), also=[],
         out=[[(290, 1014), (400, 1036), (380, 1222), (250, 1196)], [(1535, 1044), (1648, 1020), (1686, 1196), (1552, 1222)], box(768, 1050, 895, 1096), box(1036, 1046, 1176, 1098), box(936, 1132, 1008, 1200)],
         patch=(322, 1128, 118, 118, 11), side=(1605, 1128, 118, 118, -11)),
    3: dict(who='Police_Male_02', skin={21, 22, 38, 42, 43, 44, 45, 46, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 75, 76}, camo=set(), cloth={3, 4, 5, 8, 9, 50, 39}, gear={1, 2, 6, 7, 24, 25, 27, 29, 12, 37},
         also=[(CLOTH, [(838, 180), (1102, 180), (1050, 440), (1010, 492), (905, 492), (880, 440)])],
         out=[box(842, 498, 1086, 602), box(762, 820, 930, 906)], patch=(278, 1082, 128, 128, 0), side=(1650, 1082, 128, 128, 0)),
}
SHIRT, LEGS, BOOTS = {2, 6, 11, 14}, {4, 5}, R(7, 10) | {12, 13}
GLOVES, FINGERLESS, BLACK = {0, 1, 53, 54}, {1, 2} | SCANS[3]['skin'], {6, 7, 24, 25, 27, 29}
# The four outfits: pieces of clothes by sheet, whose arms carry the badges, and what is worn over it all. A pouch is its name, where its middle goes - how far to the right and how high -, which way it looks (0 ahead, 90 to the right), and its size.
ARMS = [('mags', -.1, 1.17, 0, 1), ('mags', 0, 1.17, 0, 1), ('mags', .1, 1.17, 0, 1)]
OPEN = [('mag', -.098, 1.185, 0, 1), ('mag', 0, 1.185, 0, 1), ('mag', .098, 1.185, 0, 1)]
KITS = [
    dict(wear={0: {3, 4, 5, 6, 12, 13, 8, 9, 25, 26, 37, 39} | GLOVES, 1: SHIRT}, arms=0, over=['light', 'belt'], pouches=OPEN + [('util', -.2, .97, -75, .8), ('holster', .215, .92, 90, .9)]),
    dict(wear={1: SHIRT | LEGS | BOOTS | {0, 3, 15, 16}, 0: GLOVES}, arms=1, over=['carrier', 'belt'], pouches=ARMS + [('med', -.2, .97, -80, .85), ('radio', -.19, 1.2, -62, .85), ('holster', .215, .92, 90, .9)]),
    dict(wear={1: SHIRT | LEGS | {0, 3, 15, 16}, 3: FINGERLESS | BLACK}, arms=1, over=['carrier', 'belt', 'knee'], pouches=[('mags', -.052, 1.17, 0, 1), ('mags', .052, 1.17, 0, 1), ('util', -.14, 1.17, -18, .8), ('radio', .15, 1.19, 20, .8), ('groin', 0, 1.0, 0, .9), ('side', -.2, 1.17, -90, .95), ('side', .2, 1.17, 90, .95), ('dump', -.17, .93, -140, .7)]),
    dict(wear={3: {3, 8, 9, 12} | FINGERLESS | BLACK, 1: SHIRT | {0, 3, 15, 16}}, arms=1, over=['light', 'belt', 'knee'], pouches=ARMS + [('dump', -.2, .9, -100, .75), ('med', .12, .97, 150, .8), ('holster', .215, .92, 90, .9)]),
]
K = 2048 / 1932


def around(a, hole):
    """Fills a hole with what lies around it."""
    w = 1 - hole.astype(np.float32)
    out = a.copy()
    for s in (60, 20, 7):
        num, den = G(a * w, s), G(w, s)
        out = np.where(den > .02, num / np.maximum(den, 1e-4), out)
    near = G(hole.astype(np.float32), 3)
    return a * (1 - np.clip(near * 2, 0, 1)) + out * np.clip(near * 2, 0, 1)


def textures(who, end):
    one = lambda k: picture(glob.glob(f'{person_dir(who)}/*_{end}_{k}*.tga')[0])
    return one('color'), one('normal'), one('specular')


def person_dir(who):
    return glob.glob(f'{ASSETS}/rocketbox/src/Avatars/*/{who}/Textures')[0]


def sheet(col, nor, spec, region, camo, used, hole):
    """Makes the pictures the shader wants. Cloth becomes light and shade only, where half grey changes nothing."""
    n = nor * 2 - 1
    n[..., :2] *= (1 - np.clip(G(hole.astype(np.float32), 2) * 1.6, 0, 1))[..., None]
    lum = lin(col) @ np.array([.3, .55, .15], np.float32)
    lum = around(lum, hole)
    deep = creases(n)
    # Each region's own mean brightness, near and far, so that a pocket stays a pocket and a stain a stain.
    shade = np.ones_like(lum)
    for r in (CLOTH, VEST, GEAR):
        k = region == r
        if not k.any():
            continue
        w = k.astype(np.float32)
        wide = G(lum * w, 90) / np.maximum(G(w, 90), 1e-3)
        plain = np.clip(lum / np.maximum(wide, .004), .12, 2.6) ** .82 * np.clip(deep, .5, 1.3) ** .5
        soft = G(lum * w, 22) / np.maximum(G(w, 22), 1e-3)
        print_ = deep ** 1.15 * np.clip(soft / np.maximum(wide, .004), .7, 1.25)
        s = np.where(camo, print_, plain)
        shade = np.where(k, s / max(float(np.median(s[k & used])), .05), shade)
    own = np.stack([around(col[..., c], hole) for c in range(3)], -1) if hole.any() else col
    out = np.where((region > 0)[..., None], srgb(np.clip(shade, 0, 2)[..., None] * .5), own)
    shine = spec.mean(-1)
    rough = np.where(region == CLOTH, .86 - shine * .15, np.where(region == VEST, .8 - shine * .3, np.where(region == GEAR, .72 - shine * .35, .62 - shine * .3)))
    mask = np.stack([region == r for r in (CLOTH, VEST, GEAR)], -1).astype(np.float32)
    return out, n * .5 + .5, rough, mask


def badge(p, spot, cell):
    """Cuts a small rectangle out of the cloth, a little above it, to carry a picture. `cell` is where that picture is: x, y, width, height."""
    cx, cy, w, h, deg = spot
    a = np.radians(deg)
    X, Y = np.array([np.cos(a), np.sin(a)]), np.array([-np.sin(a), np.cos(a)])
    st = np.stack([((p['uv'] * 1932 - [cx, cy]) @ X) / w + .5, ((p['uv'] * 1932 - [cx, cy]) @ Y) / h + .5], -1)
    names = ['co', 'nor', 'W', 'cuv']
    rows, tris = [], []
    for t in p['tri']:
        if (st[t].max(0) < 0).any() or (st[t].min(0) > 1).any():
            continue
        poly = [np.r_[st[i], p['co'][i], p['nor'][i], p['W'][i], p['cuv'][i]] for i in t]
        for axis, lim, sign in ((0, 0, 1), (0, 1, -1), (1, 0, 1), (1, 1, -1)):
            new = []
            for i, q in enumerate(poly):
                r = poly[i - 1]
                dq, dr = (q[axis] - lim) * sign, (r[axis] - lim) * sign
                if (dq >= 0) != (dr >= 0):
                    new.append(r + (q - r) * dr / (dr - dq))
                if dq >= 0:
                    new.append(q)
            poly = new
        if len(poly) >= 3:
            at = len(rows)
            rows += poly
            tris += [(at, at + i, at + i + 1) for i in range(1, len(poly) - 1)]
    a = np.array(rows)
    nor = a[:, 5:8] / np.linalg.norm(a[:, 5:8], axis=1, keepdims=True)
    x, y, cw, ch = cell
    n = len(a)
    return dict(co=a[:, 2:5] + nor * .0022, nor=nor, uv=np.c_[x + a[:, 0] * cw, y + a[:, 1] * ch], cuv=a[:, -2:], W=a[:, 8:8 + len(BONES)], tri=np.array(tris), layer=np.full(n, 255), kind=np.zeros(n, int), isle=np.full(n, 900))


def tape(p, y, ahead, cell, w=.112, h=.032):
    """A strip with a name on it, laid on whatever is furthest out there."""
    nx, ny = 7, 3
    sign = -1 if ahead else 1
    T = p['co'][p['tri']]
    a, b, c = T[:, 0, :2], T[:, 1, :2], T[:, 2, :2]
    det = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (c[:, 0] - a[:, 0]) * (b[:, 1] - a[:, 1])
    det = np.where(np.abs(det) < 1e-12, 1e-12, det)
    S, U = np.meshgrid(np.linspace(0, 1, nx), np.linspace(0, 1, ny))
    X, Y = (S - .5) * w * sign, y + (.5 - U) * h
    Z = np.zeros(X.size)
    for n, (x, q) in enumerate(zip(X.ravel(), Y.ravel())):
        u = ((x - a[:, 0]) * (c[:, 1] - a[:, 1]) - (c[:, 0] - a[:, 0]) * (q - a[:, 1])) / det
        v = ((b[:, 0] - a[:, 0]) * (q - a[:, 1]) - (x - a[:, 0]) * (b[:, 1] - a[:, 1])) / det
        k = (u >= 0) & (v >= 0) & (u + v <= 1)
        Z[n] = (T[k, 0, 2] * (1 - u[k] - v[k]) + T[k, 1, 2] * u[k] + T[k, 2, 2] * v[k]).max(initial=-9) if sign > 0 else (T[k, 0, 2] * (1 - u[k] - v[k]) + T[k, 1, 2] * u[k] + T[k, 2, 2] * v[k]).min(initial=9)
    # Stiff: flat from top to bottom, bent a little from side to side.
    Z = Z.reshape(ny, nx)
    Z = G(np.where(np.abs(Z) > 1, np.median(Z), Z), 1) + sign * .004
    co = np.stack([X, Y, Z], -1).reshape(-1, 3)
    q = np.arange(nx * ny).reshape(ny, nx)
    tri = np.concatenate([np.stack([q[:-1, :-1], q[1:, :-1], q[1:, 1:]], -1).reshape(-1, 3), np.stack([q[:-1, :-1], q[1:, 1:], q[:-1, 1:]], -1).reshape(-1, 3)])
    x, y0, cw, ch = cell
    n = len(co)
    return dict(co=co, nor=np.tile([0, 0, float(sign)], (n, 1)), uv=np.stack([x + S.ravel() * cw, y0 + U.ravel() * ch], -1), cuv=co[:, :2], W=torso(co), tri=tri, layer=np.full(n, 255), kind=np.zeros(n, int), isle=np.full(n, 900))


_shirt = None


def shirt():
    """The bare shirt: where the body is, and how it bends."""
    global _shirt
    if _shirt is None:
        d = person(SCANS[1]['who'])
        tv, tl, isle = tangle(d, 'body')
        k = np.isin(isle, [2, 14])
        _shirt = part(d, tv[k], tl[k], isle[k], lambda uv: uv, 1)
        measure(_shirt['co'], _shirt['tri'])
    return _shirt


def torso(co, soft=.05):
    """What hangs on the body bends with the shirt under it, but not with the arms."""
    p = shirt()
    W = p['W'].astype(float).copy()
    for s_ in 'RL':
        W[:, [B[f'{n}{s_}'] for n in ('arm', 'fore', 'hand', 'pit')]] = 0
        W[:, B[f'clav{s_}']] *= np.clip((p['co'][:, 1] - 1.38) / .06, 0, 1)
    d = ((co[:, None] - p['co'][None]) ** 2).sum(-1)
    k = np.exp(-(d - d.min(1, keepdims=True)) / (2 * soft ** 2))
    out = k @ W
    return (out / out.sum(1, keepdims=True)).astype(np.float32)


_worn = None


def worn(name):
    """A piece of the free kit, thinned out and unwrapped by armour.py, in our directions."""
    global _worn
    if _worn is None:
        _worn = dict(np.load(f'{RAW}/armour_worn.npz'))
    d = _worn
    k = d['piece'] == [str(n) for n in d['names']].index(name)
    shirt()
    co, nor = settle(name, d['co'][k].reshape(-1, 3), d['nor'][k].reshape(-1, 3))
    uv = d['uv'][k].reshape(-1, 2) * [1, -1] + [0, 1]
    T, t = d['co'][k], d['uv'][k]
    big = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1).sum()
    e, f = t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]
    size = np.sqrt(big / np.abs(e[:, 0] * f[:, 1] - e[:, 1] * f[:, 0]).sum())
    row = np.c_[np.round(co * 2e5), np.round(uv * 32768), np.round(nor * 40)].astype(int)
    _, first, inv = np.unique(row, axis=0, return_index=True, return_inverse=True)
    n = len(first)
    return dict(co=co[first], nor=nor[first], uv=uv[first], cuv=uv[first] * size, W=np.zeros((n, len(BONES)), np.float32), tri=inv.reshape(-1, 3), layer=np.full(n, 2), kind=np.zeros(n, int), isle=np.full(n, 800))


def dense(p, n=60000):
    """Points all over it."""
    rng = np.random.default_rng(4)
    T = p['co'][p['tri']]
    a = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1)
    return (T[rng.choice(len(T), n, p=a / a.sum())] * rng.dirichlet((1, 1, 1), n)[..., None]).sum(1)


def hung(name, x, y, yaw, size, on):
    """Hangs a pouch on what is worn already: as far out as that is behind it."""
    p = worn(name)
    a = np.radians(yaw)
    ahead, right = np.array([np.sin(a), 0, -np.cos(a)]), np.array([np.cos(a), 0, np.sin(a)])
    co, nor = p['co'] * size, p['nor']
    if name == 'side':
        # This one was made for the left side, looking there.
        co, nor = (np.stack([v[:, 2], v[:, 1], -v[:, 0]], -1) * [1, 1, -1] for v in (co, nor))
        p['tri'] = p['tri'][:, ::-1]
    # Flatter than life: they would be in the way of the rifle.
    co[:, 2] *= .8
    lo, hi = co.min(0), co.max(0)
    at = (x - ahead[0] * .18) / right[0] if abs(right[0]) > .5 else 0
    q = on - [0, y, 0]
    side, out = q @ right, q @ ahead
    k = (side > at + lo[0] * .7) & (side < at + hi[0] * .7) & (out > 0)
    # Nothing hangs below the shirt.
    low, high = max(lo[1] * .8, .885 - y), min(hi[1], .12) * .8
    far = [np.quantile(out[k & (np.abs(q[:, 1] - h) < .03)], .92) for h in (low, high)]
    # Leans as what is behind it does.
    lean = np.clip(np.arctan2(far[0] - far[1], high - low), -.1, .35)
    c, s_ = np.cos(lean), np.sin(lean)
    tip = np.array([[1, 0, 0], [0, c, s_], [0, -s_, c]])
    turn = tip @ np.stack([right, [0, 1, 0], -ahead])
    co = co @ turn + right * at + ahead * ((far[0] * high - far[1] * low) / (high - low) - .003) + [0, y, 0]
    p['co'], p['nor'] = co, nor @ turn
    mid = (co.min(0) + co.max(0)) / 2
    p['W'] = np.repeat(torso(mid[None]), len(co), 0)
    if name == 'holster':
        # Goes a third of the way with the leg.
        p['W'] = p['W'] * .7 + rigid(co, 'legR') * .3
    return p


def knees():
    """A pad on each knee, bent with it."""
    out = []
    for s_, k in (('R', 1), ('L', -1)):
        p = worn('knee')
        at = REST[B[f'shin{s_}']]
        co = p['co'] * [k * 1.12, 1, 1.12]
        p['co'] = co + [at[0], at[1] + .005, at[2] - .012]
        if k < 0:
            p['nor'], p['tri'] = p['nor'] * [-1, 1, 1], p['tri'][:, ::-1]
        t = np.clip((p['co'][:, 1] - at[1] + .05) / .1, 0, 1)[:, None]
        p['W'] = (rigid(co, f'leg{s_}') * t + rigid(co, f'shin{s_}') * (1 - t)).astype(np.float32)
        out.append(p)
    return join(*out)


def armour(name, files):
    """The pictures of what armour.py baked: cloth and webbing dyed like the vest, plastic and steel as they are."""
    nor, ao, emit = (np.load(f'{RAW}/armour_{name}_{k}.npy').astype(np.float32) for k in ('normal', 'ao', 'emit'))
    from scipy.ndimage import distance_transform_edt
    size = nor.shape[0]
    full = emit[..., 0] > .05
    i = tuple(distance_transform_edt(~full, return_distances=False, return_indices=True))
    nor, ao, stuff = nor[..., :3][i], np.clip(ao[..., 0][i], 0, 1), np.round(emit[..., 0] * 10).astype(int)[i] - 1
    n = nor * 2 - 1
    n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-6
    rng = np.random.default_rng(11)
    noise = lambda s: (lambda a: a / a.std())(G(rng.normal(size=(size, size)).astype(np.float32), s, mode='wrap'))
    grime = noise(24) * .6 + noise(7) * .4
    deep = np.clip(creases(n), .5, 1.35)
    shade = np.clip(ao, .12, 1) ** .9 * deep ** .8 * (1 + grime * .05)
    # cloth, web, pad, dark, plastic, print, steel, glass
    bright, dyed = np.array([1.0, .7, .5, 0, .9, 1.0, 0, 0]), np.array([VEST, VEST, VEST, 0, GEAR, CLOTH, 0, 0])
    own = np.array([(0, 0, 0)] * 3 + [(.03, .03, .031)] + [(0, 0, 0)] * 2 + [(.07, .07, .073), (.012, .014, .018)], np.float32)
    region = dyed[stuff]
    edge = np.clip(deep - 1.04, 0, .3)
    colour = np.where((region > 0)[..., None], np.clip(shade * bright[stuff], 0, 2)[..., None] * .5, own[stuff] * (shade * (1 + edge * 5))[..., None])
    rough = np.array([.86, .8, .92, .52, .6, .86, .42, .1])[stuff] + grime * .03 - edge * .25
    mask = np.stack([region == r for r in (CLOTH, VEST, GEAR)], -1).astype(np.float32)
    pictures = srgb(colour), n * .5 + .5, rough.astype(np.float32), mask
    for q, f in enumerate(files):
        y, x = q // 2 * 1024, q % 2 * 1024
        write(f, *(a[y:y + 1024, x:x + 1024] for a in pictures))


def halved(p, long):
    """Cuts edges in two where `long` says so. Both sides of a seam are asked the same, so nothing opens."""
    tri = p['tri']
    e = np.sort(tri[:, [[0, 1], [1, 2], [2, 0]]], axis=2)
    cut = long(e[..., 0], e[..., 1])
    pairs, at = np.unique(e[cut], axis=0, return_inverse=True)
    mid = np.full(cut.shape, -1)
    mid[cut] = len(p['co']) + at.ravel()
    a, b = pairs.T
    out = {k: np.concatenate([v, (v[a] + v[b]) / 2 if v.dtype.kind == 'f' else v[a]]) for k, v in p.items() if k != 'tri'}
    out['nor'] /= np.linalg.norm(out['nor'], axis=1, keepdims=True) + 1e-9
    new = []
    for t, m in zip(tri.tolist(), mid.tolist()):
        n = sum(x >= 0 for x in m)
        if n == 0:
            new.append(t)
        elif n == 3:
            new += [[t[0], m[0], m[2]], [m[0], t[1], m[1]], [m[2], m[1], t[2]], m]
        else:
            # Turned so that the first edge is cut, and the last one is not.
            i = next(i for i in range(3) if m[i] >= 0 and m[i - 1] < 0)
            (x, y, z), (q, r, _) = t[i:] + t[:i], m[i:] + m[:i]
            new += [[x, q, z], [q, y, z]] if n == 1 else [[q, y, r], [x, q, r], [x, r, z]]
    out['tri'] = np.array(new)
    return out


def armpits(p):
    """Under the arm the scans are a few large triangles from the ribs to halfway down the sleeve, and a raised arm pulled them into a wing. They are cut up, the sleeve belongs to the arm from a hand's breadth on, and what lies between hangs on a joint of its own."""
    arms = lambda W, s: W[:, [B[f'{n}{s}'] for n in ('arm', 'fore')]].sum(1)
    for _ in range(3):
        k, co = np.stack([arms(p['W'], s) for s in 'RL']), p['co']
        p = halved(p, lambda a, b: (np.linalg.norm(co[a] - co[b], axis=-1) > .026) & (np.abs(k[:, a] - k[:, b]) > .12).any(0))
    W = p['W'].astype(float)
    for s in 'RL':
        a, b = REST[B[f'arm{s}']], REST[B[f'fore{s}']]
        d = (b - a) / np.linalg.norm(b - a)
        out = p['co'] - a
        out = out - (out @ d)[:, None] * d
        low = np.cross(d, [0, 0, 1])
        low *= -np.sign(low[1])
        soft = lambda lo, hi, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - lo) / (hi - lo), 0, 1))
        under = soft(-.1, .6, out @ low / (np.linalg.norm(out, axis=1) + 1e-9))
        own, rest = [B[f'{n}{s}'] for n in ('arm', 'fore')], [B[n] for n in ('hips', 'waist', 'ribs', 'chest', f'clav{s}')]
        k, r = W[:, own].sum(1), W[:, rest].sum(1)
        to = k + (soft(.06, .62, k / np.maximum(k + r, 1e-6)) * (k + r) - k) * under
        on = (k > 1e-4) & (r > 1e-4)
        q = to / np.maximum(k + r, 1e-6)
        # In between it hangs on the hollow under the arm.
        pit = 3.6 * q * (1 - q) * under
        W[np.ix_(on, own)] *= ((1 - pit) * to / np.maximum(k, 1e-6))[on, None]
        W[np.ix_(on, rest)] *= ((1 - pit) * (k + r - to) / np.maximum(r, 1e-6))[on, None]
        W[on, B[f'pit{s}']] += (pit * (k + r))[on]
    p['W'] = W.astype(np.float32)
    return p


def band(p):
    """How far down the arm each spot is, for the team's band: 0 to 1 over 30 cm from the shoulder, 1 from there to the fingers, and 0 everywhere else."""
    out = np.zeros(len(p['co']))
    for s in 'RL':
        a, b = REST[B[f'arm{s}']], REST[B[f'fore{s}']]
        d = (b - a) / np.linalg.norm(b - a)
        arm = [B[f'{n}{s}'] for n in ('clav', 'arm', 'fore', 'hand')] + [B[f'{f}{s}{k}'] for f in FINGERS for k in (1, 2, 3)]
        k = p['W'][:, arm].sum(1) > .5
        out[k] = np.clip((p['co'][k] - a) @ d / .3, 0, 1)
    return out


def clothes(i):
    """One scan's triangles, with what each island is made of."""
    k = SCANS[i]
    d = person(k['who'])
    tv, tl, isle = tangle(d, 'body')
    cloth, gear = k['camo'] | k.get('cloth', set()), k['gear']
    return d, tv, tl, isle, np.array([CLOTH if j in cloth else GEAR if j in gear else 9 if j in k['skin'] else VEST for j in range(isle.max() + 1)])


def pictures(i):
    k = SCANS[i]
    d, tv, tl, isle, of = clothes(i)
    # Neither packs nor the microphones some of them wear count for how bright the rest is.
    on = ~np.isin(isle, list(k.get('drop', set())))
    head = d['W'][:, [B[b] for b in ('head', 'jaw')]].sum(1)
    for j in np.unique(isle):
        on[isle == j] &= head[tv[isle == j]].mean() < .5
    tl, isle = tl[on], isle[on]
    T = ((d['uv'][tl] * [1, -1] + [0, 1]) * 2048)
    ids = np.zeros((2048, 2048), np.uint8)
    for r in (CLOTH, VEST, GEAR, 9):
        m = drawn(ids.shape, T[of[isle] == r], 1)
        ids[m > 0] = r
    ids[drawn(ids.shape, T[np.isin(isle, list(k['camo'] | k.get('printed', set())))]) > 0] += 100
    used = ids > 0
    skin = lin(textures(k['who'], 'body')[0])[ids == 9].mean(0) if k['skin'] else np.ones(3)
    ids = spread(ids)
    camo, region = ids > 100, np.where(ids % 100 == 9, 0, ids % 100).astype(np.uint8)
    for r, p in k['also']:
        region[drawn(ids.shape, [np.array(p) * K]) > 0] = r
    hole = drawn(ids.shape, [np.array(p) * K for p in k['out']]) > 0
    out = sheet(*textures(k['who'], 'body'), region, camo, used, hole)
    for q in range(4):
        y, x = q // 2 * 1024, q % 2 * 1024
        write(f'k{i}{q}', *(a[y:y + 1024, x:x + 1024] for a in out))
    np.save(f'{MADE}/skin{i}.npy', skin)


def outfit(i):
    k, parts = KITS[i], []
    for s_, wear in k['wear'].items():
        d, tv, tl, isle, of = clothes(s_)
        on = np.isin(isle, list(wear))
        if s_ == 1:
            # One sleeve and its hand are cut from one piece. The hands wear gloves here.
            on &= ~((isle == 0) & (d['uv'][tl][..., 1].mean(1) < 1 - .857))
        tv, tl, isle = tv[on], tl[on], isle[on]
        parts.append(part(d, tv, tl, isle, lambda uv: uv, s_, np.where(of[isle] == 9, SKIN, 0)) | {'of': s_})
    arms = next(p for p in parts if p['of'] == k['arms'])
    for p in parts:
        if p['of'] == 3:
            # These trousers are wider at the top than the shirt that hangs over them.
            t = np.clip((p['co'][:, 1] - .82) / .06, 0, 1)[:, None] * (np.abs(p['co'][:, :1]) < .3)
            p['co'] = p['co'] * (1 - t * [.07, 0, .07])
        del p['of']
    c = SCANS[k['arms']]
    badges = [badge(arms, c['patch'], (0, 0, .5, 1)), badge(arms, c['side'], (.5, 0, .375, .75))]
    body = armpits(join(*parts))
    body['band'] = band(body)
    gear = []
    for name in k['over']:
        p = knees() if name == 'knee' else worn(name)
        if name != 'knee':
            p['W'] = torso(p['co'])
        gear.append(p)
    on = np.concatenate([dense(p) for p in [shirt()] + gear])
    gear += [hung(*p, on) for p in k['pouches']]
    gear = join(*gear)
    names = [tape(gear, 1.405 if k['over'][0] == 'light' else 1.397, True, (.5, .75, .5, .25)), tape(gear, 1.415 if k['over'][0] == 'light' else 1.37, False, (.5, .75, .5, .25))]
    for e in [gear, *badges, *names]:
        e['band'] = np.zeros(len(e['co']))
    skin = np.load(f'{MADE}/skin{3 if 3 in k["wear"] else 0 if 12 in k["wear"].get(0, ()) else 1}.npy')
    save(f'kit{i}', join(body, gear, *badges, *names), skin=skin, most=np.array(9000))


if __name__ == '__main__':
    only = sys.argv[3:]
    for i in SCANS:
        if not only or f'k{i}' in only:
            pictures(i)
    if not only or 'armour' in only:
        armour('worn', ['w0', 'w1', 'w2', 'w3'])
    for i in range(4):
        if not only or str(i) in only:
            outfit(i)
