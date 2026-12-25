"""Turns downloaded guns into game parts: upright, to scale, split into what moves, nothing in them that nobody sees.

blender -b --factory-startup -P tools/arsenal.py -- <folder with the .glb files> <work folder> [gun ...]
Then tools/arsenal_sheets.py paints their sheets from what this leaves in the work folder.
Here a gun points to +y with +z up. The game sees that as -z and +y. What goes where is in arsenal_plan.py.
"""
import json
import math
import os
import re
import struct
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from arsenal_plan import GUNS, SINGLE  # noqa: E402

ARGS = sys.argv[sys.argv.index('--') + 1:]
SRC, WORK = ARGS[:2]
OUT = os.path.join(HERE, '..', 'public', 'guns')
KEEP, PAINT, PAINT_METAL, PAINT_TAN, GLASS, BRASS, BLACK = range(7)
game = lambda p: [float(p[0]), float(p[2]), float(-p[1])]


class Soup:
    """Loose triangles: corners, their normals and places on the sheet, the slot of the sheet, and the piece they belong to."""
    def __init__(self, p, n, u, slot, piece):
        self.p, self.n, self.u, self.slot, self.piece = p, n, u, slot, piece

    def __getitem__(self, k):
        return Soup(self.p[k], self.n[k], self.u[k], self.slot[k], self.piece[k])

    def move(self, size, turn, shift, k=slice(None)):
        self.p[k] = self.p[k] @ (np.array(turn).T * size) + shift
        self.n[k] = self.n[k] @ np.array(turn).T


def glue(soups):
    return Soup(*(np.concatenate([getattr(s, a) for s in soups]) for a in ('p', 'n', 'u', 'slot', 'piece')))


def read(take, slots):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=f"{SRC}/{next(f for f in os.listdir(SRC) if f.startswith(take['src']))}")
    bpy.context.view_layer.update()
    ms = [o for o in bpy.context.scene.objects if o.type == 'MESH' and not o.name.startswith('Ico')]
    ms = [o for o in ms if re.search(take.get('keep', '.'), re.sub(r'\.\d+$', '', o.name)) and not re.search(take.get('drop', '^$'), o.name)]
    if 'like' in take:
        like = next(o for o in ms if o.name.startswith(take['like']))
        turn = Matrix(take['axes']).to_4x4() @ like.matrix_world.to_quaternion().to_matrix().to_4x4().inverted()
    else:
        turn = Matrix.Rotation(math.radians(take['turn'][1]), 4, take['turn'][0])
    out, count = [], take.get('first', 0)
    for o in sorted(ms, key=lambda o: o.name):
        me, m = o.data.copy(), Matrix.Scale(take['scale'], 4) @ turn @ o.matrix_world
        spin = np.array(m.to_3x3().normalized())
        nor = np.empty(len(me.loops) * 3); me.corner_normals.foreach_get('vector', nor)
        nor = nor.reshape(-1, 3) @ np.linalg.inv(spin)
        nor /= np.linalg.norm(nor, axis=1, keepdims=True) + 1e-12
        me.transform(m)
        me.calc_loop_triangles()
        tri = me.loop_triangles
        co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
        t = np.empty(len(tri) * 3, int); tri.foreach_get('vertices', t); t = t.reshape(-1, 3)
        lp = np.empty(len(tri) * 3, int); tri.foreach_get('loops', lp); lp = lp.reshape(-1, 3)
        uv = np.empty(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
        mi = np.empty(len(tri), int); tri.foreach_get('material_index', mi)
        names = [x.name for x in me.materials]
        slot = np.array([next((i for i, s in enumerate(slots) if s[0] == take['src'] and n.startswith(s[1])), 0) for n in names])[mi]
        # Pieces hang together by place: corners split for sharp edges still belong to the same piece.
        key = np.unique(np.round(co * 2e4).astype(int), axis=0, return_inverse=True)[1].reshape(-1)
        up = np.arange(key.max() + 1)
        def top(x):
            while up[x] != x:
                up[x] = up[up[x]]; x = up[x]
            return x
        for a, b, c in key[t]:
            a, b, c = top(a), top(b), top(c); up[b] = a; up[c] = a if top(c) != a else up[c]
        root = np.array([top(x) for x in range(len(up))])
        piece = np.unique(root[key[t[:, 0]]], return_inverse=True)[1].reshape(-1)
        p, n, u = co[t], nor[lp], uv[lp]
        if m.determinant() < 0:
            p, n, u = p[:, ::-1], n[:, ::-1], u[:, ::-1]
        # A piece may use a repeat of the sheet further on.
        u = u - np.floor(u.mean(1, keepdims=True) - 1e-6)
        out.append(Soup(p.astype(float), n, np.clip(u, 0, 1), slot, piece + count)); count += piece.max() + 1
    s = glue(out)
    if 'to' in take:
        s.move(take.get('size', 1), Matrix.Rotation(math.radians(take.get('spin', 0)), 3, 'Z'), np.zeros(3))
        around = Matrix.Rotation(math.radians(take.get('spin', 0)), 3, 'Z') @ Vector(take['around'])
        s.p += np.array(take['to']) - np.array(around) * take.get('size', 1)
    return s


def face(s):
    n = np.cross(s.p[:, 1] - s.p[:, 0], s.p[:, 2] - s.p[:, 0])
    return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-15)


def seen(s, rays=96):
    """Which triangles anyone could see from outside, when nothing but this part is there."""
    tree, n = BVHTree.FromPolygons(s.p.reshape(-1, 3).tolist(), np.arange(len(s.p) * 3).reshape(-1, 3).tolist()), face(s)
    k = np.arange(rays) + .5; a, z = k * 2.39996, np.sqrt(1 - k / rays); r = np.sqrt(k / rays)
    ring = np.stack([np.cos(a) * r, np.sin(a) * r, z], 1)
    spots = np.array([[1 / 3] * 3, [.8, .1, .1], [.1, .8, .1], [.1, .1, .8]])
    ok = np.zeros(len(s.p), bool)
    for i in range(len(s.p)):
        if not n[i].any():
            continue
        q = Vector(n[i]).to_track_quat('Z', 'Y').to_matrix()
        ds = ring @ np.array(q).T
        for w in spots:
            at = Vector(w @ s.p[i] + n[i] * 1e-4)
            if any(tree.ray_cast(at, Vector(d), 2)[0] is None for d in ds):
                ok[i] = True; break
    return ok


def mesh(name, s):
    """A Blender mesh with every corner on its own, and its tangents."""
    me = bpy.data.meshes.new(name)
    me.from_pydata(s.p.reshape(-1, 3).tolist(), [], np.arange(len(s.p) * 3).reshape(-1, 3).tolist())
    me.uv_layers.new().data.foreach_set('uv', s.u.reshape(-1).astype('f4'))
    me.normals_split_custom_set(s.n.reshape(-1, 3).tolist())
    return me


def light(s, goal):
    """The same thing with far fewer triangles, its shading taken from the full one."""
    size = {i: np.ptp(s.p[s.piece == i].reshape(-1, 3), axis=0).max() for i in np.unique(s.piece)}
    s = s[np.array([size[i] > .014 for i in s.piece])]
    fine = bpy.data.objects.new('fine', mesh('fine', s))
    key, back = np.unique(np.round(s.p.reshape(-1, 3) * 2e4).astype(int), axis=0, return_inverse=True)
    tri = back.reshape(-1, 3); whole = (tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 2])
    me = bpy.data.meshes.new('light'); me.from_pydata((key / 2e4).tolist(), [], tri[whole].tolist())
    me.uv_layers.new().data.foreach_set('uv', s.u[whole].reshape(-1).astype('f4'))
    o = bpy.data.objects.new('light', me)
    for x in (fine, o):
        bpy.context.scene.collection.objects.link(x)
    d = o.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, goal / len(s.p)); d.use_collapse_triangulate = True
    t = o.modifiers.new('t', 'DATA_TRANSFER'); t.object = fine; t.use_loop_data = True; t.data_types_loops = {'CUSTOM_NORMAL'}; t.loop_mapping = 'POLYINTERP_NEAREST'
    got = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    got.calc_loop_triangles()
    n = len(got.loop_triangles); lp = np.empty(n * 3, int); got.loop_triangles.foreach_get('loops', lp); v = np.empty(n * 3, int); got.loop_triangles.foreach_get('vertices', v)
    co = np.empty(len(got.vertices) * 3); got.vertices.foreach_get('co', co); nor = np.empty(len(got.loops) * 3); got.corner_normals.foreach_get('vector', nor)
    uv = np.empty(len(got.loops) * 2); got.uv_layers[0].data.foreach_get('uv', uv)
    out = Soup(co.reshape(-1, 3)[v].reshape(-1, 3, 3), nor.reshape(-1, 3)[lp].reshape(-1, 3, 3), uv.reshape(-1, 2)[lp].reshape(-1, 3, 2), np.zeros(n, int), np.zeros(n, int))
    # Where the nearest full face looked the other way, the light one keeps its own normal.
    f = face(out); bad = (out.n * f[:, None]).sum(2) < .2; out.n[bad] = np.repeat(f[:, None], 3, 1)[bad]
    for x in (fine, o):
        bpy.data.objects.remove(x)
    return out


def agree(key, d, near=.5):
    """Corners that share `key` and point almost the same way get one direction, so they can be one corner."""
    d = d / (np.linalg.norm(d, axis=1, keepdims=True) + 1e-12)
    ids = np.unique(key, axis=0, return_inverse=True)[1].reshape(-1); total = np.zeros((ids.max() + 1, 3)); np.add.at(total, ids, d)
    mean = total[ids]; mean /= np.linalg.norm(mean, axis=1, keepdims=True) + 1e-12
    return np.where(((mean * d).sum(1) > near)[:, None], mean, d)


def write(path, parts, marks, moves, ride):
    """A small glTF: shorts for places, bytes for directions, one block of memory per part."""
    blob, views, accs, meshes, nodes = b'', [], [], [], []
    reach = max(np.abs(s.p).max() for s in parts.values())
    for name, s in parts.items():
        me = mesh(name, s); me.calc_tangents()
        n = len(s.p) * 3; nor = np.empty(n * 3); tan = np.empty(n * 3); sign = np.empty(n)
        me.loops.foreach_get('normal', nor); me.loops.foreach_get('tangent', tan); me.loops.foreach_get('bitangent_sign', sign)
        v = np.zeros(n, [('p', '<i2', 4), ('n', 'i1', 4), ('t', 'i1', 4), ('u', '<u2', 2)])
        turn = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
        side = np.where(sign < 0, -127, 127); spot = np.concatenate([np.round(s.p.reshape(-1, 3) * 2e4), np.round(s.u.reshape(-1, 2) * 65535)], 1).astype(int)
        nor = agree(spot, nor.reshape(-1, 3), .9); tan = agree(np.concatenate([spot, np.round(nor * 127).astype(int), side[:, None]], 1), tan.reshape(-1, 3))
        v['p'][:, :3] = np.round(turn(s.p.reshape(-1, 3)) / reach * 32767)
        v['n'][:, :3] = np.round(turn(nor) * 127); v['t'][:, :3] = np.round(turn(tan) * 127); v['t'][:, 3] = side
        uv = s.u.reshape(-1, 2); v['u'] = np.round(np.stack([uv[:, 0], 1 - uv[:, 1]], 1).clip(0, 1) * 65535)
        one, back = np.unique(v.view(f'V{v.itemsize}'), return_inverse=True)
        # Corners in the order they are first used, which is kind to the graphics card.
        seat = np.full(len(one), -1); order = []
        for i in back.reshape(-1):
            if seat[i] < 0:
                seat[i] = len(order); order.append(i)
        one = one[order]; idx = seat[back.reshape(-1)].astype('<u2'); assert len(one) < 65536
        at = one.view(v.dtype)['p'][:, :3] / 32767
        views += [dict(buffer=0, byteOffset=len(blob), byteLength=len(one) * 20, byteStride=20, target=34962)]; blob += one.tobytes()
        views += [dict(buffer=0, byteOffset=len(blob), byteLength=len(idx) * 2, target=34963)]; blob += idx.tobytes() + b'\0' * (len(idx) * 2 % 4)
        a = len(accs); b = len(views) - 2
        accs += [dict(bufferView=b, byteOffset=0, componentType=5122, normalized=True, count=len(one), type='VEC3', min=at.min(0).tolist(), max=at.max(0).tolist()),
                 dict(bufferView=b, byteOffset=8, componentType=5120, normalized=True, count=len(one), type='VEC3'),
                 dict(bufferView=b, byteOffset=12, componentType=5120, normalized=True, count=len(one), type='VEC4'),
                 dict(bufferView=b, byteOffset=16, componentType=5123, normalized=True, count=len(one), type='VEC2'),
                 dict(bufferView=b + 1, componentType=5123, count=len(idx), type='SCALAR')]
        nodes += [dict(name=name, mesh=len(meshes), scale=[float(reach)] * 3)]
        meshes += [dict(primitives=[dict(attributes=dict(POSITION=a, NORMAL=a + 1, TANGENT=a + 2, TEXCOORD_0=a + 3), indices=a + 4)])]
    j = dict(asset=dict(version='2.0'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0,
             scenes=[dict(nodes=list(range(len(nodes))), extras=dict(at=marks, moves=moves, ride=ride))], nodes=nodes, meshes=meshes, accessors=accs, bufferViews=views, buffers=[dict(byteLength=len(blob))])
    text = json.dumps(j, separators=(',', ':')).encode(); text += b' ' * (-len(text) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(text) + len(blob)) + struct.pack('<II', len(text), 0x4E4F534A) + text + struct.pack('<II', len(blob), 0x004E4942) + blob)
    print('WROTE', os.path.basename(path), {str(k): len(s.p) for k, s in parts.items()}, sum(len(s.p) for s in parts.values()), 'triangles', os.path.getsize(path) // 1024, 'KB')


def disc(c, r, way):
    """A round glass across the barrel. It looks back at the eye when `way` is 1."""
    a = np.linspace(0, 2 * np.pi, 41); rim = np.stack([np.cos(a), np.zeros(41), np.sin(a)], 1); n = len(a) - 1
    p = np.stack([np.zeros((n, 3)), rim[:-1], rim[1:]], 1)
    if way < 0:
        p = p[:, ::-1]
    return Soup(p * r + np.array(c), np.tile([0., -way, 0.], (n, 3, 1)), p[:, :, [0, 2]] * .5 + .5, np.zeros(n, int), np.full(n, -1))


def make(name):
    g = GUNS[name]; slots = g['slots']; w, h = g['atlas']
    s = glue([read(t, slots) for t in g['take']])
    s = s[~np.isin(s.piece, g['cut'])]
    if 'swing' in g:
        w_ = g['swing']; k = np.isin(s.piece, w_['ids']); a = np.array(w_['about'])
        s.p[k] -= a; s.move(1, Matrix.Rotation(math.radians(w_['deg']), 3, 'Z'), a + np.array(w_['shift']), k)
    # From places on each source's sheet to places on ours. Blender counts them upward.
    box = np.array([[x / w, 1 - (y + b) / h, a / w, b / h] for _, _, x, y, a, b in slots])[s.slot]
    s.u = s.u * box[:, None, 2:] + box[:, None, :2]
    kind = np.full(len(s.p), KEEP)
    for key, c in (('paint', PAINT), ('paint_metal', PAINT_METAL), ('paint_tan', PAINT_TAN), ('brass', BRASS), ('black', BLACK), ('lens', GLASS), ('pane', GLASS)):
        kind[np.isin(s.piece, g.get(key, []))] = c
    part = np.full(len(s.p), 'body', 'U12')
    for p, ids in g['parts'].items():
        part[np.isin(s.piece, ids)] = p
    for p in ('lens', 'pane'):
        part[np.isin(s.piece, g.get(p, []))] = p
    mid = s.p.mean(1); f = face(s)
    for i, lo, hi in g.get('glass', []):
        k = (s.piece == i) & (mid > lo).all(1) & (mid < hi).all(1) & (abs(f[:, 1]) > .9); part[k] = 'glass'; kind[k] = GLASS
    hollow = np.zeros(len(s.p), bool)
    if 'hollow' in g:
        c, r, (y0, y1) = g['hollow']; d = mid - np.array(c); far = np.hypot(d[:, 0], d[:, 2])
        out = np.stack([d[:, 0], np.zeros(len(d)), d[:, 2]], 1) / (far[:, None] + 1e-9)
        # What looks inward goes, and what lies across the view through the eyepiece. The tube's outside stays.
        inward, across = ((f * out).sum(1) < -.25) & (mid[:, 1] > y0), (abs(f[:, 1]) > .6) & (mid[:, 1] > y0 - .015) & (far < np.where(mid[:, 1] > y1 - .06, .0176, .0125))
        hollow = (s.piece >= 1000) & (far < r) & (inward | across) & (mid[:, 1] < y1)
    size, origin = g.get('size', 1), np.array(g['origin'])
    s.p = (s.p - origin) * size
    place = lambda p: (np.array(p) - origin) * size
    parts, slim = {}, {}
    for p in ['body'] + [x for x in dict.fromkeys(part) if x != 'body']:
        k = part == p; one = s[k]
        slim[p] = one
        if p in ('lens', 'pane', 'glass'):
            parts[p] = one; continue
        full = s[k & ~hollow]; parts[p] = full[seen(full)]; print(name, p, len(one.p), '->', len(parts[p].p))
    for p, c, r, way in g.get('discs', []):
        parts[p] = disc(place(c), r * size, way)
    if 'copy' in g:
        one = s[np.isin(s.piece, g['copy']['ids'])]; one.p -= (one.p.reshape(-1, 3).min(0) + one.p.reshape(-1, 3).max(0)) / 2; parts[g['copy']['part']] = one[seen(one)]
    marks = {k: game(place(v)) for k, v in g['marks'].items()}
    moves = {}
    for k, steps in g['moves'].items():
        moves[k] = [dict(part=x[0], of=[x[1], x[2]], **(dict(by=game(np.array(x[3]) * size)) if x[3] else {}), **(dict(axis=game(dict(X=(1, 0, 0), Y=(0, 1, 0), Z=(0, 0, 1))[x[4][0]]), turn=math.radians(x[4][1]), about=game(place(x[4][2]))) if len(x) > 4 else {})) for x in steps]
    write(f'{OUT}/{name}.glb', parts, marks, moves, g.get('ride', {}))
    if name not in SINGLE:
        # In other people's hands only the magazine, the pump and the slide ever move.
        own = [p for p in ('mag', 'pump', 'slide') if p in slim]; rest = glue([v for k, v in slim.items() if k not in own])
        few = {'body': rest, **{p: slim[p] for p in own}}; few = {k: v[seen(v, 24)] for k, v in few.items()}; total = sum(len(v.p) for v in few.values())
        write(f'{OUT}/{name}_far.glb', {k: light(v, 5000 * max(.08, len(v.p) / total)) for k, v in few.items()}, marks, {k: v for k, v in moves.items() if k in ('mag', 'pump', 'slide')}, {})
    np.savez(f'{WORK}/{name}.npz', p=s.p, n=s.n, u=s.u, kind=kind, slot=s.slot, piece=s.piece, part=part, origin=origin, size=size)


if __name__ == '__main__':
    for gun in ARGS[2:] or GUNS:
        make(gun)
