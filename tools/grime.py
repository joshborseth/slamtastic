"""Paints public/tex/grime.webp: what time does to walls and floors, eight marks that darken what lies under them. White leaves it as it is.

uv run --with pillow --with numpy --with scipy python3 tools/grime.py
"""
import os

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree

N = 512
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'tex', 'grime.webp')
Y, X = np.meshgrid(np.linspace(0, 1, N), np.linspace(0, 1, N), indexing='ij')


def noise(seed, wide=1.0, tall=1.0, fall=1.8, low=2.0):
    r = np.random.default_rng(seed)
    f = np.fft.fft2(r.normal(size=(N, N)))
    y, x = np.meshgrid(np.fft.fftfreq(N) * N, np.fft.fftfreq(N) * N, indexing='ij')
    d = np.hypot(x * wide, y * tall)
    d[0, 0] = 1
    a = np.fft.ifft2(f * d ** -fall * (1 - np.exp(-(d / low) ** 2))).real
    return np.argsort(np.argsort(a.ravel())).reshape(N, N) / N ** 2


step = lambda a, b, v: np.clip((v - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((v - a) / (b - a), 0, 1))
# Fades out before the edge of the cell, unevenly.
rim = lambda s, soft=0.25: step(0, soft, np.minimum(np.minimum(X, 1 - X), np.minimum(Y, 1 - Y)) - 0.02 + (noise(s, fall=1.6) - 0.5) * 0.1)
sides = lambda soft=0.12: step(0, soft, np.minimum(X, 1 - X) - 0.01)
blot = lambda s, r=0.42, ragged=0.5: step(0, 0.4, 1 - np.hypot(X - 0.5, Y - 0.5) / r + (noise(s, fall=1.7) - 0.5) * ragged)


def runs(seed, thick=0.55):
    """Water that ran down from the upper edge: each run ends where it dried up."""
    long = noise(seed, 1, 40, 1.5, 3)
    ends = np.repeat(gaussian_filter(np.random.default_rng(seed).random(N), 5)[None], N, 0)
    ends = (ends - ends.min()) / np.ptp(ends)
    body = step(1 - thick, 1, long * 0.75 + ends * 0.35) * step(0, 0.35, ends * 1.15 - Y + 0.12)
    return body * step(0, 0.03, Y - 0.005) * step(0, 0.2, 1 - Y) * sides()


def paint(k, colour, k2=None, colour2=None):
    out = 1 - k[..., None] * (1 - np.array(colour))
    if k2 is not None:
        out = out * (1 - k2[..., None] * (1 - np.array(colour2)))
    return out


def cracks():
    r = np.random.default_rng(5)
    p = r.random((26, 2))
    wy, wx = (noise(31) - 0.5) * 0.07 + (noise(33, fall=1.1) - 0.5) * 0.012, (noise(32) - 0.5) * 0.07 + (noise(34, fall=1.1) - 0.5) * 0.012
    d, i = cKDTree(p).query(np.stack([Y + wy, X + wx], -1).reshape(-1, 2), k=2)
    gap = (d[:, 1] - d[:, 0]).reshape(N, N)
    # Only some of the walls between cells have split.
    pair = (i.min(1) * 31 + i.max(1) * 7).reshape(N, N) % 5
    line = step(0.007, 0.0015, gap) * (pair < 3) * blot(35, 0.5, 0.7)
    chip = step(0.03, 0.0, gap) * step(0.6, 0.8, noise(36, fall=1.4)) * (pair < 3) * blot(35, 0.5, 0.7)
    return paint(np.clip(line, 0, 1), [0.16, 0.14, 0.12], chip, [0.72, 0.68, 0.62])


a = np.hypot(X - 0.5, Y - 0.5)
ray = noise(41, fall=1.5)[(np.arctan2(Y - 0.5, X - 0.5) / 2 / np.pi * N).astype(int) % N, (a * 60).astype(int) % N]
scorch = step(0.5, 0.05, a + (ray - 0.5) * 0.12 + (noise(42) - 0.5) * 0.24) * (0.8 + 0.2 * noise(43, fall=1.2))
drip = runs(12, 0.6)
CELLS = [
    paint(runs(11, 0.62) * 0.75, [0.34, 0.3, 0.25], runs(13, 0.3), [0.55, 0.5, 0.42]),
    paint(drip * 0.9, [0.5, 0.24, 0.09], runs(14, 0.35), [0.62, 0.4, 0.22]),
    paint(rim(21) * step(0.25, 0.85, noise(22, fall=1.5)) * (0.5 + 0.4 * noise(26, fall=1.2)), [0.44, 0.37, 0.29]),
    paint(rim(23) * step(0.42, 0.75, noise(24, fall=1.6)) * 0.9, [0.4, 0.5, 0.2], rim(23) * step(0.6, 0.9, noise(25, fall=1.2)) * 0.6, [0.4, 0.4, 0.25]),
    cracks(),
    paint(scorch * 0.96, [0.07, 0.06, 0.055]),
    paint(blot(51, 0.45, 0.8) * (0.65 + 0.25 * noise(53, fall=1.3)), [0.2, 0.17, 0.15], blot(52, 0.3, 0.9) * 0.5, [0.4, 0.36, 0.34]),
    paint(blot(61, 0.47, 0.9) * step(0.3, 0.7, noise(62, fall=1.4)) * (0.55 + 0.4 * noise(63, fall=1.1)), [0.55, 0.27, 0.11]),
]
sheet = np.concatenate([np.concatenate(CELLS[:4], 1), np.concatenate(CELLS[4:], 1)], 0)
Image.fromarray((np.clip(sheet, 0, 1) * 255).astype(np.uint8)).save(OUT, quality=88, method=6)
print(os.path.getsize(OUT) // 1024, 'KB')
