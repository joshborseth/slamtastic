"""Step 4c. Builds the three jetpacks and bakes their edges, shadows and slopes. All of it is made here.

blender -b --factory-startup -t 6 -P tools/soldiers/machines.py -- <scratch folder> [which] [look]
"""
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

OUT, *MORE = sys.argv[sys.argv.index('--') + 1:]
PAINT, STEEL, RUBBER, TEAM, LAMP, DARK, WEB, BRASS = range(8)
STUFFS = ['paint', 'steel', 'rubber', 'team', 'lamp', 'dark', 'web', 'brass']
SIZE = 1024
V = Vector
both = []


def spot(p):
    """Ours: right +x, up +y, back +z. Blender's: up is z."""
    return V((p[0], -p[2], p[1]))


TURN = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))
mats = {}


def stuff(k):
    m = bpy.data.materials.get(STUFFS[k]) or bpy.data.materials.new(STUFFS[k])
    m.use_nodes = True
    return m


def add(bm, what, bevel=0., side=False, smooth=40, seg=1):
    """Puts a shape made in our own directions into the scene."""
    for v in bm.verts:
        v.co = spot(v.co)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('part')
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new('part', me)
    bpy.context.scene.collection.objects.link(o)
    me.materials.append(stuff(what))
    if bevel:
        m = o.modifiers.new('b', 'BEVEL')
        m.width, m.segments, m.limit_method, m.angle_limit = bevel, seg, 'ANGLE', math.radians(35)
        m.harden_normals = False
    o['side'] = side
    o['smooth'] = smooth
    return o


def box(size, at, what=PAINT, bevel=.004, turn=(0, 0, 0), side=False, taper=1., seg=1):
    """`taper`: how wide the bottom is against the top."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    R = Matrix.Rotation(turn[1], 3, 'Y') @ Matrix.Rotation(turn[0], 3, 'X') @ Matrix.Rotation(turn[2], 3, 'Z')
    for v in bm.verts:
        c = V((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
        if v.co.y < 0:
            c.x *= taper
        v.co = R @ c + V(at)
    return add(bm, what, bevel, side, seg=seg)


def slab(outline, thick, at=(0, 0, 0), what=PAINT, bevel=.003, turn=(0, 0, 0), side=False, seg=1):
    """A plate cut to an outline in x and y, `thick` along z."""
    bm = bmesh.new()
    R = Matrix.Rotation(turn[1], 3, 'Y') @ Matrix.Rotation(turn[0], 3, 'X') @ Matrix.Rotation(turn[2], 3, 'Z')
    a = [bm.verts.new(R @ V((x, y, -thick / 2)) + V(at)) for x, y in outline]
    b = [bm.verts.new(R @ V((x, y, thick / 2)) + V(at)) for x, y in outline]
    n = len(outline)
    bm.faces.new(a)
    bm.faces.new(b[::-1])
    for i in range(n):
        bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    return add(bm, what, bevel, side, seg=seg)


def lathe(line, at, what=PAINT, n=16, axis='y', side=False, turn=(0, 0, 0), start=0.):
    """Turned on a lathe: pairs of radius and place along the axis."""
    bm = bmesh.new()
    rings = []
    R = Matrix.Rotation(turn[1], 3, 'Y') @ Matrix.Rotation(turn[0], 3, 'X') @ Matrix.Rotation(turn[2], 3, 'Z')
    put = lambda r, h, a: R @ (V((r * math.cos(a), h, r * math.sin(a))) if axis == 'y' else V((r * math.cos(a), r * math.sin(a), h)) if axis == 'z' else V((h, r * math.cos(a), r * math.sin(a)))) + V(at)
    for r, h in line:
        rings.append([bm.verts.new(put(0, h, 0))] if r < 1e-5 else [bm.verts.new(put(r, h, start + i / n * 2 * math.pi)) for i in range(n)])
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            q = [a[i % len(a)], a[(i + 1) % len(a)], b[(i + 1) % len(b)], b[i % len(b)]]
            q = [v for k, v in enumerate(q) if v not in q[:k]]
            if len(q) > 2:
                bm.faces.new(q)
    return add(bm, what, 0, side)


def tube(points, r, what=RUBBER, n=7, side=False, steps=4, flat=1.):
    """A hose through points, softly bent. `flat` makes a strap of it."""
    P = [V(p) for p in points]
    line = []
    for i in range(len(P) - 1):
        a, b, c, d = P[max(i - 1, 0)], P[i], P[i + 1], P[min(i + 2, len(P) - 1)]
        for s in range(steps):
            t = s / steps
            line.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    line.append(P[-1])
    bm = bmesh.new()
    rings, up = [], V((0, .3, 1)).normalized()
    for i, p in enumerate(line):
        d = (line[min(i + 1, len(line) - 1)] - line[max(i - 1, 0)]).normalized()
        x = d.cross(up).normalized()
        y = x.cross(d)
        up = y
        rings.append([bm.verts.new(p + (x * math.cos(a) + y * math.sin(a) * flat) * r) for a in (k / n * 2 * math.pi for k in range(n))])
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bm.faces.new(rings[0])
    bm.faces.new(rings[-1][::-1])
    return add(bm, what, 0, side)


def bolt(at, axis='z', r=.0045, side=False):
    return lathe([(r * 1.35, 0), (r * 1.35, .0015), (r, .0015), (r * .92, .0045), (0, .0045)], at, STEEL, 6, axis, side)


def nozzle(x, y, z, r, side=True, long=.075, tilt=0.):
    """Collar, bell and what glows inside it."""
    t = (tilt, 0, 0)
    c, s = math.cos(tilt), math.sin(tilt)
    move = lambda h: (x, y - h * c, z - h * s)
    lathe([(r * .55, .03), (r * .62, .026), (r * .62, .012), (r * .8, .006), (r * .86, -.004), (r * .8, -.012), (r * .66, -.016)], move(0), STEEL, 16, side=side, turn=t)
    lathe([(r * .6, -.012), (r * .7, -.024), (r * .88, -.045), (r * 1.0, -long), (r * 1.04, -long - .002), (r * 1.02, -long - .006), (r * .94, -long - .004), (r * .86, -.05), (r * .6, -.03)], move(0), DARK, 20, side=side, turn=t)
    lathe([(r * .63, -.031), (r * .3, -.024), (0, -.022)], move(0), LAMP, 14, side=side, turn=t)
    for k in range(3):
        a = .5 + k * 2.1
        box((.009, .034, .009), (x + math.cos(a) * r * .84, y - .026, z + math.sin(a) * r * .84), STEEL, .0015, side=side, turn=(0, -a, 0))


def slats(x, y, z, w, h, n, side=False, what=DARK, deep=.012):
    """A vent: a dark hole with slanting blades."""
    box((w, h, .004), (x, y, z - deep * .4), DARK, 0, side=side)
    for k in range(n):
        box((w, h / n * .62, .0025), (x, y - h / 2 + (k + .5) * h / n, z), STEEL if what == STEEL else PAINT, 0, (.75, 0, 0), side=side)
    for s in (-1, 1):
        box((.006, h + .012, .012), (x + s * (w / 2 + .002), y, z), what, .0015, side=side)
        box((w + .008, .006, .012), (x, y + s * (h / 2 + .003), z), what, .0015, side=side)


def twin():
    """Two tanks, a spine between them, a bell under each."""
    box((.215, .33, .02), (0, 1.255, .184), RUBBER, .006, taper=.8)
    box((.10, .36, .06), (0, 1.255, .222), PAINT, .009, taper=.82, seg=2)
    box((.075, .10, .018), (0, 1.375, .259), PAINT, .005)
    box((.017, .07, .006), (0, 1.375, .2695), LAMP, .0015)
    box((.032, .085, .008), (0, 1.375, .2675), DARK, .002)
    slats(0, 1.25, .2545, .052, .085, 6)
    box((.066, .055, .02), (0, 1.155, .256), STEEL, .004)
    for s in (-1, 1):
        for y in (1.318, 1.432):
            bolt((s * .029, y, .266))
        bolt((s * .024, 1.155, .266), r=.005)
    # The valves over the spine, with a wheel and pipes to the tanks.
    box((.12, .036, .05), (0, 1.452, .232), STEEL, .005)
    lathe([(.009, 0), (.009, .016), (.024, .016), (.026, .02), (.024, .024), (.006, .025), (0, .025)], (0, 1.468, .232), BRASS, 12)
    tube([(.045, 1.462, .232), (.07, 1.484, .236), (.098, 1.478, .247), (.103, 1.452, .252)], .0085, STEEL, 8, True)
    # Tank: domed at both ends, with two clamps.
    r, x, z = .058, .103, .255
    lathe([(0, 1.452), (.018, 1.451), (.018, 1.44), (.03, 1.436), (.046, 1.426), (r - .002, 1.404), (r, 1.385), (r, 1.33), (r, 1.18), (r, 1.128), (r - .003, 1.108), (.046, 1.088), (.034, 1.078), (0, 1.078)], (x, 0, z), PAINT, 20, side=True)
    for y, h in ((1.355, .02), (1.15, .02)):
        lathe([(r + .0005, y + h / 2), (r + .0055, y + h / 2 - .002), (r + .0055, y - h / 2 + .002), (r + .0005, y - h / 2)], (x, 0, z), STEEL, 20, side=True)
        box((.04, .013, .014), (.058, y, .23), STEEL, .002, side=True, turn=(0, .35, 0))
        box((.012, .024, .014), (x + .052, y, z + .034), STEEL, .002, side=True, turn=(0, -.95, 0))
    lathe([(r + .0004, 1.262), (r + .003, 1.261), (r + .003, 1.247), (r + .0004, 1.246)], (x, 0, z), TEAM, 20, side=True)
    nozzle(x, 1.055, z, .05, long=.082)
    # Fuel down to the bells, and what steers them.
    tube([(.028, 1.10, .235), (.04, 1.06, .262), (.06, 1.035, .285), (.075, 1.044, .285)], .008, RUBBER, 7, True)
    tube([(.143, 1.10, .215), (.146, 1.06, .212), (.138, 1.02, .228)], .006, STEEL, 6, True)
    box((.09, .07, .045), (0, 1.075, .218), DARK, .006, taper=.7)
    slab([(.112, 1.33), (.166, 1.31), (.172, 1.2), (.158, 1.17), (.112, 1.17)], .012, (0, 0, .192), PAINT, .003, side=True)
    for y in (1.3, 1.2):
        bolt((.156, y, .198), side=True, r=.004)
    webbing(.075, 1.41)


def webbing(x, y):
    """What holds it to the vest."""
    tube([(x, y - .05, .194), (x + .004, y, .19), (x + .014, y + .062, .152), (x + .018, y + .082, .098)], .019, WEB, 6, True, 4, .2)
    box((.044, .024, .012), (x + .006, y + .012, .19), STEEL, .002, (-.35, 0, 0), side=True)


def turbine():
    """One big fan that breathes in at the back, and two bent pipes that blow down."""
    box((.215, .3, .02), (0, 1.265, .184), RUBBER, .006, taper=.8)
    y, z = 1.345, .19
    # The shroud with its lip, then the blades and the cone in the middle.
    lathe([(.102, 0), (.108, .012), (.112, .05), (.112, .075), (.117, .082), (.117, .094), (.108, .102), (.098, .098), (.092, .08), (.09, .04), (.09, .03)], (0, y, z), PAINT, 32, 'z')
    lathe([(.1125, .056), (.1165, .056), (.1165, .066), (.1125, .066)], (0, y, z), STEEL, 32, 'z')
    lathe([(.0905, .036), (.086, .034), (.086, .03), (.0, .03)], (0, y, z), DARK, 24, 'z')
    lathe([(.0915, .062), (.088, .061), (.088, .056), (.0915, .055)], (0, y, z), LAMP, 32, 'z')
    lathe([(.028, .032), (.028, .055), (.022, .07), (.012, .08), (0, .083)], (0, y, z), STEEL, 14, 'z')
    for k in range(11):
        a = k / 11 * 2 * math.pi
        bm = bmesh.new()
        q = []
        for r, t, w in ((.024, .55, .016), (.055, .4, .021), (.087, .28, .026)):
            for s in (-1, 1):
                b = a + s * w * .5 / r * math.cos(t) * 1.7
                q.append(bm.verts.new(V((math.cos(b) * r, math.sin(b) * r, .047 + s * .013 * math.sin(t) * 1.6)) + V((0, y, z))))
        for i in (0, 2):
            bm.faces.new((q[i], q[i + 1], q[i + 3], q[i + 2]))
        for f in list(bm.faces):
            f2 = [bm.verts.new(v.co - V((0, 0, .002))) for v in f.verts]
            bm.faces.new(f2[::-1])
        add2(bm, STEEL)
    for a in (.52, .52 + 2.094, .52 + 4.189):
        box((.074, .007, .006), (math.cos(a) * .063, y + math.sin(a) * .063, z + .09), DARK, .0015, (0, 0, a))
    lathe([(.026, .086), (.028, .09), (.026, .095), (0, .096)], (0, y, z), PAINT, 16, 'z')
    for k in range(8):
        a = (k + .5) / 8 * 2 * math.pi
        bolt((math.cos(a) * .1075, y + math.sin(a) * .1075, z + .1015), r=.0035)
    # The body under it.
    box((.17, .15, .07), (0, 1.17, .222), PAINT, .01, taper=.72, seg=2)
    box((.09, .06, .014), (0, 1.185, .261), PAINT, .004, taper=.85)
    slats(0, 1.185, .27, .056, .036, 3)
    box((.05, .012, .006), (0, 1.128, .2585), LAMP, .0015)
    box((.062, .022, .01), (0, 1.128, .2545), DARK, .002)
    for s in (-1, 1):
        bolt((s * .04, 1.215, .268), r=.004)
        bolt((s * .04, 1.15, .268), r=.004)
    # Pipes: out of the sides, round and down.
    x = .118
    tube([(.05, 1.225, .235), (.085, 1.222, .246), (.112, 1.198, .252), (x, 1.158, .252), (x, 1.12, .252)], .037, STEEL, 14, True, 4)
    for h in (1.165, 1.145, 1.125):
        lathe([(.0372, h + .006), (.0415, h + .003), (.0415, h - .003), (.0372, h - .006)], (x, 0, .252), DARK, 16, side=True)
    nozzle(x, 1.085, .252, .046, long=.07)
    # Batteries on the shoulders of the fan, with a handle.
    box((.042, .135, .052), (.138, 1.32, .214), PAINT, .006, side=True, seg=2)
    box((.03, .03, .012), (.138, 1.405, .214), STEEL, .003, side=True)
    box((.02, .075, .006), (.138, 1.325, .2415), DARK, .002, side=True)
    box((.008, .055, .005), (.138, 1.325, .2445), LAMP, .001, side=True)
    tube([(.138, 1.255, .225), (.146, 1.225, .235), (.135, 1.2, .245)], .0075, RUBBER, 7, True)
    tube([(-.05, 1.435, .222), (-.045, 1.474, .222), (0, 1.482, .222), (.045, 1.474, .222), (.05, 1.435, .222)], .0075, RUBBER, 7, False, 3)
    webbing(.075, 1.41)


def add2(bm, what):
    """Blades: both faces are already there."""
    for v in bm.verts:
        v.co = spot(v.co)
    me = bpy.data.meshes.new('part')
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new('part', me)
    bpy.context.scene.collection.objects.link(o)
    me.materials.append(stuff(what))
    o['side'], o['smooth'] = False, 10


def wing():
    """Flat and pointed, with stub wings and an engine under each."""
    box((.2, .3, .02), (0, 1.27, .184), RUBBER, .006, taper=.75)
    # The body: a wedge of plates.
    slab([(0, 1.485), (.062, 1.455), (.098, 1.385), (.088, 1.23), (.05, 1.115), (0, 1.09), (-.05, 1.115), (-.088, 1.23), (-.098, 1.385), (-.062, 1.455)], .05, (0, 0, .218), PAINT, .012, seg=2)
    slab([(.012, 1.45), (.05, 1.428), (.074, 1.375), (.066, 1.27), (.012, 1.24)], .016, (0, 0, .249), PAINT, .005, side=True)
    slab([(.008, 1.222), (.06, 1.25), (.05, 1.17), (.03, 1.135), (.008, 1.13)], .014, (0, 0, .247), PAINT, .004, side=True)
    box((.011, .19, .006), (0, 1.345, .2465), DARK, .001)
    box((.0055, .17, .005), (0, 1.345, .2495), LAMP, .001)
    slab([(.021, 1.425), (.043, 1.412), (.058, 1.378), (.054, 1.34), (.021, 1.34)], .004, (0, 0, .258), DARK, 0, side=True)
    for k in range(4):
        box((.032 - k * .001, .0045, .008), (.038, 1.352 + k * .017, .26), STEEL, .001, (.6, 0, 0), side=True)
    for p in ((.026, 1.262), (.058, 1.3), (.018, 1.145), (.045, 1.232)):
        bolt((p[0], p[1], .2565 if p[1] > 1.255 else .2535), side=True, r=.0035)
    # Stub wings, swept down, in two plates with light along the hind edge.
    t = (0, -.28, 0)
    slab([(.07, 1.425), (.155, 1.352), (.232, 1.2), (.236, 1.13), (.205, 1.165), (.13, 1.225), (.075, 1.25)], .016, (0, 0, .232), PAINT, .004, t, True)
    slab([(.085, 1.385), (.143, 1.335), (.19, 1.24), (.135, 1.265), (.088, 1.285)], .024, (0, 0, .232), PAINT, .004, t, True)
    slab([(.203, 1.158), (.13, 1.2175), (.13, 1.2115), (.2045, 1.1505)], .009, (0, 0, .232), LAMP, 0, t, True)
    slab([(.152, 1.356), (.232, 1.2), (.237, 1.206), (.158, 1.362)], .008, (0, 0, .232), STEEL, .001, t, True)
    # Engines slung under them.
    x, z = .135, .252
    lathe([(0, 1.282), (.012, 1.277), (.024, 1.262), (.034, 1.236), (.038, 1.205), (.038, 1.13), (.034, 1.105), (.026, 1.098)], (x, 0, z), PAINT, 16, side=True)
    lathe([(.0384, 1.2), (.0425, 1.198), (.0425, 1.186), (.0384, 1.184)], (x, 0, z), STEEL, 16, side=True)
    lathe([(.0384, 1.15), (.041, 1.149), (.041, 1.139), (.0384, 1.138)], (x, 0, z), TEAM, 16, side=True)
    nozzle(x, 1.08, z, .043, long=.07)
    tube([(.05, 1.15, .23), (.075, 1.12, .24), (.1, 1.115, .25)], .009, RUBBER, 7, True)
    box((.05, .05, .03), (.08, 1.19, .222), DARK, .004, side=True)
    webbing(.07, 1.41)


PACKS = [twin, turbine, wing]


def node(tree, kind, **o):
    n = tree.nodes.new(kind)
    for k, v in o.items():
        setattr(n, k, v)
    return n


def shade(m, what):
    """What gets baked: 'edges' gives worn edges, grime and streaks in one picture, otherwise the slopes with rounded edges."""
    t = m.node_tree
    t.nodes.clear()
    end = node(t, 'ShaderNodeOutputMaterial')
    im = node(t, 'ShaderNodeTexImage')
    im.image = bpy.data.images['out']
    t.nodes.active = im
    lines = node(t, 'ShaderNodeBevel', samples=8)
    lines.inputs['Radius'].default_value = .0022
    if what != 'edges':
        b = node(t, 'ShaderNodeBsdfDiffuse')
        t.links.new(lines.outputs[0], b.inputs['Normal'])
        if m.name in ('web', 'rubber'):
            w = node(t, 'ShaderNodeTexWave', wave_type='BANDS', bands_direction='Z')
            w.inputs['Scale'].default_value = 110
            u = node(t, 'ShaderNodeBump')
            u.inputs['Distance'].default_value = .0008 if m.name == 'web' else .0004
            t.links.new(node(t, 'ShaderNodeNewGeometry').outputs['Position'], w.inputs['Vector'])
            t.links.new(w.outputs['Fac'], u.inputs['Height'])
            t.links.new(lines.outputs[0], u.inputs['Normal'])
            t.links.new(u.outputs[0], b.inputs['Normal'])
        t.links.new(b.outputs[0], end.inputs[0])
        return
    e = node(t, 'ShaderNodeEmission')
    t.links.new(e.outputs[0], end.inputs[0])
    lines.inputs['Radius'].default_value = .0035
    g = node(t, 'ShaderNodeNewGeometry')
    d = node(t, 'ShaderNodeVectorMath', operation='DOT_PRODUCT')
    t.links.new(lines.outputs[0], d.inputs[0])
    t.links.new(g.outputs['True Normal'], d.inputs[1])
    # Only edges that stick out wear off.
    point = node(t, 'ShaderNodeMath', operation='SUBTRACT')
    point.inputs[0].default_value = 1
    t.links.new(d.outputs['Value'], point.inputs[1])
    noise = lambda scale, stretch, detail=6: (lambda n, v: (setattr(n.inputs['Scale'], 'default_value', scale), setattr(n.inputs['Detail'], 'default_value', detail), setattr(v.inputs['Scale'], 'default_value', stretch), t.links.new(g.outputs['Position'], v.inputs[0]), t.links.new(v.outputs[0], n.inputs['Vector']), n)[-1])(node(t, 'ShaderNodeTexNoise'), node(t, 'ShaderNodeVectorMath', operation='SCALE') if False else node(t, 'ShaderNodeMapping'))
    c = node(t, 'ShaderNodeCombineColor')
    t.links.new(point.outputs[0], c.inputs[0])
    t.links.new(noise(38, (1, 1, 1)).outputs['Fac'], c.inputs[1])
    t.links.new(noise(60, (1, 1, .09)).outputs['Fac'], c.inputs[2])
    t.links.new(c.outputs[0], e.inputs['Color'])


def make(i):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.world = bpy.data.worlds.new('w')
    PACKS[i]()
    dg = bpy.context.evaluated_depsgraph_get()
    halves = {False: [], True: []}
    for o in list(sc.objects):
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
        n = bpy.data.objects.new('m', me)
        sc.collection.objects.link(n)
        for p in me.polygons:
            p.use_smooth = True
        bpy.context.view_layer.objects.active = n
        n.select_set(True)
        me.set_sharp_from_angle(angle=math.radians(o['smooth']))
        n.select_set(False)
        halves[bool(o['side'])].append(n)
        bpy.data.objects.remove(o)
    objs = []
    for side, l in halves.items():
        bpy.ops.object.select_all(action='DESELECT')
        for o in l:
            o.select_set(True)
        bpy.context.view_layer.objects.active = l[0]
        bpy.ops.object.join()
        objs.append(bpy.context.view_layer.objects.active)
    mid, right = objs
    left = right.copy()
    left.data = right.data.copy()
    left.data.transform(Matrix.Diagonal((-1, 1, 1, 1)))
    left.data.flip_normals()
    sc.collection.objects.link(left)
    # A back for them to throw their shadow on.
    bpy.ops.mesh.primitive_cube_add(size=1, location=spot((0, 1.25, .11)))
    body = bpy.context.object
    body.scale = (.34, .13, .62)
    bpy.ops.object.select_all(action='DESELECT')
    # One object to unwrap and bake, the other side only throws shadows.
    for o in (mid, right):
        o.select_set(True)
    bpy.context.view_layer.objects.active = mid
    k = len(mid.data.polygons)
    bpy.ops.object.join()
    both_ = mid
    # Whatever looks at the soldier's back is never seen.
    bm = bmesh.new()
    bm.from_mesh(both_.data)
    mark = bm.faces.layers.int.new('side')
    bm.faces.ensure_lookup_table()
    for n, f in enumerate(bm.faces):
        f[mark] = int(n >= k)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.y > .7 and max(v.co.y for v in f.verts) > -.19 and min(v.co.z for v in f.verts) > 1.08], context='FACES')
    bm.to_mesh(both_.data)
    bm.free()
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(55), island_margin=.003, area_weight=0, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(rotate=True, margin=.0035, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')
    me = both_.data
    me.calc_loop_triangles()
    n, t = len(me.vertices), len(me.loop_triangles)
    co, tv, tl, tm, tp, uv, nor = np.empty(n * 3), np.empty(t * 3, int), np.empty(t * 3, int), np.empty(t, int), np.empty(t, int), np.empty(len(me.loops) * 2), np.empty(len(me.loops) * 3)
    me.vertices.foreach_get('co', co)
    for key, a in (('vertices', tv), ('loops', tl), ('material_index', tm), ('polygon_index', tp)):
        me.loop_triangles.foreach_get(key, a)
    me.uv_layers[0].data.foreach_get('uv', uv)
    me.corner_normals.foreach_get('vector', nor)
    side = np.empty(len(me.polygons), int)
    me.attributes['side'].data.foreach_get('value', side)
    ours = lambda a: np.stack([a.reshape(-1, 3)[:, 0], a.reshape(-1, 3)[:, 2], -a.reshape(-1, 3)[:, 1]], -1)
    names = [STUFFS.index(m.name.split('.')[0]) for m in me.materials]
    np.savez_compressed(f'{OUT}/pack_{i}.npz', co=ours(co), tv=tv.reshape(-1, 3), tl=tl.reshape(-1, 3), stuff=np.array(names)[tm], side=side[tp], uv=uv.reshape(-1, 2), nor=ours(nor))
    print('pack', i, 'triangles', t + int((side[tp] == 1).sum()))
    if 'look' in MORE:
        return look(i, both_, left)
    im = bpy.data.images.new('out', SIZE * 2, SIZE * 2, float_buffer=True)
    im.colorspace_settings.name = 'Non-Color'
    bpy.ops.object.select_all(action='DESELECT')
    both_.select_set(True)
    bpy.context.view_layer.objects.active = both_
    sc.render.bake.margin = 6
    for what, kind, n in (('edges', 'EMIT', 12), ('slopes', 'NORMAL', 12), ('open', 'AO', 48)):
        for m in me.materials:
            shade(m, what)
        sc.cycles.samples = n
        if kind == 'AO':
            sc.world.light_settings.distance = .16
        bpy.ops.object.bake(type=kind)
        a = np.empty(SIZE * SIZE * 16, np.float32)
        im.pixels.foreach_get(a)
        a = a.reshape(SIZE, 2, SIZE, 2, 4).mean((1, 3))[::-1, :, :3]
        np.save(f'{OUT}/pack_{i}_{what}.npy', a.astype(np.float16))
        print('baked', what, a.mean((0, 1)).round(3))


def look(i, a, b):
    """A quick picture to judge the shapes by."""
    sc = bpy.context.scene
    tint = dict(paint=(.12, .14, .1), steel=(.35, .35, .36), rubber=(.02, .02, .02), team=(.05, .3, .9), lamp=(.1, .6, 1), dark=(.02, .02, .022), web=(.06, .06, .045), brass=(.5, .33, .1))
    for m in bpy.data.materials:
        t = m.node_tree
        t.nodes.clear()
        p, e = node(t, 'ShaderNodeBsdfPrincipled'), node(t, 'ShaderNodeOutputMaterial')
        k = m.name.split('.')[0]
        p.inputs['Base Color'].default_value = (*tint[k], 1)
        p.inputs['Roughness'].default_value, p.inputs['Metallic'].default_value = .45, float(k in ('steel', 'brass'))
        if k == 'lamp':
            p.inputs['Emission Color'].default_value, p.inputs['Emission Strength'].default_value = (.1, .5, 1, 1), 3
        t.links.new(p.outputs[0], e.inputs[0])
    w = sc.world
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (.5, .6, .75, 1)
    s = bpy.data.lights.new('s', 'SUN')
    s.energy, s.angle = 4, .1
    so = bpy.data.objects.new('s', s)
    so.rotation_euler = (math.radians(50), 0, math.radians(-35))
    sc.collection.objects.link(so)
    c = bpy.data.cameras.new('c')
    c.lens = 60
    co = bpy.data.objects.new('c', c)
    sc.collection.objects.link(co)
    sc.camera = co
    sc.cycles.samples, sc.cycles.use_denoising = 40, False
    for k, d in enumerate(((0, .15, 1), (.8, .3, .8), (1, 0, .1))):
        d = spot(d).normalized()
        co.location = spot((0, 1.24, .22)) + d * 1.05
        co.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
        sc.render.resolution_x, sc.render.resolution_y = 640, 700
        sc.render.image_settings.file_format, sc.render.filepath = 'JPEG', f'{OUT}/pack_{i}_{k}.jpg'
        bpy.ops.render.render(write_still=True)


for i in [int(a) for a in MORE if a.isdigit()] or range(3):
    make(i)
