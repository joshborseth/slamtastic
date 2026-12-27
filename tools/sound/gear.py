"""What is thrown, stuck and injected, and what tells us that we hit. Each has a sound of its own in every moment of its life, so one knows by ear which it is: a frag is a lump of steel, stun and smoke are light cans, the semtex is wet and then beeps."""
from dsp import *
from guns import match, snapped, widen
from foley import cut, click, every, loop, shaped, match_
from slams import k, sub, pip, room, hard
def pop(i):
    """A stun: a bang with a hard edge, a push behind it, and a sizzle left hanging in the air."""
    crack, body, fc = cut(['Boomy Crack'], 0.055, 0.6, 0.0004), cut(['EXPLReal_Medium'], 0.012, 0.7, 0.0004), starts(cut(['Firecracker, Medium Distance 07'], 0, 0.7, 0.0003)); arc = cut(['electrical_arc_crackling_002'], 0.06 + 0.98 * i, 0.6, 0.02, 0.8); n = int(0.75 * R)
    x = mix((norm(wide(rate(fc, 1.05 + 0.08 * i))), 0), (norm(wide(rate(crack, 1.1 + 0.08 * i))), -1), (norm(wide(rate(body, 1.25))), -3), (k('punch', 1.2, 0.4), -4), (click(4200, 0.02, i), -3), (sub(0.35, 190, 58, 0.03), -2), n=n) * env(n, 0, 0.04, 0.8)
    return snapped(press(norm(mix((norm(match(x, [-16, -8, -2, -1, -1, 0, 0, -2, -5, -11], 0.8, 14)), 0), (norm(hp(wide(arc), 1800)) * env(len(arc), 0.02, 0.1, 0.8), -15, 0.05))), -14, 3, 0.002, 0.06), 1.15)
def gear():
    out = {}; drum = starts(cut(['heavy_metal_impact_steel_barrel_01'], 0, 0.9, 0.0003)); fell = starts(cut(['Metal Iron Steel Drop Concrete 23'], 0.165, 0.6, 0.0003), 0.1)
    # A steel canister: hollow, thin in the wall, and it knocks once more as it rolls on its rim.
    def ping(x, v, low, hold, fall): y = hp(mono(rate(x, v)), low); return norm(y * env(len(y), 0, hold, fall))
    def can(i, v): return limit(hard(mix((ping(fell, 2.0 * v, 400, 0.04, 0.22), 0), (ping(drum, 3.0 * v, 260, 0.03, 0.26), -3), (sub(0.07, 330, 190, 0.012), -7), (ping(drum, 3.9 * v, 500, 0.01, 0.1), -11, 0.085 + 0.012 * i))), 0.95)
    out['can'] = [can(i, v) for i, v in enumerate((1.0, 1.07, 0.95, 1.12))]
    wet = [cut(['Splatter_Splat'], 0.03, 0.16), cut(['Bloody_Squish'], 0.17, 0.18)]
    # It slaps on like clay round a stone, and the charge inside locks.
    out['stick'] = [limit(hard(mono(mix((norm(wide(hp(w, 200))), 0), (norm(wide(cut(['IMPACT_LOW_THUD'], 0, 0.15))), -2), (norm(wide(hp(rate(cut(['Fabric,Glove'], 0, 0.2, 0.004), 1.3), 700))), -8), (k('bolt', 1.15), -2, 0.028), (k('snap', 1.1, 0.08), -5, 0.075), (sub(0.12, 170, 80, 0.02), -4)))), 0.95) for w in wet]
    out['arm'] = [limit(norm(mono(mix((k('snap', 1.0, 0.09), 0), (k('bolt', 1.3, 0.1), -3, 0.004), (pip(1.5, 0.05), -8, 0.05)))), 0.95)]
    out['stunpop'] = [pop(i) for i in (0, 1)]
    far = mix((norm(wide(starts(cut(['Firecracker, Medium Distance 07'], 0, 0.8, 0.0003)))), 0), (norm(wide(cut(['Boomy Crack'], 0.055, 0.8, 0.0004))), -2)); out['stunfar'] = [limit(norm(room(hp(lp(far, 2400), 110) * env(len(far), 0.001, 0.05, 0.8), 0.9, -11)), 0.95)]
    # What is left in the ears: two tones that beat against each other, for as long as the game wants them.
    n = int(4 * R); t = np.arange(n) / R; ring = lambda f: np.sin(2 * np.pi * np.round(f * 4) / 4 * t); out['ringing'] = [norm(np.stack([ring(2950) + 0.5 * ring(4417) + 0.22 * ring(2956), ring(2952.5) + 0.5 * ring(4413) + 0.22 * ring(2947)], 1))]
    # Smoke: the charge kicks inside the can, the pressure bursts out, and it goes on for as long as the can lasts.
    burst = wide(cut(['demolisher_pneumatic_texture_007'], 0.0, 1.25, 0.001, 0.7)); gl = wide(cut(['smoke_grenade_launcher_003'], 0.0, 0.9, 0.0004, 0.8))
    out['smokepop'] = [limit(hard(mix((k('drop', 1.0 + 0.12 * i), 0), (norm(rate(gl, 1 + 0.08 * i)), -3), (norm(lp(hp(rate(burst, 0.9 + 0.08 * i), 180), 7500)), -6, 0.015), (can(i, 0.9), -9), (sub(0.3, 150, 52, 0.04), -3))), 0.95) for i in (0, 1)]
    out['gas'] = [norm(mono(loop(match_(take(['Hydraulics', 'Machine_6_mono_06'], 0.8, 2.56), [-50, -36, -25, -16, -10, -6, -2, 0, -4, -13]), 2.2)))]
    # The needle: a cap, a spring that fires, the gas behind it, then the heart that takes it and the breath.
    hiss = norm(lp(hp(mono(cut(['Compressed Air 06'], 0.02, 0.36, 0.003, 0.5)), 900), 9000)); breath = norm(hp(mono(take(['voice_male_breathing_mask_loop'], 0.2, 0.7)), 220)) * env(int(0.7 * R), 0.12, 0.12, 0.9)
    out['stim'] = [limit(norm(mono(mix((k('snap', 1.1, 0.09), -5), (k('bolt', 1.05), 0, 0.08), (k('drop', 1.5, 0.2), -4, 0.08), (hiss, -4, 0.09 + 0.01 * i), (sub(0.2, 85, 48, 0.03), -3, 0.36), (sub(0.2, 75, 44, 0.03), -6, 0.55), (breath, -7, 0.28)))), 0.95) for i in (0, 1)]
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
