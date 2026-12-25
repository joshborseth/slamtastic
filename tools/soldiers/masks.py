"""Step 4b. What covers the face. Breather, shades and respirator are pieces of others made to fit; the scarf and the skull are drawn here, the balaclava in knits.py.

uv run --with numpy,scipy,pillow python3 -I tools/soldiers/masks.py <assets folder> <scratch folder> [which]
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scipy.ndimage import distance_transform_edt, maximum_filter, zoom
from gear import *

AXIS = -.01
SHEMAGH, HOODED, BONE = (0, 0, 1, .5), (0, .5, .5, 1), (.5, .5, 1, 1)
FACE, LENS, PLAIN = (0, 0, .7, .7), (.7, 0, 1, .15), (.72, .32, .98, .58)


def shell(points, ys, n, soft=(1.2, 1.2)):
    """How far something reaches from the neck's own axis, for each height and direction. 0 is the front."""
    phi = np.arctan2(points[:, 0], -(points[:, 2] - AXIS))
    r = np.hypot(points[:, 0], points[:, 2] - AXIS)
    j = np.round((points[:, 1] - ys[0]) / (ys[1] - ys[0])).astype(int)
    i = np.round((phi / (2 * np.pi) + .5) * n).astype(int) % n
    out, ok = np.zeros((len(ys), n)), (j >= 0) & (j < len(ys))
    np.maximum.at(out, (j[ok], i[ok]), r[ok])
    out = maximum_filter(out, 3, mode=('nearest', 'wrap'))
    return G(out, soft, mode=('nearest', 'wrap'))


def usual(ys, n, k=.6, soft=(1.2, 1.2)):
    """The same for the fourteen heads: most of them are inside it, and what sticks out is pushed in."""
    return np.quantile(np.stack([shell(a, ys, n, soft) for a in np.split(heads()[2], 14)]), k, axis=0)


def bump(h, dx, dy):
    """The slopes of a relief in metres, as a picture of normals."""
    gy, gx = np.gradient(h, dy, axis=0), np.gradient(h, dx, axis=1)
    n = np.stack([-gx, gy, np.ones_like(h)], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True)


def laid(R, ys, top, bottom, rows, cols, place, layer):
    """A cloth round the head: a net between two edges, `R` metres out. `top` and `bottom` are heights by direction."""
    n = R.shape[1]
    phi = np.linspace(-np.pi, np.pi, cols + 1)
    v = np.linspace(0, 1, rows + 1)
    y = top(phi)[None] * (1 - v[:, None]) + bottom(phi)[None] * v[:, None]
    ring = np.pad(R, ((0, 0), (0, 1)), mode='wrap')
    fi, fj = np.clip((phi / (2 * np.pi) + .5) * n, 0, n - 1e-6), np.clip((y - ys[0]) / (ys[1] - ys[0]), 0, len(ys) - 1.001)
    i, j = np.broadcast_to(np.floor(fi).astype(int), y.shape), np.floor(fj).astype(int)
    a, b = fi - np.floor(fi), fj - j
    r = (ring[j, i] * (1 - a) + ring[j, i + 1] * a) * (1 - b) + (ring[j + 1, i] * (1 - a) + ring[j + 1, i + 1] * a) * b
    co = np.stack([np.sin(phi) * r, y, AXIS - np.cos(phi) * r], -1)
    nor = np.cross(np.gradient(co, axis=1), np.gradient(co, axis=0))
    nor *= -np.sign((nor * (co - [0, 0, AXIS]) * [1, 0, 1]).sum(-1, keepdims=True)) * -1
    nor[:, 0] = nor[:, -1] = nor[:, 0] + nor[:, -1]
    nor /= np.linalg.norm(nor, axis=-1, keepdims=True)
    q = np.arange((rows + 1) * (cols + 1)).reshape(rows + 1, cols + 1)
    A, B_, C_, D = q[:-1, :-1], q[:-1, 1:], q[1:, 1:], q[1:, :-1]
    tri = np.concatenate([np.stack([A, D, C_], -1).reshape(-1, 3), np.stack([A, C_, B_], -1).reshape(-1, 3)])
    co, nor = co.reshape(-1, 3), nor.reshape(-1, 3)
    T = co[tri]
    if ((np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]) * nor[tri[:, 0]]).sum(1) < 0).mean() > .5:
        tri = tri[:, ::-1]
    u = np.broadcast_to(phi / (2 * np.pi) + .5, y.shape)
    uv = np.stack([u, np.broadcast_to(v[:, None], y.shape)], -1).reshape(-1, 2)
    m = len(co)
    return dict(co=co, nor=nor, uv=place(uv), cuv=np.stack([u.ravel() * .72 - .36, co[:, 1] - 1.6], -1), W=headed(co), tri=tri, layer=np.full(m, layer), kind=np.zeros(m, int), isle=np.zeros(m, int))


def cotton(shape, metres):
    """Unevenness of woven cloth."""
    r = np.random.default_rng(3).random(shape).astype(np.float32)
    return 1 + (G(r, .8, mode='wrap') - .5) * .5 + (G(r, 6, mode='wrap') - .5) * 1.4


def shemagh(t):
    ys = np.arange(1.42, 1.76, .003)
    n = 240
    skin = usual(ys, n)
    collars = np.zeros_like(skin)
    for i in range(4):
        p = np.load(f'{MADE}/kit{i}.npz')
        near = np.hypot(p['co'][p['tri']][..., 0], p['co'][p['tri']][..., 2] - AXIS).max(1) < .145
        tri = p['tri'][near & (p['co'][p['tri']][..., 1].max(1) < 1.64)]
        # The microphone lead of the fourth uniform may stick out of it.
        collars = np.maximum(collars, np.minimum(shell(points(p['co'], tri, 120000), ys, n), .125))
    R = np.maximum(skin, collars)
    # Cloth spans hollows: from the chin straight down to the chest.
    for i in range(n):
        for j in range(1, len(ys) - 1):
            lo, hi = R[:j, i], R[j + 1:, i]
            a, b = (ys[j] - ys[:j]), (ys[j + 1:] - ys[j])
            # The highest line between something below and something above.
            k, l = np.argmax(lo - a * .55), np.argmax(hi - b * .55)
            R[j, i] = max(R[j, i], (lo[k] * b[l] + hi[l] * a[k]) / (a[k] + b[l]))
    R = G(R, (3, 5), mode=('nearest', 'wrap'))
    top = lambda p: np.where(np.abs(p) < 1.75, 1.677 + .011 * np.exp(-(p / .16) ** 2) - .006 * np.exp(-((np.abs(p) - .55) / .3) ** 2), 1.677) - .012 * np.clip((np.abs(p) - 1.75) / 1.2, 0, 1)
    bottom = lambda p: 1.487 + .057 * np.clip((np.abs(p) - .35) / .9, 0, 1) ** 1.3 - .022 * np.clip((np.abs(p) - 2.2) / .7, 0, 1)
    # The relief, fine: rolls of cloth one over the other, each sagging in front, with folds that run together at the sides.
    H, W = 512, 1024
    phi = (np.arange(W) + .5) / W * 2 * np.pi - np.pi
    v = (np.arange(H) + .5) / H
    y = top(phi)[None] * (1 - v[:, None]) + bottom(phi)[None] * v[:, None]
    r2 = np.random.default_rng(11)
    noise = lambda sx, sy, k: (lambda a: (a - a.mean()) / a.std() * k)(G(r2.random((H, W)), (sy, sx), mode=('nearest', 'wrap')))
    relief, edge = np.full((H, W), -1.), np.zeros((H, W))
    for k, (mid, sag, wide, turn, lift) in enumerate(((1.515, .012, .062, 1.0, 0), (1.553, .018, .056, -.7, .003), (1.598, .02, .056, .5, .005), (1.645, .012, .062, -.25, .0065))):
        c = mid - sag * np.cos(phi * .5) ** 2 + .012 * np.sin(phi + turn) + .006 * np.sin(phi * 2 + turn * 3) + noise(60, 60, .0016)
        pinch = 1 - .3 * np.exp(-((np.abs(phi) - 1.9) / .5) ** 2)
        s = (y - c) / (wide * pinch)
        roll = np.sqrt(np.clip(1 - s * s, 0, 1)) * .0125
        # Each roll is thickest low down, where it lies over the next.
        roll *= 1 + .35 * np.clip(-s, 0, 1)
        q = s * (2.6 + k * .5) + noise(46, 20, .24) + .5 * np.sin(phi * 1.5 + k * 2)
        fold = 1 - np.abs(((q * .5 + .5) % 1) * 2 - 1)
        fold = fold ** 1.6 * .0068 * np.clip(1.15 - np.abs(s), 0, 1) * (1 + noise(50, 30, .35))
        h = np.where(np.abs(s) < 1, roll + fold + lift, -1)
        relief = np.maximum(relief, h)
    relief = np.maximum(relief, 0)
    relief = G(relief, 1.1, mode=('nearest', 'wrap')) + noise(9, 5, .00022)
    # The low mesh carries the rolls, the picture the folds.
    coarse = G(relief, (9, 11), mode=('nearest', 'wrap'))
    rows, cols = 16, 56
    p = laid(R + .003, ys, top, bottom, rows, cols, onto(0, SHEMAGH), 10)
    q = p['uv'] * 2
    out = coarse[np.clip((q[:, 1] * 2 * H).astype(int), 0, H - 1), np.clip((q[:, 0] * W).astype(int), 0, W - 1)] + .002
    seam = np.arange(rows + 1) * (cols + 1)
    out[seam] = out[seam + cols]
    side = p['co'] - [0, 0, AXIS]
    side[:, 1] = 0
    p['co'] += side / np.linalg.norm(side, axis=1, keepdims=True) * out[:, None]
    # Its upper edge lies on the skin.
    done('mask3', p, 1500)
    dx, dy = .75 / W, .19 / H
    nor = bump(relief - coarse, dx, dy)
    deep = np.exp(np.clip(sum((G(relief, s * .4, mode=('nearest', 'wrap')) - G(relief, s, mode=('nearest', 'wrap'))) * k for s, k in ((4, 320), (10, 170), (24, 90))), -1.5, .35))
    # The old pattern of the desert: a net of small hooks, wider toward the hem.
    X, Y = np.meshgrid(np.arange(W) / W * .75, y[:, 0] * 0 + np.arange(H) / H * .19)
    X, Y = X + (relief - coarse) * 1.5 + noise(40, 40, .0012), Y + (relief - coarse) * 2.5 + noise(40, 40, .0012)
    a, b = (X + Y) / .011, (X - Y) / .011
    fa, fb = np.abs((a % 1) - .5) * 2, np.abs((b % 1) - .5) * 2
    hooks = np.clip((np.maximum(np.minimum(fa, .75) * (((a // 1) % 2) * .6 + .4), np.minimum(fb, .75) * (((b // 1) % 2) * .6 + .4)) - .5) / .12, 0, 1)
    print_ = 1.25 - .92 * G(hooks, .7)
    shade = deep * print_ * cotton((H, W), .001)
    shade /= np.median(shade[deep > .8])
    one = np.ones((H, W), np.float32)
    t.lay((srgb(np.clip(shade, 0, 2) * .5)[..., None].repeat(3, -1), nor * .5 + .5, one * .93, np.stack([one * 0, one, one * 0], -1)), SHEMAGH)


def skull(t):
    ys = np.arange(1.52, 1.72, .002)
    n = 300
    R = usual(ys, n, .6, (1.6, 2.2)) + .0035
    # Under the jaw it follows the throat only a little way.
    hang = lambda x, a, b: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
    top = lambda p: 1.671 + .017 * np.exp(-(p / .105) ** 2) + .012 * hang(np.abs(p), .75, 1.35) - .008 * hang(np.abs(p), 1.7, 2.4)
    bottom = lambda p: 1.566 + .022 * hang(np.abs(p), .5, 1.4) + .05 * hang(np.abs(p), 1.7, 2.4)
    cols = np.r_[np.linspace(-np.pi, -1.7, 7)[:-1], np.linspace(-1.7, 1.7, 45), np.linspace(1.7, np.pi, 7)[1:]]
    real = np.linspace
    np.linspace = lambda a, b, k=50, **o: cols if (a, b) == (-np.pi, np.pi) else real(a, b, k, **o)
    # Nearly all of the picture belongs to the front.
    to = lambda uv: np.stack([np.interp(uv[:, 0], [0, .5 - 1.7 / 2 / np.pi, .5 + 1.7 / 2 / np.pi, 1], [0, .04, .96, 1]), uv[:, 1]], -1)
    p = laid(R, ys, top, bottom, 14, len(cols) - 1, lambda uv: onto(0, BONE)(to(uv)), 10)
    np.linspace = real
    done('mask5', p, 1500)
    from PIL import Image, ImageDraw
    K = 2048
    im, line = Image.new('L', (K, K)), Image.new('L', (K, K))
    d, e = ImageDraw.Draw(im), ImageDraw.Draw(line)

    def at(x, y):
        """From centimetres across and height in metres to the picture."""
        phi = x / 11.4
        k = (top(np.array(phi)) - y) / (top(np.array(phi)) - bottom(np.array(phi)))
        return (np.interp(phi, [-1.7, 1.7], [.04, .96]) * K, float(k) * K)

    def smooth(pts, n=14):
        """A soft closed curve through the points."""
        P = np.array(pts, float)
        out = []
        for i in range(len(P)):
            a, b, c, g = P[i - 1], P[i], P[(i + 1) % len(P)], P[(i + 2) % len(P)]
            for s in np.arange(n) / n:
                out.append(.5 * (2 * b + (c - a) * s + (2 * a - 5 * b + 4 * c - g) * s * s + (3 * b - a - 3 * c + g) * s ** 3))
        return out
    fill = lambda pts, v, dr=d: [dr.polygon([at(x * k, y) for x, y in smooth(pts)], fill=v) for k in (1, -1)]
    # The upper jaw with the cheekbones, the lower jaw, then what is hollow.
    fill([(-.5, 1.692), (1.2, 1.688), (2.2, 1.674), (4.5, 1.668), (7.5, 1.673), (11.5, 1.684), (13.5, 1.682), (11.5, 1.672), (8.6, 1.661), (6.4, 1.6525), (5.2, 1.645), (4.6, 1.634), (3.4, 1.628), (-.5, 1.628)], 235)
    fill([(-.5, 1.6245), (3.2, 1.6245), (4.6, 1.629), (6.2, 1.6245), (7.8, 1.63), (9.0, 1.648), (10.4, 1.655), (11.2, 1.640), (10.3, 1.615), (8.0, 1.594), (5.2, 1.579), (2.4, 1.571), (-.5, 1.570)], 226)
    fill([(.12, 1.672), (.55, 1.667), (1.05, 1.656), (1.35, 1.647), (.95, 1.6435), (.45, 1.6465), (.12, 1.649)], 6)
    fill([(5.4, 1.6405), (6.9, 1.6475), (8.2, 1.652), (8.6, 1.646), (7.6, 1.634), (6.2, 1.6285), (5.2, 1.632)], 4)
    # Teeth: dark behind, then one by one.
    fill([(-.5, 1.6385), (2.4, 1.638), (4.4, 1.6355), (5.0, 1.629), (4.4, 1.6165), (2.4, 1.6115), (-.5, 1.611)], 10)
    wide = [.86, .72, .8, .72, .7, .72, .6]
    for low in (0, 1):
        x = .04
        for k, w in enumerate(wide):
            w *= .86 if low else 1
            m = x + w / 2
            lift = .00011 * m ** 2.2
            y0, y1 = (1.6385 + lift * .2, 1.6262 + lift * .5) if not low else (1.6242 + lift * .5, 1.6125 + lift)
            if k == 2 and not low:
                y1 -= .0014
            a = w / 2 - .035
            fill([(m - a, y0), (m, y0 + .0008), (m + a, y0), (m + a * 1.02, (y0 + y1) / 2), (m + a * .8, y1), (m, y1 - .0005), (m - a * .8, y1), (m - a * 1.02, (y0 + y1) / 2)], 245 - k * 9)
            fill([(m - .02, y0 + (.008 if not low else -.0125)), (m + .02, y0 + (.008 if not low else -.0125)), (m + .02, y0 + (.002 if not low else -.012)), (m - .02, y0 + (.002 if not low else -.012))], 120, e)
            x += w + .03
    bone, roots = (np.asarray(i, np.float32) / 255 for i in (im, line))
    down = lambda a: a.reshape(512, 4, 512, 4).mean((1, 3))
    r2 = np.random.default_rng(4)
    cloud = lambda s: (lambda a: (a - a.mean()) / a.std())(G(r2.random((K, K)), s))
    inside = distance_transform_edt(bone > .4)
    paint = np.clip(G(bone, 2.2), 0, 1)
    # Bone is rounder and dirtier toward its edges, with cracks, and the paint has worn off here and there.
    tone = .55 + .45 * np.clip(inside / 26, 0, 1) - .12 * np.clip(cloud(40), -1, 1) - .1 * np.clip(cloud(7), -1, 2) - G(roots, 5) * .35
    cracks = np.abs(cloud(22) + .35 * cloud(6)) < .035
    tone *= 1 - .45 * G((cracks & (cloud(90) > .5)).astype(np.float32), 1.3)
    worn = np.clip((cloud(3) + cloud(12) * .8 - 1.75) * 2.5, 0, 1)
    k = paint * (1 - worn)
    colour = np.stack([k * np.clip(tone, .1, 1) * c for c in (.80, .76, .66)], -1) + (1 - k)[..., None] * np.array([.018, .018, .02])
    h = down(G(bone, 5) * .0005 + G(bone, 16) * .0004)
    nor = bump(h, .39 / 512, .11 / 512)
    colour = np.stack([down(colour[..., c]) for c in range(3)], -1).astype(np.float32)
    kk = down(k.astype(np.float32))
    t.lay((srgb(colour), nor * .5 + .5, .82 - kk * .22, np.zeros((512, 512, 3), np.float32)), BONE)


def balaclava(t):
    import knits
    knits.balaclava(t, HOODED)


def patches(t):
    """Four plain stuffs for things without a picture of their own: rubber, dyed plastic, grey metal, and what takes the team's colour. And dark glass."""
    n = 512
    c = cotton((n, n), 0).astype(np.float32)
    for k, (col, rough, dye) in enumerate(((.035, .72, 0), (.5, .5, 1), (.09, .45, 0), (.3, .5, 0))):
        x0, y0, x1, y1 = PLAIN
        w, h = (x1 - x0) / 2, (y1 - y0) / 2
        a = srgb(lin(np.float32(col)) * c if dye else col * c)
        r2 = np.random.default_rng(k)
        t.lay((a[..., None].repeat(3, -1), bump(G(r2.random((n, n)), 1.6) * .0006, .0003, .0003).astype(np.float32) * .5 + .5, np.full((n, n), rough, np.float32), np.stack([np.zeros((n, n), np.float32)] * 2 + [np.full((n, n), dye, np.float32)], -1)), (x0 + w * (k % 2), y0 + h * (k // 2), x0 + w * (k % 2 + 1), y0 + h * (k // 2 + 1)))
    t.lay((np.full((64, 64, 3), .1, np.float32) + np.float32([.02, .01, 0]), np.tile(np.float32([.5, .5, 1]), (64, 64, 1)), np.full((64, 64), .09, np.float32), np.zeros((64, 64, 3), np.float32)), LENS)


def plain(p, stuff):
    """Lays a piece on one of the four, as seen from the side it mostly faces."""
    x0, y0, x1, y1 = PLAIN
    w, h = (x1 - x0) / 2, (y1 - y0) / 2
    co = p['co'] - p['co'].mean(0)
    a = np.abs(p['nor'])
    st = np.where((a[:, :1] > a[:, 2:]), co[:, [2, 1]], co[:, [0, 1]]) / .26 + .5
    st = np.clip(st, .06, .94)
    p['uv'] = onto(3)(np.stack([x0 + w * (stuff % 2 + st[:, 0]), y0 + h * (stuff // 2 + st[:, 1])], -1))
    return p


def shadowed(p, far=.03, rays=40):
    """How much of the open each corner sees: 1 is all of it."""
    T = p['co'][p['tri']].astype(np.float32)
    e, f, r2 = T[:, 1] - T[:, 0], T[:, 2] - T[:, 0], np.random.default_rng(1)
    _, who, back = np.unique(np.round(np.c_[p['co'] * 2000, p['nor'] * 4]).astype(int), axis=0, return_index=True, return_inverse=True)
    out = np.zeros(len(who), np.float32)
    for m, i in enumerate(who):
        n, o = p['nor'][i].astype(np.float32), p['co'][i].astype(np.float32)
        near = (np.abs(T.mean(1) - o) < far * 1.5).all(1)
        d = r2.normal(size=(rays, 3)).astype(np.float32)
        d = d / np.linalg.norm(d, axis=1, keepdims=True) + n
        d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-6
        E, F, O = e[near], f[near], o + n * .0012 - T[near, 0]
        h = np.cross(d[:, None], F[None])
        det = (E[None] * h).sum(-1)
        inv = 1 / np.where(np.abs(det) < 1e-12, 1e-12, det)
        u = (O[None] * h).sum(-1) * inv
        q = np.cross(O, E)
        v = (d[:, None] * q[None]).sum(-1) * inv
        t = (F * q).sum(-1)[None] * inv
        hit = ((u >= 0) & (v >= 0) & (u + v <= 1) & (t > 1e-4) & (t < far)).any(1)
        out[m] = 1 - hit.mean()
    return np.clip(out[back.ravel()] * 1.1, .12, 1)


def strap(high, wide, ends=(.8, np.pi)):
    """A band round the back of the head, `high` by direction."""
    ys = np.arange(1.5, 1.84, .003)
    R = usual(ys, 240, .7) + .003
    p = laid(R, ys, lambda a: high(a) + wide / 2, lambda a: high(a) - wide / 2, 1, 40, lambda uv: uv, 10)
    a = np.abs(np.arctan2(p['co'][:, 0], -(p['co'][:, 2] - AXIS)))[p['tri']].min(1)
    return plain(keep(p, a > ends[0]), 0)


def respirator(t):
    """Half a mask with two filters."""
    all_ = []
    for k in range(20):
        if k in (15, 18, 19):
            continue
        d = thing(f'respirator_{k}')
        d['co'] = d['co'] * .00041 + [0, 1.6555, -.0805]
        d['W'] = headed(d['co'])
        tv, tl, isle = d['tv'], d['tl'], np.zeros(len(d['tv']), int)
        stuff = 3 if k in (7, 10) else 1 if k in (0, 3, 4, 6, 9) else 2 if k in (2, 12, 14) else 0
        all_.append(plain(part(d, tv, tl, isle, lambda uv: uv, 10, TEAM if stuff == 3 else 0), stuff))
    p = join(*all_)
    p['ao'] = shadowed(p)
    q = join(strap(lambda a: 1.655 + .045 * np.clip((np.abs(a) - .7) / 2, 0, 1), .014), strap(lambda a: 1.622 - .02 * np.clip((np.abs(a) - .7) / 2, 0, 1), .012))
    q['ao'] = np.full(len(q['co']), .9)
    done('mask2', stiff(join(p, q)), 2200)


def breather(t):
    d, tv, tl, isle, out = scan('Fire_Male_04', 'mask', None, {})
    p = part(d, tv, tl, isle, onto(3, FACE), 10)
    tv, tl, isle = tangle(d, 'opacity')
    x0, y0, x1, y1 = LENS
    glass = part(d, tv, tl, isle, lambda uv: onto(3)(np.array([(x0 + x1) / 2, (y0 + y1) / 2]) + (uv - .5) * .04), 10)
    done('mask6', stiff(join(p, glass)), 2400)
    t.lay(out, FACE)


def shades(t):
    SHADES = {1, 7, 8, 11, 12, 14, 15, 16, 17}
    d, tv, tl, isle, _ = scan('Military_Male_03', 'head', SHADES, {})
    lens = np.isin(isle, [11, 12, 14, 15])
    p, q = (part(d, tv[k], tl[k], isle[k], lambda uv: uv, 10) for k in (~lens, lens))
    x0, y0, x1, y1 = LENS
    q['uv'] = onto(3)(np.array([(x0 + x1) / 2, (y0 + y1) / 2]) + (q['uv'] - q['uv'].mean(0)) * .1)
    p = stiff(join(plain(p, 0), q))
    # A little further out: some of these faces have a longer nose than the one they were made for.
    p['co'][:, 2] -= .003
    done('mask4', p, cover=False)


ALL = dict(patches=(patches, 'm1'), shemagh=(shemagh, 'm0'), skull=(skull, 'm0'), balaclava=(balaclava, 'm0'), breather=(breather, 'm1'), shades=(shades, 'm1'), respirator=(respirator, 'm1'))
if __name__ == '__main__':
    tiles = {n: Tile(n) for n in ('m0', 'm1')}
    for name, (make, tile) in ALL.items():
        if sys.argv[3:] and name not in sys.argv[3:] and tile not in sys.argv[3:]:
            continue
        make(tiles[tile])
    for t in tiles.values():
        if not sys.argv[3:] or t.name in sys.argv[3:]:
            t.save()
