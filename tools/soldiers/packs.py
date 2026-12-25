"""Step 4d. Paints the jetpacks: worn edges down to the metal, soot around the bells, dust in the corners.

uv run --with numpy,scipy,pillow python3 -I tools/soldiers/packs.py <assets folder> <scratch folder>
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gear import *

PAINT, STEEL, RUBBER, TEAMS, LAMPS, DARK, WEB, BRASS = range(8)
LOOK = {STEEL: ((.30, .30, .31), .38), RUBBER: ((.022, .022, .024), .78), TEAMS: ((.34, .34, .34), .45), LAMPS: ((.25, .25, .25), .3), DARK: ((.03, .03, .032), .5), WEB: ((.05, .048, .036), .92), BRASS: ((.42, .27, .09), .35)}
for i in range(3):
    d = dict(np.load(f'{RAW}/pack_{i}.npz'))
    edges, slopes, open_ = (np.load(f'{RAW}/pack_{i}_{k}.npy').astype(np.float32) for k in ('edges', 'slopes', 'open'))
    uv = d['uv'] * [1, -1] + [0, 1]
    ids = np.zeros((1024, 1024), np.uint8)
    for k in range(8):
        ids[drawn(ids.shape, uv[d['tl'][d['stuff'] == k]] * 1024) > 0] = k + 1
    # How high each spot is on the soldier's back, for soot and dust.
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
    lip = np.clip(bare * 1.6, 0, 1) - bare
    shade = ao ** .85 * (1 + (grime - .5) * .45 + (streak - .5) * .5) * (1 - lip * .5)
    paint = ids == PAINT
    shade = np.where(paint, shade / np.quantile(shade[paint], .8), 0)
    colour = srgb(np.clip(shade, 0, 2)[..., None] * .5)
    rough = np.where(paint, .52 + (grime - .5) * .5, .6)
    for k, (c, r) in LOOK.items():
        m = ids == k
        v = ao ** .9 * (1 + (grime - .5) * .7 + (streak - .5) * .4)
        v = v * (1 + edge * 5) if k in (STEEL, DARK, BRASS) else v
        colour = np.where(m[..., None], srgb(np.clip(v, .05, 3)[..., None] * np.float32(c)), colour)
        rough = np.where(m, np.clip(r + (grime - .5) * .6, .15, 1), rough)
    colour = colour * (1 - bare[..., None]) + srgb(np.float32([.33, .33, .34]) * np.clip(ao, .3, 1)[..., None]) * bare[..., None]
    rough = rough * (1 - bare) + .4 * bare
    soot = np.clip((1.045 - high) / .06, 0, 1) * np.clip(.35 + grime, 0, 1) * (ids != LAMPS)
    colour, rough = colour * (1 - soot[..., None] * .72), rough + soot * .2
    mask = np.zeros((1024, 1024, 3), np.float32)
    mask[..., 1] = paint * (1 - bare)
    write(f'p{i}', colour.astype(np.float32), slopes, rough, mask)
    kinds = np.array([0, METAL, 0, TEAM, LAMP, 0, 0, METAL])[d['stuff']]
    layer, q = 9, i + 1
    d['W'] = rigid(d['co'], 'chest')
    a = part(d, d['tv'], d['tl'], d['side'], onto(q), layer, kinds)
    s = d['side'] == 1
    b = part(d, d['tv'][s], d['tl'][s], np.zeros(s.sum(), int), onto(q), layer, kinds[s])
    for k in ('co', 'nor'):
        b[k] = b[k] * [-1, 1, 1]
    b['tri'] = b['tri'][:, ::-1]
    done(f'pack{i}', join(a, b), [4800, 6400, 4600][i], cover=False)
