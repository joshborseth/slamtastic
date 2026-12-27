"""What the places sound like when nobody shoots: beds that go on for ever, and the things that happen in them now and then."""
from dsp import *
from foley import cut, every, shaped, tone, loop, tile, match_
from guns import widen

def clear(x, over=2.2, keep=0.06, share=0.35):
    """Takes out what is there all the time (rumble, hiss) and keeps what comes and goes."""
    n = 2048; f, t, S = signal.stft(x, R, nperseg=n, axis=0); m = np.abs(S); floor = np.quantile(m, share, axis=-1, keepdims=True) * over
    g = np.clip((m - floor) / (m + 1e-9), keep, 1); from_ = np.ones((3, 5)) / 15; g = np.stack([signal.convolve2d(g[:, c], from_, 'same') for c in range(g.shape[1])], 1)
    y = signal.istft(S * g, R, nperseg=n, freq_axis=0, time_axis=-1)[1]; return y.T[:len(x)]
def bed(goal, dur, *parts, hold=1.5):
    """Several takes of a place at once. `hold` is how much its ups and downs are evened out: waves should come and go, a hall should not."""
    n = int((dur + 2) * R); out = np.zeros((n, 2))
    for x, g in parts: x = wide(x); x = x[:n] if len(x) >= n else tile(x, dur + 2); out += press(x / (np.sqrt((x ** 2).mean()) * 8 + 1e-9), -14, hold, 0.05, 0.6) * db(g)
    out = norm(match_(out, goal)); return loop(norm(press(out / (np.sqrt((out ** 2).mean()) * 8 + 1e-9), -12, hold, 0.08, 0.8), 0.8), dur, 1.8)
W = lambda *a, **k: norm(wide(cut(*a, **k)))
M = lambda *a, **k: norm(mono(cut(*a, **k)))
far_ = lambda x, f=2600: norm(lp(x, f))

def coast():
    out = {}
    out['lap'] = [loop(norm(press(hp(mono(take(['Water Lapping against port'], 20, 12)), 180), -22, 2.5, 0.02, 0.3), 0.8), 9, 1.2)]
    gulls = take(['Solo Cricket, Seagulls'], 0, 62); g = np.hstack([bp(gulls[:, [c]], 850, 9000, 4) for c in (0, 1)]); s = signal.butter(4, [4950, 6100], 'bandstop', fs=R, output='sos'); g = clear(signal.sosfiltfilt(s, g, axis=0), 2.6, 0.02, 0.5)
    out['gull'] = [norm(hp(mono(fade(g[int(a * R):int((a + d) * R)], 0.04, d * 0.25)), 900)) for a, d in ((3.6, 3.2), (6.6, 2.6), (10.8, 1.0), (16.6, 1.4), (21.6, 3.4), (24.9, 2.2), (32.6, 0.9), (35.4, 1.0), (52.4, 3.0), (49.7, 1.0))]
    rope = every(['rope moving through metal'], 0.7, 7, 0.5, 0.2, rise=1.6); hull = every(['Hull - ROCKING'], 0.9, 4, 0.8, 0.4, rise=1.6)
    out['groan'] = [norm(mix((norm(lp(x, 900)), 0), (norm(mono(y)), -9, 0.05))) for x, y in zip(hull, rope)]
    m = clear(hp(take(['Marina,Masts,Wires,Buffeting'], 0, 60), 900), 2.4, 0.02, 0.5); on = onsets(m, 0.25, 0.4, 1.6); on = sorted(on, key=lambda t: -np.abs(m[int(t * R):int((t + 0.1) * R)]).max())[:5]
    out['mast'] = [norm(mono(fade(m[max(0, int((t - 0.01) * R)):][:int(0.9 * R)], 0.002, 0.6))) for t in on]
    out['seawind'] = [bed([-24, -13, -5, -1, 0, -1, -4, -9, -15, -25], 16, (take(['WEATHER WIND Beach'], 40, 19), 0), (hp(take(['Town Winds'], 60, 19), 200), -4))]
    return out
def reef():
    out = {'surf': [bed([-20, -12, -6, -3, -1, 0, -2, -5, -9, -16], 22, (take(['Gentle Sand'], 20, 25), 0), (take(['Strong Cliff'], 30, 25), -5), (take(['Between Rocks'], 20, 25), -7), hold=1.2)]}
    out['breaker_wave'] = [norm(hp(mono(fade(x, 0.7, 1.6)), 55)) for x in (take(['Huge Waves 1m'], 10.8, 5), take(['Huge Waves 1m'], 18.2, 5), take(['Huge Waves 2m'], 9, 4.6), take(['Large Wave Splash'], 0, 5), take(['Medium Wave Splash'], 0, 4.6))]
    out['palms'] = [loop(norm(press(hp(mono(take(['Palm Trees Detail'], 30, 12)[:, :1]), 500), -24, 2.5, 0.05, 0.5), 0.8), 9, 1.4)]
    return out
def storm():
    out = {'rain': [bed([-26, -17, -11, -8, -5, -2, 0, 0, -3, -9], 18, (take(['RAINConc_InsJ'], 2, 22), 0), (take(['rain_heavy_001'], 30, 21), -2), (take(['Splattering Dripping'], 10, 21), -6))]}
    out['roof'] = [bed([-16, -7, -2, 0, -1, -4, -9, -15, -22, -32], 12, (lp(take(['DRIPPY_ON_IRON'], 20, 15), 3000), 0), (lp(take(['RAINVege_InsJ'], 2, 15), 1500), -1))]
    crack = lambda w, a, d, z=0.5: limit(press(norm(wide(cut(w, a, d, 0.004, z))), -18, 2.4, 0.004, 0.25) * 1.2, 0.95)
    out['thunder_near'] = [crack(['Extremely-Close_03'], 1.1, 7), crack(['big_crack_02'], 0.02, 7), crack(['thunder_strike_03'], 0.4, 7), crack(['Very-Close_Rain_08'], 1.85, 6)]
    out['thunder_far'] = [crack(['Thunder_Distant_01'], 0.8, 8), crack(['mountainous_distant'], 0.9, 8), crack(['Very-Close_Rain_03'], 0.9, 8), crack(['summer_morning'], 5.4, 9)]
    out['gust'] = [norm(hp(mono(fade(take(w, a, 5), 1.4, 2.2)), 110)) for w, a in ((['Whoosh,Whistle,Howl'], 11.5), (['Whoosh,Whistle,Howl'], 32), (['wind_harsh'], 6), (['WEATHER WIND Beach'], 4))]
    return out
def iron():
    out = {}; a = ['Industrial hall_metal hit']
    out['clang'] = [norm(mono(cut(a, t, d, 0.002, 0.6))) for t, d in ((1.0, 2.6), (6.4, 2.4), (8.2, 2.2), (15.2, 2.4), (27.6, 2.6))] + [norm(mono(x)) for x in every(['Hammer_Impacts_Various'], 0.9, 4, 0.8, 0.3, length=10)]
    out['chain'] = [norm(hp(mono(cut(['chain rattle close'], t, 2.4, 0.2, 0.5)), 200)) for t in (15.0, 21.0, 30.0)] + [norm(hp(mono(cut(['Heavy_Chain'], t, 1.5, 0.01, 0.5)), 150)) for t in (0.5, 4.0)]
    out['steam'] = [norm(hp(mono(cut(['166000 - Steam'], t, d, 0.01, 0.6)), 250)) for t, d in ((0.9, 1.4), (4.1, 2.2))] + [norm(hp(mono(cut(['Steam Blast,'], 0.3, 3, 0.05, 0.6)), 250)), norm(hp(mono(cut(['Hydraulic Pressure'], 0.0, 3, 0.02, 0.6)), 250))]
    arc = take(['Arc Weld'], 0, 16); el = take(['Welding-Electric'], 0, 13.5)
    out['weld'] = [norm(hp(mono(fade(mix((norm(arc[int(t * R):int((t + d) * R)]), 0), (norm(el[int(u * R):int((u + d) * R)]), -4)), 0.004, 0.1)), 220)) for t, u, d in ((0.1, 1.0, 1.6), (3.2, 4.0, 2.8), (8.0, 7.5, 3.4), (12.2, 0.2, 1.0))]
    out['grind'] = [norm(hp(mono(cut(['Steel Welding'], t, d, 0.15, 0.4)), 300)) for t, d in ((0.0, 3.6), (5.6, 3.2), (11.2, 4.2))]
    return out
def odds():
    """What stands about on more than one map: machines, lamps, fires, ropes, drops, a bell."""
    out = {}
    out['genset'] = [loop(norm(press(hp(mono(take(['ferry engine start and departure'], 17.5, 8)), 45), -20, 2, 0.02, 0.2), 0.8), 6, 0.8)]
    # What shows up as sparks and steam in the picture: a bad cable, a pipe that leaks, a fan in a wall.
    arc = take(['Arc Weld'], 0, 16); buzz = lp(hp(mono(arc), 220), 9000); out['sizzle'] = [loop(norm(limit(buzz / np.sqrt((buzz ** 2).mean()), 3.2, 0.0005, 0.03), 0.8), 9, 0.6)]
    puff = lp(np.abs(noise(7, 3)), 3); out['hiss'] = [loop(norm(match_(noise(7, 6) * (1 + 0.5 * (puff / puff.mean() - 1)), [-34, -26, -16, -9, -5, -2, 0, -1, -4, -10]), 0.8), 5, 0.8)]
    out['fan'] = [loop(norm(hp(mono(take(['roomtone_overhead_fan_002'], 20, 9)), 45), 0.8), 7, 0.8)]
    # Mains hum of a lamp, made: the hundred hertz and what a loose plate makes of it.
    t = np.arange(int(3 * R)) / R; out['lamp'] = [loop(norm(sum(g * np.sin(2 * np.pi * f * t + p) for f, g, p in ((100, 1, 0), (200, 0.7, 1), (300, 0.5, 2), (400, 0.25, 0.5), (600, 0.22, 1.5), (1200, 0.08, 0.2)))[:, None] + bp(noise(3, 2), 1800, 5200) * 0.12, 0.7), 2.0, 0.5)]
    out['furnace'] = [loop(norm(press(match_(mix((norm(mono(take(['Bellows - Fire'], 14.6, 14))), 0), (norm(mono(lp(take(['Fire - Textures'], 2, 14), 220))), -6), (norm(mono(take(['Gas Burner'], 6, 14))), -5)), [-8, -1, 0, -1, -3, -6, -9, -13, -18, -26]), -20, 2.5, 0.03, 0.4), 0.8), 11, 1.4)]
    out['spit'] = [norm(hp(mono(fade(x, 0.001, 0.2)), 500)) for x in every(['Bellows - Fire'], 0.5, 5, 0.6, 0.2, rise=1.7)]
    rope = every(['rope moving through metal'], 0.7, 7, 0.5, 0.2, rise=1.6); creak = [norm(mono(cut(['boats, rope creaking'], a, d, 0.05, 0.5))) for a, d in ((17.3, 1.5), (34.6, 1.6), (38.2, 1.5))]
    out['creak'] = [norm(clear(hp(x, 160), 1.6, 0.1)) for x in creak] + [norm(bp(rate(x, 0.8), 140, 4200)) for x in rope[:4]]
    drops = every(['Rain On Concrete Water Dripping'], 0.22, 10, 0.18, 0.3, rise=1.8, length=60); tarp = every(['DRIPPY_ON_TARP'], 0.25, 6, 0.2, 0.3, length=40)
    out['drip'] = [norm(hp(mono(x), 400)) for x in drops[:7]] + [norm(hp(mono(x), 300)) for x in tarp[:4]]
    # A ship's bell: a real strike, tuned down, and the long hum of the bronze under it.
    hit = mono(cut(['Metallic Bell_ 22'], 0.055, 0.24, 0.0004, 0.3)); f = 742
    def bell(k, soft): return norm(mix((norm(rate(hit, 0.72 * k)), -4), (tone(f * k, 5.5, 5.2, 0.001, ((1, 1), (2.0, 0.28), (2.42, 0.42), (3.01, 0.22), (4.17, 0.16), (5.46, 0.1))), -1 - soft), (tone(f * k * 1.003, 5.5, 4.4, 0.002, ((0.5, 0.35), (1, 0.6))), -4)))
    out['bell'] = [bell(1, 0), mix((bell(1, 0), 0), (bell(1, 1), -2, 0.42))]
    return out
def cloth():
    """Banners and covers in the wind: every map has some."""
    return {'flap': [norm(hp(mono(cut(['COSTAL_SPAIN_11'], a, d, 0.03, 0.4)), 150)) for a, d in ((20.1, 0.9), (24.2, 0.9), (41.5, 0.7), (47.4, 0.8), (49.6, 0.7))]}
def docks():
    out = {'harbour': [bed([-14, -7, -3, -1, 0, -2, -5, -9, -15, -24], 24, (take(['Distant Port Atmos'], 14, 27), 0), (take(['Bulk offload'], 20, 27), -1), (take(['Kamchatka, Distant Cargo'], 30, 27), -4))]}
    out['horn'] = [far_(mono(cut(['Ship launching'], a, d, 0.05, 0.35)), 1400) for a, d in ((8.6, 3.6), (15.0, 6.2))] + [far_(mono(cut(['narrowboat_t23'], 5.4, 3.2, 0.05, 0.3)), 1800)]
    out['winch'] = [norm(hp(mono(cut(['overhead crane_ lifting'], t, 5, 0.4, 0.4)), 120)) for t in (9, 16)] + [norm(hp(mono(cut(['cargo elevator'], 3, 6, 0.4, 0.4)), 120))]
    return out
def forge():
    out = {'works': [bed([-12, -5, -1, 0, -1, -2, -5, -9, -14, -22], 22, (take(['Conveyor belt'], 60, 25), 0), (take(['boiler near_PAN'], 10, 25), -2), (take(['Clanky Bright'], 0, 25), -7), (take(['Warehouse Construction'], 40, 25), -9))]}
    out['press'] = [norm(mix((norm(mono(x)), 0), (thump(0.5, 90, 34, 0.08, 0.5), -2))) for x in every(['Hammer_Impacts_Various'], 1.0, 3, 1.2, 0.4, length=12)]
    return out
def field():
    out = {'meadow': [bed([-22, -14, -8, -5, -3, -1, 0, -3, -9, -18], 18, (take(['Breeze,Treeline'], 30, 21), 0), (take(['Aspen - Gusts'], 6, 21), -5), (take(['Oak - Calm'], 40, 21), -4))]}
    b = clear(hp(take(['BIRDSong_Bird, Nature, Isolated'], 0, 55), 1500), 2.4, 0.02, 0.5); on = onsets(b, 0.2, 1.2, 1.6)[:8]
    out['bird'] = [norm(mono(fade(b[max(0, int((t - 0.03) * R)):][:int(1.8 * R)], 0.02, 0.6))) for t in on]
    return out
def alps():
    """A pass in deep snow: cold wind that never quite stops, wires that sing in it, and snow that lets go of a roof."""
    out = {'alpwind': [bed([-22, -12, -5, -1, 0, -2, -5, -10, -16, -26], 18, (take(['wind_harsh_mountain'], 2, 21), 0), (hp(take(['Whoosh,Whistle,Howl'], 60, 21), 250), -5))]}
    out['draught'] = [bed([-16, -7, -2, 0, -1, -4, -9, -15, -22, -32], 12, (take(['Wind, Interior, Rooftop'], 30, 15), 0), (lp(take(['wind_harsh_mountain'], 10, 15), 900), -4))]
    out['howl'] = [norm(hp(mono(fade(take(w, a, d), 1.2, 1.8)), 140)) for w, a, d in ((['Whoosh,Whistle,Howl'], 11.5, 4.6), (['Whoosh,Whistle,Howl'], 32, 4.6), (['wind_harsh_mountain'], 6, 4.4))]
    m = clear(hp(take(['Alley,Whoosh,Fluctuating'], 0, 60), 700), 2.2, 0.03, 0.5); on = onsets(m, 0.25, 0.4, 1.6); on = sorted(on, key=lambda t: -np.abs(m[int(t * R):int((t + 0.1) * R)]).max())[:5]
    out['wire'] = [norm(mono(fade(m[max(0, int((t - 0.01) * R)):][:int(0.9 * R)], 0.002, 0.5))) for t in on]
    ice = norm(mono(take(['Ice_Impact_Debris_Heavy'], 0, 1.4)))
    out['slip'] = [norm(mix((norm(bp(noise(1.5, i), 260, 3600)) * env(int(1.5 * R), 0.35, 0.25, 1.1), -5), (thump(0.4, 80, 40, 0.06, 0.35), -3, 0.72 + 0.06 * i), (norm(lp(noise(0.5, 9 + i), 900)) * env(int(0.5 * R), 0.004, 0.05, 0.5), -4, 0.72 + 0.06 * i), (rate(ice, 0.9 + 0.08 * i), -14, 0.76))) for i in range(3)]
    return out
def city():
    """A street at night under a railway: the town hums behind the houses, and now and then a train goes over everybody's head."""
    town = take(['City Rumble'], 0, 26); out = {'street': [bed([-9, -3, 0, -1, -3, -6, -10, -16, -24, -34], 20, (lp(town, 1500), 0), (lp(take(['Alley,Whoosh,Fluctuating'], 10, 24), 900), -6))]}
    def train(i):
        n = 7.5; t = np.arange(int(n * R)) / R; swell = (np.exp(-((t - 3.6) / 1.7) ** 2))[:, None]; car = take(['JTP BULLET Onboard Stop Doors Depart'], 230 + 30 * i, n + 0.2); roll = norm(mono(match_(car, [-5, 0, 0, -1, -3, -6, -9, -13, -19, -28])))[:len(t)]; hits = np.zeros((len(t), 1)); r = np.random.default_rng(i)
        # Four wheels to a joint: two and two.
        for k in range(9):
            for d in (0, 0.13): hits = mix((hits, 0), (thump(0.16, 150, 62, 0.02, 0.14), r.uniform(-2, 0), 0.5 + k * 0.74 + d), (norm(bp(noise(0.05, k), 900, 4200)) * env(int(0.05 * R), 0.0005, 0.004, 0.05), -13, 0.5 + k * 0.74 + d), n=len(t))
        return norm(press(norm((roll * 0.8 + hits * 0.55) * swell), -16, 2, 0.01, 0.2))
    out['train'] = [train(0), train(1)]
    return out
LOOPS = {'sizzle', 'hiss', 'fan', 'lap', 'seawind', 'surf', 'palms', 'rain', 'roof', 'genset', 'lamp', 'harbour', 'works', 'furnace', 'meadow', 'alpwind', 'draught', 'street'}
# These lie under a place from one end of a match to the other.
BEDS = {'alpwind', 'draught', 'street', 'surf', 'seawind', 'harbour', 'works', 'meadow', 'rain', 'roof'}
