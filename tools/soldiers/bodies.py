"""Operators, step 3. Four more outlines: bare arms with ink on them, plates from neck to knee, a ragged wrap, and a field jacket with its hood down. Cloth, boots and gloves are the operator's (operators.py), the arms are a scan's, and everything else is made here.

uv run --with numpy,scipy,pillow python3 -I tools/soldiers/bodies.py <assets folder> <scratch folder> [arms plates rags hood 0 2 5 6 7]
Needs what kits.py, heads.py, armour.py and operators.py made; the hood also what gear.py made.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from operators import *
from kits import ARM, WEB, knees, laid, ring, stiff as on_plates
from shape import eased, finer, ribbon, soft
import ink as I

LAYER = 12
# Who has his sleeves short, and where his bare arms are in his picture: left, top, right, bottom.
BARE = 'Police_Male_04'
SPOTS_ = {'R': (.004, .610, .272, .832), 'L': (.728, .610, .996, .832)}
HALVES = {'R': (0, 0, .5, 1), 'L': (.5, 0, 1, 1)}


def sliced(p, far, most):
    """What of it lies where `far`, a number for each corner, is below `most`: cut clean, and not by whole triangles."""
    names_ = [k for k in p if k != 'tri']
    keep_, t = far < most, p['tri']
    full, some = keep_[t].all(1), keep_[t].any(1) & ~keep_[t].all(1)
    out, n = {k: [p[k]] for k in names_}, len(far)
    tris = [t[full]]
    for a in t[some]:
        poly = []
        for i in range(3):
            x, y = a[i], a[(i + 1) % 3]
            if keep_[x]:
                poly.append(x)
            if keep_[x] != keep_[y]:
                k = (most - far[x]) / (far[y] - far[x])
                for q in names_:
                    v = p[q]
                    out[q].append((v[x] + (v[y] - v[x]) * k if v.dtype.kind == 'f' else v[x])[None])
                poly.append(n)
                n += 1
        tris += [np.array([[poly[0], poly[i], poly[i + 1]]]) for i in range(1, len(poly) - 1)]
    q = {k: np.concatenate(v) for k, v in out.items()} | dict(tri=np.concatenate(tris))
    return keep(q, np.ones(len(q['tri']), bool))


def combed(p, old=None, k=1.):
    """New normals after something has been pushed about, one for each place whatever seams run through it. `old`: where it was; then only what has changed is turned."""
    at = np.unique(np.round(p['co'] if old is None else old, 5), axis=0, return_inverse=True)[1].ravel()
    def smooth_(co):
        T = co[p['tri']]
        f = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
        N = np.zeros((at.max() + 1, 3))
        for c in range(3):
            np.add.at(N, at[p['tri'][:, c]], f)
        N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
        return N[at]
    n = smooth_(p['co'])
    if old is not None:
        n = p['nor'] + (n - smooth_(old)) * k
    return p | dict(nor=n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12))


def limb(co, s):
    """Down the arm and round it, in metres and turns, on our rest pose: from the shoulder joint to the elbow and on to the wrist. 0 is the outside of the arm, a quarter the front."""
    a, b, c = (REST[B[f'{n}{s}']] for n in ('arm', 'fore', 'hand'))
    u, f, k = unit(b - a), unit(c - b), 1 if s == 'R' else -1
    up, low = (co - a) @ u, (co - b) @ f
    L = np.linalg.norm(b - a)
    fore = (co - b) @ unit(u + f) > 0
    far = np.where(fore, L + low, np.minimum(up, L))
    d = np.where(fore[:, None], f, u)
    off = co - np.where(fore[:, None], b + low[:, None] * f, a + up[:, None] * u)
    off = off - (off * d).sum(1, keepdims=True) * d
    out = np.array([k, .9, 0]) - d * (d @ np.array([k, .9, 0]))[:, None]
    out /= np.linalg.norm(out, axis=1, keepdims=True)
    ahead = np.array([0, 0, -1.]) - d * (d @ np.array([0, 0, -1.]))[:, None]
    ahead -= (ahead * out).sum(1, keepdims=True) * out
    ahead /= np.linalg.norm(ahead, axis=1, keepdims=True)
    return far, np.arctan2((off * ahead).sum(1), (off * out).sum(1)) / (2 * np.pi), np.linalg.norm(off, axis=1), off


bump = lambda x, at, wide: np.exp(-((x - at) / wide) ** 2)
ring_ = lambda a, at, wide: np.exp(-((((a - at) + .5) % 1 - .5) / wide) ** 2)
ELBOW, WRIST = (np.linalg.norm(REST[B[b]] - REST[B[a]]) for a, b in (('armR', 'foreR'), ('foreR', 'handR')))


def muscle(far, a):
    """How far the flesh stands out, in metres: what turns the hand lies thick below the elbow on the outside, what closes it on the inside, and both thin out to the wrist."""
    t = (far - ELBOW) / WRIST
    return (.0075 * bump(t, .2, .2) * ring_(a, .12, .11) + .0055 * bump(t, .3, .24) * ring_(a, .46, .12) + .0035 * bump(t, .32, .22) * ring_(a, -.16, .08)
            - .0022 * bump(t, .42, .3) * ring_(a, -.03, .03) - .002 * bump(t, .4, .3) * ring_(a, .29, .035) + .004 * bump(t, -.25, .16) * ring_(a, .27, .13) - .0035 * np.clip((t - .6) / .4, 0, 1))


_arms = None


def bare():
    """Both arms from under the sleeve to inside the glove, on our joints, with more muscle than the scan has."""
    global _arms
    if _arms is None:
        d = person(BARE)
        tv, tl, isle = tangle(d, 'body')
        out = []
        for s, j in (('R', 0), ('L', 1)):
            on = isle == j
            hand_ = d['W'][tv[on]][..., [B[f'hand{s}']] + [B[f'{f}{s}{k}'] for f in FINGERS for k in (1, 2, 3)]].sum(-1).min(1) > .9
            p = part(d, tv[on][~hand_], tl[on][~hand_], isle[on][~hand_], lambda uv: uv, LAYER, SKIN)
            p = finer(p, np.full(len(p['co']), .017))
            p = eased(p, np.ones(len(p['co'])), 3)
            far, a, r, off = limb(p['co'], s)
            was = p['co'].copy()
            p['co'] = p['co'] + off / (r[:, None] + 1e-9) * muscle(far, a)[:, None]
            p = combed(p, was)
            p = sliced(p, far, ELBOW + WRIST + .045)
            p['side'] = np.full(len(p['co']), s == 'L')
            out.append(p)
        _arms = out
    return _arms


def arms_sheet():
    """Their picture: the scan's skin, cooler and darker, with veins, dirt and the ink."""
    col, nor, spec = textures(BARE, 'body')
    size, tile = col.shape[0], Tile('b0')
    inks = dict(R=I.serpent(), L=I.skull())
    skin_ = []
    for s, p in zip('RL', bare()):
        x0, y0, x1, y1 = SPOTS_[s]
        h, w = 1024, 512
        # Where on the arm each dot of ours is.
        at = (p['uv'] - [x0, y0]) / [x1 - x0, y1 - y0] * [w, h] - .5
        far, turn, r, _ = limb(p['co'], s)
        F, C, S_ = (np.full((h, w), np.nan, np.float32) for _ in range(3))
        for t in p['tri']:
            q = at[t]
            a0, b0 = np.maximum(np.floor(q.min(0)).astype(int), 0)
            a1, b1 = np.minimum(np.ceil(q.max(0)).astype(int) + 1, [w, h])
            e, f = q[1] - q[0], q[2] - q[0]
            det = e[0] * f[1] - e[1] * f[0]
            if abs(det) < 1e-9 or a1 <= a0 or b1 <= b0:
                continue
            gx, gy = np.meshgrid(np.arange(a0, a1) - q[0, 0], np.arange(b0, b1) - q[0, 1])
            u, v = (gx * f[1] - gy * f[0]) / det, (gy * e[0] - gx * e[1]) / det
            k = (u > -.02) & (v > -.02) & (u + v < 1.02)
            mix = lambda z: (z[0] + u * (z[1] - z[0]) + v * (z[2] - z[0]))[k]
            a = turn[t] * 2 * np.pi
            F[b0:b1, a0:a1][k], C[b0:b1, a0:a1][k], S_[b0:b1, a0:a1][k] = mix(far[t]), mix(np.cos(a)), mix(np.sin(a))
        from scipy.ndimage import distance_transform_edt
        i = tuple(distance_transform_edt(np.isnan(F), return_distances=False, return_indices=True))
        F, a = F[i], (np.arctan2(S_, C) / (2 * np.pi))[i]
        cut_ = lambda im: np.stack([map_coordinates(im[..., c], np.meshgrid((y0 + (np.arange(h) + .5) / h * (y1 - y0)) * size - .5, (x0 + (np.arange(w) + .5) / w * (x1 - x0)) * size - .5, indexing='ij'), order=1, mode='nearest') for c in range(im.shape[-1])], -1)
        c, n, sp = lin(cut_(col)), cut_(nor) * 2 - 1, cut_(spec).mean(-1)
        on = (F > ELBOW - .04) & (F < ELBOW + WRIST)
        mean = np.median(c[on], 0)
        skin_.append(mean)
        # The shade of his own sleeve and the stretched edges of the picture go; pores, hair and freckles stay and get stronger.
        lum = c @ np.float32([.3, .59, .11])
        broad = np.stack([G(c[..., k], 26) for k in range(3)], -1)
        own = np.clip(lum / np.maximum(G(lum, 9), 1e-3), .4, 1.7) ** 1.9
        r_ = np.random.default_rng(12 if s == 'R' else 13)
        cloud = lambda q: (lambda z: z / z.std())(G(r_.normal(size=(h, w)).astype(np.float32), q, mode='wrap'))
        base = mean * (broad / np.maximum(broad.mean((0, 1)), 1e-3)) ** .35
        grey = (base @ np.float32([.3, .59, .11]))[..., None]
        base = (base * .56 + grey * .44 * np.float32([1.06, .98, .92])) * .7
        t = (F - ELBOW) / WRIST
        # Light lies on the swellings, the furrows between them are dark.
        m = muscle(F, a)
        shade = np.exp(np.clip(m * 52, -.35, .25)) * own * (1 + .05 * cloud(14) + .035 * cloud(2))
        veins = np.zeros_like(F)
        for at_, turn_, sway, seed in ((.17, .10, .03, 1.), (.02, -.12, .035, 2.3), (.36, -.06, .02, 4.1), (.11, .16, .025, 5.)):
            line = at_ + turn_ * t + sway * np.sin(t * 9 + seed) + .012 * np.sin(t * 23 + seed * 2)
            veins = np.maximum(veins, np.exp(-((((a - line) + .5) % 1 - .5) * .27 / .0021) ** 2) * np.clip(t * 4, 0, 1) * np.clip((1.05 - t) * 3, 0, 1))
        veins = G(veins, 1.2)
        base = base * shade[..., None] * (1 - veins[..., None] * np.float32([.2, .12, .08]))
        # Oil and dirt: in the crook of the elbow, above the glove, and where hands are wiped.
        dirt = np.clip(.55 * np.clip((t - .68) / .3, 0, 1) + .3 * cloud(30) * .5 + .22 * cloud(7) * .6 + .1 + .3 * bump(t, -.02, .06), 0, 1)
        base = base * (1 - .5 * dirt[..., None]) + np.float32([.035, .03, .026]) * .5 * dirt[..., None]
        # The ink lies under the hair and over everything else. The picture's own middle is the outside of the arm.
        k = I.worn(inks[s])
        k = map_coordinates(k, [np.clip((F - ELBOW) * 1000 + I.ELBOW, 0, I.LONG - 1) * I.DOT, ((a * (1 if s == 'R' else -1) + .5) % 1) * (I.W - 1)], order=1, mode='grid-wrap')
        k = np.clip(k * (1.1 + .05 * cloud(5)), 0, 1)
        base = base * (1 - k[..., None] * np.float32([.985, .975, .96])) + np.float32([.003, .0045, .006]) * k[..., None] * own[..., None]
        # Slopes: the scan's, muscles and veins.
        mm = .28 / w
        hi = m * .55 + veins * .0011
        sl = n[..., :2] / np.maximum(n[..., 2:], .3) * 1.35 + relief(hi.astype(np.float32), np.float32(mm)) * .8
        nn = np.concatenate([sl, np.ones((h, w, 1))], -1)
        nn /= np.linalg.norm(nn, axis=-1, keepdims=True)
        # See paint.ts: .7 and less is oily, more is dry.
        rough = np.clip(.80 - sp * .25 + .05 * cloud(4) - .05 * np.clip(m * 200, 0, 1), .62, .95)
        tile.lay((srgb(np.clip(base, 0, 1)).astype(np.float32), (nn * .5 + .5).astype(np.float32), rough.astype(np.float32), np.zeros((h, w, 3), np.float32)), HALVES[s])
    tile.save()
    np.save(f'{MADE}/skinb.npy', np.mean(skin_, 0))


def inked_arms():
    out = []
    for s, p in zip('RL', bare()):
        p = {k: v for k, v in p.items() if k != 'side'}
        out.append(p | dict(uv=onto(0, HALVES[s], SPOTS_[s])(p['uv'])))
    return out


def around_arm(body, s, rows, n=24, low=False, most=9., slack=.0):
    """Something made round an arm, close on the sleeve: `rows` are how far down it is there, how far off the cloth, and how far along its own stuff. `low`: round the forearm."""
    k = 1 if s == 'R' else -1
    bone = f'fore{s}' if low else f'arm{s}'
    own_ = body['W'][:, [B[f'{n_}{s}'] for n_ in ('arm', 'fore', 'hand')]].sum(1) > .55
    q = dense(keep(body, own_[body['tri']].all(1)), 90000)
    t, a, r, _ = limb(q, s)
    phi = np.linspace(-.5, .5, n + 1)
    A, B_ = REST[B[bone]], REST[B[f'hand{s}' if low else f'fore{s}']]
    d = unit(B_ - A)
    out = unit(np.array([k, .9, 0]) - d * (np.array([k, .9, 0]) @ d))
    ahead = np.array([0, 0, -1.]) - d * (d @ np.array([0, 0, -1.]))
    ahead = unit(ahead - (ahead @ out) * out)
    co, uv, cuv = [], [], []
    place = weave(body, s)
    for x, up, run in rows:
        near = np.abs(t - min(x, most)) < .012
        R = np.array([np.quantile(r[near & (np.abs((a - p + .5) % 1 - .5) < .05)], .9) for p in phi])
        R[-1] = R[0] = (R[0] + R[-1]) / 2
        R = G1(R[:-1], 1.2, mode='wrap')
        R = np.r_[R, R[0]] * (1 - slack) + slack * R.mean() + up
        co.append(A + d * (x - (ELBOW if low else 0)) + (np.cos(phi * 2 * np.pi) * R)[:, None] * out + (np.sin(phi * 2 * np.pi) * R)[:, None] * ahead)
        uv.append(place(phi * .36, run))
        cuv.append(np.stack([phi * .36, np.full(n + 1, run)], -1))
    p = woven(np.array(co), np.array(uv), np.array(cuv), body, A + d * (np.mean([x for x, *_ in rows]) - (ELBOW if low else 0)))
    return p | dict(W=rigid(p['co'], bone))


def weave(body, s='R', far=.115):
    """Cloth of the sheet to make more things of: metres across and along, there and back again over a hand's breadth of the sleeve."""
    t, turn, r, _ = limb(body['co'], s)
    k = 1 if s == 'R' else -1
    near = (np.abs(t - far) < .05) & (np.abs(turn) < .13) & (body['co'][:, 0] * k > .15)
    X = np.c_[t[near] - far, turn[near] * .36, np.ones(near.sum())]
    M = np.linalg.lstsq(X, body['uv'][near], rcond=None)[0]
    back = lambda x, w: np.abs((np.asarray(x, float) / w + 1) % 2 - 1) * w - w / 2
    return lambda u, v: back(v, .062)[..., None] * M[0] + back(u, .075)[..., None] * M[1] + M[2]


def woven(co, uv, cuv, like, heart, layer=SHEET):
    """A net of corners as a part of ours, its faces away from `heart`, bending as what is nearest to it in `like`."""
    m, n = co.shape[:2]
    q = np.arange(m * n).reshape(m, n)
    a, b, c, d = q[:-1, :-1], q[1:, :-1], q[1:, 1:], q[:-1, 1:]
    tri = np.concatenate([np.stack([a, b, c], -1).reshape(-1, 3), np.stack([a, c, d], -1).reshape(-1, 3)])
    co = co.reshape(-1, 3)
    from scipy.spatial import cKDTree
    used = np.unique(like['tri'])
    far, at = cKDTree(like['co'][used]).query(co, min(6, len(used)))
    w = 1 / (far + .004) ** 2
    W = np.einsum('vk,vkb->vb', w / w.sum(1, keepdims=True), like['W'][used][at]).astype(np.float32)
    k = len(co)
    T = co[tri]
    face = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
    # The outermost row says which way is out.
    if (face * (T.mean(1) - heart)).sum(1)[np.linalg.norm(T.mean(1) - heart, axis=1) > np.median(np.linalg.norm(T.mean(1) - heart, axis=1))].mean() < 0:
        tri = tri[:, ::-1]
    return combed(dict(co=co, nor=np.zeros((k, 3)), uv=uv.reshape(-1, 2), cuv=cuv.reshape(-1, 2), W=W, tri=tri, layer=np.full(k, layer), kind=np.zeros(k, int), isle=np.full(k, 820)))


SLEEVE = ELBOW - .044


def rolled(body):
    """The sleeves end above the elbow, tight round the arm, and their ends are turned up twice."""
    was = body['co'].copy()
    far, side = np.zeros(len(was)), np.where(was[:, 0] > 0, 1, -1)
    arm_ = body['W'][:, [B[f'{n}{s}'] for s in 'RL' for n in ('arm', 'fore', 'hand')]].sum(1) > .5
    for s, k in (('R', 1), ('L', -1)):
        on = np.flatnonzero(arm_ & (side == k))
        t, a, r, off = limb(body['co'][on], s)
        # Closer to the arm the further down, and there it goes with the upper arm alone, or it would gape when the elbow bends.
        g = soft(.10, SLEEVE - .03, t)
        body['co'][on] -= off * (.22 * g)[:, None]
        body['W'][on] = (body['W'][on] * (1 - g[:, None]) + rigid(body['co'][on], f'arm{s}') * g[:, None]).astype(np.float32)
        far[on] = t
    top = sliced(combed(body, was), far, SLEEVE)
    b = SLEEVE + .004
    a = b - .032
    roll = [(a + .002, -.002, .0), (a, .004, .004), (a + .004, .0085, .011), (a + .013, .0095, .020), (a + .016, .0070, .024), (a + .019, .0095, .028), (a + .029, .0088, .038), (b, .003, .046), (b - .004, -.006, .052), (b - .030, -.014, .078)]
    return join(top, *(around_arm(top, s, roll, most=SLEEVE - .006, slack=.35) for s in 'RL'))


def cuffed(body):
    """Long sleeves end in a closed cuff over the glove, where the scan has a torn edge."""
    far, side = np.zeros(len(body['co'])), np.where(body['co'][:, 0] > 0, 1, -1)
    arm_ = body['W'][:, [B[f'{n}{s}'] for s in 'RL' for n in ('arm', 'fore', 'hand')]].sum(1) > .5
    for s, k in (('R', 1), ('L', -1)):
        on = np.flatnonzero(arm_ & (side == k))
        far[on] = limb(body['co'][on], s)[0]
    end = min(ELBOW + WRIST - .020, np.quantile(far[arm_ & (far > ELBOW + WRIST * .7)], .9) - .012)
    top = sliced(body, far, end)
    a, b = end - .030, max(end + .006, ELBOW + WRIST - .022)
    hem = [(a + .002, -.003, .0), (a, .002, .004), (a + .004, .0048, .009), (b - .006, .0045, .036), (b, .001, .043), (b - .003, -.006, .050), (b - .03, -.014, .078)]
    return join(top, *(around_arm(top, s, hem, 20, True, end - .008, .5) for s in 'RL'))


def collar(body, wide=0., high=0., n=26):
    """A knitted collar that stands up round the throat. What is drawn over the head ends in it, and not on the chest. The shirt's own goes inside."""
    co = body['co']
    r = np.hypot(co[:, 0], co[:, 2] + .006) + 1e-9
    k = soft(1.468, 1.492, co[:, 1]) * (r < .13) * np.clip((r - .055) / r, 0, 1)
    body['co'] = co - np.stack([co[:, 0], 0 * r, co[:, 2] + .006], -1) * k[:, None]
    phi = np.linspace(-np.pi, np.pi, n + 1)
    back = (1 - np.cos(phi)) / 2
    top, base = 1.546 + high + .034 * back, 1.455 + .034 * np.sin(phi) ** 2 + .016 * back
    fold = .0016 * np.sin(phi * 2 + .8) + .0012 * np.sin(phi * 3 + 2)
    rows, out, uv, cuv = [(0, .012, 0), (.22, .0065, .016), (.42, .0015, .034), (.60, .0045, .052), (.80, .0015, .070), (.94, .0042, .084), (1, .001, .092), (.96, -.006, .100), (.55, -.011, .13)], [], [], []
    place = weave(body)
    for h, up, run in rows:
        R = .0765 + wide + .0115 * np.abs(np.sin(phi)) ** 1.5 + .008 * back + up + fold * (.2 < h < .9)
        y = base + (top - base) * h + fold * (.2 < h < .9)
        R[-1], y[-1] = R[0], y[0]
        out.append(np.stack([np.sin(phi) * R, y, -np.cos(phi) * R - .008 + .004 * h], -1))
        uv.append(place(phi * .08, np.full(n + 1, run)))
        cuv.append(np.stack([phi * .08, np.full(n + 1, run)], -1))
    p = woven(np.array(out), np.array(uv), np.array(cuv), body, np.array([0, 1.5, -.008]))
    k = soft(1.47, 1.54, p['co'][:, 1:2])
    p['W'] = (rigid(p['co'], 'chest') * (1 - k) + (rigid(p['co'], 'neck') * .8 + rigid(p['co'], 'chest') * .2) * k).astype(np.float32)
    return p


def strapped(mid, leg, h, tilt=.01, wide=.03, lay=None):
    """A strap all the way round a thigh."""
    a = np.linspace(-np.pi, np.pi, 25)
    y = h + tilt * np.cos(a)
    r = leg(y, a) + .002
    up = np.stack([np.sin(a), 0 * a, -np.cos(a)], -1)
    return ribbon(mid + up * r[:, None] + np.c_[0 * a, y, 0 * a], up, wide, .004, lay or laid(WEB), 2)


def round_leg(legs, s, lo, hi):
    """How far the trousers reach round one leg between two heights."""
    k = 1 if s == 'R' else -1
    mine = legs[(legs[:, 0] * k > .012) & (legs[:, 1] > lo - .02) & (legs[:, 1] < hi + .02)]
    mid = np.array([mine[:, 0].mean(), 0, np.median(mine[:, 2])])
    phi, ys = np.linspace(-np.pi, np.pi, 33), np.arange(lo - .01, hi + .012, .012)
    R = G(ring(mine, mid, phi, ys, .2), (1.2, 1.0), mode=('nearest', 'wrap'))
    return mid, lambda y, a: map_coordinates(R, [np.clip((y - ys[0]) / .012, 0, len(ys) - 1), ((a + np.pi) % (2 * np.pi)) / (2 * np.pi) * 32], order=1, mode='nearest')


def drop_leg(legs, on, s='R'):
    """The pistol low on the thigh: holster, its panel's two straps, and one up to the belt."""
    k = 1 if s == 'R' else -1
    mid, leg = round_leg(legs, s, .62, .86)
    p = hung('holster', .215 * k, .775, 90 * k, .8, legs)
    straps_ = [strapped(mid, leg, h) for h in (.79, .72)]
    up = np.linspace(.80, .945, 7)
    a = np.full(7, 1.45 * k)
    far = leg(up, a) + .004
    hang = ribbon(np.c_[mid[0] + np.sin(a) * far, up, mid[2] - np.cos(a) * far], np.c_[np.sin(a), 0 * a, -np.cos(a)], .034, .004, laid(WEB), 2)
    q = join(p, *straps_, hang)
    t = np.clip((q['co'][:, 1] - .80) / .14, 0, 1)[:, None]
    q['W'] = (rigid(q['co'], f'leg{s}') * (1 - t) + torso(q['co']) * t).astype(np.float32)
    return q


def light():
    """Sleeves rolled over the elbow, ink down to the gloves, magazines in a slim rig and the pistol on the thigh."""
    body, boots, gloves = clothes(True)
    shirt()
    cut.measure(body['co'], body['tri'])
    skin_ = dense(body, 250000)
    legs = skin_[skin_[:, 1] < .95]
    gear = harness('light', skin_)
    on = np.concatenate([skin_[(np.abs(skin_[:, 0]) < .24) & (skin_[:, 1] > .8)]] + [dense(p) for p in gear])
    back = stands(gear[0])
    gear += [hung(*p, on) for p in [('mag', -.098, 1.185, 0, 1), ('mag', 0, 1.185, 0, 1), ('mag', .098, 1.185, 0, 1), ('dump', -.2, .92, -100, .6)]]
    gear.append(drop_leg(legs, on))
    pressed(body, True)
    body = join(rolled(belted(body)), collar(body))
    return [body, *inked_arms(), boots, gloves], join(*gear), back


# What is pictured of the plates, in metres: how wide, how high, and what it is made like.
CELLS = dict(collar=(.78, .15), chest=(.345, .30), back=(.345, .34), cap=(.25, .155), lame=(.235, .085), thigh=(.205, .27), groin=(.235, .215), shin=(.17, .30), belly=(.31, .12))


def shelves(dots):
    """Where each lies on the sheet, in dots, row by row; nothing if they do not all fit."""
    out, x, y, high = {}, 0, 0, 0
    for k, (w, h) in sorted(CELLS.items(), key=lambda c: -c[1][1]):
        w, h = int(w * dots) + 12, int(h * dots) + 12
        if x + w > 1024:
            x, y, high = 0, y + high, 0
        out[k] = (x + 6, y + 6)
        x, high = x + w, max(high, h)
    return out if y + high <= 1024 else None


DOTS = next(d for d in range(1400, 500, -10) if shelves(d))
PLACES = shelves(DOTS)


# How wide a plate is from its lower edge to its upper one, against the widest place.
CUT = dict(chest=[(0, .80), (.10, .93), (.2, 1), (.62, 1), (.8, .86), (1, .60)], back=[(0, .84), (.1, .97), (.18, 1), (.70, 1), (.86, .84), (1, .62)], cap=[(0, .84), (.16, 1), (.55, 1), (.82, .84), (1, .56)], lame=[(0, .80), (.3, .97), (.55, 1), (1, .97)],
           thigh=[(0, .62), (.12, .78), (.4, .93), (.75, 1), (.9, .96), (1, .82)], groin=[(0, .42), (.14, .60), (.5, .86), (.85, 1), (1, 1)], shin=[(0, .60), (.1, .74), (.5, .90), (.78, 1), (.92, .9), (1, .62)], belly=[(0, .9), (.2, 1), (.8, 1), (1, .95)])


def plates_sheet():
    """Armour as nobody issues it: dull plates with cut corners, a raised spine and deep seams, chipped at the edges, on padded canvas."""
    from scipy.ndimage import distance_transform_edt
    n = 1024
    C, N, R_, M = np.full((n, n, 3), .2, np.float32), np.tile(np.float32([.5, .5, 1]), (n, n, 1)), np.full((n, n), .8, np.float32), np.zeros((n, n, 3), np.float32)
    rng_ = np.random.default_rng(31)
    wide_ = [(lambda a: a / a.std())(G(rng_.normal(size=(n, n)).astype(np.float32), s_, mode='wrap')) for s_ in (1.2, 4, 15, 40)]
    for name, (cx, cy) in PLACES.items():
        w, h = CELLS[name]
        H, W = int(h * DOTS), int(w * DOTS)
        y0, y1, x0, x1 = max(cy - 6, 0), min(cy + H + 6, n), max(cx - 6, 0), min(cx + W + 6, n)
        yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float32)
        X, Y = (xx + .5 - cx) / DOTS - w / 2, h - (yy + .5 - cy) / DOTS
        fine, small, mid, broad = (a[y0:y1, x0:x1] for a in wide_)
        v = np.clip(Y / h, 0, 1)
        soft_ = name in ('collar', 'groin', 'belly')
        if name == 'collar':
            edge = np.minimum(Y, h - Y)
        else:
            half = np.interp(v, *zip(*CUT[name])) * w / 2
            fill = (np.abs(X) < half) & (Y > 0) & (Y < h)
            edge = np.where(fill, distance_transform_edt(np.pad(fill, 1))[1:-1, 1:-1] / DOTS, 0)
        ridge_ = lambda d, a, b: np.clip((a + b - np.abs(d)) / b, 0, 1)
        high, dark, dyed_, metal = np.zeros_like(X), np.ones_like(X), np.ones_like(X), np.zeros_like(X)
        if soft_:
            # Canvas: a bound edge, and padding sewn down in ribs or rows of webbing over it.
            bind = np.clip((edge - .0085) / .0012, 0, 1)
            high += .0016 * np.sqrt(np.clip(edge / .0085, 0, 1)) * (1 - bind) + .0004 * bind
            dark *= 1 - .45 * ridge_(edge - .0092, .0003, .0012)
            stitch = ridge_(edge - .0065, .0004, .0006) * (np.sin((X + Y) / .0042 * 2 * np.pi) > -.3)
            dark *= 1 + .35 * stitch
            if name == 'collar':
                u = (X / .047) % 1 - .5
                high += .0028 * np.cos(u * np.pi) ** .6 * bind * np.clip((edge - .009) / .012, 0, 1)
                dark *= 1 - .5 * ridge_(np.abs(u) - .5, .0, .05) * bind
            else:
                row, tack = (Y / .038) % 1 - .5, (X / .038) % 1 - .5
                strip = ridge_(row, .31, .035) * bind * (edge > .012)
                high += strip * .0017 * (1 - .8 * ridge_(tack, .03, .03))
                dark *= (1 - .55 * ridge_(np.abs(row) - .37, .03, .03) * bind) * (1 - .14 * strip) * (1 - .3 * ridge_(tack, .03, .03) * strip)
            rough = np.full_like(X, .9)
        else:
            # A plate: cut edge, a field one step lower, a spine, seams, and bolts sunk in.
            high += .0035 * np.clip(edge / .0045, 0, 1) - .0016 * np.clip((edge - .016) / .0022, 0, 1)
            seam = np.zeros_like(X)
            if name in ('chest', 'back'):
                spine = np.clip(1 - np.abs(X) / .030, 0, 1)
                high += .0030 * np.clip(spine * 4, 0, 1) * (edge > .016)
                for at, slope in ((.68, .32), (.30, -.22)) if name == 'chest' else ((.74, .0), (.48, 0), (.22, 0)):
                    d = Y - h * at - np.abs(X) * slope * (1 if name == 'chest' else 0)
                    seam = np.maximum(seam, ridge_(d, .0009, .0012) * (edge > .014) * (np.abs(X) > .032))
                    high += .0014 * np.clip(-d / .0025, 0, 1) * (np.abs(X) > .032)
                bolts = [(sx * w * .36, h * q) for sx in (1, -1) for q in (.16, .56)]
            elif name in ('cap', 'lame'):
                d = Y - h * .30 - .012 * np.cos(X / w * np.pi)
                seam = ridge_(d, .0009, .0012) * (edge > .010) * (name == 'cap')
                high += .0022 * np.clip(1 - np.abs(np.abs(X) - w * .20) / .010, 0, 1) ** .6 * (edge > .012)
                bolts = [(sx * w * .40, h * .42) for sx in (1, -1)]
            else:
                spine = np.clip(1 - np.abs(X) / (.022 + .012 * v), 0, 1)
                high += .0034 * np.clip(spine * 3, 0, 1) * (edge > .012)
                for at in (.34, .67):
                    d = Y - h * at + np.abs(X) * .45
                    seam = np.maximum(seam, ridge_(d, .0009, .0012) * (edge > .012))
                    high += .0014 * np.clip(d / .0025, 0, 1)
                bolts = [(sx * w * .33, h * q) for sx in (1, -1) for q in (.2, .84)]
            high -= seam * .0026
            dark *= 1 - .75 * seam
            for bx, by in bolts:
                r = np.hypot(X - bx, Y - by)
                high += -.0016 * (r < .0068) + .0015 * (r < .0045) - .0012 * (np.abs(X - bx) < .0006) * (r < .0035)
                dark *= 1 - .6 * ridge_(r - .0062, .0005, .0012)
            # Dents, and hits that glanced off.
            high += small * .00010 + mid * .00022
            lip = np.clip(1 - np.abs(edge - .0022) / .003, 0, 1)
            step = np.clip(1 - np.abs(edge - .0165) / .0018, 0, 1) * .55
            chip = np.clip((lip * 1.15 + step + fine * .20 + small * .28 - 1.02) * 5, 0, 1)
            scratch = np.zeros_like(X)
            for _ in range(int(26 * w * h / .1)):
                px, py, a_, l = rng_.uniform(-w / 2, w / 2), rng_.uniform(0, h), rng_.normal(.7, .5), rng_.uniform(.008, .045)
                dx, dy = X - px, Y - py
                along, off_ = dx * np.cos(a_) + dy * np.sin(a_), -dx * np.sin(a_) + dy * np.cos(a_)
                scratch = np.maximum(scratch, ridge_(off_, .0002, .0004) * (np.abs(along) < l / 2) * rng_.uniform(.4, 1))
            metal = np.clip(np.maximum(chip, scratch * .8), 0, 1)
            high -= metal * .0002
            rough = np.clip(.60 + .05 * broad + .03 * small - .16 * metal, .4, .9)
        dark *= 1 + .05 * broad + .05 * mid + .035 * fine
        # Dirt settles in the seams and low down.
        gy, gx = np.gradient(G(high, .7)) 
        sl = np.stack([-gx, gy], -1) * DOTS
        nn = np.concatenate([sl, np.ones(X.shape + (1,), np.float32)], -1)
        nn /= np.linalg.norm(nn, axis=-1, keepdims=True)
        deep = creases(nn.astype(np.float32), .8)
        shade = np.clip(dark * np.clip(deep, .45, 1.3) * (.94 if soft_ else .88), .1, 1.6)
        dyed_ = 1 - metal
        col = shade[..., None] * .5 * dyed_[..., None] + metal[..., None] * np.float32([.13, .13, .135]) * (1 + .3 * fine[..., None])
        C[y0:y1, x0:x1], N[y0:y1, x0:x1], R_[y0:y1, x0:x1] = srgb(np.clip(col, 0, 1)), nn * .5 + .5, rough
        M[y0:y1, x0:x1, 1] = dyed_
    write('b1', C, N, R_, M)


CARRIER, POUCH_, SHOULDER, BACK_ = 0, 1, 2, 3


def sheeted(name, x, y):
    """Where a spot of a plate lies on the sheet: metres from its middle, and up from its lower edge."""
    (cx, cy), (w, h) = PLACES[name], CELLS[name]
    return onto(1)(np.stack([cx + (np.asarray(x) + w / 2) * DOTS, cy + (h - np.asarray(y)) * DOTS], -1) / 1024)


def plate(name, at, sort, thick=.014, across=9, up=9, dome=.006):
    """One plate. `at` says for metres across and up where the body is there and which way is out."""
    w, h = CELLS[name]
    vs = np.unique(np.r_[np.linspace(0, 1, up), [v for v, _ in CUT[name]]])
    vs = vs[np.r_[True, np.diff(vs) > .035]]
    us = np.linspace(-1, 1, across)
    half = np.interp(vs, *zip(*CUT[name])) * w / 2
    X, Y = us[None] * half[:, None], np.repeat(vs[:, None] * h, across, 1)
    m, n = X.shape
    P, O = at(X.ravel(), Y.ravel())
    lift = thick + dome * ((1 - us[None] ** 2) * (1 - (2 * vs[:, None] - 1) ** 2)).ravel()
    top = P + O * lift[:, None]
    q = np.arange(m * n).reshape(m, n)
    a, b, c, d = q[:-1, :-1], q[1:, :-1], q[1:, 1:], q[:-1, 1:]
    tri = np.concatenate([np.stack([a, b, c], -1).reshape(-1, 3), np.stack([a, c, d], -1).reshape(-1, 3)])
    # Its edge, all the way round, down to the cloth.
    rim = np.r_[q[0, :-1], q[:-1, -1], q[-1, :0:-1], q[:0:-1, 0]]
    k, c_ = len(rim), m * n
    low = P[rim] - O[rim] * .004 - (top[rim] - top.mean(0)) * .02
    i, j = np.arange(k), (np.arange(k) + 1) % k
    tri = np.concatenate([tri, np.stack([rim[i], c_ + i, rim[j]], -1), np.stack([rim[j], c_ + i, c_ + j], -1)])
    co = np.r_[top, low]
    x, y = np.r_[X.ravel(), X.ravel()[rim]], np.r_[Y.ravel(), Y.ravel()[rim]]
    T = co[tri[:len(tri) - 2 * k]]
    if (np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]) * O[tri[:len(tri) - 2 * k, 0]]).sum() < 0:
        tri = tri[:, ::-1]
    N_ = len(co)
    return combed(dict(co=co, nor=np.zeros((N_, 3)), uv=sheeted(name, x, y), cuv=np.stack([x, y], -1), W=np.zeros((N_, len(BONES)), np.float32), tri=tri, layer=np.full(N_, LAYER | sort << 4), kind=np.zeros(N_, int), isle=np.full(N_, 830)))


def on_trunk(y0, points_, back=False, off=0.):
    """A flat thing on the chest, the belly or the back: over what is worn there already, and stiff."""
    near = points_[(points_[:, 2] > .02) == back]
    near = near[np.abs(near[:, 0]) < .21]
    from scipy.interpolate import RegularGridInterpolator
    xs, ys = np.linspace(-.18, .18, 13), np.arange(y0 - .03, y0 + .40, .02)
    Z = np.full((len(ys), len(xs)), np.nan)
    for i, y in enumerate(ys):
        for j, x in enumerate(xs):
            q = near[(np.abs(near[:, 1] - y) < .022) & (np.abs(near[:, 0] - x) < .022), 2]
            if len(q) > 4:
                Z[i, j] = np.quantile(q if back else -q, .93)
    bad = np.isnan(Z)
    Z[bad] = np.nanmedian(Z)
    for _ in range(30):
        Z[bad] = G(Z, 1)[bad]
    # As a plate lies: on what stands out furthest, curved a little round the body.
    Z = np.maximum(G(Z, (2.5, 2.5)), Z - .004)
    Z = G(np.maximum(Z, Z.max(1, keepdims=True) - (xs / .30) ** 2 * .22 - .012), (1.2, 1))
    f = RegularGridInterpolator((ys, xs), Z, bounds_error=False, fill_value=None)
    s_ = 1 if back else -1

    def at(x, y):
        z = f(np.c_[y0 + y, x])
        e = 2e-3
        zx, zy = (f(np.c_[y0 + y, x + e]) - f(np.c_[y0 + y, x - e])) / (2 * e), (f(np.c_[y0 + y + e, x]) - f(np.c_[y0 + y - e, x])) / (2 * e)
        o = np.stack([-zx, -zy, np.ones(len(x))], -1)
        o /= np.linalg.norm(o, axis=1, keepdims=True)
        return np.stack([x, y0 + y, s_ * (z + off)], -1), o * [1, 1, s_]
    return at


def on_arm(body, s, top, turn=0.):
    """Over the shoulder and down the arm: `top` is how far down the arm a plate's upper edge is, `turn` which way it looks, in turns from the outside to the front."""
    k = 1 if s == 'R' else -1
    own_ = body['W'][:, [B[f'{n}{s}'] for n in ('arm', 'clav', 'pit')]].sum(1) > .5
    pts = dense(keep(body, own_[body['tri']].all(1)), 120000)
    A, B_ = REST[B[f'arm{s}']], REST[B[f'fore{s}']]
    d = unit(B_ - A)
    out = unit(np.array([k, .9, 0]) - d * (np.array([k, .9, 0]) @ d))
    ahead = np.array([0, 0, -1.]) - d * (d @ np.array([0, 0, -1.]))
    ahead = unit(ahead - (ahead @ out) * out)
    q = pts - A
    t, r, a = q @ d, np.hypot(q @ out, q @ ahead), np.arctan2(q @ ahead, q @ out)
    ts, as_ = np.arange(-.09, .24, .012), np.linspace(-1.9, 1.9, 25)
    R = np.full((len(ts), len(as_)), np.nan)
    for i, x in enumerate(ts):
        for j, y in enumerate(as_):
            m = (np.abs(t - x) < .014) & (np.abs(a - y) < .14) & (r < .135)
            if m.sum() > 3:
                R[i, j] = np.quantile(r[m], .92)
    bad = np.isnan(R)
    R[bad] = np.nanmedian(R)
    for _ in range(30):
        R[bad] = G(R, 1)[bad]
    R = np.maximum(G(R, (2, 2)), R - .003)
    from scipy.interpolate import RegularGridInterpolator
    f = RegularGridInterpolator((ts, as_), G(R, 1), bounds_error=False, fill_value=None)

    def at(h):
        def go(x, y):
            t_ = top + h - y
            r_ = f(np.c_[t_, np.full(len(t_), turn * 2 * np.pi)])
            an = turn * 2 * np.pi + x * k * -1 / (r_ + .012)
            r_ = f(np.c_[t_, an])
            o = np.cos(an)[:, None] * out + np.sin(an)[:, None] * ahead
            return A + d * t_[:, None] + o * r_[:, None], o
        return go
    return at


def on_leg(mid, leg, turn, y0):
    def at(x, y):
        r = leg(y0 + y, np.full(len(x), turn))
        a = turn + x / (r + .015)
        r = leg(y0 + y, a)
        o = np.stack([np.sin(a), 0 * a, -np.cos(a)], -1)
        return mid + o * r[:, None] + np.c_[0 * a, y0 + y, 0 * a], o
    return at


def gorget():
    """A padded wall round the neck, open at the throat, higher behind than in front."""
    n = 40
    a = np.linspace(-2.80, 2.80, n)
    # 0 is behind him.
    side, front = np.abs(np.sin(a)), np.clip((np.abs(a) - 1.5) / 1.1, 0, 1)
    low, high = 1.462 + .012 * side - .012 * front, 1.606 - .012 * side - .046 * front ** 1.2
    R0, R1 = .108 + .022 * side, .136 + .012 * side - .006 * front
    rows = [(0, -.004, 0), (.02, .008, .01), (.2, .014, .2), (.5, .016, .5), (.8, .015, .8), (.96, .010, .95), (1, .002, 1), (.985, -.006, .9), (.6, -.006, .6), (.1, -.004, .1)]
    co, uv, cuv = [], [], []
    for v, up, run in rows:
        R = R0 + (R1 - R0) * v + up
        co.append(np.stack([np.sin(a) * R, low + (high - low) * v, np.cos(a) * R * 1.02 + .006], -1))
        # Its two ends are closed.
        uv.append(sheeted('collar', a * .145, np.full(n, run * .15)))
        cuv.append(np.stack([a * .145, np.full(n, run * .15)], -1))
    co = np.array(co)
    for e, s_ in ((0, 1), (-1, -1)):
        mid = co[:, e].mean(0)
        co[:, e] = mid + (co[:, e] - mid) * [.5, .97, .5]
    p = woven(co, np.array(uv), np.array(cuv), dict(tri=np.array([[0, 1, 2]]), co=np.array([[0, 1.5, 0]] * 3), W=rigid(np.zeros((3, 3)), 'chest')), np.array([0, 1.53, .006]), LAYER | CARRIER << 4)
    p['W'] = np.repeat(rigid(np.zeros((1, 3)), 'chest'), len(p['co']), 0)
    return p


def plated_():
    """Plates from the neck to the shins, on the carrier of the free kit."""
    body, boots, gloves = clothes(True)
    shirt()
    cut.measure(body['co'], body['tri'])
    skin_ = dense(body, 250000)
    legs = skin_[skin_[:, 1] < .95]
    gear = harness('carrier', skin_)
    under = np.concatenate([skin_[(np.abs(skin_[:, 0]) < .24) & (skin_[:, 1] > .8)]] + [dense(p) for p in gear])
    hard, dark_ = [], laid(WEB)
    for name, y0, back, sort in (('chest', 1.135, False, CARRIER), ('back', 1.10, True, BACK_)):
        p = plate(name, on_trunk(y0, under, back), sort, .012 if back else .020, 11, 10, .004 if back else .010)
        hard.append(p | dict(W=plated(p['co'])))
    p = plate('belly', on_trunk(1.005, under), POUCH_, .010, 9, 4, .004)
    hard.append(p | dict(W=torso(p['co'])))
    back = stands(join(gear[0], hard[1]))
    p = plate('groin', on_trunk(.735, skin_[np.abs(skin_[:, 0]) < .14], off=.012), POUCH_, .008, 7, 6, .006)
    t = np.clip((.93 - p['co'][:, 1]) / .2, 0, 1)[:, None] * .35
    right = np.clip(p['co'][:, :1] / .1 + .5, 0, 1)
    hard.append(p | dict(W=(rigid(p['co'], 'hips') * (1 - t) + (rigid(p['co'], 'legR') * right + rigid(p['co'], 'legL') * (1 - right)) * t).astype(np.float32)))
    for s, k in (('R', 1), ('L', -1)):
        for name, top, thick in (('cap', -.050, .019), ('lame', .078, .013)):
            p = plate(name, on_arm(body, s, top, .02)(CELLS[name][1]), SHOULDER, thick, 9, 6, .005)
            t = np.clip((limb_far(p['co'], s) + .03) / .07, 0, 1)[:, None] * .75 + .25
            hard.append(p | dict(W=(rigid(p['co'], f'arm{s}') * t + rigid(p['co'], f'clav{s}') * (1 - t)).astype(np.float32)))
        mid, leg = round_leg(legs, s, .54, .87)
        p = plate('thigh', on_leg(mid, leg, .50 * k, .575), POUCH_, .003, 9, 7, .002)
        bands = [strapped(mid, leg, .70, lay=dark_)]
        for q in (p, *bands):
            hard.append(q | dict(W=rigid(q['co'], f'leg{s}')))
        low = skin_[skin_[:, 1] < .5]
        mid, leg = round_leg(low, s, .13, .47)
        p = plate('shin', on_leg(mid, leg, .10 * k, .165), POUCH_, .007, 7, 7, .004)
        bands = [strapped(mid, leg, .27, lay=dark_)]
        for q in (p, *bands):
            hard.append(q | dict(W=rigid(q['co'], f'shin{s}')))
    hard.append(gorget())
    on = np.concatenate([under] + [dense(p, 20000) for p in hard[:3]])
    gear += [hung(*p, on) for p in [('radio', -.19, 1.2, -62, .85), ('util', -.2, .965, -80, .8), ('med', .16, .965, 140, .8)]]
    # Close to the knee, under the edges of the plates.
    pads = knees(legs)
    pads['co'] = pads['co'] + [0, 0, .007]
    gear.append(pads)
    pressed(body)
    body = cuffed(belted(body))
    return [join(body, collar(body)), boots, gloves], join(*gear, *hard), back


def raider_():
    """The free carrier over a combat shirt (operators.py), with a collar and cuffs."""
    body, boots, gloves, gear, back = raider()
    body = cuffed(belted(body))
    return [join(body, collar(body)), boots, gloves], gear, back


# The third picture: on the left strips of sacking and torn cloth, side by side, over a piece of net; on the right the heavy cloth of a hood, its length downwards.
# Strips 3 and 6 are dyed like the vest. They count as pads on the shoulders, so in a match they have the pure colour of the side: the net hides what else would show it.
STRIPS, STRIP_LONG, PURE = 8, .125, (3, 6)


def strip_at(i, across, run):
    """A spot of strip `i`: 0 to 1 across it, and metres from where it is sewn on."""
    return onto(2)(np.stack([(i + .08 + .84 * np.asarray(across)) / STRIPS * .5, .004 + np.clip(np.asarray(run) / STRIP_LONG, 0, 1) * .492], -1))


def net_at(u, v):
    """A spot of the net, metres each way, there and back again."""
    back = lambda x: np.abs((np.asarray(x, float) / .19 + 1) % 2 - 1)
    return onto(2)(np.stack([.006 + back(u) * .488, .508 + back(v) * .484], -1))


def hood_at(u, v):
    """A spot of the hood's cloth: 0 to 1 round the neck, and 0 to 1 from the inside over the rim to the tip."""
    return onto(2)(np.stack([.506 + np.clip(v, 0, 1) * .488, .006 + np.clip(u, 0, 1) * .988], -1))


def rags_sheet():
    """Sacking, net and hood, drawn here."""
    n, r_ = 1024, np.random.default_rng(77)
    noise = lambda q, size=(n, n): (lambda a: a / a.std())(G(r_.normal(size=size).astype(np.float32), q, mode='wrap'))
    high, dark, rough, M = np.zeros((n, n), np.float32), np.ones((n, n), np.float32), np.full((n, n), .93, np.float32), np.zeros((n, n, 3), np.float32)
    fine = noise(.9)
    # Strips: long threads, loose at the edges, holes worn between them.
    w = n // 2 // STRIPS
    for i in range(STRIPS):
        x0 = i * w
        X = (np.arange(w) + .5) / w
        sway = noise((40, 3), (512, w))
        thread = np.sin((X[None] * (7 + i % 3) + sway * .10) * 2 * np.pi)
        weft = np.sin(np.arange(512)[:, None] / (5.2 + i % 2) * 2 * np.pi + sway * .8)
        fray = np.clip((np.abs(X - .5) * 2 - .55) / .4, 0, 1)[None] + np.linspace(0, .7, 512)[:, None] ** 3
        h = thread * .28 + weft * .26 * np.clip(1 - fray * 1.2, 0, 1) + noise((26, 1.1), (512, w)) * .30 + noise((9, 7), (512, w)) * .22
        gap = np.clip((noise((18, 2.2), (512, w)) * .5 + fray * .9 - .95) * 2.2, 0, 1)
        tone = [1.0, .74, 1.24, .88, 1.1, .66, .95, 1.35][i]
        high[:512, x0:x0 + w], dark[:512, x0:x0 + w] = h * .0007 - gap * .0012, tone * (1 + .18 * h) * (1 - .6 * gap) * (1 + .10 * noise((60, 20), (512, w)))
        M[:512, x0:x0 + w, 2 if i in (1, 5) else 1 if i in PURE else 0] = 1
    # The net under them: cord, knotted into a grid, with cloth showing between.
    yy, xx = np.mgrid[0:512, 0:512].astype(np.float32)
    a, b = (xx + yy) / 2 ** .5, (xx - yy) / 2 ** .5
    wob = G(r_.normal(size=(512, 512)), 20)
    wob = wob / wob.std() * 1.6
    cord = lambda u: np.clip(1 - np.abs(((u + wob) / 30.17 + .5) % 1 - .5) * 30.17 / 3.4, 0, 1)
    ca, cb = cord(a), cord(b)
    ropes, knot = np.maximum(ca, cb), np.clip(ca * cb * 2.2, 0, 1)
    sack = np.sin(xx / 4.1 * 2 * np.pi) * .5 + np.sin(yy / 4.1 * 2 * np.pi) * .5
    drape = noise(26, (512, 512))
    high[512:, :512] = ropes ** .6 * .0022 + knot * .0012 + sack * .00025 * (ropes < .05) + drape * .0016
    dark[512:, :512] = (.62 + .12 * sack) * (ropes < .05) + (ropes >= .05) * (.75 + .5 * ropes + .15 * np.sin((a - b) / 2.3)) + .08 * drape
    M[512:, :512, 0] = 1
    # The hood: brushed cotton in long folds round the neck, a seam down its middle, the hem with its cord.
    V, U = np.meshgrid((np.arange(512) + .5) / 512, (np.arange(n) + .5) / n)
    fold = noise((70, 11), (n, 512)) * .6 + noise((120, 26), (n, 512)) * .7
    away = np.clip(np.minimum(V / .1, 1) * np.minimum((1 - V) / .08, 1), 0, 1)
    f = np.tanh(fold * .8) * away
    line = lambda d, a_, b_: np.clip((a_ + b_ - np.abs(d)) / b_, 0, 1)
    hem = .26
    seam, edge, stitch = line(U - .5, .0008, .0016), line(V - hem, .002, .004), line(np.abs(V - hem + .05) - .004, .0008, .0016) * (np.sin(U * n / 7 * 2 * np.pi) > -.2)
    roll = np.clip(1 - np.abs(V - hem + .024) / .024, 0, 1) ** .5
    high[:, 512:] = f * .0032 + roll * .0022 - seam * .0022 - edge * .002
    dark[:, 512:] = (1 + .16 * f) * (1 - .55 * seam) * (1 - .5 * edge) * (1 + .25 * stitch) * (1 + .05 * np.sin((U * n + V * 512) / 3.1 * 2 * np.pi))
    M[:, 512:, 2] = 1
    gy, gx = np.gradient(G(high, .8))
    sl = np.stack([-gx, gy], -1) * n / .42
    nn = np.concatenate([sl, np.ones((n, n, 1))], -1)
    nn = (nn / np.linalg.norm(nn, axis=-1, keepdims=True)).astype(np.float32)
    shade = np.clip(dark * np.clip(creases(nn, .8), .4, 1.35) * (1 + .05 * fine + .05 * noise(30)), .08, 1.8)
    write('b2', srgb(np.clip(np.repeat(shade[..., None], 3, -1) * .5, 0, 1)), nn * .5 + .5, rough, M)


def draped(body, gear, far, up=.007, most=.05):
    """A cloth laid over the clothes and what is worn on them, where `far` is below nothing."""
    p = sliced({k: v for k, v in body.items() if k != 'band'}, far, 0.)
    p = finer(p, np.full(len(p['co']), .03))
    at, inv = np.unique(np.round(p['co'], 4), axis=0, return_index=True, return_inverse=True)[1:]
    inv = inv.ravel()
    co, nor = p['co'][at], np.zeros((len(at), 3))
    np.add.at(nor, inv, p['nor'])
    nor /= np.linalg.norm(nor, axis=1, keepdims=True) + 1e-9
    from scipy.spatial import cKDTree
    tree, pts = cKDTree(gear), gear
    lift = np.zeros(len(co))
    for i, near in enumerate(tree.query_ball_point(co + nor * .02, .045)):
        if near:
            d = pts[near] - co[i]
            h = d @ nor[i]
            side = np.linalg.norm(d - h[:, None] * nor[i], axis=1)
            h = h[side < .022]
            if len(h):
                lift[i] = np.clip(h.max() + .004, 0, most)
    # As cloth does it: in one sweep from one high place to the next.
    t = inv[p['tri']]
    e = np.unique(np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), axis=1), axis=0)
    e = e[e[:, 0] != e[:, 1]]
    many = np.bincount(e.ravel(), minlength=len(co))

    def round_(v, k):
        s_ = np.zeros_like(v)
        np.add.at(s_, e[:, 0], v[e[:, 1]])
        np.add.at(s_, e[:, 1], v[e[:, 0]])
        m = many if v.ndim == 1 else many[:, None]
        return np.where(m > 0, v * (1 - k) + k * s_ / np.maximum(m, 1), v)
    z = lift.copy()
    for _ in range(9):
        z = np.maximum(round_(z, .8), lift)
    for _ in range(5):
        z = round_(z, .6)
    for _ in range(12):
        nor = round_(nor, .6)
    nor /= np.linalg.norm(nor, axis=1, keepdims=True) + 1e-9
    new = co + nor * (up + z)[:, None]
    for _ in range(5):
        new = round_(new, .5)
    p['co'] = new[inv]
    k = np.clip((z[inv] - .012) / .02, 0, 1)[:, None] * (p['W'][:, [B['armR'], B['armL']]].sum(1, keepdims=True) < .2)
    p['W'] = (p['W'] * (1 - k) + on_plates(p['co']) * k).astype(np.float32)
    return combed(p)


def netted(p, sort):
    """Dresses it in the net: as far along as it is round him, and as far down as it hangs."""
    a = np.arctan2(p['co'][:, 0], -p['co'][:, 2] - .01)
    u, v = np.where(np.abs(p['co'][:, 0]) > .17, p['co'][:, 2], a * .15), p['co'][:, 1] + np.abs(p['co'][:, 0]) * -.5
    n = len(p['co'])
    return p | dict(uv=net_at(u, v), cuv=np.stack([u, v], -1), layer=np.full(n, LAYER | sort << 4), kind=np.zeros(n, int), isle=np.full(n, 840))


def strips(on, many, sort, seed=5, long=(.07, .15), edge=None):
    """Strips tied into the net: they hang down and lie on each other."""
    r_ = np.random.default_rng(seed)
    T = on['co'][on['tri']]
    size = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1)
    if edge is not None:
        size = size * (1 + 2.5 * edge(T.mean(1)))
    # Evenly: of three places the one that is furthest from those there are.
    got, ids, bar = [], [], []
    for _ in range(many):
        c = r_.choice(len(size), 4, p=size / size.sum())
        b = r_.dirichlet((1, 1, 1), 4)
        q = np.einsum('ab,abc->ac', b, T[c])
        j = int(np.argmax([min([np.sum((x - g) ** 2) for g in got] or [1]) for x in q]))
        got.append(q[j]), ids.append(c[j]), bar.append(b[j])
    skin_ = dense(on, 60000)
    from scipy.spatial import cKDTree
    tree, allN = cKDTree(on['co']), on['nor']
    tree2 = cKDTree(skin_)
    co, nor, uv, cuv, W, tri, what = [], [], [], [], [], [], []
    k = 0
    for q, t, b in zip(got, ids, bar):
        c = on['tri'][t]
        nn, w = unit(b @ on['nor'][c]), b @ on['W'][c]
        L, wide, sheet_, lean = r_.uniform(*long), r_.uniform(.0055, .0105), r_.integers(STRIPS), r_.normal(0, .22)
        down = np.array([0, -1., 0])
        at, steps = q + nn * .003, 4
        path, outs = [at], [nn]
        for s_ in range(steps):
            d = down - (down @ nn) * nn * .9 + np.cross(nn, down) * (lean + r_.normal(0, .22))
            # Lying flat on top of a shoulder they fall outwards.
            d = unit(d + np.array([np.sign(at[0]) * .35, 0, np.sign(at[2]) * .2]) * max(nn[1], 0))
            at = at + d * L / steps
            gap, j = tree2.query(at)
            _, i = tree.query(at)
            if gap < .035:
                nn = unit(allN[i] + nn * .4)
                at = skin_[j] + nn * (.005 + .002 * (s_ + 1) * r_.uniform(.4, 1.6))
            path.append(at), outs.append(nn)
        path, outs = np.array(path), np.array(outs)
        go = np.gradient(path, axis=0)
        side = np.cross(go, outs)
        side /= np.linalg.norm(side, axis=1, keepdims=True) + 1e-9
        # Torn off crooked, and hardly narrower there.
        ws = wide * np.array([.7, 1, 1, .95, .75]) * r_.uniform(.8, 1.2, 5)
        run = np.linspace(0, 1, steps + 1) * min(L, STRIP_LONG)
        skew = r_.normal(0, .010)
        for j in range(steps + 1):
            for x in (-.5, .5):
                co.append(path[j] + side[j] * x * ws[j] * 2 + (go[j] / (np.linalg.norm(go[j]) + 1e-9) * skew * x * 2 if j == steps else 0))
                nor.append(unit(outs[j] + side[j] * x * .9))
                uv.append(strip_at(sheet_, x + .5, run[j])), cuv.append([x * wide * 2, run[j]])
        m = 2 * steps + 2
        f = np.array([t_ for j in range(steps) for t_ in ((2 * j, 2 * j + 1, 2 * j + 2), (2 * j + 1, 2 * j + 3, 2 * j + 2))])
        P = np.array(co[k:k + m])
        if np.cross(P[1] - P[0], P[2] - P[0]) @ outs[0] < 0:
            f = f[:, ::-1]
        tri.append(f + k)
        W += [w] * m
        what += [SHOULDER if sheet_ in PURE else BACK_ if q[2] > .03 else sort] * m
        k += m
    return dict(co=np.array(co), nor=np.array(nor), uv=np.array(uv), cuv=np.array(cuv), W=np.array(W, np.float32), tri=np.concatenate(tri), layer=LAYER | np.array(what) << 4, kind=np.zeros(k, int), isle=np.full(k, 841))


def cowl():
    """The wrap's upper edge, loose round the neck in two thick folds."""
    n = 28
    phi = np.linspace(-np.pi, np.pi, n + 1)
    back, side = (1 - np.cos(phi)) / 2, np.abs(np.sin(phi))
    rows, co, uv, cuv = [(1.440, .135, 0), (1.468, .136, .03), (1.492, .124, .06), (1.505, .112, .08), (1.520, .118, .10), (1.538, .114, .12), (1.548, .102, .14), (1.540, .090, .16), (1.49, .082, .21)], [], [], []
    for i, (y, R, run) in enumerate(rows):
        sway = .004 * np.sin(phi * 3 + i * .9) + .003 * np.sin(phi * 2 - i * 1.3)
        r = R + .030 * side ** 2 * (1 if i < 3 else .35) - .006 * back + sway
        h = y + .020 * side ** 2 * (i < 3) + .030 * back - .020 * (1 - back) ** 2 * (i < 5) + sway
        r[-1], h[-1] = r[0], h[0]
        co.append(np.stack([np.sin(phi) * r, h, -np.cos(phi) * r * .96 - .004], -1))
        uv.append(net_at(phi * .11, np.full(n + 1, run))), cuv.append(np.stack([phi * .11, np.full(n + 1, run)], -1))
    p = woven(np.array(co), np.array(uv), np.array(cuv), dict(tri=np.array([[0, 1, 2]]), co=np.array([[0, 1.5, 0]] * 3), W=rigid(np.zeros((3, 3)), 'chest')), np.array([0, 1.5, -.004]), LAYER)
    k = soft(1.48, 1.54, p['co'][:, 1:2]) * .5
    return p | dict(W=(rigid(p['co'], 'chest') * (1 - k) + rigid(p['co'], 'neck') * k).astype(np.float32))


def ragged_hood():
    """Net and strips for the hood of gear.py, which is worn under them."""
    p = {k: v for k, v in np.load(f'{MADE}/head7.npz').items() if k in ('co', 'nor', 'uv', 'cuv', 'W', 'tri', 'layer', 'kind', 'isle')}
    p = finer(p, np.full(len(p['co']), .03))
    # Only its outside, back from the edge round the face, and not down where the cowl is.
    mid = np.array([0, 1.66, .01])
    out = ((p['co'] - mid) * p['nor']).sum(1) > 0
    x, y, z = p['co'].T
    a = np.arctan2(x, y - 1.62)
    far = np.maximum(-.050 + .006 * np.sin(a * 11) + .005 * np.sin(a * 19 + 1) - z, 1.50 - y)
    far[~out] = .1
    top = sliced(p, far, 0.)
    top = top | dict(co=top['co'] + top['nor'] * .0045)
    top = netted(top, 0)
    top['uv'] = net_at(top['co'][:, 2] * 1.0 + .3, top['co'][:, 1] + np.abs(top['co'][:, 0]) * -.8)
    # None on the crown, where they would stand off like hair.
    p = join(top, strips(top, 95, 0, 21, (.05, .12), edge=lambda c: np.where(c[:, 1] > 1.77, -.4, (c[:, 2] < -.02) * .8 + (c[:, 1] > 1.72) * .5)))
    p['W'], p['band'] = rigid(p['co'], 'head'), np.zeros(len(p['co']))
    save('head12', p)


def belted(body):
    """Cloth under the belt is pressed flat, or its folds come through."""
    x, y, z = body['co'].T
    k = .012 * soft(.90, .925, y) * (1 - soft(.985, 1.01, y)) * (np.abs(x) < .24) * (1 - np.clip(body['W'][:, ARM].sum(1) * 3, 0, 1))
    r = np.hypot(x, z) + 1e-9
    body['co'] = np.stack([x * (1 - k / r), y, z * (1 - k / r)], -1)
    return body


def shrouded():
    """A torn net full of strips over the shoulders, longer behind, on a light rig. It ends above the band on the arm."""
    body, boots, gloves = clothes(True)
    shirt()
    cut.measure(body['co'], body['tri'])
    skin_ = dense(body, 250000)
    gear = harness('light', skin_)
    under = np.concatenate([skin_[(np.abs(skin_[:, 0]) < .24) & (skin_[:, 1] > .8)]] + [dense(p) for p in gear])
    pressed(body, True)
    far, x, y, z = np.zeros(len(body['co'])), *body['co'].T
    a = np.arctan2(x, -z)
    torn = .012 * np.sin(a * 9 + 1) + .010 * np.sin(a * 17 + 2) + .008 * np.sin(a * 31)
    behind = soft(-.01, .07, z)
    hem = (1.375 - .02 * np.cos(a * 2)) * (1 - behind) + 1.075 * behind + torn * (1 + 1.6 * behind)
    far = hem - y
    for s, k in (('R', 1), ('L', -1)):
        t, turn, _, _ = limb(body['co'], s)
        w = body['W'][:, [B[f'{n}{s}'] for n in ('arm', 'fore', 'hand')]].sum(1)
        w = soft(.35, .75, w)
        far = far * (1 - w) + (t - .062 - .010 * np.sin(turn * 44) - .007 * np.sin(turn * 75 + 1)) * w
    # Only the shirt: no trousers, nothing inside the collar.
    far = np.where((body['isle'] // 20 == names.index(SHIRT[0])) & (np.hypot(x, z) > .05), far, .2)
    top = netted(draped(body, np.concatenate([dense(p, 40000) for p in gear]), far), CARRIER)
    # Behind it has the strip in the side's colour that every carrier has there.
    top['layer'] = np.where(top['co'][:, 2] > .03, LAYER | BACK_ << 4, LAYER)
    loose_ = strips(top, 330, 0, 5, edge=lambda c: np.clip(1 - np.abs(c[:, 1] - 1.13) / .06, 0, 1) * (c[:, 2] > 0))
    neck = cowl()
    more = strips(neck, 48, 0, 8, (.05, .10))
    wrap = join(top, neck, loose_, more)
    back = stands(join(gear[0], top))
    gear += [hung(*p, under) for p in [('mag', -.098, 1.165, 0, .95), ('mag', 0, 1.165, 0, .95), ('mag', .098, 1.165, 0, .95), ('util', -.19, .965, -78, .75), ('med', .1, .965, 155, .7)]]
    body = cuffed(belted(body))
    return [join(body, collar(body)), wrap, boots, gloves], join(*gear), back


def hood_down(body):
    """A hood nobody has on: a fat roll of cloth round the neck, open in front, and its bag on the back."""
    n = 36
    u = np.linspace(0, 1, n + 1)
    a = (u - .5) * 2 * 2.72
    S = (np.cos(a) + 1) / 2
    tip, sway = S ** 2.2, lambda i: .006 * np.sin(a * 3 + i * .8) + .006 * np.sin(a * 5 - i * 1.3)
    rows = [(.080 + 0 * a, 1.490 + 0 * a), (.089 + .006 * S, 1.538 + .020 * S), (.104 + .018 * S, 1.556 + .034 * S), (.126 + .030 * S, 1.554 + .036 * S), (.144 + .046 * S, 1.534 + .026 * S),
            (.152 + .068 * S, 1.506 - .002 * S), (.154 + .076 * S, 1.478 - .055 * tip), (.149 + .072 * S, 1.460 - .110 * tip), (.136 + .060 * S, 1.450 - .150 * tip), (.110 + .030 * S, 1.450 - .130 * tip)]
    co, uv, cuv = [], [], []
    for i, (R, y) in enumerate(rows):
        v = i / (len(rows) - 1)
        R = R + sway(i) * (2 < i < 8) + .006 * np.exp(-(a / .16) ** 2) * (i > 3)
        # In front it runs down into the jacket's opening.
        front = 1 - soft(.0, .30, S)
        co.append(np.stack([np.sin(a) * R * (1 + .12 * (1 - np.abs(np.cos(a)))), y - front * (.030 + .045 * (i > 2)), np.cos(a) * R * .98 - .006], -1))
        uv.append(hood_at(u, np.full(n + 1, v))), cuv.append(np.stack([(u - .5) * .7, np.full(n + 1, v * .28)], -1))
    co = np.array(co)
    for e in (0, -1):
        mid = co[:, e].mean(0)
        co[:, e] = mid + (co[:, e] - mid) * .25 + [0, -.012, 0]
    p = woven(co, np.array(uv), np.array(cuv), body, np.array([0, 1.47, .02]), LAYER)
    k = soft(1.50, 1.57, p['co'][:, 1:2]) * .35
    return p | dict(W=(rigid(p['co'], 'chest') * (1 - k) + rigid(p['co'], 'neck') * k).astype(np.float32))


def jacket():
    """The jacket worn open over the belt, its hood lying on the back, and a slim rig over it."""
    body, boots, gloves = clothes(False)
    shirt()
    cut.measure(body['co'], body['tri'])
    skin_ = dense(body, 250000)
    gear = harness('light', skin_)
    # No belt: the jacket hangs over it.
    gear = [gear[0], gear[2], gear[4]]
    under = np.concatenate([skin_[(np.abs(skin_[:, 0]) < .24) & (skin_[:, 1] > .8)]] + [dense(p) for p in gear])
    back = stands(gear[0])
    gear += [hung(*p, under) for p in [('mag', -.098, 1.185, 0, 1), ('mag', 0, 1.185, 0, 1), ('mag', .098, 1.185, 0, 1), ('radio', .19, 1.2, 62, .85)]]
    pressed(body, True)
    body = cuffed(body)
    # The hood's strings, one longer than the other.
    for x, low in ((-.034, 1.335), (.038, 1.36)):
        y = np.linspace(1.455, low, 7)
        z = np.array([np.quantile(skin_[(np.abs(skin_[:, 0] - x) < .02) & (np.abs(skin_[:, 1] - h) < .012) & (skin_[:, 2] < 0), 2], .05) for h in y])
        q = ribbon(np.c_[x + .004 * np.sin(y * 60), y, G1(z, 1, mode='nearest') - .003], np.tile([0, .2, -1.], (7, 1)), .0075, .005, laid(WEB), 2)
        gear.append(q | dict(W=torso(q['co'])))
    return [join(body, collar(body, -.004)), hood_down(body), boots, gloves], join(*gear), back




def limb_far(co, s):
    a, b = REST[B[f'arm{s}']], REST[B[f'fore{s}']]
    return (co - a) @ unit(b - a)


# Each: how it is made, where its two name tapes go, how many triangles, and how far down the arm the badges are and how big.
SMALL, USUAL = (.05, .078), (.105, .088)
MADE_HERE = {0: (light, (1.385, True), (1.40, False), 11500, USUAL), 2: (plated_, (1.36, True), (1.38, False), 13500, SMALL), 5: (raider_, (1.375, True), (1.36, False), 14500, USUAL),
             6: (shrouded, (1.30, True), None, 13500, USUAL), 7: (jacket, (1.385, True), (1.33, False), 12500, USUAL)}


def outfits_(only):
    for i, (make, ahead, behind, most, sewn_) in MADE_HERE.items():
        if only and str(i) not in only:
            continue
        bodies, gear, back = make()
        # Who has plates on his shoulders wears his badges there.
        on = keep(gear, (gear['layer'][gear['tri']] >> 4 == SHOULDER).all(1) & (np.abs(gear['co'][gear['tri']][..., 0]) > .15).all(1)) if i == 2 else bodies[0]
        badges = [sewn_on(on, 'R', *sewn_, (0, 0, .5, 1)), sewn_on(on, 'L', *sewn_, (.5, 0, .375, .75))]
        names_ = [tape(gear, *at, (.5, .75, .5, .25)) for at in (ahead, behind) if at]
        body = join(*bodies)
        body['band'] = band(body)
        for e in (gear, *badges, *names_):
            e['band'] = np.zeros(len(e['co']))
        save(f'kit{i}', join(body, gear, *badges, *names_), skin=np.load(f'{MADE}/skinb.npy') if i == 0 else np.load(f'{MADE}/skin1.npy'), most=np.array(most), loose=np.array(1.6), back=back)


if __name__ == '__main__':
    only = sys.argv[3:]
    if not only or 'arms' in only:
        arms_sheet()
    if not only or 'plates' in only:
        plates_sheet()
    if not only or 'rags' in only:
        rags_sheet()
    if not only or 'hood' in only:
        ragged_hood()
    outfits_(only)
