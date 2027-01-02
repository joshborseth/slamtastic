"""Step 4c. What makes somebody ask who that is: quad goggles worn down, a gas mask, a cracked steel face, a demon's grin and a painted skull. All of them go over the same fourteen heads.

uv run --with numpy,scipy,pillow python3 -I tools/soldiers/fierce.py <assets folder> <scratch folder> [which]
<assets folder>/masks holds quad.glb, gas.glb, steel.glb and demon.glb; where they are from is in CREDITS.md.
"""
import io
import json
import os
import struct
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scipy.ndimage import distance_transform_edt
from masks import *


def glb(name):
    """A model and its pictures as they come, in our directions: every mesh with its corners, slopes, places in the picture, triangles and material."""
    b = open(f'{ASSETS}/masks/{name}.glb', 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]
    j, b = json.loads(b[20:20 + n]), b[28 + n:]

    def read(i):
        a = j['accessors'][i]
        v, t = j['bufferViews'][a['bufferView']], {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}[a['componentType']]
        w, s = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']], np.dtype(t).itemsize
        o, step = v.get('byteOffset', 0) + a.get('byteOffset', 0), v.get('byteStride', w * s)
        rows = np.lib.stride_tricks.as_strided(np.frombuffer(b, 'u1', offset=o)[:(a['count'] - 1) * step + w * s], (a['count'], w * s), (step, 1))
        return np.ascontiguousarray(rows).view(t).reshape(a['count'], w)

    def own(q):
        if 'matrix' in q:
            return np.array(q['matrix'], float).reshape(4, 4).T
        x, y, z, w = q.get('rotation', (0, 0, 0, 1))
        M = np.eye(4)
        M[:3, :3] = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * q.get('scale', (1, 1, 1))
        M[:3, 3] = q.get('translation', (0, 0, 0))
        return M
    out = []

    def walk(i, M):
        q = j['nodes'][i]
        M = M @ own(q)
        for p in j['meshes'][q['mesh']]['primitives'] if 'mesh' in q else ():
            a, turn = p['attributes'], np.array([-1, 1, -1])
            N = read(a['NORMAL']) @ np.linalg.inv(M[:3, :3])
            out.append(dict(co=(read(a['POSITION']) @ M[:3, :3].T + M[:3, 3]) * turn, nor=N / np.linalg.norm(N, axis=1, keepdims=True) * turn, uv=read(a['TEXCOORD_0']).astype(float), tri=read(p['indices']).reshape(-1, 3).astype(int), mat=j['materials'][p['material']]['name']))
        for k in q.get('children', ()):
            walk(k, M)
    for i in j['scenes'][j.get('scene', 0)]['nodes']:
        walk(i, np.eye(4))

    def picture_(i):
        from PIL import Image
        v = j['bufferViews'][j['images'][j['textures'][i]['source']]['bufferView']]
        o = v.get('byteOffset', 0)
        return np.asarray(Image.open(io.BytesIO(b[o:o + v['byteLength']])).convert('RGB')).astype(np.float32) / 255
    skins = {m['name']: lambda m=m: [picture_(m['pbrMetallicRoughness']['baseColorTexture']['index']), picture_(m['normalTexture']['index']), picture_(m['pbrMetallicRoughness']['metallicRoughnessTexture']['index'])] for m in j['materials']}
    return out, skins


def piece(out, move, layer, keep_=lambda o, k, lo, hi: True, src=(0, 0, 1, 1), dst=(0, 0, 1, 1), q=0, kind=lambda o, k, lo, hi: 0):
    """One part of our kind out of some meshes: `move` puts it on the head, `keep_` and `kind` are asked about every loose piece, told where it lies there."""
    all_, at = [], 0
    for o in out:
        co = move(o['co'])
        loose = islands(np.unique(np.round(o['co'], 5), axis=0, return_inverse=True)[1].ravel()[o['tri']])
        yes, sort = np.zeros(len(loose), bool), np.zeros(len(co), int)
        for k in range(loose.max() + 1):
            t = loose == k
            c = co[o['tri'][t]].reshape(-1, 3)
            if keep_(o, k, c.min(0), c.max(0)):
                yes |= t
                sort[np.unique(o['tri'][t])] = kind(o, k, c.min(0), c.max(0))
        n = len(co)
        all_.append(keep(dict(co=co, nor=o['nor'], uv=onto(q, dst, src)(o['uv']), cuv=np.stack([co[:, 0], co[:, 1] - 1.6], -1), W=rigid(co, 'head'), tri=o['tri'], layer=np.full(n, layer), kind=sort, isle=np.full(n, at)), yes))
        at += 1
    return join(*all_)


def put(src, dst, size, tilt=0.):
    """Moves `src` of the model to `dst` on the head, `size` times as large, its brow tilted back by so much."""
    c, s = np.cos(tilt), np.sin(tilt)
    R = np.array([[1, 0, 0], [0, c, s], [0, -s, c]])
    return lambda p: (p - src) * size @ R.T + dst


def tucked(p, slack=.003):
    """Draws in whatever would go through a helmet worn over it."""
    near = np.full(WIDE * HIGH, 9.)
    for i in (1, 2, 3, 10):
        h = np.load(f'{MADE}/head{i}.npz')
        c = np.frombuffer(base64.b64decode(str(h['cap'])), np.uint8) / 1000
        near = np.minimum(near, np.where(c > 0, c + .004, 9))
    near = near.reshape(HIGH, WIDE)
    near[:HIGH // 2 + 1] = 9
    v = p['co'] - HEART
    r = np.linalg.norm(v, axis=1)
    lon, lat = (np.arctan2(v[:, 0], -v[:, 2]) / (2 * np.pi) + .5) * WIDE - .5, (np.arcsin(v[:, 1] / r) / np.pi + .5) * HIGH - .5
    i, j = np.floor(lon).astype(int), np.floor(lat).astype(int)
    k = np.full(len(r), 9.)
    for a in (0, 1):
        for b in (0, 1):
            k = np.minimum(k, near[np.clip(j + b, 0, HIGH - 1), (i + a) % WIDE])
    most = np.minimum(r, np.maximum(k - slack, .09))
    p['co'] = HEART + v * (most / r)[:, None]
    return p


def spot(p, at, q):
    """All of it looks at one spot of a picture."""
    n = len(p['co'])
    p['uv'] = onto(q)(np.tile(np.array(at, float), (n, 1)) + (p['co'][:, :2] - p['co'][:, :2].mean(0)) * .02)
    return p


def straps(at, q, layer, *bands):
    p = join(*(strap(*b) for b in bands))
    p['co'] += (p['co'] - [0, 0, AXIS]) * [1, 0, 1] * .03
    p['layer'][:] = layer
    return spot(p, at, q)


def beam(a, b, wide, deep, layer, kind=METAL):
    """A box from one place to another."""
    a, b = np.array(a, float), np.array(b, float)
    d = (b - a) / np.linalg.norm(b - a)
    x, up = np.array([1., 0, 0]), np.cross(d, [1., 0, 0])
    c = np.array([p + x * i * wide / 2 + up * j * deep / 2 for p in (a, b) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
    co, nor, tri = [], [], []
    for f in ((0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
        n = np.cross(c[f[1]] - c[f[0]], c[f[2]] - c[f[0]])
        n *= np.sign((n * (c[list(f)].mean(0) - c.mean(0))).sum()) / np.linalg.norm(n)
        k = len(co)
        co += [c[i] for i in f]
        nor += [n] * 4
        t = [(k, k + 1, k + 2), (k, k + 2, k + 3)]
        tri += t if (np.cross(c[f[1]] - c[f[0]], c[f[2]] - c[f[0]]) * n).sum() > 0 else [x[::-1] for x in t]
    co, n = np.array(co), len(co)
    return dict(co=co, nor=np.array(nor), uv=np.zeros((n, 2)), cuv=co[:, :2] - [0, 1.6], W=rigid(co, 'head'), tri=np.array(tri), layer=np.full(n, layer), kind=np.full(n, kind), isle=np.zeros(n, int))


def even(gray, on, k=.6, mid=1.):
    """Light and dark of a picture, whatever it was painted with."""
    v = np.maximum(gray, .004) ** k
    return v / np.median(v[on]) * mid


def solid(h, w, rgb, rough, dye=(0, 0, 0)):
    return [np.full((h, w, 3), rgb, np.float32), np.tile(np.float32([.5, .5, 1]), (h, w, 1)), np.full((h, w), rough, np.float32), np.full((h, w, 3), dye, np.float32)]


GRAY = np.float32([.3, .59, .11])
SKULL, QUAD, STEEL, EYEPIECE, BLACK1 = (0, .5, .94, 1), (.5, 0, 1, .5), (0, 0, .5, .5), (.945, .505, .995, .555), (.945, .6, .995, .65)
GAS, GRIN, VISOR, BLACK0, IVORY = (0, 0, .625, .625), (.625, 0, 1, .75), (0, .64, .6, .96), (.65, .8, .75, .9), (.8, .8, .95, .95)


def quad(t):
    """Four tubes side by side, folded down before the eyes, on an arm of ours. The large lenses are ours too, one dome each, and glow."""
    out, skins = glb('quad')
    size, move = .6, put([0, -.118, .08], EYES + [0, .004, -.032], .6)
    p = piece([out[0], out[2], out[3]], move, 7, lambda o, k, lo, hi: np.linalg.norm(hi - lo) > .02 and not (o is out[3] and np.ptp([lo[2], hi[2]]) < .014 and lo[2] > -.17), q=2, dst=QUAD, kind=lambda *a: METAL)
    all_, lenses = [p], []
    o = out[1]
    loose = islands(np.unique(np.round(o['co'], 5), axis=0, return_inverse=True)[1].ravel()[o['tri']])
    for k in (0, 3, 6, 9):
        c = move(o['co'][np.unique(o['tri'][loose == k])])
        mid = c.mean(0)
        axis = np.linalg.svd(c - mid, full_matrices=False)[2][2]
        axis *= -np.sign(axis[2])
        a = np.cross(axis, [0, 1, 0])
        a /= np.linalg.norm(a)
        b = np.cross(a, axis)
        r, n = np.linalg.norm(c - mid, axis=1).max() * 1.02, 14
        w = np.arange(n) / n * 2 * np.pi
        ring = np.cos(w)[:, None] * a + np.sin(w)[:, None] * b
        co = np.concatenate([mid[None] + axis * .004, mid + ring * r * .6 + axis * .0028, mid + ring * r])
        nor = np.concatenate([axis[None], axis + ring * .3, axis + ring * .6])
        st = np.concatenate([[[0, 0]], np.stack([np.cos(w), -np.sin(w)], -1) * .6, np.stack([np.cos(w), -np.sin(w)], -1)]) * .46 + .5
        i, j = np.arange(n), (np.arange(n) + 1) % n
        tri = np.concatenate([np.stack([0 * i, 1 + i, 1 + j], -1), np.stack([1 + i, 1 + n + i, 1 + n + j], -1), np.stack([1 + i, 1 + n + j, 1 + j], -1)])
        T = co[tri]
        if (np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]) @ axis).sum() < 0:
            tri = tri[:, ::-1]
        m = len(co)
        lenses.append(dict(co=co, nor=nor / np.linalg.norm(nor, axis=1, keepdims=True), uv=onto(2, EYEPIECE)(st), cuv=st, W=rigid(co, 'head'), tri=tri, layer=np.full(m, 7), kind=np.full(m, TEAM | LAMP), isle=np.zeros(m, int)))
    top = move(np.array([[0, -.04, -.004]]))[0]
    for a, b, w, d in ((top, [0, 1.772, -.153], .016, .01), ([0, 1.757, -.153], [0, 1.788, -.1385], .028, .009)):
        all_.append(spot(beam(a, b, w, d, 7), (.97, .625), 2))
    done('head11', stiff(join(*all_)), 3200, cover=False)
    # By themselves, or they would be thinned out with the rest and be round no more.
    done('head11g', stiff(join(*lenses)), cover=False)
    c, n, a = skins['Scene_-_Root']()
    l = lin(c) @ GRAY
    glass = c[..., 2] > c[..., 0] * 1.1
    shade = np.clip(even(np.where(glass, .02, l), ~glass, .55) * np.clip(creases(n * 2 - 1), .4, 1.4), .15, 1.9)
    one = np.ones_like(l)
    t.lay((srgb(shade * .5)[..., None].repeat(3, -1), n, np.clip(.38 + .3 * a[..., 1], 0, 1), np.stack([one * 0, one * 0, one], -1)), QUAD)
    x, y = np.meshgrid(*[(np.arange(96) + .5) / 48 - 1] * 2)
    r = np.hypot(x, y)
    # A bright heart, a dark ring, a thin light rim, and the sky in the upper left.
    v = .02 + .5 * np.exp(-(r / .42) ** 2) + .16 * np.exp(-((r - .74) / .07) ** 2) + .25 * np.exp(-(((x + .42) / .2) ** 2 + ((y + .45) / .12) ** 2))
    o = solid(96, 96, 0, .1)
    o[0] = srgb(v)[..., None].repeat(3, -1)
    t.lay(o, (.94, .5, 1, .56)).lay(solid(64, 64, srgb(np.float32(.008)), .7), (.94, .58, 1, .67))


def gas(t):
    """Black rubber, one wide pane and two canisters. What glows lies behind the pane, where the eyes are."""
    out, skins = glb('gas')
    body, size = [o for o in out if o['mat'] == 'material_5'], .95
    eye = EYES + [0, .001, -.048]
    p = piece(body, put([-.155, .162, -.108], eye, size), 8, q=3, dst=GAS, kind=lambda o, k, lo, hi: TEAM | LAMP if k == 2 else 0)
    pane = p['kind'] > 0
    w = np.stack([(p['co'][:, 0]) / .166 + .5, .5 - (p['co'][:, 1] - eye[1]) / .078], -1)
    p['uv'] = np.where(pane[:, None], onto(3, VISOR)(np.clip(w, .01, .99)), p['uv'])
    q = straps((.7, .85), 3, 8, (lambda a: 1.70 + .03 * np.clip((np.abs(a) - .8) / 2, 0, 1), .018, (1.1, 3.15)), (lambda a: 1.60 + .03 * np.clip((np.abs(a) - .8) / 2, 0, 1), .018, (1.1, 3.15)))
    done('mask8', stiff(join(tucked(p), q)), 2500)
    c, n, a = skins['material']()
    l = lin(c) @ GRAY
    deep = np.clip(creases(n * 2 - 1), .35, 1.5)
    # The canisters are of painted tin, the rest is rubber.
    tin = (l > .024) & (a[..., 2] > .5)
    v = np.where(tin, .017, .013) * deep
    col = v[..., None] * np.where(tin[..., None], np.float32([1, .98, .93]), np.float32([1, 1, 1.04]))
    t.lay((srgb(col), n, np.where(tin, .52, .56 + .2 * a[..., 1]).astype(np.float32), np.zeros_like(c)), GAS)
    H, W = 320, 614
    x, y = np.meshgrid(((np.arange(W) + .5) / W - .5) * .166, (.5 - (np.arange(H) + .5) / H) * .078)
    eyes = sum(np.exp(-(((x - s * .0325) / .0125) ** 2 + ((y + .002 - (np.abs(x) - .0325) * .28) / .0052) ** 2)) for s in (1, -1))
    haze = sum(np.exp(-(((x - s * .0325) / .03) ** 2 + (y / .018) ** 2)) for s in (1, -1))
    sky = np.exp(-((y - .026 + .12 * x) / .006) ** 2) * np.clip(1 - np.abs(x + .03) / .05, 0, 1)
    o = solid(H, W, 0, .09)
    o[0] = srgb(np.clip(.004 + .42 * eyes + .014 * haze + .02 * sky, 0, 1)).astype(np.float32)[..., None].repeat(3, -1)
    t.lay(o, (0, .635, .6, .965)).lay(solid(64, 64, srgb(np.float32(.02)), .8), (.64, .79, .76, .91))


def steel(t):
    """A plate for the whole face that has taken something and held."""
    out, skins = glb('steel')
    p = piece(out, put([-.0015, -.036, -.13], EYES + [0, 0, -.03], .9), 7, lambda o, k, lo, hi: hi[1] - lo[1] > .2, q=2, dst=STEEL, kind=lambda *a: METAL)
    q = straps((.97, .625), 2, 7, (lambda a: 1.715 + .02 * np.clip((np.abs(a) - .8) / 2, 0, 1), .018, (1.15, 3.15)), (lambda a: 1.62 + .03 * np.clip((np.abs(a) - .8) / 2, 0, 1), .018, (1.15, 3.15)))
    done('mask9', stiff(join(tucked(p), q)), 1700)
    c, n, a = skins['material_0']()
    l = lin(c) @ GRAY
    v = np.clip(even(l, l > .01, 1.7, .018) * np.clip(creases(n * 2 - 1), .2, 1.7) ** 1.3, .004, .5)
    t.lay((srgb(v[..., None] * np.float32([.97, 1, 1.05])), n, np.clip(.4 + .35 * a[..., 1], 0, 1), np.zeros_like(c)), STEEL)


def demon(t):
    """Half a face in black lacquer, rubbed down to brass where it stands out, over a mouth full of teeth."""
    out, skins = glb('demon')
    o = out[0]
    loose = islands(np.unique(np.round(o['co'], 5), axis=0, return_inverse=True)[1].ravel()[o['tri']])
    mid = o['uv'][o['tri']].mean(1)
    teeth = loose == np.argmin(np.bincount(loose))
    back = (mid[:, 0] > .515) & ~teeth
    move, parts = put([0, 2., -8.6], EYES + [0, .012, -.075], .0104), []
    for yes, at in ((~teeth & ~back, None), (teeth, (.875, .875)), (back, (.7, .85))):
        p = piece([dict(o, tri=o['tri'][yes])], move, 8, q=3, dst=GRIN, src=(0, 0, .53, 1))
        parts.append(spot(p, at, 3) if at else p)
    q = straps((.7, .85), 3, 8, (lambda a: 1.655 + .03 * np.clip((np.abs(a) - .8) / 2, 0, 1), .016, (1.3, 3.15)),)
    done('mask10', stiff(join(*[tucked(p) for p in parts], q)), 2400)
    c, n, a = skins['Mask_low']()
    w = n * 2 - 1
    h = height(w)
    ridge = np.clip((h - G(h, 7)) * .32, 0, 1) + np.clip((h - G(h, 2)) * .5, 0, 1)
    r2 = np.random.default_rng(8)
    cloud = lambda s: (lambda a: (a - a.mean()) / a.std())(G(r2.random(h.shape), s))
    worn = np.clip((ridge * (1 + .5 * cloud(4) + .3 * cloud(1.2)) - .28) * 2.2, 0, 1)
    deep = np.clip(creases(w), .3, 1.5)
    col = (1 - worn)[..., None] * np.float32([.022, .02, .021]) * deep[..., None] + worn[..., None] * np.float32([.46, .31, .13])
    t.lay((srgb(col), n, np.clip(.5 + .1 * cloud(9) * .5 - worn * .08, .49, .7).astype(np.float32), np.zeros_like(c)), GRIN, (0, 0, .53, 1))
    t.lay(solid(64, 64, srgb(np.float32([.62, .55, .4])), .5), (.79, .79, .96, .96)).lay(solid(64, 64, srgb(np.float32(.02)), .8), (.64, .79, .76, .91))


def skull(t):
    """A balaclava with two holes, and a skull painted over all of the face. Mesh and wool are those of knits.py, the paint is ours."""
    import knits as K
    from PIL import Image, ImageDraw
    LONG, R0, SIGHT, smooth = .384, K.R0, K.SIGHT, K.smooth
    base, rows = K.skin(K.LOW, .72), int(K.LOW / K.STEP) + 2
    s, phi = np.arange(rows)[:, None] * K.STEP, (np.arange(K.TURN) / K.TURN * 2 - 1)[None] * np.pi
    jaw = .262 - .02 * smooth(.7, 1.8, np.abs(phi))
    base = base + K.noise(4, rows, .0055, 26) * .0011 * smooth(-.012, .022, s - jaw) * (1 + .4 * np.cos(phi))
    base = G(np.minimum(base, np.maximum(K.collars(rows) - .0045, .045)), (2.5, 2), mode=('nearest', 'wrap'))
    w = np.linspace(0, 2 * np.pi, 720, endpoint=False)
    c, d = np.cos(w), np.sin(w)
    x = .0365 + np.sign(c) * np.abs(c) ** .85 * .0205
    line = np.stack([x, SIGHT + np.where(d < 0, .0092, .0105) * np.sign(d) * np.abs(d) ** .85 - (x - .0365) * .16], -1)
    tree, out = K.cKDTree(line), np.roll(line, -1, 0) - np.roll(line, 1, 0)
    out = np.stack([out[:, 1], -out[:, 0]], -1) / np.linalg.norm(out, axis=1, keepdims=True)
    out *= np.sign((out * (line - line.mean(0))).sum())

    def off(phi, t):
        q = np.stack([np.abs((np.asarray(phi) + np.pi) % (2 * np.pi) - np.pi) * R0, t], -1)
        d, i = tree.query(q)
        return np.where(((q - line[i]) * out[i]).sum(-1) < 0, -d, d)
    lift = K.PchipInterpolator([-.01, -.0012, 0, .0012, .0035, .008, .02, 1], [-.0025, -.002, .0008, .003, .0036, .003, .0026, .0026])

    def place(phi, t):
        o, d = K.ray(phi, t)
        return o + d * (K.at(base, phi, t) + lift(off(phi, t)))[:, None]
    wide = lambda q: K.at(base, np.zeros(1) + 1.2, np.array([q]))[0] * np.sin(min(q, K.A) / R0)
    p, q = K.rings(np.r_[.006, np.arange(.018, LONG - .004, .0118), LONG], wide, .0125)
    far = off(p, q) > .009
    p, q = p[far], q[far]
    k = np.arange(30) * len(line) // 30
    hem = np.concatenate([line[k] + out[k] * d for d in (-.0012, .0002, .0022, .0055)])
    hem = hem[hem[:, 0] > .004]
    p, q = np.r_[p, hem[:, 0] / R0, -hem[:, 0] / R0], np.r_[q, hem[:, 1], hem[:, 1]]
    co, nor, tri = K.sewn(place, p, q, lambda a, b: off(a, b) < -.0012)
    K.finish('mask5', co, nor, tri, p, q, LONG, .0021, onto(0, HOODED), 10)
    # What is in front looks at the painting, the rest at the picture of the balaclava.
    m = dict(np.load(f'{MADE}/mask5.npz'))
    SIDE, TOP, LOW = 1.5, .055, .335
    a, b = np.abs(p[tri]).max(1), q[tri]
    face = (a < SIDE - .01) & (b.min(1) > TOP + .002) & (b.max(1) < LOW - .002) & (np.ptp(p[tri], axis=1) < 2)
    bits, more = {k: m[k] for k in ('co', 'nor', 'uv', 'cuv', 'W', 'tri', 'layer', 'kind', 'isle')}, {k: m[k] for k in ('cap',)}
    one, two = keep(dict(bits), face), keep(dict(bits), ~face)
    u = np.unique(tri[face])
    one['uv'] = onto(2, SKULL)(np.stack([p[u] / (2 * SIDE) + .5, (q[u] - TOP) / (LOW - TOP)], -1))
    one['layer'][:] = 7
    j = join(one, two)
    save('mask5', j, band=np.zeros(len(j['co'])), **more)

    # The painting, in centimetres from between the eyes, to the left and down.
    Wd, Hg = 1926, 1024
    at = lambda x, y: ((x / (SIDE * R0 * 100) + 1) / 2 * Wd, (y / 100 + SIGHT - TOP) / (LOW - TOP) * Hg)

    def soft(pts, n=12):
        P, o = np.array(pts, float), []
        for i in range(len(P)):
            a, b, c, g = P[i - 1], P[i], P[(i + 1) % len(P)], P[(i + 2) % len(P)]
            o += [.5 * (2 * b + (c - a) * s + (2 * a - 5 * b + 4 * c - g) * s * s + (3 * b - a - 3 * c + g) * s ** 3) for s in np.arange(n) / n]
        return o
    im = Image.new('L', (Wd, Hg))
    dr = ImageDraw.Draw(im)
    both = lambda pts, v, sharp=False: [dr.polygon([at(x * k, y) for x, y in (pts if sharp else soft(pts))], fill=v) for k in (1, -1)]
    # The crown down to the cheekbones; the jaw; then what is hollow.
    both([(-.6, -12), (5, -11.6), (9.2, -9), (10.6, -5), (9.9, -2.2), (10.4, .4), (11.4, 1.6), (10.6, 3.2), (8.4, 4.0), (6.6, 4.9), (5.3, 6.4), (4.2, 7.3), (-.6, 7.5)], 255)
    both([(-.6, 7.3), (4.2, 7.2), (5.6, 8.2), (7.4, 8.0), (9.4, 6.2), (10.4, 6.8), (9.9, 9.4), (7.8, 11.9), (4.9, 13.4), (2.6, 14.0), (-.6, 13.7)], 240)
    both([(1.15, -.5), (2.2, -1.75), (4.3, -2.75), (6.5, -2.9), (7.5, -1.6), (7.2, .8), (5.9, 2.5), (3.9, 2.9), (2.1, 2.1), (1.25, .9)], 0)
    both([(.16, 2.3), (.6, 2.5), (1.25, 3.7), (1.75, 4.9), (1.45, 5.45), (.85, 5.15), (.3, 5.35), (.14, 4.4)], 0)
    # Under the cheekbone.
    both([(5.0, 7.0), (6.3, 5.6), (8.2, 4.7), (9.6, 4.4), (9.3, 5.7), (7.7, 7.4), (6.0, 7.9)], 0)
    both([(8.9, -3.6), (10.4, -4.6), (10.9, -1.6), (9.6, -.4), (8.9, -1.6)], 0)
    # A mouth that is open a little: dark, then the teeth, long ones, none quite like the next.
    both([(-.6, 6.35), (2.6, 6.4), (4.3, 6.9), (5.15, 7.9), (4.5, 9.3), (2.7, 10.25), (-.6, 10.4)], 0)
    r2 = np.random.default_rng(21)
    for side in (1, -1):
        for low in (0, 1):
            x = .05
            for k, w in enumerate((.98, .86, .92, .8, .7, .55)):
                w *= .88 if low else 1
                e, mid = w / 2 - .085, x + w / 2
                bend = .052 * mid ** 2
                y0, y1 = (6.15 + bend * .55, 8.12 + bend * .1 + (.28 if k == 2 else 0)) if not low else (8.38 - bend * .02 + (.2 if k == 2 else 0), 10.55 - bend * .75)
                y0, y1 = y0 + r2.uniform(-.06, .06), y1 + r2.uniform(-.1, .1)
                if side == -1 and k == 3 and not low:
                    y1 -= .75
                n_ = [(mid - e * .7, y0), (mid + e * .7, y0), (mid + e, (y0 * 2 + y1) / 3), (mid + e * (.9 if low else .8), y1), (mid - e * (.9 if low else .8), y1), (mid - e, (y0 * 2 + y1) / 3)]
                if low:
                    n_ = [(a, y0 + y1 - b) for a, b in n_]
                dr.polygon([at(a * side, b) for a, b in soft(n_, 6)], fill=250 - k * 7)
                x += w + .035
    # Cracks: from one brow over the crown, and down one cheek.
    def crack(x, y, turn, long, wide, seed):
        r3 = np.random.default_rng(seed)
        while long > 0:
            step = r3.uniform(.35, .8)
            a, b = x + np.cos(turn) * step, y + np.sin(turn) * step
            dr.line([at(x, y), at(a, b)], fill=0, width=max(1, int(wide)))
            if r3.random() < .3 and wide > 4:
                crack(a, b, turn + r3.choice([-1, 1]) * r3.uniform(.5, 1), long * .35, wide * .55, int(r3.integers(1e6)))
            x, y, long, wide, turn = a, b, long - step, wide * .93, turn + r3.normal() * .42
    crack(4.6, -2.7, -1.2, 7.5, 11, 5)
    crack(-5.9, 2.3, 1.35, 3.0, 8, 9)
    crack(-2.4, -12, 1.7, 4.5, 8, 2)
    paint = np.asarray(im, np.float32) / 255
    cloud = lambda s, seed: (lambda a: (a - a.mean()) / a.std())(G(np.random.default_rng(seed).random((Hg, Wd)), s))
    # Brushed on by hand: the edges wander, and the brush ran dry here and there.
    Y, X = np.mgrid[:Hg, :Wd].astype(np.float32)
    paint = K.map_coordinates(paint, [Y + cloud(8, 1) * 1.8 + cloud(2, 2) * .8, X + cloud(8, 3) * 1.8 + cloud(2, 4) * .8], order=1)
    dry = np.clip((cloud((9, 1.6), 5) + cloud(30, 6) * 1.1 - 1.9) * 1.6, 0, 1)
    rim = distance_transform_edt(paint > .5)
    k = np.clip(G(paint, 1.2), 0, 1) * (1 - dry * .85)
    k = np.where(k > .08, k, 0)
    tone = np.clip(.5 + .5 * np.clip(rim / 30, 0, 1) ** .7 - .11 * cloud(26, 7) - .08 * cloud(5, 8), .2, 1.1) * (.9 + .1 * paint)
    down = lambda a: a.reshape(Hg // 2, 2, Wd // 2, 2).mean((1, 3)).astype(np.float32)
    k2, tone2 = down(k), down(tone)
    # Under it the wool of the balaclava, the folds of the cloth and the darker holes.
    gy, gx = np.mgrid[:Hg // 2, :Wd // 2]
    ph, tt = ((gx + .5) / (Wd // 2) * 2 - 1) * SIDE, TOP + (gy + .5) / (Hg // 2) * (LOW - TOP)
    high, light = K.wool(ph * R0, tt, .0021)
    hole = off(ph.ravel(), tt.ravel()).reshape(ph.shape)
    h = high * .0001 + k2 * .00018 - np.exp(-((hole - .0045) / .0009) ** 2) * .0003
    wool = np.clip((1 + light * .1) * (1 - .5 * (1 - smooth(-.001, .002, hole))), .1, 2)
    cloth, bone = srgb(wool * .5), srgb(np.clip(tone2 * wool, 0, 1.1)[..., None] * np.float32([.6, .55, .45]))
    col = cloth[..., None] * (1 - k2[..., None]) + bone * k2[..., None]
    one = np.zeros_like(k2)
    t.lay((col, K.slopes(h, 2 * SIDE * R0 / (Wd // 2), (LOW - TOP) / (Hg // 2)) * .5 + .5, .95 - .2 * k2, np.stack([one, one, 1 - k2], -1)), SKULL)


ALL = dict(quad=(quad, 'n1'), gas=(gas, 'n0'), steel=(steel, 'n1'), demon=(demon, 'n0'), skull=(skull, 'n1'))
if __name__ == '__main__':
    tiles = {n: Tile(n) for n in ('n0', 'n1')}
    for name, (make, tile) in ALL.items():
        if not sys.argv[3:] or name in sys.argv[3:] or tile in sys.argv[3:]:
            make(tiles[tile])
    for t in tiles.values():
        if not sys.argv[3:] or t.name in sys.argv[3:]:
            t.save()
