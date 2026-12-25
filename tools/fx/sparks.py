"""Paints everything that shines by itself: flashes, glows, streaks, rings, arcs, shards. 8 by 4 cells of 256.
Red is the shape, green the white-hot middle."""
import sys, os
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates

S = 256; SS = 2; N = S * SS
Y, X = (np.mgrid[0:N, 0:N] + 0.5) / N * 2 - 1; Y = -Y; R = np.hypot(X, Y); A = np.arctan2(Y, X)
cl = lambda x, a=0.0, b=1.0: np.clip(x, a, b)
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(cl((x - a) / (b - a)))

def fbm(rng, scale, octaves=5, gain=0.55):
    out = np.zeros((N, N)); a = 1.0; t = 0
    for o in range(octaves):
        m = max(2, int(scale * 2 ** o)); g = rng.standard_normal((m + 3, m + 3)); out += a * map_coordinates(g, [np.linspace(0, m, N)[:, None] * np.ones((1, N)), np.linspace(0, m, N)[None] * np.ones((N, 1))], order=3); t += a * a; a *= gain
    return out / np.sqrt(t)

def polar(rng, base, along, around, octaves=4):
    """Noise that is drawn out away from a point, like gas that shoots from it."""
    x, y = X - base[0], Y - base[1]; a = np.arctan2(x, y) / 6.2832 + 0.5; r = np.hypot(x, y) ** 0.8; out = np.zeros((N, N)); k = 1.0; t = 0
    for o in range(octaves):
        m, n = int(around * 2 ** o), int(along * 2 ** o) + 2; g = rng.standard_normal((m, n + 3)); g = np.concatenate([g, g[:3]]); out += k * map_coordinates(g, [a * m + 0.5, r * n / 2.2 + 0.5], order=3, mode='nearest'); t += k * k; k *= 0.62
    return out / np.sqrt(t)

def tongues(rng, list_, warp=0.05, rough=0.35, base=(0, -0.92)):
    """Licks of burning gas: each has a direction (0 is up), a length and a width, and frays toward its end."""
    wx, wy, tear = fbm(rng, 4), fbm(rng, 4), polar(rng, base, 2.2, 26); out = np.zeros((N, N)); core = np.zeros((N, N)); x0, y0 = X - base[0], Y - base[1]; far = np.hypot(x0, y0); x0 = x0 + wx * warp * cl(far * 1.3); y0 = y0 + wy * warp * cl(far * 1.3)
    for a, l, w, k in list_:
        s = (x0 * np.sin(a) + y0 * np.cos(a)) / l * (1 + tear * rough * 0.55); p = (x0 * np.cos(a) - y0 * np.sin(a)) / w; fat = np.sqrt(cl(s, 0.0, 1)) * (1 - cl(s) ** 1.6) * 1.7 + 0.1 * (1 - cl(s))
        v = np.exp(-(p / np.maximum(fat, 0.02)) ** 2 * 1.4) * step(-0.05, 0.05, s) * step(1.0, 0.45, s) * k
        out = 1 - (1 - out) * (1 - cl(v)); core = np.maximum(core, np.exp(-(p / np.maximum(fat * 0.55, 0.02)) ** 2) * step(-0.03, 0.04, s) * step(0.7, 0.1, s) * k)
    out = cl(out * (1.15 + tear * 0.4 * cl(far * 1.5)) - 0.1 * out); return out ** 1.2, cl(core * out * (1 + tear * 0.35))

def cells(rng):
    out = []; put = lambda r, g=None: out.append((r, np.zeros_like(r) if g is None else g)); soft = np.exp(-R * R * 7) * step(1, 0.6, R)
    for i in range(4): put(*tongues(rng, [(rng.normal() * 0.05, rng.uniform(1.35, 1.8), 0.27, 1)] + [(s * rng.uniform(0.25, 0.75), rng.uniform(0.6, 1.15), rng.uniform(0.12, 0.2), 0.9) for s in (-1, 1, -1, 1)]))
    for i in range(2): put(*tongues(rng, [(rng.normal() * 0.35, rng.uniform(1.1, 1.75), rng.uniform(0.2, 0.36), 1) for _ in range(7)], 0.14))
    for i in range(2): put(*tongues(rng, [(0, 1.75, 0.3, 1), (0.2, 1.3, 0.2, 0.9), (-0.22, 1.25, 0.2, 0.9), (1.35, 0.95, 0.2, 1), (-1.35, 0.95, 0.2, 1), (1.0, 0.7, 0.14, 0.8), (-1.0, 0.7, 0.14, 0.8)], 0.11))
    for n in (5, 6, 4, 7):
        o = rng.uniform(0, 6.28); r, g = tongues(rng, [(o + i * 6.283 / n + rng.normal() * 0.18, rng.uniform(0.5, 0.98), rng.uniform(0.1, 0.19), 1) for i in range(n)], 0.1, 0.4, (0, 0)); m = np.exp(-(R / 0.24) ** 2); put(cl(r + m), cl(g + m * 1.1))
    put(cl(np.exp(-R * R * 8) * 0.6 + 0.4 / (1 + R * R * 60)) * cl(1 - R * R) ** 2, np.exp(-R * R * 60))
    star = lambda x, y, w, l: np.exp(-abs(y) / (w * (1 - cl(abs(x) / l)) + 0.002)) * (1 - cl(abs(x) / l)) ** 1.5
    put(cl(star(X, Y, 0.03, 0.98) + star(Y, X, 0.03, 0.98) + star((X + Y) / 1.414, (X - Y) / 1.414, 0.02, 0.45) + star((X - Y) / 1.414, (X + Y) / 1.414, 0.02, 0.45) + np.exp(-R * R * 40) * 0.7), np.exp(-R * R * 160))
    put(np.exp(-abs(Y) / 0.02) * (1 - cl(abs(X))) ** 2 + np.exp(-(Y / 0.12) ** 2) * (1 - cl(abs(X))) ** 3 * 0.12, np.exp(-abs(Y) / 0.012) * (1 - cl(abs(X) * 1.6)) ** 2)
    put(cl(np.exp(-((R - 0.8) / 0.09) ** 2) * 0.8 + step(0.2, 0.8, R) * step(0.82, 0.78, R) * 0.25) * step(1, 0.93, R), np.exp(-((R - 0.83) / 0.025) ** 2) * 0.5)
    # Streaks point to the right.
    tail = cl((X + 1) / 1.8) ** 1.6 * step(1.0, 0.86, X); put(np.exp(-(Y / (0.18 + 0.55 * cl((X + 1) / 2) ** 2)) ** 2 * 3) * tail, np.exp(-(Y / 0.22) ** 2 * 2) * tail ** 3)
    put(np.exp(-(Y / 0.45) ** 2) * step(1, 0.7, abs(X)), np.exp(-(Y / 0.2) ** 2) * step(1, 0.6, abs(X)))
    put(np.exp(-((R - 0.9) / 0.022) ** 2) + np.exp(-((R - 0.88) / 0.07) ** 2) * 0.18, np.exp(-((R - 0.9) / 0.01) ** 2) * 0.6)
    n = fbm(rng, 6); lines = step(0.1, 0.35, np.sin(A * 9 + n * 1.4) * 0.5 + 0.35); put(cl(np.exp(-((R - 0.82 - n * 0.012) / 0.03) ** 2) * (0.35 + lines) + np.exp(-((R - 0.7) / 0.012) ** 2) * (1 - lines) * 0.5), np.exp(-((R - 0.82) / 0.014) ** 2) * lines * 0.7)
    sh = cl((0.16 * (1 - cl((X + 0.75) / 1.7)) * step(-0.98, -0.72, X) - abs(Y + 0.03 * X)) * 40); put(sh, sh * step(-0.2, 0.25, 0.1 - abs(Y) * 3))
    for k in range(2):
        a = np.zeros((N, N))
        for b in range(3 if k else 2):
            pts = np.cumsum(rng.normal(size=33)) * 0.05; pts -= np.linspace(pts[0], pts[-1], 33); pts += rng.normal(size=33) * 0.035; y = np.interp(X[0], np.linspace(-0.95, 0.95, 33), pts) + (b * 0.02); d = abs(Y - y[None]); a = np.maximum(a, np.exp(-d / 0.012) * step(1, 0.85, abs(X)) * (1 if b == 0 else 0.45))
        put(cl(a + gaussian_filter(a, 16) * 2.2), cl(a * 1.6 - 0.85))
    r2 = R * (1 + fbm(rng, 3) * 0.28); put(step(0.55, 0.3, r2) * 0.9 + np.exp(-R * R * 7) * 0.2, step(0.35, 0.1, r2))
    for i in range(2): r, g = tongues(rng, [(0, 1.8, 0.24, 1), (0.08, 1.3, 0.16, 0.8), (-0.09, 1.2, 0.16, 0.8)], 0.07, 0.6); put(r, g * step(0.3, -0.7, Y))
    s = (Y + 0.95) / 1.85; w = 0.2 * (1 - cl(s)) ** 0.6 * step(-0.02, 0.05, s); d = 0.62 + 0.38 * np.cos(cl(s) ** 0.8 * 24); put(cl(np.exp(-(X / np.maximum(w, 0.004)) ** 2) * (1 - cl(s) ** 1.5) * (0.5 + 0.5 * d) + np.exp(-(X / np.maximum(w * 2.1, 0.01)) ** 2) * 0.28 * (1 - cl(s))) * step(0, 0.03, s), cl(np.exp(-(X / np.maximum(w * 0.5, 0.004)) ** 2) * d ** 2 * (1 - cl(s * 1.25))) * step(0, 0.03, s))
    put(step(0.85, 0.65, R) * (0.55 + 0.45 * step(0.4, 0.8, R)))
    hexes = np.zeros((N, N))
    for i in range(3): a = i * np.pi / 3; hexes = np.maximum(hexes, abs(X * np.cos(a) + Y * np.sin(a)))
    put(cl(step(0.86, 0.8, hexes) * step(0.62, 0.8, hexes) + step(0.8, 0.0, hexes) * 0.22), step(0.03, 0.0, abs(hexes - 0.8)))
    rays = np.zeros((N, N))
    for i in range(26): a = rng.uniform(0, 6.283); d = abs((A - a + np.pi) % 6.283 - np.pi) * R; l0, l1 = rng.uniform(0.15, 0.45), rng.uniform(0.6, 1.0); rays = np.maximum(rays, np.exp(-(d / rng.uniform(0.006, 0.02)) ** 2) * step(l0 - 0.1, l0 + 0.05, R) * step(l1, l1 - 0.35, R))
    put(rays, cl(rays * 1.5 - 0.7) * step(0.9, 0.3, R))
    r, g = tongues(rng, [(i * 6.283 / 11 + rng.normal() * 0.12, rng.uniform(0.4, 0.97), 0.08, 1) for i in range(11)], 0.02, 0.1, (0, 0)); put(cl(r + np.exp(-R * R * 14)), cl(g + np.exp(-R * R * 40)))
    put(step(0.96, 0.9, R), step(0.7, 0.0, R) * 0.5)
    return out

if __name__ == '__main__':
    list_ = cells(np.random.default_rng(11)); im = np.zeros((S * 4, S * 8, 3), np.float32); assert len(list_) == 32, len(list_)
    y, x = (np.mgrid[0:S, 0:S] + 0.5) / S * 2 - 1; edge = cl((1 - np.maximum(abs(x), abs(y))) * 24)
    # Gas thins out before it reaches the end of its picture, or the cut would show.
    gas = step(1, 0.66, abs(x)) * step(-1, -0.5, y); star = step(1, 0.6, np.hypot(x, y))
    for i, (r, g) in enumerate(list_):
        for c, p in enumerate((r, g)): im[i // 8 * S:(i // 8 + 1) * S, i % 8 * S:(i % 8 + 1) * S, c] = cl(p).reshape(S, SS, S, SS).mean((1, 3)) * edge * (gas if i < 8 or i in (24, 25) else star if i < 12 or i in (23, 30) else 1)
    im[..., 2] = im[..., 0]; Image.fromarray((im * 255 + 0.5).astype(np.uint8)).save(sys.argv[1], quality=90, method=6)
    f = im[..., :1] * np.array([5, 2.6, 0.9]) + im[..., 1:2] * 4; Image.fromarray(((1 - np.exp(-f)) ** (1 / 2.2) * 255).astype(np.uint8)).save(sys.argv[2], quality=90)
