"""Step 5b. Takes away what nobody sees of the four outfits - the shirt under a carrier, the carrier behind a pouch - and works out where little light gets in between the rest.

blender -b --factory-startup -t 4 -P tools/soldiers/shadows.py -- <scratch folder> [which]
"""
import sys

import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

RAW, *MORE = sys.argv[sys.argv.index('--') + 1:]
rng = np.random.default_rng(1)
RAYS = rng.normal(size=(56, 3))
RAYS /= np.linalg.norm(RAYS, axis=1, keepdims=True)
for i in MORE or '0123':
    file = f'{RAW}/../made/kit{i}.npz'
    p = dict(np.load(file))
    if 'ao' in p:
        print(file, 'was done before')
        continue
    co, tri = p['co'], p['tri']
    tree = BVHTree.FromPolygons([Vector(v) for v in co], tri.tolist())
    T = co[tri]
    n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    mid = T.mean(1)
    # Hands, arms, shoulders and lower legs move too much to say what they hide.
    near = (np.abs(mid[:, 0]) < .24) & (mid[:, 1] > .84) & (mid[:, 1] < 1.38) & (p['layer'][tri[:, 0]] != 255)
    stay = np.ones(len(tri), bool)
    for t in np.flatnonzero(near):
        free = 0
        for w in ((1, 1, 1), (5, 1, 1), (1, 5, 1), (1, 1, 5)):
            s = Vector(np.average(T[t], 0, w) + n[t] * .001)
            for r in RAYS:
                free += tree.ray_cast(s, Vector(r if r @ n[t] > 0 else -r), .4)[0] is None
            if free > 2:
                break
        stay[t] = free > 2
    spots, at = np.unique(np.c_[np.round(co, 4), np.round(p['nor'], 1)], axis=0, return_inverse=True)
    open_ = np.empty(len(spots))
    for k, q in enumerate(spots):
        m = q[3:] / (np.linalg.norm(q[3:]) + 1e-9)
        s = Vector(q[:3] + m * .004)
        light, all_ = 0, 0
        for r in RAYS:
            c = r @ m
            hit = tree.ray_cast(s, Vector(r if c > 0 else -r), .14)[3]
            light, all_ = light + abs(c) * (1 if hit is None else (hit / .14) ** .7 * .8), all_ + abs(c)
        open_[k] = light / all_
    # The pictures have the small shadows already.
    p['ao'] = np.clip(.3 + open_[at.ravel()] * .85, 0, 1)
    p['ao'][p['layer'] == 255] = 1
    print(f'kit{i}:', len(tri), 'triangles,', int((~stay).sum()), 'of them hidden; light', np.quantile(p['ao'], [.05, .25, .5]).round(2), flush=True)
    tri = tri[stay]
    used = np.unique(tri)
    to = np.full(len(co), -1)
    to[used] = np.arange(len(used))
    p = {k: to[tri] if k == 'tri' else v[used] if v.shape[:1] == (len(co),) else v for k, v in p.items()}
    np.savez_compressed(file, **p)
