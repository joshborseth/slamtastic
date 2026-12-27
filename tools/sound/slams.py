"""The kit that every signal of a match is built from: steel that slams, steel that clacks, a blade that gleams, a push in the chest, and one dark voice that can say a note.
Nothing here is an instrument one could name. Each piece begins at once, says one thing and is gone."""
from dsp import *
from foley import cut, shaped
import functools
W = lambda *a, **k: norm(wide(cut(*a, **k)))
def bit(x, dur, hold=0.02): x = x[:int(dur * R)]; return x * env(len(x), 0, hold, dur * 1.1)
@functools.lru_cache(None)
def _raw(name):
    at = {'punch': (['3 Fast Hit Trailer'], 0.165, 1.4), 'slam': (['IMPACT METAL Short Slam'], 0.095, 0.6), 'rip': (['IMPACT METAL Scratchy'], 0.205, 0.38), 'fist': (['IMPACT DARK Epic Punch'], 0.4, 0.85), 'tight': (['Impacts_063'], 0.545, 1.1), 'crush': (['Impacts_082'], 0.42, 1.0),
          'big': (['6 Big Metal Hit'], 0, 3.6), 'steel': (['BC0258_cinematic_metal_impact_069'], 0, 1.5), 'drop': (['modern_cinematic_impact_percussion_009'], 0, 1.1), 'boom': (['modern_cinematic_impact_boom_003'], 0, 2.4), 'ruin': (['Ruin B'], 0, 3), 'gate': (['Exterior Metal Door Gate Bolt Latch 7'], 0.036, 0.7), 'foot': (['Robot_Footstep_Metallic_Large'], 0, 0.6),
          'clack': (['StartSelect,UI,set57'], 0.09, 0.2), 'snap': (['StartSelect,UI,set57'], 0.138, 0.16), 'bolt': (['industrial_lever_switch_small_003'], 0.112, 0.16), 'lever': (['industrial_lever_switch_014'], 0.25, 0.6), 'gears': (['SCIMech_Sci-Fi Reload 03'], 0.03, 0.62), 'tock': (['UI_Select_Plastic_05'], 0.2, 0.042), 'tick': (['tiny_gears_small_mechanism_click_complex_011'], 0.053, 0.06), 'gleam': (['Sword Ring Scrape Gleam 02'], 0, 2.5)}[name]
    x = W(at[0], at[1], at[2], 0.0004, 0.5); return x if name == 'clack' else starts(x, 0.08)
def k(name, speed=1.0, dur=None):
    """A piece of the kit, faster or slower, cut short if need be."""
    x = norm(rate(_raw(name), speed)); return x if dur is None else norm(bit(x, dur))
def shine(speed=1.0, dur=0.6):
    """The edge of a blade that catches the light: only the ring of it, high and clean."""
    x = lp(hp(k('gleam', speed), 1900, 4), 9000); return norm(x[:int(dur * R)] * env(int(dur * R), 0.0005, dur * 0.12, dur * 1.25))
def suck(dur=0.2, speed=1.0):
    """Air that is pulled in and stops dead where the blow falls."""
    n = dur * speed; x = rate(take(['Effective Trailer Risers', 'Riser 088'], 1.995 - n, n), speed); return norm(x * (np.linspace(0, 1, len(x)) ** 1.6)[:, None])
def swish(dur=0.5, speed=1.0): x = rate(W(['Pure SciFi-Whoosh Fast 03'], 0.62 - 0.55 * dur * speed, dur * speed, 0.03, 0.5), speed); return fade(norm(x), 0.04, dur * 0.45)
def voice(f, dur=0.35, dark=3600, hold=0.3):
    """The voice of the match: a trailer braam pulled up to a note and cut to a stab, on the deep tone of a heavy switch."""
    a = rate(take(['Braam 029'], 0.02, dur * f / 98 + 0.05), f / 98)[:int(dur * R)]; b = rate(take(['Select_heavy_complex'], 0.25, dur * f / 196 + 0.05), f / 196)[:int(dur * R)]; n = min(len(a), len(b))
    x = mix((norm(hp(wide(a[:n]), f * 0.7)), 0), (norm(lp(wide(b[:n]), 5000)), -1)); return norm(lp(drive(norm(x), 1.8), dark)) * env(n, 0.002, dur * hold, dur * 1.3)
@functools.lru_cache(None)
def _alarm(): return lp(hp(mono(take(['Utilities-Mine or System activation'], 1.332, 0.112)), 700), 8000, 6)
def pip(speed, d):
    """The beep of a charge that has been armed."""
    x = drive(norm(rate(_alarm(), speed)), 2.2)[:int(d * R)]; return norm(fade(x, 0.0015, 0.2 * secs(x)))
def sub(dur=0.35, a=120, b=48, drop=0.05): return thump(dur, a, b, drop, dur)
@functools.lru_cache(None)
def _hall(size, seed): n = int(size * 2.2 * R); h = np.random.default_rng(seed).standard_normal((n, 2)) * env(n, 0.004, 0, size * 2.2); return lp(hp(h, 220), 3600)
def room(x, size=0.5, wet=-14, seed=3):
    """A little of a big dark hangar."""
    h = _hall(size, seed); y = np.stack([signal.fftconvolve(wide(x)[:, c], h[:, c]) for c in (0, 1)], 1); return mix((wide(x), 0), (norm(y) * peak(x), wet))
def done(x, top=0.95, lift=1.25): return limit(norm(ends(x)) * lift, top)
def hard(x, by=2.5, thr=-14): return press(norm(x), thr, by, 0.004, 0.07)
