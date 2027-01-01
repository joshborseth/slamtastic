"""Side views of the guns and the knife in white, for the HUD: what client/hud/arms.ts draws in the browser, as pictures in godot/ui/hud/arms.
Run from the root of the repository:  uv run --with numpy --with pillow python3 tools/godot/hud_arms.py
The muzzle points right. The light is in the alpha, so the HUD can give them any colour."""
import json, struct
from pathlib import Path
import numpy as np
from PIL import Image

OUT = Path('godot/ui/hud/arms')
# The numbers the rules have for them, and the parts that are glass or spent.
LIST = {0: 'ripsaw_far', 1: 'hornet_far', 2: 'verdict_far', 4: 'sidekick_far', 20: 'knife'}
SKIP = ('shell', 'ironDots', 'lens', 'pane')
WIDE, FINE = 640, 3
KIND = {5120: ('i1', 127.0), 5121: ('u1', 255.0), 5122: ('<i2', 32767.0), 5123: ('<u2', 65535.0), 5125: ('<u4', 1.0), 5126: ('<f4', 1.0)}
SIZE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def turned(node):
    if 'matrix' in node: return np.array(node['matrix'], float).reshape(4, 4).T
    x, y, z, w = node.get('rotation', [0, 0, 0, 1])
    r = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    m = np.eye(4); m[:3, :3] = r * np.array(node.get('scale', [1, 1, 1])); m[:3, 3] = node.get('translation', [0, 0, 0])
    return m


def triangles(path):
    """Every triangle of a glb as (n, 3, 3), in metres, barrel along -z."""
    raw = path.read_bytes(); n = struct.unpack('<I', raw[12:16])[0]; head = json.loads(raw[20:20 + n]); data = raw[28 + n:]
    def read(i):
        a = head['accessors'][i]; v = head['bufferViews'][a['bufferView']]; t, most = KIND[a['componentType']]; k = SIZE[a['type']]; t = np.dtype(t)
        at = v.get('byteOffset', 0) + a.get('byteOffset', 0); step = v.get('byteStride') or t.itemsize * k
        rows = np.lib.stride_tricks.as_strided(np.frombuffer(data, 'u1', offset=at, count=step * (a['count'] - 1) + t.itemsize * k), (a['count'], t.itemsize * k), (step, 1)).copy().view(t).reshape(a['count'], k)
        return np.maximum(rows / most, -1.0) if a.get('normalized') else rows
    out = []
    def walk(i, above):
        node = head['nodes'][i]; m = above @ turned(node); name = node.get('name', '')
        if 'mesh' in node and not any(name.startswith(s) for s in SKIP):
            for p in head['meshes'][node['mesh']]['primitives']:
                at = read(p['attributes']['POSITION']).astype(float); at = at @ m[:3, :3].T + m[:3, 3]; out.append(at[read(p['indices']).reshape(-1, 3).astype(int)])
        for c in node.get('children', []): walk(c, m)
    for r in head['scenes'][head.get('scene', 0)]['nodes']: walk(r, np.eye(4))
    return np.concatenate(out)


def picture(tri):
    """Seen from its right: -z to the right of the picture, y up, x towards us."""
    p = np.stack([-tri[..., 2], -tri[..., 1], tri[..., 0]], -1); lo = p.reshape(-1, 3).min(0); hi = p.reshape(-1, 3).max(0); k = (WIDE - 4) * FINE / (hi[0] - lo[0])
    w, h = WIDE * FINE, int(np.ceil(((hi[1] - lo[1]) * k / FINE + 4))) * FINE; p = (p - lo) * k; p[..., :2] += 2 * FINE
    deep = np.full((h, w), -1e9); light = np.zeros((h, w)); n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12; n *= np.where(n[:, :1] < 0, -1, 1)
    shade = np.clip(0.62 + 0.3 * n[:, 0] + 0.22 * n[:, 1], 0.4, 1)
    for t, s in zip(p, shade):
        (ax, ay, az), (bx, by, bz), (cx, cy, cz) = t; area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
        if abs(area) < 1e-9: continue
        x0, x1, y0, y1 = int(max(0, min(ax, bx, cx))), int(min(w - 1, max(ax, bx, cx) + 1)), int(max(0, min(ay, by, cy))), int(min(h - 1, max(ay, by, cy) + 1)); x, y = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        u = ((bx - x) * (cy - y) - (by - y) * (cx - x)) / area; v = ((cx - x) * (ay - y) - (cy - y) * (ax - x)) / area; q = 1 - u - v; z = u * az + v * bz + q * cz
        part = deep[y0:y1 + 1, x0:x1 + 1]; on = (u >= 0) & (v >= 0) & (q >= 0) & (z > part); part[on] = z[on]; light[y0:y1 + 1, x0:x1 + 1][on] = s
    a = light.reshape(h // FINE, FINE, w // FINE, FINE).mean((1, 3)); pic = np.full((*a.shape, 4), 255, 'u1'); pic[..., 3] = np.round(a * 255); return Image.fromarray(pic)


OUT.mkdir(parents=True, exist_ok=True)
for i, name in LIST.items():
    im = picture(triangles(Path(f'public/guns/{name}.glb'))); im.save(OUT / f'arm{i}.png', optimize=True); print(i, name, im.size)
