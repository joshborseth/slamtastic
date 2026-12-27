"""A small orchestra: every note is a recording (Versilian Studios, CC0), bent to pitch, cut to length and put in its seat in the hall. Beside it a few machines."""
import os, re
from dsp import *
from scipy.ndimage import uniform_filter1d
HOME = os.path.join(SRC, 'cc0'); NAMES = {n: i for i, n in enumerate(['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'])}
def pitch(s):
    """'D3' as a number, middle C is 60."""
    g = re.fullmatch(r'([A-G]#?)(-?\d)', s); return NAMES[g[1]] + 12 * (int(g[2]) + 1)
# Folder, how the files start, where the player sits (-1 left, 1 right), how far back (dB in the hall), lowest and highest layer worth using.
SEATS = {
    'basses_short': ('Spic__BKCtbss', .45, 0), 'cellos_short': ('spic__spic_', .3, 0), 'violas_short': ('spic__Violas', .1, 1), 'violins_short': ('Spic__VlnEns', -.4, 1),
    'basses': ('SusVib__BKCtbss', .45, 0), 'cellos': ('susvib__susvib', .3, 0), 'violas': ('susvib__ViolaEns', .1, 1), 'violins': ('susVib__VlnEns', -.4, 1), 'tremolo': ('Trem__VlnEns', -.35, 2),
    'horns': ('sus__MOHorn', -.25, 4), 'horns_short': ('stac__MOHorn', -.25, 4), 'bones': ('sus__tenortbn', .35, 3), 'bones_short': ('stac__tenortbn', .35, 3), 'tubas': ('sus__Tuba3', .2, 3), 'trumpets_short': ('stac__Sum_SHTrumpet', .1, 3),
}
SHORT = ('_short',)
@functools.lru_cache(None)
def shelf_of(inst):
    """What there is of an instrument: pitch, layer, file."""
    head = SEATS[inst][0]; out = []
    for d in ('vsco', 'vcsl'):
        for f in sorted(os.listdir(f'{HOME}/{d}')):
            g = re.search(r'_([A-G]#?)(-?\d)_v(\d)', f)
            if f.startswith(head) and g and f != 'sus__MOHorn_sus_F4_v1_1.wav': out.append((NAMES[g[1]] + 12 * (int(g[2]) + 2), int(g[3]), f'{HOME}/{d}/{f}'))
    return out
@functools.lru_cache(600)
def voice(path, short):
    """A recording from its first sound on, always equally loud."""
    x = load(path); x = hp(x, 28); m = np.abs(x).max(1); w = uniform_filter1d(m, 96); i = int(np.argmax(w > w.max() * (.3 if short else .12))); lead = int(.012 * R); x = x[max(0, i - lead):]; x = np.vstack([np.zeros((max(0, lead - i), 2)), x]); x[:lead // 2] *= np.linspace(0, 1, lead // 2)[:, None]
    return x * db(-20 - loudest(x[:int(3 * R)], .15 if short else .4))
LEAD = .012
def note(inst, midi, dur, vel=.8, turn=0, bend=1.0):
    """One note, `dur` seconds long. `vel` 0 to 1 picks the layer and the loudness. It sounds LEAD seconds after the start."""
    have = shelf_of(inst); near = min(abs(p - midi) for p, _, _ in have); same = [h for h in have if abs(h[0] - midi) == near]; p0 = same[turn % 2 * (len({s[0] for s in same}) > 1) and -1][0]; same = [h for h in same if h[0] == p0]
    layers = sorted({v for _, v, _ in same}); v = layers[min(len(layers) - 1, int(vel * len(layers)))]; takes = [f for _, l, f in same if l == v]; short = inst.endswith('_short')
    n = int((dur + LEAD) * R); k = 2 ** ((midi - p0) / 12) * bend; x = rate(voice(takes[turn % len(takes)], short)[:int((n + R) * k)], k)
    if short: x = fade(x[:min(len(x), max(n, int(.22 * R)) + int(.18 * R))], 0, .16)
    else:
        # A tone that is too short goes round again from its middle.
        while len(x) < n + R // 3:
            c = int(.5 * R); a = int(len(x) * .35); tail = fade(x, 0, c / R); y = fade(x[a:], c / R, 0); x = mix((tail, 0), (y, 0, len(x) / R - c / R))
        x = fade(x[:n + R // 3], .004, .33)
    # Softer notes are duller ones, and horns blown hard have an edge the recordings lack.
    if vel < .75: x = shelf(x, 2600, -9 * (.75 - vel) / .75)
    elif inst == 'horns': x = shelf(x, 1100, 8 * (vel - .75) / .25)
    return x * db(-16 * (1 - vel))
# Bars that are struck: how their files start, and how far off their pitch is, in semitones.
BARS = {'vibes': ('Hard_Mallets__Vibes_hard', 0), 'glock': ('Glockenspiel__glock_loud', .12), 'marimba': ('Marimba__Marimba_hit_Outrigger', 0)}
def bar(inst, midi, dur):
    """One bar of a mallet instrument from the moment it is struck, `dur` seconds long and always equally loud."""
    head, off = BARS[inst]; have = [(NAMES[g[1]] + 12 * (int(g[2]) + 2) + off, f) for f in sorted(os.listdir(f'{HOME}/vcsl')) if f.startswith(head) and (g := re.search(r'_([A-G]#?)(\d)_', f[len(head):]))]
    p, f = min(have, key=lambda h: abs(h[0] - midi)); k = 2 ** ((midi - p) / 12); x = rate(hp(starts(load(f'{HOME}/vcsl/{f}'), .1), 80)[:int((dur + .1) * k * R)], k)[:int(dur * R)]
    return fade(x, 0, dur * .6) * db(-20 - loudest(x))
@functools.lru_cache(100)
def struck(path):
    """A hit from its first moment on, always equally loud."""
    x = load(path); m = np.abs(x).max(1); i = int(np.argmax(m > m.max() * .12)); x = fade(x[max(0, i - int(.001 * R)):][:12 * R], 0, .3); return x * db(-12 - loudest(x[:R], .1))
def drum(*names, vel=1.0, turn=0, top=None, tune=1.0, secs_=None):
    """One hit out of several takes, equally loud, softer ones duller."""
    path = names[turn % len(names)]; hit = [p for p in drums() if path in p]
    if not hit: raise SystemExit(f'no drum {path}')
    x = struck(hit[0]); x = rate(x[:int((secs_ or 12) * tune * R)], tune)
    if secs_: x = fade(x[:int(secs_ * R)], 0, secs_ * .7)
    if top: x = lp(x, top)
    if vel < .85: x = shelf(x, 1800, -12 * (.85 - vel))
    return x * db(-18 * (1 - vel))
@functools.lru_cache(None)
def drums(): return [f'{HOME}/{d}/{f}' for d in ('vsco', 'vcsl') for f in sorted(os.listdir(f'{HOME}/{d}')) if f.endswith('.wav')]
@functools.lru_cache(300)
def saw(f, n, voices=(-.11, -.04, 0, .05, .1), seed=0, width=.6):
    """A few saws a little apart, without the harsh edge digital ones have."""
    r = np.random.default_rng(seed); t = np.arange(n) / R; out = np.zeros((n, 2)); K = int(min(60, 9000 / f))
    for i, d in enumerate(voices):
        g = f * 2 ** (d / 12); ph = r.random() * 2 * np.pi; s = sum(np.sin(2 * np.pi * g * k * t + ph * k) / k * np.exp(-(k * g / 7000) ** 2) for k in range(1, K + 1)); out += pan(s[:, None], width * (i / max(1, len(voices) - 1) * 2 - 1))
    return out / len(voices) ** .5
def sweep(x, cut):
    """A low pass whose edge moves: `cut` is one frequency for each sample."""
    n = 256; out = np.zeros_like(x); zi = np.zeros((2, 2, x.shape[1])); from_ = None
    for i in range(0, len(x), n): s = sos('lowpass', float(cut[min(i, len(cut) - 1)]), 4); zi = np.zeros((s.shape[0], 2, x.shape[1])) if from_ is None else zi; y, zi = signal.sosfilt(s, x[i:i + n], axis=0, zi=zi); out[i:i + n] = y; from_ = 1
    return out
def hall(secs_=2.6, seed=11):
    """A big hall: a few walls, then a tail that loses its light as it dies."""
    n = int(secs_ * 1.1 * R); r = np.random.default_rng(seed); t = np.arange(n) / R; h = np.zeros((n, 2))
    for a, b, d, g in ((90, 500, 1.05, 0), (500, 2200, 1, 0), (2200, 6000, .68, -3), (6000, 14000, .36, -8)): h += bp(r.standard_normal((n, 2)), a, b) * (10 ** (-3 * t / (secs_ * d)) * db(g))[:, None]
    h *= (np.clip((t - .018) / .07, 0, 1) ** .8)[:, None]
    for ms, g, p in ((19, .9, -.7), (27, .8, .65), (41, .6, -.3), (58, .5, .5), (83, .4, -.6)): i = int(ms * R / 1000); h[i:i + 60] += pan(r.standard_normal((60, 1)) * np.hanning(60)[:, None], p) * g * 6
    return h / np.sqrt((h ** 2).sum(0).mean())
class Sheet:
    """A piece being written: time in bars and beats, one track for each group of players."""
    def __init__(s, bpm, bars, tail=4.0, beats=4): s.beat = 60 / bpm; s.beats = beats; s.bars = bars; s.n = int(round(bars * beats * s.beat * R)); s.N = s.n + int(tail * R); s.tracks = {}; s.dice = np.random.default_rng(5); s.count = 0
    def when(s, bar, beat=0.0): return (bar * s.beats + beat) * s.beat
    def put(s, track, x, at, dB=0.0, seat=0.0, lead=0.0):
        t = s.tracks.setdefault(track, np.zeros((s.N, 2))); x = pan(x, seat) if seat else wide(x); i = int(round((at - lead) * R)); a = max(0, -i); m = min(len(x) - a, s.N - max(0, i))
        if m > 0: t[max(0, i):max(0, i) + m] += x[a:a + m] * db(dB)
    def play(s, inst, what, bar, beat, dur, vel=.8, dB=0.0, track=None, loose=.006, to=None):
        """`what` is a name like 'D3', a number, or several of them. `dur` in beats. `to` swells or fades the tone to that many dB at its end."""
        for w in (what if isinstance(what, (list, tuple)) else [what]):
            s.count += 1; x = note(inst, pitch(w) if isinstance(w, str) else w, dur * s.beat, min(1, max(.05, vel + s.dice.normal(0, .025))), s.count)
            if to is not None: x = x * db(np.linspace(0, to, len(x)))[:, None]
            s.put(track or inst, x, max(0, s.when(bar, beat) + s.dice.normal(0, loose)), dB, SEATS[inst][1] * .8, LEAD)
    def hit(s, x, bar, beat, dB=0.0, seat=0.0, track='drums', loose=.003): s.put(track, x, max(0, s.when(bar, beat) + s.dice.normal(0, loose)), dB, seat, .001)
    def loop(s, x):
        """What rings on after the end belongs to the beginning."""
        y = x[:s.n].copy(); k = min(len(x) - s.n, s.n); y[:k] += x[s.n:s.n + k]; return y
def wetter(x, h, dB): return mix((x, 0), (np.stack([signal.fftconvolve(x[:, c], h[:, c])[:len(x)] for c in (0, 1)], 1), dB))
