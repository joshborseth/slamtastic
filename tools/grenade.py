"""The grenade, of our own design: a steel can in four rows of blocks, a yellow shoulder, a fuse with its lever, pin and ring.

blender -b --factory-startup -t 6 -P tools/grenade.py -- <work folder> shape      models it and bakes what the painter needs
uv run --with pillow,numpy,scipy,fonttools,brotli python3 tools/grenade.py <work folder> paint
It stands upright about the middle of the fist: +y is up, the lever hangs at -z, the ring at +x. Metres. Blender has z up, so there the lever is at +y.
"""
import json
import math
import os
import struct
import sys

import numpy as np

WORK, WHAT = (sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:])[:2]
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = f'{HERE}/../public/guns'
SIZE = 1024
# The groove near the foot that glows once it is live: client/gfx/things/equipment.ts lays a ring of light in it.
BAND = -.0467
CAN, HEAD, LEVER, PIN = range(4)
# The can from the foot up: height and radius. Where it says so the edge is hard.
CURVE = [(-.0627, .0), (-.0627, .0158), (-.0620, .0176), (-.0600, .0196), (-.0580, .0203), (-.0500, .0203), (-.0490, .0196), (-.0487, .0176), (-.0447, .0176), (-.0444, .0200), (-.0432, .0216)]
ROWS = [(-.0425, -.0305), (-.0287, -.0167), (-.0149, -.0029), (-.0011, .0109)]
for a, b in ROWS:
    CURVE += [(a, .0219), (a + .0010, .02335), (b - .0010, .02335), (b, .0219)] + ([(b + .00025, .0212), (b + .00155, .0212)] if b < .01 else [])
CURVE += [(.0114, .0214), (.0126, .0214), (.0130, .0228), (.0138, .0236), (.0290, .0236), (.0325, .0231), (.0356, .0216), (.0380, .0192), (.0396, .0160), (.0402, .0126), (.0404, .0117), (.0440, .0117), (.0444, .0108), (.0470, .0108)]
AROUND = 40
# How the sheet is shared out: the can on the left, everything else beside it. Left, bottom, right, top.
CAN_AT, REST_AT = (.004, .004, .640, .996), (.650, .004, .996, .996)


def along(curve):
    c = np.array(curve)
    return np.r_[0, np.cumsum(np.hypot(*np.diff(c, axis=0).T))]


def stowed(me, u, islands):
    """Lays the flat pieces of everything but the can into the strip on the right, as large as they fit. All at one scale."""
    x0, y0, x1, y1 = REST_AT
    loops = [np.concatenate([np.arange(me.polygons[f].loop_start, me.polygons[f].loop_start + me.polygons[f].loop_total) for f in i]) for i in islands]
    flat = []
    for k in loops:
        # Turned until it is as narrow as can be, then stood up.
        q = u[k] - u[k].mean(0); a = min(np.arange(0, 180, 3), key=lambda a: np.ptp(q @ [math.cos(math.radians(a)), math.sin(math.radians(a))]))
        c, s_ = math.cos(math.radians(a)), math.sin(math.radians(a)); q = q @ np.array([[c, -s_], [s_, c]]); flat.append(q - q.min(0))
    order = sorted(range(len(flat)), key=lambda i: -np.ptp(flat[i][:, 1])); wide, tall, gap = int((x1 - x0) * SIZE), int((y1 - y0) * SIZE), 5
    size = 8000.
    while True:
        level, spots = np.zeros(wide, int), {}
        for i in order:
            w, h = (np.ptp(flat[i], axis=0) * size + gap).astype(int) + 1
            if w > wide:
                break
            tops = np.lib.stride_tricks.sliding_window_view(level, w).max(1); x = int(tops.argmin()); y = tops[x]
            if y + h > tall:
                break
            level[x:x + w] = y + h; spots[i] = (x, y)
        if len(spots) == len(flat):
            break
        size *= .97
    for i, (x, y) in spots.items():
        u[loops[i]] = (flat[i] * size + [x + gap / 2, y + gap / 2]) / SIZE + [x0, y0]
    return u


def shape():
    import bmesh
    import bpy
    from bpy_extras.mesh_utils import mesh_linked_uv_islands
    from mathutils import Matrix, Vector
    bpy.ops.wm.read_factory_settings(use_empty=True)
    S = bpy.context.scene

    def put(name, bm, kind, bevel=0., angle=35):
        me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
        o = bpy.data.objects.new(name, me); S.collection.objects.link(o)
        if bevel:
            m = o.modifiers.new('b', 'BEVEL'); m.width = bevel; m.segments = 2; m.limit_method = 'ANGLE'; m.angle_limit = math.radians(angle); m.harden_normals = True
        me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); o.data = me
        a = me.attributes.new('kind', 'FLOAT', 'FACE'); a.data.foreach_set('value', np.full(len(me.polygons), float(kind)))
        for p in me.polygons:
            p.use_smooth = True
        return o

    def block(lo, hi, taper=None):
        """A box between two corners. `taper` pulls its top in."""
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        lo, hi = Vector(lo), Vector(hi)
        for v in bm.verts:
            top = v.co.z > 0
            v.co = Vector(((v.co[i] + .5) * (hi[i] - lo[i]) + lo[i]) for i in range(3))
            if top and taper:
                m = (lo + hi) / 2; v.co.x = m.x + (v.co.x - m.x) * taper[0]; v.co.y = m.y + (v.co.y - m.y) * taper[1]
        return bm

    def rod(a, b, r, n=12, r2=None):
        bm = bmesh.new(); a, b = Vector(a), Vector(b)
        bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r2 or r, depth=(b - a).length, matrix=Matrix.Translation((a + b) / 2) @ (b - a).to_track_quat('Z', 'X').to_matrix().to_4x4())
        return bm

    def wire(points, r, n=8, closed=False):
        """A bent wire through the points."""
        bm, P, rows = bmesh.new(), [Vector(p) for p in points], []
        up = None
        for i, p in enumerate(P):
            a, b = (P[i - 1] if i or closed else p), (P[(i + 1) % len(P)] if i < len(P) - 1 or closed else p)
            d = (b - a).normalized(); up = d.orthogonal().normalized() if up is None else (up - d * up.dot(d)).normalized(); side = d.cross(up)
            rows.append([bm.verts.new(p + up * math.cos(t) * r + side * math.sin(t) * r) for t in np.arange(n) / n * 2 * math.pi])
        for i in range(len(rows) - (not closed)):
            j = (i + 1) % len(rows)
            # A closed wire meets itself turned a little: join where it is nearest.
            k = min(range(n), key=lambda k: (rows[i][0].co - rows[j][k].co).length) if closed and j == 0 else 0
            for q in range(n):
                bm.faces.new((rows[i][q], rows[i][(q + 1) % n], rows[j][(q + 1 + k) % n], rows[j][(q + k) % n]))
        if not closed:
            bm.faces.new(rows[0][::-1]); bm.faces.new(rows[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        return bm

    # The can, turned. Its place on the sheet follows from side and height, so rows of blocks can be drawn there.
    bm = bmesh.new(); uv = bm.loops.layers.uv.new('u'); far = along(CURVE); far /= far[-1]
    ring = lambda y, r: [bm.verts.new((r * math.cos(t), r * math.sin(t), y)) for t in np.arange(AROUND) / AROUND * 2 * math.pi]
    rows = [ring(*p) if p[1] else None for p in CURVE]; foot = bm.verts.new((0, 0, CURVE[0][0]))
    x0, y0, x1, y1 = CAN_AT
    spot = lambda i, j: (x0 + (x1 - x0) * i / AROUND, y0 + (y1 - y0) * far[j])
    for i in range(AROUND):
        k = (i + 1) % AROUND
        f = bm.faces.new((foot, rows[1][k], rows[1][i]))
        for l, q in zip(f.loops, (spot(i + .5, 0), spot(i + 1, 1), spot(i, 1))):
            l[uv].uv = q
        for j in range(1, len(CURVE) - 1):
            f = bm.faces.new((rows[j][i], rows[j][k], rows[j + 1][k], rows[j + 1][i]))
            for l, q in zip(f.loops, (spot(i, j), spot(i + 1, j), spot(i + 1, j + 1), spot(i, j + 1))):
                l[uv].uv = q
    can = put('can', bm, CAN)

    more = []
    # The fuse: a hexagonal nut, the housing with its cheeks, a cap with a screw.
    more.append(put('nut', rod((0, 0, .0440), (0, 0, .0486), .0132, 6), HEAD, .0007))
    more.append(put('house', block((-.0078, -.0095, .0480), (.0078, .0108, .0655), (.92, .94)), HEAD, .0013))
    for x in (-1, 1):
        lo, hi = sorted((x * .0066, x * .0096))
        more.append(put('cheek', block((lo, .0040, .0560), (hi, .0160, .0716)), HEAD, .0009))
    more.append(put('cap', rod((0, -.0028, .0650), (0, -.0028, .0683), .0062, 16, .0056), HEAD, .0006))
    more.append(put('slot', block((-.0042, -.0035, .0680), (.0042, -.0021, .0690)), PIN, .0002))
    more.append(put('hinge', rod((-.0106, .0122, .0668), (.0106, .0122, .0668), .0019, 10), PIN, .0004))
    # The lever: sheet steel folded over the top and down the side, wider at the shoulder, its edges turned in, the end bent out.
    path = [(-.0050, .0704), (.0040, .0722), (.0125, .0728), (.0205, .0712), (.0258, .0668), (.0286, .0600), (.0296, .0500), (.0298, .0380), (.0297, .0220), (.0294, .0060), (.0291, -.0100), (.0296, -.0200), (.0318, -.0262), (.0338, -.0292)]
    half = [.0050, .0062, .0066, .0066, .0068, .0070, .0070, .0067, .0061, .0056, .0053, .0053, .0054, .0050]
    bm = bmesh.new(); rows = []
    for i, ((y, z), w) in enumerate(zip(path, half)):
        a, b = path[max(i - 1, 0)], path[min(i + 1, len(path) - 1)]; d = Vector((0, b[0] - a[0], b[1] - a[1])).normalized(); out = Vector((0, -d.z, d.y))
        if i < 3:
            out = Vector((0, 0, 1))
        fold = .0024 if 1 < i < 12 else .0010
        rows.append([bm.verts.new(Vector((x, y, z)) + out * o) for x, o in ((-w, -fold), (-w, -.0002), (-w * .86, .0006), (-w * .45, .0006), (-w * .32, .0011), (w * .32, .0011), (w * .45, .0006), (w * .86, .0006), (w, -.0002), (w, -fold))])
    for a, b in zip(rows, rows[1:]):
        for q in range(9):
            bm.faces.new((a[q], a[q + 1], b[q + 1], b[q]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    m = bm.faces[4 * 9 + 4]
    if m.normal.y < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    me = bpy.data.meshes.new('lever'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('lever', me); S.collection.objects.link(o)
    q = o.modifiers.new('s', 'SOLIDIFY'); q.thickness = .0010; q.offset = -1
    bm = bmesh.new(); bm.from_mesh(bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))); bpy.data.objects.remove(o)
    more.append(put('lever', bm, LEVER))
    # The pin goes through both cheeks. One end is an eye for the ring, the other is bent open.
    more.append(put('pin', wire([(-.0125, .0066, .0590), (-.0060, .0070, .0590), (.0060, .0070, .0590), (.0118, .0070, .0590), (.0136, .0070, .0598), (.0148, .0070, .0590), (.0144, .0070, .0576), (.0128, .0070, .0578)], .00085, 6), PIN))
    more.append(put('end', wire([(-.0118, .0068, .0590), (-.0135, .0084, .0584), (-.0146, .0110, .0570)], .00075, 6), PIN))
    # The ring hangs from the eye and leans on the shoulder.
    top, down, side = Vector((.0139, .0070, .0596)), Vector((.0125, -.004, -.0205)).normalized(), Vector((.12, 1, .02))
    side = (side - down * side.dot(down)).normalized(); r = .0118
    more.append(put('ring', wire([top + down * (r - math.cos(t) * r) + side * math.sin(t) * r for t in np.arange(24) / 24 * 2 * math.pi], .00095, 7, True), PIN))
    for o in more:
        o.data.uv_layers.new(name='u') if not o.data.uv_layers else None
    bpy.ops.object.select_all(action='DESELECT')
    for o in more:
        o.select_set(True)
    bpy.context.view_layer.objects.active = more[0]; bpy.ops.object.join(); rest = more[0]
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=.012, scale_to_bounds=False); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
    me = rest.data; l = me.uv_layers[0].data; u = np.empty(len(l) * 2); l.foreach_get('uv', u); u = stowed(me, u.reshape(-1, 2), mesh_linked_uv_islands(me))
    l.foreach_set('uv', u.ravel())
    bpy.ops.object.select_all(action='DESELECT'); can.select_set(True); rest.select_set(True); bpy.context.view_layer.objects.active = can; bpy.ops.object.join()
    m = can.modifiers.new('t', 'TRIANGULATE'); m.keep_custom_normals = True; bpy.ops.object.modifier_apply(modifier='t')
    can.data.set_sharp_from_angle(angle=math.radians(42)); me = can.data; me.calc_tangents()
    print('GRENADE', len(me.polygons), 'triangles')
    n = len(me.loops); get = lambda src, key, w: (lambda a: (src.foreach_get(key, a), a.reshape(-1, w))[1])(np.empty(n * w))
    at = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', at); v = np.empty(n, int); me.loops.foreach_get('vertex_index', v)
    np.savez(f'{WORK}/grenade.npz', p=at.reshape(-1, 3)[v], n=get(me.loops, 'normal', 3), t=get(me.loops, 'tangent', 3), s=get(me.loops, 'bitangent_sign', 1)[:, 0], u=get(me.uv_layers[0].data, 'uv', 2))
    # What the painter wants to know about every dot of the sheet.
    S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; mat = bpy.data.materials.new('m'); mat.use_nodes = True; me.materials.clear(); me.materials.append(mat)
    N, L = mat.node_tree.nodes, mat.node_tree.links; N.clear(); out = N.new('ShaderNodeOutputMaterial'); lamp = N.new('ShaderNodeEmission'); L.new(lamp.outputs[0], out.inputs[0]); pic = N.new('ShaderNodeTexImage'); N.active = pic
    geo, bev, kind, ao = N.new('ShaderNodeNewGeometry'), N.new('ShaderNodeBevel'), N.new('ShaderNodeAttribute'), N.new('ShaderNodeAmbientOcclusion'); bev.inputs[0].default_value = .0009; bev.samples = 8; kind.attribute_name = 'kind'; ao.inputs['Distance'].default_value = .012; ao.samples = 24
    for name, from_, sam in (('place', geo.outputs['Position'], 1), ('facing', geo.outputs['Normal'], 1), ('round', bev.outputs[0], 24), ('kind', kind.outputs['Fac'], 1), ('shade', ao.outputs['AO'], 24)):
        im = bpy.data.images.new(name, SIZE, SIZE, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; pic.image = im; S.cycles.samples = sam
        if lamp.inputs[0].links:
            L.remove(lamp.inputs[0].links[0])
        L.new(from_, lamp.inputs[0]); bpy.ops.object.bake(type='EMIT', margin=6, margin_type='EXTEND'); a = np.empty(SIZE * SIZE * 4, np.float32); im.pixels.foreach_get(a); np.save(f'{WORK}/{name}.npy', a.reshape(SIZE, SIZE, 4)[::-1, :, :3])


def model():
    """The mesh as the game reads guns: shorts for places, bytes for directions."""
    d = np.load(f'{WORK}/grenade.npz'); turn = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1); p, n = turn(d['p']), len(d['p']); reach = float(np.abs(p).max())
    v = np.zeros(n, [('p', '<i2', 4), ('n', 'i1', 4), ('t', 'i1', 4), ('u', '<u2', 2)])
    v['p'][:, :3], v['n'][:, :3], v['t'][:, :3], v['t'][:, 3] = np.round(p / reach * 32767), np.round(turn(d['n']) * 127), np.round(turn(d['t']) * 127), np.where(d['s'] < 0, -127, 127)
    v['u'] = np.round(np.stack([d['u'][:, 0], 1 - d['u'][:, 1]], 1).clip(0, 1) * 65535)
    # Tangents of corners that are otherwise the same are nearly the same: one will do.
    key = np.concatenate([v['p'], v['n'], v['t'][:, 3:], v['u']], 1).astype(int); _, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True); order = np.argsort(first); seat = np.empty(len(first), int); seat[order] = np.arange(len(first))
    one, idx = v[first[order]], seat[back.ravel()].astype('<u2'); blob = one.tobytes() + idx.tobytes(); blob += b'\0' * (-len(blob) % 4); at, m = one['p'][:, :3] / 32767, len(one)
    acc = lambda view, off, kind, count, type_, **o: dict(bufferView=view, byteOffset=off, componentType=kind, count=count, type=type_, **o)
    j = dict(asset=dict(version='2.0'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=[0], extras=dict(at=dict(band=[0, BAND, 0]), moves={}, ride={}))], nodes=[dict(name='body', mesh=0, scale=[reach] * 3)],
             meshes=[dict(primitives=[dict(attributes=dict(POSITION=0, NORMAL=1, TANGENT=2, TEXCOORD_0=3), indices=4)])],
             accessors=[acc(0, 0, 5122, m, 'VEC3', normalized=True, min=at.min(0).tolist(), max=at.max(0).tolist()), acc(0, 8, 5120, m, 'VEC3', normalized=True), acc(0, 12, 5120, m, 'VEC4', normalized=True), acc(0, 16, 5123, m, 'VEC2', normalized=True), acc(1, 0, 5123, len(idx), 'SCALAR')],
             bufferViews=[dict(buffer=0, byteOffset=0, byteLength=m * 20, byteStride=20, target=34962), dict(buffer=0, byteOffset=m * 20, byteLength=len(idx) * 2, target=34963)], buffers=[dict(byteLength=len(blob))])
    text = json.dumps(j, separators=(',', ':')).encode(); text += b' ' * (-len(text) % 4)
    with open(f'{OUT}/grenade.glb', 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(text) + len(blob)) + struct.pack('<II', len(text), 0x4E4F534A) + text + struct.pack('<II', len(blob), 0x004E4942) + blob)
    print('grenade.glb', n // 3, 'triangles', m, 'corners', 'from', (at.min(0) * reach).round(4), 'to', (at.max(0) * reach).round(4))


def paint():
    import io

    from fontTools.ttLib import TTFont
    from PIL import Image, ImageDraw, ImageFont
    from scipy.ndimage import gaussian_filter as G, map_coordinates, zoom
    model()
    at, facing, round_, kind, shade = (np.load(f'{WORK}/{k}.npy') for k in ('place', 'facing', 'round', 'kind', 'shade')); kind = np.round(kind[..., 0]).astype(int); shade = shade[..., 0].clip(0, 1)
    step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
    srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 1e-9, 1) ** (1 / 2.4) - .055)

    def lumps(size, seed, stretch=(1, 1, 1)):
        """Soft lumps through space, 0 to 1, about half of them over a half."""
        rng, out, all_ = np.random.default_rng(seed), 0, 0
        for o in range(3):
            c = rng.random((32, 32, 32)).astype(np.float32); s = size / 2 ** o
            out = out + map_coordinates(c, [(at[..., i] / stretch[i] / s + 11.3 * i + seed) % 31 for i in range(3)], order=1, mode='grid-wrap') / 2 ** o; all_ += 1 / 2 ** o
        return np.clip((out / all_ - .5) * 1.7 + .5, 0, 1)
    side, y = np.arctan2(at[..., 1], at[..., 0]), at[..., 2]; can = kind == CAN
    # Dents and grooves in metres: blocks round the can, ten to a row, each second row half a block further on.
    h = np.zeros(can.shape); edge = np.zeros(can.shape)
    for k, (a, b) in enumerate(ROWS):
        on = can & (y > a - .0004) & (y < b + .0004); w = (side / (2 * np.pi) * 10 + .5 * (k % 2)) % 1; d = np.minimum(w, 1 - w) * 2 * np.pi * .0234 / 10
        cut = 1 - step(.0007, .0017, d); h -= np.where(on, cut * .0013, 0); edge = np.maximum(edge, np.where(on, np.exp(-((d - .0020) / .0004) ** 2), 0)); shade = np.where(on, shade * (1 - .8 * (1 - step(.0006, .0021, d))), shade)
        # Their upper and lower corners are the first to go bare.
        edge = np.where(on, np.maximum(edge, np.exp(-((np.minimum(y - a, b - y) - .0010) / .00035) ** 2) * step(.0012, .0020, d)), edge)
    for y0 in (.0142, .0278):
        h -= np.where(can, np.exp(-((y - y0) / .00035) ** 2) * .0003, 0)
    thread = can & (y > .0405) & (y < .0440); h += np.where(thread, np.sin(y / .0011 * 2 * np.pi + side) * .00022, 0)
    foot = can & (y < -.0500) & (y > -.0580); h += np.where(foot, np.tanh(np.cos(side * 44) * 2) * .00018, 0)
    grain, blot, big, fine = lumps(.004, 1), lumps(.009, 2), lumps(.03, 3), lumps(.0011, 4); scratch = lumps(.0016, 5, (1, 1, 9)) * lumps(.012, 6)
    h += (fine - .5) * .00007 + (blot - .5) * .00010
    # Outward edges, and what lies high.
    sharp = np.clip(1 - (round_ * facing).sum(-1) / np.maximum(np.linalg.norm(round_, axis=-1), 1e-6), 0, 1); out = np.clip(sharp * 9, 0, 1) * step(.45, .75, shade); edge = np.maximum(edge * .8, out)
    wear = edge * step(.34, .62, grain * .55 + big * .45) + step(.60, .74, scratch) * .55 + step(.70, .78, blot) * step(.55, .7, big) * .7

    # Letters, printed on the shoulder, and small ones on the lever.
    f = TTFont(f'{HERE}/../public/font/cond-600.woff2'); f.flavor = None; b = io.BytesIO(); f.save(b); b.seek(0); font = ImageFont.truetype(b, 96)

    def print_(text, u, v, tall, where):
        x0, y0, x1, y1 = font.getbbox(text); im = Image.new('L', (x1 - x0 + 16, y1 - y0 + 16)); ImageDraw.Draw(im).text((8 - x0, 8 - y0), text, 255, font=font); im = G(np.asarray(im, np.float32) / 255, 1.2); k = (y1 - y0) / tall
        return np.where(where, map_coordinates(im, [im.shape[0] / 2 - v * k, im.shape[1] / 2 + u * k], order=1, cval=0), 0)
    ink = np.zeros(can.shape)
    for c in (np.pi / 2 + 1.35, np.pi / 2 - 1.35, -np.pi / 2):
        # Read from outside with the lever up behind: letters run with the side.
        u = ((side - c + np.pi) % (2 * np.pi) - np.pi) * .0236
        ink = np.maximum(ink, print_('FRAG', u, y - .0234, .0062, can)); ink = np.maximum(ink, print_('FG-6  1180', u, y - .0166, .0026, can))
    # Colours in linear light. The can is painted a dark green grey, the shoulder yellow, the fuse is blackened, the pin bare.
    tone = (.82 + .36 * blot) * (.9 + .2 * fine); base = np.zeros((*can.shape, 3)); rough, metal = np.full(can.shape, .5), np.zeros(can.shape)

    def dye(on, colour, r, m):
        base[on], rough[on], metal[on] = np.array(colour), r, m
    dye(can, (.040, .047, .038), .52, .1); dye(kind == HEAD, (.030, .031, .034), .42, .55); dye(kind == LEVER, (.040, .047, .038), .48, .15); dye(kind == PIN, (.42, .41, .39), .3, 1)
    yellow = can & (y > .0128) & (y < .0400); dye(yellow, (.72, .36, .018), .46, 0); dye(can & (y > .0400), (.030, .031, .034), .4, .6); dye(can & (y < -.0432), (.030, .031, .034), .42, .55)
    tip = (kind == LEVER) & (y < -.0125); dye(tip, (.72, .36, .018), .46, 0); red = can & (y > -.0490) & (y < -.0444); dye(red, (.010, .010, .011), .3, 0)
    ink *= .35 + .65 * step(.22, .45, grain); base = base * tone[..., None] * (1 - ink[..., None]) + np.array([.020, .020, .021]) * ink[..., None]
    wear = np.where((kind == PIN) | red, 0, np.clip(wear, 0, 1)) * (1 - .6 * ink)
    # Paint wears to a dark primer first, then to steel.
    prime = np.clip(G(wear, 1.6) * 2.2, 0, 1) * (kind != PIN); base = base * (1 - .55 * prime[..., None]); bare = step(.35, .75, wear)[..., None]
    base = base * (1 - bare) + np.array([.40, .39, .37]) * (.75 + .5 * fine[..., None]) * bare; rough = rough * (1 - bare[..., 0]) + .33 * bare[..., 0]; metal = np.maximum(metal, bare[..., 0])
    # Dirt lies in the grooves, and there is dust low down.
    dirt = np.clip((1 - shade) * 1.3, 0, 1) * (.4 + .6 * grain); base = base * (1 - .55 * dirt[..., None]) + np.array([.055, .042, .028]) * .35 * dirt[..., None]; rough = np.clip(rough + .3 * dirt + (blot - .5) * .22 - .06 * scratch, .16, .95); metal *= 1 - .7 * dirt
    h -= G(wear, .8) * .00005
    # From a relief to slopes. A dot of the can is so wide and so high; the rest was laid out evenly.
    x0, y0, x1, y1 = CAN_AT; wide = 2 * np.pi * np.maximum(np.hypot(at[..., 0], at[..., 1]), .004) / ((x1 - x0) * SIZE); high = along(CURVE)[-1] / ((y1 - y0) * SIZE)
    d = np.load(f'{WORK}/grenade.npz'); T, U = d['p'].reshape(-1, 3, 3), d['u'].reshape(-1, 3, 2); own = U.mean(1)[:, 0] > .645; big_ = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1)[own].sum(); e, g = U[own, 1] - U[own, 0], U[own, 2] - U[own, 0]; dot = math.sqrt(big_ / np.abs(e[:, 0] * g[:, 1] - e[:, 1] * g[:, 0]).sum()) / SIZE
    print('dots:', round(high * 1000, 3), 'mm on the can,', round(dot * 1000, 3), 'mm on the rest'); wide, high = np.where(can, wide, dot), np.where(can, high, dot)
    gy, gx = np.gradient(h, axis=0) / high, np.gradient(h, axis=1) / wide; n = np.stack([-gx, gy, np.ones_like(gx)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)

    def save(name, a, size, quality, alpha=100):
        a = np.stack([zoom(a[..., c], size / SIZE, order=1, grid_mode=True, mode='nearest') if size > SIZE // 2 else np.asarray(Image.fromarray(a[..., c].astype(np.float32)).resize((size, size), Image.BOX)) for c in range(a.shape[-1])], -1)
        Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype('u1')).save(f'{OUT}/grenade_{name}.webp', quality=quality, method=6, alpha_quality=alpha, exact=True); print(name, size, os.path.getsize(f'{OUT}/grenade_{name}.webp') // 1024, 'KB')
    # The alpha says where the player's paint would go: nowhere.
    save('base', np.dstack([srgb(base), np.zeros(can.shape)]), 768, 88, 60); save('nor', n * .5 + .5, 768, 90); save('arm', np.dstack([shade, rough, metal, wear * 0]), 512, 84, 60)


shape() if WHAT == 'shape' else paint()
