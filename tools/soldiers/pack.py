"""Step 6. Gathers every part into one plain file, for tools/soldiers/pack.ts to thin out and squeeze.

uv run --with numpy python3 -I tools/soldiers/pack.py <assets folder> <scratch folder>
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

head, blob, at = dict(parts={}), [], 0
for f in sorted(glob.glob(f'{MADE}/*.npz')):
    p, name = dict(np.load(f)), os.path.basename(f)[:-4]
    n = len(p['co'])
    top = np.argsort(-p['W'], axis=1)[:, :4]
    w = np.take_along_axis(p['W'], top, 1)
    w = np.floor(w / np.maximum(w.sum(1, keepdims=True), 1e-6) * 255).astype(int)
    w[:, 0] += 255 - w.sum(1)
    row = np.zeros(n, dtype=[('co', '<i2', 4), ('nor', 'i1', 4), ('uv', '<u2', 2), ('cuv', '<i2', 2), ('bone', 'u1', 4), ('w', 'u1', 4), ('kind', 'u1', 4)])
    row['co'][:, :3] = np.round(p['co'] * 16000)
    row['nor'][:, :3] = np.round(p['nor'] * 127)
    row['uv'] = np.round(np.clip(p['uv'], 0, 1) * 65535)
    row['cuv'] = np.round(np.clip(p['cuv'], -4, 4) * 8000)
    row['bone'], row['w'] = np.where(w > 0, top, 0), w
    row['kind'] = np.stack([p['layer'], p['kind'], np.round(p['band'] * 255), np.round(p.get('ao', np.ones(n)) * 255)], -1)
    more = {k: str(p[k]) if p[k].dtype.kind == 'U' else np.asarray(p[k]).round(5).tolist() for k in p if k not in ('co', 'nor', 'uv', 'cuv', 'W', 'tri', 'layer', 'kind', 'isle', 'band', 'ao')}
    if name[:3] == 'kit' and 'back' not in more:
        # How far the back stands out where the pack sits.
        k = (np.abs(p['co'][:, 0]) < .1) & (np.abs(p['co'][:, 1] - 1.25) < .17)
        more['back'] = round(float(np.quantile(p['co'][k, 2], .97)), 3)
    head['parts'][name] = dict(at=at, corners=n, tris=len(p['tri']), **more)
    data = row.tobytes() + p['tri'].astype('<u4').tobytes()
    blob.append(data)
    at += len(data)
open(f'{MADE}/parts.raw', 'wb').write(b''.join(blob))
json.dump(head, open(f'{MADE}/parts.json', 'w'))
print(len(head['parts']), 'parts,', at, 'bytes')
row = lambda f: ', '.join(f(i) for i in range(len(NAMES)))
open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../client/gfx/soldier/bones.ts'), 'w').write(f'''// Made by tools/soldiers/pack.py. Do not edit.
/** The skeleton: names, whom each bone hangs on, and where it is while the arms are held out. Metres, right hand at +x, looking along -z. */
export const NAMES = [{row(lambda i: f"'{NAMES[i]}'")}] as const
export type Bone = (typeof NAMES)[number]
export const PARENT: readonly number[] = [{row(lambda i: str(PARENT[i]))}]
export const REST: readonly (readonly [number, number, number])[] = [{row(lambda i: "[" + ", ".join(f"{x:.4f}".rstrip("0").rstrip(".") for x in REST[i] + 0.) + "]")}]
''')
