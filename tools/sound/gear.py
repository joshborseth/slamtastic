"""What is thrown, stuck and injected, and what tells us that we hit. Each has a sound of its own in every moment of its life, so one knows by ear which it is: a frag is a lump of steel, stun and smoke are light cans, the semtex is wet and then beeps."""
from dsp import *
from guns import match, snapped, widen
from foley import cut, click, every, tone, loop, shaped, match_
def can(at, dur, k):
    """A light can that falls and bounces on: a real one, a little larger, with something in it."""
    x = rate(starts(cut(['Aluminum Can Drop'], at, dur, 0.0003, 0.4)), k); return limit(norm(mix((norm(hp(mono(x), 200)), 0), (thump(0.06, 380, 220, 0.012, 0.06), -9))), 0.95)
def beep(f, d): return shaped(tone(f, d, 3, 0.0015, ((1, 1), (2, 0.35), (3, 0.2))), 0, d * 0.8, d * 0.3)
def spray(at, dur):
    """Gas through a small hole, from a real spray can."""
    return norm(match_(take(['props deodorant spray'], at, dur), [-60, -50, -42, -32, -19, -10, -4, 0, -3, -13]))
def pop(crack, body, i):
    n = int(0.42 * R); x = mix((norm(hp(wide(rate(crack, 1.25 + 0.1 * i)), 180)), 0), (norm(hp(wide(rate(body, 1.5)), 250)), -4), (click(4200, 0.02, i), 0), (thump(0.12, 210, 90, 0.02, 0.12), -5), n=n) * env(n, 0, 0.02, 0.5)
    return snapped(press(norm(match(x, [-24, -14, -6, -3, -1, 0, 0, -1, -4, -10], 0.85, 14)), -14, 3, 0.002, 0.06), 1.1)
def gear():
    out = {}; out['can'] = [can(*c) for c in ((0.1, 0.75, 0.86), (2.236, 0.75, 0.9), (4.046, 0.75, 0.84), (5.916, 0.8, 0.88))]
    wet = [cut(['Splatter_Splat'], 0.03, 0.16), cut(['Bloody_Squish'], 0.17, 0.18)]
    # It lands like a fist of clay and stays there.
    out['stick'] = [limit(norm(mix((norm(hp(mono(w), 250)), 0), (thump(0.1, 190, 85, 0.018, 0.1), -2), (norm(hp(mono(cut(['IMPACT_LOW_THUD'], 0, 0.15)), 120)), -4), (click(2300, 0.012, i), -8), (norm(hp(mono(rate(cut(['Fabric,Glove'], 0, 0.2, 0.004), 1.3)), 900)), -9, 0.015))), 0.95) for i, w in enumerate(wet)]
    out['arm'] = [limit(norm(mix((beep(2093, 0.042), 0), (click(3600, 0.006), -8))), 0.95)]
    # A stun: all edge and no weight, and gone at once. From afar only the slap of it.
    crack, body = cut(['Boomy Crack'], 0.055, 0.6, 0.0004), cut(['EXPLReal_Medium'], 0.012, 0.7, 0.0004)
    out['stunpop'] = [pop(crack, body, i) for i in (0, 1)]
    out['stunfar'] = [limit(norm(hp(lp(wide(rate(crack, 1.1)), 2600), 120) * env(len(rate(crack, 1.1)), 0.001, 0.03, 0.7)), 0.95)]
    # What is left in the ears: two tones that beat against each other, for as long as the game wants them.
    n = int(4 * R); t = np.arange(n) / R; ring = lambda f: np.sin(2 * np.pi * np.round(f * 4) / 4 * t); out['ringing'] = [norm(np.stack([ring(2950) + 0.5 * ring(4417) + 0.22 * ring(2956), ring(2952.5) + 0.5 * ring(4413) + 0.22 * ring(2947)], 1))]
    # Smoke: a cork, then gas for as long as the can lasts.
    cork = lambda i: mix((thump(0.22, 170, 62, 0.03, 0.2), 0), (norm(lp(wide(rate(body, 1.1 + 0.1 * i)), 900) * env(len(rate(body, 1.1 + 0.1 * i)), 0, 0.02, 0.3)), -4), (click(1500, 0.02, i), -6), (spray(17.45 + 1.2 * i, 1.1) * env(int(1.1 * R), 0.02, 0.15, 1.1), -9, 0.02))
    out['smokepop'] = [limit(norm(cork(i)), 0.95) for i in (0, 1)]; out['gas'] = [norm(mono(loop(spray(17.42, 2.56), 2.2)))]
    # The needle: a cap, a spring, a breath of gas, and a man who feels it.
    cap = norm(hp(mono(cut(['vintage_radio_button'], 0.065, 0.12, 0.0003)), 500)); spring = norm(hp(mono(cut(['lever_switch_small'], 0.075, 0.2, 0.0003)), 400)); air = spray(17.5, 0.28) * env(int(0.28 * R), 0.004, 0.08, 0.3); breath = norm(hp(mono(take(['voice_male_breathing_mask_loop'], 0.2, 0.7)), 300)) * env(int(0.7 * R), 0.15, 0.1, 0.9)
    out['stim'] = [limit(norm(mix((cap, -4), (spring, 0, 0.09), (mono(air), -5, 0.1 + 0.01 * i), (thump(0.05, 260, 150, 0.01, 0.05), -6, 0.09), (breath, -9, 0.3))), 0.95) for i in (0, 1)]
    return out
def marks():
    """Heard a thousand times an evening, right on top of a gun: so short, dry and round, with nothing sharp above 6 kHz, and never quite the same twice. A hit taps, a head rings, a kill closes with something heavy.
    None of them lasts a quarter of a second, for whoever comes next is already walking."""
    out = {}; tk, tk2 = cut(['UI_Mechanical_Move_40'], 0.006, 0.06, 0.0003), cut(['vintage_radio_button'], 0.065, 0.07, 0.0003); low = cut(['PUNCH_PERCUSSIVE'], 0, 0.22, 0.0003)
    # Steel on steel, a real blow for every take, and a little of a fist under it.
    blow = every(['Hitting Chisel'], 0.09, 10, 0.2, 0.25); cymbal = starts(cut(['Fing_Cymb'], 0, 0.8, 0.0003, 0.6)); fist = cut(['body_impact_03'], 0.005, 0.2, 0.0004)
    soft = lambda x: lp(hp(mono(x), 500), 6200, 2)
    def tap(k, i): b = rate(blow[i % len(blow)], k); return mix((norm(bell(soft(b), 1250, 13, 2.2)) * env(len(b), 0, 0.008, 0.085), 1), (norm(soft(tk)) * env(len(tk), 0, 0.004, 0.06), -3), (norm(soft(tk2)) * env(len(tk2), 0, 0.004, 0.06), -7, 0.0015), (norm(bp(mono(low), 260, 1100)) * env(len(low), 0, 0.006, 0.06), -7))
    def tink(k, dur): x = lp(hp(mono(rate(cymbal, 0.76 * k)), 900, 4), 6500); return norm(x[:int(dur * R)]) * env(int(dur * R), 0.0003, dur * 0.25, dur * 1.3)
    def thud(k, i): return mix((norm(wide(lp(low, 2600))) * env(len(low), 0, 0.03, 0.2), 0), (norm(wide(lp(fist, 1800))) * env(len(fist), 0, 0.03, 0.2), -4), (thump(0.2, 148 * k, 54, 0.03, 0.18), 0), (tap(0.8 * k, i), -4), (tap(0.62 * k, i + 5), -2, 0.062), (thump(0.12, 104 * k, 58, 0.02, 0.1), -5, 0.062))
    log = lambda k, d: norm(shaped(mono(rate(starts(cut(['LogDrumHi'], 0, 0.6, 0.0003)), k))[:int(d * R)], 0, d * 0.3, d * 1.2))
    way = (1, 0.965, 1.035, 0.985, 1.02)
    out['hit'] = [limit(norm(tap(k, i)), 0.95) for i, k in enumerate(way)]
    # One of us: two hollow knocks on a log drum, the second lower, with nothing in them of the sharp tap that means an enemy.
    out['friend'] = [limit(norm(lp(mix((tap(0.42 * k, i), -3), (log(1.9 * k, 0.09), 0), (tap(0.32 * k, i + 5), -5, 0.075), (log(1.34 * k, 0.14), 1, 0.075)), 2200)), 0.95) for i, k in enumerate(way[:3])]
    out['head'] = [limit(norm(mix((tap(1.1 * k, i), -1), (tink(k, 0.17), 0))), 0.95) for i, k in enumerate(way[:4])]
    out['kill'] = [limit(press(norm(thud(k, i)), -12, 2.2, 0.003, 0.05), 0.95) for i, k in enumerate(way[:3])]
    out['headkill'] = [limit(press(norm(mix((thud(k, i), 0), (tink(k, 0.16), -5), (tink(k * 1.335, 0.18), -5, 0.062))), -12, 2.2, 0.003, 0.05), 0.95) for i, k in enumerate(way[:3])]
    return out
