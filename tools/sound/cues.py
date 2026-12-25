"""What the match and the menu say without words. Everything tonal sits in D minor, so nothing argues with the music."""
from dsp import *
from guns import widen, match, snapped
from foley import cut, click, every, shaped, tone, loop
D = 146.832
def note(semi, octave=0): return D * 2 ** (semi / 12 + octave)
def bell(f, dur=0.9, decay=0.9, bright=1.0): return tone(f, dur, decay, 0.0008, ((1, 1), (2.0, 0.42 * bright), (2.99, 0.3 * bright), (4.23, 0.16 * bright), (5.43, 0.1 * bright)))
def steelbar(f, dur=0.7, decay=0.6): return tone(f, dur, decay, 0.0005, ((1, 1), (2.756, 0.45), (5.404, 0.22)))
def horn(f, dur, attack=0.02, dark=1800):
    """A short blast of brass from three saws a little apart."""
    t = np.arange(int(dur * R)) / R; x = sum(signal.sawtooth(2 * np.pi * f * d * t + p) for d, p in ((1, 0), (1.004, 1), (0.996, 2))); return (lp(drive(lp(x[:, None], dark, 2) * 0.6, 1.5), dark * 2.2) * env(len(t), attack, dur * 0.45, dur * 0.9))
W = lambda *a, **k: norm(wide(cut(*a, **k)))
def rev(x): return x[::-1].copy()
def bit(x, dur): return fade(x[:int(dur * R)], 0, dur * 0.6)
def done(x, top=0.95, lift=1.25): return limit(norm(ends(x)) * lift, top)
def room(x, size=0.5, wet=-14, seed=3):
    """A little of a big dark room."""
    n = int(size * 2.2 * R); h = np.random.default_rng(seed).standard_normal((n, 2)) * env(n, 0.004, 0, size * 2.2); h = lp(hp(h, 250), 5200); y = np.stack([signal.fftconvolve(wide(x)[:, c], h[:, c]) for c in (0, 1)], 1); return mix((wide(x), 0), (norm(y) * peak(x), wet))
def match_cues():
    out = {}; tk = norm(hp(mono(cut(['UI_Mechanical_Move_40'], 0.006, 0.12, 0.0003)), 600)); sw = norm(hp(mono(cut(['lever_switch_small'], 0.075, 0.28, 0.0003)), 120)); hit = W(['impact_percussion'], 0, 0.9, 0.0003); boom = W(['Boom 040'], 0.02, 1.8, 0.002, 0.7); smash = W(['Smash B'], 0.008, 3.2, 0.0004, 0.7); titan = W(['Titan D'], 0.05, 1.6, 0.01, 0.6)
    braam = take(['Braam 004'], 0, 3); drama = W(['Dramatic E'], 0.008, 3.5, 0.0004, 0.7); clock = W(['Clock 070'], 0.0, 0.5, 0.0003, 0.8)
    # The clock and the start.
    out['count'] = [done(room(mix((norm(mono(clock)), -2), (tk, -4), (steelbar(note(0, 1), 0.3, 0.3), -8), (thump(0.14, 130, 66, 0.02, 0.14), -4)), 0.4, -20))]
    out['tick'] = [done(mix((tk, 0), (steelbar(note(7, 2), 0.14, 0.14), -10), (norm(hp(mono(clock), 700)), -5)))]
    out['go'] = [done(room(mix((hit, 0), (horn(note(0, 0), 0.9), -5), (horn(note(7, 0), 0.9), -8), (horn(note(0, 1), 0.9), -9), (norm(wide(boom)), -4), (steelbar(note(0, 2), 0.6), -14)), 0.7, -14))]
    # Ground won and lost: up for us, down for them, two notes that rub while it is fought over.
    two = lambda a, b, gap=0.11, f=bell: mix((f(a), 0), (f(b), -1, gap))
    out['zone'] = [done(room(mix((two(note(0, 1), note(7, 1)), 0), (thump(0.2, 130, 62, 0.03, 0.2), -4), (sw, -9)), 0.6, -15))]
    out['enemypoint'] = [done(room(mix((two(note(8, 1), note(1, 1)), 0), (thump(0.24, 105, 48, 0.04, 0.24), -3), (sw, -9)), 0.6, -15))]
    out['contest'] = [done(room(mix((two(note(0, 1), note(1, 1), 0.0, steelbar), 0), (two(note(0, 1), note(1, 1), 0.0, steelbar), -3, 0.16), (tk, -8), (tk, -10, 0.16)), 0.5, -17))]
    out['objective'] = [done(room(mix((horn(note(7, 0), 0.35, 0.01), -4), (horn(note(12, 0), 0.6, 0.01), -3, 0.16), (bell(note(0, 2)), -8, 0.16), (bit(hit, 0.5), -9)), 0.6, -15))]
    out['grab'] = [done(mix((sw, 0), (bell(note(7, 1), 0.4, 0.35), -6, 0.05), (bit(norm(mono(titan)), 0.5), -11)))]
    beep = lambda f, d: shaped(tone(f, d, 3, 0.002, ((1, 1), (3, 0.18), (5, 0.06))), 0, d * 0.8, d * 0.3)
    out['beep'] = [done(mix((beep(1174.66, 0.09), 0), (click(2400, 0.006), -9)))]
    out['key'] = [done(mix((click(f * 2.2, 0.01, i), 0), (W(['UI_Mechanical_Confirm'], 0.2, 0.12, 0.001), -10), (beep(f, 0.055), -7, 0.012))) for i, f in enumerate((880, 987.77, 1174.66, 783.99))]
    out['plant'] = [done(room(mix((sw, 0), (beep(880, 0.07), -5, 0.2), (beep(880, 0.07), -5, 0.32), (beep(1174.66, 0.32), -4, 0.44), (thump(0.4, 110, 44, 0.06, 0.4), -3, 0.44), (norm(wide(boom)), -10, 0.44)), 0.6, -16))]
    out['defuse'] = [done(room(mix((beep(1174.66, 0.07), -4), (beep(880, 0.07), -4, 0.11), (beep(587.33, 0.2), -4, 0.22), (W(['UI_Mechanical_Confirm'], 0.2, 0.9, 0.001), -8, 0.3), (bell(note(0, 2), 0.9), -7, 0.44), (bell(note(7, 2), 0.9), -9, 0.52), (sw, -5, 0.4)), 0.6, -15))]
    out['score'] = [done(room(mix((hit, 0), (thump(0.8, 130, 38, 0.09, 0.8), 0), (horn(note(0, 0), 1.1), -5), (horn(note(7, 0), 1.1), -7), (horn(note(3, 1), 1.1), -8), (bell(note(0, 2), 1.2, 1.1), -9, 0.02), (bell(note(7, 2), 1.2, 1.1), -11, 0.09), (bit(norm(wide(smash)), 2), -9)), 0.9, -13))]
    out['toss'] = [done(mix((bit(norm(mono(titan)), 0.8), 0), (norm(mono(W(['HighSwings15'], 0, 0.42))), -5, 0.02)))]
    out['ring'] = [done(room(mix((steelbar(note(0, 1), 1.4, 1.2), 0), (hit, -3), (norm(wide(titan)), -7)), 0.9, -14))]
    # Coming back, being found, going down.
    up = rev(W(['Titan D'], 0.25, 0.9, 0.002, 0.8)); out['spawn'] = [done(room(mix((fade(norm(up), 0, 0.12), -3), (sw, -5, 0.55), (bell(note(7, 1), 0.7, 0.6), -10, 0.6), (thump(0.3, 100, 56, 0.05, 0.3), -5, 0.6)), 0.5, -17))]
    out['found'] = [done(room(mix((hit, -2), (horn(note(0, 0), 0.45, 0.008), -5), (horn(note(7, 0), 0.45, 0.008), -4, 0.18), (horn(note(12, 0), 0.9, 0.008), -3, 0.36), (bell(note(0, 2), 1.1), -9, 0.36), (norm(wide(boom)), -4, 0.36)), 0.8, -13))]
    # Medals: each rank climbs further and carries more weight. Streaks answer from below.
    glint = norm(hp(mono(cut(['glass_impact_break_small'], 0, 0.35, 0.0003)), 4000))
    def medal(notes, step, weight, shine): return done(room(mix((tk, -6), *[(mix((bell(note(s, 1), 1.0, 0.8, 1.1), 0), (steelbar(note(s, 2), 0.6, 0.4), -11)), -2 + 0.6 * i, i * step) for i, s in enumerate(notes)], (thump(0.35, 125, 52, 0.05, 0.32), weight, (len(notes) - 1) * step), (glint, shine, (len(notes) - 1) * step), (hit, weight - 5, (len(notes) - 1) * step)), 0.7, -14))
    out['medal1'], out['medal2'], out['medal3'] = [medal([0, 7], 0.075, -7, -22)], [medal([0, 7, 12], 0.07, -4, -18)], [medal([0, 7, 12, 15, 19], 0.062, -1, -14)]
    out['streak'] = [done(room(mix((norm(wide(match(braam[:int(1.3 * R)], [-10, 0, 0, -1, -3, -6, -8, -12, -18, -28], 0.6))) * env(int(1.3 * R), 0.005, 0.25, 1.4), 0), (hit, -3), (bell(note(0, 2), 0.9), -10), (bell(note(3, 2), 0.9), -10, 0.08), (bell(note(7, 2), 0.9), -10, 0.16)), 0.8, -14))]
    out['hint'] = [done(room(mix((bell(note(12, 1), 0.5, 0.4, 0.5), 0), (bell(note(7, 1), 0.5, 0.4, 0.5), -5, 0.07)), 0.4, -14), 0.9, 1.0)]
    # Films: the tape spools back, time sinks, the last kill lands.
    wh = W(['Eclectic Whooshes', 'Whip By'], 0, 1.2); flut = 0.6 + 0.4 * signal.sawtooth(2 * np.pi * np.cumsum(np.linspace(34, 9, int(0.62 * R))) / R)[:, None]; tape = bp(noise(0.62, 5, 2), 500, 6500) * flut * env(int(0.62 * R), 0.05, 0.25, 0.7); out['replay'] = [done(mix((norm(tape), -5), (bit(norm(wh), 0.7), -3), (sw, -2), (sw, -5, 0.5), (thump(0.25, 90, 50, 0.04, 0.25), -4, 0.5)))]
    sub = W(['Sub Drop 2'], 0.0, 1.6, 0.004, 0.6); n = int(1.3 * R); sweep = fade(norm(lp(rev(W(['Titan D'], 0.1, 1.3)), 2600)), 0, 0.2); out['slow'] = [done(mix((sub, 0), (sweep, -7), (thump(1.1, 82, 26, 0.3, 1.3), -2, 0.02), (norm(wide(lp(noise(1.2, 9, 2), 500) * env(int(1.2 * R), 0.02, 0.2, 1.3))), -14)))]
    br = norm(wide(match(braam[:int(2.6 * R)], [-8, 0, 0, -1, -3, -5, -8, -12, -18, -28], 0.6))) * env(int(2.6 * R), 0.004, 0.5, 2.4)
    ri = W(['Riser 078'], 1.55, 0.46, 0.05, 0.02); out['final'] = [done(room(mix((ri, -7), (smash, 0, 0.45), (br, -1, 0.45), (boom, -2, 0.45), (thump(1.4, 95, 28, 0.16, 1.4), 1, 0.45), (steelbar(note(0, 1), 1.8, 1.6), -13, 0.45), (hit, -4, 0.45)), 1.2, -13), 0.95, 1.4)]
    out['stage'] = [done(room(mix((drama, 0), (norm(wide(horn(note(0, 0), 1.6))), -5), (norm(wide(horn(note(7, 0), 1.6))), -7), (norm(wide(horn(note(4, 1), 1.6))), -9), (thump(1.2, 100, 34, 0.12, 1.2), 0), (bell(note(0, 2), 1.4, 1.3), -11)), 1.1, -13), 0.95, 1.35)]
    # The range.
    st = [W(['metal_impact_metal_plate'], 0, 0.8, 0.0003, 0.8), W(['METLImpt_Metal Impact-03'], 0, 0.8, 0.0003, 0.8)]; out['plates'] = [done(mix((norm(hp(rate(mono(s), 1.25), 250)), 0), (steelbar(1240 + 170 * i, 0.9, 0.8), -9), (steelbar(1310 + 170 * i, 0.9, 0.8), -12))) for i, s in enumerate(st)]
    out['drill'] = [done(room(mix((horn(note(7, 1), 0.7, 0.01, 3600), 0), (horn(note(7.15, 1), 0.7, 0.01, 3600), -3), (tk, -8)), 0.8, -15))]; out['drillend'] = [done(room(mix((horn(note(12, 1), 0.22, 0.008, 3800), 0), (horn(note(12, 1), 0.22, 0.008, 3800), 0, 0.26), (horn(note(7, 1), 0.9, 0.008, 3400), 0, 0.52), (hit, -6, 0.52)), 0.8, -15))]
    return out
def menu():
    out = {}; tk = norm(hp(mono(cut(['UI_Mechanical_Move_40'], 0.006, 0.12, 0.0003)), 500)); sw = norm(hp(mono(cut(['lever_switch_small'], 0.075, 0.28, 0.0003)), 110)); rb = norm(hp(mono(cut(['vintage_radio_button'], 0.065, 0.18, 0.0003)), 200))
    out['hover'] = [done(mix((norm(hp(tk, 1800)), 0), (tone(note(12, 2), 0.05, 0.05, 0.0006), -13)), 0.9, 1)]
    out['select'] = [done(mix((sw, 0), (rb, -5, 0.004), (bell(note(0, 2), 0.35, 0.28, 0.6), -11, 0.006), (thump(0.08, 180, 90, 0.012, 0.08), -6)))]
    out['back'] = [done(mix((rb, 0), (bell(note(7, 1), 0.25, 0.2, 0.5), -12, 0.004), (thump(0.08, 140, 80, 0.012, 0.08), -8)))]
    out['toggle'] = [done(mix((rb, 0), (tk, -4, 0.03)))]
    out['nope'] = [done(mix((horn(note(1, 0), 0.16, 0.004, 1300), 0), (horn(note(1, 0), 0.2, 0.004, 1300), 0, 0.15), (rb, -6)))]
    out['open'] = [done(room(mix((norm(mono(W(['Titan D'], 0.12, 0.7, 0.02))), -3), (sw, -4, 0.12), (bell(note(7, 1), 0.7, 0.5, 0.6), -13, 0.13), (thump(0.25, 100, 52, 0.04, 0.25), -5, 0.12)), 0.5, -16))]
    return out
