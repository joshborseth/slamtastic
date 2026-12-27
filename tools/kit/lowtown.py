"""Lowtown's street: the railway and its train, the footbridge, the stalls of the night market and whatever stands between them.

blender -b --factory-startup -P tools/kit/lowtown.py -- [name ...]
"""
import math
import os
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import Kit, STORE, V, lin, main  # noqa: E402

TINT, WHITE, DARK, BLACK = 0xffffff, 0xe9e4d8, 0x2a3034, 0x131517
STEEL, IRON, BRASS, ZINC = 0x8fb0a8, 0x4c585c, 0xc79a4a, 0xb4bcbe
TEAL, MAGENTA, WARM, COLD, GOLD, RED, GREEN, BLUE = 0x18d2c0, 0xff2f92, 0xffb060, 0xd8e8ff, 0xffc43a, 0xff4030, 0x4cf08a, 0x3a8cff
# Light that glows and does not dazzle: a lit pane, a lit board behind letters.
dim = lambda c, k: sum(int(((c >> s) & 255) * k) << s for s in (16, 8, 0))
FONTS = {'block': 'Bungee-Regular.ttf', 'script': 'Pacifico-Regular.ttf', 'round': 'Righteous-Regular.ttf'}


TALL = {}
# Neon is bent from one tube a stroke: each letter as lines on a field one wide and one high.
_O, _P = [(.25, 1), (.75, 1), (1, .78), (1, .22), (.75, 0), (.25, 0), (0, .22), (0, .78), (.25, 1)], [(0, 0), (0, 1), (.75, 1), (1, .85), (1, .62), (.75, .46), (0, .46)]
STROKES = {
    'A': [[(0, 0), (.5, 1), (1, 0)], [(.2, .38), (.8, .38)]], 'B': [[(0, 0), (0, 1), (.7, 1), (.95, .85), (.95, .65), (.7, .52), (0, .52)], [(.7, .52), (1, .38), (1, .15), (.75, 0), (0, 0)]],
    'C': [[(1, .8), (.8, 1), (.25, 1), (0, .8), (0, .2), (.25, 0), (.8, 0), (1, .2)]], 'E': [[(1, 1), (0, 1), (0, 0), (1, 0)], [(0, .52), (.8, .52)]],
    'G': [[(1, .82), (.8, 1), (.25, 1), (0, .8), (0, .2), (.25, 0), (.75, 0), (1, .2), (1, .48), (.6, .48)]], 'H': [[(0, 0), (0, 1)], [(1, 0), (1, 1)], [(0, .52), (1, .52)]],
    'I': [[(.5, 0), (.5, 1)]], 'K': [[(0, 0), (0, 1)], [(1, 1), (.05, .45)], [(.3, .6), (1, 0)]], 'L': [[(0, 1), (0, 0), (1, 0)]], 'M': [[(0, 0), (0, 1), (.5, .4), (1, 1), (1, 0)]],
    'N': [[(0, 0), (0, 1), (1, 0), (1, 1)]], 'O': [_O], 'P': [_P], 'R': [_P, [(.5, .46), (1, 0)]], 'S': [[(1, .82), (.8, 1), (.25, 1), (0, .82), (0, .66), (.2, .54), (.8, .46), (1, .34), (1, .18), (.75, 0), (.2, 0), (0, .18)]],
    'T': [[(0, 1), (1, 1)], [(.5, 1), (.5, 0)]], 'U': [[(0, 1), (0, .22), (.25, 0), (.75, 0), (1, .22), (1, 1)]], 'W': [[(0, 1), (.25, 0), (.5, .7), (.75, 0), (1, 1)]], 'Y': [[(0, 1), (.5, .5), (1, 1)], [(.5, .5), (.5, 0)]],
}


def neon(k, text, high, x, y, z, yaw=0, col=WHITE, r=0.018, wide=0.62, n=5):
    """Letters of glass tube, centred on a place, that face +z before the turn."""
    step = high * wide
    size = lambda c: step * (0.25 if c == 'I' else 0.7 if c == ' ' else 1)
    gap = high * 0.26
    at = -(sum(size(c) + gap for c in text) - gap) / 2
    with k.at(x, y, z, yaw):
        for c in text:
            for line in STROKES.get(c, ()):
                k.tube('lamp', [(at + (u if c != 'I' else 0.5) * size(c), (v - 0.5) * high, 0) for u, v in line], r, col, n, 1)
            at += size(c) + gap


def words(k, text, high, x, y, z, yaw=0, col=WHITE, mat='lamp', font='block', out=0.004, deep=0, wide=1.0, steps=2, whole=0.9, space=1.0, down=False):
    """Letters in one of the signs' own types, centred on a place, that face +z before the turn. `deep` makes them solid, `down` sets them one under the other."""
    if down:
        for i, c in enumerate(text):
            words(k, c, high, x, y - (i - (len(text) - 1) / 2) * high * 1.12, z, yaw, col, mat, font, out, deep, wide, steps, whole)
        return
    f = bpy.data.fonts.get(font) or bpy.data.fonts.load(f'{STORE}/fonts/{FONTS[font]}')
    f.name = font
    if font not in TALL:
        # `high` is how high a capital stands, whatever a type's own idea of size is.
        TALL[font] = 1
        tall = outline('N', f, 1, 1, 0, 1)
        TALL[font] = max(v.co.y for v in tall.vertices) - min(v.co.y for v in tall.vertices)
    me = outline(text, f, high / TALL[font], steps, deep, space)
    ys = [v.co.y for v in me.vertices]
    mid = (min(ys) + max(ys)) / 2
    back = [p for p in me.polygons if not deep or p.normal.z > -0.5]
    with k.at(x, y, z, yaw):
        k.mesh(mat, [(v.co.x * wide, v.co.y - mid, v.co.z + deep / 2 + out) for v in me.vertices], [tuple(p.vertices) for p in back], col, whole)


def outline(text, f, size, steps, deep, space):
    c = bpy.data.curves.new('t', 'FONT')
    c.body, c.size, c.align_x, c.resolution_u, c.font, c.extrude, c.space_character = text, size, 'CENTER', steps, f, deep / 2, space
    o = bpy.data.objects.new('t', c)
    bpy.context.scene.collection.objects.link(o)
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    return me


def tube(k, pts, col, r=0.016, closed=False, n=5):
    """A neon tube along points."""
    k.tube('lamp', pts, r, col, n, 1, True, closed)


def ring(cx, cy, r, z=0.0, n=20, a0=0.0, a1=math.tau, rx=None):
    return [(cx + math.cos(a0 + (a1 - a0) * i / n) * (rx or r), cy + math.sin(a0 + (a1 - a0) * i / n) * r, z) for i in range(n + (0 if abs(a1 - a0 - math.tau) < 1e-6 else 1))]


def ball(k, mat, x, y, z, r, col, n=8, rows=5, flat=1.0, whole=None):
    k.lathe(mat, [(max(1e-4, math.sin(i / rows * math.pi) * r), y - math.cos(i / rows * math.pi) * r * flat) for i in range(rows + 1)], col, n, whole, x, z)


def bulb(k, x, y, z, r, col):
    """A bulb that hangs from y in its black socket."""
    k.lathe('plain', [(r * 0.42, y - r * 0.55), (r * 0.42, y - r * 0.1), (r * 0.2, y + r * 0.1)], BLACK, 8, None, x, z)
    k.lathe('lamp', [(0.001, y - r * 2.7), (r * 0.6, y - r * 2.5), (r, y - r * 1.75), (r * 0.85, y - r * 1.15), (r * 0.4, y - r * 0.55)], col, 12, None, x, z)


def framed(k, mat, x0, y0, x1, y1, z, w, deep, col, soft=0.006, whole=None):
    """A frame around an opening, standing out of the plane at z."""
    for a, b, c, d in ((x0 - w, y1, x1 + w, y1 + w), (x0 - w, y0 - w, x1 + w, y0), (x0 - w, y0, x0, y1), (x1, y0, x1 + w, y1)):
        k.box(mat, a, b, z, c, d, z + deep, col, soft, whole)


# ---- The railway ----
def lt_span():
    """Seven metres of the railway: two plate girders, cross beams under a concrete deck, a parapet. Along x, its middle at 0, 7.6 above the street."""
    k = Kit(901)
    k.light = True
    k.whole = 0.78
    for s in (-1, 1):
        z0, z1 = s * 3.98, s * 4.06
        k.box('worn', -3.5, 7.66, z0, 3.5, 8.76, z1, TINT, skip='lr')
        for y in (7.6, 8.74):
            k.box('worn', -3.5, y, s * 3.84, 3.5, y + 0.07, s * 4.2, TINT, skip='lr')
        for i in range(8):
            x = -3.5 + 0.4375 + i * 0.875
            for a, b in ((4.06, 4.17), (3.87, 3.98)):
                k.box('worn', x - 0.03, 7.67, s * a, x + 0.03, 8.74, s * b, TINT)
        k.bolts('worn', [((-3.35 + i * 0.35, y, s * 4.06), (0, 0, s)) for i in range(20) for y in (7.8, 8.6)], 0.024, TINT)
        # The parapet, and the cables that run along its foot.
        for x in (-2.6, -0.87, 0.87, 2.6):
            k.box('worn', x - 0.035, 8.8, s * 4.0, x + 0.035, 9.95, s * 4.08, IRON)
        k.box('corrugated', -3.5, 8.95, s * 4.02, 3.5, 9.85, s * 4.05, 0x7f9a98, skip='lr')
        k.tube('worn', [(-3.5, 7.52, s * 3.3), (3.5, 7.52, s * 3.3)], 0.05, 0x9aa4a6, 7, caps=False)
        k.tube('worn', [(-3.5, 7.5, s * 3.05), (3.5, 7.5, s * 3.05)], 0.032, 0xb0552a, 6, caps=False)
    for i in range(4):
        x = -2.625 + i * 1.75
        k.box('worn', x - 0.025, 7.66, -3.98, x + 0.025, 8.24, 3.98, TINT, skip='fk')
        k.box('worn', x - 0.13, 7.6, -3.98, x + 0.13, 7.66, 3.98, TINT, skip='fk')
    k.box('concrete', -3.5, 8.24, -4.0, 3.5, 8.5, 4.0, 0x9d9f9a, skip='lrfk')
    k.box('concrete', -3.5, 8.5, -4.2, 3.5, 8.8, 4.2, 0x8f918c, skip='lrb')
    for t in (-1.9, 1.9):
        for g in (-0.72, 0.72):
            k.box('rust', -3.5, 8.8, t + g - 0.035, 3.5, 8.96, t + g + 0.035, 0x9a8f86, skip='lr')
    return k


def lt_post():
    """What the railway stands on: a riveted steel post on a stone foot, 0.9 square, with brackets that reach for the girders. 7.6 high."""
    k = Kit(902)
    k.light = True
    k.whole = 0.72
    k.box('concrete', -0.47, 0, -0.47, 0.47, 0.85, 0.47, 0xa7a8a2, 0.05)
    k.box('worn', -0.44, 0.85, -0.44, 0.44, 0.93, 0.44, TINT, 0.01)
    k.box('worn', -0.36, 0.93, -0.36, 0.36, 7.0, 0.36, TINT, skip='tb')
    for x in (-1, 1):
        for z in (-1, 1):
            k.box('worn', x * 0.42, 0.93, z * 0.42, x * 0.30, 7.0, z * 0.30, TINT, skip='tb')
    for y in (0.93, 1.9, 2.9, 3.9, 4.9, 5.9, 6.75):
        k.box('worn', -0.43, y, -0.43, 0.43, y + 0.16, 0.43, TINT, 0.008)
        k.bolts('worn', [((a, y + 0.08, s * 0.43), (0, 0, s)) for a in (-0.34, 0, 0.34) for s in (-1, 1)] + [((s * 0.43, y + 0.08, a), (s, 0, 0)) for a in (-0.34, 0, 0.34) for s in (-1, 1)], 0.022, TINT)
    k.box('worn', -0.5, 7.0, -0.5, 0.5, 7.12, 0.5, TINT, 0.01)
    k.box('worn', -0.44, 7.12, -0.44, 0.44, 7.6, 0.44, TINT)
    # Brackets along the street, curved like the ones of an old station.
    for s in (-1, 1):
        arc = [(s * (0.42 + 1.55 * (1 - math.cos(a))), 5.35 + 2.2 * math.sin(a), 0) for a in (i / 8 * math.pi / 2 for i in range(9))]
        for p, q in zip(arc, arc[1:]):
            k.beam('worn', p, q, 0.2, 0.07, TINT, up=(0, 0, 1))
        for i in (3, 5, 7):
            k.beam('worn', arc[i], (arc[i][0], 7.6, 0), 0.05, 0.05, TINT, caps=False)
        k.box('worn', s * 0.42, 7.5, -0.12, s * 2.1, 7.6, 0.12, TINT)
    k.grime(1.1, 0.5)
    return k


def lt_train():
    """Three carriages on the railway, every window lit, some people in them. Along x, 54 long, wheels at 0."""
    k = Kit(903)
    k.whole = 0.95
    rnd = k.rnd
    for c in range(3):
        with k.at((c - 1) * 18.2, 0, 0):
            L = 8.8
            side = [(-1.36, 0.55), (-1.42, 0.8), (-1.42, 2.7), (-1.34, 3.2), (-1.0, 3.52), (0, 3.66), (1.0, 3.52), (1.34, 3.2), (1.42, 2.7), (1.42, 0.8), (1.36, 0.55)]
            k.loft('worn', [[(x, y, z) for z, y in side] for x in (-L, L)], 0xd9dedd, smooth=True, flip=True)
            for s in (-1, 1):
                k.mesh('worn', [(s * L, y, z) for z, y in side], [tuple(range(len(side)))[::s]], 0x2b3a44)
            k.box('plate', -L, 0.4, -1.3, L, 0.56, 1.3, DARK)
            for s in (-1, 1):
                k.box('worn', -L, 0.82, s * 1.421, L, 1.12, s * 1.432, 0xd01f78, skip='lr')
                k.box('worn', -L, 1.14, s * 1.421, L, 1.2, s * 1.432, 0x1a9c94, skip='lr')
                k.box('plate', -L + 0.3, 1.5, s * 1.421, L - 0.3, 2.66, s * 1.428, 0x10161a, skip='lr')
                for i in range(11):
                    x = -L + 0.45 + i * 1.545
                    door = i % 5 == 2
                    k.box('lamp', x, 1.56 if not door else 0.9, s * 1.43, x + 1.25, 2.6, s * 1.438, dim(0xffe2b0, 0.62 if not door else 0.5), skip='lr')
                    if door:
                        k.box('worn', x + 0.605, 0.62, s * 1.43, x + 0.645, 2.62, s * 1.45, 0x2b3a44)
                    for _ in range(rnd.randint(0, 2)):
                        # Somebody on the way home.
                        p = x + rnd.uniform(0.2, 1.05)
                        k.box('plate', p - 0.2, 1.56, s * 1.439, p + 0.2, 1.95, s * 1.442, 0x0c0d10)
                        k.mesh('plate', [(p + math.cos(a) * 0.11, 2.07 + math.sin(a) * 0.14, s * 1.442) for a in (j / 7 * math.tau for j in range(7))], [tuple(range(7))[::s]], 0x0c0d10)
            for x in (-6.2, 6.2):
                k.box('plate', x - 1.3, 0.12, -1.05, x + 1.3, 0.5, 1.05, BLACK)
                for w in (-0.8, 0.8):
                    for s in (-1, 1):
                        with k.at(x + w, 0.42, s * 0.8, 0, math.pi / 2):
                            k.cyl('metal', 0, -0.06, 0, 0.06, 0.42, 0x6b6660, 14)
            for x in (-4, 3.4):
                k.box('worn', x - 1.2, 3.55, -0.8, x + 1.2, 3.85, 0.8, 0xa9b2b2, 0.05)
    for s in (-1, 1):
        x = s * 27.02
        with k.at(x, 0, 0, s * math.pi / 2):
            k.box('plate', -1.1, 1.55, 0, 1.1, 2.75, 0.02, 0x0e1418)
            words(k, 'HARBOUR LOOP', 0.2, 0, 3.0, 0.02, 0, GOLD, steps=1)
            for u in (-0.95, 0.95):
                k.box('lamp', u - 0.17, 1.0, 0, u + 0.17, 1.2, 0.05, COLD if s > 0 else RED)
    # What takes the current from the wire.
    for q in ((-0.9, 0), (0.9, 0)):
        k.beam('metal', (-18.2 + q[0], 3.7, 0), (-18.2, 4.5, 0), 0.05, 0.05, 0x777777)
        k.beam('metal', (-18.2 - q[0], 5.2, 0), (-18.2, 4.5, 0), 0.05, 0.05, 0x777777)
    k.box('metal', -18.3, 5.2, -0.9, -18.1, 5.26, 0.9, 0x777777)
    return k


def lt_mast():
    """Over the tracks: a frame that carries the wires. Its foot on the railway at 0, across z."""
    k = Kit(904)
    for s in (-1, 1):
        k.lattice('worn', (0, 0, s * 3.8), (0, 5.8, s * 3.8), 0.26, 0.26, 7, 0.03, IRON)
    k.lattice('worn', (0, 5.8, -4.3), (0, 5.8, 4.3), 0.26, 0.3, 9, 0.03, IRON, up=(0, 1, 0))
    for t in (-1.9, 1.9):
        k.tube('metal', [(0, 5.65, t), (0, 5.3, t)], 0.04, 0x8a5a3a, 6)
        k.tube('plain', [(-7, 5.2, t), (0, 5.28, t), (7, 5.2, t)], 0.02, BLACK, 4, caps=False)
    return k


# ---- The footbridge ----
def lt_bridge():
    """The bridge from the arcade to the parking deck: 16 long in z from 0, three wide, its floor at 0. Frames of light every four metres."""
    k = Kit(905)
    k.light = True
    k.whole = 0.86
    for s in (-1, 1):
        k.box('worn', s * 1.42, -0.42, 0, s * 1.5, 0.12, 16, TINT)
        for y in (-0.42, 0.08):
            k.box('worn', s * 1.36, y, 0, s * 1.56, y + 0.05, 16, TINT)
        n = 40
        for i in range(n + 1):
            z = 16 * i / n
            k.box('worn', s * 1.455, 0.12, z - 0.012, s * 1.485, 1.02, z + 0.012, IRON)
        k.box('worn', s * 1.43, 1.02, 0, s * 1.51, 1.08, 16, TINT, 0.01)
        k.box('lamp', s * 1.425, 1.0, 0.1, s * 1.45, 1.02, 15.9, dim(TEAL, 0.8))
        k.tube('lamp', [(s * 1.52, -0.18, 0.1), (s * 1.52, -0.18, 15.9)], 0.02, TEAL, 5)
    k.box('tread', -1.42, -0.06, 0, 1.42, 0, 16, 0x8d9698)
    for i in range(9):
        k.box('worn', -1.42, -0.3, i * 2 - 0.05 if i else 0, 1.42, -0.06, i * 2 + 0.05 if i < 8 else 16, IRON, skip='t')
    for i in range(4):
        z = 2 + i * 4
        for s in (-1, 1):
            k.box('worn', s * 1.5, -0.3, z - 0.05, s * 1.58, 2.7, z + 0.05, TINT, 0.008)
            k.box('worn', s * 1.5, 2.7, z - 0.05, s * 1.1, 3.0, z + 0.05, TINT, 0.008)
        k.box('worn', -1.58, 2.92, z - 0.05, 1.58, 3.02, z + 0.05, TINT, 0.008)
        tube(k, [(-1.47, 0.2, z), (-1.47, 2.66, z), (-1.2, 2.88, z), (1.2, 2.88, z), (1.47, 2.66, z), (1.47, 0.2, z)], MAGENTA if i % 2 else TEAL, 0.02)
    return k


# ---- The market ----
def frame(k, w, d, high, front, col=ZINC):
    """Four thin poles and the bars between them: a stall's roof hangs on them. `front` is how high the front edge is."""
    for x in (-w, w):
        for z, y in ((-d, high), (d, front)):
            k.tube('worn', [(x, 0, z), (x, y, z)], 0.022, col, 6)
        k.tube('worn', [(x, high, -d), (x, front, d)], 0.018, col, 5)
    for z, y in ((-d, high), (d, front)):
        k.tube('worn', [(-w, y, z), (w, y, z)], 0.018, col, 5)


def roof(k, w, d, high, front, over=0.35, col=TINT, scallop=True):
    """A sheet of canvas over the frame, a little slack between its poles, with a short hem all around."""
    rows = []
    n = 12
    for j in range(7):
        t = j / 6
        z = -d - over + (2 * d + 2 * over) * t
        y = high + (front - high) * t + 0.05
        rows.append([(-w - over + (2 * w + 2 * over) * i / n, y - 0.05 * math.sin(i / n * math.pi * 2) ** 2 * math.sin(t * math.pi), z) for i in range(n + 1)])
    k.loft('canvas', rows, col, flip=True)
    k.loft('canvas', [[(x, y - 0.012, z) for x, y, z in r] for r in rows], col)
    for r, s in ((rows[-1], 1), (rows[0], -1)):
        hem = [(x, y - (0.2 if i % 2 or not scallop else 0.12), z + s * 0.01) for i, (x, y, z) in enumerate(r)]
        k.loft('canvas', [r, hem], col, flip=s < 0)
        k.loft('canvas', [r, hem], col, flip=s > 0)


def counter(k, w, d, h, body, top, trim=None):
    """A stall's table with boards in front, `w` and `d` half its size."""
    k.box('timber', -w + 0.04, 0.08, -d + 0.04, w - 0.04, h - 0.06, d - 0.04, body, 0.01)
    k.box('plate', -w + 0.08, 0, -d + 0.08, w - 0.08, 0.08, d - 0.08, BLACK)
    k.box('timber', -w, h - 0.06, -d, w, h, d, top, 0.012, turn=1)
    n = round(w * 2 / 0.75)
    for i in range(n + 1):
        x = -w + 0.06 + (2 * w - 0.12) * i / n
        for s in (-1, 1):
            k.box('timber', x - 0.035, 0.08, s * (d - 0.045), x + 0.035, h - 0.06, s * (d - 0.015), trim or top)


def board(k, text, x, y, z, w, h, back, col, font='block', yaw=0, size=0.55, edge=ZINC):
    """A lit box with a name on it."""
    with k.at(x, y, z, yaw):
        k.box('worn', -w / 2 - 0.03, -h / 2 - 0.03, -0.06, w / 2 + 0.03, h / 2 + 0.03, 0.05, edge, 0.01)
        k.box('lamp', -w / 2, -h / 2, 0.02, w / 2, h / 2, 0.056, back)
        words(k, text, h * size, 0, 0, 0.057, 0, col, 'lamp', font, steps=1)


def paper(k, x, y, z, r, tall, col, n=12):
    """A paper lantern around a place: folds over its hoops, brightest where the bulb hangs, deep at the ends, a black cap and a black foot."""
    pts, cols, faces, m = [], [], [], 10
    for i in range(m + 1):
        t = i / m * 2 - 1
        wide = r * (0.36 + 0.64 * math.sqrt(max(0.0, 1 - (t * 0.94) ** 2))) * (1 if i % 2 else 0.945)
        c = Vector(lin(col)[:3]) * ((0.16 + 0.5 * math.exp(-((t + 0.12) * 1.5) ** 2)) * (1 if i % 2 else 0.62))
        # White hot in the middle shows through: more yellow there than at the ends.
        c.y += 0.16 * math.exp(-((t + 0.12) * 2.4) ** 2) * (1 if i % 2 else 0.6)
        for j in range(n):
            a = j / n * math.tau
            pts.append((x + math.cos(a) * wide, y + t * tall, z + math.sin(a) * wide))
            cols.append(tuple(c))
    for i in range(m):
        for j in range(n):
            faces.append((i * n + j, (i + 1) * n + j, (i + 1) * n + (j + 1) % n, i * n + (j + 1) % n))
    k.mesh('lamp', pts, faces, col, smooth=True, cols=cols)
    for q in (y - tall - 0.012, y + tall - 0.006):
        k.cyl('plain', x, q, z, q + 0.018, r * 0.42, BLACK, 10)
    k.tube('plain', [(x, y - tall, z), (x, y - tall - 0.09, z)], 0.011, 0xd8a030, 4)


def lt_stall_dumpling():
    """Steamers over two fires, bowls, jars. The street is on its +z side. The table is 3 by 1.2 and 1.1 high."""
    k = Kit(911)
    counter(k, 1.5, 0.6, 1.1, 0x9c3428, 0xc79458, 0xd9a860)
    frame(k, 1.52, 0.62, 2.62, 2.42)
    roof(k, 1.52, 0.62, 2.62, 2.42)
    for x, n in ((-0.95, 2), (-0.35, 1)):
        k.box('metal', x - 0.27, 1.1, -0.35, x + 0.27, 1.2, 0.2, 0x8d9396, 0.01)
        for i in range(n):
            y = 1.2 + i * 0.12
            k.lathe('plain', [(0.25, y), (0.25, y + 0.11)], 0xd8b070, 16, None, x, -0.08)
            for q in (y + 0.004, y + 0.072):
                k.lathe('plain', [(0.25, q), (0.262, q), (0.262, q), (0.262, q + 0.034), (0.262, q + 0.034), (0.25, q + 0.034)], 0xb07c3c, 16, None, x, -0.08)
        # The lid: bands of split cane that lie over each other, a loop to lift it by.
        y = 1.2 + n * 0.12 - 0.01
        for i in range(4):
            k.lathe('plain', [(0.262 - i * 0.05, y + i * 0.013), (0.262 - i * 0.05, y + 0.014 + i * 0.013), (0.262 - i * 0.05, y + 0.014 + i * 0.013), (0.206 - i * 0.05 if i < 3 else 0.0, y + 0.018 + i * 0.013)], (0xd9b472, 0xbf914e)[i % 2], 16, None, x, -0.08)
        k.tube('plain', [(x - 0.05, y + 0.07, -0.08), (x - 0.03, y + 0.11, -0.08), (x + 0.03, y + 0.11, -0.08), (x + 0.05, y + 0.07, -0.08)], 0.008, 0x8a5c2a, 5, caps=False)
    for i in range(6):
        for j in range(2):
            k.lathe('plain', [(0.035, 1.1), (0.075, 1.15), (0.068, 1.15), (0.0, 1.115)], 0xe8eef0 if (i + j) % 3 else 0x3a9a96, 10, None, 0.25 + i * 0.2, 0.18 + j * 0.2)
    for i in range(4):
        k.cyl('plain', 0.3 + i * 0.16, 1.1, -0.32, 1.24, 0.05, (0xb03020, 0xe0a030, 0x4a7a3a, 0x7a3a20)[i], 8)
        k.cyl('metal', 0.3 + i * 0.16, 1.24, -0.32, 1.26, 0.053, 0xb0b4b6, 8)
    for s, y in ((1, 2.62), (-1, 2.82)):
        board(k, 'DUMPLINGS', 0, y, s * 0.96, 2.0, 0.3, dim(0xffd9a0, 0.5), 0xc01818, yaw=0 if s > 0 else math.pi)
    for x in (-1.2, -0.4, 0.4, 1.2):
        paper(k, x, 1.99, 0.3, 0.14, 0.13, 0xff5a28)
        k.tube('plain', [(x, 2.12, 0.3), (x, 2.45, 0.3)], 0.006, BLACK, 3, caps=False)
    return k


def lt_stall_fruit():
    """Crates of fruit that lean toward whoever walks by."""
    k = Kit(912)
    rnd = k.rnd
    counter(k, 1.5, 0.6, 0.86, 0x3a6a58, 0xb08a58)
    frame(k, 1.52, 0.62, 2.62, 2.42)
    roof(k, 1.52, 0.62, 2.62, 2.42)
    kinds = ((0xe8601c, 0.055), (0xc4202a, 0.05), (0x8ab832, 0.05), (0xf0c028, 0.052), (0x6a2a5a, 0.045), (0xf07a90, 0.06))
    for side in (1, -1):
        for i in range(5):
            x = -1.2 + i * 0.6
            with k.at(x, 0.9, side * 0.3, 0 if side > 0 else math.pi, 0.22):
                for a, b, c, d in ((-0.28, -0.28, 0.28, -0.26), (-0.28, 0.26, 0.28, 0.28), (-0.28, -0.28, -0.26, 0.28), (0.26, -0.28, 0.28, 0.28)):
                    k.box('timber', a, 0, b, c, 0.17, d, 0xc9a06a)
                col, r = kinds[(i + (side > 0) * 2) % 6]
                k.box('plain', -0.26, 0.02, -0.26, 0.26, 0.1, 0.26, dim(col, 0.5), skip='b')
                for a in range(3):
                    for b in range(3):
                        # Round to the eye from the counter: only what stands out of the crate is there, with the dent its stalk grew from.
                        x0, y0, z0, s = -0.17 + a * 0.17 + rnd.uniform(-0.01, 0.01), 0.12 + rnd.uniform(-0.01, 0.02), -0.17 + b * 0.17, r * 1.5
                        k.lathe('plain', [(s * m, y0 + s * h) for m, h in ((0.93, -0.36), (0.98, 0.18), (0.76, 0.66), (0.4, 0.88), (0.001, 0.78))], dim(col, rnd.uniform(0.8, 1.0)), 9, None, x0, z0, start=rnd.uniform(0, 1))
                        k.box('plain', x0 - 0.004, y0 + s * 0.76, z0 - 0.004, x0 + 0.004, y0 + s * 1.05, z0 + 0.004, 0x3a4a20, skip='b')
                k.box('plain', -0.09, 0.17, 0.27, 0.09, 0.27, 0.285, 0xf4f0e0)
                words(k, ('3 EACH', '2 EACH', '5 A BAG', '4 EACH', '6 A BAG')[(i + (side < 0) * 2) % 5], 0.028, 0, 0.22, 0.282, 0, 0xb0201c, 'plain', 'block', steps=1)
    k.box('timber', -1.5, 0.86, -0.02, 1.5, 1.1, 0.02, 0xb08a58)
    for s, y in ((1, 2.62), (-1, 2.82)):
        board(k, 'RIPE TODAY', 0, y, s * 0.96, 1.9, 0.28, dim(0xb8ffd0, 0.42), 0x0a5a30, yaw=0 if s > 0 else math.pi)
    for x in (-1, 0, 1):
        bulb(k, x, 2.1, 0.1, 0.06, 0xffe0a8)
        k.tube('plain', [(x, 2.1, 0.1), (x, 2.5, 0.1)], 0.006, BLACK, 3, caps=False)
    return k


def lt_stall_fish():
    """A steel table of ice with the catch on it."""
    k = Kit(913)
    rnd = k.rnd
    k.box('metal', -1.5, 0.12, -0.6, 1.5, 0.98, 0.6, 0xa9b4b8, 0.02)
    k.box('plate', -1.42, 0, -0.52, 1.42, 0.12, 0.52, BLACK)
    for s in (-1, 1):
        k.box('metal', -1.5, 0.98, s * 0.6, 1.5, 1.1, s * 0.56, 0xc0cacd, 0.008)
        k.box('metal', s * 1.5, 0.98, -0.56, s * 1.46, 1.1, 0.56, 0xc0cacd)
        k.box('worn', -1.44, 0.42, s * 0.601, 1.44, 0.76, s * 0.612, 0x1c7f86, whole=0.95)
        words(k, 'FRESH OFF THE BOAT', 0.13, 0, 0.59, s * 0.613, 0 if s > 0 else math.pi, 0xf2f6f4, 'plain', 'block', steps=1)
    n = 14
    k.loft('plain', [[(-1.46 + 2.92 * i / n, 1.05 + rnd.uniform(-0.012, 0.02), -0.56 + 1.12 * j / 5) for i in range(n + 1)] for j in range(6)], 0xdcecf2, smooth=False, flip=True)
    for i in range(13):
        x, z, yaw, L = -1.3 + (i % 7) * 0.42 + rnd.uniform(-0.05, 0.05), -0.28 + (i // 7) * 0.52, rnd.uniform(-0.3, 0.3) + math.pi / 2, rnd.uniform(0.13, 0.19)
        col = (0x9fb2ba, 0xd8705a, 0x8a98a0, 0xe0a070)[i % 4]
        with k.at(x, 1.1, z, yaw):
            rows = [[(L * u, math.sin(a) * h, math.cos(a) * h * 0.55) for a in (j / 6 * math.tau for j in range(7))] for u, h in ((-1, 0.004), (-0.75, 0.035), (-0.2, 0.055), (0.4, 0.04), (0.75, 0.012), (0.85, 0.012))]
            k.loft('metal', rows, col)
            k.mesh('plain', [(L * 0.8, 0, 0), (L * 1.1, 0.05, 0.01), (L * 1.03, 0, 0), (L * 1.1, -0.05, 0.01)], [(0, 1, 2), (0, 2, 3), (2, 1, 0), (3, 2, 0)], dim(col, 0.8))
    frame(k, 1.52, 0.62, 2.62, 2.42)
    roof(k, 1.52, 0.62, 2.62, 2.42)
    for x in (-0.75, 0.75):
        k.box('worn', x - 0.6, 2.14, -0.1, x + 0.6, 2.2, 0.1, WHITE, 0.01)
        k.box('lamp', x - 0.56, 2.12, -0.05, x + 0.56, 2.14, 0.05, COLD)
    for s, y in ((1, 2.62), (-1, 2.82)):
        board(k, 'NORTH PIER FISH', 0, y, s * 0.96, 2.2, 0.26, dim(0x9ae8ff, 0.4), 0x10406a, yaw=0 if s > 0 else math.pi)
    return k


def lt_stall_trinket():
    """Little lamps, toys and phone covers, all of it blinking."""
    k = Kit(914)
    rnd = k.rnd
    counter(k, 1.5, 0.6, 1.1, 0x4a3a78, 0x8a7ab0, 0x6a58a0)
    frame(k, 1.52, 0.62, 2.62, 2.42)
    roof(k, 1.52, 0.62, 2.62, 2.42)
    # A net of small wares behind the table, thin enough to see through.
    for i in range(7):
        k.tube('worn', [(-1.5 + i * 0.5, 1.1, -0.58), (-1.5 + i * 0.5, 2.5, -0.58)], 0.006, 0x9aa0a4, 3, caps=False)
    cols = (MAGENTA, TEAL, GOLD, GREEN, BLUE, RED, WARM)
    for i in range(18):
        x, z = -1.35 + i * 0.158, 0.32 - (i % 3) * 0.24
        c = cols[i % 7]
        if i % 3 == 0:
            k.lathe('lamp', [(0.05, 1.12), (0.075, 1.17), (0.07, 1.25), (0.03, 1.31)], dim(c, 0.6), 8, None, x, z)
            k.cyl('plain', x, 1.1, z, 1.125, 0.055, BLACK, 8)
        elif i % 3 == 1:
            k.box('plain', x - 0.05, 1.1, z - 0.05, x + 0.05, 1.23, z + 0.03, dim(c, 0.8), 0.012)
            ball(k, 'plain', x, 1.28, z, 0.05, dim(c, 0.9), 7, 4)
        else:
            k.box('plain', x - 0.06, 1.1, z - 0.09, x + 0.06, 1.13, z + 0.09, dim(c, 0.7), 0.01)
    for i in range(12):
        x = -1.3 + i * 0.237
        y = 2.1 - (i % 3) * 0.16
        c = cols[(i * 3) % 7]
        k.tube('plain', [(x, y + 0.05, 0.2), (x, 2.46, 0.2)], 0.004, BLACK, 3, caps=False)
        k.lathe('lamp', [(0.01, y - 0.06), (0.05, y), (0.01, y + 0.06)], dim(c, 0.75), 6, None, x, 0.2)
    for s, y in ((1, 2.62), (-1, 2.82)):
        board(k, 'TINY WONDERS', 0, y, s * 0.96, 2.0, 0.28, dim(0xff9ad0, 0.4), 0x4a0a58, yaw=0 if s > 0 else math.pi)
    return k


def paint(k, col, z, pts):
    """A flat shape on what stands at z, its corners counted against the clock."""
    k.mesh('plain', [(x, y, z) for x, y in pts], [tuple(range(len(pts)))], col)


def disc(x, y, r, n=20, tall=1.0, a0=0.0, a1=math.tau):
    return [(x + math.cos(a0 + (a1 - a0) * i / n) * r, y + math.sin(a0 + (a1 - a0) * i / n) * r * tall) for i in range(n)]


def owl(k, x, y, z, r):
    """The night paper's sign: an owl on a wire before a full moon."""
    paint(k, 0xf0dca0, z, disc(x, y, r, 28))
    dark, wing = 0x1c2838, 0x33475a
    paint(k, dark, z + 0.001, [(x - r * 1.15, y - r * 0.66), (x + r * 1.15, y - r * 0.66), (x + r * 1.15, y - r * 0.6), (x - r * 1.15, y - r * 0.6)])
    paint(k, dark, z + 0.002, disc(x, y - r * 0.12, r * 0.46, 20, 1.4))
    for s in (-1, 1):
        ear = [(x + s * r * 0.08, y + r * 0.44), (x + s * r * 0.44, y + r * 0.2), (x + s * r * 0.46, y + r * 0.74)]
        paint(k, dark, z + 0.002, ear if s > 0 else ear[::-1])
        fold = [(x + s * r * 0.2, y - r * 0.02), (x + s * r * 0.36, y - r * 0.5), (x + s * r * 0.43, y - r * 0.2), (x + s * r * 0.38, y + r * 0.02)]
        paint(k, wing, z + 0.003, fold if s > 0 else fold[::-1])
        paint(k, 0xf6f0dc, z + 0.003, disc(x + s * r * 0.19, y + r * 0.24, r * 0.175, 14))
        paint(k, 0xe08a20, z + 0.004, disc(x + s * r * 0.18, y + r * 0.24, r * 0.125, 12))
        paint(k, BLACK, z + 0.005, disc(x + s * r * 0.17, y + r * 0.24, r * 0.065, 10))
        for t in (-0.06, 0.0, 0.06):
            foot = x + s * r * 0.17 + t * r
            paint(k, 0xe08a20, z + 0.004, [(foot - r * 0.02, y - r * 0.72), (foot + r * 0.02, y - r * 0.72), (foot + r * 0.02, y - r * 0.56), (foot - r * 0.02, y - r * 0.56)])
    paint(k, 0xe08a20, z + 0.005, [(x, y + r * 0.02), (x + r * 0.06, y + r * 0.17), (x - r * 0.06, y + r * 0.17)])


def bill(k, x, y, z, lines, col):
    """Tonight's headline in a wire frame: 0.52 wide and 0.76 high."""
    k.box('worn', x - 0.29, y - 0.41, z, x + 0.29, y + 0.41, z + 0.012, 0x24383c, 0.004)
    k.box('plain', x - 0.26, y - 0.38, z + 0.012, x + 0.26, y + 0.38, z + 0.014, 0xe6dfcc)
    k.box('plain', x - 0.26, y + 0.27, z + 0.014, x + 0.26, y + 0.38, z + 0.015, col)
    words(k, 'NIGHT OWL', 0.05, x, y + 0.325, z + 0.014, 0, 0xf4f0e0, 'plain', 'block', steps=1)
    for i, line in enumerate(lines):
        words(k, line, min(0.07, 0.5 / len(line)), x, y + 0.17 - i * 0.115, z + 0.012, 0, 0x1a1a1c, 'plain', 'block', steps=1)
    k.box('plain', x - 0.22, y - 0.2, z + 0.014, x + 0.04, y - 0.02, z + 0.015, dim(col, 0.7))
    for i in range(4):
        k.box('plain', x + 0.07, y - 0.045 - i * 0.045, z + 0.014, x + 0.22, y - 0.03 - i * 0.045, z + 0.015, 0x77746c)
    for i in range(3):
        k.box('plain', x - 0.22, y - 0.25 - i * 0.045, z + 0.014, x + 0.22, y - 0.235 - i * 0.045, z + 0.015, 0x77746c)


def lt_kiosk():
    """A newspaper stand, shut for the night on three sides: 2.8 by 2.6, 2.5 high. Its front is +z."""
    k = Kit(915)
    k.whole = 0.9
    k.box('worn', -1.36, 0.1, -1.26, 1.36, 2.3, 1.26, TINT, 0.03)
    k.box('concrete', -1.4, 0, -1.3, 1.4, 0.12, 1.3, 0x7f8280, 0.02)
    for x in (-1, 1):
        for z in (-1, 1):
            k.box('worn', x * 1.4, 0.12, z * 1.3, x * 1.26, 2.3, z * 1.16, 0x24383c, 0.02)
    k.box('worn', -1.4, 2.28, -1.3, 1.4, 2.5, 1.3, 0x24383c, 0.03)
    for yaw, half, d in ((0, 1.22, 1.262), (math.pi, 1.22, 1.262), (math.pi / 2, 1.12, 1.362), (-math.pi / 2, 1.12, 1.362)):
        with k.at(0, 0, 0, yaw):
            k.box('lamp', -half, 2.31, d + 0.036, half, 2.47, d + 0.046, dim(0xfff0d0, 0.4))
            words(k, 'NIGHT OWL NEWS', 0.1, 0, 2.39, d + 0.047, 0, 0x101820, 'plain', 'block', steps=1)
    with k.at(0, 0, 1.262):
        k.box('shutter', -1.2, 1.0, 0, 1.2, 2.24, 0.02, 0x9fb4b0)
        k.box('worn', -1.24, 0.94, 0, 1.24, 1.0, 0.035, 0x24383c)
        for i in range(8):
            for j in range(2):
                c = (0xc8402a, 0x2a7a90, 0xd8a030, 0x8a3a70, 0x3a7a4a, 0xe8e0d0, 0x2a3a6a, 0xd86a90)[(i * 3 + j * 5) % 8]
                x, y = -1.1 + i * 0.28, 0.2 + j * 0.38
                k.box('plain', x, y, 0, x + 0.24, y + 0.32, 0.018, 0xe6e0d2)
                k.box('plain', x + 0.02, y + 0.03, 0.018, x + 0.22, y + 0.23, 0.02, c)
                k.box('plain', x + 0.02, y + 0.25, 0.018, x + 0.2, y + 0.29, 0.02, BLACK)
    # The shut sides: the paper's owl before its moon in the middle, and tonight's bills in their frames beside it.
    bills = ((('LAST TRAIN', 'LATE AGAIN'), 0x2a7a90), (('FISH PRICE', 'JUMPS'), 0xc8402a), (('LANTERNS', 'LIT TONIGHT'), 0xd8a030), (('WHO FEEDS', 'THE CATS?'), 0x8a3a70), (('NOODLES', 'STILL HOT'), 0x3a7a4a), (('RAIN UNTIL', 'SUNDAY'), 0x2a3a6a))
    for side, (yaw, half, d) in enumerate(((math.pi, 1.2, 1.262), (math.pi / 2, 1.1, 1.362), (-math.pi / 2, 1.1, 1.362))):
        with k.at(0, 0, 0, yaw):
            w = half * 2 / 3
            for i in range(3):
                k.box('worn', -half + i * w + 0.05, 0.25, d, -half + (i + 1) * w - 0.05, 2.15, d + 0.014, TINT, 0.008)
            owl(k, 0, 1.36, d + 0.015, 0.3)
            for i, x in enumerate((-w, w)):
                bill(k, x, 1.36, d + 0.014, *bills[side * 2 + i])
    k.grime(0.6, 0.6)
    return k


def lt_freezers():
    """Two chest freezers back to back and boxes on them: 2.8 by 2, 1.3 high, flat on top."""
    k = Kit(916)
    k.whole = 0.92
    for s in (-1, 1):
        with k.at(0, 0, s * 0.5, 0 if s > 0 else math.pi):
            k.box('worn', -1.4, 0.1, -0.49, 1.4, 0.94, 0.5, 0xdfe6e8, 0.03)
            k.box('plate', -1.34, 0, -0.44, 1.34, 0.1, 0.44, BLACK)
            k.box('worn', -1.4, 0.94, -0.49, 1.4, 1.02, 0.5, 0x3a8f98 if s > 0 else 0xb8407a, 0.02)
            k.box('plain', -1.3, 0.34, 0.5, 1.3, 0.76, 0.506, 0x2a8a96 if s > 0 else 0xa8306a)
            words(k, 'ICE CREAM' if s > 0 else 'COLD DRINKS', 0.2, 0, 0.55, 0.507, 0, 0xf6f4ea, 'plain', 'block', steps=2)
            k.box('plate', 1.05, 0.14, 0.5, 1.3, 0.28, 0.508, BLACK)
    for i in range(4):
        for j in range(2):
            c = (0x2f7a58, 0xc0502a, 0x2a5f94, 0xd8a838)[(i + 2 * j) % 4]
            crate(k, -1.05 + i * 0.7, 1.02, -0.5 + j * 1.0, 0.33, 0.47, 0.28, c)
    return k


def crate(k, x, y, z, w, d, h, col, lid=True):
    """A plastic crate with a grid in its sides, `w` and `d` half its size."""
    k.box('plain', x - w + 0.012, y, z - d + 0.012, x + w - 0.012, y + h - 0.02, z + d - 0.012, dim(col, 0.45), skip='b')
    for a in (y, y + h - 0.05):
        for q in ((x - w, z - d, x + w, z - d + 0.02), (x - w, z + d - 0.02, x + w, z + d), (x - w, z - d, x - w + 0.02, z + d), (x + w - 0.02, z - d, x + w, z + d)):
            k.box('plain', q[0], a, q[1], q[2], a + 0.05, q[3], col)
    m, n = max(2, round(w * 2 / 0.16)), max(2, round(d * 2 / 0.16))
    for i in range(m + 1):
        u = x - w + 0.01 + (2 * w - 0.02) * i / m
        for s in (-1, 1):
            k.box('plain', u - 0.01, y, z + s * (d - 0.012), u + 0.01, y + h, z + s * d, col, skip='tb')
    for i in range(n + 1):
        u = z - d + 0.01 + (2 * d - 0.02) * i / n
        for s in (-1, 1):
            k.box('plain', x + s * (w - 0.012), y, u - 0.01, x + s * w, y + h, u + 0.01, col, skip='tb')
    if lid:
        k.box('plain', x - w + 0.02, y + h - 0.02, z - d + 0.02, x + w - 0.02, y + h, z + d - 0.02, dim(col, 0.8), skip='b')


def lt_crates():
    """Plastic crates in stacks: 1.4 by 1.6, 1.3 high."""
    k = Kit(917)
    cols = (0x2f7a58, 0xc0502a, 0x2a5f94, 0xd8a838, 0x8a3a6a, 0xb8bcb8)
    k.box('timber', -0.7, 0, -0.8, 0.7, 0.025, 0.8, 0x7a5c40)
    for i in range(2):
        for j in range(3):
            for h in range(4):
                crate(k, -0.35 + i * 0.7 + k.rnd.uniform(-0.01, 0.01), h * 0.325, -0.535 + j * 0.535 + k.rnd.uniform(-0.01, 0.01), 0.335, 0.255, 0.32, cols[(i * 2 + j * 3 + h * (1 + i)) % 6])
    return k


def lt_cart():
    """A cook's cart on two wheels with a hot plate: 1.3 by 1.6, 1.15 high, a parasol over it."""
    k = Kit(918)
    k.box('worn', -0.63, 0.34, -0.78, 0.63, 1.05, 0.78, TINT, 0.02, 0.9)
    k.box('worn', -0.65, 0.08, -0.7, 0.65, 0.36, 0.7, 0x2a3034, 0.02)
    k.box('metal', -0.65, 1.05, -0.8, 0.65, 1.1, 0.8, 0xb8c0c2, 0.01)
    k.box('metal', -0.45, 1.1, -0.6, 0.45, 1.15, 0.15, 0x3a3d40, 0.01)
    for i in range(12):
        # A pancake: pale at its rim, browned on top, some of them two high.
        x, z, y = -0.32 + (i % 4) * 0.215 + k.rnd.uniform(-0.01, 0.01), -0.43 + (i // 4) * 0.2 + k.rnd.uniform(-0.01, 0.01), 1.15 + 0.022 * (i % 3 == 1)
        k.cyl('plain', x, 1.15, z, y + 0.02, 0.08, 0xe8b868, 11, caps='t')
        k.cyl('plain', x, y + 0.02, z, y + 0.0215, 0.064, (0xa85a20, 0xc07a30, 0x8a4418)[i % 3], 11, caps='t')
    for i in range(5):
        # Sauces, in bottles one squeezes.
        k.lathe('plain', [(0.036, 1.1), (0.036, 1.23), (0.03, 1.245), (0.03, 1.245), (0.014, 1.26), (0.005, 1.31)], (0xc02a1a, 0xe8b020, 0xe8e4da, 0x3a6a2a, 0x5a2a14)[i], 8, None, -0.45 + i * 0.13, 0.62)
    for s in (-1, 1):
        with k.at(s * 0.66, 0.3, 0.2, 0, 0, math.pi / 2):
            k.lathe('plate', [(0.3, -0.03), (0.3, 0.03)], BLACK, 18)
            k.lathe('metal', [(0.0, s * -0.032), (0.24, s * -0.032)], 0x9aa0a4, 18)
            k.lathe('metal', [(0.24, s * -0.032), (0.0, s * -0.032)], 0x9aa0a4, 18)
        k.box('worn', s * 0.632, 0.5, -0.62, s * 0.64, 0.92, 0.62, 0xf0e2c0)
        words(k, 'HOT PANCAKES', 0.09, s * 0.641, 0.71, 0, s * math.pi / 2, 0xb02a1a, 'plain', 'block', steps=1)
    k.tube('worn', [(0.4, 1.1, 0.4), (0.4, 2.7, 0.4)], 0.02, WHITE, 6)
    for i in range(8):
        a, b = i / 8 * math.tau, (i + 1) / 8 * math.tau
        p = lambda t, r, y: (0.0 + math.cos(t) * r, y, 0.0 + math.sin(t) * r)
        c = TINT if i % 2 else 0xf2ead6
        for f in (((0, 1, 2),), ((2, 1, 0),)):
            k.mesh('canvas', [(0, 2.72, 0), p(b, 1.15, 2.3), p(a, 1.15, 2.3)], f, c)
        for f in (((0, 1, 2, 3),), ((3, 2, 1, 0),)):
            k.mesh('canvas', [p(a, 1.15, 2.3), p(b, 1.15, 2.3), p(b, 1.16, 2.16), p(a, 1.16, 2.16)], f, c)
    bulb(k, 0, 2.36, 0, 0.07, WARM)
    return k


def lt_claw():
    """A machine with a claw over a heap of toys: 0.9 wide, 0.8 deep, 1.9 high. Its front is +z."""
    k = Kit(919)
    rnd = k.rnd
    k.whole = 0.95
    k.box('worn', -0.44, 0.05, -0.39, 0.44, 0.78, 0.39, TINT, 0.02)
    k.box('plate', -0.4, 0, -0.35, 0.4, 0.05, 0.35, BLACK)
    k.box('worn', -0.44, 1.62, -0.39, 0.44, 1.9, 0.39, TINT, 0.03)
    for x in (-1, 1):
        for z in (-1, 1):
            k.box('metal', x * 0.44, 0.78, z * 0.39, x * 0.405, 1.62, z * 0.355, 0xc8ccd0)
    # What one sees through the panes: a bright back, toys, the claw.
    k.box('lamp', -0.4, 0.79, -0.37, 0.4, 1.61, -0.36, dim(0xfff0f6, 0.32), skip='k')
    # Every other machine stands with its back to us: rays, and what there is to win.
    with k.at(0, 0, -0.37, math.pi):
        edge = [(-0.4 + i * 0.1, 0.79) for i in range(8)] + [(0.4, 0.79 + i * 0.1025) for i in range(8)] + [(0.4 - i * 0.1, 1.61) for i in range(8)] + [(-0.4, 1.61 - i * 0.1025) for i in range(8)]
        k.mesh('lamp', [(-0.4, 0.79, 0), (0.4, 0.79, 0), (0.4, 1.61, 0), (-0.4, 1.61, 0)], [(0, 1, 2, 3)], dim(0xff5ab0, 0.36))
        # Each ray a hair before the ground, or the simple shape for afar would melt them into it.
        for i in range(0, 32, 4):
            k.mesh('lamp', [(math.cos(-2.33 + (i + 1) / 32 * math.tau) * 0.1, 1.24 + math.sin(-2.33 + (i + 1) / 32 * math.tau) * 0.1, 0.002)] + [(a, b, 0.002) for a, b in (edge[i], edge[i + 1], edge[(i + 2) % 32])], [(0, 1, 2, 3)], dim(0xffb0d8, 0.36))
        disc = lambda x, y, r, z, c, n=16, tall=1.0: k.mesh('lamp', [(x + math.cos(t / n * math.tau) * r, y + math.sin(t / n * math.tau) * r * tall, z) for t in range(n)], [tuple(range(n))], dim(c, 0.4))
        disc(0, 1.24, 0.25, 0.0035, 0xfff4e0, 22)
        for e in (-1, 1):
            disc(e * 0.115, 1.36, 0.06, 0.004, 0xb06a34, 12)
            disc(e * 0.115, 1.36, 0.034, 0.005, 0xf0b088, 10)
        disc(0, 1.235, 0.165, 0.006, 0xc07a3c, 20, 0.92)
        disc(0, 1.18, 0.075, 0.008, 0xf4d0a0, 14, 0.8)
        disc(0, 1.21, 0.026, 0.01, 0x3a1c10, 8, 0.75)
        for e in (-1, 1):
            disc(e * 0.066, 1.275, 0.018, 0.01, 0x2a1410, 8)
            disc(e * 0.066 + 0.005, 1.282, 0.006, 0.012, 0xffffff, 5)
        words(k, '3 TRIES', 0.1, 0, 0.88, 0.004, 0, dim(0xffffff, 0.55), 'lamp', 'block', steps=1)
    for i in range(26):
        c = (0xff8ab8, 0x8ae0ff, 0xffd84a, 0xf4f0ea, 0x9a7af0, 0x7ae08a, 0xff9a4a)[i % 7]
        x, z, y = rnd.uniform(-0.32, 0.32), rnd.uniform(-0.27, 0.27), 0.82 + rnd.uniform(0, 0.14)
        r = rnd.uniform(0.06, 0.085)
        ball(k, 'plain', x, y, z, r, c, 7, 4)
        if i % 2:
            ball(k, 'plain', x - 0.05, y + r, z, 0.028, c, 5, 3)
            ball(k, 'plain', x + 0.05, y + r, z, 0.028, c, 5, 3)
    k.tube('metal', [(0.1, 1.62, 0), (0.1, 1.36, 0)], 0.012, 0xb0b4b8, 5)
    for a in (0, 2.1, 4.2):
        k.tube('metal', [(0.1, 1.36, 0), (0.1 + math.cos(a) * 0.09, 1.3, math.sin(a) * 0.09), (0.1 + math.cos(a) * 0.05, 1.2, math.sin(a) * 0.05)], 0.01, 0xd0d4d8, 4)
    for s in (-1, 1):
        k.box('lamp', -0.4, 1.66, s * 0.391, 0.4, 1.86, s * 0.398, dim(0xff5ab0, 0.5))
        words(k, 'GRAB ONE!', 0.085, 0, 1.76, s * 0.399, 0 if s > 0 else math.pi, 0xffffff, 'lamp', 'block', steps=1)
        for x in (-0.42, 0.42):
            tube(k, [(x, 0.82, s * 0.392), (x, 1.6, s * 0.392)], TEAL, 0.01, n=4)
    k.box('worn', -0.36, 0.7, 0.39, 0.1, 0.78, 0.5, 0x2a3034, 0.01)
    k.tube('plain', [(-0.2, 0.78, 0.45), (-0.2, 0.88, 0.45)], 0.012, BLACK, 5)
    ball(k, 'plain', -0.2, 0.9, 0.45, 0.026, 0xe02a2a, 7, 4)
    k.box('lamp', -0.05, 0.78, 0.43, 0.0, 0.795, 0.48, GREEN)
    k.box('plate', 0.1, 0.24, 0.39, 0.36, 0.5, 0.396, BLACK)
    return k


def lt_photobooth():
    """Four pictures for a coin: 1.4 by 2.2, 2.2 high, its long sides at -x and +x."""
    k = Kit(920)
    k.whole = 0.94
    k.box('worn', -0.68, 0.06, -1.08, 0.68, 2.2, -0.12, 0xe2dfd6, 0.03)
    k.box('worn', -0.68, 0.06, 0.62, 0.68, 2.2, 1.08, 0xe2dfd6, 0.03)
    k.box('worn', -0.68, 1.94, -1.08, 0.68, 2.2, 1.08, 0xe2dfd6, 0.03)
    k.box('plate', -0.7, 0, -1.1, 0.7, 0.1, 1.1, 0x33383a)
    for s in (-1, 1):
        yaw = s * math.pi / 2
        # A curtain of heavy folds.
        n = 22
        rows = [[(s * (0.6 + 0.035 * math.sin(i / n * math.tau * 5)), y, -0.12 + 0.74 * i / n) for i in range(n + 1)] for y in (0.45, 1.94)]
        for f in (False, True):
            k.loft('canvas', rows, 0x8a1f4a, flip=f)
        k.box('lamp', s * 0.681, 1.98, -1.0, s * 0.692, 2.16, 1.0, dim(0xff7ac0, 0.45))
        words(k, 'SMILE! 4 PHOTOS', 0.11, s * 0.693, 2.07, 0, yaw, 0xffffff, 'lamp', 'block', steps=1)
        for i in range(4):
            y = 1.55 - i * 0.32
            k.box('plain', s * 0.681, y - 0.13, -0.96, s * 0.69, y + 0.13, -0.6, 0x20262a)
            k.box('plain', s * 0.69, y - 0.11, -0.94, s * 0.692, y + 0.11, -0.62, (0x9ad0d8, 0xe8c890, 0xd8a0b0, 0xa8c890)[i])
            with k.at(s * 0.693, y, -0.78, yaw):
                # A face, a different one each time.
                ink = 0x2a2024
                k.mesh('plain', [(math.cos(a) * 0.05, 0.02 + math.sin(a) * 0.06, 0) for a in (j / 9 * math.tau for j in range(9))], [tuple(range(9))], (0xe8b890, 0x9a6a48, 0xf0d0b0, 0x6a4632)[i])
                k.mesh('plain', [(math.cos(a) * 0.09, -0.11 + math.sin(a) * 0.07, 0) for a in (j / 6 * math.pi for j in range(7))], [tuple(range(7))], (0xc03a4a, 0x2a6a8a, 0x3a8a5a, 0xd89a2a)[i])
                k.box('plain', -0.052, 0.05 + 0.01 * i, 0.001, 0.052, 0.085, 0.004, ink)
        k.box('worn', s * 0.681, 0.8, 0.72, s * 0.70, 1.4, 1.0, 0x2a3034, 0.01)
        k.box('lamp', s * 0.70, 1.2, 0.76, s * 0.703, 1.34, 0.96, dim(TEAL, 0.5))
    k.box('worn', -0.2, 0.42, 0.3, 0.2, 0.5, 0.62, 0x2a3034)
    return k


def lt_phones():
    """Two telephone boxes side by side: 1.4 by 2, 2.2 high. They open to -x and +x."""
    k = Kit(921)
    k.whole = 0.84
    for s in (-1, 1):
        with k.at(0, 0, s * 0.5):
            for x in (-1, 1):
                for z in (-1, 1):
                    k.box('worn', x * 0.69, 0, z * 0.49, x * 0.62, 2.2, z * 0.42, TINT, 0.01)
            k.box('worn', -0.7, 1.92, -0.5, 0.7, 2.2, 0.5, TINT, 0.02)
            k.box('worn', -0.7, 0, -0.5, 0.7, 0.14, 0.5, TINT)
            k.box('lamp', -0.55, 1.9, -0.36, 0.55, 1.92, 0.36, dim(0xe8fff4, 0.9))
            for x in (-1, 1):
                k.box('lamp', x * 0.701, 1.97, -0.42, x * 0.708, 2.15, 0.42, dim(0x9affe8, 0.4))
                words(k, 'TELEPHONE', 0.1, x * 0.709, 2.06, 0, x * math.pi / 2, 0x0a3a3a, 'plain', 'block', steps=1)
            k.box('plate', -0.03, 0.14, -0.42, 0.03, 1.9, 0.42, 0x54605f)
            for x in (-1, 1):
                k.box('worn', x * 0.03, 0.95, -0.16, x * 0.16, 1.5, 0.16, 0x23292c, 0.01)
                k.tube('plain', [(x * 0.2, 1.06, -0.1), (x * 0.23, 1.2, -0.1), (x * 0.2, 1.34, -0.1)], [0.034, 0.02, 0.034], BLACK, 7)
                k.box('metal', x * 0.16, 1.12, 0.0, x * 0.165, 1.32, 0.12, 0xa8b0b4)
                k.tube('plain', [(x * 0.2, 1.06, -0.1), (x * 0.24, 0.86, -0.05), (x * 0.16, 0.98, 0.05)], 0.008, 0x8a9094, 4)
            for z in (-1, 1):
                for y in (0.14, 0.72, 1.3):
                    k.box('worn', -0.62, y, z * 0.47, 0.62, y + 0.05, z * 0.44, TINT)
    k.box('glass', -0.62, 0.2, -0.008, 0.62, 1.9, 0.008, 0x8ab0ac)
    # Doors, shut: what stops a body here is to be seen.
    for s in (-1, 1):
        for x in (-1, 1):
            for z0, z1 in ((-0.42, 0), (0, 0.42)):
                for a, b, y0, y1 in ((z0, z0 + 0.04, 0.14, 1.92), (z1 - 0.04, z1, 0.14, 1.92), (z0, z1, 0.14, 0.52), (z0, z1, 1.86, 1.92), (z0, z1, 1.16, 1.2)):
                    k.box('worn', x * 0.64, y0, s * 0.5 + a, x * 0.675, y1, s * 0.5 + b, TINT)
                k.box('glass', x * 0.652, 0.52, s * 0.5 + z0 + 0.04, x * 0.66, 1.86, s * 0.5 + z1 - 0.04, 0x8ab0ac)
            k.box('metal', x * 0.675, 0.95, s * 0.5 - 0.09, x * 0.71, 1.25, s * 0.5 - 0.06, 0xa8b0b4)
        k.box('glass', -0.62, 0.2, s * 0.96 - 0.004, 0.62, 1.9, s * 0.96 + 0.004, 0x8ab0ac)
    k.grime(0.5, 0.6)
    return k


def lt_lockers():
    """A wall of parcel boxes with a screen: 1.4 by 1.5, 1.9 high, doors at -x and +x."""
    k = Kit(922)
    k.whole = 0.94
    k.box('worn', -0.68, 0.06, -0.74, 0.68, 1.88, 0.74, 0x23464c, 0.02)
    k.box('plate', -0.66, 0, -0.7, 0.66, 0.07, 0.7, BLACK)
    k.box('worn', -0.7, 1.84, -0.75, 0.7, 1.9, 0.75, 0x1a2a2e, 0.01)
    for s in (-1, 1):
        with k.at(0, 0, 0, s * math.pi / 2):
            cols = [(-0.72, 0.36), (-0.34, 0.3), (-0.02, 0.36), (0.36, 0.36)]
            for c, (x, w) in enumerate(cols):
                y = 0.1
                sizes = ((0.4, 0.2, 0.2, 0.4, 0.5), (0.28, 0.28, 0.28, 0.28, 0.28, 0.28), (0.5, 0.4, 0.2, 0.2, 0.4), (0.2, 0.2, 0.4, 0.4, 0.5))[c]
                for i, h in enumerate(sizes):
                    if not (c == 1 and 2 <= i <= 4):
                        k.box('worn', x + 0.012, y + 0.012, 0.68, x + w - 0.012, y + h - 0.012, 0.697, TINT if (c + i) % 4 else 0xe8a83a, 0.005)
                        k.box('plate', x + w - 0.06, y + h / 2 - 0.03, 0.697, x + w - 0.035, y + h / 2 + 0.03, 0.7, BLACK)
                    y += h
            k.box('lamp', -0.31, 1.0, 0.685, -0.07, 1.3, 0.7, dim(TEAL, 0.45))
            words(k, 'PARCEL', 0.035, -0.19, 1.22, 0.7005, 0, 0xffffff, 'lamp', 'block', steps=1)
            words(k, 'NEST', 0.035, -0.19, 1.12, 0.7005, 0, 0xffffff, 'lamp', 'block', steps=1)
    return k


def lt_arch():
    """A sign across the market, 6.1 wide between two posts, its middle at 0: MARROW STREET above NIGHT MARKET, and bulbs around it. Read from both sides."""
    k = Kit(923)
    k.whole = 0.9
    k.lattice('worn', (-3.0, 0.62, 0), (3.0, 0.62, 0), 0.2, 0.2, 14, 0.022, IRON)
    k.box('worn', -2.5, -0.5, -0.09, 2.5, 0.5, 0.09, 0x16343a, 0.02)
    for x in (-2.0, 2.0):
        k.tube('worn', [(x, 0.5, 0), (x, 0.6, 0)], 0.02, IRON, 5)
    for s in (-1, 1):
        yaw = 0 if s > 0 else math.pi
        neon(k, 'MARROW STREET', 0.16, 0, 0.3, s * 0.115, yaw, TEAL, 0.013)
        words(k, 'Night Market', 0.36, 0, -0.15, s * 0.09, yaw, 0xffb040, 'lamp', 'script', 0.02, steps=1)
        for i in range(27):
            for y in (-0.46, 0.46):
                x = -2.44 + i * 0.1877
                k.box('lamp', x - 0.018, y - 0.018, s * 0.09, x + 0.018, y + 0.018, s * 0.118, WARM if i % 2 else dim(WARM, 0.6))
    return k


def lt_lanterns():
    """Paper lanterns on a rope of six metres along x that sags by a third of one. They hang from 0 downward; the map tints them."""
    k = Kit(924)
    k.rope('plain', (-3, 0, 0), (3, 0, 0), 0.34, 0.009, BLACK, 4, 14)
    for i in range(6):
        t = (i + 0.5) / 6
        x, y = -3 + 6 * t, -0.34 * 4 * t * (1 - t)
        r = 0.17 if i % 2 else 0.14
        k.tube('plain', [(x, y, 0), (x, y - 0.1, 0)], 0.006, BLACK, 3)
        k.lathe('lamp', [(0.05, y - 0.1), (r * 0.8, y - 0.14), (r, y - 0.1 - r), (r, y - 0.14 - r), (r * 0.8, y - 0.1 - r * 2), (0.05, y - 0.14 - r * 2)], TINT, 10, None, x)
        for q in (y - 0.095, y - 0.145 - r * 2):
            k.cyl('plain', x, q - 0.012, 0, q + 0.012, 0.055, BLACK, 8)
        k.tube('plain', [(x, y - 0.15 - r * 2, 0), (x, y - 0.3 - r * 2, 0)], 0.012, 0xd8a030, 4)
    return k


def lt_sconce():
    """A lamp on an arm for posts and walls. The wall is at z 0, the light looks down."""
    k = Kit(925)
    k.box('worn', -0.07, -0.12, 0, 0.07, 0.12, 0.03, DARK, 0.01)
    k.tube('worn', [(0, 0, 0.02), (0, 0.18, 0.12), (0, 0.24, 0.3), (0, 0.16, 0.42)], 0.016, DARK, 6)
    k.lathe('worn', [(0.03, 0.18), (0.08, 0.14), (0.2, 0.02), (0.2, 0.02), (0.17, 0.02)], DARK, 16, None, 0, 0.42)
    k.lathe('lamp', [(0.16, 0.025), (0.1, -0.02), (0.0, -0.04)], 0xffe6c4, 12, None, 0, 0.42)
    k.lathe('lamp', [(0.0, -0.04), (0.1, -0.02), (0.16, 0.025)], 0xffe6c4, 12, None, 0, 0.42)
    return k


if __name__ == '__main__':
    main({f.__name__: f for f in (lt_span, lt_post, lt_train, lt_mast, lt_bridge, lt_stall_dumpling, lt_stall_fruit, lt_stall_fish, lt_stall_trinket, lt_kiosk, lt_freezers, lt_crates, lt_cart, lt_claw, lt_photobooth, lt_phones, lt_lockers, lt_arch, lt_lanterns, lt_sconce)})
