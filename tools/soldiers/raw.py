"""Step 1. Reads the downloaded people, clips and pieces of gear into plain numbers, so that everything after it is only arithmetic.

blender -b --factory-startup -P tools/soldiers/raw.py -- <assets folder> <scratch folder> people|stance|clips|gear [which]
"""
import glob
import os
import sys

import bpy
import numpy as np

SRC, OUT, WHAT = sys.argv[sys.argv.index('--') + 1:][:3]
PEOPLE = f'{SRC}/rocketbox/src/Avatars/*/*/Export/*_facial.fbx'
CLIPS = f'{SRC}/rocketbox/src/Animations/*/*.max.fbx'
GEAR = {'assault': 'ad5de2de', 'visor': '57c4e578', 'respirator': '7fb82992'}
os.makedirs(OUT, exist_ok=True)


def mesh(o):
    """Corners, triangles and what hangs on them, in the world's own metres."""
    me, mw = o.data, np.array(o.matrix_world)
    me.calc_loop_triangles()
    n, t = len(me.vertices), len(me.loop_triangles)
    co, tv, tl, tm = np.empty(n * 3), np.empty(t * 3, int), np.empty(t * 3, int), np.empty(t, int)
    me.vertices.foreach_get('co', co)
    me.loop_triangles.foreach_get('vertices', tv)
    me.loop_triangles.foreach_get('loops', tl)
    me.loop_triangles.foreach_get('material_index', tm)
    uv, nor = np.zeros(len(me.loops) * 2), np.empty(len(me.loops) * 3)
    if me.uv_layers:
        me.uv_layers[0].data.foreach_get('uv', uv)
    me.corner_normals.foreach_get('vector', nor)
    nor = nor.reshape(-1, 3) @ np.linalg.inv(mw[:3, :3])
    nor /= np.linalg.norm(nor, axis=1, keepdims=True) + 1e-9
    return dict(co=co.reshape(-1, 3) @ mw[:3, :3].T + mw[:3, 3], tv=tv.reshape(-1, 3), tl=tl.reshape(-1, 3), tm=tm, uv=uv.reshape(-1, 2), nor=nor, mats=np.array([m.name if m else '' for m in me.materials] or ['']))


def empty():
    bpy.ops.wm.read_factory_settings(use_empty=True)


if WHAT == 'people':
    for f in sorted(glob.glob(PEOPLE)):
        who = f.split('/')[-3]
        empty()
        bpy.ops.import_scene.fbx(filepath=f)
        arm = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE')
        o = next(o for o in bpy.context.scene.objects if o.type == 'MESH')
        d, bones = mesh(o), [b.name for b in arm.data.bones]
        W = np.zeros((len(d['co']), len(bones)), np.float32)
        to = [bones.index(g.name) if g.name in bones else -1 for g in o.vertex_groups]
        for v in o.data.vertices:
            for g in v.groups:
                if to[g.group] >= 0:
                    W[v.index, to[g.group]] += g.weight
        shut = o.data.shape_keys.key_blocks.get('AU_45_Blink') if o.data.shape_keys else None
        if shut:
            a = np.empty(len(d['co']) * 3)
            shut.data.foreach_get('co', a)
            mw = np.array(o.matrix_world)
            d['blink'] = (a.reshape(-1, 3) @ mw[:3, :3].T + mw[:3, 3] - d['co']).astype(np.float32)
        heads = np.array([(arm.matrix_world @ b.head_local)[:] for b in arm.data.bones])
        np.savez_compressed(f'{OUT}/{who}.npz', W=W, bones=np.array(bones), heads=heads, **d)
        print('person', who, len(d['tv']))

if WHAT == 'stance':
    # How every joint is turned while a person stands with their arms out. The clips do not say: what they call rest is their first frame.
    empty()
    bpy.ops.import_scene.fbx(filepath=glob.glob(PEOPLE.replace('*/*/Export', '*/Military_Male_04/Export'))[0])
    arm = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE')
    np.savez_compressed(f'{OUT}/stance.npz', bones=np.array([b.name for b in arm.data.bones]), rest=np.array([np.array(arm.matrix_world @ b.matrix_local) for b in arm.data.bones]))

if WHAT == 'clips':
    for f in sorted(glob.glob(CLIPS)):
        name = os.path.basename(f).split('.')[0]
        if WHAT != sys.argv[-1] not in name:
            continue
        empty()
        bpy.ops.import_scene.fbx(filepath=f, use_anim=True)
        arm = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE')
        act = arm.animation_data.action
        lo, hi = (int(round(x)) for x in act.frame_range)
        names, fps = [b.name for b in arm.pose.bones], bpy.context.scene.render.fps
        frames = np.empty((hi - lo + 1, len(names), 4, 4), np.float32)
        for k in range(lo, hi + 1):
            bpy.context.scene.frame_set(k)
            frames[k - lo] = [np.array(arm.matrix_world @ b.matrix) for b in arm.pose.bones]
        np.savez_compressed(f'{OUT}/clip_{name}.npz', bones=np.array(names), frames=frames, fps=fps)
        print('clip', name, frames.shape, fps)

if WHAT == 'gear':
    for name, uid in GEAR.items():
        if sys.argv[-1] in GEAR and name != sys.argv[-1]:
            continue
        empty()
        bpy.ops.import_scene.gltf(filepath=glob.glob(f'{SRC}/objaverse/glb/{uid}*.glb')[0])
        bpy.context.view_layer.update()
        for k, o in enumerate(o for o in bpy.context.scene.objects if o.type == 'MESH' and not o.name.startswith('Icosphere')):
            np.savez_compressed(f'{OUT}/gear_{name}_{k}.npz', name=o.name, **mesh(o))
            print('gear', name, k, o.name, len(o.data.polygons), [round(x, 3) for x in o.dimensions])
        for m in bpy.data.materials:
            for l in m.node_tree.links if m.node_tree else []:
                if l.from_node.type == 'TEX_IMAGE' and l.to_node.type in ('BSDF_PRINCIPLED', 'NORMAL_MAP', 'SEPARATE_COLOR'):
                    kind = {'BSDF_PRINCIPLED': 'color', 'NORMAL_MAP': 'normal', 'SEPARATE_COLOR': 'arm'}[l.to_node.type]
                    if l.to_socket.name in ('Base Color', 'Color'):
                        im = l.from_node.image.copy()
                        im.filepath_raw, im.file_format = f'{OUT}/gear_{name}_{m.name}_{kind}.png', 'PNG'
                        im.save()
                        print('picture', name, m.name, kind, tuple(im.size))
