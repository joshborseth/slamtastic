"""Step 2. The four uniforms: takes the printed camouflage out of them, marks what is cloth, vest and gear, and paints out every name and flag.

uv run --with numpy,scipy,pillow python3 -I tools/soldiers/kits.py <assets folder> <scratch folder> [which]
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from scipy.ndimage import gaussian_filter as G
from common import *

CLOTH, VEST, GEAR = 1, 2, 3
R = lambda a, b: set(range(a, b + 1))
box = lambda x0, y0, x1, y1: [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
# Islands by number, polygons in pixels of a sheet 1932 across. `out` is painted over. `left` is what hung on a pack that is gone: it stays in the picture, whose brightness was set with it, but nobody wears it. Badges are centre, width, height and turn in degrees.
KITS = [
    dict(who='Military_Male_03', drop={10, 11, 16, 27, 33, 55, 56, 58, 40, 44}, skin={12, 13}, camo={3, 4, 5, 6, 7, 15, 17, 18, 41, 52}, printed={14, 22, 36, 38, 21, 19, 20, 29, 30},
         gear={0, 1, 8, 9, 25, 26, 37, 39, 53, 54, 14, 57, 28, 36, 22, 21, 38}, vest={2, 19, 20, 23, 24, 29, 30, 45, 59, 60, 31, 32, 34, 35, 42, 43, 46, 47, 48, 49, 50, 51},
         also=[(GEAR, [(330, 425), (420, 408), (505, 425), (528, 440), (528, 540), (480, 610), (430, 632), (345, 600), (325, 520)]), (GEAR, [(1410, 415), (1500, 405), (1600, 420), (1610, 470), (1605, 560), (1560, 625), (1500, 635), (1430, 600), (1405, 540)]),
               (GEAR, [(15, 428), (275, 420), (330, 415), (330, 450), (275, 463), (15, 465)]), (GEAR, [(15, 498), (265, 500), (335, 515), (335, 545), (260, 538), (15, 540)]),
               (GEAR, [(1600, 425), (1915, 430), (1915, 468), (1600, 465)]), (GEAR, [(1600, 520), (1700, 490), (1915, 500), (1915, 540), (1700, 535), (1600, 550)])],
         out=[[(312, 940), (436, 996), (375, 1158), (238, 1108)], [(1498, 998), (1622, 940), (1700, 1112), (1556, 1172)], box(935, 676, 1042, 736), box(1070, 1790, 1140, 1868)],
         back=(715, 1140, 920, 1370), patch=(335, 1052, 128, 128, 22), side=(1600, 1052, 128, 128, -22), tags=[(966, 706, 112, 32, 180), (1190, 1262, 176, 50, 0)]),
    dict(who='Military_Male_01', drop={10, 11, 13, 23, 26, 33, 35, 46, 47, 48}, skin=set(), camo={3, 4, 5, 6, 7, 12, 14, 15, 34, 45},
         gear={1, 2, 8, 9, 21, 22, 31, 32, 20}, vest={0, 16, 17, 18, 19, 24, 25, 36, 37, 38, 49, 50} | R(27, 30) | R(39, 44), also=[],
         out=[[(286, 1048), (412, 1072), (388, 1268), (248, 1242)], [(1532, 1072), (1662, 1046), (1712, 1240), (1572, 1272)], box(935, 676, 1042, 736), box(1070, 1790, 1140, 1868)],
         back=(715, 1140, 920, 1370), patch=(332, 1158, 124, 124, 9), side=(1618, 1158, 124, 124, -9), tags=[(966, 706, 112, 32, 180), (1190, 1262, 176, 50, 0)]),
    dict(who='Police_Female_01', drop={7, 19, 20}, left={44, 46, 47, 48, 49, 50, 52, 56}, skin=set(), camo=set(), cloth={3, 4, 5, 6, 10, 12, 39, 40, 45, 51, 34}, gear={0, 1, 8, 9, 14, 15, 22, 23, 13, 29} | {28, 30, 32, 33, 36, 37, 41, 43}, also=[],
         out=[box(838, 826, 1004, 900), box(232, 1008, 350, 1062), box(1596, 1008, 1714, 1060)],
         back=(890, 960, 1040, 1150), patch=(292, 1062, 128, 128, 0), side=(1650, 1062, 128, 128, 0), tags=[(918, 864, 160, 48, 0)]),
    dict(who='Police_Male_02', drop=set(), skin={21, 22, 38, 42, 43, 44, 45, 46, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 75, 76}, camo=set(), cloth={3, 4, 5, 8, 9, 50, 39}, gear={1, 2, 6, 7, 24, 25, 27, 29, 12, 37},
         also=[(CLOTH, [(838, 180), (1102, 180), (1050, 440), (1010, 492), (905, 492), (880, 440)])],
         out=[box(842, 498, 1086, 602), box(762, 820, 930, 906)],
         patch=(278, 1082, 128, 128, 0), side=(1650, 1082, 128, 128, 0), tags=[(844, 862, 150, 48, 0), (964, 552, 212, 64, 180)]),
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


def back(i, rect):
    """The packs that came with three of the uniforms left a hole. This closes it, in the shape of the fourth one's back, with a piece of the uniform's own webbing.
    On the first two the hole goes a little higher beside each strap: there one more row lies a little deeper, so that the straps stay on top."""
    d = person(KITS[3]['who'])
    tv, tl, isle = tangle(d, 'body')
    p = part(d, tv, tl, isle, lambda uv: uv, i)
    nx, rows, ny = 13, 15, 16 if i < 2 else 15
    X, Y = np.meshgrid(np.linspace(-.185, .185, nx), .97 + .52 / (rows - 1) * np.arange(ny))
    T = p['co'][p['tri']]
    a, b, c = T[:, 0, :2], T[:, 1, :2], T[:, 2, :2]
    det = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (c[:, 0] - a[:, 0]) * (b[:, 1] - a[:, 1])
    Z, W = np.full(X.size, np.nan), np.zeros((X.size, len(BONES)))
    for n, (x, y) in enumerate(zip(X.ravel(), Y.ravel())):
        u = ((x - a[:, 0]) * (c[:, 1] - a[:, 1]) - (c[:, 0] - a[:, 0]) * (y - a[:, 1])) / det
        v = ((b[:, 0] - a[:, 0]) * (y - a[:, 1]) - (x - a[:, 0]) * (b[:, 1] - a[:, 1])) / det
        k = np.flatnonzero((u >= 0) & (v >= 0) & (u + v <= 1))
        z = T[k, 0, 2] * (1 - u[k] - v[k]) + T[k, 1, 2] * u[k] + T[k, 2, 2] * v[k]
        if len(z):
            t = p['tri'][k[z.argmax()]]
            Z[n], W[n] = z.max(), p['W'][t].mean(0)
    Z = Z.reshape(ny, nx)
    Z = np.nan_to_num(Z, nan=float(np.nanmin(Z)))
    Z = G(Z, .8) + .006
    Z[rows:] -= .012
    co = np.stack([X, Y, Z], -1)
    nor = np.cross(np.gradient(co, axis=1), np.gradient(co, axis=0))
    nor /= np.linalg.norm(nor, axis=-1, keepdims=True)
    x0, y0, x1, y1 = np.array(rect) / 1932
    s, t = np.meshgrid(np.linspace(1, 0, nx), np.abs(np.linspace(1, 1 - (ny - 1) / (rows - 1), ny)))
    q = np.arange(nx * ny).reshape(ny, nx)
    tri = np.concatenate([np.stack([q[:-1, :-1], q[:-1, 1:], q[1:, 1:]], -1).reshape(-1, 3), np.stack([q[:-1, :-1], q[1:, 1:], q[1:, :-1]], -1).reshape(-1, 3)])
    mid = np.abs(X.ravel()[tri].mean(1))
    tri = tri[(tri < nx * rows).all(1) | (mid > .06) & (mid < .125)]
    n = nx * ny
    W = np.where(W.sum(1, keepdims=True) > 0, W, rigid(X.ravel(), 'ribs'))
    return dict(co=co.reshape(-1, 3), nor=nor.reshape(-1, 3), uv=np.stack([x0 + s * (x1 - x0), y0 + t * (y1 - y0)], -1).reshape(-1, 2), cuv=co.reshape(-1, 3)[:, :2], W=W, tri=tri, layer=np.full(n, i), kind=np.zeros(n, int), isle=np.full(n, 901), band=np.zeros(n))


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


GEARS = {
    # Pouches and radios by whose they are: which kits wear them, what is left out, and where on the sheet they go.
    0: dict(who='Military_Male_03', end='equipment', tile='e0', layer=7, q=2, region=GEAR, out=[box(384, 146, 404, 204)]), 1: dict(who='Military_Male_01', end='equipment', tile='e1', layer=7, q=3, region=VEST, out=[box(396, 148, 416, 204)]),
    2: dict(who='Police_Female_01', end='equipment', tile='e2', layer=8, q=3, region=GEAR, drop={0, 3, 8, 9} | R(11, 18) | R(20, 25) | R(31, 36), out=[box(74, 54, 134, 76)]), 3: dict(who='Police_Male_02', end='equipment', tile='e2', layer=8, q=3, region=GEAR),
}

if __name__ == '__main__':
    only = [int(a) for a in sys.argv[3:]] or range(4)
    for i, k in enumerate(KITS):
        if i not in only:
            continue
        d = person(k['who'])
        tv, tl, isle = tangle(d, 'body')
        on = ~np.isin(isle, list(k['drop']))
        # The microphones some of them wear would stick through every mask.
        head = d['W'][:, [B[b] for b in ('head', 'jaw')]].sum(1)
        for j in np.unique(isle):
            on[isle == j] &= head[tv[isle == j]].mean() < .5
        tv, tl, isle = tv[on], tl[on], isle[on]
        # What nobody named hangs on the vest.
        cloth, gear = k['camo'] | k.get('cloth', set()), k['gear']
        of = np.array([CLOTH if j in cloth else GEAR if j in gear else 9 if j in k['skin'] else VEST for j in range(isle.max() + 1)])
        T = ((d['uv'][tl] * [1, -1] + [0, 1]) * 2048)
        ids = np.zeros((2048, 2048), np.uint8)
        for r in (CLOTH, VEST, GEAR, 9):
            m = drawn(ids.shape, T[of[isle] == r], 1)
            ids[m > 0] = r
        ids[drawn(ids.shape, T[np.isin(isle, list(k['camo'] | k.get('printed', set())))]) > 0] += 100
        used = ids > 0
        ids = spread(ids)
        camo, region = ids > 100, np.where(ids % 100 == 9, 0, ids % 100).astype(np.uint8)
        for r, p in k['also']:
            region[drawn(ids.shape, [np.array(p) * K]) > 0] = r
        hole = drawn(ids.shape, [np.array(p) * K for p in k['out']]) > 0
        out = sheet(*textures(k['who'], 'body'), region, camo, used, hole)
        for q in range(4):
            y, x = q // 2 * 1024, q % 2 * 1024
            write(f'k{i}{q}', *(a[y:y + 1024, x:x + 1024] for a in out))
        worn = ~np.isin(isle, list(k.get('left', set())))
        tv, tl, isle = tv[worn], tl[worn], isle[worn]
        body = part(d, tv, tl, isle, lambda uv: uv, i, np.where(of[isle] == 9, SKIN, 0))
        body = armpits(body)
        body['band'] = band(body)
        extra = [badge(body | {'band': None}, k['patch'], (0, 0, .5, 1)), badge(body, k['side'], (.5, 0, .375, .75))] + [badge(body, t, (.5, .75, .5, .25)) for t in k['tags']]
        for e in extra:
            e['band'] = np.zeros(len(e['co']))
        g = GEARS[i]
        dg = person(g['who'])
        tv, tl, isle = tangle(dg, g['end'])
        on = ~np.isin(isle, list(g.get('drop', set())))
        if i == 1:
            # The headphones in this set belong to the headset.
            on &= dg['W'][tv].sum(1)[:, B['head']] < 1
        tv, tl, isle = tv[on], tl[on], isle[on]
        e = part(dg, tv, tl, isle, quad(g['q']), g['layer'])
        e['band'] = np.zeros(len(e['co']))
        all_ = join(body, e, *extra, *([back(i, k['back'])] if 'back' in k else []))
        skin = lin(textures(k['who'], 'body')[0])[(ids == 9)].mean(0) if k['skin'] else np.ones(3)
        save(f'kit{i}', all_, skin=skin)
        if g['tile'] == 'e2' and i == 3:
            continue
        col, nor, spec = textures(g['who'], g['end'])
        h, w = col.shape[:2]
        tv, tl, isle = tangle(dg, g['end'])
        T = (dg['uv'][tl] * [1, -1] + [0, 1]) * [w, h]
        ids, camo = np.zeros((h, w), np.uint8), np.zeros((h, w), bool)
        for j in range(isle.max() + 1):
            m = drawn((h, w), T[isle == j]) > 0
            bright = lin(col[m]).mean() if m.any() else 0
            if i == 2:
                ids[m] = 9 if j in {6, 19, 26, 27, 0, 3, 8} or j > 10 and j not in {28, 29, 30} else GEAR
            else:
                ids[m] = g['region'] + 100 if bright > .065 and not (dg['W'][tv[isle == j]].sum((0, 1)).argmax() == B['head']) else 9
        used = ids > 0
        ids = spread(ids)
        camo, region = ids > 100, np.where(ids % 100 == 9, 0, ids % 100).astype(np.uint8)
        out = sheet(col, nor, spec, region, camo, used, drawn((h, w), [np.array(p) / 966 * [w, h] for p in g['out']]) > 0)
        from PIL import Image
        fit1 = lambda a: np.stack([np.asarray(Image.fromarray(a[..., c].astype(np.float32)).resize((1024, 1024), Image.LANCZOS if w > 1024 else Image.BICUBIC)) for c in range(a.shape[-1])], -1)
        write(g['tile'], fit1(out[0]), fit1(out[1]), fit1(out[2][..., None])[..., 0], fit1(out[3]))
