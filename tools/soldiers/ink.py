"""Tattoos for bare arms, drawn here and nowhere else: a serpent wound round the right forearm, a skull in a ring of blades over black bands on the left. Nothing in them is anybody's sign.

Each is a picture of the skin laid flat, from above the elbow to the wrist: across is once round the arm, down is along it, `DOT` dots to a millimetre. 1 is ink."""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import distance_transform_edt, gaussian_filter as G

# Round the arm, and along it, in millimetres; the elbow is at ELBOW.
ROUND, LONG, DOT, ELBOW = 264, 340, 4, 50
W, H = ROUND * DOT, LONG * DOT


class Skin:
    """Draws in millimetres, and goes on at the other side where it leaves the picture."""
    def __init__(s):
        s.im = Image.new('L', (W, H))
        s.dr = ImageDraw.Draw(s.im)

    def poly(s, pts, v=255):
        pts = np.asarray(pts, float)
        for d in (-ROUND, 0, ROUND):
            q = (pts + [d, 0]) * DOT
            if q[:, 0].max() > 0 and q[:, 0].min() < W:
                s.dr.polygon([tuple(x) for x in q], fill=v)

    def line(s, pts, wide, v=255):
        pts = np.asarray(pts, float)
        for d in (-ROUND, 0, ROUND):
            q = (pts + [d, 0]) * DOT
            if q[:, 0].max() > 0 and q[:, 0].min() < W:
                s.dr.line([tuple(x) for x in q], fill=v, width=max(1, round(wide * DOT)), joint='curve')

    def disc(s, x, y, r, v=255, ry=None):
        a = np.linspace(0, 2 * np.pi, 48)
        s.poly(np.c_[x + np.cos(a) * r, y + np.sin(a) * (ry or r)], v)

    def done(s):
        return np.asarray(s.im, np.float32) / 255


def dots(strength, seed):
    """Shading out of single dots, as dense as `strength` says."""
    r = np.random.default_rng(seed).random((H // 3, W // 3))
    small = strength[1::3, 1::3][:H // 3, :W // 3]
    on = np.zeros((H, W), np.float32)
    on[:H // 3 * 3, :W // 3 * 3] = np.kron((r < small).astype(np.float32), np.float32([[1, 1, 0], [1, 1, 0], [0, 0, 0]]))
    return on


def turned(pts, deg, at):
    a = np.radians(deg)
    return np.asarray(pts, float) @ np.array([[np.cos(a), np.sin(a)], [-np.sin(a), np.cos(a)]]) + at


def bands(k, y, seed, up=False):
    """Black bands with rows of blades between thin lines. `up`: they close the picture toward the elbow."""
    s = -1 if up else 1
    def bar(a, b):
        k.poly([(0, y + s * a), (ROUND, y + s * a), (ROUND, y + s * b), (0, y + s * b)])
    bar(0, 26)
    bar(28.5, 30)
    n = 22
    w = ROUND / n
    for i in range(n):
        k.poly([(i * w + .5, y - s * 2), ((i + 1) * w - .5, y - s * 2), ((i + .5) * w, y - s * 13)])
        k.disc((i + 1) * w, y - s * 9, .9)
    # Left out of the black: a thin wave.
    x = np.linspace(0, ROUND, 400)
    k.line(np.c_[x, y + s * 13 + 3.2 * np.sin(x / ROUND * 2 * np.pi * 11)], 1.3, 0)
    for i in range(44):
        k.disc((i + .5) * ROUND / 44, y + s * 20.5, .8, 0)
        k.disc((i + .5) * ROUND / 44, y + s * 5.5, .8, 0)


def serpent():
    """Two turns and a half of it, thick as two thumbs, over black smoke."""
    k, back = Skin(), Skin()
    t = np.linspace(0, 1, 700)
    # Down the arm and round it at once. It swings a little, as a body does that holds on.
    x = 60 + t * ROUND * 2.25
    y = 62 + t * 205 + 9 * np.sin(t * 2 * np.pi * 3.1)
    wide = 15.5 * np.minimum(np.clip(t / .3, .04, 1) ** .5, 1 - .5 * np.clip((t - .62) / .38, 0, 1) ** 1.3)
    p = np.c_[x, y]
    d = np.gradient(p, axis=0)
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    n = np.c_[-d[:, 1], d[:, 0]]
    # Where it comes round again it lies over its own smoke, so that one sees it whole.
    halo = np.r_[p + n * (wide + 2.2)[:, None], (p - n * (wide + 2.2)[:, None])[::-1]]
    body = np.r_[p + n * wide[:, None], (p - n * wide[:, None])[::-1]]
    run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    for shift in range(-3, 4):
        back.poly(halo - [shift * ROUND, 0])
        k.poly(body - [shift * ROUND, 0])
    scale = Skin()
    for r in np.arange(4, run[-1] - 3, 4.4):
        i = np.searchsorted(run, r)
        w, rows = wide[i], 3
        for j in range(-rows, rows + 1):
            off = (j + (.5 if round((r - 4) / 4.4) % 2 else 0)) / rows
            if off < -.62 or off > .93:
                continue
            c, size = p[i] + n[i] * off * w, w / rows * (.56 - .12 * abs(off))
            # Each scale is skin with a black rim, darker toward the back.
            q = np.array([(-4.1, 0), (-1.2, .9), (.6, .95), (3.5, 0), (.6, -.95), (-1.2, -.9)]) * [1, size]
            q = q[:, :1] * d[i] + q[:, 1:] * n[i] + c
            for s in range(-1, 4):
                scale.poly(q * 1.0 - [s * ROUND, 0], int(255 * np.clip(.95 - .75 * max(off, 0) ** .7, .12, 1)))
        # The plates of its belly.
        a, b = p[i] - n[i] * w * .66, p[i] - n[i] * w * .97
        for s in range(-1, 4):
            scale.poly(np.array([a - d[i] * 1.5, b - d[i] * 1.5, b + d[i] * 1.5, a + d[i] * 1.5]) - [s * ROUND, 0], 235)
    snake = k.done() * (1 - scale.done() * k.done())
    # The head, seen from above, looking down at the hand.
    h = Skin()
    at, deg = p[-1], np.degrees(np.arctan2(d[-1, 1], d[-1, 0])) - 4
    out = np.array([(-16, -6.5), (-9, -9), (-1, -14.5), (8, -14), (17, -8.5), (25, -5.5), (28, 0), (25, 5.5), (17, 8.5), (8, 14), (-1, 14.5), (-9, 9), (-16, 6.5)])
    smooth = lambda pts: np.array([sum(c * np.asarray(pts)[(i + o) % len(pts)] for o, c in zip((-1, 0, 1, 2), ((-.5 * s + s * s - .5 * s ** 3), (1 - 2.5 * s * s + 1.5 * s ** 3), (.5 * s + 2 * s * s - 1.5 * s ** 3), (-.5 * s * s + .5 * s ** 3)))) for i in range(len(pts)) for s in np.arange(8) / 8])
    hm = Skin()
    for s in range(-1, 4):
        hm.poly(turned(smooth(out * 1.13), deg, at) - [s * ROUND, 0])
        h.poly(turned(smooth(out), deg, at) - [s * ROUND, 0])
        for side in (1, -1):
            h.poly(turned(np.array([(3, 5), (12, 4.2), (16, 6.6), (11, 9.4), (4, 9.6)]) * [1, side], deg, at) - [s * ROUND, 0], 0)
            h.poly(turned(np.array([(7.5, 5.8), (12.5, 5.6), (12.5, 7.6), (7.5, 8)]) * [1, side], deg, at) - [s * ROUND, 0], 255)
            h.line(turned(np.array([(-12, 3), (-3, 3.4), (4, 1.6), (18, 2), (23, 3)]) * [1, side], deg, at) - [s * ROUND, 0], .9, 0)
            h.line(turned(np.array([(-6, 7), (-1, 11), (6, 11.6)]) * [1, side], deg, at) - [s * ROUND, 0], .9, 0)
            # A forked tongue.
            h.line(turned(np.array([(28, 0), (38, 1 * side), (45, 5 * side)]), deg, at) - [s * ROUND, 0], 1.3)
    head, mask = h.done(), np.maximum(hm.done(), h.done())
    halo, mid = back.done(), G(np.random.default_rng(4).normal(size=(H // 8, W // 8)).astype(np.float32), (4, 7), mode='wrap')
    smoke = np.asarray(Image.fromarray((mid / mid.std())).resize((W, H), Image.BICUBIC))
    yy = np.arange(H)[:, None] / DOT
    low = np.clip((yy - 42) / 30, 0, 1) * np.clip((LONG - 22 - yy) / 26, 0, 1)
    # Smoke: black in its hollows, dots at its edge, skin where it is thin.
    fill = np.maximum(np.clip((smoke + 1.05) * 4, 0, 1), dots(np.clip(1. + smoke * .5, .25, .9), 5)) * (np.random.default_rng(1).random((H, W)) < low ** .7)
    ink = np.where(halo > .5, 0, fill)
    ink = np.where(k.done() > .5, snake, ink)
    return np.where(mask > .5, head, ink)


def skull():
    """A skull without a jaw on the outside of the forearm, blades all round it, black bands at wrist and elbow."""
    k, c = Skin(), np.array([ROUND / 2, 158.])
    bands(k, LONG - 62, 3)
    bands(k, ELBOW + 20, 4, True)
    # Blades: two rows, every second one shorter.
    for i in range(28):
        a = i * 360 / 28
        r0, r1, w = 43, 76 if i % 2 == 0 else 62, 5.2
        k.poly(turned([(r0, -w * .7), (r0 + 8, -w), (r1, 0), (r0 + 8, w), (r0, w * .7)], a, c))
        k.line(turned([(r0 + 3, 0), (r1 - 7, 0)], a, c), .9, 0)
    for r in (41.5, 80):
        a = np.linspace(0, 2 * np.pi, 200)
        k.line(np.c_[c[0] + np.cos(a) * r, c[1] + np.sin(a) * r], 1.1)
    k.disc(*c, 39.5)
    bone = [(0, -33), (14, -31.5), (24, -23), (27, -11), (25.5, -1), (27.5, 5), (24, 11.5), (16, 14), (13.5, 21), (12.5, 29), (6, 31), (0, 31)]
    k.poly(np.array(bone + [(-x, y) for x, y in bone[::-1]]) + c, 0)
    for s in (1, -1):
        k.poly(np.array([(4.5, 1), (8, -5), (16, -7.5), (22, -3.5), (21, 4), (14.5, 8.5), (7, 7)]) * [s, 1] + c)
        k.poly(np.array([(.6, 17), (1.2, 11), (3, 9.5), (5.2, 15.5), (4, 18.6)]) * [s, 1] + c)
        k.poly(np.array([(13, 16.5), (22, 13), (17.5, 17), (15, 23)]) * [s, 1] + c)
        k.line(np.array([(9, -12), (18, -14), (23, -9)]) * [s, 1] + c, 1.1)
        for j in range(4):
            x = .1 + j * 3.2
            k.line(np.array([(x, 21.5 - j * .2), (x + .2, 31)]) * [s, 1] + c, .8)
    k.line(np.array([(-12.5, 21), (-5, 22.4), (5, 22.4), (12.5, 21)]) + c, 1)
    k.line(np.array([(3, -33), (5, -26), (2, -22), (6, -16), (4, -11)]) + c, 1.2)
    k.line(np.array([(2, -22), (-4, -19), (-5, -15)]) + c, .9)
    ink = k.done()
    # Shade on the bone: its sides and its hollows.
    yy, xx = np.mgrid[:H, :W] / DOT
    r = np.hypot((xx - c[0]) / 27, (yy - c[1] + 3) / 34)
    shade = np.clip((r - .55) * 1.25, 0, .7) * (np.hypot(xx - c[0], yy - c[1]) < 39)
    far = distance_transform_edt(ink < .5) / DOT
    shade = np.maximum(shade, np.clip(.5 - far / 6, 0, .5) * (np.hypot(xx - c[0], yy - c[1]) < 39))
    # Behind the blades all the rest is feathers in rows, black at the root and bare at the rim.
    away = np.hypot(xx - c[0], yy - c[1])
    fw, fl = ROUND / 12, 13.
    row = np.floor(yy / fl)
    u, v = ((xx + (row % 2) * fw / 2) % fw) / fw - .5, (yy % fl) / fl
    edge = v - (1 - (2 * np.abs(u)) ** 2.2 * .8)
    feather = np.where(edge < 0, np.clip(1.15 + edge * 1.5, 0, 1), 1) * (1 - np.exp(-(u / .03) ** 2) * (v < .8)) * (np.abs(edge) > .09)
    shade = np.where(away > 80.6, np.clip(feather, 0, 1) * (yy > ELBOW + 20) * (yy < LONG - 62), shade)
    ink = np.where((away > 80.6) & (shade > .93), 1, ink)
    return np.maximum(ink, dots(shade, 9))


def worn(ink):
    """As it looks after some years: the needle wandered a little, fine lines have run, black has gone blue and uneven."""
    r = np.random.default_rng(6)
    patchy = G(r.normal(size=ink.shape).astype(np.float32), 22, mode='wrap')
    fine = G(r.normal(size=ink.shape).astype(np.float32), 1.4, mode='wrap')
    return np.clip(G(ink, 1.5), 0, 1) * np.clip(.9 + patchy / patchy.std() * .05 + fine / fine.std() * .05, .6, 1)


if __name__ == '__main__':
    import sys
    a = np.concatenate([worn(serpent()), worn(skull())], 1)
    Image.fromarray((255 - a * 220).astype(np.uint8)).resize((W, H // 2)).save(sys.argv[1])
