"""Paints the sheet of what is thrown and stuck (tools/gear.py), the way kit_sheets.py paints the parts of guns.

uv run --with pillow --with numpy --with opencv-python-headless --with numba --with fonttools --with brotli python3 -I tools/gear_sheets.py - <work folder>
"""
import importlib.util
import os

import cv2
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('forge_sheets', f'{HERE}/forge_sheets.py'); F = importlib.util.module_from_spec(spec); spec.loader.exec_module(F)
K, S, line, within, wave, cross = F.K, F.S, F.line, F.within, F.wave, F.cross
BLACK, PAINT, STEEL, DARK, RUBBER, TAN, LENS, PLASTIC, WOOD, BRASS = range(10)


def bumps(part, p, f, kind):
    x, y, z = p[..., 0], p[..., 1], p[..., 2]; r = np.hypot(x, y); turn = np.arctan2(y, x); up = abs(f[..., 2]); out = np.zeros(x.shape, 'f4'); add = lambda k, d: np.maximum(out, np.where(k, d, 0))
    if part == 'smoke':
        out = add((kind == PAINT) & (r < 25.4) & (up < .5), line(abs(z + 40), .7, .35) + line(abs(z - 18.5), .7, .35)); out = add((kind == PAINT) & (z < -50) & (up < .7), wave(turn * 25 / 2.6) * .25)
    if part == 'stun':
        out = add((kind == BLACK) & (up < .5), line(abs(z + 47), .6, .3)); out = add((kind == STEEL) & (r > 17) & (up < .5) & (abs(z) > 24), line(abs(abs(z + 1) - 30.5), .7, .4))
    if part == 'semtex':
        # Waxed paper: folds at the ends and creases along the bars.
        paper = kind == TAN; crease = S.noise(p * np.array([1, 1, .35], 'f4'), 5.5, 4); out = add(paper, (1 - S.step(0, .05, abs(crease - .5))) * .42 + line(abs(abs(x) - 13.6), .5, .4) * (abs(f[..., 1]) > .6)); out = add(paper & (up > .5), wave(turn * 3) * .4)
        out = add(kind == RUBBER, np.where(((z // 1.5) % 2) > 0, wave((x + y) / 1.5), wave((x + y) / 1.5 + .5)) * .28); out = add((kind == PLASTIC) & (up < .5), line(abs(z - 36), .6, .4))
    if part == 'stim':
        out = add((kind == PAINT) & (z < -19) & (z > -41) & (up < .5), wave(z / 3.4) * .6); out = add((kind == RUBBER) & (up > .7), wave(r / 2) * .35); out = add((kind == PAINT) & (z > 24.6) & (z < 27), .3)
    return out


def dye(part, p, f, kind, c, r, m):
    """What is painted in a colour of its own: the band that tells one can from the other at arm's length, wires, lamps."""
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    def put(k, colour, rough=.5, metal=0.):
        c[k], r[k], m[k] = colour, rough, metal
    body = kind == PAINT; lever = body & (part != 'stim')
    if part == 'smoke':
        can = body & (np.hypot(x, y) < 25.95) & ~((y > 14) & (z > 41)) & ~((y > 25.6) | (z > 42)); lever = body & ~can; put(can, (.30, .315, .30), .42, .1); put(can & (z > 18.5) & (z < 33.5), (.035, .28, .085), .42); put(can & (z < -40), (.05, .054, .05), .5, .3)
    if part == 'stun':
        put(kind == BLACK, (.022, .023, .026), .42, .7); put((kind == BLACK) & (np.hypot(x, y) > 16) & (z > 15) & (z < 25.5), (.02, .20, .62), .4)
    if part == 'semtex':
        put(kind == TAN, (.46, .155, .035), .55); put(kind == LENS, (.42, .012, .008), .25); put((kind == LENS) & (z > 42) & (z < 43.6) & (x < 1), (.012, .012, .014), .12); put((kind == STEEL) & (y > 14) & (abs(x) < 16), (.62, .42, .02), .4)
        for i in range(4):
            put((kind == LENS) & (z > 42) & (z < 43.6) & (abs(x + 14.2 - i * 3.6) < 1.2) & (abs(y) < 3.6) & ((abs(x + 14.2 - i * 3.6) > .7) | (abs(abs(y) - 1.8) > 1.3)), (.62, .03, .01), .3)
    if part == 'stim':
        put(body, (.50, .53, .52), .36); put(body & (z > 26.5), (.012, .33, .27), .36); put(body & (z < -18), (.012, .33, .27), .5); put(kind == LENS, (.10, .62, .26), .1); put(kind == RUBBER, (.62, .13, .012), .55)
    if part in ('smoke', 'stun'):
        put(lever, (.20, .205, .20) if part == 'smoke' else (.17, .17, .175), .42, .8)
    return c, r, m


WORDS = dict(smoke=[('SMOKE', 'L', 0, -4, 8), ('SMOKE', 'R', 0, -4, 8), ('SM-3  0917', 'L', 0, -17, 3), ('SM-3  0917', 'R', 0, -17, 3)], stim=[('STIM', 'L', 0, 21, 3)], semtex=[('SX-2', 'L', 0, 36.4, 4), ('SX-2', 'R', 0, 36.4, 4)])

if __name__ == '__main__':
    base, nor, arm = K.paint('gear', F.grained(bumps), WORDS, dye); size = base.shape[0]; base[..., 3] = 0
    S.save('gear_base', base, 88, 60); S.save('gear_nor', nor, 90); S.save('gear_arm', cv2.resize(arm.astype('f4'), (size // 2, size // 2), interpolation=cv2.INTER_AREA), 84, 70)
