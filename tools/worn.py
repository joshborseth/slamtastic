"""Makes the surface `worn`: steel whose paint chips off, for client/gfx/materials.ts. Also the noise that decides where.

uv run --with pillow --with numpy --with scipy python3 tools/worn.py <download folder>
worn_diff: the rust below, and in alpha how well the paint holds at each spot (even spread, so 0.3 leaves 70 % painted).
"""
import os
import sys

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

from slopes import slopes

SRC, OUT = sys.argv[1], os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'tex')
N = 1024
load = lambda n: np.asarray(Image.open(f'{SRC}/tex/{n}.jpg').convert('RGB').resize((N, N), Image.LANCZOS)).astype(np.float32) / 255
soft = lambda a, s: gaussian_filter(a, s, mode='wrap')
even = lambda a: (np.argsort(np.argsort(a.ravel())) / (a.size - 1)).reshape(a.shape).astype(np.float32)

chips, arm, orange, coarse = load('rusty_metal_04_diff'), load('rusty_metal_04_arm'), load('rusty_metal_02_diff'), load('rust_coarse_01_diff')
light = chips @ np.array([.3, .5, .2], np.float32)
hold = even(0.8 * soft(light, 1.0) + 0.55 * soft(light, 6) - 0.45 * soft(light, 60))
# Rust: the dark flakes where the picture has them, elsewhere coarse rust, with orange blooms along the edge of the paint.
bare = np.clip((0.42 - light) / 0.12, 0, 1)[..., None]
rust = chips * bare + coarse * 0.95 * (1 - bare)
o = np.clip(orange * [1.0, 0.72, 0.42], 0, 1)
bloom = np.clip(1 - np.abs(hold - 0.5) * 2.2, 0, 1)[..., None] * 0.35 + 0.18
rust = rust * (1 - bloom) + o * bloom * [0.95, 0.75, 0.6]
rust = np.clip(rust * [1.22, 1.0, 0.86], 0, 1)
Image.fromarray((np.dstack([rust, hold]) * 255).astype(np.uint8), 'RGBA').save(f'{OUT}/worn_diff.webp', quality=84, method=6, exact=True)
slopes(f'{OUT}/worn_nor.avif', Image.open(f'{SRC}/tex/rusty_metal_04_nor.jpg').convert('RGB').resize((N, N), Image.LANCZOS))
rough = np.clip(0.72 + 0.25 * (1 - light) + (arm[..., 1] - arm[..., 1].mean()) * 0.4, 0, 1)
Image.fromarray((np.dstack([arm[..., 0], rough, np.full_like(rough, 0.25)]) * 255).astype(np.uint8)).save(f'{OUT}/worn_arm.webp', quality=80, method=6)


def noise(seed, wide, tall, fall=1.7, low=3.0, n=512):
    """Tiling noise, `wide` and `tall` how stretched it is, little of it slower than `low` waves across."""
    r = np.random.default_rng(seed)
    f = np.fft.fft2(r.normal(size=(n, n)))
    y, x = np.meshgrid(np.fft.fftfreq(n) * n, np.fft.fftfreq(n) * n, indexing='ij')
    d = np.hypot(x * wide, y * tall)
    d[0, 0] = 1
    f *= d ** -fall * (1 - np.exp(-(d / low) ** 2))
    f[0, 0] = 0
    return even(np.fft.ifft2(f).real.astype(np.float32))


# Red: slow patches. Green: runs of rust and rain down a wall. Blue: fine mottling. Alpha: larger patches again.
Image.fromarray((np.dstack([noise(1, 1, 1, 1.9, 4), noise(2, 1, 9, 1.4, 14), noise(3, 1, 1, 1.0, 12), noise(4, 1, 1.4, 2.3, 2)]) * 255).astype(np.uint8), 'RGBA').save(f'{OUT}/noise.webp', quality=90, method=6, exact=True)
