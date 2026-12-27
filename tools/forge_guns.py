"""What tools/forge.py makes the Kestrel and the Stiletto from. Millimetres: +x right, +y along the barrel, +z up, the web of the right hand near 0.

Each gun gives its parts as lists of shapes, places (`marks`), how its parts move (part, from, to, shift, (degrees, y, z) about a line across), and its other magazines.
Parts named `body.something` are drawn with the body and come off when a part of a kit takes their place.
"""
import math

import kit as K
import numpy as np
from mathutils import Matrix
from forge import curved, handle, hole, hull, pin, plate, rail, rounded, strip
from kit import BLACK, BRASS, DARK, PAINT, PLASTIC, RUBBER, STEEL, WOOD, box, cut, loft, screw, solid, tilt, turned

BOTH = (('L', -1), ('R', 1))


def grown(corners, d):
    """An outline without dents, every side moved out by `d`."""
    n = len(corners); p = np.array(corners, float); area = sum(p[i][0] * p[(i + 1) % n][1] - p[(i + 1) % n][0] * p[i][1] for i in range(n)); out = []
    for i in range(n):
        a, b, c = p[i - 1], p[i], p[(i + 1) % n]; u, v = (b - a) / np.linalg.norm(b - a), (c - b) / np.linalg.norm(c - b); s = 1 if area > 0 else -1
        m = np.array([u[1], -u[0]]) * s + np.array([v[1], -v[0]]) * s; out.append(tuple(b + m / np.linalg.norm(m) * d / max(.3, math.cos(math.acos(np.clip(u @ v, -1, 1)) / 2))))
    return out


def window(inside, wall, y0, y1, kind=BLACK, r=3, flare=1.05):
    """A frame round an opening drawn from behind, as (x, z). It opens a little toward the front, so that the walls stay thin to the eye."""
    c = np.mean(inside, 0); go = lambda q, y, k=1: [((u - c[0]) * k + c[0], y, (v - c[1]) * k + c[1]) for u, v in q]; out, hole_ = rounded(grown(inside, wall), r + wall, 5), rounded(inside, r, 5)
    return cut(loft([go(out, y0, .97), go(out, y0 + .7), go(out, y1 - .7, flare), go(out, y1, flare * .97)], kind), loft([go(hole_, y0 - 1), go(hole_, y0), go(hole_, y1, flare), go(hole_, y1 + 1, flare)], DARK))


def pane_of(inside, y, r=3):
    """The glass in it, which looks back at the eye."""
    from arsenal import Soup
    q = np.array([(u, y, v) for u, v in rounded(inside, r, 5)]) / 1000; c = q.mean(0); m = len(q); p = np.array([[c, q[(k + 1) % m], q[k]] for k in range(m)])
    if np.cross(p[0, 1] - p[0, 0], p[0, 2] - p[0, 0])[1] > 0:
        p = p[:, ::-1]
    return Soup(p, np.tile([0., -1, 0.], (m, 3, 1)), np.full((m, 3, 2), .5), np.zeros(m, int), np.full(m, -1))


def rounds(y, z, long=44, r=4.8, apart=6.4):
    """The two on top of a magazine."""
    out = []
    for x, up in ((-apart / 2, 0), (apart / 2, 4)):
        out += [turned([(y - long * .55, 0), (y - long * .55, r * .92), (y - long * .52, r), (y + long * .1, r), (y + long * .18, r * .68), (y + long * .24, r * .66)], BRASS, 12, 'y', (x, 0, z + up)), turned([(y + long * .24, r * .6), (y + long * .36, r * .42), (y + long * .47, 0)], TIP, 10, 'y', (x, 0, z + up))]
    return out


TIP = BRASS


def kestrel():
    """A short carbine with its magazine behind the hand: a long upper shell, a skeleton of a butt, a bow round the whole hand, and slots cut like feathers."""
    B = 50; shell, low = [], []
    # The upper shell runs from the butt to the front of the hand guard, in one piece.
    up = hull([(-302, 34, 78, 34, 8, 4), (-284, 26, 81, 40, 9, 5), (-226, 22, 82, 43, 11, 5), (-120, 21, 82, 44, 11, 5), (30, 21, 80, 43, 9, 5), (96, 24, 80, 44, 8, 5), (250, 27, 80, 44, 8, 6), (292, 34, 80, 36, 9, 10)], PAINT, 1.8, lean=.42)
    cut(up, box((-14.5, 14.5), (112, 330), (35, 73), DARK, 0, 0))
    feather = lambda y, z0=41, z1=60, w=17: [(y - 7, z0), (y - 7 + w, z0), (y + 7 + w, z1), (y + 7, z1)]
    cut(up, *[hole(feather(y), r=2.6) for y in (138, 166, 194, 222, 250)])
    # A shallow panel along both sides, where the name goes.
    for s in (-1, 1):
        cut(up, hole([(-78, 32, 5), (84, 32, 5), (97, 66, 5), (-64, 66, 5)], s * 20.7, s * 40, kind=BLACK))
    # On the left the slot the handle runs in, on the right the port, and behind it the way out for the brass.
    cut(up, box((-30, -13), (126, 214), (66.2, 71.2), DARK, 0, 2.4), hole([(-156, 39), (-92, 39), (-92, 62), (-150, 62)], 12, 40, 3))
    shell += [up, plate([(-178, 40), (-160, 37), (-159, 63), (-170, 63)], 20, 27, BLACK, 1.4, 2)]
    shell.append(box((-22.6, -20.6), (-152, -94), (40, 61), BLACK, .6, 3)); shell += screw((-22.4, -145, 50.5), '-x', 2.6, .8) + screw((-22.4, -101, 50.5), '-x', 2.6, .8)
    # Rest for the cheek, and the pad behind.
    shell.append(hull([(-276, 74, 84.4, 33, 8, 1), (-270, 74, 85.4, 34, 8, 1), (-100, 74, 85.4, 34, 8, 1), (-92, 74, 84, 32, 8, 1)], RUBBER, 1))
    shell.append(plate([(-300, 80, 6), (-300, -46, 4), (-309, -51, 5), (-319, -44, 6), (-322, 10, 40), (-318, 72, 7), (-309, 82, 5)], -19, 19, RUBBER, 3, 4, 2))
    # The butt below: a strut with a hole one can see through, and the well.
    butt = plate([(-302, 36), (-302, -40, 6), (-288, -47, 8), (-262, -44, 14), (-208, -26, 10), (-197, -33, 3), (-88, -33, 3), (-83, -14, 5), (-76, 12, 4), (-76, 36)], -17, 17, BLACK, 1.8)
    cut(butt, hole([(-287, -30, 6), (-287, 13, 6), (-210, 13, 6), (-210, -9, 6)]), box((-12, 12), (-177.5, -103.5), (-60, 34), DARK, 0, 3))
    collar = plate([(-201, -41, 3), (-201, -28, 3), (-84, -28, 3), (-84, -41, 3)], -20, 20, BLACK, 1.6); cut(collar, box((-12.4, 12.4), (-178.5, -102.5), (-60, 0), DARK, 0, 3)); shell += [butt, collar]
    # Behind the hand: the catch that lets the magazine go, and the button that lets the bolt go.
    shell += [plate([(-79, 2), (-73, 2), (-68, -30, 4), (-74, -36, 4), (-80, -20)], -8, 8, STEEL, .8, 2), turned([(-16, 6), (-19.4, 6), (-20.4, 5), (-20.4, 0)], STEEL, 14, 'x', (0, -64, 24), False)]
    # The housing over the trigger, the grip, and the bow from its toe up to the hand guard.
    shell.append(plate([(-84, 34), (-84, 13, 4), (-26, 11, 8), (-4, 4, 8), (8, 3), (100, 3, 6), (120, 22, 10), (120, 34)], -17.5, 17.5, BLACK, 1.6))
    shell.append(handle([(14, -6, 58, 27, 0), (4, -4, 56, 28, 0), (-6, 2, 51, 29, -2), (-18, 1, 48.5, 30, -4), (-32, -8, 43, 31.4, -5), (-46, -17, 37, 32.4, -5), (-62, -26, 30, 32, -5), (-78, -34, 22, 31, -5), (-92, -40, 15, 30.4, -5), (-101, -44, 12, 31.4, -5), (-105, -44, 10, 30, -5)], PLASTIC))
    shell.append(strip([(-6, -99), (24, -103), (58, -95), (88, -72), (107, -40), (114, -6), (114, 18)], 22, 9, BLACK, 2.4, 4))
    for s, k in BOTH:
        shell += [pin(s, -60, 20, 3.2, .8, 17.4), pin(s, 92, 14, 3.2, .8, 17.4), pin(s, -290, 52, 6.4, 1, 19.4, BLACK), pin(s, 14, 16, 8.6, 2.4, 17.2, BLACK)]
        shell.append(tilt(box((k * 18.4, k * 22) if k > 0 else (-22, -18.4), (10, 33), (12.8, 19.2), BLACK, .8, 1.6), x=20, about=(0, 14, 16)))
    # Under the barrel: a plain lower half for the hand, with a chin in front.
    shell.append(hull([(110, 24, 42, 34, 2, 6), (120, 20, 42, 39, 2, 9), (262, 20, 42, 39, 2, 9), (284, 27, 42, 33, 2, 9)], BLACK, 1.5, lean=.42))
    for y in (128, 270):
        shell += screw((-21.8, y, 33), '-x', 2.8, .8) + screw((21.8, y, 33), 'x', 2.8, .8)
    # Barrel, the tube over it, and the block that ties them together.
    shell += [turned([(100, 10), (292, 10), (293, 11), (296, 11), (296, 8.4), (351, 8.4), (351, 0)], STEEL, 20, 'y', (0, 0, B)), turned([(104, 5), (306, 5), (307, 4), (307, 0)], BLACK, 12, 'y', (0, 0, 67))]
    gas = plate([(292, 38, 4), (292, 74, 4), (308, 74, 6), (316, 62, 3), (316, 38, 4)], -10.5, 10.5, BLACK, 1.6); shell += [gas] + screw((-10.4, 303, 66), '-x', 2.2, .7) + screw((10.4, 303, 66), 'x', 2.2, .7)
    shell.append(plate([(108, 36), (108, 74), (118, 74), (118, 36)], -15, 15, DARK, 0, 0))
    shell += rail(-84, 268, 88) + [box((-8, 8), (-86, 270), (77, 80.4), BLACK, .4)]
    # A loop for the sling, on the left.
    shell.append(tilt(strip([(-262, 60), (-262, 70), (-252, 74), (-242, 70), (-242, 60), (-242, 52), (-252, 48), (-262, 52), (-262, 60)], 4, 3, STEEL, .8), y=0)); tilt(shell[-1]); shell[-1].data.transform(Matrix.Translation((-22, 0, -14)))
    stop = plate([(262, 23), (290, 27, 3), (296, 18, 4), (290, 8, 4), (278, 8, 6), (268, 18, 5)], -9, 9, BLACK, 1.4)
    muzzle = turned([(348, 0), (348, 11.4), (349, 12.2), (360, 12.2), (361, 11), (365, 11), (366.4, 12.2), (396, 12.2), (398, 10.6), (398, 6.4), (384, 5.4), (384, 0)], STEEL, 24, 'y', (0, 0, B))
    cut(muzzle, *[tilt(box((-2, 2), (370, 391), (55, 80), DARK, 0), y=a * 60 + 30, about=(0, 0, B)) for a in range(6)])
    # Its own sight: a frame like the beak of a bird of prey, wide open, low over the rail.
    eye = 119; inside = [(-13.2, eye - 11.4, 3), (13.2, eye - 11.4, 3), (16.4, eye + 3, 5), (10.4, eye + 12, 4), (-10.4, eye + 12, 4), (-16.4, eye + 3, 5)]
    flat = [q[:2] for q in inside]; sight = [window(flat, 1.1, 62, 70), plate([(36, 88, 1), (36, 95, 2), (43, 100, 2), (57, 107, 3), (77, 107, 2), (80, 96, 2), (80, 88, 1)], -10, 10, BLACK, 1)]
    cut(sight[1], box((-6.4, 6.4), (30, 60), (98, 110), DARK, 0, 2))
    sight += [solid([(s * 9.8, 84.6), (s * 12.4, 83.2), (s * 13.6, 85), (s * 13.6, 94), (s * 12, 96), (s * 9.8, 96)][::s], 'y', 39, 77, BLACK, .5) for s in (-1, 1)] + screw((-13.4, 47, 90), '-x', 2.8, 1.2) + screw((-13.4, 69, 90), '-x', 2.8, 1.2)
    # The bolt fills the port. The handle sits in its slot, a short wing leaning forward.
    bolt = [box((9, 19.4), (-155, -93), (41, 61), STEEL, 1, 1)]; cut(bolt[0], box((17.6, 30), (-138, -120), (44, 52), DARK, 0, 1)); bolt.append(turned([(-128, 3), (-104, 3), (-103, 2.4), (-103, 0)], STEEL, 10, 'y', (19, 0, 56)))
    wing = plate([(192, 65.4), (192, 72, 1), (208, 72, 1), (208, 65.4)], -27, -15, STEEL, .5, 1); arm = loft([[(x, y + (x + 25) * -.35, z) for y, z in K.round_box(15 - (-25 - x) * .12, 8.6, 3, 3)] for x in (-24, -26, -44, -46)], BLACK)
    for v in arm.data.vertices:
        v.co.y, v.co.z = v.co.y + 200, v.co.z + 68.7
    # A bent magazine with a window for the last rounds.
    mid, top, R = -140.5, 30, 420; mag = [curved(mid, top, R, 22, 65, 172, PLASTIC), curved(mid, top, R, 26, 70, 180, BLACK, 168)]
    mag += rounds(mid - 2, top + 2.4, 56) + [plate([(mid - 31, top - 3), (mid - 31, top + 5, 2), (mid + 8, top + 5, 6), (mid + 22, top - 3)], x, x + (1.6 if x > 0 else -1.6), STEEL, 0, 1) for x in (-10.6, 10.6)]
    trigger = [plate([(61, 8), (74, 8), (75, -6, 3), (71, -17, 6), (64, -25, 2), (61, -23, 2), (65.6, -13, 8), (64, -3, 4)], -4, 4, STEEL, 1, 2)]
    return dict(
        span=(-322, 398), parts={'body': shell, 'body.sight': sight, 'body.muzzle': [muzzle], 'body.stop': [stop], 'bolt': bolt, 'handle': [wing, arm], 'mag': mag, 'trigger': trigger}, glass={'lens': pane_of(flat, 67)},
        marks=dict(eye=(0, 58, eye), muzzle=(0, 398, B), grip=(0, 0, -43), fore=(0, 182, 11), eject=(21, -122, 51), well=(0, -128, -30), bolt=(-36, 200, 69), rail=(0, 66, 88), nose=(0, 352, B), under=(0, 214, 20), side=(-21.6, 246, 50)),
        moves=dict(bolt=[('bolt', 0, 1, (0, -58, 0))], handle=[('handle', 0, 1, (0, -66, 0))], mag=[('mag', 0, 1, (0, 25, -200))], trigger=[('trigger', 0, 1, None, (-15, 68, 6))]),
        mags=dict(about=((mid + R) / 1000, top / 1000), mid=mid / 1000, extended=(-.070, -.115), fast=(-.070, -.100), light=(-.055, -.110)))


def stiletto():
    """A slim submachine gun after an old idea: a round receiver, a long pierced jacket that narrows like a blade, a rib to look along, a frame of wire for a stock, and walnut where the hands are."""
    B = 46; body = []
    tube = turned([(-70, 0), (-70, 18), (-68, 20), (-18, 20), (-17, 21), (-9, 21), (-8, 20), (138, 20), (140, 21.4), (156, 21.4), (158, 20), (158, 0)], PAINT, 36, 'y', (0, 0, B))
    # The slot the bolt's knob runs in, and the port.
    cut(tube, box((-40, -8), (18, 108), (B + 2.6, B + 9.6), DARK, 0, 3), hole([(92, B - 6), (138, B - 6), (138, B + 13), (92, B + 13)], 8, 40, 3)); body.append(tube)
    cap = turned([(-88, 0), (-88, 13), (-86, 17), (-84, 20.4), (-73, 20.4), (-72, 19.4), (-70, 19.4)], BLACK, 28, 'y', (0, 0, B)); body.append(cap)
    # The jacket and its rows of slots, long ones like the holes in a knife.
    jacket = turned([(150, 14.6), (150, 17.6), (388, 14.6), (392, 13.4), (392, 7.6), (386, 7.6), (386, 11.4)], PAINT, 40, loop=True)
    slots = []
    for a, first in ((90, 188), (38, 208), (142, 208)):
        for k in range(5):
            o = solid([(u, v + first + k * 39) for u, v in K.round_box(8.4 - k * .5, 31, 4.1 - k * .25, 4)], 'z', -30, 30, DARK); slots.append(tilt(o, y=a))
    cut(tilt(jacket, y=3.1), *slots); jacket.data.transform(Matrix.Translation((0, 0, B))); body += [jacket, turned([(150, 7.4), (400, 7.2), (401, 6.6), (401, 0)], STEEL, 18, 'y', (0, 0, B))]
    # The rib along the top, with gaps to let the heat out.
    rib = plate([(98, 60), (98, 73, 3), (386, 71, 3), (386, 56)], -4.6, 4.6, BLACK, .9); cut(rib, *[hole([(y, 64.6), (y + 27, 64.6), (y + 27, 68.2), (y, 68.2)], -20, 20, 1.7) for y in range(168, 380, 36)]); body.append(rib)
    body += rail(-8, 92, 76) + [box((-8, 8), (-14, 96), (60, 68.6), BLACK, .5)]
    # What hangs under the tube: the housing of the trigger and the well with its lip.
    body.append(plate([(-62, 40), (-56, 18, 6), (-14, 12, 10), (2, 5, 6), (102, 5, 3), (106, -20, 2), (161, -20, 2), (164, 24, 6), (164, 40)], -13.5, 13.5, PAINT, 1.8))
    well = plate([(103, -26, 3), (103, -13, 3), (164, -13, 3), (164, -26, 3)], -16, 16, BLACK, 1.6); cavity = lambda: box((-10.8, 10.8), (113.4, 153.6), (-60, 40), DARK, 0, 3)
    cut(well, cavity()); cut(body[-1], cavity()); body.append(well)
    body.append(strip([(44, -4), (52, -20), (68, -33), (88, -34), (100, -26), (104, -12)], 13, 4, BLACK, 1, 4)); body.append(plate([(96, -30), (102, -34, 2), (108, -22), (104, -14)], -5, 5, STEEL, .8, 2))
    # The grip: steel in front and behind, walnut at the sides.
    body.append(plate([(-10, 12), (2, 2, 3), (-3, -20, 14), (-22, -62, 60), (-38, -100, 6), (8, -104, 5), (24, -62, 60), (44, -18, 20), (50, 4), (50, 12)], -9, 9, BLACK, 1.6))
    for s in (-1, 1):
        side = [(4, -8, 6), (0, -24, 10), (-18, -62, 60), (-32, -95, 5), (6, -98, 5), (20, -62, 60), (40, -20, 16), (43, -8, 6)]; c = np.mean([q[:2] for q in side], 0); ring = rounded(side, 4, 4)
        body.append(loft([[(s * x, (y - c[0]) * k + c[0], (z - c[1]) * k + c[1]) for y, z in (ring if s > 0 else ring[::-1])] for x, k in ((7, 1), (11.6, 1), (14.4, .955), (16, .86), (16.6, .7))], WOOD, True)); body += [pin('L' if s < 0 else 'R', -2, -52, 3.4, .5, 16.4, STEEL, True)]
    # The walnut under the jacket.
    wood = hull([(168, 24, 46, 30, 2, 8), (178, 17, 46, 35, 2, 12), (292, 18, 46, 33, 2, 12), (312, 22, 45, 29, 2, 11), (320, 27, 44, 24, 2, 9)], WOOD, 2.2, 3); cut(wood, turned([(150, 17.9), (166, 17.9), (388, 14.9)], DARK, 40, 'y', (0, 0, B))); body.append(wood)
    for y in (188, 286):
        body += [turned([(19.4, 0), (17.2, 3.4), (16.2, 3.6), (16.2, 0)][::-1], STEEL, 12, 'z', (0, y, 0), False)]
    # The stock: two rods, a brace, a comb of walnut and a hoop for the shoulder.
    rod = lambda a, b, r=4.6: loft([[(math.cos(t) * r, p[0] + math.sin(t) * r * n[0], p[1] + math.sin(t) * r * n[1]) for t in (2 * math.pi * k / 12 for k in range(12))] for p in (a, b) for n in [((a[1] - b[1]) / math.dist(a, b), (b[0] - a[0]) / math.dist(a, b))]], BLACK, True)
    body += [rod((-80, 51), (-229, 55)), rod((-74, 26), (-222, -52)), rod((-152, 52), (-168, -20), 3.6), plate([(-92, 60, 4), (-92, 20, 5), (-72, 14, 4), (-66, 22), (-66, 60)], -11, 11, BLACK, 1.6)]
    body.append(hull([(-206, 48, 64, 20, 7, 4), (-198, 43, 67, 24, 9, 5), (-122, 44, 66, 24, 9, 5), (-108, 48, 62, 18, 7, 4)], WOOD, 1.8))
    body += [plate([(-222, 70, 4), (-236, 66, 6), (-240.5, 30, 60), (-240, -8, 90), (-232, -46, 60), (-220, -70, 6), (-208, -70, 5), (-206, -56, 5), (-220, -40, 30), (-229, -6, 90), (-229, 30, 60)], -11, 11, BLACK, 2), plate([(-233, 69, 3), (-240, 68, 4), (-245, 30, 60), (-244.4, -8, 90), (-236.6, -46, 60), (-224, -72, 4), (-217, -72, 3), (-231, -44, 60), (-239, -8, 90), (-239, 30, 60)], -13, 13, RUBBER, 1.6)]
    for s, k in BOTH:
        body += [pin(s, -30, 22, 3, .8, 13.4), pin(s, 92, 14, 3, .8, 13.4), pin(s, 134, 0, 3, .8, 13.4)]
    body += [pin('L', 22, 14, 7.6, 2.2, 13.2, BLACK), tilt(box((-18.6, -15), (18, 40), (11.2, 16.8), BLACK, .8, 1.6), x=24, about=(0, 22, 14))]
    # A ring for the sling at the front, on the left.
    body.append(strip([(330, 40), (330, 47), (336, 51), (342, 47), (342, 40), (342, 33), (336, 29), (330, 33), (330, 40)], 3.6, 2.8, STEEL, .7)); body[-1].data.transform(Matrix.Translation((-18.4, 0, 6)))
    muzzle = turned([(386, 0), (386, 15.2), (388, 16), (398, 16), (400, 15), (424, 10.4), (425, 9.4), (425, 5.4), (414, 5), (414, 0)], STEEL, 28, 'y', (0, 0, B)); cut(muzzle, *[tilt(solid([(u, v + 409) for u, v in K.round_box(4.4, 14, 2.1, 3)], 'z', B + 6, B + 40, DARK), y=a * 60 + 30, about=(0, 0, B)) for a in range(6)])
    # Sights to look through: a wide thin ring near the eye, a small hoop with its post far out.
    eye = 97; ring = turned([(3, 12.2), (3.6, 12.8), (8, 12.8), (8.6, 12.2), (8.6, 11.5), (3, 11.5)], BLACK, 40, 'y', (0, 0, eye), loop=True); foot = plate([(-4.6, 74, 1), (-4.6, 79, 2), (1, 86.6, 2), (10.6, 86.6, 2), (17, 79, 2), (17, 74, 1)], -5.6, 5.6, BLACK, .9); cut(foot, turned([(-20, 12), (30, 12)], DARK, 32, 'y', (0, 0, eye)))
    sight = [ring, foot, plate([(-6, 73, 1), (-6, 79, 2), (16, 79, 2), (16, 73, 1)], -12.4, 12.4, BLACK, 1)] + screw((-12.2, 5, 75.6), '-x', 3, 1.4) + screw((12.2, 5, 75.6), 'x', 3, 1.4)
    hoop = turned([(370, 8.6), (370.6, 9.2), (381, 9.2), (381.6, 8.6), (381.6, 7.7), (370, 7.7)], BLACK, 32, 'y', (0, 0, eye), loop=True)
    post = [hoop, plate([(362, 69), (369, 88.8, 1), (382.6, 88.8, 1), (387, 69)], -2.8, 2.8, BLACK, .9), loft([[(x * k, y, z) for x, y in ((1.5, 374.4), (1.5, 377.6), (-1.5, 377.6), (-1.5, 374.4))] for z, k in ((88, 1), (eye - 2, .62))], BLACK)]
    # The bolt: what one sees of it through the port and through the slot, and the knob that goes to and fro with every shot.
    bolt = [turned([(52, 0), (52, 14.6), (54, 15.4), (138, 15.4), (140, 14.4), (140, 0)], STEEL, 24, 'y', (0, 0, B)), turned([(-13, 3.8), (-27, 3.4), (-28, 4.8), (-30.6, 6.6), (-34, 7.2), (-37.4, 6.6), (-39.8, 4.6), (-40.4, 0)], STEEL, 18, 'x', (0, 100, B + 6.1))]
    mid, top, R = 133.5, 20, 640; mag = [curved(mid, top, R, 20, 37, 214, PAINT, n=12), curved(mid, top, R, 23.4, 41, 221, BLACK, 210, 2)]
    mag += rounds(mid - 1, top + 2.4, 30, 4.7, 5) + [plate([(mid - 17, top - 3), (mid - 17, top + 5, 2), (mid + 5, top + 5, 4), (mid + 13, top - 3)], x, x + (1.5 if x > 0 else -1.5), STEEL, 0, 1) for x in (-9.6, 9.6)]
    trigger = [plate([(62, 9), (74, 9), (76, -6, 3), (73, -17, 6), (66, -26, 2), (63, -24, 2), (67.4, -13, 8), (65, -3, 4)], -3.6, 3.6, STEEL, 1, 2)]
    return dict(
        span=(-243, 425), parts={'body': body, 'body.sight': sight, 'body.post': post, 'body.muzzle': [muzzle], 'bolt': bolt, 'mag': mag, 'trigger': trigger}, glass={'lens': K.pane((0, 376, eye), 7.7, 1)},
        marks=dict(eye=(0, -22, eye), muzzle=(0, 425, B), grip=(0, 0, -43), fore=(0, 232, 8), eject=(21, 115, 50), well=(0, 134, -30), bolt=(-34, 100, B + 6), rail=(0, 34, 76), nose=(0, 392, B), under=(0, 256, 17), side=(0, 278, 17)),
        moves=dict(bolt=[('bolt', 0, 1, (0, -74, 0))], mag=[('mag', 0, 1, (0, 8, -210))], trigger=[('trigger', 0, 1, None, (-15, 68, 6))]),
        mags=dict(about=((mid + R) / 1000, top / 1000), mid=mid / 1000, extended=(-.080, -.130), fast=(-.080, -.115), light=(-.060, -.120)))


GUNS = dict(kestrel=kestrel, stiletto=stiletto)
