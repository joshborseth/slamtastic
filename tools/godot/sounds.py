#!/usr/bin/env python3
"""Unpacks the sounds of the browser game for Godot:  python3 tools/godot/sounds.py [--force]
Reads public/sound/*.pack (see tools/sound/pack.py for how they are made) and writes godot/audio/packs/<pack>/<name>.<take>.wav for what is short and
<name>.ogg (Vorbis) for what is long, for Godot knows no Opus. Needs only python3 and ffmpeg. Does nothing when nothing has changed, and only what has
changed otherwise. The files are never committed: the licence of most effects forbids passing them on loose. What is committed is the list of them,
godot/audio/index.json, which the game reads for how loud each one is: {name: {"pack", "takes": [[loud, secs, loop], ...]}} or {name: {"pack", "long": [loud, secs]}}.
What the announcer says has its "words" beside it, take by take, from client/sound/lines.json.
`loud` is in LUFS and is that of the file as it lies there.

Two traps: every Opus file begins with 312 samples that are no part of it and does not say so, and loops and long pieces carry 0.12 s too much in front (loops behind as well)."""
import concurrent.futures as cf, hashlib, json, os, re, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FROM, TO, INDEX = (os.path.join(ROOT, *p) for p in (('public', 'sound'), ('godot', 'audio', 'packs'), ('godot', 'audio', 'index.json')))
RATE, AHEAD, LEAD = 48000, 312, 0.12
# As floats some takes go above 1 (the worst by 4 dB), which 16 bits would cut off. So everything is turned down by this much, and the index says so.
DOWN = 4.2
# Raised when what this script writes changes.
VERSION = 4
# What the port does without, by pack: five guns, the core of an Overload, pumps and belts, the winners' stage, sounds of ranked play.
WITHOUT = {
    'guns': r'^(anvil|breaker|mauler|kestrel|stiletto)', 'moves': r'^(wade|splash)$',
    'game': r'^(pump|shell$|hull$|coveropen|covershut|belt|box|inspect|knifespin|holster|cheer_|laugh_|clap|plates|drill|found|space_|hurt_f|die_f|effort_f|streak|stage|replay|slow|goal|toss|objective|pool|hint|final$)',
    'gear': r'^(stick|arm|stim|smokepop|gas)$', 'van': r'_(overload|core_|last_run|goal_|final_kill)', 'odds': r'^(creak|drip|bell)$',
}
# The voice of the menus has what is said of a whole series.
ONLY = {'voice': r'^v_(map_won|map_lost|series_won|series_lost|paused|resumed|found)$'}
PACKS = ['guns', 'moves', 'game', 'gear', 'van', 'forge', 'iron', 'odds', 'theme', 'score', 'menu', 'voice']
# One ffmpeg takes so many sounds at once: starting it takes longer than unpacking one.
AT_ONCE = 24
# How Godot takes them in: as they are. Its own default would squeeze them a second time.
TAKEN = '[remap]\n\nimporter="wav"\ntype="AudioStreamWAV"\n\n[deps]\n\nsource_file="{res}"\n\n[params]\n\nforce/8_bit=false\nforce/mono=false\nforce/max_rate=false\nforce/max_rate_hz=44100\nedit/trim=false\nedit/normalize=false\nedit/loop_mode=0\nedit/loop_begin=0\nedit/loop_end=-1\ncompress/mode=0\n'


def read(pack):
    path = os.path.join(FROM, pack + '.pack')
    with open(path, 'rb') as f:
        b = f.read()
    head = 4 + int.from_bytes(b[:4], 'little')
    names = {n: x for n, x in json.loads(b[4:head]).items() if not re.search(WITHOUT.get(pack, r'^$'), n) and re.search(ONLY.get(pack, ''), n)}
    return path, head, names, hashlib.sha256(b + repr((VERSION, sorted(names), DOWN)).encode()).hexdigest()


def part(path, head, at, size):
    return ['-f', 'ogg', '-i', f'subfile,,start,{head + at},end,{head + at + size},,:{path}']


def ffmpeg(args):
    p = subprocess.run(['ffmpeg', '-v', 'error', '-nostdin', '-y', '-threads', '1', '-filter_complex_threads', '1', *args], capture_output=True, text=True)
    if p.returncode:
        raise SystemExit('sounds.py: ffmpeg says: ' + p.stderr.strip()[-600:])


def shorts(path, head, jobs):
    """Each job is a take: where to, at, size, and how many samples of it from which one on."""
    ins, cuts, outs = [], [], []
    for i, (out, at, size, first, count) in enumerate(jobs):
        ins += part(path, head, at, size)
        cuts.append(f'[{i}:a]aresample={RATE},atrim=start_sample={first}:end_sample={first + count},asetpts=N/SR/TB,volume=-{DOWN}dB[o{i}]')
        outs += ['-map', f'[o{i}]', '-c:a', 'pcm_s16le', '-bitexact', out]
    ffmpeg([*ins, '-filter_complex', ';'.join(cuts), *outs])


def long(path, head, out, x):
    """Joins the pieces again. Each begins `LEAD` before its time."""
    n, whole, skip, ins, cuts = len(x['pieces']), round(x['secs'] * RATE), AHEAD + round(LEAD * RATE), [], []
    at = [round(i * whole / n) for i in range(n + 1)]
    for i, (a, size) in enumerate(x['pieces']):
        ins += part(path, head, a, size)
        cuts.append(f'[{i}:a]aresample={RATE},atrim=start_sample={skip}:end_sample={skip + at[i + 1] - at[i]},asetpts=N/SR/TB[p{i}]')
    join = ''.join(f'[p{i}]' for i in range(n)) + f'concat=n={n}:v=0:a=1,volume=-{DOWN}dB[o]'
    ffmpeg([*ins, '-filter_complex', ';'.join([*cuts, join]), '-map', '[o]', '-c:a', 'libvorbis', '-q:a', '6', '-bitexact', out])


def main():
    force, index, work, stamps = '--force' in sys.argv, {}, [], []
    for pack in PACKS:
        path, head, names, now = read(pack)
        folder, short, want = os.path.join(TO, pack), [], set()
        stamp = os.path.join(TO, f'.{pack}.stamp')
        for name, x in names.items():
            if isinstance(x, dict):
                out = os.path.join(folder, name + '.ogg')
                want.add(out)
                index[name] = {'pack': pack, 'long': [round(x['loud'] - DOWN, 1), round(x['secs'], 5)]}
                work.append((pack, long, (path, head, out, x)))
                continue
            index[name] = {'pack': pack, 'takes': []}
            for i, (at, size, loud, secs, *lead) in enumerate(x):
                out = os.path.join(folder, f'{name}.{i}.wav')
                want.add(out)
                first = AHEAD + round(lead[0] * RATE if lead else 0)
                index[name]['takes'].append([round(loud - DOWN, 1), secs, bool(lead)])
                short.append((out, at, size, first, max(1, round(secs * RATE))))
        if not force and os.path.exists(stamp) and open(stamp).read() == now and all(os.path.exists(f) for f in want):
            work = [w for w in work if w[0] != pack]
            continue
        os.makedirs(folder, exist_ok=True)
        # What is no longer wanted goes, with what Godot wrote beside it.
        for f in os.listdir(folder):
            full = os.path.join(folder, f)
            if full.removesuffix('.import') not in want:
                os.remove(full)
        for out in want:
            if out.endswith('.wav') and not os.path.exists(out + '.import'):
                with open(out + '.import', 'w') as f:
                    f.write(TAKEN.format(res='res://' + os.path.relpath(out, os.path.join(ROOT, 'godot')).replace(os.sep, '/')))
        work += [(pack, shorts, (path, head, short[i:i + AT_ONCE])) for i in range(0, len(short), AT_ONCE)]
        stamps.append((stamp, now))
    with cf.ThreadPoolExecutor(min(8, os.cpu_count() or 1)) as ex:
        list(ex.map(lambda w: w[1](*w[2]), work))
    for stamp, now in stamps:
        with open(stamp, 'w') as f:
            f.write(now)
    with open(os.path.join(ROOT, 'client', 'sound', 'lines.json')) as f:
        lines = json.load(f)
    for name, x in index.items():
        if x['pack'] in ('van', 'voice'):
            x['words'] = {**lines['match'], **lines['menu']}[name.split('_', 1)[1]]
    text = '{\n' + ',\n'.join(f'{json.dumps(n)}: {json.dumps(x, separators=(",", ":"))}' for n, x in sorted(index.items())) + '\n}\n'
    if not os.path.exists(INDEX) or open(INDEX).read() != text:
        with open(INDEX, 'w') as f:
            f.write(text)
    print(f'sounds: {len(index)} names, {len(stamps)} of {len(PACKS)} packs unpacked anew' if stamps else f'sounds: {len(index)} names, nothing to do')


if __name__ == '__main__':
    main()
