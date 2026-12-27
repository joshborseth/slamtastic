"""Writes the picture of a surface's bumps, small. For textures.py and worn.py."""
import io

import numpy as np
from PIL import Image


def slopes(path, a):
    """`a` tells in red and green how a spot leans; the game works the third number out by itself. WebP keeps colours at half size, so it blurs one lean into the other. AVIF does not have to:
    the smallest one is taken that is as near to `a` as the WebP would be, give or take a fifteenth."""
    a = np.asarray(a)[..., :3].copy()
    a[..., 2] = a[..., :2].astype(int).sum(2) // 2
    im = Image.fromarray(a)

    def write(kind, **how):
        b = io.BytesIO(); im.save(b, kind, **how); b = b.getvalue()
        return b, np.sqrt(((np.asarray(Image.open(io.BytesIO(b)).convert('RGB')).astype(np.float32) - a)[..., :2] ** 2).mean())
    old, near = write('webp', quality=88, method=6)
    low, high, best = 50, 90, None
    while low < high:
        q = (low + high) // 2; got, off = write('avif', quality=q, subsampling='4:4:4', speed=6)
        if off <= near * 1.07: high, best = q, (got, off, q)
        else: low = q + 1
    if not best:
        got, off = write('avif', quality=high, subsampling='4:4:4', speed=6); best = (got, off, high)
    with open(path, 'wb') as f: f.write(best[0])
    print(f'{path.split("/")[-1]}: quality {best[2]}, {len(old) // 1000} -> {len(best[0]) // 1000} KB, off by {near:.1f} -> {best[1]:.1f} of 255', flush=True)
