"""How the clothes are cut: a waist, trousers with two legs, a shirt tucked in, and cloth that is round and bends softly. kits.py and heads.py call this.

Nothing here moves a joint. Everything works on the pose the people stand in, arms held out."""
import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.sparse import coo_matrix

from common import *

ARM = [B[f'{n}{s}'] for s in 'RL' for n in ('arm', 'fore', 'hand')] + [B[f'{f}{s}{k}'] for s in 'RL' for f in FINGERS for k in (1, 2, 3)]
soft = lambda lo, hi, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - lo) / (hi - lo), 0, 1))
curve = lambda pairs: (lambda p: lambda y: p(np.clip(y, pairs[0][0], pairs[-1][0])))(PchipInterpolator(*zip(*pairs)))
# How wide and how deep the trunk is at each height, against the scan. The scan is as wide at the waist as at the chest.
WIDE = curve([(.80, .93), (.88, .915), (.94, .88), (1.0, .85), (1.06, .84), (1.12, .855), (1.20, .90), (1.28, .955), (1.36, 1.0)])
DEEP = curve([(.80, .92), (.88, .885), (.94, .85), (1.0, .82), (1.06, .81), (1.12, .825), (1.20, .865), (1.28, .90), (1.36, .93), (1.46, .965), (1.54, 1.0)])
HEART = -.008
# How thick each leg is about its own bones.
LEG = curve([(.14, 1.0), (.21, .95), (.30, .87), (.40, .85), (.47, .88), (.52, .89), (.60, .86), (.72, .855), (.82, .90), (.90, 1.0)])
# The trousers' upper edge and the shirt's lower one, both behind the belt.
WAIST, TUCK = .998, .93


def bent(co, nor, go, h=1e-4):
    """Moves corners by `go` and turns their normals with the ground they stand on."""
    J = np.stack([(go(co + d) - go(co - d)) / (2 * h) for d in np.eye(3) * h], -1)
    a, b, c = J[..., 0], J[..., 1], J[..., 2]
    n = np.cross(b, c) * nor[:, :1] + np.cross(c, a) * nor[:, 1:2] + np.cross(a, b) * nor[:, 2:]
    n *= np.where((np.cross(a, b) * c).sum(-1) < 0, -1, 1)[:, None]
    return go(co), n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)


def cut(p, trousers=False):
    """Brings one piece of clothing into shape. Hands and boots stay as they are."""
    arm = p['W'][:, ARM].sum(1)
    free = 1 - soft(0, .7, arm)
    top = None
    if trousers:
        # Their upper edge runs up and down where a shirt used to hang over it. It is drawn up to one height all round.
        phi = np.arctan2(p['co'][:, 0], -(p['co'][:, 2] - HEART))
        cells = np.linspace(-np.pi, np.pi, 25)
        i = np.clip(np.digitize(phi, cells) - 1, 0, 23)
        most = np.array([p['co'][i == k, 1].max(initial=.9) for k in range(24)])
        most = np.minimum(np.maximum(most, .9), 1.01)
        mid = (cells[1:] + cells[:-1]) / 2
        top = lambda a: np.interp(a, np.r_[mid - 2 * np.pi, mid, mid + 2 * np.pi], np.tile(most, 3))

    def go(q):
        x, y, z = q.T
        if top is not None:
            t = top(np.arctan2(x, -(z - HEART)))
            y = np.where(y > .86, .86 + (y - .86) * (WAIST - .86) / (t - .86), y)
        kx, kz = WIDE(y), DEEP(y)
        if top is None:
            # What is tucked in lies inside.
            inside = 1 - .22 * (1 - soft(.935, 1.02, y))
            kx, kz = kx * inside, kz * inside
        kx, kz = 1 + (kx - 1) * free, 1 + (kz - 1) * free
        x, z = x * kx, HEART + (z - HEART) * kz
        if top is not None:
            k, at = LEG(y), [np.interp(y, [REST[B[b]][1] for b in ('footR', 'shinR', 'legR')], [REST[B[b]][i] for b in ('footR', 'shinR', 'legR')]) for i in (0, 2)]
            x = x + (k - 1) * (x - np.clip(x / .03, -1, 1) * at[0])
            z = z + (k - 1) * (z - at[1])
        return np.stack([x, y, z], -1)
    p['co'], p['nor'] = bent(p['co'], p['nor'], go)
    return p


def places(p):
    """Corners that stand in the same place have the same number, whatever picture they show."""
    return np.unique(np.round(p['co'] * 2e4).astype(int), axis=0, return_inverse=True)[1].ravel()


def longer(p, to, near, alone=False):
    """Draws an open edge on, up or down to the height `to`, where it lies between there and the height `near`. `alone`: only where the piece itself does not go on below it."""
    at = places(p)
    v = p['tri'][:, [[0, 1], [1, 2], [2, 0]]].reshape(-1, 2)
    e = at[v]
    n = at.max() + 1
    y = p['co'][v][..., 1]
    on = ~np.isin(e[:, 0] * n + e[:, 1], e[:, 1] * n + e[:, 0]) & (y.max(1) < max(to, near)) & (y.min(1) > min(to, near))
    if alone:
        turn = lambda c: np.arctan2(c[..., 0], -c[..., 2])
        mine, all_ = p['co'][v[on]].mean(1), p['co'][np.unique(p['tri'])]
        d = np.abs((turn(all_)[None] - turn(mine)[:, None] + np.pi) % (2 * np.pi) - np.pi) < .1
        on[on] = ~(d & ((mine[:, None, 1] - all_[None, :, 1]) * np.sign(near - to) > .008)).any(1)
    a, b = v[on].T
    c, m = len(p['co']), len(a)
    out = {k: np.concatenate([w, w[a], w[b]]) for k, w in p.items() if k != 'tri'}
    out['co'][c:, 1] = to
    i = np.arange(m) + c
    out['tri'] = np.concatenate([p['tri'], np.stack([b, a, i], -1), np.stack([b, i, i + m], -1)])
    return out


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


def finer(p, long, round_=.8, times=3):
    """More triangles where they are seen, and on the curve the corners around them describe instead of on the flat between them. `long` is how long an edge may be, for each corner."""
    p = dict(p, long=np.asarray(long, float))
    for _ in range(times):
        at = places(p)
        n = at.max() + 1
        T, K = p['co'][p['tri']], at[p['tri']]
        face = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
        N = np.stack([np.bincount(K.ravel(), np.repeat(face[:, i], 3), n) for i in range(3)], -1)
        N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-15
        old = len(p['co'])
        co, lim = p['co'], p['long']
        q = halved(p, lambda a, b: np.linalg.norm(co[a] - co[b], axis=-1) > np.minimum(lim[a], lim[b]))
        # The pairs again, in the order halved() made them.
        e = np.sort(p['tri'][:, [[0, 1], [1, 2], [2, 0]]], axis=2)
        on = np.linalg.norm(co[e[..., 0]] - co[e[..., 1]], axis=-1) > np.minimum(lim[e[..., 0]], lim[e[..., 1]])
        a, b = np.unique(e[on], axis=0).T
        m, na, nb = (co[a] + co[b]) / 2, N[at[a]], N[at[b]]
        up = (((co[a] - m) * na).sum(1, keepdims=True) * na + ((co[b] - m) * nb).sum(1, keepdims=True) * nb) / 2
        # Over a hard edge, like the flap of a pocket, there is no curve.
        k = round_ * soft(.15, .6, (na * nb).sum(1))[:, None]
        far = .22 * np.linalg.norm(co[a] - co[b], axis=1, keepdims=True)
        q['co'][old:] = m + up * k * np.minimum(1, far / (np.linalg.norm(up, axis=1, keepdims=True) + 1e-9))
        p = q
        if not on.any():
            break
    del p['long']
    return p


def eased(p, on, times=5):
    """Lets the hold of each bone fade into the next one, so an elbow bends over a hand's breadth instead of at one line. `on`: how much of it each corner takes part in."""
    at = places(p)
    n = at.max() + 1
    K = at[p['tri']]
    e = np.unique(np.sort(np.r_[K[:, :2], K[:, 1:], K[:, [0, 2]]], axis=1), axis=0)
    e = e[e[:, 0] != e[:, 1]]
    A = coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (n, n)).tocsr()
    many = np.maximum(np.asarray(A.sum(1)), 1)
    one = np.bincount(at, minlength=n)[:, None]
    W = np.stack([np.bincount(at, p['W'][:, i], n) for i in range(p['W'].shape[1])], -1) / one
    k = (np.bincount(at, on, n) / one[:, 0])[:, None] * .5
    for _ in range(times):
        W = W * (1 - k) + (A @ W) / many * k
    W = W[at]
    p['W'] = (W / W.sum(1, keepdims=True)).astype(np.float32)
    return p


def ribbon(path, out, wide, thick, place, layer, across=None, sides=True):
    """A band of webbing along a path: `out` is up from the body at each point. `place` takes how far along (metres), and 0 to 1 across."""
    path, out = np.asarray(path, float), np.asarray(out, float)
    go = np.gradient(path, axis=0)
    go /= np.linalg.norm(go, axis=1, keepdims=True)
    out = out - (out * go).sum(1, keepdims=True) * go
    out /= np.linalg.norm(out, axis=1, keepdims=True)
    side = np.cross(go, out)
    wide, thick = np.broadcast_to(wide, len(path)), np.broadcast_to(thick, len(path))
    run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]
    co, nor, uv, s = [], [], [], []
    # Its edges roll down to the cloth.
    rows = ((-.5, 0, .25, .02), (-.44, .8, .75, .08), (0, 1, 1, .5), (.44, .8, .75, .92), (.5, 0, .25, .98))
    for x, up, lie, v in rows:
        co.append(path + side * (x * wide)[:, None] + out * (up * thick)[:, None])
        nor.append(out * lie + side * np.sign(x) * (1 - lie))
        uv.append(place(run, v))
    m, n = len(rows), len(path)
    q = np.arange(m * n).reshape(m, n)
    a, b, c, d = q[:-1, :-1], q[1:, :-1], q[1:, 1:], q[:-1, 1:]
    tri = np.concatenate([np.stack([a, b, c], -1).reshape(-1, 3), np.stack([a, c, d], -1).reshape(-1, 3)])
    co, nor, uv = np.concatenate(co), np.concatenate(nor), np.concatenate(uv)
    nor /= np.linalg.norm(nor, axis=1, keepdims=True)
    T = co[tri]
    if ((np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]) * nor[tri].sum(1)).sum(1) < 0).mean() > .5:
        tri = tri[:, ::-1]
    k = len(co)
    return dict(co=co, nor=nor, uv=uv, cuv=np.stack([np.tile(run, m), np.repeat([r[0] for r in rows], n) * np.tile(wide, m)], -1), W=np.zeros((k, len(BONES)), np.float32), tri=tri, layer=np.full(k, layer), kind=np.zeros(k, int), isle=np.full(k, 810))
