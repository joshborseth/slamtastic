"""Builds every gun out of real recordings: crack, body, action and push, and how each sounds to others near and far."""
from dsp import *

OCT = np.array(BANDS)
def shots(words, cut, want=99, skip=0, thr=0.25, gap=0.1, start=0.0, dur=None, lead=0.0004, rise=2.2):
    """Every shot of a take, cut from its own first instant. Where the next one comes too soon, the end of the last shot is grown on instead."""
    x = take(words, start, dur); on = onsets(hp(x, 1500, 4) if rise < 2 else x, thr, gap, rise); n, tail = int(cut * R), None; out = []
    ends = [b - a for a, b in zip(on, on[1:])] + [len(x) / R - on[-1]]; last = max(range(len(on)), key=lambda i: ends[i])
    tail = pad(x[max(0, int((on[last] - lead) * R)):][:int(min(cut, ends[last] - 0.004) * R)], n)
    for t, room in list(zip(on, ends))[skip:skip + want]:
        s = pad(x[max(0, int((t - lead) * R)):][:int(min(cut, room - 0.004) * R)], n); k = int((room - 0.004) * R)
        if k < n:
            if k < 0.05 * R: continue
            w = min(int(0.03 * R), k // 3); a, b = s[k - w * 2:k], tail[k - w * 2:k]; g = np.sqrt((a ** 2).mean() / ((b ** 2).mean() + 1e-12)); f = (0.5 - 0.5 * np.cos(np.linspace(0, np.pi, w)))[:, None]
            s[k - w:k] = s[k - w:k] * (1 - f) + tail[k - w:k] * min(g, 2) * f; s[k:] = tail[k:] * min(g, 2)
        out.append(fade(s, 0, cut * 0.35))
    return [norm(s) for s in out]
def match(x, goal, how=0.75, most=9, span=(0, 0.16)):
    """Bends a shot towards the balance of a finished one."""
    b = bands(x, *span); d = np.array(goal, float) - b; d -= np.average(d, weights=[1, 2, 3, 3, 3, 3, 3, 2, 2, 1]); return fft_eq(x, OCT, np.clip(d * how, -most, most))
def snapped(x, k):
    """Lets the first few thousandths stand out of the body, then sets the ceiling."""
    t = np.arange(len(x)) / R; return limit(norm(norm(x) * (1 + k * np.exp(-t / 0.0045))[:, None]) * 1.18, 0.96, 0.0006, 0.02)
def low(f0, f1, drop, decay, seed=0): return thump(decay * 1.1, f0, f1, drop, decay)

# What a finished shot looks like in octaves from 31 Hz to 16 kHz. The guns differ on purpose, so an ear can name them.
GUNS = {
    # Sharp and dry with a hard middle.
    'ripsaw': dict(crack=[(['HK416', 'on_gun'], {})], body=[(['HK416', '1m_left'], {}), (['G36C', '1m_left'], {})], air=[(['M4 Shots'], dict(start=0.9, want=1)), (['M4 Shots'], dict(start=9.8, want=2))],
        push=(165, 56, 0.018, 0.17, 0), goal=[-16, -4, 0, -2.5, -4, -4.5, -4.5, -5, -8, -15], decay=0.15, long=0.32, far=[(['G36C', '50m'], dict(gap=0.2)), (['FAMAS', '55m'], dict(gap=0.15)), (['L110A2', '50m'], dict(gap=1))], n=8, bite=2.6, airy=-8),
    # Light, quick and nasal.
    'hornet': dict(crack=[(['MP7_4.6mm', 'on_gun'], {})], body=[(['MP7_4.6mm', '1m_left'], {}), (['Mini_Uzi', '1m_left'], {})], air=[(['SMG MP7A1'], dict(start=11.9, want=2, gap=0.08))],
        push=(200, 80, 0.014, 0.1, -3), goal=[-24, -11, -4, -1, -1.5, 0, -2, -4, -6, -14], decay=0.105, long=0.25, far=[(['MP5_9mm', '75m'], dict(gap=0.15)), (['Mini_Uzi', '30m'], dict(gap=0.3)), (['TMP', '30m'], dict(gap=0.35))], n=8, bite=2.2, airy=-9),
    # A thunderclap.
    'verdict': dict(crack=[(['M98B', 'on_gun'], dict(gap=1)), (['TRG_22_TRG_1m'], dict(gap=1))], body=[(['M98B', '2m_right'], dict(gap=1)), (['Lynx 50', 'Take 2'], dict(gap=2))], air=[(['gun_rifle_sniper'], {}), (['SVD', 'DESIGNED'], {})],
        push=(120, 34, 0.045, 0.42, 1), goal=[-6, 0, 0, -2, -4, -5, -6, -6, -8, -14], decay=0.5, long=0.8, far=[(['Remington_700', '50m'], dict(gap=1)), (['MN0115'], dict(gap=1)), (['Lynx 50', '65m'], dict(gap=2))], n=5, bite=3.4, airy=-3),
    # Deep and heavy, one round at a time.
    'anvil': dict(crack=[(['FN_FAL', '1.5m'], {}), (['Remington_700', '1m_right'], dict(gap=1))], body=[(['HK_G3', '1m_left'], {}), (['FN_FAL', '1.5m'], {})], air=[(['SVD', 'DESIGNED'], {}), (['SVD', '30m'], dict(gap=1))],
        push=(140, 46, 0.028, 0.25, 1.5), goal=[-10, -1, 0, -2, -4.5, -7, -7, -7, -10, -17], decay=0.24, long=0.44, far=[(['HK_G3', '55m'], dict(gap=0.2)), (['FN_FAL', '25m'], dict(gap=0.25)), (['Remington_700', '50m'], dict(gap=1, skip=5))], n=6, bite=3.0, airy=-5),
    # A short clean snap.
    'sidekick': dict(crack=[(['VP70', 'on_gun'], {}), (['SIG_P229', '1m'], {})], body=[(['Glock_18_1m'], {}), (['SIG_P229', '1m'], {})], air=[(['Hand Gun 6'], {}), (['STDSGN', 'Luger'], dict(gap=2))],
        push=(190, 70, 0.016, 0.12, -2), goal=[-20, -6, 0, -1.5, -4, -5, -3.5, -4, -6, -13], decay=0.13, long=0.3, far=[(['SIG_P229', '50m'], dict(gap=0.25)), (['Glock_18_75m'], dict(gap=0.15)), (['Five-seveN', '35m'], dict(gap=0.2))], n=6, bite=2.4, airy=-9),
    # A wall of low middle.
    'breaker': dict(crack=[(['SPAS-12_12g', '1m_right'], {}), (['Saiga', '1m Side'], dict(gap=2))], body=[(['Saiga', '1m Side'], dict(gap=2)), (['SPAS-12_12g', '1m_right'], {})], air=[(['Fire_Slug'], {}), (['Saiga', 'DESIGNED'], dict(gap=2))],
        push=(125, 42, 0.035, 0.34, 1), goal=[-8, 0, 0, 0, -1.5, -4, -6.5, -8, -11, -18], decay=0.38, long=0.62, far=[(['SPAS-12_12g', '50m'], dict(gap=0.35)), (['SPAS-12', '20m In Front'], dict(gap=1))], n=5, bite=3.2, airy=-3),
    # Slow, heavy and mechanical.
    'mauler': dict(crack=[(['L86', 'on_gun'], {}), (['L110A2', '1m_right'], dict(gap=1))], body=[(['L7A2', '1m_in_front'], dict(gap=1)), (['M1918', '0.1m'], {}), (['L110A2', '1m_right'], dict(gap=1))], air=[(['STDSGN', 'M1919'], dict(want=1)), (['BR AK47'], dict(start=0.9, want=1))],
        push=(145, 50, 0.022, 0.19, 1), goal=[-12, -1, 0, -1, -4, -6, -5, -7, -9, -16], decay=0.17, long=0.34, far=[(['L7A2', '50m'], dict(gap=1)), (['L110A2', '50m'], dict(gap=1)), (['XM8 Auto Distant'], dict(start=0.9, want=6, gap=0.06))], n=8, bite=3.0, airy=-7),
    # Light and tight: a slap with a bright edge and little underneath.
    'kestrel': dict(crack=[(['L85', 'on_gun'], {}), (['Tavor', '1m_left'], dict(gap=0.06, rise=1.6))], body=[(['Tavor', '1m_left'], dict(gap=0.06, rise=1.6)), (['L85', '1m_left'], dict(gap=0.06, rise=1.6))], air=[(['Assault Rifle - M4 - 03'], dict(want=2)), (['M4 Shots'], dict(start=9.8, want=2))],
        push=(210, 88, 0.013, 0.11, -3), goal=[-22, -11, -5, -4, -2.5, -1, 0, -2.5, -6, -13], decay=0.12, long=0.28, far=[(['Tavor', '20m'], dict(gap=0.15)), (['L110A2', '50m'], dict(gap=1))], n=8, bite=2.3, airy=-9),
    # Round and hollow: a bark from low in the throat, longer than the other light one.
    'stiletto': dict(crack=[(['P90', '1m_left'], {}), (['Uzi_9mm_1m_right'], {})], body=[(['Uzi_9mm_1m_right'], {}), (['PPSh41', 'Firing'], dict(gap=0.05, want=6))], air=[(['MP5_Burst'], dict(want=2, gap=0.06)), (['SMG MP7A1'], dict(start=11.9, want=2, gap=0.08))],
        push=(150, 62, 0.02, 0.15, 0), goal=[-19, -6, 0, 0, -1, -4.5, -6.5, -8, -11, -18], decay=0.13, long=0.29, far=[(['P90', '75m'], dict(gap=0.12)), (['Uzi_9mm_75m'], dict(gap=0.15))], n=8, bite=2.6, airy=-8),
}
def pool(list_, cut, seed):
    """All shots of all takes, in an order that alternates between takes."""
    sets = [shots(w, cut, **o) for w, o in list_]; r = np.random.default_rng(seed); [r.shuffle(s) for s in sets]; out = []
    for i in range(max(map(len, sets))): out += [s[i % len(s)] for s in sets if s]
    return out
def own(name, g):
    """In our own hands: wide, close and hard."""
    r = np.random.default_rng(len(name) * 7 + ord(name[0])); L = g['long']; crack, body, air = pool(g['crack'], 0.09, 1), pool(g['body'], L, 2), pool(g['air'], L, 3); out = []
    for i in range(g['n']):
        k = 1 + r.uniform(-0.018, 0.018); n = int(L * R); c, b, a = mono(crack[i % len(crack)]), mono(body[i % len(body)]), wide(air[i % len(air)])
        snap = norm(hp(c, 1800)) * env(len(c), 0, 0.004, 0.05)
        chest = norm(drive(hp(b, 70, 2), g['bite'])) * env(len(b), 0, 0.02, g['decay'] * 2.2)
        room = norm(spread(drive(hp(a, 160), 1.6), 1.7)) * env(len(a), 0.002, 0.03, g['decay'] * 2.6)
        # The two sides hear the body a hair apart, which makes it big without moving it.
        sides = np.hstack([np.roll(chest, 0, 0), np.roll(hp(chest, 900), int(0.0004 * R), 0) * 0.35 + chest * 0.75])
        f0, f1, drop, dec, lv = g['push']; x = mix((sides, 0), (snap, -5 + r.uniform(-1, 1)), (room, g['airy'] + r.uniform(-1, 1), 0.001), (low(f0 * k, f1 * k, drop, dec), lv + r.uniform(-0.7, 0.7), 0.0006), n=n)
        x = match(rate(x, k), g['goal']); x = press(norm(x), -12, 2.6, 0.0025, 0.05); x = snapped(drive(norm(x), g['bite'] * 0.6), g.get('snap', 0.9))
        out.append(fade(hp(x, 30), 0, L * 0.45))
    return out
def near(name, g):
    """Someone else, close by: less push, more edge, so it says where and what."""
    r = np.random.default_rng(3); L = g['long'] * 1.15; crack, body = pool(g['crack'], 0.09, 5), pool(g['body'], L, 6); goal = np.array(g['goal']) + [-14, -8, -4, -1, 0, 1, 1.5, 1, -1, -4]; out = []
    for i in range(max(4, g['n'] - 3)):
        k = 1 + r.uniform(-0.02, 0.02); c, b = mono(crack[(i + 1) % len(crack)]), mono(body[(i + 2) % len(body)])
        x = mix((norm(drive(hp(b, 90), 1.8)) * env(len(b), 0, 0.02, g['decay'] * 2.6), 0), (norm(hp(c, 1500)) * env(len(c), 0, 0.004, 0.05), -5), (low(g['push'][0], g['push'][1] * 1.2, g['push'][2], g['push'][3] * 0.7), g['push'][4] - 7))
        x = match(rate(x, k), goal); out.append(fade(snapped(drive(press(norm(x), -12, 2.2, 0.003, 0.05), 1.2), 0.8), 0, L * 0.5))
    return out
def far(name, g):
    """From across the map: the real thing, recorded from there."""
    L = min(1.1, g['long'] * 2 + 0.25); xs = pool([(w, dict(dict(rise=1.45, thr=0.2), **o)) for w, o in g['far']], L, 9)[:5]; goal = np.array(g['goal']) + [-10, -3, 1, 2, 1, -1, -4, -9, -16, -26]; out = []
    for x in xs:
        x = mono(x); x = match(hp(x, 60), goal, 0.6, 10, (0, 0.3)); out.append(fade(limit(press(norm(x), -14, 2.5, 0.004, 0.1) * 1.3, 0.96, 0.001, 0.05) * env(len(x), 0.0008, 0.05, L * 1.5), 0, L * 0.5))
    return out
# Through a suppressor: whose breath it has, how long that lasts, and its octaves. What is left of a gun is its push, dull, and its own works.
HUSH = {
    'ripsaw': (['gun_pistol_shot_silenced_04'], 0.1, [-16, -5, 0, -1, -4, -7, -9, -12, -17, -26]), 'hornet': (['gun_pistol_shot_silenced_04'], 0.075, [-24, -12, -4, 0, -2, -4, -7, -10, -14, -23]),
    'verdict': (['gun_silenced_sniper1_shot_01'], 0.2, [-8, 0, -1, -3, -6, -9, -11, -13, -17, -25]), 'anvil': (['gun_silenced_sniper1_shot_01'], 0.13, [-11, -1, 0, -2, -5, -9, -11, -13, -18, -27]),
    'breaker': (['gun_silenced_sniper1_shot_01'], 0.17, [-9, 0, 0, -1, -3, -7, -10, -13, -18, -27]), 'mauler': (['TRG_silencer_1m_right'], 0.11, [-12, -2, 0, -1, -4, -8, -9, -12, -17, -26]),
    'kestrel': (['gun_pistol_shot_silenced_04'], 0.085, [-22, -10, -4, -2, -1, -3, -6, -9, -14, -24]), 'stiletto': (['gun_pistol_shot_silenced_04'], 0.09, [-18, -6, 0, 0, -3, -7, -10, -14, -19, -28]),
    'sidekick': (['gun_pistol_shot_silenced_04'], 0.07, [-26, -14, -6, -1, 0, -2, -5, -8, -12, -21]),
}
def hushed():
    """The same guns with a suppressor. One set for our own hands and for others: without a bang there is little to tell apart."""
    out = {}; hiss = shots(['TRG_silencer_1m_right'], 0.2, gap=1)
    for name, (breath, decay, goal) in HUSH.items():
        g = GUNS[name]; r = np.random.default_rng(len(name)); crack, body, L = pool(g['crack'], 0.09, 4), pool(g['body'], decay * 2.4, 5), decay * 2.4; puff = starts(take(breath, 0, 0.5)); out[f'{name}_hush'] = []
        for i in range(5):
            k = 1 + r.uniform(-0.03, 0.03); c, b, h = mono(crack[i % len(crack)]), mono(body[(i + 1) % len(body)]), mono(hiss[i % len(hiss)]); f0, f1, drop, dec, lv = g['push']
            x = mix((norm(lp(b, 1400, 4)) * env(len(b), 0.0015, 0.012, decay), 0), (norm(wide(puff)) * env(len(puff), 0, 0.02, decay * 1.5), -5 + r.uniform(-1, 1), 0.001), (norm(hp(h, 900)) * env(len(h), 0.001, 0.008, decay * 1.1), -13 + r.uniform(-1.5, 1.5), 0.002),
                # The bolt runs back and home again, which the bang usually covers.
                (norm(bp(c, 1600, 7000)) * env(len(c), 0.0005, 0.002, 0.03), -15), (norm(bp(b[::-1], 1500, 6000)[:int(0.05 * R)]) * env(int(0.05 * R), 0.02, 0.004, 0.05), -20, 0.03), (low(f0 * k, f1 * k, drop, dec * 0.6), lv - 5, 0.0008), n=int(L * R))
            x = match(rate(x, k), goal, 0.85, 12); out[f'{name}_hush'].append(fade(hp(limit(norm(press(norm(x), -14, 2.2, 0.004, 0.05)) * 1.1, 0.95, 0.001, 0.03), 35), 0.0006, L * 0.5))
    return out
def tails():
    """What the place gives back, by how big the gun is. The bang itself is cut away so it can lie under any shot."""
    src = {
        ('small', 'room'): [(['Small Living Room'], 0.01, 0.6), (['Small Living Room'], 3.41, 0.6)], ('mid', 'room'): [(['Small_Room', '416'], 3.82, 0.8), (['Small Living Room'], 6.81, 0.7)], ('big', 'room'): [(['Small_Room', '416'], 3.82, 0.9), (['Office Corridor'], 0.04, 1.0)],
        ('small', 'hall'): [(['MP5 9mm', 'Large Hall'], 0.46, 1.5), (['MP5 9mm', 'Large Hall'], 4.95, 1.5)], ('mid', 'hall'): [(['AK5', 'Large Hall'], 1.0, 2.0), (['AK5', 'Large Hall'], 5.255, 1.7)], ('big', 'hall'): [(['long_corridor'], 0.45, 2.2), (['long_corridor'], 7.71, 2.2)],
        ('small', 'yard'): [(['forest_road'], 0.37, 1.4), (['forest_road'], 6.58, 1.4)], ('mid', 'yard'): [(['M4 Shots'], 10.79, 1.9), (['M4 Shots'], 6.49, 1.9)], ('big', 'yard'): [(['Fire_Slug'], 0.06, 2.4), (['Remington_870'], 22.25, 2.2)],
        ('small', 'open'): [(['STDSGN', 'Luger'], 5.06, 2.0), (['STDSGN', 'Luger'], 15.15, 2.0)], ('mid', 'open'): [(['valley_field'], 7.4, 2.8), (['BR AK47'], 16.35, 1.7)], ('big', 'open'): [(['MNSD0315'], 0.4, 3.0), (['gun_rifle_sniper'], 0, 2.4)],
    }
    tilt = {'room': [-20, -10, -2, 0, 0, 0, -1, -3, -7, -14], 'hall': [-18, -7, -1, 0, 0, -1, -3, -6, -11, -20], 'yard': [-18, -6, 0, 0, -1, -2, -4, -7, -12, -22], 'open': [-16, -4, 0, -1, -2, -4, -7, -12, -18, -28]}
    out = {}
    for (size, place), list_ in src.items():
        for w, at, dur in list_:
            x = take(w, at, dur + 0.1); x = wide(x); x = starts(x) if at == 0 else x; cut = 0.05 if place == 'room' else 0.07; x = x[int(cut * R):][:int(dur * R)]
            x = match(hp(x, 45), tilt[place], 0.7, 12, (0, 0.5)); x = press(norm(x), -24, 2.2, 0.01, 0.2); x = spread(x, 1.4) if np.abs(x[:, 0] - x[:, 1]).max() > 1e-4 else widen(x)
            out.setdefault(f'tail_{size}_{place}', []).append(fade(norm(x, 0.9), 0.03, dur * 0.55))
    return out
def widen(x):
    """Gives a sound from one microphone two sides: the middle stays as it was, the sides are a smear of it."""
    n = int(0.06 * R); h = np.random.default_rng(1).standard_normal(n) * np.exp(-np.arange(n) / (0.016 * R)); h /= np.sqrt((h ** 2).sum()); m = x[:, 0]; s = signal.fftconvolve(m, h)[:len(m)] * 0.75; return np.stack([m + s, m - s], 1)
def build():
    out = {}
    for name, g in GUNS.items(): out[name], out[f'{name}_near'], out[f'{name}_far'] = own(name, g), near(name, g), far(name, g)
    out.update(tails()); return out
