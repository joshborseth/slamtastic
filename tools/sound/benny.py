"""Benny: what he says is said by real cats, and what comes out of his mouth is made of sines and noise. The recordings lie in a folder `cats`: see "Cats" in CREDITS.md."""
from dsp import *

def cat(name, a=0.0, dur=None): return starts(hp(mono(take(['/cats/', f'{name}.']))[int(a * R):][:None if dur is None else int(dur * R)], 180, 4))
def upset(i): return cat(f'upset_{i}')
def sweep(dur, f0, f1, drop, fm=0.0, ratio=1.5, phase=0.0):
    """A tone that falls, with a second one that shakes it: the lasers of old films."""
    t = np.arange(int(dur * R)) / R; f = f1 + (f0 - f1) * np.exp(-t / drop); a = 2 * np.pi * np.cumsum(f) / R; return np.sin(a + fm * np.exp(-t / (drop * 2)) * np.sin(a * ratio + phase))[:, None]
def crackle(dur, rate, seed, a=1500, b=11000):
    """Sparks: short clicks that come more and more seldom."""
    g = np.random.default_rng(seed); x = np.zeros((int(dur * R), 1)); t = 0.0
    while t < dur - 0.01: i = int(t * R); n = int(g.uniform(0.0008, 0.004) * R); x[i:i + n] += (g.standard_normal((n, 1)) * g.uniform(0.2, 1) * np.linspace(1, 0, n)[:, None])[:len(x) - i]; t += g.exponential(1 / rate) * (1 + 4 * t / dur)
    return bp(x, a, b)
def bloom(L, tones, seed, late=0.012, fall=0.3):
    """A chord of soft sines that opens after the push and dies away, every tone a little beside itself: light, if one could hear it."""
    n = int(L * R); t = np.arange(n) / R; g = np.random.default_rng(seed); x = np.zeros(n)
    for f, a in tones: k = f * g.uniform(0.995, 1.005); x += a * (np.sin(2 * np.pi * k * t + g.uniform(0, 6)) + np.sin(2 * np.pi * k * 1.006 * t + g.uniform(0, 6))) * np.exp(-t / (fall * (300 / f) ** 0.25))
    return (x * (1 - np.exp(-t / late)))[:, None]
def pulse(i):
    """The laser itself: a deep soft push, warm air going by, and light that hangs in it. Nothing in it slides down from high up."""
    k = 2 ** ([0, 2, -1, 1, -2][i] / 12); L = 0.75; n = int(L * R); air = noise(L, 20 + i) * env(n, 0.004, 0.03, 0.26)
    return mix((thump(0.5, 125 * k, 46, 0.045, 0.34, i), 1.5), (lp(drive(sweep(L, 330 * k, 105 * k, 0.05, 0.7, 0.5, i) * env(n, 0.002, 0.07, 0.36), 1.8), 1500), -4), (bp(air, 250, 3400), -7), (bloom(L, [(392 * k, 1), (587 * k, 0.6), (784 * k, 0.4), (1175 * k, 0.16)], i), -13), (bp(noise(0.035, i), 700, 5000) * env(int(0.035 * R), 0.0006, 0.006, 0.03), -5))
def arc(i):
    """Another one: a dry snap of lightning on the same push."""
    L = 0.55; n = int(L * R); return mix((thump(0.4, 160, 50, 0.03, 0.24, i), 0.5), (crackle(L, 220, 30 + i, 700, 7000) * env(n, 0.001, 0.05, 0.4), -3), (bp(noise(0.12, 50 + i), 400, 5000) * env(int(0.12 * R), 0.0005, 0.01, 0.09), -4))
def shot(kind='mew'):
    """With every one of them he says something, shortly, in his own voice and no higher than he has it, under the push and not over it."""
    out, soft = [], voice()['cat_mrrp']
    for i in range(5):
        body = norm(fade(arc(i) if kind == 'arc' else pulse(i), 0, 0.2)); word = lp(fade(rate(soft[i % len(soft)], 1 + 0.04 * (i - 2))[:int(0.34 * R)], 0.012, 0.16), 5200)
        out.append(limit(norm(mix((body, 0), *([(norm(word), -11, 0.035)] if kind == 'mew' else []))) * 1.2, 0.95))
    return out
def others(xs, cut, dull, soft):
    """The same from a way off: duller, and longer in the air."""
    out = []
    for i, x in enumerate(xs): t = noise(cut, 40 + i) * env(int(cut * R), 0.02, 0.02, cut * 0.9); out.append(limit(norm(mix((lp(x, dull), 0), (bp(t, 120, dull * 0.5), soft))) * 1.2, 0.95))
    return out
def hits():
    """Where it ends: lightning that has nowhere to go."""
    return [limit(norm(mix((crackle(0.9, 130, 60 + i, 700, 6500), -5), (sweep(0.7, 420 + 40 * i, 60, 0.06, 1.1, 0.5, i) * env(int(0.7 * R), 0.001, 0.02, 0.5), -5), (thump(0.7, 150, 38, 0.05, 0.5, i), 1), (bp(noise(0.5, 80 + i), 300, 5000) * env(int(0.5 * R), 0.001, 0.01, 0.3), -8))) * 1.3, 0.96) for i in range(4)]
def roars():
    """The big one: three angry cats as large as a horse, all of them him."""
    out = []
    for i, (a, b, c) in enumerate([(3, 4, 5), (4, 3, 6), (5, 3, 1)]):
        one, two, three = rate(upset(a), 0.6), rate(upset(b), 0.42), rate(upset(c), 0.84); L = int(2.2 * R)
        x = mix((norm(drive(one, 2.5)), 0), (norm(drive(two, 3)), -3), (norm(three), -8, 0.03), (lp(noise(2.2, i), 160) * env(L, 0.05, 0.9, 1.2) * 3, -8), n=L); out.append(limit(norm(fade(x, 0.004, 0.7)) * 1.5, 0.96))
    return out
def charge():
    """A breath drawn for a laser: two seconds that go round. Everything in it fits in whole times, so nobody hears the seam."""
    L = 2.0; t = np.arange(int(L * R)) / R; beat = 0.75 + 0.25 * np.sin(2 * np.pi * 14 * t); x = sum(g * np.sin(2 * np.pi * f * t + 1.4 * np.sin(2 * np.pi * h * t)) for f, h, g in ((110, 55, 1), (220, 27.5, 0.6), (331, 110, 0.35), (662, 7, 0.22), (1320, 14, 0.12))) * beat
    g = np.random.default_rng(5); S = np.fft.rfft(g.standard_normal(len(t))); f = np.fft.rfftfreq(len(t), 1 / R); hiss = np.fft.irfft(S * np.exp(-((np.log2(np.maximum(f, 1)) - np.log2(3200)) / 0.9) ** 2), len(t)); return [norm((x + 1.6 * hiss / np.abs(hiss).max() * beat)[:, None], 0.9)]
def voice():
    mews = [cat('cat_mewpurr'), cat('cat_mewfood'), upset(7), rate(upset(2), 1.1), rate(upset(6), 1.08)]; soft = cat('cat_softmew'); on = onsets(soft, 0.2, 0.3, 1.6); bits = [fade(soft[int(max(0, a - 0.01) * R):][:int(0.42 * R)], 0.004, 0.15) for a in on][:3]
    purr = lambda name, a, d: norm(fade(bell(hp(mono(take(['/cats/', f'{name}.'])), 45, 2), 160, 6)[int(a * R):][:int(d * R)], 0.18, 0.7))
    return {'cat_meow': [norm(fade(m, 0.003, 0.06)) for m in mews], 'cat_mrrp': [norm(b) for b in bits] + [norm(fade(cat('cat_mewpurr', 0, 0.62), 0.003, 0.2))], 'cat_purr': [purr('cat_purractive_loop', 0.3, 2.6), purr('cat_purractive_loop', 4.2, 2.6), purr('cat_purrsleepy_loop', 0.5, 2.8)],
        'cat_hiss': [norm(fade(rate(hp(mono(take(['/cats/', 'hissing_'])), 300)[int(1.33 * R):int(2.1 * R)], k), 0.02, 0.25)) for k in (1, 1.08, 0.93)]}
def build():
    mine = shot(); return {'benny': mine, 'benny_near': others(mine, 0.7, 7000, -14), 'benny_far': others(mine, 1.1, 1700, -8), **voice(), 'cat_charge': charge(), 'cat_zap': hits(), 'cat_roar': roars()}
