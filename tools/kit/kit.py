"""A small way to build models out of the maps' own surfaces, in the game's axes: x right, y up, z toward you, metres.

Every face knows its surface (`mat`), its paint (`col`) and how whole that paint is (`whole`: 1 fresh, 0 bare rust; only the surface
`worn` cares). Plain white (0xffffff) takes the tint a map gives the prop, every other colour stays as it is: the fourth number of the
paint says so (upper half: takes the tint) and holds `whole` in what is left; on `cliff` it is how much snow blows onto it. tools/props.py turns the result into a prop.
"""
import math
import os
import random

import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import tessellate_polygon

STORE = os.environ.get('SLAM_ASSETS', os.path.expanduser('~/.cache/slamtastic-assets'))
# Metres one repeat of a surface covers: the same numbers as in shared/mesh.ts.
TILE = {'worn': 2.0, 'painted': 2.0, 'rust': 2.0, 'plate': 2.4, 'tread': 1.1, 'concrete': 3, 'slabwall': 3, 'planks': 1.8, 'peeling': 2.4, 'brick': 2.2, 'redbrick': 1.9,
        'corrugated': 2.4, 'container': 2.6, 'glass': 1, 'metal': 2, 'molten': 2, 'ore': 5, 'plaster': 3, 'shutter': 1.8, 'tiles': 1.6, 'canvas': 1, 'timber': 2.1, 'lamp': 1, 'cobble': 2.2, 'slab': 4, 'floor': 3, 'asphalt': 4,
        'snow': 3.4, 'granite': 2.6, 'larch': 2, 'logs': 2, 'checker': 3.2, 'parquet': 2, 'ashlar': 2.4, 'cliff': 4, 'rocks': 5, 'rooftile': 4.4}


def lin(hexed):
    f = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return tuple(f(((hexed >> s) & 255) / 255) for s in (16, 8, 0))


def V(*a):
    return Vector(a)


class Kit:
    def __init__(self, seed=1):
        self.v, self.f, self.m = [], [], Matrix()
        self.rnd = random.Random(seed)
        self.whole = 0.8
        # Models big enough for a patch of the light map say so: they get a second set of UVs.
        self.light = False
        # Surfaces with a picture of their own, holes and all: name -> height by width by 4, 0 to 1, the top first. Such a model needs `alpha` in its table.
        self.pics = {}

    # ---- Where things go ----
    def at(self, x=0, y=0, z=0, yaw=0, pitch=0, roll=0, size=1):
        """`with k.at(...)`: everything inside is moved and turned."""
        return Place(self, Matrix.Translation((x, y, z)) @ Matrix.Rotation(yaw, 4, 'Y') @ Matrix.Rotation(pitch, 4, 'X') @ Matrix.Rotation(roll, 4, 'Z') @ (Matrix.Scale(size, 4) if not isinstance(size, tuple) else Matrix.Diagonal((*size, 1))))

    def mesh(self, mat, pts, faces, col=0xffffff, whole=None, smooth=False, uv=None, wholes=None, cols=None, turn=0):
        """`pts` in the current place. `uv` one pair per point; without it the surface is laid on from the side that sees the face best."""
        c = lin(col) if isinstance(col, int) else col
        w = self.whole if whole is None else whole
        # Snow is white whatever the map paints the rest with.
        own = 0 if col == 0xffffff and mat != 'snow' else 1
        base, tile = len(self.v), TILE.get(mat, 2)
        loc = [Vector(p) for p in pts]
        self.v += [self.m @ p for p in loc]
        # A thin piece seen from both sides is two faces, and each needs corners of its own: Blender drops the second face on the same corners, and then turns the one left as it likes.
        seen = set()
        for face in faces:
            own_at = base
            if (key := tuple(sorted(face))) in seen:
                own_at = len(self.v)
                self.v += [self.m @ p for p in loc]
            seen.add(key)
            a, b, d = loc[face[0]], loc[face[1]], loc[face[2]]
            n = (b - a).cross(d - a)
            if len(face) > 3:
                n += (d - a).cross(loc[face[3]] - a)
            if n.length < 1e-10:
                continue
            ax = max(range(3), key=lambda i: abs(n[i]))
            row = []
            for i in face:
                p = loc[i]
                if uv:
                    t = uv[i]
                elif ax == 0:
                    t = (p.z * (-1 if n.x > 0 else 1) / tile, p.y / tile)
                elif ax == 2:
                    t = (p.x * (1 if n.z > 0 else -1) / tile, p.y / tile)
                else:
                    t = (p.x / tile, p.z / tile)
                if turn:
                    t = (t[1], t[0])
                q = cols[i] if cols else c
                row.append((own_at + i, t, (*q[:3], wholes[i] if wholes else w)))
            self.f.append((mat, row, smooth, own))
        return base

    # ---- Shapes ----
    def box(self, mat, x0, y0, z0, x1, y1, z1, col=0xffffff, soft=0, whole=None, skip='', turn=0):
        """`skip` leaves out faces by name: l r b t f k (left, right, bottom, top, front, back)."""
        x0, x1 = min(x0, x1), max(x0, x1)
        y0, y1 = min(y0, y1), max(y0, y1)
        z0, z1 = min(z0, z1), max(z0, z1)
        s = min(soft, (x1 - x0) / 2.5, (y1 - y0) / 2.5, (z1 - z0) / 2.5)
        if s <= 0:
            p = [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
            fs = {'l': (0, 1, 3, 2), 'r': (5, 4, 6, 7), 'b': (0, 4, 5, 1), 't': (3, 7, 6, 2), 'f': (1, 5, 7, 3), 'k': (4, 0, 2, 6)}
            return self.mesh(mat, p, [q for n, q in fs.items() if n not in skip], col, whole, turn=turn)
        # Each corner is three points, one on every face that meets there.
        p, ix = [], {}
        for i, x in enumerate((x0, x1)):
            for j, y in enumerate((y0, y1)):
                for k, z in enumerate((z0, z1)):
                    sx, sy, sz = s * (1 - 2 * i), s * (1 - 2 * j), s * (1 - 2 * k)
                    for ax, q in enumerate(((x, y + sy, z + sz), (x + sx, y, z + sz), (x + sx, y + sy, z))):
                        ix[i, j, k, ax] = len(p)
                        p.append(q)
        g = lambda i, j, k, a: ix[i, j, k, a]
        fs = {'l': [g(0, 0, 0, 0), g(0, 0, 1, 0), g(0, 1, 1, 0), g(0, 1, 0, 0)], 'r': [g(1, 0, 1, 0), g(1, 0, 0, 0), g(1, 1, 0, 0), g(1, 1, 1, 0)],
              'b': [g(0, 0, 0, 1), g(1, 0, 0, 1), g(1, 0, 1, 1), g(0, 0, 1, 1)], 't': [g(0, 1, 1, 1), g(1, 1, 1, 1), g(1, 1, 0, 1), g(0, 1, 0, 1)],
              'f': [g(0, 0, 1, 2), g(1, 0, 1, 2), g(1, 1, 1, 2), g(0, 1, 1, 2)], 'k': [g(1, 0, 0, 2), g(0, 0, 0, 2), g(0, 1, 0, 2), g(1, 1, 0, 2)]}
        faces = [q for n, q in fs.items() if n not in skip]
        mid = V((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)

        def out(q):
            a, b, c = (V(*p[i]) for i in q[:3])
            return q if (b - a).cross(c - a).dot(sum((V(*p[i]) for i in q), V(0, 0, 0)) / len(q) - mid) > 0 else q[::-1]
        for a, b in ((0, 1), (0, 2), (1, 2)):
            o = 3 - a - b
            for u in (0, 1):
                for w in (0, 1):
                    c0, c1 = [0, 0, 0], [0, 0, 0]
                    c0[a] = c1[a] = u
                    c0[b] = c1[b] = w
                    c1[o] = 1
                    faces.append(out([g(*c0, a), g(*c1, a), g(*c1, b), g(*c0, b)]))
        for c in ix:
            if c[3] == 0:
                faces.append(out([g(*c[:3], 0), g(*c[:3], 1), g(*c[:3], 2)]))
        return self.mesh(mat, p, faces, col, whole, turn=turn)

    def beam(self, mat, p, q, w, h=None, col=0xffffff, soft=0, whole=None, up=(0, 1, 0), caps=True):
        """A box from p to q, `w` wide and `h` high."""
        p, q, h = Vector(p), Vector(q), h or w
        d = q - p
        if d.length < 1e-6:
            return
        fwd = d.normalized()
        u = Vector(up)
        if abs(fwd.dot(u)) > 0.98:
            u = Vector((1, 0, 0))
        side = u.cross(fwd).normalized()
        u = fwd.cross(side)
        old = self.m
        self.m = self.m @ Matrix(((side.x, u.x, fwd.x, p.x), (side.y, u.y, fwd.y, p.y), (side.z, u.z, fwd.z, p.z), (0, 0, 0, 1)))
        self.box(mat, -w / 2, -h / 2, 0, w / 2, h / 2, d.length, col, soft, whole, '' if caps else 'fk')
        self.m = old

    def tube(self, mat, pts, r, col=0xffffff, n=8, whole=None, caps=True, closed=False):
        """A round pipe through points. `r` may be one radius or one for every point."""
        P = [Vector(p) for p in pts]
        rs = r if isinstance(r, (list, tuple)) else [r] * len(P)
        ring, uv, faces, along, side = [], [], [], 0, None
        tile = TILE.get(mat, 2)
        for i, p in enumerate(P):
            a, b = P[i - 1] if (i or closed) else P[0], P[(i + 1) % len(P)] if (i < len(P) - 1 or closed) else P[-1]
            t = (b - a).normalized()
            if side is None:
                side = t.cross(V(0, 1, 0) if abs(t.y) < 0.9 else V(1, 0, 0)).normalized()
            side = (side - t * side.dot(t)).normalized()
            up = side.cross(t)
            into = (p - P[i - 1]).normalized() if i else t
            k = 1 / max(0.5, abs(t.dot(into)))
            along += (p - P[i - 1]).length if i else 0
            for j in range(n + 1):
                a = j / n * math.tau
                ring.append(p + (side * math.cos(a) + up * math.sin(a) * 1) * rs[i] * k)
                uv.append((j / n * max(1, round(math.tau * max(rs) / tile * 2)) / 2, along / tile))
        rows = len(P) - (0 if closed else 1)
        for i in range(rows):
            for j in range(n):
                a, b = i * (n + 1) + j, ((i + 1) % len(P)) * (n + 1) + j
                faces.append((a, b, b + 1, a + 1))
        self.mesh(mat, ring, faces, col, whole, True, uv)
        if caps and not closed:
            for i, rev in ((0, True), (len(P) - 1, False)):
                q = ring[i * (n + 1):i * (n + 1) + n]
                self.mesh(mat, q, [tuple(range(n)) if rev else tuple(range(n))[::-1]], col, whole)

    def cyl(self, mat, x, y0, z, y1, r, col=0xffffff, n=16, r1=None, whole=None, caps='tb'):
        self.lathe(mat, [(r, y0), (r if r1 is None else r1, y1)], col, n, whole, x, z)
        for c, y, rr in (('b', y0, r), ('t', y1, r if r1 is None else r1)):
            if c in caps and rr > 0:
                q = [(x + math.cos(a) * rr, y, z + math.sin(a) * rr) for a in (i / n * math.tau for i in range(n))]
                self.mesh(mat, q, [tuple(range(n)) if c == 'b' else tuple(range(n))[::-1]], col, whole)

    def lathe(self, mat, profile, col=0xffffff, n=24, whole=None, x=0, z=0, smooth=True, part=1.0, start=0, board=None):
        """Turns a profile of (radius, height) around the upright axis. Points listed twice make a hard edge.
        A trunk wears one `board` of the eleven in 'logs' (0 to 10), lying along it and folded from face to face, so no joint runs around it."""
        runs, run = [], [profile[0]]
        for a, b in zip(profile, profile[1:]):
            if a == b:
                runs.append(run)
                run = [b]
            else:
                run.append(b)
        runs.append(run)
        tile = TILE.get(mat, 2)
        wide = max(p[0] for p in profile)
        turns = max(1, round(math.tau * wide * part / tile))
        for run in runs:
            if len(run) < 2:
                continue
            pts, uv, faces, along = [], [], [], 0
            for i, (r, y) in enumerate(run):
                along += math.hypot(r - run[i - 1][0], y - run[i - 1][1]) if i else 0
                for j in range(n + 1):
                    a = start + j / n * math.tau * part
                    pts.append((x + math.cos(a) * r, y, z + math.sin(a) * r))
                    uv.append((-j / n * turns, along / tile) if board is None else (along / tile + board * 0.618, (board + 0.14 + 0.72 * (j % 2)) / 11))
            for i in range(len(run) - 1):
                for j in range(n):
                    a, b = i * (n + 1) + j, (i + 1) * (n + 1) + j
                    faces.append((a, b, b + 1, a + 1))
            self.mesh(mat, pts, faces, col, whole, smooth, uv)

    def ribs(self, mat, wide, tall, pitch=0.278, deep=0.036, col=0xffffff, rows=4, whole=None, dent=None, turn=0):
        """Folded sheet metal from (0,0,0) to (wide, tall, 0), its hills toward +z at z = 0 and its valleys `deep` behind."""
        n = max(1, round(wide / pitch))
        p = wide / n
        xs = [(0, 0)]
        for i in range(n):
            xs += [(i * p + p * a, b) for a, b in ((0.26, 0), (0.5, -deep), (0.74, -deep), (0.99999, 0))]
        xs = [(min(x, wide), z) for x, z in xs]
        pts, faces, uv, wh = [], [], [], []
        t = TILE.get(mat, 2)
        base = self.whole if whole is None else whole
        for j in range(rows + 1):
            y = tall * j / rows
            for x, z in xs:
                dz = dent(x, y) if dent else 0
                pts.append((x, y, z + dz))
                uv.append((x / t, y / t))
                edge = min(y, tall - y, x, wide - x)
                wh.append(max(0, base - (0.3 if y < 0.02 else 0.2 if edge < 0.02 else 0) - min(0.25, abs(dz) * 3)))
        w = len(xs)
        for j in range(rows):
            for i in range(w - 1):
                a = j * w + i
                faces.append((a, a + 1, a + w + 1, a + w))
        # Hard folds: every strip has points of its own.
        for i in range(w - 1):
            q, fs = [], []
            for j in range(rows + 1):
                q += [j * w + i, j * w + i + 1]
            for j in range(rows):
                fs.append((2 * j, 2 * j + 1, 2 * j + 3, 2 * j + 2))
            self.mesh(mat, [pts[a] for a in q], fs, col, None, False, [uv[a] for a in q], [wh[a] for a in q], turn=turn)

    def loft(self, mat, rows, col=0xffffff, whole=None, smooth=True, cols=None, wholes=None, flip=False, tile=None):
        """A skin over rows of points, each row as long as the next."""
        w, t = len(rows[0]), tile or TILE.get(mat, 2)
        pts, uv = [p for r in rows for p in r], []
        du = [0]
        for a, b in zip(rows[len(rows) // 2], rows[len(rows) // 2][1:]):
            du.append(du[-1] + (Vector(b) - Vector(a)).length)
        dv = [0]
        for a, b in zip(rows, rows[1:]):
            dv.append(dv[-1] + (Vector(b[w // 2]) - Vector(a[w // 2])).length)
        for j in range(len(rows)):
            for i in range(w):
                uv.append((du[i] / t, dv[j] / t))
        faces = []
        for j in range(len(rows) - 1):
            for i in range(w - 1):
                a = j * w + i
                q = (a, a + 1, a + w + 1, a + w)
                faces.append(q[::-1] if flip else q)
        self.mesh(mat, pts, faces, col, whole, smooth, uv, wholes and [x for r in wholes for x in r], cols and [x for r in cols for x in r])

    def lattice(self, mat, p, q, w, h, bays, r, col=0xffffff, whole=None, taper=1.0, up=(0, 1, 0)):
        """A girder: four long rails from p to q with crossed bracing on its sides."""
        p, q = Vector(p), Vector(q)
        fwd = (q - p).normalized()
        u = Vector(up) if abs(fwd.dot(Vector(up))) < 0.98 else V(1, 0, 0)
        side = u.cross(fwd).normalized()
        u = fwd.cross(side)
        rows = []
        for i in range(bays + 1):
            k = 1 + (taper - 1) * i / bays
            m = p + (q - p) * (i / bays)
            rows.append([m + side * (sx * w / 2 * k) + u * (sy * h / 2 * k) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
        for c in range(4):
            self.beam(mat, rows[0][c], rows[-1][c], r * 1.5, r * 1.5, col, whole=whole)
        for i in range(bays + 1):
            for c in range(4):
                self.beam(mat, rows[i][c], rows[i][(c + 1) % 4], r, r, col, whole=whole, caps=False)
                if i < bays:
                    a, b = (rows[i][c], rows[i + 1][(c + 1) % 4]) if (i + c) % 2 else (rows[i][(c + 1) % 4], rows[i + 1][c])
                    self.beam(mat, a, b, r, r, col, whole=whole, caps=False)

    def rail(self, pts, high=1.05, r=0.022, col=0xe8b020, mat='worn', every=1.5, whole=None, bars=2, n=6):
        """A handrail along points on the floor."""
        for a, b in zip(pts, pts[1:]):
            a, b = Vector(a), Vector(b)
            up = V(0, high, 0)
            for k in range(bars):
                self.tube(mat, [a + up * ((k + 1) / bars), b + up * ((k + 1) / bars)], r, col, n, whole, False)
            m = max(1, round((b - a).length / every))
            for i in range(m + 1):
                p = a + (b - a) * (i / m)
                self.tube(mat, [p, p + up], r, col, n, whole, False)

    def ladder(self, x, y0, z, y1, w=0.45, col=0xe8b020, mat='worn', cage=False, r=0.02):
        """A ladder that faces +z."""
        for s in (-1, 1):
            self.tube(mat, [(x + s * w / 2, y0, z), (x + s * w / 2, y1 + 0.9, z)], r, col, 6)
        for i in range(int((y1 - y0) / 0.3) + 1):
            self.beam(mat, (x - w / 2, y0 + 0.15 + i * 0.3, z), (x + w / 2, y0 + 0.15 + i * 0.3, z), 0.026, 0.026, col, caps=False)
        if cage:
            for i in range(max(1, int((y1 - y0 - 2) / 0.9)) + 1):
                y = y0 + 2.1 + i * 0.9
                self.tube(mat, [(x + math.sin(a) * 0.38, y, z + 0.1 + (1 - math.cos(a)) * 0.0 + math.cos(a) * 0.62 - 0.1) for a in np.linspace(-1.9, 1.9, 9)], 0.014, col, 4, caps=False)
            for a in (-1.2, -0.4, 0.4, 1.2):
                self.beam(mat, (x + math.sin(a) * 0.38, y0 + 2.1, z + math.cos(a) * 0.62), (x + math.sin(a) * 0.38, y1 + 0.6, z + math.cos(a) * 0.62), 0.03, 0.012, col, caps=False)

    def rope(self, mat, p, q, sag, r, col=0x1c1e1f, n=5, steps=10, whole=1):
        """A cable that hangs between two points."""
        p, q = Vector(p), Vector(q)
        self.tube(mat, [p + (q - p) * t - V(0, sag * 4 * t * (1 - t), 0) for t in np.linspace(0, 1, steps + 1)], r, col, n, whole, False)

    def chain(self, mat, pts, link=0.12, r=0.022, col=0x4a3a30, whole=0.35, n=4, m=8):
        """Links along points."""
        P = [Vector(p) for p in pts]
        todo, i, out, left = link * 0.72, 0, [], 0
        for a, b in zip(P, P[1:]):
            L = (b - a).length
            t = left
            while t < L:
                out.append((a + (b - a) * (t / L), (b - a).normalized()))
                t += todo
            left = t - L
        for i, (c, d) in enumerate(out):
            s = d.cross(V(0.3, 1, 0.2)).normalized()
            u = s.cross(d) if i % 2 else s
            ring = [c + d * (math.cos(a) * link / 2) + u * (math.sin(a) * link * 0.31) for a in (k / m * math.tau for k in range(m))]
            self.tube(mat, ring, r, col, n, whole, False, True)

    def text(self, words, high, x, y, z, yaw=0, col=0xf2ede0, mat='worn', whole=0.86, out=0.004, align='center', wide=1.0, pitch=0, steps=2):
        """Flat painted letters, centred on a place, that face +z before the turn."""
        c = bpy.data.curves.new('t', 'FONT')
        c.body, c.size, c.align_x, c.align_y, c.resolution_u = words, high * 1.42, 'CENTER' if align == 'center' else 'LEFT', 'CENTER', steps
        c.font = font()
        o = bpy.data.objects.new('t', c)
        bpy.context.scene.collection.objects.link(o)
        me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        with self.at(x, y, z, yaw, pitch):
            self.mesh(mat, [(v.co.x * wide, v.co.y, out) for v in me.vertices], [tuple(p.vertices) for p in me.polygons], col, whole)
        bpy.data.objects.remove(o)

    def stick(self, a, d):
        """Where a ray from `a` along `d` meets what is built so far, and which way that faces: to lay marks on a curved skin."""
        tree = BVHTree.FromPolygons(self.v, [[i for i, _, _ in f[1]] for f in self.f])
        p, n, _, _ = tree.ray_cast(Vector(a), Vector(d))
        return p, n if n.dot(Vector(d)) < 0 else -n

    def bolts(self, mat, places, r=0.02, col=0x777777, whole=0.6):
        """Bolt heads, six-sided, each (place, direction)."""
        for p, d in places:
            p, d = Vector(p), Vector(d)
            self.tube(mat, [p, p + d * r * 0.8], r, col, 6, whole)

    # ---- After building ----
    def shade(self, fn):
        """Changes paint afterwards: fn(place, colour) gives the new (r, g, b, whole). Places are the finished ones."""
        self.f = [(m, [(i, t, fn(self.v[i], c)) for i, t, c in row], s, o) for m, row, s, o in self.f]

    def grime(self, high=0.5, dark=0.55, floor=0.0, top=0.0):
        """Dirt that gathers toward the floor, and a little on whatever faces up."""
        def fn(p, c):
            k = 1 - (1 - dark) * max(0, 1 - max(0, p.y - floor) / high) ** 1.5
            return (c[0] * k, c[1] * k, c[2] * k, max(0, c[3] - (1 - k) * 0.35))
        self.shade(fn)

    def apart(self, gap=0.003):
        """Two paints in one plane flicker. What was made later lies on top, or what lies outside already, by three millimetres: the card tells those apart up to 55 m."""
        planes, up, move = {}, {}, {}
        for at, (mat, row, _, _) in enumerate(self.f):
            p = [self.v[i] for i, _, _ in row]
            n = sum((a.cross(b) for a, b in zip(p, p[1:] + p[:1])), V(0, 0, 0))
            if n.length < 2e-4:
                continue
            n.normalize()
            ax = max(range(3), key=lambda i: abs(n[i]))
            q = [V(c[(ax + 1) % 3], c[(ax + 2) % 3]) for c in p]
            box = [min(c.x for c in q), min(c.y for c in q), max(c.x for c in q), max(c.y for c in q)]
            paint = [sum(c[k] for _, _, c in row) / len(row) for k in range(3)]
            planes.setdefault(tuple(round(c * 40) for c in n), []).append((round(n.dot(p[0]), 4), at, n, q, box, mat, paint))
        for faces in planes.values():
            faces.sort(key=lambda f: f[:2])
            first = 0
            for j, (d, at, n, q, b, mat, paint) in enumerate(faces):
                while d - faces[first][0] > gap * 4:
                    first += 1
                for e, under, _, r, c, other, tone in faces[first:j]:
                    want = e + up.get(under, 0) + gap - d
                    if want <= up.get(at, 0) + 1e-5 or c[0] >= b[2] or b[0] >= c[2] or c[1] >= b[3] or b[1] >= c[3]:
                        continue
                    if (mat == other and sum(abs(x - y) for x, y in zip(paint, tone)) < 0.06) or not covers(q, r):
                        continue
                    up[at] = want
                if at in up:
                    for i, _, _ in self.f[at][1]:
                        own = move.setdefault(i, {})
                        way = tuple(round(x, 2) for x in n)
                        own[way] = max(own.get(way, 0), up[at])
        for i, ways in move.items():
            self.v[i] = sum((V(*w) * k for w, k in ways.items()), self.v[i])
        return len(up)

    def sheets(self):
        """UVs for the light map: every face is laid flat along the axis it looks down, what is seen from outside on one sheet and
        what lies behind it on another. Ribs, bolts and letters share the light of the wall they sit on."""
        tree = BVHTree.FromPolygons(self.v, [[i for i, _, _ in f[1]] for f in self.f])
        far = 2 * max(max(p[i] for p in self.v) - min(p[i] for p in self.v) for i in range(3)) + 1
        sheet = {}
        for at, f in enumerate(self.f):
            p = [self.v[i] for i, _, _ in f[1]]
            n = (p[1] - p[0]).cross(p[2] - p[0]) + ((p[2] - p[0]).cross(p[3] - p[0]) if len(p) > 3 else V(0, 0, 0))
            ax = max(range(3), key=lambda i: abs(n[i]))
            d = V(0, 0, 0)
            d[ax] = 1 if n[ax] > 0 else -1
            hit = tree.ray_cast(sum(p, V(0, 0, 0)) / len(p) + d * 0.12, d, far)[0]
            sheet.setdefault((ax, d[ax], hit is not None), []).append((at, [(q[(ax + 1) % 3], q[(ax + 2) % 3]) for q in p]))
        # Tallest first, side by side in rows, in a square that is just wide enough.
        gap, big = 0.45, []
        for rows in sheet.values():
            u, w = [q[0] for _, r in rows for q in r], [q[1] for _, r in rows for q in r]
            turn = max(w) - min(w) > max(u) - min(u)
            big.append((max(u) - min(u), max(w) - min(w), min(u), min(w), turn, rows))
        big = sorted((b, a, *r) if r[2] else (a, b, *r) for a, b, *r in big)[::-1]
        side = max(max(b[0] for b in big) + 2 * gap, math.sqrt(sum((b[0] + gap) * (b[1] + gap) for b in big)))
        while True:
            x = y = high = gap
            spots = []
            for b in sorted(big, key=lambda b: -b[1]):
                if x + b[0] + gap > side:
                    x, y, high = gap, y + high + gap, 0
                spots.append((x, y, b))
                x += b[0] + gap
                high = max(high, b[1])
            if y + high + gap <= side:
                break
            side *= 1.04
        out = {}
        for x, y, (_, _, u, w, turn, rows) in spots:
            for at, r in rows:
                out[at] = [((x + b - w if turn else x + a - u) / side, (y + a - u if turn else y + b - w) / side) for a, b in r]
        return [t for at in range(len(self.f)) for q in out[at] for t in q]

    def save(self, name):
        """Writes the model for tools/props.py: `kit:<name>` in its tables."""
        # Light first: the lift must not change where it lies, or it would have to be baked anew.
        lit = self.sheets() if self.light else None
        moved = self.apart()
        mats = sorted({f[0] for f in self.f})
        me = bpy.data.meshes.new(name)
        co = [(p.x, -p.z, p.y) for p in self.v]
        me.from_pydata(co, [], [[i for i, _, _ in f[1]] for f in self.f])
        me.uv_layers.new(name='UVMap')
        me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
        flat_uv, flat_col = [], []
        for m, row, _, own in self.f:
            for _, t, c in row:
                flat_uv += t
                flat_col += (*c[:3], min(1, max(0, c[3])) * 0.496 + (0 if own else 0.504) if m == 'worn' else c[3] if m == 'cliff' else float(not own))
        assert len(flat_uv) == 2 * len(me.loops), (name, len(flat_uv) / 2, len(me.loops))
        # Looked up again: making a layer moves the ones before it.
        me.uv_layers['UVMap'].data.foreach_set('uv', flat_uv)
        if lit:
            me.uv_layers.new(name='Light').data.foreach_set('uv', lit)
        me.color_attributes['Color'].data.foreach_set('color', [min(1, max(0, c)) for c in flat_col])
        me.polygons.foreach_set('use_smooth', [f[2] for f in self.f])
        me.polygons.foreach_set('material_index', [mats.index(f[0]) for f in self.f])
        for m in mats:
            # `plain` is paint and nothing else: for what is small or far away.
            own = m if m == 'plain' or m in self.pics else '@' + m
            mt = bpy.data.materials.get(own) or bpy.data.materials.new(own)
            mt.use_nodes = True
            if m in self.pics:
                a = self.pics[m]
                im = bpy.data.images.new(f'{name}_{m}', a.shape[1], a.shape[0], alpha=True)
                im.pixels.foreach_set(a[::-1].astype('f4').ravel())
                im.pack()
                tree = mt.node_tree
                pic, skin = tree.nodes.new('ShaderNodeTexImage'), next(n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED')
                pic.image = im
                skin.inputs['Roughness'].default_value = 0.9
                tree.links.new(pic.outputs['Color'], skin.inputs['Base Color'])
                tree.links.new(pic.outputs['Alpha'], skin.inputs['Alpha'])
            me.materials.append(mt)
        o = bpy.data.objects.new(name, me)
        for x in list(bpy.context.scene.objects):
            bpy.data.objects.remove(x)
        bpy.context.scene.collection.objects.link(o)
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        path = f'{STORE}/kit/{name}.glb'
        os.makedirs(os.path.dirname(path), exist_ok=True)
        bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_animations=False)
        t = sum(len(f[1]) - 2 for f in self.f)
        lo = [min(p[i] for p in self.v) for i in range(3)]
        hi = [max(p[i] for p in self.v) for i in range(3)]
        print(f'KIT {name}: {t} triangles, {moved} faces lifted, {mats}, {[round(v, 2) for v in lo]} to {[round(v, 2) for v in hi]}', flush=True)


def covers(a, b, least=2e-4):
    """Whether two flat shapes lie over each other on more than two square centimetres."""
    cut = lambda q: [[q[i] for i in t] for t in tessellate_polygon([[V(c.x, c.y, 0) for c in q]])]
    across = lambda o, p, q: (p.x - o.x) * (q.y - o.y) - (p.y - o.y) * (q.x - o.x)
    whole = 0
    for s in cut(a):
        for t in cut(b):
            t, left = t if across(*t) > 0 else t[::-1], s
            for p, q in zip(t, t[1:] + t[:1]):
                was, left = left, []
                for u, v in zip(was, was[1:] + was[:1]):
                    m, n = across(p, q, u), across(p, q, v)
                    if m >= 0:
                        left.append(u)
                    if (m > 0) != (n > 0) and m != n:
                        left.append(u.lerp(v, m / (m - n)))
            whole += abs(sum(u.x * v.y - v.x * u.y for u, v in zip(left, left[1:] + left[:1]))) / 2
            if whole > least:
                return True
    return False


class Place:
    def __init__(self, kit, m):
        self.kit, self.add = kit, m

    def __enter__(self):
        self.old = self.kit.m
        self.kit.m = self.old @ self.add

    def __exit__(self, *_):
        self.kit.m = self.old


def font():
    f = bpy.data.fonts.get('kit')
    if not f:
        f = bpy.data.fonts.load(f'{STORE}/kit/stencil.ttf')
        f.name = 'kit'
    return f


def fbm(seed):
    """Smooth noise over the plane, about -1 to 1."""
    r = np.random.default_rng(seed)
    w = [(r.normal(size=2) * f, r.random() * math.tau, 1 / f ** 0.8) for f in (0.7, 0.9, 1.3, 1.9, 2.8, 4.1, 6) for _ in range(3)]
    n = sum(a for _, _, a in w) * 0.45
    return lambda x, y: sum(a * math.sin(d[0] * x + d[1] * y + p) for d, p, a in w) / n


def main(models):
    """Runs the functions named on the command line, or all of them."""
    import sys
    want = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    for name, fn in models.items():
        if not want or name in want:
            fn().save(name)
