"""Everything that stands in a map, from the browser game's files into Godot's:

    python3 tools/godot/props.py foundry       (from the root of the repository; bun must be there)

Reads public/props/*.glb and public/props/t/*.webp, and the map itself through tools/godot/props_place.ts. Writes
  godot/props/<name>.glb       the shape: `near`, and `far` where there is a simpler one; each one mesh, one surface for each material
  godot/props/t/<id>.webp      the pictures they wear
  godot/props/m/<key>.tres     the materials, which tools/godot's import script (godot/props/import.gd) puts on the shapes by name
  godot/maps/<map>/props/place.json   what stands where

Our glb files pack their numbers in a way Godot refuses (KHR_mesh_quantization) and keep their paint in `_PAINT`, which it
drops. Here everything becomes plain floats in the prop's own space, and the paint becomes the vertex colour: rgb is the paint in linear
light, a says how much of a map's tint it takes (on worn steel also how whole the paint is).

Pictures of the map's surfaces (`@worn`, `tex:brick`) are laid on upside down in the browser: three.js turns /tex pictures over when it
loads them. Here v is turned over instead, so Godot shows the same picture with its relief the right way out."""
import json, multiprocessing, os, re, struct, subprocess, sys

KINDS = {5120: ('b', 1, 127.), 5121: ('B', 1, 255.), 5122: ('h', 2, 32767.), 5123: ('H', 2, 65535.), 5125: ('I', 4, 1.), 5126: ('f', 4, 1.)}
WIDE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
OUT, PICS, MATS = 'godot/props', 'godot/props/t', 'godot/props/m'


def load(path):
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]
    return json.loads(b[20:20 + n]), b[28 + n:]


def numbers(j, raw, at):
    a = j['accessors'][at]; v = j['bufferViews'][a['bufferView']]; c, size, most = KINDS[a['componentType']]; k = WIDE[a['type']]
    step = v.get('byteStride') or size * k; start = v.get('byteOffset', 0) + a.get('byteOffset', 0); form = '<%d%s' % (k, c)
    rows = [struct.unpack_from(form, raw, start + i * step) for i in range(a['count'])]
    return [[max(-1., q / most) for q in r] for r in rows] if a.get('normalized') else rows


def placed(node, above):
    """Scale and move of a node under its parents. Our files turn nothing."""
    assert 'matrix' not in node and node.get('rotation', [0, 0, 0, 1]) in ([0, 0, 0, 1], [0., 0., 0., 1.]), 'a node that is turned'
    s, t = node.get('scale', [1, 1, 1]), node.get('translation', [0, 0, 0])
    return [above[0][i] * s[i] for i in range(3)], [above[1][i] + above[0][i] * t[i] for i in range(3)]


# --- Materials ---

class Materials:
    """Each is written once, however many props wear it. Their keys are their file names."""
    def __init__(self, lined):
        self.lined, self.known, self.by = lined, {}, {}

    def key(self, prop, m, info, mapped):
        name, look = m['name'], m.get('extras') or {}
        own = re.match(r'^(?:@|tex:)(\w+)$', name)
        one = f'{prop} {name}' in self.lined
        if own:
            k = own[1] + ('_one' if one else '') + ('_baked' if mapped else '')
            self.known.setdefault(k, {'surface': own[1], 'one': one, 'mapped': mapped}); return k
        wind = info.get('wind') or ''
        leaf = bool(look.get('alpha')) or (bool(wind) and bool(re.search('leaf|leaves', name, re.I)))
        what = {'look': look, 'wind': wind, 'leaf': leaf, 'mapped': mapped}; same = json.dumps(what, sort_keys=True)
        if same not in self.by:
            base = re.sub(r'\W+', '_', name).strip('_').lower()
            k = base + (f'_{wind}' if wind else '') + ('_baked' if mapped else '')
            if k in self.known or base in ('material', 'material_0', 'defaultmaterial', 'hull'): k = f'{prop}_{k}'
            while k in self.known: k += '_b'
            self.by[same] = k; self.known[k] = what
        return self.by[same]


def shader(path): return f'[ext_resource type="Shader" path="res://props/shaders/{path}.gdshader" id="s"]'
def pic(path, id): return f'[ext_resource type="Texture2D" path="{path}" id="{id}"]'


def material(k, w, gains):
    """The text of one .tres file."""
    ext, sets = [], []
    def pick(param, path): ext.append(pic(path, param)); sets.append(f'shader_parameter/{param} = ExtResource("{param}")')
    def num(param, v): sets.append(f'shader_parameter/{param} = {v}')
    baked = '_baked' if w['mapped'] else ''
    if 'surface' in w:
        s = w['surface']; side = '' if w['one'] else '_both'
        plain = {'glass', 'glow', 'lamp', 'metal', 'molten', 'worn'}
        ext.append(shader((s if s in plain else 'surface') + side + baked))
        if s == 'metal': pick('slopes', 'res://props/tex/painted_nor.webp')
        elif s == 'molten': pick('noise', 'res://props/tex/noise.webp')
        elif s not in plain or s == 'worn':
            for p, n in (('paint', 'diff'), ('slopes', 'nor'), ('matter', 'arm')): pick(p, f'res://props/tex/{s}_{n}.webp')
            if s == 'worn': pick('noise', 'res://props/tex/noise.webp')
            else:
                num('gain', gains[s]['gain'])
                if gains[s]['ground']: num('metal', 0.0)
                if s == 'canvas': num('often', 2.0)
    else:
        l = w['look']; wind, leaf = w['wind'], w['leaf']
        name = 'picture'
        if wind or leaf: name = f'{"leaf" if leaf else "bark"}{"_" + wind if wind else ""}'
        both = '_both' if (l.get('double') or l.get('alpha')) and name == 'picture' else ''
        ext.append(shader(name + both + baked))
        for p, n in (('paint', 'map'), ('slopes', 'nor'), ('matter', 'arm'), ('shine', 'glow')):
            if l.get(n): pick(p, f'res://props/t/{l[n]}.webp')
        num('metal', round(l.get('metal', 0), 4)); num('rough', round(l.get('rough', .8), 4))
        if l.get('ao') and l['ao'] == l.get('arm'): num('shaded', 1.0)
        if l.get('alpha'): num('cut', 0.4)
        if l.get('light'): num('light', 'Vector3(%s)' % ', '.join('%.4f' % c for c in l['light']))
        if l['color'] != [1, 1, 1]: num('hue', 'Vector3(%s)' % ', '.join('%.4f' % c for c in l['color']))
    return '[gd_resource type="ShaderMaterial" format=3]\n\n' + '\n'.join(ext) + f'\n\n[resource]\nresource_name = "{k}"\nshader = ExtResource("s")\n' + '\n'.join(sets) + '\n'


def variant(name):
    """A shader file is only a few words before the real one: whether both sides are drawn, whether the thing has its own part of the baked light, and what kind it is."""
    kind, both, baked = name.split('_')[0], '_both' in name, '_baked' in name
    of = {'surface': 'surface', 'worn': 'worn', 'picture': 'picture', 'leaf': 'picture', 'bark': 'picture'}.get(kind, 'simple')
    said = ([kind.upper()] if of == 'simple' or kind == 'leaf' else []) + [f'WIND_{w.upper()}' for w in ('tree', 'plant') if f'_{w}' in name] + (['BAKED'] if baked else [])
    mode = ['cull_disabled'] if both or kind in ('leaf', 'bark') else []
    if kind == 'leaf': mode.append('alpha_to_coverage')
    return '// Written by tools/godot/props.py.\nshader_type spatial;\n' + (f'render_mode {", ".join(mode)};\n' if mode else '') + ''.join(f'#define {d}\n' for d in said) + f'#include "{of}.gdshaderinc"\n'


# --- Shapes ---

class Bin:
    def __init__(self): self.raw, self.views, self.acc = bytearray(), [], []
    def put(self, rows, kind, what='f'):
        """`what` is f for floats, B for parts of one in a byte each, I for whole numbers, which take half the room where they fit."""
        flat = rows if kind == 'SCALAR' else [q for r in rows for q in r]
        if what == 'B': flat = [round(min(1, max(0, q)) * 255) for q in flat]
        if what == 'I' and max(flat) < 65535: what = 'H'
        d = struct.pack('<%d%s' % (len(flat), what), *flat)
        x = {'count': len(rows), 'type': kind, 'componentType': {'f': 5126, 'B': 5121, 'H': 5123, 'I': 5125}[what], 'bufferView': len(self.views)}
        if what == 'B': x['normalized'] = True
        if kind == 'VEC3': x['min'] = [min(r[i] for r in rows) for i in range(3)]; x['max'] = [max(r[i] for r in rows) for i in range(3)]
        self.views.append({'buffer': 0, 'byteOffset': len(self.raw), 'byteLength': len(d)}); self.raw += d + b'\0' * (-len(d) % 4); self.acc.append(x)
        return len(self.acc) - 1


def convert(name, info, mapped, mats):
    j, raw = load(f'public/props/{name}.glb')
    sides = {'near': {}, 'far': {}}

    def walk(i, above, top):
        node = j['nodes'][i]; top = top or ('far' if node['name'].startswith('far') else 'near'); s, t = at = placed(node, above)
        for p in j['meshes'][node['mesh']]['primitives'] if 'mesh' in node else []:
            m = j['materials'][p['material']]; a = p['attributes']; key = mats.key(name, m, info, mapped); turned = bool(re.match(r'@|tex:', m['name']))
            pos = [[r[k] * s[k] + t[k] for k in range(3)] for r in numbers(j, raw, a['POSITION'])]
            nor = []
            for r in numbers(j, raw, a['NORMAL']):
                q = [r[k] / s[k] for k in range(3)]; l = sum(c * c for c in q) ** .5 or 1; nor.append([c / l for c in q])
            uv = [list(r) for r in numbers(j, raw, a['TEXCOORD_0'])] if 'TEXCOORD_0' in a else [[0, 0]] * len(pos)
            if turned: uv = [[u, 1 - v] for u, v in uv]
            part = {'pos': pos, 'nor': nor, 'uv': uv, 'idx': [r[0] for r in numbers(j, raw, p['indices'])]}
            if mapped: part['uv2'] = numbers(j, raw, a['TEXCOORD_1'])
            part['col'] = numbers(j, raw, a['_PAINT']) if '_PAINT' in a else [[1., 1., 1., 1.]] * len(pos)
            part['painted'] = '_PAINT' in a
            to = sides[top].setdefault(key, None)
            if to is None: sides[top][key] = part
            else:
                n = len(to['pos'])
                for k in part:
                    if k == 'idx': to[k] += [i + n for i in part[k]]
                    elif k == 'painted': to[k] = to[k] or part[k]
                    else: to[k] = list(to[k]) + list(part[k])
        for c in node.get('children', []): walk(c, at, top)
    for r in j['scenes'][0]['nodes']: walk(r, ([1, 1, 1], [0, 0, 0]), None)

    out, names, meshes, nodes, tris = Bin(), [], [], [], {}
    for side, parts in sides.items():
        if not parts: continue
        prims = []
        for key, p in sorted(parts.items()):
            a = {'POSITION': out.put(p['pos'], 'VEC3'), 'NORMAL': out.put(p['nor'], 'VEC3'), 'TEXCOORD_0': out.put(p['uv'], 'VEC2')}
            if 'uv2' in p: a['TEXCOORD_1'] = out.put(p['uv2'], 'VEC2')
            if p['painted']: a['COLOR_0'] = out.put(p['col'], 'VEC4', 'B')
            if key not in names: names.append(key)
            prims.append({'attributes': a, 'indices': out.put(p['idx'], 'SCALAR', 'I'), 'material': names.index(key)})
        tris[side] = sum(len(p['idx']) for p in parts.values()) // 3
        meshes.append({'name': f'{name}_{side}', 'primitives': prims}); nodes.append({'name': side, 'mesh': len(meshes) - 1})
    doc = {'asset': {'version': '2.0', 'generator': 'tools/godot/props.py'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes,
           'materials': [{'name': n} for n in names], 'accessors': out.acc, 'bufferViews': out.views, 'buffers': [{'byteLength': len(out.raw)}]}
    J = json.dumps(doc, separators=(',', ':')).encode(); J += b' ' * (-len(J) % 4)
    write(f'{OUT}/{name}.glb', struct.pack('<4sII', b'glTF', 2, 28 + len(J) + len(out.raw)) + struct.pack('<I4s', len(J), b'JSON') + J + struct.pack('<I4s', len(out.raw), b'BIN\0') + bytes(out.raw))
    return tris


def write(path, data):
    """Only what has changed, so Godot does not import everything again."""
    data = data if isinstance(data, bytes) else data.encode()
    if os.path.exists(path) and open(path, 'rb').read() == data: return
    os.makedirs(os.path.dirname(path), exist_ok=True); open(path, 'wb').write(data)


def orders(path, lines, importer, kind):
    """How Godot is to import a file. It fills in the rest itself, and keeps what stands there."""
    if os.path.exists(path + '.import'): return
    write(path + '.import', f'[remap]\n\nimporter="{importer}"\ntype="{kind}"\n\n[deps]\n\nsource_file="res://{path[6:]}"\n\n[params]\n\n' + '\n'.join(lines) + '\n')


def picture(src, dst, slope=False, cut=False):
    """Squeezed for the card, with smaller copies of itself. Normal maps keep two channels."""
    if src.endswith('.avif'):
        if not os.path.exists(dst):
            from PIL import Image
            os.makedirs(os.path.dirname(dst), exist_ok=True); Image.open(src).convert('RGB').save(dst, quality=92, method=6)
    else: write(dst, open(src, 'rb').read())
    orders(dst, ['compress/mode=2', f'compress/normal_map={1 if slope else 2}', 'mipmaps/generate=true', 'detect_3d/compress_to=0', f'roughness/mode={1 if slope else 0}'], 'texture', 'CompressedTexture2D')


def scene(where, names):
    """props.tscn: only says what it is made of, so that whoever loads it in the background has everything when it is done."""
    ext = [f'[ext_resource type="Script" path="res://maps/{where}/props/props.gd" id="script"]', f'[ext_resource type="JSON" path="res://maps/{where}/props/place.json" id="place"]']
    ext += [f'[ext_resource type="PackedScene" path="res://props/{n}.glb" id="{n}"]' for n in names]
    lines = ['script = ExtResource("script")', 'place = ExtResource("place")', 'shapes = Array[PackedScene]([%s])' % ', '.join(f'ExtResource("{n}")' for n in names)]
    write(f'godot/maps/{where}/props/props.tscn', '[gd_scene format=3]\n\n' + '\n'.join(ext) + '\n\n[node name="Props" type="Node3D"]\n' + '\n'.join(lines) + '\n')


def main(where):
    map_ = json.loads(subprocess.run(['bun', 'tools/godot/props_place.ts', where], check=True, capture_output=True, text=True).stdout)
    mats = Materials(set(map_['lined'])); names = sorted({p['name'] for p in map_['props']}); baked = {p['name'] for p in map_['props'] if 'patch' in p}
    # Every material gets its name here, in one order. Then the shapes can be done side by side.
    for n in names:
        for m in load(f'public/props/{n}.glb')[0]['materials']: mats.key(n, m, map_['kinds'][n], n in baked)
    with multiprocessing.get_context('fork').Pool(8) as pool: tris = dict(zip(names, pool.starmap(convert, [(n, map_['kinds'][n], n in baked, mats) for n in names], 1)))
    for n in names:
        # No second UV set of Godot's own making: ours has to fit the browser game's light picture.
        orders(f'{OUT}/{n}.glb', ['nodes/root_type="Node3D"', 'meshes/light_baking=0', 'meshes/ensure_tangents=true', 'meshes/generate_lods=true', 'meshes/create_shadow_meshes=true', 'animation/import=false', 'import_script/path="res://props/import.gd"', 'materials/extract=0'], 'scene', 'PackedScene')
    tex = set()
    for k, w in mats.known.items():
        text = material(k, w, map_['surfaces']); write(f'{MATS}/{k}.tres', text)
        name = re.search(r'shaders/(\w+)\.gdshader', text)[1]; write(f'{OUT}/shaders/{name}.gdshader', variant(name))
        for n, id in w.get('look', {}).items():
            if n in ('map', 'nor', 'arm', 'ao', 'glow'): picture(f'public/props/t/{id}.webp', f'{PICS}/{id}.webp', n == 'nor')
        s = w.get('surface')
        if s in ('molten', 'worn'): tex.add('noise')
        if s == 'metal': tex.add('painted_nor')
        if s and s not in ('glass', 'glow', 'lamp', 'metal', 'molten'): tex |= {f'{s}_diff', f'{s}_arm', f'{s}_nor'}
    with multiprocessing.get_context('fork').Pool(8) as pool: pool.starmap(picture, [(f'public/tex/{t}.{"avif" if t.endswith("_nor") else "webp"}', f'{OUT}/tex/{t}.webp', t.endswith('_nor')) for t in sorted(tex)], 1)
    for n in names: map_['kinds'][n]['tris'] = tris[n]
    place = {k: map_[k] for k in ('props', 'kinds', 'lamps')}
    write(f'godot/maps/{where}/props/place.json', json.dumps(place, separators=(',', ':')).replace('},{"name"', '},\n{"name"') + '\n')
    scene(where, names)
    print(len(names), 'kinds,', len(map_['props']), 'props,', len(mats.known), 'materials,', len(os.listdir(PICS)) // 2, 'pictures')


if __name__ == '__main__': main(sys.argv[1] if len(sys.argv) > 1 else 'foundry')
