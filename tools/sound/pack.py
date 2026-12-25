"""Builds the sounds and packs them: pack.py <out folder> <pack>...
Packs: menu and theme, game and score (every match), and coast reef storm iron docks forge field, of which each map takes what it needs.
A pack is one file: four bytes with the length of an index, the index as JSON, then every sound as Ogg Opus. The index says for each name where its
takes lie, how loud they are and, for loops, how much of them runs on past both ends so the seam stays clean."""
import concurrent.futures as cf, json, os, subprocess, sys
from again import again, whole
from dsp import *

def opus(x, kbps):
    p = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(R), '-ac', str(x.shape[1]), '-i', '-', '-map_metadata', '-1', '-fflags', '+bitexact', '-c:a', 'libopus', '-b:a', f'{kbps}k', '-vbr', 'on', '-compression_level', '10', '-f', 'ogg', '-'], input=x.astype('<f4').tobytes(), capture_output=True, check=True); return whole(p.stdout)
def tidy(x):
    """Nothing after the last thing one could hear, and no click at the end."""
    m = np.abs(x).max(1); top = m.max(); k = np.nonzero(m > top * 0.0016)[0]; x = x[:min(len(x), k[-1] + int(0.02 * R))]; return ends(x)
RUN = 0.12
def pack(path, sounds, loops=(), rates=None):
    jobs = []
    for name, takes in sounds.items():
        kb = next((v for k, v in (rates or {}).items() if name.startswith(k)), 72)
        for x in takes:
            if not np.isfinite(x).all(): raise SystemExit(f'{name} is broken')
            if name in loops: w = int(RUN * R); y = np.vstack([x[-w:], x, x[:w]]); jobs.append((name, y, kb, lufs(x), len(x) / R, True))
            else: y = tidy(x); jobs.append((name, y, kb, loudest(y), len(y) / R, False))
    with cf.ThreadPoolExecutor(8) as ex: data = list(ex.map(lambda j: opus(j[1], j[2] * j[1].shape[1] * (0.8 if j[1].shape[1] == 2 else 1)), jobs))
    index, at = {}, 0
    for (name, _, _, loud, secs_, lp_), b in zip(jobs, data):
        index.setdefault(name, []).append([at, len(b), round(loud, 1), round(secs_, 5)] + ([RUN] if lp_ else [])); at += len(b)
    j = json.dumps(index, separators=(',', ':')).encode()
    with open(path, 'wb') as f: f.write(len(j).to_bytes(4, 'little')); f.write(j); [f.write(b) for b in data]
    size = {}; [size.__setitem__(j_[0], size.get(j_[0], 0) + len(b)) for j_, b in zip(jobs, data)]
    print(f'{os.path.basename(path)}: {os.path.getsize(path) / 1024:.0f} KB, {len(jobs)} takes, {sum(j_[4] for j_ in jobs):.0f} s; heaviest', ', '.join(f'{k} {v // 1024}' for k, v in sorted(size.items(), key=lambda q: -q[1])[:8]))
    again(path)

def game():
    import guns, foley, cues, spaces, vox, places
    s = {**guns.build(), **foley.feet(), **foley.body(), **foley.hands(), **foley.hits(), **foley.bangs(), **cues.match_cues(), **vox.vox(), **places.cloth(), **spaces.build()}
    return dict(sounds=s, loops={'jet', 'zip', 'whizair'}, rates={'tail': 48, 'space': 56, 'brass': 48, 'step': 56, 'blastfar': 48, **{v: 48 for v in ('hurt_', 'die_', 'effort_', 'cheer_', 'laugh_')}, **{g: 72 for g in guns.GUNS}})
def place(name):
    import places
    return dict(sounds=getattr(places, name)(), loops=places.LOOPS, rates={'thunder': 48, 'drip': 44, 'horn': 40, 'lamp': 40, 'roof': 44, '': 56})
def theme():
    import score
    return dict(sounds={'theme': [score.theme()]}, loops={'theme'}, rates={'': 60})
def score():
    import score as s
    war = s.war(); return dict(sounds={**{k: [v] for k, v in war.items()}, 'win': [s.triumph()], 'lose': [s.gloom()], 'heroes': [s.heroes()], 'fallen': [s.fallen()], 'last_kill': [s.last_kill()], 'round_won': [s.round_won()], 'round_lost': [s.round_lost()]}, loops=set(war), rates={'war_low': 32, '': 56})
def menu():
    import cues
    return dict(sounds=cues.menu(), rates={'': 72})
if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    for name in sys.argv[2:]: pack(os.path.join(out, f'{name}.pack'), **(globals()[name]() if name in ('menu', 'theme', 'game', 'score') else place(name)))
    print('from:', '; '.join(f'{k} ({len(v)})' for k, v in sorted(USED.items())))
