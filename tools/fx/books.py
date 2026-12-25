"""Simulates smoke, dust and fire and packs the moments into sheets the page plays back.
Each cell keeps cover, fire and light (picture `a`) and how that light leans right, up and toward the eye (picture `b`).
Run with `uv run --with numba --with scipy --with pillow --with numpy python3 tools/fx/books.py [name] [grid]`"""
import sys, os
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates, zoom
from fluid import Air, noise, shade

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..')

def cell(pics, size, gain_fire=1.0, part=(0, 1, 0, 1)):
    """`part` is the piece of the picture that matters: left, right, bottom, top."""
    n = pics[0].shape[0]; to = np.meshgrid(n * (1 - part[3] + (part[3] - part[2]) * (np.arange(n) + 0.5) / n) - 0.5, n * (part[0] + (part[1] - part[0]) * (np.arange(n) + 0.5) / n) - 0.5, indexing='ij')
    if part != (0, 1, 0, 1): pics = [map_coordinates(p, to, order=3, mode='nearest') for p in pics]
    cover, fire, mean, r, u, f = pics; w = np.clip(cover, 0, 1) ** 0.5 + 1e-3
    # Where nothing is, the light of the nearest smoke goes on, so edges do not darken when the picture is made smaller.
    fill = lambda p: np.where(cover > 0.02, p, gaussian_filter(p * w, n / 16) / gaussian_filter(w, n / 16))
    y, x = (np.mgrid[0:n, 0:n] + 0.5) / n * 2 - 1; edge = np.clip((1 - np.maximum(abs(x), abs(y))) * 8, 0, 1)
    big = lambda p: np.clip(zoom(p, size / n, order=3 if size > n else 1, mode='nearest', grid_mode=True), 0, 1)
    a = np.stack([big(np.clip(cover, 0, 1) * edge), big(np.sqrt(np.clip(fire * gain_fire, 0, 1)) * edge), big(fill(mean))], -1); b = np.stack([big(fill(p) * 0.9 + 0.5) for p in (r, u, f)], -1)
    return a, b

def stir(A, rng, scale, power, where=1.0):
    """Adds whirls about `scale` to the domain, `power` domain widths a second strong."""
    a, b, c = (noise(A.shape, scale, rng, 3) for _ in range(3)); g = lambda f, ax: (np.roll(f, -1, ax) - np.roll(f, 1, ax)) * A.n / (scale * 14) * power
    A.u += (g(c, 1) - g(b, 2)) * where; A.v += (g(a, 2) - g(c, 0)) * where; A.w += (g(b, 0) - g(a, 1)) * where

def border(A):
    """Smoke that reaches the edge of the picture thins out instead of coming back on the other side."""
    d = np.minimum(np.minimum(0.5 - abs(A.x), 0.5 - abs(A.z)), np.minimum(A.y, A.shape[1] / A.n - A.y)); return np.clip(d / 0.05, 0, 1).astype(np.float32) ** 0.3

def blast(n, frames, seed=3):
    """A grenade: a flash that swells, lumps of burning gas, then dark smoke that rolls up."""
    rng = np.random.default_rng(seed); A = Air(n); mid = 0.4; r2 = A.x ** 2 + (A.y - mid) ** 2 + A.z ** 2
    hot = np.exp(-r2 / 0.006).astype(np.float32); lumps = noise(A.shape, 9, rng, 5); soil = noise(A.shape, 12, rng, 4)
    for i in range(34):
        # Spread evenly over the ball, then nudged, so it goes off to every side and never looks round.
        y = 1 - 2 * (i + 0.5) / 34; q = np.sqrt(1 - y * y); a = i * 2.39996; d = np.array([np.cos(a) * q, y, np.sin(a) * q]) + rng.normal(size=3) * 0.25; d /= np.linalg.norm(d); o = d * rng.uniform(0.05, 0.13); s = rng.uniform(0.02, 0.042)
        g = np.exp(-((A.x - o[0]) ** 2 + (A.y - mid - o[1]) ** 2 + (A.z - o[2]) ** 2) / s ** 2).astype(np.float32); hot = np.maximum(hot, g); k = rng.uniform(0.9, 4.0)
        A.u += g * d[0] * k; A.v += g * d[1] * k; A.w += g * d[2] * k
    stir(A, rng, 10, 1.6, np.clip(hot * 2, 0, 1)); rim = border(A); fuel = np.clip(hot * (1 + lumps * 2.8), 0, 1.8); temp = np.clip(fuel * 1.1, 0, 1.2); soot = np.clip(hot * (0.55 + soil * 1.3), 0, 2); T = 2.4; t = 0.0; out = []
    for i in range(frames):
        want = T * ((i + 1) / frames) ** 1.8
        while t < want - 1e-6:
            fast = max(abs(A.u).max(), abs(A.v).max(), abs(A.w).max(), 0.1); dt = min(want - t, 0.04, 2.6 / n / fast)
            burn = np.minimum(fuel, dt * (9 if t < 0.12 else 4) * np.clip(temp, 0.05, 1.5) * (0.4 + fuel)); fuel = fuel - burn
            temp = temp + burn * 1.3; soot = soot + burn * 1.7; temp = temp * np.exp(-dt * (1.2 + 2.2 * np.clip(temp, 0, 1.3) ** 3 + np.clip(soot - 0.6, 0, 2) * 1.2)); soot = soot * np.float32(np.exp(-dt * 0.3))
            swell = burn / dt * (3.0 if t < 0.12 else 0.9)
            if t < 0.5: stir(A, rng, 16, 7.0 * dt, np.clip(soot, 0, 1))
            fuel, temp, soot = A.step(dt, [fuel, temp, soot], lift=np.clip(temp, 0, 1.2) * 1.5 + 0.06 * soot, grow=swell - swell.mean(), eps=3.5 if t < 0.4 else 1.0, drag=1.6); t += dt; soot = soot * rim; temp = temp * rim
        k = i / (frames - 1); fade = max(0, 1 - max(0, (k - 0.7) / 0.3) ** 1.4)
        out.append(shade(np.clip(soot - (1 - fade) * 0.5, 0, 9), np.clip(temp - 0.16, 0, 2) ** 2 * np.clip(soot * 3, 0, 1), 60 * fade ** 0.5 + 0.01, 9)); print(i, round(t, 3), round(float(temp.max()), 2), round(float(soot.max()), 2), flush=True)
    return out

def ball(A, x, y, z, r): return np.exp(-((A.x - x) ** 2 + (A.y - y) ** 2 + (A.z - z) ** 2) / r ** 2).astype(np.float32)

def dust(n, frames, seed, kind):
    """One small cloud from birth to nothing. `kind` says how it starts."""
    rng = np.random.default_rng(seed); A = Air(n); rho = np.zeros(A.shape, np.float32); heat = np.zeros_like(rho); t = 0.0; out = []
    rim = border(A); T, thick, ease = {'wisp': (1.6, 30, 1.0), 'flame': (0.8, 40, 1.4)}[kind]
    if kind != 'wisp':
        for i in range(28):
            y = 1 - 2 * (i + 0.5) / 28; q = np.sqrt(1 - y * y); a = i * 2.4; d = np.array([np.cos(a) * q, y, np.sin(a) * q]) + rng.normal(size=3) * 0.3; o = d * rng.uniform(0.04, 0.13); g = ball(A, o[0], 0.47 + o[1], o[2], rng.uniform(0.03, 0.065)); rho = np.maximum(rho, g * rng.uniform(0.7, 1.3)); k = rng.uniform(0.8, 4.2)
            A.u += g * d[0] * k; A.v += g * d[1] * k; A.w += g * d[2] * k
        stir(A, rng, 9, 0.7, np.clip(rho * 2, 0, 1)); rho *= np.clip(1 + noise(A.shape, 9, rng, 5) * 2.2, 0, 3)
        if kind == 'flame': heat = np.clip(rho, 0, 1.3)
    for i in range(frames):
        want = T * ((i + 1) / frames) ** ease
        while t < want - 1e-6:
            fast = max(abs(A.u).max(), abs(A.v).max(), abs(A.w).max(), 0.1); dt = min(want - t, 0.05, 2.4 / n / fast); lift = 0.0; grow = None
            if kind == 'wisp':
                g = ball(A, 0.02 * np.sin(t * 17), 0.05, 0.02 * np.cos(t * 13), 0.03); rho = np.maximum(rho, g * (1.6 if t < 0.9 else max(0, 1.6 - (t - 0.9) * 5))); lift = rho * 9 + g * 24
                if i % 2 == 0: stir(A, rng, 6, 2.2 * dt, 1.0)
            if kind == 'flame': burn = heat * dt * 3; grow = heat * 3.4; grow = grow - grow.mean(); heat = heat * np.exp(-dt * (2.4 + 2 * heat)); lift = heat * 3.0; rho = rho + burn * 0.2
            if t < 0.35 and kind != 'wisp': stir(A, rng, 13, 6.0 * dt, np.clip(rho, 0, 1))
            rho, heat = A.step(dt, [rho, heat], lift=lift, grow=grow, eps=2.0 if t < 0.4 else 0.8, drag=1.2); t += dt
            rho = rho * np.float32(np.exp(-dt * 0.5)) * rim
        k = i / (frames - 1); last = max(0, (k - 0.35) / 0.65); fade = max(0, 1 - last ** 1.3)
        out.append(shade(np.clip(rho - last * 0.2, 0, 9), np.clip(heat - 0.08, 0, 2) ** 1.6, thick * fade ** 0.6 + 0.01, 12))
    print(kind, seed, 'done', flush=True); return out

# Gusts: how many, how far they get, how big they start and end, how much they cover at first and later, and how high they start.
GUSTS = {'puff': dict(m=46, reach=0.25, r0=0.05, r1=0.1, tau=(3.4, 2.2), mid=0.48), 'jet': dict(m=90, reach=0.74, r0=0.022, r1=0.09, tau=(4, 2.0), mid=0.05), 'kick': dict(m=80, reach=0.42, r0=0.03, r1=0.085, tau=(3, 1.7), mid=0.07)}

def cloud(n, frames, seed, kind):
    """Dust thrown by a blow: many small gusts that slow down, spread and tear. Their grain grows with them. One can see into it, and it has no outline."""
    rng = np.random.default_rng(seed); A = Air(n); o = GUSTS[kind]; m = o['m']; grain = noise(A.shape, 5, rng, 6); fine = noise(A.shape, 14, rng, 4); rim = border(A); out = []
    way = rng.normal(size=(m, 3)); way /= np.linalg.norm(way, axis=1)[:, None]; speed = rng.uniform(0.1, 1, m); size = rng.uniform(0.6, 1.4, m); mid = o['mid']; heavy = rng.uniform(0.4, 1.4, m)
    if kind == 'jet': way[:, 1] = 0; way *= rng.uniform(0.05, 0.62, (m, 1)); way[:, 1] = 1; way /= np.linalg.norm(way, axis=1)[:, None]; speed = rng.uniform(0.05, 1, m) ** 0.8 * (0.55 + 0.45 * way[:, 1] ** 6)
    if kind == 'kick': way[:, 1] = abs(way[:, 1]) * 0.55; speed *= rng.uniform(0.5, 1, m)
    for i in range(frames):
        t = ((i + 0.6) / frames) ** 1.5; run = (1 - np.exp(-t * 6)) * o['reach']; rho = np.zeros(A.shape, np.float32); grow = 0.35 + 0.65 * (1 - np.exp(-t * 4.5)) + t * 0.12
        for k in range(m):
            c = way[k] * speed[k] * run + np.array([0, mid + (0.03 if kind == 'puff' else 0.05) * t, 0]); r = (o['r0'] + (o['r1'] - o['r0']) * (1 - np.exp(-t * 4)) * (0.4 + 0.6 * speed[k]) + t * 0.02) * size[k]; i0, i1 = [np.clip(((c - r * 2.6 + [0.5, 0, 0.5]) * n).astype(int), 0, n), np.clip(((c + r * 2.6 + [0.5, 0, 0.5]) * n).astype(int) + 1, 0, n)]
            q = tuple(slice(a, b) for a, b in zip(i0, i1)); rho[q] += np.exp(-((A.x[q[0]] - c[0]) ** 2 + (A.y[:, q[1]] - c[1]) ** 2 + (A.z[:, :, q[2]] - c[2]) ** 2) / r ** 2).astype(np.float32) * np.float32(heavy[k] * (o['r0'] / r) ** 1.5)
        g = [(np.arange(n) - (n / 2 if d != 1 else mid * n)) / grow + n * (0.5 if d != 1 else mid + 0.1 * t) for d in range(3)]
        w = np.meshgrid(*g, indexing='ij'); tear = map_coordinates(grain, w, order=1, mode='grid-wrap') * 1.9 + map_coordinates(fine, w, order=1, mode='grid-wrap') * 0.8
        k = i / (frames - 1); top = np.percentile(rho.sum(2), 98) / n * 1.0; rho = np.clip(rho / max(top, 1e-6) * np.exp(tear * 1.5 - 0.5) - (0.1 + 0.35 * k) / (o['r1'] * 6) , 0, None) * rim
        tau = (o['tau'][0] + (o['tau'][1] - o['tau'][0]) * min(1, t * 2.5)) * max(0.0, 1 - max(0, k - 0.3) / 0.7) ** 1.3; peak = np.percentile(rho.sum(2)[rho.sum(2) > 0], 90) / n
        out.append(shade(rho, np.zeros_like(rho), tau / max(peak, 1e-6) + 0.01, 0, dark=3.0))
    print(kind, seed, 'done', flush=True); return out

def spray(n, frames, seed):
    """What a bullet kicks out of a wall, looking at the wall: thin streams of dust to every side, which burst out, hang for a moment and fall apart."""
    rng = np.random.default_rng(seed); A = Air(n); m = 170; grain = noise(A.shape, 8, rng, 5); fine = noise(A.shape, 22, rng, 3); rim = border(A); out = []; X = (A.x[:, 0, 0], A.y[0, :, 0], A.z[0, 0, :])
    # Most streams are short, a few go far, and they come in bunches.
    bunch = rng.uniform(0, 6.283, 9); turn = np.where(rng.uniform(size=m) < 0.55, bunch[rng.integers(0, 9, m)] + rng.normal(size=m) * 0.16, rng.uniform(0, 6.283, m)); lean = rng.uniform(0.02, 1.25, m); way = np.stack([np.cos(turn) * np.cos(lean), np.sin(turn) * np.cos(lean), np.sin(lean)], 1)
    reach = (0.2 + 0.8 * rng.uniform(0, 1, m) ** 1.9) * 0.5; thin = rng.uniform(0.6, 1.5, m); heavy = rng.uniform(0.3, 1.3, m)
    for i in range(frames):
        k = i / (frames - 1); t = 0.035 + 0.965 * k ** 1.35; run = 1 - np.exp(-t * 8); rho = np.zeros(A.shape, np.float32)
        for j in range(m):
            for q in np.linspace(0.06, 1, 18):
                c = way[j] * reach[j] * run * q + [0, 0.5 - 0.05 * t * t * q, -0.12]; r = (0.006 + 0.014 * q * run + 0.03 * t) * thin[j]; lo, hi = [np.clip(((c + [0.5, 0, 0.5] + d * r * 2.4) * n).astype(int) + (d > 0), 0, n) for d in (-1, 1)]; s = tuple(slice(a, b) for a, b in zip(lo, hi))
                g = [np.exp(-((X[d][s[d]] - c[d]) / r) ** 2) for d in range(3)]; rho[s] += (g[0][:, None, None] * g[1][None, :, None] * g[2][None, None, :]).astype(np.float32) * np.float32(heavy[j] * (0.006 / r) ** 0.8 * (1.25 - q ** 3))
        # The cloud the streams come out of.
        c = [0, 0.5, -0.1]; r = 0.04 + 0.07 * run + 0.05 * t; rho += np.exp(-((A.x - c[0]) ** 2 + (A.y - c[1]) ** 2 + (A.z - c[2]) ** 2) / r ** 2).astype(np.float32) * np.float32(np.percentile(rho[rho > 1e-4], 97) * (0.12 + 0.5 * t))
        grow = 0.4 + 0.6 * run; w = np.meshgrid(*[(np.arange(n) - n / 2) / grow + n / 2] * 3, indexing='ij'); rho = rho * np.exp(map_coordinates(grain, w, order=1, mode='grid-wrap') * 1.5 + map_coordinates(fine, w, order=1, mode='grid-wrap') * 1.1)
        rho = np.clip(rho / np.percentile(rho[rho > 1e-4], 97) - 0.05 - 0.12 * k, 0, None) * rim; col = rho.sum(2) / n; peak = np.percentile(col[col > 0.0], 80); tau = (2.4 - 1.0 * min(1, t * 2)) * max(0.0, 1 - max(0, k - 0.2) / 0.8) ** 1.2
        out.append(shade(rho, np.zeros_like(rho), tau / max(peak, 1e-6) + 0.01, 0, dark=2.0))
    print('spray', seed, 'done', flush=True); return out

PART = {'puff': (0.18, 0.82, 0.2, 0.84), 'jet': (0.25, 0.75, 0, 1), 'wisp': (0.33, 0.67, 0, 1), 'flame': (0.05, 0.95, 0.05, 0.95), 'spray': (0.14, 0.86, 0.14, 0.86), 'kick': (0, 1, 0, 1)}
BOOK = [('puff', 21), ('puff', 22), ('jet', 31), ('jet', 32), ('wisp', 41), ('flame', 51), ('spray', 61), ('spray', 62), ('kick', 71)]

def sheet(cells, cols, size):
    rows = -(-len(cells) // cols); a = np.zeros((rows * size, cols * size, 3), np.float32); b = np.full_like(a, 0.5)
    for i, (p, q) in enumerate(cells): y, x = i // cols * size, i % cols * size; a[y:y + size, x:x + size] = p; b[y:y + size, x:x + size] = q
    return [Image.fromarray((np.clip(p, 0, 1) * 255 + 0.5).astype(np.uint8)) for p in (a, b)]

def look(a, b, sun=(0.6, 0.55, 0.45), back=(0.42, 0.5, 0.6), dark=0.16):
    """What the page will make of it, roughly, to judge a sheet without running the game."""
    a, b = np.asarray(a).astype(np.float32) / 255, (np.asarray(b).astype(np.float32) / 255 - 0.5) / 0.9; s = np.array(sun) / np.linalg.norm(sun)
    lit = np.clip(a[..., 2] + (b * s).sum(-1), 0, 9)[..., None] * np.array([5.5, 4.6, 3.6]) * 0.32 + np.clip(a[..., 2] + b[..., 1] * 0.5, 0, 9)[..., None] * np.array([0.8, 1.0, 1.3]) * 0.5
    f = a[..., 1:2] ** 2; fire = np.stack([f[..., 0] * 26, np.clip(f[..., 0] - 0.03, 0, 9) ** 1.5 * 15, np.clip(f[..., 0] - 0.2, 0, 9) ** 2 * 9], -1)
    c = lit * dark * a[..., :1] + fire + np.array(back) * 0.6 * (1 - a[..., :1]); return Image.fromarray((np.clip(1 - np.exp(-c * 1.1), 0, 1) ** (1 / 2.2) * 255).astype(np.uint8))

if __name__ == '__main__':
    name, n = sys.argv[1], int(sys.argv[2]); out = sys.argv[3]
    if name == 'blast':
        a, b = sheet([cell(p, 256) for p in blast(n, 64)], 8, 256)
    if name == 'smoke':
        a, b = sheet([cell(p, 128, part=PART[kind]) for kind, seed in BOOK for p in (spray(n, 16, seed) if kind == 'spray' else (cloud if kind in GUSTS else dust)(n, 32, seed, kind))], 16, 128)
    # Every channel means something of its own, so none may be stored at half size.
    for k, p in (('a', a), ('b', b)): p.save(f'{out}/{name}_{k}.avif', quality=72, subsampling='4:4:4', speed=3)
    look(a, b).save(f'{out}/{name}_look.jpg', quality=90)
