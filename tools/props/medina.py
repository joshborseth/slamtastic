"""Builds Medina's houses, walls and roofs from the plan the map itself writes, so what one sees fits what stops a bullet.

bun tools/props/medina.ts > plan.json
uv run --with numpy python3 tools/props/medina.py plan.json <out folder> [piece...]

Writes public/props/md_*.glb, shared/props/medina.json (their sizes) and shared/maps/medina.pieces.json (what stands where). No Blender needed. What the pieces are put together from is in souk.py.
"""
import json
import math
import os
import shutil
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import souk  # noqa: E402
from shapes import *  # noqa: E402,F403
from shrink import shrink  # noqa: E402
from souk import *  # noqa: E402,F403

PLAN = json.load(open(sys.argv[1])); OUT = sys.argv[2]; ONLY = sys.argv[3:]
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
ART = PLAN['art']; souk.lie(PLAN['ground'])
MID, HIGH, ROOF, BALCONY = 1.2, 2.4, 4.7, 5.9


def find(part, t, **want): return [a for a in ART if a.get('part') == part and a['t'] == t and all(a.get(k) == v for k, v in want.items())]


PIECES = {}
def piece(fn): PIECES[fn.__name__] = fn; return fn


def common(P, part, rnd, skip=()):
    """What every part of the town has: lumps, posts, blind windows, bays, parapets."""
    for a in ART:
        if a.get('part') != part or a['t'] in skip: continue
        if a['t'] == 'block' and a['style'] in BLOCKS: BLOCKS[a['style']](P, a, rnd)
        elif a['t'] == 'round' and a['style'] in ROUNDS: ROUNDS[a['style']](P, a, rnd)
        elif a['t'] == 'face': FACES[a['kind']](P, a, rnd)
        elif a['t'] == 'bay': bay(P, a, rnd)
        elif a['t'] == 'parapet': parapet(P, a, rnd, *PARAPET.get(part, ('stucco', SAND)))
        elif a['t'] == 'steps': flight(P, a, rnd, *STEPS.get(a.get('style'), ('stucco', SAND, 'zellij')))


PARAPET = {'embassy': ('plaster', CREAM), 'tea': ('plaster', LIME), 'bakery': ('stucco', ROSY)}
STEPS = {'front': ('plaster', CREAM, 'zellij'), 'side': ('plaster', CREAM, 'zellij'), 'balcony': ('plaster', CREAM, 'zellij'), 'roof': ('stucco', SAND, 'patio'), 'stoop': ('stucco', SAND, 'zellij')}


# ---- The corner houses ----
def corner(P, part, rnd, s, out, inside, band, door):
    """A house with a room open on three sides and a roof one can stand on."""
    c = (s * 16.5, -10)
    for w in find(part, 'wall'): house(P, w, rnd, c, out, inside, band=band, door=door, y1=ROOF)
    for a in find(part, 'floor'):
        x0, z0, x1, z1 = a['x0'], a['z0'], a['x1'], a['z1']
        if a['style'] == 'room': paved(P, 'patio', x0, z0, x1, z1, a['y1'])
        elif a['style'] == 'roof':
            paved(P, 'patio', x0 + .28, z0 + .28, x1, z1 - .28, a['y1'], tone=(.95, 1, 1.1)); ceiling(P, x0 + .55, z0 + .55, x1 - .55, z1 - .55, a['y0'], rnd, 'z')
        elif a['style'] == 'stoop': paved(P, 'sandstone', x0, z0, x1, z1, a['y1']); lump(P, 'stucco', x0, -.6, z0, x1, a['y1'] - .005, z1, SAND)
    common(P, part, rnd)
    # Ends of the roof beams, all along both streets.
    for z, o in ((-14, -1), (-6, 1)): stubs(P, straight('x'), min(s * 12.3, s * 20.7), max(s * 12.3, s * 20.7), z, o, ROOF - .24, rnd)
    stubs(P, straight('z'), -13.6, -6.4, s * 12, -s, ROOF - .24, rnd)


@piece
def tea(P, rnd): corner(P, 'tea', rnd, -1, ('plaster', LIME), ('plaster', hexa(0xe9d6b4)), hexa(0x2c6c9c), DOOR)
@piece
def bakery(P, rnd):
    corner(P, 'bakery', rnd, 1, ('stucco', ROSY), ('plaster', hexa(0xeed2a6)), hexa(0x9c4a30), hexa(0x1f6f78))
    # The oven in the corner: a dome of clay with a dark mouth, and its chimney through the roof.
    x, z = 19.3, -12.4; lathe(P, 'stucco', x, z, [(1.12, MID), (1.12, MID + .9), (1.05, MID + 1.25), (.84, MID + 1.6), (.5, MID + 1.86), (.1, MID + 1.95)], ROSY, 20); lathe(P, 'painted', x, z, [(.2, MID + 1.8), (.2, 4.4)], hexa(0x3a332c), 10)
    slab(P, 'painted', (x - 1.16, MID + .78, z + .2), (x - .9, MID + 1.24, z + .8), hexa(0x120c08)); lump(P, 'sandstone', x - 1.32, MID, z + .02, x - .98, MID + .78, z + .98, LIME)
    lathe(P, 'stucco', x, z, [(.34, ROOF), (.34, ROOF + 1.5), (.42, ROOF + 1.5), (.42, ROOF + 1.64), (.26, ROOF + 1.64)], ROSY, 12)


# ---- The gate with its two houses, and the clock tower ----
@piece
def gate(P, rnd):
    for w in find('gate', 'wall'):
        if w['style'] == 'arch':
            wall(P, 'stucco', straight('x'), w['a0'], w['a1'], w['y0'], w['y1'], w['p0'], w['p1'], w['holes'], rough=.012, col=limed(SAND), ends=(False, False))
            h = w['holes'][0]; h = dict(h, a0=-2.6, a1=2.6); side = 0 if w['p0'] < -10 else 1
            dress(P, straight('x'), h, w['p0'], w['p1'], rnd, col=LIME, alt=BRICK, wide=.5, out=.06, jambs=False, both=(True, True))
            p, o = (w['p0'], -1) if side == 0 else (w['p1'], 1)
            # A field of tiles over the arch, in a frame of cut stone.
            for x0, x1 in ((-2.45, 2.45),): tiled(P, straight('x'), x0, x1, 5.72, 6.55, p, o); frame_(P, straight('x'), x0, x1, 5.72, 6.55, p, o, .16)
            continue
        c = (5.6 if (w['p0'] if w['along'] == 'z' else w['a0']) > 0 else -5.6, -10); house(P, w, rnd, c, ('stucco', SAND), ('plaster', hexa(0xe4c9a0)), band=hexa(0x2c6c9c) if w['along'] == 'z' else None, door=DOOR, y1=7.4)
    for a in find('gate', 'floor'):
        x0, z0, x1, z1 = a['x0'], a['z0'], a['x1'], a['z1']
        if a['style'] == 'room': paved(P, 'patio', x0, z0, x1, z1, a['y1'])
        elif a['style'] == 'ceiling': ceiling(P, x0, z0, x1, z1, a['y0'], rnd, 'x')
        elif a['style'] == 'vault': vault(P, x0, x1, z0, z1, a['y0'], rnd)
    common(P, 'gate', rnd)
    for z, o in ((-14, -1), (-6, 1)):
        moulding(P, straight('x'), -8.6, 8.6, 6.95, z, o); crown(P, 'x', -8.6, 8.6, z + (.02 if o < 0 else -.36), z + (.36 if o < 0 else -.02), 7.4, SAND)
        for x in (-8.6, 8.6): quoins(P, x, z, math.copysign(1, x), o, 1.0 if z > -10 else .2, 6.9, rnd, col=LIME)
    for x, o in ((-8.6, -1), (8.6, 1)): moulding(P, straight('z'), -14, -6, 6.95, x, o); crown(P, 'z', -14, -6, x + (.02 if o < 0 else -.36), x + (.36 if o < 0 else -.02), 7.4, SAND)
    for x0, x1 in ((-8.3, -2.6), (2.6, 8.3)): paved(P, 'patio', x0, -13.7, x1, -6.3, 7.38)
    paved(P, 'patio', -2.6, -13.7, 2.6, -6.3, 7.38); clock(P, next(a for a in ART if a['t'] == 'clock'), rnd)


# ---- The market ----
def souk_(P, part, rnd, s):
    for w in find(part, 'wall'):
        wall(P, 'plaster', straight(w['along']), w['a0'], w['a1'], w['y0'], w['y1'], w['p0'], w['p1'], w['holes'], rough=.012, col=limed(hexa(0xf0d6a8)))
        place = straight(w['along'])
        for h in w['holes']: dress(P, place, h, w['p0'], w['p1'], rnd, col=LIME, alt=BRICK, wide=.36, out=.05)
        for p, o in ((w['p0'], -1), (w['p1'], 1)): banded(P, place, w, p, o, MID, MID + 1.05, 'plaster', hexa(0x2f7391)); moulding(P, place, w['a0'], w['a1'], 5.12, p, o)
    common(P, part, rnd); x0, x1 = sorted((s * 9.6, s * 25)); timbers(P, x0, x1, -6, 3.8, 5.4, rnd)


@piece
def souk_w(P, rnd): souk_(P, 'souk_w', rnd, -1)
@piece
def souk_e(P, rnd): souk_(P, 'souk_e', rnd, 1)


# ---- The camps' walls and houses, and the outer walls ----
def camp(P, part, rnd, s):
    for w in find(part, 'wall'):
        place = straight(w['along']); wall(P, 'stucco', place, w['a0'], w['a1'], w['y0'], w['y1'], w['p0'], w['p1'], w['holes'], rough=.02, col=limed(SAND if s < 0 else ROSY))
        for h in w['holes']: dress(P, place, h, w['p0'], w['p1'], rnd, col=LIME, alt=BRICK, wide=.44, out=.06)
        crown(P, w['along'], w['a0'], w['a1'], w['p0'] + .1, w['p1'] - .1, w['y1'], SAND if s < 0 else ROSY)
        for p, o in ((w['p0'], -1), (w['p1'], 1)): moulding(P, place, w['a0'], w['a1'], w['y1'] - .42, p, o)
        quoins(P, w['p0'], w['a0'], -1, -1, -.2, 4.6, rnd, col=LIME); quoins(P, w['p1'], w['a0'], 1, -1, -.2, 4.6, rnd, col=LIME)
    common(P, part, rnd)


@piece
def camp_w(P, rnd): camp(P, 'camp_w', rnd, -1)
@piece
def camp_e(P, rnd): camp(P, 'camp_e', rnd, 1)


def outer(P, part, rnd, tone):
    for w in find(part, 'wall'):
        side = 1 if w['p0'] < -25 else 0; place = straight(w['along']); wall(P, 'stucco', place, w['a0'], w['a1'], w['y0'], w['y1'], w['p0'], w['p1'], [], rough=.03, step=.9, col=limed(tone), faces=(not side, bool(side)), ends=(True, True))
        p, o = (w['p1'], 1) if side else (w['p0'], -1); moulding(P, place, w['a0'], w['a1'], w['y1'] - .5, p, o); crown(P, w['along'], w['a0'], w['a1'], p - (0 if o < 0 else .4), p + (.4 if o < 0 else 0), w['y1'], tone)
        # Broad buttresses give a long wall a shadow every few metres.
        at = w['a0'] + 3
        while at < w['a1'] - 2: a = dict(along=w['along'], p=p, out=o, a=at, w=.9, y=0, h=w['y1'] - .55); pilaster(P, a, rnd, tone); at += 6.4
    common(P, part, rnd)


@piece
def outer_w(P, rnd): outer(P, 'outer_w', rnd, SAND)
@piece
def outer_e(P, rnd): outer(P, 'outer_e', rnd, SAND)
@piece
def outer_s(P, rnd): outer(P, 'outer_s', rnd, SAND)


@piece
def seafront(P, rnd):
    for w in find('seafront', 'wall'):
        place = straight('x'); wall(P, 'stucco', place, w['a0'], w['a1'], w['y0'], w['y1'] - .12, w['p0'], w['p1'], [], rough=.015, step=.9, col=limed(SAND), top=False)
        course(P, place, w['a0'], w['a1'], w['y1'] - .13, w['p1'], .06, .13, w['p1'] - w['p0'] + .12, rnd, col=LIME, long=.95); banded(P, place, w, w['p1'], 1, 0, .42, 'plaster', hexa(0x2f7391))
    common(P, 'seafront', rnd)


# ---- The embassy ----
@piece
def embassy(P, rnd):
    white = ('plaster', CREAM); stone = LIME; X, Z = straight('x'), straight('z')
    for w in find('embassy', 'wall'):
        if w['style'] == 'inner':
            place = straight(w['along']); wall(P, 'plaster', place, w['a0'], w['a1'], w['y0'], w['y1'], w['p0'], w['p1'], w['holes'], rough=.006, col=limed(hexa(0xf3e6cc), dust=0), ends=(False, False), top=False)
            for h in w['holes']: rim(P, place, h, w['p0'], -1, .16, .03, 'sandstone', LIME); rim(P, place, h, w['p1'], 1, .16, .03, 'sandstone', LIME)
            for p, o in ((w['p0'], -1), (w['p1'], 1)): banded(P, place, w, p, o, HIGH, HIGH + 1.15, 'zellij', LIME, cap=True)
            continue
        house(P, w, rnd, (0, 13.6), white, ('plaster', hexa(0xf3e6cc)), band=None, door=hexa(0x23466e), y1=9.4, tiles=True, dust=.35)
    for a in find('embassy', 'floor'):
        x0, z0, x1, z1, y = a['x0'], a['z0'], a['x1'], a['z1'], a['y1']
        if a['style'] == 'hall':
            # The house stands on a base of dressed stone, seen from the alley behind it and beside its stairs.
            for u0, w0, u1, w1 in ((x0 - .05, z1 - .5, x1 + .05, z1 + .05), (x0 - .05, z0, x0 + .5, z1 - .5), (x1 - .5, z0, x1 + .05, z1 - .5)):
                lump(P, 'sandstone', u0, 1.0, w0, u1, y - .1, w1, LIME, .02); block(P, 'sandstone', (u0 - .04, y - .1, w0 - (.04 if w0 < z1 - 1 else 0)), (u1 + .04, y + .02, w1 + .04), LIME, .015)
        if a['style'] == 'hall': paved(P, 'checker', x0 + .5, z0 + .5, x1 - .5, z1 - .5, y); paved(P, 'checker', x0, z0 + .55, x0 + .5, z0 + 2.2, y); paved(P, 'checker', x1 - .5, z0 + .55, x1, z0 + 2.2, y); paved(P, 'checker', -1.4, z0, 1.4, z0 + .5, y)
        elif a['style'] in ('terrace', 'landing'):
            lump(P, 'plaster', x0, a['y0'], z0, x1, y - .01, z1, CREAM, tone=limed(CREAM)); paved(P, 'patio', x0 + (.3 if a['style'] == 'terrace' else 0), z0 + .3 * (a['style'] == 'terrace'), x1 - (.3 if a['style'] == 'terrace' else 0), z1, y)
            if a['style'] == 'terrace': course(P, X, x0, -2.6, y - .14, z0, -.05, .15, .42, rnd, col=stone); course(P, X, 2.6, x1, y - .14, z0, -.05, .15, .42, rnd, col=stone); banded(P, X, dict(a0=x0, a1=-3.0, holes=[]), z0, -1, MID + .18, y - .16, 'zellij', LIME); banded(P, X, dict(a0=3.0, a1=x1, holes=[]), z0, -1, MID + .18, y - .16, 'zellij', LIME)
        elif a['style'] == 'balcony':
            paved(P, 'patio', x0, z0, x1, z1, y); under(P, 'plaster', x0, z0, x1, z1, a['y0'], hexa(0xf3e6cc)); edge(P, x0, z0, x1, z1, a['y0'], y, CREAM)
        elif a['style'] == 'roof': paved(P, 'patio', -9, 9.6, 9, 9.9, y); ceiling(P, x0 + .55, 9.85, x1 - .55, z1 - .55, a['y0'], rnd, 'z', fine=True); paved(P, 'patio', x0 + .3, z0, x1 - .3, z1 - .3, 9.05)
    common(P, 'embassy', rnd)
    # Brackets under the balcony, a cornice with teeth, a crown of merlons, the pole with its flag, two small domes.
    for x in np.arange(-10.2, 10.3, .68): lump(P, 'plaster', x - .07, BALCONY - .62, 6.62, x + .07, BALCONY - .34, 7.05, CREAM)
    for z, o in ((9.3, -1), (18, 1)): moulding(P, X, -9, 9, 8.86, z, o, big=1.5); teeth(P, X, -9, 9, 8.72, z, o)
    for x, o in ((-9, -1), (9, 1)): moulding(P, Z, 9.3, 18, 8.86, x, o, big=1.5); teeth(P, Z, 9.3, 18, 8.72, x, o)
    crown(P, 'x', -9, 9, 9.3, 9.6, 9.4, CREAM, 'plaster'); crown(P, 'x', -9, 9, 17.7, 18, 9.4, CREAM, 'plaster')
    for x in (-9, 9): crown(P, 'z', 9.6, 17.7, x - (.3 if x > 0 else 0), x + (.3 if x < 0 else 0), 9.4, CREAM, 'plaster')
    for x in (-6.3, 6.3): dome(P, x, 14.2, 1.5, 9.05, rnd)
    for x, z in ((-9, 9.3), (9, 9.3), (-9, 18), (9, 18)): quoins(P, x, z, math.copysign(1, x), -1 if z < 10 else 1, HIGH + .05, 8.7, rnd, col=stone)
    crest(P, 0, 6.05 + 1.75, 9.3)


# ---- The square, the garden, the dye works ----
@piece
def square(P, rnd):
    common(P, 'square', rnd); fountain(P, 0, -.6, rnd)


@piece
def garden(P, rnd):
    common(P, 'garden', rnd); pavilion(P, -18.2, -12.6, 10.4, 16, 5.0, rnd)


@piece
def dye(P, rnd):
    for w in find('dye', 'wall'): house(P, w, rnd, (17.5, 10.7), ('bluewash', LIME), ('plaster', hexa(0xdcc9a8)), band=None, door=hexa(0xc98a2c), y1=5.4)
    for a in find('dye', 'floor'):
        x0, z0, x1, z1 = a['x0'], a['z0'], a['x1'], a['z1']
        if a['style'] == 'room': paved(P, 'patio', x0, z0, x1, z1, a['y1'])
        else: ceiling(P, x0 + .55, z0 + .55, x1 - .55, z1 - .55, a['y0'], rnd, 'x'); paved(P, 'patio', x0, z0, x1, z1, a['y1'])
    common(P, 'dye', rnd)
    for z, o in ((7.4, -1), (14, 1)): stubs(P, straight('x'), 14.4, 20.6, z, o, 4.95, rnd)
    for x, o in ((14, -1), (21, 1)): crown(P, 'z', 7.4, 14, x - (.3 if o > 0 else 0), x + (.3 if o < 0 else 0), 5.4, LIME, 'plaster')
    for z, o in ((7.4, -1), (14, 1)): crown(P, 'x', 14, 21, z - (.3 if o > 0 else 0), z + (.3 if o < 0 else 0), 5.4, LIME, 'plaster')


# ---- The town around it: rows of houses on the slope, seen over the walls. ----
@piece
def town(P, rnd):
    for x0, x1, z0, z1, many in ((-74, -38, -16, 56, 30), (38, 74, -16, 56, 30), (-37, 37, 25, 60, 34)):
        cols = max(2, round((x1 - x0) / 9)); rows = max(2, round((z1 - z0) / 9))
        for i in range(cols):
            for j in range(rows):
                x, z = x0 + (i + .5) * (x1 - x0) / cols + rnd.near(0, 1.1), z0 + (j + .5) * (z1 - z0) / rows + rnd.near(0, 1.1); w, d = rnd.near(6.8, 1.6), rnd.near(6.8, 1.6); y = float(ground(x, z)) - .8
                far_house(P, x, y, z, w, d, rnd.near(6.6, 2.4) + (rnd.random() < .16) * 3, rnd)


# Texels a metre in the light map, for pieces. Of the small things: the box that fills what stands in the way, and what moves in the wind.
DENSITY = dict(gate=5, embassy=5, town=1, outer_w=5, outer_e=5, outer_s=5, camp_w=5, camp_e=5); BOXES = dict(lowtable=[-.42, 0, -.42, .42, .5, .42]); WIND = dict(skeins='hang')


def ready(P, name, raw):
    """From the raw file to what the game loads, and what the game has to know about it."""
    to = f'{ROOT}/public/props/md_{name}.glb'; shutil.copyfile(raw, to); shrink(to, False, f'{ROOT}/public/props/t'); lo, hi = P.bounds(); piece_ = name in PIECES; mid = PLACE.get(name, np.zeros(3)); r = lambda a: [round(float(v), 3) for v in a]
    info = dict(min=r(lo - mid), max=r(hi - mid), tris=[int(P.tris)], mats=len(P.parts), boxes=[BOXES[name]] if name in BOXES else [])
    if piece_: info = dict(light=max(8, min(768, math.ceil(P.span * DENSITY.get(name, 6) / 4) * 4)), **info)
    if name in WIND: info['wind'] = WIND[name]
    return info


PLACE = {}
def main():
    os.makedirs(OUT, exist_ok=True)
    for name, fn in {**PIECES, **KIT}.items():
        if ONLY and name not in ONLY: continue
        P = Piece('md_' + name); fn(P, Rnd(sum(map(ord, name)) * 7 + 1)); lo, hi = P.bounds(); at = np.zeros(3)
        if name in PIECES: at = np.round((lo + hi) / 2, 2); at[1] = round(float(lo[1]), 2)
        PLACE[name] = at; P.write(f'{OUT}/md_{name}.glb', at); info = ready(P, name, f'{OUT}/md_{name}.glb'); json.dump(dict(at=at.tolist(), info=info), open(f'{OUT}/md_{name}.json', 'w')); print(f'{name:10} {P.tris:7} triangles  {len(P.parts)} surfaces  light {info.get("light", "-")}  {np.round(hi - lo, 1).tolist()}', flush=True)
    # Pieces can be built side by side: each leaves its facts next to it, and whoever comes last has them all.
    have = {n: json.load(open(f'{OUT}/md_{n}.json')) for n in sorted({**PIECES, **KIT}) if os.path.exists(f'{OUT}/md_{n}.json')}
    json.dump([dict(name=f'md_{n}', at=v['at']) for n, v in have.items() if n in PIECES], open(f'{ROOT}/shared/maps/medina.pieces.json', 'w'), separators=(',', ':'))
    with open(f'{ROOT}/shared/props/medina.json', 'w') as f: f.write('{\n' + ',\n'.join(f'{json.dumps("md_" + n)}: {json.dumps(v["info"], separators=(",", ":"))}' for n, v in have.items()) + '\n}\n')


main()
