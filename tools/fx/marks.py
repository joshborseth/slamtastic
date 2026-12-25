"""Paints what stays on surfaces: bullet holes by material, blood, scorched ground, wet patches. 8 by 8 cells of 256, big ones take four.
Picture `a` is colour and cover, picture `b` is the slope of the surface (red, green) and how rough it is (blue)."""
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree

S = 256
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
cl = lambda x, a=0.0, b=1.0: np.clip(x, a, b)

def grid(n):
    y, x = (np.mgrid[0:n, 0:n] + 0.5) / n * 2 - 1; return x, -y, np.hypot(x, y), np.arctan2(-y, x)
def fbm(rng, n, scale, octaves=5, gain=0.55):
    out = np.zeros((n, n)); a = 1.0; t = 0
    for o in range(octaves):
        m = max(2, int(scale * 2 ** o)); g = rng.standard_normal((m + 3, m + 3)); q = np.linspace(0, m, n); out += a * map_coordinates(g, np.meshgrid(q, q, indexing='ij'), order=3); t += a * a; a *= gain
    return out / np.sqrt(t)
def round_noise(rng, a, scale, octaves=4):
    """Noise that goes around a circle and meets itself."""
    out = 0; k = 1.0; t = 0
    for o in range(octaves): m = int(scale * 2 ** o); g = rng.standard_normal(m); out = out + k * map_coordinates(g, [(a / 6.2832 % 1) * m], order=3, mode='grid-wrap'); t += k * k; k *= 0.6
    return out / np.sqrt(t)
def chips(rng, n, many, spread):
    """Flat broken faces, as stone breaks: a height and an edge for each place."""
    p = rng.normal(size=(many, 2)) * spread; x, y, _, _ = grid(n); d, i = cKDTree(p).query(np.stack([x, y], -1).reshape(-1, 2), 2); i = i.reshape(n, n, 2); d = d.reshape(n, n, 2); tilt = rng.normal(size=(many, 2)); q = i[..., 0]
    return (x - p[q, 0]) * tilt[q, 0] + (y - p[q, 1]) * tilt[q, 1], d[..., 1] - d[..., 0]

def pack(rgb, a, h, rough, deep=1.0, n=S):
    gy, gx = np.gradient(gaussian_filter(h, 0.7) * n * 0.5 * deep); l = np.sqrt(gx * gx + gy * gy + 1); x, y, r, _ = grid(n); a = a * cl((1 - np.maximum(abs(x), abs(y))) * 12)
    rgb = np.broadcast_to(rgb, (n, n, 3)) if np.ndim(rgb) < 3 else rgb; return np.dstack([cl(rgb), cl(a)]), np.dstack([-gx / l * 0.5 + 0.5, gy / l * 0.5 + 0.5, np.broadcast_to(rough, (n, n))])

def stone(rng, soft=False, wide=1.0):
    x, y, r, t = grid(S); e = 0.5 * wide * (1 + 0.24 * round_noise(rng, t, 7)); face, edge = chips(rng, S, 42, 0.42); f = fbm(rng, S, 12); bowl = cl(1 - r / e); hole = 0.13 * (1 + 0.12 * round_noise(rng, t, 9))
    h = -np.where(r < e, bowl ** 0.7 * 0.3 + (face * 0.16 + 0.03) * step(0, 0.25, bowl), 0) - step(hole * 1.3, hole * 0.6, r) * 0.4 + f * 0.006
    crack = np.zeros((S, S))
    for i in range(0 if soft else rng.integers(2, 5)): a = rng.uniform(0, 6.283); l = rng.uniform(0.6, 0.92); w = (t - a - 0.22 * np.sin(r * 9 + i) + np.pi) % 6.283 - np.pi; crack = np.maximum(crack, step(0.02, 0.006, abs(w) * r) * step(l, l - 0.25, r) * step(e * 0.8, e, r))
    dust = np.exp(-((r / (e * 1.35)) ** 4)) * (0.45 + 0.2 * f); inside = step(e, e * 0.94, r); a = cl(np.maximum(np.maximum(inside, dust * (0.8 if soft else 0.55)), crack * 0.8))
    c = (0.78 + face * 0.35 + f * 0.05) * inside + (0.86 + f * 0.05) * (1 - inside); c = c * (1 - 0.93 * step(hole * 1.35, hole * 0.75, r)) * (1 - 0.35 * step(0.03, 0.0, edge) * inside) * (1 - crack * 0.75) * (1 - 0.35 * np.exp(-(r / 0.24) ** 2))
    return pack(c[..., None] * np.array([1, 0.975, 0.94]), a, h, 0.95)

def steel(rng, thin):
    x, y, r, t = grid(S); hole = (0.17 if thin else 0.1) * (1 + 0.09 * round_noise(rng, t, 8)); petals = np.cos(t * rng.integers(5, 8) + rng.uniform(0, 6)) * 0.5 + 0.5; f = fbm(rng, S, 8); lip = np.exp(-((r - hole * 1.25) / 0.05) ** 2) * (0.6 + 0.5 * petals)
    h = lip * 0.16 - np.exp(-(r / 0.42) ** 2) * 0.2 - step(hole, hole * 0.8, r) * 0.3; bare = step(0.42, 0.24, r * (1 + 0.16 * round_noise(rng, t, 9))); soot = np.exp(-(r / 0.5) ** 2) * cl(0.75 + 0.3 * round_noise(rng, t, 16)); scratch = step(0.75, 1.0, round_noise(rng, t, 40)) * step(0.72, 0.3, r)
    shine = 0.5 + 0.5 * lip + 0.08 * f; c = (shine * bare + 0.05 * (1 - bare)) * (1 - 0.6 * np.exp(-((r - hole * 1.9) / 0.09) ** 2)) * (1 - 0.97 * step(hole * 1.04, hole * 0.86, r)); heat = np.exp(-((r - 0.36) / 0.09) ** 2)[..., None] * np.array([0.03, 0.0, 0.05]); a = cl(np.maximum(np.maximum(bare, soot * 0.75), scratch * 0.45))
    return pack(c[..., None] * np.array([1, 0.985, 0.95]) + heat, a, h, 0.42 + 0.5 * (1 - bare))

def wood(rng):
    x, y, r, t = grid(S); fib = fbm(rng, S, 3)[:, :1] * 0; g = rng.standard_normal(90); lane = map_coordinates(g, [(x * 0.5 + 0.5) * 80 + 0.4 * np.sin(y * 3)], order=1, mode='grid-wrap'); wide = 0.12 + 0.05 * lane; long = 0.34 + 0.26 * cl(lane * 0.8 + 0.3); q = np.maximum(abs(x) / 0.2, np.hypot(x / 0.24, y / np.maximum(long, 0.1))); torn = step(1.05, 0.8, q); hole = np.hypot(x / 0.1, y / 0.14) * (1 + 0.12 * lane)
    h = -torn * (0.14 + 0.07 * lane) - step(1.1, 0.7, hole) * 0.4 + np.exp(-((q - 1.05) / 0.12) ** 2) * 0.06; fresh = np.array([1.35, 1.02, 0.66]); c = (0.78 + lane * 0.12)[..., None] * fresh * (1 - 0.94 * step(1.25, 0.75, hole))[..., None]; bruise = np.exp(-(np.hypot(x / 0.36, y / 0.55)) ** 4) * 0.35
    a = np.maximum(torn, bruise); c = np.where((torn > 0.5)[..., None], c, c * 0.35); return pack(c, a, h, 0.9)

def crater(rng, loose):
    x, y, r, t = grid(S); e = 0.42 * (1 + 0.16 * round_noise(rng, t, 8)); f = fbm(rng, S, 14); clods = cl(fbm(rng, S, 20, 3) - 0.5) * np.exp(-((r - 0.62) / 0.2) ** 2); h = -cl(1 - r / e) ** 0.8 * 0.34 + np.exp(-((r - e * 1.1) / 0.13) ** 2) * 0.12 + clods * 0.09 + f * 0.012
    rays = cl(0.55 + 0.5 * round_noise(rng, t, 18)); a = cl(np.maximum(step(e * 1.5, e * 1.05, r), np.exp(-(r / 0.62) ** 3) * rays)); c = 0.74 + f * 0.08 - 0.38 * step(e, e * 0.2, r) + 0.12 * np.exp(-((r - e * 1.1) / 0.1) ** 2)
    return pack(c[..., None] * (np.array([1, 0.96, 0.9]) if loose else np.array([0.72, 0.64, 0.56])), a * 0.95, h, 0.97)

def glass(rng):
    x, y, r, t = grid(S); a = np.zeros((S, S)); n = rng.integers(11, 17); ang = np.sort(rng.uniform(0, 6.283, n)); lens = rng.uniform(0.5, 0.95, n)
    for q, l in zip(ang, lens): w = (t - q - 0.06 * np.sin(r * 14 + q * 5) + np.pi) % 6.283 - np.pi; a = np.maximum(a, step(0.016, 0.004, abs(w) * r) * step(l, l * 0.6, r))
    k = np.searchsorted(ang, t % 6.283) % n; off = rng.uniform(-0.05, 0.05, (4, n))
    for i, q in enumerate((0.2, 0.34, 0.52, 0.74)): a = np.maximum(a, step(0.012, 0.003, abs(r - q - off[i][k])) * (rng.uniform(0, 1, n)[k] > 0.18 + i * 0.16) * 0.85)
    hole = 0.09 * (1 + 0.2 * round_noise(rng, t, 9)); frost = np.exp(-(r / 0.17) ** 2) * 0.75; c = 0.9 * (1 - step(hole * 1.1, hole * 0.8, r)); return pack(c[..., None] * np.array([0.93, 1, 1.0]), cl(np.maximum(np.maximum(a * 0.8, frost), step(hole * 1.1, hole * 0.9, r))), -a * 0.06, 0.35)

def cloth(rng):
    x, y, r, t = grid(S); e = 0.16 * (1 + 0.3 * round_noise(rng, t, 9)); a = np.maximum(step(e * 1.2, e, r), step(e * 2.6, e, r) * cl(0.4 + 0.5 * round_noise(rng, t, 30)) * 0.8); c = np.where(r < e, 0.015, 0.16); return pack(c[..., None] * np.array([1, 0.95, 0.9]), a, -step(e * 1.3, e * 0.8, r) * 0.2, 0.95)

def dabs(n, list_, soft=1.0):
    """Drops of blood as height: (x, y, half width, stretch, turn)."""
    x, y, _, _ = grid(n); h = np.zeros((n, n))
    for a, b, w, s, t in list_:
        i0, i1, j0, j1 = [int(cl(v, 0, n)) for v in ((1 - b - w * s * 1.6) * n / 2, (1 - b + w * s * 1.6) * n / 2 + 1, (a + 1 - w * s * 1.6) * n / 2, (a + 1 + w * s * 1.6) * n / 2 + 1)]
        X, Y = x[i0:i1, j0:j1] - a, y[i0:i1, j0:j1] - b; u, v = X * np.cos(t) + Y * np.sin(t), -X * np.sin(t) + Y * np.cos(t); q = np.hypot(u / (w * s), v / (w * (1 + 0.35 * u / (w * s) * (s > 1.3)))); h[i0:i1, j0:j1] = np.maximum(h[i0:i1, j0:j1], cl(1 - q ** 2) ** 0.6 * min(1.0, 0.3 + 9 * w))
    return h
def blood(h, rng, mist=0.0):
    """Height of the wet into paint: thin places are bright and let the wall through, thick ones nearly black, and it dries darkest along its edge."""
    n = h.shape[0]; w = [fbm(rng, n, 10, 4) * 2.6 for _ in range(2)]; j, i = np.meshgrid(np.arange(n), np.arange(n)); h = map_coordinates(h, [i + w[0], j + w[1]], order=1); f = fbm(rng, n, 16, 4)
    s = gaussian_filter(h, 0.6); cover = step(0.07, 0.2, s); deep = gaussian_filter(h, 2.2); rim = cover * (1 - step(0.25, 0.75, gaussian_filter(cover, 2.4))); thick = cl(deep * 1.15 + f * 0.09 - 0.1)
    c = np.array([0.33, 0.011, 0.01]) * (1 - 0.78 * thick)[..., None] * (1 - 0.35 * rim)[..., None]; a = cover * cl(0.88 + 0.3 * thick + 0.3 * rim + f * 0.05); a = np.maximum(a, cl(mist * (0.75 + f * 0.6)))
    return pack(c, a, gaussian_filter(np.minimum(h, 0.7), 1.6) * 0.035, 0.2 + 0.35 * (1 - thick))
def splat(rng, way):
    """Hits the wall with speed: a torn mass, threads that point away from it, and spray as fine as dust."""
    l = [(rng.normal() * 0.11, -0.34 * way + rng.normal() * 0.09, rng.uniform(0, 1) ** 2 * 0.07 + 0.02, rng.uniform(1, 2), rng.uniform(1.0, 2.1)) for _ in range(34)]
    lobe = rng.uniform(0, 6.283, 7); far = rng.uniform(0.5, 1.25, 7)
    for i in range(3400):
        q = rng.integers(0, 7); a = np.pi / 2 + rng.normal() * 0.62 if way and rng.uniform() < 0.86 else rng.uniform(0, 6.283); near = np.cos(a - (lobe[q] * 0.18 + 1.0 if way else lobe[q])); d = (0.05 + rng.gamma(1.6, 0.2)) * (0.55 + 0.6 * far[q] * max(near, 0) ** 4) * (1.35 if way else 1.0)
        if d > 1.25: continue
        w = 0.0035 + 0.055 * rng.uniform(0, 1) ** 9 * (1.25 - d * 0.7) + 0.004 * rng.uniform(); l.append((np.cos(a) * d, np.sin(a) * d - 0.34 * way, w, 1 + rng.uniform(0.4, 2.6) * (d if way else 0.45 * d) * (1.6 if way else 1), a + rng.normal() * 0.08))
    x, y, r, t = grid(S); return blood(dabs(S, l), rng, np.exp(-(((x / 0.36) ** 2 + ((y + 0.22 * way) / 0.42) ** 2))) * 0.42)
def drips(rng):
    l = [(rng.normal() * 0.2, 0.62 + rng.normal() * 0.12, rng.uniform(0.02, 0.085), rng.uniform(1, 1.8), rng.uniform(0, 3)) for _ in range(26)] + [(rng.normal() * 0.36, 0.6 + rng.normal() * 0.2, 0.004 + 0.03 * rng.uniform() ** 6, 1, 0) for _ in range(420)]; h = dabs(S, l); x, y, _, _ = grid(S)
    for _ in range(9): a, e, w = rng.normal() * 0.24, rng.uniform(-0.85, 0.35), rng.uniform(0.006, 0.017); wob = 0.012 * np.sin(y * 9 + a * 30); h = np.maximum(h, cl(1 - abs(x - a - wob) / w) ** 0.5 * (y < 0.62) * step(e, e + 0.03, y) * 0.42); h = np.maximum(h, dabs(S, [(a + 0.012 * np.sin(e * 9 + a * 30), e, w * 1.35, 1.35, 1.57)]))
    return blood(h, rng)
def pool(rng):
    """The cover is a height here: the page lets it rise, so the pool spreads."""
    x, y, r, t = grid(S); e = 0.72 * (1 + 0.13 * round_noise(rng, t, 6) + 0.05 * fbm(rng, S, 7)); h = cl(1 - (r / e) ** 1.5); return np.dstack([np.broadcast_to(np.array([0.16, 0.004, 0.004]), (S, S, 3)), h]), np.dstack([np.full((S, S), 0.5), np.full((S, S), 0.5), np.full((S, S), 0.07)])

def scorch(rng):
    """Soot that blew out over the ground, thickest in the middle, where the ground itself is broken."""
    n = S * 2; x, y, r, t = grid(n); f = fbm(rng, n, 6, 6); fine = fbm(rng, n, 40, 3); bend = t + 0.1 * f; ray = 0.5 * round_noise(rng, bend, 13, 2) + 0.5 * round_noise(rng, bend, 60, 3) * step(0.1, 0.5, r); e = cl(0.62 + 0.17 * ray + 0.1 * f, 0.2, 0.97)
    soot = cl(1.5 * (1 - (r / e) ** 1.1)) * cl(0.9 + 0.22 * f + 0.14 * fine) + 0.35 * step(0.98, 0.3, r) * cl(0.25 + 0.5 * f); mid = step(0.2, 0.1, r * (1 + f * 0.2)); specks = np.zeros((n, n))
    for _ in range(520): a, d, w = rng.uniform(0, 6.283), rng.uniform(0.2, 0.97), 0.002 + 0.012 * rng.uniform() ** 4; specks = np.maximum(specks, step(1, 0.5, np.hypot(x - np.cos(a) * d, y - np.sin(a) * d) / w))
    face, edge = chips(rng, n, 160, 0.2); h = -mid * (0.05 + 0.03 * face) + f * 0.004; c = (0.028 + 0.03 * cl(f) + mid * (0.035 + 0.05 * cl(face + 0.3)))[..., None] * np.array([1, 0.94, 0.88]); return pack(c, cl(np.maximum(soot, specks * 0.8)), h, 0.95, n=n)
def wet(rng):
    x, y, r, t = grid(S); e = 0.75 * (1 + 0.16 * round_noise(rng, t, 6)); return pack(np.array([0.05, 0.055, 0.06]), cl((1 - r / e) * 2.4) * 0.5, np.zeros((S, S)), 0.1)
def scrape(rng):
    x, y, r, t = grid(S); g = rng.standard_normal(70); lane = map_coordinates(g, [(y * 0.5 + 0.5) * 60 + 0.6 * np.sin(x * 2)], order=1, mode='grid-wrap'); a = cl(lane * 0.8) * step(0.6, 0.2, abs(y)) * step(1, 0.4, abs(x)); return pack((0.72 + 0.1 * lane)[..., None] * np.ones(3), a * 0.7, -a * 0.03, 0.8)

if __name__ == '__main__':
    rng = np.random.default_rng(8); A = np.zeros((S * 8, S * 8, 4), np.float32); B = np.zeros((S * 8, S * 8, 3), np.float32); B[..., :2] = 0.5; B[..., 2] = 0.9
    put = lambda i, p, k=1: (A.__setitem__((slice(i // 8 * S, (i // 8 + k) * S), slice(i % 8 * S, (i % 8 + k) * S)), p[0]), B.__setitem__((slice(i // 8 * S, (i // 8 + k) * S), slice(i % 8 * S, (i % 8 + k) * S)), p[1]))
    rows = [lambda: stone(rng)] * 4 + [lambda: stone(rng, True, 1.15)] * 2 + [lambda: stone(rng, False, 1.45)] * 2 + [lambda: steel(rng, True)] * 3 + [lambda: steel(rng, False)] * 1 + [lambda: wood(rng)] * 4 + [lambda: crater(rng, True)] * 2 + [lambda: crater(rng, False)] * 2 + [lambda: glass(rng)] * 2 + [lambda: cloth(rng)] * 2 + [lambda: splat(rng, 1)] * 5 + [lambda: splat(rng, 0)] * 3 + [lambda: drips(rng)] * 4 + [lambda: pool(rng)] * 2 + [lambda: wet(rng)] * 2
    for i, f in enumerate(rows): put(i, f())
    for i in range(3): put(40 + i * 2, scorch(rng), 2)
    for i in (46, 47, 54, 55): put(i, scrape(rng))
    # Colour goes on past the edge of each mark, or the edge would darken when the picture shrinks.
    w = A[..., 3:] + 1e-4; m = (A[..., 3] < 0.5)[..., None]; low = np.dstack([gaussian_filter(A[..., i] * w[..., 0], 7) for i in range(3)]) / gaussian_filter(w[..., 0], 7)[..., None]; A[..., :3] = np.where(m, low, A[..., :3])
    s = np.where(A[..., :3] <= 0.0031308, A[..., :3] * 12.92, 1.055 * np.clip(A[..., :3], 0.0031308, 1) ** (1 / 2.4) - 0.055); pic = Image.fromarray((np.clip(np.dstack([s, A[..., 3]]), 0, 1) * 255 + 0.5).astype(np.uint8)); pic.save(sys.argv[1], quality=86, method=6, exact=True); Image.fromarray((np.clip(B, 0, 1) * 255 + 0.5).astype(np.uint8)).save(sys.argv[2], quality=88, method=6)
    n = B[..., :2] * 2 - 1; nz = np.sqrt(np.clip(1 - (n ** 2).sum(-1), 0.05, 1)); sun = np.array([-0.55, 0.6, 0.58]); lit = np.clip(n[..., 0] * sun[0] + n[..., 1] * sun[1] + nz * sun[2], 0, 1) * 1.6 + 0.25; back = np.ones((S * 8, S * 8, 1)) * np.array([0.4, 0.38, 0.34]); c = back * (1 - A[..., 3:]) * 1.0 + A[..., :3] * A[..., 3:] * lit[..., None] * np.where(np.arange(S * 8)[:, None, None] < 700, 0.62, 1.0)
    h = np.clip(n[..., 0] * -0.3 + n[..., 1] * 0.33 + nz * 0.89, 0, 1) ** 90 * (B[..., 2] < 0.3) * A[..., 3]; Image.fromarray((np.clip(c + h[..., None] * 0.5, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)).save(sys.argv[3], quality=90)
