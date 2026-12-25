"""The music. One key (D minor), one tune (up a fourth and a third, then falling back), two speeds: the menu walks, the match runs.
The match piece comes in four layers of the same length that the game brings in one after another as it gets hot."""
from orchestra import *
K = [1]
BD = ('bass__bdrum_muted_ff_1', 'Bass_Drum_1__BDrumNew_hit_v7_rr1', 'Bass_Drum_1__BDrumNew_hit_v7_rr2'); BIG = ('bass__bdrum3_fff', 'bass__bdrum_fff_1', 'bass__bdrum_fff_2')
LOW = ('tenor_lower__tenor_fff_1', 'tenor_lower__tenor_fff_2', 'tenor_lower__tenor_fff_4', 'tenor_lower__tenor_ff_3'); HIGH = ('tenor_higher__tenorH_fff_1', 'tenor_higher__tenorH_fff_2', 'tenor_higher__tenorH_fff_3', 'tenor_higher__tenorH_ff_1')
SKIN = ('Frame_Drum__HDrumL_Hit_v3_rr1', 'Frame_Drum__HDrumL_Hit_v3_rr2'); DRUM = ('mallet__EthnicLargeMallet_hit_ff_1', 'mallet__EthnicLargeMallet_hit_ff_2', 'sticks__EthnicLargeSticks_hit_fff_1')
SNARE = ('drum3_marching__snare3_f_1', 'drum3_marching__snare3_f_2', 'drum3_marching__snare3_rimshot_ff_1'); GHOST = ('drum3_marching__snare3_mp_1', 'drum3_marching__snare3_p_1', 'drum3_marching__snare3_p_2', 'drum3_marching__snare3_p_3', 'drum3_marching__snare3_p_4')
IRON = ('Anvil__Anvil_Hit3_v3', 'Anvil__Anvil_Hit2_v3'); DISC = ('Brake_Drum__BrakeDrum1_Hammer_v3', 'Brake_Drum__BrakeDrum1_Hammer_v2'); TICK = ('Brake_Drum__BrakeDrum2_Hammer3_v3', 'Brake_Drum__BrakeDrum2_Hammer1_v2', 'Brake_Drum__BrakeDrum2_Hammer3_v2')
# Five kettles by the pitch one hears.
TIMP = {41.52: 'Timpani1', 46.8: 'Timpani2', 49.5: 'Timpani3', 52.48: 'Timpani4', 54.57: 'Timpani5'}
# Root, and the notes of each chord from the bottom up.
CHORDS = {'Dm': (38, (50, 53, 57, 62, 65, 69)), 'Bb': (34, (46, 53, 58, 62, 65, 70)), 'F': (41, (48, 53, 57, 60, 65, 69)), 'C': (36, (48, 52, 55, 60, 64, 67)), 'Gm': (43, (50, 55, 58, 62, 67, 70)), 'A': (33, (45, 52, 57, 61, 64, 69)), 'As': (33, (45, 52, 57, 62, 64, 69)), 'Eb': (39, (51, 55, 58, 63, 67, 70)), 'D': (38, (50, 54, 57, 62, 66, 69)), 'G': (43, (50, 55, 59, 62, 67, 71)), 'Dm6': (41, (50, 53, 57, 62, 65, 69))}
def ch(c): return CHORDS[c]

def grid(s, bar, takes, line, dB, seat=0.0, track='drums', tune=1.0, top=None, secs_=None):
    """A bar of sixteenths written as digits, 0 to 9 for how hard."""
    n = len(line); step = s.beats / n
    for i, c in enumerate(line):
        if c in '.0': continue
        K[0] += 1; s.hit(drum(*takes, vel=min(1, int(c) / 9 + s.dice.normal(0, .02)), turn=K[0], tune=tune * (1 + s.dice.normal(0, .006)), top=top, secs_=secs_), bar, i * step, dB, seat, track)
def timp(s, bar, beat, midi, vel=.9, dB=0.0):
    """The kettle that is nearest in pitch, tuned."""
    p = min(TIMP, key=lambda k: abs(k - midi)); K[0] += 1; s.hit(drum(f'Hit__{TIMP[p]}_Hit_v4_rr{K[0] % 2 + 1}', vel=vel, tune=2 ** ((midi - p) / 12)), bar, beat, dB, -.15, 'timpani')
def roll(s, bar, beat, beats, midi, a=.25, b=.95, dB=0.0):
    n = int(beats * 8 * 96 / (60 / s.beat) + .5); [timp(s, bar, beat + i * beats / n, midi, a + (b - a) * (i / n) ** 1.6, dB - 3) for i in range(n)]
def rise(s, bar, beat, name, dB, long_, track='cymbals'):
    """A cymbal that swells and lands on the beat."""
    x = load([p for p in drums() if name in p][0]); m = uniform_filter1d(np.abs(x).max(1), R // 20); k = int(np.argmax(m)); x = x[max(0, k - int(long_ * R)):k + int(.25 * R)]; x = fade(x, long_ * .8, .22); s.put(track, x * db(-18 - loudest(x, .3)), s.when(bar, beat) - min(k / R, long_), dB)
def crash(s, bar, beat, dB=0.0, name='clash__crash_hit_fff_loose', secs_=5): s.hit(hp(drum(name, secs_=secs_), 220), bar, beat, dB, .1, 'cymbals')
def strings(s, bar, c, dB, form, vel=.75, who=('cellos_short', 'violas_short'), up=0):
    """The engine: sixteenths on the chord. `form` picks a note of it for each, capitals are leaned on."""
    root, notes = ch(c); low = [n for n in notes]; t = {'a': low[0], 'b': low[1], 'c': low[2], 'd': low[3], 'e': low[4], 'r': root + 12 if root < 40 else root}
    n = len(form)
    for i, k in enumerate(form):
        if k == '.': continue
        for j, w in enumerate(who): s.play(w, t[k.lower()] + 12 * j + up, bar, i * s.beats / n, s.beats / n * .92, vel + (.16 if k.isupper() else -.12), dB - 2 * j, 'strings')
def pad(s, bar, bars, c, dB, vel=.5, parts=('basses', 'cellos', 'violas'), to=None):
    root, n = ch(c); low = root if root >= 28 else root + 12; b = bars * s.beats
    if 'basses' in parts: s.play('basses', low, bar, 0, b, vel, dB, 'strings', .01, to)
    if 'cellos' in parts: s.play('cellos', [n[0], n[1]], bar, 0, b, vel, dB - 3, 'strings', .012, to)
    if 'violas' in parts: s.play('violas', [n[2], n[3]], bar, 0, b, vel, dB - 4, 'strings', .012, to)
    if 'violins' in parts: s.play('violins', [n[3] + 12, n[4] + 12], bar, 0, b, vel, dB - 4, 'strings', .012, to)
def engine(s, bar, c, dB, line, a, b, track='machine', oct_=0, drive_=2.2):
    """A synthesiser that pumps: saws through a filter that opens with every push. `a` to `b`: how far it opens over the bar."""
    root = ch(c)[0]; f = 440 * 2 ** ((root + 12 * oct_ - 69) / 12); n = len(line); step = s.beats * s.beat / n
    for i, k in enumerate(line):
        if k == '.': continue
        v = int(k) / 9; m = int((step * 1.05 + .03) * R); x = saw(f, m, seed=i % 5, width=.35) + saw(f * 2, m, seed=9 + i % 5, width=.7) * .35; cut = (a + (b - a) * i / n) * (.55 + v) * (1 + 2.2 * np.exp(-np.arange(m) / R / .05)); x = drive(sweep(x * .6, cut), drive_); x = fade(x * env(m, .003, step * .55, step * 1.9), 0, .02); s.put(track, x * db(-20 - loudest(x, .1)) * v ** .7, s.when(bar, i * s.beats / n), dB)
def sub(s, bar, bars, c, dB, track='sub', pulse=None):
    root = ch(c)[0]; f = 440 * 2 ** ((root - 69) / 12); f = f * 2 if f < 33 else f; n = int(bars * s.beats * s.beat * R); t = np.arange(n) / R; x = (np.sin(2 * np.pi * f * t) + .22 * np.sin(4 * np.pi * f * t))[:, None] * .12; s.put(track, fade(x, .03, .05), s.when(bar), dB)
def braam(s, bar, beat, beats, midi=38, dB=0.0, bright=1.0):
    """The big low horn call: tubas, trombones and horns on one note and its fifth, struck by short ones, saws under them, all driven hard."""
    n = beats * s.beat; g = Sheet(60 / s.beat, 1, n + 1.5); g.beat = s.beat
    g.play('tubas', midi, 0, 0, beats, .95, 2, 'x'); g.play('bones', [midi, midi + 7, midi + 12], 0, 0, beats, .95, 0, 'x'); g.play('horns', [midi + 12, midi + 19], 0, 0, beats, .95, -2, 'x'); g.play('bones_short', [midi, midi + 7, midi + 12], 0, 0, .8, .98, 2, 'x'); m = int((n + .4) * R); f = 440 * 2 ** ((midi - 69) / 12)
    y = sweep(saw(f, m, width=.8) + saw(f / 2, m, seed=3, width=.2) * .8, 350 + 4200 * bright * np.exp(-np.arange(m) / R / (n * .5)) * np.minimum(1, np.arange(m) / R / .07)); g.put('x', fade(y * .13, .012, .4), 0, 0)
    x = g.tracks['x'][:int((n + .5) * R)]; x = shelf(drive(x * 1.6, 2.4), 1800, 5 * bright) * env(len(x), .004, n * .5, n * 1.7); s.put('brass', fade(x, 0, .3) * db(-13 - loudest(x, .3)), s.when(bar, beat), dB)
def tune(s, bar, notes, who, dB, vel=.85, octave=0, track='brass', to=None):
    """A melody: (name, beats) one after another from the start of `bar`; '-' is silence."""
    t = 0
    for n, d in notes:
        if n != '-': [s.play(w, pitch(n) + 12 * octave + o, bar, t, d * .97, vel, dB + g, track, .008, to) for w, o, g in who]
        t += d
CALL = [('A3', 1.5), ('D4', .5), ('F4', 2), ('F4', 1.5), ('E4', .5), ('D4', 2), ('C4', 1.5), ('F4', .5), ('A4', 2), ('G4', 1.5), ('F4', .5), ('E4', 2)]
REPLY = [('D4', 1.5), ('G4', .5), ('A#4', 2), ('A4', 1.5), ('G4', .5), ('F4', 2), ('D4', 1.5), ('E4', .5), ('F4', 1), ('D4', 1), ('E4', 3), ('-', 1)]
LAST = [('D4', 1.5), ('G4', .5), ('A#4', 2), ('A#4', 1.5), ('A4', .5), ('F4', 2), ('E4', 2), ('D4', 2), ('C#4', 4)]
OVER = [('D5', 2), ('F5', 2), ('F5', 2), ('D5', 2), ('C5', 2), ('A5', 2), ('G5', 2), ('E5', 2), ('G5', 2), ('A#5', 2), ('A#5', 2), ('F5', 2), ('E5', 2), ('D5', 2), ('C#5', 4)]
# Who sings the tune when everybody plays, and who strikes with the drums: horns in two octaves inside the violas, and the low strings with them.
BAND = [('horns', 0, 0), ('horns', -12, -3), ('violas', 0, -4)]
def stab(s, bar, c, beats, dB):
    n = ch(c)[1]; low = ch(c)[0] if ch(c)[0] > 33 else 45; five = n[1] if n[1] - low > 4 else n[2]
    for who, up, g in (('horns_short', 0, 0), ('basses_short', 0, 0), ('cellos_short', 12, -3)): [s.play(who, [low + up, five + up], bar, q, .5, v, dB + g, 'brass') for q, v in beats]
WALK = ['Dm', 'Bb', 'F', 'C', 'Gm', 'Dm6', 'Bb', 'A']; CLIMB = ['Dm', 'Bb', 'F', 'C', 'Gm', 'Bb', 'As', 'A']

def together(s, levels, wet, seed=11, long_=2.6, shape=None):
    """All groups at their level, each as far back in the hall as it belongs."""
    h = hall(long_, seed); out = np.zeros((s.N, 2)); rest = [t for t in s.tracks if t not in levels]
    if rest: raise SystemExit(f'no level for {rest}')
    for t, x in s.tracks.items(): x = shape[t](x) if shape and t in shape else x; out += wetter(x, h, wet.get(t, -14)) * db(levels[t])
    return out
def finish(x, loud, top=.93):
    """To the wanted loudness (LUFS) under a ceiling."""
    x = hp(x, 26); x = press(x, -20 + (lufs(x) + 18), 1.6, .02, .25)
    for _ in range(3): x = limit(x * db(loud - lufs(x)), top, .003, .12)
    return x
SHAPE = {
    'strings': lambda x: shelf(bell(hp(x, 45), 320, -2.5, .8), 3500, 2.5), 'brass': lambda x: shelf(bell(hp(x, 38), 480, -3.5, .7), 2600, 3), 'drums': lambda x: press(shelf(bell(x, 380, -3.5, .8), 3200, 3.5), -22, 2.2, .012, .12, 2), 'cymbals': lambda x: hp(x, 260),
    'timpani': lambda x: bell(hp(x, 40), 300, -2, 1), 'metal': lambda x: hp(x, 500), 'machine': lambda x: hp(x, 45), 'sub': lambda x: lp(x, 120), 'low': lambda x: hp(x, 30),
}
def duck(s, x, beats, dB=5, back=.16):
    """Makes room for the big drum: steps back on these beats of every bar."""
    g = np.zeros(len(x)); t = np.arange(int(back * 4 * R)) / R; e = np.exp(-t / back)
    for b in range(s.bars + 2):
        for q in beats: i = int(s.when(b, q) * R); m = min(len(e), len(g) - i); g[i:i + m] = np.maximum(g[i:i + m], e[:m]) if m > 0 else 0
    return x * (10 ** (-dB * g / 20))[:, None]

def theme():
    """The menu: it wakes up over a drone, walks, stands up to its full height, and sinks back to where it began. 100 seconds, round and round."""
    s = Sheet(96, 40, 5)
    # Waking: a drone, a clock, the tune far away.
    for b, c in ((0, 'Dm'), (2, 'Dm'), (4, 'Bb'), (6, 'A')): pad(s, b, 2, c, -7, .42, ('basses', 'cellos')); sub(s, b, 2, c, -14)
    s.play('violas', ['A3', 'D4'], 2, 0, 8, .3, -10, 'strings'); s.play('violas', ['D4', 'F4'], 4, 0, 8, .34, -10, 'strings'); s.play('violas', ['C#4', 'E4'], 6, 0, 8, .4, -9, 'strings', to=3); s.play('tremolo', ['A4', 'D5'], 2, 0, 8, .2, -19, 'strings', to=2); s.play('tremolo', ['A#4', 'D5'], 4, 0, 8, .2, -18, 'strings', to=2); s.play('tremolo', ['A4', 'C#5'], 6, 0, 8, .25, -17, 'strings', to=5)
    for b in range(8):
        c = ('Dm', 'Dm', 'Dm', 'Dm', 'Bb', 'Bb', 'A', 'A')[b]; grid(s, b, TICK, '5.2.4.2.5.2.4.23', -15, .35, 'metal', 1.3); grid(s, b, BD, ('7.....4.........', '6...............')[b % 2], -3, 0, top=900); engine(s, b, c, -12, ('5.3.5.3.5.3.5.34', '5.3.5.3.5.35.343')[b % 2], 150 + 25 * b, 180 + 30 * b)
        if b > 1: strings(s, b, c, -10, ('A.a.A.a.A.a.A.aa', 'A.a.A.aaB.a.C.b.')[b % 2], .42, ('cellos_short',))
    tune(s, 2, CALL[:3] + [('D4', 1.5), ('E4', .5), ('A3', 2)], [('horns', 0, 0)], -7, .45); tune(s, 5, [('-', 2), ('F4', .5), ('E4', .5), ('D4', 1), ('E4', 1.5), ('D4', .5), ('C#4', 2)], [('horns', 0, 0)], -7, .5)
    rise(s, 8, 0, 'susp_hit_softmall_roll2_cresc', -9, 3.2); roll(s, 7, 2, 2, 45, .15, .55, -9)
    # Walking.
    for i, c in enumerate(WALK):
        b = 8 + i; sub(s, b, 1, c, -10); pad(s, b, 1, c, -8, .5); strings(s, b, c, -5, ('Aab Aac Ba Aab Aac Ba'.replace(' ', ''), 'Aab Aac Ba Aab Bcd cb'.replace(' ', ''))[i % 2][:16], .6); engine(s, b, c, -9, '6.4.6.4.6.46.4.6', 260, 420)
        grid(s, b, BD, ('8.....6...4.....', '8.....6...4..5..')[i % 2], -1, 0, top=2400); grid(s, b, LOW, ('...4..5....4..5.', '...4..5....4.567')[i % 2], -7, -.35); grid(s, b, HIGH, '..2.3..2..3..3..', -11, .4); grid(s, b, TICK, '5.3.4.3.5.3.4.33', -15, .35, 'metal', 1.3); grid(s, b, GHOST, ('....7..3....7.33', '....7.33....7333')[i % 2], -11, .1)
        timp(s, b, 0, ch(c)[0] if ch(c)[0] > 35 else ch(c)[0] + 12, .6, -9)
    tune(s, 8, CALL + REPLY, [('horns', 0, 0), ('horns', -12, -7)], -3.5, .68); s.play('violins', ['A4'], 11, 0, 4, .3, -12, 'strings', to=2)
    for b, n in ((12, ['A#4', 'D5']), (13, ['A4', 'D5']), (14, ['A#4', 'F5']), (15, ['A4', 'E5'])): s.play('violins', n, b, 0, 4, .45, -10, 'strings')
    rise(s, 16, 0, 'susp_hit_softmall_roll3_ff', -5, 2.4); roll(s, 15, 0, 4, 45, .2, .95, -5); grid(s, 15, LOW, '........45566789', -4, -.3); grid(s, 15, HIGH, '............6789', -5, .3)
    # Standing: everybody, twice through, the second time with the violins above it.
    for i, c in enumerate(WALK + CLIMB):
        b = 16 + i; two = i > 7; sub(s, b, 1, c, -7); pad(s, b, 1, c, -6, .7); strings(s, b, c, -3, ('AabAacBaAabAacBa', 'AabAacBaAabBcdcb')[i % 2], .74); engine(s, b, c, -6, '7.5.7.5.7.57.5.7', 420, 800)
        grid(s, b, BIG, '9.......7.......' if i % 8 else '9...............', 0, 0); grid(s, b, BD, ('9.....7...6.....', '9.....7...6..7..')[i % 2], 1, 0); grid(s, b, DRUM, ('9.....8...7.8...', '9.....8...7.8.8.')[i % 2], -3, .15, tune=.92); grid(s, b, LOW, ('..45..7..45.7.68', '..45..7..45.6789')[i % 2], -5, -.4); grid(s, b, HIGH, ('.3..4..3.4..5.3.', '.3..4..3.4..5566')[i % 2], -8, .45); grid(s, b, SNARE, '....8.......8...', -5, .08); grid(s, b, GHOST, '335.7.35335.7355', -10, .1)
        grid(s, b, TICK, '5.3.4.3.5.3.4.33', -14, .35, 'metal', 1.3); grid(s, b, IRON, '....6.......7...', -13, -.3, 'metal'); r = ch(c)[0]; r = r if r > 35 else r + 12; [timp(s, b, q, r, v, -5) for q, v in ((0, .9), (1.5, .7), (2.5, .75))]
        n = ch(c)[1]; low = ch(c)[0] if ch(c)[0] > 33 else 45; stab(s, b, c, ((0, .9), (1.5, .75), (2.5, .8)), -6); s.play('tubas', low if low < 44 else low - 12, b, 0, 3.7, .75, -7, 'brass')
        if not two: s.play('violins', [n[3] + 12, n[4] + 12], b, 0, 4, .6, -9, 'strings')
    tune(s, 16, CALL + REPLY, BAND, -.5, .92); tune(s, 24, CALL + LAST, BAND, 0, .96); tune(s, 24, OVER, [('violins', 0, 0), ('violins', -12, -3)], -2, .9, 0, 'strings')
    for b in (16, 20, 24, 28): crash(s, b, 0, (-3, -7)[b % 8 // 4])
    s.hit(drum('Gong_1__gong_f.', secs_=9), 16, 0, -9, 0, 'cymbals'); braam(s, 16, 0, 3.5, 38, -4)
    for b in (19, 23, 27): roll(s, b, 2, 2, 45, .3, .8, -7)
    rise(s, 24, 0, 'susp_hit_softmall_roll2_cresc', -5, 2.4); rise(s, 28, 0, 'susp_hit_softmall_roll2_cresc', -8, 2); roll(s, 31, 0, 4, 45, .3, 1, -4); grid(s, 31, LOW, '4.5.6.6.77778899', -3, -.3); grid(s, 31, HIGH, '........66778899', -4, .3); rise(s, 32, 0, 'susp_hit_softmall_roll4_fff_long', -3, 4.5)
    # Down again: one great blow, then only the breath of it, and the clock comes back.
    crash(s, 32, 0, -1); s.hit(drum('Gong_1__gong_fff', secs_=11), 32, 0, -7, 0, 'cymbals'); braam(s, 32, 0, 7, 38, -1); [s.hit(drum(BIG[i % 3]), 32 + i, 0, (1, -3, -1, -4)[i], 0) for i in range(4)]; braam(s, 34, 0, 6, 39, -6, .6)
    for b, c in ((32, 'Dm'), (34, 'Eb'), (36, 'Bb'), (38, 'A')): pad(s, b, 2, c, -6, .55 if b < 36 else .42, ('basses', 'cellos')); sub(s, b, 2, c, -11)
    s.play('violins', ['D5', 'F5'], 32, 0, 8, .5, -10, 'strings', to=-6); s.play('violins', ['D#5', 'G5'], 34, 0, 8, .45, -11, 'strings', to=-6); s.play('violins', ['D5', 'F5'], 36, 0, 8, .35, -12, 'strings', to=-3); s.play('violins', ['C#5', 'E5'], 38, 0, 8, .3, -13, 'strings', to=-6)
    for i in range(8):
        b = 32 + i; c = ('Dm', 'Dm', 'Eb', 'Eb', 'Bb', 'Bb', 'A', 'A')[i]; grid(s, b, TICK, '5...3...5...3.33' if i < 4 else '5.2.4.2.5.2.4.23', -14, .35, 'metal', 1.3); engine(s, b, c, -9 - i * .4, '6.4.6.4.6.4.6.45', 480 - 45 * i, 440 - 45 * i)
        if i < 6: grid(s, b, LOW, ('......5.......46', '..........4.....')[i % 2], -7 - i, -.35)
        strings(s, b, c, -9 - i * .3, ('A.a.A.a.A.a.A.aa', 'A.a.A.aaB.a.C.b.')[i % 2], .5, ('cellos_short',))
    tune(s, 36, [('D4', 1.5), ('E4', .5), ('F4', 2), ('E4', 1.5), ('D4', .5), ('A#3', 2), ('A3', 6)], [('horns', 0, 0)], -7, .5)
    x = together(s, {'strings': 0, 'brass': 1, 'drums': -2, 'cymbals': -4, 'timpani': -3, 'metal': 0, 'machine': -5, 'sub': 1}, {'strings': -9, 'brass': -7, 'drums': -12, 'cymbals': -12, 'timpani': -11, 'metal': -9, 'machine': -20, 'sub': -99}, shape={**SHAPE, 'machine': lambda x: duck(s, hp(x, 45), (0, 1.5, 2.5), 5), 'sub': lambda x: duck(s, lp(x, 120), (0, 1.5), 7)})
    return finish(s.loop(x), -15.5)
def war():
    """The match, twice as urgent: four layers to be played together. 32 seconds, round and round."""
    s = Sheet(120, 16, 4); keys = ['Dm'] * 4 + ['Bb', 'Bb', 'Gm', 'Gm'] + ['Dm'] * 4 + ['Eb', 'Eb', 'As', 'A']
    for b, c in enumerate(keys):
        r = ch(c)[0]; last = b % 4 == 3
        # What lies under it: the ground, a synthesiser that breathes, a heart.
        sub(s, b, 1, c, -6); engine(s, b, c, -4, ('6.46.46.6.46.46.', '6.46.46.6.46.468')[last], 200 + 14 * (b % 8), 220 + 14 * (b % 8), 'low'); s.hit(lp(drum(*BD, vel=.9, turn=b), 700), b, 0, -1, 0, 'low'); s.hit(lp(drum(*BD, vel=.6, turn=b + 1), 600), b, .75, -4, 0, 'low')
        s.play('basses', r if r >= 28 else r + 12, b, 0, 4, .6, -7, 'low')
        # What runs: strings in sixteenths and a clock.
        strings(s, b, c, -3, ('AabAacBaAabAacBa', 'AabAacBaAabBcdcb', 'AabAacBaAabAacBa', 'AabAacBaBbcCdcde')[b % 4], .72); grid(s, b, TICK, '6.3.5.3.6.3.5.35', -10, .4, 'metal', 1.35); grid(s, b, GHOST, '4.3343.34.3343.4', -15, -.3, 'metal'); grid(s, b, DISC, '....5.......5..3', -17, -.45, 'metal', 1.2)
        # What strikes.
        grid(s, b, BIG, '9...............' if b % 2 == 0 else '7.......5.......', 0, 0); grid(s, b, BD, ('9..7..6.9..7..5.', '9..7..6.9..7.67.')[b % 2], 0, 0); grid(s, b, DRUM, ('8..6..7...8..6..', '8..6..7...8.6.78')[b % 2], -3, .2, tune=.95); grid(s, b, LOW, '..4..54...4..547' if not last else '..4..54.55667789', -5, -.4); grid(s, b, HIGH, ('.3..3...3..3..4.', '.3..3...3..3.566')[b % 2], -8, .45); grid(s, b, SNARE, '....8.......8...' if not last else '....8.......8.78', -4, .05); grid(s, b, GHOST, '3353.335335.5355', -10, .1); grid(s, b, IRON, '....5.......7...', -13, -.3, 'drums')
        [timp(s, b, q, r if r > 35 else r + 12, v, -5) for q, v in ((0, .9), (.75, .65), (1.5, .75))]
    for b in (0, 8): crash(s, b, 0, -5)
    rise(s, 8, 0, 'susp_hit_softmall_roll2_cresc', -9, 2); rise(s, 16, 0, 'susp_hit_softmall_roll4_fff_long', -6, 3.2); roll(s, 15, 0, 4, 45, .3, 1, -6)
    # What calls: the tune at half its speed over low brass that pushes with the drums, violins shivering above.
    for b, c in enumerate(keys):
        low = ch(c)[0] if ch(c)[0] > 33 else 45; n = ch(c)[1]; stab(s, b, c, ((0, .95), (.75, .7), (1.5, .85), (2.5, .7)), -3); s.play('tubas', low - 12 if low > 43 else low, b, 0, 3.6, .85, -5, 'brass')
        s.play('tremolo', [(n[3] + 12), (n[4] + 12)], b, 0, 4, .7, -11, 'strings2')
    tune(s, 0, [('A3', 3), ('D4', 1), ('F4', 4), ('E4', 3), ('D4', 1), ('A3', 4), ('D4', 3), ('E4', 1), ('F4', 4), ('A#4', 3), ('A4', 1), ('G4', 4), ('A4', 3), ('G4', 1), ('F4', 4), ('E4', 3), ('F4', 1), ('D4', 4), ('G4', 3), ('F4', 1), ('D#4', 4), ('D4', 4), ('C#4', 4)], BAND + [('violins', 12, -7)], 0, .93)
    for b, m in ((0, 38), (4, 34), (12, 39)): braam(s, b, 0, 3, m, -7, .8)
    d = lambda k: (lambda x: duck(s, x, (0, .75), k)); wet = {'low': -22, 'sub': -99, 'strings': -12, 'metal': -13, 'drums': -14, 'cymbals': -13, 'timpani': -13, 'brass': -8, 'strings2': -10}
    level_ = {'low': -2, 'sub': 0, 'strings': 0, 'metal': 0, 'drums': -2, 'cymbals': -5, 'timpani': -4, 'brass': 0, 'strings2': 0}; whole = dict(s.tracks); out = {}
    for name, who in (('low', ('low', 'sub')), ('run', ('strings', 'metal')), ('hit', ('drums', 'cymbals', 'timpani')), ('call', ('brass', 'strings2'))):
        s.tracks = {k: v for k, v in whole.items() if k in who}; out[f'war_{name}'] = s.loop(together(s, level_, wet, 21, 1.9, {**SHAPE, 'strings2': lambda x: hp(x, 200), 'low': d(3), 'sub': d(7)}))
    # All four together stay under the ceiling, whichever of them play.
    k = db(-14.5 - lufs(sum(out.values()))); return {n: limit(x * k, .8, .003, .12) for n, x in out.items()}
def once(s, level_, loud, wet=None, end=3.0, long_=2.8):
    x = together(s, level_, wet or {'strings': -9, 'brass': -8, 'drums': -11, 'cymbals': -12, 'timpani': -10, 'metal': -9, 'sub': -99, 'machine': -20}, 13, long_, SHAPE); x = x * db(loud - loudest(x, 3)); return fade(limit(x, .9, .003, .12), 0, end)
ALL = {'strings': 0, 'brass': 1, 'drums': -2, 'cymbals': -4, 'timpani': -3, 'metal': 0, 'sub': 1, 'machine': -5}
def triumph():
    """The word at the end when we won: up two steps and into the light."""
    s = Sheet(100, 2, 4.5)
    for b, t, d, c, m in ((0, 0, .75, 'Bb', 'F4'), (0, .75, .75, 'C', 'G4'), (0, 1.5, 6, 'D', 'A4')):
        r, n = ch(c); low = r if r > 33 else r + 12; s.play('horns', [n[2], n[3]], b, t, d, .95, -2, 'brass'); tune_ = 'brass'; s.play('bones', [low + 12 if low < 42 else low, n[1], n[2]], b, t, d, .95, -3, tune_); s.play('tubas', low, b, t, d, .9, -4, tune_); s.play('violins', [n[3] + 12, n[4] + 12, m[0] + str(int(m[-1]) + 1)], b, t, d, .9, -4, 'strings'); s.play('cellos', [low + 12, n[1]], b, t, d, .9, -4, 'strings'); s.play('basses', low, b, t, d, .9, -4, 'strings')
        s.hit(drum(BIG[int(t) % 3], secs_=4), b, t, 1); s.hit(drum(DRUM[int(t) % 3]), b, t, -2, .2); timp(s, b, t, low, .95, -2); K[0] += 1
    s.play('horns', 'A4', 0, 1.5, 1.5, .95, 0, 'brass'); s.play('horns', 'D5', 0, 3, 4.5, .95, 0, 'brass'); crash(s, 0, 1.5, -1); s.put('sub', fade(np.sin(2 * np.pi * 73.42 * np.arange(int(2.5 * R)) / R)[:, None] * .1, .01, 1.5), s.when(0, 1.5), 0)
    grid(s, 0, LOW, '......8.77889...', -4, -.3); roll(s, 0, 2, 3, 38, .5, .9, -6); return once(s, ALL, -13)
def gloom():
    """The word at the end when we lost: the ground gives way."""
    s = Sheet(80, 2, 5)
    for t, d, c, top in ((0, 1.5, 'Dm', ('F4', 'A4')), (1.5, 1.5, 'C', ('E4', 'G4')), (3, 5, 'Bb', ('D4', 'F4'))):
        r, n = ch(c); s.play('horns', list(top), 0, t, d, .8, -2, 'brass', to=-3); s.play('bones', [n[0], n[1]], 0, t, d, .8, -3, 'brass', to=-3); s.play('tubas', r, 0, t, d, .8, -3, 'brass', to=-3); s.play('violas', [n[1], n[2]], 0, t, d, .7, -4, 'strings', to=-4); s.play('cellos', [r + 12, n[0]], 0, t, d, .7, -3, 'strings', to=-4); s.play('basses', r if r > 30 else r + 12, 0, t, d, .8, -3, 'strings', to=-3); timp(s, 0, t, r + 12 if r < 36 else r, .7, -3)
    s.hit(drum(BIG[0], secs_=5), 0, 0, 1); s.hit(drum(BIG[1], secs_=6), 0, 3, 0); s.hit(drum('Gong_1__gong_f.', secs_=7), 0, 3, -6, 0, 'cymbals'); sub(s, 0, 2, 'Bb', -2); return once(s, ALL, -14.5)
def heroes():
    """The winners on their stage: the tune in the major, the whole band behind it."""
    s = Sheet(96, 4, 5.5); keys = ['D', 'Bb', 'C', 'D']
    for b, c in enumerate(keys):
        end = b == 3; sub(s, b, 1, c, -3)
        if not end:
            strings(s, b, c, -3, 'AabAacBaAabBcdcb', .78); grid(s, b, BIG, '9.......7.......', 0); grid(s, b, BD, '9.....7...6..7..', 1); grid(s, b, DRUM, '9.....8...7.8.8.', -3, .15, tune=.92); grid(s, b, LOW, ('..45..7..45.7.68', '..45..7..4566789')[b % 2], -5, -.4); grid(s, b, HIGH, '.3..4..3.4..5566', -8, .45); grid(s, b, SNARE, '....8.......8.77', -4, .08); grid(s, b, GHOST, '335.7.35335.7355', -10, .1)
        r, n = ch(c); low = r if r > 33 else 45; d = 4 if not end else 5; s.play('violins', [n[2] + 12, n[3] + 12], b, 0, d, .75, -6, 'strings'); pad(s, b, 1 if not end else 1.3, c, -5, .8); s.play('tubas', low if low < 44 else low - 12, b, 0, d - .2, .85, -5, 'brass'); s.play('bones', [low + 12 if low < 40 else low, n[1]], b, 0, d - .1, .85, -4, 'brass'); [timp(s, b, q, low if low < 50 else low - 12, v, -4) for q, v in ((0, .95), (1.5, .7), (2.5, .8)) if not end or q == 0]
    tune(s, 0, [('A3', 1.5), ('D4', .5), ('F#4', 2), ('F4', 1.5), ('D4', .5), ('A#4', 2), ('G4', 1.5), ('A4', .5), ('C5', 1), ('E5', 1), ('D5', 5)], [('horns', 0, 1), ('horns', -12, -2), ('violas', 0, -3), ('violins', 12, -6)], 0, .96)
    crash(s, 0, 0, -2); crash(s, 3, 0, 0); rise(s, 3, 0, 'susp_hit_softmall_roll4_fff_long', -3, 3); roll(s, 2, 0, 4, 43, .3, 1, -5); s.hit(drum(BIG[0], secs_=5), 3, 0, 2); s.hit(drum('Gong_1__gong_fff', secs_=7), 3, 0, -8, 0, 'cymbals'); return once(s, ALL, -14.5, end=3.5)
def fallen():
    """Their stage, not ours: one horn over low strings, a drum far away."""
    s = Sheet(72, 4, 5)
    for b, c, v in ((0, 'Dm', .5), (1, 'Gm', .55), (2, 'Bb', .5), (3, 'Dm', .4)): pad(s, b, 1, c, -3, v); s.play('violins', [ch(c)[1][3], ch(c)[1][4]], b, 0, 4, v * .8, -10, 'strings'); sub(s, b, 1, c, -6); s.hit(lp(drum(BD[b % 3], vel=.7), 900), b, 0, 0); s.hit(lp(drum(BD[(b + 1) % 3], vel=.45), 700), b, 3.5, -2); timp(s, b, 0, 38 if c != 'Gm' else 43, .4, -8)
    tune(s, 0, [('A3', 1.5), ('D4', .5), ('F4', 2), ('A#4', 1.5), ('A4', .5), ('G4', 2), ('F4', 1.5), ('E4', .5), ('D4', 2), ('A3', 4)], [('horns', 0, 0)], 0, .6); s.hit(drum('Gong_1__gong_mf', secs_=9), 0, 0, -10, 0, 'cymbals'); return once(s, ALL, -17, end=4)
def last_kill():
    """Under the final kill: everything holds its breath. The blow in front of it is a sound of its own."""
    s = Sheet(60, 4, 3); r = 38
    s.play('basses', r, 0, 0, 15, .7, -2, 'strings'); s.play('cellos', ['D3', 'A3'], 0, 0, 15, .5, -7, 'strings', to=4); s.play('tremolo', ['D5', 'D#5'], 0, .6, 14, .45, -11, 'strings', to=6); s.play('tremolo', ['A4'], 0, .6, 14, .4, -13, 'strings', to=5); s.play('bones', ['D2', 'A2'], 0, 0, 7, .6, -6, 'brass', to=-8); s.play('horns', ['D3', 'D#3'], 1, 0, 11, .45, -11, 'brass', to=6)
    for i in range(16): s.hit(lp(drum(BD[i % 3], vel=.75 + .012 * i), 500), 0, i, 1); s.hit(lp(drum(BD[(i + 1) % 3], vel=.5 + .012 * i), 420), 0, i + .32, 0)
    for i in range(16): s.hit(drum(TICK[0], vel=.6, tune=1.35), 0, i + .5, -14, .4, 'metal')
    for i in range(4): engine(s, i, 'Dm', -8, '7.5.6.5.7.5.6.5.', 160 + 60 * i, 220 + 60 * i)
    sub(s, 0, 4, 'Dm', -2); return once(s, ALL, -19, end=2.5)
def round_won():
    s = Sheet(110, 1, 3.5); t0 = (0, .75, 1.5)
    for t, c, d in zip(t0, ('Dm', 'C', 'D'), (.5, .5, 2.2)): r, n = ch(c); s.play('horns_short' if d < 1 else 'horns', [n[2], n[3], n[4]], 0, t, d, .9, -2, 'brass', to=None if d < 1 else -4); s.play('cellos_short' if d < 1 else 'bones', [r + 12 if r < 40 else r, n[1]], 0, t, d, .9, -2, 'brass'); s.play('basses', r, 0, t, d, .9, -4, 'strings'); s.play('violins_short' if d < 1 else 'violins', [n[3] + 12, n[5] + 12], 0, t, d, .8, -6, 'strings', to=None if d < 1 else -5); s.hit(drum(BIG[1] if d > 1 else BD[0], secs_=2.5), 0, t, 0); s.hit(drum(DRUM[int(t * 2) % 3]), 0, t, -3, .2); timp(s, 0, t, r, .85, -4)
    crash(s, 0, 1.5, -6, 'clash__crash_hit_ff_loose', 3); return once(s, ALL, -15, end=1.6)
def round_lost():
    s = Sheet(110, 1, 3.5)
    for t, d, n, r in ((0, .5, ['D3', 'F3', 'A3'], 38), (.75, .5, ['D3', 'F3', 'A3'], 38), (1.5, 2.6, ['D#3', 'G3', 'A#3'], 39)): s.play('horns_short' if d < 1 else 'horns', n, 0, t, d, .8, -2, 'brass', to=None if d < 1 else -6); s.play('cellos_short' if d < 1 else 'bones', [r, r + 7], 0, t, d, .85, -2, 'brass', to=None if d < 1 else -5); s.play('basses', r, 0, t, d, .85, -3, 'strings', to=None if d < 1 else -5); s.hit(drum(BIG[0] if d > 1 else BD[0], secs_=2.5), 0, t, 0); timp(s, 0, t, r, .8, -4)
    return once(s, ALL, -16, end=1.6)
if __name__ == '__main__':
    import sys
    for n in sys.argv[2:]:
        y = globals()[n]()
        for k, x in (y.items() if isinstance(y, dict) else [(n, y)]): sf.write(f'{sys.argv[1]}/{k}.wav', x, R, subtype='FLOAT'); print(k, f'{secs(x):.2f}s', f'LUFS {lufs(x):.1f}', f'peak {20 * np.log10(peak(x)):.1f}')
