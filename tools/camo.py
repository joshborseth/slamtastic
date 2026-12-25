"""Draws the patterns for cloth (CAMOS in shared/look.ts), each a square that repeats: public/tex/camo/*.webp.
Red is where the dark tone goes, green the second one, blue the pale one; what is left keeps the cloth's own colour.
  uv run --with numpy --with pillow python3 tools/camo.py public/tex/camo"""
import sys, os
import numpy as np
from PIL import Image

N, BIG = 512, 1024
rng = np.random.default_rng(7)
fy, fx = np.meshgrid(np.fft.fftfreq(BIG), np.fft.fftfreq(BIG), indexing='ij')
yy, xx = np.mgrid[0:BIG, 0:BIG]

def noise(sx, sy=None, turn=0.0):
    """Soft random hills, `sx` by `sy` pixels wide, that go on over the edges. Even: every height is as common as any other."""
    sy = sy or sx; c, s = np.cos(turn), np.sin(turn); u, v = fx * c + fy * s, -fx * s + fy * c
    a = np.fft.ifft2(np.fft.fft2(rng.standard_normal((BIG, BIG))) * np.exp(-2 * np.pi ** 2 * ((u * sx) ** 2 + (v * sy) ** 2))).real
    r = np.empty(BIG * BIG); r[np.argsort(a.ravel())] = np.linspace(0, 1, BIG * BIG); return r.reshape(BIG, BIG)
def even(a): r = np.empty(a.size); r[np.argsort(a.ravel())] = np.linspace(0, 1, a.size); return r.reshape(a.shape)
def bent(a, dx, dy): return a[np.round(yy + dy).astype(int) % BIG, np.round(xx + dx).astype(int) % BIG]
def rough(big, small, k): return even(big + small * k)
def cells(n, wide=1.0, turn=0.0):
    """The nearest of n points that repeat, and how much nearer it is than the next one."""
    p = rng.random((n, 2)) * BIG; c, s = np.cos(turn), np.sin(turn); best = np.full((BIG, BIG), 1e9); second = best.copy(); who = np.zeros((BIG, BIG), int)
    for i, (px, py) in enumerate(p):
        dx, dy = (xx - px + BIG / 2) % BIG - BIG / 2, (yy - py + BIG / 2) % BIG - BIG / 2; d = np.hypot((dx * c + dy * s) / wide, -dx * s + dy * c)
        near = d < best; second = np.where(near, best, np.minimum(second, d)); best = np.where(near, d, best); who[near] = i
    return who, second - best

def woodland():
    a, b, c = (rough(noise(46, 34), noise(9), 0.24) for _ in range(3)); return c > 0.72, b > 0.62, a < 0.24
def digital():
    s = 16; low = lambda a: np.kron(a[s // 2::s, s // 2::s], np.ones((s, s))); a, b, c = (low(rough(noise(52, 34), noise(12), 0.5)) for _ in range(3)); return c > 0.76, b > 0.64, a < 0.24
def tiger():
    w = (noise(60) - 0.5) * 90 + (noise(16) - 0.5) * 22; a = bent(noise(150, 13), noise(40) * 40, w); b = bent(noise(130, 20), noise(40) * 40, w); return a > 0.7, b > 0.66, b < 0.2
def splinter():
    who, _ = cells(150, 2.6, 0.5); t = rng.random(150)[who]; other, _ = cells(90, 2.2, -0.75); o = rng.random(90)[other]; dark, second, pale = (t > 0.74), (o > 0.68), (o < 0.2)
    # Short strokes of rain across it, all one way.
    rain = np.zeros((BIG, BIG), bool)
    for _ in range(260):
        x, y, long = rng.integers(BIG), rng.integers(BIG), rng.integers(26, 64); k = np.arange(long)
        for w in range(3): rain[(y + k) % BIG, (x + w + k // 7) % BIG] = True
    return dark | rain, second, pale
def fleck():
    def dots(k, r, where):
        out = np.zeros((BIG, BIG), bool)
        for _ in range(k):
            x, y = rng.integers(BIG, size=2); q = r * (0.5 + rng.random()); n = int(q) + 2
            if where[y, x] < 0.5: continue
            gy, gx = np.mgrid[-n:n + 1, -n:n + 1]; m = np.hypot(gx, gy) < q; out[(y + gy[m]) % BIG, (x + gx[m]) % BIG] = True
        return out
    a, b, c = rough(noise(30), noise(10), 0.4), rough(noise(34), noise(10), 0.4), rough(noise(30), noise(10), 0.4)
    return (c > 0.84) | dots(1500, 9, c), (b > 0.8) | dots(1500, 10, b), (a > 0.93) | dots(700, 7, a)
def brush():
    turn = 0.32; rag = noise(26, 2.2, turn) * 34 + noise(9, 1.6, turn) * 16; a, b = (even(bent(noise(105, 27, turn), rag, rag * 0.5) + noise(40, 2.0, turn) * 0.16) for _ in range(2)); return a > 0.7, b > 0.7, (a < 0.13)
def contour():
    h = rough(noise(88), noise(40), 0.3) * 15; gy, gx = np.roll(h, -1, 0) - np.roll(h, 1, 0), np.roll(h, -1, 1) - np.roll(h, 1, 1); slope = np.hypot(gx, gy) / 2 + 1e-4; far = np.abs(h - np.round(h)) / slope; fifth = np.round(h) % 5 == 0
    return far < np.where(fifth, 5.0, 2.5), np.floor(h + 0.5) % 5 == 2, np.floor(h + 0.5) % 5 == 4
def hexes():
    nx, ny = 14, 16; w, h = BIG / nx, BIG / ny; best = np.full((BIG, BIG), 1e9); second = best.copy(); who = np.zeros((BIG, BIG), int); tone = noise(56)
    vals = []
    for j in range(ny):
        for i in range(nx):
            px, py = (i + 0.5 * (j % 2)) * w, j * h; dx, dy = np.abs((xx - px + BIG / 2) % BIG - BIG / 2), np.abs((yy - py + BIG / 2) % BIG - BIG / 2); dy = dy * (w * 0.8660254 / h); d = np.maximum(dx, dx * 0.5 + dy * 0.8660254)
            near = d < best; second = np.where(near, best, np.minimum(second, d)); best = np.where(near, d, best); who[near] = len(vals); vals.append(tone[int(py) % BIG, int(px) % BIG] * 0.7 + rng.random() * 0.3)
    t = even(np.array(vals)); t = t[who]; line = second - best < 5; return (t > 0.72) | line, (t > 0.48) & (t <= 0.72) & ~line, (t < 0.17) & ~line

def save(folder, name, layers):
    dark, second, pale = (np.asarray(x, float) for x in layers); second = second * (1 - dark); pale = pale * (1 - dark) * (1 - second)
    a = np.stack([dark, second, pale], -1).reshape(N, 2, N, 2, 3).mean((1, 3)); Image.fromarray((a * 255).round().astype(np.uint8)).save(f'{folder}/{name}.webp', quality=82, method=6)
    print(name, *(round(float(x.mean()), 2) for x in (dark, second, pale)), os.path.getsize(f'{folder}/{name}.webp'))

def main(folder):
    os.makedirs(folder, exist_ok=True)
    for name, make in dict(woodland=woodland, digital=digital, tiger=tiger, splinter=splinter, fleck=fleck, brush=brush, contour=contour, hex=hexes).items(): save(folder, name, make())
main(*sys.argv[1:])
