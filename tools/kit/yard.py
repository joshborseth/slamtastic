"""What is built into Drydock: bridge, platforms, roof work, the crane in the warehouse, ropes, lights, and what lies across the water.

blender -b --factory-startup -P tools/kit/yard.py -- [name ...]
"""
import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import Kit, V, fbm, main  # noqa: E402
from dock import DARK, LAMP, ORANGE, STEEL, TEAL, TINT, WHITE, YELLOW, hazard  # noqa: E402


def deck(k, x0, z0, x1, z1, y, col=0x9a9f9e, size=1.2, skip=''):
    """Chequer plates with a seam between them."""
    nx, nz = max(1, round((x1 - x0) / size)), max(1, round((z1 - z0) / size))
    for i in range(nx):
        for j in range(nz):
            a, b = x0 + (x1 - x0) * i / nx, x0 + (x1 - x0) * (i + 1) / nx
            c, d = z0 + (z1 - z0) * j / nz, z0 + (z1 - z0) * (j + 1) / nz
            k.box('tread', a + 0.004, y - 0.05, c + 0.004, b - 0.004, y, d - 0.004, col, skip=skip)


def bridge():
    """The steel bridge over the basin: 19 along x, z -1.1 to 1.1, its deck at y 0.02."""
    k = Kit(41)
    k.light = True
    k.whole = 0.75
    deck(k, -9.5, -1.02, 9.5, 1.02, 0.02)
    for s in (-1, 1):
        k.box('worn', -9.5, -0.42, s * 1.1, 9.5, 0.05, s * 1.0, TINT, 0.015)
        k.box('worn', -9.5, -0.46, s * 1.18, 9.5, -0.4, s * 0.94, TINT)
        # A bow of steel under the deck.
        pts = [(x, -0.45 - 1.0 * (1 - (x / 9.0) ** 2), s * 0.95) for x in [-9 + i * 1.5 for i in range(13)]]
        for a, b in zip(pts, pts[1:]):
            k.beam('worn', a, b, 0.14, 0.16, TINT)
        for p in pts[1:-1]:
            k.beam('worn', p, (p[0], -0.4, p[2]), 0.09, 0.09, TINT, caps=False)
        for x in range(-9, 10):
            k.box('worn', x - 0.02, -0.4, s * 1.13, x + 0.02, 0.03, s * 1.1, TINT)
    for x in (-7.5, -4.5, -1.5, 1.5, 4.5, 7.5):
        k.beam('worn', (x, -0.45 - 1.0 * (1 - (x / 9.0) ** 2), -0.95), (x, -0.45 - 1.0 * (1 - (x / 9.0) ** 2), 0.95), 0.09, 0.09, TINT)
        k.beam('worn', (x, -0.2, -1), (x, -0.2, 1), 0.12, 0.2, TINT)
    k.box('worn', -9.5, 0.02, 0.98, 9.5, 0.035, 1.08, YELLOW, whole=0.6)
    # Rail on the sea side, and a steel shield in the middle.
    k.rail([(-9, 0.02, -1.05), (-1.65, 0.02, -1.05)], 1.05, 0.024, YELLOW)
    k.rail([(1.65, 0.02, -1.05), (9, 0.02, -1.05)], 1.05, 0.024, YELLOW)
    k.box('worn', -1.6, 0.02, -1.08, 1.6, 1.12, -0.84, TINT, 0.02, 0.72)
    for s in (0, math.pi):
        with k.at(0, 0, -0.96, s):
            k.box('worn', -1.5, 0.3, 0.12, 1.5, 0.84, 0.123, YELLOW, whole=0.7, skip='klrtb')
            hazard(k, -1.5, 0.3, 0.124, 1.5, 0.84, 6)
            for x in (-1.45, -0.5, 0.5, 1.45):
                for y in (0.14, 1.0):
                    k.cyl('worn', x, y - 0.02, 0.13, y + 0.02, 0.03, STEEL, 6)
    for s in (-1, 1):
        for x in (-5.2, 5.2):
            k.box('lamp', x - 0.12, -0.12, s * 1.12, x + 0.12, -0.04, s * 1.13, LAMP)
    return k


def stand():
    """A platform to leap from, 3.2 by 8 metres at 2.6, stairs toward +z down to z 8.2."""
    k = Kit(42)
    k.light = True
    k.whole = 0.76
    deck(k, -1.52, -3.94, 1.52, 3.94, 2.6)
    for x in (-1.6, 1.52):
        k.box('worn', x, 2.36, -3.92, x + 0.08, 2.64, 3.92, TINT, 0.01)
    for z in (-4, 3.92):
        k.box('worn', -1.6, 2.36, z, 1.6, 2.6 if z > 0 else 2.64, z + 0.08, TINT, 0.01)
    for z in (-2.7, -1.35, 0, 1.35, 2.7):
        k.box('worn', -1.52, 2.4, z - 0.05, 1.52, 2.54, z + 0.05, TINT)
    # Pale sheets between the joists, so it is not a black hole one runs into, and a tube in its cage.
    k.box('worn', -1.52, 2.535, -3.92, 1.52, 2.545, 3.92, 0xd6d2c4, whole=0.86, skip='t')
    k.box('worn', -0.1, 2.33, -0.6, 0.1, 2.4, 0.6, 0xe6e2d6, 0.01, 0.9)
    k.box('lamp', -0.05, 2.305, -0.56, 0.05, 2.335, 0.56, 0xe8c48a)
    k.tube('worn', [(0.14, 2.38, -3.9), (0.14, 2.38, 3.9)], 0.018, 0x2c3234, 5)
    for x in (-1.35, 1.35):
        k.beam('worn', (x, 2.4, -3.9), (x, 2.4, 3.9), 0.12, 0.2, TINT)
        for z in (-3.65, 3.55):
            k.box('worn', x - 0.15, 0, z - 0.15, x + 0.15, 0.06, z + 0.15, STEEL, whole=0.4)
            for q in ((-0.13, -0.1), (0.1, 0.13)):
                k.box('worn', x + q[0], 0.05, z - 0.13, x + q[1], 2.3, z + 0.13, TINT)
            k.box('worn', x - 0.12, 0.05, z - 0.015, x + 0.12, 2.3, z + 0.015, TINT)
            k.box('worn', x - 0.135, 0.1, z - 0.135, x + 0.135, 0.9, z + 0.135, YELLOW, whole=0.6, skip='tb')
            d = 1 if z < 0 else -1
            k.beam('worn', (x, 1.6, z), (x, 2.35, z + d * 0.75), 0.07, 0.07, TINT)
            k.beam('worn', (x, 1.6, z), (x - math.copysign(0.75, x), 2.35, z), 0.07, 0.07, TINT)
    # Yellow edge toward the leap.
    for x in (-1.6, 1.5):
        k.box('worn', x, 2.601, -3.95, x + 0.1, 2.645, 3.95, YELLOW, whole=0.65)
    flight(k, 0.9, 2.6, 4.0, 8.2)
    return k


def flight(k, half, high, z0, z1, rail=True):
    """Steel steps from (z1, 0) up to (z0, high)."""
    n = round(high / 0.2)
    for i in range(n):
        y, z = high * (i + 0.5) / n + 0.02, z1 + (z0 - z1) * (i + 0.5) / n
        k.box('tread', -half + 0.05, y - 0.05, z - 0.17, half - 0.05, y, z + 0.17, 0x9a9f9e)
        k.box('worn', -half + 0.05, y - 0.05, z + 0.15, half - 0.05, y + 0.003, z + 0.175, YELLOW, whole=0.6)
    for s in (-1, 1):
        k.beam('worn', (s * half, 0.0, z1 + 0.05), (s * half, high - 0.05, z0), 0.06, 0.26, TINT)
        if rail:
            for f, r in ((1.0, 0.024), (0.55, 0.018)):
                k.tube('worn', [(s * half, f, z1), (s * half, high + f, z0)], r, YELLOW, 6)
            for t in (0.0, 0.33, 0.66, 1):
                p = V(s * half, high * t, z1 + (z0 - z1) * t)
                k.tube('worn', [p, p + V(0, 1.0, 0)], 0.022, YELLOW, 6, caps=False)


def middeck():
    """The deck on the middle container: x +-3.6, z +-2, y 2.6 to 2.76, a rail along -z."""
    k = Kit(43)
    k.light = True
    k.whole = 0.75
    deck(k, -3.52, -1.92, 3.52, 1.92, 2.76)
    for z in (-2, 1.92):
        k.box('worn', -3.6, 2.58, z, 3.6, 2.78, z + 0.08, TINT, 0.01)
    for x in (-3.6, 3.52):
        k.box('worn', x, 2.58, -1.92, x + 0.08, 2.78, 1.92, TINT, 0.01)
    for x in (-3.3, -1.1, 1.1, 3.3):
        for s in (-1, 1):
            k.beam('worn', (x, 1.9, s * 1.24), (x, 2.6, s * 1.9), 0.08, 0.08, TINT)
            k.box('worn', x - 0.07, 1.7, s * 1.21, x + 0.07, 2.6, s * 1.27, TINT)
    k.rail([(-3.56, 2.76, -1.95), (3.56, 2.76, -1.95)], 1.05, 0.024, YELLOW)
    with k.at(0, 2.76, -1.95):
        k.box('canvas', -2.6, 0.12, -0.03, -0.4, 0.98, -0.02, ORANGE)
        k.box('canvas', -2.6, 0.12, 0.02, -0.4, 0.98, 0.03, ORANGE)
    # Black and yellow along both rims, joists and tubes in cages under what stands out, a cable from one to the next.
    for z, yaw in ((2.0, 0), (-2.0, math.pi)):
        with k.at(0, 0, z, yaw):
            k.box('worn', -3.6, 2.6, 0, 3.6, 2.76, 0.004, YELLOW, whole=0.8, skip='k')
            hazard(k, -3.58, 2.6, 0.004, 3.58, 2.76, 22)
    for s in (-1, 1):
        k.box('worn', -3.52, 2.69, min(s * 1.24, s * 1.92), 3.52, 2.7, max(s * 1.24, s * 1.92), 0xd6d2c4, whole=0.86, skip='t')
        for x in [-3.0 + i * 0.75 for i in range(9)]:
            k.box('worn', x - 0.03, 2.6, min(s * 1.26, s * 1.92), x + 0.03, 2.7, max(s * 1.26, s * 1.92), TINT)
        k.tube('worn', [(-3.4, 2.57, s * 1.36), (3.4, 2.57, s * 1.36)], 0.018, 0x2c3234, 5)
        for x in (-2.2, 0, 2.2):
            k.box('worn', x - 0.5, 2.53, s * 1.6 - 0.09, x + 0.5, 2.6, s * 1.6 + 0.09, 0xe6e2d6, 0.01, 0.9)
            k.box('lamp', x - 0.46, 2.505, s * 1.6 - 0.05, x + 0.46, 2.535, s * 1.6 + 0.05, 0xe8c48a)
            for q in range(6):
                k.box('worn', x - 0.48 + q * 0.192 - 0.006, 2.49, s * 1.6 - 0.08, x - 0.48 + q * 0.192 + 0.006, 2.53, s * 1.6 + 0.08, 0x2c3234)
    return k


def wayboard():
    """The board that says where one is: the way to either bay, and the harbour between them. 4.4 along x, 0.85 to 2.15 high, it hangs on a wall behind it."""
    k = Kit(48)
    k.whole = 0.88
    BLUE, RED, SEA, LAND = 0x174a88, 0xa82a12, 0x3f93a6, 0xd8c890
    k.box('worn', -2.25, 0.82, 0, 2.25, 2.18, 0.05, DARK, 0.01)
    for s, col, word in ((-1, BLUE, 'BAY 1'), (1, RED, 'BAY 2')):
        x0, x1 = sorted((s * 0.86, s * 2.19))
        k.box('worn', x0, 0.88, 0.05, x1, 2.12, 0.056, col, skip='k')
        m = s * 1.52
        k.text(word, 0.3, m, 1.18, 0.056, 0, WHITE)
        k.mesh('worn', [(m - s * 0.42, 1.72, 0.06), (m + s * 0.08, 1.72, 0.06), (m - s * 0.42, 1.88, 0.06), (m + s * 0.08, 1.88, 0.06), (m + s * 0.08, 1.56, 0.06), (m + s * 0.08, 2.04, 0.06), (m + s * 0.46, 1.8, 0.06)],
               [(0, 1, 3, 2) if s > 0 else (2, 3, 1, 0), (4, 6, 5) if s > 0 else (5, 6, 4)], WHITE)
    k.box('worn', -0.8, 0.88, 0.05, 0.8, 2.12, 0.056, LAND, skip='k')
    k.box('worn', -0.76, 1.62, 0.056, 0.76, 2.08, 0.058, SEA, skip='k')
    k.box('worn', -0.22, 1.36, 0.056, 0.22, 1.64, 0.0582, SEA, skip='k')
    k.box('worn', -0.6, 1.8, 0.058, 0.55, 1.94, 0.0605, RED, skip='k')
    k.box('worn', -0.36, 0.96, 0.056, 0.36, 1.14, 0.0585, 0x9a4a34, skip='k')
    for i, (x, y, c) in enumerate(((-0.55, 1.42, BLUE), (-0.42, 1.24, 0xdc9c26), (-0.62, 1.1, 0x187a7c), (0.5, 1.45, RED), (0.62, 1.26, 0x5596b4), (0.46, 1.08, 0xdc9c26), (-0.06, 1.22, 0xdc9c26))):
        k.box('worn', x - 0.08, y - 0.035, 0.056, x + 0.08, y + 0.035, 0.0585, c, skip='k')
    pts = [(math.cos(t) * 0.045, 1.3 + math.sin(t) * 0.045, 0.062) for t in [i / 12 * math.tau for i in range(12)]]
    k.mesh('worn', pts, [tuple(range(12))], RED)
    for x in (-1.5, 0, 1.5):
        k.tube('worn', [(x, 2.18, 0.02), (x, 2.3, 0.1), (x, 2.32, 0.3), (x, 2.25, 0.38)], 0.014, DARK, 5)
        k.lathe('worn', [(0.03, 2.27), (0.05, 2.24), (0.13, 2.16), (0.12, 2.16), (0.03, 2.23)], TINT, 12, x=x, z=0.4)
        k.lathe('lamp', [(0, 2.165), (0.075, 2.18), (0, 2.21)], 0xe8b878, 10, x=x, z=0.4)
    for x in (-2.16, 2.16):
        for y in (0.9, 2.1):
            k.bolts('worn', [((x, y, 0.056), (0, 0, 1))], 0.02, 0xb0b4b4)
    return k


def gang():
    """A ramp of steel plate that rises toward +x: 4.18 long, 2 wide, 2.6 high, closed below."""
    k = Kit(44)
    k.light = True
    k.whole = 0.7
    L, H = 4.18, 2.6
    n = 4
    for i in range(n):
        a, b = i / n, (i + 1) / n
        k.mesh('tread', [(L * a + 0.01, H * a, 0.92), (L * b, H * b, 0.92), (L * b, H * b, -0.92), (L * a + 0.01, H * a, -0.92)], [(0, 1, 2, 3)], 0x9a9f9e, uv=[(0, a * 4.4), (0, b * 4.4), (1.7, b * 4.4), (1.7, a * 4.4)])
    for i in range(1, 15):
        t = i / 15
        k.beam('worn', (L * t, H * t + 0.012, -0.85), (L * t, H * t + 0.012, 0.85), 0.05, 0.03, YELLOW, whole=0.45, caps=False)
    for s in (-1, 1):
        k.beam('worn', (0.02, 0.0, s * 0.95), (L, H - 0.01, s * 0.95), 0.1, 0.16, TINT)
        q = [(0.3, 0.0, s * 0.93), (L, 0.0, s * 0.93), (L, H - 0.1, s * 0.93), (0.3, 0.1, s * 0.93)]
        k.mesh('worn', q, [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)], TINT, 0.7)
        for x in (1.05, 2.1, 3.15, 4.12):
            k.box('worn', x - 0.04, 0, s * 0.93, x + 0.04, H * x / L - 0.05, s * 0.975, TINT)
        with k.at(0, 0, s * 0.934, 0 if s > 0 else math.pi):
            hazard(k, 1.15 if s > 0 else -L + 0.1, 0.05, 0, L - 0.1 if s > 0 else -1.15, 0.5, 8)
    k.box('worn', L - 0.02, 0, -0.95, L, H, 0.95, TINT)
    return k


def roofbeam():
    """A truss across the warehouse: 13.2 along z, from y 0 (bottom rail) to y 1.05."""
    k = Kit(45)
    k.whole = 0.8
    H = 6.6
    for y in (0.05, 1.0):
        for x in (-0.07, 0.07):
            k.box('worn', x - 0.045, y - 0.05, -H, x + 0.045, y + 0.05, H, TINT)
    n = 10
    for i in range(n + 1):
        z = -H + 2 * H * i / n
        k.box('worn', -0.03, 0.05, z - 0.04, 0.03, 1.0, z + 0.04, TINT)
        if i < n:
            w = 2 * H / n
            a, b = (0.08, 0.97) if i < n / 2 else (0.97, 0.08)
            k.beam('worn', (0, b, z), (0, a, z + w), 0.05, 0.07, TINT, caps=False)
        k.box('worn', -0.05, -0.02, z - 0.13, 0.05, 0.2, z + 0.13, TINT)
    for s in (-1, 1):
        k.box('worn', -0.16, -0.25, s * H, 0.16, 0.0, s * (H - 0.35), TINT)
    return k


def lantern():
    """A long skylight without most of its glass: 23.6 along x, 2.6 wide, 1.1 high."""
    k = Kit(46)
    k.whole = 0.7
    n = 16
    for i in range(n + 1):
        x = -11.8 + i * 23.6 / n
        for s in (-1, 1):
            k.beam('worn', (x, 0.1, s * 1.3), (x, 1.05, 0), 0.05, 0.08, TINT, caps=False)
            if i < n and k.rnd.random() < 0.3:
                w = 23.6 / n - 0.05
                q = [(x + 0.03, 0.14, s * 1.27), (x + w, 0.14, s * 1.27), (x + w, 0.6, s * 0.62), (x + 0.03, 0.6, s * 0.62)]
                k.mesh('glass', q, [(0, 1, 2, 3), (3, 2, 1, 0)], 0xffffff)
    for s in (-1, 1):
        k.box('worn', -11.9, -0.02, s * 1.25, 11.9, 0.18, s * 1.4, TINT, 0.02)
        k.beam('worn', (-11.8, 0.6, s * 0.64), (11.8, 0.6, s * 0.64), 0.04, 0.05, TINT)
    k.beam('worn', (-11.9, 1.07, 0), (11.9, 1.07, 0), 0.16, 0.08, TINT)
    for s in (-1, 1):
        k.mesh('worn', [(s * 11.85, 0.1, -1.3), (s * 11.85, 0.1, 1.3), (s * 11.85, 1.05, 0)], [(0, 1, 2) if s < 0 else (2, 1, 0), (2, 1, 0) if s < 0 else (0, 1, 2)], TINT)
    return k


def panes():
    """New panes for that skylight: wired glass, milky with rain and with what light there is behind it. A few are older than the rest."""
    k = Kit(47)
    n, w = 16, 23.6 / 16
    for i in range(n):
        for s in (-1, 1):
            x, c = -11.8 + i * w, k.rnd.choice((0x33454e, 0x33454e, 0x3a4d56, 0x2b3b45, 0x43545a))
            q = [(x + 0.03, 0.13, s * 1.25), (x + w - 0.03, 0.13, s * 1.25), (x + w - 0.03, 1.02, s * 0.03), (x + 0.03, 1.02, s * 0.03)]
            k.mesh('lamp', q, [(0, 1, 2, 3), (3, 2, 1, 0)], c)
    return k


def solid_text(k, words, high, deep, x, y, z, yaw, face, side, mat='worn', wide=1.0, whole=0.85):
    """Letters cut from thick plate, facing +z before the turn, standing on y."""
    c = bpy.data.curves.new('t', 'FONT')
    from kit import font
    c.body, c.size, c.align_x, c.align_y, c.resolution_u, c.extrude, c.font = words, high * 1.42, 'CENTER', 'BOTTOM_BASELINE', 3, deep / 2, font()
    o = bpy.data.objects.new('t', c)
    bpy.context.scene.collection.objects.link(o)
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    pts = [(v.co.x * wide, v.co.y, v.co.z) for v in me.vertices]
    with k.at(x, y, z, yaw):
        k.mesh(mat, pts, [tuple(p.vertices) for p in me.polygons if abs(p.normal.z) > 0.7], face, whole)
        k.mesh('worn', pts, [tuple(p.vertices) for p in me.polygons if abs(p.normal.z) <= 0.7], side, 0.7)
    bpy.data.objects.remove(o)


def bigsign():
    """DRYDOCK 7 on a frame, to stand on the edge of the roof and look toward +z. 13 metres wide."""
    k = Kit(47)
    k.whole = 0.7
    solid_text(k, 'DRYDOCK 7', 1.75, 0.22, 0, 0.55, 0, 0, 0xf23c16, 0xf4e6c8, wide=1.32, whole=0.93)
    for y in (0.35, 1.0, 2.0):
        k.box('worn', -6.1, y, -0.26, 6.1, y + 0.08, -0.18, DARK)
    for i in range(9):
        x = -6 + i * 1.5
        k.box('worn', x - 0.04, 0, -0.26, x + 0.04, 2.3, -0.18, DARK)
        k.beam('worn', (x, 1.9, -0.24), (x, 0, -1.3), 0.05, 0.05, DARK, caps=False)
    for i in range(5):
        x = -5 + i * 2.5
        k.beam('worn', (x, 0.35, -0.2), (x, 0.28, 0.7), 0.04, 0.04, DARK)
        k.box('worn', x - 0.18, 0.2, 0.62, x + 0.18, 0.32, 0.84, DARK, 0.02)
        k.box('lamp', x - 0.15, 0.32, 0.64, x + 0.15, 0.335, 0.82, LAMP)
    return k


def gantry():
    """The crane under the warehouse roof: spans z +-4.4, rails at y 0, a trolley with chain and hook. Yellow."""
    k = Kit(48)
    k.whole = 0.82
    for x in (-0.55, 0.55):
        k.box('worn', x - 0.13, 0.1, -4.4, x + 0.13, 0.52, 4.4, YELLOW, 0.02)
        with k.at(x, 0, 0, math.pi / 2 if x > 0 else -math.pi / 2):
            k.box('worn', -1.1, 0.17, 0.131, 1.1, 0.45, 0.133, WHITE)
            k.text('5 T', 0.2, 0, 0.31, 0.134, 0, DARK, whole=0.9, steps=1)
            for a in (-4.3, 3.2):
                hazard(k, a, 0.12, 0.131, a + 1.1, 0.5, 4)
    for s in (-1, 1):
        k.box('worn', -0.95, 0.02, s * 4.4 - 0.14, 0.95, 0.34, s * 4.4 + 0.14, YELLOW, 0.03)
        for x in (-0.75, 0.75):
            with k.at(x, 0.1, s * 4.4, 0, math.pi / 2):
                k.cyl('worn', 0, -0.05, 0, 0.05, 0.13, STEEL, 12)
    k.box('worn', -0.62, 0.52, 0.3, 0.62, 0.62, 1.3, DARK)
    k.box('worn', -0.4, 0.62, 0.4, 0.4, 0.95, 1.2, ORANGE, 0.05)
    with k.at(0, 0.36, 0.8, 0, 0, math.pi / 2):
        k.cyl('worn', 0, -0.35, 0, 0.35, 0.17, DARK, 14)
    k.chain('worn', [(0, 0.2, 0.8), (0, -1.1, 0.8)], 0.12, 0.018, whole=0.4, n=3, m=6)
    k.box('worn', -0.12, -1.35, 0.68, 0.12, -1.08, 0.92, YELLOW, 0.03)
    k.tube('worn', [(0, -1.35, 0.8), (0.0, -1.45, 0.8), (0.09, -1.55, 0.8), (0.05, -1.68, 0.8), (-0.06, -1.68, 0.8), (-0.1, -1.58, 0.8)], [0.035, 0.035, 0.045, 0.045, 0.035, 0.015], DARK, 7, 0.4)
    k.tube('plate', [(0.6, 0.3, 2.4), (0.62, -1.6, 2.4)], 0.012, 0x151617, 5)
    k.box('worn', 0.56, -1.95, 2.35, 0.68, -1.6, 2.45, YELLOW, 0.02)
    return k


def runway():
    """The rail the warehouse crane runs on: 29.2 along x, its top at y 0."""
    k = Kit(49)
    k.whole = 0.8
    k.box('worn', -14.6, -0.06, -0.12, 14.6, -0.03, 0.12, TINT)
    k.box('worn', -14.6, -0.34, -0.12, 14.6, -0.31, 0.12, TINT)
    k.box('worn', -14.6, -0.31, -0.02, 14.6, -0.06, 0.02, TINT)
    k.box('plate', -14.6, -0.03, -0.03, 14.6, 0.0, 0.03, 0x5a5754)
    for i in range(15):
        x = -14 + i * 2
        k.box('worn', x - 0.02, -0.31, -0.11, x + 0.02, -0.06, 0.11, TINT)
    return k


def office():
    """A site office the size of a container: 6.1 along x, lit windows and a door toward +z."""
    k = Kit(50)
    k.light = True
    k.whole = 0.86
    L, W, H = 3.05, 1.22, 2.6
    for s in (-1, 1):
        with k.at(-L * s, 0.12, s * W, 0 if s > 0 else math.pi):
            k.ribs('worn', 2 * L, H - 0.24, 0.2, 0.02, TINT, 1)
        with k.at(s * L, 0.12, s * W, s * math.pi / 2):
            k.ribs('worn', 2 * W, H - 0.24, 0.2, 0.02, TINT, 1)
    k.box('worn', -L - 0.02, 0, -W - 0.02, L + 0.02, 0.14, W + 0.02, DARK, 0.02)
    k.box('worn', -L - 0.03, H - 0.14, -W - 0.03, L + 0.03, H, W + 0.03, WHITE, 0.02)
    for x in (-L, L):
        for z in (-W, W):
            k.box('worn', x - 0.07, 0.1, z - 0.07, x + 0.07, H - 0.1, z + 0.07, WHITE, 0.01)
    for x0, x1 in ((-2.5, -1.0), (-0.6, 0.9)):
        k.box('worn', x0 - 0.07, 1.0, W, x1 + 0.07, 2.12, W + 0.05, WHITE, 0.01, 0.92)
        k.box('lamp', x0, 1.07, W + 0.02, x1, 2.05, W + 0.054, 0xa87838, skip='k')
        n = 11
        for i in range(n):
            k.box('worn', x0, 2.0 - i * 0.05, W + 0.054, x1, 2.03 - i * 0.05, W + 0.062, 0xd8d2c0, whole=1)
        k.box('worn', (x0 + x1) / 2 - 0.02, 1.07, W + 0.05, (x0 + x1) / 2 + 0.02, 2.05, W + 0.075, WHITE, whole=0.95)
        k.box('worn', x0 - 0.1, 0.98, W, x1 + 0.1, 1.03, W + 0.12, WHITE)
    k.box('worn', 1.5, 0.14, W - 0.01, 2.45, 2.2, W + 0.05, WHITE, 0.01, 0.92)
    k.box('worn', 1.57, 0.16, W + 0.05, 2.38, 2.13, W + 0.07, ORANGE, 0.01, 0.9)
    k.box('lamp', 1.75, 1.35, W + 0.07, 2.2, 1.95, W + 0.074, 0xa87838, skip='k')
    k.box('worn', 2.26, 1.05, W + 0.07, 2.32, 1.2, W + 0.13, STEEL, 0.01)
    k.box('worn', 1.35, 2.25, W, 2.6, 2.29, W + 0.55, WHITE)
    k.box('worn', 1.4, 0, W + 0.05, 2.55, 0.14, W + 0.65, STEEL, 0.01, 0.5)
    k.box('worn', -2.7, 0.45, -W - 0.35, -1.8, 1.05, -W, WHITE, 0.03)
    k.box('worn', -1.7, H, -0.5, -0.7, H + 0.42, 0.5, WHITE, 0.04)
    k.cyl('plate', -1.2, H + 0.42, 0, H + 0.45, 0.36, 0x1c1e1f, 14)
    k.tube('worn', [(2.7, H, -0.9), (2.7, H + 2.0, -0.9)], 0.02, STEEL, 5)
    return k


def stage():
    """A plank on ropes where someone is painting the hull, 3 metres along x, ropes 2.6 up, pots and a roller. The wall is at z 0."""
    k = Kit(51)
    k.box('timber', -1.5, 0, 0.12, 1.5, 0.05, 0.42, 0xd8a860)
    for s in (-1, 1):
        k.box('timber', s * 1.3 - 0.04, -0.06, 0.02, s * 1.3 + 0.04, 0.0, 0.5, 0xb98a52)
        for z in (0.06, 0.46):
            k.tube('canvas', [(s * 1.3, -0.03, z), (s * 1.3, 0.7, 0.24), (s * 1.3, 2.6, 0.08)], 0.014, 0xe8dcc0, 5, 1, False)
    for x, c in ((-0.6, 0xc23a1c), (-0.35, 0xe4ddcb), (0.8, 0x0f6f78)):
        k.lathe('worn', [(0.08, 0.05), (0.09, 0.27), (0.09, 0.27), (0.082, 0.26), (0.0, 0.24)], c, 12, 0.9, x, 0.28)
    with k.at(0.3, 0.07, 0.3, 0.4, 0, 0):
        k.tube('worn', [(0, 0, 0), (0.7, 0.0, 0)], 0.012, STEEL, 5)
        k.tube('canvas', [(0.7, 0.0, -0.12), (0.7, 0.0, 0.12)], 0.035, 0xc23a1c, 8)
    return k


def moorings():
    """The lines of the ship, from its hawse holes to the posts on the quay. In the places of the map."""
    k = Kit(52)
    for x0, x1, sag in ((-14.6, -18.33, 0.7), (-14.6, -11.67, 0.5), (13.9, 18.33, 0.7), (13.9, 11.67, 0.5)):
        for d in (0, 0.14):
            k.rope('canvas', (x0 + d, 5.34, -23.55), (x1 + d * 0.6, 0.34, -21.3), sag + d, 0.03, 0x2f7fb0 if x0 < 0 else 0xe07a2a, 5, 12)
    return k


def rungs():
    """An iron ladder down a quay wall that faces +z, top at y 0, 3 metres."""
    k = Kit(53)
    for s in (-1, 1):
        k.tube('worn', [(s * 0.24, -3, 0.12), (s * 0.24, 0.0, 0.12), (s * 0.24, 0.5, 0.05), (s * 0.24, 0.5, -0.3), (s * 0.24, 0.0, -0.42)], 0.028, YELLOW, 6, 0.55)
    for i in range(10):
        k.beam('worn', (-0.24, -0.15 - i * 0.3, 0.12), (0.24, -0.15 - i * 0.3, 0.12), 0.03, 0.03, YELLOW, caps=False, whole=0.4)
    return k


def bulbs():
    """Ten bulbs on a wire, 8 metres along x, ends at y 0."""
    k = Kit(54)
    f = lambda t: V(-4 + 8 * t, -0.62 * 4 * t * (1 - t), 0)
    k.tube('plate', [f(i / 20) for i in range(21)], 0.011, 0x101112, 4, caps=False)
    for i in range(10):
        p = f((i + 0.5) / 10)
        k.cyl('plate', p.x, p.y - 0.1, p.z, p.y, 0.022, 0x101112, 6)
        k.lathe('lamp', [(0.0, p.y - 0.23), (0.035, p.y - 0.21), (0.048, p.y - 0.17), (0.022, p.y - 0.1)], 0xffc36a, 8, x=p.x, z=p.z)
    return k


def gulls():
    """Three gulls on the wing, 5 to 9 metres from the middle: a map lets them circle."""
    k = Kit(55)
    for a, r, y, tilt in ((0.0, 9, 0, 0.35), (2.0, 6.5, 1.6, 0.45), (4.1, 7.6, -1.1, 0.3)):
        # Heading along the circle, leaning into it.
        with k.at(math.cos(a) * r, y, math.sin(a) * r, -a, 0, 0):
            with k.at(0, 0, 0, 0, 0, tilt):
                k.tube('plaster', [(0, 0, -0.27), (0, 0.01, -0.2), (0, 0, 0.02), (0, 0.0, 0.17), (0, 0.02, 0.26)], [0.012, 0.045, 0.07, 0.045, 0.01], 0xffffff if False else 0xf6f4ee, 7)
                k.tube('plaster', [(0, 0.02, -0.25), (0, 0.01, -0.33)], [0.014, 0.004], 0xf0a020, 5)
                k.mesh('plaster', [(-0.03, 0.01, 0.2), (0.03, 0.01, 0.2), (0.09, 0.01, 0.4), (-0.09, 0.01, 0.4)], [(0, 1, 2, 3), (3, 2, 1, 0)], 0xf6f4ee)
                for s in (-1, 1):
                    P = [(0.05, 0.03, -0.12), (0.05, 0.03, 0.1), (0.36, 0.14, -0.16), (0.36, 0.13, 0.06), (0.66, 0.08, -0.02), (0.62, 0.08, 0.1), (0.78, 0.05, 0.12)]
                    P = [(s * x, y1, z) for x, y1, z in P]
                    for q, c in (((0, 1, 3, 2), 0xb9c2c6), ((2, 3, 5, 4), 0xa8b2b8), ((4, 5, 6), 0x1c1e20)):
                        k.mesh('plaster', [P[i] for i in q], [tuple(range(len(q))), tuple(range(len(q)))[::-1]], c)
    return k


def lighthouse():
    """Red and white, 21 metres, on its rock at the end of a mole that runs 90 metres toward -x."""
    k = Kit(56)
    n = 5
    r = lambda y: 2.6 - 0.95 * y / 15
    for i in range(n):
        y0, y1 = 2 + i * 3, 5 + i * 3
        k.lathe('plaster', [(r(y0 - 2), y0), (r(y1 - 2), y1)], 0xd8361e if i % 2 == 0 else 0xf4efe2, 20)
    k.lathe('plaster', [(3.2, 1.2), (3.2, 2.0), (3.2, 2.0), (2.6, 2.05)], 0xcfc8b8, 20)
    k.lathe('worn', [(1.7, 16.9), (2.4, 17.2), (2.4, 17.45), (2.4, 17.45), (0, 17.46)], DARK, 20)
    k.lathe('lamp', [(1.15, 17.5), (1.15, 19.4)], 0xffe0a0, 14)
    for i in range(8):
        a = i / 8 * math.tau
        k.beam('worn', (math.cos(a) * 1.18, 17.45, math.sin(a) * 1.18), (math.cos(a) * 1.18, 19.45, math.sin(a) * 1.18), 0.1, 0.1, DARK)
        b = (i + 1) / 8 * math.tau
        for y in (18.0, 18.5):
            k.beam('worn', (math.cos(a) * 2.3, y, math.sin(a) * 2.3), (math.cos(b) * 2.3, y, math.sin(b) * 2.3), 0.06, 0.06, WHITE)
    k.lathe('worn', [(1.5, 19.4), (1.3, 20.0), (0.4, 20.8), (0.1, 21.0), (0.06, 22.4)], 0xd8361e, 16)
    k.box('plaster', -7.5, 1.4, -1.8, -3.2, 4.2, 1.8, 0xf4efe2)
    k.mesh('plaster', [(-7.8, 4.2, -2.1), (-2.9, 4.2, -2.1), (-2.9, 4.2, 2.1), (-7.8, 4.2, 2.1), (-7.8, 5.6, 0), (-2.9, 5.6, 0)], [(3, 2, 5, 4), (1, 0, 4, 5), (0, 3, 4), (2, 1, 5)], 0xb8482c)
    # The mole: a wall and thrown rock on both sides.
    k.box('concrete', -92, -3, -2.2, 3.5, 1.3, 2.2, 0xcfc8b8, 0.1)
    k.box('concrete', -92, 1.3, -2.4, -6, 2.5, -1.7, 0xc2bbab, 0.1)
    rnd = k.rnd
    for i in range(150):
        a = rnd.random()
        s = 1 if i % 2 else -1
        x = -94 + a * 100
        if x > 3:
            z = rnd.uniform(-4, 4)
        else:
            z = s * rnd.uniform(2.4, 5.6)
        boulder(k, x, -1.9 + (5.8 - min(5.6, abs(z))) * 0.7 + rnd.uniform(-0.3, 0.3), z, rnd.uniform(0.8, 1.7), (0x9a8f7e, 0x857a6b, 0xada190)[i % 3])
    return k


def boulder(k, x, y, z, r, col):
    rnd = k.rnd
    pts = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                pts.append((x + sx * r * rnd.uniform(0.45, 0.75), y + sy * r * rnd.uniform(0.35, 0.6), z + sz * r * rnd.uniform(0.45, 0.75)))
    k.mesh('plaster', pts, [(0, 1, 3, 2), (5, 4, 6, 7), (0, 4, 5, 1), (3, 7, 6, 2), (1, 5, 7, 3), (4, 0, 2, 6)], col)


def ridge(k, f, x0, x1, z0, z1, high, nx, nz, cols, shore=0.0):
    """Hills from a height function; low ground dips under y 0."""
    rows, cc = [], []
    from kit import lin
    lo, hi, rock = (lin(c) for c in cols)
    for j in range(nz + 1):
        row, cr = [], []
        for i in range(nx + 1):
            x, z = x0 + (x1 - x0) * i / nx, z0 + (z1 - z0) * j / nz
            y = high(x, z)
            row.append((x, y, z))
            t = max(0, min(1, y / 60 + 0.25 * f(x * 0.06, z * 0.06)))
            e = abs(f(x * 0.11 + 9, z * 0.11)) ** 0.7
            c = [a + (b - a) * t for a, b in zip(lo, hi)]
            c = [a * (0.75 + 0.5 * e) for a in c]
            cr.append((*c, 1))
        rows.append(row)
        cc.append(cr)
    k.loft('plaster', rows, 0x808080, cols=cc, flip=True, smooth=True, tile=12)


def town():
    """A steep green hill 60 metres high with a port town climbing it, seen from -x. 260 long in z, 130 deep in x."""
    k = Kit(57)
    f = fbm(8)

    def high(x, z):
        u = max(0, min(1, x / 105))
        edge = max(0, 1 - (abs(z) / 135) ** 3)
        return (62 + 12 * f(z * 0.02, 3)) * (u * u * (3 - 2 * u)) * edge + 3.2 * f(x * 0.05, z * 0.05) * u - 1.5 + 2.2 * min(1, max(0, x / 8))
    ridge(k, f, -4, 130, -140, 140, high, 26, 48, (0x6e7a3a, 0x8c8a4c, 0x9a8f7e))
    walls = (0xf6ead2, 0xf3c98a, 0xe89a7c, 0xf7d9b0, 0xd9e2dc, 0xf0b27a, 0xf4efe2, 0xc9dbe0)
    roofs = (0xb8482c, 0xa53e28, 0xc4603a, 0x8a3a2a)
    rnd = k.rnd

    def home(x, z, w, d, h, wall, roof, floor=None):
        y = high(x + d / 2, z) if floor is None else floor
        g = min(high(x, z - w / 2), high(x, z + w / 2), y) - 1.5
        t = y + h
        p = [(x, g, z - w / 2), (x, g, z + w / 2), (x + d, g, z + w / 2), (x + d, g, z - w / 2), (x, t, z - w / 2), (x, t, z + w / 2), (x + d, t, z + w / 2), (x + d, t, z - w / 2)]
        k.mesh('plaster', p, [(0, 1, 5, 4), (1, 2, 6, 5), (3, 0, 4, 7)], wall)
        e = 0.4
        r = w * 0.32
        q = [(x - e, t, z - w / 2 - e), (x - e, t, z + w / 2 + e), (x + d, t, z + w / 2 + e), (x + d, t, z - w / 2 - e), (x - e, t + r, z), (x + d, t + r, z)]
        k.mesh('plaster', q, [(1, 2, 5, 4), (3, 0, 4, 5)], roof)
        k.mesh('plaster', q, [(0, 1, 4)], wall)
        for fl in range(int(h / 2.7)):
            for c in range(max(1, int(w / 2.4))):
                wz = z - w / 2 + (c + 0.5) * w / max(1, int(w / 2.4))
                wy = y + 0.9 + fl * 2.7
                lit = rnd.random() < 0.3
                k.mesh('lamp' if lit else 'glass', [(x - 0.03, wy, wz - 0.45), (x - 0.03, wy, wz + 0.45), (x - 0.03, wy + 1.3, wz + 0.45), (x - 0.03, wy + 1.3, wz - 0.45)], [(0, 1, 2, 3)], 0xffc070 if lit else 0xffffff)
    for row in range(9):
        x = 6 + row * 8.2
        z = -112 + row * 5 + rnd.uniform(0, 6)
        while z < 112 - row * 5:
            w = rnd.uniform(6, 11)
            if rnd.random() < 0.86:
                home(x + rnd.uniform(-1.5, 1.5), z + w / 2, w, rnd.uniform(6, 8), rnd.choice((5.6, 5.6, 8.4, 8.4, 11.2)) if row < 5 else rnd.choice((3, 5.6)), rnd.choice(walls), rnd.choice(roofs))
            z += w + rnd.uniform(0.3, 3.5)
    # The church on its terrace.
    y = high(58, 22)
    home(52, 22, 11, 20, 11, 0xf4efe2, 0xa53e28, y)
    k.box('plaster', 50, y - 6, 27, 56, y + 22, 33, 0xf4efe2)
    k.mesh('plaster', [(49.6, y + 22, 26.6), (56.4, y + 22, 26.6), (56.4, y + 22, 33.4), (49.6, y + 22, 33.4), (53, y + 34, 30)], [(0, 4, 1), (1, 4, 2), (2, 4, 3), (3, 4, 0)], 0x4f8f86)
    k.box('plate', 49.9, y + 15, 28.8, 50, y + 19, 31.2, 0x101010)
    # Trees between the houses: dark cypresses and round pines.
    for i in range(150):
        x, z = rnd.uniform(4, 118), rnd.uniform(-125, 125)
        y = high(x, z)
        if rnd.random() < 0.45:
            h = rnd.uniform(6, 11)
            k.lathe('plaster', [(0.9, y - 0.5), (1.3, y + h * 0.3), (0.7, y + h * 0.75), (0.0, y + h)], (0x2f4a2a, 0x3a5a30)[i % 2], 6, x=x, z=z)
        else:
            r = rnd.uniform(2.2, 4)
            k.lathe('plaster', [(0.4, y - 0.5), (r, y + r * 0.6), (r * 1.05, y + r), (r * 0.6, y + r * 1.6), (0.0, y + r * 1.8)], (0x4a6a34, 0x5c7a3a, 0x3f5c30)[i % 3], 7, x=x, z=z)
    return k


def works():
    """Tanks, silos and a striped chimney, 110 metres along x, 46 high."""
    k = Kit(58)
    k.whole = 0.85
    for i, x in enumerate((-44, -33, -22, -11)):
        k.lathe('concrete', [(5.2, 0), (5.2, 24), (5.2, 24), (0, 25.5)], 0xe8dcc4, 20, x=x, z=0)
        k.lathe('worn', [(5.24, 20), (5.24, 22.6)], (TEAL, ORANGE)[i % 2], 20, x=x, z=0)
    k.box('worn', -50, 25, -2.2, -5, 28.5, 2.2, 0xb9c2c6)
    k.box('worn', -9, 0, -3, -4, 34, 3, 0xb9c2c6)
    for i in range(6):
        k.box('glass', -9.05, 3 + i * 5, -2, -9, 4.6 + i * 5, 2, 0xffffff)
    k.beam('worn', (-44, 26, 0), (-62, 3, 0), 2.2, 2.4, 0xd8a03a)
    n = 8
    for i in range(n):
        r0, r1 = 2.6 - i * 0.14, 2.6 - (i + 1) * 0.14
        k.lathe('concrete', [(r0, i * 5.8), (r1, (i + 1) * 5.8)], 0xd8361e if i % 2 else 0xf4efe2, 18, x=14, z=-4)
    k.lathe('lamp', [(1.56, 46), (1.56, 46.5)], 0xff4020, 12, x=14, z=-4)
    for i, (x, r, h, c) in enumerate(((26, 8, 11, 0xf4efe2), (45, 8, 11, 0xe8dcc4), (36, 6, 8, 0x8fc0bc), (56, 5, 14, 0xf4efe2))):
        z = (0, 0, 13, 4)[i]
        k.lathe('worn', [(r, 0), (r, h), (r, h), (r * 0.5, h + r * 0.16), (0, h + r * 0.2)], c, 24, x=x, z=z)
        k.lathe('worn', [(r + 0.04, h - 1.6), (r + 0.04, h - 0.6)], (ORANGE, TEAL, WHITE, TEAL)[i], 24, x=x, z=z)
    k.box('brick', -6, 0, -9, 12, 9, 8, 0xffffff)
    for i in range(4):
        x = -6 + i * 4.5
        k.mesh('worn', [(x, 9, -9), (x + 4.5, 9, -9), (x + 4.5, 9, 8), (x, 9, 8), (x, 12, -9), (x, 12, 8)], [(3, 2, 5), (1, 0, 4), (4, 5, 2, 1), (0, 3, 5, 4)], 0x9aa4a8)
    for z in (5.5, 6.6):
        k.tube('worn', [(-4, 7, z + 4), (20, 7, z + 4), (24, 7, z + 2)], 0.4, 0xb9c2c6, 8)
    return k


def hills():
    """Far mountains, 900 along x, about 110 high."""
    k = Kit(59)
    f, g = fbm(21), fbm(22)
    high = lambda x, z: max(-4, (78 + 40 * f(x * 0.0065, 1) + 14 * g(x * 0.03, z * 0.02)) * math.sin(math.pi * max(0, min(1, (z + 10) / 230))) ** 0.8 * max(0, 1 - (abs(x) / 460) ** 4) - 4)
    ridge(k, f, -460, 460, -110, 110, lambda x, z: high(x, z + 110), 90, 10, (0x6d7a4a, 0x8a8262, 0x9a8f7e))
    return k


MODELS = {'bridge': bridge, 'stand': stand, 'middeck': middeck, 'wayboard': wayboard, 'gang': gang, 'roofbeam': roofbeam, 'lantern': lantern, 'panes': panes, 'bigsign': bigsign, 'gantry': gantry, 'runway': runway, 'office': office,
          'stage': stage, 'moorings': moorings, 'rungs': rungs, 'bulbs': bulbs, 'gulls': gulls, 'lighthouse': lighthouse, 'town': town, 'works': works, 'hills': hills}
if __name__ == '__main__':
    main(MODELS)
