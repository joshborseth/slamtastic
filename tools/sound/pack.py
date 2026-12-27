"""Builds the sounds and packs them: pack.py <out folder> <pack>...
Packs: menu, theme and night (the other menu theme), then what every match needs: moves (feet and bodies), guns, hush (the same with a suppressor), game (hands, hits and what the match says without words) and score, and coast reef storm iron docks forge field, of which each map takes what it needs.
A pack is one file: four bytes with the length of an index, the index as JSON, then every sound as Ogg Opus. The index says for each name where its
takes lie, how loud they are and, for loops, how much of them runs on past both ends so the seam stays clean. What is long is cut into pieces of a few
seconds, each a file of its own that begins a little early, so the page can fetch them one after another out of memory instead of holding all of it unpacked."""
import concurrent.futures as cf, json, os, subprocess, sys
from again import again, whole
from dsp import *

def opus(x, kbps):
    p = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(R), '-ac', str(x.shape[1]), '-i', '-', '-map_metadata', '-1', '-fflags', '+bitexact', '-c:a', 'libopus', '-b:a', f'{kbps}k', '-vbr', 'on', '-compression_level', '10', '-f', 'ogg', '-'], input=x.astype('<f4').tobytes(), capture_output=True, check=True); return whole(p.stdout)
def tidy(x):
    """Nothing after the last thing one could hear, and no click at the end."""
    m = np.abs(x).max(1); top = m.max(); k = np.nonzero(m > top * 0.0016)[0]; x = x[:min(len(x), k[-1] + int(0.02 * R))]; return ends(x)
RUN, PIECE = 0.12, 4
def pieces(x, loop):
    """Every piece begins `RUN` before its time, for a decoder needs that long to find its feet, and none is longer than the others by more than a sample."""
    n, w = max(1, round(len(x) / R / PIECE)), int(RUN * R); y = np.vstack([x[-w:] if loop else np.zeros((w, x.shape[1])), x, x[:w] if loop else np.zeros((w, x.shape[1]))])
    return [y[round(i * len(x) / n):round((i + 1) * len(x) / n) + w + w // 6] for i in range(n)]
def pack(path, sounds, loops=(), rates=None, long=()):
    jobs, index = [], {}
    for name, takes in sounds.items():
        kb = next((v for k, v in (rates or {}).items() if name.startswith(k)), 72)
        for x in takes:
            if not np.isfinite(x).all(): raise SystemExit(f'{name} is broken')
            if name in long:
                loop = name in loops; x = x if loop else tidy(x); index[name] = {'loud': round(lufs(x) if loop else loudest(x), 1), 'secs': len(x) / R, 'pieces': []}
                jobs += [(name, y, kb, 0, len(y) / R, None) for y in pieces(x, loop)]; continue
            if name in loops: w = int(RUN * R); y = np.vstack([x[-w:], x, x[:w]]); jobs.append((name, y, kb, lufs(x), len(x) / R, True))
            else: y = tidy(x); jobs.append((name, y, kb, loudest(y), len(y) / R, False))
    with cf.ThreadPoolExecutor(8) as ex: data = list(ex.map(lambda j: opus(j[1], j[2] * j[1].shape[1] * (0.8 if j[1].shape[1] == 2 else 1)), jobs))
    at = 0
    for (name, _, _, loud, secs_, lp_), b in zip(jobs, data):
        if lp_ is None: index[name]['pieces'].append([at, len(b)])
        else: index.setdefault(name, []).append([at, len(b), round(loud, 1), round(secs_, 5)] + ([RUN] if lp_ else []))
        at += len(b)
    j = json.dumps(index, separators=(',', ':')).encode()
    with open(path, 'wb') as f: f.write(len(j).to_bytes(4, 'little')); f.write(j); [f.write(b) for b in data]
    size = {}; [size.__setitem__(j_[0], size.get(j_[0], 0) + len(b)) for j_, b in zip(jobs, data)]
    print(f'{os.path.basename(path)}: {os.path.getsize(path) / 1024:.0f} KB, {len(jobs)} takes, {sum(j_[4] for j_ in jobs):.0f} s; heaviest', ', '.join(f'{k} {v // 1024}' for k, v in sorted(size.items(), key=lambda q: -q[1])[:8]))
    again(path)

CRIES = {v: 48 for v in ('hurt_', 'die_', 'effort_', 'cheer_', 'laugh_')}
def guns():
    import guns as g
    return dict(sounds=g.build(), rates={'tail': 48, '': 72})
def moves():
    import foley
    return dict(sounds={**foley.feet(), **foley.body()}, rates={'step': 56, 'rattle': 48, '': 64})
def game():
    import foley, cues, spaces, vox, places
    s = {**foley.hands(), **foley.hits(), **foley.bangs(), **cues.match_cues(), **vox.vox(), **places.cloth(), **spaces.build()}
    return dict(sounds=s, rates={'space': 56, 'brass': 48, 'blastfar': 48, **CRIES})
def gear():
    import gear as g
    return dict(sounds={**g.gear(), **g.marks()}, loops={'gas', 'ringing'}, rates={'ringing': 24, '': 60})
def hush():
    import guns
    return dict(sounds=guns.hushed(), rates={'': 60})
def place(name):
    import places
    return dict(sounds=getattr(places, name)(), loops=places.LOOPS, long=places.BEDS, rates={'thunder': 40, 'drip': 40, 'horn': 36, 'lamp': 36, 'roof': 36, '': 44})
def theme():
    import score
    return dict(sounds={'theme': [score.theme()]}, loops={'theme'}, long={'theme'}, rates={'': 48})
def score():
    import score as s
    war = s.war(); all_ = {**{k: [v] for k, v in war.items()}, 'win': [s.triumph()], 'lose': [s.gloom()], 'heroes': [s.heroes()], 'fallen': [s.fallen()], 'last_kill': [s.last_kill()], 'round_won': [s.round_won()], 'round_lost': [s.round_lost()]}; return dict(sounds=all_, loops=set(war), long=set(all_), rates={'war_low': 28, '': 44})
def night():
    import night as n
    return dict(sounds={'late_watch': [n.late_watch()]}, loops={'late_watch'}, long={'late_watch'}, rates={'': 48})
def menu():
    import cues
    return dict(sounds=cues.menu(), rates={'': 72})
if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    for name in sys.argv[2:]: pack(os.path.join(out, f'{name}.pack'), **(globals()[name]() if name in ('menu', 'theme', 'night', 'guns', 'moves', 'gear', 'game', 'score', 'hush') else place(name)))
    print('from:', '; '.join(f'{k} ({len(v)})' for k, v in sorted(USED.items())))
