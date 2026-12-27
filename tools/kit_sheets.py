"""Paints the sheet the parts of tools/kit.py share, and a small one for other people's hands. Colour, bumps and wear are told apart as in arsenal_sheets.py.

uv run --with pillow --with numpy --with opencv-python-headless --with numba --with fonttools --with brotli python3 -I tools/kit_sheets.py - <work folder>
"""
import importlib.util
import os

import cv2
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('sheets', f'{HERE}/arsenal_sheets.py'); S = importlib.util.module_from_spec(spec); spec.loader.exec_module(S)
BLACK, PAINT, STEEL, DARK, RUBBER, TAN, LENS, PLASTIC, WOOD, BRASS = range(10)
# Light and shine by what it is made of: colour, roughness, metal.
STUFF = {BLACK: ((.050, .051, .054), .43, 1), PAINT: ((S.MIDDLE,) * 3, .5, 0), STEEL: ((.19, .187, .18), .34, 1), DARK: ((.010, .0102, .011), .7, 0), RUBBER: ((.0125, .0125, .0135), .8, 0), TAN: ((.20, .135, .070), .82, 0), LENS: ((.16, .05, .34), .07, 1), PLASTIC: ((.026, .027, .029), .5, 0), WOOD: ((.105, .040, .0155), .4, 0), BRASS: ((.54, .325, .115), .27, 1)}
wave = lambda x, sharp=.25: S.step(.5 - sharp, .5 + sharp, .5 + .5 * np.cos(2 * np.pi * x))
within = lambda x, a, b, soft=.25: S.step(a - soft, a + soft, x) * (1 - S.step(b - soft, b + soft, x))


def bumps(part, p, f, kind):
    """How deep each spot is cut, in millimetres. `p` is the place in millimetres, `f` where the face looks."""
    x, y, z = p[..., 0], p[..., 1], p[..., 2]; side, top, back = abs(f[..., 0]) > .7, f[..., 2] > .7, abs(f[..., 1]) > .7; out = np.zeros(x.shape, 'f4')
    def ribs(k, along, pitch, deep):
        nonlocal out
        out = np.maximum(out, wave(along / pitch) * deep * k)
    def milled(k, c, r, n, deep):
        """Small teeth round a cap whose middle is `c`, seen in the two axes it is round in."""
        a, b = c; ribs(k & (np.hypot(a, b) > r), np.arctan2(b, a) * n / (2 * np.pi), 1, deep)
    seam = lambda k, v, at, wide=.28, deep=.22: np.where(k, np.maximum(out, (1 - S.step(wide * .5, wide, abs(v - at))) * deep), out)
    if part == 'reflex':
        milled((x > 7.4) & ~side & (z < 12.2), (y - 3, z - 9), 2.7, 22, .5)
        out = seam(side & (z < 19) & (kind == BLACK), z, 7.4); out = np.maximum(out, wave(z / 1.5) * .3 * (back & (y < -15) & (z > 12)))
    if part == 'holo':
        milled((abs(x) > 15) & ~side & (y > 41) & (z < 21), (y - 50.5, z - 12.6), 6, 24, .5); ribs((abs(x) > 19) & side & (y > 42) & (abs(z - 12.6) < .8), x * 0, 1, .6)
        out = seam(side & (abs(x) < 18) & (kind == BLACK), z, 7.8); ribs(top & (z > 45), y - 12, 6.5, .25)
    if part in ('scope', 'short'):
        hc = 38.5 if part == 'scope' else 37; r = np.hypot(x, z - hc); a = np.arctan2(z - hc, x); body = r > 0
        rings = ((-41, -33, 36, .55), (-57.4, -51, 48, .35)) if part == 'scope' else ((-81.5, -71.5, 34, .5), (-97.6, -91, 40, .3))
        for y0, y1, n, deep in rings:
            ribs(within(y, y0, y1) * (r > 19) * (abs(f[..., 1]) < .5), a * n / (2 * np.pi), 1, deep)
        cy = 2 if part == 'scope' else 1
        for k, u, v in (((z > hc + 17) & ~top, x, y - cy), ((abs(x) > 17) & ~side, y - cy, z - hc)):
            ribs(k * within(np.maximum(abs(x), z - hc), 21.4, 29), np.arctan2(v, u) * 30 / (2 * np.pi), 1, .5)
        out = np.maximum(out, (1 - S.step(.5, .9, abs(np.where(abs(x) > 26, z - hc, x)))) * .7 * (((z > hc + 28) & top) | ((abs(x) > 25) & side)))
    if part == 'suppressor':
        a = np.arctan2(z, x) * 15; k = within(y, -9.5, 4.5) * (kind == STEEL); out = np.maximum(out, k * (1 - np.minimum(abs(((a + y) / 1.7) % 1 - .5), abs(((a - y) / 1.7) % 1 - .5)) * 2) * .45)
    if part == 'compensator':
        a = np.arctan2(z, x) * 13; k = within(y, -10, -4) * (kind == STEEL); out = np.maximum(out, k * (1 - np.minimum(abs(((a + y) / 1.7) % 1 - .5), abs(((a - y) / 1.7) % 1 - .5)) * 2) * .45); out = seam(kind == BLACK, y, 8, .35, .3); out = seam(kind == BLACK, y, 61, .35, .3)
    if part == 'long':
        a = np.arctan2(z, x) * 13; k = within(y, -11, -4) * (kind == STEEL); out = np.maximum(out, k * (1 - np.minimum(abs(((a + y) / 1.7) % 1 - .5), abs(((a - y) / 1.7) % 1 - .5)) * 2) * .45)
    if part == 'foregrip':
        # Ribs for the fingers in front and behind, and a fine grain between them.
        k = (kind == PAINT) * within(z, -72, -14, 1); ribs(k * S.step(.45, .8, abs(f[..., 1])), z, 5.2, .75); g = np.arctan2(y, x) * 14; ribs(k * (1 - S.step(.45, .8, abs(f[..., 1]))) * within(z, -68, -18, 1) * .9, np.minimum(abs(((g + z) / 3) % 1 - .5), abs(((g - z) / 3) % 1 - .5)) * 2 * .5, 1, .4)
    if part == 'quickdraw':
        k = (kind == PAINT); ribs(k * (f[..., 2] < -.5) * within(y, -14, 46, 1), y, 5, .8); ribs(k * (y < -20) * (abs(f[..., 1]) > .5), z, 5, .7); out = np.maximum(out, wave((y + z * .5) / 3.4) * .35 * (k & side & (y > 10) & (z < -7) & (y < 40)))
    if part == 'laser':
        out = seam((kind == PAINT) & (side | back), z, 18.6, .3, .3); ribs((kind == RUBBER) * within(y, -17, -5, .5), y, 2.6, .5); milled((kind == BLACK) & (z > 23) & ~top, (x - 6.6, y - 14), 5, 24, .5)
        for cx, cy in ((-8.4, 15), (6.6, 14)):
            out = np.maximum(out, (1 - S.step(.45, .8, abs(y - cy))) * .6 * (top & (z > 25) & (np.hypot(x - cx, y - cy) < 4)))
    if part == 'loop':
        ribs((kind == RUBBER) * (abs(f[..., 2]) < .5) * within(z, -1, 10.4, .4), z, 3, .5)
        # Woven: threads over and under each other.
        ribs((kind == TAN), np.where(((y + z * 1.3) // 1.6) % 2 > 0, x / 1.6, x / 1.6 + .5), 1, .28)
    return out


# Our own small marks: words, which side they read from, where along and up, how tall. Millimetres.
WORDS = dict(reflex=[('RX-1', 'R', 6, 15.4, 2.2)], holo=[('HX-2', 'L', 25, 43, 4.2), ('HX-2', 'R', 25, 43, 4.2)], scope=[('MS 2.5', 'L', 44, 43, 3.2)], short=[('SR-4', 'L', 86, 41, 3.4)], suppressor=[('SD-7  QUIET', 'L', 96, 3, 5), ('SD-7', 'R', 96, 3, 5)],
             laser=[('CLASS 2', 'L', 2, 14, 3.0), ('CLASS 2', 'R', -2, 14, 3.0)], quickdraw=[('Q-GRIP', 'L', 30, -9.6, 2.6)])


def walnut(at):
    """Oiled walnut: dark lines along the barrel that wander, and pores between them."""
    long = at * np.array([1, .07, 1], 'f4'); year, pore = S.noise(long, .0042, 21), S.noise(at * np.array([1, .05, 1], 'f4'), .0007, 31); k = S.step(.3, .72, year)[..., None]
    return (np.array([.062, .021, .0085], 'f4') * (1 - k) + np.array([.150, .060, .023], 'f4') * k) * (.62 + .6 * S.step(.25, .55, pore))[..., None]


def paint(name, bumps, words, dye=None):
    """Colour with where paint goes, bumps, and shade with roughness, metal and wear, 0 to 1, for everything on one sheet. `dye` may change colour, roughness and metal first; on what it makes light, words are dark."""
    d = np.load(f'{S.WORK}/{name}.npz'); size = int(d['size']); parts = [k[:-2] for k in d.files if k.endswith('.p')]; far = size < 1000
    ao, bent = np.load(f'{S.WORK}/{name}_ao.npy')[..., 0], np.load(f'{S.WORK}/{name}_nor.npy')
    out, rough, metal, paint, wear = np.zeros((size, size, 3), 'f4'), np.full((size, size), .5, 'f4'), np.zeros((size, size), 'f4'), np.zeros((size, size), 'f4'), np.zeros((size, size), 'f4'); nor = bent * 2 - 1; mine = np.zeros((size, size), bool)
    for part in parts:
        p, uv, slot = d[f'{part}.p'].astype('f8'), d[f'{part}.u'].astype('f8'), d[f'{part}.slot']; uv = np.stack([uv[..., 0] * size, (1 - uv[..., 1]) * size], 2)
        which, at = np.full((size, size), -1), np.zeros((size, size, 3), 'f4'); S.draw(uv, p, which, at, size, size); on = which >= 0
        j, i = np.nonzero(on); cutout = np.s_[max(0, j.min() - 8):j.max() + 9, max(0, i.min() - 8):i.max() + 9]; on = on[cutout]; at = at[cutout]; w = np.maximum(which[cutout], 0)
        n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]); area = np.linalg.norm(n, axis=1) + 1e-15; n /= area[:, None]; e1, e2 = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]; dense = np.sqrt(abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]) / area) / 1000
        facing, kind, fine = n[w], slot[w], float(np.median(dense)); mm = at * 1000
        lumps, big, small = S.noise(at, .008, 3), S.noise(at, .05, 8), S.noise(at, .0016, 5)
        c = np.array([STUFF[k][0] for k in range(10)], 'f4')[kind]; r = np.array([STUFF[k][1] for k in range(10)], 'f4')[kind]; m = np.array([STUFF[k][2] for k in range(10)], 'f4')[kind]; a = (kind == PAINT).astype('f4')
        if (kind == WOOD).any():
            c = np.where((kind == WOOD)[..., None], walnut(at), c)
        if dye:
            c, r, m = dye(part, mm, facing, kind, c, r, m)
        c = c * (.82 + .36 * (big * .5 + lumps * .5))[..., None]; r = np.clip(r + (lumps - .5) * .16 + (small - .5) * .08, .05, 1)
        deep = np.zeros(on.shape, 'f4') if far else bumps(part, mm, facing, kind).astype('f4'); deep = np.where(on, deep, 0)
        text = S.marks([(t, s, y / 1000, z / 1000, tall / 1000) for t, s, y, z, tall in words.get(part, [])], at, facing) * on if not far else np.zeros(on.shape, 'f4')
        h = deep + text * .12
        slope = [cv2.Sobel(h, cv2.CV_32F, *q) / 8 * fine for q in ((1, 0), (0, 1))]
        # A groove at the rim of an island has no other side: there it stays flat.
        whole = cv2.erode(on.astype('u1'), np.ones((3, 3))) > 0; box = nor[cutout]; box[..., 0] += np.where(whole, slope[0], 0); box[..., 1] -= np.where(whole, slope[1], 0)
        # Dirt lies in what is cut in, and the ridges beside it are rubbed.
        pit = np.clip(deep / .5, 0, 1); c = c * (1 - .45 * pit)[..., None]; r = np.clip(r + .2 * pit, 0, 1); ridge = np.clip(S.blur(deep, max(1, fine * .5)) * 1.6 - deep * 1.6, 0, 1)
        line = S.blur(S.edges(uv, p, size, size)[cutout], 1.); worn = np.clip(line * .95 + ridge * .7, 0, 1) * S.step(.32, .78, lumps * .55 + big * .45) * (1 - pit); worn[np.isin(kind, (DARK, LENS, TAN, BRASS))] = 0; worn[np.isin(kind, (RUBBER, WOOD, PLASTIC))] *= .35
        ink = text * .8; light = dye is not None and S.blur(c.mean(-1).astype('f4'), 3 * fine) > .24; print_ = np.where(np.asarray(light)[..., None], [.03, .033, .036], [.5, .5, .47]); c = c * (1 - ink[..., None]) + print_ * ink[..., None]; a = a * (1 - ink); m = m * (1 - ink); r = r * (1 - ink) + .55 * ink
        for sheet, v in ((out, c), (rough, r), (metal, m), (paint, a), (wear, worn)):
            sheet[cutout][on] = v[on]
        mine[cutout] |= on
    # Past the rims of the islands the nearest colour goes on.
    near = cv2.distanceTransformWithLabels((~mine).astype('u1'), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)[1]; own = np.zeros(near.max() + 1, int); own[near[mine]] = np.flatnonzero(mine.reshape(-1)); own = own[near]
    spread = lambda q: q.reshape(-1, *q.shape[2:])[own]
    nor = spread(nor); xy = np.clip(nor[..., :2], -.92, .92); nor = np.dstack([xy, np.sqrt(np.clip(1 - (xy ** 2).sum(2), .02, 1))]) * .5 + .5
    base, arm = np.dstack([S.to_srgb(spread(out)), spread(paint)]), np.dstack([spread(ao), spread(rough), spread(metal), spread(wear)]); print(name)
    return base, nor, arm


def make(name):
    base, nor, arm = paint(name, bumps, WORDS); size = base.shape[0]; far = size < 1000
    S.save(f'{name}_base', base, 80 if far else 86, 70); S.save(f'{name}_nor', nor, 86 if far else 90); S.save(f'{name}_arm', arm if far else cv2.resize(arm.astype('f4'), (size // 2, size // 2), interpolation=cv2.INTER_AREA), 84, 70)


if __name__ == '__main__':
    make('kit'); make('kit_far')
