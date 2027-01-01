"""Operators, step 1. Takes the free operator apart into plain numbers and pictures. Its rig is used for one thing only: to know which bone each corner went along with.

blender -b --factory-startup -P tools/soldiers/operators_raw.py -- <folder with swat-operator/ and fsb-operator/> <scratch folder>
"""
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils.kdtree import KDTree

SRC, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
# Everything else in these files stays there: guns, magazines, patches, the night sight, the face cover and the face under it.
WANT = {'uniform', 'helmet', 'boots', 'gloves', 'pouch'}
# Scans and sculpted things are far finer than anybody sees. This many triangles of each object stay.
MOST = {'boots': 1150, 'helmet': 4400, 'pouch': 460}


def load(name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=f'{SRC}/{name}/{name}.glb')


def maps(tag):
    """The pictures of each material: its colours, its relief, and roughness with metal."""
    for m in bpy.data.materials:
        if m.name not in WANT or not m.node_tree:
            continue
        for l in m.node_tree.links:
            if l.from_node.type == 'TEX_IMAGE':
                kind = {'NORMAL_MAP': 'normal', 'SEPARATE_COLOR': 'rough'}.get(l.to_node.type, 'color')
                im = l.from_node.image.copy()
                im.filepath_raw, im.file_format = f'{OUT}/op_{tag}_{m.name}_{kind}.png', 'PNG'
                im.save()


os.makedirs(OUT, exist_ok=True)
load('fsb-operator')
maps('tan')
load('swat-operator')
maps('dark')
arm = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE')
bones = [b.name for b in arm.data.bones]
# The file hangs upside down. x to the right hand, y up, z backwards, as everywhere with us.
turn = np.array([[-1, 0, 0], [0, -1, 0], [0, 0, 1.]])
row = []
for o in bpy.context.scene.objects:
    if o.type != 'MESH' or not o.data.materials or o.data.materials[0].name not in WANT or not o.vertex_groups:
        continue
    fine, most = o.data.copy(), MOST.get(o.data.materials[0].name)
    if most:
        # Its own normals were made for the fine mesh. The thinned one takes them from there.
        fine.calc_loop_triangles()
        for m in list(o.modifiers):
            o.modifiers.remove(m)
        bpy.context.view_layer.objects.active = o
        weld = bmesh.new()
        weld.from_mesh(o.data)
        bmesh.ops.remove_doubles(weld, verts=weld.verts, dist=1e-6)
        weld.to_mesh(o.data)
        weld.free()
        d = o.modifiers.new('d', 'DECIMATE')
        d.ratio, d.use_collapse_triangulate = most / len(fine.loop_triangles), True
        bpy.ops.object.modifier_apply(modifier='d')
    me, mw = o.data, np.array(o.matrix_world)
    me.calc_loop_triangles()
    n, t = len(me.vertices), len(me.loop_triangles)
    co, tv, tl, uv = np.empty(n * 3), np.empty(t * 3, int), np.empty(t * 3, int), np.empty(len(me.loops) * 2)
    me.vertices.foreach_get('co', co)
    me.loop_triangles.foreach_get('vertices', tv)
    me.loop_triangles.foreach_get('loops', tl)
    me.uv_layers[0].data.foreach_get('uv', uv)
    nor = np.empty(len(me.loops) * 3)
    me.corner_normals.foreach_get('vector', nor)
    nor = nor.reshape(-1, 3)
    if most:
        was = np.empty(len(fine.loops) * 3)
        fine.corner_normals.foreach_get('vector', was)
        was, tree, at = was.reshape(-1, 3), KDTree(len(fine.loops)), np.empty(len(fine.loops), int)
        fine.loops.foreach_get('vertex_index', at)
        for i, v in enumerate(at):
            tree.insert(fine.vertices[v].co, i)
        tree.balance()
        for p in me.polygons:
            for l in p.loop_indices:
                near = [i for _, i, _ in tree.find_n(me.vertices[me.loops[l].vertex_index].co, 8)]
                w = np.maximum(was[near] @ np.array(p.normal), 0) ** 4 + 1e-6
                nor[l] = w @ was[near]
    nor = nor @ np.linalg.inv(mw[:3, :3]) @ turn.T
    nor /= np.linalg.norm(nor, axis=1, keepdims=True) + 1e-9
    W = np.zeros((n, len(bones)), np.float32)
    for v in me.vertices:
        for g in v.groups:
            W[v.index, bones.index(o.vertex_groups[g.group].name)] += g.weight
    co = (co.reshape(-1, 3) @ mw[:3, :3].T + mw[:3, 3]) @ turn.T
    row.append(dict(name=f'{o.data.materials[0].name}_{o.name.split("_")[-1]}', co=co, tv=tv.reshape(-1, 3), uv=uv.reshape(-1, 2)[tl].reshape(-1, 3, 2) * [1, -1] + [0, 1], nor=nor[tl].reshape(-1, 3, 3), W=W))
out = {}
for r in row:
    out |= {f'{r["name"]}:{k}': v for k, v in r.items() if k != 'name'}
heads = np.array([(arm.matrix_world @ b.head_local)[:] for b in arm.data.bones]) @ turn.T
np.savez_compressed(f'{OUT}/op_parts.npz', names=np.array([r['name'] for r in row]), bones=np.array([b.replace('mixamorig:', '').rsplit('_', 1)[0] for b in bones]), heads=heads, **out)
for r in row:
    print('part', r['name'], len(r['tv']), 'triangles', r['co'].min(0).round(2), r['co'].max(0).round(2))
