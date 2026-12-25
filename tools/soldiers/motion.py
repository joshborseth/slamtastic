"""Step 5. Turns the captured clips into small tracks on our skeleton: how each joint of the body turns against its parent, and where the hips are.

uv run --with numpy python3 -I tools/soldiers/motion.py <assets folder> <scratch folder>
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

BODY = ['hips', 'waist', 'ribs', 'chest', 'neck', 'head'] + [f'{b}{s}' for s in 'RL' for b in ('clav', 'arm', 'fore', 'hand')] + [f'{b}{s}' for s in 'RL' for b in ('leg', 'shin', 'foot', 'toe')]
# Loops begin with the right foot reaching out furthest, so any two can be mixed. Speeds come from the clips themselves.
LOOPS = {'stroll': 'm_walk_neutral_03', 'stride': 'm_walk_fast_02', 'jog': 'm_run_slow_01', 'run': 'm_run_neutral_01', 'dash': 'm_run_fast_02'}
# What is played as it was: seconds from and to, and how many frames a second are kept.
PLAYS = {'pump': ('m_cheer_05', 0, 6.3, 15), 'arms': ('m_cheer_04', 0, 6.7, 15), 'clap': ('m_claphands_02', 0, 14, 12), 'wave': ('m_wave_02', 0, 6.2, 15), 'cool': ('m_dancing_cool', 20.8, 29, 15), 'stomp': ('m_dancing_aggressive', 8, 19.4, 15),
         'silly': ('m_dancing_silly', 18.6, 25, 15), 'laugh': ('m_gestic_laugh_extreme', 0, 9.6, 15), 'dust': ('m_idle_dust_01', 0, 5.4, 15)}
STANCE = np.load(f'{RAW}/stance.npz')
STANDS = dict(zip([str(b).replace('Bip01 ', '') for b in STANCE['bones']], STANCE['rest'].astype(float)))
C = np.array([[-1, 0, 0], [0, 0, 1], [0, 1, 0]], float)


def quat(R):
    """From turning matrices, the largest part worked out first."""
    m = R.reshape(-1, 3, 3)
    t = np.stack([1 + m[:, 0, 0] - m[:, 1, 1] - m[:, 2, 2], 1 - m[:, 0, 0] + m[:, 1, 1] - m[:, 2, 2], 1 - m[:, 0, 0] - m[:, 1, 1] + m[:, 2, 2], 1 + m[:, 0, 0] + m[:, 1, 1] + m[:, 2, 2]], -1)
    a, b, c = m[:, 2, 1] - m[:, 1, 2], m[:, 0, 2] - m[:, 2, 0], m[:, 1, 0] - m[:, 0, 1]
    d, e, f = m[:, 0, 1] + m[:, 1, 0], m[:, 0, 2] + m[:, 2, 0], m[:, 1, 2] + m[:, 2, 1]
    all_ = np.stack([np.stack([t[:, 0], d, e, a], -1), np.stack([d, t[:, 1], f, b], -1), np.stack([e, f, t[:, 2], c], -1), np.stack([a, b, c, t[:, 3]], -1)], 1)
    q = all_[np.arange(len(m)), t.argmax(1)]
    return (q / np.linalg.norm(q, axis=1, keepdims=True)).reshape(*R.shape[:-2], 4)


def track(file):
    d = np.load(f'{RAW}/clip_{file}.npz')
    names = [str(b).replace('Bip01 ', '') for b in d['bones']]
    own = {b[0]: names.index(b[1]) for b in BONES if b[1] in names}
    unit = lambda m: m / np.linalg.norm(m, axis=-2, keepdims=True)
    F = d['frames']
    turn = {b: C @ unit(F[:, own[b], :3, :3].astype(float)) @ np.linalg.inv(unit(STANDS[names[own[b]]][:3, :3])) @ C.T for b in BODY}
    local = [turn[b] if b == 'hips' else np.swapaxes(turn[NAMES[PARENT[B[b]]]], -1, -2) @ turn[b] for b in BODY]
    q = np.stack([quat(m) for m in local], 1)
    for i in range(1, len(q)):
        q[i] *= np.where((q[i] * q[i - 1]).sum(-1, keepdims=True) < 0, -1, 1)
    feet = {s: game(F[:, own[f'foot{s}'], :3, 3]) for s in 'RL'}
    return q, game(F[:, own['hips'], :3, 3]), feet, float(d['fps'])


def sampled(a, at):
    """Between the frames, and round again at the end."""
    n = len(a)
    i = np.floor(at).astype(int)
    k = (at - i).reshape(-1, *[1] * (a.ndim - 1))
    b = a[(i + 1) % n]
    if a.ndim == 3:
        b = b * np.where((b * a[i % n]).sum(-1, keepdims=True) < 0, -1, 1)
    return a[i % n] * (1 - k) + b * k


out, blob, at = {}, [], 0


def put(name, q, hips, **more):
    global at
    q = q / np.linalg.norm(q, axis=-1, keepdims=True)
    data = np.round(np.c_[q.reshape(len(q), -1), hips] * 32000 / np.r_[np.ones(q.shape[1] * 4), np.full(3, 2)]).astype('<i2')
    out[name] = dict(at=at, frames=len(q), **more)
    blob.append(data.tobytes())
    at += data.size


for name, file in LOOPS.items():
    q, hips, feet, fps = track(file)
    n = len(q) - 1
    speed = np.linalg.norm((hips[-1] - hips[0])[[0, 2]]) / (n / fps)
    hips = hips - np.outer(np.arange(n + 1) / n, (hips[-1] - hips[0]) * [1, 0, 1])
    drift = lambda p: p - np.outer(np.arange(n + 1) / n, p[-1] - p[0])
    ahead = drift(feet['R'])[:n, 2] - hips[:n, 2]
    first = int(np.argmin(ahead))
    q, hips = q[:n], hips[:n]
    # The last frame leads back into the first one.
    for b in range(q.shape[1]):
        for i in range(1, n):
            if (q[i, b] * q[i - 1, b]).sum() < 0:
                q[i, b] *= -1
    when = first + np.arange(32) / 32 * n
    put(name, sampled(q, when), sampled(hips, when) - [hips[:, 0].mean(), 0, hips[:, 2].mean()], speed=round(speed, 3), time=round(n / fps, 4))
    print(name, round(speed, 2), 'm/s', round(n / fps, 2), 's, foot leads at', first)
for name, (file, a, b, rate) in PLAYS.items():
    q, hips, _, fps = track(file)
    end = min(b, (len(q) - 1) / fps)
    when = np.arange(int((end - a) * rate) + 1) / rate * fps + a * fps
    put(name, sampled(q, when), sampled(hips, when), rate=rate)
head = json.dumps(dict(bones=BODY, clips=out)).encode()
head += b' ' * (-(len(head) + 4) % 2)
open(f'{OUT}/moves.bin', 'wb').write(len(head).to_bytes(4, 'little') + head + b''.join(blob))
print(len(out), 'clips,', at * 2, 'bytes')
