"""Step 2. The four outfits: takes the printed camouflage out of the uniforms, marks what is cloth, vest and gear, paints out every name and flag, and hangs carriers, belts and pouches on them.

uv run --with numpy,scipy,pillow python3 -I tools/soldiers/kits.py <assets folder> <scratch folder> [which]
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from scipy.ndimage import gaussian_filter as G, gaussian_filter1d as G1, map_coordinates
from common import *
from shape import HEART, TUCK, WAIST, bent, cut, eased, finer, halved, longer, places, ribbon, soft
from worn import GAP, ROUND, STUFF, measure, plates, reach, settle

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
    3: dict(who='Police_Male_02', skin=set(), bare={21, 22, 38, 42, 43, 44, 45, 46, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 75, 76}, camo=set(), cloth={3, 4, 5, 8, 9, 50, 39}, gear={1, 2, 6, 7, 24, 25, 27, 29, 12, 37, 21, 22, 38, 42, 43, 44, 45, 46, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 75, 76},
         also=[(CLOTH, [(838, 180), (1102, 180), (1050, 440), (1010, 492), (905, 492), (880, 440)])],
         out=[box(842, 498, 1086, 602), box(762, 820, 930, 906)], patch=(278, 1082, 128, 128, 0), side=(1650, 1082, 128, 128, 0)),
}
SHIRT, LEGS, BOOTS = {2, 6, 11}, {4, 5}, R(7, 10) | {12, 13}
GLOVES, FINGERLESS, BLACK = {0, 1, 53, 54}, {1, 2} | SCANS[3]['bare'], {6, 7, 24, 25, 27, 29}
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
TURN = 56
# What of each scan is cut like a shirt, and what like trousers.
TOPS = {0: {5, 6}, 1: {0, 2, 3, 6, 11, 14, 15, 16}, 3: set()}
BOTTOMS = {0: {3, 4}, 1: {4, 5}, 3: {3, 8, 9, 12}}
ARM = [B[f'{n}{s}'] for s in 'RL' for n in ('arm', 'fore', 'hand')]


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


def unprinted(c, on):
    """The light that was painted on camouflaged cloth - folds, seams, the shade under a flap - without the camouflage. The print has three colours. Whatever is brighter or darker than the one a spot belongs to is light and shade; where it belongs and how bright it is there are found in turns."""
    from scipy.ndimage import median_filter as M
    L = np.log(np.maximum(c @ np.float32([.3, .55, .15]), .0015))
    warm = G(np.log(np.maximum(c[..., 0], .0015) / np.maximum(c[..., 2], .0015)), .8)
    w = on.astype(np.float32)
    within = lambda a, s: G(a * w, s) / np.maximum(G(w, s), 1e-3)
    tone, hue = np.float32([-.7, 0, .7]), np.float32([-.05, -.02, .17])
    S = within(L, 24)
    for s in (14, 8, 5, 4, 3):
        # What the three colours are is found on every second spot, and only the last turns look at all of them.
        d = L - S
        e = slice(None, None, 1 if s < 5 else 2)
        D, H, o = d[e, e], warm[e, e], on[e, e]
        near = lambda D, H: np.stack([G(((D - tone[i]) / .33) ** 2 + ((H - hue[i]) / .14) ** 2, 1.2 if s < 5 else .6) for i in range(3)], -1).argmin(-1)
        for _ in range(2):
            k = near(D, H)
            for i in range(3):
                q = o & (k == i)
                if q.sum() > 1000:
                    tone[i], hue[i] = np.median(D[q]), np.median(H[q])
            tone -= (tone * np.bincount(k[o], minlength=3) / max(o.sum(), 1)).sum()
            if s < 5:
                break
        k = near(d, warm)
        left = L - tone[k]
        S = within(M(left, 3) if s < 5 else left, s)
    # Along the edges of the print two colours run together: there it takes what lies beside them.
    edge = np.zeros(k.shape, bool)
    for a, b in ((edge[1:], k[1:] != k[:-1]), (edge[:-1], k[1:] != k[:-1]), (edge[:, 1:], k[:, 1:] != k[:, :-1]), (edge[:, :-1], k[:, 1:] != k[:, :-1])):
        a |= b
    v = w * ~edge
    left = M(np.where(edge, G(left * v, 1.3) / np.maximum(G(v, 1.3), .02), left), 3)
    # Lone bright specks are print that was missed. Nothing in a fold is that.
    left = np.minimum(left, within(left, 3) + .1)
    left -= within(left, 110)
    # What little is left all over is print as well: folds and seams are stronger than that.
    return np.exp(left * left ** 2 / (left ** 2 + .012))


def sheet(col, nor, spec, region, camo, used, hole, three=False):
    """Makes the pictures the shader wants. Cloth becomes light and shade only, where half grey changes nothing."""
    n = nor * 2 - 1
    n[..., :2] *= (1 - np.clip(G(hole.astype(np.float32), 2) * 1.6, 0, 1))[..., None]
    lum = lin(col) @ np.array([.3, .55, .15], np.float32)
    lum = around(lum, hole)
    deep = creases(n)
    light = around(unprinted(lin(col), camo & ~hole).astype(np.float32), hole) if three else None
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
        print_ = deep ** 1.15 * np.clip(soft / np.maximum(wide, .004), .7, 1.25) if light is None else np.clip(light, .1, 1.9) ** .95 * np.clip(deep, .5, 1.35) ** .45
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
LONG = dict(arm=.036, trunk=.05, leg=.043, knee=.034)


def rounded(p):
    """Cloth with enough triangles to be round and to bend, closest together at shoulders, elbows and knees."""
    def lengths(p):
        y, arm = p['co'][:, 1], p['W'][:, ARM].sum(1)
        knee = np.exp(-((y - REST[B['shinR']][1]) / .09) ** 2)
        elbow = np.exp(-(np.linalg.norm(p['co'] * [1, 1, 0] - REST[B['foreR']] * [1, 1, 0] * np.c_[np.sign(p['co'][:, 0]), np.ones((len(y), 2))], axis=1) / .09) ** 2)
        low = LONG['leg'] * (1 - knee) + LONG['knee'] * knee
        return np.where(y < .9, np.where(arm > .1, LONG['arm'], low), np.where((arm > .02) | (np.abs(p['co'][:, 0]) > .15) & (y > 1.3), LONG['arm'] * (1 - .15 * elbow), LONG['trunk']))
    p = finer(p, lengths(p))
    return eased(p, np.ones(len(p['co'])))


def cloth(s_, wear):
    """Some of a scan's clothes, cut to our shape."""
    d, tv, tl, isle, of = clothes(s_)
    out = []
    for what, is_ in (('shirt', lambda j: j in TOPS[s_]), ('trousers', lambda j: j in BOTTOMS[s_]), ('rest', lambda j: j not in TOPS[s_] | BOTTOMS[s_])):
        on = np.isin(isle, [j for j in wear if is_(j)])
        if s_ == 1:
            # One sleeve and its hand are cut from one piece. The hands wear gloves here.
            on &= ~((isle == 0) & (d['uv'][tl][..., 1].mean(1) < 1 - .857))
        if not on.any():
            continue
        p = part(d, tv[on], tl[on], isle[on], lambda uv: uv, s_, np.where(of[isle[on]] == 9, SKIN, 0))
        if what != 'rest':
            p = cut(p, what == 'trousers')
            if what == 'shirt':
                p = keep(p, p['co'][p['tri']][..., 1].max(1) > TUCK + .001)
                p['co'][:, 1] = np.maximum(p['co'][:, 1], TUCK)
            else:
                # Where a shirt hung over them they have gaps. Up under the belt with every edge.
                p = longer(p, WAIST - .01, .84)
            p = rounded(p)
        out.append(p)
    return join(*out)


def shirt():
    """The bare shirt: where the body is, and how it bends. What hangs on it is fitted to it and to the trousers below it."""
    global _shirt
    if _shirt is None:
        _shirt = cloth(1, SHIRT)
        hips = [cloth(i, BOTTOMS[i]) for i in (0, 1, 3)]
        all_ = join(_shirt, *hips)
        measure(all_['co'], all_['tri'])
        # For armour.py, which leaves out what nobody can see behind plates.
        np.savez(f'{RAW}/shirt.npz', co=all_['co'], tri=all_['tri'])
    return _shirt


def torso(co, soft=.05, all_=False):
    """What hangs on the body bends with the shirt under it, but not with the arms, and below the shoulders not with those either, unless it is `all_`."""
    p = shirt()
    W = p['W'].astype(float).copy()
    for s_ in 'RL':
        W[:, [B[f'{n}{s_}'] for n in ('arm', 'fore', 'hand', 'pit')]] = 0
        if not all_:
            W[:, B[f'clav{s_}']] *= np.clip((p['co'][:, 1] - 1.38) / .06, 0, 1)
    d = ((co[:, None] - p['co'][None]) ** 2).sum(-1)
    k = np.exp(-(d - d.min(1, keepdims=True)) / (2 * soft ** 2))
    out = k @ W
    return (out / out.sum(1, keepdims=True)).astype(np.float32)


def stiff(co):
    """Plates go with the back and the chest as a whole: what is beside the middle on both sides says where they are, and nothing bends them sideways."""
    W = np.mean([torso(np.c_[np.full(len(co), x), co[:, 1:]], .03, True) for x in (-.12, -.08, -.03, .03, .08, .12)], axis=0)
    for a, b in (('clavR', 'clavL'),):
        W[:, B[a]] = W[:, B[b]] = (W[:, B[a]] + W[:, B[b]]) / 2
    return W


def sewn(sleeves, body):
    """Sleeves from one shirt on another: their upper edge is pulled to the edge of the armhole, and bends like it."""
    def edge(p):
        at = places(p)
        v = p['tri'][:, [[0, 1], [1, 2], [2, 0]]].reshape(-1, 2)
        e, n = at[v], at.max() + 1
        v = v[~np.isin(e[:, 0] * n + e[:, 1], e[:, 1] * n + e[:, 0])]
        c = p['co'][v]
        return v[(np.abs(c[..., 0]).min(1) > .1) & (np.abs(c[..., 0]).max(1) < .30) & (c[..., 1].min(1) > 1.2)]
    rim, hole = edge(sleeves), edge(body)
    t = np.linspace(0, 1, 9)[:, None, None]
    along = lambda a: (a[hole[:, 0]] * (1 - t) + a[hole[:, 1]] * t).reshape(-1, a.shape[1])
    spots, hold = along(body['co']), along(body['W'])
    mine = np.unique(rim)
    a = sleeves['co'][mine]
    d = np.linalg.norm(a[:, None] - spots[None], axis=-1)
    to = d.argmin(1)
    print('   sleeves sewn on, moved by', np.quantile(d.min(1), [.5, .9, 1]).round(3))
    go = spots[to] - a
    far = np.linalg.norm(sleeves['co'][:, None] - a[None], axis=-1)
    w = np.exp(-(far - far.min(1, keepdims=True)) / .008)
    w /= w.sum(1, keepdims=True)
    k = np.clip(1 - far.min(1) / .07, 0, 1)[:, None]
    k = k * k * (3 - 2 * k)
    sleeves['co'] = sleeves['co'] + (w @ go) * k
    sleeves['W'] = (sleeves['W'] * (1 - k) + (w @ hold[to]) * k).astype(np.float32)
    # The two edges do not share their corners, so a lip goes on inwards under the shirt: nothing shows between them.
    a, b = rim.T
    c, m = len(sleeves['co']), len(a)
    out = {k: np.concatenate([v, v[a], v[b]]) for k, v in sleeves.items() if k != 'tri'}
    out['co'][c:] -= out['nor'][c:] * .004 + np.sign(out['co'][c:]) * [.012, 0, 0]
    i = np.arange(m) + c
    out['tri'] = np.concatenate([sleeves['tri'], np.stack([b, a, i], -1), np.stack([b, i, i + m], -1)])
    return out


def booted(parts):
    """Boots end inside the trousers, whichever scan the two come from: above the hem nothing of them comes through."""
    legs = {s_: np.isin(p['isle'], list(BOTTOMS[s_])) for s_, p in parts.items()}
    hems = dense(join(*[keep(p, legs[s_][p['tri'][:, 0]]) for s_, p in parts.items()]), 150000)
    hems = hems[hems[:, 1] < .5]

    def round_(co, side):
        """How far from the middle of the shin, and on which side of it."""
        foot, shin = REST[B['foot' + side]], REST[B['shin' + side]]
        mid = np.stack([np.interp(co[:, 1], [foot[1], shin[1]], [foot[i], shin[i]]) for i in (0, 2)], -1)
        d = co[:, [0, 2]] - mid
        return mid, d, np.hypot(*d.T), np.arctan2(*d.T)
    for s_, p in parts.items():
        for side, sign in (('R', 1), ('L', -1)):
            at = np.flatnonzero((p['co'][:, 1] < .4) & (p['co'][:, 0] * sign > 0) & ~legs[s_])
            c = hems[hems[:, 0] * sign > 0]
            _, _, r, a = round_(c, side)
            mid, d, mine, turn = round_(p['co'][at], side)
            for i, v in enumerate(at):
                y = p['co'][v, 1]
                near = np.abs((a - turn[i] + np.pi) % (2 * np.pi) - np.pi) < .15
                here = near & (np.abs(c[:, 1] - y) < .01)
                if here.any() and y > c[near, 1].min():
                    p['co'][v, [0, 2]] = mid[i] + d[i] * np.clip((r[here].max() - .01) / mine[i], .6, 1)


_worn = None


def worn(name):
    """A piece of the free kit, thinned out and unwrapped by armour.py, in our directions."""
    global _worn
    if _worn is None:
        _worn = dict(np.load(f'{RAW}/armour_worn.npz'))
    d = _worn
    k = d['piece'] == [str(n) for n in d['names']].index(name)
    if name in ('carrier', 'light'):
        k[k] = plates(name, d['co'][k].reshape(-1, 3))
        # What is left of the straps at its upper corners.
        k &= ~((d['stuff'] == STUFF.index('web')) & (d['co'][..., 2].min(1) + ROUND[name][0] > 1.36) & (np.abs(d['co'][..., 0]).min(1) > .07))
    if name == 'knee':
        k &= d['stuff'] != STUFF.index('web')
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
    if name == 'holster':
        # Worn upright, the grip to the back.
        t = np.radians(TURN)
        t = np.array([[np.cos(t), np.sin(t), 0], [-np.sin(t), np.cos(t), 0], [0, 0, 1]])
        co, nor = co @ t, nor @ t
    # Flatter than life: they would be in the way of the rifle.
    co[:, 2] *= .8
    if name == 'mags':
        # The flap is open at the sides: one looks at the magazines under it.
        full = block((-.036, -.1, -.050), (.036, .083, -.008), PLASTIC)
        co, nor = np.r_[co, full['co'] * size], np.r_[nor, full['nor']]
        p = join(p, full)
    lo, hi = co.min(0), co.max(0)
    if name != 'holster':
        # The kit's pouches have no backs, and some no sides.
        w = hi - lo
        full = block(lo + w * [.08, .07, .5 if name in ('groin', 'dump') else .3], hi - w * [.08, .1, 0], PAD)
        co, nor = np.r_[co, full['co']], np.r_[nor, full['nor']]
        p = join(p, full)
    at = (x - ahead[0] * .18) / right[0] if abs(right[0]) > .5 else 0
    q = on - [0, y, 0]
    side, out = q @ right, q @ ahead
    k = (side > at + lo[0] * .7) & (side < at + hi[0] * .7) & (out > 0)
    # What it hangs on, near its lower end and near its upper one.
    low, high = lo[1] * .8, min(hi[1], .12) * .8
    far = [np.quantile(out[k & (np.abs(q[:, 1] - h) < .03)], .92) for h in (low, high)]
    # Leans as what is behind it does.
    lean = np.clip(np.arctan2(far[0] - far[1], high - low), -.1, .35)
    c, s_ = np.cos(lean), np.sin(lean)
    tip = np.array([[1, 0, 0], [0, c, s_], [0, -s_, c]])
    turn = tip @ np.stack([right, [0, 1, 0], -ahead])
    co = co @ turn + right * at + ahead * ((far[0] * high - far[1] * low) / (high - low) - .003) + [0, y, 0]
    p['co'], p['nor'] = co, nor @ turn
    mid = (co.min(0) + co.max(0)) / 2
    p['W'] = np.repeat(stiff(mid[None]) if y > 1.05 and abs(yaw) < 45 else torso(mid[None]), len(co), 0)
    if name == 'holster':
        # Goes a third of the way with the leg.
        p['W'] = p['W'] * .7 + rigid(co, 'legR') * .3
    return p


# Plain webbing, a field of loops in rows, padded cloth and black plastic, for what is made here. Each is a rectangle on a piece of the kit: the piece and its stuff, the middles of its two ends there in the kit's metres, how wide it is against its length, and how many metres it is long.
WEB = ('knee', 'web', (-.0079, .1105, -.0271), (-.0719, -.0157, -.0467), .18, .12)
LOOPS = ('carrier', 'cloth', (-.1213, .2224, .885), (.1228, .2191, .8835), .96, .172)
PAD = ('dump', 'cloth', (-.0136, -.0106, .097), (.0003, -.0185, -.0919), .82, .11)
PLASTIC = ('holster', 'dark', (.0719, -.0541, -.0047), (-.0154, -.0551, .0244), .4, .04)
_spots = {}


def spot(field):
    """Where such a rectangle is on the gear's sheet, wherever armour.py put the piece this time: a corner, the way along, and the way across."""
    if field not in _spots:
        name, stuff, *ends, wide, _ = field
        d = dict(np.load(f'{RAW}/armour_worn.npz'))
        k = (d['piece'] == [str(n) for n in d['names']].index(name)) & (d['stuff'] == STUFF.index(stuff))
        T, uv = d['co'][k], d['uv'][k] * [1, -1] + [0, 1]
        rng = np.random.default_rng(5)
        w = rng.dirichlet((.7, .7, .7), (len(T), 400))
        on, at = (w @ T).reshape(-1, 3), (w @ uv).reshape(-1, 2)
        far = [np.linalg.norm(on - e, axis=1) for e in np.array(ends)]
        assert max(f.min() for f in far) < .01, f'{name} has no {stuff} there any more'
        a, b = (at[f.argmin()] for f in far)
        e = b - a
        f = np.array([-e[1], e[0]]) * wide
        # All of it has to be the one stuff.
        g = np.stack(np.meshgrid(np.linspace(.04, .96, 24), np.linspace(.04, .96, 24)), -1).reshape(-1, 2)
        q = ((a - f / 2 + g[:, :1] * e + g[:, 1:] * f) * 2048).astype(int)
        is_ = np.round(np.load(f'{RAW}/armour_worn_emit.npy')[q[:, 1], q[:, 0], 0].astype(float) * 10) - 1
        good = np.isin(is_, [STUFF.index(x) for x in ((stuff, 'web') if stuff == 'cloth' else (stuff,))]).mean()
        print(f'   {stuff} of {name}: {good:.0%} at', a.round(3), b.round(3))
        assert good > .85, 'not a clean piece of it'
        _spots[field] = a - f / 2, e, f
    return _spots[field]


def block(lo, hi, field):
    """A box with its six sides, all of one stuff."""
    lo, hi = np.array(lo, float), np.array(hi, float)
    o, e, f = spot(field)
    co, nor, uv, tri = [], [], [], []
    for axis in range(3):
        for s in (0, 1):
            a, b = (axis + 1) % 3, (axis + 2) % 3
            n = np.zeros(3)
            n[axis] = s * 2 - 1
            at = len(co)
            for u, v in ((0, 0), (1, 0), (1, 1), (0, 1)):
                q = np.zeros(3)
                q[axis], q[a], q[b] = s, u, v
                co.append(lo + (hi - lo) * q)
                nor.append(n)
                uv.append(o + e * u + f * v)
            tri += [(at, at + 1, at + 2), (at, at + 2, at + 3)] if s else [(at, at + 2, at + 1), (at, at + 3, at + 2)]
    k = len(co)
    return dict(co=np.array(co), nor=np.array(nor), uv=np.array(uv), cuv=np.array(uv), W=np.zeros((k, len(BONES)), np.float32), tri=np.array(tri), layer=np.full(k, 2), kind=np.zeros(k, int), isle=np.full(k, 812))


def buckle(y=.958):
    """The belt's own webbing, closed in front."""
    a = np.linspace(-.95, .95, 13)
    R = lambda a: np.max([reach(np.full(len(a), h), a) for h in (.935, .96, .985)], axis=0) + GAP
    up = np.stack([np.sin(a), 0 * a, -np.cos(a)], -1)
    web = ribbon(up * (R(a) + .001)[:, None] + [0, y, HEART], up, .044, .005, laid(WEB), 2)
    z = HEART - R(np.zeros(1))[0]
    return join(web, block((-.030, y - .024, z - .017), (.030, y + .024, z - .002), PLASTIC), block((-.021, y - .015, z - .0195), (.021, y + .015, z - .017), PLASTIC))


def laid(field):
    """Puts a spot, in metres along and 0 to 1 across, onto such a field: there and back again if it is longer."""
    (o, e, f), long = spot(field), field[-1]

    def place(run, v):
        u = np.abs((np.asarray(run) / long + 1) % 2 - 1)
        return o + u[..., None] * e + np.broadcast_to(v, u.shape)[..., None] * f
    return place


def ring(co, mid, phi, ys, wide=.16):
    """How far something reaches round an upright line, for each angle and height."""
    d = co - mid
    a, r = np.arctan2(d[:, 0], -d[:, 2]), np.hypot(d[:, 0], d[:, 2])
    out = np.zeros((len(ys), len(phi)))
    for i, y in enumerate(ys):
        k = (np.abs(co[:, 1] - y) < .012) & (r < wide)
        for j, p in enumerate(phi):
            q = k & (np.abs((a - p + np.pi) % (2 * np.pi) - np.pi) < .2)
            out[i, j] = np.quantile(r[q], .97) if q.any() else np.nan
    for row in out:
        ok = ~np.isnan(row)
        row[~ok] = np.interp(phi[~ok], phi[ok], row[ok], period=2 * np.pi)
    return out


def knees(legs):
    """A pad on each knee with two straps all the way round, bent with it."""
    out = []
    for s_, k in (('R', 1), ('L', -1)):
        at = REST[B[f'shin{s_}']]
        mine = legs[(legs[:, 0] * k > 0) & (np.abs(legs[:, 1] - at[1]) < .16)]
        mid = np.array([at[0], 0, np.median(mine[:, 2])])
        phi, ys = np.linspace(-np.pi, np.pi, 33), np.arange(at[1] - .13, at[1] + .14, .012)
        R = G(ring(mine, mid, phi, ys), (1.2, 1.0), mode=('nearest', 'wrap'))
        leg = lambda y, a: map_coordinates(R, [np.clip((y - ys[0]) / .012, 0, len(ys) - 1), ((a + np.pi) % (2 * np.pi)) / (2 * np.pi) * 32], order=1, mode='nearest')
        p = worn('knee')
        co = p['co'] * [k, 1, 1]
        nor = p['nor'] * [k, 1, 1]
        if k < 0:
            p['tri'] = p['tri'][:, ::-1]
        # The pad was made for a knee it only touches in the middle. Here it goes round as far as it is wide.
        inside = np.quantile(co[:, 2], .97)

        def go(q):
            a = q[:, 0] * .80 / .078
            y = at[1] + .012 + q[:, 1] * .80
            flat = np.sqrt(np.maximum(.105 ** 2 - q[:, 0] ** 2, 0)) - .105
            off = np.maximum(inside - q[:, 2] + flat, 0) * .52
            r = leg(y, a) + .002 + off
            return mid + np.stack([np.sin(a) * r, y, -np.cos(a) * r], -1)
        p['co'], p['nor'] = bent(co, nor, go)
        bands = []
        for y, tilt in ((at[1] + .062, -.006), (at[1] - .052, .008)):
            a = np.linspace(.50, 2 * np.pi - .50, 19)
            h = y + tilt * np.cos(a)
            r = leg(h, a) + .0015
            up = np.stack([np.sin(a), 0 * a, -np.cos(a)], -1)
            bands.append(ribbon(mid + up * r[:, None] + np.c_[0 * a, h, 0 * a], up, .026, .0035, laid(WEB), 2))
        p = join(p, *bands)
        t = np.clip((p['co'][:, 1] - at[1] + .05) / .1, 0, 1)[:, None]
        p['W'] = (rigid(p['co'], f'leg{s_}') * t + rigid(p['co'], f'shin{s_}') * (1 - t)).astype(np.float32)
        out.append(p)
    return join(*out)


def braces(body, wide=.046):
    """The straps of a carrier, over the shoulders from plate to plate, close on the cloth and padded on top."""
    out = []
    near = body[(np.abs(body[:, 1] - 1.42) < .2) & (np.abs(body[:, 0]) < .2)]
    for k in (1, -1):
        n = 21
        t = np.linspace(0, 1, n)
        # Seen from the side it goes round this point.
        mid = np.array([1.40, 0.])
        a = np.linspace(-1.86, 1.70, n)
        x = k * (.098 + .022 * np.sin(np.pi * t) ** .8)
        r = []
        for x_, a_ in zip(x, a):
            d = near[:, 1:] - mid
            q = (np.abs(near[:, 0] - x_) < wide * .55) & (np.abs(np.arctan2(d[:, 1], d[:, 0]) - a_) < .11)
            r.append(np.quantile(np.hypot(*d[q].T), .9) if q.sum() > 3 else np.nan)
        r = np.array(r)
        ok = ~np.isnan(r)
        r = G1(np.interp(t, t[ok], r[ok]), 1.1, mode='nearest')
        line = np.stack([x, mid[0] + np.cos(a) * (r + GAP), mid[1] + np.sin(a) * (r + GAP)], -1)
        up = np.stack([0 * a, np.cos(a), np.sin(a)], -1)
        out.append(ribbon(line, up, wide, .005, laid(WEB), 2))
        s = slice(5, 15)
        m = np.sin(np.linspace(0, np.pi, 10)) ** .5
        out.append(ribbon(line[s] + up[s] * .004, up[s], wide * (1.02 + .28 * m), .004 + .008 * m, laid(PAD), 2))
    return join(*out)


def sides(low, high, ends, thick=.011):
    """What joins the plates under the arms: a stiff band with loops, as tall as `low` to `high`."""
    out = []
    for k in (1, -1):
        m, n = 6, 11
        a = np.linspace(ends[0], np.pi - ends[1], n)
        run = a * .15
        rows = [(0, .15, .3), (.06, .9, .85), (.35, 1, 1), (.65, 1, 1), (.94, .9, .85), (1, .15, .3)]
        co, nor, uv = [], [], []
        place = laid(LOOPS)
        for v, up, lie in rows:
            y = low + (high - low) * v + .012 * (1 - v) * np.sin((a - a[0]) / (a[-1] - a[0]) * np.pi)
            r = np.max([reach(y + d, a * k) for d in (-.02, 0, .02)], axis=0) + GAP + thick * up
            out_ = np.stack([np.sin(a * k), 0 * a, -np.cos(a)], -1)
            co.append(out_ * r[:, None] + np.stack([0 * a, y, HEART + 0 * a], -1))
            nor.append(out_ * lie + [0, (v - .5) * 2 * (1 - lie), 0])
            uv.append(place(run, (1 - v) * (high - low) / .17))
        co, nor, uv = np.concatenate(co), np.concatenate(nor), np.concatenate(uv)
        nor /= np.linalg.norm(nor, axis=1, keepdims=True)
        q = np.arange(m * n).reshape(m, n)
        A, B_, C, D = q[:-1, :-1], q[1:, :-1], q[1:, 1:], q[:-1, 1:]
        tri = np.concatenate([np.stack([A, B_, C], -1).reshape(-1, 3), np.stack([A, C, D], -1).reshape(-1, 3)])
        T = co[tri]
        if ((np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]) * nor[tri].sum(1)).sum(1) < 0).mean() > .5:
            tri = tri[:, ::-1]
        c = len(co)
        out.append(dict(co=co, nor=nor, uv=uv, cuv=np.stack([np.tile(run, m), co[:, 1]], -1), W=np.zeros((c, len(BONES)), np.float32), tri=tri, layer=np.full(c, 2), kind=np.zeros(c, int), isle=np.full(c, 811)))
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
    col, nor, spec = textures(k['who'], 'body')
    if 'bare' in k:
        # The finger tips that looked out of these gloves get leather too: as dark as the rest, without nails and knuckles.
        tips, glove = (drawn(ids.shape, T[np.isin(isle, list(j))], 1) > 0 for j in (k['bare'], {1, 2}))
        near = G(tips.astype(np.float32), 4) > .02
        tips = near & (spread(tips.astype(np.uint8) + 2 * (used & ~tips).astype(np.uint8)) == 1)
        l = lin(col) @ np.float32([.3, .55, .15])
        own = np.clip(l / np.maximum(G(l, 12), 1e-3), .6, 1.5) ** .5
        col = np.where(tips[..., None], srgb(np.median(l[glove]) * own * 1.05)[..., None], col)
        nor = np.where(tips[..., None], (nor - [.5, .5, 1]) * .4 + [.5, .5, 1], nor)
        spec = np.where(tips[..., None], np.median(spec[glove], 0), spec)
    out = sheet(col.astype(np.float32), nor.astype(np.float32), spec, region, camo, used, hole, i in (0, 1))
    for q in range(4):
        y, x = q // 2 * 1024, q % 2 * 1024
        write(f'k{i}{q}', *(a[y:y + 1024, x:x + 1024] for a in out))
    np.save(f'{MADE}/skin{i}.npy', skin)


def harness(name, skin_):
    """A carrier with its straps and side panels, and the belt, all of it close on the clothes `measure` has seen. `skin_`: points all over those."""
    light = name == 'light'
    gear = [worn(name), worn('belt'), braces(skin_), buckle(), sides(*((1.115, 1.235, (.62, .62)) if light else (1.10, 1.27, (.62, .62))))]
    for p in gear:
        p['W'] = torso(p['co'])
    gear[0]['W'] = stiff(gear[0]['co'])
    up = soft(1.37, 1.47, gear[2]['co'][:, 1:2])
    gear[2]['W'] = (stiff(gear[2]['co']) * (1 - up) + torso(gear[2]['co'], .02, True) * up).astype(np.float32)
    return gear


def pressed(body, light=False):
    """Flaps and folds of the shirt under the plates are pressed flat, or they come through when the arms move."""
    x, y, z = body['co'].T
    top = 1.35 if light else 1.38
    press = .016 * (1 - soft(.105, .14, np.abs(x))) * soft(1.05, 1.10, y) * (1 - soft(top - .04, top, y)) * (1 - soft(.05, .4, body['W'][:, ARM].sum(1)))
    r = np.hypot(x, z - HEART) + 1e-9
    body['co'] = np.stack([x * (1 - press / r), y, HEART + (z - HEART) * (1 - press / r)], -1)


def outfit(i):
    k = KITS[i]
    parts = {s_: cloth(s_, wear) for s_, wear in k['wear'].items()}
    if i == 0:
        parts[0] = sewn(parts[0], parts[1])
    booted(parts)
    c = SCANS[k['arms']]
    badges = [badge(parts[k['arms']], c['patch'], (0, 0, .5, 1)), badge(parts[k['arms']], c['side'], (.5, 0, .375, .75))]
    body = armpits(join(*parts.values()))
    body['band'] = band(body)
    skin_ = dense(body, 250000)
    legs = skin_[skin_[:, 1] < .9]
    light = k['over'][0] == 'light'
    gear = harness(k['over'][0], skin_)
    if 'knee' in k['over']:
        gear.append(knees(legs))
    on = np.concatenate([skin_[(np.abs(skin_[:, 0]) < .24) & (skin_[:, 1] > .8)]] + [dense(p) for p in gear[:5]])
    gear += [hung(*p, on) for p in k['pouches']]
    pressed(body, light)
    gear = join(*gear)
    names = [tape(gear, 1.385 if light else 1.375, True, (.5, .75, .5, .25)), tape(gear, 1.40 if light else 1.36, False, (.5, .75, .5, .25))]
    for e in [gear, *badges, *names]:
        e['band'] = np.zeros(len(e['co']))
    skin = np.load(f'{MADE}/skin{3 if 3 in k["wear"] else 0 if 12 in k["wear"].get(0, ()) else 1}.npy')
    save(f'kit{i}', join(body, gear, *badges, *names), skin=skin, most=np.array(9500 if i == 0 else 10500))


if __name__ == '__main__':
    only = sys.argv[3:]
    for i in SCANS:
        if not only or f'k{i}' in only:
            pictures(i)
    if 'shirt' in only:
        # Only what armour.py has to know of the clothes, before there is anything to hang on them.
        shirt()
    if not only or 'armour' in only:
        armour('worn', ['w0', 'w1', 'w2', 'w3'])
    for i in range(4):
        if not only or str(i) in only:
            outfit(i)
