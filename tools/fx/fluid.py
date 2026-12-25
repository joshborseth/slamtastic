"""A small smoke and fire solver on a periodic grid, and a renderer that keeps the light from every side apart.
Axes are x to the right, y up, z toward the viewer. Lengths are in domain widths, times in seconds."""
import numpy as np
from numba import njit, prange, set_num_threads
from scipy import fft

THREADS = 8
set_num_threads(THREADS)

@njit(parallel=True, fastmath=True, cache=True)
def carry(f, u, v, w, k):
    """Takes a field along with the flow: each cell looks back to where its air came from."""
    nx, ny, nz = f.shape; out = np.empty_like(f)
    for i in prange(nx):
        for j in range(ny):
            for l in range(nz):
                x, y, z = i - u[i, j, l] * k, j - v[i, j, l] * k, l - w[i, j, l] * k
                fx, fy, fz = np.floor(x), np.floor(y), np.floor(z); a, b, c = x - fx, y - fy, z - fz
                x0, y0, z0 = int(fx) % nx, int(fy) % ny, int(fz) % nz; x1, y1, z1 = (x0 + 1) % nx, (y0 + 1) % ny, (z0 + 1) % nz
                out[i, j, l] = ((f[x0, y0, z0] * (1 - c) + f[x0, y0, z1] * c) * (1 - b) + (f[x0, y1, z0] * (1 - c) + f[x0, y1, z1] * c) * b) * (1 - a) + \
                    ((f[x1, y0, z0] * (1 - c) + f[x1, y0, z1] * c) * (1 - b) + (f[x1, y1, z0] * (1 - c) + f[x1, y1, z1] * c) * b) * a
    return out

@njit(parallel=True, fastmath=True, cache=True)
def sharpen(f, there, back, u, v, w, k):
    """The correction that keeps detail alive, held within what was around before."""
    nx, ny, nz = f.shape; out = np.empty_like(f)
    for i in prange(nx):
        for j in range(ny):
            for l in range(nz):
                x0, y0, z0 = int(np.floor(i - u[i, j, l] * k)) % nx, int(np.floor(j - v[i, j, l] * k)) % ny, int(np.floor(l - w[i, j, l] * k)) % nz; lo = 1e9; hi = -1e9
                for a in range(2):
                    for b in range(2):
                        for c in range(2):
                            q = f[(x0 + a) % nx, (y0 + b) % ny, (z0 + c) % nz]; lo = min(lo, q); hi = max(hi, q)
                out[i, j, l] = min(hi, max(lo, there[i, j, l] + 0.5 * (f[i, j, l] - back[i, j, l])))
    return out

def advect(f, u, v, w, k):
    there = carry(f, u, v, w, k)
    return sharpen(f, there, carry(there, u, v, w, -k), u, v, w, k)

@njit(parallel=True, fastmath=True, cache=True)
def curls(u, v, w, eps):
    """Gives small whirls back the strength the grid takes from them."""
    nx, ny, nz = u.shape; cx, cy, cz, m = np.empty_like(u), np.empty_like(u), np.empty_like(u), np.empty_like(u)
    for i in prange(nx):
        a, b = (i + 1) % nx, i - 1
        for j in range(ny):
            c, d = (j + 1) % ny, j - 1
            for l in range(nz):
                e, f = (l + 1) % nz, l - 1
                X = w[i, c, l] - w[i, d, l] - v[i, j, e] + v[i, j, f]; Y = u[i, j, e] - u[i, j, f] - w[a, j, l] + w[b, j, l]; Z = v[a, j, l] - v[b, j, l] - u[i, c, l] + u[i, d, l]
                cx[i, j, l] = X; cy[i, j, l] = Y; cz[i, j, l] = Z; m[i, j, l] = np.sqrt(X * X + Y * Y + Z * Z)
    ou, ov, ow = np.empty_like(u), np.empty_like(u), np.empty_like(u)
    for i in prange(nx):
        a, b = (i + 1) % nx, i - 1
        for j in range(ny):
            c, d = (j + 1) % ny, j - 1
            for l in range(nz):
                e, f = (l + 1) % nz, l - 1
                gx, gy, gz = m[a, j, l] - m[b, j, l], m[i, c, l] - m[i, d, l], m[i, j, e] - m[i, j, f]; s = eps / (np.sqrt(gx * gx + gy * gy + gz * gz) + 1e-6)
                ou[i, j, l] = u[i, j, l] + (gy * cz[i, j, l] - gz * cy[i, j, l]) * s; ov[i, j, l] = v[i, j, l] + (gz * cx[i, j, l] - gx * cz[i, j, l]) * s; ow[i, j, l] = w[i, j, l] + (gx * cy[i, j, l] - gy * cx[i, j, l]) * s
    return ou, ov, ow

class Air:
    def __init__(s, n, ny=None):
        s.shape = (n, ny or n, n); s.n = n; s.u, s.v, s.w = (np.zeros(s.shape, np.float32) for _ in range(3))
        k = [fft.fftfreq(m).astype(np.float32) * m / n for m in s.shape[:2]] + [fft.rfftfreq(n).astype(np.float32)]
        s.kx, s.ky, s.kz = k[0][:, None, None], k[1][None, :, None], k[2][None, None, :]; q = s.kx ** 2 + s.ky ** 2 + s.kz ** 2; q[0, 0, 0] = 1; s.inv = 1 / q
        g = [(np.arange(m, dtype=np.float32) + 0.5) / n for m in s.shape]; s.x, s.y, s.z = g[0][:, None, None] - 0.5, g[1][None, :, None], g[2][None, None, :] - 0.5
    def project(s, grow=None):
        """Makes the flow swirl instead of pile up. `grow` is how much each place swells."""
        U, V, W = (fft.rfftn(a, workers=THREADS) for a in (s.u, s.v, s.w)); d = (s.kx * U + s.ky * V + s.kz * W)
        if grow is not None: d += 1j * fft.rfftn(grow, workers=THREADS) / (2 * np.pi * s.n) * 1.0
        d *= s.inv
        s.u, s.v, s.w = (fft.irfftn(A - k * d, s.shape, workers=THREADS).astype(np.float32) for A, k in ((U, s.kx), (V, s.ky), (W, s.kz)))
    def step(s, dt, fields, lift=None, grow=None, eps=0.0, drag=0.0):
        """`fields` ride along. `lift` pushes up."""
        k = dt * s.n
        if lift is not None: s.v += lift * dt
        if eps: s.u, s.v, s.w = curls(s.u, s.v, s.w, np.float32(eps * dt * s.n * 0.02))
        if drag: f = np.float32(np.exp(-drag * dt)); s.u *= f; s.v *= f; s.w *= f
        s.project(grow)
        u, v, w = s.u, s.v, s.w; s.u, s.v, s.w = (advect(a, u, v, w, k) for a in (u, v, w))
        return [advect(f, u, v, w, k) for f in fields]

def noise(shape, scale, rng, octaves=4):
    """Soft noise between about -1 and 1, the same on both ends."""
    out = np.zeros(shape, np.float32); a = 1.0; t = 0.0
    k = [fft.fftfreq(m) * m for m in shape[:-1]] + [fft.rfftfreq(shape[-1]) * shape[-1]]; q = np.sqrt(sum(np.reshape(c, [-1 if i == d else 1 for i in range(len(shape))]) ** 2 for d, c in enumerate(k)))
    for o in range(octaves):
        f = scale * 2 ** o; r = fft.irfftn(fft.rfftn(rng.standard_normal(shape).astype(np.float32), workers=THREADS) * np.exp(-((q - f) / (f * 0.35 + 0.5)) ** 2), shape, workers=THREADS); out += (a * r / (r.std() * 2 + 1e-9)).astype(np.float32); t += a; a *= 0.55
    return out / t

def shade(rho, hot, thick, glow, soft=0.55, dark=1.0):
    """Looks along z. `dark` makes thin things shade themselves as if they were thicker. Returns cover, fire, and light as a mean plus one slope along each axis, all as pictures [y down, x right]."""
    d = rho * np.float32(thick / rho.shape[0]); D = d * np.float32(dark)
    def lit(axis, flip):
        a = np.flip(D, axis) if flip else D; t = np.cumsum(a, axis) - a * 0.5; t = np.flip(t, axis) if flip else t
        # Light that has bounced around inside reaches deeper than light that comes straight.
        return np.exp(-t) * (1 - soft) + np.exp(-t * 0.22) * soft
    front = np.flip(np.cumsum(np.flip(d, 2), 2), 2) - d; see = np.exp(-front) * (1 - np.exp(-d))
    cover = see.sum(2); L = [(see * lit(ax, fl)).sum(2) / np.maximum(cover, 1e-4) for ax in range(3) for fl in (True, False)]
    fire = (np.exp(-front * 0.7) * hot).sum(2) * glow / rho.shape[0]
    pics = [cover, fire, sum(L) / 6, (L[0] - L[1]) / 2, (L[2] - L[3]) / 2, (L[4] - L[5]) / 2]
    return [np.flipud(p.T) for p in pics]
