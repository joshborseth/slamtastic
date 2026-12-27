"""Turns downloaded models into what the game loads: public/props/<name>.glb, and a table of sizes in shared/props/<table>.json.

blender -b --factory-startup -t 6 -P tools/props.py -- <table> [name ...]     makes the props of tools/props/<table>.json (or only those named)
blender -b --factory-startup -P tools/props.py -- list ph:<id> | obj:<uid>    says what a model is made of
blender -b --factory-startup -P tools/props.py -- sweep                       deletes pictures no prop uses any more

What an entry in a table can say (all but `from` optional):
  from    "ph:<id>" is a Poly Haven model, fetched when missing. "obj:<start of uid>" is a file from the Objaverse folder.
          "file:<path>" is a GLB of our own, below tools/props or the asset folder. Its materials called "@<surface>" draw with that surface of the maps, multiplied by
          the vertex colours. A second set of UVs is kept for the light map. "kit:<name>" is one made by the scripts in tools/kit/.
  parts, skip, mats   patterns for the objects to take, to leave out, and the materials to keep
  each    a pattern with one group: every object that matches becomes a prop of its own, called <name><group>
  tris    most triangles close by; far: most triangles far away (0: only one level, and `gone` metres says where it vanishes)
  size    of the textures; res: which download, "1k" or "2k"
  alpha   keeps holes (leaves, nets); `thin` 0..1 keeps that share of the leaves and grows the rest
  bake    paints the pictures anew for the simple shape: for scanned rocks, whose pictures tear otherwise
  tint    takes the colour out, so a map can paint it
  scale, turn (degrees about up), origin: "floor" (default), "root" (the foot of the trunk, for trees), "keep" or "middle"
  light   texels a metre for its own patch of the light map, for props a map marks as baked
  wind    "tree", "plant" or "hang"
  grain   a surface of the game whose grain shows on it close by, for big things with one small picture: "cliff"
  double  shows back faces: true, or a pattern for the materials that do
"""
import json
import math
import os
import re
import sys
import urllib.request

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'props'))
from shrink import shrink  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
STORE = os.environ.get('SLAM_ASSETS', os.path.expanduser('~/.cache/slamtastic-assets'))
OUT = os.path.join(ROOT, 'public', 'props')


def fetch(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'asset-fetch/1.0'}), timeout=180).read()


def source(ref, res='1k'):
    kind, name = ref.split(':', 1)
    if kind == 'file':
        return next((f for f in (f'{HERE}/props/{name}', f'{STORE}/{name}') if os.path.exists(f)), name)
    if kind == 'kit':
        return f'{STORE}/kit/{name}.glb'
    if kind == 'obj':
        found = [f for f in os.listdir(f'{STORE}/objaverse/glb') if f.startswith(name)]
        if not found:
            raise SystemExit(f'{ref} is not downloaded: run get.py in the objaverse folder')
        return f'{STORE}/objaverse/glb/{found[0]}'
    folder = f'{STORE}/models/{name}' + ('' if res == '1k' else f'_{res}')
    path = f'{folder}/{name}.gltf'
    if not os.path.exists(path):
        g = json.loads(fetch(f'https://api.polyhaven.com/files/{name}'))['gltf'][res]['gltf']
        for rel, f in g['include'].items():
            os.makedirs(os.path.dirname(f'{folder}/{rel}'), exist_ok=True)
            with open(f'{folder}/{rel}', 'wb') as out:
                out.write(fetch(f['url']))
        with open(path, 'wb') as out:
            out.write(fetch(g['url']))
    return path


def load(ref, res='1k'):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=source(ref, res), merge_vertices=True)
    for o in [o for o in bpy.context.scene.objects if o.type == 'ARMATURE' or o.name.startswith('Icosphere')]:
        if o.type != 'ARMATURE':
            bpy.data.objects.remove(o)
    return [o for o in bpy.context.scene.objects if o.type == 'MESH']


def tris(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)


def only(o):
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o


def solid(objects, keep):
    """One plain mesh out of many, placed where they stand. `keep` holds on to vertex colours and a second set of UVs."""
    dg = bpy.context.evaluated_depsgraph_get()
    made = []
    for o in objects:
        m = bpy.data.meshes.new_from_object(o.evaluated_get(dg), depsgraph=dg)
        m.transform(o.matrix_world)
        if o.matrix_world.determinant() < 0:
            m.flip_normals()
        while len(m.uv_layers) > (2 if keep else 1):
            m.uv_layers.remove(m.uv_layers[-1])
        for uv, n in zip(m.uv_layers, ('UVMap', 'Light')):
            uv.name = n
        while len(m.color_attributes) > (1 if keep else 0):
            m.color_attributes.remove(m.color_attributes[-1])
        if m.color_attributes:
            m.color_attributes[0].name = 'Color'
        n = bpy.data.objects.new('part', m)
        bpy.context.scene.collection.objects.link(n)
        made.append(n)
    bpy.ops.object.select_all(action='DESELECT')
    for n in made:
        n.select_set(True)
    bpy.context.view_layer.objects.active = made[0]
    if len(made) > 1:
        bpy.ops.object.join()
    return bpy.context.view_layer.objects.active


def leafy(o):
    """Which materials have holes."""
    out = set()
    for i, m in enumerate(o.data.materials):
        for n in m.node_tree.nodes if m and m.node_tree else []:
            if n.type == 'BSDF_PRINCIPLED' and (n.inputs['Alpha'].links or n.inputs['Alpha'].default_value < 0.99):
                out.add(i)
    return out


def thin(o, share, holes):
    """Fewer leaves, each a little bigger, so the crown stays as full."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.faces.ensure_lookup_table()
    seen, rnd = set(), np.random.default_rng(7)
    drop, grow = [], 1 / math.sqrt(share)
    for f in bm.faces:
        if f.index in seen or f.material_index not in holes:
            continue
        todo, isle = [f], []
        seen.add(f.index)
        while todo:
            g = todo.pop()
            isle.append(g)
            for e in g.edges:
                for h in e.link_faces:
                    if h.index not in seen and h.material_index in holes:
                        seen.add(h.index)
                        todo.append(h)
        if rnd.random() > share:
            drop += isle
        else:
            vs = {v for g in isle for v in g.verts}
            mid = sum((v.co for v in vs), Vector()) / len(vs)
            for v in vs:
                v.co = mid + (v.co - mid) * min(grow, 1.9)
    bmesh.ops.delete(bm, geom=drop, context='FACES')
    bm.to_mesh(o.data)
    bm.free()


def reduce(o, most):
    n = tris(o)
    if n > most:
        only(o)
        # Files split their corners where pictures meet. Shapes in crumbs cannot be made simpler.
        w = o.modifiers.new('w', 'WELD')
        w.merge_threshold = 0.0002
        bpy.ops.object.modifier_apply(modifier='w')
        n = tris(o)
        m = o.modifiers.new('d', 'DECIMATE')
        m.ratio = most / n
        bpy.ops.object.modifier_apply(modifier='d')


def skin(o):
    """The surface of a shape, square metres."""
    return sum(p.area for p in o.data.polygons)


def marks(me, most=400):
    """Points all over a shape, more where it is larger, always the same ones."""
    me.calc_loop_triangles()
    c = np.array([v.co for v in me.vertices])
    t = c[np.array([t.vertices for t in me.loop_triangles])]
    a = np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1)
    r = np.random.default_rng(1)
    k, u = r.choice(len(t), min(most, len(t) * 4), p=a / a.sum()), np.sort(r.random((min(most, len(t) * 4), 2)), axis=1)
    return np.concatenate([c[:: max(1, len(c) // most)], t[k, 0] * u[:, :1] + t[k, 1] * (u[:, 1:] - u[:, :1]) + t[k, 2] * (1 - u[:, 1:])])


def strays(was, me):
    """How far some points lie from a shape, but for the few that lie furthest."""
    tree = BVHTree.FromPolygons([v.co for v in me.vertices], [p.vertices for p in me.polygons])
    return np.percentile([tree.find_nearest(Vector(p))[3] or 0 for p in was], 97)


def boxed(o, slack):
    """Makes a box of a piece that is one but for `slack` metres: every corner goes to the nearest of the eight, and the bevels fall in on themselves. False when it is no box."""
    me = o.data
    c, n, a = np.array([v.co for v in me.vertices]), np.array([p.normal for p in me.polygons]), np.array([p.area for p in me.polygons])
    # Along the way most of its surface looks, then the way most of the rest does.
    x = n[a.argmax()]
    flat = n - np.outer(n @ x, x)
    y = flat[(a * np.linalg.norm(flat, axis=1)).argmax()]
    if np.linalg.norm(y) < 0.5:
        return False
    y = y / np.linalg.norm(y)
    axes = np.array([x, y, np.cross(x, y)])
    q = c @ axes.T
    lo, hi = q.min(0), q.max(0)
    w = hi - lo
    if w.min() < 1e-4 or not 0.86 < a.sum() / (2 * (w[0] * w[1] + w[1] * w[2] + w[2] * w[0])) < 1.03 or (a * (np.abs(n @ axes.T).max(1) > 0.97)).sum() < a.sum() * 0.8:
        return False
    q = np.where(q > (lo + hi) / 2, hi, lo) @ axes
    if np.linalg.norm(q - c, axis=1).max() > max(slack, w.min() * 0.6):
        return False
    for v, k in zip(me.vertices, q):
        v.co = k
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-5)
    for f in bm.faces:
        f.smooth = False
    bm.to_mesh(me)
    bm.free()
    return True


def afar(o, most, near):
    """The shape for far away, seen from `near` metres on. Made simpler as a whole, thin boards are squeezed flat first and then vanish, for that costs nothing: crates became
    frames one could look through, and a wagon lost its logs. So each piece is made simpler by itself: boards become plain boxes, what is smaller than a dot goes, and the rest
    keeps its surface and strays no more than three dots, also when that takes more triangles than were asked for."""
    only(o)
    w = o.modifiers.new('w', 'WELD')
    w.merge_threshold = 0.0002
    bpy.ops.object.modifier_apply(modifier='w')
    if tris(o) <= most:
        return o
    before = set(bpy.data.objects)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.separate(type='LOOSE')
    bpy.ops.object.mode_set(mode='OBJECT')
    parts, rest, dot = [o] + [x for x in bpy.data.objects if x not in before], [], near / 1144
    kept = []
    for x in parts:
        if not x.data.polygons:
            continue
        wide = sorted(x.dimensions)
        # Less than three dots is not seen, unless it shines.
        if wide[2] < dot * (1 if x.data.materials[x.data.polygons[0].material_index].name.endswith('lamp') else 3) or wide[1] < dot / 2:
            continue
        kept.append(x)
        if tris(x) > 12 and not boxed(x, dot * 3):
            rest.append(x)
    left, share = max(0, most - sum(tris(x) for x in kept if x not in rest)), {x: math.sqrt(skin(x) * tris(x)) for x in rest}
    for x in rest:
        n, area = tris(x), skin(x)
        ratio, least = min(1, max(8, left * share[x] / sum(share.values())) / n), area * (0.86 if area > (dot * 30) ** 2 else 0.7)
        was = marks(x.data)
        m = x.modifiers.new('d', 'DECIMATE')
        while ratio < 1:
            m.ratio = ratio
            y = x.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
            if sum(p.area for p in y.polygons) > least and strays(was, y) < dot * 3 and strays(marks(y), x.data) < dot * 3:
                break
            ratio *= 1.5
        only(x)
        if ratio < 1:
            bpy.ops.object.modifier_apply(modifier='d')
        else:
            x.modifiers.clear()
    for x in parts:
        if x not in kept:
            bpy.data.objects.remove(x)
    only(kept[0])
    for x in kept:
        x.select_set(True)
    bpy.ops.object.join()
    return kept[0]


def sheets(o, side):
    """UVs for the light map of a jagged thing: every face laid flat along the axis it looks down, on one of six sheets. Where two faces
    share a place, the bake takes the one that sees more light."""
    me = o.data
    co = np.array([v.co for v in me.vertices])
    kinds = {}
    for p in me.polygons:
        ax = max(range(3), key=lambda i: abs(p.normal[i]))
        kinds.setdefault((ax, p.normal[ax] > 0), []).append(p)
    # Tallest first, in rows, in a square that is just wide enough.
    flat = []
    for (ax, _), faces in kinds.items():
        a, b = (ax + 1) % 3, (ax + 2) % 3
        at = co[[me.loops[i].vertex_index for p in faces for i in p.loop_indices]]
        size = [np.ptp(at[:, a]), np.ptp(at[:, b])]
        if size[1] > size[0]:
            a, b, size = b, a, size[::-1]
        flat.append((size, a, b, at[:, a].min(), at[:, b].min(), faces))
    flat.sort(key=lambda f: -f[0][1])
    wide = max(max(f[0][0] for f in flat), math.sqrt(sum(f[0][0] * f[0][1] for f in flat)))
    while True:
        gap = wide * 2 / side
        x = y = gap
        high, spots = 0, []
        for f in flat:
            if x + f[0][0] + gap > wide:
                x, y, high = gap, y + high + gap, 0
            spots.append((x, y))
            x += f[0][0] + gap
            high = max(high, f[0][1])
        if y + high + gap <= wide and max(f[0][0] for f in flat) + 2 * gap <= wide:
            break
        wide *= 1.03
    uv = me.uv_layers.active.data
    for (x, y), (_, a, b, u, v, faces) in zip(spots, flat):
        for p in faces:
            for i in p.loop_indices:
                q = co[me.loops[i].vertex_index]
                uv[i].uv = ((x + q[a] - u) / wide, (y + q[b] - v) / wide)
    return wide


def unwrap(o, density, own):
    """Its own patch of the light map. Gives the size of that patch in texels for a prop of size 1."""
    area = sum(p.area for p in o.data.polygons)
    # Only our own models bring UVs meant for this.
    while not own and len(o.data.uv_layers) > 1:
        o.data.uv_layers.remove(o.data.uv_layers[-1])
    if len(o.data.uv_layers) > 1:
        # Made by hand: how much of the square the pieces fill says how big it has to be.
        uv = o.data.uv_layers[1].data
        used = 0
        for p in o.data.polygons:
            v = [uv[i].uv for i in p.loop_indices]
            used += abs(sum(v[i].x * v[i - 1].y - v[i - 1].x * v[i].y for i in range(len(v)))) / 2
        return max(8, min(768, math.ceil(math.sqrt(area / max(used, 0.05)) * density / 4) * 4))
    side = max(8, min(768, math.ceil(math.sqrt(area / 0.55) * density / 4) * 4))
    o.data.uv_layers.new(name='Light')
    o.data.uv_layers.active = o.data.uv_layers['Light']
    only(o)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=0, area_weight=0, correct_aspect=False, scale_to_bounds=False)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(margin_method='FRACTION', margin=1.6 / side, rotate=True, scale=True, shape_method='CONCAVE' if len(o.data.polygons) < 4000 else 'AABB')
    bpy.ops.object.mode_set(mode='OBJECT')
    at = np.zeros(len(o.data.loops) * 2)
    o.data.uv_layers['Light'].data.foreach_get('uv', at)
    # Too many pieces do not fit with room between them.
    if at.min() < 0 or at.max() > 1:
        wide = sheets(o, side)
        side = max(8, min(768, math.ceil(wide * density / 4) * 4))
    o.data.uv_layers.active = o.data.uv_layers[0]
    return side


def rebake(high, most, size):
    """A simple shape with pictures of its own, painted from the full scan. Scans are cut into so many pieces that their pictures tear when the shape gets simpler."""
    low = high.copy()
    low.data = high.data.copy()
    bpy.context.scene.collection.objects.link(low)
    reduce(low, most)
    only(low)
    while low.data.uv_layers:
        low.data.uv_layers.remove(low.data.uv_layers[-1])
    low.data.uv_layers.new(name='UVMap')
    bpy.ops.object.shade_smooth()
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0, area_weight=0.5, correct_aspect=False, scale_to_bounds=False)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(margin_method='FRACTION', margin=5 / size, rotate=True, scale=True, shape_method='CONVEX')
    bpy.ops.object.mode_set(mode='OBJECT')
    m = bpy.data.materials.new('baked')
    m.use_nodes = True
    t = m.node_tree
    low.data.materials.clear()
    low.data.materials.append(m)
    pics = {}
    for k in ('diff', 'arm', 'nor'):
        n = t.nodes.new('ShaderNodeTexImage')
        n.image = bpy.data.images.new(f'{high.name}_{k}_baked', size, size)
        n.image.colorspace_settings.name = 'sRGB' if k == 'diff' else 'Non-Color'
        pics[k] = n
    # What a material shows is painted as plain light, so nothing but the picture ends up in the picture.
    glow = {}
    for hm in high.data.materials:
        ht = hm.node_tree
        p = next(n for n in ht.nodes if n.type == 'BSDF_PRINCIPLED')
        out = next(n for n in ht.nodes if n.type == 'OUTPUT_MATERIAL')
        e = ht.nodes.new('ShaderNodeEmission')
        rough = p.inputs['Roughness'].links[0].from_node
        glow[hm] = (ht, p, out, e, {'diff': p.inputs['Base Color'].links[0].from_node, 'arm': rough if rough.type == 'TEX_IMAGE' else rough.inputs[0].links[0].from_node})
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = 1
    sc.cycles.device = 'CPU'
    b = sc.render.bake
    b.use_selected_to_active, b.margin = True, 6
    b.cage_extrusion = max(high.dimensions) * 0.02
    b.max_ray_distance = max(high.dimensions) * 0.06
    bpy.ops.object.select_all(action='DESELECT')
    high.select_set(True)
    low.select_set(True)
    bpy.context.view_layer.objects.active = low
    for k, n in pics.items():
        t.nodes.active = n
        for ht, p, out, e, src in glow.values():
            if k in src:
                ht.links.new(src[k].outputs['Color'], e.inputs['Color'])
                ht.links.new(e.outputs[0], out.inputs['Surface'])
            else:
                ht.links.new(p.outputs[0], out.inputs['Surface'])
        bpy.ops.object.bake(type='NORMAL' if k == 'nor' else 'EMIT')
        n.image.pack()
    p = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')
    split, turn = t.nodes.new('ShaderNodeSeparateColor'), t.nodes.new('ShaderNodeNormalMap')
    t.links.new(pics['diff'].outputs['Color'], p.inputs['Base Color'])
    t.links.new(pics['arm'].outputs['Color'], split.inputs[0])
    t.links.new(split.outputs['Green'], p.inputs['Roughness'])
    t.links.new(split.outputs['Blue'], p.inputs['Metallic'])
    t.links.new(pics['nor'].outputs['Color'], turn.inputs['Color'])
    t.links.new(turn.outputs[0], p.inputs['Normal'])
    # The exporter looks for shade in a group of this name.
    shade = bpy.data.node_groups.get('glTF Material Output') or bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
    if not any(x.name == 'Occlusion' for x in shade.interface.items_tree):
        shade.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
    g = t.nodes.new('ShaderNodeGroup')
    g.node_tree = shade
    t.links.new(split.outputs['Red'], g.inputs['Occlusion'])
    bpy.data.objects.remove(high)
    return low


def grey(im):
    """Takes the colour out and brings the middle to the same brightness."""
    a = np.empty(len(im.pixels), np.float32)
    im.pixels.foreach_get(a)
    a = a.reshape(-1, 4)
    l = a[:, :3] @ np.array([.2126, .7152, .0722], np.float32)
    keep = a[:, 3] > 0.5
    l = np.clip(l / max(l[keep].mean(), 0.02) * 0.62, 0, 1)
    a[:, :3] = l[:, None]
    im.pixels.foreach_set(a.ravel())
    im.update()


def materials(o, e, size):
    """Smaller pictures, nothing the game does not use."""
    done = set()
    for m in o.data.materials:
        if not m or not m.node_tree:
            continue
        if m.name.startswith(('@', 'tex:')):
            # The importer ties the paint to a node, and the exporter then leaves out its alpha.
            m.node_tree.nodes.clear()
            continue
        # The same for bare paint, which keeps the rest of its look.
        if m.name == 'plain':
            for n in [n for n in m.node_tree.nodes if n.type not in ('BSDF_PRINCIPLED', 'OUTPUT_MATERIAL')]:
                m.node_tree.nodes.remove(n)
        both = e.get('double'); both = bool(re.search(both, m.name)) if isinstance(both, str) else both
        m.use_backface_culling = not both and not e.get('alpha')
        for n in m.node_tree.nodes:
            if n.type != 'BSDF_PRINCIPLED':
                continue
            for slot in n.inputs:
                if slot.name not in ('Base Color', 'Metallic', 'Roughness', 'Normal', 'Alpha', 'Emission Color', 'Emission Strength') or (slot.name == 'Alpha' and not e.get('alpha')):
                    for link in list(slot.links):
                        m.node_tree.links.remove(link)
            if not e.get('alpha'):
                n.inputs['Alpha'].default_value = 1
            if e.get('tint') and n.inputs['Base Color'].links:
                src = n.inputs['Base Color'].links[0].from_node
                if src.type == 'TEX_IMAGE' and src.image and src.image.name not in done:
                    done.add(src.image.name)
                    grey(src.image)
    for im in bpy.data.images:
        w, h = im.size
        if max(w, h) > size:
            k = size / max(w, h)
            im.scale(max(4, int(w * k)), max(4, int(h * k)))


def boxes(o, most=8):
    """A few boxes that fill the shape, in the game's axes: a start for its solids."""
    pts, dirs = [], np.random.default_rng(3)
    for p in o.data.polygons:
        v = [o.data.vertices[i].co for i in p.vertices]
        for k in range(1, len(v) - 1):
            a, b, c = (np.array(v[i]) for i in (0, k, k + 1))
            n = int(min(4000, 6 + np.linalg.norm(np.cross(b - a, c - a)) * 900))
            r = np.sqrt(dirs.random((n, 1)))
            s = dirs.random((n, 1))
            pts.append(a * (1 - r) + b * r * (1 - s) + c * r * s)
    pts = np.concatenate(pts)[:, [0, 2, 1]] * [1, 1, -1]
    lo, hi = pts.min(0), pts.max(0)
    cell = max((hi - lo).max() / 14, 0.02)
    n = np.maximum(1, np.ceil((hi - lo) / cell - 1e-6).astype(int))
    step = (hi - lo) / n
    grid = np.zeros(n, bool)
    grid[tuple(np.minimum(n - 1, ((pts - lo) / np.maximum(step, 1e-6)).astype(int)).T)] = True
    full = np.ones(n, bool)
    for ax in range(3):
        a = np.maximum.accumulate(grid, ax) & np.flip(np.maximum.accumulate(np.flip(grid, ax), ax), ax)
        full &= a
    full |= grid
    out, left, total = [], full.copy(), full.sum()
    while len(out) < most and left.sum() > total * 0.08:
        s = np.zeros(n + 1)
        s[1:, 1:, 1:] = left.cumsum(0).cumsum(1).cumsum(2)
        whole = np.zeros(n + 1)
        whole[1:, 1:, 1:] = full.cumsum(0).cumsum(1).cumsum(2)
        best = (0, None)
        for x0 in range(n[0]):
            for x1 in range(x0 + 1, n[0] + 1):
                for z0 in range(n[2]):
                    k = np.arange(z0 + 1, n[2] + 1)
                    f = lambda t: (t[x1][:, k] - t[x0][:, k] - t[x1][:, [z0]] + t[x0][:, [z0]])
                    new, had = f(s), f(whole)
                    for y0 in range(n[1]):
                        gain, filled = new[y0 + 1:] - new[y0], had[y0 + 1:] - had[y0]
                        size = (np.arange(1, n[1] - y0 + 1)[:, None] * (x1 - x0)) * (k - z0)[None]
                        score = np.where(filled >= size * 0.84, gain - (size - filled) * 1.5, 0)
                        i = score.argmax()
                        if score.flat[i] > best[0]:
                            y, z = np.unravel_index(i, score.shape)
                            best = (score.flat[i], (x0, y0, z0, x1, y0 + 1 + y, z0 + 1 + z))
        if best[1] is None or best[0] < max(2, total * 0.015):
            break
        x0, y0, z0, x1, y1, z1 = best[1]
        left[x0:x1, y0:y1, z0:z1] = False
        out.append([round(float(v), 3) for v in (*(lo + step * [x0, y0, z0]), *(lo + step * [x1, y1, z1]))])
    return out


def outward(o):
    """Turns closed pieces that came inside out, such as a tank whose outline was drawn from the top down: one looked through them at their far wall."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    at = bm.faces.layers.int.new('at')
    for f in bm.faces:
        f[at] = f.index
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    seen, wrong = set(), []
    for first in bm.faces:
        if first in seen:
            continue
        seen.add(first)
        piece, volume = [first], 0
        for f in piece:
            volume += f.calc_center_median().dot(f.normal) * f.calc_area()
            for g in (g for e in f.edges for g in e.link_faces if g not in seen):
                seen.add(g)
                piece.append(g)
        if volume < -1e-6 and all(len(e.link_faces) == 2 for f in piece for e in f.edges):
            wrong += [f[at] for f in piece]
    bm.free()
    if wrong:
        for i in wrong:
            o.data.polygons[i].flip()
        o.data.update()
        print(f'TURNED {len(wrong)} faces that looked inward', flush=True)


def make(name, e, objects):
    own = e['from'].startswith('kit:') or any(m and m.name.startswith(('@', 'tex:')) for o in objects for m in o.data.materials)
    o = solid(objects, own)
    if e.get('mats'):
        keep = {i for i, m in enumerate(o.data.materials) if m and re.search(e['mats'], m.name)}
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index not in keep], context='FACES')
        bm.to_mesh(o.data)
        bm.free()
    outward(o)
    o.data.transform(Matrix.Rotation(math.radians(e.get('turn', 0)), 4, 'Z') @ Matrix.Scale(e.get('scale', 1), 4))
    if e.get('tip'):
        o.data.transform(Matrix.Rotation(math.radians(e['tip']), 4, 'X'))
    c = np.array([v.co for v in o.data.vertices])
    lo, hi = c.min(0), c.max(0)
    if e.get('origin', 'floor') != 'keep':
        mid = (lo + hi) / 2
        if e.get('origin', 'root' if e.get('wind') == 'tree' else 'floor') == 'root':
            foot = c[c[:, 2] < lo[2] + (hi[2] - lo[2]) * 0.04]
            mid = (foot.min(0) + foot.max(0)) / 2
        o.data.transform(Matrix.Translation((-mid[0], -mid[1], -(lo[2] + hi[2]) / 2 if e.get('origin') == 'middle' else -lo[2])))
    holes = leafy(o) if e.get('alpha') else set()
    if e.get('thin') and holes:
        thin(o, e['thin'], holes)
    had = tris(o)
    if e.get('bake'):
        o = rebake(o, e['tris'], e.get('size', 1024))
    reduce(o, e.get('tris', 1500))
    only(o)
    bpy.ops.object.material_slot_remove_unused()
    info = {}
    if e.get('light'):
        info['light'] = unwrap(o, e['light'], own)
    # Materials without a picture stay as they are: a colour.
    materials(o, e, e.get('size', 512))
    o.name = o.data.name = 'near'
    out = [o]
    if e.get('far'):
        f = o.copy()
        f.data = o.data.copy()
        bpy.context.scene.collection.objects.link(f)
        if holes and e.get('thin_far', 0.4) < 1:
            thin(f, e.get('thin_far', 0.4), holes)
        if holes:
            reduce(f, e['far'])
        else:
            f = afar(f, e['far'], e.get('near') or 9 + 7 * max(o.dimensions))
        f.name = f.data.name = 'far'
        out.append(f)
    bpy.ops.object.select_all(action='DESELECT')
    for x in out:
        x.select_set(True)
    path = f'{OUT}/{name}.glb'
    os.makedirs(OUT, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_image_format='WEBP', export_image_quality=e.get('quality', 80), use_selection=True,
                              export_apply=True, export_animations=False, export_skins=False, export_morph=False, export_vertex_color='ACTIVE' if own else 'NONE', export_all_vertex_colors=False)
    shrink(path, bool(e.get('alpha')), f'{OUT}/t')
    c = np.array([v.co for v in o.data.vertices])[:, [0, 2, 1]] * [1, 1, -1]
    r = lambda a: [round(float(x), 3) for x in a]
    info |= {'min': r(c.min(0)), 'max': r(c.max(0)), 'tris': [tris(x) for x in out], 'mats': len(o.data.materials)}
    for k in ('wind', 'gone', 'near', 'grain'):
        if k in e:
            info[k] = e[k]
    info['boxes'] = boxes(o)
    print(f"PROP {name}: {had} -> {info['tris']} triangles, {info['mats']} materials, {round(os.path.getsize(path) / 1024)} KB, size {r(c.max(0) - c.min(0))}, {len(info['boxes'])} boxes", flush=True)
    return info


def sweep():
    """Deletes pictures that no prop uses any more."""
    used = set()
    for f in os.listdir(OUT):
        if f.endswith('.glb'):
            used |= set(re.findall(rb'"([0-9a-f]{12})"', open(f'{OUT}/{f}', 'rb').read()[:200000]))
    for f in os.listdir(f'{OUT}/t'):
        if f[:12].encode() not in used:
            os.remove(f'{OUT}/t/{f}')


def main():
    args = sys.argv[sys.argv.index('--') + 1:]
    if args[0] == 'sweep':
        return sweep()
    if args[0] == 'list':
        for o in sorted(load(args[1]), key=lambda o: o.name):
            print('PART', o.name, tris(o), 'tris', [round(v, 2) for v in o.dimensions], 'at', [round(v, 2) for v in o.matrix_world.translation], [m.name for m in o.data.materials if m])
        print('IMAGES', [(i.name, tuple(i.size)) for i in bpy.data.images])
        return
    table = args[0]
    want = args[1:]
    entries = json.load(open(f'{HERE}/props/{table}.json'))
    index_path = f'{ROOT}/shared/props/{table}.json'
    made = {}
    for name, e in entries.items():
        if want and not any(name == w or (e.get('each') and w.startswith(name)) for w in want):
            continue
        objects = load(e['from'], e.get('res', '1k'))
        take = [o for o in objects if re.search(e.get('parts', ''), o.name) and not (e.get('skip') and re.search(e['skip'], o.name))]
        if not take:
            raise SystemExit(f'{name}: nothing matches. It has {[o.name for o in objects]}')
        if e.get('each'):
            names = {}
            for o in take:
                m = re.search(e['each'], o.name)
                if m:
                    names.setdefault(name + m.group(1).lower(), []).append(o.name)
            for n, group in names.items():
                objects = load(e['from'], e.get('res', '1k'))
                made[n] = make(n, e, [o for o in objects if o.name in group])
        else:
            made[name] = make(name, e, take)
        os.makedirs(os.path.dirname(index_path), exist_ok=True)
        # Read again each time: others may be making props of the same table.
        index = (json.load(open(index_path)) if os.path.exists(index_path) else {}) | made
        with open(index_path, 'w') as f:
            f.write('{\n' + ',\n'.join(f'{json.dumps(k)}: {json.dumps(v, separators=(",", ":"))}' for k, v in sorted(index.items())) + '\n}\n')


main()
