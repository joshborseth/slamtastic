"""Takes the hand-made first-person animations of bumstrum (CC BY 4.0, see CREDITS.md) and writes how hands, fingers and moving parts go:
public/arms/moves.bin. All sources share one skeleton with tools/arms.py.
  uv run --with numpy python3 -I tools/moves.py <folder with the .glb files> public/arms/moves.bin
Everything is told in the gun's own space, in metres, barrel to -z, so it can be laid onto other guns.
File: u32 length of the head, the head (JSON), then int16: for each move `n` frames of STRIDE numbers, then n2 frames of 96 (fingers, every second frame).
A frame: gun 6 | right hand 9 | left hand 9 | what the left hand carries 6 | bolt, slide or pump, cover, trigger. Turns are x y z of a quaternion with w >= 0."""
import glob, json, struct, sys
import numpy as np

SIZE, STEP = 0.0088, 10000  # metres in one of the artist's units, steps in a metre
TURN = np.diag([-1.0, 1.0, -1.0])  # their guns point the other way
DIGITS = ['thumb1', 'thumb2', 'thumb3', 'point1', 'point2', 'point3', 'middle1', 'middle2', 'middle3', 'palm', 'ring1', 'ring2', 'ring3', 'pink1', 'pink2', 'pink3']
# set: source, the moving parts [carried, bolt, slide or pump, cover, trigger], and its moves as [first, last] frame.
SETS = {
    'carbine': ('62977bb4', ['clip', 'handle', None, None, 'trigger'], {'reload': (10, 66), 'empty': (67, 133), 'raise': (141, 175), 'idle': (176, 204), 'melee': (204, 222)}),
    'rifle': ('b0b1bae4', ['mag', 'bolt', None, None, 'trigger'], {'reload': (98, 152), 'empty': (8, 97), 'raise': (160, 198), 'idle': (199, 221), 'melee': (222, 243)}),
    'smg': ('e77e2cd8', ['mag', 'bolt', None, None, 'trigger'], {'reload': (78, 131), 'empty': (6, 77), 'raise': (138, 178), 'idle': (179, 203), 'melee': (204, 221)}),
    'smg2': ('ea3dad74', ['clip', 'bolt', None, None, 'trigger'], {'reload': (81, 129), 'empty': (8, 81), 'raise': (136, 177), 'idle': (187, 211), 'melee': (214, 234)}),
    'sniper': ('b48999a2', ['clip', 'boltrear', None, None, 'trigger'], {'bolt': (10, 48), 'reload': (49, 97), 'raise': (105, 148), 'idle': (149, 179), 'melee': (180, 200)}),
    'pistol': ('b7c78c53', ['clip', None, 'slide', None, 'trigger'], {'reload': (99, 150), 'empty': (14, 85), 'raise': (158, 194), 'idle': (194, 220), 'melee': (221, 248)}),
    'shotgun': ('226237e0', ['slug', None, 'pump', 'lid', 'trigger'], {'pump': (13, 34), 'shell': (34, 88), 'raise': (96, 128), 'idle': (129, 159), 'melee': (160, 180)}),
    'lmg': ('c02dc666', ['mag', 'bolt', None, 'lid', 'trigger'], {'reload': (11, 183), 'raise': (190, 218), 'idle': (218, 248), 'melee': (250, 275)}),
    'knife': ('f3140db9', [None] * 5, {'idle': (1, 39), 'slash': (41, 60), 'stab': (61, 80), 'back': (81, 102), 'low': (103, 124)}),
}
# Which hand takes the bolt or slide, and the frame when it starts to pull.
PULL = {'carbine': ('L', 114), 'rifle': ('L', 69), 'smg': ('L', 59), 'smg2': ('L', 56), 'sniper': ('R', 24), 'pistol': ('L', 69), 'lmg': ('R', 26)}

def turned(q):
    x, y, z, w = np.asarray(q, float) / np.linalg.norm(q)
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])

def quaternion(m):
    """x y z of the quaternion of a rotation, on the side where w is not negative."""
    k = np.array([[m[0, 0] - m[1, 1] - m[2, 2], 0, 0, 0], [m[0, 1] + m[1, 0], m[1, 1] - m[0, 0] - m[2, 2], 0, 0], [m[0, 2] + m[2, 0], m[1, 2] + m[2, 1], m[2, 2] - m[0, 0] - m[1, 1], 0], [m[2, 1] - m[1, 2], m[0, 2] - m[2, 0], m[1, 0] - m[0, 1], np.trace(m)]]) / 3
    v = np.linalg.eigh(k)[1][:, 3]
    return v[:3] * (1 if v[3] >= 0 else -1)

class Model:
    KIND = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
    def __init__(s, path):
        b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]
        s.j, s.b, s.kept = json.loads(b[20:20 + n]), b[28 + n:], {}
        s.nodes = s.j['nodes']; s.up = {c: i for i, x in enumerate(s.nodes) for c in x.get('children', [])}
        s.keys = {}
        for c in s.j['animations'][0]['channels']:
            k = s.j['animations'][0]['samplers'][c['sampler']]
            s.keys[c['target']['node'], c['target']['path']] = s.read(k['input'])[:, 0], s.read(k['output']).astype(float)
    def read(s, i):
        a = s.j['accessors'][i]; v = s.j['bufferViews'][a['bufferView']]; n = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]; d = np.dtype(s.KIND[a['componentType']])
        o, step = v.get('byteOffset', 0) + a.get('byteOffset', 0), v.get('byteStride', 0) or d.itemsize * n
        return np.stack([np.frombuffer(s.b, d, n, o + k * step) for k in range(a['count'])])
    def find(s, name):
        return next(i for i, x in enumerate(s.nodes) if x.get('name') == name or x.get('name', '').startswith(name + '_0') or x.get('name', '').startswith(name + '_') and x['name'][len(name) + 1:].isdigit())
    def key(s, i, path, t, rest):
        k = s.keys.get((i, path))
        if not k: return rest
        at, v = k
        if len(at) == 1: return v[0]
        j = int(np.clip(np.searchsorted(at, t) - 1, 0, len(at) - 2)); u = float(np.clip((t - at[j]) / (at[j + 1] - at[j]), 0, 1)); a, b = v[j], v[j + 1]
        return a * (1 - u) + (-b if path == 'rotation' and a @ b < 0 else b) * u
    def at(s, i, t):
        """Where a node is, as a turn and a place."""
        if (i, t) in s.kept: return s.kept[i, t]
        x = s.nodes[i]
        if 'matrix' in x and not any((i, p) in s.keys for p in ('translation', 'rotation', 'scale')): m = np.array(x['matrix'], float).reshape(4, 4).T
        else:
            p, q, z = x.get('translation', [0, 0, 0]), x.get('rotation', [0, 0, 0, 1]), x.get('scale', [1, 1, 1])
            if 'matrix' in x: o = np.array(x['matrix'], float).reshape(4, 4).T; p, z = o[:3, 3], np.linalg.norm(o[:3, :3], axis=0); q = np.append(quaternion(o[:3, :3] / z), 0); q[3] = max(0, 1 - q[:3] @ q[:3]) ** 0.5
            m = np.eye(4); m[:3, :3] = turned(s.key(i, 'rotation', t, q)) * s.key(i, 'scale', t, np.array(z, float)); m[:3, 3] = s.key(i, 'translation', t, np.array(p, float))
        if i in s.up: m = s.at(s.up[i], t) @ m
        s.kept[i, t] = m
        return m

def rigid(m): return m[:3, :3] / np.linalg.norm(m[:3, 0])

def main(folder, out):
    head, data, size = {}, [], 0
    for name, (uid, parts, moves) in SETS.items():
        g = Model(glob.glob(f'{folder}/{uid}*.glb')[0]); knife = name == 'knife'
        gun = g.find('knife' if knife else 'base'); hand = {s: g.find(f'{s}_wrist') for s in 'RL'}; fore = {s: g.find(f'{s}_elbow') for s in 'RL'}; arm = {s: g.find(f'{s}_arm') for s in 'RL'}
        digits = [(g.find(f'{s}_{d}')) for s in 'RL' for d in DIGITS]; part = [g.find(p) if p else None for p in parts]
        unit = SIZE / np.linalg.norm(g.at(hand['R'], 0)[:3, 0])
        # The knife lies in its own way: its blade along its own y, its back toward -z.
        own = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], float).T if knife else np.eye(3)
        def frame(t): m = g.at(gun, t); return rigid(m) @ own, m[:3, 3]
        def inside(t, i):
            r, p = frame(t); m = g.at(i, t)
            return unit * TURN @ r.T @ (m[:3, 3] - p), TURN @ r.T @ rigid(m)
        def loose(t, i):
            """How a part has moved from its rest, turned about the gun's origin."""
            if i is None: return np.zeros(3), np.eye(3)
            (p, r), (p0, r0) = inside(t, i), inside(0, i); d = r @ r0.T
            return p - d @ p0, d
        r0, p0 = frame(0)
        def travel(i):
            if i is None: return lambda t: 0.0
            q = [loose(k / 30, i) for k in range(int(max(b for _, b in moves.values())) + 1)]; way = np.array([np.linalg.norm(inside(k / 30, i)[0] - inside(0, i)[0]) + np.linalg.norm(quaternion(q[k][1])) * 0.1 for k in range(len(q))]); top = way.max() or 1
            return lambda t: way[int(round(t * 30))] / top
        slides = [travel(i) for i in part[1:]]
        rows, fingers, head[name] = [], [], {'moves': {}}
        for move, (a, b) in moves.items():
            for f in range(a, b + 1):
                t = f / 30; r, p = frame(t); row = [*(unit * TURN @ (p - (0 if knife else p0)) * STEP), *(quaternion(TURN @ r @ (np.eye(3) if knife else r0.T) @ TURN) * 32767)]
                for s in 'RL': q, w = inside(t, hand[s]); row += [*(q * STEP), *(quaternion(w) * 32767), *(quaternion(rigid(g.at(fore[s], t)).T @ rigid(g.at(hand[s], t))) * 32767)]
                q, w = loose(t, part[0]); row += [*(q * STEP), *(quaternion(w) * 32767), *(k(t) * 32767 for k in slides)]
                rows.append(row)
                if (f - a) % 2 == 0 or f == b: fingers.append([x for i in digits for x in quaternion(rigid(g.at(g.up[i], t)).T @ rigid(g.at(i, t))) * 32767])
            n, m = b - a + 1, len(fingers); head[name]['moves'][move] = {'n': n, 'at': size, 'first': a}
            block = np.concatenate([np.array(rows).ravel(), np.array(fingers).ravel()]); size += len(block); data.append(np.clip(np.round(block), -32767, 32767).astype('<i2')); rows, fingers = [], []
        rest = (moves.get('idle') or next(iter(moves.values())))[0] / 30 if knife else 0
        near = lambda v: [round(float(x), 4) for x in v]
        # The middle of what a closed hand holds, and where fingertips take hold of the bolt when it starts to move.
        held = lambda t, s, names: sum(inside(t, g.find(f'{s}_{n}'))[0] for n in names) / len(names)
        def solid(i):
            lo, hi = [], []
            for c in [i, *g.nodes[i].get('children', [])]:
                if 'mesh' not in g.nodes[c]: continue
                q = np.concatenate([g.read(m['attributes']['POSITION']) for m in g.j['meshes'][g.nodes[c]['mesh']]['primitives']]).astype(float); m = g.at(c, 0); r, p = frame(0)
                q = (unit * TURN @ r.T @ ((m[:3, :3] @ q.T).T + m[:3, 3] - p).T).T; lo.append(q.min(0)); hi.append(q.max(0))
            return [near(np.min(lo, 0)), near(np.max(hi, 0))]
        head[name]['shoulders'] = {s: near(inside(rest, arm[s])[0]) for s in 'RL'}
        grasp = ('palm', 'middle1', 'middle3', 'thumb2'); at = head[name]['at'] = {'fore': near(held(rest, 'L', grasp)), 'grip': near(held(rest, 'R', grasp))}
        if part[0] is not None: head[name]['mag'] = solid(part[0])
        if name in PULL: side, f = PULL[name]; at['bolt'] = near(held(f / 30, side, ('thumb3', 'point3', 'point2'))); at['part'] = near(np.mean(solid(part[1] or part[2]), 0))
        print(name, head[name]['at'], head[name].get('mag'), {k: v['n'] for k, v in head[name]['moves'].items()})
    h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4)
    open(out, 'wb').write(struct.pack('<I', len(h)) + h + np.concatenate(data).tobytes())

main(*sys.argv[1:])
