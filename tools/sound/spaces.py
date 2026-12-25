"""How rooms, halls, yards and open sea answer: impulse responses made from first reflections and a tail that loses its highs as it dies."""
from dsp import *

def space(first, decay, dark, start, seed, size=1.0, wide_=1.0):
    """`first`: (delay ms, dB, -1..1) of the walls one can name. `decay`: seconds to fall 60 dB in the lows, mids and highs."""
    n = int(max(decay) * R * 0.95); r = np.random.default_rng(seed); t = np.arange(n) / R; out = np.zeros((n, 2)); edges = [(60, 400), (400, 2500), (2500, 12000)]
    for (a, b), d, g in zip(edges, decay, dark): out += bp(r.standard_normal((n, 2)), a, b) * (10 ** (-3 * t / d) * db(g))[:, None]
    # The tail swells in after the first walls have spoken.
    out *= (np.clip((t - start * 0.4) / start, 0, 1) ** 1.5)[:, None]; m, s = out.mean(1), (out[:, 0] - out[:, 1]) / 2 * wide_; out = np.stack([m + s, m - s], 1); out /= np.sqrt((out ** 2).sum(0).mean())
    for ms, g, p in first:
        i = int(ms * size * R / 1000); k = int(0.0035 * R); if_ = lp(hp(r.standard_normal((k, 1)), 200), 9000 - min(6500, ms * 60)) * env(k, 0.0002, 0.0003, 0.004); if_ /= np.sqrt((if_ ** 2).sum()); out[i:i + k] += pan(if_, p) * db(g)
    return fade(hp(out, 90), 0, 0.1) / np.abs(out).max() * 0.9
def build():
    return {
        'space_room': [space([(3.1, -4, -0.7), (4.6, -5, 0.6), (7.4, -7, 0.1), (11.8, -9, -0.4), (15.2, -11, 0.8)], (0.45, 0.36, 0.24), (0, 0, -4), 0.012, 1)],
        'space_hall': [space([(11, -5, -0.8), (17, -6, 0.7), (29, -7, -0.2), (41, -9, 0.4), (56, -10, -0.6)], (2.0, 1.6, 0.7), (0, 0, -6), 0.05, 2)],
        'space_yard': [space([(24, -3, -0.9), (39, -4, 0.8), (71, -6, -0.4), (102, -8, 0.6), (148, -11, -0.7)], (0.9, 0.7, 0.35), (-1, -1, -7), 0.06, 3, wide_=1.4)],
        'space_open': [space([(118, -7, -0.9), (189, -8, 0.9), (290, -10, 0.2)], (1.9, 1.5, 0.5), (0, -3, -14), 0.22, 4, wide_=1.5)],
    }
