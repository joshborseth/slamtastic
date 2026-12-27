"""Shapes for places built by script: walls with arches, cut stone, planks, ropes, rough sheets. Everything ends up in one GLB per piece.

Metres, y up, the same axes as the game. Materials are the game's own surfaces ("@fort"), so UVs count repeats: metres / tile.
"""
import json
import math
import struct

import numpy as np

TILE = {'fort': 2.6, 'ashlar': 2.4, 'sandstone': 2.5, 'cobble': 2.2, 'flag': 3, 'timber': 2.1, 'peeling': 2.4, 'rooftile': 4.4, 'thatch': 3, 'whitewash': 3, 'cliff': 4,
        'canvas': 1, 'painted': 2, 'rust': 2, 'corrugated': 2.4, 'plate': 2.4, 'planks': 1.8, 'glow': 1, 'glass': 1, 'plaster': 3, 'dirt': 3, 'grass': 2.6, 'rocks': 5,
        'stucco': 3.2, 'bluewash': 3, 'patio': 1.9, 'zellij': 1.5, 'checker': 3.2, 'sand': 3.2, 'leather': 1, 'metal': 2}
# Where one board ends and the next begins across the pictures of boards.
STRIPS = {'timber': [0, .122, .242, .35, .458, .56, .662, .774, .883, .999], 'peeling': [0, .078, .17, .265, .355, .447, .543, .631, .727, .812, .905, .995]}


def vec(*a): return np.array(a, float)
def unit(v): return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)


class Rnd(np.random.Generator):
    def __init__(self, seed): super().__init__(np.random.PCG64(seed))
    def near(self, x, by): return x + (self.random() * 2 - 1) * by


# ---- Noise: the same everywhere, so pieces that touch bend together. ----
def _hash(i, j, k):
    h = (i.astype(np.int64) * 374761393 + j.astype(np.int64) * 668265263 + k.astype(np.int64) * 2147483647) & 0xffffffff
    h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff
    return ((h ^ (h >> 16)) & 0xffffff) / 0xffffff * 2 - 1


def noise(p):
    p = np.asarray(p, float); f = np.floor(p); t = p - f; t = t * t * (3 - 2 * t); i, j, k = f[..., 0], f[..., 1], f[..., 2]; out = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                w = (t[..., 0] if a else 1 - t[..., 0]) * (t[..., 1] if b else 1 - t[..., 1]) * (t[..., 2] if c else 1 - t[..., 2])
                out = out + w * _hash(i + a, j + b, k + c)
    return out


def fbm(p, octaves=4):
    p = np.asarray(p, float); s = 0; a = 1
    for o in range(octaves):
        s = s + a * noise(p * 2 ** o + o * 17.3); a *= .5
    return s


class Piece:
    def __init__(self, name): self.name, self.parts, self.skins, self.span = name, {}, {}, 0  # `span` is how many metres of surface lie along one side of its light map. skins: material -> dict(picture=png bytes, rough=, holes=) for what is not a surface of the game

    def add(self, mat, pos, nor, uv, col, idx):
        pos = np.asarray(pos, float).reshape(-1, 3); n = len(pos); col = np.asarray(col, float)
        if col.ndim == 1: col = np.tile(col, (n, 1))
        if col.shape[1] == 3: col = np.c_[col, np.zeros(n)]
        p = self.parts.setdefault(mat, dict(pos=[], nor=[], uv=[], col=[], idx=[], n=0))
        p['pos'].append(pos); p['nor'].append(np.asarray(nor, float).reshape(-1, 3)); p['uv'].append(np.asarray(uv, float).reshape(-1, 2)); p['col'].append(col)
        p['idx'].append(np.asarray(idx, int).reshape(-1, 3) + p['n']); p['n'] += n

    def take(self, other, matrix=None):
        """Copies another piece into this one, moved by a 3x4 matrix."""
        for mat, p in other.parts.items():
            n = 0
            # Part by part, so each keeps its own light.
            for pos, nor, uv, col, idx in zip(p['pos'], p['nor'], p['uv'], p['col'], p['idx']):
                if matrix is None: self.add(mat, pos, nor, uv, col, idx - n)
                else: self.add(mat, pos @ matrix[:, :3].T + matrix[:, 3], unit(nor @ np.linalg.inv(matrix[:, :3])), uv, col, idx - n)
                n += len(pos)

    @property
    def tris(self): return sum(sum(len(i) for i in p['idx']) for p in self.parts.values())

    def bounds(self):
        a = np.concatenate([q for p in self.parts.values() for q in p['pos']]); return a.min(0), a.max(0)

    def write(self, path, origin):
        light = None if self.skins else charts(self)
        blob, views, acc, prims, mats, pics = b'', [], [], [], [], []
        def put(a, ctype, kind, target, lim=False, norm=False):
            nonlocal blob
            blob += b'\0' * (-len(blob) % 4); d = a.tobytes(); views.append(dict(buffer=0, byteOffset=len(blob), byteLength=len(d), target=target)); blob += d
            e = dict(bufferView=len(views) - 1, componentType=ctype, count=len(a), type=kind)
            if lim: e.update(min=a.min(0).tolist(), max=a.max(0).tolist())
            if norm: e['normalized'] = True
            acc.append(e); return len(acc) - 1
        for mat, p in self.parts.items():
            pick, uv1, idx = light[mat] if light else (slice(None), None, np.concatenate(p['idx']))
            pos = (np.concatenate(p['pos'])[pick] - origin).astype('<f4'); nor = unit(np.concatenate(p['nor']))[pick].astype('<f4'); uv = np.concatenate(p['uv'])[pick].astype('<f4')
            uv[:, 1] = 1 - uv[:, 1] if mat in self.skins else -uv[:, 1]  # glTF counts v downward.
            col = (np.clip(np.concatenate(p['col'])[pick], 0, 1) * 65535 + .5).astype('<u2'); idx = idx.astype('<u4')
            # Keep repeats small: precision near zero.
            if mat not in self.skins: uv -= np.floor(uv.min(0))
            prims.append(dict(attributes=dict(POSITION=put(pos, 5126, 'VEC3', 34962, True), NORMAL=put(nor, 5126, 'VEC3', 34962), TEXCOORD_0=put(uv, 5126, 'VEC2', 34962), **(dict(TEXCOORD_1=put(uv1.astype('<f4'), 5126, 'VEC2', 34962), COLOR_0=put(col, 5123, 'VEC4', 34962, norm=True)) if light else {})), indices=put(idx.reshape(-1), 5125, 'SCALAR', 34963), material=len(mats)))
            skin = self.skins.get(mat); mats.append(dict(name=mat if skin else '@' + mat, pbrMetallicRoughness=dict(metallicFactor=0, roughnessFactor=.9)))
            if skin:
                blob += b'\0' * (-len(blob) % 4); views.append(dict(buffer=0, byteOffset=len(blob), byteLength=len(skin['picture']))); blob += skin['picture']; pics.append(dict(bufferView=len(views) - 1, mimeType='image/png'))
                mats[-1]['pbrMetallicRoughness'].update(roughnessFactor=skin.get('rough', .8), baseColorTexture=dict(index=len(pics) - 1)); mats[-1].update(dict(alphaMode='MASK', doubleSided=True) if skin.get('holes') else {})
        blob += b'\0' * (-len(blob) % 4)
        g = dict(asset=dict(version='2.0'), scene=0, scenes=[dict(nodes=[0])], nodes=[dict(name=self.name, mesh=0)], meshes=[dict(name=self.name, primitives=prims)], materials=mats, accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(blob))])
        if pics: g.update(images=pics, textures=[dict(source=i) for i in range(len(pics))])
        j = json.dumps(g, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
        with open(path, 'wb') as f:
            f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(blob)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(blob), 0x004E4942) + blob)


# ---- Room in the light map: whatever lies in one plane shares one patch, so stones and boards of a wall have no seams between them. ----
THIN, NEAR, CELL, RIM = .24, .3, .5, .24


def charts(P):
    """For each material: which corners to write, their place in the light map (0..1), and the triangles."""
    tri, group, owner, base, g = [], [], [], {}, 0
    for mat, p in P.parts.items():
        base[mat] = n = sum(len(t) for t in tri); pos = np.concatenate(p['pos'])
        for idx in p['idx']: tri.append(pos[idx]); group.append(np.full(len(idx), g)); g += 1
    tri, group = np.concatenate(tri), np.concatenate(group); cross = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]); area = np.linalg.norm(cross, axis=1); ax = np.argmax(np.abs(cross), 1); side = ax * 2 + (np.take_along_axis(cross, ax[:, None], 1)[:, 0] > 0)
    # A face too thin for texels of its own takes the light of the biggest face next to it.
    size = np.zeros((g, 6)); np.add.at(size, (group, side), area); lo, hi = np.full((g, 6, 3), 1e9), np.full((g, 6, 3), -1e9)
    np.minimum.at(lo, (group, side), tri.min(1)); np.maximum.at(hi, (group, side), tri.max(1)); wide = hi - lo; slim = np.array([[np.delete(wide[k, d], d // 2).min() if size[k, d] else 0 for d in range(6)] for k in range(g)]); order = np.argsort(-size * [1, 1, 1, 1.02, 1, 1], 1); best = order[:, 0]
    most = size.max(1, keepdims=True); rope_ = np.where(size > 0, slim, 0).max(1) < .09; keep_ = (slim > THIN) | ((size > most * .6) & ~rope_[:, None]); side = np.where(keep_[group, side], side, best[group])
    deep = np.zeros((g, 6)); mass = np.zeros((g, 6)); mid = tri.mean(1); np.add.at(deep, (group, side), mid[np.arange(len(tri)), side // 2] * area); np.add.at(mass, (group, side), area); deep = deep / np.maximum(mass, 1e-9)
    chart, at, count = np.zeros(len(tri), int), np.zeros((len(tri), 3, 2)), 0
    for d in range(6):
        mine = np.where(side == d)[0]
        if not len(mine): continue
        keep = [i for i in range(3) if i != d // 2]; at[mine] = tri[mine][:, :, keep]; depth = deep[group[mine], d]; order = np.argsort(depth); layer = np.zeros(len(mine), int); start = depth[order[0]]; last = start; l = 0
        for o in order:
            if depth[o] - last > .02 and (depth[o] - last > NEAR or depth[o] - start > NEAR * 2): l += 1; start = depth[o]
            last = depth[o]; layer[o] = l
        for l in range(layer.max() + 1):
            m = mine[layer == l]; cells = {}; root = {}
            def top(a):
                while root[a] != a: root[a] = root[root[a]]; a = root[a]
                return a
            c0, c1 = np.floor(at[m].min(1) / CELL).astype(int), np.floor(at[m].max(1) / CELL).astype(int)
            for (x0, y0), (x1, y1) in zip(c0, c1):
                first = (x0, y0); root.setdefault(first, first)
                for x in range(x0, x1 + 1):
                    for y in range(y0, y1 + 1): root.setdefault((x, y), (x, y)); root[top((x, y))] = top(first)
            for x, y in list(root):
                for q in ((x + 1, y), (x, y + 1)):
                    if q in root: root[top(q)] = top((x, y))
            for k, (x0, y0) in zip(m, c0): t = top((x0, y0)); chart[k] = cells.setdefault(t, count + len(cells))
            count += len(cells)
    c0, c1 = np.full((count, 2), 1e9), np.full((count, 2), -1e9); np.minimum.at(c0, chart, at.min(1)); np.maximum.at(c1, chart, at.max(1)); wh = c1 - c0 + RIM; turned = wh[:, 1] > wh[:, 0]; wh[turned] = wh[turned][:, ::-1]; order = np.argsort(-wh[:, 1])
    def pack(wide):
        x = y = row = 0; spot = np.zeros((count, 2))
        for k in order:
            if x + wh[k, 0] > wide: x = 0; y += row; row = 0
            spot[k] = (x, y); x += wh[k, 0]; row = max(row, wh[k, 1])
        return spot, y + row
    wide = max(wh[:, 0].max(), math.sqrt((wh[:, 0] * wh[:, 1]).sum()))
    while pack(wide)[1] > wide: wide *= 1.03
    spot = pack(wide)[0]; P.span = float(wide); uv = at - c0[chart][:, None]; uv = np.where(turned[chart][:, None, None], uv[..., ::-1], uv); uv = (uv + RIM / 2 + spot[chart][:, None]) / wide; out = {}
    for mat, p in P.parts.items():
        idx = np.concatenate(p['idx']); n = base[mat]; mine = chart[n:n + len(idx)]; key = np.stack([idx, np.repeat(mine[:, None], 3, 1)], -1).reshape(-1, 2); _, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True); out[mat] = key[first, 0], uv[n:n + len(idx)].reshape(-1, 2)[first], back.reshape(-1, 3)
    return out


# ---- Colour: linear, multiplies the picture. ----
def hexa(h, a=0.0):
    c = np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255]) / 255; c = np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); return np.r_[c, a]
def shade(c, k): c = np.array(c, float); c[:3] *= k; return c


def boxuv(p, n, tile):
    """Lays the picture flat onto whichever side a point looks at."""
    a = np.abs(n); k = np.argmax(a, -1); u = np.where(k == 0, p[..., 2] * -np.sign(n[..., 0]), p[..., 0] * np.where(k == 2, np.sign(n[..., 2]), 1)); v = np.where(k == 1, -p[..., 2], p[..., 1])
    return np.stack([u, v], -1) / tile


# ---- Cut stone: a box with broken edges that catch the light. ----
_C = np.array([[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], float)
_F = [(0, -1), (0, 1), (1, -1), (1, 1), (2, -1), (2, 1)]


def block(P, mat, lo, hi, col=(1, 1, 1), ch=.015, m=None, jit=0, rnd=None, skip=(), uvshift=None):
    """lo..hi before `m` (3x4) moves it. `skip` leaves out sides, as (axis, sign)."""
    lo, hi = np.minimum(lo, hi).astype(float), np.maximum(lo, hi).astype(float); half, mid = (hi - lo) / 2, (hi + lo) / 2; ch = min(ch, half.min() * .6)
    skew = np.zeros((8, 3)) if not jit else (rnd.random((8, 3)) * 2 - 1) * jit
    pos, nor, uv, idx = [], [], [], []; at = {}
    shift = np.zeros(2) if uvshift is None else np.asarray(uvshift, float)
    for ax, s in _F:
        u, v = [i for i in range(3) if i != ax]; quad = []
        n = np.zeros(3); n[ax] = s
        for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            c = np.zeros(3); c[ax] = s; c[u] = a; c[v] = b; corner = int(np.argmin(np.abs(_C - c).sum(1)))
            q = c * half; q[u] -= a * ch; q[v] -= b * ch; q = q + mid + skew[corner]; at[(ax, s, corner)] = len(pos); quad.append(len(pos)); pos.append(q); nor.append(n); uv.append(boxuv(q, n, TILE.get(mat, 1)) + shift)
        if (ax, s) in skip: continue
        flip = (s > 0) == (ax == 1); q = quad[::-1] if flip else quad; idx += [(q[0], q[1], q[2]), (q[0], q[2], q[3])]
    # The bevels join the sides, and small triangles close the corners.
    for ax in range(3):
        u, v = [i for i in range(3) if i != ax]
        for su in (-1, 1):
            for sv in (-1, 1):
                if (u, su) in skip or (v, sv) in skip: continue
                c = [int(np.argmin(np.abs(_C - _axes(ax, t, u, su, v, sv)).sum(1))) for t in (-1, 1)]
                a, b, d, e = at[(u, su, c[0])], at[(u, su, c[1])], at[(v, sv, c[1])], at[(v, sv, c[0])]
                idx += _facing(pos, (a, b, d), nor[a] + nor[d]) + _facing(pos, (a, d, e), nor[a] + nor[d])
    for k, c in enumerate(_C):
        t = [at[(i, int(c[i]), k)] for i in range(3)]
        if not any((i, int(c[i])) in skip for i in range(3)): idx += _facing(pos, t, c)
    pos, nor = np.array(pos), np.array(nor)
    if m is not None: pos = pos @ m[:, :3].T + m[:, 3]; nor = unit(nor @ np.linalg.inv(m[:, :3]))
    P.add(mat, pos, nor, uv, col, idx)


def _axes(a, x, b, y, c, z): r = np.zeros(3); r[a], r[b], r[c] = x, y, z; return r
def _facing(pos, t, n):
    a, b, c = (np.asarray(pos[i], float) for i in t); return [tuple(t)] if np.dot(np.cross(b - a, c - a), n) > 0 else [(t[0], t[2], t[1])]


def frame(at, along, up=(0, 1, 0)):
    """A 3x4 matrix that puts local x along `along`, y near `up`, at `at`."""
    x = unit(vec(*along)); u = vec(*up); u = unit(vec(0, 0, 1) if abs(np.dot(x, unit(u))) > .98 else u); z = unit(np.cross(x, u)); y = np.cross(z, x); return np.c_[np.stack([x, y, z], 1), vec(*at)]
def turn(at, yaw, tilt=0, roll=0):
    """A 3x4 matrix like the game's yaw, with a lean about x and z after it."""
    c, s = math.cos(yaw), math.sin(yaw); ry = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]); c, s = math.cos(tilt), math.sin(tilt); rx = np.array([[1, 0, 0], [0, c, -s], [0, s, c]]); c, s = math.cos(roll), math.sin(roll); rz = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
    return np.c_[ry @ rx @ rz, vec(*at)]


# ---- Wood ----
def plank(P, a, b, wide, thick, rnd, col=(1, 1, 1), mat='timber', up=(0, 1, 0), ch=.006, bend=0, ends=0.0, hide=0):
    """A board from a to b, its flat side toward `up`. Each side shows one board of the picture. `hide` leaves out the flat side toward `up` (1) or away from it (-1), where nobody sees it."""
    a, b = vec(*a), vec(*b); long = np.linalg.norm(b - a); m = frame((a + b) / 2, b - a, up); s = STRIPS[mat]; k = int(rnd.integers(len(s) - 1)); u0, u1 = s[k] + .006, s[k + 1] - .006; off = rnd.random() * 7; t = TILE.get(mat, 1)
    n = 2 if not bend else 5; xs = np.linspace(-long / 2 + rnd.random() * ends, long / 2 - rnd.random() * ends, n); h, w = thick / 2, wide / 2
    # A cross section with eight corners, walked around once.
    ring = [(h, -w + ch), (h, w - ch), (h - ch, w), (-h + ch, w), (-h, w - ch), (-h, -w + ch), (-h + ch, -w), (h - ch, -w)]; normals = [(1, -.2), (1, .2), (.2, 1), (-.2, 1), (-1, .2), (-1, -.2), (-.2, -1), (.2, -1)]
    across = [0, 1, 1, .8, 1, 0, 0, .2]
    pos, nor, uv, idx = [], [], [], []
    for x in xs:
        sag = bend * (1 - (2 * x / long) ** 2)
        for (y, z), (ny, nz), c in zip(ring, normals, across): pos.append((x, y + sag, z)); nor.append((0, ny, nz)); uv.append((u0 + (u1 - u0) * c, (x + off) / t))
    for i in range(n - 1):
        for j in range(8):
            if (hide > 0 and j == 0) or (hide < 0 and j == 4): continue
            p, q = i * 8 + j, i * 8 + (j + 1) % 8; idx += [(p, q, q + 8), (p, q + 8, p + 8)]
    for e, sgn in ((0, -1), (n - 1, 1)):
        base = len(pos)
        for y, z in ring: pos.append((xs[e], y + 0, z)); nor.append((sgn, 0, 0)); uv.append((u0 + (u1 - u0) * (z / wide + .5), off + y / t))
        for j in range(1, 7): idx.append((base, base + j, base + j + 1) if sgn > 0 else (base, base + j + 1, base + j))
    idx = [i if np.dot(np.cross(np.subtract(pos[i[1]], pos[i[0]]), np.subtract(pos[i[2]], pos[i[0]])), np.add(np.add(nor[i[0]], nor[i[1]]), nor[i[2]])) > 0 else (i[0], i[2], i[1]) for i in idx]
    pos, nor = np.array(pos) @ m[:, :3].T + m[:, 3], unit(np.array(nor, float)) @ m[:, :3].T
    P.add(mat, pos, nor, uv, col, idx)


def beam(P, a, b, w, h, rnd, col=(1, 1, 1), up=(0, 1, 0), mat='timber'): plank(P, a, b, w, h, rnd, col, mat, up, ch=min(w, h) * .09)


def tube(P, mat, pts, r, col=(1, 1, 1), seg=8, caps=True, twist=0):
    """A round thing along points: rope, pole, pipe. `r` is one number or one for each point."""
    pts = np.asarray(pts, float); n = len(pts); r = np.broadcast_to(np.asarray(r, float), (n,)); t = unit(np.gradient(pts, axis=0)); up = vec(0, 1, 0) if abs(t[0][1]) < .9 else vec(1, 0, 0); long = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
    pos, nor, uv, idx = [], [], [], []; u = unit(np.cross(up, t[0]))
    for i in range(n):
        u = unit(u - t[i] * np.dot(u, t[i])); v = np.cross(t[i], u)
        for j in range(seg + 1): a = j / seg * 2 * math.pi; d = u * math.cos(a) + v * math.sin(a); pos.append(pts[i] + d * r[i]); nor.append(d); uv.append((max(1, round(2 * math.pi * r.mean() / TILE.get(mat, 1) * 1.0)) * j / seg + twist * long[i], long[i] / TILE.get(mat, 1)))
    w = seg + 1
    for i in range(n - 1):
        for j in range(seg): a = i * w + j; idx += [(a, a + 1, a + w + 1), (a, a + w + 1, a + w)]
    if caps:
        for e, s in ((0, -1), (n - 1, 1)):
            b = len(pos); d = t[e] * s
            for j in range(seg): pos.append(pos[e * w + j]); nor.append(d); uv.append((math.cos(j / seg * 6.283) * r[e] / TILE.get(mat, 1), math.sin(j / seg * 6.283) * r[e] / TILE.get(mat, 1)))
            for j in range(1, seg - 1): idx.append((b, b + j, b + j + 1) if s > 0 else (b, b + j + 1, b + j))
    P.add(mat, pos, nor, uv, col, idx)


def rope(P, a, b, r=.022, sag=.12, col=None, seg=6, n=9):
    a, b = vec(*a), vec(*b); t = np.linspace(0, 1, n)[:, None]; p = a + (b - a) * t; p[:, 1] -= sag * 4 * (t * (1 - t))[:, 0]; tube(P, 'canvas', p, r, hexa(0xb08a55) if col is None else col, seg, twist=6)


def lathe(P, mat, x, z, profile, col=(1, 1, 1), seg=32, a0=0, a1=2 * math.pi, flat=False, uvr=None):
    """Turns a line of (radius, height) about an upright axis. Give a corner twice to keep it sharp."""
    prof = np.asarray(profile, float); n = len(prof); long = np.r_[0, np.cumsum(np.linalg.norm(np.diff(prof, axis=0), axis=1))]; ang = np.linspace(a0, a1, seg + 1); R = uvr or prof[:, 0].max(); cols = np.asarray(col, float)
    d = np.diff(prof, axis=0); ln = np.linalg.norm(d, axis=1, keepdims=True); fn = np.where(ln > 1e-6, np.c_[d[:, 1], -d[:, 0]] / np.maximum(ln, 1e-6), np.nan); pos, nor, uv, out, idx = [], [], [], [], []
    reps = max(1, round(R * (a1 - a0) / TILE.get(mat, 1)))
    for i in range(n):
        near = [fn[k] for k in (i - 1, i) if 0 <= k < n - 1 and not np.isnan(fn[k][0])]; m = unit(np.mean(near, axis=0)) if near else np.array([1., 0.])
        for j, a in enumerate(ang): c, s = math.cos(a), math.sin(a); pos.append((x + prof[i, 0] * c, prof[i, 1], z + prof[i, 0] * s)); nor.append((m[0] * c, m[1], m[0] * s)); uv.append((-reps * j / seg, long[i] / TILE.get(mat, 1))); out.append(cols[i] if cols.ndim == 2 else cols)
    w = seg + 1
    for i in range(n - 1):
        if ln[i] < 1e-6: continue
        for j in range(seg): a = i * w + j; idx += [(a, a + w, a + w + 1), (a, a + w + 1, a + 1)]
    pos = np.array(pos); idx = np.array(idx); face = np.cross(pos[idx[:, 1]] - pos[idx[:, 0]], pos[idx[:, 2]] - pos[idx[:, 0]]); wrong = (face * np.array(nor)[idx[:, 0]]).sum(1) < 0; idx[wrong] = idx[wrong][:, ::-1]
    P.add(mat, pos, nor, uv, np.array(out), idx)


def sheet(P, mat, pos, uv=None, col=(1, 1, 1), flip=False, tile=None, two=False, proj=False):
    """A grid of points [rows, columns, 3] as a smooth surface. Rows run up, columns run right, seen from outside."""
    pos = np.asarray(pos, float); nv, nu = pos.shape[:2]; du = np.gradient(pos, axis=1); dv = np.gradient(pos, axis=0); nor = unit(np.cross(du, dv)); nor = -nor if flip else nor; t = tile or TILE.get(mat, 1)
    if uv is None: uv = boxuv(pos, nor, t) if proj else np.stack([np.cumsum(np.linalg.norm(np.diff(pos, axis=1, prepend=pos[:, :1]), axis=2), 1), np.cumsum(np.linalg.norm(np.diff(pos, axis=0, prepend=pos[:1]), axis=2), 0)], -1) / t
    col = np.asarray(col, float); col = np.broadcast_to(col, (nv, nu, col.shape[-1])).reshape(-1, col.shape[-1]); i, j = np.meshgrid(np.arange(nv - 1), np.arange(nu - 1), indexing='ij'); a = (i * nu + j).ravel(); idx = np.r_[np.c_[a, a + 1, a + nu + 1], np.c_[a, a + nu + 1, a + nu]]
    if flip: idx = idx[:, ::-1]
    # Two sides of a cloth lie a little apart, so each finds its own light.
    P.add(mat, pos + nor * .005 * two, nor, uv, col, idx)
    if two: P.add(mat, pos - nor * .005, -nor, uv, col, idx[:, ::-1])


# ---- Walls ----
def curve(h, a):
    """How high an opening reaches at `a`."""
    r = h.get('arch') or 0
    if not r: return h['y1']
    half = (h['a1'] - h['a0']) / 2; t = np.clip((a - (h['a0'] + h['a1']) / 2) / half, -1, 1); return h['y1'] - r + r * math.sqrt(max(0, 1 - t * t))


def wall(P, mat, place, a0, a1, y0, y1, p0, p1, holes=(), rough=.03, step=.6, col=None, faces=(True, True), ends=(True, True), top=True, ragged=None, tile=None, phase=0.0, reveals=True):
    """A wall in its own space: `a` along, `y` up, `p` through. `place(a, y, p)` puts points into the world, so walls may lean or bend. p0 is the side that looks toward -p.
    `ragged(a)` lowers the top. `col(points)` colours it."""
    t = tile or TILE.get(mat, 1); holes = sorted(holes, key=lambda h: h['a0']); cut = {a0, a1}
    for h in holes: cut |= set(np.linspace(h['a0'], h['a1'], 13 if h.get('arch') else 2))
    cut = sorted(cut); a_s = []
    for u, v in zip(cut, cut[1:]): a_s += list(np.linspace(u, v, max(1, math.ceil((v - u) / step)) + 1)[:-1])
    a_s = np.array(a_s + [a1]); ytop = np.array([y1 - (ragged(a) if ragged else 0) for a in a_s]); white = lambda q: np.ones((len(q), 4)) * [1, 1, 1, 0]; col = col or white
    def calm(a, y):
        """No bumps at the rims, where cut stones and neighbours sit."""
        k = min(1, (a - a0) / .5, (a1 - a) / .5)
        for h in holes: k = min(k, max(0, max(h['a0'] - a, a - h['a1'], h['y0'] - y, y - h['y1']) / .5))
        return max(0, min(1, k, (y1 - y) / .4))
    def face(side):
        p = p1 if side else p0; sgn = 1 if side else -1; pos, uv, idx = [], [], []
        for i in range(len(a_s) - 1):
            mid = (a_s[i] + a_s[i + 1]) / 2; hole = next((h for h in holes if h['a0'] < mid < h['a1']), None)
            spans = [((y0, y0), (ytop[i], ytop[i + 1]))] if not hole else [((y0, y0), (hole['y0'], hole['y0'])), ((curve(hole, a_s[i]), curve(hole, a_s[i + 1])), (ytop[i], ytop[i + 1]))]
            for lo, hi in spans:
                if max(hi[0] - lo[0], hi[1] - lo[1]) < .02: continue
                rows = max(1, math.ceil(max(hi[0] - lo[0], hi[1] - lo[1]) / step)); base = len(pos)
                for r in range(rows + 1):
                    for e in (0, 1):
                        a = a_s[i + e]; y = lo[e] + (hi[e] - lo[e]) * r / rows; q = place(a, y, p); k = calm(a, y)
                        if k and rough: n = place(a, y, p + sgn * .1) - q; q = q + n * 10 * rough * k * float(fbm(q * .7 + 3, 3) * .8)
                        pos.append(q); uv.append((sgn * a / t + phase, y / t))
                for r in range(rows): b = base + r * 2; idx += [(b, b + 1, b + 3), (b, b + 3, b + 2)] if side else [(b, b + 3, b + 1), (b, b + 2, b + 3)]
        pos = np.array(pos); idx = np.array(idx)
        # Shared normals, welded by place.
        fn = np.cross(pos[idx[:, 1]] - pos[idx[:, 0]], pos[idx[:, 2]] - pos[idx[:, 0]]); key = {}; ids = np.array([key.setdefault(tuple(np.round(q, 3)), len(key)) for q in pos]); acc = np.zeros((len(key), 3))
        for c in range(3): np.add.at(acc, ids[idx[:, c]], fn)
        nor = unit(acc)[ids]; test = place((a0 + a1) / 2, y0, p + sgn) - place((a0 + a1) / 2, y0, p)
        if (fn.sum(0) * test).sum() < 0 and not getattr(place, 'bent', False): idx = idx[:, ::-1]; nor = -nor
        P.add(mat, pos, nor, uv, col(pos), idx)
    for s in (0, 1):
        if faces[s]: face(s)
    def strip(pts, out):
        """The thickness of the wall along a line of (a, y)."""
        pos, uv, idx, nor = [], [], [], []; long = 0; n = max(1, math.ceil(abs(p1 - p0) / step))
        for i, (a, y) in enumerate(pts):
            if i: long += math.hypot(a - pts[i - 1][0], y - pts[i - 1][1])
            d = out(a, y)
            for k in range(n + 1): p = p0 + (p1 - p0) * k / n; q = place(a, y, p); pos.append(q); uv.append((p / t, long / t)); nor.append(place(a + d[0], y + d[1], p) - q)
        w = n + 1; pos = np.array(pos); nor = unit(np.array(nor))
        for i in range(len(pts) - 1):
            for k in range(n): b = i * w + k; idx += _facing(pos, (b, b + 1, b + w + 1), nor[b]) + _facing(pos, (b, b + w + 1, b + w), nor[b])
        P.add(mat, pos, nor, uv, col(pos), idx)
    if top: strip([(a, y) for a, y in zip(a_s, ytop)], lambda a, y: (0, .1))
    rows = lambda lo, hi: np.linspace(lo, hi, max(1, math.ceil((hi - lo) / step)) + 1)
    if ends[0]: strip([(a0, y) for y in rows(y0, ytop[0])], lambda a, y: (-.1, 0))
    if ends[1]: strip([(a1, y) for y in rows(y0, ytop[-1])], lambda a, y: (.1, 0))
    for h in holes if reveals else ():
        r = h.get('arch') or 0; mid, half, spring = (h['a0'] + h['a1']) / 2, (h['a1'] - h['a0']) / 2, h['y1'] - r
        strip([(h['a0'], y) for y in rows(h['y0'], spring)], lambda a, y: (.1, 0)); strip([(h['a1'], y) for y in rows(h['y0'], spring)], lambda a, y: (-.1, 0))
        if r: strip([(mid + half * math.cos(t), spring + r * math.sin(t)) for t in np.linspace(math.pi, 0, 17)], lambda a, y: (-(a - mid) / half * .1, -(y - spring) / r * .1))
        else: strip([(h['a0'], h['y1']), (h['a1'], h['y1'])], lambda a, y: (0, -.1))
        if h['y0'] > y0 + .05: strip([(h['a0'], h['y0']), (h['a1'], h['y0'])], lambda a, y: (0, .1))


def straight(along, lean=None):
    """`place` for a wall along x or z. `lean(y)` pushes both faces out at the foot."""
    def f(a, y, p):
        return vec(a, y, p) if along == 'x' else vec(p, y, a)
    return f


def dress(P, place, h, p0, p1, rnd, mat='sandstone', col=(1, 1, 1, 0), out=.05, deep=.34, wide=.36, sill=True, jambs=True, both=(True, True), alt=None):
    """Cut stones around an opening, on both faces: long and short ones up the sides, wedges over the arch. `alt` colours every other one."""
    r = h.get('arch') or 0; mid, half, spring = (h['a0'] + h['a1']) / 2, (h['a1'] - h['a0']) / 2, h['y1'] - r
    def hexa8(q, c):
        """A stone from eight corners: two rings of four (a, y), front and back."""
        ctr = q.mean(0); pos, nor, uv, idx = [], [], [], []
        for f in ((0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)):
            a, b, d, e = (q[i] for i in f); n = unit(np.cross(b - a, e - a)); n = n if np.dot(n, (a + b + d + e) / 4 - ctr) > 0 else -n; base = len(pos)
            for v in (a, b, d, e): pos.append(v + (ctr - v) * .012); nor.append(unit(n * 1.6 + unit(v - ctr) * .5)); uv.append(v)
            idx += _facing(pos, (base, base + 1, base + 2), n) + _facing(pos, (base, base + 2, base + 3), n)
        nn = np.array(nor); P.add(mat, pos, nn, boxuv(np.array(uv), nn, TILE.get(mat, 1)) + rnd.random(2), shade(c, rnd.near(.98, .13)), idx)
    for side in (0, 1):
        if not both[side]: continue
        front, back = (p1 + out, p1 - .12) if side else (p0 - out, p0 + .12)
        def stone(ring, i=0): hexa8(np.array([place(a, y, front) for a, y in ring] + [place(a, y, back) for a, y in ring]), alt if alt is not None and i % 2 else col)
        if r:
            n = max(7, int((half + r) * 1.571 / .34) | 1); ts = np.linspace(math.pi, 0, n + 1)
            for i in range(n):
                key = i == n // 2; w = wide + (.1 if key else 0) + rnd.random() * .03; g = .006; t0, t1 = ts[i] - g, ts[i + 1] + g
                pt = lambda t, k: (mid + (half + k) * math.cos(t), spring + (r + k) * math.sin(t)); stone([pt(t0, -.03), pt(t1, -.03), pt(t1, w), pt(t0, w)], i)
        if jambs:
            y, k = h['y0'], 0
            while y < spring - .05:
                hgt = min(deep * rnd.near(1, .12), spring - y); hgt = spring - y if spring - y - hgt < .12 else hgt; w = wide + (.2 if k % 2 else -.02) + rnd.random() * .04
                for s in (-1, 1): e = mid + s * half; stone([(e - s * .03, y + .005), (e + s * w, y + .005), (e + s * w, y + hgt - .005), (e - s * .03, y + hgt - .005)], k)
                y += hgt; k += 1


def course(P, place, a0, a1, y, p, out, high, deep, rnd, mat='sandstone', col=(1, 1, 1, 0), long=.75, jit=.004):
    """A row of stones along a wall, standing `out` of its face at p (out < 0 looks toward -p)."""
    a = a0
    while a < a1 - .01:
        l = min(long * rnd.near(1, .3), a1 - a); l = a1 - a if a1 - a - l < .25 else l; q0, q1 = place(a + .004, y, p + out), place(a + l - .004, y, p + out); back = place(a, y, p - math.copysign(deep, out)); m = frame((q0 + q1) / 2, q1 - q0)
        d = np.dot(back - q0, m[:, 2]); L = np.linalg.norm(q1 - q0) / 2
        block(P, mat, (-L, 0, min(0, d)), (L, high, max(0, d)), shade(col, rnd.near(.97, .12)), .018, m, jit, rnd, uvshift=rnd.random(2)); a += l


def quoins(P, x, z, sx, sz, y0, y1, rnd, mat='sandstone', col=(1, 1, 1, 0), out=.05, high=.36):
    """Corner stones, long side turning with every course. (sx, sz) is where the corner points."""
    y, k = y0, int(rnd.integers(2))
    while y < y1 - .05:
        h = min(high * rnd.near(1, .1), y1 - y); a, b = (.62, .36) if k % 2 else (.36, .62); a, b = a * rnd.near(1, .1), b * rnd.near(1, .1); block(P, mat, (x + sx * out, y + .004, z + sz * out), (x - sx * a, y + h - .004, z - sz * b), shade(col, rnd.near(.97, .13)), .022, None, .006, rnd, uvshift=rnd.random(2)); y += h; k += 1
