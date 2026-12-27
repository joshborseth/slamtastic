"""Step 4c. Builds what goes on the back - radio, breacher, medic and assault pack - and bakes their edges, shadows and slopes. All of it is made here.

blender -b --factory-startup -t 6 -P tools/soldiers/backs.py -- <scratch folder> [which] [look]
"""
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

OUT, *MORE = sys.argv[sys.argv.index('--') + 1:]
CLOTH, PAINT, STEEL, RUBBER, TEAM, LAMP, DARK, WEB, TAN, MARK = range(10)
STUFFS = ['cloth', 'paint', 'steel', 'rubber', 'team', 'lamp', 'dark', 'web', 'tan', 'mark']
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


def tube(points, r, what=RUBBER, n=7, side=False, steps=4, flat=1., lie=None):
    """A hose through points, softly bent. `flat` makes a strap of it, as wide as it is along `lie`."""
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
        x = (V(lie) - d * d.dot(V(lie))).normalized() if lie else d.cross(up).normalized()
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


def bag(size, at, what=CLOTH, round=.32, bulge=0., taper=1., n=9, side=False, crease=.0022):
    """Something sewn and filled: a box with soft corners that swells in the middle and creases. `taper`: how wide the top is against the bottom."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=2)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=n, use_grid_fill=True)
    for v in bm.verts:
        q = v.co.copy()
        x, y, z = q
        ball = V((x * math.sqrt(1 - y * y / 2 - z * z / 2 + y * y * z * z / 3), y * math.sqrt(1 - x * x / 2 - z * z / 2 + x * x * z * z / 3), z * math.sqrt(1 - y * y / 2 - x * x / 2 + y * y * x * x / 3)))
        p = q.lerp(ball, round)
        c = V((p.x * size[0] / 2, p.y * size[1] / 2, p.z * size[2] / 2))
        c.x *= 1 + (taper - 1) * (y + 1) / 2
        c.z += bulge * (1 - x * x) * (1 - y * y) * (z > 0)
        a, b = (c.x + at[0]) * 61 + at[1] * 90, (c.y + at[1]) * 47 + at[2] * 70
        c += ball * crease * (math.sin(a + 1.7 * math.sin(b)) + .6 * math.sin(2.3 * b + 1.3 * math.sin(1.7 * a)))
        v.co = c + V(at)
    return add(bm, what, 0, side, smooth=70)


def strap(points, wide=.011, what=WEB, side=False, lie=(1, 0, 0)):
    return tube(points, wide, what, 6, side, 4, .16, lie)


def buckle(at, size=(.03, .02, .009), turn=(0, 0, 0), side=False):
    box(size, at, DARK, .002, turn, side)
    box((size[0] * .55, size[1] * .4, size[2] + .002), at, DARK, .001, turn, side)


def webbing(x, y):
    """What holds it to the vest."""
    tube([(x, y - .05, .194), (x + .004, y, .19), (x + .014, y + .062, .152), (x + .018, y + .082, .098)], .019, WEB, 6, True, 4, .2)
    box((.044, .024, .012), (x + .006, y + .012, .19), DARK, .002, (-.35, 0, 0), side=True)


def radio():
    """A set in its pouch: the panel looks out at the top, with a whip, a short aerial and a handset on a coiled lead."""
    bag((.235, .29, .088), (0, 1.232, .222), bulge=.008)
    box((.206, .078, .068), (0, 1.402, .224), PAINT, .006, seg=2)
    box((.19, .056, .006), (0, 1.405, .2585), DARK, .0015)
    for x, r in ((-.074, .013), (-.04, .0105), (.074, .0105)):
        lathe([(r, 0), (r, .010), (r * .82, .013), (0, .013)], (x, 1.399, .261), DARK, 12, 'z')
        box((.003, r * 1.5, .003), (x, 1.399 + r * .2, .2745), MARK, 0)
    box((.056, .03, .004), (.017, 1.409, .2625), PAINT, .001)
    box((.046, .02, .003), (.017, 1.409, .264), LAMP, 0)
    # A guard over the panel, so nothing gets knocked off it.
    for s in (-1, 1):
        tube([(s * .1, 1.36, .25), (s * .1, 1.374, .284), (s * .1, 1.43, .284), (s * .1, 1.442, .25)], .0045, STEEL, 7, False, 3)
    # Whip on a goose neck, and the short one.
    tube([(.082, 1.44, .222), (.083, 1.47, .224), (.087, 1.5, .23)], .0085, RUBBER, 8, False, 3)
    tube([(.087, 1.5, .23), (.093, 1.58, .243), (.101, 1.67, .262), (.111, 1.755, .288)], .0032, DARK, 6, False, 3)
    lathe([(.0125, 1.44), (.0125, 1.455), (.009, 1.458), (.0095, 1.53), (.0085, 1.562), (0, 1.566)], (-.082, 0, .222), RUBBER, 10)
    # The handset hangs at the side, its lead goes round and round.
    tube([(-.133, 1.392, .236), (-.139, 1.34, .247), (-.139, 1.29, .247), (-.134, 1.24, .236)], .0125, DARK, 8, False, 3)
    for y in (1.392, 1.24):
        lathe([(0, .02), (.02, .017), (.021, .004), (.018, -.004), (0, -.005)], (-.128, y, .232), DARK, 12, 'x')
    k = [(-.116 + .017 * math.sin(t * 1.25), 1.215 - .004 * t + (t > 24) * (t - 24) * .0046, .268 + .011 * math.cos(t * 1.25)) for t in range(0, 36)]
    tube(k, .0032, RUBBER, 5, False, 2)
    # Pouch: pocket, flap, straps.
    bag((.155, .12, .034), (0, 1.17, .276), bulge=.006, n=7)
    bag((.162, .04, .02), (0, 1.228, .288), round=.25, n=6, crease=.001)
    for s in (-1, 1):
        strap([(s * .092, 1.36, .262), (s * .092, 1.3, .271), (s * .092, 1.2, .271), (s * .092, 1.105, .258)])
        buckle((s * .092, 1.33, .272))
    bag((.05, .13, .062), (.138, 1.17, .215), n=6)
    bag((.052, .03, .064), (.138, 1.238, .216), n=5, round=.25, crease=.001)
    box((.1, .02, .003), (0, 1.29, .2755), TEAM, .001)
    webbing(.075, 1.41)


def breacher():
    """Bolt cutters, a pry bar with a fork, frame charges and a reel of cord on a stiff panel."""
    box((.225, .335, .016), (0, 1.25, .188), CLOTH, .006, seg=2)
    for y in (1.12, 1.17, 1.22, 1.27, 1.32, 1.37):
        box((.2, .023, .0035), (0, y, .1975), WEB, .001)
    # Bolt cutters: jaws up.
    x, z = .071, .222
    for s in (-1, 1):
        tube([(x + s * .009, 1.33, z), (x + s * .021, 1.285, z), (x + s * .019, 1.19, z), (x + s * .012, 1.09, z)], .0085, STEEL, 8, False, 4)
        tube([(x + s * .0125, 1.125, z), (x + s * .011, 1.07, z), (x + s * .010, 1.015, z)], .0125, RUBBER, 9, False, 3)
        slab([(x + s * .002, 1.47), (x + s * .012, 1.462), (x + s * .029, 1.42), (x + s * .027, 1.375), (x + s * .012, 1.345), (x + s * .002, 1.36), (x + s * .004, 1.4), (x + s * .010, 1.425)], .016, (0, 0, z), STEEL, .002)
        bolt((x + s * .016, 1.368, z + .008), r=.0055)
    box((.05, .042, .011), (x, 1.325, z), PAINT, .003)
    for s in (-1, 1):
        bolt((x + s * .015, 1.325, z + .0055), r=.005)
    # The bar: pick and blade at the top, a fork at the bottom.
    x = -.073
    lathe([(0, 1.468), (.0115, 1.466), (.0115, 1.08), (.014, 1.074), (.014, 1.05), (0, 1.048)], (x, 0, z), PAINT, 10)
    box((.03, .034, .03), (x, 1.462, z), STEEL, .004)
    lathe([(.012, 0), (.0095, .03), (.004, .062), (0, .066)], (x, 1.462, z + .008), STEEL, 9, 'z', turn=(.45, 0, 0))
    slab([(x + .012, 1.474), (x + .062, 1.482), (x + .066, 1.464), (x + .06, 1.446), (x + .012, 1.45)], .011, (0, 0, z), STEEL, .002)
    for s in (-1, 1):
        slab([(x + s * .003, 1.062), (x + s * .015, 1.056), (x + s * .017, 1.0), (x + s * .010, .985), (x + s * .005, 1.03)], .012, (0, 0, z), STEEL, .002)
    lathe([(.0135, 1.3), (.0145, 1.297), (.0145, 1.203), (.0135, 1.2)], (x, 0, z), RUBBER, 10)
    # Charges between them, each with its lead, and the reel.
    for k, y in enumerate((1.395, 1.342, 1.289)):
        box((.066, .044, .024), (0, y, .212), TAN, .004, seg=2)
        box((.05, .012, .004), (0, y - .004, .2255), MARK if k == 1 else DARK, .001)
        tube([(.024, y + .012, .224), (.034, y - .012, .234), (.03, y - .04, .23), (.02, y - .05, .222)], .0024, DARK, 5, False, 3)
    for r, w in ((.05, .008), (.043, .012), (.036, .009)):
        lathe([(r + .005 * math.cos(a), w + .006 * math.sin(a)) for a in (k / 6 * 2 * math.pi for k in range(7))], (0, 1.165, .208), TAN, 20, 'z')
    lathe([(.028, .0), (.028, .014), (.012, .016), (0, .016)], (0, 1.165, .204), DARK, 16, 'z')
    # Two straps over everything.
    for y in (1.255, 1.415):
        strap([(-.112, y, .2), (-.094, y, .234), (-.05, y, .242), (0, y, .238), (.05, y, .242), (.094, y, .234), (.112, y, .2)], .0105, lie=(0, 1, 0))
        buckle((.02, y, .243))
    for s in (-1, 1):
        bag((.05, .1, .055), (s * .138, 1.18, .2), n=6)
        bag((.052, .026, .057), (s * .138, 1.232, .201), n=5, round=.25, crease=.001)
    box((.1, .022, .003), (0, 1.443, .199), TEAM, .001)
    box((.024, .012, .008), (0, 1.468, .195), LAMP, .002)
    webbing(.075, 1.41)


def medic():
    """A square bag that opens like a book, with a cross on it, a rolled blanket under it and tourniquets at hand."""
    bag((.25, .245, .096), (0, 1.27, .224), bulge=.006, round=.24)
    bag((.256, .062, .1), (0, 1.378, .224), round=.3, n=8, crease=.0016)
    # The zip all round it.
    tube([(-.1, 1.405, .224), (-.126, 1.36, .224), (-.127, 1.2, .224), (-.1, 1.152, .224)], .0035, DARK, 5, False, 4)
    tube([(.1, 1.405, .224), (.126, 1.36, .224), (.127, 1.2, .224), (.1, 1.152, .224)], .0035, DARK, 5, False, 4)
    box((.092, .092, .004), (0, 1.296, .2795), DARK, .0015)
    box((.064, .022, .003), (0, 1.296, .2825), MARK, .0005)
    box((.022, .064, .003), (0, 1.296, .2826), MARK, .0005)
    bag((.18, .066, .026), (0, 1.196, .276), n=6, bulge=.004)
    strap([(-.085, 1.229, .286), (0, 1.229, .291), (.085, 1.229, .286)], .006, DARK, lie=(0, 1, 0))
    # The roll, with its end wound up.
    r = .041
    lathe([(0, -.128), (.012, -.13), (.013, -.126), (.024, -.13), (.025, -.126), (.036, -.129), (r, -.122), (r + .001, -.06), (r - .001, 0), (r + .001, .06), (r, .122), (.036, .129), (.025, .126), (.024, .13), (.013, .126), (.012, .13), (0, .128)], (0, 1.103, .222), TAN, 18, 'x')
    for s in (-1, 1):
        lathe([(r + .001, -.011), (r + .0045, -.01), (r + .0045, .01), (r + .001, .011)], (s * .078, 1.103, .222), WEB, 18, 'x')
        buckle((s * .078, 1.103, .2685))
        strap([(s * .078, 1.145, .24), (s * .078, 1.175, .262), (s * .1, 1.23, .276), (s * .1, 1.34, .276), (s * .1, 1.4, .252)], .009)
    # Tourniquets, ready to pull.
    for y in (1.33, 1.23):
        box((.012, .062, .05), (.136, y, .222), DARK, .004, side=True, seg=2)
        box((.006, .03, .054), (.142, y, .222), MARK if y > 1.3 else TAN, .001, side=True)
        lathe([(0, -.036), (.0042, -.035), (.0042, .035), (0, .036)], (.147, y, .224), DARK, 8, side=True)
    box((.1, .02, .003), (0, 1.375, .2745), TEAM, .001)
    tube([(-.03, 1.408, .215), (-.026, 1.432, .215), (.026, 1.432, .215), (.03, 1.408, .215)], .0065, WEB, 6, False, 3)
    webbing(.075, 1.41)


def assault():
    """Three days on the back: a tall pack, two pockets, straps that pull it flat, a bottle."""
    bag((.252, .37, .1), (0, 1.262, .226), bulge=.006, taper=.9, n=11)
    bag((.198, .165, .044), (0, 1.172, .284), bulge=.006, n=8)
    bag((.17, .085, .03), (0, 1.335, .28), bulge=.004, n=7)
    for y in (1.122, 1.152, 1.182):
        box((.165, .017, .006), (0, y, .3165 - abs(y - 1.165) * .07), WEB, .0008)
    tube([(-.094, 1.236, .29), (-.05, 1.25, .299), (.05, 1.25, .299), (.094, 1.236, .29)], .003, DARK, 5, False, 3)
    tube([(-.078, 1.366, .283), (-.04, 1.376, .29), (.04, 1.376, .29), (.078, 1.366, .283)], .003, DARK, 5, False, 3)
    # Straps that pull it flat.
    for y, x, z in ((1.4, .114, .262), (1.27, .127, .283), (1.13, .130, .283)):
        strap([(x - .004, y, .195), (x + .002, y, .235), (x - .012, y, z - .004), (.084, y, z + .006)], .0095, WEB, True, (0, 1, 0))
        buckle((x + .001, y, .238), (.009, .022, .026), side=True)
    tube([(-.034, 1.438, .212), (-.03, 1.468, .21), (.03, 1.468, .21), (.034, 1.438, .212)], .0075, WEB, 6, False, 3)
    # A bottle in the side pocket, and a light stick on the other side.
    lathe([(0, 1.115), (.026, 1.117), (.031, 1.125), (.031, 1.25), (.027, 1.268), (.017, 1.275), (.017, 1.281), (.02, 1.282), (.02, 1.302), (.017, 1.305), (0, 1.306)], (.146, 0, .213), DARK, 14)
    bag((.066, .11, .068), (.147, 1.148, .213), n=6, round=.4, crease=.0012)
    bag((.045, .15, .06), (-.142, 1.17, .213), n=6)
    lathe([(0, 1.262), (.0052, 1.263), (.0052, 1.33), (.003, 1.334), (0, 1.335)], (-.137, 0, .243), LAMP, 8)
    box((.075, .03, .008), (0, 1.335, .304), TEAM, .001)
    webbing(.075, 1.41)


PACKS = [radio, breacher, medic, assault]
# These two share one tile, side by side.
HALF = (2, 3)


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
        if m.name in ('cloth', 'tan'):
            # Creases and pulled seams, and a coarse weave.
            up = lines.outputs[0]
            for scale, deep, stretch in ((16, .0035, (1, 1, 1.6)), (55, .0009, (1, 1, 1)), (420, .00035, (1, 1, 1))):
                v, w, u = node(t, 'ShaderNodeMapping'), node(t, 'ShaderNodeTexNoise'), node(t, 'ShaderNodeBump')
                v.inputs['Scale'].default_value, w.inputs['Scale'].default_value, w.inputs['Detail'].default_value, u.inputs['Distance'].default_value = stretch, scale, 3, deep
                t.links.new(node(t, 'ShaderNodeNewGeometry').outputs['Position'], v.inputs['Vector'])
                t.links.new(v.outputs[0], w.inputs['Vector'])
                t.links.new(w.outputs['Fac'], u.inputs['Height'])
                t.links.new(up, u.inputs['Normal'])
                up = u.outputs[0]
            t.links.new(up, b.inputs['Normal'])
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
    if i in HALF:
        # Laid out twice as wide, so that nothing is distorted once the picture is squeezed to half its width.
        bpy.ops.object.mode_set(mode='OBJECT')
        for l in both_.data.uv_layers[0].data:
            l.uv.x *= 2
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.select_all(action='SELECT')
        bpy.ops.uv.pack_islands(rotate=False, margin=.0035, shape_method='CONCAVE')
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
    bpy.ops.object.select_all(action='DESELECT')
    both_.select_set(True)
    bpy.context.view_layer.objects.active = both_
    for what, kind, n, ss in (('edges', 'EMIT', 8, 2), ('slopes', 'NORMAL', 8, 2), ('open', 'AO', 24, 1)):
        dest = f'{OUT}/pack_{i}_{what}.npy'
        if os.path.exists(dest) and 'redo' not in MORE:
            continue
        im = bpy.data.images.get('out')
        if im:
            bpy.data.images.remove(im)
        im = bpy.data.images.new('out', SIZE * ss, SIZE * ss, float_buffer=True)
        im.colorspace_settings.name = 'Non-Color'
        sc.render.bake.margin = 3 * ss
        for m in me.materials:
            shade(m, what)
        sc.cycles.samples = n
        if kind == 'AO':
            sc.world.light_settings.distance = .16
        bpy.ops.object.bake(type=kind)
        a = np.empty(SIZE * SIZE * ss * ss * 4, np.float32)
        im.pixels.foreach_get(a)
        a = (a.reshape(SIZE, ss, SIZE, ss, 4).mean((1, 3)) if ss > 1 else a.reshape(SIZE, SIZE, 4))[::-1, :, :3]
        np.save(dest, a.astype(np.float16))
        print('baked', what, a.mean((0, 1)).round(3))


def look(i, a, b):
    """A quick picture to judge the shapes by."""
    sc = bpy.context.scene
    tint = dict(cloth=(.1, .115, .08), tan=(.27, .2, .11), mark=(.6, .6, .56), paint=(.07, .08, .06), steel=(.35, .35, .36), rubber=(.02, .02, .02), team=(.05, .3, .9), lamp=(.1, .6, 1), dark=(.02, .02, .022), web=(.06, .06, .045))
    for m in bpy.data.materials:
        t = m.node_tree
        t.nodes.clear()
        p, e = node(t, 'ShaderNodeBsdfPrincipled'), node(t, 'ShaderNodeOutputMaterial')
        k = m.name.split('.')[0]
        p.inputs['Base Color'].default_value = (*tint[k], 1)
        p.inputs['Roughness'].default_value, p.inputs['Metallic'].default_value = .45, float(k == 'steel')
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
    sc.cycles.samples, sc.cycles.use_denoising = 12, False
    for k, d in enumerate(((0, .15, 1), (.8, .3, .8), (1, 0, .1))):
        d = spot(d).normalized()
        co.location = spot((0, 1.24, .22)) + d * 1.05
        co.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
        sc.render.resolution_x, sc.render.resolution_y = 480, 525
        sc.render.image_settings.file_format, sc.render.filepath = 'JPEG', f'{OUT}/pack_{i}_{k}.jpg'
        bpy.ops.render.render(write_still=True)


for i in [int(a) for a in MORE if a.isdigit()] or range(4):
    make(i)
