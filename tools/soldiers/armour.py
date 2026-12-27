"""Step 1b. Thins the free kit of carriers, pouches and helmets out to what a game can draw, and bakes what got lost - webbing, stitches, folds, buckles - into pictures.

blender -b --factory-startup -t 8 -P tools/soldiers/armour.py -- <assets folder> <scratch folder> <kit.glb> [worn | night | high]
"""
import math
import os
import subprocess
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from worn import HELMETS, PIECES, ROUND, SIZE, STUFF, measure, settle

OUT, KIT, *MORE = sys.argv[sys.argv.index('--') + 2:]
sc = bpy.context.scene


def only(*objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]


def lone(o, at):
    """The object by itself, in metres about the middle of its piece, its corners welded."""
    n = bpy.data.objects.new(o.name, o.data.copy())
    n.data.transform(Matrix.Scale(SIZE, 4) @ Matrix.Translation(-Vector(at)) @ o.matrix_world)
    sc.collection.objects.link(n)
    n.data.materials.clear()
    only(n)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.remove_doubles(threshold=2e-5)
    bpy.ops.object.mode_set(mode='OBJECT')
    return n


def flat(o, others, near, whole):
    """Leaves out what lies flat on something else - rows of webbing, zips, buckles. That goes into the pictures only. `whole`: either all of a buckle or nothing."""
    v = [Vector(x.co) for b in others for x in b.data.vertices]
    at, tris = 0, []
    for b in others:
        tris += [[at + i for i in p.vertices] for p in b.data.polygons]
        at += len(b.data.vertices)
    tree = BVHTree.FromPolygons(v, tris)
    close = [tree.find_nearest(x.co, near)[0] is not None for x in o.data.vertices]
    if whole:
        of = list(range(len(close)))

        def root(i):
            while of[i] != i:
                of[i] = of[of[i]]
                i = of[i]
            return i
        for e in o.data.edges:
            of[root(e.vertices[0])] = root(e.vertices[1])
        of = np.array([root(i) for i in range(len(close))])
        share = np.bincount(of, close, len(of)) / np.maximum(np.bincount(of, minlength=len(of)), 1)
        close = share[of] > .45
    drop(o, [p.index for p in o.data.polygons if all(close[i] for i in p.vertices)])


def drop(o, gone):
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.faces[i] for i in gone], context='FACES')
    bm.to_mesh(o.data)
    bm.free()


def thinned(name, stuff, high, others, most):
    low = bpy.data.objects.new('low', high.data.copy())
    sc.collection.objects.link(low)
    if name not in HELMETS and stuff in ('web', 'dark') and others:
        flat(low, others, .012 if stuff == 'dark' else .008, stuff == 'dark')
    if not low.data.polygons:
        return low
    low.data.calc_loop_triangles()
    many = len(low.data.loop_triangles)
    m = low.modifiers.new('t', 'TRIANGULATE')
    m = low.modifiers.new('d', 'DECIMATE')
    m.ratio = min(1, most / many)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(low.evaluated_get(dg))
    low.modifiers.clear()
    low.data = me
    for p in me.polygons:
        p.use_smooth = True
    only(low)
    me.set_sharp_from_angle(angle=math.radians(50))
    return low


def shown(name, lows):
    """Leaves out what nobody ever sees: the inside of a carrier, the side of a pouch that lies against the vest."""
    tris, at, co = [], 0, []
    for o in lows:
        v = np.array([v.co for v in o.data.vertices])
        co.append(v)
        tris += [[at + i for i in p.vertices] for p in o.data.polygons]
        at += len(v)
    all_ = np.concatenate(co)
    if name in ROUND:
        all_ = settle(name, all_)
        co = np.split(all_, np.cumsum([len(v) for v in co])[:-1])
        d = np.load(f'{OUT}/shirt.npz')
        tris += (d['tri'] + at).tolist()
        all_ = np.concatenate([all_, d['co']])
    tree = BVHTree.FromPolygons([Vector(v) for v in all_], tris)
    rng = np.random.default_rng(3)
    rays = rng.normal(size=(64, 3))
    rays /= np.linalg.norm(rays, axis=1, keepdims=True)
    for o, c in zip(lows, co):
        gone = []
        for p in o.data.polygons:
            T = c[list(p.vertices)]
            n = np.cross(T[1] - T[0], T[2] - T[0])
            n /= np.linalg.norm(n) + 1e-12
            free = 0
            if name not in ROUND and name not in HELMETS and name not in ('knee', 'side') and n[1] > .75 and T[:, 1].min() > -.022:
                gone.append(p.index)
                continue
            spots = [Vector(np.average(T, 0, w) + n * .0015) for w in ((1, 1, 1), (4, 1, 1), (1, 4, 1), (1, 1, 4))]
            for r in rays:
                r = Vector(r if r @ n > 0 else -r)
                free += sum(tree.ray_cast(s, r, .6)[0] is None for s in spots)
                if free > 2:
                    break
            if free < 3:
                gone.append(p.index)
        drop(o, gone)


def work(sheet, pieces, size):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    global sc
    sc = bpy.context.scene
    d = np.load(f'{OUT}/shirt.npz')
    measure(d['co'], d['tri'])
    bpy.ops.import_scene.gltf(filepath=KIT)
    kit = {o.name: o for o in sc.objects if o.type == 'MESH'}
    pairs, dense = [], []
    for name, (at, objs) in pieces.items():
        highs = [lone(kit[f'Object_{i}'], at) for i, _, _ in objs]
        # Webbing lies on cloth, plastic on either.
        soft = [h for h, (_, stuff, _) in zip(highs, objs) if stuff == 'cloth']
        lows = [thinned(name, stuff, h, soft + ([x for x, (_, w, _) in zip(highs, objs) if w == 'web'] if stuff == 'dark' else []), most) for h, (_, stuff, most) in zip(highs, objs)]
        shown(name, [l for l in lows if len(l.data.polygons)])
        dense += [(name, stuff, h) for h, (_, stuff, _) in zip(highs, objs)]
        pairs += [(name, stuff, h, l) for h, l, (_, stuff, _) in zip(highs, lows, objs)]
        print(name, [len(l.data.polygons) for l in lows], flush=True)
    for o in kit.values():
        bpy.data.objects.remove(o)
    pairs = [p for p in pairs if len(p[3].data.polygons)]
    lows = [p[3] for p in pairs]
    for l in lows:
        if not l.data.uv_layers:
            l.data.uv_layers.new(name='uv')
        while len(l.data.uv_layers) > 1:
            l.data.uv_layers.remove(l.data.uv_layers[-1])
        l.data.uv_layers[0].name = 'uv'
    only(*lows)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=.002, area_weight=.3)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(rotate=True, margin=.0022, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')
    out = {k: [] for k in ('co', 'nor', 'uv', 'piece', 'stuff')}
    names = list(pieces)
    for name, stuff, _, l in pairs:
        me = l.data
        me.calc_loop_triangles()
        t, v = len(me.loop_triangles), np.array([v.co for v in me.vertices])
        tl, tv = np.empty(t * 3, int), np.empty(t * 3, int)
        me.loop_triangles.foreach_get('loops', tl)
        me.loop_triangles.foreach_get('vertices', tv)
        uv, nor = np.empty(len(me.loops) * 2), np.empty(len(me.loops) * 3)
        me.uv_layers[0].data.foreach_get('uv', uv)
        me.corner_normals.foreach_get('vector', nor)
        out['co'].append(v[tv].reshape(-1, 3, 3))
        out['nor'].append(nor.reshape(-1, 3)[tl].reshape(-1, 3, 3))
        out['uv'].append(uv.reshape(-1, 2)[tl].reshape(-1, 3, 2))
        out['piece'].append(np.full(t, names.index(name)))
        out['stuff'].append(np.full(t, STUFF.index(stuff)))
    out = {k: np.concatenate(v) for k, v in out.items()}
    np.savez_compressed(f'{OUT}/armour_{sheet}.npz', names=names, **out)
    print(sheet, 'triangles', {n: int((out['piece'] == i).sum()) for i, n in enumerate(names)}, 'used', flush=True)
    for name, _, h, l in pairs:
        l['of'], l['high'] = name, h.name
    for name, stuff, h in dense:
        h['of'], h['stuff'] = name, STUFF.index(stuff)
    bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/armour_{sheet}.blend')
    # Baking takes longest: six at once, each some of the pieces.
    jobs = [(what, k) for what in ('NORMAL', 'AO', 'EMIT') for k in range(2 if len(names) > 1 else 1)]
    ran = [subprocess.Popen([bpy.app.binary_path, '-b', '-t', '3', f'{OUT}/armour_{sheet}.blend', '-P', __file__, '--', *sys.argv[sys.argv.index('--') + 1:][:3], 'bake', sheet, str(size), what, str(k)], stdout=subprocess.DEVNULL) for what, k in jobs]
    assert not any([r.wait() for r in ran]), 'a bake failed'
    for what in ('NORMAL', 'AO', 'EMIT'):
        # Whatever one of them left empty is nought.
        files = [f'{OUT}/armour_{sheet}_{what}_{k}.npy' for w, k in jobs if w == what]
        np.save(f'{OUT}/armour_{sheet}_{what.lower()}.npy', sum(np.load(f) for f in files))
        for f in files:
            os.remove(f)
    os.remove(f'{OUT}/armour_{sheet}.blend')
    print('baked', sheet, flush=True)


def bake(sheet, size, what, half):
    size, half = int(size), int(half)
    sc.render.engine = 'CYCLES'
    sc.world = bpy.data.worlds.new('w')
    sc.world.light_settings.distance = .05
    sc.render.bake.use_selected_to_active, sc.render.bake.use_clear, sc.render.bake.margin = True, False, 0
    m = bpy.data.materials.new('m')
    m.use_nodes = True
    node = m.node_tree.nodes.new('ShaderNodeTexImage')
    m.node_tree.nodes.active = node
    im = bpy.data.images.new(what, size, size, float_buffer=True, alpha=True)
    im.generated_color = (0, 0, 0, 0)
    im.colorspace_settings.name = 'Non-Color'
    node.image = im
    sc.cycles.samples = dict(NORMAL=4, AO=24, EMIT=1)[what]
    lows = [o for o in sc.objects if 'high' in o]
    for o in sc.objects:
        o.hide_render = True
    names = sorted({o['of'] for o in lows})
    for name in names[half::2] if len(names) > 1 else names:
        mine = [o for o in lows if o['of'] == name and len(o.data.polygons)]
        highs = [o for o in sc.objects if o.get('of') == name and 'high' not in o]
        for h in highs:
            h.hide_render = False
            # What it is made of, as a colour.
            k = bpy.data.materials.new('k')
            k.use_nodes = True
            t = k.node_tree
            t.nodes.clear()
            e, end = t.nodes.new('ShaderNodeEmission'), t.nodes.new('ShaderNodeOutputMaterial')
            t.links.new(e.outputs[0], end.inputs[0])
            e.inputs[0].default_value = (*[(h['stuff'] + 1) / 10] * 3, 1)
            h.data.materials.clear()
            h.data.materials.append(k)
        for l in mine:
            l.data.materials.clear()
            l.data.materials.append(m)
            l.hide_render = False
            # Cloth also shows what lies on it.
            stuff = bpy.data.objects[l['high']]['stuff']
            on = [h for h in highs if STUFF[h['stuff']] in ('web', 'dark')] if name not in HELMETS and STUFF[stuff] in ('cloth', 'web') else []
            only(l, bpy.data.objects[l['high']], *on)
            deep = .013 if on else .005
            bpy.ops.object.bake(type=what, cage_extrusion=deep, max_ray_distance=deep + .012)
            l.hide_render = True
        for h in highs:
            h.hide_render = True
    a = np.empty(size * size * 4, np.float32)
    im.pixels.foreach_get(a)
    np.save(f'{OUT}/armour_{sheet}_{what}_{half}.npy', a.reshape(size, size, 4)[::-1].astype(np.float16))


ALL = dict(worn=(PIECES, 2048), night=({'night': HELMETS['night']}, 1024), high=({'high': HELMETS['high']}, 1024))
if MORE[:1] == ['bake']:
    bake(*MORE[1:])
else:
    for sheet in MORE or ALL:
        work(sheet, *ALL[sheet])
