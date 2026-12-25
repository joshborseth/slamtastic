"""Small audio workshop: load, cut, filter, shape, layer, measure. Everything is float, 48 kHz, shape (n, channels)."""
import functools, os
import numpy as np, soundfile as sf
from scipy import signal
R = 48000
SRC = os.path.expanduser('~/.cache/slamtastic-assets/sound')
db = lambda g: 10 ** (g / 20)
@functools.lru_cache(None)
def _all(): return sorted(os.path.join(d, f) for d, _, fs in os.walk(SRC) for f in fs if f.lower().endswith(('.wav', '.flac', '.aif', '.aiff', '.mp3', '.ogg')))
def find(*words):
    """The one recording whose path holds all the words."""
    got = [p for p in _all() if all(w.lower() in p.lower() for w in words)]
    if not got: raise SystemExit(f'no recording for {words}')
    return got[0]
USED = {}
@functools.lru_cache(24)
def load(path, start=0.0, dur=None):
    with sf.SoundFile(path) as f:
        f.seek(int(start * f.samplerate)); x = f.read(-1 if dur is None else int(dur * f.samplerate), always_2d=True, dtype='float64'); r = f.samplerate
    if r != R: x = signal.resample_poly(x, *(np.array([R, r]) // np.gcd(R, r)), axis=0)
    return x[:, :2]
def take(words, start=0.0, dur=None):
    p = find(*([words] if isinstance(words, str) else words)); USED.setdefault(os.path.basename(os.path.dirname(p)), set()).add(os.path.basename(p)); return load(p, start, dur).copy()
def mono(x): return x.mean(1, keepdims=True)
def wide(x): return np.repeat(x, 2, 1) if x.shape[1] == 1 else x
def secs(x): return len(x) / R
def pad(x, n): return x[:n] if len(x) >= n else np.vstack([x, np.zeros((n - len(x), x.shape[1]))])
def sos(kind, f, order=2): return signal.butter(order, np.clip(np.asarray(f, float), 10, R / 2 * 0.98), kind, fs=R, output='sos')
def hp(x, f, order=2): return signal.sosfilt(sos('highpass', f, order), x, axis=0)
def lp(x, f, order=2): return signal.sosfilt(sos('lowpass', f, order), x, axis=0)
def bp(x, a, b, order=2): return lp(hp(x, a, order), b, order)
def bell(x, f, gain, q=1.0):
    A = 10 ** (gain / 40); w = 2 * np.pi * f / R; al = np.sin(w) / (2 * q); c = np.cos(w)
    b = np.array([1 + al * A, -2 * c, 1 - al * A]); a = np.array([1 + al / A, -2 * c, 1 - al / A]); return signal.lfilter(b / a[0], a / a[0], x, axis=0)
def shelf(x, f, gain, high=True):
    A = 10 ** (gain / 40); w = 2 * np.pi * f / R; c = np.cos(w); al = np.sin(w) / 2 * np.sqrt(2); s = 2 * np.sqrt(A) * al; k = 1 if high else -1
    b = np.array([A * ((A + 1) + k * (A - 1) * c + s), -k * 2 * A * ((A - 1) + k * (A + 1) * c), A * ((A + 1) + k * (A - 1) * c - s)]); a = np.array([(A + 1) - k * (A - 1) * c + s, k * 2 * ((A - 1) - k * (A + 1) * c), (A + 1) - k * (A - 1) * c - s]); return signal.lfilter(b / a[0], a / a[0], x, axis=0)
def env(n, attack, hold, decay, floor=0.0):
    """Rises, stays, then falls by 60 dB over `decay` seconds."""
    t = np.arange(n) / R; e = np.minimum(1, t / max(attack, 1 / R)); d = np.maximum(0, t - attack - hold); return (e * np.maximum(floor, 10 ** (-3 * d / decay)))[:, None]
def fade(x, a=0.0, z=0.0):
    x = x.copy(); n, m = int(a * R), int(z * R)
    if n: x[:n] *= (np.sin(np.linspace(0, np.pi / 2, n)) ** 2)[:, None]
    if m: m = min(m, len(x)); x[-m:] *= (np.cos(np.linspace(0, np.pi / 2, m)) ** 2)[:, None]
    return x
def ends(x):
    """Lets a sound that is still loud where it stops die away instead."""
    m = np.abs(x).max(1); hot = m[-int(0.01 * R):].max() / (m.max() + 1e-12); return fade(x, 0, min(0.35 * len(x) / R, 0.02 + 6 * hot ** 0.5 * 0.1))
def drive(x, k): return np.tanh(x * k) / np.tanh(k) if k > 0 else x
def peak(x): return np.abs(x).max() + 1e-12
def norm(x, top=1.0): return x * (top / peak(x))
def rate(x, k):
    """Plays faster (k > 1) or slower, pitch with it."""
    if abs(k - 1) < 1e-4: return x
    n = int(len(x) / k); i = np.arange(n) * k; j = np.arange(len(x)); return np.stack([np.interp(i, j, c) for c in (lp(x, R / 2 / k * 0.95, 4) if k > 1 else x).T], 1)
def mix(*parts, n=None):
    """Adds (sound, gain dB, delay s) together."""
    ps = [(p if isinstance(p, tuple) else (p, 0, 0)) for p in parts]; ps = [(p[0], p[1] if len(p) > 1 else 0, p[2] if len(p) > 2 else 0) for p in ps]; ch = max(p[0].shape[1] for p in ps)
    N = n or max(len(p[0]) + int(p[2] * R) for p in ps); out = np.zeros((N, ch))
    for x, g, at in ps:
        if ch == 2: x = wide(x)
        i = int(at * R); m = min(len(x), N - i)
        if m > 0: out[i:i + m] += x[:m] * db(g)
    return out
def pan(x, p):
    """-1 left, 1 right."""
    m = mono(x) if x.shape[1] == 1 else x; m = wide(m); a = (p + 1) * np.pi / 4; return m * np.array([np.cos(a), np.sin(a)]) * np.sqrt(2)
def spread(x, k):
    """Makes the sides louder or softer."""
    x = wide(x); m, s = x.mean(1), (x[:, 0] - x[:, 1]) / 2 * k; return np.stack([m + s, m - s], 1)
def onsets(x, thr=0.12, gap=0.1, rise=2.2):
    m = np.abs(x).max(1); w = R // 1000; n = len(m) // w; e = m[:n * w].reshape(n, w).max(1); pk = e.max(); out = []
    for i in range(1, n):
        past = e[max(0, i - 14):i].max() if i else 0
        if e[i] > thr * pk and e[i] > past * rise and (not out or i - out[-1] * 1000 > gap * 1000):
            j = i * w; k = max(0, j - w); lim = e[i] * 0.25; h = np.argmax(m[k:j + w] > lim); out.append((k + h) / R)
    return out
def starts(x, thr=0.05):
    """Trims silence before the first real sound."""
    m = np.abs(x).max(1); i = np.argmax(m > thr * m.max()); return x[max(0, i - int(0.0006 * R)):]
def limit(x, top=0.97, look=0.0015, release=0.06):
    """A gentle ceiling that looks ahead."""
    m = np.abs(x).max(1); need = np.minimum(1, top / np.maximum(m, 1e-9)); w = int(look * R); g = signal.lfilter(np.ones(1), 1, need)
    from scipy.ndimage import minimum_filter1d, uniform_filter1d
    g = minimum_filter1d(need, w * 2 + 1); k = np.exp(-1 / (release * R)); o = np.empty_like(g); v = 1.0
    for i, a in enumerate(g): v = a if a < v else a + (v - a) * k; o[i] = v
    return x * uniform_filter1d(o, w)[:, None]
def press(x, thr=-20, ratio=4, attack=0.003, release=0.08, makeup=0.0):
    e = np.abs(x).max(1); a, r = np.exp(-1 / (attack * R)), np.exp(-1 / (release * R)); v = 0.0; o = np.empty(len(e))
    for i, s in enumerate(e): k = a if s > v else r; v = s + (v - s) * k; o[i] = v
    over = np.maximum(0, 20 * np.log10(o + 1e-9) - thr); return x * (10 ** ((-over * (1 - 1 / ratio) + makeup) / 20))[:, None]
def fft_eq(x, freqs, gains):
    """Bends the spectrum by a smooth curve (dB), without moving anything in time."""
    n = len(x) + 4096; f = np.fft.rfftfreq(n, 1 / R); g = np.interp(np.log(np.maximum(f, 1)), np.log(freqs), gains); m = 10 ** (g / 20)
    # The smallest delay a filter of this shape can have, so nothing rings before the bang.
    c = np.fft.irfft(np.log(np.maximum(m, 1e-6)), n); w = np.zeros(n); w[0] = 1; w[1:n // 2] = 2; w[n // 2] = 1; H = np.exp(np.fft.rfft(c * w))
    return np.fft.irfft(np.fft.rfft(x, n, axis=0) * H[:, None], n, axis=0)[:len(x)]
BANDS = [31.5, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]
def bands(x, a=0.0, b=None):
    """Energy by octave, in dB."""
    y = x[int(a * R):None if b is None else int(b * R)]; n = max(4096, len(y)); S = (np.abs(np.fft.rfft(y, n, axis=0)) ** 2).sum(1); f = np.fft.rfftfreq(n, 1 / R)
    return np.array([10 * np.log10(S[(f >= c / 2 ** 0.5) & (f < c * 2 ** 0.5)].sum() / n + 1e-14) for c in BANDS])
def lufs(x):
    """Loudness after ITU-R BS.1770, ungated, over the whole sound."""
    x = wide(x); y = shelf(x, 1681.97, 3.9998); y = hp(y, 38.13, 2); return -0.691 + 10 * np.log10((y ** 2).mean(0).sum() + 1e-14)
def loudest(x, w=0.1):
    """The loudest `w` seconds, in LUFS."""
    y = hp(shelf(wide(x), 1681.97, 3.9998), 38.13, 2); p = (pad(y, max(len(y), int(w * R))) ** 2).sum(1); c = np.concatenate([[0], np.cumsum(p)]); n = int(w * R); return -0.691 + 10 * np.log10((c[n:] - c[:-n]).max() / n + 1e-14)
def noise(n, seed=0, ch=1): return np.random.default_rng(seed).standard_normal((int(n * R), ch))
def thump(dur, f0, f1, drop, decay, seed=0):
    """A sine that falls in pitch: the push in the chest."""
    t = np.arange(int(dur * R)) / R; f = f1 + (f0 - f1) * np.exp(-t / drop); return (np.sin(2 * np.pi * np.cumsum(f) / R) * np.minimum(1, t / 0.0015) * 10 ** (-3 * t / decay))[:, None]
