"""Makes what can be put on a gun: sights, muzzles, grips, a laser and the loop under a quick magazine. All ours, from plain shapes.

blender -b --factory-startup -t 6 -P tools/kit.py -- - <work folder>
Then tools/kit_sheets.py paints the one sheet they share from what this leaves in the work folder.
As in arsenal.py a gun points to +y with +z up. Lengths here are millimetres. Where each part has its zero:
sights on top of the rail, in its middle; muzzles where the barrel ends, on its axis; grips under the fore end.
"""
import math
import os
import sys

import bpy
import bmesh
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from arsenal import OUT, WORK, Soup, disc, seen, write  # noqa: E402

BLACK, PAINT, STEEL, DARK, RUBBER, TAN, LENS, PLASTIC, WOOD, BRASS = range(10)
# Everything is made twice: once for the player's own hands and once, plainer, for everybody else's.
ROUGH = False
# How fine each part is painted against the others: what is close to the eye gets more.
WEIGHT = dict(reflex=1.5, holo=1.25, scope=1.15, short=.8, suppressor=.75, compensator=1, long=.7, foregrip=.85, quickdraw=.85, laser=1.15, loop=.8)


def thing(verts, faces, kind, smooth=False):
    me = bpy.data.meshes.new('x'); me.from_pydata([tuple(float(c) for c in v) for v in verts], [], [tuple(int(i) for i in f) for f in faces])
    for m in KINDS:
        me.materials.append(m)
    me.polygons.foreach_set('material_index', [kind] * len(me.polygons)); me.polygons.foreach_set('use_smooth', [smooth] * len(me.polygons))
    o = bpy.data.objects.new('x', me); bpy.context.scene.collection.objects.link(o)
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    return o


def round_box(w, l, r, n=3):
    """The outline of a box with round corners, middle at 0."""
    out = []; r = max(r, 1e-3); n = min(n, 1 if n < 5 else 2) if ROUGH else n
    for cx, cy, a0 in ((w / 2 - r, l / 2 - r, 0), (-w / 2 + r, l / 2 - r, 90), (-w / 2 + r, -l / 2 + r, 180), (w / 2 - r, -l / 2 + r, 270)):
        out += [(cx + r * math.cos(math.radians(a0 + 90 * k / n)), cy + r * math.sin(math.radians(a0 + 90 * k / n))) for k in range(n + 1)]
    return out


def loft(rings, kind, smooth=False, ends=True, loop=False):
    """Skin over outlines with the same number of corners. In a `loop` the last one is joined to the first."""
    n = len(rings[0]); v = [p for r in rings for p in r]; f = []; m = len(rings)
    for i in range(m if loop else m - 1):
        j = (i + 1) % m; f += [(i * n + k, i * n + (k + 1) % n, j * n + (k + 1) % n, j * n + k) for k in range(n)]
    if ends:
        f += [tuple(range(n))[::-1], tuple(range((len(rings) - 1) * n, len(rings) * n))]
    return thing(v, f, kind, smooth)


def solid(outline, axis, a, b, kind, edge=0):
    """An outline drawn in the two other axes, pulled from `a` to `b`. `edge` takes that much off both ends' rims."""
    put = dict(x=lambda u, v, t: (t, u, v), y=lambda u, v, t: (u, t, v), z=lambda u, v, t: (u, v, t))[axis]
    edge = 0 if ROUGH else edge; c = np.mean(outline, 0); s = np.ptp(np.array(outline), 0); small = lambda e: [((u - c[0]) * (1 - 2 * e / s[0]) + c[0], (v - c[1]) * (1 - 2 * e / s[1]) + c[1]) for u, v in outline]
    sign = 1 if b > a else -1
    steps = [(a, small(edge)), (a + edge * sign, outline), (b - edge * sign, outline), (b, small(edge))] if edge else [(a, outline), (b, outline)]
    return loft([[put(u, v, t) for u, v in o] for t, o in steps], kind)


def box(x, y, z, kind, edge=.6, r=0):
    """From-to in each axis."""
    w, l = x[1] - x[0], y[1] - y[0]; cx, cy = (x[0] + x[1]) / 2, (y[0] + y[1]) / 2
    return solid([(cx + u, cy + v) for u, v in (round_box(w, l, r) if r else [(w / 2, l / 2), (-w / 2, l / 2), (-w / 2, -l / 2), (w / 2, -l / 2)])], 'z', z[0], z[1], kind, edge)


def plain(profile):
    """A profile without its small steps."""
    out = [profile[0]]
    for i in range(1, len(profile) - 1):
        a, b, c = np.array(out[-1]), np.array(profile[i]), np.array(profile[i + 1]); w = c - a; off = abs(w[0] * (b - a)[1] - w[1] * (b - a)[0]) / (np.hypot(*w) + 1e-9)
        if off > .9:
            out.append(profile[i])
    return out + [profile[-1]]


def turned(profile, kind, n=28, axis='y', at=(0, 0, 0), smooth=True, open_=False, loop=False):
    """A profile of (along, radius) spun about an axis through `at`. A radius of 0 at an end closes it."""
    put = dict(x=lambda a, u, v: (a, u, v), y=lambda a, u, v: (u, a, v), z=lambda a, u, v: (u, v, a))[axis]; rings = []; n = max(6, n // 3) if ROUGH and n > 8 else n
    if ROUGH:
        profile = plain(profile)
    for a, r in profile:
        rings.append([tuple(p + q for p, q in zip(at, put(a, max(r, 1e-4) * math.cos(2 * math.pi * k / n), max(r, 1e-4) * math.sin(2 * math.pi * k / n)))) for k in range(n)])
    return loft(rings, kind, smooth, not open_ and not loop, loop)


def cut(o, *tools, how='DIFFERENCE'):
    for t in tools:
        m = o.modifiers.new('b', 'BOOLEAN'); m.object = t; m.operation = how; m.solver = 'EXACT'; m.material_mode = 'INDEX'
        me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); o.data = me
        bpy.data.objects.remove(t)
    return o


def tilt(o, x=0, y=0, z=0, about=(0, 0, 0)):
    from mathutils import Euler, Matrix, Vector
    a = Vector(about); o.data.transform(Matrix.Translation(a) @ Euler([math.radians(q) for q in (x, y, z)]).to_matrix().to_4x4() @ Matrix.Translation(-a)); return o


def screw(at, axis, r=2.6, out=.9, kind=STEEL, deep=1.4):
    """A bolt with six sides sunk into its head, looking along `axis` ('x', '-x', 'z' ...)."""
    if ROUGH:
        return []
    s = -1 if axis[0] == '-' else 1; a = axis[-1]
    head = turned([(-deep * s, r), (out * .6 * s, r), (out * s, r * .8), (out * s, r * .52), (-.5 * s, r * .46), (-.5 * s, 0)], kind, 12, a, at, False); return [head]


def clamp(l, y=0, w=26, left=True):
    """What holds a sight to the rail: a foot, two jaws, and the nut that pulls them together."""
    out = [box((-w / 2, w / 2), (y - l / 2, y + l / 2), (0, 6.2), BLACK, .7)]
    for s in (-1, 1):
        out.append(solid([(s * 10.4, -3.2), (s * 13.2, -4.6), (s * 14.4, -2.6), (s * 14.4, 3.4), (s * 12.9, 5.2), (s * 11, 5.2)][::s], 'y', y - l / 2 + 1.5, y + l / 2 - 1.5, BLACK, .5))
    side = -1 if left else 1
    out.append(turned([(side * 13.6, 4.2), (side * 17.2, 4.2), (side * 18, 3.4), (side * 18, 1.9), (side * 16.4, 1.7), (side * 16.4, 0)], STEEL, 6, 'x', (0, y, .4), False))
    return out


def narrow(o, y0, y1, half0, half1):
    """Draws the sides of a shape in toward one end: at `y0` it is `half0` wide to each side, from `y1` on `half1` as it was."""
    for v in o.data.vertices:
        if v.co.y < y1:
            v.co.x *= half0 / half1 + (1 - half0 / half1) * max(0, (v.co.y - y0) / (y1 - y0))


def frame(w, h, wall, top, r, cz, y0, y1, kind=BLACK, flare=0, down=0):
    """A window: its opening, the walls round it. The opening grows by `flare` toward the front, so the walls stay thin to the eye."""
    n = 5; outer = [(u, v + cz + (top - wall) / 2) for u, v in round_box(w + wall * 2, h + wall + top, r + wall, n)]
    o = [[(u * (1 + (t > .5) * flare / w), y, v if v > cz else v - down) for u, v in outer] for t, y in ((0, y0 + .7), (1, y1 - .7))]
    c = np.mean(outer, 0); s = lambda ring, y: [((u - c[0]) * .972 + c[0], y, (v - c[1]) * .972 + c[1]) for u, _, v in ring]
    body = loft([s(o[0], y0), o[0], o[1], s(o[1], y1)], kind)
    hole = loft([[(u * k, y, (v) * k + cz) for u, v in round_box(w, h, r, n)] for y, k in ((y0 - 1, 1), (y0, 1), (y1, 1 + flare / w), (y1 + 1, 1 + flare / w))], DARK)
    return cut(body, hole)


def glass(w, h, r, cz, y, n=5):
    """A flat pane that looks back at the eye."""
    q = np.array([(u, y, v + cz) for u, v in round_box(w, h, r, n)]) / 1000; c = np.array([0, y, cz]) / 1000; m = len(q); p = np.array([[c, q[(k + 1) % m], q[k]] for k in range(m)])
    if np.cross(p[0, 1] - p[0, 0], p[0, 2] - p[0, 0])[1] > 0:
        p = p[:, ::-1]
    return Soup(p, np.tile([0., -1, 0.], (m, 3, 1)), np.full((m, 3, 2), .5), np.zeros(m, int), np.full(m, -1))


def pane(c, r, way):
    return disc(np.array(c) / 1000, r / 1000, way)


# ---- the parts. Each gives its shapes, its glass by name, and its marks.
def reflex():
    hc = 33; o = clamp(34, 0)
    # A thin tray on a narrow neck. It ends well before the eye and gets narrower that way: whatever is nearer than the window looks larger than it.
    body = solid([(-16, 12.6), (-17, 14), (-17, 15.4), (-15, 16.8), (17, 18.4), (17, 12), (-10, 12)], 'x', -12.6, 12.6, BLACK, .9)
    cut(body, box((-9, 9), (-13.5, 3), (15, 24), DARK, .8)); narrow(body, -18, 4, 9.6, 12.6)
    neck = solid([(-9, 5.6), (-6, 12.6), (13, 12.6), (16, 5.6)], 'x', -7, 7, BLACK, .8)
    o += [body, neck, frame(32, 24.5, 1.55, 1.9, 7.5, hc, 6, 16, down=2.4)]
    # Short cheeks behind the window keep it from being knocked off.
    for s in (-1, 1):
        o.append(solid([(-9, 16), (-9, 18.4), (-5, 20), (7.5, 36), (7.5, 16)], 'x', s * 15.4, s * 17, BLACK, .4)); o.append(solid([(-6, 13.4), (-6, 17.4), (12, 17.4), (12, 13.4)], 'x', s * 12, s * 16.4, BLACK, .5))
        o += screw((s * 16.9, -4.2, 17.4), 'x' if s > 0 else '-x', 1.5, .4)
    # The lamp that throws the dot forward, and the two keys for its strength.
    o += [box((-3, 3), (-11, -6), (14.6, 17), PLASTIC, .7), turned([(-6.1, 1.3), (-5.7, 1), (-5.9, 0)], LENS, 10, 'y', (0, 0, 15.9))]
    o += [box((-8, -4.8), (-13, -9.4), (14.6, 15.8), RUBBER, .5, 1), box((4.8, 8), (-13, -9.4), (14.6, 15.8), RUBBER, .5, 1)]
    o.append(turned([(6.8, 3.1), (9.6, 3.1), (10.4, 2.4), (10.4, 0)], BLACK, 16, 'x', (0, 3, 9)))
    return o, dict(lens=glass(32, 24.5, 7.5, hc, 11)), dict(eye=(0, -18, hc))


def holo():
    hc = 38; o = clamp(56, 4, 28)
    # Low and narrow at the back, for the same reason. What gives it its shape from the side lies in front of the window.
    body = solid([(-30, 6), (-30, 10.4), (-26, 13), (-6, 18.6), (10, 21), (44, 21), (48, 18), (48, 6)], 'x', -17.2, 17.2, BLACK, 1.2)
    cut(body, box((-9.5, 9.5), (-20, 7), (17, 30), DARK, .5), box((-30, -15.4), (13, 38), (9, 16), DARK, .5), box((15.4, 30), (13, 38), (9, 16), DARK, .5)); narrow(body, -31, 12, 10.5, 17.2)
    o += [body, frame(35.5, 27, 1.8, 2.1, 4.5, hc, 11, 39, flare=7, down=3)]
    # A foot on each side of the hood, bolted on: lower than the window, or it would stand in it.
    for s in (-1, 1):
        o.append(solid([(12, 12), (12, 18.6), (15, 20.6), (35, 20.6), (38, 18.6), (38, 12)], 'x', s * 16.4, s * 19.2, BLACK, .5))
        for y in (17, 33):
            o += screw((s * 19.1, y, 16.4), 'x' if s > 0 else '-x', 2, .5)
    # The battery lies across, in front. Keys at the back, a lever on the left.
    o.append(turned([(-19.4, 0), (-19.4, 6.6), (-18.6, 7.4), (-15, 7.4), (15, 7.4), (18.6, 7.4), (19.4, 6.6), (19.4, 0)], BLACK, 20, 'x', (0, 50.5, 12.6)))
    for x in (-6, 0, 6):
        o.append(box((x - 2.2, x + 2.2), (-31.6, -29), (7, 10), RUBBER, .5, 1))
    o.append(tilt(box((-20.6, -17), (-10, 22), (1.2, 5.2), STEEL, .8, 1.6), z=-2, about=(-19, 16, 0)))
    o += [box((-3.2, 3.2), (-12, -5), (16.4, 19), PLASTIC, .7), turned([(-5.1, 1.3), (-4.9, 1), (-5.1, 0)], LENS, 10, 'y', (0, 0, 17.9))]
    return o, dict(lens=glass(35.9, 27.4, 4.6, hc, 14.5)), dict(eye=(0, -20, hc))


def scope():
    hc = 38.5; n = 20; o = clamp(48, 0, 28); at = (0, 0, hc)
    # What is right before the eye is as round as it can be.
    o.append(turned([(-52, 18.6), (-58.2, 18.8), (-59.4, 19.8), (-59.4, 21.8), (-58, 23), (-50.5, 23), (-49.6, 21.6), (-46, 21.6)], RUBBER, 44, 'y', at, open_=True))
    o.append(turned([(-46.4, 22.3), (-30, 22.3), (-28.6, 21.2), (-22, 18), (30, 18), (36, 19.6), (41, 22), (60, 22), (61.6, 21), (61.6, 19.4), (56, 19.2)], BLACK, n, 'y', at, open_=True))
    # The ring one turns to focus, the block the turrets stand on, and the caps.
    ring = turned([(-41, 23.4), (-40.2, 24.2), (-33.8, 24.2), (-33, 23.4)], BLACK, 20, 'y', at, False); o.append(ring)
    o.append(solid([(u, v + hc) for u, v in round_box(39, 39, 8, 3)], 'y', -12, 16, BLACK, 1.6))
    for axis, way in (('z', (0, 2, hc)), ('x', (0, 2, hc))):
        o.append(turned([(18.5, 9.6), (21.4, 9.6), (22.2, 10.4), (29.4, 10.4), (30.4, 9.4), (30.4, 0)], BLACK, 16, axis, way))
    o.append(turned([(-18.5, 8), (-20.6, 8), (-21.2, 9.4), (-26.4, 9.4), (-27.2, 8.6), (-27.2, 0)], BLACK, 16, 'x', (0, 2, hc)))
    # Two legs with a gap between them carry the tube.
    legs = solid([(-26, 5.6), (-24, 24), (28, 24), (30, 5.6)], 'x', -11, 11, BLACK, 1); cut(legs, box((-20, 20), (-11, 15), (9.5, 17.5), DARK, 0, 0)); o.append(legs)
    for y in (-18, 22):
        o.append(turned([(y - 5, 19.2), (y - 4.4, 19.8), (y + 4.4, 19.8), (y + 5, 19.2)], BLACK, n, 'y', at)); o += screw((-14, y, 25.5), '-x', 2.4, 3.2) + screw((14, y, 25.5), 'x', 2.4, 3.2)
    if ROUGH:
        o += [turned([(-54, 19), (-54, 0)], LENS, n, 'y', at), turned([(57, 19.4), (57.1, 0)], LENS, n, 'y', at)]
    return o, dict(lens=pane((0, -52.4, hc), 18.7, 1), glass=pane((0, 57, hc), 19.3, -1)), dict(eye=(0, -48, hc), front=(0, 60, hc))


def short():
    hc = 37; n = 24; o = clamp(18, -26, 28) + clamp(18, 30, 28); at = (0, 0, hc)
    o.append(turned([(-98, 0), (-98, 16.4), (-99.4, 17.6), (-99.4, 19.6), (-98, 20.6), (-90, 20.6), (-89, 19.8), (-66, 19.8), (-60, 16.5), (-52, 15), (40, 15), (52, 16.2), (74, 21), (100, 21), (101.4, 20), (101.4, 18.4), (97, 18), (97, 0)], BLACK, n, 'y', at))
    o.append(turned([(-82, 21), (-81, 22), (-72, 22), (-71, 21)], BLACK, 20, 'y', at, False)); o.append(solid([(u, v + hc) for u, v in round_box(35, 35, 8, 3)], 'y', -13, 15, BLACK, 1.6))
    for axis in 'zx':
        o.append(turned([(17, 9), (20, 9), (20.6, 10), (28.6, 10), (29.6, 9), (29.6, 0)], BLACK, 18, axis, (0, 1, hc)))
    o.append(turned([(-17, 8), (-19, 8), (-19.6, 9.2), (-24.6, 9.2), (-25.4, 8.4), (-25.4, 0)], BLACK, 20, 'x', (0, 1, hc)))
    for y in (-26, 30):
        o.append(box((-9, 9), (y - 8, y + 8), (5.6, 24), BLACK, .8)); o.append(turned([(y - 8, 16.6), (y - 7.2, 17.4), (y + 7.2, 17.4), (y + 8, 16.6)], BLACK, n, 'y', at))
        for s in (-1, 1):
            o += screw((s * 15.6, y, hc + 7), 'x' if s > 0 else '-x', 2.3, 1.2, deep=3)
    if ROUGH:
        o += [turned([(-98.4, 17), (-98.5, 0)], LENS, n, 'y', at), turned([(100.2, 19), (100.3, 0)], LENS, n, 'y', at)]
    return o, dict(back=pane((0, -98.4, hc), 16.8, 1), glass=pane((0, 98, hc), 18.2, -1)), dict(eye=(0, -70, hc), front=(0, 99, hc))


def suppressor():
    n = 32; o = [turned([(-12, 9), (-12, 14.6), (-11, 15.6), (6, 15.6), (7, 14.6)], STEEL, n)]
    b = turned([(5, 14), (6, 18.2), (8, 19.8), (46, 19.8), (47.2, 18.8), (49.8, 18.8), (51, 19.8), (138, 19.8), (139.2, 18.8), (141.8, 18.8), (143, 19.8), (156, 19.8), (158.4, 17.6), (158.4, 6.5), (152, 5.4), (152, 0)], PAINT, n)
    # Flutes behind the first groove, notches for a wrench in front.
    cut(b, *[tilt(turned([(12, .1), (15, 3.4), (39, 3.4), (42, .1)], DARK, 8, 'y', (0, 0, 21.6)), y=a * 45) for a in range(8)])
    cut(b, *[tilt(box((-2.4, 2.4), (152.5, 162), (14.4, 24), DARK, 0), y=a * 60) for a in range(6)])
    return o + [b], {}, dict(muzzle=(0, 158, 0))


def compensator():
    b = loft([[(u * k, y, v * k) for u, v in round_box(28.6, 28.6, 8, 3)] for y, k in ((2, .86), (4, 1), (64, 1), (66.4, .9))], DARK)
    b.data.polygons.foreach_set('material_index', [BLACK] * len(b.data.polygons))
    cut(b, turned([(1, 8.8), (70, 8.8)], DARK, 20))
    for y in (13, 30, 47):
        cut(b, box((-30, 30), (y, y + 10.5), (-6.4, 6.4), DARK, 0, 2.5))
    cut(b, *[box((-2.6, 2.6), (y, y + 11), (4, 30), DARK, 0) for y in (12.5, 29.5, 46.5)])
    cut(b, *[tilt(turned([(4, 1.9), (30, 1.9)], DARK, 8, 'z', (0, y, 0)), y=a) for y in (25.8, 43) for a in (-32, 32)])
    o = [b, turned([(-12, 8.4), (-12, 13), (-11, 14), (-3, 14), (-2.4, 12.8), (2.6, 12.8)], STEEL, 24)]
    # The bore goes on inside, so one does not look through the ports into nothing.
    o.append(turned([(3, 8.6), (4, 5.4), (12, 5.2), (12.2, 0)], STEEL, 16)); return o, {}, dict(muzzle=(0, 66, 0))


def long():
    n = 24; b = turned([(-4, 9.6), (118, 9.2), (119, 0)], STEEL, n)
    cut(b, *[tilt(turned([(12, .1), (17, 2.7), (100, 2.7), (105, .1)], DARK, 8, 'y', (0, 0, 10.7)), y=a * 60 + 30) for a in range(6)])
    b.data.polygons.foreach_set('material_index', [BLACK if p.material_index == STEEL else DARK for p in b.data.polygons])
    e = turned([(112, 10), (113, 11.4), (122, 11.4), (123, 10.4), (126, 10.4), (127.4, 11.6), (157, 11.6), (158.6, 10.4), (158.6, 6.6), (130, 6), (130, 0)], STEEL, n)
    cut(e, *[tilt(box((-2.2, 2.2), (133, 165), (-1, 20), DARK, 0), y=a * 120 + 60) for a in range(3)])
    return [b, e, turned([(-13, 8), (-13, 12.4), (-12, 13.2), (-3, 13.2), (-2, 11.8), (-2, 9)], STEEL, n)], {}, dict(muzzle=(0, 158, 0))


def rail_foot(l, w=25):
    """What holds a grip under the fore end."""
    o = [box((-w / 2, w / 2), (-l / 2, l / 2), (-9, .5), BLACK, 1)]
    for s in (-1, 1):
        o += screw((s * w / 2, l / 2 - 9, -4.4), 'x' if s > 0 else '-x', 2.6, .8)
    return o


def foregrip():
    rings = []; n = 24
    for z, wx, wy, sh in ((-7, 24, 34, 0), (-12, 23, 31, .4), (-18, 23.6, 29, 1), (-24, 25.4, 30, 1.6), (-34, 26.4, 31.4, 2.4), (-46, 26, 30.6, 3.4), (-58, 25.4, 30.4, 4.4), (-68, 26.6, 32, 5.4), (-74, 28, 34, 6), (-79, 28, 34, 6.4), (-81.5, 25.6, 31, 6.6)):
        rings.append([(math.copysign(abs(math.cos(a)) ** .8, math.cos(a)) * wx / 2, math.copysign(abs(math.sin(a)) ** .8, math.sin(a)) * wy / 2 + sh, z) for a in (2 * math.pi * k / n for k in range(n))])
    g = loft(rings, PAINT, True); cap = turned([(-81, 8), (-83, 7.4), (-83, 0)], RUBBER, 14, 'z', (0, 6.6, 0))
    return rail_foot(42) + [g, cap], {}, dict(fore=(0, 2, -40))


def quickdraw():
    side = [(52, -4), (50, -9), (34, -14.5), (6, -25), (-16, -33.5), (-25, -35), (-31, -32), (-33, -26), (-36, -13), (-40, -4)]
    rings = []
    for x, k in ((-12.6, .86), (-11, .95), (-7.5, 1), (7.5, 1), (11, .95), (12.6, .86)):
        c = np.mean(side, 0); rings.append([(x, (y - c[0]) * k + c[0], (z - c[1]) * k + c[1] if z < -5 else z) for y, z in side])
    g = loft(rings, PAINT, True); cut(g, solid([(-22, -11), (-26, -26), (-20, -28.5), (2, -19.5), (8, -11)], 'x', -30, 30, DARK))
    return [box((-12, 12), (-44, 56), (-6.5, .5), BLACK, 1)] + [g] + screw((-12, 44, -3.2), '-x', 2.4, .7) + screw((12, 44, -3.2), 'x', 2.4, .7), {}, dict(fore=(0, 4, -20))


def laser():
    o = clamp(30, 0, 25); b = solid(round_box(31, 56, 3, 2), 'z', 5.4, 23.4, PAINT, 1.8); cut(b, box((-7, 7), (-22, 4), (21.8, 30), DARK, .3))
    o += [b, solid([(u - 0, v + 13.6) for u, v in round_box(29, 15.6, 3, 2)], 'y', 26, 31.4, BLACK, .8), solid([(u, v + 13.6) for u, v in round_box(28, 15, 3, 2)], 'y', -31, -26, BLACK, .8)]
    # Two windows in front: the beam and a lamp. Dials for the zero on top and at the side.
    for x, r in ((-7.2, 5.2), (7, 4)):
        o.append(turned([(31, r + 1.4), (33.4, r + 1.2), (33.4, r), (32, r - .3)], BLACK, 18, 'y', (x, 0, 13.6), open_=True)); o.append(turned([(32, r - .2), (32.3, 0)], LENS, 18, 'y', (x, 0, 13.6)))
    o += [box((-5.4, 5.4), (-19, -3), (21, 24), RUBBER, .8, 2), turned([(23, 4.6), (25, 4.6), (25.6, 4), (25.6, 0)], STEEL, 14, 'z', (-8.4, 15, 0)), turned([(23, 5.6), (26.4, 5.6), (27, 5), (27, 0)], BLACK, 16, 'z', (6.6, 14, 0))]
    o += screw((-15.4, 14, 13), '-x', 2.8, .8) + screw((15.4, 14, 13), 'x', 2.8, .8) + screw((-15.4, -18, 13), '-x', 1.8, .5) + screw((15.4, -18, 13), 'x', 1.8, .5)
    return o, {}, dict(beam=(-7.2, 34, 13.6))


def loop():
    """A rubber boot over the foot of a magazine, 26 wide and 70 long, with a strap to pull at. The game stretches it to fit."""
    boot = loft([[(u * k, v * k, z) for u, v in round_box(28, 72, 5, 3)] for z, k in ((13, .965), (11.6, 1), (-2.6, 1), (-4, .95))], RUBBER)
    o = [boot]; path = [(-24, -2), (-25, -13), (-20, -23), (-10, -28.6), (0, -30), (10, -28.6), (20, -23), (25, -13), (24, -2)]; rings = []
    for i, (y, z) in enumerate(path):
        a, b = path[max(0, i - 1)], path[min(len(path) - 1, i + 1)]; t = np.array([b[0] - a[0], b[1] - a[1]], float); t /= np.linalg.norm(t); m = np.array([-t[1], t[0]])
        rings.append([(x, y + m[0] * d, z + m[1] * d) for x, d in ((7, -1.1), (7, 1.1), (6.4, 1.7), (-6.4, 1.7), (-7, 1.1), (-7, -1.1), (-6.4, -1.7), (6.4, -1.7))])
    return o + [loft(rings, TAN)], {}, {}


MAKE = dict(reflex=reflex, holo=holo, scope=scope, short=short, suppressor=suppressor, compensator=compensator, long=long, foregrip=foregrip, quickdraw=quickdraw, laser=laser, loop=loop)


def join(name, shapes):
    """One mesh of all shapes, sharp where it bends, and spread out flat."""
    for o in bpy.context.scene.objects:
        o.select_set(o in shapes)
    bpy.context.view_layer.objects.active = shapes[0]; bpy.ops.object.join(); o = bpy.context.view_layer.objects.active; o.name = name
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.01); bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=.01)
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(1), verts=bm.verts, edges=bm.edges, delimit={'MATERIAL'}); bmesh.ops.triangulate(bm, faces=bm.faces)
    for e in bm.edges:
        e.smooth = len(e.link_faces) == 2 and e.calc_face_angle(4) < math.radians(38)
    for f in bm.faces:
        f.smooth = True
    bm.to_mesh(o.data); bm.free(); o.data.transform(__import__('mathutils').Matrix.Scale(.001, 4)); return o


def soup(o):
    me = o.data; me.calc_loop_triangles(); n = len(me.loop_triangles); v = np.empty(n * 3, int); me.loop_triangles.foreach_get('vertices', v); lp = np.empty(n * 3, int); me.loop_triangles.foreach_get('loops', lp)
    co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co); nor = np.empty(len(me.loops) * 3); me.corner_normals.foreach_get('vector', nor); mi = np.empty(n, int); me.loop_triangles.foreach_get('material_index', mi)
    uv = np.full(len(me.loops) * 2, .5)
    if me.uv_layers:
        me.uv_layers[0].data.foreach_get('uv', uv)
    return Soup(co.reshape(-1, 3)[v].reshape(-1, 3, 3), nor.reshape(-1, 3)[lp].reshape(-1, 3, 3), uv.reshape(-1, 2)[lp].reshape(-1, 3, 2), mi, np.zeros(n, int))


def unseen_off(o, **how):
    """Takes off what nobody can see: the insides where two shapes meet."""
    ok = seen(soup(o), 48, **how); bm = bmesh.new(); bm.from_mesh(o.data); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[f for f, k in zip(list(bm.faces), ok) if not k], context='FACES'); bm.to_mesh(o.data); bm.free()


def begin():
    """An empty scene, and a name for each thing a face can be made of."""
    global KINDS
    bpy.ops.wm.read_factory_settings(use_empty=True)
    KINDS = [bpy.data.materials.new(f'k{i}') for i in range(10)]


def unwrap(parts, weight, size):
    """Lays all parts out on one sheet. `weight` says how finely each is painted against the others."""
    for part, o in parts.items():
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; o.data.uv_layers.new(name='u')
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(50), island_margin=0, area_weight=0, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
        s = soup(o); area = np.linalg.norm(np.cross(s.p[:, 1] - s.p[:, 0], s.p[:, 2] - s.p[:, 0]), axis=1).sum(); a, b = s.u[:, 1] - s.u[:, 0], s.u[:, 2] - s.u[:, 0]; flat = abs(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]).sum()
        k = math.sqrt(area / flat) * 3 * weight.get(part, 1); uv = np.empty(len(o.data.loops) * 2); o.data.uv_layers[0].data.foreach_get('uv', uv); o.data.uv_layers[0].data.foreach_set('uv', (uv * k).astype('f4'))
    bpy.ops.object.select_all(action='SELECT'); bpy.context.view_layer.objects.active = next(iter(parts.values()))
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=.0016 if size > 1000 else .003, shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT')


def bake(parts, name, size, samples=24, round_=.0007):
    """The shade in the corners of what stands together, and edges rounder than the shapes have them."""
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples; sc.render.bake.margin = 6; sc.render.bake.use_clear = False
    for what, kind in (('ao', 'AO'), ('nor', 'NORMAL')):
        img = bpy.data.images.new(what, size, size, float_buffer=True); img.colorspace_settings.name = 'Non-Color'; img.generated_color = (1, 1, 1, 1) if what == 'ao' else (.5, .5, 1, 1)
        for m in KINDS:
            m.use_nodes = True; t = m.node_tree; t.nodes.clear(); out = t.nodes.new('ShaderNodeOutputMaterial'); d = t.nodes.new('ShaderNodeBsdfDiffuse'); t.links.new(d.outputs[0], out.inputs[0]); i = t.nodes.new('ShaderNodeTexImage'); i.image = img; t.nodes.active = i
            if what == 'nor':
                b = t.nodes.new('ShaderNodeBevel'); b.samples = 8; b.inputs['Radius'].default_value = round_; t.links.new(b.outputs[0], d.inputs['Normal'])
        world = bpy.data.worlds.get('w') or bpy.data.worlds.new('w'); world.light_settings.distance = .03; sc.world = world
        for o in parts.values():
            bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.bake(type=kind)
        a = np.empty(size * size * 4, 'f4'); img.pixels.foreach_get(a); np.save(f'{WORK}/{name}_{what}.npy', a.reshape(size, size, 4)[::-1, :, :3])


def leave(soups, name, size):
    """What the painter needs to know."""
    np.savez(f'{WORK}/{name}.npz', size=size, **{f'{k}.{a}': getattr(s, a) for k, s in soups.items() for a in ('p', 'n', 'u', 'slot')})


def everything(name, size):
    """All parts on one sheet."""
    begin(); parts, more, marks = {}, {}, {}
    for part, f in MAKE.items():
        shapes, glasses, at = f(); o = join(part, shapes); full = len(o.data.polygons); unseen_off(o); parts[part] = o
        more.update({f'{part}.{k}': g for k, g in glasses.items()}); marks.update({f'{part}.{k}': [v[0] / 1000, v[2] / 1000, -v[1] / 1000] for k, v in at.items()}); print('PART', part, full, '->', len(o.data.polygons))
    unwrap(parts, WEIGHT, size)
    for i, o in enumerate(parts.values()):
        o.location.x = i
    bake(parts, name, size); soups = {k: soup(o) for k, o in parts.items()}; leave(soups, name, size)
    write(f'{OUT}/{name}.glb', {**soups, **({} if ROUGH else more)}, marks, {}, {})


if __name__ == '__main__':
    everything('kit', 2048); ROUGH = True; everything('kit_far', 512)
