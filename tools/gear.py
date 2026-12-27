"""What is thrown and what is stuck into an arm, of our own design: the stun, the smoke, the sticky charge and the needle. The frag is older and has a tool of its own (grenade.py).

blender -b --factory-startup -t 6 -P tools/gear.py -- - <work folder>       (`look=<file>` draws them in clay instead and writes nothing)
Then tools/gear_sheets.py paints the one sheet they share from what this leaves in the work folder.
Millimetres. Each stands upright with its middle at 0, where the fist closes: the fuse, the lamp and the point of the needle are on top. Levers hang at +y, rings at +x, as on the frag.
"""
import math
import os
import sys

import numpy as np
from mathutils import Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import kit as K  # noqa: E402
from arsenal import ARGS, OUT, write  # noqa: E402
from forge import SPOTS, bevel, clay, strip  # noqa: E402
from kit import BLACK, DARK, LENS, PAINT, PLASTIC, RUBBER, STEEL, TAN, box, cut, loft, round_box, solid, tilt, turned  # noqa: E402


def fuse(z, r):
    """What every can has on top: a nut, a housing, the lever folded over it, the pin and its ring. `r` is how far out the lever hangs."""
    o = [turned([(z - 2, 12.6), (z + 3.6, 12.6), (z + 4.4, 11.6), (z + 4.4, 0)], STEEL, 6, 'z', smooth=False), bevel(box((-7.4, 7.4), (-8.4, 9.6), (z + 3, z + 17), BLACK, 0), 1.2), turned([(z + 16, 5.4), (z + 19, 5.4), (z + 19.6, 4.8), (z + 19.6, 0)], STEEL, 14, 'z', (0, -2, 0))]
    o.append(strip([(-5, z + 19), (4, z + 21), (12, z + 19.6), (r - 2, z + 12), (r + 1.6, z + 2), (r + 2, z - 26), (r + 1.8, z - 52), (r + 5.4, z - 60)], 11.5, 1.7, K.PAINT, .4, 3))
    o.append(turned([(-13.6, .95), (14.6, .95)], STEEL, 6, 'x', (0, 6.4, z + 11))); ring = turned([(-.9 + .9 * math.cos(a), 11 + .9 * math.sin(a)) for a in np.arange(6) / 6 * 2 * math.pi], STEEL, 20, 'x', loop=True)
    o.append(tilt(ring, y=8)); ring.data.transform(Matrix.Translation((16.6, 5.4, z + .6))); return o


def stun():
    """A thin steel tube full of holes between two six-sided collars."""
    b = turned([(-50, 13.6), (-50, 16.6), (27, 16.6), (27, 13.6)], BLACK, 30, 'z', loop=True)
    for k in range(3):
        z = -36 + k * 21
        cut(b, *[tilt(solid(round_box(9.4, 13.4, 4.5, 4), 'y', -40, 40, DARK), z=a * 45 + (22.5 if k % 2 else 0)) for a in range(4)])
    core = turned([(-52, 0), (-52, 11.6), (30, 11.6), (30, 0)], DARK, 16, 'z')
    low, high = (bevel(turned([(z, 0), (z, 19.4), (z + 11, 19.4), (z + 11, 0)], STEEL, 6, 'z', smooth=False), 1.4) for z in (-59, 25)); return [b, core, low, high] + fuse(37, 20)


def smoke():
    """A fat can with rolled rims and a ring of vents under its shoulder."""
    b = turned([(-57, 0), (-57, 20), (-55.6, 22), (-54.8, 25), (-53, 25.8), (-51, 25.8), (-49.4, 24.6), (33, 24.6), (34.6, 25.8), (36.6, 25.8), (38, 24.8), (39.6, 21.6), (41, 15), (41, 0)], PAINT, 36, 'z')
    cut(b, *[tilt(turned([(15, 2.7), (40, 2.7)], DARK, 10, 'y', (0, 0, 26)), z=a * 45 + 22.5) for a in range(8)]); return [b] + fuse(41, 26)


def semtex():
    """Two bars of putty in waxed paper, strapped together, with a little box of electronics on top that blinks."""
    o = []
    for x in (-13.6, 13.6):
        rings = []
        for z, k in ((-46, .8), (-43.6, .95), (-40, 1), (-14, 1.03), (10, .99), (26, 1), (29.6, .95), (32, .8)):
            rings.append([(x + u * k, v * k, z) for u, v in round_box(26, 40, 6.5, 3)])
        o.append(loft(rings, TAN, True))
    for z in (-32, 12):
        o.append(loft([[(u * k, v * k, zz) for u, v in round_box(55.4, 43, 8, 3)] for zz, k in ((z, .985), (z + .7, 1), (z + 10.3, 1), (z + 11, .985))], RUBBER)); o.append(bevel(box((-7, 7), (20.4, 25), (z - 1.6, z + 12.6), BLACK, 0), 1.2)); o.append(box((-4.4, 4.4), (24, 26.2), (z + 1, z + 3.4), STEEL, .4))
    top = bevel(box((-21, 21), (-15, 15), (28, 44), PLASTIC, 0, 4), 1.6); cut(top, box((-17.4, .5), (-9, 9), (42.6, 50), DARK, 0, 1.6)); o.append(top)
    o += [turned([(43, 6), (46, 6), (47, 5.2), (47, 0)], BLACK, 16, 'z', (11, 0, 0)), turned([(46.6, 4.2), (49, 3.8), (50.6, 2.4), (51, 0)], LENS, 14, 'z', (11, 0, 0)), box((-16.2, -.8), (-7.8, 7.8), (42.2, 43.1), LENS, 0)]
    for x, y, c in ((-17, 17, 0), (-9, 17.6, 1)):
        o.append(rope([(x, 11, 40), (x - 1, 18, 41), (x - 2, 23.6, 34), (x + 1, 24, 22), (x + 5, 23.4, 2), (x + 3, 23.2, -18), (x + 8, 18, -24)], 1.35, STEEL if c else LENS))
    return o


def rope(points, r, kind):
    """A wire through these places."""
    from mathutils import Vector
    p = [Vector(q) for q in points]; q = []
    for i in range(len(p) - 1):
        a, b, c, d = p[max(0, i - 1)], p[i], p[i + 1], p[min(len(p) - 1, i + 2)]
        q += [.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3) for t in (0, .33, .67)]
    q.append(p[-1]); up, rings = Vector((1, 0, 0)), []
    for i, v in enumerate(q):
        d = (q[min(len(q) - 1, i + 1)] - q[max(0, i - 1)]).normalized(); up = (up - d * up.dot(d)).normalized(); s = d.cross(up); rings.append([tuple(v + up * math.cos(a) * r + s * math.sin(a) * r) for a in np.arange(6) / 6 * 2 * math.pi])
    return loft(rings, kind, True)


def stim():
    """A pen with a window onto what is in it: the button at the bottom for the thumb, the needle on top."""
    b = turned([(-44, 0), (-44, 10.4), (-42.6, 12), (-30, 12.8), (22, 12.8), (25, 12.2), (33, 8.6), (38, 7.6), (39, 6.8), (39, 0)], PAINT, 26, 'z')
    cut(b, *[solid([(u, v + 1) for u, v in round_box(9, 34, 4.3, 4)], 'y', s * 8.6, s * 30, DARK) for s in (-1, 1)])
    return [b, turned([(-18, 9.4), (20, 9.4)], LENS, 18, 'z'), turned([(-54, 0), (-54, 6.4), (-53, 7.4), (-46, 7.4), (-45.4, 8.8), (-43, 8.8), (-43, 0)], RUBBER, 18, 'z'), turned([(38, 5.4), (44, 4), (45, 3), (45, 0)], BLACK, 14, 'z'), turned([(44, 1), (58, .85), (61, 0)], STEEL, 8, 'z')]


MAKE = dict(stun=stun, smoke=smoke, semtex=semtex, stim=stim)

if __name__ == '__main__':
    look = next((a[5:] for a in ARGS if a.startswith('look=')), None); K.begin(); parts = {}
    for i, (name, f) in enumerate(MAKE.items()):
        o = K.join(name, f()); K.unseen_off(o, spots=SPOTS); parts[name] = o; print('PART', name, len(o.data.polygons))
    if look:
        for i, o in enumerate(parts.values()):
            o.data.transform(Matrix.Rotation(-.5, 4, 'Z')); o.location = (0, (1.5 - i) * .085, 0)
        clay(parts, dict(span=(-180, 180), marks=dict(eye=(0, 0, 0))), look, dict(all=((-.55, 0, .13), (0, 0, 0), 26)))
    else:
        K.unwrap(parts, dict(stim=1.1, semtex=.9), 1024)
        for i, o in enumerate(parts.values()):
            o.location.x = i
        K.bake(parts, 'gear', 1024, 32, .0006); soups = {k: K.soup(o) for k, o in parts.items()}; K.leave(soups, 'gear', 1024); write(f'{OUT}/gear.glb', soups, dict(semtex=[.011, .050, 0]), {}, {})
