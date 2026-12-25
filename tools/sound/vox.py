"""Soldiers have voices: hurt, dying, straining, cheering and laughing. `_m` and `_f` go by the face; how high each one speaks is up to the game."""
from dsp import *
def pieces(x, floor=0.04, gap=0.18, least=0.12):
    """Where each cry of a long take begins and how long it is, in seconds."""
    m = np.abs(hp(mono(x), 90))[:, 0]; w = R // 100; e = m[:len(m) // w * w].reshape(-1, w).max(1); on = e > floor * e.max(); out = []; i = 0
    while i < len(on):
        j = i; quiet = 0
        while on[i] and j < len(on) and quiet < gap * 100: quiet = 0 if on[j] else quiet + 1; j += 1
        if (j - quiet - i) * 0.01 > least: out.append((i * 0.01, (j - quiet - i) * 0.01))
        i = max(j, i + 1)
    return out
def cry(x, longest=2.0, down=1.0):
    """One voice like the next: close, a little pressed, behind a collar and a strap."""
    a, d = max(pieces(x, 0.05), key=lambda p: p[1]); x = mono(x)[int(max(0, a - 0.006) * R):int((a + min(d, longest) + 0.04) * R)]; x = rate(x, down)
    x = norm(press(norm(hp(x, 110, 4)), -22, 3, 0.003, 0.08)); x = bell(shelf(lp(x, 9500), 220, -3, False), 2600, 2, 0.8); return limit(fade(norm(x) * 1.15, 0.002, 0.09 if d <= longest else 0.45), 0.95)
def vox():
    P = lambda *names, down=0.95: [cry(take([f'yelling sounds/{n}.wav']), down=down) for n in names]; B = lambda *names: [cry(take([f'baradari/player/{n}.wav']), down=0.9) for n in names]; one = lambda words, **k: cry(take(words), **k)
    def some(words, which, **k): x = take(words); ps = pieces(x); return [cry(x[int(max(0, ps[i][0] - 0.05) * R):int((sum(ps[i]) + 0.08) * R)], **k) for i in which]
    hit, leap, shout = ['Female 1 - Grunt'], ['Female 3 - Grunt'], ['Male 2 - Grunt - Battle']; out = {}
    out['hurt_m'] = P('1yell7', '1yell6', '1yell16', '3yell3', '3yell4', '3grunt1', '2yell1', '1yell2', 'yell13') + B('pain1', 'pain5') + [one(['EMOTE Joshua'])]
    out['hurt_f'] = some(hit, (0, 1, 3, 5, 9, 12, 16, 20))
    out['die_m'] = P('3yell15', '3yell8', '3yell11', '3yell7', 'yell8', 'yell1', 'yell4', '2yell4', '2yell11', down=0.93) + B('die1', 'die2')
    out['die_f'] = [one(['female_hurt_grunts'] , down=0.96)] + some(['female_hurt_grunts'], (0, 4, 5, 6), down=0.96) + [one(['VO_001_Female_Pain']), one(['Female Scream in Pain'])]
    out['effort_m'] = P('1yell9', '1yell14', '1yell15', '3grunt4', '3grunt5'); out['effort_f'] = some(leap, (4, 8, 13, 17, 21))
    out['cheer_m'] = some(shout, (1, 3, 7, 10), longest=1.7, down=0.93); out['cheer_f'] = [one(['Female Warrior 3'])] + some(leap, (10, 36))
    out['laugh_m'] = [one(['half hearted male']), one(['Joyful male laughter'], longest=1.9)] + some(['half hearted male'], (4,)); out['laugh_f'] = [one(['VO_001_Female_Laugh'])]
    slap = starts(mono(take(['Face Slap Hard 04'], 0, 0.25))); out['clap'] = [limit(norm(mix((norm(hp(rate(slap, k), 350)), 0), (norm(bp(noise(0.09, i), 800, 3600)) * env(int(0.09 * R), 0.0004, 0.004, 0.09), -7))), 0.95) for i, k in enumerate((0.92, 1.0, 1.1))]
    return out
