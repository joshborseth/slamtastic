"""Builds Stormbreak's walls, timber and ships from the plan the map itself writes, so what one sees fits what stops a bullet.

bun tools/props/stormbreak.ts > plan.json
uv run --with numpy python3 tools/props/stormbreak.py plan.json <out folder> [piece...]

Writes <out>/sb_*.glb and shared/maps/stormbreak.pieces.json (what stands where).
"""
import json
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shapes import *  # noqa: E402,F403

PLAN = json.load(open(sys.argv[1])); OUT = sys.argv[2]; ONLY = sys.argv[3:]
ART = PLAN['art']; G = PLAN['ground']; GH = np.array(G['h']).reshape(G['nz'], G['nx'])
STONE, WARM, PALE, DARK = (1, 1, 1, 0), hexa(0xf8eedd), hexa(0xf4ebdb), hexa(0xa89a88)
MINT, GOLD, OAK, TAR, GREY, RED, TEAL, GREEN, CREAM, BLUE = (hexa(h) for h in (0xa9dcc0, 0xb8946a, 0x82654b, 0x483629, 0x9c8f80, 0xb23a26, 0x2f8f88, 0x4e7f3c, 0xe8d9b4, 0x2f5fa0))


def ground(x, z):
    x, z = np.asarray(x, float), np.asarray(z, float); fx, fz = (x - G['x0']) / G['step'], (z - G['z0']) / G['step']; i, j = np.clip(np.floor(fx).astype(int), 0, G['nx'] - 2), np.clip(np.floor(fz).astype(int), 0, G['nz'] - 2); u, v = fx - i, fz - j
    a, b, c, d = GH[j, i], GH[j, i + 1], GH[j + 1, i], GH[j + 1, i + 1]; return np.where(u + v < 1, a + (b - a) * u + (c - a) * v, d + (c - d) * (1 - u) + (b - d) * (1 - v))


def find(t, **want): return [a for a in ART if a['t'] == t and all(a.get(k) == v for k, v in want.items())]


PIECES = {}
def piece(fn): PIECES[fn.__name__] = fn; return fn


# ---- Colour of old stone: pale at the top, green and dark where it is damp. ----
def aged(foot=None, damp=.9, tone=(1, 1, 1)):
    def f(q):
        q = np.asarray(q); n = fbm(q * .33 + 7, 3); fine = noise(q * 1.9); lift = q[:, 1] - (ground(q[:, 0], q[:, 2]) if foot is None else foot); wet = np.clip(1 - (lift + n * .35) / damp, 0, 1) ** 1.3
        c = np.ones((len(q), 4)) * [*tone, 0]; c[:, :3] *= (1 + .13 * n + .05 * fine)[:, None]; moss = np.array([.5, .62, .36]); c[:, :3] *= 1 - wet[:, None] * (1 - moss) * .8
        sea = np.clip(1 - (q[:, 1] - .1) / .7, 0, 1) if foot is None else 0; c[:, :3] *= (1 - np.asarray(sea) * .45)[..., None] if np.ndim(sea) else 1
        return c
    return f


def flags(P, x0, z0, x1, z1, y, mat='flag', step=.9, lift=.012, col=None, hole=None):
    """A worn floor laid over a deck. `hole` is a rectangle left out."""
    nx, nz = max(1, math.ceil((x1 - x0) / step)), max(1, math.ceil((z1 - z0) / step)); xs, zs = np.linspace(x0, x1, nx + 1), np.linspace(z1, z0, nz + 1); g = np.array([[(x, y, z) for x in xs] for z in zs]); g[..., 1] += lift + .012 * fbm(g * .8, 2); c = np.ones((nz + 1, nx + 1, 4)) * [1.05, 1.0, .92, 0]; c[..., :3] *= (1 + .16 * fbm(g * .5 + 2, 3))[..., None]
    sheet(P, mat, g, boxuv(g, np.broadcast_to(vec(0, 1, 0), g.shape), TILE[mat]), c if col is None else c * col)


def merlons(P, a, rnd, inner=.06):
    """A parapet of cut stones with caps, low in the gaps."""
    along, y = a['along'], a['y']; place = straight(along); spans, at = [], a['a0']
    for g0, g1 in a['gaps']:
        if g0 > at: spans.append((at, g0, a['high']))
        if a['low'] > 0: spans.append((g0, g1, a['low']))
        at = g1
    if a['a1'] > at: spans.append((at, a['a1'], a['high']))
    p0, p1 = a['p0'], a['p1']
    for s0, s1, h in spans:
        cap = .13; rows = max(1, round((h - cap) / .36)); high = (h - cap) / rows
        for r in range(rows):
            e = s0
            while e < s1 - .01:
                l = min(rnd.near(.62, .2), s1 - e); l = s1 - e if s1 - e - l < .28 else l; q0, q1 = place(e + .004, y + r * high + .003, p0 + rnd.near(0, .012)), place(e + l - .004, y + (r + 1) * high - .003, p1 + rnd.near(0, .012)); block(P, 'ashlar', q0, q1, shade(WARM, rnd.near(.95, .13)), .02, None, .008, rnd, uvshift=rnd.random(2)); e += l
        e = s0 - .03
        while e < s1 + .02:
            l = min(rnd.near(.85, .2), s1 + .03 - e); l = s1 + .03 - e if s1 + .03 - e - l < .3 else l; block(P, 'sandstone', place(e, y + h - cap, p0 - .05), place(e + l - .005, y + h, p1 + .05), shade(PALE, rnd.near(1, .1)), .028, None, .006, rnd, uvshift=rnd.random(2)); e += l


def masonry(P, w, rnd, lean=None, foot=None, **more):
    place = straight(w['along'])
    if lean: base = place; place = lambda a, y, p: base(a, y, p + lean(y, p))
    wall(P, w['mat'], place, w['a0'], w['a1'], w['y0'], w['y1'], w['p0'], w['p1'], w['holes'], col=aged(foot), **more); return place


@piece
def seawall(P, rnd):
    for w in find('wall', style='sea'):
        lean = lambda y, p, w=w: -.22 * max(0, (1.9 - y) / 3) if p <= w['p0'] + .01 else 0
        place = masonry(P, w, rnd, lean, top=True, step=.7, rough=.035)
        for h in w['holes']: dress(P, place, h, w['p0'], w['p1'], rnd, col=PALE)
        spans = [(w['a0'], w['a1'])]
        for s0, s1 in spans:
            course(P, place, s0, s1, w['y1'] - .5, w['p0'], -.1, .2, .1, rnd, col=PALE); course(P, place, s0 if s0 > -18 else -16.1, min(s1, 16.1), w['y1'] - .28, w['p1'], .08, .2, .1, rnd, col=PALE)
        x0, x1 = max(w['a0'], -18.1), min(w['a1'], 18.1); flags(P, x0, -9.2, x1, -8.2, w['y1'])
        # Iron rings to tie boats to, and drains that have stained the wall.
        for x in np.arange(w['a0'] + 2.2, w['a1'] - 1, 4.1):
            if any(h['a0'] - .6 < x < h['a1'] + .6 for h in w['holes']): continue
            tube(P, 'painted', [(x + .16 * math.cos(t), 2.15 + .16 * math.sin(t), -9.7) for t in np.linspace(0, 2 * math.pi, 13)], .022, hexa(0x4a2f22), 6, False); block(P, 'painted', (x - .05, 2.27, -9.76), (x + .05, 2.37, -9.55), hexa(0x4a2f22), .01)
            block(P, 'sandstone', (x + 1.6, 5.2, -9.86), (x + 1.86, 5.36, -9.5), shade(PALE, .8), .03, uvshift=rnd.random(2))
    for a in find('parapet', along='x'):
        if a['p0'] == -9.6: merlons(P, a, rnd)
    # The breach: broken courses on both sides, and what fell.
    for side, x, limit in ((1, -8.2, 4.5), (-1, -4.2, 3.7)):
        y = .3
        while y < 6.2:
            h = rnd.near(.36, .05); reach = (.75 if y < limit - .2 else max(0, .75 * (1 - (y - limit) / 1.4))) * rnd.near(1, .25)
            for z in (-9.45, -9.0, -8.62):
                if reach > .1: block(P, 'sandstone', (x - side * .1, y, z - .02), (x + side * reach * rnd.near(1, .3), y + h - .01, z + rnd.near(.44, .03)), shade(STONE, rnd.near(.95, .15)), .035, None, .03, rnd, uvshift=rnd.random(2))
            y += h
    for _ in range(46):
        x, z = rnd.near(-6.2, 2.6), rnd.near(-9.6, 3.4); out = abs(x + 6.2)
        s = rnd.near(.24, .13) * (.45 if out < 1.3 else 1); y = float(ground(x, z)); block(P, 'sandstone', (-s, -s * .6, -s * .8), (s, s * .6, s * .8), shade(STONE, rnd.near(.9, .2)), .05, turn((x, y + s * .15, z), rnd.random() * 6, rnd.near(0, .5), rnd.near(0, .5)), .04, rnd, uvshift=rnd.random(2))


def sidewall(P, rnd, s):
    sx = lambda a: a if s > 0 else -a
    w = next(w for w in find('wall', style='walk') if (w['p0'] > 0) == (s > 0)); g = next(w for w in find('wall', style='gate') if (w['p0'] > 0) == (s > 0))
    place = masonry(P, w, rnd, top=False, step=.7); masonry(P, g, rnd, top=False, step=.7, faces=(s < 0, s > 0))
    gate, back = w['holes'] if w['holes'][0]['y1'] > 5.3 else w['holes'][::-1]; outer, inner = (g['p1'], w['p0']) if s > 0 else (g['p0'], w['p1'])
    dress(P, place, gate, min(outer, inner), max(outer, inner), rnd, col=PALE, wide=.46, out=.07); dress(P, place, back, w['p0'], w['p1'], rnd, col=PALE)
    # A carved shield over each gate, facing out.
    mid = (gate['a0'] + gate['a1']) / 2; x = outer + s * .06
    for z in (g['a0'], g['a1']): quoins(P, outer, z, s, 1 if z == g['a1'] else -1, 1.6, 6.05, rnd, col=PALE)
    y = w['y1']; course(P, place, w['a0'] if s else 0, g['a0'], y - .5, w['p1'] if s > 0 else w['p0'], s * .1, .2, .1, rnd, col=PALE); course(P, place, g['a1'], w['a1'], y - .5, w['p1'] if s > 0 else w['p0'], s * .1, .2, .1, rnd, col=PALE)
    course(P, place, g['a0'], g['a1'], y - .5, outer, s * .12, .22, .12, rnd, col=PALE)
    for z, o in ((g['a0'], -1), (g['a1'], 1)): course(P, straight('x'), *sorted((w['p1'] if s > 0 else w['p0'], outer)), y - .5, z, o * .1, .2, .1, rnd, col=PALE)
    course(P, place, -8.2, 5.2 if s > 0 else 7, y - .3, inner, -s * .08, .24, .12, rnd, col=PALE)
    x0, x1 = sorted((sx(16.1), sx(18.1))); flags(P, x0, -9.2, x1, 14.2, y); x0, x1 = sorted((sx(18.1), sx(20))); flags(P, x0, g['a0'] + .4, x1, g['a1'] - .4, y)
    # The corner toward the sea, up to the wall's own height.
    block(P, 'fort', (min(sx(16.1), sx(18.5)), 6.0, -9.6), (max(sx(16.1), sx(18.5)), y, -8.2), STONE, .03, skip=((1, -1),))
    for a in find('parapet'):
        c = (a['p0'] + a['p1']) / 2 if a['along'] == 'z' else (a['a0'] + a['a1']) / 2
        if c * s > 18 and a['y'] > 6.4: merlons(P, a, rnd)
    bastion(P, next(a for a in find('bastion') if a['side'] == s), rnd)


def bastion(P, a, rnd):
    x0, x1, z0, z1, top, s = (a[k] for k in ('x0', 'x1', 'z0', 'z1', 'top', 'side')); lean = lambda y, p: -.22 * max(0, (1.9 - y) / 3); out = x0 if s < 0 else x1
    for along, p, a0, a1, side in (('x', z0, x0, x1, 0), ('z', x0, z0, z1, 0), ('z', x1, z0, z1, 1)):
        w = dict(mat='fort', along=along, p0=p - (.5 if side else 0), p1=p + (0 if side else .5), a0=a0, a1=a1, y0=-1.2, y1=top, holes=[]); place = masonry(P, w, rnd, top=False, step=.7, faces=(not side, bool(side)), ends=(False, False)); course(P, place, a0, a1, top - .5, p, .1 if side else -.1, .2, .1, rnd, col=PALE)
    if abs(out) > 18.6:  # Where it stands out past the wall behind it.
        w = dict(mat='fort', along='x', p0=z1 - .5, p1=z1, a0=x0, a1=-18.4, y0=-1.2, y1=top, holes=[]); place = masonry(P, w, rnd, top=False, step=.7, faces=(False, True), ends=(False, False)); course(P, place, x0, -18.5, top - .5, z1, .1, .2, .1, rnd, col=PALE); quoins(P, x0, z1, -1, 1, -.4, top - .6, rnd, col=PALE)
    for x, e in ((x0, -1), (x1, 1)):
        if x != out: quoins(P, x, z0, e, -1, -.4, top - .6, rnd, col=PALE)
    flags(P, x0, z0 + .4, x1, z1 + .4, top)
    for q in find('parapet', y=top):
        if q['p0'] != -9.6 and (z0 - .1 < q['p0'] < z0 + .1 if q['along'] == 'x' else x0 - .5 < q['p0'] < x1 + .5): merlons(P, q, rnd)
    turret(P, out, z0, rnd)


def turret(P, x, z, rnd):
    """A sentry box on the corner of a wall: a small round tower with a stone cap."""
    lathe(P, 'sandstone', x, z, [(.12, 3.6), (.12, 3.6), (.55, 4.4), (.85, 5.2), (1.05, 5.75), (1.05, 5.75), (1.14, 5.78), (1.14, 5.95), (1.0, 6.0)], shade(PALE, .92), 20)
    n = 10
    for i in range(n):
        a0, a1 = i / n * 2 * math.pi, (i + 1) / n * 2 * math.pi; slit = i % 3 == 1
        for y0, y1 in (((6.0, 7.0), (7.65, 8.2)) if slit else ((6.0, 8.2),)): lathe(P, 'whitewash', x, z, [(1.0, y0), (1.0, y1), (1.0, y1), (.8, y1), (.8, y1), (.8, y0)], shade(CREAM, rnd.near(1.05, .05)), 3, a0, a1, uvr=1.0)
    lathe(P, 'sandstone', x, z, [(1.0, 8.12), (1.18, 8.16), (1.18, 8.3), (1.18, 8.3), (1.05, 8.36)], PALE, 20); lathe(P, 'rooftile', x, z, [(1.12, 8.32), (1.0, 8.75), (.74, 9.12), (.4, 9.38), (.1, 9.48)], (1.1, 1, 1, 0), 20, uvr=1.4); lathe(P, 'sandstone', x, z, [(.1, 9.44), (.16, 9.55), (.08, 9.68), (.13, 9.8), (0.01, 9.95)], PALE, 10)


@piece
def westwall(P, rnd): sidewall(P, rnd, -1)
@piece
def eastwall(P, rnd): sidewall(P, rnd, 1)


@piece
def arcade(P, rnd):
    """The front of the battery: four arches, a cornice, the parapet for the guns."""
    w = dict(find('wall', style='arcade')[0], y1=6.6); place = masonry(P, w, rnd, top=False, ends=(False, False), step=.7)
    for h in w['holes']: dress(P, place, h, w['p0'], w['p1'], rnd, col=PALE, wide=.42, out=.08, both=(True, False))
    course(P, place, -14.3, 7.6, 5.9, w['p0'], -.14, .26, .14, rnd, col=PALE); course(P, place, -14.3, 7.6, 6.16, w['p0'], -.07, .16, .1, rnd, 'ashlar', WARM)
    for a in find('parapet', along='x'):
        if a['p0'] == 7: merlons(P, a, rnd)
    # Iron lantern hooks and a scar of plaster between the arches.
    for x in (-8.7, -3.7, 1.3):
        tube(P, 'painted', [(x, 4.9, 7), (x, 4.95, 6.7), (x, 4.86, 6.5), (x, 4.75, 6.45)], .02, hexa(0x2a2320), 6)


@piece
def gallery(P, rnd):
    """Inside: the back wall, the vault with its ribs, the broken roof and what came down."""
    w = find('wall', style='inner')[0]; masonry(P, w, rnd, foot=2.4, top=False, ends=(False, False), faces=(True, False), step=.7)
    z0, z1, spring, crown = 8.2, 12.8, 4.95, 5.86; mid, half = (z0 + z1) / 2, (z1 - z0) / 2
    arc = lambda t: (mid + half * t, spring + (crown - spring) * math.sqrt(max(0, 1 - t * t)))
    lime = lambda q: aged(-9, .1, (1.0, .93, .82))(q)
    for x0, x1 in ((-16.1, 8.6), (12.2, 16.1)):
        ts = np.linspace(1, -1, 15); xs = np.linspace(x0, x1, max(2, round((x1 - x0) / .8) + 1)); g = np.array([[(x, arc(t)[1], arc(t)[0]) for x in xs] for t in ts]); g[..., 1] += .02 * fbm(g * .9, 2); c = lime(g.reshape(-1, 3)).reshape(len(ts), len(xs), 4); n = len(P.parts.get('whitewash', dict(idx=[]))['idx']); sheet(P, 'whitewash', g, col=c)
        nor = P.parts['whitewash']['nor'][-1]
        if nor[:, 1].mean() > 0: P.parts['whitewash']['nor'][-1] = -nor; P.parts['whitewash']['idx'][-1] = P.parts['whitewash']['idx'][-1][:, ::-1]
        for z in (z0, z1): pass
    for x in (-13.7, -8.7, -3.7, 1.3, 6.3, 12.4):
        n = 15; ts = np.linspace(-.985, .985, n + 1)
        for i in range(n):
            (za, ya), (zb, yb) = arc(ts[i]), arc(ts[i + 1]); m = frame(((x), (ya + yb) / 2, (za + zb) / 2), (0, yb - ya, zb - za), (0, 1, 0)); L = math.hypot(zb - za, yb - ya) / 2; block(P, 'sandstone', (-L + .003, -.17, -.24), (L - .003, .08, .24), shade(PALE, rnd.near(.95, .12)), .018, m, .004, rnd, uvshift=rnd.random(2))
        for z, s in ((z1, -1), (z0, 1)): block(P, 'sandstone', (x - .3, 4.5, z), (x + .3, 4.95, z + s * .3), shade(PALE, .95), .05, uvshift=rnd.random(2)); block(P, 'sandstone', (x - .22, 4.15, z), (x + .22, 4.5, z + s * .16), shade(PALE, .9), .05, uvshift=rnd.random(2))
    # The hole: jagged stones around it, a heap below.
    hole = (8.6, 8.2, 12.2, 12.8)
    for k in range(70):
        side = rnd.integers(4); t = rnd.random(); x = hole[0] + (hole[2] - hole[0]) * t if side < 2 else (hole[0] if side == 2 else hole[2]); z = hole[1] + (hole[3] - hole[1]) * t if side > 1 else (hole[1] if side == 0 else hole[3]); s = rnd.near(.2, .08); y = rnd.near(6.22, .26)
        block(P, 'sandstone', (-s * 1.3, -s * .7, -s), (s * 1.3, s * .7, s), shade(STONE, rnd.near(.95, .15)), .035, turn((x, y, z), rnd.near(0, .2) + (0 if side < 2 else 1.57), rnd.near(0, .12), rnd.near(0, .12)), .03, rnd, uvshift=rnd.random(2))
    for k in range(80):
        r, a = rnd.random() ** .6 * 1.9, rnd.random() * 6.283; x, z = 10.4 + r * math.cos(a) * 1.05, 9.7 + r * math.sin(a); y = 2.4 + max(0, .95 - r * .5) * rnd.near(.85, .15); s = rnd.near(.23, .1); block(P, 'sandstone', (-s * 1.2, -s * .7, -s), (s * 1.2, s * .7, s), shade(STONE, rnd.near(.93, .18)), .04, turn((x, y, z), rnd.random() * 6, rnd.near(0, .5), rnd.near(0, .5)), .04, rnd, uvshift=rnd.random(2))
    a = find('spur')[0]; q = dict(mat='fort', along='z', a0=a['z0'], a1=a['z1'], y0=2, y1=5.7, p0=a['x0'], p1=a['x1'], holes=[]); masonry(P, q, rnd, foot=2.4, top=False)
    quoins(P, a['x0'], a['z1'], -1, 1, 2.4, 5.4, rnd, col=PALE); quoins(P, a['x1'], a['z1'], 1, 1, 2.4, 5.4, rnd, col=PALE)


@piece
def battery(P, rnd):
    """The gun deck: worn flags with a kerb, open over the fallen vault."""
    for x0, z0, x1, z1 in ((-16.1, 7.8, 8.6, 14.3), (12.2, 7.4, 16.1, 14.3), (8.6, 7.4, 12.2, 8.2), (8.6, 12.8, 12.2, 14.3), (-16.1, 7, -14.3, 7.8), (14.4, 5.3, 16.1, 7.4)): flags(P, x0, z0, x1, z1, 6.6)
    # Stone runners the gun carriages roll on.
    for x in (-11, -5.5, 0, 5.5):
        for s in (-.42, .42): block(P, 'sandstone', (x + s - .13, 6.55, 7.8), (x + s + .13, 6.64, 10.9), shade(PALE, rnd.near(.9, .06)), .02, uvshift=rnd.random(2))
    w = dict(mat='fort', along='z', a0=5.3, a1=7, y0=2, y1=6.6, p0=14.6, p1=16.1, holes=[]); masonry(P, w, rnd, top=False, faces=(False, True), ends=(True, False)); quoins(P, 16.1, 5.3, 1, -1, 2.3, 6.3, rnd, col=PALE)


def flight(P, a, rnd):
    """Stone steps with worn edges, a kerb on the open side, and masonry below."""
    k = a['kind']; x0, x1, z0, z1, y0, y1 = (a[c] for c in ('x0', 'x1', 'z0', 'z1', 'y0', 'y1')); n = round((y1 - y0) / .19); along = k < 3; lo, hi = (x0, x1) if along else (z0, z1); w0, w1 = (z0, z1) if along else (x0, x1); up = k in (1, 3)
    at = lambda t: lo + (hi - lo) * t if up else hi - (hi - lo) * t
    pt = (lambda l, y, w: vec(l, y, w)) if along else (lambda l, y, w: vec(w, y, l))
    for i in range(n):
        b0, b1 = at(i / n), at((i + 1) / n + .05); y = y0 + (y1 - y0) * (i + .72) / n; e = w0 + .3
        while e < w1 - .31:
            l = min(rnd.near(.85, .3), w1 - .3 - e); l = w1 - .3 - e if w1 - .3 - e - l < .35 else l; block(P, 'sandstone', pt(b0, y - .3, e + .003), pt(b1, y + rnd.near(0, .008), e + l - .003), shade(PALE, rnd.near(.93, .12)), .025, None, .006, rnd, uvshift=rnd.random(2)); e += l
    # Kerbs that climb along, stone by stone.
    m = max(3, round((hi - lo) / .8)); slope = math.atan2(y1 - y0, hi - lo) * (1 if up else -1)
    for w in ((w0, w0 + .3), (w1 - .3, w1)):
        for i in range(m):
            l0, l1 = at(i / m), at((i + 1) / m); ya, yb = y0 + (y1 - y0) * i / m, y0 + (y1 - y0) * (i + 1) / m; f = frame(pt((l0 + l1) / 2, (ya + yb) / 2 + .02, (w[0] + w[1]) / 2), pt(l1, yb, 0) - pt(l0, ya, 0)); L = math.hypot(l1 - l0, yb - ya) / 2; block(P, 'ashlar', (-L + .004, -.2, -.16), (L - .004, .17, .16), shade(WARM, rnd.near(.95, .12)), .03, f, .008, rnd, uvshift=rnd.random(2))
    # The sides.
    for w, s in ((w0, -1), (w1, 1)):
        ls = np.linspace(0, 1, m + 1); g = []
        for r in np.linspace(0, 1, 6): g.append([pt(at(t), (y0 - .7) + (y0 + (y1 - y0) * t - (y0 - .7)) * r, w + s * .002) for t in ls])
        g = np.array(g); outward = pt(0, 0, s); nrm = np.cross(g[0, 1] - g[0, 0], g[1, 0] - g[0, 0]); flip = np.dot(nrm, outward) < 0; q = g.reshape(-1, 3); sheet(P, 'fort', g, boxuv(g, np.broadcast_to(outward, g.shape), TILE['fort']), aged()(q).reshape(*g.shape[:2], 4), flip)
    end = [pt(at(1), y, w) for y in (y0 - .7, y1) for w in (w0, w1)]; g = np.array(end).reshape(2, 2, 3); d = pt(at(1) - at(0), 0, 0); flip = np.dot(np.cross(g[0, 1] - g[0, 0], g[1, 0] - g[0, 0]), d) < 0; sheet(P, 'fort', g, boxuv(g, np.broadcast_to(unit(d), g.shape), TILE['fort']), STONE, flip)


@piece
def stairs_west(P, rnd): flight(P, find('steps', style='west')[0], rnd)
@piece
def stairs_east(P, rnd): flight(P, find('steps', style='east')[0], rnd)
@piece
def stairs_hill(P, rnd): flight(P, find('steps', style='hill')[0], rnd)


@piece
def tower(P, rnd):
    """The foot of the lighthouse: a round room with three doors and a terrace on top."""
    a = find('tower')[0]; cx, cz = a['x'], a['z']; R, r = 4.55, 3.4
    def place(s, y, p): t = s / 4; d = R - (R - r) * p + (max(0, 7.4 - y) * .12 if p < .5 else 0); return vec(cx + d * math.cos(t), y, cz + d * math.sin(t))
    place.bent = True; L = 4 * math.pi; doors = [dict(a0=c * 4 - 1.02, a1=c * 4 + 1.02, y0=6.5, y1=9.25, arch=.95) for c in (0, math.pi, math.pi * 1.5)]
    # Unrolled from the south, so no door is cut in two.
    start = math.pi * .5 * 4; holes = [dict(h, a0=h['a0'] + (L * 2 if h['a0'] < start else 0), a1=h['a1'] + (L * 2 if h['a0'] < start else 0)) for h in doors]
    big = Piece(''); wall(big, 'fort', place, start, start + L * 2, 5.4, 10.0, 0, 1, holes, step=.62, col=aged(6.6, .7), top=False, ends=(False, False), rough=.02)
    for mat, p in big.parts.items():
        pos, nor, idx = np.concatenate(p['pos']), np.concatenate(p['nor']), np.concatenate(p['idx']); f = np.cross(pos[idx[:, 1]] - pos[idx[:, 0]], pos[idx[:, 2]] - pos[idx[:, 0]]); mid = pos[idx].mean(1); rad = np.hypot(mid[:, 0] - cx, mid[:, 2] - cz); out = np.c_[mid[:, 0] - cx, np.zeros(len(mid)), mid[:, 2] - cz]; face = np.abs((unit(f) * unit(out)).sum(1)) > .6; want = np.where(rad > (R + r) / 2, 1, -1); wrong = face & ((f * out).sum(1) * want < 0); idx[wrong] = idx[wrong][:, ::-1]
        acc = np.zeros_like(pos); key = {}; ids = np.array([key.setdefault(tuple(np.round(q, 3)), len(key)) for q in pos]); f = np.cross(pos[idx[:, 1]] - pos[idx[:, 0]], pos[idx[:, 2]] - pos[idx[:, 0]]); acc = np.zeros((len(key), 3))
        for c in range(3): np.add.at(acc, ids[idx[face][:, c]], f[face])
        smooth = np.zeros(len(pos), bool); smooth[idx[face]] = True; nor[smooth] = unit(acc[ids[smooth]]); P.add(mat, pos, nor, np.concatenate(p['uv']), np.concatenate(p['col']), idx)
    for h in holes: dress(P, place, h, 0, 1, rnd, col=PALE, out=.02, wide=.34)
    ring = lambda y, rad, high, deep, mat, col, n: [block(P, mat, (-math.pi * rad / n + .004, 0, -deep), (math.pi * rad / n - .004, high, 0), shade(col, rnd.near(.97, .1)), .022, frame((cx + rad * math.cos(t), y, cz + rad * math.sin(t)), (math.sin(t), 0, -math.cos(t))), .005, rnd, uvshift=rnd.random(2)) for t in (np.arange(n) + .5) / n * 2 * math.pi]
    ring(9.72, 4.74, .3, .34, 'sandstone', PALE, 34); ring(10.02, 4.62, .56, .3, 'ashlar', WARM, 30)
    lathe(P, 'whitewash', cx, cz, [(0, 9.98), (3.45, 9.98)], CREAM, 30)
    # The terrace, and its broken ring of merlons.
    lathe(P, 'flag', cx, cz, [(4.5, 10.61), (1.9, 10.61)], (1.05, 1, .92, 0), 30, uvr=3)
    for i in range(12):
        if i == 9: continue
        t = i * math.pi / 6; high = 1.05 if i % 2 else .4; n = 3
        for k in range(n):
            u = t + (k - 1) * math.pi / 18; rows = 3 if i % 2 else 1
            for j in range(rows): block(P, 'ashlar', (-.375, high / rows * j, -.2), (.375, high / rows * (j + 1) - .005, .2), shade(WARM, rnd.near(.95, .14)), .025, frame((cx + 4.3 * math.cos(u), 10.6, cz + 4.3 * math.sin(u)), (math.sin(u), 0, -math.cos(u))), .008, rnd, uvshift=rnd.random(2))
    # The rope's arm, at the open side.
    beam(P, (cx, 10.4, cz - 3.4), (cx, 13.7, cz - 3.4), .24, .24, rnd, OAK); beam(P, (cx, 13.55, cz - 2.6), (cx, 13.55, cz - 4.2), .2, .22, rnd, OAK); beam(P, (cx, 12.5, cz - 3.4), (cx, 13.45, cz - 2.75), .12, .12, rnd, OAK)
    lighthouse(P, cx, cz, rnd)


def lighthouse(P, x, z, rnd):
    white, red = shade(CREAM, 1.12), hexa(0xc42a1a); r = lambda y: 1.95 - (y - 10.6) * .052
    bands = [(10.6, 11.3, 'sandstone', PALE), (11.3, 13.6, 'whitewash', white), (13.6, 15.4, 'whitewash', red), (15.4, 17.2, 'whitewash', white), (17.2, 19, 'whitewash', red), (19, 20.2, 'whitewash', white)]
    for y0, y1, mat, col in bands: e = .1 if mat == 'sandstone' else 0; lathe(P, mat, x, z, [(r(y0) + e, y0), (r(y1) + e, y1)] + ([(r(y1), y1)] if e else []), col, 32, uvr=1.9)
    lathe(P, 'sandstone', x, z, [(r(20.2), 20.1), (1.75, 20.45), (2.35, 20.7), (2.35, 20.7), (2.35, 20.9), (2.35, 20.9), (1.2, 20.92)], PALE, 32)
    for i in range(16):
        t = i / 16 * 2 * math.pi; tube(P, 'painted', [(x + 2.22 * math.cos(t), 20.9, z + 2.22 * math.sin(t)), (x + 2.22 * math.cos(t), 21.9, z + 2.22 * math.sin(t))], .028, hexa(0x9b2a1c), 6)
    for y in (21.4, 21.9): tube(P, 'painted', [(x + 2.22 * math.cos(t), y, z + 2.22 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 33)], .032, hexa(0x9b2a1c), 6, False)
    lathe(P, 'painted', x, z, [(1.3, 20.9), (1.3, 21.5), (1.3, 21.5), (1.22, 21.52)], hexa(0xe9e2d0), 16)
    for i in range(8): t = i / 8 * 2 * math.pi; tube(P, 'painted', [(x + 1.24 * math.cos(t), 21.5, z + 1.24 * math.sin(t)), (x + 1.24 * math.cos(t), 23.3, z + 1.24 * math.sin(t))], .045, hexa(0x8c2418), 6)
    for y in (22.1, 22.7): tube(P, 'painted', [(x + 1.24 * math.cos(t), y, z + 1.24 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 25)], .02, hexa(0x8c2418), 5, False)
    lathe(P, 'painted', x, z, [(1.5, 23.25), (1.5, 23.4), (1.5, 23.4), (1.3, 23.7), (.95, 24.1), (.5, 24.4), (.16, 24.5), (.16, 24.5), (.16, 24.8), (.24, 24.95), (.02, 25.15)], hexa(0xb02a1a), 24); tube(P, 'painted', [(x, 25, z), (x, 26.6, z)], .03, hexa(0x33302c), 6)
    lathe(P, 'glow', x, z, [(0.02, 21.6), (.42, 21.7), (.5, 22.3), (.42, 22.9), (.02, 23)], (1, 1, 1, 0), 16)
    # Windows and a door with cut stone around them.
    for t, y, w, h in ((-1.35, 11.35, .85, 1.95), (-1.9, 14.1, .4, .8), (-.9, 16.6, .4, .8), (-2.4, 18, .38, .7), (2.0, 13.2, .4, .8), (.6, 17.6, .4, .7)):
        rad = r(y + h / 2) + .02; m = frame((x + rad * math.cos(t), y, z + rad * math.sin(t)), (math.sin(t), 0, -math.cos(t))); m[:, 2] = -unit(vec(math.cos(t), 0, math.sin(t))); m[:, 0] = np.cross(vec(0, 1, 0), m[:, 2])
        for a, b in (((-w / 2 - .16, -.14, -.07), (w / 2 + .16, 0, .2)), ((-w / 2 - .16, h, -.07), (w / 2 + .16, h + .18, .2)), ((-w / 2 - .16, 0, -.05), (-w / 2, h, .2)), ((w / 2, 0, -.05), (w / 2 + .16, h, .2))): block(P, 'sandstone', a, b, PALE, .02, m, uvshift=rnd.random(2))
        block(P, 'timber', (-w / 2, 0, .0), (w / 2, h, .1), hexa(0x3f6f7a if h < 1 else 0x4c7a70), .01, m)


@piece
def chapel(P, rnd):
    """The ruined chapel in the yard: four broken walls, a bell in the gable, half an upper floor."""
    tops = {'w': lambda a: .25 * max(0, float(noise(vec(a * 1.3, 2, 5)))) if a > -1.9 else 0, 'e': lambda a: max(0, .5 * math.sin(a * 2.1) + .35 * float(noise(vec(a * 2, 8, 1)))) * .55, 'n': lambda a: .2 + .2 * float(noise(vec(a * 1.7, 0, 3))), 's': lambda a: .3 * abs(float(noise(vec(a * 1.5, 4, 9))))}
    for w in find('wall', style='chapel'):
        side = ('w' if w['p0'] < 0 else 'e') if w['along'] == 'z' else ('n' if w['p0'] < -3 else 's'); place = masonry(P, w, rnd, ragged=tops[side], step=.45, rough=.03)
        for h in w['holes']: dress(P, place, h, w['p0'], w['p1'], rnd, col=PALE, out=.06)
        # Loose stones along the broken top.
        a = w['a0'] + .3
        while a < w['a1'] - .3:
            t = w['y1'] - tops[side](a); s = rnd.near(.2, .07); q = place(a, t + s * .1, (w['p0'] + w['p1']) / 2 + rnd.near(0, .14)); block(P, 'sandstone', (-s * 1.2, -s * .6, -s), (s * 1.2, s * .55, s), shade(STONE, rnd.near(1, .15)), .035, turn(q, rnd.random() * 6, rnd.near(0, .15), rnd.near(0, .15)), .03, rnd, uvshift=rnd.random(2)); a += rnd.near(.62, .25)
    for x, sx in ((-3.6, -1), (3.6, 1)):
        for z, sz in ((-6, -1), (.6, 1)): quoins(P, x, z, sx, sz, 2.2, 5.2, rnd, col=PALE)
    # The bell wall over the west front, white once: two arches, a bell in one of them.
    g = find('wall', style='gable')[0]; place = straight('z'); mid = (g['a0'] + g['a1']) / 2; half = (g['a1'] - g['a0']) / 2; peak = lambda a: .42 * min(1, abs(a - mid) / half) ** 1.6
    wall(P, 'whitewash', place, g['a0'], g['a1'], g['y0'] - .05, g['y1'], g['p0'] + .02, g['p1'] - .02, g['holes'], col=aged(5.6, .8, (1.08, 1.0, .88)), step=.4, rough=.015, ragged=peak)
    for h in g['holes']: dress(P, place, h, g['p0'], g['p1'], rnd, col=PALE, out=.04, wide=.15, jambs=False)
    for p, o in ((g['p0'], -.09), (g['p1'], .09)): course(P, place, g['a0'] - .15, g['a1'] + .15, 6.42, p, o, .16, .1, rnd, col=PALE); course(P, place, g['a0'] + .3, g['a1'] - .3, 8.34, p, o * .8, .13, .1, rnd, col=PALE)
    lathe(P, 'sandstone', -3.25, mid, [(.24, 8.55), (.24, 8.7), (.11, 8.8), (.17, 9), (.02, 9.18)], PALE, 10)
    for a in (g['a0'] + .3, g['a1'] - .3): lathe(P, 'sandstone', -3.25, a, [(.16, 8.2), (.16, 8.34), (.07, 8.4), (.13, 8.54), (.01, 8.68)], PALE, 9)
    tube(P, 'painted', [(-3.25, 9.1, mid), (-3.25, 9.85, mid)], .025, hexa(0x2c2622), 6); tube(P, 'painted', [(-3.25, 9.7, mid - .4), (-3.25, 9.7, mid + .35)], .018, hexa(0x2c2622), 6); block(P, 'painted', (-3.26, 9.6, mid - .5), (-3.24, 9.86, mid - .22), hexa(0x2c2622), .004)
    b = (g['holes'][1]['a0'] + g['holes'][1]['a1']) / 2; lathe(P, 'painted', -3.25, b, [(.02, 7.86), (.1, 7.84), (.14, 7.7), (.16, 7.45), (.24, 7.22), (.29, 7.16), (.29, 7.16), (.25, 7.17), (.12, 7.6)], hexa(0xb58a3c), 18); beam(P, (-3.25, 7.9, b - .5), (-3.25, 7.9, b + .5), .1, .1, rnd, TAR)
    # What still stands of the east wall, with its window.
    e = find('wall', style='tall')[0]; place = masonry(P, dict(e, y0=e['y0'] - .4), rnd, ragged=lambda a: max(0, (a + 3.6) * .9) + .12 * float(noise(vec(a * 2, 5, 1))), step=.45, rough=.03); [dress(P, place, h, e['p0'], e['p1'], rnd, col=PALE, out=.05, wide=.2) for h in e['holes']]; quoins(P, 3.6, -6, 1, -1, 5.2, 7.6, rnd, col=PALE)
    # The upper floor on its beams.
    f = find('floor', style='loft')[0]
    for x in np.arange(f['x0'] + .2, f['x1'], .82): beam(P, (x, 5.32, f['z0'] - .1), (x, 5.32, f['z1'] + .25 + rnd.random() * .3), .16, .22, rnd, OAK)
    z = f['z0']
    while z < f['z1'] - .1: w = rnd.near(.27, .03); plank(P, (f['x0'], 5.68, z + w / 2), (f['x1'] + rnd.random() * .3, 5.68, z + w / 2), w - .015, .05, rnd, shade(GREY, rnd.near(1, .2)), ends=.05); z += w
    # Roof beams that still reach across, with a few tiles.
    for x, y in ((1.2, 5.6), (2.3, 5.55)): beam(P, (x, y, -5.7), (x + .1, y - .02, .3), .2, .24, rnd, shade(OAK, .8))


@piece
def planter(P, rnd):
    """A ring of cut stone around the old tree, worn where people sit, with earth and roots inside."""
    a = find('planter')[0]; x, z = a['x'], a['z']; n = 15
    for k, (y0, y1, r) in enumerate(((2.05, 2.42, 1.45), (2.42, 2.76, 1.42))):
        for i in range(n): t = (i + .5 * k) / n * 6.2832; l = r * math.tan(math.pi / n) * 2 - .012; block(P, 'sandstone', (-.17, y0, -l / 2), (.17, y1 - .006, l / 2), shade(STONE, rnd.near(.95, .14)), .025, turn((x + (r - .17) * math.cos(t), 0, z + (r - .17) * math.sin(t)), -t), .008, rnd, uvshift=rnd.random(2))
    for i in range(12): t = (i + .25) / 12 * 6.2832; l = 1.5 * math.tan(math.pi / 12) * 2 - .012; block(P, 'sandstone', (-.24, 2.76, -l / 2), (.24, 3.0, l / 2), shade(PALE, rnd.near(1, .1)), .04, turn((x + 1.26 * math.cos(t), 0, z + 1.26 * math.sin(t)), -t), .008, rnd, uvshift=rnd.random(2))
    g = np.array([[(x + r * math.cos(t), 2.9 + .16 * (1 - r / 1.1) + .04 * float(noise(vec(math.cos(t) * r * 3, 1, math.sin(t) * r * 3))), z + r * math.sin(t)) for t in np.linspace(0, 6.2832, 19)] for r in (1.12, .8, .45, .02)]); sheet(P, 'dirt', g, boxuv(g, np.broadcast_to(vec(0, 1, 0), g.shape), 3), flip=True)


@piece
def well(P, rnd):
    a = find('well')[0]; x, z = a['x'], a['z']; y0 = float(ground(x, z)) - .1
    for j in range(4):
        n = 11
        for i in range(n): t = (i + .5 * (j % 2)) / n * 2 * math.pi; block(P, 'ashlar', (-.33, 0, -.17), (.33, .235, .17), shade(WARM, rnd.near(.93, .16)), .03, frame((x + 1.02 * math.cos(t), y0 + j * .24, z + 1.02 * math.sin(t)), (math.sin(t), 0, -math.cos(t))), .01, rnd, uvshift=rnd.random(2))
    for i in range(10): t = i / 10 * 2 * math.pi; block(P, 'sandstone', (-.37, 0, -.21), (.37, .1, .2), shade(PALE, rnd.near(1, .1)), .03, frame((x + 1.02 * math.cos(t), y0 + .96, z + 1.02 * math.sin(t)), (math.sin(t), 0, -math.cos(t))), .006, rnd, uvshift=rnd.random(2))
    lathe(P, 'glass', x, z, [(0, y0 + .5), (.86, y0 + .5)], (1, 1, 1, 0), 16)
    for s in (-1, 1): beam(P, (x + s * 1.02, y0, z), (x + s * 1.02, y0 + 3, z), .17, .17, rnd, OAK, (0, 0, 1))
    tube(P, 'timber', [(x - 1.2, y0 + 2.2, z), (x + 1.2, y0 + 2.2, z)], .1, GOLD, 10); tube(P, 'canvas', [(x + d, y0 + 2.2, z) for d in np.linspace(-.35, .35, 6)], .13, hexa(0xb08a55), 10); rope(P, (x + .1, y0 + 2.1, z), (x + .12, y0 + 1.1, z), .02, 0)
    ridge = y0 + 3.55
    for s in (-1, 1):
        for i in range(7): t0 = -1.55 + i * 3.1 / 7; block(P, 'rooftile', (t0 + .005, -.03, 0), (t0 + 3.1 / 7 - .005, .03, 1.42), shade((1.1, 1, 1, 0), rnd.near(1, .15)), .01, np.c_[np.array([[1, 0, 0], [0, math.cos(.62), -math.sin(.62) * 1], [0, -math.sin(.62) * -1, math.cos(.62)]]).T @ np.diag([1, 1, 1]) if s > 0 else np.array([[1, 0, 0], [0, math.cos(.62), -math.sin(.62)], [0, -math.sin(.62), -math.cos(.62)]]), vec(x, ridge, z)], .004, rnd, uvshift=rnd.random(2))
        beam(P, (x + s * 1.02, y0 + 2.9, z - .9), (x + s * 1.02, y0 + 2.9, z + .9), .12, .12, rnd, OAK); [beam(P, (x + s * 1.02, y0 + 2.85, z + e * .9), (x + s * 1.02, ridge - .05, z), .1, .1, rnd, OAK) for e in (-1, 1)]
    beam(P, (x - 1.6, ridge, z), (x + 1.6, ridge, z), .12, .12, rnd, OAK)


# ---- Timber: boards, frames, roofs. ----
def faded(tone, rnd, lo=.12, hi=.55):
    """Old paint: sun and salt take the colour out, board by board."""
    k = lo + (hi - lo) * rnd.random(); c = np.array(tone, float); c[:3] = c[:3] * (1 - k) + np.array(GREY)[:3] * .92 * k; return c


def boards(P, w, rnd, tones, wide=.19, upright=True, mat=('peeling', 'timber'), chance=.35, thick=.035, inner=True, gap=.006):
    """A boarded wall on studs. Every board has its own tone; some are bare wood."""
    place = straight(w['along']); a0, a1, y0, y1, p0, p1 = (w[k] for k in ('a0', 'a1', 'y0', 'y1', 'p0', 'p1')); across = vec(0, 0, 1) if w['along'] == 'x' else vec(1, 0, 0)
    for p, s in ((p0, -1), (p1, 1)) if inner else ((p0, -1),):
        c, end = (a0, a1) if upright else (y0, y1)
        while c < end - .03:
            d = min(rnd.near(wide, wide * .18), end - c); d = end - c if end - c - d < .07 else d; m = c + d / 2; spans = [(y0, y1) if upright else (a0, a1)]
            for h in w['holes']:
                lo, hi, b0, b1 = (h['a0'], h['a1'], h['y0'], h['y1']) if upright else (h['y0'], h['y1'], h['a0'], h['a1'])
                if lo - d * .3 < m < hi + d * .3: spans = [q for u, v in spans for q in ((u, min(v, b0)), (max(u, b1), v)) if q[1] - q[0] > .04]
            bare = rnd.random() < chance; tone = shade(faded(tones[int(rnd.integers(len(tones)))], rnd) if not bare else GREY, rnd.near(1, .16))
            for u, v in spans:
                e = rnd.random() * .03; q0, q1 = ((m, u - e * (u == y0)), (m, v + e)) if upright else ((u, m), (v, m)); out = p + s * (thick / 2 + rnd.near(0, .006)); plank(P, place(*q0, out), place(*q1, out), d - gap, thick, rnd, tone, mat[1] if bare else mat[0], across, ch=.005, hide=-s if inner else 0)
            c += d
    # Studs in between keep out the light.
    mid = (p0 + p1) / 2
    for h in w['holes']:
        for a in (h['a0'], h['a1']): beam(P, place(a, max(y0, h['y0'] - .06), mid), place(a, h['y1'] + .08, mid), p1 - p0 + .16, .1, rnd, OAK, tuple(across if False else (vec(1, 0, 0) if w['along'] == 'x' else vec(0, 0, 1))))
        beam(P, place(h['a0'] - .08, h['y1'] + .05, mid), place(h['a1'] + .08, h['y1'] + .05, mid), p1 - p0 + .18, .1, rnd, OAK)
        if h['y0'] > y0 + .2: beam(P, place(h['a0'] - .12, h['y0'] - .03, mid), place(h['a1'] + .12, h['y0'] - .03, mid), p1 - p0 + .24, .07, rnd, OAK)


def rib(P, pts, w, h, rnd, col=OAK):
    """A bent timber made of short straight ones that overlap."""
    pts = [vec(*p) for p in pts]
    for a, b in zip(pts, pts[1:]): d = unit(b - a) * h * .28; beam(P, a - d, b + d, w, h, rnd, shade(col, rnd.near(1, .06)), (1, 0, 0) if abs(b[0] - a[0]) < .1 else (0, 1, 0))


def decking(P, x0, z0, x1, z1, y, along, rnd, tone=GOLD, wide=.235, spread=.22, over=.06, bare=.12, thick=.055, holes=()):
    """Boards across a walk that runs along x or z, no two alike."""
    c, end = (x0, x1) if along == 'x' else (z0, z1); e0, e1 = (z0, z1) if along == 'x' else (x0, x1)
    while c < end - .04:
        w = min(rnd.near(wide, .035), end - c); w = end - c if end - c - w < .1 else w; m = c + w / 2; t = shade(tone if rnd.random() > bare else GREY, rnd.near(.95, spread)); a, b = e0 - over * rnd.random(), e1 + over * rnd.random(); h = y - thick / 2 + rnd.near(0, .004); sk = rnd.near(0, .012); spans = [(a, b)]
        for hx0, hz0, hx1, hz1 in holes:
            lo, hi, b0, b1 = (hx0, hx1, hz0, hz1) if along == 'x' else (hz0, hz1, hx0, hx1)
            if lo < m < hi: spans = [q for u, v in spans for q in ((u, min(v, b0)), (max(u, b1), v)) if q[1] - q[0] > .05]
        for u, v in spans: plank(P, *(((m - sk, h, u), (m + sk, h, v)) if along == 'x' else ((u, h, m - sk), (v, h, m + sk))), w - .012, thick, rnd, t)
        c += w


def pile(P, x, z, y0, y1, r, rnd, col=OAK, bind=True):
    """A round post driven into the sea bed, weathered on top, with a rope around its neck."""
    lean = rnd.near(0, .02), rnd.near(0, .02); hs = [y0, y0 + (y1 - y0) * .4, y1 - .06, y1]; tube(P, 'timber', [(x + lean[0] * (h - y1), h, z + lean[1] * (h - y1)) for h in hs], [r * 1.12, r * 1.03, r, r * .8], [shade(col, .5 + .5 * min(1, max(0, (h + .1) / .7))) for h in np.repeat(hs, 9)] + [shade(GREY, .9)] * 16, 8)
    if bind:
        for k in range(3): tube(P, 'canvas', [(x + (r + .018) * math.cos(t), y1 - .28 + k * .045 + .004 * t, z + (r + .018) * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 11)], .024, hexa(0xb08a55), 5, False)


@piece
def pier(P, rnd):
    walks = find('pier'); inside = lambda x, z, skip: any(w is not skip and w['x0'] - .05 < x < w['x1'] + .05 and w['z0'] - .05 < z < w['z1'] + .05 for w in walks)
    for w in walks:
        x0, x1, z0, z1, y, al = (w[k] for k in ('x0', 'x1', 'z0', 'z1', 'y', 'along')); decking(P, x0, z0, x1, z1, y, al, rnd)
        lo, hi, e0, e1 = (x0, x1, z0, z1) if al == 'x' else (z0, z1, x0, x1); pt = (lambda l, h, e: (l, h, e)) if al == 'x' else (lambda l, h, e: (e, h, l))
        for e in np.linspace(e0 + .3, e1 - .3, 3 if e1 - e0 > 2 else 2): beam(P, pt(lo, y - .16, e), pt(hi, y - .16, e), .13, .2, rnd, shade(OAK, .8))
        n = max(1, round((hi - lo) / 2.5)); tops = {}
        for i in range(n + 1):
            l = lo + (hi - lo) * i / n; beam(P, pt(l, y - .34, e0 - .1), pt(l, y - .34, e1 + .1), .18, .2, rnd, shade(OAK, .7), (0, 1, 0))
            for e, s in ((e0 - .13, 0), (e1 + .13, 1)):
                q = pt(l, 0, e)
                if inside(q[0], q[2], w): continue
                hut = -16.9 < q[0] < -11.1 and q[2] < -16.4; high = y + (rnd.near(.95, .12) if not hut else .06); pile(P, q[0], q[2], float(ground(q[0], q[2])) - .5, high, rnd.near(.135, .015), rnd, bind=not hut); tops[(i, s)] = None if hut else vec(q[0], high - .18, q[2])
        for s in (0, 1):
            for i in range(n):
                a, b = tops.get((i, s)), tops.get((i + 1, s))
                if a is not None and b is not None and rnd.random() < .8: rope(P, a, b, .028, .14); rope(P, a - vec(0, .38, 0), b - vec(0, .38, 0), .024, .1)
    # A ladder down to the water, and a crane for nets at the end.
    for z in (-19.4, -18.9): beam(P, (-6.68, -.6, z), (-6.68, 2.3, z), .08, .1, rnd, OAK, (1, 0, 0))
    for y in np.arange(-.3, 2.2, .32): beam(P, (-6.68, y, -19.45), (-6.68, y, -18.85), .07, .05, rnd, OAK)
    pile(P, -22.3, -20.1, .5, 5.3, .15, rnd); beam(P, (-22.3, 5.1, -20.9), (-22.3, 5.1, -17.6), .14, .16, rnd, OAK); beam(P, (-22.3, 4.1, -20), (-22.3, 5.05, -18.9), .1, .1, rnd, OAK); rope(P, (-22.3, 5, -17.8), (-22.3, 3.4, -17.8), .02, 0)
    g = find('gangway')[0]; n = 11
    for i in range(n): z = g['z1'] + (g['z0'] - g['z1']) * (i + .5) / n; y = g['y0'] + (g['y1'] - g['y0']) * (i + .5) / n; plank(P, (g['x0'], y - .02, z), (g['x1'], y - .02, z), .19, .05, rnd, shade(GOLD, rnd.near(.95, .2)), up=(0, 1, .25), ends=.05)


@piece
def nethut(P, rnd):
    tones = [TEAL, TEAL, shade(TEAL, 1.3), CREAM, RED]
    for w in find('wall', style='hut'): boards(P, w, rnd, tones if w['along'] == 'z' else [TEAL, shade(TEAL, .8), CREAM], chance=.4)
    for x in (-16.42, -11.58):
        for z in (-22.12, -16.88): beam(P, (x, 1.4, z), (x, 4.6, z), .18, .18, rnd, OAK)
    r = find('hutroof')[0]; tin(P, r['x0'], r['x1'], r['z0'], r['z1'], r['y0'], r['y1'], (r['z0'] + r['z1']) / 2, rnd, [hexa(0xa8472e), hexa(0x8f4a34), hexa(0xb5603a), hexa(0x7f8a86)])
    for x in np.linspace(-16.3, -11.7, 5): beam(P, (x, 4.42, -22.5), (x, 4.42, -16.5), .1, .12, rnd, OAK)
    # Shutters, a shelf, and hooks.
    for z, s in ((-22.24, -1), (-16.76, 1)):
        for x, d in ((-15.35, -1), (-12.7, 1)): block(P, 'peeling', (x - .32, 2.7, z - .02), (x + .32, 3.9, z + .03), shade(RED, rnd.near(1.2, .1)), .01, uvshift=rnd.random(2))
    for y in (2.6, 3.3): plank(P, (-16.2, y, -21.8), (-15.1, y, -21.8), .34, .04, rnd, OAK)


def tin(P, x0, x1, z0, z1, y0, y1, mid, rnd, tones, along='x', over=.03):
    """A ridge roof of loose metal sheets. The ridge runs along x (or z), at `mid`."""
    pt = (lambda l, y, e: vec(l, y, e)) if along == 'x' else (lambda l, y, e: vec(e, y, l)); lo, hi, e0, e1 = (x0, x1, z0, z1) if along == 'x' else (z0, z1, x0, x1)
    for edge in (e0, e1):
        l = lo
        while l < hi - .05:
            w = min(rnd.near(.86, .06), hi - l); w = hi - l if hi - l - w < .3 else w; t = shade(tones[int(rnd.integers(len(tones)))], rnd.near(1, .15)); lift = rnd.near(.03, .02); drop = rnd.random() * .12; n = max(2, round(w / .0375) + 1) if False else 17; ls = np.linspace(l - .02, l + w + .03, n); wave = .017 * np.sin(np.linspace(0, 6, n) * 2 * math.pi)
            top, foot = pt(0, y1, mid), pt(0, y0, edge); d = foot - top; L = np.linalg.norm(d); up = unit(np.cross(d, pt(1, 0, 0))); up = up if up[1] > 0 else -up; g = np.array([[pt(q, 0, 0) + top + d * (1 + drop * k / L * 1) * k + up * (lift + v + .03) for q, v in zip(ls, wave)] for k in np.linspace(1, -.01, 4)]); nr = np.cross(g[0, 1] - g[0, 0], g[1, 0] - g[0, 0]); uv = np.stack(np.broadcast_arrays((ls - l)[None] / 2.4 + rnd.random(), np.linspace(0, L / 2.4, 4)[:, None]), -1); sheet(P, 'rust' if rnd.random() < .3 else 'corrugated', g, uv, t, nr[1] < 0, two=True); l += w
    for q in np.linspace(lo, hi, max(2, round((hi - lo) / .9))): block(P, 'corrugated', pt(q - .46, y1 + .035, mid - .13), pt(q + .46, y1 + .085, mid + .13), shade(tones[0], .8), .02)


@piece
def wreck(P, rnd):
    """The hold of a merchantman, broken open at the bow. Strakes outside, ribs inside, decks above."""
    bulge = lambda y: .2 * math.sin(max(0, min(1, (y + 1) / 4.6)) * math.pi) - (.35 * max(0, .4 - y) ** 1.5)
    HULL = [hexa(0x937058), hexa(0x82604a), hexa(0xa57f60), hexa(0x7a6656)]
    for w in [w for w in find('wall', style='hull') if w['along'] == 'x']:
        s = 1 if w['p0'] > -17 else -1; out = w['p1'] if s > 0 else w['p0']
        for layer, off, inset in ((0, .03, 0), (1, -.2, .2)):
            y = -.9
            while y < 3.32:
                h = rnd.near(.29, .02); m = y + h / 2; a = w['a0'] - (rnd.random() * 1.7 if layer == 0 else 0) - .2 + max(0, y - 1.6) * .7
                while a < w['a1'] - .1:
                    l = min(rnd.near(2.6, .9), w['a1'] - a); l = w['a1'] - a if w['a1'] - a - l < .6 else l; spans = [(a, a + l)]
                    for o in w['holes']:
                        if o['y0'] < m < o['y1'] + .05: spans = [q for u, v in spans for q in ((u, min(v, o['a0'] + rnd.near(0, .12))), (max(u, o['a1'] + rnd.near(0, .12)), v)) if q[1] - q[0] > .15]
                    stripe = layer == 0 and 2.45 < m < 2.95
                    for u, v in spans:
                        if layer == 0 and rnd.random() < .05: continue
                        c = shade(hexa(0xd8a23c) if stripe else HULL[int(rnd.integers(4))], rnd.near(1, .2) * (.6 + .4 * min(1, max(0, (m + .1) / .8)))); z = out + s * (off + bulge(m) - inset * 0 + rnd.near(0, .008)); plank(P, (u, m, z), (v, m, z), h - .012, .06, rnd, c, 'peeling' if stripe and rnd.random() < .5 else 'timber', (0, -(bulge(m + .1) - bulge(m - .1)) * 5 * s * 0 + .0001, s), ends=.02, hide=0 if layer else -1)
                    a += l
                y += h
        # Wales, thick strakes that run the length of her.
        for y in (.55, 2.3, 3.2): beam(P, (w['a0'] + (0 if y < 1 else .4), y, out + s * (bulge(y) + .09)), (w['a1'] + .1, y, out + s * (bulge(y) + .09)), .13, .12, rnd, shade(TAR, 1.1), (0, 0, 1)) if not any(o['y0'] < y < o['y1'] for o in w['holes']) else [beam(P, (u, y, out + s * (bulge(y) + .09)), (v, y, out + s * (bulge(y) + .09)), .13, .12, rnd, shade(TAR, 1.1), (0, 0, 1)) for u, v in ((w['a0'], w['holes'][0]['a0']), (w['holes'][0]['a1'], w['a1'] + .1))]
        inner = w['p0'] if s > 0 else w['p1']
        for x in np.arange(.5, 12.4, 1.15):
            if any(o['a0'] - .1 < x < o['a1'] + .1 for o in w['holes']): continue
            rib(P, [(x, -.5, inner - s * .5), (x, .15, inner - s * .16), (x, 1.2, inner - s * .02), (x, 3.25, inner - s * .02)], .17, .2, rnd, OAK)
    # The bow: bare ribs like a whale's.
    for k, x in enumerate((-3.4, -2.2, -1.0)):
        top = (2.1, 2.9, 3.6)[k]
        for s, z in ((1, -14.25), (-1, -20.55)): c = z - s * 3.1; rib(P, [(x, -.45, c + s * .4), (x, -.3, c + s * 1.5), (x, .2, c + s * 2.5), (x, 1.1, c + s * 3.05), (x, 2.0, c + s * 3.15), (x, top + .2, c + s * 2.98)][:6 if top > 2 else 5], .24, .28, rnd, shade(OAK, 1.05))
    beam(P, (-5.6, -.4, -17.4), (12.5, -.25, -17.4), .34, .34, rnd, TAR); rib(P, [(-5.2, -.5, -17.4), (-6.2, .5, -17.4), (-6.7, 1.6, -17.4), (-6.8, 2.6, -17.4)], .3, .34, rnd, TAR)
    # Stern wall.
    for w in [w for w in find('wall', style='hull') if w['along'] == 'z']: boards(P, w, rnd, HULL, .28, False, ('timber', 'timber'), 0, .06)
    # The floor of the hold: what boards are left on the sand.
    for x in np.arange(-1.4, 12.2, .3):
        if rnd.random() < .72: plank(P, (x, .44 + rnd.near(0, .02), rnd.near(-20, .3)), (x + rnd.near(0, .06), .44 + rnd.near(0, .02), rnd.near(-14.8, .3)), .25, .05, rnd, shade(OAK, rnd.near(.85, .25)))
    # Deck.
    decks = [f for f in find('floor', style='deck') if f['y1'] < 4]; hatch = (5.2, -18.5, 7.6, -16.4); ramp = (7.8, -20.4, 12.4, -19.1)
    z = -20.7
    while z < -14.12:
        w = rnd.near(.2, .02); x = 1.4 + rnd.random() * .8
        while x < 12.8:
            l = min(rnd.near(2.8, .9), 12.9 - x); l = 12.9 - x if 12.9 - x - l < .5 else l; spans = [(x, x + l)]
            for h in (hatch, ramp):
                if h[1] < z + w / 2 < h[3]: spans = [q for u, v in spans for q in ((u, min(v, h[0])), (max(u, h[2]), v)) if q[1] - q[0] > .05]
            for u, v in spans: plank(P, (u, 3.47, z + w / 2), (v, 3.47, z + w / 2), w - .008, .06, rnd, shade(GOLD if rnd.random() > .2 else GREY, rnd.near(.85, .18)))
            x += l
        z += w
    for x in np.arange(1.9, 12.6, 1.15):
        for a, b in (((-20.5, -14.3),) if not 4.9 < x < 12.5 else (((-20.5, -18.6), (-16.3, -14.3)) if x < 7.7 else ((-19, -14.3),))): beam(P, (x, 3.3, a), (x, 3.3, b), .17, .2, rnd, OAK)
    for a, b in (((5.2, -18.5), (7.6, -18.5)), ((5.2, -16.4), (7.6, -16.4)), ((5.2, -18.5), (5.2, -16.4)), ((7.6, -18.5), (7.6, -16.4))): beam(P, (a[0], 3.5, a[1]), (b[0], 3.5, b[1]), .14, .24, rnd, OAK)
    r = find('ramp')[0]; n = 16
    for i in range(n): t = (i + .5) / n; x = r['x1'] + (r['x0'] - r['x1']) * t; y = r['y0'] + (r['y1'] - r['y0']) * t; plank(P, (x, y - .02, r['z0']), (x, y - .02, r['z1']), .27, .05, rnd, shade(GOLD, rnd.near(.85, .2)), up=(.6, 1, 0)); [block(P, 'timber', (x - .03, y, r['z0'] + .1), (x + .03, y + .035, r['z1'] - .1), OAK, .006) for _ in range(i % 2)]
    for z in (r['z0'] + .15, r['z1'] - .15): beam(P, (r['x1'] + .1, r['y0'] - .1, z), (r['x0'], r['y1'] - .16, z), .1, .2, rnd, TAR)
    # Bulwarks.
    for x0, x1, z, s in ((2.2, 5, -14.22, 1), (7, 9.4, -14.22, 1), (1.8, 9.4, -20.58, -1)):
        for y in (3.72, 4.0, 4.24): plank(P, (x0 - rnd.random() * .25, y, z), (x1, y, z), .25, .05, rnd, shade(HULL[int(rnd.integers(4))], 1.15), up=(0, 0, 1))
        beam(P, (x0 - .1, 4.44, z), (x1, 4.44, z), .3, .1, rnd, OAK); [beam(P, (x, 3.4, z - s * .1), (x, 4.42, z - s * .1), .12, .12, rnd, OAK, (1, 0, 0)) for x in np.arange(x0 + .2, x1, 1.1)]
    cabin(P, rnd); rigging(P, rnd)


def cabin(P, rnd):
    navy, gold = hexa(0x23457a), hexa(0xd8a23c)
    for w in find('wall', style='cabin'): boards(P, w, rnd, [navy, shade(navy, 1.3), shade(navy, .8)], .24, False, chance=.12)
    decking(P, 9.2, -20.7, 12.9, -14.1, 5.95, 'z', rnd, shade(GOLD, .9))
    for z in (-14.05, -20.75): beam(P, (9.1, 5.82, z), (13, 5.82, z), .14, .2, rnd, gold, (0, 0, 1), 'peeling')
    for x in (9.15, 12.98): beam(P, (x, 5.82, -20.8), (x, 5.82, -14), .14, .2, rnd, gold, (1, 0, 0), 'peeling')
    for z in (-20.2, -17.4, -14.6): beam(P, (9.35, 3.5, z), (9.35, 5.8, z), .2, .2, rnd, shade(gold, .9), mat='peeling')
    # The stern, for whoever comes from the east: a carved board and lanterns.
    for y, h in ((3.42, .22), (4.2, .12), (5.42, .12)): beam(P, (13, y, -20.7), (13, y, -14.1), .1, h, rnd, gold, (1, 0, 0), 'peeling')
    for z in (-20.3, -18.9, -16.9, -15.1, -14.4): beam(P, (13, 3.4, z), (13, 5.8, z), .12, .14, rnd, gold, (1, 0, 0), 'peeling')
    for z in (-19.9, -14.9):
        tube(P, 'painted', [(12.6, 5.95, z), (12.6, 6.9, z)], .035, hexa(0x3a2c20), 6); lathe(P, 'glow', 12.6, z, [(.02, 6.95), (.12, 7), (.13, 7.3), (.02, 7.35)], (1, 1, 1, 0), 8); lathe(P, 'painted', 12.6, z, [(.15, 6.9), (.17, 6.98), (.15, 7.0)], hexa(0xb58a3c), 8); lathe(P, 'painted', 12.6, z, [(.16, 7.3), (.18, 7.36), (.06, 7.5), (.02, 7.6)], hexa(0xb58a3c), 8)


def rigging(P, rnd):
    a = find('wreck')[0]; x, z = a['mast']; n = a['nest']; tube(P, 'timber', [(x, -.5, z), (x, 4, z), (x, 9, z), (x, 14, z)], [.37, .36, .29, .2], shade(OAK, 1.05), 12)
    for y in (3.6, 5.4, 7.2, 8.9): lathe(P, 'painted', x, z, [(.38 - y * .005, y), (.38 - y * .005, y + .12)], hexa(0x2f2a26), 12)
    # The crow's nest.
    for i in range(9): t = -1.25 + (i + .5) * 2.5 / 9; h = math.sqrt(max(.05, 1.25 ** 2 - t * t)); plank(P, (x + t, n - .04, z - h), (x + t, n - .04, z + h), .27, .06, rnd, shade(OAK, rnd.near(1.05, .15)))
    lathe(P, 'timber', x, z, [(1.27, n - .16), (1.27, n + .02)], TAR, 20); [beam(P, (x, n - 1.1, z), (x + 1.1 * math.cos(t), n - .1, z + 1.1 * math.sin(t)), .1, .1, rnd, OAK) for t in (.8, 2.4, 3.9, 5.5)]
    block(P, 'painted', (x + .1, 10.96, z - .05), (x + .8, 11.04, z + .03), hexa(0x2f2a26), .01); tube(P, 'painted', [(x + .74, 11, z), (x + .8, 11, z + .6)], .035, hexa(0x2f2a26), 8); tube(P, 'painted', [(x + .1, 11.6, z), (x + .74, 11, z)], .02, hexa(0x2f2a26), 6)  # Holds the rope to ride.
    # Yards, one of them broken, and the shrouds.
    tube(P, 'timber', [(x - .1, 10.9, z - 4.6), (x - .25, 11, z), (x - .1, 10.9, z + 4.4)], [.09, .16, .09], OAK, 8); tube(P, 'timber', [(x + .3, 7.1, z + .1), (x + .6, 6.6, z - 2.6), (x + .7, 6.1, z - 4)], [.13, .12, .08], OAK, 8)
    for s, ze in ((1, -14.2), (-1, -20.6)):
        feet = [(x + d, 4.45, ze) for d in (-1.2, -.5, .3, 1.1)]; top = (x, n - .2, z + s * .3)
        for f in feet: rope(P, f, top, .022, .01, hexa(0x4a3a2a), 5, 5)
        for t in np.linspace(.06, .86, 11): q = [vec(*f) + (vec(*top) - vec(*f)) * t for f in (feet[0], feet[-1])]; rope(P, q[0], q[1], .013, .015, hexa(0x4a3a2a), 4, 4)
    rope(P, (x, 13.8, z), (-6.7, 2.6, -17.4), .02, .2, hexa(0x4a3a2a)); rope(P, (x, 13.8, z), (12.8, 5.9, -17.4), .02, .2, hexa(0x4a3a2a))


@piece
def boathouse(P, rnd):
    a = find('boathouse')[0]; F, T = a['floor'], a['top']
    for w in find('wall', style='boathouse'): boards(P, w, rnd, [CREAM, MINT, shade(CREAM, 1.05)] if w['along'] == 'z' else [MINT, shade(MINT, 1.1), CREAM], .2, chance=.3)
    decking(P, 18.5, -18, 25.5, -13.5, F, 'x', rnd); n = 13
    for i in range(n): t = (i + .5) / n; z = -22 + 4 * t; y = -.6 + (F + .6) * t; plank(P, (20, y - .02, z), (24, y - .02, z), .29, .06, rnd, shade(OAK, rnd.near(.9, .2)), up=(0, 1, -.48))
    for x in (20.9, 23.1): beam(P, (x, -.55, -22), (x, F + .06, -18), .1, .12, rnd, TAR)
    for x in (18.6, 22, 25.4):
        for z in (-20.4, -17, -13.6):
            if x == 22 and z > -20: continue
            beam(P, (x, float(ground(x, z)) - .5, z), (x, T + .1, z), .2, .2, rnd, OAK)
    # Rafters under a thick roof of reeds.
    x0, x1, z0, z1, mid, y0, y1 = 18, 26, -21.2, -12.8, -17, T, 5.9
    for x in np.arange(18.5, 25.8, 1.15):
        for e in (z0 + .1, z1 - .1): beam(P, (x, y0 + .02, e), (x, y1 - .02, mid), .11, .14, rnd, OAK)
        beam(P, (x, T + .02, -20.4), (x, T + .02, -13.6), .12, .16, rnd, OAK) if round((x - 18.5) / 1.15) % 2 == 0 else None
    beam(P, (x0, y1, mid), (x1, y1, mid), .16, .16, rnd, OAK)
    thatch(P, x0, x1, z0, z1, y0, y1, mid, rnd)


def thatch(P, x0, x1, z0, z1, y0, y1, mid, rnd, along='x'):
    pt = (lambda l, y, e: vec(l, y, e)) if along == 'x' else (lambda l, y, e: vec(e, y, l)); n = max(4, round((x1 - x0) / .3)); L = np.linspace(x0 - .15, x1 + .15, n + 1)
    for edge in (z0, z1):
        s = 1 if edge > mid else -1; rows = 11; g, lo = [], []
        for k in np.linspace(1.06, 0, rows):
            y = y1 + (y0 - y1) * k; e = mid + (edge - mid) * k; g.append([pt(l, y + .24 + .05 * noise(vec(l * 2, k * 9, s)) + (.05 if round(k * 10) % 3 == 0 else 0) - (.1 if k > 1 else 0), e) for l in L])
        g = np.array(g); nr = np.cross(g[1, 1] - g[1, 0], g[2, 0] - g[1, 0]); tones = (1 + .25 * fbm(g * .8, 3))[..., None] * np.array([1.15, 1.05, .85]); sheet(P, 'thatch', g, col=np.concatenate([tones, np.zeros_like(tones[..., :1])], -1), flip=nr[1] < 0)
        under = g.copy(); under[..., 1] -= .2; sheet(P, 'thatch', under, col=(.45, .4, .32, 0), flip=nr[1] > 0)
        # A ragged fringe.
        for l in np.arange(x0 - .15, x1 + .15, .09): k = rnd.near(.24, .1); a = pt(l, y0 + .16 + rnd.near(0, .05), edge + s * .05); b = pt(l + rnd.near(0, .05), y0 + .12 - k, edge + s * (.1 + rnd.random() * .06)); plank(P, a, b, .11, .02, rnd, shade(hexa(0xb89a62), rnd.near(1, .25)), 'thatch' if False else 'timber', pt(0, 0, 1))
    for l in np.arange(x0, x1, .5): block(P, 'thatch', pt(l, y1 + .2, mid - .34), pt(l + .52, y1 + .36, mid + .34), shade((1.1, 1, .8, 0), rnd.near(1, .15)), .07, uvshift=rnd.random(2))


@piece
def stilthouse(P, rnd):
    a = find('stilthouse')[0]; x0, x1, z0, z1, F, porch = (a[k] for k in ('x0', 'x1', 'z0', 'z1', 'floor', 'porch')); W = x0 - porch
    decking(P, W, z0, x1, z1, F, 'z', rnd)
    for w in find('wall', style='house'): boards(P, w, rnd, [GREEN, shade(GREEN, 1.2), shade(GREEN, .8), CREAM] if w['along'] == 'z' else [RED, shade(RED, 1.2), GREEN], .22, False, chance=.36)
    for x in (W + .1, 27.4, x1 - .3):
        for z in (z0 + .2, z1 - .2): tube(P, 'timber', [(x, float(ground(x, z)) - .4, z), (x, F - .2, z)], .16, shade(OAK, .85), 10)
        beam(P, (x, F - .32, z0), (x, F - .32, z1), .18, .22, rnd, OAK)
    for z in np.linspace(z0 + .1, z1 - .1, 5): beam(P, (W, F - .16, z), (x1, F - .16, z), .13, .18, rnd, OAK)
    for x in (x0, x1 - .1):
        for z in (z0 + .08, z1 - .08): beam(P, (x, F, z), (x, 7.3, z), .17, .17, rnd, OAK)
    for z in (z0 + .1, (z0 + z1) / 2, z1 - .1): beam(P, (W + .1, F, z), (W + .1, 7.25, z), .13, .13, rnd, OAK)
    beam(P, (W + .1, 7.2, z0 - .3), (W + .1, 7.2, z1 + .3), .15, .18, rnd, OAK)
    tin(P, W - .5, x1 + .5, z0 - .5, z1 + .5, 7.2, 8.5, 27.4, rnd, [hexa(0xb8402a), hexa(0x9a3a2a), hexa(0xc05a36), hexa(0x8a7f78)], 'z')
    # Porch rail, stairs, shutters.
    for z0_, z1_ in ((z0 + .1, z1 - .1),):
        for y in (F + .5, F + .95): beam(P, (W + .1, y, z0_), (W + .1, y, z1_), .07, .09, rnd, GOLD)
        for z in np.linspace(z0_, z1_, 14): beam(P, (W + .1, F, z), (W + .1, F + .95, z), .05, .06, rnd, GOLD)
    st = find('steps', style='porch')[0]; n = 11
    for i in range(n): t = (i + .7) / n; z = st['z1'] - (st['z1'] - st['z0']) * t; y = st['y0'] + (st['y1'] - st['y0']) * t; plank(P, (st['x0'], y, z), (st['x1'], y, z), .32, .055, rnd, shade(GOLD, rnd.near(.92, .18)))
    for x in (st['x0'] + .03, st['x1'] - .03): beam(P, (x, st['y0'] - .2, st['z1'] + .1), (x, st['y1'] - .1, st['z0']), .08, .28, rnd, OAK)


@piece
def camptent(P, rnd):
    a = find('tent')[0]; x0, x1, z0, z1, y, eave, top = (a[k] for k in ('x0', 'x1', 'z0', 'z1', 'y', 'eave', 'top')); mx = (x0 + x1) / 2; olive, blue = hexa(0x7d8456), hexa(0x2c5a96); zs = np.linspace(z0, z1, 25); poles = np.linspace(z0 + .2, z1 - .2, 4)
    sag = lambda z, k: .1 * k * (1 - math.cos((z - poles[0]) / (poles[1] - poles[0]) * 2 * math.pi)) * .5
    for s, e in ((-1, x0), (1, x1)):
        g = np.array([[(mx + (e - mx) * k, top + (eave - top) * k - sag(z, 4 * k * (1 - k) + .25), z) for z in zs] for k in np.linspace(1, 0, 9)]); c = np.where((np.abs(zs - (z0 + z1) / 2) < .55)[None, :, None], blue, olive) * (1 + .1 * fbm(g * .9, 3))[..., None]; c[..., 3] = 0; nr = np.cross(g[0, 1] - g[0, 0], g[1, 0] - g[0, 0]); sheet(P, 'canvas', g, col=c, flip=nr[1] < 0, two=True)
        side = np.array([[(e - s * .45 + s * .05 * math.sin(z * 5) * (1 - r), y - .1 + (eave - y + .1) * r, z) for z in zs] for r in np.linspace(0, 1, 5)]); side[..., 0] += s * .02; sheet(P, 'canvas', side, col=olive, two=True); val = np.array([[(e, eave - .3 * (1 - r) - (.06 * abs(math.sin(z * 4.2)) if r == 0 else 0), z) for z in np.linspace(z0, z1, 60)] for r in (0, 1)]); sheet(P, 'canvas', val, col=shade(olive, .9), two=True)
        for z in poles: tube(P, 'timber', [(e - s * .45, y - .3, z), (e - s * .45, eave + .05, z)], .045, GOLD, 8); rope(P, (e, eave, z), (e + s * 1.3, float(ground(e + s * 1.3, z)), z), .014, 0); block(P, 'timber', (e + s * 1.3 - .03, float(ground(e + s * 1.3, z)) - .2, z - .03), (e + s * 1.3 + .03, float(ground(e + s * 1.3, z)) + .15, z + .03), OAK, .008)
    for z in (poles[0], poles[-1]): tube(P, 'timber', [(mx, y - .3, z), (mx, top + .15, z)], .06, GOLD, 8)
    tube(P, 'timber', [(mx, top - .04, z0), (mx, top - .04, z1)], .045, GOLD, 8)


@piece
def gallows_west(P, rnd): gallow(P, find('gallows')[0], rnd)
@piece
def gallows_east(P, rnd): gallow(P, find('gallows')[1], rnd)


def gallow(P, a, rnd):
    """The timber frame a ring hangs in."""
    x, z, top = a['x'], a['z'], a['top']
    for s in (-1, 1):
        f = float(ground(x, z + s * 2.3)); beam(P, (x, f - .4, z + s * 2.3), (x, top + .35, z + s * 2.3), .32, .32, rnd, OAK)
        for e in (-1, 1): beam(P, (x + e * 1.3, float(ground(x + e * 1.3, z + s * 2.3)) - .1, z + s * 2.3), (x, f + 2.1, z + s * 2.3), .15, .15, rnd, OAK)
        beam(P, (x, top - 1.15, z + s * 2.3), (x, top - .05, z + s * 1.15), .16, .16, rnd, OAK)
        for y in (f + 1, f + 3.4, top - 1.3): lathe(P, 'painted', x, z + s * 2.3, [(.245, y), (.245, y + .1)], hexa(0x2f2a26), 4, math.pi / 4, math.pi * 2.25)
        tube(P, 'painted', [(x, top - .1, z + s * .55), (x, 7.4 + 1.42, z + s * .42)], .03, hexa(0x33302c), 6); tube(P, 'painted', [(x, 7.4, z + s * 2.2), (x, 7.4, z + s * 1.5)], .03, hexa(0x33302c), 6)
    beam(P, (x, top + .1, z - 2.9), (x, top + .1, z + 2.9), .32, .36, rnd, OAK)


# ---- Things that stand in many places: origin on the floor, in the middle. ----
KIT = {}
def kit(fn): KIT[fn.__name__] = fn; return fn
PAINT = lambda k=1: np.array([k, k, k, 1.0])  # Takes the tint a map gives.


def crate(P, w, h, d, rnd, col=GOLD, mid=(0, 0, 0), yaw=0, brace=True):
    """Boards in a frame, one diagonal on each side."""
    Q = Piece('q'); a, b = w / 2, d / 2; t = .05
    for s in (-1, 1):
        n = max(3, round(h / .2))
        for k in range(n):
            y = (k + .5) * h / n; plank(Q, (-a + t, y, s * (b - t)), (a - t, y, s * (b - t)), h / n - .008, .03, rnd, shade(col, rnd.near(.95, .2)), up=(0, 0, 1), hide=-s); plank(Q, (s * (a - t), y, -b + t), (s * (a - t), y, b - t), h / n - .008, .03, rnd, shade(col, rnd.near(.95, .2)), up=(1, 0, 0), hide=-s)
        for e in (-1, 1): block(Q, 'timber', (s * a, 0, e * (b - .1)), (s * (a - .1), h, e * b), shade(col, .8), .008, uvshift=rnd.random(2))
        for y in (0, h - .1): block(Q, 'timber', (-a + .1, y, s * b), (a - .1, y + .1, s * (b - .04)), shade(col, .85), .008, uvshift=rnd.random(2)); block(Q, 'timber', (s * a, y, -b + .1), (s * (a - .04), y + .1, b - .1), shade(col, .85), .008, uvshift=rnd.random(2))
        if brace: beam(Q, (-a + .1, .1, s * (b - .02)), (a - .1, h - .1, s * (b - .02)), .04, .1, rnd, shade(col, .82), (0, 0, 1)); beam(Q, (s * (a - .02), .1, -b + .1), (s * (a - .02), h - .1, b - .1), .1, .04, rnd, shade(col, .82), (0, 1, 0))
    n = max(3, round(d / .22))
    for k in range(n): z = -b + (k + .5) * d / n; plank(Q, (-a, h - .015, z), (a, h - .015, z), d / n - .008, .03, rnd, shade(col, rnd.near(1, .2)), hide=-1)
    P.take(Q, turn(mid, yaw))


@kit
def box_a(P, rnd): crate(P, 1.2, 1.2, 1.2, rnd)
@kit
def box_b(P, rnd): crate(P, 1.1, .8, .8, rnd, shade(GREEN, 1.1)); block(P, 'canvas', (-.56, .52, -.42), (.56, .6, .42), hexa(0x3a3428), .01)
@kit
def pallet(P, rnd):
    """Sacks and boxes on a pallet under a net of rope: 2.2 by 1.2, 1.2 high."""
    for z in (-.5, 0, .5): beam(P, (-1.1, .05, z), (1.1, .05, z), .1, .1, rnd, OAK)
    for x in np.linspace(-1.02, 1.02, 9): plank(P, (x, .12, -.6), (x, .12, .6), .2, .03, rnd, shade(GOLD, rnd.near(.9, .15)))
    crate(P, .95, .98, 1.02, rnd, shade(GOLD, .95), (-.55, .14, 0), .04); crate(P, .9, .5, 1.0, rnd, shade(GREEN, 1.2), (.5, .14, .02), -.03, False)
    for y, zs in ((.74, (-.33, .02, .36)), (.94, (-.18, .2))):
        for z in zs: sack(P, .5 + rnd.near(0, .04), y, z, .72, .24, .36, rnd, rnd.near(0, .1), hexa(0xcdb488))
    for x in (-.8, -.3, .5): rope(P, (x, .02, -.62), (x, 1.15, -.55), .016, 0, n=2); rope(P, (x, .02, .62), (x, 1.15, .55), .016, 0, n=2); rope(P, (x, 1.15, -.55), (x, 1.15, .55), .016, -.02, n=3)


def sack(P, x, y, z, l, h, w, rnd, yaw=0, col=None, seg=8, rows=6):
    """A filled bag, pressed flat above and below."""
    g = []
    for i in range(rows):
        t = i / (rows - 1) * 2 - 1; r = (1 - abs(t) ** 3.2) ** .42 if abs(t) < 1 else .12; ring = []
        for j in range(seg + 1): a = j / seg * 2 * math.pi; c, s = math.cos(a), math.sin(a); k = (abs(c) ** 3 + abs(s) ** 3) ** (-1 / 3); ring.append((t * l / 2, s * k * h / 2 * r * (.9 + .1 * math.sin(a * 2 + t * 3)), c * k * w / 2 * max(r, .3)))
        g.append(ring)
    m = turn((x, y, z), yaw, rnd.near(0, .04), rnd.near(0, .05)); g = np.array(g) @ m[:, :3].T + m[:, 3]; uv = np.array([[(j / seg * (h + w) * 1.7, i / (rows - 1) * l * 1.6) for j in range(seg + 1)] for i in range(rows)]) + rnd.random(2); c = shade(hexa(0xc4a878) if col is None else col, rnd.near(1, .16)); sheet(P, 'canvas', g, uv, c, flip=True)
    e = m[:, :3] @ vec(l / 2, 0, 0); block(P, 'canvas', (l / 2 - .03, -h * .16, -w * .13), (l / 2 + .05, h * .16, w * .13), shade(c, .8), .01, m)


def bagwall(P, long, high, rnd):
    block(P, 'canvas', (-long / 2 + .2, 0, -.2), (long / 2 - .2, high - .2, .2), hexa(0x6a5c44), .02)  # No light between the bags.
    y, k = .12, 0
    while y < high - .04:
        n = round(long / .72); off = .36 if k % 2 else 0
        for i in range(n + (k % 2 == 0) * 0 - (k % 2 == 1) * 0):
            x = -long / 2 + .36 + i * (long - .72) / max(1, n - 1) + (off * .5 if k % 2 else 0) - (.09 if k % 2 else 0)
            for z in (-.17, .17) if y < high * .72 else (0,): sack(P, x, y, z + rnd.near(0, .015), .74, .235, .37 if y < high * .72 else .44, rnd, rnd.near(0, .07))
        if k % 2: sack(P, -long / 2 + .17, y, 0, .62, .235, .34, rnd, math.pi / 2)
        y += .205; k += 1


@kit
def bags_a(P, rnd): bagwall(P, 2.2, 1.05, rnd)
@kit
def bags_b(P, rnd): bagwall(P, 1.6, 1.05, rnd)


@kit
def cart(P, rnd):
    """A two-wheeled cart with its shafts on the ground: 2.3 by 1.2, 1.1 high."""
    for z in np.linspace(-.5, .5, 6): plank(P, (-1.05, .62, z), (.95, .66, z), .19, .04, rnd, shade(GOLD, rnd.near(.9, .2)))
    for s in (-1, 1):
        for y in (.76, .95): plank(P, (-1.05, y, s * .6), (.95, y + .04, s * .6), .17, .03, rnd, shade(TEAL, rnd.near(.9, .15)), 'peeling', (0, 0, 1))
        for x in (-.95, 0, .85): beam(P, (x, .55, s * .58), (x, 1.07, s * .58), .06, .06, rnd, OAK, (1, 0, 0))
        beam(P, (-1.1, .56, s * .42), (2.3, .22, s * .34), .08, .09, rnd, OAK); wheel(P, .05, .52, s * .74, .52, rnd)
    for y in (.76, .95): plank(P, (-1.06, y, -.58), (-1.06, y, .58), .17, .03, rnd, shade(TEAL, .8), 'peeling', (1, 0, 0))
    beam(P, (.05, .5, -.8), (.05, .5, .8), .1, .1, rnd, OAK)
    for x, z, l in ((-.7, -.2, .7), (-.6, .25, .7), (.1, -.25, .72), (.2, .22, .7), (-.25, .02, .72)): sack(P, x, .82 + (.18 if l > .71 and x < 0 else 0), z, l, .26, .42, rnd, rnd.near(0, .5), hexa(0xd2b98c))


def wheel(P, x, y, z, r, rnd):
    n = 14
    for i in range(n): a, b = i / n * 6.2832, (i + 1.05) / n * 6.2832; beam(P, (x + r * math.cos(a), y + r * math.sin(a), z), (x + r * math.cos(b), y + r * math.sin(b), z), .08, .07, rnd, shade(OAK, rnd.near(1, .1)), (0, 0, 1))
    for i in range(10): a = i / 10 * 6.2832; beam(P, (x + .08 * math.cos(a), y + .08 * math.sin(a), z), (x + (r - .02) * math.cos(a), y + (r - .02) * math.sin(a), z), .035, .05, rnd, GOLD, (0, 0, 1))
    tube(P, 'timber', [(x, y, z - .1), (x, y, z + .1)], .1, OAK, 10)


@kit
def stall(P, rnd):
    """A counter of boards under an awning: 2.6 by 0.9, 1.05 high. The cloth takes the tint."""
    for x in np.linspace(-1.2, 1.2, 12): plank(P, (x, 0, .4), (x, 1, .4), .2, .03, rnd, shade(CREAM if rnd.random() < .5 else TEAL, rnd.near(.9, .15)), 'peeling', (0, 0, 1))
    for s in (-1, 1):
        for z in (-.25, 0, .25): plank(P, (s * 1.27, 0, z), (s * 1.27, 1, z), .24, .03, rnd, shade(GOLD, rnd.near(.8, .15)), up=(1, 0, 0))
        for z, h in ((-.42, 2.55), (.42, 2.2)): beam(P, (s * 1.25, 0, z), (s * 1.25, h, z), .08, .08, rnd, OAK, (1, 0, 0))
        beam(P, (s * 1.25, 2.55, -.42), (s * 1.25, 2.02, 1.02), .06, .07, rnd, OAK)
    for z in (-.3, -.1, .1, .3): plank(P, (-1.32, 1.03, z), (1.32, 1.03, z), .2, .04, rnd, shade(GOLD, rnd.near(1, .15)))
    beam(P, (-1.3, 2.5, -.42), (1.3, 2.5, -.42), .07, .07, rnd, OAK); beam(P, (-1.3, 2.02, 1.0), (1.3, 2.02, 1.0), .05, .05, rnd, OAK); awning(P, -1.42, 1.42, -.5, 1.05, 2.6, 2.06, rnd)


def awning(P, x0, x1, z0, z1, y0, y1, rnd, stripes=9, sag=.09):
    xs = np.linspace(x0, x1, stripes * 3 + 1); ts = np.linspace(0, 1, 7); g = np.array([[(x, y0 + (y1 - y0) * t - sag * math.sin(t * math.pi) * (.6 + .4 * math.sin((x - x0) / (x1 - x0) * math.pi * 3) ** 2), z0 + (z1 - z0) * t) for x in xs] for t in ts])
    bands(P, g, stripes, True); hem = np.array([[(x, y1 - h * (.8 + .2 * abs(math.sin((x - x0) / (x1 - x0) * math.pi * stripes))), z1 + .01 * h) for x in xs] for h in (0, .24)]); bands(P, hem, stripes, False)


def bands(P, g, stripes, flip):
    """Cloth in two colours, sharp between them: the tint and cream."""
    n = (g.shape[1] - 1) // stripes
    for i in range(stripes): part = g[:, i * n:(i + 1) * n + 1]; sheet(P, 'canvas', part, col=PAINT() if i % 2 == 0 else hexa(0xf0e4c8), flip=flip, two=True)


@kit
def lamp(P, rnd):
    """A lantern that hangs from an iron arm on a wall at z = 0. The flame is at (0, -0.32, 0.52)."""
    iron = hexa(0x2c2622); block(P, 'painted', (-.05, -.28, 0), (.05, .16, .03), iron, .006); tube(P, 'painted', [(0, .08, .02), (0, .14, .25), (0, .08, .52)], .016, iron, 6); tube(P, 'painted', [(0, -.2, .02), (0, -.05, .2), (0, .1, .3)], .012, iron, 5); lantern(P, 0, 0, .52)


def lantern(P, x, y, z, k=1.0):
    iron = hexa(0x3a2f22); tube(P, 'painted', [(x, y + .08, z), (x, y - .1 * k, z)], .008, iron, 5)
    lathe(P, 'painted', x, z, [(.005, y - .08 * k), (.05 * k, y - .12 * k), (.12 * k, y - .17 * k), (.12 * k, y - .19 * k), (.02, y - .19 * k)], hexa(0xb58a3c), 8, flat=True); lathe(P, 'painted', x, z, [(.02, y - .43 * k), (.11 * k, y - .43 * k), (.12 * k, y - .47 * k), (.03, y - .5 * k)], hexa(0xb58a3c), 8)
    lathe(P, 'glow', x, z, [(.01, y - .4 * k), (.055 * k, y - .39 * k), (.06 * k, y - .3 * k), (.03 * k, y - .22 * k), (.004, y - .2 * k)], (1, 1, 1, 0), 8)
    for i in range(6): a = i / 6 * 6.2832; tube(P, 'painted', [(x + .105 * k * math.cos(a), y - .19 * k, z + .105 * k * math.sin(a)), (x + .105 * k * math.cos(a), y - .43 * k, z + .105 * k * math.sin(a))], .007, iron, 4, False)


@kit
def lamppost(P, rnd):
    """A lantern on a leaning post of driftwood. The flame is at (0.42, 2.2, 0)."""
    tube(P, 'timber', [(0, -.4, 0), (.02, 1.2, .02), (-.03, 2.72, 0)], [.085, .07, .055], GREY, 8); beam(P, (-.12, 2.55, 0), (.5, 2.62, 0), .06, .06, rnd, GREY); beam(P, (0, 2.2, 0), (.28, 2.58, 0), .045, .045, rnd, GREY); lantern(P, .42, 2.56, 0, 1.1)
    for k in range(3): tube(P, 'canvas', [(.075 * math.cos(t), 2.5 + k * .035, .075 * math.sin(t)) for t in np.linspace(0, 6.2832, 9)], .018, hexa(0xb08a55), 5, False)


@kit
def boat(P, rnd):
    """A fisher's rowing boat, 4.3 long. The planks overlap; the top one takes the tint."""
    L, B, H = 2.15, .74, .62; half = lambda t: B * max(0, 1 - abs(t) ** 2.6) ** .75 if t < 0 else B * max(0, 1 - abs(t) ** 2.2) ** .85
    rail = lambda t: H + .2 * t * t; keel = lambda t: .02 + .36 * max(0, abs(t) - .72) ** 2 * 6; ts = np.linspace(-1, 1, 19)
    def point(t, u, out=0): w = half(t); y = keel(t) + (rail(t) - keel(t)) * (1 - math.cos(u * math.pi / 2)) ** .85; return (t * L, y, (w * math.sin(u * math.pi / 2) ** .8 + out))
    tones = [hexa(0xd8cfb4), hexa(0xd8cfb4), hexa(0xcfc4a6), hexa(0xe0d6ba), PAINT()]
    for s in (-1, 1):
        for k in range(5):
            u0, u1 = k / 5, (k + 1) / 5 + .03; g = np.array([[np.array(point(t, u, o)) * [1, 1, s] for t in ts] for u, o in ((u0, .022), ((u0 + u1) / 2, .012), (min(1, u1), .0))]); uv = np.array([[(.17 + (.265 - .17) * r + k * .09, t * L / 2.4 + k * .37) for t in ts] for r in (0, .5, 1)]); sheet(P, 'peeling', g, uv, shade(tones[k], rnd.near(.96, .08)) if k < 4 else tones[k], flip=s < 0)
        g = np.array([[np.array(point(t, u, -.02)) * [1, 1, s] for t in ts] for u in np.linspace(0, 1, 6)]); sheet(P, 'timber', g, col=shade(GOLD, .8), flip=s > 0)
        for a, b in zip(ts, ts[1:]): beam(P, np.array(point(a, 1)) * [1, 1, s] + [0, .01, 0], np.array(point(b, 1)) * [1, 1, s] + [0, .01, 0], .07, .06, rnd, OAK)
        for t in (-.62, -.3, .02, .34, .64): rib(P, [np.array(point(t, u, -.035)) * [1, 1, s] for u in (0.05, .4, .7, 1)], .04, .03, rnd, OAK)
    for t in (-.58, -.05, .5): w = half(t) - .03; plank(P, (t * L, .42, -w), (t * L, .42, w), .24, .04, rnd, GOLD)
    beam(P, (-L * .93, -.03, 0), (L * .93, -.03, 0), .06, .09, rnd, OAK); beam(P, (L * .99, .1, 0), (L * 1.02, .92, 0), .06, .09, rnd, OAK, (0, 0, 1)); beam(P, (-L * .99, .1, 0), (-L * 1.0, .86, 0), .06, .09, rnd, OAK, (0, 0, 1))
    for z in (-.22, .2): tube(P, 'timber', [(-1.3, .5, z), (1.2, .52, z * 1.4)], .022, GOLD, 6); block(P, 'timber', (1.15, .5, z * 1.4 - .07), (1.75, .53, z * 1.4 + .07), GOLD, .008)


@kit
def rack(P, rnd):
    """Nets drying on a frame, with floats: 2.6 long, 1.9 high."""
    for x in (-1.25, 1.25): beam(P, (x, -.2, 0), (x, 1.95, 0), .08, .08, rnd, GREY, (1, 0, 0)); beam(P, (x, .1, -.4), (x, 1.2, 0), .05, .05, rnd, GREY)
    tube(P, 'timber', [(-1.45, 1.88, 0), (1.45, 1.92, 0)], .035, GREY, 7); drop = lambda x: .45 + .28 * math.sin(x * 2.2 + 1) ** 2; net = hexa(0x3d6f68)
    for x in np.linspace(-1.2, 1.2, 21): tube(P, 'canvas', [(x, 1.92, .03), (x + .03, 1.4, .07 + .02 * math.sin(x * 9)), (x + .05 * math.sin(x * 5), drop(x), .12)], .006, net, 3, False)
    for k in np.linspace(.06, 1, 12): tube(P, 'canvas', [(x, 1.92 + (drop(x) - 1.92) * k, .03 + .09 * k + .012 * math.sin(x * 9 + k * 9)) for x in np.linspace(-1.22, 1.22, 12)], .006, net, 3, False)
    for i, x in enumerate(np.linspace(-1.1, 1.1, 6)): lathe(P, 'painted', x, .15, [(.01, drop(x) - .09), (.06, drop(x) - .05), (.075, drop(x)), (.06, drop(x) + .05), (.01, drop(x) + .09)], (hexa(0xd8542a), hexa(0xe8c03a), hexa(0xe8e0d0))[i % 3], 8)


@kit
def coil(P, rnd):
    """A rope laid down in a ring."""
    for k, r in enumerate((.3, .3, .29, .27, .24)): tube(P, 'canvas', [(r * math.cos(t) * (1 + .03 * math.sin(3 * t + k)), .03 + k * .045, r * math.sin(t)) for t in np.linspace(k, k + 6.4, 17)], .027, shade(hexa(0xb89058), rnd.near(1, .12)), 6)
    rope(P, (.24, .2, .05), (.75, .03, .5), .026, .02)


@kit
def basket(P, rnd):
    """A fish basket with a rope handle."""
    lathe(P, 'thatch', 0, 0, [(.2, 0), (.24, .12), (.29, .3), (.31, .42), (.31, .42), (.28, .42), (.26, .3), (.18, .06), (.01, .05)], (1.1, 1, .85, 0), 14); [tube(P, 'thatch', [((.225 + y * .2 + .012) * math.cos(t), y, (.225 + y * .2 + .012) * math.sin(t)) for t in np.linspace(0, 6.2832, 15)], .016, (1, .9, .7, 0), 5, False) for y in (.1, .22, .34, .43)]


@kit
def poster(P, rnd):
    """A board on two legs for a sign: 1.5 wide, its face at z = 0.05, the middle 1.45 up."""
    for x in (-.6, .6): beam(P, (x, -.3, 0), (x + rnd.near(0, .02), 1.95, 0), .08, .08, rnd, GREY, (1, 0, 0))
    for y in (1.2, 1.4, 1.6, 1.78)[:4]: plank(P, (-.78 + rnd.near(0, .05), y, .04), (.78 + rnd.near(0, .05), y, .04), .185, .028, rnd, shade(GOLD, rnd.near(1, .15)), up=(0, 0, 1))


@kit
def board(P, rnd):
    """A name board to hang on a wall: 1.9 by 0.5, its face at z = 0.05."""
    for y in (-.165, 0, .165): plank(P, (-.95 + rnd.near(0, .03), y, .03), (.95 + rnd.near(0, .03), y, .03), .158, .03, rnd, shade(TEAL, rnd.near(.85, .12)), 'peeling', (0, 0, 1))
    for x in (-.8, .8): block(P, 'timber', (x - .035, -.27, .0), (x + .035, .27, .02), OAK, .005); [lathe(P, 'painted', x, .05, [(.012, y), (.012, y + .01)], hexa(0x2c2622), 6) for y in (-.1, .1)]


@kit
def zippost(P, rnd):
    """What a rope to ride is tied to. The rope leaves at (0, 2.75, 0) toward -z."""
    beam(P, (0, -.3, .3), (0, 2.95, .3), .17, .17, rnd, OAK); beam(P, (0, .05, 1.0), (0, 2.1, .34), .11, .11, rnd, OAK); beam(P, (-.42, .06, .3), (.42, .06, .3), .12, .12, rnd, OAK, (0, 1, 0))
    for y in (2.5, 2.88): lathe(P, 'painted', 0, .3, [(.13, y), (.13, y + .07)], hexa(0x2f2a26), 4, math.pi / 4, math.pi * 2.25)
    lathe(P, 'painted', 0, .12, [(.02, 2.7), (.05, 2.72), (.05, 2.78), (.02, 2.8)], hexa(0xc8552a), 10); tube(P, 'painted', [(0, 2.75, .24), (0, 2.75, 0)], .02, hexa(0x33302c), 6); block(P, 'peeling', (-.2, 2.2, .19), (.2, 2.5, .212), hexa(0xd8a23c), .006)


@kit
def hoard(P, rnd):
    """A screen of old boards on a wall walk: 2.6 long, 2.3 high, 0.2 deep. Every third board takes the tint."""
    for i, x in enumerate(np.linspace(-1.2, 1.2, 12)):
        h = 2.3 + rnd.near(-.02, .06); c = PAINT(.95) if i % 3 == 1 else shade((CREAM, GOLD, GREY)[int(rnd.integers(3))], rnd.near(.95, .15)); plank(P, (x + rnd.near(0, .008), .03, .02), (x + rnd.near(0, .012), h, .02), .205, .035, rnd, c, 'peeling' if i % 3 == 1 or rnd.random() < .5 else 'timber', (0, 0, 1))
    for y in (.4, 1.25, 2.0): beam(P, (-1.3, y, -.05), (1.3, y + rnd.near(0, .02), -.05), .06, .13, rnd, OAK, (0, 0, 1))
    for x in (-1.18, 1.18): beam(P, (x, 0, -.06), (x, 2.42, -.06), .12, .11, rnd, OAK, (1, 0, 0)); [lathe(P, 'painted', x, .04, [(.014, y), (.014, y + .015)], hexa(0x2c2622), 6) for y in (.4, 1.25, 2.0)]
    beam(P, (-1.1, .45, -.03), (1.1, 1.2, -.03), .05, .1, rnd, shade(OAK, .9), (0, 0, 1))


@kit
def bunk(P, rnd):
    """A camp bed: 1.9 by 0.75."""
    for x in (-.8, .8): beam(P, (x, 0, -.34), (x, .42, .34), .04, .04, rnd, GOLD); beam(P, (x, 0, .34), (x, .42, -.34), .04, .04, rnd, GOLD)
    for z in (-.36, .36): beam(P, (-.95, .42, z), (.95, .42, z), .04, .04, rnd, GOLD)
    g = np.array([[(x, .43 - .05 * math.sin((z + .36) / .72 * math.pi), z) for x in np.linspace(-.93, .93, 9)] for z in np.linspace(.36, -.36, 6)]); sheet(P, 'canvas', g, col=hexa(0x7d8456)); sack(P, -.7, .47, 0, .3, .12, .5, rnd, 0, hexa(0xe0d8c0)); g2 = g[:, 4:] + [0, .035, 0]; sheet(P, 'canvas', g2, col=PAINT())


def main():
    os.makedirs(OUT, exist_ok=True); table = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'shared', 'maps', 'stormbreak.pieces.json'); placed = {p['name']: p for p in (json.load(open(table)) if os.path.exists(table) else [])}
    for name, fn in PIECES.items():
        if ONLY and name not in ONLY: continue
        P = Piece('sb_' + name); fn(P, Rnd(sum(map(ord, name)) * 7 + 1)); lo, hi = P.bounds(); at = np.round((lo + hi) / 2, 2); at[1] = round(float(lo[1]), 2); P.write(f'{OUT}/sb_{name}.glb', at); placed['sb_' + name] = dict(name='sb_' + name, at=at.tolist()); print(f'{name:14} {P.tris:7} triangles  {len(P.parts)} surfaces  {np.round(hi - lo, 1).tolist()}')
    for name, fn in KIT.items():
        if ONLY and name not in ONLY: continue
        P = Piece('sb_' + name); fn(P, Rnd(sum(map(ord, name)) * 7 + 1)); lo, hi = P.bounds(); P.write(f'{OUT}/sb_{name}.glb', np.zeros(3)); print(f'{name:14} {P.tris:7} triangles  {len(P.parts)} surfaces  {np.round(hi - lo, 2).tolist()}')
    keep = {'sb_' + n for n in PIECES}; json.dump([placed[k] for k in sorted(placed) if k in keep], open(table, 'w'), separators=(',', ':')); print('total', sum(1 for _ in placed))


main()
