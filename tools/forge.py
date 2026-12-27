"""Our own guns, made from plain shapes like the parts in kit.py: the Kestrel and the Stiletto.

blender -b --factory-startup -t 6 -P tools/forge.py -- - <work folder> [gun ...]
Then tools/forge_sheets.py paints their sheets from what this leaves in the work folder. `look=<file>` draws them in clay instead and writes nothing.
A gun points to +y with +z up and +x right, the web of the right hand is near 0, and lengths are millimetres. What each gun is made of is in forge_guns.py.
"""
import math
import os
import sys

import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import kit as K  # noqa: E402
from arsenal import ARGS, OUT, Soup, game, glue, light, magazine, seen, write  # noqa: E402

# How finely each part is painted against the others: what is close to the eye gets more.
LOOK = None
WEIGHT = {'body.sight': 1.35, 'handle': 1.2, 'trigger': .9, 'mag': .85, 'body.muzzle': .9, 'body.stop': .8}


def bevel(o, wide, n=2, angle=28):
    """Takes the sharpness off every edge that bends more than `angle`."""
    m = o.modifiers.new('b', 'BEVEL'); m.width = wide; m.segments = n; m.limit_method = 'ANGLE'; m.angle_limit = math.radians(angle); m.use_clamp_overlap = True; m.miter_outer = 'MITER_ARC'
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); o.data = me; return o


def rounded(corners, r=3, n=4):
    """An outline with its corners rounded. A corner may bring its own radius."""
    out = []; m = len(corners)
    for i in range(m):
        a, b, c = (np.array(corners[(i + k) % m][:2], float) for k in (-1, 0, 1)); want = corners[i][2] if len(corners[i]) > 2 else r
        u, v = a - b, c - b; lu, lv = np.linalg.norm(u), np.linalg.norm(v); u, v = u / lu, v / lv; half = math.acos(np.clip(u @ v, -1, 1)) / 2
        if want <= 0 or half > math.radians(88):
            out.append(tuple(b)); continue
        far = min(want / math.tan(half), lu * .49, lv * .49); rad = far * math.tan(half); mid = b + (u + v) / np.linalg.norm(u + v) * rad / math.sin(half)
        p, q = b + u * far - mid, b + v * far - mid; a0 = math.atan2(p[1], p[0]); turn = (math.atan2(q[1], q[0]) - a0 + math.pi) % (2 * math.pi) - math.pi; steps = max(1, round(n * abs(turn) / (math.pi / 2)))
        out += [tuple(mid + rad * np.array([math.cos(a0 + turn * k / steps), math.sin(a0 + turn * k / steps)])) for k in range(steps + 1)]
    return out


def plate(side, x0, x1, kind, soft=1.2, r=3, n=2):
    """What is seen from the side, as (y, z), given a thickness."""
    o = K.solid(rounded(side, r), 'x', x0, x1, kind); return bevel(o, soft, n) if soft else o


def hull(stations, kind, soft=1.6, n=2, lean=0):
    """Skin over cross-sections with eight corners: (y, low, high, width, corner above, corner below, width of the top if it is not what the corner leaves). The ends may `lean` with the height."""
    rings = []
    for s in stations:
        y, lo, hi, w, a, b = s[:6]; c = a if len(s) < 7 else (w - s[6]) / 2; go = lambda z: y + (z - (lo + hi) / 2) * (lean if s in (stations[0], stations[-1]) else 0)
        rings.append([(x, go(z), z) for x, z in ((w / 2 - c, hi), (-w / 2 + c, hi), (-w / 2, hi - a), (-w / 2, lo + b), (-w / 2 + b, lo), (w / 2 - b, lo), (w / 2, lo + b), (w / 2, hi - a))])
    o = K.loft(rings, kind); return bevel(o, soft, n) if soft else o


def hole(side, x0=-60, x1=60, r=3, kind=K.DARK):
    """Takes away what lies behind this outline, for K.cut."""
    return K.solid(rounded(side, r), 'x', x0, x1, kind)


def rail(y0, y1, z, wide=21.2):
    """The rail everything is clamped to: a spine and its teeth. `z` is its top."""
    side = [(-wide / 2 + 3, z - 9), (-wide / 2 + 3, z - 5.6), (-wide / 2, z - 3.8), (-wide / 2, z - 2.4), (-wide / 2 + 2.2, z)]; out = side + [(-x, h) for x, h in side[::-1]]
    low = [(x, min(h, z - 3)) for x, h in side[:4]] + [(-wide / 2 + .8, z - 3)]; low += [(-x, h) for x, h in low[::-1]]
    n = int((y1 - y0 + 4.8) / 10); start = (y0 + y1 - (n * 10 - 4.8)) / 2
    return [K.solid(low, 'y', y0, y1, K.BLACK)] + [K.solid(out, 'y', start + 10 * k, start + 10 * k + 5.2, K.BLACK, .35) for k in range(n)]


def strip(path, wide, thick, kind, soft=1, n=3):
    """A band along a path seen from the side, for guards and hoops."""
    p = np.array(path, float); q = [p[0]]
    for i in range(len(p) - 1):
        a, b, c, d = p[max(0, i - 1)], p[i], p[i + 1], p[min(len(p) - 1, i + 2)]
        for t in (np.arange(n) + 1) / n:
            q.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    q = np.array(q); rings = []
    for i, (y, z) in enumerate(q):
        t = q[min(len(q) - 1, i + 1)] - q[max(0, i - 1)]; t /= np.linalg.norm(t); m = np.array([-t[1], t[0]]); w, h = wide / 2, thick / 2
        rings.append([(x, y + m[0] * d, z + m[1] * d) for x, d in ((w, -h + soft), (w, h - soft), (w - soft, h), (-w + soft, h), (-w, h - soft), (-w, -h + soft), (-w + soft, -h), (w - soft, -h))])
    return K.loft(rings, kind)


def handle(rings, kind, n=28, square=.72, open_=True):
    """A grip out of sections across the hand: (height, back, front, width, how much higher the front of the ring lies)."""
    out = []
    for z, back, front, wide, up in rings:
        mid, deep = (back + front) / 2, (front - back) / 2; ring = []
        for k in range(n):
            a = 2 * math.pi * k / n; c, s = math.cos(a), math.sin(a); ring.append((math.copysign(abs(c) ** square, c) * wide / 2, mid + math.copysign(abs(s) ** .86, s) * deep, z + up * s))
        out.append(ring)
    return K.loft(out, kind, True)


def pin(side, y, z, r, out, x, kind=K.STEEL, slotted=False):
    """A round head on one side of the gun, `x` from its middle."""
    s = -1 if side == 'L' else 1; o = K.turned([(s * (x - 2), r), (s * (x + out * .7), r), (s * (x + out), r * .82), (s * (x + out), 0)], kind, 14, 'x', (0, y, z), False)
    return K.cut(o, K.tilt(K.box((s * (x + out * .35), s * (x + 9)), (y - .7, y + .7), (z - 9, z + 9), K.DARK, 0), x=35, about=(0, y, z))) if slotted else o


def curved(mid, top, radius, wide, long, low, kind, lip=0, n=10, square=.5):
    """A magazine bent about a point far in front: `mid` is the middle of its section at the height `top`, `low` how far down it goes along its bend. Straight sides with a round front and back."""
    c = np.array([mid + radius, top]); out = []; e = min(3.2, wide * .18)
    ring = K.round_box(wide, long, e, 2)
    for k in range(n + 1):
        a = (lip + (low - lip) * k / n) / radius
        out.append([(x, c[0] - (radius - y) * math.cos(a), c[1] - (radius - y) * math.sin(a)) for x, y in ring])
    return K.loft(out, kind)


# Large faces are often covered but for a rim, so these are looked at all over.
SPOTS = [[(i + .06 * (1 - 3 * i / 7)) / 7.18, (j + .06) / 7.18, 1 - (i + .06 * (1 - 3 * i / 7)) / 7.18 - (j + .06) / 7.18] for i in range(8) for j in range(8 - i)]


def make(name, plan, look=None):
    K.begin(); g = plan(); parts = {}
    for part, shapes in g['parts'].items():
        o = K.join(part, shapes); K.unseen_off(o, spots=SPOTS); parts[part] = o; print('PART', part, len(o.data.polygons))
    # What lies under something that comes off has to be there when it is gone; what comes off is only as good as it is seen in its place.
    if look:
        return clay(parts, g, look)
    size = 2048; K.unwrap(parts, WEIGHT, size); parts['mag'].location.x = 1; K.bake(parts, name, size, 32, .0009); parts['mag'].location.x = 0
    soups = {k: K.soup(o) for k, o in parts.items()}; K.leave(soups, name, size)
    off = [k for k in soups if k.startswith('body.')]; loose, body, at = {}, [soups['body']], len(soups['body'].p)
    for k in off:
        loose[k[5:]] = dict(part='body', at=at * 3, n=len(soups[k].p) * 3); at += len(soups[k].p); body.append(soups[k])
    marks = {k: game(np.array(v) / 1000) for k, v in g['marks'].items()}; moves = {}
    for k, steps in g['moves'].items():
        moves[k] = [dict(part=x[0], of=[x[1], x[2]], **(dict(by=game(np.array(x[3]) / 1000)) if x[3] else {}), **(dict(axis=game((1, 0, 0)), turn=math.radians(x[4][0]), about=game((0, x[4][1] / 1000, x[4][2] / 1000))) if len(x) > 4 else {})) for x in steps]
    whole = {'body': glue(body), **{k: v for k, v in soups.items() if not k.startswith('body')}}
    write(f'{OUT}/{name}.glb', {**whole, **g['glass']}, marks, moves, {}, loose)
    # In other people's hands only the magazine ever moves.
    bits = {'body': glue([v for k, v in soups.items() if k != 'mag' and not k.startswith('body.')]), 'mag': soups['mag'], **{k: soups[k] for k in off}}; total = sum(len(v.p) for v in bits.values())
    few = {k: light(v[seen(v, 24)], 5000 * max(.08 if k == 'mag' else .012, len(v.p) / total)) for k, v in bits.items()}; at = len(few['body'].p); far = {}
    for k in off:
        far[k[5:]] = dict(part='body', at=at * 3, n=len(few[k].p) * 3); at += len(few[k].p)
    write(f'{OUT}/{name}_far.glb', {'body': glue([few['body'], *(few[k] for k in off)]), 'mag': few['mag']}, marks, {'mag': moves['mag']}, {}, far)
    m = g['mags']; other = {k: magazine(soups['mag'], m, m[k], k == 'extended') for k in ('extended', 'fast', 'light')}
    write(f'{OUT}/{name}_mags.glb', {**other, **{f'{k}_far': light(v[seen(v, 24)], 420) for k, v in other.items()}}, {}, {}, {})


def clay(parts, g, out, views=None):
    """Pictures of the shapes alone, to work on them."""
    from mathutils import Vector
    tones = {K.BLACK: (.035, .036, .04), K.PAINT: (.16, .18, .15), K.STEEL: (.3, .3, .3), K.DARK: (.004, .004, .004), K.RUBBER: (.015, .015, .015), K.TAN: (.2, .13, .07), K.LENS: (.2, .05, .4), K.PLASTIC: (.03, .031, .034), K.WOOD: (.2, .075, .025), K.BRASS: (.5, .3, .1)}
    for i, m in enumerate(K.KINDS):
        m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*tones[i], 1); b.inputs['Roughness'].default_value = .42; b.inputs['Metallic'].default_value = float(i in (K.STEEL, K.BRASS))
    sc = bpy.context.scene; w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.55, .65, .8, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .9
    for r, e in (((.7, .5, .3), 3.2), ((1.1, -.4, 3.4), 1.4)):
        l = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); l.data.energy = e; l.data.angle = .1; l.rotation_euler = r; sc.collection.objects.link(l)
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 24; sc.cycles.use_denoising = False; sc.view_settings.view_transform = 'Standard'; c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(c); sc.camera = c; c.data.clip_start = .005
    lo, hi = g['span']; mid = (lo + hi) / 2000; long = (hi - lo) / 1000; e = np.array(g['marks']['eye']) / 1000; sc.render.resolution_x, sc.render.resolution_y = 1200, 620
    views = views or dict(left=((-1.6, mid, .0), (0, mid, 0), long * 1.06), right=((1.6, mid, .0), (0, mid, 0), long * 1.06), hip=((-.12, -.37, .155), (-.02, .4, .02), None), aim=((0, e[1] - .075, e[2]), (0, 1, e[2]), 36), over=((-.32, mid - .22, .3), (0, mid + .03, .03), 50), front=((-.42, mid + .5, .16), (0, mid + .02, .02), 45), rear=((.36, mid - .5, .2), (0, mid - .04, .02), 45))
    for k in LOOK or views:
        p, t, f = views[k]; c.location = p; c.rotation_euler = (Vector(t) - Vector(p)).to_track_quat('-Z', 'Y').to_euler(); c.data.type = 'ORTHO' if k in ('left', 'right') else 'PERSP'
        if c.data.type == 'ORTHO':
            c.data.ortho_scale = f
        else:
            c.data.sensor_fit = 'VERTICAL'; c.data.angle = math.radians(f or 54)
        sc.render.filepath = f'{out}_{k}.png'; bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    import forge_guns
    look = next((a[5:] for a in ARGS if a.startswith('look=')), None); LOOK = next((a[6:].split(',') for a in ARGS if a.startswith('views=')), None)
    for gun in [a for a in ARGS[2:] if '=' not in a] or forge_guns.GUNS:
        make(gun, forge_guns.GUNS[gun], look)
