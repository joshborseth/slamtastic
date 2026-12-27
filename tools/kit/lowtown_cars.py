"""Lowtown's cars, van, bus and tram: downloaded models painted with the maps' own surfaces, so a map can give each its colour. Their pictures become paint on
the corners, their windows the game's glass or a lit pane; plates, badges and what nobody sees behind dark glass stay out.

blender -b --factory-startup -P tools/kit/lowtown_cars.py -- [name ...]
"""
import glob
import math
import os
import re
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import Kit, STORE, V, lin, main  # noqa: E402
from lowtown import TINT, WARM, board, dim, words  # noqa: E402


class Pictures:
    """The colour of a picture at a place in it, a little blurred."""
    def __init__(self):
        self.known = {}

    def at(self, image, u, v):
        if image.name not in self.known:
            w, h = image.size
            a = np.empty(w * h * 4, np.float32)
            image.pixels.foreach_get(a)
            a = a.reshape(h, w, 4)[..., :3]
            q = 8 if min(w, h) >= 512 else 1
            a = a[:h // q * q, :w // q * q].reshape(h // q, q, w // q, q, 3).mean((1, 3))
            # Files hold what the eye sees, paint is light.
            self.known[image.name] = np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
        a = self.known[image.name]
        return tuple(float(x) for x in a[int(v % 1 * a.shape[0]) % a.shape[0], int(u % 1 * a.shape[1]) % a.shape[1]])


def take(k, uid, rules, scale, turn=0, dark=1.0, hidden=None):
    """Reads a model and lays it into the kit, its middle over 0 and its lowest point on the floor. `rules` say what becomes of each of its materials by a pattern:
    None leaves it out, otherwise a surface and a paint, or 'picture' for the colours of its own picture ('grey' without the colour), or a function from the height (0 to 1) to a paint. Parts whose name fits `hidden` stay out."""
    for o in list(bpy.context.scene.objects):
        bpy.data.objects.remove(o)
    bpy.ops.import_scene.gltf(filepath=glob.glob(f'{STORE}/objaverse/glb/{uid}*.glb')[0])
    bpy.context.view_layer.update()
    pics, parts, lo, hi = Pictures(), [], [9e9] * 3, [-9e9] * 3
    c, s = math.cos(turn), math.sin(turn)
    for o in [o for o in bpy.context.scene.objects if o.type == 'MESH' and not (hidden and re.search(hidden, o.name))]:
        me, M = o.data, o.matrix_world
        me.calc_loop_triangles()
        P = [M @ v.co for v in me.vertices]
        P = [V((p.x * c + p.y * s) * scale, p.z * scale, (p.x * s - p.y * c) * scale) for p in P]
        flip = M.determinant() < 0
        uv = me.uv_layers.active
        for i, m in enumerate(me.materials):
            rule = next((r for q, r in rules if re.search(q, m.name)), ('plain', 'picture'))
            if rule is None:
                continue
            tris = [t for t in me.loop_triangles if t.material_index == i]
            if not tris:
                continue
            node = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color']
            image = None
            if node.links:
                todo = [node.links[0].from_node]
                while todo and not image:
                    n = todo.pop(0)
                    image = getattr(n, 'image', None)
                    todo += [l.from_node for x in n.inputs for l in x.links]
            flat = tuple(node.default_value[:3])
            for t in tris:
                q = [P[v] for v in t.vertices]
                for p in q:
                    lo = [min(a, b) for a, b in zip(lo, p)]
                    hi = [max(a, b) for a, b in zip(hi, p)]
                paint = rule[1]
                if paint in ('picture', 'grey'):
                    paint = [pics.at(image, *uv.data[j].uv) if image and uv else flat for j in t.loops]
                    if rule[1] == 'grey':
                        paint = [(sum(c) / 3,) * 3 for c in paint]
                parts.append((rule[0], q[::-1] if flip else q, paint[::-1] if flip and isinstance(paint, list) else paint, t.use_smooth))
    mid = V((lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2)
    high = hi[1] - lo[1]
    by = {}
    for mat, q, paint, smooth in parts:
        pts, faces, cols = by.setdefault((mat, paint == TINT, smooth), ([], [], []))
        for i, p in enumerate(q):
            p = p - mid
            pts.append(p)
            col = paint[i] if isinstance(paint, list) else lin(paint(p.y / high)) if callable(paint) else lin(paint)
            cols.append(tuple(min(1, x * dark) for x in col) if isinstance(paint, list) else col)
        faces.append((len(pts) - 3, len(pts) - 2, len(pts) - 1))
    for (mat, own, smooth), (pts, faces, cols) in by.items():
        # The kit asks whether the paint is white before it looks at the corners.
        k.mesh(mat, pts, faces, TINT if own else 0x808080, 0.95, smooth, None, None, cols)
    print('TAKEN', uid, [round(b - a, 2) for a, b in zip(lo, hi)], sum(len(b[1]) for b in by.values()))
    return hi[1] - lo[1]


def lt_sedan():
    """A big old four-door, along z. The map paints its body. The black lining of its lids lies so close below them that it would show through."""
    k = Kit(981)
    take(k, '892b2684', [('bodycolour', ('painted', TINT)), ('GLASS', ('glass', 0x7a8a94)), ('badge|BADGE|Numberplate|INTERIOR', None), ('lights', ('plain', 'picture'))], 0.0232, math.pi / 2, 1.1, 'Hood_inner|Trunk_door_inner|Engine_bay|exhaust|(?i:suspension)')
    return k


def wheel(k, s, z, r=0.334):
    """A tyre on a pressed steel rim with a hub cap, `s` says on which side."""
    with k.at(s * 0.781, r, z, 0, 0, -s * math.pi / 2):
        k.lathe('plain', [(0.2, -0.1), (r - 0.024, -0.1), (r, -0.076), (r, -0.076), (r, 0.07), (r, 0.07), (r - 0.022, 0.099), (0.232, 0.104), (0.216, 0.088)], 0x1b1d1f, 20)
        k.lathe('plain', [(0.217, 0.088), (0.209, 0.096), (0.2, 0.088), (0.186, 0.03), (0.186, 0.03), (0.118, 0.052), (0.1, 0.05), (0.1, 0.05), (0.094, 0.082), (0.07, 0.096), (0, 0.1)], 0xa4a8aa, 20)
        for i in range(8):
            a = (i + 0.5) / 8 * math.tau
            k.cyl('plain', math.cos(a) * 0.153, 0.036, math.sin(a) * 0.153, 0.0445, 0.02, 0x0c0d0e, 6, caps='t')


def lt_van():
    """A plain panel van, along z, its nose at -z. The map paints it."""
    k = Kit(982)
    # Without its wheels it would lie on its belly.
    with k.at(0, 0.339, 0):
        take(k, '09d718c9', [('^Body$', ('painted', TINT)), ('GLASS', ('glass', 0x7a8a94)), ('BADGE|Numberplate|Material_31', None), ('RIMSTOCK', None)], 0.955, math.pi / 2, 1.1, 'Hood_inner|Engine_bay|Transfer_case|exhaust|(?i:suspension)')
    for s in (-1, 1):
        for z in (-1.69, 1.305):
            wheel(k, s, z)
    return k


def hatch(k):
    """Where waffles are sold: a lit bay in the van's side with irons, jars and prices in it, a shelf below and a striped awning above. 1.5 wide, its street at +z."""
    cream, w = 0xf0e4c8, 0.75
    for x0, y0, x1, y1 in ((-w, 0.98, w, 1.02), (-w, 1.74, w, 1.78), (-w, 1.02, -w + 0.04, 1.74), (w - 0.04, 1.02, w, 1.74)):
        k.box('worn', x0, y0, 0, x1, y1, 0.17, cream, 0.006)
    # The lamp hangs at the top, so the wall behind gets darker downward.
    for i, much in enumerate((0.14, 0.2, 0.29, 0.4)):
        k.box('lamp', -w + 0.04, 1.02 + i * 0.18, 0, w - 0.04, 1.2 + i * 0.18, 0.012, dim(WARM, much), skip='lrtbk')
    k.box('lamp', -0.5, 1.71, 0.08, 0.5, 1.735, 0.12, 0xffe6b8)
    k.box('plain', -w + 0.04, 1.42, 0.012, 0.32, 1.445, 0.13, 0x7a4a2a)
    for i in range(8):
        c = (0xc23a24, 0xe8b23a, 0x5a2c18, 0xf0e8d8, 0xd8742a, 0x7a9a4a, 0x5a2c18, 0xe8b23a)[i]
        k.cyl('plain', -0.64 + i * 0.125, 1.445, 0.07, 1.53 + 0.05 * (i % 3 == 1), 0.04, c, 7, caps='t')
        k.cyl('plain', -0.64 + i * 0.125, 1.53 + 0.05 * (i % 3 == 1), 0.07, 1.55 + 0.05 * (i % 3 == 1), 0.043, 0x3a2c22, 7, caps='t')
    # Two irons, one of them open, and what came out of them.
    for x, up in ((-0.5, 0), (-0.14, 1)):
        k.box('plain', x - 0.14, 1.02, 0.02, x + 0.14, 1.11, 0.15, 0x3c4246, 0.012)
        if up:
            k.box('plain', x - 0.13, 1.12, 0.015, x + 0.13, 1.36, 0.05, 0x3c4246, 0.012)
            k.box('plain', x - 0.1, 1.11, 0.06, x + 0.1, 1.13, 0.14, 0xd8963c)
        else:
            k.box('plain', x - 0.13, 1.115, 0.02, x + 0.13, 1.18, 0.15, 0x3c4246, 0.012)
            k.box('plain', x - 0.05, 1.13, 0.15, x + 0.05, 1.155, 0.19, 0xb03020)
    for i in range(5):
        k.box('plain', 0.1 + 0.012 * (i % 2), 1.02 + i * 0.035, 0.03, 0.29 + 0.012 * (i % 2), 1.048 + i * 0.035, 0.15, 0xe0a040 if i % 2 else 0xc07c2c, 0.004)
    k.box('plain', 0.4, 1.12, 0.012, 0.66, 1.62, 0.03, 0x20242a)
    for i in range(5):
        y = 1.55 - i * 0.085
        k.box('plain', 0.43, y, 0.03, 0.43 + (0.14, 0.11, 0.15, 0.09, 0.12)[i], y + 0.024, 0.033, 0xf4ead0, skip='lrtbk')
        k.box('plain', 0.6, y, 0.03, 0.635, y + 0.024, 0.033, 0xffc43a, skip='lrtbk')
    k.box('worn', -w - 0.02, 0.94, 0, w + 0.02, 0.98, 0.34, 0xd8dcde, 0.006)
    for i in range(3):
        k.lathe('plain', [(0.028, 0.98), (0.038, 1.07), (0, 1.075)], (0xf0e8d8, 0xc23a24, 0xf0e8d8)[i], 7, None, 0.4 + i * 0.1, 0.25)
    n = 10
    for i in range(n):
        x0, x1, c = -w - 0.06 + (2 * w + 0.12) * i / n, -w - 0.06 + (2 * w + 0.12) * (i + 1) / n, 0xb8301f if i % 2 else 0xf2e8d2
        top, low, hem = [(x, 1.83, 0.02) for x in (x0, x1)], [(x, 1.735, 0.46) for x in (x0, x1)], [((x0 * 5 + x1) / 6, 1.665, 0.465), ((x0 + x1 * 5) / 6, 1.665, 0.465)]
        q = [*top, *low, *hem]
        k.mesh('plain', q, [(2, 3, 1, 0), (4, 5, 3, 2), (0, 1, 3, 2), (2, 3, 5, 4)], c)


def lt_wagon():
    """An old van that sells waffles, along z: a hatch full of light on both sides, a sign over each. The map paints it."""
    k = Kit(983)
    high = take(k, 'a350a422', [('^body$', ('painted', TINT)), ('^glass$', ('glass', 0x7a8a94)), ('^void$', ('plain', 0x101214)), ('decal|_362', None)], 0.0252, math.pi / 2, 1.1)
    for s in (-1, 1):
        with k.at(s * 0.89, 0, 0.75, s * math.pi / 2):
            hatch(k)
        board(k, 'HOT WAFFLES', s * 0.93, high - 0.16, 0.75, 1.5, 0.24, dim(WARM, 0.5), 0x9a2a1a, yaw=s * math.pi / 2)
    return k


def lt_bus():
    """A town bus waiting at its stop with the light on inside, along z."""
    k = Kit(984)
    # The light is under the roof, so the panes are brighter above.
    pane = lambda y: dim(0xffe2b0, 0.03 + 0.3 * max(0, min(1, (y - 0.35) / 0.6)) ** 1.5)
    take(k, '14fe03d7', [('glass', ('lamp', pane)), ('^1616862037160$|^seat$|^wood$|^light$|^material_7$', None), ('^standard$', ('painted', 0xe9e6dc)), ('^standard1$|^rezina$|^black$|^metall$', ('plain', 0x24282b)), ('^standard21$', ('painted', 0xc03a30)), ('^standard2$', ('painted', 0xe0a020)), ('^standard11+$', ('painted', 0xd86a20)), ('^chrome$|^standard11$', ('metal', 0xb8bec2)), ('^material(_4)?$', ('plain', 'grey'))], 0.0738, math.pi / 2)
    for s in (-1, 1):
        with k.at(0, 0, 0, s * math.pi / 2):
            k.box('lamp', -1.1, 2.0, 1.16, 1.1, 2.2, 1.19, dim(0xff9a20, 0.12))
            words(k, '9  HILLSIDE', 0.13, 0, 2.1, 1.191, 0, dim(0xffb030, 0.9), 'lamp', 'block', steps=1)
    return k


def lt_tram():
    """A tram on its last round, along z: lamps under its roof. The map paints it."""
    k = Kit(985)
    take(k, 'dd4aeab1', [('.', ('plain', 'picture'))], 0.000925, math.pi / 2, 1.5)
    for z in (-2.6, -1.3, 0, 1.3, 2.6):
        k.box('lamp', -0.1, 2.52, z - 0.35, 0.1, 2.56, z + 0.35, 0xffd8a0)
    for x in (-1, 1):
        # Glass in its windows, thin enough to see the benches through.
        k.box('lamp', x * 0.98, 1.4, -3.0, x * 0.985, 2.2, 3.0, dim(0xffd8a0, 0.13))
    return k


if __name__ == '__main__':
    main({f.__name__: f for f in (lt_sedan, lt_van, lt_wagon, lt_bus, lt_tram)})
