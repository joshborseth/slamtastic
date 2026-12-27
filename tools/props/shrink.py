"""The last step for every model: small whole numbers instead of floats. Needs no Blender."""
import hashlib
import json
import os
import struct

import numpy as np


def shrink(path, alpha, pictures):
    """Rewrites a GLB with small whole numbers instead of floats and without its pictures. Its materials keep only what client/gfx/props.ts reads.
    Pictures go into the folder `pictures`."""
    b = open(path, 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]
    doc = json.loads(b[20:20 + n])
    data = b[20 + n + 8:]
    views, blobs, at = [], [], 0

    def put(raw, **more):
        nonlocal at
        raw += b'\0' * (-len(raw) % 4)
        views.append({'buffer': 0, 'byteOffset': at, 'byteLength': len(raw), **more})
        blobs.append(raw)
        at += len(raw)
        return len(views) - 1

    def read(i):
        a = doc['accessors'][i]
        v = doc['bufferViews'][a['bufferView']]
        kind = {5120: 'i1', 5121: 'u1', 5122: 'i2', 5123: 'u2', 5125: 'u4', 5126: 'f4'}[a['componentType']]
        wide = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        start = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        return np.frombuffer(data, '<' + kind, a['count'] * wide, start).reshape(-1, wide)

    acc = []

    def add(arr, comp, kind, norm, target, lo=None, hi=None):
        acc.append({'bufferView': put(arr.tobytes(), target=target, **({'byteStride': arr.itemsize * arr.shape[1]} if target == 34962 else {})),
                    'componentType': comp, 'count': len(arr), 'type': kind, **({'normalized': True} if norm else {}), **({'min': lo, 'max': hi} if lo else {})})
        return len(acc) - 1

    for node in doc['nodes']:
        if 'mesh' not in node:
            continue
        mesh = doc['meshes'][node['mesh']]
        pts = np.concatenate([read(p['attributes']['POSITION']) for p in mesh['primitives']])
        lo, hi = pts.min(0), pts.max(0)
        mid, half = (lo + hi) / 2, float((hi - lo).max() / 2) or 1
        node['translation'], node['scale'] = [float(x) for x in mid], [half] * 3
        for p in mesh['primitives']:
            a, new = p['attributes'], {}
            q = np.round((read(a['POSITION']) - mid) / half * 32767).astype('<i2')
            new['POSITION'] = add(np.c_[q, np.zeros(len(q), '<i2')], 5122, 'VEC3', True, 34962, [int(x) for x in q.min(0)], [int(x) for x in q.max(0)])
            if 'NORMAL' in a:
                q = np.round(read(a['NORMAL']) * 127).astype('i1')
                new['NORMAL'] = add(np.c_[q, np.zeros(len(q), 'i1')], 5120, 'VEC3', True, 34962)
            if 'COLOR_0' in a:
                c = doc['accessors'][a['COLOR_0']]
                v = read(a['COLOR_0']).astype(np.float32) / {5121: 255, 5123: 65535, 5126: 1}[c['componentType']]
                if v.shape[1] == 3:
                    v = np.c_[v, np.ones(len(v), np.float32)]
                new['_PAINT'] = add(np.round(np.clip(v, 0, 1) * 255).astype('u1'), 5121, 'VEC4', True, 34962)
            for k in ('TEXCOORD_0', 'TEXCOORD_1'):
                if k in a:
                    uv = read(a[k])
                    if uv.min() >= -1e-4 and uv.max() <= 1.0001:
                        new[k] = add(np.round(np.clip(uv, 0, 1) * 65535).astype('<u2'), 5123, 'VEC2', True, 34962)
                    else:
                        new[k] = add(uv.astype('<f4'), 5126, 'VEC2', False, 34962)
            p['attributes'] = new
            ix = read(p['indices'])
            p['indices'] = add(ix.astype('<u2') if ix.max() < 65535 else ix.astype('<u4'), 5123 if ix.max() < 65535 else 5125, 'SCALAR', False, 34963)
    # Pictures go into files of their own, named after what is in them, so props of one set share them.
    files = []
    for im in doc.get('images', []):
        v = doc['bufferViews'][im['bufferView']]
        raw = data[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]
        files.append(hashlib.sha1(raw).hexdigest()[:12])
        os.makedirs(pictures, exist_ok=True)
        with open(f'{pictures}/{files[-1]}.webp', 'wb') as f:
            f.write(raw)

    def pic(t):
        if not t:
            return None
        t = doc['textures'][t['index']]
        return files[t.get('source', t.get('extensions', {}).get('EXT_texture_webp', {}).get('source'))]

    mats = []
    for m in doc.get('materials', []):
        g = m.get('pbrMetallicRoughness', {})
        look = {'map': pic(g.get('baseColorTexture')), 'nor': pic(m.get('normalTexture')), 'arm': pic(g.get('metallicRoughnessTexture')), 'ao': pic(m.get('occlusionTexture')), 'glow': pic(m.get('emissiveTexture')),
                'color': g.get('baseColorFactor', [1, 1, 1])[:3], 'metal': g.get('metallicFactor', 1), 'rough': g.get('roughnessFactor', 1),
                'light': m.get('emissiveFactor'), 'alpha': alpha and m.get('alphaMode') in ('BLEND', 'MASK'), 'double': m.get('doubleSided')}
        mats.append({'name': m.get('name', ''), 'extras': {k: v for k, v in look.items() if v not in (None, False)}})
    doc['materials'] = mats
    for k in ('images', 'textures', 'samplers', 'extensionsUsed', 'extensionsRequired', 'asset'):
        doc.pop(k, None)
    doc['asset'] = {'version': '2.0'}
    doc['accessors'], doc['bufferViews'], doc['buffers'] = acc, views, [{'byteLength': at}]
    doc['extensionsUsed'] = doc['extensionsRequired'] = ['KHR_mesh_quantization']
    text = json.dumps(doc, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    body = b''.join(blobs)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sIIII', b'glTF', 2, 28 + len(text) + len(body), len(text), 0x4E4F534A) + text + struct.pack('<II', len(body), 0x004E4942) + body)
