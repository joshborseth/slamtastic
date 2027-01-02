"""Step 4. What goes on the head: nine kinds of headgear and, in masks.py and fierce.py, what covers the face, each made to fit all fourteen heads.

uv run --with numpy,scipy,pillow python3 -I tools/soldiers/gear.py <assets folder> <scratch folder> [which]
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import base64

from scipy.ndimage import gaussian_filter as G, gaussian_filter1d as G1
from scipy.optimize import minimize
from common import *
from kits import CLOTH, GEAR, VEST, armour, around, sheet, textures
from worn import STUFF, settle

EYES = (REST[B['eyeR']] + REST[B['eyeL']]) / 2
# Heads are measured from here, as far as they reach in every direction.
HEART = EYES + [0, .02, .085]
WIDE, HIGH = 48, 24
rng = np.random.default_rng(5)


def points(co, tri, n):
    """Evenly spread over the surface."""
    T = co[tri]
    a = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1)
    i = rng.choice(len(tri), n, p=a / a.sum())
    u, v = rng.random((2, n, 1))
    u, v = np.where(u + v > 1, 1 - u, u), np.where(u + v > 1, 1 - v, v)
    return T[i, 0] + (T[i, 1] - T[i, 0]) * u + (T[i, 2] - T[i, 0]) * v


def bins(p):
    d = p - HEART
    r = np.linalg.norm(d, axis=1)
    lon, lat = np.arctan2(d[:, 0], -d[:, 2]) / (2 * np.pi) + .5, np.arcsin(np.clip(d[:, 1] / np.maximum(r, 1e-6), -1, 1)) / np.pi + .5
    return np.minimum((lat * HIGH).astype(int), HIGH - 1) * WIDE + np.minimum((lon * WIDE).astype(int), WIDE - 1), r


def reach(p, far=True):
    """How far something goes in each direction, or how near it comes."""
    i, r = bins(p)
    out = np.full(WIDE * HIGH, 0. if far else 9.)
    (np.maximum if far else np.minimum).at(out, i, r)
    return out


_heads = None


def heads():
    """The usual head, the largest of all, and all their points."""
    global _heads
    if _heads is None:
        all_ = []
        for i in range(14):
            p = np.load(f'{MADE}/face{i}.npz')
            skin = (p['kind'][p['tri']] & (64 | EYE)).max(1) == 0
            all_.append(points(p['co'], p['tri'][skin], 60000))
        R = np.stack([reach(a) for a in all_])
        _heads = np.median(R, 0), R.max(0), np.concatenate(all_)
    return _heads


def fitted(co, tri, scale, gap, at=(0, 0, 0), low=-.25, tight=.3):
    """Turns, moves and scales something until it sits on the usual head with this much room. Starts from `at`, seen from the middle of the head."""
    H = heads()[0]
    p = points(co, tri, 20000)
    lat = np.repeat((np.arange(HIGH) + .5) / HIGH * 2 - 1, WIDE) * np.pi / 2
    w = np.cos(lat) * (np.sin(lat) > low) * (H > 0)

    def moved(x, q):
        a = x[3]
        R = np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]])
        return q @ R.T * scale * x[0] + HEART + [0, x[1], x[2]]

    def cost(x):
        r = reach(moved(x, p), False)
        k = w * (r < 1)
        e = r - H - gap
        return (k * np.where(e < 0, -e * 4, np.minimum(e, .03))).sum() / max(k.sum(), 1) + tight * (x[0] - 1) ** 2 + .02 * x[3] ** 2 + .1 * (w * (r > 1)).sum() / w.sum() * .02
    best = min((minimize(cost, [1, at[1], at[2] + dz, a], method='Nelder-Mead', options=dict(xatol=1e-4, fatol=1e-6, maxiter=700, initial_simplex=[[1, at[1], at[2] + dz, a], [1.06, at[1], at[2] + dz, a], [1, at[1] + .02, at[2] + dz, a], [1, at[1], at[2] + dz + .02, a], [1, at[1], at[2] + dz, a + .1]])) for dz in (0, .02) for a in (0, -.1)), key=lambda r: r.fun)
    print('   fits at', best.x.round(3), 'off by', round(best.fun * 1000, 2), 'mm')
    return lambda q: moved(best.x, q)


def cap(p, slack=.004, neck=False):
    """How near it comes to the middle of the head in each direction: whatever is under it has to be smaller. In millimetres, 0 where it leaves the head alone. `neck`: it goes into the collar, and the skin below its hem stays inside as well."""
    # What closes a hat from below says nothing about the head in it.
    T = p['co'][p['tri']]
    n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
    down = n[:, 1] < -.6 * np.linalg.norm(n, axis=1)
    # A direction counts once most of it is covered: straps hide nothing.
    q = points(p['co'], p['tri'][~down], 400000)
    v = q - HEART
    r = np.linalg.norm(v, axis=1)
    lon = np.minimum(((np.arctan2(v[:, 0], -v[:, 2]) / (2 * np.pi) + .5) * WIDE * 3).astype(int), WIDE * 3 - 1)
    lat = np.minimum(((np.arcsin(np.clip(v[:, 1] / np.maximum(r, 1e-6), -1, 1)) / np.pi + .5) * HIGH * 3).astype(int), HIGH * 3 - 1)
    fine = np.full((HIGH * 3, WIDE * 3), 9.)
    np.minimum.at(fine, (lat, lon), r)
    fine = fine.reshape(HIGH, 3, WIDE, 3).transpose(0, 2, 1, 3).reshape(HIGH, WIDE, 9)
    r = np.where((fine < .26).sum(-1) >= 7, fine.min(-1), 9)
    r = np.where(r < .26, np.clip((r - slack) * 1000, 1, 255), 0)
    if neck:
        for c in r.T:
            on = np.flatnonzero(c)
            if len(on) > 1:
                c[:on[0]] = min(c[on[0]], c[on[1]]) - 3
    return base64.b64encode(r.astype(np.uint8).tobytes()).decode()


def headed(co, low=1.575, deep=.07):
    """Hangs it on the head, and on the neck further down."""
    W = rigid(co, 'head')
    k = np.clip((low - co[:, 1]) / deep, 0, 1)
    k = k * k * (3 - 2 * k)
    W[:, B['head']], W[:, B['neck']] = 1 - k, k
    return W


def thing(file):
    """A piece that comes without a person: in our directions, but at its own size."""
    d = dict(np.load(f'{RAW}/gear_{file}.npz'))
    d['co'], d['nor'] = game(d['co']), game(d['nor'])
    return d


def placed(d, move):
    d = dict(d)
    d['co'] = move(d['co'])
    d['W'] = headed(d['co'])
    return d


def own(d):
    return d['tv'], d['tl'], islands(np.unique(np.c_[d['tv'].reshape(-1), np.round(d['uv'][d['tl'].reshape(-1)] * 8192).astype(int)], axis=0, return_inverse=True)[1].reshape(-1, 3))


def onto(q, dst=(0, 0, 1, 1), src=(0, 0, 1, 1)):
    """From one rectangle of a picture to another one of a quarter sheet."""
    a, b = np.array(src[:2]), np.array(dst[:2])
    k = (np.array(dst[2:]) - b) / (np.array(src[2:]) - a)
    return lambda uv: (b + (uv - a) * k + [q % 2, q // 2]) / 2


class Tile:
    """A quarter of a sheet, put together from pieces."""
    def __init__(s, name):
        n = 1024
        s.name, s.a = name, [np.full((n, n, 3), .1, np.float32), np.tile(np.float32([.5, .5, 1]), (n, n, 1)), np.full((n, n, 1), .75, np.float32), np.zeros((n, n, 3), np.float32)]

    def lay(s, out, dst=(0, 0, 1, 1), src=(0, 0, 1, 1)):
        from PIL import Image
        x0, y0, x1, y1 = (int(round(v * 1024)) for v in dst)
        for a, o in zip(s.a, out):
            o = o if o.ndim == 3 else o[..., None]
            h, w = o.shape[:2]
            box = (src[0] * w, src[1] * h, src[2] * w, src[3] * h)
            for c in range(a.shape[-1]):
                a[y0:y1, x0:x1, c] = np.asarray(Image.fromarray(o[..., c].astype(np.float32)).resize((x1 - x0, y1 - y0), Image.LANCZOS if box[2] - box[0] > x1 - x0 else Image.BICUBIC, box=box))
        return s

    def save(s):
        c, n, r, m = s.a
        write(s.name, c, n, r[..., 0], np.clip(m, 0, 1))


def ground(shape, T, isle, of, printed, out, k=1.):
    """Which part of the picture is dyed how, with every hole painted over."""
    h, w = shape
    ids = np.zeros((h, w), np.uint8)
    for r in (CLOTH, VEST, GEAR, 9):
        ids[drawn((h, w), T[of[isle] == r]) > 0] = r
    if len(printed):
        ids[drawn((h, w), T[np.isin(isle, list(printed))]) > 0] += 100
    used = ids > 0
    ids = spread(ids)
    hole = drawn((h, w), [np.array(p) / 2000 * [w, h] for p in out]) > 0
    return np.where(ids % 100 == 9, 0, ids % 100).astype(np.uint8), ids > 100, used, hole


def scan(who, end, use, region, printed=(), out=()):
    """A piece somebody wore: its triangles, and its pictures as the shader wants them. `region` says which islands are dyed how; the others stay as they are."""
    d = person(who)
    tv, tl, isle = tangle(d, end)
    on = np.isin(isle, list(use)) if use is not None else np.ones(len(isle), bool)
    of = np.full(isle.max() + 1, 9)
    for r, l in region.items():
        of[list(l)] = r
    col, nor, spec = textures(who, end)
    h, w = col.shape[:2]
    T = (d['uv'][tl] * [1, -1] + [0, 1]) * [w, h]
    R, camo, used, hole = ground((h, w), T[on], isle[on], of, printed, out)
    return d, tv[on], tl[on], isle[on], sheet(col, nor, spec, R, camo, used, hole)


box = lambda x0, y0, x1, y1: [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
ARMS = [[(1215, 1138), (1326, 1100), (1340, 1136), (1229, 1178)]]


def done(name, p, most=None, cover=True, band=0., neck=False, **more):
    p.setdefault('band', np.full(len(p['co']), band))
    if cover:
        more['cap'] = np.array(cap(p, neck=neck))
    if most:
        more['most'] = most
    save(name, p, **more)


def stiff(p):
    """Everything on the head, whatever it hung on before."""
    p['W'] = rigid(p['co'], 'head')
    return p


def helmets():
    """Two from the free kit: a covered one with a night sight pushed up, and one cut high over a headset."""
    for n, name in ((2, 'night'), (3, 'high')):
        d = np.load(f'{RAW}/armour_{name}.npz')
        co, nor = settle(name, d['co'].reshape(-1, 3), d['nor'].reshape(-1, 3))
        uv = d['uv'].reshape(-1, 2) * [1, -1] + [0, 1]
        tri = np.arange(len(co)).reshape(-1, 3)
        shell = np.isin(d['stuff'], [STUFF.index('print')])
        co = fitted(co, tri[shell], 1.0, .012, (0, 0, 0), low=.1)(co)
        T, t = co[tri], uv[tri]
        e, f = t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]
        size = np.sqrt(np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1).sum() / np.abs(e[:, 0] * f[:, 1] - e[:, 1] * f[:, 0]).sum())
        _, first, inv = np.unique(np.c_[np.round(co * 2e5), np.round(uv * 16384), np.round(nor * 40)].astype(int), axis=0, return_index=True, return_inverse=True)
        m = len(first)
        done(f'head{n}', dict(co=co[first], nor=nor[first], uv=onto(n - 1)(uv[first]), cuv=uv[first] * size, W=rigid(co[first], 'head'), tri=inv.reshape(-1, 3), layer=np.full(m, 8), kind=np.zeros(m, int), isle=np.zeros(m, int)))
        armour(name, [f'h{n}'])


def assault():
    d, glass = thing('assault_0'), thing('assault_2')
    move = fitted(d['co'], d['tv'], .0052, .012, (0, -.12, 0), low=.1)
    tv, tl, isle = own(d)
    col, nor, arm = (picture(f'{RAW}/gear_assault_Helmet_Base_{k}.png') for k in ('color', 'normal', 'arm'))
    T = (d['uv'][tl] * [1, -1] + [0, 1])
    of = np.full(isle.max() + 1, 9)
    printed = set()
    for j in range(isle.max() + 1):
        x, y = T[isle == j].reshape(-1, 2).mean(0)
        if x < .4 and y < .4 or .36 < x < .56 and y < .2 or x < .36 and .33 < y < .56:
            of[j] = VEST
        px = T[isle == j].reshape(-1, 2)
        s = lin(col[(px[:, 1] % 1 * 1023).astype(int), (px[:, 0] % 1 * 1023).astype(int)]).mean(0)
        if (y > .52 and x > .62 and y < .63) or (y > .86 and x > .33):
            of[j] = CLOTH
            printed.add(j)
    R, camo, used, hole = ground((1024, 1024), T * 1024, isle, of, printed, [box(565, 770, 950, 840), box(700, 895, 815, 1030)])
    out = list(sheet(col, nor, 1 - arm[..., 1:2], R, camo, used, hole))
    out[2] = np.where(R > 0, out[2], np.clip(arm[..., 1], .35, 1))
    w = placed(d, move)
    # The goggles go by themselves, so that another mask can take their place.
    glass_co = move(glass['co'])
    lo, hi = glass_co.min(0) - [.012, .014, .02], glass_co.max(0) + [.012, .014, .012]
    mid = np.stack([w['co'][tv[isle == j]].reshape(-1, 3).mean(0) for j in range(isle.max() + 1)])
    big = np.stack([np.ptp(w['co'][tv[isle == j]].reshape(-1, 3), axis=0) for j in range(isle.max() + 1)])
    eye = (np.abs(mid[:, 1] - glass_co[:, 1].mean()) < .034) & (mid[:, 2] < hi[2]) & (big[:, 1] < .1)
    rim = eye[isle]
    # The microphone is half as big. It and the wire it is on are bent down, or they look like a moustache.
    ends = (mid[:, 1] < 1.66) & (mid[:, 2] < -.17)
    wire = (mid[:, 1] > 1.645) & (mid[:, 1] < 1.675) & (mid[:, 2] < -.1) & (mid[:, 0] < -.03) & (big[:, 2] > .1)
    print('   microphone', np.flatnonzero(ends), np.flatnonzero(wire))
    for j in np.flatnonzero(ends | wire):
        v = np.unique(tv[isle == j])
        c = w['co'][v]
        if ends[j]:
            c = (c - [-.027, 1.64, -.196]) * .5 + [-.029, 1.638, -.192]
        t = np.clip((c[:, :1] + .106) / .078, 0, 1.1) ** 2
        w['co'][v] = c + t * [-.012, -.030, .020]
    print('   goggles', rim.sum(), 'of', len(rim))
    done('head1', stiff(part(w, tv[~rim], tl[~rim], isle[~rim], onto(0), 8)), 3000)
    g = placed(glass, move)
    a = part(w, tv[rim], tl[rim], isle[rim], onto(0), 8)
    gv, gl, gi = own(g)
    # The lens looks at a spot of the sheet that is only dark glass.
    b = part(g, gv, gl, gi, lambda uv: (np.broadcast_to([.985, .02], uv.shape) + uv * .01) / 2, 8, TEAM)
    # One smooth curve from side to side, or it mirrors the world in splinters.
    co = b['co']
    n = (co - [0, co[:, 1].mean(), co[:, 2].min() + .16]) * [1, .8, 1]
    b['nor'] = n / np.linalg.norm(n, axis=1, keepdims=True)
    done('head1g', stiff(join(a, b)), 900, cover=False)
    out[0][:40, 990:], out[2][:40, 990:], out[3][:40, 990:] = .16, .17, 0
    out[1][:40, 990:] = [.5, .5, 1]
    Tile('h1').lay(out).save()


def visor():
    ds = [thing(f'visor_{i}') for i in range(5)]
    at, all_ = 0, {k: [] for k in ('co', 'tv', 'tl', 'uv', 'nor')}
    lt = 0
    for d in ds:
        for k in all_:
            all_[k].append(d[k] + at if k == 'tv' else d[k] + lt if k == 'tl' else d[k])
        at, lt = at + len(d['co']), lt + len(d['uv'])
    d = {k: np.concatenate(v) for k, v in all_.items()}
    move = fitted(d['co'], d['tv'], 1.03, .012, (0, 0, 0), low=.1)
    tv, tl, isle = own(d)
    col, nor, arm = (picture(f'{RAW}/gear_visor_material_0_{k}.png') for k in ('color', 'normal', 'arm'))
    T = d['uv'][tl] * [1, -1] + [0, 1]
    of, kind = np.full(isle.max() + 1, 9), np.zeros(isle.max() + 1, int)
    from PIL import Image, ImageDraw
    for j in range(isle.max() + 1):
        m = drawn((512, 512), T[isle == j] * 512) > 0
        c = col[::2, ::2][m]
        if not len(c):
            continue
        r, g, b = np.median(c, 0)
        area = m.sum()
        if r > .8 and b < .25:
            of[j], kind[j] = 9, TEAM
        elif r > .7 and b > .55:
            of[j] = VEST
        elif g > r and g > b + .03:
            of[j] = CLOTH
        elif r > .5 and b < .35:
            of[j] = GEAR
        elif area > 6000 and b > r:
            kind[j] = TEAM | 128
    out = [box(676, 731, 782, 788), box(400, 915, 448, 1040), box(1560, 14, 1622, 84), box(1055, 245, 1108, 304), box(1450, 830, 1484, 914), box(1015, 895, 1096, 966), box(500, 1272, 540, 1356)]
    R, camo, used, hole = ground((1024, 1024), T * 1024, isle, of, (), out)
    o = list(sheet(col, nor, 1 - arm[..., 1:2], R, camo, used, hole))
    o[2] = np.where(R > 0, o[2], np.clip(arm[..., 1], .3, 1))
    paint = drawn((1024, 1024), T[np.isin(isle, np.flatnonzero(kind == TEAM))] * 1024) > 0
    lum = lin(col) @ np.float32([.4, .5, .1])
    o[0] = np.where(paint[..., None], srgb(np.clip(lum / max(np.median(lum[paint]), .01), .1, 1.6) * .42)[..., None], o[0])
    glass = drawn((1024, 1024), T[np.isin(isle, np.flatnonzero(kind & 128))] * 1024) > 0
    print('   visor', [(int(k), int((of == k).sum())) for k in np.unique(of)], 'team', (kind == TEAM).sum(), 'glass', glass.mean().round(3))
    o[0], o[2] = np.where(glass[..., None], .13, o[0]), np.where(glass, .07, o[2])
    o[1] = np.where(glass[..., None], [.5, .5, 1], o[1])
    w = placed(d, move)
    done('head8', stiff(part(w, tv, tl, isle, onto(0), 9, (kind & 127)[isle])), 3600)
    Tile('h8').lay(o).save()


def soft():
    """Cap, beanie, beret and hood share a tile."""
    t = Tile('s0')
    L, Q = 10, 1
    CAP = {1, 6, 8, 9, 13, 16, 17}
    d, tv, tl, isle, out = scan('Military_Male_02', 'head', CAP, {CLOTH: CAP}, CAP, [box(1680, 1140, 1880, 1220)])
    src, dst = (0, .46, 1, 1), (0, 0, 1, .5)
    done('head5', stiff(part(d, tv, tl, isle, onto(Q, dst, src), L)))
    t.lay(out, dst, src)
    import knits
    knits.beanie(t, (0, .5, .5, 1))
    BERET = {1, 5, 10, 12, 13}
    d, tv, tl, isle, out = scan('Police_Male_04', 'head', BERET, {VEST: BERET})
    src, dst = (.545, .62, 1, 1), (.5, .5, 1, .9)
    # Its hem lies along the bottom of the picture, further left than the rest.
    p = part(d, tv, tl, isle, lambda uv: uv, L)
    a, b = onto(Q, dst, src), onto(Q, (.5, .9, 1, 1), (.41, .955, 1, 1))
    hem = np.isin(p['isle'], [5, 12, 13])
    p['uv'] = np.where(hem[:, None], b(p['uv']), a(p['uv']))
    done('head9', stiff(p))
    t.lay(out, dst, src).lay(out, (.5, .9, 1, 1), (.41, .955, 1, 1)).save()


def hood():
    HOOD = {2, 10, 11}
    d, tv, tl, isle, out = scan('Male_Adult_18', 'body', HOOD, {CLOTH: HOOD})
    src, dst = (.255, .66, .745, .885), (0, 0, 1, .5)
    p = part(d, tv, tl, isle, onto(2, dst, src), 10)
    done('head7', p)
    Tile('s1').lay(out, dst, src).save()


def headset():
    """The headphones of the second uniform, with a band over the head."""
    d = person('Military_Male_01')
    tv, tl, isle = tangle(d, 'equipment')
    on = d['W'][tv].sum(1)[:, B['head']] > 1
    p = part(d, tv[on], tl[on], isle[on], quad(3), 7)
    # The band: a strip of the same padding, laid over the usual head from ear to ear.
    H = heads()[1].reshape(HIGH, WIDE)
    c = p['co']
    ear = [c[c[:, 0] > .05], c[c[:, 0] < -.05]]
    y0, z0 = np.concatenate(ear)[:, 1].max() - .012, np.median(np.concatenate(ear)[:, 2])
    n, rows = 25, []
    for a in np.linspace(-np.pi / 2, np.pi / 2, n):
        base = np.array([np.sin(a), np.cos(a), 0])
        o = np.array([0, y0, z0])
        # As far out as the largest head goes, and a little more.
        best = 0
        for r in np.linspace(.05, .2, 60):
            q = o + base * r
            i, l = bins(q[None])
            if l[0] < heads()[1][i[0]]:
                best = r
        rows.append(best)
    r = G1(np.array(rows), 2, mode='nearest') + .008
    co, nor, uv, tri = [], [], [], []
    for i, a in enumerate(np.linspace(-np.pi / 2, np.pi / 2, n)):
        out = np.array([np.sin(a), np.cos(a), 0])
        for z, up in ((-.013, 0), (-.012, .006), (.012, .006), (.013, 0)):
            co.append([0, y0, z0 + z] + out * (r[i] + up))
            nor.append(out * (1 if up else .3) + [0, 0, np.sign(z) * (.35 if up else 1)])
            uv.append([.015 + .35 * i / (n - 1), .245 + (z + .013) / .026 * .012])
        if i:
            k = i * 4
            for j in range(3):
                tri += [(k - 4 + j, k + j, k + j + 1), (k - 4 + j, k + j + 1, k - 3 + j)]
    m = len(co)
    nor = np.array(nor)
    T = np.array(co)[np.array(tri)]
    turn = (np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]) * (T.mean(1) - [0, y0, z0])).sum(1) < 0
    tri = np.where(turn[:, None], np.array(tri)[:, ::-1], tri)
    b = dict(co=np.array(co), nor=nor / np.linalg.norm(nor, axis=1, keepdims=True), uv=quad(3)(np.array(uv)), cuv=np.array(uv), W=rigid(np.array(co), 'head'), tri=tri, layer=np.full(m, 7), kind=np.zeros(m, int), isle=np.full(m, 950))
    # The mark by which the game knows the band.
    p['band'], b['band'] = np.zeros(len(p['co'])), np.full(m, .1)
    # Bent to every head by itself, hair and all: how much further in it goes, from ear to ear.
    fits = []
    for f in range(14):
        h = np.load(f'{MADE}/face{f}.npz')
        q = points(h['co'], h['tri'][(h['kind'][h['tri']] & EYE).max(1) == 0], 120000) - [0, y0, z0]
        q = q[np.abs(q[:, 2]) < .022]
        a, d = np.arctan2(q[:, 0], q[:, 1]), np.hypot(q[:, 0], q[:, 1])
        own_ = np.array([np.quantile(d[np.abs(a - t) < .09], .93) for t in np.linspace(-np.pi / 2, np.pi / 2, n)])
        fits.append(r - G1(own_, 1, mode='nearest') - .003)
    print('   band', np.array(fits)[:, n // 2].round(3))
    done('head4', join(stiff(p), b), cover=False, fits=np.array(fits), arch=np.array(y0))


ALL = dict(helmets=helmets, assault=assault, visor=visor, soft=soft, hood=hood, headset=headset)
if __name__ == '__main__':
    for name in sys.argv[3:] or ALL:
        ALL[name]()
