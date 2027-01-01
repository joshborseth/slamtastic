#!/usr/bin/env python3
"""Plays whole matches over real connections and compares, step by step, what the server did with what every client was told and showed.
   python3 tools/godot/whole.py --mode snd [--clients 4] [--best 1] [--limit 6] [--minutes 5] [--bots 8] [--lag 80 --jitter 15 --loss 3] [--patience 900] [--out dir]
Unlike soak.sh, which looks at the end of a match, this looks at every step of it. godot/tests/whole/ has the referee, the server and the client it runs."""
import argparse, collections, json, os, random, re, subprocess, sys, time

here = os.path.dirname(os.path.abspath(__file__))
root = os.path.join(here, '../../godot')
a = argparse.ArgumentParser()
for name, kind, usual in [('mode', str, 'hp'), ('clients', int, 2), ('best', int, 1), ('limit', int, 0), ('minutes', int, 0), ('bots', int, 8), ('lag', float, 0), ('jitter', float, 0), ('loss', float, 0), ('patience', int, 900), ('skill', int, 2), ('out', str, ''), ('only', int, 0)]:
    a.add_argument('--' + name, type=kind, default=usual)
o = a.parse_args()
out = o.out or os.path.expanduser(f'~/.cache/slamtastic-godot/whole/{o.mode}')
os.makedirs(out, exist_ok=True)


def start(scene, notes, *args):
    env = dict(os.environ, SLAM_NOTES=f'{out}/{notes}.notes')
    return subprocess.Popen(['timeout', '-k', '5', str(o.patience), 'godot', '--headless', '--path', root, scene, '--', *map(str, args)], stdout=open(f'{out}/{notes}.log', 'w'), stderr=subprocess.STDOUT, env=env)


def notes(name):
    got = collections.defaultdict(list)
    for l in open(f'{out}/{name}.notes'):
        kind, _, rest = l.partition(' ')
        try:
            got[kind].append(json.loads(rest))
        except ValueError:
            got['TORN'].append(l)
    return got


bad = []


def play():
    port = random.randint(30000, 50000)
    more = [x for k in ('limit', 'minutes') if getattr(o, k) for x in (f'--{k}', getattr(o, k))]
    server = start('res://tests/whole/server.tscn', 'server', '--server', '--port', port, '--mode', o.mode, '--best', o.best, '--bots', o.bots, '--skill', o.skill, '--ready', 'all', *more)
    for _ in range(300):
        if 'server on port' in open(f'{out}/server.log').read():
            break
        time.sleep(0.2)
    line = [x for k in ('lag', 'jitter', 'loss') if getattr(o, k) for x in (f'--{k}', getattr(o, k))]
    folk = [start('res://tests/whole/client.tscn', f'client{n}', '--robot', '--tell', '--join', f'127.0.0.1:{port}', '--name', f'Robot{n}', '--people', o.clients, '--gun', [0, 1, 2, 1][n % 4], '--games', o.best, *line) for n in range(o.clients)]
    for n, p in enumerate(folk):
        if p.wait():
            bad.append(f'client {n} ended with {p.returncode}')
    time.sleep(1)
    server.terminate()
    server.wait()
    for name in ['server'] + [f'client{n}' for n in range(o.clients)]:
        for l in open(f'{out}/{name}.log'):
            if re.search(r'SCRIPT ERROR|Parse Error|^ERROR', l) and ' at exit' not in l:
                bad.append(f'{name}: {l.strip()}')


def compare():
    s = notes('server')
    at = {(t[0], t[1]): t[2:] for t in s['T']}
    for e in s['END']:
        print('match', json.dumps({k: e[k] for k in ('run', 'mode', 'score', 'limit', 'winner', 'overtime', 'tick', 'wrong', 'seen', 'back', 'back_seen', 'back_dead3', 'wins', 'next')}))
        for what, (n, first) in e['wrong'].items():
            bad.append(f'run {e["run"]}: {what}, {n} times, first {first}')
    if not s['END']:
        bad.append('no match was finished')
    if s['SKIPPED']:
        bad.append(f'steps nobody looked at: {s["SKIPPED"][:3]}')
    ends = {e['run']: e for e in s['END']}
    for n in range(o.clients):
        c = notes(f'client{n}')
        who = f'client {n}'
        # In the last step before the next game of a series is loaded our notebook of the server is already closed.
        other = [t for t in c['T'] if at.get((t[0], t[1]), at.get((t[0], t[1] - 1)) if t[2] == 3 else None) != t[2:]]
        if other:
            bad.append(f'{who}: {len(other)} of {len(c["T"])} steps not as on the server, first {other[0]} and {at.get((other[0][0], other[0][1]))}')
        for kind, key in (('K', lambda k: (k[0], k[2], k[3], k[4])), ('E', lambda e: (e[0], e[2], e[3], e[4], e[5]))):
            # The last second may still be on its way when everybody leaves.
            last = max((t[1] for t in c['T']), default=0)
            mine, theirs = collections.Counter(map(key, c[kind])), collections.Counter(map(key, s[kind]))
            for k in set(mine) | set(theirs):
                if mine[k] != theirs[k]:
                    bad.append(f'{who}: {"kill" if kind == "K" else "event"} {k} told {mine[k]} times, happened {theirs[k]} times')
        said = {(k[0], k[2], k[3], k[4]): [] for k in s['K']}
        for k in s['K']:
            said[(k[0], k[2], k[3], k[4])].append(k[1])
        late = []
        for k in c['K']:
            l = said.get((k[0], k[2], k[3], k[4]))
            if l:
                late.append(k[1] - l.pop(0))
        for e in c['END']:
            g = ends.get(e['run'])
            if g is None:
                bad.append(f'{who}: an end of a match the server did not end: {e["run"]}')
                continue
            if e['view'] != g['score'] + [g['winner']] or e['said']['score'] != g['score'] or e['said']['winner'] != g['winner']:
                bad.append(f'{who}: the end is {e["view"]} and {e["said"]["score"]}, on the server {g["score"]} {g["winner"]}')
            if e['table'] != g['table']:
                bad.append(f'{who}: the table is not the server\'s: {e["table"]} and {g["table"]}')
        if len(c['END']) != len(s['END']):
            bad.append(f'{who}: {len(c["END"])} ends for {len(s["END"])}')
        last = c['END'][-1] if c['END'] else {}
        print(who, len(c['T']), 'steps heard,', len(c['K']), 'kills, told', max(late, default=0), 'steps late at most, set right', last.get('fixes'), 'times,', last.get('far'), 'far, most', round(last.get('most', 0), 3), 'ping', last.get('ping'), 'rss', [m['rss'] // 1024 for m in c['MIN']][-3:])
    for m in s['MIN']:
        m['long'] = [len(m['long'])] + sorted(m['long'], key=lambda x: -x[1])[:3]
        print('minute', json.dumps({k: m[k] for k in ('rss', 'objects', 'nodes', 'orphans', 'run', 'phase', 'took', 'real', 'long')}))


if not o.only:
    play()
compare()
for b in bad[:40]:
    print('WRONG', b)
print(o.mode, 'wrong' if bad else 'ok')
sys.exit(1 if bad else 0)
