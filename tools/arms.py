"""Builds the player's arms from bumstrum's (CC BY 4.0, see CREDITS.md): takes the printed colour out so any cloth can go on,
and grows armour, a strap and a wrist computer out of the glove and sleeve so they bend along.
  uv run --with numpy --with pillow python3 -I tools/arms.py <folder with the .glb files> public/arms
arms.bin: u32 length of the head, the head (JSON: bones, sizes), then position f32x3, normal i8x4, uv u16x2, kind u8x4, joints u8x4, weights u8x4, index u16.
kind: what a corner is made of (KINDS), how far it is from the edge of its piece (255 is 6 mm), 1 where a line of light runs, and a spare."""
import glob, io, json, struct, sys
import numpy as np
from PIL import Image, ImageFilter

SIZE = 0.0088
KINDS = dict(sleeve=0, glove=1, palm=2, shell=3, metal=4, strap=5, screen=6, lamp=7)
WIDE = 744  # the pictures are empty to the right of this column

def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def unit(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)

class Source:
    KIND = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
    def __init__(s, path):
        b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; s.j, s.b = json.loads(b[20:20 + n]), b[28 + n:]
    def view(s, i): v = s.j['bufferViews'][i]; return s.b[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]
    def read(s, i):
        a = s.j['accessors'][i]; v = s.j['bufferViews'][a['bufferView']]; n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]; d = np.dtype(s.KIND[a['componentType']])
        o, step = v.get('byteOffset', 0) + a.get('byteOffset', 0), v.get('byteStride', 0) or d.itemsize * n
        return np.stack([np.frombuffer(s.b, d, n, o + k * step) for k in range(a['count'])])
    def picture(s, texture): return np.asarray(Image.open(io.BytesIO(s.view(s.j['images'][s.j['textures'][texture]['source']]['bufferView']))).convert('RGB')).astype(float)[:, :WIDE] / 255

class Mesh:
    """Corners with everything that has to be mixed when an edge is cut in two."""
    def __init__(s, p, n, uv, w, kind, tri): s.p, s.n, s.uv, s.w, s.kind, s.tri = p, n, uv, w, kind, tri
    def pick(s, faces):
        t = s.tri[faces]; used, back = np.unique(t, return_inverse=True)
        return Mesh(s.p[used], s.n[used], s.uv[used], s.w[used], s.kind[used], back.reshape(-1, 3))
    def finer(s):
        """Cuts every triangle in four, rounding the surface along its normals."""
        e = np.sort(np.concatenate([s.tri[:, [0, 1]], s.tri[:, [1, 2]], s.tri[:, [2, 0]]]), axis=1); u, back = np.unique(e, axis=0, return_inverse=True); back = back.reshape(3, -1) + len(s.p)
        a, b = u.T; m = (s.p[a] + s.p[b]) / 2; on = lambda k: m - ((m - s.p[k]) * s.n[k]).sum(1, keepdims=True) * s.n[k]
        m = m * 0.4 + (on(a) + on(b)) * 0.3; j = lambda x: np.concatenate([x, (x[a] + x[b]) / 2])
        t = s.tri; ab, bc, ca = back
        return Mesh(np.concatenate([s.p, m]), unit(j(s.n)), j(s.uv), j(s.w), j(s.kind), np.concatenate([np.stack(c, 1) for c in ((t[:, 0], ab, ca), (ab, t[:, 1], bc), (ca, bc, t[:, 2]), (ab, bc, ca))]))
    def normals(s):
        key = np.unique(np.round(s.p * 2e5), axis=0, return_inverse=True)[1].ravel(); f = np.cross(s.p[s.tri[:, 1]] - s.p[s.tri[:, 0]], s.p[s.tri[:, 2]] - s.p[s.tri[:, 0]]); n = np.zeros((key.max() + 1, 3))
        for k in range(3): np.add.at(n, key[s.tri[:, k]], f)
        s.n = unit(n)[key]; return s

def together(list_):
    o, tri = 0, []
    for m in list_: tri.append(m.tri + o); o += len(m.p)
    return Mesh(*(np.concatenate([getattr(m, k) for m in list_]) for k in ('p', 'n', 'uv', 'w', 'kind')), np.concatenate(tri))

def grow(skin, faces, height, kind, cuts=2, sink=0.0016, lit=0):
    """A shell over part of the skin. `height(points)` says how far it stands out and how far a point is from its edge, in metres; at 0 and below it dives under the skin."""
    m = skin.pick(faces)
    for _ in range(cuts): m = m.finer()
    h, edge = height(m.p); m.p = m.p + m.n * np.where(h > 0, h + 0.0004, np.maximum(h, -sink))[:, None]
    m.kind = np.zeros_like(m.kind); m.kind[:, 0] = KINDS[kind]; m.kind[:, 1] = np.clip(edge / 0.006, 0, 1) * 255; m.kind[:, 2] = lit
    m = m.pick((h[m.tri] > -sink * 0.98).any(1)).normals()
    return m

def longer(m, loop, way, step=0.07, times=4):
    """Goes on with an open sleeve behind the shoulder, so its end is never seen. The cloth on it is the last stretch once more, in a mirror."""
    key = np.unique(np.round(m.p * 2e5), axis=0, return_inverse=True)[1].ravel(); e = np.concatenate([m.tri[:, [0, 1]], m.tri[:, [1, 2]], m.tri[:, [2, 0]]]); k = np.sort(key[e], 1)
    one = np.unique(k, axis=0, return_inverse=True, return_counts=True); e = e[one[2][one[1].ravel()] == 1]; e = e[loop(m.p[e]).all(1)]
    ring, back = np.unique(e, return_inverse=True); back = back.reshape(-1, 2); n = len(ring); out = Mesh(m.p[ring], m.n[ring], m.uv[ring], m.w[ring], m.kind[ring], np.zeros((0, 3), int)); top = (m.p[ring] @ way).mean()
    mid = m.p[ring].mean(0); lists = [out]; last = np.flatnonzero((m.kind[:, 0] == 0) & (top - m.p @ way < 0.09) & loop(m.p)); fit = np.linalg.lstsq(np.c_[m.p[last] - mid, np.ones(len(last))], m.uv[last], rcond=None)[0]; slope = way @ fit[:3]
    for i in range(1, times + 1):
        flat = m.p[ring] - mid; flat = flat - np.outer(flat @ way, way); p = m.p[ring] - np.outer(m.p[ring] @ way - top, way) + way * step * i + flat * 0.04 * i; uv = m.uv[ring] - slope * ((p - m.p[ring]) @ way)[:, None]
        lists.append(Mesh(p, m.n[ring], uv, m.w[ring], m.kind[ring], np.zeros((0, 3), int)))
    out = together(lists); a, b = back.T; out.tri = np.concatenate([np.stack(c, 1) for i in range(times) for c in ((b + i * n, a + i * n, a + (i + 1) * n), (b + i * n, a + (i + 1) * n, b + (i + 1) * n))])
    print('sleeve goes on from', n, 'corners', np.round(mid, 3), 'by', step * times); return out

def box(at, x, y, z, half, bevel, kind, w, uv=False):
    """A box with rounded edges: x y z are its own directions."""
    n = 7; c = np.linspace(-1, 1, n); g = np.sign(c) * np.abs(c) ** 0.45; out = []
    for ax in range(3):
        for sg in (-1, 1):
            a, b = np.meshgrid(g, g, indexing='ij'); q = np.zeros((n * n, 3)); q[:, ax] = sg; q[:, (ax + 1) % 3] = a.ravel(); q[:, (ax + 2) % 3] = b.ravel()
            i = np.arange(n * n).reshape(n, n); t = np.concatenate([np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:]], -1).reshape(-1, 3), np.stack([i[:-1, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 3)])
            out.append((q * half, t if sg > 0 else t[:, ::-1], ax == 1 and sg == 1))
    p = np.concatenate([o[0] for o in out]); tri = np.concatenate([o[1] + k * n * n for k, o in enumerate(out)])
    inner = np.clip(p, -(half - bevel), half - bevel); nr = unit(p - inner + 1e-9 * np.sign(p)); p = inner + nr * bevel
    r = np.stack([x, y, z]); m = Mesh(at + p @ r, nr @ r, np.stack([p[:, 0] / half[0] * 0.5 + 0.5, p[:, 2] / half[2] * 0.5 + 0.5], 1), np.repeat(w[None], len(p), 0), np.zeros((len(p), 4)), tri)
    m.kind[:, 0] = KINDS[kind]; m.kind[:, 1] = 255
    return m

def main(folder, out):
    g = Source(glob.glob(f'{folder}/62977bb4*.glb')[0]); node = next(x for x in g.j['nodes'] if 'skin' in x); prim = g.j['meshes'][node['mesh']]['primitives'][0]['attributes']; skin = g.j['skins'][node['skin']]
    inv = g.read(skin['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1).astype(float); names = [g.j['nodes'][j]['name'].rsplit('_', 1)[0] for j in skin['joints']]; up = {c: i for i, x in enumerate(g.j['nodes']) for c in x.get('children', [])}
    bone = {n: k for k, n in enumerate(names)}; rest = [np.linalg.inv(m) for m in inv]
    keep = [k for k, n in enumerate(names) if n[:2] in ('L_', 'R_')]; new = {k: i for i, k in enumerate(keep)}
    w = np.zeros((g.j['accessors'][prim['POSITION']]['count'], len(keep))); jo, we = g.read(prim['JOINTS_0']).astype(int), g.read(prim['WEIGHTS_0'])
    for k in range(4):
        near = [new.get(j, new[bone[names[j]]] if names[j][:2] in ('L_', 'R_') else 0) for j in range(len(names))]; w[np.arange(len(w)), np.array(near)[jo[:, k]]] += we[:, k]
    p, n, uv = g.read(prim['POSITION']).astype(float) * SIZE, g.read(prim['NORMAL']).astype(float), g.read(prim['TEXCOORD_0']).astype(float); tri = g.read(g.j['meshes'][node['mesh']]['primitives'][0]['indices']).reshape(-1, 3).astype(int)
    arms = Mesh(p, n, uv, w, np.zeros((len(p), 4)), tri)
    # Pictures: brightness, roughness and shade in one, normals in the other.
    k = Source(glob.glob(f'{folder}/f3140db9*.glb')[0]); mat = next(m for m in k.j['materials'] if m['name'] == 'arms'); pbr = mat['pbrMetallicRoughness']
    colour, orm, nor = k.picture(pbr['baseColorTexture']['index']), k.picture(pbr['metallicRoughnessTexture']['index']), k.picture(mat['normalTexture']['index'])
    blur = lambda a, r: np.asarray(Image.fromarray(np.clip(a * 255, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(float) / 255
    sleeve = blur(np.asarray(Image.fromarray(((orm[..., 1] > 0.74) * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(9))).astype(float) / 255, 1.2) > 0.5
    lum = colour @ [0.3, 0.5, 0.2]; tone = np.zeros_like(lum)
    for part in (sleeve, ~sleeve): tone[part] = lum[part] / np.median(lum[part])
    # What is left of large light and dark patches is print, not folds: take most of it out.
    wide = blur(np.clip(tone / 3, 0, 1), 40) * 3; tone = np.clip(tone / np.maximum(wide, 0.3) ** 0.75, 0.25, 2.2)
    # The corners know which piece of cloth they belong to.
    at = lambda a, q: a[np.clip((q[:, 1] * 1024).astype(int), 0, 1023), np.clip((q[:, 0] * 1024).astype(int), 0, WIDE - 1)]
    group = np.arange(len(p))
    for _ in range(60):
        low = group[tri].min(1); before = group.copy()
        for c in range(3): np.minimum.at(group, tri[:, c], low)
        if (group == before).all(): break
    inside = at(sleeve.astype(float), uv)
    for c in np.unique(group):
        s = group == c; kind = 0 if inside[s].mean() > 0.5 else 2 if uv[s, 0].mean() > 0.33 else 1
        arms.kind[s, 0] = kind; print('piece', c, s.sum(), kind, uv[s].min(0).round(2), uv[s].max(0).round(2))
    Image.fromarray(np.clip(np.stack([tone / 2.2, orm[..., 1], orm[..., 0]], -1) * 255, 0, 255).astype(np.uint8)).save(f'{out}/arms_map.webp', quality=88)
    nor = unit(nor * 2 - 1) * 0.5 + 0.5; Image.fromarray((nor * 255).astype(np.uint8)).save(f'{out}/arms_nor.webp', quality=92)

    place = {n: rest[bone[n]][:3, 3] * SIZE for n in names}; pieces = [arms]; centre = p[tri].mean(1); facing = unit(n[tri].mean(1))
    for s, sign in (('L', 1), ('R', -1)):
        a = lambda n: place[f'{s}_{n}']; mine = centre[:, 0] * sign > 0; hand = mine & (arms.kind[tri[:, 0], 0] == 1)
        along = unit(a('middle1') - a('wrist')); across = a('point1') - a('pink1'); across = unit(across - along * (across @ along)); back = np.cross(along, across) * sign
        if facing[hand].mean(0) @ back < 0: back = -back
        flat = lambda q: ((q - a('middle1')) @ along, (q - a('middle1')) @ across)
        knuckles = [flat(a(f'{f}1')) for f in ('point', 'middle', 'ring', 'pink')]
        def plate(u, v, hu, hv, r): d = np.hypot(np.maximum(np.abs(u) - hu + r, 0), np.maximum(np.abs(v) - hv + r, 0)) + np.minimum(np.maximum(np.abs(u) - hu, np.abs(v) - hv) + r, 0) - r; return -d
        def guard(q):
            u, v = flat(q); h = np.full(len(q), -1.0); edge = h.copy()
            for i, (ku, kv) in enumerate(knuckles):
                wide = (0.0088, 0.0092, 0.0088, 0.008)[i]; d = plate(u - ku + 0.004, v - kv, 0.0165, wide, 0.005); edge = np.maximum(edge, d)
                h = np.maximum(h, np.where(d > 0, 0.0052 * smooth(0, 0.0038, d) * (1 - 0.35 * smooth(0.004, 0.02, np.abs(u - ku + 0.002))), d * 1.2))
            lo, hi = min(k[1] for k in knuckles) - 0.004, max(k[1] for k in knuckles) + 0.004; ku = np.interp(v, *zip(*sorted((k[1], k[0]) for k in knuckles)))
            d = plate(u - ku + 0.016, v - (lo + hi) / 2, 0.0115, (hi - lo) / 2, 0.005); return np.maximum(h, np.where(d > 0, 0.003 * smooth(0, 0.003, d), d * 1.2)), np.maximum(edge, d)
        u, v = flat(centre); pieces.append(grow(arms, hand & (facing @ back > 0.1) & (np.abs(u) < 0.055), guard, 'shell', lit=1))
        for f in ('point', 'middle', 'ring', 'pink'):
            for i, (half, wide) in enumerate(((0.0095, 0.0062), (0.0075, 0.0058))):
                p0, p1 = a(f'{f}{i + 1}'), a(f'{f}{i + 2}'); d = unit(p1 - p0); m = (p0 + p1) / 2 + d * (0.003 if i == 0 else 0); x = unit(np.cross(d, back)); b = np.cross(x, d); b = b if b @ back > 0 else -b
                def small(q, m=m, d=d, x=x, half=half, wide=wide): e = plate((q - m) @ d, (q - m) @ x, half, wide, 0.0035); return np.where(e > 0, 0.0022 * smooth(0, 0.0022, e), e * 1.2), e
                near = hand & (np.linalg.norm(centre - m, axis=1) < 0.026) & (facing @ b > 0.25); pieces.append(grow(arms, near, small, 'shell'))
        # Where the sleeve ends, seen along the forearm.
        fore = unit(a('wrist') - a('elbow')); cloth = mine & (arms.kind[tri[:, 0], 0] == 0); end = ((centre[cloth] - a('wrist')) @ fore).max(); print(s, 'sleeve ends', round(end, 3), 'past the wrist; back', back.round(2))
        if s == 'L':
            ring = lambda q: (q - a('wrist')) @ fore - end + 0.062
            pieces.append(grow(arms, cloth & (np.abs(ring(centre)) < 0.03), lambda q: (lambda d: (np.where(d > 0, 0.0016 * smooth(0, 0.002, d), d * 1.2), d))(0.0115 - np.abs(ring(q))), 'strap', 1))
            up_ = unit(back - fore * (back @ fore)); side = np.cross(fore, up_); turn = np.radians(TILT); y = up_ * np.cos(turn) + side * np.sin(turn); x = np.cross(y, fore)
            from_ = a('wrist') + fore * (end - 0.062); s_ = centre[cloth]; r = (s_ - from_); r = r - np.outer(r @ fore, fore); near = (np.abs((s_ - from_) @ fore) < 0.025) & (unit(r) @ y > 0.9); far = (r[near] @ y).max()
            corner = np.argmin(np.linalg.norm(arms.p - (from_ + y * far), axis=1)); wt = arms.w[corner]; at_ = from_ + y * (far + 0.003)
            pieces += [box(at_, x, y, fore, np.array([0.0185, 0.0062, 0.0245]), 0.0036, 'shell', wt), box(at_ + y * 0.0034, x, y, fore, np.array([0.0148, 0.0036, 0.0205]), 0.0012, 'screen', wt)]
            for k_ in (-0.011, 0.0, 0.011): pieces.append(box(at_ + x * 0.0192 + fore * k_, x, y, fore, np.array([0.0016, 0.002, 0.0032]), 0.0008, 'metal', wt))
        up_arm = unit(a('arm') - a('elbow')); pieces.append(longer(arms, lambda q, o=a('elbow'), d=up_arm, sign=sign: ((q - o) @ d > 0.1) & (q[..., 0] * sign > 0), up_arm))
        print(s, 'upper arm', round(np.linalg.norm(a('arm') - a('elbow')), 3), 'cloth reaches', round(((centre[cloth] - a('elbow')) @ up_arm).max(), 3))
    m = together(pieces); top = np.argsort(-m.w, axis=1)[:, :4]; val = np.take_along_axis(m.w, top, 1); val /= val.sum(1, keepdims=True); val = np.round(val * 255).astype(int); val[:, 0] += 255 - val.sum(1)
    m.uv[:, 0] = np.where(m.kind[:, 0] == KINDS['screen'], m.uv[:, 0], m.uv[:, 0] * 1024 / WIDE)
    bones = []
    for k in keep:
        r = rest[k][:3, :3] / np.linalg.norm(rest[k][:3, 0]); i = up.get(skin['joints'][k]); q = quaternion(r)
        bones.append({'name': names[k], 'up': new.get(skin['joints'].index(i), -1) if i in skin['joints'] else -1, 'p': [round(float(x), 5) for x in rest[k][:3, 3] * SIZE], 'q': [round(float(x), 5) for x in q]})
    head = json.dumps({'bones': bones, 'corners': len(m.p), 'index': m.tri.size, 'kinds': list(KINDS)}, separators=(',', ':')).encode(); head += b' ' * (-len(head) % 4)
    four = lambda a: np.pad(a, ((0, 0), (0, 4 - a.shape[1])))
    body = [m.p.astype('<f4'), four(np.round(unit(m.n) * 127)).astype('i1'), np.round(np.clip(m.uv, 0, 1) * 65535).astype('<u2'), np.clip(m.kind, 0, 255).astype('u1'), top.astype('u1'), val.astype('u1'), m.tri.astype('<u2')]
    open(f'{out}/arms.bin', 'wb').write(struct.pack('<I', len(head)) + head + b''.join(b.tobytes() for b in body)); print(len(m.p), 'corners', len(m.tri), 'triangles', len(bones), 'bones')

def quaternion(m):
    k = np.array([[m[0, 0] - m[1, 1] - m[2, 2], 0, 0, 0], [m[0, 1] + m[1, 0], m[1, 1] - m[0, 0] - m[2, 2], 0, 0], [m[0, 2] + m[2, 0], m[1, 2] + m[2, 1], m[2, 2] - m[0, 0] - m[1, 1], 0], [m[2, 1] - m[1, 2], m[0, 2] - m[2, 0], m[1, 0] - m[0, 1], np.trace(m)]]) / 3
    return np.linalg.eigh(k)[1][:, 3]

TILT = 20
main(*sys.argv[1:])
