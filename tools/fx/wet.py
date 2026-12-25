"""Simulates flying liquid: bursts and sprays of blood, crowns and drops of water. 8 by 8 cells of 256.
Threads shoot out, bead and break into drops; the small ones are stopped by the air and hang as mist. Red is how thick it is, green and blue which way its surface faces.
Run with `uv run --with numba --with scipy --with pillow --with numpy python3 tools/fx/wet.py out.webp look.jpg`"""
import sys
import numpy as np
from numba import njit
from PIL import Image
from scipy.ndimage import gaussian_filter

S = 256; SS = 2; N = S * SS

@njit(fastmath=True, cache=True)
def pour(out, x, y, r, k):
    """Drops as balls: each pixel gets how much liquid lies along its ray. Places from -1 to 1, y up, radius in pixels of the finished cell."""
    n = out.shape[0]
    for i in range(len(x)):
        px, py, R = (x[i] * 0.5 + 0.5) * n, (0.5 - y[i] * 0.5) * n, max(r[i] * n / 256, 0.75); a = k[i] * min(1.0, (r[i] * n / 256 / 0.75) ** 2)
        for v in range(max(0, int(py - R)), min(n, int(py + R) + 2)):
            for u in range(max(0, int(px - R)), min(n, int(px + R) + 2)):
                d = ((u + 0.5 - px) ** 2 + (v + 0.5 - py) ** 2) / (R * R)
                if d < 1: out[v, u] += a * np.sqrt(1 - d) * min(R, 9.0)

def finish(d):
    cover = 1 - np.exp(-d * 0.42); high = gaussian_filter(np.sqrt(np.minimum(d, 30)), 1.1); gy, gx = np.gradient(high * 1.5); l = np.sqrt(gx * gx + gy * gy + 1)
    y, x = (np.mgrid[0:N, 0:N] + 0.5) / N * 2 - 1; edge = np.clip((1 - np.maximum(abs(x), abs(y))) * 12, 0, 1)
    pic = np.stack([cover * edge, -gx / l * 0.5 + 0.5, gy / l * 0.5 + 0.5], -1); return pic.reshape(S, SS, S, SS, 3).mean((1, 3))

class Wet:
    """Drops with a place and a speed. Small ones are soon slowed down."""
    def __init__(s): s.p, s.v, s.r, s.born = np.zeros((0, 3)), np.zeros((0, 3)), np.zeros(0), np.zeros(0)
    def add(s, p, v, r, born=0.0):
        n = len(r); s.p = np.concatenate([s.p, np.broadcast_to(p, (n, 3))]); s.v = np.concatenate([s.v, v]); s.r = np.concatenate([s.r, r]); s.born = np.concatenate([s.born, np.broadcast_to(born, n)])
    def at(s, t, fall, drag):
        t = np.maximum(0, t - s.born)[:, None]; k = (drag / np.clip(s.r, 0.35, 6) ** 0.8)[:, None]; e = np.exp(-k * t); end = np.array([0, -fall, 0]) / k
        return s.p + end * t + (s.v - end) * (1 - e) / k
    def draw(s, t, dt, fall, drag, fade=1.0, floor=None, tilt=0.0, thin=0.0):
        """One picture, open for `dt`: what moves fast is a streak."""
        d = np.zeros((N, N)); on = s.born <= t
        for q in range(6):
            p = s.at(t + dt * q / 6, fall, drag); y = p[:, 1] * np.cos(tilt) - p[:, 2] * np.sin(tilt); k = np.full(len(s.r), fade / 6) * on
            if floor is not None: k = k * np.clip((p[:, 1] - floor) / 0.1 + 0.15, 0, 1) * (p[:, 1] > floor)
            pour(d, p[:, 0], y, s.r * (1 - thin * t), k)
        return d

def strings(rng, w, dirs, slow, fast, r, beads, p=(0, 0, 0), wave=0.05, born=0.0):
    """Threads: rows of beads that leave together, the front ones faster, so each thread is drawn out until it breaks."""
    m = len(dirs); u = np.sort(rng.uniform(0, 1, (m, beads)), 1); lump = 0.35 + 0.65 * np.abs(np.sin(u * rng.uniform(5, 16, (m, 1)) + rng.uniform(0, 6, (m, 1)))) ** 1.5
    size = r[:, None] * lump * (0.5 + 0.7 * u ** 3); side = rng.normal(size=(m, 1, 3)) * wave * np.sin(u * rng.uniform(2, 8, (m, 1)) + rng.uniform(0, 6, (m, 1)))[..., None] + rng.normal(size=(m, beads, 3)) * wave * 0.22
    v = (dirs[:, None] + side) * (slow[:, None] + (fast - slow)[:, None] * u)[..., None]
    w.add(np.repeat(np.broadcast_to(p, (m, 3)), beads, 0), v.reshape(-1, 3), size.ravel(), np.repeat(np.broadcast_to(born, m), beads))

def ball(rng, n): v = rng.normal(size=(n, 3)); return v / np.linalg.norm(v, axis=1)[:, None]
def small(rng, n, lo, hi): return lo + (hi - lo) * rng.uniform(0, 1, n) ** 4

def burst(rng, frames=16):
    """Seen from where the round came: it goes off to every side."""
    w = Wet(); a = rng.uniform(0, 6.283, 9); lobe = lambda d: 0.3 + 0.95 * np.clip(max_dot(d, np.stack([np.cos(a), np.sin(a), rng.uniform(-0.3, 0.5, 9)], 1)), 0, 1) ** 6
    d = ball(rng, 130); strings(rng, w, d, rng.uniform(0.1, 0.6, 130), rng.uniform(1.6, 7.5, 130) * lobe(d), small(rng, 130, 1.0, 5.2), 60)
    d = ball(rng, 9000); w.add((0, 0, 0), d * (rng.exponential(1.5, 9000) * lobe(d) + 0.15)[:, None], small(rng, 9000, 0.3, 1.7))
    d = ball(rng, 900); w.add(d * 0.02, d * rng.uniform(0.05, 1.3, 900)[:, None], small(rng, 900, 1.2, 4.6))
    return play(w, frames, 0.72, 2.2, 2.6)

def spray(rng, frames=16):
    """A jet that stands on the lower edge."""
    w = Wet()
    def cone(n, wide): v = np.stack([rng.normal(0, wide, n), np.ones(n), rng.normal(0, wide, n)], 1); return v / np.linalg.norm(v, axis=1)[:, None]
    d = cone(110, 0.31); strings(rng, w, d, rng.uniform(0.1, 0.9, 110), rng.uniform(2.4, 9.5, 110) * np.exp(-(d[:, 0] / 0.42) ** 2), small(rng, 110, 0.9, 4.4), 70, (0, -0.96, 0), 0.03, rng.uniform(0, 0.06, 110))
    d = cone(9000, 0.29); w.add((0, -0.96, 0), d * (rng.exponential(2.1, 9000) + 0.2)[:, None], small(rng, 9000, 0.3, 1.6), rng.uniform(0, 0.08, 9000))
    return play(w, frames, 0.72, 2.6, 2.4)

def crown(rng, frames=16):
    """What a body throws up out of flat water: a wall that rises, tears at the rim and falls back. The water lies a fifth above the lower edge."""
    w = Wet(); n = 26000; low = -0.62; a = rng.uniform(0, 6.283, n); u = rng.uniform(0, 1, n); ring = np.stack([np.cos(a), np.zeros(n), np.sin(a)], 1)
    rough = 1 + 0.16 * np.sin(a * 7 + 1) + 0.12 * np.sin(a * 13 + 2) + 0.1 * np.sin(a * 29); hole = np.sin(a * 23 + u * 9) + np.sin(a * 41 - u * 15 + 2) + np.sin(a * 11 + u * 21); keep = hole > -0.9 + u * 1.4
    v = ring * (0.75 + 0.55 * u)[:, None]; v[:, 1] = 2.75 * u ** 0.8 * rough; w.add((ring * 0.2 + [0, low, 0])[keep], v[keep] + rng.normal(size=(keep.sum(), 3)) * 0.05, small(rng, n, 0.5, 2.0)[keep])
    m = 70; a = np.sort(rng.uniform(0, 6.283, m)); d = np.stack([np.cos(a) * 0.45, np.ones(m), np.sin(a) * 0.45], 1); base = np.stack([np.cos(a) * 0.2, np.full(m, low), np.sin(a) * 0.2], 1); tall = rng.uniform(2.2, 4.2, m) * (1 + 0.2 * np.sin(a * 7 + 1))
    strings(rng, w, d, tall * 0.62, tall, small(rng, m, 1.0, 3.2), 50, base, 0.025)
    k = 7000; a = rng.uniform(0, 6.283, k); w.add(np.stack([np.cos(a) * 0.2, np.full(k, low), np.sin(a) * 0.2], 1), np.stack([np.cos(a), np.zeros(k), np.sin(a)], 1) * rng.uniform(0.2, 1.7, k)[:, None] + np.stack([np.zeros(k), rng.gamma(3, 0.75, k), np.zeros(k)], 1), small(rng, k, 0.3, 1.5))
    return play(w, frames, 1.0, 5.4, 0.5, low, 0.22, 1.15)

def play(w, frames, T, fall, drag, floor=None, tilt=0.0, ease=1.45):
    out = []
    for i in range(frames):
        k = (i + 0.8) / frames; t = T * k ** ease; dt = max(0.012, T * ((i + 1.8) / frames) ** ease - t) * 0.3; out.append(finish(w.draw(t, dt, fall, drag, min(1.0, (1 - k) * 4 + 0.25), floor, tilt, 0.35 / T)))
    return out
def max_dot(d, to): to = to / np.linalg.norm(to, axis=1)[:, None]; return (d @ to.T).max(1)

def single(rng, i):
    """Drops and threads to throw about, drawn out along x."""
    d = np.zeros((N, N)); n = 260; u = np.linspace(-1, 1, n)
    if i < 6:
        long = rng.uniform(1.0, 1.7); x, y = u * 0.33 * long, rng.normal(0, 0.012, n) + 0.05 * np.sin(u * 2.4 + i); r = 38 * np.sqrt(np.clip(1 - u ** 2, 0, 1)) * (1 + 0.32 * u * rng.uniform(-1, 1)) / long ** 0.4 + 0.3; k = np.full(n, 0.028)
        for _ in range(rng.integers(2, 6)): a = rng.uniform(0, 6.283); x = np.append(x, np.cos(a) * rng.uniform(0.5, 0.82)); y = np.append(y, np.sin(a) * rng.uniform(0.4, 0.8)); r = np.append(r, rng.uniform(2, 9)); k = np.append(k, 1)
    elif i < 12:
        x = u * 0.9; y = np.sin(u * rng.uniform(2, 5) + i) * 0.07 + np.sin(u * 13 + i * 2) * 0.012; r = 1.6 + 11 * np.abs(np.sin(u * rng.uniform(3, 7) + i)) ** 3 * (0.6 + 0.5 * u); k = np.full(n, 0.22)
        r = np.where(np.sin(u * rng.uniform(9, 15) + i) > 0.86, 0.1, r)
    else:
        n = 46; x, y = rng.uniform(-0.8, 0.8, n), rng.uniform(-0.8, 0.8, n); r = small(rng, n, 1.5, 17); k = np.full(n, 1.0)
    pour(d, x, y, r, k); return finish(d)

if __name__ == '__main__':
    rng = np.random.default_rng(5); im = np.zeros((S * 8, S * 8, 3), np.float32); im[..., 1:] = 0.5
    for i, p in enumerate(burst(rng) + spray(rng) + crown(rng) + [single(rng, i) for i in range(16)]): im[i // 8 * S:(i // 8 + 1) * S, i % 8 * S:(i % 8 + 1) * S] = p
    Image.fromarray((np.clip(im, 0, 1) * 255 + 0.5).astype(np.uint8)).save(sys.argv[1], quality=88, method=6)
    # Half as blood, half as water, roughly as the page draws it.
    step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); n = im[..., 1:] * 2 - 1; nz = np.sqrt(np.clip(1 - (n ** 2).sum(-1), 0.05, 1)); lit = np.clip(n[..., 0] * -0.5 + n[..., 1] * 0.6 + nz * 0.62, 0, 1); h = np.clip(n[..., 0] * -0.28 + n[..., 1] * 0.33 + nz * 0.9, 0, 1) ** 60
    k = im[..., :1]; k = np.where(np.arange(8 * S)[:, None, None] // S // 2 == 2, k * 0.85, k); tone = np.where(np.arange(8 * S)[:, None, None] // S // 2 == 2, np.array([0.62, 0.74, 0.82]), np.array([0.3, 0.01, 0.01])); c = (tone * (lit[..., None] * 1.1 + 0.35) + h[..., None] * 0.6) * k + np.array([0.2, 0.26, 0.32]) * (1 - k)
    Image.fromarray((np.clip(c, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)).save(sys.argv[2], quality=90)
