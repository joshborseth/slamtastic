"""Step 4d. Paints what goes on the back: worn edges down to the metal, rubbed seams, dust low down and in the corners. The last two share a tile.

uv run --with numpy,scipy,pillow python3 -I tools/soldiers/packs.py <assets folder> <scratch folder>
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gear import *

FABRIC, PAINT, STEEL, RUBBER, TEAMS, LAMPS, DARK, WEB, TAN, MARK = range(10)
LOOK = {STEEL: ((.30, .30, .31), .38), RUBBER: ((.022, .022, .024), .78), TEAMS: ((.34, .34, .34), .7), LAMPS: ((.25, .25, .25), .3), DARK: ((.03, .03, .032), .5), WEB: ((.045, .044, .034), .92), TAN: ((.25, .19, .11), .9), MARK: ((.55, .55, .51), .85)}
HALF = []
for i in range(4):
    d = dict(np.load(f'{RAW}/pack_{i}.npz'))
    edges, slopes, open_ = (np.load(f'{RAW}/pack_{i}_{k}.npy').astype(np.float32) for k in ('edges', 'slopes', 'open'))
    uv = d['uv'] * [1, -1] + [0, 1]
    ids = np.zeros((1024, 1024), np.uint8)
    for k in range(10):
        ids[drawn(ids.shape, uv[d['tl'][d['stuff'] == k]] * 1024) > 0] = k + 1
    # How high each spot is on the soldier's back, for dust.
    high = np.zeros((1024, 1024), np.float32)
    for y in np.linspace(.96, 1.5, 28):
        t = d['co'][d['tv']][..., 1].mean(1)
        high[drawn(high.shape, uv[d['tl'][np.abs(t - y) < .0101]] * 1024) > 0] = y
    ids, high = spread(ids) - 1, G(np.where(high > 0, high, 1.2), 3)
    edge, grime, streak = edges[..., 0], edges[..., 1], edges[..., 2]
    ao = np.clip(open_[..., 0], .03, 1)
    # Worn where edges stick out in the open and the noise allows it.
    out = np.clip(edge * 14 * np.clip(ao * 1.6 - .3, 0, 1) + (grime - .5) * 2.6 + (streak - .5) * 1.4 - .62, 0, 1)
    chips = np.clip((grime * .55 + streak * .75 - .845) * 22, 0, 1) * np.clip(ao * 1.5 - .4, 0, 1)
    bare = np.clip(np.maximum(out * 3, chips), 0, 1) * (ids == PAINT)
    rubbed = np.clip(edge * 9 + (grime - .56) * 1.6, 0, 1) * np.clip(ao * 1.5 - .35, 0, 1) * (ids == FABRIC)
    lip = np.clip(bare * 1.6, 0, 1) - bare
    shade = ao ** .85 * (1 + (grime - .5) * .45 + (streak - .5) * .5) * (1 - lip * .5)
    paint, cloth = ids == PAINT, ids == FABRIC
    for m, bright in ((paint, .5), (cloth, .56)):
        if m.any():
            shade = np.where(m, shade / max(np.quantile(shade[m], .8), .05) * bright, shade)
    shade = np.where(cloth, shade * (1 + rubbed * .55), shade)
    colour = srgb(np.clip(shade, 0, 1)[..., None] * np.float32([1, 1, 1]))
    rough = np.where(paint, .52 + (grime - .5) * .5, .93 - rubbed * .1)
    for k, (c, r) in LOOK.items():
        m = ids == k
        v = ao ** .9 * (1 + (grime - .5) * .7 + (streak - .5) * .4)
        v = v * (1 + edge * 5) if k in (STEEL, DARK) else v
        colour = np.where(m[..., None], srgb(np.clip(v, .05, 3)[..., None] * np.float32(c)), colour)
        rough = np.where(m, np.clip(r + (grime - .5) * .6, .15, 1), rough)
    colour = colour * (1 - bare[..., None]) + srgb(np.float32([.33, .33, .34]) * np.clip(ao, .3, 1)[..., None]) * bare[..., None]
    rough = rough * (1 - bare) + .4 * bare
    dust = np.clip((1.24 - high) / .2, 0, 1) * np.clip(grime * 1.8 - .62, 0, 1) * (ids != LAMPS) * .3
    colour, rough = colour * (1 - dust[..., None]) + srgb(np.float32([.30, .27, .22]))* dust[..., None], rough + dust * .2
    mask = np.zeros((1024, 1024, 3), np.float32)
    mask[..., 1], mask[..., 2] = cloth * (1 - dust), paint * (1 - bare)
    pictures = (colour.astype(np.float32), slopes, rough, mask)
    if i < 2:
        write(f'p{i}', *pictures)
    else:
        HALF.append([a.reshape(1024, 512, 2, -1).mean(2) for a in pictures])
        d['uv'] = d['uv'] * [.5, 1] + [.5 * (i - 2), 0]
    kinds = np.array([0, 0, METAL, 0, TEAM, LAMP, 0, 0, 0, 0])[d['stuff']]
    layer, q = 9, min(i, 2) + 1
    d['W'] = rigid(d['co'], 'chest')
    a = part(d, d['tv'], d['tl'], d['side'], onto(q), layer, kinds)
    s = d['side'] == 1
    b = part(d, d['tv'][s], d['tl'][s], np.zeros(s.sum(), int), onto(q), layer, kinds[s])
    for k in ('co', 'nor'):
        b[k] = b[k] * [-1, 1, 1]
    b['tri'] = b['tri'][:, ::-1]
    done(f'pack{i}', join(a, b), [4600, 4800, 4000, 4600][i], cover=False)
colour, slopes, rough, mask = (np.concatenate(a, 1) for a in zip(*HALF))
write('p2', colour, slopes, rough[..., 0], mask)
