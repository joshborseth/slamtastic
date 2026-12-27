"""What the match and the menu say without words: blows, steel and one dark voice, the way a big shooter says it. No tunes. What the voice does say sits in D minor, so nothing argues with the music."""
from dsp import *
from foley import cut, shaped
from slams import *
D = 146.832
def note(semi, octave=0): return D * 2 ** (semi / 12 + octave)
def match_cues():
    out = {}
    # The clock and the start: a bolt that drops home each second, then everything at once.
    out['count'] = [done(room(hard(mix((k('bolt', 0.8), 0), (k('drop', 1.25, 0.3), -1), (k('tock', 0.7), -6))), 0.5, -18))]
    out['tick'] = [done(mix((k('snap', 1.15, 0.07), 0), (k('tock', 0.95), -3), (sub(0.06, 240, 120, 0.01), -9)))]
    out['go'] = [done(room(hard(mix((k('punch'), 0), (k('slam', 0.9), -3), (k('big', 1.0, 1.4), -3), (voice(note(0), 0.7), -4), (voice(note(7), 0.7), -7), (sub(0.7, 120, 36, 0.08), 0))), 0.9, -15))]
    # Ground won: a lock that runs home, tooth by tooth, and slams shut in the light. Ground lost: the breaker is thrown and everything sinks, with no light at all. Fought over: steel struck twice, like an alarm.
    out['zone'] = [done(room(hard(mix((k('gears', 1.35, 0.2), -5), (k('snap'), -4, 0.1), (k('snap', 1.12), -3, 0.17), (k('bolt'), -1, 0.24), (k('punch', 1.1, 0.7), 0, 0.25), (k('slam', 1.1, 0.5), -3, 0.25), (shine(1.0, 1.0), -5, 0.25), (shine(1.335, 0.8), -9, 0.32), (sub(0.4, 140, 50), -1, 0.25))), 0.8, -15))]
    out['enemypoint'] = [done(room(lp(hard(mix((k('lever', 0.85), -3), (k('tight', 0.72, 0.9), 0, 0.16), (norm(lp(k('steel', 0.62, 1.2), 1500)), -2, 0.16), (k('gate', 0.42, 0.7), -8, 0.16), (sub(0.9, 125, 29, 0.2), 2, 0.16))), 3200), 1.0, -14))]
    knock = mix((k('gate', 1.15, 0.16), 0), (k('rip', 1.1, 0.14), -3), (k('bolt', 1.05), -3), (k('punch', 1.5, 0.12), -3)); out['contest'] = [done(room(hard(mix((knock, 0), (knock, 0, 0.15), (k('drop', 1.1, 0.3), -4, 0.15))), 0.6, -17))]
    out['objective'] = [done(room(hard(mix((suck(0.16, 1.4), -7), (k('clack'), -3, 0.1), (k('punch', 1.0, 0.7), 0, 0.16), (k('slam', 0.95, 0.5), -3, 0.16), (shine(0.9, 0.6), -12, 0.16), (sub(0.45, 125, 44, 0.06), -1, 0.16))), 0.8, -15))]
    out['grab'] = [done(mix((k('bolt'), 0), (k('gears', 1.4, 0.3), -5, 0.02), (k('drop', 1.4, 0.25), -4, 0.09), (k('snap'), -4, 0.09)))]
    # The bomb: the beep of a real charge, loud and square; a keypad under a glove; a charge that locks and arms itself.
    out['beep'] = [done(mix((pip(1.0, 0.085), 0), (k('tick'), -10)))]
    out['key'] = [done(mix((k('snap', s, 0.08), 0), (k('tock', 1.1 * s), -5), (pip(p, 0.045), -13, 0.012))) for s, p in ((1, 1), (1.08, 1.12), (0.94, 1.26), (1.03, 0.94))]
    out['plant'] = [done(room(hard(mix((k('lever'), -2), (pip(1.0, 0.06), -10, 0.36), (pip(1.0, 0.06), -9, 0.47), (pip(1.26, 0.2), -7, 0.58), (k('slam', 0.85), -1, 0.58), (k('punch', 0.9, 0.8), 0, 0.58), (voice(note(0, -1) * 2, 0.6, 2200), -5, 0.58), (sub(0.6, 110, 36, 0.09), 0, 0.58))), 0.8, -16))]
    out['defuse'] = [done(room(hard(mix((k('snap'), -3), (pip(1.26, 0.05), -10, 0.05), (pip(1.0, 0.05), -10, 0.13), (pip(0.67, 0.12), -9, 0.21), (k('gears', 1.2, 0.3), -5, 0.12), (k('punch', 1.05, 0.7), 0, 0.38), (k('clack'), -4, 0.36), (voice(note(7), 0.5, 4600), -3, 0.38), (voice(note(0), 0.5), -4, 0.38), (shine(1.0, 0.8), -15, 0.38), (sub(0.4, 125, 48), -3, 0.38))), 0.7, -15))]
    out['score'] = [done(room(hard(mix((suck(0.12, 1.8), -7), (k('punch', 0.92), 0, 0.12), (k('slam', 0.85), -1, 0.12), (k('big', 0.95, 2.2), -1, 0.12), (k('fist', 1.05), -4, 0.12), (shine(1.0, 1.6), -5, 0.12), (shine(1.335, 1.2), -9, 0.2), (k('boom', 0.95), -3, 0.12), (sub(1.0, 135, 32, 0.11), 2, 0.12))), 1.1, -13))]
    out['toss'] = [done(mix((swish(0.45, 1.1), 0), (k('bolt', 0.9), -6), (sub(0.2, 120, 60), -9)))]
    out['goal'] = [done(room(hard(mix((k('foot', 0.85), 0), (k('big', 1.1, 1.6), -2), (k('punch', 0.9), -1), (k('gate', 0.8), -7), (voice(note(0), 0.7), -7), (sub(0.7, 120, 36, 0.09), -1))), 1.1, -14))]
    # Coming back: gear that is pulled tight and a weapon made ready. Being found: the air goes, and the door falls.
    out['spawn'] = [done(room(mix((swish(0.4, 1.0), -7), (k('gears', 1.15), -3, 0.12), (k('bolt'), 0, 0.46), (k('drop', 1.2, 0.3), -5, 0.46)), 0.5, -18))]
    out['found'] = [done(room(hard(mix((suck(0.5, 1.0), -6), (k('punch', 0.9), 0, 0.5), (k('slam', 0.8), -2, 0.5), (k('big', 0.9, 2.0), -3, 0.5), (voice(note(0), 1.1), -3, 0.5), (voice(note(7), 1.1), -6, 0.5), (sub(0.9, 115, 34, 0.1), 0, 0.5))), 1.1, -14))]
    # Medals: a round goes home, and the blade catches the light. Each rank falls harder, shines longer, and the last one has the whole room in it.
    out['medal1'] = [done(room(shelf(hard(mix((k('clack', 1.05), 0), (k('punch', 1.35, 0.35), -3, 0.045), (k('rip', 1.25, 0.2), -9, 0.045), (shine(1.0, 0.55), -5, 0.045), (sub(0.2, 150, 65, 0.03), -5, 0.045))), 7000, -5), 0.5, -18))]
    out['medal2'] = [done(room(shelf(hard(mix((k('clack'), -1), (k('punch', 1.15, 0.6), 0, 0.055), (k('slam', 1.15, 0.45), -4, 0.055), (shine(1.0, 0.9), -5, 0.055), (shine(1.335, 0.7), -9, 0.12), (sub(0.35, 140, 52, 0.05), -2, 0.055))), 7000, -5), 0.7, -16))]
    out['medal3'] = [done(room(shelf(hard(mix((suck(0.1, 2.0), -9), (k('clack', 0.95), -1, 0.06), (k('punch', 0.95), 0, 0.12), (k('slam', 0.9), -2, 0.12), (k('big', 1.1, 1.5), -4, 0.12), (shine(1.0, 1.5), -4, 0.12), (shine(1.335, 1.2), -6, 0.2), (shine(1.5, 1.2), -8, 0.28), (voice(note(0), 0.8), -7, 0.12), (voice(note(7), 0.8), -9, 0.12), (sub(0.8, 135, 36, 0.09), 1, 0.12))), 7000, -5), 1.0, -14))]
    out['streak'] = [done(room(hard(mix((voice(note(0, -1) * 2, 0.9, 3000, 0.4), -1), (voice(note(3), 0.9, 3000, 0.4), -5), (k('fist', 1.15), -2), (k('gate', 0.7, 0.6), -8), (k('punch'), 0), (shine(0.8, 0.9), -15), (sub(0.7, 115, 36, 0.09), 0))), 0.9, -15))]
    out['hint'] = [done(mix((k('tock', 1.0), 0), (k('tock', 1.25), -2, 0.07), (k('tick'), -9)), 0.9, 1.0)]
    # Films: the reel slams back, time sinks, the last kill lands.
    out['replay'] = [done(room(hard(mix((k('snap'), -4), (swish(0.6, 0.95), 0, 0.02), (suck(0.35, 1.2), -7, 0.12), (k('bolt', 0.85), -1, 0.47), (k('punch', 1.0, 0.5), -2, 0.47))), 0.6, -17))]
    low = W(['Sub Drop 2'], 0.0, 1.6, 0.004, 0.6); back = lp(k('steel', 0.8)[::-1], 2400)[-int(0.7 * R):]; out['slow'] = [done(mix((low, 0), (fade(norm(back), 0.3, 0.02), -8), (k('boom', 0.9, 1.4), -4, 0.68), (sub(1.1, 82, 26, 0.3), -2, 0.02)))]
    out['final'] = [done(room(hard(mix((suck(0.45, 1.0), -5), (k('punch', 0.85), 0, 0.45), (k('big', 0.85), 0, 0.45), (k('ruin'), -2, 0.45), (k('slam', 0.7), -3, 0.45), (voice(note(0, -1) * 2, 1.8, 2600, 0.35), -4, 0.45), (k('boom', 0.85), -2, 0.45), (sub(1.4, 100, 28, 0.16), 1, 0.45))), 1.4, -13), 0.95, 1.35)]
    out['stage'] = [done(room(hard(mix((k('punch', 0.9), 0), (k('ruin'), -1), (k('big', 1.0), -3), (voice(note(0), 1.5, 4200, 0.35), -3), (voice(note(7), 1.5, 4200, 0.35), -5), (voice(note(0, 1), 1.5, 4200, 0.35), -8), (shine(1.0, 1.6), -16), (sub(1.2, 105, 32, 0.12), 0))), 1.2, -14), 0.95, 1.3)]
    # The range: thick steel that a bullet rings, and the timer of a real range, on a breaker that is thrown.
    iron = [cut(['Iron - Thick - HIT'], t, 0.6, 0.0003) for t in (0.0, 3.6)]; out['plates'] = [done(mix((norm(hp(mono(rate(starts(x), 0.8 - 0.07 * i)), 250)), 0), (mono(k('steel', 1.7, 0.3)), -4), (mono(k('gate', 1.2, 0.5)), -7))) for i, x in enumerate(iron)]
    timer = lambda s, d: norm(wide(shaped(rate(hp(mono(take(['SmlAlarm4'], 0.06, 0.45)), 300), s)[:int(d * R)], 0.002, d * 0.85, 0.12)))
    out['drill'] = [done(room(hard(mix((timer(1.0, 0.42), -4), (k('punch', 1.1, 0.5), 0), (k('bolt'), -5), (sub(0.3, 120, 50), -4))), 0.8, -15))]; out['drillend'] = [done(room(hard(mix((timer(1.0, 0.11), -4), (timer(1.0, 0.11), -4, 0.17), (timer(0.8, 0.42), -3, 0.34), (k('punch', 0.95, 0.8), 0, 0.34), (k('slam', 0.95), -4, 0.34), (sub(0.4, 115, 42), -3, 0.34))), 0.8, -15))]
    return out
def menu():
    """Small switches under a glove: dry, exact, with a little weight when something is chosen."""
    out = {}
    out['hover'] = [done(mono(mix((k('tick'), 0), (k('tock', 1.5), -7))), 0.9, 1)]
    out['select'] = [done(mix((k('snap'), 0), (k('tock', 0.8), -2), (k('drop', 1.6, 0.18), -3), (k('bolt', 1.2), -7)))]
    out['back'] = [done(mix((k('snap', 0.8), -2), (k('tock', 0.6), 0), (sub(0.09, 130, 70, 0.015), -6)))]
    out['toggle'] = [done(mix((k('tick', 0.9), -2), (k('snap', 1.1, 0.08), 0, 0.035)))]
    dull = lp(mix((k('bolt', 0.75), 0), (voice(note(1, -1), 0.1, 1200, 0.6), -2), (sub(0.1, 110, 60, 0.02), -3)), 2600); out['nope'] = [done(mix((dull, 0), (dull, -1, 0.115)))]
    out['open'] = [done(room(mix((swish(0.35, 1.2), -5), (k('bolt'), 0, 0.13), (k('drop', 1.2, 0.35), -2, 0.13), (k('gears', 1.5, 0.2), -9, 0.02)), 0.5, -17))]
    return out
