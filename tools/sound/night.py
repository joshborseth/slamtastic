"""The other menu theme, "Late Watch": late at night, hazy, a little sad and still hopeful. B minor, 80 beats a minute, no voices.
Everything here is made from nothing: warm synthesisers a little out of tune with each other, a deep bass, slow heavy drums in a big room,
a plucked string that runs through the chords and a soft lead that sings the tune. 108 seconds, round and round.
night.py <out folder> writes late_watch.wav to listen to; pack.py <out> night packs it."""
from dsp import *
from orchestra import Sheet, hall, wetter
from score import finish

BPM = 80
# The chords: the root for the bass, and the notes of the pad from the bottom up (MIDI, middle C is 60).
CHORDS = {
    'Bm9': (35, (59, 62, 66, 69, 73)), 'Gmaj9': (43, (55, 59, 62, 66, 69)), 'Em9': (40, (55, 59, 62, 64, 66)),
    'F#sus': (42, (54, 59, 61, 64)), 'F#7': (42, (54, 58, 61, 64)), 'Dmaj9': (38, (57, 61, 62, 66, 69)),
    'A/C#': (37, (57, 61, 64, 69)), 'G#11': (43, (55, 59, 61, 66)),
}
LOW = ['Bm9', 'Gmaj9', 'Em9', 'F#7']
HIGH = ['Dmaj9', 'A/C#', 'Bm9', 'G#11']
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
NAMES = {n: i for i, n in enumerate(['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'])}
def midi(s): return NAMES[s[:-1]] + 12 * (int(s[-1]) + 1)

def osc(f, secs_, top=2600, voices=(-.08, 0, .07), wob=.0, seed=0, width=.8, soft=1.0):
    """Saws a little apart, only the overtones below `top`, each voice drifting slowly so the sound breathes."""
    n = int(secs_ * R); t = np.arange(n) / R; r = np.random.default_rng(seed); out = np.zeros((n, 2))
    for i, d in enumerate(voices):
        g = f * 2 ** (d / 12) * (1 + wob * np.sin(2 * np.pi * (.21 + .13 * i) * t + r.random() * 6.3)); ph = 2 * np.pi * np.cumsum(g) / R + r.random() * 6.3
        K = max(1, int(top / f)); s = sum(np.sin(k * ph) / k ** (1 + .25 * soft) for k in range(1, K + 1))
        out += pan(s[:, None], width * (i / max(1, len(voices) - 1) * 2 - 1) if len(voices) > 1 else 0)
    return out / len(voices) ** .5 * .5
def adsr(n, a, d, s, r_, hold):
    """Attack, decay to `s`, held for `hold` seconds in all, then released over `r_`."""
    t = np.arange(n) / R; e = np.where(t < a, t / a, s + (1 - s) * np.exp(-(t - a) / max(d, 1e-3))); e = np.where(t > hold, e * np.exp(-(t - hold) / max(r_ / 4, 1e-3)), e); return e[:, None]

def pad(s, bar, bars, c, dB, bright=1.0, track='pad'):
    secs_ = bars * s.beats * s.beat
    for i, m in enumerate(CHORDS[c][1]):
        x = osc(hz(m), secs_ + 2.5, 1800 + 1400 * bright, wob=.0012, seed=m + bar) * adsr(int((secs_ + 2.5) * R), .9, 1.5, .8, 2.2, secs_ + .05)
        s.put(track, lp(x, 700 + 2300 * bright), s.when(bar), dB - 4 - i * .7)
def bass(s, bar, c, line, dB):
    """Eight eighths, digits for how hard, '-' holds the one before."""
    f = hz(CHORDS[c][0]); step = s.beat / 2; i = 0
    while i < len(line):
        k = line[i]
        if k in '.-': i += 1; continue
        n = 1
        while i + n < len(line) and line[i + n] == '-': n += 1
        d = n * step * .95; m = int((d + .25) * R); t = np.arange(m) / R
        x = (np.sin(2 * np.pi * f * t) + .28 * np.sin(4 * np.pi * f * t) + .08 * np.sin(6 * np.pi * f * t))[:, None]; x = drive(x * 1.3, 1.4) * adsr(m, .012, .6, .7, .2, d)
        s.put('bass', x * (int(k) / 9), s.when(bar, i / 2), dB); i += n
def kick(v):
    x = mix((thump(.9, 140, 44, .035, .7), 0), (noise(.01, 3) * .25 * env(int(.01 * R), .0005, 0, .01), 0)); return drive(x * 1.6, 1.8) * v
def snare(v, seed):
    n = noise(.7, seed); body = thump(.3, 230, 185, .02, .18); return mix((bp(n, 900, 7000) * env(len(n), .001, .01, .32) * .55, 0), (body * .9, 0), (lp(n, 2500) * env(len(n), .02, 0, .5) * .12, 0)) * v
def hat(v, seed, open_=False):
    x = hp(noise(.5 if open_ else .12, seed), 7200, 4) * env(int((.5 if open_ else .12) * R), .0005, 0, .35 if open_ else .05); return x * v * .5
def drums(s, bar, k, sn, h, dB=0.0):
    """Sixteen steps each; the off ones lean back a little."""
    step = s.beats / 16
    for i in range(16):
        late = .018 if i % 2 else 0
        if k[i] not in '.0': s.put('kick', kick(int(k[i]) / 9), s.when(bar, i * step) + s.dice.normal(0, .002), dB)
        if sn[i] not in '.0': s.put('snare', snare(int(sn[i]) / 9, bar * 16 + i), s.when(bar, i * step) + .012 + s.dice.normal(0, .003), dB)
        if h[i] not in '.0': s.put('hats', hat(int(h[i]) / 9 * (1 + s.dice.normal(0, .08)), bar * 31 + i, h[i] == '9'), s.when(bar, i * step) + late + s.dice.normal(0, .004), dB, (.35 if i % 4 else .25))
def pluck(f, secs_, seed, bright=.6):
    """A plucked string: a burst of noise going round a loop that loses a little of its light each time."""
    N = int(R / f); x0 = lp(noise(N / R + .001, seed), 1500 + 5000 * bright)[:N, 0]; n = int(secs_ * R); g = .996
    a = np.zeros(N + 2); a[0] = 1; a[N] = a[N + 1] = -g / 2; y = signal.lfilter([1], a, np.concatenate([x0, np.zeros(n - N)]))
    y = rate(y[:, None], f / (R / (N + .5))); return fade(hp(y, 120), .002, .05) * .8
def arp(s, bar, c, order, dB, up=12, bright=.6):
    notes = CHORDS[c][1]; step = s.beats / len(order)
    for i, k in enumerate(order):
        m = notes[k % len(notes)] + up; s.put('pluck', pluck(hz(m), 2.2, bar * 17 + i, bright) * (.85 + .15 * (i % 2 == 0)), s.when(bar, i * step) + s.dice.normal(0, .004), dB, .3 * (1 if i % 2 else -1))
def lead(s, bar, notes, dB, track='lead'):
    """The tune: (note, beats) one after another; '-' is a rest. A soft voice that bends into each note and wavers once it is held."""
    t = 0
    for name, d in notes:
        if name != '-':
            secs_ = d * s.beat; n = int((secs_ + .6) * R); tt = np.arange(n) / R; f = hz(midi(name))
            vib = 1 + .0045 * np.sin(2 * np.pi * 5.1 * tt) * np.clip((tt - .28) / .4, 0, 1); bend = 2 ** (-.35 / 12 * np.exp(-tt / .045))
            ph = 2 * np.pi * np.cumsum(f * vib * bend) / R; x = (np.sin(ph) + .22 * np.sin(2 * ph) + .1 * np.sin(3 * ph) + .035 * np.sin(5 * ph))[:, None]
            x = x * adsr(n, .035, .5, .82, .45, secs_ * .96); s.put(track, x, s.when(bar, t), dB)
            s.put(track + '_air', osc(f * 2, (secs_ + .6), 4000, (0,), seed=int(f)) * adsr(n, .12, .5, .7, .5, secs_ * .96), s.when(bar, t), dB - 19)
        t += d
def delay(x, secs_, fb, dB, tone=2600, cross=True):
    """Echoes that fall back and darken, from side to side."""
    out = np.zeros_like(x); y = x.copy(); n = int(secs_ * R)
    for i in range(1, 9):
        y = lp(y, tone) * fb; y = y[:, ::-1] if cross else y; k = i * n
        if k >= len(x): break
        out[k:] += y[:len(x) - k]
    return x + out * db(dB)
def crackle(secs_, seed=4):
    """The dust on an old record, and its hiss."""
    n = int(secs_ * R); r = np.random.default_rng(seed); x = np.zeros((n, 2)); at = r.integers(0, n - 200, int(secs_ * 14))
    for i, a in enumerate(at): x[a:a + 40, i % 2] += r.standard_normal(40) * np.hanning(40) * r.uniform(.1, 1) ** 3
    return bp(x, 800, 7000) * .5 + bp(noise(secs_, seed + 1, 2), 1500, 9000) * .006

# The tune where it opens up (over HIGH, twice), and the one that answers it later (over LOW, twice). Written for this game.
RISE = [('F#4', 1), ('A4', .5), ('B4', .5), ('A4', 1.5), ('F#4', .5), ('E4', 1), ('C#4', .5), ('E4', .5), ('A4', 2),
        ('B4', .5), ('A4', .5), ('F#4', 1), ('D5', 1.5), ('C#5', .5), ('B4', 3), ('-', 1),
        ('F#4', 1), ('A4', .5), ('B4', .5), ('D5', 1.5), ('E5', .5), ('C#5', 1), ('A4', .5), ('C#5', .5), ('E5', 2),
        ('D5', .5), ('C#5', .5), ('B4', 1), ('F#4', 1), ('A4', 1), ('B4', 3.5), ('-', .5)]
ANSWER = [('-', 1), ('F#4', 1), ('D4', .5), ('F#4', .5), ('B4', 1), ('A4', 1.5), ('F#4', .5), ('D4', 2),
          ('-', .5), ('E4', .5), ('G4', .5), ('B4', .5), ('D5', 1.5), ('B4', .5), ('C#5', 2), ('A#4', 2),
          ('-', 1), ('B4', .5), ('C#5', .5), ('D5', 1), ('F#5', 1), ('E5', 1.5), ('D5', .5), ('B4', 2),
          ('G4', .5), ('B4', .5), ('D5', 1), ('E5', 1), ('D5', 1), ('C#5', 2), ('A#4', 1), ('F#4', 1)]
# Which note of the chord each eighth plucks, from the bottom.
ARP = ((0, 2, 3, 4, 1, 3, 2, 4), (0, 2, 3, 4, 1, 4, 3, 2))

def late_watch():
    s = Sheet(BPM, 36, 6); s.dice = np.random.default_rng(23)
    plan = [(LOW, 'intro')] + [(LOW, 'a')] * 2 + [(HIGH, 'b')] * 2 + [(LOW, 'break')] + [(LOW, 'a2')] * 2 + [(LOW, 'out')]
    for j, (keys, part) in enumerate(plan):
        for i, c in enumerate(keys):
            b = j * 4 + i; last = i == 3
            bright = {'intro': .15 + .1 * i, 'a': .45, 'b': .8, 'break': .5, 'a2': .65, 'out': .5 - .12 * i}[part]
            # The fourth chord of the low turn leans on its fourth before it falls in.
            if c == 'F#7': _pad_half(s, b, bright)
            else: pad(s, b, 1, c, 0, bright)
            if part in ('a', 'a2', 'b'): bass(s, b, c, ('9-----6-', '9---.66-', '9-----5-', '9---7-6-')[i] if part != 'b' else ('9-------', '9---6---', '9-----7-', '9---6-5-')[i], -1)
            if part == 'break' and i % 2 == 0: bass(s, b, c, '7-------', -6)
            if part == 'out' and i < 2: bass(s, b, c, '6-------', -5 - 3 * i)
            # Drums: half time, the snare on three.
            if part in ('a', 'a2', 'b'):
                fill = last and (j % 2 == 0 or part == 'b')
                k = ('9.....7...5.....', '9.....6.7.......')[i % 2]; sn = '........9.......' if not fill else '........9.....45'
                h = ('5.3.6.3.5.3.6.34', '5.3.6.3.5.3.9.3.')[i % 2] if part != 'a' or j > 1 else '5...6...5...6.3.'
                drums(s, b, k, sn, h, 0 if part != 'b' else 1)
            if part == 'break': drums(s, b, '9...............' if i % 2 == 0 else '................', '................', '..3...3...3...3.', -4)
            if part == 'out' and i < 2: drums(s, b, '9...............', '........6.......' if i == 0 else '................', '5.3.5.3.5.3.5.3.' if i == 0 else '5...3...........', -2 - 3 * i)
            if part == 'intro' and last: drums(s, b, '................', '..............35', '..........3.4.56', -6)
            # The plucked string.
            if part in ('a', 'a2', 'b', 'break') or (part == 'intro' and i >= 2) or (part == 'out' and i < 3):
                arp(s, b, c, ARP[i % 2], {'a': -7, 'a2': -9, 'b': -10, 'break': -6, 'intro': -12 + 2 * (i - 2), 'out': -8 - 2 * i}[part], 12, {'b': .75, 'break': .5}.get(part, .6))
    # The tune: it opens up in the middle, and comes back changed after the quiet.
    lead(s, 12, RISE, -2)
    lead(s, 24, ANSWER, -3)
    # In the quiet only the end of the first tune, far away.
    lead(s, 21, [('-', 2), ('D5', .5), ('C#5', .5), ('B4', 1), ('F#4', 2), ('A4', 1), ('B4', 5)], -11, 'lead_far')
    # A swell of air into where it opens.
    for b, dB in ((11, -10), (23, -14)):
        n = int(s.beats * s.beat * R); x = bp(noise(n / R, b, 2), 400, 6000) * (np.linspace(0, 1, n) ** 3)[:, None]; s.put('air', x, s.when(b), dB)
    s.put('dust', crackle(s.N / R), 0, -22)
    h = hall(3.4, 7); beat = s.beat
    shape = {
        'pad': lambda x: duck(s, shelf(hp(x, 90), 300, -2, False), (0, 2.5), 4), 'bass': lambda x: duck(s, lp(x, 300), (0, 2.5), 6), 'kick': lambda x: lp(x, 4000),
        'snare': lambda x: bell(x, 400, -3, .9), 'pluck': lambda x: delay(x, beat * .75, .42, -4, 2200), 'lead': lambda x: delay(shelf(x, 3000, -4), beat * .75, .35, -8, 2400),
        'lead_far': lambda x: delay(lp(x, 1800), beat * .75, .5, -3, 1600), 'lead_air': lambda x: lp(x, 5000), 'lead_far_air': lambda x: lp(x, 3000), 'hats': lambda x: lp(x, 11000), 'air': lambda x: x, 'dust': lambda x: x,
    }
    level_ = {'pad': -1, 'bass': 1, 'kick': 0, 'snare': -4, 'hats': -7, 'pluck': -3, 'lead': 0, 'lead_air': 0, 'lead_far': -2, 'lead_far_air': -4, 'air': -3, 'dust': 0}
    wet = {'pad': -8, 'bass': -99, 'kick': -20, 'snare': -5, 'hats': -12, 'pluck': -7, 'lead': -6, 'lead_air': -4, 'lead_far': -2, 'lead_far_air': -2, 'air': -6, 'dust': -99}
    out = np.zeros((s.N, 2))
    for t, x in s.tracks.items(): out += wetter(shape[t](x), h, wet[t]) * db(level_[t])
    # Warm at the bottom, a little dark at the top, as if from tape.
    out = shelf(shelf(out, 120, 1.5, False), 7000, -1.5)
    return finish(s.loop(out), -16.5)
def _pad_half(s, b, bright):
    """Half a bar leaning on the fourth, half a bar on the third."""
    half = s.beats * s.beat / 2
    for name, at, dB in (('F#sus', 0, 0), ('F#7', half, 0)):
        for i, m in enumerate(CHORDS[name][1]):
            x = osc(hz(m), half + 2.5, 1800 + 1400 * bright, wob=.0012, seed=m + b) * adsr(int((half + 2.5) * R), .35 if at else .9, 1.5, .8, 2.2, half + .05)
            s.put('pad', lp(x, 700 + 2300 * bright), s.when(b) + at, dB - 4 - i * .7)
def duck(s, x, beats, dB):
    """Steps back from the kick on these beats of every bar, and swells back."""
    g = np.zeros(len(x)); back = .22; t = np.arange(int(back * 4 * R)) / R; e = np.exp(-t / back)
    for b in range(s.bars + 2):
        for q in beats:
            i = int(s.when(b, q) * R); m = min(len(e), len(g) - i)
            if m > 0: g[i:i + m] = np.maximum(g[i:i + m], e[:m])
    return x * (10 ** (-dB * g / 20))[:, None]

if __name__ == '__main__':
    import sys, time
    t = time.time(); x = late_watch(); os.makedirs(sys.argv[1], exist_ok=True); sf.write(f'{sys.argv[1]}/late_watch.wav', x, R, subtype='FLOAT')
    print(f'{secs(x):.1f} s, LUFS {lufs(x):.1f}, peak {20 * np.log10(peak(x)):.1f} dB, made in {time.time() - t:.0f} s')
