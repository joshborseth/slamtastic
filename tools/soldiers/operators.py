"""Operators, step 2. Two more outfits and a helmet, from a free operator: cloth with real folds, a heavy vest with a collar, pouches, boots and gloves. Everything is moved onto our skeleton, and nothing of theirs stays.

uv run --with numpy,scipy,pillow python3 -I tools/soldiers/operators.py <assets folder> <scratch folder> [sheets] [helmet] [4] [5]
Needs what kits.py, heads.py and armour.py made.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scipy.ndimage import map_coordinates
from gear import *
import worn as cut
from kits import armpits, badge, band, dense, hung, shirt, tape, torso, worn

D = dict(np.load(f'{RAW}/op_parts.npz'))
SHEET = 11
# Their joints, and the places they have among ours.
THEIRS = {n: i for i, n in enumerate(str(b) for b in D['bones'])}
SAME = {'Hips': 'hips', 'Spine': 'waist', 'Spine1': 'ribs', 'Spine2': 'chest', 'Neck': 'neck', 'Head': 'head', 'HeadTop_End': 'head'}
for side, s in (('Right', 'R'), ('Left', 'L')):
    SAME |= {f'{side}{a}': b + s for a, b in dict(Shoulder='clav', Arm='arm', ForeArm='fore', Hand='hand', UpLeg='leg', Leg='shin', Foot='foot', ToeBase='toe', Toe_End='toe').items()}
    SAME |= {f'{side}Hand{f.title()}{k}': f'{f}{s}{min(k, 3)}' for f in FINGERS for k in (1, 2, 3, 4)}
SRC = {v: D['heads'][THEIRS[k]] for k, v in reversed(SAME.items())}
# One size makes their shoulders, hips and ankles meet ours. Arms are the exception: ours are longer.
SIZE, SHIFT = 1.066, REST[B['armR']] - 1.066 * SRC['armR']
SHIFT[0] = 0
unit = lambda v: v / np.linalg.norm(v)


def turned(a, b):
    """The smallest turn from one direction to another."""
    a, b = unit(a), unit(b)
    v, c = np.cross(a, b), a @ b
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)


def half(R):
    from scipy.spatial.transform import Rotation
    return Rotation.from_rotvec(Rotation.from_matrix(R).as_rotvec() / 2).as_matrix()


# Our own skeleton standing as theirs does: where each joint is then (AT), and how far it has turned from our rest (TURN). MOVE takes their shape there, bone by bone; nothing has to bend for that.
AT, TURN = {n: REST[B[n]].copy() for n in NAMES}, {n: np.eye(3) for n in NAMES}
MOVE = {n: (SIZE * np.eye(3), SHIFT) for n in NAMES}


def along(d, long, wide):
    d = unit(d)
    return wide * np.eye(3) + (long - wide) * np.outer(d, d)


for s in 'RL':
    for chain in (['arm', 'fore', 'hand'], ['leg', 'shin', 'foot']):
        for a, b in zip(chain, chain[1:]):
            a, b = a + s, b + s
            own, their = REST[B[b]] - REST[B[a]], SRC[b] - SRC[a]
            TURN[a] = turned(own, their)
            AT[b] = AT[a] + TURN[a] @ own
            wide = {'arm': 1.0, 'for': 1.03, 'leg': 1.0, 'shi': 1.04}[a[:3]]
            M = along(their, np.linalg.norm(own) / np.linalg.norm(their), wide)
            MOVE[a] = (M, AT[a] - M @ SRC[a])
    # Hands by the way the knuckles lie, fingers each by its own bones.
    def palm(J, h):
        y = unit(J[f'middle{s}1'] - h)
        z = J[f'index{s}1'] - J[f'pinky{s}1']
        z = unit(z - (z @ y) * y)
        return np.stack([np.cross(y, z), y, z], 1)
    mine = {n: REST[B[n]] for n in NAMES}
    hand = f'hand{s}'
    P, Q = palm(SRC, SRC[hand]), palm(mine, mine[hand])
    TURN[hand] = P @ Q.T
    k = np.mean([np.linalg.norm(mine[f'{f}{s}1'] - mine[hand]) / np.linalg.norm(SRC[f'{f}{s}1'] - SRC[hand]) for f in FINGERS[1:]])
    MOVE[hand] = (k * np.eye(3), AT[hand] - k * SRC[hand])
    for f in FINGERS:
        up = hand
        for i in (1, 2, 3):
            n = f'{f}{s}{i}'
            AT[n] = AT[up] + TURN[up] @ (REST[B[n]] - REST[B[up]])
            if i < 3:
                own, their = REST[B[f'{f}{s}{i + 1}']] - REST[B[n]], SRC[f'{f}{s}{i + 1}'] - SRC[n]
                TURN[n] = turned(TURN[hand] @ own, their) @ TURN[hand]
                M = along(their, np.linalg.norm(own) / np.linalg.norm(their), 1.12)
            else:
                TURN[n], M = TURN[f'{f}{s}2'], 1.1 * np.eye(3)
            MOVE[n] = (M, AT[n] - M @ SRC[n])
            up = n
    # Boots stay flat on the ground, as both of them stand, and point where our feet do.
    a, b = (REST[B[f'toe{s}']] - REST[B[f'foot{s}']])[[0, 2]], (SRC[f'toe{s}'] - SRC[f'foot{s}'])[[0, 2]]
    yaw = turned([a[0], 0, a[1]], [b[0], 0, b[1]])
    for n in ('foot', 'toe'):
        TURN[n + s] = yaw
    AT[f'toe{s}'] = AT[f'foot{s}'] + yaw @ (REST[B[f'toe{s}']] - REST[B[f'foot{s}']])
    sole = D['boots_7:co'][:, 1].min()
    MOVE[f'foot{s}'] = MOVE[f'toe{s}'] = (1.1 * np.eye(3), np.array([AT[f'foot{s}'][0], -.013, AT[f'foot{s}'][2]]) - 1.1 * np.array([SRC[f'foot{s}'][0], sole, SRC[f'foot{s}'][2]]))
    TURN[f'pit{s}'] = half(TURN[f'arm{s}'])
    AT[f'pit{s}'] = AT[f'arm{s}'] + TURN[f'pit{s}'] @ (REST[B[f'pit{s}']] - REST[B[f'arm{s}']])
AT, TURN = np.array([AT[n] for n in NAMES]), np.array([TURN[n] for n in NAMES])


def rested(p):
    """Undoes the bending from our rest to their stance exactly: whenever a soldier of ours stands like that, the cloth hangs as it was made."""
    top = np.argsort(-p['W'], axis=1)[:, 4:]
    W = p['W'].astype(float).copy()
    np.put_along_axis(W, top, 0, 1)
    W /= W.sum(1, keepdims=True)
    M = np.einsum('vb,bij->vij', W, TURN)
    t = np.einsum('vb,bi->vi', W, AT - np.einsum('bij,bj->bi', TURN, REST))
    back = np.linalg.inv(M)
    nor = np.einsum('vji,vj->vi', M, p['nor'])
    return p | dict(co=np.einsum('vij,vj->vi', back, p['co'] - t), nor=nor / (np.linalg.norm(nor, axis=1, keepdims=True) + 1e-9), W=W.astype(np.float32))


# Pictures. What is flat ground in the relief between the pieces is made flat, so that it does not leak into them.
def raw(tag, what, kind):
    return picture(f'{RAW}/op_{tag}_{what}_{kind}.png')


names = [str(n) for n in D['names']]
UNIFORM = [n for n in names if n.startswith('uniform')]
SHIRT, LEGS, PACK = ['uniform_75'], ['uniform_37', 'uniform_63'], ['uniform_41', 'uniform_57']
STRAPS, STEELS = ['uniform_59', 'uniform_57'], ['uniform_61']


def inked(list_, n=1024):
    ids = np.zeros((n, n), np.uint8)
    for x in list_:
        ids |= drawn((n, n), D[f'{x}:uv'] * n).astype(np.uint8)
    return ids > 0


_folds = None


def folds():
    """How far the cloth stands out of its own mesh, in texels."""
    global _folds
    if _folds is None:
        n = raw('tan', 'uniform', 'normal') * 2 - 1
        on = inked(UNIFORM)
        h = height(np.where(on[..., None], n, [0, 0, 1]))
        w = on.astype(np.float32)
        _folds = np.where(on, h - G(h * w, 30) / np.maximum(G(w, 30), 1e-3), 0)
    return _folds


def piece(name, n=1, deep=0, bones=None):
    """One of their objects, standing on our joints. Each triangle is cut into n * n that follow the round of it, and the folds painted on it are pushed out by `deep`."""
    tv, uv, nor, co, W0 = (D[f'{name}:{k}'] for k in ('tv', 'uv', 'nor', 'co', 'W'))
    W = np.zeros((len(co), len(BONES)))
    for b, i in THEIRS.items():
        if b in SAME:
            W[:, B[SAME[b]]] += W0[:, i]
    if bones:
        W[:] = 0
        W[:, B[bones]] = 1
    W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
    M, t = np.array([MOVE[n_][0] for n_ in NAMES]), np.array([MOVE[n_][1] for n_ in NAMES])
    lin_ = np.einsum('vb,bij->vij', W, M)
    y = np.einsum('vij,vj->vi', lin_, co) + W @ t
    nor = np.einsum('tcij,tcj->tci', np.linalg.inv(lin_)[tv].transpose(0, 1, 3, 2), nor)
    nor /= np.linalg.norm(nor, axis=-1, keepdims=True) + 1e-9
    # One normal for each place, whatever seams run through it: both sides of a seam have to move together.
    spot = np.unique(np.round(y, 5), axis=0, return_inverse=True)[1].ravel()
    T = y[tv]
    face = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
    N = np.zeros((spot.max() + 1, 3))
    for c in range(3):
        np.add.at(N, spot[tv[:, c]], face)
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
    N = N[spot][tv]
    # Curved triangles (Vlachos and others, 2001): ten points of each.
    ij = [(i, j) for i in range(n + 1) for j in range(n + 1 - i)]
    bc = np.array([(1 - (i + j) / n, i / n, j / n) for i, j in ij])
    at = {k: i for i, k in enumerate(ij)}
    small = np.array([(at[i, j], at[i + 1, j], at[i, j + 1]) for i, j in ij if i + j < n] + [(at[i + 1, j], at[i + 1, j + 1], at[i, j + 1]) for i, j in ij if i + j < n - 1])
    flat = np.einsum('kc,tci->tki', bc, T)
    if n > 1:
        pull = lambda a, b: (2 * T[:, a] + T[:, b] - ((T[:, b] - T[:, a]) * N[:, a]).sum(-1, keepdims=True) * N[:, a]) / 3
        b210, b120, b021, b012, b102, b201 = pull(0, 1), pull(1, 0), pull(1, 2), pull(2, 1), pull(2, 0), pull(0, 2)
        b111 = (b210 + b120 + b021 + b012 + b102 + b201) / 4 - T.sum(1) / 6
        u, v, w = (bc[None, :, c, None] for c in range(3))
        P = u ** 3 * T[:, :1] + v ** 3 * T[:, 1:2] + w ** 3 * T[:, 2:] + 3 * (u * u * v * b210[:, None] + u * v * v * b120[:, None] + v * v * w * b021[:, None] + v * w * w * b012[:, None] + u * w * w * b102[:, None] + u * u * w * b201[:, None]) + 6 * u * v * w * b111[:, None]
        flat = flat * .25 + P * .75
    mix = lambda a: np.einsum('kc,tci->tki', bc, a)
    UV, NN, NS, WW = mix(uv), mix(nor), mix(N), mix(W[tv])
    NN /= np.linalg.norm(NN, axis=-1, keepdims=True) + 1e-9
    NS /= np.linalg.norm(NS, axis=-1, keepdims=True) + 1e-9
    m = len(tv)
    out = dict(co=flat.reshape(-1, 3), nor=NN.reshape(-1, 3), uv=UV.reshape(-1, 2), W=WW.reshape(-1, len(BONES)))
    tri = (small[None] + np.arange(m)[:, None, None] * len(bc)).reshape(-1, 3)
    isle = np.repeat(islands(np.unique(np.c_[tv.ravel(), np.round(uv.reshape(-1, 2) * 8192)].astype(int), axis=0, return_inverse=True)[1].reshape(-1, 3)), len(bc))
    e, f = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]
    size = np.sqrt(np.linalg.norm(face, axis=1).sum() / np.abs(e[:, 0] * f[:, 1] - e[:, 1] * f[:, 0]).sum())
    if deep:
        h = map_coordinates(folds(), [out['uv'][:, 1] * 1024 - .5, out['uv'][:, 0] * 1024 - .5], order=1, mode='nearest') * size / 1024 * deep
        same = np.unique(np.round(out['co'], 5), axis=0, return_inverse=True)[1].ravel()
        h = (np.bincount(same, np.clip(h, -.009, .011)) / np.bincount(same))[same]
        # A hem's thin edge stays thin.
        out['co'] = out['co'] + NS.reshape(-1, 3) * h[:, None]
    if name in UNIFORM:
        # Cloth is on the first quarter of our sheet, what is worn over it on the third.
        out['uv'] = mix(moved(name, uv)).reshape(-1, 2)
        size /= layout('cloth' if name in CLOTHS else 'load')[1]
    rng_ = np.random.default_rng(len(tv))
    shift = rng_.uniform(-1, 1, (isle.max() + 1, 2))
    out['cuv'] = (out['uv'] - .5) * size + shift[isle]
    row = np.c_[np.round(out['co'] * 2e5), np.round(out['uv'] * 16384), np.round(out['nor'] * 60), isle].astype(int)
    _, first, inv = np.unique(row, axis=0, return_index=True, return_inverse=True)
    q = {k: v_[first] for k, v_ in out.items()}
    k = len(first)
    return q | dict(tri=inv.reshape(-1)[tri], isle=isle[first] + 20 * names.index(name), layer=np.full(k, SHEET), kind=np.zeros(k, int))


CLOTHS = SHIRT + LEGS
LOADS = [n for n in UNIFORM if n not in CLOTHS]
_layout = {}


def layout(which):
    """Their cloth and everything worn over it share one small picture. Each gets one of its own here: the pieces are laid out again, as large as they fit, by their true outlines."""
    if which in _layout:
        return _layout[which]
    from scipy.ndimage import binary_dilation, label
    from scipy.signal import fftconvolve
    names_ = dict(cloth=CLOTHS, load=LOADS)[which]
    lab, k = label(inked(names_), np.ones((3, 3)))
    parts_ = []
    for i in range(1, k + 1):
        y, x = np.nonzero(lab == i)
        if len(y) > 6:
            parts_.append((i, x.min(), y.min(), x.max() + 1, y.max() + 1))
    parts_.sort(key=lambda p: -(p[3] - p[1]) * (p[4] - p[2]))
    cell, n = 4, 256

    def packed(scale):
        free, out = np.ones((n, n), bool), {}
        for i, x0, y0, x1, y1 in parts_:
            w, h = int(np.ceil((x1 - x0) * scale / cell)) + 2, int(np.ceil((y1 - y0) * scale / cell)) + 2
            if w > n or h > n:
                return
            m = np.zeros((h, w), bool)
            y, x = np.nonzero(lab == i)
            m[((y - y0 + .5) * scale / cell).astype(int) + 1, ((x - x0 + .5) * scale / cell).astype(int) + 1] = True
            m = binary_dilation(m, np.ones((3, 3)))
            clash = fftconvolve((~free).astype(np.float32), m[::-1, ::-1].astype(np.float32), 'valid')
            ok = np.argwhere(clash < .5)
            if not len(ok):
                return
            r, c = ok[np.argmin(ok[:, 0] * 1.0 + ok[:, 1] * .35)]
            free[r:r + h, c:c + w] &= ~m
            out[i] = (x0, y0, (c + 1) * cell, (r + 1) * cell)
        return out
    best = None
    for scale in np.arange(1.9, .95, -.05):
        got = packed(scale)
        if got:
            best = scale, got
            break
    _layout[which] = (lab, *best)
    print(f'   {which}: {len(parts_)} pieces at {best[0]:.2f} times their size')
    return _layout[which]


def moved(name, uv):
    """Where a corner of theirs lies on our sheet, by triangles."""
    lab, k, at = layout('cloth' if name in CLOTHS else 'load')
    mid = np.clip((uv.mean(1) * 1024).astype(int), 0, 1023)
    who = lab[mid[:, 1], mid[:, 0]]
    lost = ~np.isin(who, list(at))
    if lost.any():
        ids = np.array(list(at))
        full = np.argwhere(np.isin(lab, ids))[::7]
        d = ((full[None] - mid[lost][:, None, ::-1]) ** 2).sum(-1)
        who[lost] = lab[tuple(full[d.argmin(1)].T)]
    g = np.array([at[i] for i in who], float)[:, None]
    return ((uv * 1024 - g[..., :2]) * k + g[..., 2:]) / 1024


def relaid(which, pictures_):
    """Their pictures, laid out like that and made larger without steps. `pictures_` must be filled out past the edges of the pieces."""
    from scipy.ndimage import distance_transform_edt
    lab, k, at = layout(which)
    who = np.zeros((1024, 1024), int)
    for i, (x0, y0, c, r) in at.items():
        ys, xs = np.nonzero(lab == i)
        a = np.zeros((int((ys.max() - y0 + 1) * k) + 2, int((xs.max() - x0 + 1) * k) + 2), bool)
        yy, xx = np.mgrid[:a.shape[0], :a.shape[1]]
        sy, sx = ((yy + .5) / k).astype(int) + y0, ((xx + .5) / k).astype(int) + x0
        a = lab[np.minimum(sy, 1023), np.minimum(sx, 1023)] == i
        part_ = who[r:r + a.shape[0], c:c + a.shape[1]]
        part_[a[:part_.shape[0], :part_.shape[1]]] = i
    on = who > 0
    near = tuple(distance_transform_edt(~on, return_distances=False, return_indices=True))
    who = who[near]
    G_ = np.zeros((who.max() + 1, 4))
    for i, g in at.items():
        G_[i] = g
    yy, xx = np.mgrid[:1024, :1024]
    sx, sy = (xx + .5 - G_[who][..., 2]) / k + G_[who][..., 0] - .5, (yy + .5 - G_[who][..., 3]) / k + G_[who][..., 1] - .5
    take = lambda a: map_coordinates(a, [sy, sx], order=3, mode='nearest')
    return on, [np.stack([take(a[..., c]) for c in range(a.shape[-1])], -1) if a.ndim == 3 else take(a) for a in pictures_]


def places(list_, n=1024):
    """For every spot on the sheet, where on the body it is, and how large a texel is there, in metres."""
    P, mm = np.full((n, n, 3), np.nan, np.float32), np.full((n, n), np.nan, np.float32)
    for name in list_:
        tv = D[f'{name}:tv']
        y, uv = piece_points(name)[tv], moved(name, D[f'{name}:uv']) * n - .5
        for T, t in zip(y, uv):
            x0, y0 = np.maximum(np.floor(t.min(0)).astype(int), 0)
            x1, y1 = np.minimum(np.ceil(t.max(0)).astype(int) + 1, n)
            e, f = t[1] - t[0], t[2] - t[0]
            det = e[0] * f[1] - e[1] * f[0]
            if abs(det) < 1e-9 or x1 <= x0 or y1 <= y0:
                continue
            gx, gy = np.meshgrid(np.arange(x0, x1) - t[0, 0], np.arange(y0, y1) - t[0, 1])
            u, v = (gx * f[1] - gy * f[0]) / det, (gy * e[0] - gx * e[1]) / det
            k = (u > -.02) & (v > -.02) & (u + v < 1.02)
            P[y0:y1, x0:x1][k] = (T[0] + u[..., None] * (T[1] - T[0]) + v[..., None] * (T[2] - T[0]))[k]
            mm[y0:y1, x0:x1][k] = np.sqrt(np.linalg.norm(np.cross(T[1] - T[0], T[2] - T[0])) / abs(det))
    return P, mm


def piece_points(name):
    """Where each corner of theirs is on us."""
    W0, W = D[f'{name}:W'], np.zeros((len(D[f'{name}:co']), len(BONES)))
    for b, i in THEIRS.items():
        if b in SAME:
            W[:, B[SAME[b]]] += W0[:, i]
    W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
    M, t = np.array([MOVE[n_][0] for n_ in NAMES]), np.array([MOVE[n_][1] for n_ in NAMES])
    return np.einsum('vij,vj->vi', np.einsum('vb,bij->vij', W, M), D[f'{name}:co']) + W @ t


def relief(h, mm):
    """Slopes of something a few millimetres high, to add to a picture of normals."""
    gy, gx = np.gradient(h, axis=0) / mm, np.gradient(h, axis=1) / mm
    return np.stack([-gx, gy], -1)


def ridge(x, wide, soft):
    """1 within `wide` of 0, falling off over `soft`."""
    return np.clip((wide + soft - np.abs(x)) / soft, 0, 1)


def put(p, q, dst=(0, 0, 1, 1)):
    return p | dict(uv=onto(q, dst)(p['uv']))


BOOT, GLOVE, POUCH, MAG = (0, 0, .5, .5), (.5, 0, 1, .5), (0, .5, .5, 1), (.5, .5, 1, 1)


def level(s, on, mid=1.):
    return s / max(float(np.median(s[on])), .02) * mid


def sheets():
    """Cloth, vest and webbing become light and shade, to be dyed by the shader. Boots and gloves keep their own colours."""
    from scipy.ndimage import distance_transform_edt
    n = raw('tan', 'uniform', 'normal') * 2 - 1
    lum, rough = lin(raw('dark', 'uniform', 'color')) @ np.float32([.3, .55, .15]), raw('dark', 'uniform', 'rough')[..., 1]
    cloth, steel, web = inked(SHIRT + LEGS), inked(STEELS), inked(STRAPS)
    on = inked(UNIFORM)
    n = np.where(on[..., None], n, [0, 0, 1])
    ids = np.where(steel, 4, np.where(web, 3, np.where(cloth, 1, 2))) * on
    near = tuple(distance_transform_edt(~on, return_distances=False, return_indices=True))
    n, lum, rough, ids = n[near], lum[near], rough[near], ids[near]
    deep = creases(n)
    h = folds()[near]
    # The valleys of the larger folds lie in shade, their backs catch the light.
    broad = np.exp(np.clip((G(h, 2) - G(h, 11)) * .022, -.35, .12))
    own = np.clip(lum / np.maximum(G(lum * on, 40)[near] / np.maximum(G(on.astype(np.float32), 40)[near], .05), .004), .45, 1.8)
    shade = np.clip(deep, .4, 1.25) ** .7 * broad
    grime = lambda s, k: np.clip(1 + k * (lambda a: a / a.std())(G(np.random.default_rng(3).normal(size=lum.shape).astype(np.float32), s, mode='wrap')), .6, 1.4)
    shade = np.where(ids == 1, shade * own ** .25, shade * own ** .4)
    for i, mid in ((1, 1.), (2, .92), (3, .7), (4, .8)):
        k = ids == i
        shade[k] = level(shade, k & on, mid)[k]
    for which, file in (('cloth', 'o0'), ('load', 'o2')):
        ink, (sh, sl, r) = relaid(which, [shade, n[..., :2], rough])
        kind = np.round(relaid_near(which, ids)).astype(int)
        P, mm = places(CLOTHS if which == 'cloth' else LOADS)
        full = ~np.isnan(mm)
        i = tuple(distance_transform_edt(~full, return_distances=False, return_indices=True))
        P, mm = P[i], mm[i]
        edge = distance_transform_edt(ink) * mm
        h, dark = tailored(which, kind, P, edge, mm)
        sl = sl / np.sqrt(np.maximum(1 - (sl ** 2).sum(-1, keepdims=True), .1)) * (.72 if which == 'cloth' else .9) + relief(h, mm)
        nn = np.concatenate([sl, np.ones((1024, 1024, 1))], -1)
        nn /= np.linalg.norm(nn, axis=-1, keepdims=True)
        sh = np.clip(sh, .15, 2) * dark * grime(22, .035) * grime(5, .02)
        rough_ = np.array([0, .88, .84, .78, .5])[kind] + np.clip(1 - dark, -.1, .1) * .5
        mask = np.stack([kind == 1, (kind == 2) | (kind == 3), kind == 4], -1).astype(np.float32)
        write(file, srgb(np.clip(sh, 0, 2)[..., None] * .5 * np.ones(3, np.float32)), nn * .5 + .5, rough_, mask)
    t = Tile('o1')
    none = np.zeros((1024, 1024, 3), np.float32)
    flat = lambda w: (lambda a: np.where(inked(w)[..., None], a * 2 - 1, [0, 0, 1]).astype(np.float32) * .5 + .5)
    b = lin(raw('tan', 'boots', 'color'))
    gray = (b @ np.float32([.3, .59, .11]))[..., None]
    # Darker and less yellow than they were: worn brown goes with every cloth.
    b = srgb((b * .55 + gray * .45) * np.float32([1.0, .97, .93]) * .52 * np.clip(creases(raw('tan', 'boots', 'normal') * 2 - 1), .5, 1.3)[..., None] ** .7)
    boots = ['boots_7', 'boots_9']
    t.lay((b, flat(boots)(raw('tan', 'boots', 'normal')), np.clip(raw('tan', 'boots', 'rough')[..., 1] * .3 + .6, 0, 1), none), BOOT)
    gloves = ['gloves_71', 'gloves_73']
    c = lin(raw('tan', 'gloves', 'color'))
    t.lay((srgb(c), flat(gloves)(raw('tan', 'gloves', 'normal')), np.clip(raw('tan', 'gloves', 'rough')[..., 1] * .5 + .38, 0, 1), none), GLOVE)
    a = raw('dark', 'pouch', 'color') @ np.float32([.3, .55, .15])
    pn = raw('dark', 'pouch', 'normal') * 2 - 1
    use = inked([x for x in names if x.startswith('pouch')])
    i = tuple(distance_transform_edt(~use, return_distances=False, return_indices=True))
    s = level(lin(a) ** .55 * np.clip(creases(pn), .4, 1.4), use, .8)[i]
    t.lay((srgb(np.clip(s, 0, 2)[..., None] * .5 * np.ones(3, np.float32)), pn[i] * .5 + .5, np.full((1024, 1024), .82, np.float32), np.stack([none[..., 0], none[..., 0] + 1, none[..., 0]], -1)), POUCH)
    t.lay(magazine(), MAG)
    t.save()


def relaid_near(which, ids):
    """Numbers cannot be mixed: each spot takes the nearest one."""
    planes = [relaid(which, [(ids == i).astype(np.float32)])[1][0] for i in range(1, 5)]
    return np.argmax(planes, 0) + 1


def tailored(which, kind, P, edge, mm):
    """What their picture is too small to show: hems with their stitches, and rows of webbing across the plates. Height in metres, and how light it is."""
    x, y, z = np.moveaxis(P, -1, 0)
    hem, far = (.007, .0015) if which == 'cloth' else (.0095, .002), None
    wide, seam = hem
    way = (x * 1.3 + y * 1.7 + z * 1.1) / .0042
    stitch = ridge(edge - wide, .0007, .0009) * (np.sin(way * 2 * np.pi) > -.35)
    groove = ridge(edge - wide, .0006, .0012)
    strong = .55 if which == 'cloth' else 1.
    h = (ridge(edge, wide * .75, .002) * .0007 - groove * .0006 + stitch * .0006) * strong * (kind < 3)
    dark = 1 - (groove * .4 - stitch * .34) * strong * (kind < 3)
    if which == 'load':
        # Webbing: strips an inch wide, sewn down every inch and a half.
        front = (z < -.05) & (np.abs(x) < .135) & (y > 1.243) & (y < 1.397)
        back = (z > .05) & (np.abs(x) < .135) & (y > 1.235) & (y < 1.36)
        sides = (np.abs(x) > .13) & (y > 1.10) & (y < 1.235)
        on = G(((front | back | sides) & (kind == 2)).astype(np.float32), 1.2)
        v, u = ((y - 1.0) / .0385) % 1, (np.where(sides, z, x) / .0385) % 1
        strip = ridge(v - .5, .30, .035)
        tack = ridge(u - .5, .035, .03)
        lift = strip * (1 - tack * .75) * on
        rib = np.sin(v * 2 * np.pi * 9) * strip * on
        h = h + lift * .0017 + rib * .00006
        lip = ridge(v - .5, .37, .03) * (1 - strip) * on
        dark = dark * (1 - lip * .6) * (1 - strip * on * .14) * (1 - tack * strip * on * .22)
    else:
        # Canvas shows its threads.
        h = h + np.random.default_rng(8).normal(size=h.shape) * .00003
    return h, dark


def magazine():
    """The picture of a magazine's end, drawn here: dark plastic with a row of ribs across it."""
    y = np.linspace(0, 1, 512)[:, None] * np.ones((1, 512))
    h = np.clip(np.abs(((y * 5) % 1) - .5) * 6 - 1, 0, 1) * (y > .15) * 3
    gy = np.gradient(G(h, 1.5), axis=0)
    n = np.stack([np.zeros_like(gy), gy, np.ones_like(gy)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    v = .028 * (.75 + G(h, 2) * .08)
    return srgb(v[..., None] * np.float32([1, 1, 1.04])), (n * .5 + .5).astype(np.float32), np.full((512, 512), .55, np.float32), np.zeros((512, 512, 3), np.float32)


def clothes(tuck=False):
    """Shirt and trousers with their folds, boots and gloves, on our joints."""
    body = put(join(*(piece(x, 3, 1.) for x in SHIRT + LEGS)), 0)
    if tuck:
        body = tucked(body)
    # Between arms and legs the shirt bends just as the things on top of it do, or they would part when somebody crouches.
    W = body['W'].astype(float)
    trunk = [B[n] for n in ('hips', 'waist', 'ribs', 'chest', 'legR', 'legL')]
    on = np.isin(body['isle'] // 20, [names.index(SHIRT[0])])
    much = W[np.ix_(on, trunk)].sum(1, keepdims=True)
    W[np.ix_(on, trunk)] = 0
    W[on] += much * torso(body['co'][on])
    body['W'] = W.astype(np.float32)
    there = rested(body)
    p = armpits(there | dict(there=body['co'], lit=body['nor']))
    body = rested(p | dict(co=p.pop('there'), nor=p.pop('lit')))
    boots = put(join(*(footed(x) for x in ('boots_7', 'boots_9'))), 1, BOOT)
    gloves = put(join(*(rested(piece(x, 2)) for x in ('gloves_71', 'gloves_73'))), 1, GLOVE)
    return body, boots, gloves


def footed(x):
    s = 'R' if D[f'{x}:co'][:, 0].mean() > 0 else 'L'
    p, q = piece(x, bones=f'foot{s}'), piece(x)
    # The leg of the boot bends with the shin.
    k = np.clip((p['co'][:, 1] - AT[B[f'foot{s}']][1] - .01) / .09, 0, 1)[:, None]
    p['W'] = (rigid(p['co'], f'foot{s}') * (1 - k) + rigid(p['co'], f'shin{s}') * k).astype(np.float32)
    toe = np.clip((AT[B[f'toe{s}']][2] + .01 - p['co'][:, 2]) / .03, 0, 1)[:, None]
    p['W'] = p['W'] * (1 - toe) + rigid(p['co'], f'toe{s}') * toe
    return rested(p)


def magazines(list_):
    """What looks out of an open pouch."""
    out = []
    for x in list_:
        co = piece(x)['co']
        lo = co[:, 1].min()
        rim = co[(co[:, 1] > lo + .09) & (co[:, 1] < lo + .15)]
        c = rim.mean(0)
        q = (rim - c)[:, [0, 2]]
        side = np.linalg.eigh(q.T @ q)[1][:, 1]
        side = np.array([side[0], 0, side[1]])
        ahead = np.cross(side, [0, 1, 0])
        ahead *= np.sign(ahead @ [c[0], 0, c[2] - .02])
        c = c - ahead * .003
        side = np.cross([0, 1, 0], ahead)
        # A box with its upper edges cut off: outline by height.
        w, d, top = .026, .0085, lo + .176
        rings = [(1, 1, lo + .1), (1, 1, top - .006), (.9, .78, top)]
        around_ = np.array([(-1, -.6), (-.85, -1), (.85, -1), (1, -.6), (1, .6), (.85, 1), (-.85, 1), (-1, .6)])
        for a, b in zip(rings, rings[1:]):
            for i in range(8):
                j = (i + 1) % 8
                P = np.array([c * [1, 0, 1] + [0, r[2], 0] + side * around_[k][0] * w * r[0] + ahead * around_[k][1] * d * r[1] for r, k in ((a, i), (a, j), (b, j), (b, i))])
                out.append((P, [(i / 8, 1 if r is a else .1 if r is rings[1] and b is rings[2] else .1) for r in (a, a, b, b)]))
        r = rings[-1]
        cap_ = np.array([c * [1, 0, 1] + [0, r[2], 0] + side * k[0] * w * r[0] + ahead * k[1] * d * r[1] for k in around_])
        for i in range(1, 7, 2):
            out.append((cap_[[0, i, i + 1, min(i + 2, 7)]], [(.5, .05)] * 4))
    co = np.concatenate([P for P, _ in out])
    uv = np.concatenate([np.array(u, float) for _, u in out])
    uv[:, 0] = np.tile([0, .25, .25, 0], len(out)) + .3
    n = len(out)
    tri = (np.array([[0, 1, 2], [0, 2, 3]])[None] + 4 * np.arange(n)[:, None, None]).reshape(-1, 3)
    T = co[tri]
    f = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
    f = (f[::2] + f[1::2])
    nor = np.repeat(f / (np.linalg.norm(f, axis=1, keepdims=True) + 1e-12), 4, 0)
    mid = np.repeat(np.concatenate([P.mean(0, keepdims=True) for P, _ in out]), 4, 0)
    heart = np.repeat([piece(x)['co'].mean(0) for x in list_], len(co) // len(list_), 0)
    bad = ((nor * (mid - heart)).sum(1) < 0).reshape(-1, 4)[:, 0]
    tri[np.repeat(bad, 2)] = tri[np.repeat(bad, 2)][:, ::-1]
    nor[np.repeat(bad, 4)] *= -1
    k = len(co)
    return put(dict(co=co, nor=nor, uv=uv, cuv=uv * .05, W=np.zeros((k, len(BONES)), np.float32), tri=tri, layer=np.full(k, SHEET), kind=np.zeros(k, int), isle=np.full(k, 700)), 1, MAG)


def whole(p):
    """A pouch hangs on the body as one thing: every part of it bends like its middle."""
    return p | dict(W=np.repeat(torso(p['co'].mean(0)[None]), len(p['co']), 0))


def sewn_on(body, s, far, size, cell):
    """A badge on one sleeve, `far` down from the shoulder on the outside. Finds its place on the sheet by itself."""
    a, b = REST[B[f'arm{s}']], REST[B[f'fore{s}']]
    d, k = unit(b - a), 1 if s == 'R' else -1
    out = unit(np.array([k, .9, 0]) - d * (np.array([k, .9, 0]) @ d))
    ahead = np.cross(out, d)
    co, tri = body['co'], body['tri']
    arm_ = tri[(body['W'][tri][..., [B[f'arm{s}'], B[f'fore{s}'], B[f'clav{s}'], B[f'pit{s}']]].sum(-1) > .5).all(1)]
    q = co[arm_].mean(1) - a
    down, side, up = q @ d, q @ ahead, q @ out
    near = (np.abs(down - far) < size * .7) & (np.abs(side) < size * .7) & (up > .02)
    uv = body['uv'] * 1932
    c = np.argmin((down - far) ** 2 + side ** 2 + (up < .02))
    X = np.c_[down[near] - far, side[near], np.ones(near.sum())]
    M = np.linalg.lstsq(X, uv[arm_[near]].mean(1), rcond=None)[0]
    mm = np.linalg.norm(M[0])
    y = M[0] / mm
    # To somebody who looks at it, its right side is the soldier's front on the right arm, and the back on the left.
    x = np.array([y[1], -y[0]])
    flip = np.sign(M[1] @ x * k) or 1
    use = body | dict(tri=arm_[(np.abs(down - far) < size * 1.4) & (np.abs(side) < size * 1.4) & (up > 0)])
    return badge(use, (*M[2], size * mm * flip, size * mm, np.degrees(np.arctan2(x[1], x[0]))), cell)


POUCHES = [n for n in names if n.startswith('pouch')]
VEST_ = ['uniform_43', 'uniform_45', 'uniform_47', 'uniform_49']
COLLAR = ['uniform_65', 'uniform_67', 'uniform_69']
# The arms carry the badges where their own velcro is, in pixels of the picture, 1932 across.
SPOTS = None


def heavy():
    body, boots, gloves = clothes()
    gear = []
    for x in VEST_ + COLLAR:
        p = put(piece(x, 2, .8), 2)
        gear.append(p | dict(W=torso(p['co'])))
    back = stands(join(*gear))
    gear.append(strings(False))
    for x in ('uniform_51', 'uniform_53', 'uniform_55', 'uniform_39'):
        gear.append(whole(put(piece(x), 2)))
    for x in POUCHES:
        gear += [whole(put(piece(x), 1, POUCH)), whole(magazines([x]))]
    return body, boots, gloves, join(*gear), back


def strings(on_pack):
    """Straps and buckles. Each of their three pieces is made of some on the vest and some round the small pack, which stand out further than any back."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    p = join(*[put(piece(x), 2) for x in STRAPS + STEELS])
    _, at = np.unique(p['co'].round(4), axis=0, return_inverse=True)
    t, n = at.reshape(-1)[p['tri']], at.max() + 1
    _, of = connected_components(coo_matrix((np.ones(len(t) * 2), (t[:, [0, 1]].T.ravel(), t[:, 1:].T.ravel())), shape=(n, n)), directed=False)
    near = np.full(of.max() + 1, 9.)
    np.minimum.at(near, of[at.reshape(-1)], p['co'][:, 2])
    far = near[of[at.reshape(-1)]] > .215
    used, tri = np.unique(p['tri'][far[p['tri'][:, 0]] == on_pack], return_inverse=True)
    p = {k: v[used] for k, v in p.items() if k != 'tri'} | dict(tri=tri.reshape(-1, 3))
    return p | dict(W=torso(p['co']))


def small_pack():
    """The little pack low on the back. Fits over every outfit."""
    p = join(put(piece('uniform_41', 2, .6), 2), strings(True))
    p['W'] = torso(p['co'] * [1, 0, 0] + [0, 1.2, .15])
    # wardrobe.ts moves it out from .176 by as much as the back of what is worn stands out. What is soft gives way a little.
    p['co'] = p['co'] - [0, 0, float(np.quantile(p['co'][:, 2], .02)) - .165]
    done('pack4', p, 1500, cover=False)


def stands(p):
    """How far a back stands out where packs sit, by its surface: pack.py goes by corners, and most of ours are not there."""
    q = dense(p)
    return np.array(round(float(np.quantile(q[(np.abs(q[:, 0]) < .1) & (np.abs(q[:, 1] - 1.25) < .17) & (q[:, 2] > .05), 2], .95)), 3))


def raider():
    """A combat shirt tucked in under a plate carrier and belt of the free kit."""
    body, boots, gloves = clothes(True)
    gear = []
    for name in ('carrier', 'belt'):
        p = worn(name)
        gear.append(p | dict(W=torso(p['co'])))
    gear.append(buckle(gear[1]['co']))
    under = np.concatenate([dense(p) for p in [body] + gear])
    gear += [hung(*p, under) for p in [('radio', -.155, 1.2, -28, .8), ('util', -.2, .965, -80, .8), ('dump', -.15, .93, -150, .75), ('med', .13, .965, 150, .8), ('holster', .215, .92, 90, .9)]]
    # Three of their open pouches side by side on the plate.
    for x, yaw in ((-.078, -6), (0, 0), (.078, 6)):
        gear += moulded(x, 1.165, yaw, under)
    return body, boots, gloves, join(*gear), stands(gear[0])


def buckle(belt):
    """Closes the belt in front, which is open there: a strip of webbing with a plate of black steel on it."""
    near = belt[(belt[:, 2] < -.1) & (np.abs(belt[:, 0]) < .1)]
    y0, out = (near[:, 1].min() + near[:, 1].max()) / 2, near[:, 2].min()
    parts_ = []
    for w, h, z, uv, where_ in ((.075, .016, .003, (.3, .05, .32, .09), MAG), (.028, .021, -.006, (.3, .02, .6, .1), MAG)):
        X = np.linspace(-w, w, 7)
        prof = [(-h, .006), (-h * .86, 0), (h * .86, 0), (h, .006)]
        co = np.array([[x, y0 + y, out + z + d + .9 * x * x + (.006 if abs(x) == w else 0)] for y, d in prof for x in X])
        q = np.arange(len(co)).reshape(4, 7)
        tri = np.concatenate([np.stack([q[:-1, :-1], q[1:, 1:], q[1:, :-1]], -1).reshape(-1, 3), np.stack([q[:-1, :-1], q[:-1, 1:], q[1:, 1:]], -1).reshape(-1, 3)])
        T = co[tri]
        if np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])[:, 2].sum() > 0:
            tri = tri[:, ::-1]
        nor = np.stack([co[:, 0] * 1.8, np.repeat([-.7, -.15, .15, .7], 7), -np.ones(28)], -1)
        nor /= np.linalg.norm(nor, axis=1, keepdims=True)
        st = np.stack([np.tile(np.linspace(uv[0], uv[2], 7), 4), np.repeat(np.linspace(uv[1], uv[3], 4), 7)], -1)
        parts_.append(put(dict(co=co, nor=nor, uv=st, cuv=st * .1, W=torso(co), tri=tri, layer=np.full(28, SHEET), kind=np.zeros(28, int), isle=np.full(28, 701)), 1, where_))
    return join(*parts_)


def moulded(x, y, yaw, on):
    """One of their open pouches with its magazine, hung somewhere else."""
    a, m = put(piece(POUCHES[0]), 1, POUCH), magazines([POUCHES[0]])
    co = a['co']
    lo = co[:, 1].min()
    low = co[co[:, 1] < lo + .12]
    q = (low - low.mean(0))[:, [0, 2]]
    side = np.linalg.eigh(q.T @ q)[1][:, 1]
    side = np.array([side[0], 0, side[1]]) * np.sign(side[0])
    back = np.cross(side, [0, 1, 0])
    back *= np.sign(back[2])
    c = np.array([low[:, 0].mean(), (lo + lo + .16) / 2, low[:, 2].mean()])
    r = np.radians(yaw)
    right, behind = np.array([np.cos(r), 0, np.sin(r)]), np.array([-np.sin(r), 0, np.cos(r)])
    turn = np.outer(right, side) + np.outer([0, .88, 0], [0, 1, 0]) + np.outer(behind, back) * .9
    near = on[(np.abs(on[:, 0] - x) < .035) & (np.abs(on[:, 1] - y) < .07) & (on[:, 2] < 0)]
    flat = np.quantile(near[:, 2], .06)
    depth = np.quantile((low - c) @ back, .97) * .9
    out = []
    for p in (a, m):
        p = dict(p)
        p['co'] = (p['co'] - c) @ turn.T + [x, y, flat - depth + .002]
        n = p['nor'] @ turn.T
        p['nor'] = n / np.linalg.norm(n, axis=1, keepdims=True)
        p['W'] = np.repeat(torso(np.array([[x, y, flat]])), len(p['co']), 0)
        out.append(p)
    return out


def tucked(p):
    """The long jacket becomes a shirt worn inside the trousers: slimmer, and nothing of it below the belt."""
    co, W = p['co'], p['W']
    body = 1 - np.clip(W[:, [B[n + s] for n in ('arm', 'fore', 'hand', 'leg', 'shin') for s in 'RL']].sum(1) * 1.6, 0, 1)
    shirt_ = p['isle'] // 20 == names.index(SHIRT[0])
    low = np.clip((1.13 - co[:, 1]) / .1, 0, 1)
    k = (1 - .045 - .06 * low * low * (3 - 2 * low)) * np.ones(len(co))
    k = np.where(shirt_, 1 + (k - 1) * body, 1)[:, None]
    hips = ~shirt_ & (co[:, 1] > .8)
    k[hips, 0] = 1 - .07 * np.clip((co[hips, 1] - .8) / .12, 0, 1)
    # No throat guard here, so the collar closes higher up.
    up = .034 * np.clip((co[:, 1] - 1.5) / .05, 0, 1) * np.clip(.4 - co[:, 2] / .06, 0, 1) * shirt_ * (np.abs(co[:, 0]) < .1)
    p['co'] = np.stack([co[:, 0] * k[:, 0], co[:, 1] + up, (co[:, 2] - .005) * k[:, 0] + .005], -1)
    # Cut closer to arms and legs as well.
    for s in 'RL':
        for a, b, thin in ((f'arm{s}', f'fore{s}', .9), (f'fore{s}', f'hand{s}', .93), (f'leg{s}', f'shin{s}', .93), (f'shin{s}', f'foot{s}', .95)):
            at, d = AT[B[a]], unit(AT[B[b]] - AT[B[a]])
            q = p['co'] - at
            p['co'] = p['co'] - (q - (q @ d)[:, None] * d) * (1 - thin) * W[:, [B[a]]]
    p['co'] = under_plates(p['co'], body)
    return keep(p, ~((co[:, 1] < .965) & shirt_)[p['tri']].all(1))


def under_plates(co, body):
    """The carrier was cut for the shirt of the other outfits. Wherever this one stands out further it is pressed down to that, as it would be by the weight."""
    shirt()
    give = lambda over_: np.where(over_ > 0, over_ * .88, 0)
    x, out = np.abs(co[:, 0]), co.copy()
    f, b = np.interp(co[:, 1], cut.HIGH, cut.FRONT), np.interp(co[:, 1], cut.HIGH, cut.BACK)
    k = np.clip((.2 - x) / .04, 0, 1) * np.clip((co[:, 1] - .9) / .03, 0, 1) * np.clip((1.45 - co[:, 1]) / .04, 0, 1)
    out[:, 2] += k * give(f + .002 - co[:, 2]) - k * give(co[:, 2] - b + .002)
    a, r = cut.angles(out)
    i, j = np.interp(x, cut.ACROSS, np.arange(len(cut.ACROSS))), np.interp(a, cut.ROUNDS, np.arange(len(cut.ROUNDS)))
    far = map_coordinates(cut.SHOULDER, [i, j], order=1, mode='nearest') + .001
    # Neither the collar nor the sleeve.
    k = np.clip((x - .062) / .02, 0, 1) * np.clip((.33 - x) / .09, 0, 1) * np.clip((co[:, 1] - 1.3) / .06, 0, 1) * np.maximum(np.clip(body * 2, 0, 1), np.clip((co[:, 1] - 1.4) / .05, 0, 1))
    new = r - k * give(r - far)
    out[:, 1:] = cut.MIDDLE + (out[:, 1:] - cut.MIDDLE) * (new / np.maximum(r, 1e-6))[:, None]
    # Beside the strap the sleeve would stand up in a peak.
    out[:, 1] -= .022 * np.exp(-((x - .2) / .07) ** 2) * np.clip((out[:, 1] - 1.4) / .05, 0, 1)
    return out


def helmet():
    """The cut-off helmet with its headset. The shell wears the camouflage, pads and rails the gear's colour."""
    n_ = 'helmet_11'
    eye = np.array([0, .765, -.005])
    co, uv, nor, tv = D[f'{n_}:co'] - eye, D[f'{n_}:uv'], D[f'{n_}:nor'], D[f'{n_}:tv']
    c, label = lin(raw('tan', 'helmet', 'color')), np.zeros((1024, 1024), bool)
    # The maker's sign and the label on the headset.
    label[888:920, 684:768] = label[920:952, 688:720] = True
    c = np.where(label[..., None], .025, c)
    wide = np.stack([G(c[..., k], 3) for k in range(3)], -1)
    shell = (wide[..., 1] > wide[..., 0] * 1.12) & (wide[..., 2] > wide[..., 0] * .55)
    mid = np.clip((uv.mean(1) * 1024).astype(int), 0, 1023)
    hard = shell[mid[:, 1], mid[:, 0]]
    co = fitted(co, tv[hard], 1.12, .013, (0, 0, 0), low=.1)(co)
    flat = tv.reshape(-1)
    T = co[tv]
    e, f = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]
    size = np.sqrt(np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1).sum() / np.abs(e[:, 0] * f[:, 1] - e[:, 1] * f[:, 0]).sum())
    row = np.c_[flat, np.round(uv.reshape(-1, 2) * 16384), np.round(nor.reshape(-1, 3) * 40)].astype(int)
    _, first, inv = np.unique(row, axis=0, return_index=True, return_inverse=True)
    m, u = len(first), uv.reshape(-1, 2)[first]
    done('head10', dict(co=co[flat[first]], nor=nor.reshape(-1, 3)[first], uv=onto(3)(u), cuv=u * size, W=rigid(co[flat[first]], 'head'), tri=inv.reshape(-1, 3), layer=np.full(m, SHEET), kind=np.zeros(m, int), isle=np.zeros(m, int)), 4200, loose=np.array(2.5))
    from scipy.ndimage import distance_transform_edt, label as ndlabel
    on = inked([n_])
    i = tuple(distance_transform_edt(~on, return_distances=False, return_indices=True))
    n = np.where(on[..., None], raw('tan', 'helmet', 'normal') * 2 - 1, [0, 0, 1])
    n = np.where(label[..., None], [0, 0, 1], n)[i]
    c, shell, rough = c[i], shell[i], raw('tan', 'helmet', 'rough')[..., 1][i]
    gray = c @ np.float32([.3, .59, .11])
    deep = np.clip(creases(n), .45, 1.35)
    spots, _ = ndlabel(shell)
    shell &= np.bincount(spots.ravel())[spots] > 400
    pads = ~shell & (G(gray, 4) > .05)
    shade = np.ones_like(gray)
    for k, mid_ in ((shell, 1.), (pads, .95)):
        shade[k] = np.clip(level(np.clip(gray, .02, .2) ** .2 * deep ** .9, k & on, mid_), 0, 1.15)[k]
    own = np.clip(gray, 0, .06)[..., None] * np.float32([1, 1, 1.03]) * deep[..., None]
    dyed = shell | pads
    colour = srgb(np.where(dyed[..., None], np.clip(shade, 0, 2)[..., None] * .5, own))
    # Masks are kept at half the size. They reach a little past what is light, or a pale line would show along every edge.
    past, near = distance_transform_edt(~dyed, return_indices=True)
    wide = lambda m: np.where(past < 5, m[tuple(near)], False)
    mask = np.stack([wide(shell), np.zeros_like(shell), wide(pads)], -1).astype(np.float32)
    write('o3', colour, n * .5 + .5, np.clip(np.where(shell, .72, .55 + rough * .25), 0, 1).astype(np.float32), mask)


def outfits(only):
    for i, make in ((4, heavy), (5, raider)):
        if only and str(i) not in only:
            continue
        *bodies, gear, back = make()
        badges = [sewn_on(bodies[0], 'R', .105, .088, (0, 0, .5, 1)), sewn_on(bodies[0], 'L', .105, .088, (.5, 0, .375, .75))]
        names_ = [tape(gear, *at, (.5, .75, .5, .25)) for at in (((1.372, True), (1.43, False)) if i == 4 else ((1.397, True), (1.37, False)))]
        body = join(*bodies)
        body['band'] = band(body)
        for e in (gear, *badges, *names_):
            e['band'] = np.zeros(len(e['co']))
        save(f'kit{i}', join(body, gear, *badges, *names_), skin=np.load(f'{MADE}/skin1.npy'), most=np.array(14500), loose=np.array(1.6), back=back)
    if not only or '4' in only:
        small_pack()


if __name__ == '__main__':
    only = sys.argv[3:]
    if not only or 'sheets' in only:
        sheets()
    if not only or 'helmet' in only:
        helmet()
    outfits(only)
