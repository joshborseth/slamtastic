"""The announcer: lines spoken by Kokoro (Apache-2.0) on this machine, then sent through a radio that is worth listening to.
voice.py <folder with the model> <out folder>, run with kokoro-onnx, numpy, scipy and soundfile."""
import os, sys
from dsp import *
# Several ways to say what is said often, so it stays alive.
LINES = {
    'lockdown': ['Lockdown. Hold the zone.'], 'fuse': ['Fuse. One life, one bomb.'], 'dunk': ['Dunk. Get the core through their ring.'], 'range': ['The range is yours.'],
    'ready': ['Get ready.', 'Stand by.'], 'go': ['Go, go, go!', 'Move out!', 'Go! Take them down!'], 'warm': ['Waiting for the other team. Warm up.'],
    'zone_ours': ['We have the zone.', 'Zone secured.', 'The zone is ours. Hold it.'], 'zone_theirs': ['They have the zone.', 'We lost the zone.', 'Zone lost. Take it back!'], 'zone_fight': ['Zone contested!', 'They are in the zone!'], 'zone_new': ['New zone. Move!', 'The zone is moving. Go!'],
    'attack': ['Plant the bomb.', 'You are attacking. Get that bomb down.'], 'defend': ['Defend the sites.', 'You are defending. Hold them off.'], 'bomb_ours': ['We have the bomb.'], 'bomb_down': ['The bomb is down.', 'Bomb dropped. Pick it up!'], 'bomb_set': ['Bomb planted!', 'The bomb is live!'], 'bomb_safe': ['Bomb defused.', 'Bomb is safe.'], 'bomb_boom': ['Site destroyed.'],
    'core_ours': ['We have the core.', 'Core is ours. Go!'], 'core_theirs': ['They have the core!', 'They took the core. Stop them!'], 'core_loose': ['The core is loose!', 'Loose core!'], 'core_home': ['The core is back.'],
    'dunk_ours': ['Dunk! Two points!', 'Slammed it! Two points!'], 'throw_ours': ['It is in! One point.', 'One point for us!'], 'dunk_theirs': ['They dunked it.', 'Two points for them.'], 'throw_theirs': ['They scored.'],
    'lead': ['We take the lead.', 'We are in front.'], 'behind': ['We lost the lead.', 'We are behind.'], 'tied': ['All tied up.', 'It is even.'], 'match_ours': ['Match point. Finish it.'], 'match_theirs': ['They are at match point.'], 'soon': ['Thirty seconds left!'], 'overtime': ['Overtime. Next point wins.'],
    'round_win': ['Round won.', 'We take the round.'], 'round_lose': ['Round lost.', 'They take the round.'], 'win': ['Victory!', 'Victory! Outstanding!'], 'lose': ['Defeat.', 'We lost this one.'], 'draw': ['A draw.'], 'last': ['You are the last one standing.', 'It is all on you.'], 'last_enemy': ['One enemy left.'],
    'double': ['Double kill!'], 'triple': ['Triple kill!'], 'quad': ['Quad kill!'], 'wipe': ['You wiped them all out!'], 'streak5': ['Five in a row!'], 'streak10': ['Ten in a row! Unstoppable!'], 'streak15': ['Fifteen! Nobody can touch you!'], 'found': ['Match found.'],
    'final_kill': ['Final kill.'], 'first_blood': ['First blood!'], 'payback': ['Payback.'], 'clutch': ['Clutch! Unbelievable!'], 'long_shot': ['Long shot!'], 'rope': ['Straight off the rope!', 'Taken from the rope!'], 'skeet': ['Out of the sky!', 'Shot down!'], 'stop': ['Streak ended.', 'You shut them down.'], 'headshot': ['Headshot!'], 'drill_go': ['Course is live. Go!'], 'drill_done': ['Course clear.'], 'drill_best': ['New best time!'], 'storm': ['Storm coming in.'], 'minute': ['One minute left.'], 'ten': ['Ten seconds!'],
    'team': ['Team Deathmatch. Take them down.', 'Team Deathmatch. Every kill counts.'], 'ten_ours': ['Ten to go. Keep at it!', 'Ten more and it is ours.'], 'ten_theirs': ['They need ten more. Stop them!', 'Ten more and they have it.'],
    'last_ours': ['One more kill. Finish it!', 'One more wins it!'], 'last_theirs': ['They need one more. Stay alive!', 'One more kill and they win.'], 'overtime_kill': ['Overtime. Next kill wins.'], 'turned': ['Sides have changed. Watch your back.', 'They are coming from the other end!'],
}
def radio(x, seed, burst, click):
    """Full and close in the middle, with a small speaker shouting along at the edges."""
    x = norm(hp(x, 95, 4)); x = bell(shelf(x, 160, 2.5, False), 380, -3, 0.9); x = press(x, -26, 3.5, 0.004, 0.09); x = norm(x); body_ = shelf(bell(drive(x, 1.4), 2900, 3.5, 0.9), 7000, 1.5)
    small = norm(bp(drive(norm(bp(x, 420, 3600, 4)), 5), 380, 4200, 4)); y = mix((norm(body_), 0), (small, -8), n=len(x) + int(0.24 * R))
    # Shoulders of the same speech, a blink later, as if from a wall of speakers.
    h = np.random.default_rng(seed).standard_normal((int(0.16 * R), 1)) * env(int(0.16 * R), 0.003, 0, 0.2); wet = norm(hp(signal.fftconvolve(y, h)[:len(y)], 300)); y = press(norm(mix((y, 0), (lp(wet, 5200), -19))), -14, 3, 0.003, 0.08)
    y = mix((norm(y), 0, 0.05), (click, -21), (fade(burst, 0.002, 0.03), -24, 0.0), (fade(burst[int(0.1 * R):], 0.004, 0.05), -21, 0.05 + len(x) / R + 0.02)); return limit(norm(y) * 1.35, 0.95)
def voice(where):
    from kokoro_onnx import Kokoro
    k = Kokoro(f'{where}/kokoro-v1.0.int8.onnx', f'{where}/voices-v1.0.bin'); who = k.get_voice_style('am_fenrir') * .55 + k.get_voice_style('am_onyx') * .45; out = {}
    hiss = mono(take(['Cobra MicroTalk,Radio Communication,End'], 4.72, 0.3)); burst = norm(hp(hiss, 400)); click = norm(hp(mono(take(['vintage_radio_button'], 0.065, 0.12)), 300))
    for name, says in LINES.items():
        for i, line in enumerate(says):
            x, r = k.create(line, voice=who, speed=1.14 if line.endswith('!') else 1.08, lang='en-us'); x = signal.resample_poly(np.asarray(x, float), R, r)[:, None]
            m = np.abs(x[:, 0]); on = np.nonzero(m > 0.03 * m.max())[0]; x = fade(x[max(0, on[0] - 480):on[-1] + 2400], 0.004, 0.03)
            out.setdefault(f'v_{name}', []).append(radio(rate(x, 0.975), len(out) + i, burst, click))
    return out
if __name__ == '__main__':
    from pack import pack
    pack(os.path.join(sys.argv[2], 'voice.pack'), voice(os.path.expanduser(sys.argv[1])), rates={'': 44})
