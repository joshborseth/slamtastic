"""What the match and the menu say without words. Everything tonal sits in D minor, so nothing argues with the music."""
from dsp import *
from guns import widen, match, snapped
from foley import cut, click, every, shaped, tone, loop
import orchestra as o
D = 146.832
def note(semi, octave=0): return D * 2 ** (semi / 12 + octave)
def midi(f): return 69 + 12 * np.log2(f / 440)
def bell(f, dur=0.9, bright=1.0):
    """A bar of a vibraphone, and one of a glockenspiel an octave above for its light."""
    m = midi(f); return norm(mix((o.bar('vibes', m, dur), 0), (o.bar('glock', m + 12, dur * 0.7), -20 + 5 * bright), (o.bar('marimba', m, dur * 0.4), -7)))
def wood(f, dur=0.3): return norm(o.bar('marimba', midi(f), dur))
def brass(f, dur, vel=0.95):
    """A stab of real brass: trombones and horns below, horns and trumpets above. A long one goes on in the same seats."""
    m = midi(f); low = m < 60; seats = (('bones_short', 0), ('horns_short', -3)) if low else (('horns_short', 0), ('trumpets_short', -3))
    said = lambda inst, d: norm(o.note(inst, m, d, vel)[int(o.LEAD * R):]); parts = [(said(s, min(dur, 0.5)), g) for s, g in seats]
    if dur > 0.5: parts += [(said('bones' if low else 'horns', dur), -4, 0.01)]
    return norm(mix(*parts))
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
    snare = W(['Snare2_HitSN_v9_rr1'], 0, 0.5, 0.0003, 0.6); snare = starts(snare); crash = starts(W(['cymbal_crash1_mf1'], 0, 2.4, 0.0003, 0.8))
    # Steel that rings: a brake drum and an anvil under the hammer.
    ring = lambda k, d=1.4: norm(mix((norm(wide(rate(starts(cut(['BrakeDrum2_Hamme'], 0, d * k, 0.0003, 0.8)), k))), 0), (norm(wide(rate(starts(cut(['Anvil__Anvil_Hit2'], 0, d * k, 0.0003, 0.8)), k))), -5)))
    # Two bars that rub against each other, with wood in front so it cuts.
    rub = lambda f: mix((norm(o.bar('vibes', midi(f), 0.5)), 0), (wood(f, 0.2), -2), (norm(o.bar('glock', midi(f) + 12, 0.3)), -18))
    # The clock and the start.
    out['count'] = [done(room(mix((norm(mono(clock)), -2), (tk, -4), (wood(note(0, 1)), -6), (thump(0.14, 130, 66, 0.02, 0.14), -4)), 0.4, -20))]
    out['tick'] = [done(mix((tk, 0), (wood(note(7, 2), 0.14), -9), (norm(hp(mono(clock), 700)), -5)))]
    out['go'] = [done(room(mix((hit, 0), (snare, -5), (brass(note(0, 0), 0.8), -3), (brass(note(7, 0), 0.8), -6), (brass(note(0, 1), 0.8), -6), (norm(wide(boom)), -4)), 0.7, -14))]
    # Ground won and lost: up for us, down for them, two notes that rub while it is fought over.
    two = lambda a, b, gap=0.11, f=bell: mix((f(a), 0), (f(b), -1, gap))
    out['zone'] = [done(room(mix((two(note(0, 1), note(7, 1)), 0), (thump(0.2, 130, 62, 0.03, 0.2), -4), (sw, -9)), 0.6, -15))]
    out['enemypoint'] = [done(room(mix((two(note(8, 1), note(1, 1)), 0), (thump(0.24, 105, 48, 0.04, 0.24), -3), (sw, -9)), 0.6, -15))]
    out['contest'] = [done(room(mix((two(note(0, 1), note(1, 1), 0.0, rub), 0), (two(note(0, 1), note(1, 1), 0.0, rub), -3, 0.16), (tk, -8), (tk, -10, 0.16)), 0.5, -17))]
    out['objective'] = [done(room(mix((brass(note(7, 0), 0.3), -4), (brass(note(12, 0), 0.5), -2, 0.16), (bell(note(0, 2)), -10, 0.16), (bit(hit, 0.5), -9)), 0.6, -15))]
    out['grab'] = [done(mix((sw, 0), (bell(note(7, 1), 0.4), -6, 0.05), (bit(norm(mono(titan)), 0.5), -11)))]
    beep = lambda f, d: shaped(tone(f, d, 3, 0.002, ((1, 1), (3, 0.18), (5, 0.06))), 0, d * 0.8, d * 0.3)
    # The bomb: its own pitch, and the sharp edge a real buzzer has.
    buzz = norm(shaped(hp(mono(rate(cut(['Alarm Clock Electric'], 1.08, 0.2, 0.002), 1174.66 / 840)), 1800, 4), 0.001, 0.07, 0.03)); out['beep'] = [done(mix((beep(1174.66, 0.09), 0), (buzz, -5), (click(2400, 0.006), -9)))]
    out['key'] = [done(mix((click(f * 2.2, 0.01, i), 0), (W(['UI_Mechanical_Confirm'], 0.2, 0.12, 0.001), -10), (beep(f, 0.055), -7, 0.012))) for i, f in enumerate((880, 987.77, 1174.66, 783.99))]
    out['plant'] = [done(room(mix((sw, 0), (beep(880, 0.07), -5, 0.2), (beep(880, 0.07), -5, 0.32), (beep(1174.66, 0.32), -4, 0.44), (thump(0.4, 110, 44, 0.06, 0.4), -3, 0.44), (norm(wide(boom)), -10, 0.44)), 0.6, -16))]
    out['defuse'] = [done(room(mix((beep(1174.66, 0.07), -4), (beep(880, 0.07), -4, 0.11), (beep(587.33, 0.2), -4, 0.22), (W(['UI_Mechanical_Confirm'], 0.2, 0.9, 0.001), -8, 0.3), (bell(note(0, 2)), -6, 0.44), (bell(note(7, 2)), -8, 0.52), (sw, -5, 0.4)), 0.6, -15))]
    out['score'] = [done(room(mix((hit, 0), (thump(0.8, 130, 38, 0.09, 0.8), 0), (brass(note(0, 0), 1.1), -3), (brass(note(7, 0), 1.1), -5), (brass(note(3, 1), 1.1), -5), (brass(note(0, 1), 1.1), -6), (crash, -11), (bell(note(0, 2), 1.2), -11, 0.02), (bell(note(7, 2), 1.2), -13, 0.09), (bit(norm(wide(smash)), 2), -9)), 0.9, -13))]
    out['toss'] = [done(mix((bit(norm(mono(titan)), 0.8), 0), (norm(mono(W(['HighSwings15'], 0, 0.42))), -5, 0.02)))]
    out['goal'] = [done(room(mix((ring(1.0), 0), (ring(1.5), -5, 0.004), (bell(note(0, 1), 1.4), -6), (hit, -3), (norm(wide(titan)), -7)), 0.9, -14))]
    # Coming back, being found, going down.
    up = rev(W(['Titan D'], 0.25, 0.9, 0.002, 0.8)); out['spawn'] = [done(room(mix((fade(norm(up), 0, 0.12), -3), (sw, -5, 0.55), (bell(note(7, 1), 0.7), -10, 0.6), (thump(0.3, 100, 56, 0.05, 0.3), -5, 0.6)), 0.5, -17))]
    out['found'] = [done(room(mix((hit, -2), (brass(note(0, 0), 0.35), -5), (brass(note(7, 0), 0.35), -4, 0.18), (brass(note(12, 0), 0.9), -2, 0.36), (brass(note(0, 0), 0.9), -5, 0.36), (bell(note(0, 2), 1.1), -11, 0.36), (norm(wide(boom)), -4, 0.36)), 0.8, -13))]
    # Medals: each rank climbs further and carries more weight. Streaks answer from below.
    glint = norm(hp(mono(cut(['Fing_Cymb'], 0.0, 1.0, 0.0003, 0.8)), 2500))
    def medal(notes, step, weight, shine): return done(room(mix((tk, -6), *[(bell(note(s, 1), 1.0, 1.3), -2 + 0.6 * i, i * step) for i, s in enumerate(notes)], (thump(0.35, 125, 52, 0.05, 0.32), weight, (len(notes) - 1) * step), (glint, shine, (len(notes) - 1) * step), (hit, weight - 5, (len(notes) - 1) * step)), 0.7, -14))
    out['medal1'], out['medal2'], out['medal3'] = [medal([0, 7], 0.075, -7, -24)], [medal([0, 7, 12], 0.07, -4, -19)], [medal([0, 7, 12, 15, 19], 0.062, -1, -15)]
    out['streak'] = [done(room(mix((norm(wide(match(braam[:int(1.3 * R)], [-10, 0, 0, -1, -3, -6, -8, -12, -18, -28], 0.6))) * env(int(1.3 * R), 0.005, 0.25, 1.4), 0), (hit, -3), (brass(note(0, 1), 0.8), -6), (bell(note(0, 2)), -11), (bell(note(3, 2)), -11, 0.08), (bell(note(7, 2)), -11, 0.16)), 0.8, -14))]
    out['hint'] = [done(room(mix((bell(note(12, 1), 0.5, 0.0), 0), (bell(note(7, 1), 0.5, 0.0), -5, 0.07)), 0.4, -14), 0.9, 1.0)]
    # Films: the tape spools back, time sinks, the last kill lands.
    wh = W(['Eclectic Whooshes', 'Whip By'], 0, 1.2); flut = 0.6 + 0.4 * signal.sawtooth(2 * np.pi * np.cumsum(np.linspace(34, 9, int(0.62 * R))) / R)[:, None]; tape = bp(noise(0.62, 5, 2), 500, 6500) * flut * env(int(0.62 * R), 0.05, 0.25, 0.7); out['replay'] = [done(mix((norm(tape), -5), (bit(norm(wh), 0.7), -3), (sw, -2), (sw, -5, 0.5), (thump(0.25, 90, 50, 0.04, 0.25), -4, 0.5)))]
    sub = W(['Sub Drop 2'], 0.0, 1.6, 0.004, 0.6); n = int(1.3 * R); sweep = fade(norm(lp(rev(W(['Titan D'], 0.1, 1.3)), 2600)), 0, 0.2); out['slow'] = [done(mix((sub, 0), (sweep, -7), (thump(1.1, 82, 26, 0.3, 1.3), -2, 0.02), (norm(wide(lp(noise(1.2, 9, 2), 500) * env(int(1.2 * R), 0.02, 0.2, 1.3))), -14)))]
    br = norm(wide(match(braam[:int(2.6 * R)], [-8, 0, 0, -1, -3, -5, -8, -12, -18, -28], 0.6))) * env(int(2.6 * R), 0.004, 0.5, 2.4)
    ri = W(['Riser 078'], 1.55, 0.46, 0.05, 0.02); out['final'] = [done(room(mix((ri, -7), (smash, 0, 0.45), (br, -1, 0.45), (boom, -2, 0.45), (thump(1.4, 95, 28, 0.16, 1.4), 1, 0.45), (ring(0.7), -13, 0.45), (hit, -4, 0.45)), 1.2, -13), 0.95, 1.4)]
    out['stage'] = [done(room(mix((drama, 0), (brass(note(0, 0), 1.6), -2), (brass(note(7, 0), 1.6), -4), (brass(note(4, 1), 1.6), -4), (brass(note(0, 1), 1.6), -5), (crash, -9), (thump(1.2, 100, 34, 0.12, 1.2), 0), (bell(note(0, 2), 1.4), -12)), 1.1, -13), 0.95, 1.35)]
    # The range.
    st = [W(['metal_impact_metal_plate'], 0, 0.8, 0.0003, 0.8), W(['METLImpt_Metal Impact-03'], 0, 0.8, 0.0003, 0.8)]; out['plates'] = [done(mix((norm(hp(rate(mono(s), 1.25), 250)), 0), (ring(1.1 + 0.15 * i, 0.9), -6))) for i, s in enumerate(st)]
    # The timer of a real range: one long tone to begin, two short ones and a lower one to stop.
    timer = lambda k, d: norm(wide(shaped(rate(hp(mono(take(['SmlAlarm4'], 0.06, 0.45)), 300), k)[:int(d * R)], 0.002, d * 0.85, 0.12)))
    out['drill'] = [done(room(mix((timer(1.2, 0.36), 0), (tk, -8)), 0.8, -15))]; out['drillend'] = [done(room(mix((timer(1.2, 0.12), 0), (timer(1.2, 0.12), 0, 0.2), (timer(0.9, 0.48), 1, 0.4), (hit, -6, 0.4)), 0.8, -15))]
    return out
def menu():
    out = {}; tk = norm(hp(mono(cut(['UI_Mechanical_Move_40'], 0.006, 0.12, 0.0003)), 500)); sw = norm(hp(mono(cut(['lever_switch_small'], 0.075, 0.28, 0.0003)), 110)); rb = norm(hp(mono(cut(['vintage_radio_button'], 0.065, 0.18, 0.0003)), 200))
    out['hover'] = [done(mix((norm(hp(tk, 1800)), 0), (wood(note(12, 2), 0.05), -11)), 0.9, 1)]
    out['select'] = [done(mix((sw, 0), (rb, -5, 0.004), (bell(note(0, 2), 0.35, 0.4), -11, 0.006), (thump(0.08, 180, 90, 0.012, 0.08), -6)))]
    out['back'] = [done(mix((rb, 0), (bell(note(7, 1), 0.25, 0.2), -12, 0.004), (thump(0.08, 140, 80, 0.012, 0.08), -8)))]
    out['toggle'] = [done(mix((rb, 0), (tk, -4, 0.03)))]
    out['nope'] = [done(mix((wood(note(1, 0), 0.16), 0), (wood(note(0, 0), 0.24), 0, 0.12), (rb, -5), (rb, -8, 0.12)))]
    out['open'] = [done(room(mix((norm(mono(W(['Titan D'], 0.12, 0.7, 0.02))), -3), (sw, -4, 0.12), (bell(note(7, 1), 0.7, 0.4), -13, 0.13), (thump(0.25, 100, 52, 0.04, 0.25), -5, 0.12)), 0.5, -16))]
    return out
