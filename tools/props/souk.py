"""What a desert town is put together from: lime plaster, arches of two stones, blue doors, star tiles, roof beams, lattice bays. medina.py puts them where the plan says."""
import math

import numpy as np

from shapes import *  # noqa: F403

LIME, SAND, ROSY, CREAM, BRICK = (1, 1, 1, 0), (1, .97, .93, 0), (1, .84, .74, 0), hexa(0xf6ead2), (.78, .36, .26, 0)
DOOR, WOOD, DARKWOOD, IRON, BRASS = hexa(0x2a6796), hexa(0x8a5f3c), hexa(0x5a3c26), hexa(0x24211f), hexa(0xb98a3a)
G = {}


def lie(g):
    """Takes the lie of the land from the plan."""
    G.update(g); G['H'] = np.array(g['h']).reshape(g['nz'], g['nx'])


def ground(x, z):
    x, z = np.asarray(x, float), np.asarray(z, float); fx, fz = (x - G['x0']) / G['step'], (z - G['z0']) / G['step']; i, j = np.clip(np.floor(fx).astype(int), 0, G['nx'] - 2), np.clip(np.floor(fz).astype(int), 0, G['nz'] - 2); u, v = fx - i, fz - j
    h = G['H']; return h[j, i] * (1 - u) * (1 - v) + h[j, i + 1] * u * (1 - v) + h[j + 1, i] * (1 - u) * v + h[j + 1, i + 1] * u * v


def limed(tone, dust=1.0, foot=None):
    """Plaster by age: clouds of lighter and darker coats, dust and splashes at the foot."""
    tone = np.array(tone, float)
    def f(q):
        q = np.asarray(q); n, m = fbm(q * .3 + 5, 3), fbm(q * 1.3 + 9, 2); lift = q[:, 1] - (ground(q[:, 0], q[:, 2]) if foot is None else foot); low = np.clip(1 - (lift + m * .3) / .8, 0, 1) ** 1.5 * dust
        c = np.tile(tone, (len(q), 1)); c[:, :3] *= (.93 + .09 * n + .05 * m)[:, None]; c[:, :3] *= 1 - low[:, None] * (1 - np.array([.74, .62, .5])) * .75; return c
    return f


def skin(P, mat, g, want, col=LIME, two=False):
    """A sheet through a grid of points that looks the way of `want`."""
    g = np.asarray(g, float); i, j = min(1, g.shape[0] - 1), min(1, g.shape[1] - 1); n = np.cross(g[0, j] - g[0, 0], g[i, 0] - g[0, 0]); c = col(g.reshape(-1, 3)).reshape(*g.shape[:2], 4) if callable(col) else col
    nor = np.broadcast_to(unit(np.asarray(want, float)), g.shape); sheet(P, mat, g, boxuv(g, nor, TILE.get(mat, 1)), c, flip=float(np.dot(n, want)) < 0, two=two)


def slab(P, mat, lo, hi, col=LIME, skip=(), m=None):
    """A box with sharp edges, for the many small things nobody looks at from close by."""
    lo, hi = np.minimum(lo, hi).astype(float), np.maximum(lo, hi).astype(float); pos, nor, uv, idx = [], [], [], []
    for ax in range(3):
        u, v = [i for i in range(3) if i != ax]
        for s in (-1, 1):
            if (ax, s) in skip: continue
            n = np.zeros(3); n[ax] = s; q = np.zeros((4, 3)); q[:, ax] = hi[ax] if s > 0 else lo[ax]; q[:, u] = [lo[u], hi[u], hi[u], lo[u]]; q[:, v] = [lo[v], lo[v], hi[v], hi[v]]; b = len(pos)
            pos += list(q); nor += [n] * 4; uv += list(boxuv(q, np.tile(n, (4, 1)), TILE.get(mat, 1))); t = [(b, b + 1, b + 2), (b, b + 2, b + 3)]; idx += t if np.dot(np.cross(q[1] - q[0], q[2] - q[0]), n) > 0 else [(a, d, c) for a, c, d in t]
    pos, nor = np.array(pos), np.array(nor)
    if m is not None: pos = pos @ m[:, :3].T + m[:, 3]; nor = nor @ m[:, :3].T
    P.add(mat, pos, nor, uv, col, idx)


def put(place, a0, a1, y0, y1, p, out, d0, d1):
    """Two corners of a box on a wall: from d0 to d1 out of its face at p."""
    return place(a0, y0, p + out * d0), place(a1, y1, p + out * d1)


def lump(P, mat, x0, y0, z0, x1, y1, z1, col=LIME, ch=.035, tone=None):
    """A plain solid of plaster: soft edges, dust at its foot."""
    n = Piece('x'); block(n, mat, (x0, y0, z0), (x1, y1, z1), col, ch); q = n.parts[mat]; pos = q['pos'][0]; c = (tone or limed(col))(pos); P.add(mat, pos, q['nor'][0], q['uv'][0], c, q['idx'][0])


# ---- Floors and ceilings ----
def paved(P, mat, x0, z0, x1, z1, y, tone=LIME, step=1.1):
    x0, x1, z0, z1 = min(x0, x1), max(x0, x1), min(z0, z1), max(z0, z1); xs, zs = np.linspace(x0, x1, max(1, math.ceil((x1 - x0) / step)) + 1), np.linspace(z0, z1, max(1, math.ceil((z1 - z0) / step)) + 1); g = np.array([[(x, y + .008, z) for x in xs] for z in zs]); q = g.reshape(-1, 3)
    # Paler where people walk, dusty toward the walls.
    rim_ = np.minimum.reduce([q[:, 0] - x0, x1 - q[:, 0], q[:, 2] - z0, z1 - q[:, 2]]); k = .84 + .16 * np.clip(rim_ / 1.2, 0, 1) + .07 * fbm(q * .8 + 2, 2); c = np.tile(np.r_[tone[:3], 0.0], (len(q), 1)); c[:, :3] *= k[:, None]; skin(P, mat, g, (0, 1, 0), c.reshape(*g.shape[:2], 4))


def under(P, mat, x0, z0, x1, z1, y, tone): xs, zs = np.linspace(x0, x1, max(2, round((x1 - x0) / 1.4) + 1)), np.linspace(z0, z1, max(2, round((z1 - z0) / 1.4) + 1)); skin(P, mat, [[(x, y - .004, z) for x in xs] for z in zs], (0, -1, 0), tone)
def ceiling(P, x0, z0, x1, z1, y, rnd, along, fine=False):
    """Plaster between round beams, or planed ones."""
    under(P, 'plaster', x0, z0, x1, z1, y, hexa(0xe8d6b8)); lo, hi = (x0, x1) if along == 'z' else (z0, z1); n = max(2, round((hi - lo) / .82)); c = shade(DARKWOOD, 1.1)
    for i in range(n):
        t = lo + (hi - lo) * (i + .5) / n; a, b = ((t, y - .07, z0), (t, y - .07, z1)) if along == 'z' else ((x0, y - .07, t), (x1, y - .07, t))
        if fine: beam(P, a, b, .15, .17, rnd, shade(c, rnd.near(1, .1)))
        else: tube(P, 'timber', [a, b], rnd.near(.085, .012), shade(c, rnd.near(1.1, .15)), 8, False)


def vault(P, x0, x1, z0, z1, y, rnd):
    """The passage under the gate: a barrel of plaster on ribs."""
    n = 14; arc = lambda t: ((x0 + x1) / 2 + (x1 - x0) / 2 * math.cos(t), y - .75 + .74 * math.sin(t)); zs = np.linspace(z0, z1, 9)
    ts = np.linspace(math.pi, 0, n + 1); g = np.array([[(*arc(t), z) for t in ts] for z in zs]); skin(P, 'plaster', g, (0, -1, 0), hexa(0xe8cfa4))
    for z in (z0 + 1.6, (z0 + z1) / 2, z1 - 1.6):
        for t0, t1 in zip(ts, ts[1:]):
            (xa, ya), (xb, yb) = arc(t0), arc(t1); m = frame(((xa + xb) / 2, (ya + yb) / 2 - .04, z), (xb - xa, yb - ya, 0)); L = math.hypot(xb - xa, yb - ya) / 2; block(P, 'sandstone', (-L - .01, -.09, -.17), (L + .01, .09, .17), shade(LIME, rnd.near(.93, .07)), .015, m, uvshift=rnd.random(2))


# ---- Openings ----
def outline(h, grow=0.0):
    """The edge of an opening as points (a, y), `grow` metres outside of it, from one foot to the other."""
    r = h.get('arch') or 0; mid, half, spring = (h['a0'] + h['a1']) / 2, (h['a1'] - h['a0']) / 2, h['y1'] - r
    if not r: return [(h['a0'] - grow, h['y0']), (h['a0'] - grow, h['y1'] + grow), (h['a1'] + grow, h['y1'] + grow), (h['a1'] + grow, h['y0'])]
    return [(h['a0'] - grow, h['y0'])] + [(mid - (half + grow) * math.cos(t), spring + (r + grow) * math.sin(t)) for t in np.linspace(0, math.pi, 15)] + [(h['a1'] + grow, h['y0'])]


def rim(P, place, h, p, out, wide=.2, thick=.035, mat='plaster', col=LIME, sill=False):
    """A raised band around an opening."""
    a, b = outline(h), outline(h, wide); c = ((h['a0'] + h['a1']) / 2, (h['y0'] + h['y1']) / 2); face = place(0, 0, out) - place(0, 0, 0)
    for (a0, a1, b0, b1) in zip(a, a[1:], b, b[1:]):
        f = lambda q, d: place(q[0], q[1], p + out * d); skin(P, mat, [[f(a0, thick), f(a1, thick)], [f(b0, thick), f(b1, thick)]], face, col); mid = ((b0[0] + b1[0]) / 2, (b0[1] + b1[1]) / 2); o = unit(place(mid[0] - c[0], mid[1] - c[1], 0) - place(0, 0, 0))
        e = place(b1[0] - b0[0], b1[1] - b0[1], 0) - place(0, 0, 0); n = np.cross(e, face); n = n if np.dot(n, o) > 0 else -n; skin(P, mat, [[f(b0, 0), f(b1, 0)], [f(b0, thick), f(b1, thick)]], n, col); skin(P, mat, [[f(a0, 0), f(a1, 0)], [f(a0, thick), f(a1, thick)]], -n, col)
    if sill: lo, hi = put(place, h['a0'] - wide - .06, h['a1'] + wide + .06, h['y0'] - .1, h['y0'], p, out, -.04, .13); block(P, 'sandstone', lo, hi, LIME, .015)


def leaf(P, place, a0, a1, y0, y1, p, out, off, rnd, col, studs=True, slats=False):
    """One wing of a door or a shutter, flat before a wall: boards, rails across, nails."""
    face = place(0, 0, out) - place(0, 0, 0); a0, a1 = min(a0, a1), max(a0, a1); n = max(2, round((a1 - a0) / .21)); w = (a1 - a0) / n
    for i in range(n): a = a0 + (i + .5) * w; plank(P, place(a, y0 + .012, p + out * (off + .016)), place(a, y1, p + out * (off + .016)), w - .006, .03, rnd, shade(col, rnd.near(1, .1)), up=face, hide=-1)
    rails = (y0 + .16, (y0 + y1) / 2, y1 - .16) if not slats else np.arange(y0 + .1, y1 - .04, .13)
    for y in rails: plank(P, place(a0 + .015, y, p + out * (off + .046)), place(a1 - .015, y, p + out * (off + .046)), .085 if slats else .14, .026, rnd, shade(col, rnd.near(.93, .07)), up=face, hide=-1)
    if studs:
        for y in rails:
            for a in np.linspace(a0 + .1, a1 - .1, n): lo, hi = put(place, a - .018, a + .018, y - .018, y + .018, p, out, off + .055, off + .078); slab(P, 'painted', lo, hi, IRON)


def doors(P, place, h, p, out, rnd, col, room=(-1e9, 1e9)):
    """Both wings of a door, thrown open against the wall inside. A wing that finds no room there is missing."""
    half = (h['a1'] - h['a0']) / 2; top = h['y1'] - (h.get('arch') or 0) * .55
    for a0, a1 in ((h['a0'] - half - .05, h['a0'] - .05), (h['a1'] + .05, h['a1'] + half + .05)):
        if a0 > room[0] and a1 < room[1]: leaf(P, place, a0, a1, h['y0'] + .02, top, p, out, .035, rnd, col)


def shutters(P, place, h, p, out, rnd, col, room=(-1e9, 1e9), off=.03):
    half = (h['a1'] - h['a0']) / 2
    for a0, a1 in ((h['a0'] - half - .2, h['a0'] - .2), (h['a1'] + .2, h['a1'] + half + .2)):
        if a0 > room[0] and a1 < room[1]: leaf(P, place, a0, a1, h['y0'], h['y1'], p, out, off, rnd, col, studs=False, slats=True)


# ---- On walls ----
def free(w, y0, y1, gap=.0):
    """Where along a wall nothing opens between two heights."""
    out, at = [], w['a0']
    for h in sorted(w['holes'], key=lambda h: h['a0']):
        if h['y1'] < y0 + .02 or h['y0'] > y1 - .02: continue
        if h['a0'] - gap > at: out.append((at, h['a0'] - gap))
        at = h['a1'] + gap
    if w['a1'] > at: out.append((at, w['a1']))
    return out


def banded(P, place, w, p, out, y0, y1, mat, col, cap=False, gap=.0):
    """A painted or tiled band along the foot of a wall."""
    face = place(0, 0, out) - place(0, 0, 0)
    for a0, a1 in free(w, y0, y1, gap):
        if a1 - a0 < .06: continue
        n = max(1, math.ceil((a1 - a0) / 1.2)); xs = np.linspace(a0, a1, n + 1); tone = limed(col, .8) if mat == 'plaster' else col; d = .026; skin(P, mat, [[place(a, y, p + out * d) for a in xs] for y in (y0, (y0 + y1) / 2, y1)], face, tone)
        skin(P, mat, [[place(a, y1, p + out * e) for a in xs] for e in (0, d)], (0, 1, 0), col)
        for a, s in ((a0, -1), (a1, 1)): skin(P, mat, [[place(a, y, p), place(a, y, p + out * d)] for y in (y0, y1)], place(s, 0, 0) - place(0, 0, 0), col)
        if cap: lo, hi = put(place, a0, a1, y1, y1 + .07, p, out, 0, .05); block(P, 'sandstone', lo, hi, LIME, .012)


def moulding(P, place, a0, a1, y, p, out, big=1.0, col=LIME):
    for h0, h1, d in ((0, .09, .05), (.09, .17, .1), (.17, .28, .15)): lo, hi = put(place, a0 - d * .6 * big, a1 + d * .6 * big, y + h0 * big, y + h1 * big, p, out, 0, d * big); block(P, 'sandstone', lo, hi, col, .014)


def teeth(P, place, a0, a1, y, p, out):
    for a in np.arange(a0 + .1, a1, .3): lo, hi = put(place, a, a + .15, y, y + .14, p, out, 0, .11); slab(P, 'plaster', lo, hi, CREAM)


def tiled(P, place, a0, a1, y0, y1, p, out, d=.03):
    lo, hi = put(place, a0, a1, y0, y1, p, out, 0, d); slab(P, 'zellij', lo, hi)


def frame_(P, place, a0, a1, y0, y1, p, out, w=.12, mat='sandstone', col=LIME, d=.07):
    for b in ((a0 - w, a1 + w, y0 - w, y0), (a0 - w, a1 + w, y1, y1 + w), (a0 - w, a0, y0, y1), (a1, a1 + w, y0, y1)): lo, hi = put(place, *b, p, out, 0, d); block(P, mat, lo, hi, col, .012)


def stubs(P, place, a0, a1, p, out, y, rnd):
    """Ends of roof beams that stick out of a wall."""
    n = max(2, round((a1 - a0) / .72))
    for i in range(n + 1): a = a0 + (a1 - a0) * i / n + rnd.near(0, .03); l = rnd.near(.3, .06); tube(P, 'timber', [place(a, y, p - out * .02), place(a, y + rnd.near(0, .012), p + out * l)], rnd.near(.066, .01), shade(WOOD, rnd.near(.8, .15)), 7)


def crown(P, along, a0, a1, p0, p1, y, tone, mat='stucco'):
    """Stepped merlons on a wall."""
    place = straight(along); n = max(1, round((a1 - a0) / .98)); w = (a1 - a0) / n; p0, p1 = min(p0, p1), max(p0, p1); c = np.array(tone, float); lo, hi = place(a0, y - .02, p0 - .03), place(a1, y + .1, p1 + .03); block(P, mat, lo, hi, shade(c, .96), .02)
    for i in range(n):
        m = a0 + (i + .5) * w; k = shade(c, .93 + .1 * ((i * 7) % 5) / 5)
        for half, h0, h1 in ((.36, .1, .34), (.23, .34, .54), (.1, .54, .72)): slab(P, mat, place(m - half, y + h0, p0), place(m + half, y + h1, p1), k, ((1, -1),))


def pilaster(P, a, rnd, tone=SAND):
    """A buttress that leans on its wall."""
    place = straight(a['along']); w = a['w'] / 2; steps = ((0, .5, .42), (.5, .8, .28), (.8, 1, .15)); h = a['h']
    for t0, t1, d in steps: lo, hi = put(place, a['a'] - w, a['a'] + w, a['y'] + h * t0 - (.6 if not t0 else 0), a['y'] + h * t1, a['p'], a['out'], -.05, d); lump(P, 'stucco', *np.minimum(lo, hi), *np.maximum(lo, hi), tone)


def house(P, w, rnd, centre, out, inside, band=None, door=DOOR, y1=None, tiles=False, dust=1.0):
    """The wall of a house: weathered outside, washed inside, with frames, doors, shutters and a painted foot."""
    place = straight(w['along']); mid = (w['p0'] + w['p1']) / 2; inn = 1 if (centre[1] if w['along'] == 'x' else centre[0]) > mid else 0; P0 = [w['p0'], w['p1']]; O = [-1, 1]; o = 1 - inn; y = y1 or w['y1']
    args = (straight(w['along']), w['a0'], w['a1'], w['y0'], y, w['p0'], w['p1'], w['holes']); wall(P, out[0], *args, rough=.014, col=limed(out[1], dust), faces=(o == 0, o == 1)); wall(P, inside[0], *args, rough=.006, col=limed(inside[1], .5), faces=(inn == 0, inn == 1), reveals=False, top=False, ends=(False, False))
    foot = min([h['y0'] for h in w['holes'] if h['y1'] - h['y0'] > 2.2] or [1.2])
    if band is not None: banded(P, place, w, P0[o], O[o], max(foot, .2) if w['a1'] - w['a0'] < 99 else 0, foot + 1.0, 'plaster', band, gap=.2)
    # The walls along x run the whole length of a house: inside, their foot ends within the side walls, or it shows outside.
    if w['along'] == 'x': w = {**w, 'a0': w['a0'] + .1, 'a1': w['a1'] - .1}
    banded(P, place, w, P0[inn], O[inn], foot, foot + (1.25 if tiles else .95), 'zellij' if tiles else 'plaster', LIME if tiles else hexa(0x7aa0a4), cap=tiles, gap=.0)
    for h in w['holes']:
        isdoor = h['y1'] - h['y0'] > 2.2; rim(P, place, h, P0[o], O[o], .2 if isdoor else .16, .045, 'sandstone' if tiles else 'plaster', LIME if tiles else CREAM, sill=not isdoor)
        if isdoor: doors(P, place, h, P0[inn], O[inn], rnd, door, (w['a0'] + .05, w['a1'] - .05))
        else: shutters(P, place, h, P0[o], O[o], rnd, door, (w['a0'] + .05, w['a1'] - .05))


def bay(P, a, rnd):
    """A window of lattice that stands out over the street on brackets."""
    place = straight(a['along']); p, o, m, y, w, h, d = a['p'], a['out'], a['a'], a['y'], a['w'] / 2, a['h'], a['d']; at = lambda a0, a1, y0, y1, d0, d1: put(place, a0, a1, y0, y1, p, o, d0, d1); c = shade(WOOD, .8)
    for f in (-w + .12, w - .12): lo, hi = at(m + f - .06, m + f + .06, y - .34, y, 0, d - .1); slab(P, 'timber', lo, hi, c); lo, hi = at(m + f - .06, m + f + .06, y - .6, y - .3, 0, .2); slab(P, 'timber', lo, hi, c)
    for y0, y1, g in ((y, y + .12, .03), (y + h - .12, y + h, .05), (y + .74, y + .8, .0)): lo, hi = at(m - w - g, m + w + g, y0, y1, 0, d + g); block(P, 'timber', lo, hi, c, .012)
    lo, hi = at(m - w + .03, m + w - .03, y + .1, y + h - .1, 0, d - .05); slab(P, 'timber', lo, hi, hexa(0x140d08))
    lo, hi = at(m - w, m + w, y + .1, y + .74, 0, d); slab(P, 'timber', lo, hi, shade(c, 1.1))
    for f in np.linspace(-w, w - .07, 4): lo, hi = at(m + f, m + f + .07, y + .1, y + h - .1, d - .06, d + .012); slab(P, 'timber', lo, hi, c)
    for f in np.arange(-w + .1, w - .05, .105): lo, hi = at(m + f, m + f + .03, y + .8, y + h - .12, d - .035, d - .012); slab(P, 'timber', lo, hi, c, ((1, -1), (1, 1)))
    for v in np.arange(y + .88, y + h - .14, .105): lo, hi = at(m - w, m + w, v, v + .03, d - .02, d + .004); slab(P, 'timber', lo, hi, shade(c, 1.15))
    for s in (-1, 1):
        for f in np.arange(.08, d - .05, .105): lo, hi = at(m + s * w - .012, m + s * w + .012, y + .8, y + h - .12, f, f + .03); slab(P, 'timber', lo, hi, c)
        for v in np.arange(y + .88, y + h - .14, .105): lo, hi = at(m + s * w - .016, m + s * w + .016, v, v + .03, 0, d); slab(P, 'timber', lo, hi, shade(c, 1.15))


def parapet(P, a, rnd, mat, tone):
    """A low wall on a roof, rounded by many coats, with a cap."""
    place = straight(a['along']); at, spans = a['a0'], []
    for g0, g1 in a['gaps']:
        if g0 > at: spans.append((at, g0, a['high']))
        if a['low'] > 0: spans.append((g0, g1, a['low']))
        at = g1
    if a['a1'] > at: spans.append((at, a['a1'], a['high']))
    for s0, s1, h in spans:
        lo, hi = place(s0, a['y'], a['p0']), place(s1, a['y'] + h - .07, a['p1']); lump(P, mat, *lo, *hi, tone, tone=limed(tone, .4, a['y'])); lo, hi = place(s0 - .02, a['y'] + h - .08, a['p0'] - .035), place(s1 + .02, a['y'] + h, a['p1'] + .035); block(P, 'sandstone', lo, hi, LIME, .02)


def flight(P, a, rnd, mat, tone, riser):
    """Steps of cut stone with tiles on their fronts, between cheeks of plaster."""
    k = a['kind']; x0, x1, z0, z1, y0, y1 = (a[c] for c in ('x0', 'x1', 'z0', 'z1', 'y0', 'y1')); n = max(3, round((y1 - y0) / .18)); along = k < 3; lo, hi = (x0, x1) if along else (z0, z1); w0, w1 = (z0, z1) if along else (x0, x1); up = k in (1, 3)
    at = lambda t: lo + (hi - lo) * t if up else hi - (hi - lo) * t
    pt = (lambda l, y, w: vec(l, y, w)) if along else (lambda l, y, w: vec(w, y, l)); back = pt(-1 if up else 1, 0, 0)
    for i in range(n):
        y, b0, b1 = y0 + (y1 - y0) * (i + .72) / n, at(i / n), at(min(1, (i + 1) / n + .03)); e = w0
        while e < w1 - .01:
            l = min(rnd.near(1.2, .3), w1 - e); l = w1 - e if w1 - e - l < .5 else l; block(P, 'sandstone', pt(b0 + (-.03 if up else .03), y - .055, e + .002), pt(b1, y + rnd.near(0, .004), e + l - .002), shade(LIME, rnd.near(.95, .08)), .012, uvshift=rnd.random(2)); e += l
        ys = (y - (y1 - y0) / n - .05 if i else y0 - .3, y - .05); ws = np.linspace(w0, w1, max(2, round((w1 - w0) / 1.2) + 1)); skin(P, riser, [[pt(b0, v, w) for w in ws] for v in ys], back)
    m = max(2, round((hi - lo) / .9)); ls = np.linspace(0, 1, m + 1)
    for w, s in ((w0, -1), (w1, 1)):
        base = lambda t: float(ground(*pt(at(t), 0, w)[[0, 2]])) - .5 if y0 < 3 else y0 - .2
        skin(P, mat, [[pt(at(t), min(base(t), y0 + (y1 - y0) * t - .1) * (1 - r) + (y0 + (y1 - y0) * t - .015) * r, w + s * .004) for t in ls] for r in np.linspace(0, 1, 5)], pt(0, 0, s), limed(tone))
    skin(P, mat, [[pt(at(1) + (.002 if up else -.002), v, w) for w in np.linspace(w0, w1, 3)] for v in np.linspace(y0 - .4, y1 - .05, 4)], -back, limed(tone))


def timbers(P, x0, x1, z0, z1, y, rnd):
    """The roof of a market street: beams from wall to wall, laths over them, mats of reed with holes where the sun falls through."""
    c = shade(WOOD, .75); n = max(2, round((x1 - x0) / 1.9))
    for i in range(n + 1): x = x0 + (x1 - x0) * i / n; x = min(max(x, x0 + .12), x1 - .12); beam(P, (x, y + .1, z0 + .02), (x, y + .1, z1 + .2), .15, .2, rnd, shade(c, rnd.near(1, .12)))
    for z in (-3.3, .9): beam(P, (x0, y - .09, z), (x1, y - .09, z), .2, .22, rnd, shade(c, .9))
    m = round((z1 - z0) / .5)
    for j in range(m + 1): z = z0 + .1 + (z1 - z0 - .1) * j / m; plank(P, (x0 + .05, y + .235, z), (x1 - .05, y + .235, z), .07, .05, rnd, shade(c, rnd.near(1.15, .2)))
    k = max(2, round((x1 - x0) / 1.5))
    for i in range(k):
        for j in range(5):
            # Two of seven mats are gone.
            if (i * 3 + j * 5) % 7 in (1, 4): continue
            a0, a1 = x0 + (x1 - x0) * i / k + .03, x0 + (x1 - x0) * (i + 1) / k - .03; b0, b1 = z0 + (z1 - z0) * j / 5 + .02, z0 + (z1 - z0) * (j + 1) / 5 + rnd.near(-.02, .1); lift = y + .275 + rnd.random() * .02; xs = np.linspace(a0, a1, 4); zs = np.linspace(b0, b1, 5); g = np.array([[(x, lift + .02 * math.sin(x * 5 + z * 7) + (.09 * max(0, (z - b1 + .3) / .3) if (i + j) % 3 == 0 else 0), z) for x in xs] for z in zs]); sheet(P, 'thatch', g, boxuv(g, np.broadcast_to(vec(0, 1, 0), g.shape), 1.6), shade((1.0, .92, .78, 0), rnd.near(.85, .12)), flip=float(np.cross(g[0, 1] - g[0, 0], g[1, 0] - g[0, 0])[1]) < 0, two=True)


# ---- Lumps the plan names ----
def _box(a): return tuple(float(a[k]) for k in ('x0', 'y0', 'z0', 'x1', 'y1', 'z1'))
def _low(x0, z0, x1, z1, y0): return max(y0, float(min(ground(x, z) for x in (x0, x1) for z in (z0, z1))) - .25)


def capped(P, a, rnd, mat='stucco', tone=SAND):
    """A low wall with a stone on top."""
    x0, y0, z0, x1, y1, z1 = _box(a); lump(P, mat, x0 + .03, _low(x0, z0, x1, z1, y0), z0 + .03, x1 - .03, y1 - .07, z1 - .03, tone); long = x1 - x0 > z1 - z0; at, end = (x0, x1) if long else (z0, z1)
    while at < end - .01:
        l = min(rnd.near(.9, .2), end - at); l = end - at if end - at - l < .4 else l; lo, hi = ((at + .003, y1 - .075, z0), (at + l - .003, y1, z1)) if long else ((x0, y1 - .075, at + .003), (x1, y1, at + l - .003)); block(P, 'sandstone', lo, hi, shade(LIME, rnd.near(.96, .08)), .016, uvshift=rnd.random(2)); at += l


def planter(P, a, rnd):
    """A bed of plaster with a band of tiles, full of earth."""
    x0, y0, z0, x1, y1, z1 = _box(a); y0 = _low(x0, z0, x1, z1, y0); lump(P, 'plaster', x0 + .04, y0, z0 + .04, x1 - .04, y1 - .1, z1 - .04, CREAM); top = y1 - .1
    for along, p, o, b0, b1 in (('x', z0 + .04, -1, x0 + .04, x1 - .04), ('x', z1 - .04, 1, x0 + .04, x1 - .04), ('z', x0 + .04, -1, z0 + .04, z1 - .04), ('z', x1 - .04, 1, z0 + .04, z1 - .04)): tiled(P, straight(along), b0, b1, top - .44, top - .08, p, o, .02)
    for lo, hi in (((x0, top, z0), (x1, y1, z0 + .22)), ((x0, top, z1 - .22), (x1, y1, z1)), ((x0, top, z0 + .22), (x0 + .22, y1, z1 - .22)), ((x1 - .22, top, z0 + .22), (x1, y1, z1 - .22))): block(P, 'sandstone', lo, hi, LIME, .02, uvshift=rnd.random(2))
    paved(P, 'dirt', x0 + .2, z0 + .2, x1 - .2, z1 - .2, y1 - .06, (.62, .55, .5, 0), .5)


def screen(P, a, rnd):
    """A wall pierced by stars on paper, whole in truth: panels of tile between pilasters."""
    x0, y0, z0, x1, y1, z1 = _box(a); y0 = _low(x0, z0, x1, z1, y0); lump(P, 'plaster', x0 + .05, y0, z0 + .05, x1 - .05, y1 - .1, z1 - .05, hexa(0xeed8b4)); block(P, 'sandstone', (x0, y1 - .11, z0), (x1, y1, z1), LIME, .025); long = x1 - x0 > z1 - z0; b0, b1 = (x0, x1) if long else (z0, z1); along = 'x' if long else 'z'; n = max(1, round((b1 - b0) / 1.5)); w = (b1 - b0) / n; floor = y0 + .25
    for p, o in (((z0 if long else x0) + .05, -1), ((z1 if long else x1) - .05, 1)):
        for i in range(n): m = b0 + (i + .5) * w; tiled(P, straight(along), m - w * .32, m + w * .32, floor + .55, y1 - .42, p, o, .015); frame_(P, straight(along), m - w * .32, m + w * .32, floor + .55, y1 - .42, p, o, .07, d=.035)


def counter(P, a, rnd):
    """A market counter: boards, a cloth over its front, a top that sticks out."""
    x0, y0, z0, x1, y1, z1 = _box(a); y0 = _low(x0, z0, x1, z1, y0); long = x1 - x0 > z1 - z0; n = round((x1 - x0) / .2) if long else round((z1 - z0) / .2); tone = [hexa(h) for h in (0xb5392c, 0x2a6f9c, 0xd59a34, 0x2f8a76, 0xe9dcc0)]; c = tone[int(rnd.integers(5))]
    slab(P, 'timber', (x0 + .1, y0, z0 + .1), (x1 - .1, y1 - .05, z1 - .1), shade(WOOD, .8)); block(P, 'timber', (x0, y1 - .06, z0), (x1, y1, z1), shade(WOOD, 1.1), .012)
    for along, p, o, b0, b1 in (('x', z0 + .1, -1, x0 + .04, x1 - .04), ('x', z1 - .1, 1, x0 + .04, x1 - .04), ('z', x0 + .1, -1, z0 + .04, z1 - .04), ('z', x1 - .1, 1, z0 + .04, z1 - .04)):
        place = straight(along); m = max(4, round((b1 - b0) / .16)); w = (b1 - b0) / m; full = (along == 'x') == long
        if not full: continue
        # Cloth in folds, in two colours.
        for s in range(0, m, 2):
            xs = np.linspace(b0 + s * w, min(b1, b0 + (s + 2) * w), 5); g = [[place(q, v, p + o * (.045 + .022 * math.sin(q * 19 + v))) for q in xs] for v in (y0 + .3 + .02 * (s % 4), (y0 + y1) / 2, y1 - .06)]; skin(P, 'canvas', g, place(0, 0, o) - place(0, 0, 0), c if s % 4 else hexa(0xe9dcc0), two=True)


def goods(P, place, a0, a1, y, high, p, out, deep, rnd):
    """A shelf full of what a market sells, `deep` metres into a wall whose face is at p: jars, bolts of cloth, boxes, baskets, cones of spice."""
    hue = [hexa(h) for h in (0xb5392c, 0x2a6f9c, 0xd59a34, 0x2f8a76, 0xe9dcc0, 0x7d3f6b, 0xc06a2c)]; pick = lambda: hue[int(rnd.integers(len(hue)))]; a, kind = a0 + .06, int(rnd.integers(5))
    while a < a1 - .16:
        kind = (kind + 1 + int(rnd.integers(3))) % 5; c = pick()
        if kind == 0:
            for _ in range(3):
                if a > a1 - .2: break
                r = rnd.near(.085, .015); h = min(high * .85, rnd.near(.3, .06)); q = place(a + r, y, p - out * (deep * .45 + rnd.near(0, .04))); lathe(P, 'plaster', q[0], q[2], [(r * .6, q[1]), (r, q[1] + h * .35), (r * .95, q[1] + h * .6), (r * .5, q[1] + h * .85), (r * .62, q[1] + h), (.01, q[1] + h * .97)], shade(c, .95), 9); a += r * 2 + .03
        elif kind == 1:
            w, k = rnd.near(.36, .06), y
            while k < y + high * .8: t = rnd.near(.07, .02); lo, hi = put(place, a, min(a + w, a1), k, k + t - .006, p, -out, deep * rnd.near(.12, .06), deep * .85); slab(P, 'canvas', lo, hi, shade(pick(), rnd.near(1, .1))); k += t
            a += w + .04
        elif kind == 2:
            w, h = rnd.near(.3, .06), min(high * .8, rnd.near(.26, .06)); lo, hi = put(place, a, min(a + w, a1), y, y + h, p, -out, deep * .2, deep * .9); slab(P, 'timber', lo, hi, shade(WOOD, rnd.near(1.2, .3))); lo, hi = put(place, a + .04, min(a + w, a1) - .04, y + h * .25, y + h * .7, p, -out, deep * .17, deep * .2); slab(P, 'painted', lo, hi, c); a += w + .04
        elif kind == 3:
            r = .15
            if a + 2 * r > a1: break
            q = place(a + r, y, p - out * deep * .5); lathe(P, 'timber', q[0], q[2], [(r * .72, q[1]), (r, q[1] + .15), (r * .9, q[1] + .15)], shade(WOOD, 1.5), 10); lathe(P, 'plaster', q[0], q[2], [(r * .92, q[1] + .13), (r * .45, q[1] + .24), (.01, q[1] + .32)], hexa((0xc4551f, 0xd8a126, 0x8a2f1c, 0x7d8a3a)[int(rnd.integers(4))]), 10); a += r * 2 + .03
        else:
            for _ in range(int(rnd.integers(2, 5))):
                if a > a1 - .1: break
                h = min(high * .8, rnd.near(.3, .1)); lo, hi = put(place, a, a + .055, y, y + h, p, -out, deep * .2, deep * .75); slab(P, 'painted', lo, hi, shade(pick(), .8)); a += .06
            a += .03


def valance(P, place, a0, a1, y, p, out, col, deep=.24):
    """A striped strip of cloth with a scalloped edge, along the edge of a roof."""
    n = max(3, round((a1 - a0) / .3)); w = (a1 - a0) / n
    for i in range(n):
        xs = np.linspace(a0 + i * w, a0 + (i + 1) * w, 5); skin(P, 'canvas', [[place(x, v, p + out * (.03 + .02 * (1 - k) * math.sin(x * 9))) for x, v in ((x, y - k * (deep * .6 + deep * .4 * math.sin(math.pi * (x - xs[0]) / w))) for x in xs)] for k in (0, .5, 1)], place(0, 0, out) - place(0, 0, 0), col if i % 2 else hexa(0xe9dcc0), two=True)


def shop(P, a, rnd):
    """A wooden booth: goods on shelves behind a counter on its two long sides, painted boards on the short ones, a strip of cloth under the roof."""
    x0, y0, z0, x1, y1, z1 = _box(a); y0 = _low(x0, z0, x1, z1, y0); hue = [hexa(h) for h in (0x2f7f86, 0xb0562e, 0x2a6796, 0x8a9a58, 0xc08a34)][int(abs(x0 * 3 + z0 * 7)) % 5]; long = x1 - x0 >= z1 - z0; deep = min(.42, (min(x1 - x0, z1 - z0) - .3) / 2); g = max(y0, float(ground((x0 + x1) / 2, (z0 + z1) / 2))); up, top = g + 1.02, y1 - .14
    core = ((x0 + .1, y0, z0 + .06 + deep), (x1 - .1, y1 - .1, z1 - .06 - deep)) if long else ((x0 + .06 + deep, y0, z0 + .1), (x1 - .06 - deep, y1 - .1, z1 - .1)); slab(P, 'timber', *core, shade(WOOD, .42), ((1, -1),))
    for x in (x0 + .06, x1 - .06):
        for z in (z0 + .06, z1 - .06): beam(P, (x, y0, z), (x, y1 - .1, z), .12, .12, rnd, shade(WOOD, .8), (1, 0, 0))
    block(P, 'timber', (x0 - .02, y1 - .12, z0 - .02), (x1 + .02, y1, z1 + .02), shade(WOOD, .85), .015)
    for along, p, o, b0, b1 in (('x', z0 + .05, -1, x0 + .12, x1 - .12), ('x', z1 - .05, 1, x0 + .12, x1 - .12), ('z', x0 + .05, -1, z0 + .12, z1 - .12), ('z', x1 - .05, 1, z0 + .12, z1 - .12)):
        place = straight(along); look = place(0, 0, o) - place(0, 0, 0); n = max(2, round((b1 - b0) / .19)); w = (b1 - b0) / n; front = (along == 'x') == long
        for i in range(n):
            m = b0 + (i + .5) * w; plank(P, place(m, y0 + .1, p), place(m, up - .03, p), w - .008, .03, rnd, shade(hue if front else WOOD, rnd.near(.95, .15)), up=look, hide=-1)
            if not front: plank(P, place(m, up + .04, p + o * .008), place(m, y1 - .13, p + o * .008), w - .006, .03, rnd, shade(hue, rnd.near(1, .14)), up=look, hide=-1)
        for y in (g + .1, *((up, y1 - .22) if not front else ())): plank(P, place(b0, y, p + o * .025), place(b1, y, p + o * .025), .1, .035, rnd, shade(WOOD, .75), up=look, hide=-1)
        valance(P, place, b0 - .1, b1 + .1, y1 - .02, p, o, shade(hue, 1.05))
        if not front:
            # Carpets for sale hang over a pole across the boards.
            lo, hi = put(place, b0 + .02, b1 - .02, y1 - .37, y1 - .33, p, o, .05, .09); slab(P, 'timber', lo, hi, shade(WOOD, 1.2)); at = b0 + .05
            while at < b1 - .3:
                wide, foot, tone = min(rnd.near(.52, .12), b1 - .05 - at), g + rnd.near(.72, .22), [hexa(h) for h in (0xa83a2c, 0xe3d2a6, 0x28506e, 0xc98a2e, 0x3d6b57)]; k = int(rnd.integers(5)); rows = np.linspace(y1 - .33, foot, 12)
                for r in range(11): skin(P, 'canvas', [[place(x, v, p + o * (.095 + .012 * math.sin(x * 14 + r))) for x in np.linspace(at, at + wide, 4)] for v in rows[r:r + 2]], look, tone[(k + (0, 1, 2, 1, 3, 1, 3, 1, 2, 1, 0)[r]) % 5], two=True)
                at += wide + .05
            continue
        lo, hi = put(place, b0 - .06, b1 + .06, up - .05, up, p, o, -deep, .05); block(P, 'timber', np.minimum(lo, hi), np.maximum(lo, hi), shade(WOOD, 1.1), .01)
        for s in (b0 - .03, b1 + .0): lo, hi = put(place, s, s + .03, up, top, p, o, -deep, -.04); slab(P, 'timber', lo, hi, shade(WOOD, .6))
        shelf = up + (top - up) * .52; lo, hi = put(place, b0, b1, shelf - .03, shelf, p, o, -deep, -deep * .28); slab(P, 'timber', lo, hi, shade(WOOD, .95)); goods(P, place, b0, b1, up, shelf - up - .06, p, o, deep, rnd); goods(P, place, b0, b1, shelf, top - shelf - .12, p - o * deep * .28, o, deep * .7, rnd)


def desk(P, a, rnd):
    """A counter indoors: panels, a stone on top."""
    x0, y0, z0, x1, y1, z1 = _box(a); y0 = _low(x0, z0, x1, z1, y0); c = shade(WOOD, .7); block(P, 'timber', (x0 + .05, y0, z0 + .05), (x1 - .05, y1 - .05, z1 - .05), c, .01); block(P, 'sandstone', (x0, y1 - .055, z0), (x1, y1, z1), shade(LIME, 1), .014); slab(P, 'timber', (x0 + .02, y0, z0 + .02), (x1 - .02, y0 + .28, z1 - .02), shade(c, .8))
    for along, p, o, b0, b1 in (('x', z0 + .05, -1, x0, x1), ('x', z1 - .05, 1, x0, x1)):
        n = max(1, round((b1 - b0) / .62)); w = (b1 - b0) / n
        for i in range(n): m = b0 + (i + .5) * w; frame_(P, straight(along), m - w * .33, m + w * .33, y0 + .38, y1 - .16, p, o, .04, 'timber', shade(c, 1.25), .022)


def pier(P, a, rnd):
    """A square pillar that carries a floor."""
    x0, y0, z0, x1, y1, z1 = _box(a); y0 = _low(x0, z0, x1, z1, y0); lump(P, 'plaster', x0 + .03, y0, z0 + .03, x1 - .03, y1, z1 - .03, CREAM, .03)
    for lo, hi, g in ((y0, max(y0, y1 - 3.4) + .35, .0), (y1 - .5, y1 - .4, .0), (y1 - .22, y1 - .1, .02), (y1 - .1, y1, .05)): block(P, 'sandstone', (x0 - g, lo, z0 - g), (x1 + g, hi, z1 + g), LIME, .015)


def booth(P, a, rnd):
    """The guard's booth at the checkpoint: sheet metal in two colours, dark glass, a flat roof."""
    x0, y0, z0, x1, y1, z1 = _box(a); y0 = _low(x0, z0, x1, z1, y0); white, blue = hexa(0xe6e2d6), hexa(0x3a4f5c); block(P, 'painted', (x0 + .08, y0, z0 + .08), (x1 - .08, y0 + 1.15, z1 - .08), blue, .02); block(P, 'painted', (x0 + .08, y0 + 1.15, z0 + .08), (x1 - .08, y1 - .12, z1 - .08), white, .02); block(P, 'painted', (x0, y1 - .14, z0), (x1, y1, z1), blue, .03)
    for along, p, o, b0, b1 in (('x', z0 + .08, -1, x0, x1), ('x', z1 - .08, 1, x0, x1), ('z', x0 + .08, -1, z0, z1), ('z', x1 - .08, 1, z0, z1)):
        place = straight(along); m0, m1 = b0 + .3, b1 - .3; lo, hi = put(place, m0, m1, y0 + 1.25, y0 + 2.15, p, o, 0, .012); slab(P, 'glass', lo, hi, LIME); frame_(P, place, m0, m1, y0 + 1.25, y0 + 2.15, p, o, .06, 'painted', IRON, .035); lo, hi = put(place, (m0 + m1) / 2 - .02, (m0 + m1) / 2 + .02, y0 + 1.25, y0 + 2.15, p, o, 0, .03); slab(P, 'painted', lo, hi, IRON)
        # Stripes in white and red along the foot.
        for i, b in enumerate(np.arange(b0 + .08, b1 - .1, .3)): lo, hi = put(place, b, min(b + .3, b1 - .08), y0 + .82, y0 + 1.06, p, o, 0, .008); slab(P, 'painted', lo, hi, hexa(0xb23a2a) if i % 2 else white)


def hesco(P, a, rnd):
    """Wire baskets lined with cloth and filled with sand."""
    x0, y0, z0, x1, y1, z1 = _box(a); y0 = _low(x0, z0, x1, z1, y0); nx, ny = max(1, round((x1 - x0) / 1.0)), max(1, round((y1 - y0) / 1.05)); c = hexa(0xb79f74)
    for j in range(ny):
        for i in range(nx):
            lo, hi = vec(x0 + (x1 - x0) * i / nx + .015, y0 + (y1 - y0) * j / ny, z0 + .02), vec(x0 + (x1 - x0) * (i + 1) / nx - .015, y0 + (y1 - y0) * (j + 1) / ny - .06, z1 - .02); block(P, 'canvas', lo, hi, shade(c, rnd.near(1, .1)), .06, None, .03, rnd); xs, zs = np.linspace(lo[0] + .05, hi[0] - .05, 5), np.linspace(lo[2] + .05, hi[2] - .05, 5)
            skin(P, 'sand', [[(x, hi[1] + .05 * math.sin((x - lo[0]) / (hi[0] - lo[0]) * 3.14) * math.sin((z - lo[2]) / (hi[2] - lo[2]) * 3.14), z) for x in xs] for z in zs], (0, 1, 0), (.9, .9, .9, 0))
            for z in (lo[2] - .012, hi[2] + .012):
                for x in np.linspace(lo[0], hi[0], 6): slab(P, 'painted', (x - .005, lo[1], z - .005), (x + .005, hi[1] + .05, z + .005), hexa(0x6e6a62))
                for y in np.linspace(lo[1], hi[1] + .05, 6): slab(P, 'painted', (lo[0], y - .005, z - .005), (hi[0], y + .005, z + .005), hexa(0x6e6a62))
            for x in (lo[0] - .012, hi[0] + .012) if i in (0, nx - 1) else ():
                for y in np.linspace(lo[1], hi[1] + .05, 6): slab(P, 'painted', (x - .005, y - .005, lo[2]), (x + .005, y + .005, hi[2]), hexa(0x6e6a62))
                for z in np.linspace(lo[2], hi[2], max(6, round((hi[2] - lo[2]) / .19))): slab(P, 'painted', (x - .005, lo[1], z - .005), (x + .005, hi[1] + .05, z + .005), hexa(0x6e6a62))
                # The filling pushes the cloth out between the wires.
                zs, ys = np.linspace(lo[2] + .03, hi[2] - .03, 9), np.linspace(lo[1] + .03, hi[1] - .03, 6); o = 1 if x > hi[0] else -1; skin(P, 'canvas', [[(x - o * .012 + o * .018 * math.sin(math.pi * (y - lo[1]) / (hi[1] - lo[1])) * abs(math.sin(math.pi * (z - lo[2]) / 1.05)) - o * .004, y, z) for z in zs] for y in ys], (o, 0, 0), limed(shade(c, rnd.near(.97, .06)), .6))


def dwelling(P, a, rnd):
    """A house in a camp that nobody can enter: a door, windows with shutters, a bay, beams."""
    x0, y0, z0, x1, y1, z1 = _box(a); y0 = _low(x0, z0, x1, z1, y0); s = 1 if x0 < 0 else -1; front = x1 if s > 0 else x0; tone = [('plaster', LIME), ('stucco', ROSY), ('plaster', hexa(0xe8c48e)), ('stucco', SAND)][int(abs(x0 + z0 * 3)) % 4]; Z, X = straight('z'), straight('x'); col = [DOOR, hexa(0x1f6f78), hexa(0x9a4e2a), hexa(0x3f7a4a)][int(abs(x0 + z0 * 3)) % 4]
    for along, p, sd, b0, b1 in (('z', front, s, z0, z1), ('x', z0, -1, x0, x1), ('x', z1, 1, x0, x1)):
        wall(P, tone[0], straight(along), b0, b1, y0, y1, p - (.3 if sd > 0 else 0), p + (.3 if sd < 0 else 0), [], rough=.016, col=limed(tone[1]), faces=(sd < 0, sd > 0), ends=(False, False)); stubs(P, straight(along), b0 + .4, b1 - .4, p, sd, y1 - .3, rnd); crown(P, along, b0, b1, p - (.3 if sd > 0 else 0), p + (.3 if sd < 0 else 0), y1, tone[1], tone[0])
    g = MIDY(front, (z0 + z1) / 2); m = (z0 + z1) / 2 - .8; h = dict(a0=m - .75, a1=m + .75, y0=g, y1=g + 2.5, arch=.6); rim(P, Z, h, front, s, .24, .05, 'plaster', CREAM); leaf(P, Z, m - .74, m - .005, g + .02, g + 2.05, front, s, .0, rnd, col); leaf(P, Z, m + .005, m + .74, g + .02, g + 2.05, front, s, .0, rnd, col); lo, hi = put(Z, m - .7, m + .7, g + 2.05, g + 2.38, front, s, 0, .02); slab(P, 'timber', lo, hi, shade(col, .5))
    for p, sd in ((z0, -1), (z1, 1)):
        q = (x0 + x1) / 2 + s * .4; f = dict(a0=q - .55, a1=q + .55, y0=g + 1.1, y1=g + 2.35); banded(P, X, dict(a0=x0, a1=x1, holes=[]), p, sd, g, g + .95, 'plaster', shade(col, 1.2), gap=.0); face(P, dict(along='x', p=p, out=sd, a=q, y=f['y0'], w=1.1, h=1.25), rnd, col); tiled(P, X, q - 2.2, q - 1.3, g + 1.5, g + 2.4, p, sd, .015); frame_(P, X, q - 2.2, q - 1.3, g + 1.5, g + 2.4, p, sd, .07, d=.035)
    face(P, dict(along='z', p=front, out=s, a=m + 2.1, y=g + 1.0, w=.9, h=1.2), rnd, col); banded(P, Z, dict(a0=z0, a1=z1, holes=[h]), front, s, g, g + .95, 'plaster', shade(col, 1.2), gap=.24); paved(P, 'patio', x0, z0, x1, z1, y1 - .02)


def MIDY(x, z): return float(ground(x, z))


BLOCKS = dict(landing=lambda P, a, rnd: (lump(P, 'stucco', a['x0'], _low(a['x0'], a['z0'], a['x1'], a['z1'], a['y0']), a['z0'], a['x1'], a['y1'] - .01, a['z1'], SAND), paved(P, 'patio', a['x0'], a['z0'], a['x1'], a['z1'], a['y1'] - .008)), plain=lambda P, a, rnd: lump(P, 'stucco', a['x0'], _low(a['x0'], a['z0'], a['x1'], a['z1'], a['y0']), a['z0'], a['x1'], a['y1'], a['z1'], SAND), cap=capped, capwhite=lambda P, a, rnd: capped(P, a, rnd, 'plaster', CREAM), planter=planter, screen=screen, counter=counter, stall=shop, desk=desk, pier=pier, booth=booth, hesco=hesco, dwelling=dwelling)


# ---- Round things ----
def _round(a): return a['x'], a['y0'], a['z'], a['r'], a['h']
def post(P, a, rnd):
    """A pillar in the market: tiles at its foot, stone at its head."""
    x, y0, z, r, h = _round(a); g = MIDY(x, z); top = y0 + h; prof = [(r + .05, g - .2), (r + .05, g + .16), (r + .02, g + .2), (r, g + .2)]; lathe(P, 'sandstone', x, z, prof, LIME, 18); lathe(P, 'zellij', x, z, [(r + .004, g + .2), (r + .004, g + 1.15)], LIME, 18, uvr=.48); lathe(P, 'sandstone', x, z, [(r + .02, g + 1.15), (r + .03, g + 1.2), (r + .02, g + 1.25), (r - .02, g + 1.25)], LIME, 18)
    lathe(P, 'plaster', x, z, [(r - .02, g + 1.25), (r - .035, top - .75)], CREAM, 18); lathe(P, 'sandstone', x, z, [(r - .02, top - .78), (r + .02, top - .74), (r - .01, top - .7), (r + .02, top - .55), (r + .1, top - .36)], LIME, 18); block(P, 'sandstone', (x - r - .1, top - .37, z - r - .1), (x + r + .1, top - .2, z + r + .1), LIME, .02); block(P, 'timber', (x - r - .3, top - .22, z - .1), (x + r + .3, top - .1, z + .1), shade(WOOD, .7), .02)


def column(P, a, rnd):
    """A slim column of the pavilion."""
    x, y0, z, r, h = _round(a); g = MIDY(x, z); top = y0 + h; lathe(P, 'sandstone', x, z, [(r + .08, g - .2), (r + .08, g + .14), (r + .02, g + .22), (r - .02, g + .26), (r - .05, top - .62), (r, top - .6), (r - .02, top - .54), (r + .06, top - .34), (r + .1, top - .22)], LIME, 16); block(P, 'sandstone', (x - r - .1, top - .23, z - r - .1), (x + r + .1, top, z + r + .1), LIME, .02)


def vat(P, a, rnd):
    """A dyer's vat: clay with a worn rim, full of colour."""
    x, y0, z, r, h = _round(a); g = MIDY(x, z); top = y0 + h; hue = hexa([0xb02a2c, 0x1f56a8, 0xd9971e, 0x1f8068][a.get('hue', 0)]); lathe(P, 'stucco', x, z, [(r, g - .2), (r, g + .1), (r - .03, g + .3), (r - .02, top - .16), (r, top - .08), (r - .03, top), (r - .03, top), (r - .16, top - .005), (r - .19, top - .03), (r - .2, top - .12)], SAND, 26)
    lathe(P, 'painted', x, z, [(r - .17, top - .055), (.02, top - .05)], hue, 26); lathe(P, 'stucco', x, z, [(r + .004, top - .35), (r + .004, top - .1), (r - .02, top + .004), (r - .12, top + .006)], np.r_[np.clip(hue[:3] * 1.6 + .12, 0, 1), 0], 26, a0=rnd.random() * 6, a1=6 + rnd.random() * .28)


ROUNDS = dict(post=post, column=column, vat=vat)


# ---- Blind windows and doors, tiles and niches: flat on walls of houses nobody can enter. ----
def face(P, a, rnd, col=DOOR):
    place = straight(a['along']); w = a['w'] / 2; h = dict(a0=a['a'] - w, a1=a['a'] + w, y0=a['y'], y1=a['y'] + a['h'], arch=a.get('arch', 0)); col = hexa(a['col']) if a.get('col') else col; rim(P, place, h, a['p'], a['out'], .15, .05, 'plaster', CREAM, sill=True); top = h['y1'] - h['arch'] * .55
    lo, hi = put(place, h['a0'], h['a1'], h['y0'], h['y1'] - h['arch'] * .3, a['p'], a['out'], 0, .008); slab(P, 'timber', lo, hi, shade(col, .35)); leaf(P, place, h['a0'] + .01, a['a'] - .006, h['y0'] + .01, top, a['p'], a['out'], -.012, rnd, col, False, True); leaf(P, place, a['a'] + .006, h['a1'] - .01, h['y0'] + .01, top, a['p'], a['out'], -.012, rnd, col, False, True)


def shut(P, a, rnd):
    """A closed door in a frame, with a small roof of tiles over it."""
    place = straight(a['along']); w = a['w'] / 2; col = hexa(a.get('col') or 0x2a6796); h = dict(a0=a['a'] - w, a1=a['a'] + w, y0=a['y'], y1=a['y'] + a['h'], arch=.6); rim(P, place, h, a['p'], a['out'], .26, .06, 'sandstone', LIME); top = h['y1'] - .34; lo, hi = put(place, h['a0'], h['a1'], top, h['y1'] - .16, a['p'], a['out'], 0, .02); slab(P, 'timber', lo, hi, shade(col, .5))
    for a0, a1 in ((h['a0'] + .01, a['a'] - .006), (a['a'] + .006, h['a1'] - .01)): leaf(P, place, a0, a1, h['y0'] + .02, top, a['p'], a['out'], .0, rnd, col)


def tile_(P, a, rnd):
    place = straight(a['along']); w = a['w'] / 2; tiled(P, place, a['a'] - w, a['a'] + w, a['y'], a['y'] + a['h'], a['p'], a['out']); frame_(P, place, a['a'] - w, a['a'] + w, a['y'], a['y'] + a['h'], a['p'], a['out'], .1, d=.055)


def slit(P, a, rnd):
    """Three small arched openings high up, dark."""
    place = straight(a['along'])
    for i in (-1, 0, 1): m = a['a'] + i * .5; h = dict(a0=m - .15, a1=m + .15, y0=a['y'], y1=a['y'] + a['h'], arch=.15); rim(P, place, h, a['p'], a['out'], .08, .04, 'plaster', CREAM); lo, hi = put(place, m - .15, m + .15, a['y'], a['y'] + a['h'] - .05, a['p'], a['out'], 0, .006); slab(P, 'timber', lo, hi, hexa(0x15100c))


FACES = dict(window=face, door=shut, tile=tile_, slit=slit)


# ---- Showpieces ----
def clock(P, a, rnd):
    """The clock tower: a square shaft, blind arches, a band of tiles, four clocks, an open lantern with a dome."""
    x0, x1, z0, z1, y0, y1 = (a[k] for k in ('x0', 'x1', 'z0', 'z1', 'y0', 'y1')); cx, cz, half = (x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2; walls = (('x', z0, -1, x0, x1), ('x', z1, 1, x0, x1), ('z', x0, -1, z0, z1), ('z', x1, 1, z0, z1))
    for along, p, o, b0, b1 in walls:
        place = straight(along); m = (b0 + b1) / 2; side = 1 if o > 0 else 0; wall(P, 'stucco', place, b0, b1, y0 - .1, y1, p - (.4 if o > 0 else 0), p + (.4 if o < 0 else 0), [], rough=.012, col=limed(SAND, 0), faces=(not side, bool(side)), ends=(False, False), top=False)
        # Two tall blind arches, tiles over them, a clock, a band of tiles under the cornice.
        for f in (-.95, .95): h = dict(a0=m + f - .55, a1=m + f + .55, y0=y0 + .5, y1=y0 + 4.2, arch=.75); rim(P, place, h, p, o, .16, .08, 'sandstone', LIME); lo, hi = put(place, h['a0'], h['a1'], h['y0'], h['y1'] - .5, p, o, 0, .012); slab(P, 'stucco', lo, hi, shade(ROSY, .8)); face_ = dict(along=along, p=p, out=o, a=m + f, y=y0 + 1.5, h=1.3); lo, hi = put(place, m + f - .16, m + f + .16, y0 + 1.4, y0 + 2.9, p, o, 0, .02); slab(P, 'timber', lo, hi, hexa(0x15100c)); rim(P, place, dict(a0=m + f - .16, a1=m + f + .16, y0=y0 + 1.4, y1=y0 + 2.95, arch=.16), p, o, .07, .05, 'plaster', CREAM)
        moulding(P, place, b0, b1, y0 + 4.75, p, o); tiled(P, place, b0 + .32, b1 - .32, y0 + 5.2, y0 + 5.75, p, o); frame_(P, place, b0 + .32, b1 - .32, y0 + 5.2, y0 + 5.75, p, o, .09); dial(P, place, m, y0 + 7.35, p, o, 1.15); tiled(P, place, b0 + .32, b1 - .32, y1 - 1.75, y1 - 1.0, p, o); frame_(P, place, b0 + .32, b1 - .32, y1 - 1.75, y1 - 1.0, p, o, .1); moulding(P, place, b0, b1, y1 - .62, p, o, 1.5); crown(P, along, b0, b1, p - (.34 if o > 0 else 0), p + (.34 if o < 0 else 0), y1, SAND)
    for x in (x0, x1):
        for z in (z0, z1): quoins(P, x, z, 1 if x == x1 else -1, 1 if z == z1 else -1, y0, y1 - .7, rnd, col=LIME)
    paved(P, 'patio', x0, z0, x1, z1, y1 - .02); r = 1.25; t = y1
    for along, p, o, c in (('x', cz - r, -1, cx), ('x', cz + r, 1, cx), ('z', cx - r, -1, cz), ('z', cx + r, 1, cz)):
        h = dict(a0=c - .62, a1=c + .62, y0=t + .55, y1=t + 2.5, arch=.62); side = o > 0; wall(P, 'stucco', straight(along), c - r, c + r, t, t + 3.1, p - (.36 if side else 0), p + (.36 if not side else 0), [h], rough=.006, col=limed(SAND, 0), faces=(True, True), ends=(False, False)); rim(P, straight(along), h, p, o, .14, .06, 'sandstone', LIME); moulding(P, straight(along), c - r, c + r, t + 2.9, p, o)
    dome(P, cx, cz, 1.18, t + 3.15, rnd, .2)


def dial(P, place, m, y, p, out, r):
    """A white dial with brass hands that stopped at twenty past seven."""
    ring = lambda q, n=40: [(m + q * math.cos(t), y + q * math.sin(t)) for t in np.linspace(0, 2 * math.pi, n + 1)]; face = place(0, 0, out) - place(0, 0, 0); at = lambda q, d: place(q[0], q[1], p + out * d); c = [(m, y)] * 41
    skin_fan(P, 'plaster', [at(q, .06) for q in ring(r)], at((m, y), .06), face, hexa(0xf7f1e2)); inner, outer = ring(r), ring(r + .2)
    for i in range(40): skin(P, 'sandstone', [[at(inner[i], .1), at(inner[i + 1], .1)], [at(outer[i], .1), at(outer[i + 1], .1)]], face); n = at(outer[i], 0) - at((m, y), 0); skin(P, 'sandstone', [[at(outer[i], 0), at(outer[i + 1], 0)], [at(outer[i], .1), at(outer[i + 1], .1)]], n); skin(P, 'sandstone', [[at(inner[i], .06), at(inner[i + 1], .06)], [at(inner[i], .1), at(inner[i + 1], .1)]], -n)
    def hand(t, l0, l1, w, d, col): u, v = math.sin(t), math.cos(t); q = [(m + u * l0 - v * w, y + v * l0 + u * w), (m + u * l0 + v * w, y + v * l0 - u * w), (m + u * l1 - v * w * .6, y + v * l1 + u * w * .6), (m + u * l1 + v * w * .6, y + v * l1 - u * w * .6)]; skin(P, 'painted', [[at(q[0], d), at(q[1], d)], [at(q[2], d), at(q[3], d)]], face, col)
    for i in range(12): hand(i * math.pi / 6, r * (.74 if i % 3 else .66), r * .9, .028 if i % 3 else .05, .066, IRON)
    # Seen from its front a clock turns to the right: which way that is along the wall depends on the side.
    s = 1 if np.dot(np.cross(vec(0, 1, 0), face), place(1, 0, 0) - place(0, 0, 0)) > 0 else -1; hand(s * 2 * math.pi * 7.33 / 12, -.12, r * .5, .05, .085, IRON); hand(s * 2 * math.pi * 20 / 60, -.16, r * .8, .034, .095, IRON)


def skin_fan(P, mat, ring, mid, want, col): pos = np.array([mid, *ring]); n = len(ring); idx = [(0, i, i + 1) for i in range(1, n)]; w = np.dot(np.cross(pos[1] - pos[0], pos[2] - pos[0]), want) > 0; nor = np.tile(unit(np.asarray(want, float)), (len(pos), 1)); P.add(mat, pos, nor, boxuv(pos, nor, TILE.get(mat, 1)), col, idx if w else [(a, c, b) for a, b, c in idx])


def dome(P, x, z, r, y, rnd, drum=.5):
    """A dome of glazed tiles on a drum, with a brass spike."""
    lathe(P, 'plaster', x, z, [(r + .06, y), (r + .06, y + drum), (r + .12, y + drum + .04), (r + .12, y + drum + .14), (r, y + drum + .16)], CREAM, 28); n = 10; prof = [(r * math.cos(t) ** .8 if t < 1.57 else .0, y + drum + .14 + r * 1.12 * math.sin(t)) for t in np.linspace(0, 1.5, n)]; lathe(P, 'zellij', x, z, prof, LIME, 28, uvr=r * .9); top = prof[-1][1]; lathe(P, 'metal', x, z, [(.14, top - .06), (.06, top + .06), (.03, top + .2), (.1, top + .3), (.03, top + .42), (.07, top + .5), (.02, top + .6), (.004, top + 1.0)], BRASS, 10)


def edge(P, x0, z0, x1, z1, y0, y1, tone):
    """The rim of a floor that hangs over the street."""
    for along, p, o, b0, b1 in (('x', z0, -1, x0, x1), ('z', x0, -1, z0, z1), ('z', x1, 1, z0, z1), ('x', z1, 1, x0, x1)): lo, hi = put(straight(along), b0, b1, y0, y1, p, o, -.1, .0); block(P, 'plaster', lo, hi, tone, .015)


def crest(P, x, y, z):
    """The arms of a country that is on no map: a palm between two waves, on a round stone."""
    lathe_y(P, x, y, z, .62)
    for a in np.linspace(.35, 2.79, 7): tube(P, 'metal', [(x, y + .12, z - .12), (x + .2 * math.cos(a), y + .16 + .2 * math.sin(a), z - .13), (x + .36 * math.cos(a), y + .1 + .22 * math.sin(a), z - .12)], [.03, .028, .008], BRASS, 5)
    tube(P, 'metal', [(x, y - .22, z - .12), (x, y + .12, z - .12)], .03, BRASS, 6)
    for k in (0, .11): tube(P, 'metal', [(x + t, y - .26 - k + .03 * math.sin(t * 16), z - .12) for t in np.linspace(-.36, .36, 15)], .018, BRASS, 5)


def lathe_y(P, x, y, z, r):
    """A round stone on a wall that looks toward -z."""
    at = lambda q, t, d: (x + q * math.cos(t), y + q * math.sin(t), z - d); ts = np.linspace(0, 2 * math.pi, 33); skin_fan(P, 'plaster', [at(r, t, .08) for t in ts], (x, y, z - .08), (0, 0, -1), hexa(0x2c4f78))
    for t0, t1 in zip(ts, ts[1:]): n = vec(math.cos((t0 + t1) / 2), math.sin((t0 + t1) / 2), 0); skin(P, 'sandstone', [[at(r, t0, .13), at(r, t1, .13)], [at(r + .14, t0, .13), at(r + .14, t1, .13)]], (0, 0, -1)); skin(P, 'sandstone', [[at(r + .14, t0, 0), at(r + .14, t1, 0)], [at(r + .14, t0, .13), at(r + .14, t1, .13)]], n); skin(P, 'sandstone', [[at(r, t0, .08), at(r, t1, .08)], [at(r, t0, .13), at(r, t1, .13)]], -n)


def fountain(P, x, z, rnd):
    """Eight sides of star tiles, a rim of stone to sit on, water, a pillar with a bowl."""
    y = MIDY(x, z); r, top = 2.3, y + .62; ring = lambda q, h: [(x + q * math.cos(t), h, z + q * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 13)]; out = ring(r, 0)
    # What stands out before the tiles meets its neighbour in the corner, or light falls through between them.
    wide = lambda q, d: ring(q + d / math.cos(math.pi / 12), 0); foot, rim, inn = wide(r, .06), wide(r, .05), wide(r - .36, -.05)
    for i in range(12):
        (xa, _, za), (xb, _, zb) = out[i], out[i + 1]; n = vec((xa + xb) / 2 - x, 0, (za + zb) / 2 - z); xs = np.linspace(0, 1, 3); L = math.hypot(xb - xa, zb - za)
        for mat, h0, h1, (a, b) in (('sandstone', y - .2, y + .1, foot[i:i + 2]), ('zellij', y + .1, top - .1, out[i:i + 2])):
            g = np.array([[(a[0] + (b[0] - a[0]) * t, h, a[2] + (b[2] - a[2]) * t) for t in xs] for h in (h0, h1)]); uv = np.array([[(t * L / TILE[mat] + i * .4, h / TILE[mat]) for t in xs] for h in (h0, h1)]); f = np.dot(np.cross(g[0, 1] - g[0, 0], g[1, 0] - g[0, 0]), n) < 0; sheet(P, mat, g, uv, LIME, flip=f)
        A, B, C, D = rim[i], rim[i + 1], inn[i + 1], inn[i]; H = lambda q, h: (q[0], h, q[2]); skin(P, 'sandstone', [[H(foot[i], y + .1), H(foot[i + 1], y + .1)], [(xa, y + .1, za), (xb, y + .1, zb)]], (0, 1, 0)); skin(P, 'sandstone', [[H(A, top), H(B, top)], [H(D, top), H(C, top)]], (0, 1, 0)); skin(P, 'sandstone', [[H(A, top - .1), H(B, top - .1)], [H(A, top), H(B, top)]], n); skin(P, 'sandstone', [[H(D, y + .2), H(C, y + .2)], [H(D, top), H(C, top)]], -n)
    lathe(P, 'zellij', x, z, [(r - .3, y + .33), (.02, y + .33)], (.5, .75, .85, 0), 24, uvr=1.2)
    lathe(P, 'zellij', x, z, [(.86, y + .3), (.86, y + 1.02)], LIME, 8, math.pi / 8, math.pi / 8 + 2 * math.pi, uvr=.72); lathe(P, 'sandstone', x, z, [(.9, y + 1.0), (.92, y + 1.1), (.88, y + 1.14), (.5, y + 1.2), (.36, y + 1.34), (.32, y + 1.72), (.42, y + 1.82), (.8, y + 1.98), (1.0, y + 2.16), (1.02, y + 2.24), (.96, y + 2.24), (.8, y + 2.12)], LIME, 24)
    lathe(P, 'glass', x, z, [(.94, y + 2.19), (.02, y + 2.2)], (1, 1, 1, 0), 24); lathe(P, 'sandstone', x, z, [(.16, y + 2.1), (.12, y + 2.5), (.2, y + 2.66), (.34, y + 2.78), (.36, y + 2.84), (.1, y + 2.86), (.12, y + 3.0), (.02, y + 3.2)], LIME, 16)


def pavilion(P, x0, x1, z0, z1, y, rnd):
    """A roof of green tiles on slim columns, open to all sides, wood under it."""
    c = shade(WOOD, .8); cx, cz = (x0 + x1) / 2, (z0 + z1) / 2; o = .45
    for z in (z0, z1): beam(P, (x0 - o, y + .1, z), (x1 + o, y + .1, z), .22, .24, rnd, c)
    for x in (x0, x1): beam(P, (x, y + .1, z0 - o), (x, y + .1, z1 + o), .22, .24, rnd, c)
    for t in np.linspace(x0 + .6, x1 - .6, 7): beam(P, (t, y + .26, z0 - o), (t, y + .26, z1 + o), .1, .12, rnd, shade(c, 1.1))
    under(P, 'timber', x0 - o, z0 - o, x1 + o, z1 + o, y + .34, shade(WOOD, .9)); e = .75; g = vec(.26, .62, .46, 0); peak = y + 2.0; k = 6
    for sx, sz in ((0, -1), (0, 1), (-1, 0), (1, 0)):
        rows = []
        for r in np.linspace(0, 1, k + 1):
            hx, hz = ((x1 - x0) / 2 + e) * (1 - r) + .06 * r, ((z1 - z0) / 2 + e) * (1 - r) + .06 * r; h = y + .34 + (peak - y - .34) * (r ** 1.25); ts = np.linspace(-1, 1, 9); rows.append([(cx + t * hx, h, cz + sz * hz) if sz else (cx + sx * hx, h, cz + t * hz) for t in ts])
        rows = np.array(rows); L = np.cumsum(np.r_[0, np.linalg.norm(np.diff(rows[:, 4], axis=0), axis=1)]); uv = np.stack([rows[..., 0] if sz else rows[..., 2], np.repeat(L[:, None], 9, 1)], -1) / TILE['rooftile'] * 1.6; n = np.cross(rows[0, 1] - rows[0, 0], rows[1, 0] - rows[0, 0]); sheet(P, 'rooftile', rows, uv, g * [1.0, 1, 1, 1], flip=n[1] < 0)
    edge(P, x0 - e, z0 - e, x1 + e, z1 + e, y + .24, y + .37, LIME); lathe(P, 'metal', cx, cz, [(.16, peak - .1), (.08, peak + .1), (.13, peak + .22), (.03, peak + .36), (.005, peak + .8)], BRASS, 10)


def far_house(P, x, y, z, w, d, h, rnd):
    """A house of the town beyond the walls: a box with dark windows, a rim, sometimes a dome, a dish or a hut on its roof."""
    mat, tone = [('stucco', SAND), ('plaster', LIME), ('stucco', ROSY), ('plaster', hexa(0xe6c08a)), ('plaster', hexa(0xf0dcb8))][int(rnd.integers(5))]; k = rnd.near(.95, .08); c = shade(tone, k); x0, x1, z0, z1, t = x - w / 2, x + w / 2, z - d / 2, z + d / 2, y + h; blue = [DOOR, hexa(0x1f6f78), hexa(0x7a4a2a)][int(rnd.integers(3))]
    slab(P, mat, (x0, y - 1.5, z0), (x1, t, z1), c, ((1, -1), (1, 1))); slab(P, 'patio', (x0, t - .5, z0), (x1, t - .4, z1), (.9, .9, .9, 0), ((1, -1), (0, 1), (0, -1), (2, 1), (2, -1)))
    for lo, hi in (((x0, t, z0), (x1, t + .1, z0 + .25)), ((x0, t, z1 - .25), (x1, t + .1, z1)), ((x0, t, z0), (x0 + .25, t + .1, z1)), ((x1 - .25, t, z0), (x1, t + .1, z1))): slab(P, 'sandstone', lo, hi)
    for along, p, o, b0, b1 in (('x', z0, -1, x0, x1), ('x', z1, 1, x0, x1), ('z', x0, -1, z0, z1), ('z', x1, 1, z0, z1)):
        # Only sides that look toward the town square are ever seen.
        if (along == 'x' and o * z > 0) or (along == 'z' and o * x > 0 and abs(x) > 34): continue
        place = straight(along); n = int((b1 - b0) / 2.1)
        for i in range(n):
            for f in np.arange(y + 1.6 + rnd.random() * .4, t - 1.9, 2.9):
                if rnd.random() < .22: continue
                m = b0 + (i + .5) * (b1 - b0) / n; lo, hi = put(place, m - .42, m + .42, f, f + 1.25, p, o, 0, .02); slab(P, 'timber', lo, hi, hexa(0x17120e))
                for a0, a1 in ((m - .86, m - .43), (m + .43, m + .86)) if rnd.random() < .7 else (): lo, hi = put(place, a0, a1, f, f + 1.25, p, o, 0, .05); slab(P, 'timber', lo, hi, blue)
                lo, hi = put(place, m - .55, m + .55, f - .12, f, p, o, 0, .1); slab(P, 'plaster', lo, hi, CREAM)
    r = rnd.random()
    if r < .13: dome(P, x, z, min(w, d) * .32, t - .4, rnd, .6)
    elif r < .5: a, b = rnd.near(x, w * .2), rnd.near(z, d * .2); slab(P, mat, (a - 1.2, t - .4, b - 1.1), (a + 1.2, t + 1.9, b + 1.1), shade(c, .94), ((1, -1),)); slab(P, 'timber', (a - .4, t - .3, b - 1.13), (a + .4, t + 1.4, b - 1.1), blue)
    elif r < .7: a, b = rnd.near(x, w * .25), rnd.near(z, d * .25); lathe(P, 'painted', a, b, [(.55, t + .1), (.55, t + 1.3), (.3, t + 1.45), (.05, t + 1.5)], hexa(0x2c3a44), 10)


# ---- Things that stand about ----
KIT = {}
def kit(fn): KIT[fn.__name__] = fn; return fn


@kit
def dish(P, rnd):
    """A satellite dish on a roof, one metre wide, looking up toward +z."""
    m = turn((0, .95, 0), 0, -.62); tube(P, 'painted', [(0, 0, 0), (0, .95, -.05)], .03, hexa(0x6e6a64), 8); rings = [(.02, 0), (.2, .02), (.38, .07), (.52, .135)]; pos = np.array([[(r * math.cos(t), r * math.sin(t), d) for t in np.linspace(0, 2 * math.pi, 21)] for r, d in rings]); g = pos @ m[:, :3].T + m[:, 3]
    sheet(P, 'painted', g, col=hexa(0xdad5c8), flip=False, two=True); tip = m[:, :3] @ vec(0, 0, .5) + m[:, 3]
    for t in (0.5, 2.6, 4.7): tube(P, 'painted', [m[:, :3] @ vec(.5 * math.cos(t), .5 * math.sin(t), .13) + m[:, 3], tip], .009, hexa(0x6e6a64), 5)
    lathe(P, 'painted', tip[0], tip[2], [(.035, tip[1] - .05), (.035, tip[1] + .05), (.01, tip[1] + .06)], IRON, 8); slab(P, 'painted', (-.18, 0, -.18), (.18, .04, .18), hexa(0x6e6a64))


@kit
def tank(P, rnd):
    """A black water tank on a stand, for roofs."""
    lathe(P, 'painted', 0, 0, [(.02, .4), (.52, .4), (.55, .44), (.55, 1.4), (.5, 1.52), (.2, 1.62), (.2, 1.7), (.02, 1.72)], hexa(0x20262a), 20); [lathe(P, 'painted', 0, 0, [(.55, y), (.57, y + .02), (.57, y + .05), (.55, y + .07)], hexa(0x20262a), 20) for y in (.7, 1.0, 1.25)]
    for x in (-.36, .36):
        for z in (-.36, .36): slab(P, 'painted', (x - .03, 0, z - .03), (x + .03, .4, z + .03), hexa(0x7a4a30))
    for x in (-.36, .36): slab(P, 'painted', (x - .03, .34, -.42), (x + .03, .4, .42), hexa(0x7a4a30))


@kit
def barrier(P, rnd):
    """The arm over the road at the checkpoint: six metres of white and red, its post at the origin, toward +x."""
    block(P, 'painted', (-.3, 0, -.22), (.3, 1.12, .22), hexa(0xd9a32c), .03); block(P, 'painted', (-.62, .74, -.1), (-.2, 1.24, .1), hexa(0x3a3a3c), .02)
    for i in range(11): slab(P, 'painted', (.1 + i * .5, .96, -.05), (.6 + i * .5, 1.08, .05), hexa(0xb23a2a) if i % 2 else hexa(0xe8e4d8))
    slab(P, 'painted', (5.5, 0, -.04), (5.58, 1.0, .04), hexa(0x3a3a3c)); slab(P, 'painted', (5.3, 0, -.16), (5.78, .04, .16), hexa(0x3a3a3c))


@kit
def line(P, rnd):
    """Five metres of clothes line along x, hung from both ends."""
    rope(P, (-2.5, 0, 0), (2.5, 0, 0), .009, .14, hexa(0xcbbf9f), 5, 11)


@kit
def flagpole(P, rnd):
    """Nine metres of white pole with a brass ball, and an arm for a flag that hangs."""
    tube(P, 'painted', [(-1.15, 8.2, 0), (1.15, 8.2, 0)], .03, hexa(0xe8e4da), 8)
    lathe(P, 'sandstone', 0, 0, [(.34, 0), (.34, .22), (.24, .3), (.1, .32)], LIME, 12); lathe(P, 'painted', 0, 0, [(.07, .3), (.045, 8.8)], hexa(0xe8e4da), 10); lathe(P, 'metal', 0, 0, [(.02, 8.78), (.1, 8.88), (.1, 8.98), (.02, 9.08)], BRASS, 10)


@kit
def bread(P, rnd):
    """Round loaves on a board: 0.9 by 0.5."""
    block(P, 'timber', (-.45, 0, -.25), (.45, .025, .25), WOOD, .008)
    for i, (x, z) in enumerate(((-.29, -.1), (-.02, -.12), (.27, -.09), (-.18, .12), (.12, .11))): lathe(P, 'stucco', x, z, [(.125, .025), (.135, .05), (.11, .078), (.05, .088), (.005, .088)], shade(hexa(0xb87a3c), rnd.near(1, .2)), 12)
    lathe(P, 'stucco', .0, .0, [(.125, .09), (.135, .115), (.11, .143), (.05, .153), (.005, .153)], hexa(0xc08845), 12)


@kit
def teapot(P, rnd):
    """A brass tray with a pot and six glasses."""
    lathe(P, 'metal', 0, 0, [(.02, .02), (.28, .02), (.3, .04), (.31, .045), (.29, .03)], BRASS, 20); lathe(P, 'metal', 0, 0, [(.05, .03), (.085, .06), (.095, .11), (.07, .17), (.035, .2), (.04, .21), (.02, .25), (.012, .275)], hexa(0xcfc8b8), 14); tube(P, 'metal', [(.08, .09, 0), (.14, .13, 0), (.17, .2, 0)], [.018, .013, .008], hexa(0xcfc8b8), 6); tube(P, 'metal', [(-.06, .18, 0), (-.14, .18, 0), (-.15, .11, 0), (-.09, .08, 0)], .009, hexa(0xcfc8b8), 6)
    for i in range(6): t = i * 1.047 + .3; lathe(P, 'painted', .2 * math.cos(t), .2 * math.sin(t), [(.02, .03), (.024, .09), (.022, .09), (.018, .07)], hexa([0x8f3a2a, 0x2f6a4a, 0xc79a3c][i % 3]), 8)


@kit
def skeins(P, rnd):
    """Dyed wool hung over a pole: 2.4 wide, the pole at 0, wool down to -1."""
    tube(P, 'timber', [(-1.25, 0, 0), (1.25, 0, 0)], .028, WOOD, 7); hues = (0xb02a2c, 0xd9971e, 0x1f56a8, 0x1f8068, 0x7a2f7a, 0xd96a2a)
    for i, x in enumerate(np.linspace(-1.05, 1.05, 11)):
        c = hexa(hues[i % 6]); l = rnd.near(.85, .14); g = np.array([[(x + (u - .5) * (.17 + .03 * math.sin(v * 3)), -v * l + .035, s * (.036 + .03 * math.sin(v * 2.8))) for u in np.linspace(0, 1, 4)] for s, v in [(1, v) for v in np.linspace(1, 0, 5)] + [(-1, v) for v in np.linspace(0, 1, 5)]]); sheet(P, 'canvas', g, col=c, flip=float(np.cross(g[0, 1] - g[0, 0], g[1, 0] - g[0, 0])[2]) < 0, two=True)


@kit
def lampa(P, rnd):
    """A lantern of pierced brass on a chain: hangs from 0 down to -0.9."""
    tube(P, 'painted', [(0, 0, 0), (0, -.42, 0)], .008, IRON, 5); lathe(P, 'metal', 0, 0, [(.02, -.4), (.06, -.44), (.14, -.52), (.145, -.54)], BRASS, 8); lathe(P, 'glow', 0, 0, [(.1, -.54), (.12, -.66), (.09, -.8)], (1, 1, 1, 0), 8); lathe(P, 'metal', 0, 0, [(.13, -.8), (.1, -.84), (.03, -.9), (.005, -.93)], BRASS, 8)
    for i in range(8): t = i * math.pi / 4; tube(P, 'metal', [(.142 * math.cos(t), -.54, .142 * math.sin(t)), (.155 * math.cos(t), -.66, .155 * math.sin(t)), (.13 * math.cos(t), -.8, .13 * math.sin(t))], .009, BRASS, 5)
    for y in (-.62, -.71): tube(P, 'metal', [(.153 * math.cos(t), y, .153 * math.sin(t)) for t in np.linspace(0, 6.2832, 9)], .006, BRASS, 4, False)


@kit
def pouf(P, rnd):
    """A leather cushion to sit on."""
    c = hexa(0xb5532c)
    for i in range(8): t = i * math.pi / 4; lathe(P, 'leather', 0, 0, [(.24, 0), (.29, .08), (.3, .17), (.25, .27), (.1, .31), (.01, .3)], shade(c, 1 if i % 2 else .7), 3, t, t + math.pi / 4)


@kit
def lowtable(P, rnd):
    """An eight-sided tea table, half a metre high."""
    lathe(P, 'zellij', 0, 0, [(.42, .5), (.005, .5)], LIME, 8, uvr=.4); lathe(P, 'timber', 0, 0, [(.42, .45), (.45, .46), (.45, .505), (.42, .505)], shade(WOOD, .7), 8); lathe(P, 'timber', 0, 0, [(.33, .02), (.31, .45)], shade(WOOD, .6), 8)


def _rug(P, tones, step):
    """A flat-woven carpet, 1.3 by 2.2 metres, that lies still: stepped diamonds inside a border, and a fringe at both ends."""
    nx, nz, w, l = 26, 44, 1.3, 2.2; at = lambda i, j: (w * (i / nx - .5), l * (j / nz - .5)); slab(P, 'canvas', (-w / 2, 0, -l / 2), (w / 2, .012, l / 2), tones[0], ((1, -1),))
    def tone(i, j):
        b = min(i, nx - 1 - i, (j, nz - 1 - j)[j > nz / 2] / 1.0)
        if b < 3: return (0, 1, 2 if (i + j) % 4 < 2 else 0)[int(b)]
        x, z = abs(i - (nx - 1) / 2), (j - 3) % ((nz - 6) / 2) - ((nz - 6) / 2 - 1) / 2; return (3, 1, 4, 2, 0)[int((x + abs(z) * step) // 2) % 5]
    for j in range(nz):
        i = 0
        while i < nx:
            k = i + 1
            while k < nx and tone(k, j) == tone(i, j): k += 1
            (x0, z0), (x1, z1) = at(i, j), at(k, j + 1); skin(P, 'canvas', [[(x0, .014, z0), (x1, .014, z0)], [(x0, .014, z1), (x1, .014, z1)]], (0, 1, 0), tones[tone(i, j)]); i = k
    for s in (-1, 1):
        for x in np.linspace(-w / 2 + .02, w / 2 - .02, 22): slab(P, 'canvas', (x - .008, 0, s * l / 2), (x + .008, .008, s * (l / 2 + .07)), hexa(0xe3d8bd), ((1, -1),))


@kit
def rug_a(P, rnd): _rug(P, [hexa(h) for h in (0x8e2f24, 0xe0cfa4, 0x24465f, 0xc58a2c, 0x5b1f1a)], 1.0)


@kit
def rug_b(P, rnd): _rug(P, [hexa(h) for h in (0x23506b, 0xe5d8b4, 0xb4552b, 0x8a2e26, 0x1b3345)], .6)
