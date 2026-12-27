"""The announcers: lines spoken by Kokoro (Apache-2.0) on this machine, then sent through a radio that is worth listening to.
voice.py <folder with the model> <out folder> [pack], run with kokoro-onnx, numpy, scipy and soundfile.
Each side of a match has its own announcer, and only that one is loaded. A third pack is for the menus, the draft and the range.
Short, calm and never the same twice in a row where it is said often. What is said most is said in the fewest words."""
import functools, hashlib, json, os, sys
from dsp import *
KEPT = os.path.expanduser('~/.cache/slamtastic-voice/said')
# What is said, by name: the takes of each line in the order of the pack. The game reads the same file for its subtitles.
LINES = json.load(open(os.path.join(os.path.dirname(__file__), '../../client/sound/lines.json')))
MATCH, MENU, CREW = LINES['match'], LINES['menu'], LINES['crew']
# Who speaks: which voices are blended, how fast, and how far down the whole is tuned.
HE = ({'am_fenrir': .55, 'am_onyx': .45}, 1.08, 0.975); SHE = ({'af_bella': .55, 'af_kore': .45}, 1.08, 0.955)
WHO = {'voice': ('v', MENU, *HE), 'van': ('van', MATCH, *HE), 'red': ('red', MATCH, *SHE), 'crew_m': ('m', CREW, {'am_michael': .6, 'am_eric': .4}, 1.16, 1.0), 'crew_f': ('f', CREW, {'af_sarah': .6, 'af_nova': .4}, 1.16, 0.98)}
def radio(x, seed, burst, click):
    """Full and close in the middle, with a small speaker talking along at the edges."""
    x = norm(hp(x, 95, 4)); x = bell(shelf(x, 160, 2.5, False), 380, -3, 0.9); x = press(x, -26, 3.5, 0.004, 0.09); x = norm(x); body_ = shelf(bell(drive(x, 1.3), 2900, 3.5, 0.9), 7000, 1.5)
    small = norm(bp(drive(norm(bp(x, 420, 3600, 4)), 5), 380, 4200, 4)); y = mix((norm(body_), 0), (small, -9), n=len(x) + int(0.12 * R))
    # A little of the same speech a blink later, as if from a wall of speakers.
    h = np.random.default_rng(seed).standard_normal((int(0.12 * R), 1)) * env(int(0.12 * R), 0.003, 0, 0.12); wet = norm(hp(signal.fftconvolve(y, h)[:len(y)], 300)); y = press(norm(mix((y, 0), (lp(wet, 5200), -21))), -14, 3, 0.003, 0.08)
    y = mix((norm(y), 0, 0.03), (click, -21), (fade(burst[int(0.1 * R):int(0.17 * R)], 0.004, 0.03), -24, 0.03 + len(x) / R)); return limit(norm(y) * 1.35, 0.95)
def says(k, who, speed, tune, line):
    """One line as it was spoken, without the silence around it."""
    # The model takes its time, so what it has said once is kept beside it.
    kept = f'{KEPT}/{hashlib.sha1(repr((line, who, speed)).encode()).hexdigest()}.npy'
    if os.path.exists(kept): x, r = np.load(kept), 24000
    else: x, r = k().create(line, voice=sum(k().get_voice_style(n) * w for n, w in who.items()), speed=speed, lang='en-us'); assert r == 24000; os.makedirs(KEPT, exist_ok=True); np.save(kept, x)
    x = signal.resample_poly(np.asarray(x, float), R, r)[:, None]
    m = np.abs(x[:, 0]); on = np.nonzero(m > 0.03 * m.max())[0]; return rate(fade(x[max(0, on[0] - 480):on[-1] + 1900], 0.004, 0.03), tune)
def voice(k, pack):
    key, lines, who, speed, tune = WHO[pack]; hiss = mono(take(['Cobra MicroTalk,Radio Communication,End'], 4.72, 0.3)); burst = norm(hp(hiss, 400)); click = norm(hp(mono(take(['vintage_radio_button'], 0.065, 0.12)), 300)); out = {}
    for name, ways in lines.items(): out[f'{key}_{name}'] = [radio(says(k, who, speed, tune, w), len(out) + i, burst, click) for i, w in enumerate(ways)]
    return out
if __name__ == '__main__':
    from kokoro_onnx import Kokoro
    import onnxruntime as ort
    # Four threads that sleep while they wait: left to itself it takes every core of a machine that others use too.
    calm = ort.SessionOptions(); calm.intra_op_num_threads = 4; calm.add_session_config_entry('session.intra_op.allow_spinning', '0')
    from pack import pack
    where = os.path.expanduser(sys.argv[1]); k = functools.cache(lambda: Kokoro.from_session(ort.InferenceSession(f'{where}/kokoro-v1.0.int8.onnx', calm, providers=['CPUExecutionProvider']), f'{where}/voices-v1.0.bin'))
    for p in sys.argv[3:] or ('voice', 'van', 'red', 'crew'): pack(os.path.join(sys.argv[2], f'{p}.pack'), {n: x for q in WHO if q.split('_')[0] == p for n, x in voice(k, q).items()}, rates={'': 32})
