"""Paints the sheets of our own guns (tools/forge.py) the way kit_sheets.py paints the parts one can put on them.

uv run --with pillow --with numpy --with opencv-python-headless --with numba --with fonttools --with brotli python3 -I tools/forge_sheets.py - <work folder> [gun ...]
"""
import importlib.util
import os
import sys

import cv2
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('kit_sheets', f'{HERE}/kit_sheets.py'); K = importlib.util.module_from_spec(spec); spec.loader.exec_module(K)
S, within, wave = K.S, K.within, K.wave
BLACK, PAINT, STEEL, DARK, RUBBER, TAN, LENS, PLASTIC, WOOD, BRASS = range(10)


def off(y, z, path):
    """How far each spot is from a line through these places, seen from the side."""
    out = np.full(y.shape, 99., 'f4')
    for (a, b), (c, d) in zip(path, path[1:]):
        t = np.clip(((y - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2), 0, 1); out = np.minimum(out, np.hypot(y - a - t * (c - a), z - b - t * (d - b)))
    return out


line = lambda d, wide=.5, deep=.3: (1 - S.step(wide * .5, wide, d)) * deep
# Small pyramids, as on a grip: two sets of grooves across each other.
cross = lambda u, v, pitch, deep: np.maximum(wave((u + v) / pitch, .3), wave((u - v) / pitch, .3)) * deep


def kestrel(part, p, f, kind):
    x, y, z = p[..., 0], p[..., 1], p[..., 2]; side, top, end = abs(f[..., 0]) > .75, f[..., 2] > .7, abs(f[..., 1]) > .7; out = np.zeros(x.shape, 'f4'); add = lambda k, d: np.maximum(out, np.where(k, d, 0))
    shell = kind == PAINT
    if part == 'body':
        # Where the shell is put together, and a step along the butt.
        for path in ([(104, 20), (118, 62), (118, 90)], [(-88, 20), (-74, 62), (-74, 90)], [(-190, 20), (-204, 50), (-204, 90)], [(-204, 50), (-292, 50)]):
            out = add(shell & side | shell & (z > 60), line(off(y, z, path)))
        out = add(shell & side & (abs(z - 27) < 4) & (y < -90), line(abs(z - 27.5), .45, .22))
        # Slanted ribs in the long panel, but for a plain field where the name stands.
        panel = (kind == BLACK) & side & (z > 31) & (z < 67) & (y > -80) & (y < 98) & (abs(x) < 21.2); slant = y - z * .39
        out = add(panel, wave(slant / 6, .3) * .55 * within(z, 35, 63, .6) * within(slant, -84, 66, .8) * (1 - within(slant, -40, 40, .6)))
        # The grip: small pyramids at the sides, ribs in front and behind. The rail's teeth are cut by a mill.
        grip = kind == PLASTIC; way = abs(f[..., 1]); out = add(grip & (z < -14) & (z > -98), cross(y * .9 + z * .36, z - y * .3, 3.1, .5) * (1 - S.step(.55, .7, way)) + wave(z / 5.2) * .6 * S.step(.72, .85, way))
        rubber = kind == RUBBER; out = add(rubber & (y < -302), wave(z / 6.4) * .8 * (abs(f[..., 2]) < .6)); out = add(rubber & (y > -302), cross(x, y, 3.4, .32) * (f[..., 2] > .8) * within(y, -262, -108, 1) * (abs(x) < 7.5))
        out = add((kind == BLACK) & side & (z < -6) & (y < -88) & (y > -200) & (z > -27), wave((y + z * .4) / 7, .3) * .35 * within(z, -25, -9, .5)); out = add((kind == BLACK) & (f[..., 2] < -.7) & (y > 126) & (y < 262), wave(y / 6.5) * .7)
        out = add((kind == BLACK) & side & (z < 41) & (z > 20) & (y > 128) & (y < 270), line(abs(z - 29.5), .5, .28))
    if part == 'handle':
        out = add(kind == BLACK, wave((y + x * .35) / 2.6) * .4 * (x < -30))
    if part == 'mag':
        # Down along its bend: ribs across the lower half, a rib along the back.
        a = np.arctan2(30 - z, 279.5 - y) * 420; far = 420 - np.hypot(279.5 - y, 30 - z); out = add((kind == PLASTIC) & side, wave((a + 3) / 13, .18) * .55 * within(a, 74, 162, 1) * within(far, -24, 25, 1)); out = add((kind == PLASTIC) & side, line(abs(far + 27.5), .6, .3)); out = add((kind == BLACK) & (a > 160), line(abs(a - 174), .6, .4) * ~side + wave(y / 5) * .4 * (side & (abs(a - 174) < 4)))
        out = add((kind == PLASTIC) & end, wave(a / 4) * .3 * within(a, 90, 164, 1))
    if part == 'body.muzzle':
        out = add(kind == STEEL, line(abs(y - 363), .8, .5))
    if part == 'bolt':
        out = add(side, wave(y / 3) * .4 * within(y, -154, -146, .5) * (z < 60))
    if part == 'trigger':
        out = add(f[..., 1] > .4, wave(z / 2.4) * .3)
    return out


def stiletto(part, p, f, kind):
    x, y, z = p[..., 0], p[..., 1], p[..., 2]; side, end = abs(f[..., 0]) > .75, abs(f[..., 1]) > .7; out = np.zeros(x.shape, 'f4'); add = lambda k, d: np.maximum(out, np.where(k, d, 0))
    r = np.hypot(x, z - 46); turn = np.arctan2(x, z - 46); round_ = (r > 13) & (r < 23) & ~end
    if part == 'body':
        # The cap unscrews: diamonds round its rim. Two fine rings where the tube was turned.
        out = add((kind == BLACK) & round_ & (y < -73) & (y > -84), cross(turn * 20, y, 2.6, .5)); out = add((kind == PAINT) & round_ & (z > 40), line(abs(y - 6), .5, .3) + line(abs(y + 44), .5, .3) + line(abs(y - 146), .6, .4))
        out = add((kind == PAINT) & side & (z < 30), line(off(y, z, [(-60, 24), (164, 24)]), .5, .25) + line(off(y, z, [(107, 24), (107, -14)]), .5, .3)); out = add((kind == PAINT) & side & (z < 22) & (y > 110) & (y < 158), wave(z / 7, .2) * .4 * within(z, -10, 18, .5))
        # Walnut: diamonds cut into the grip inside a border, three long flutes for the fingers under the jacket.
        wood = kind == WOOD; rake = y + z * .36; out = add(wood & (z < 0) & (abs(x) > 9), cross(y * .95 + z * .3, z - y * .3, 3.4, .55) * within(rake, -14, 21, .6) * within(z, -88, -18, .6) * (np.hypot(y + 2, z + 52) > 6.5))
        out = add(wood & (y > 180) & (y < 300) & (z < 34), (1 - S.step(.9, 1.8, abs(abs(z - 31) - 4))) * .9 * side * within(y, 186, 288, 3))
        out = add((kind == RUBBER), wave(z / 5.5) * .7 * (f[..., 1] < -.5)); out = add((kind == BLACK) & (z > 68) & (z < 74) & (f[..., 2] > .8) & (y > 100), wave(y / 2.2) * .22 * (abs(x) < 3))
    if part == 'mag':
        a = np.arctan2(20 - z, 773.5 - y) * 640; far = 640 - np.hypot(773.5 - y, 20 - z); out = add((kind == PAINT) & side, (1 - S.step(1.6, 2.6, abs(far + 4))) * .8 * within(a, 52, 196, 2)); out = add((kind == PAINT) & side, wave((a + 6) / 26, .08) * .5 * within(far, 2, 15, .8) * within(a, 60, 200, 1)); out = add((kind == BLACK) & (a > 205), line(abs(a - 213), .6, .4))
    if part == 'body.muzzle':
        out = add(kind == STEEL, line(abs(y - 399), .6, .5) + cross(turn * 16, y, 2, .4) * within(y, 389.5, 397, .3))
    if part == 'bolt':
        out = add((abs(x) < 16) & ~end, line(abs(y - 70), .8, .5) + line(abs(y - 76), .8, .5)); out = add((x < -29.5) & (x > -36) & (abs(f[..., 0]) < .5), wave(np.arctan2(y - 100, z - 52.1) * 7 / 2.2) * .3)
    if part == 'trigger':
        out = add(f[..., 1] > .4, wave(z / 2.4) * .3)
    return out


# Our own small marks: words, the side they read from, where along and up, how tall. Millimetres.
GUNS = dict(
    kestrel=(kestrel, dict(body=[('KESTREL', 'L', 19, 51.4, 9), ('KS-5  00318842', 'L', 19, 40.6, 4.2), ('KESTREL', 'R', 19, 51.4, 9), ('KS-5  00318842', 'R', 19, 40.6, 4.2), ('PUSH', 'L', -64, 14.6, 2.4)])),
    stiletto=(stiletto, dict(body=[('STILETTO', 'L', -32, 41, 7), ('ST-9  10077451', 'L', 62, 29, 4), ('STILETTO', 'R', 30, 44, 8), ('ST-9  10077451', 'R', 34, 29, 4)])),
)


def grained(bumps):
    """Moulded and cast things are never quite smooth."""
    rough = np.array([.03, .06, .0, .0, .09, 0, 0, .10, 0, 0], 'f4')
    return lambda part, p, f, kind: bumps(part, p, f, kind) + S.noise(p, .55, 5) * rough[kind]


def make(name):
    bumps, words = GUNS[name]; bumps = grained(bumps); base, nor, arm = K.paint(name, bumps, words); size = base.shape[0]; half = lambda a, k: cv2.resize(a.astype('f4'), (size // k, size // k), interpolation=cv2.INTER_AREA)
    S.save(f'{name}_base', base, 86, 80); S.save(f'{name}_nor', nor, 90); S.save(f'{name}_arm', half(arm, 2), 84, 70)
    for q, a, what in zip((80, 86, 80), (base, nor, arm), ('base', 'nor', 'arm')):
        S.save(f'{name}_far_{what}', half(a, 4), q, 70)


if __name__ == '__main__':
    for gun in sys.argv[3:] or GUNS:
        make(gun)
