"""Everything that stands in a map, from the browser game's files into Godot's:

    python3 tools/godot/props.py foundry       (from the root of the repository; bun must be there)

Reads public/props/*.glb and public/props/t/*.webp, and the map itself through tools/godot/props_place.ts. Writes
  godot/props/<name>.glb       the shape: `near`, and `far` where there is a simpler one; each one mesh, one surface for each material
  godot/props/t/<id>.webp      the pictures they wear
  godot/props/m/<key>.tres     the materials, which the import script (godot/props/import.gd) puts on the shapes by name; those of the map's surfaces are
                               made from godot/surfaces/*.tres, so tools/godot/look.ts comes first
  godot/maps/<map>/props/place.json   what stands where
  godot/maps/<map>/props/shade.json   which of them need throw no shadow (tools/godot/props_shade.gd; also after the brushes or the sun have changed)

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
    """Each is written once, however many props wear it. Their keys are their file names. A surface of the map is the one in res://surfaces (tools/godot/look.ts),
    with a light of its own for each prop. Most of ours are sheets one can get behind, and are drawn from both sides: `worn_both`. What has a back is `worn_prop`."""
    def __init__(self, lined): self.lined, self.known, self.by = lined, {}, {}

    def key(self, prop, m, info):
        name, look = m['name'], m.get('extras') or {}; own = surface(name)
        if own:
            k = own + ('_prop' if f'{prop} {name}' in self.lined else '_both')
            self.known.setdefault(k, {'surface': own}); return k
        what = {'look': look, 'wind': info.get('wind') or ''}; same = json.dumps(what, sort_keys=True)
        what['leaf'] = bool(what['wind']) and bool(re.search('leaf|leaves', name, re.I))
        if same not in self.by:
            k = re.sub(r'\W+', '_', name).strip('_').lower()
            if k in self.known or k in ('material', 'material_0', 'defaultmaterial', 'hull'): k = f'{prop}_{k}'
            while k in self.known: k += '_b'
            self.by[same] = k; self.known[k] = what
        return self.by[same]


def surface(name): m = re.match(r'^(?:@|tex:)(\w+)$', name); return m and m[1]


def twin(k, s):
    """The material of a surface and its shader once more, for props: lit by the light baked for each of them, and, if it is a `_both`, to be seen from both sides."""
    both = k.endswith('_both'); end = '_both' if both else '_prop'
    text = open(f'godot/surfaces/{s}.tres').read(); of = re.search(r'res://shaders/(\w+)\.gdshader', text)[1]; code = open(f'godot/shaders/{of}.gdshader').read()
    def change(a, b):
        nonlocal code; more = re.sub(a, b, code, count=1, flags=re.S); assert more != code, f'{of}.gdshader is no longer what this expects: {a}'; code = more
    if both: change(r'render_mode ([^;]*);', r'render_mode \1, cull_disabled;')
    change(r'(#include "res://shaders/place_light.gdshaderinc")', r'\1\n#include "own_light.gdshaderinc"')
    change(r'(\n\tif \(light_patch\.z > 0\.0\) \{\s*PlaceLit l = place_lit\(place_at, NORMAL, (.+?), VIEW_MATRIX\);.*?\n\t\})', r'\1 else if (own_sky >= 0.0) {\n\t\tPlaceLit l = own_lit(\2, VIEW, INV_VIEW_MATRIX);\n\t\tIRRADIANCE = l.irradiance;\n\t\tRADIANCE = l.radiance;\n\t}')
    write(f'{OUT}/shaders/{of}{end}.gdshader', f'// res://shaders/{of}.gdshader for props. Written by tools/godot/props.py: change that one and run this.\n' + code)
    write(f'{MATS}/{k}.tres', text.replace(f'res://shaders/{of}.gdshader', f'res://props/shaders/{of}{end}.gdshader').replace(f'resource_name = "{s}"', f'resource_name = "{k}"'))


def own(k, w):
    """A material with pictures of its own."""
    l = w['look']; ext, sets = [], []
    kind = 'leaf' if l.get('alpha') else 'sway' if l.get('double') or w['wind'] else 'picture'
    ext.append(f'[ext_resource type="Shader" path="res://props/shaders/{kind}.gdshader" id="shader"]')
    def put(param, v): sets.append(f'shader_parameter/{param} = {v}')
    for param, n in (('picture', 'map'), ('slopes', 'nor'), ('arm', 'arm'), ('shine', 'glow')):
        if l.get(n): ext.append(f'[ext_resource type="Texture2D" path="res://props/t/{l[n]}.webp" id="{param}"]'); put(param, f'ExtResource("{param}")')
    for n in ('place_light', 'place_lean'): ext.append(f'[ext_resource type="Texture2D" path="res://maps/foundry/{n[6:]}.res" id="{n}"]'); put(n, f'ExtResource("{n}")')
    put('metal', round(float(l.get('metal', 0)), 4)); put('rough', round(float(l.get('rough', .8)), 4))
    if l.get('ao') and l['ao'] == l.get('arm'): put('shaded', 1.0)
    for param, n in (('glow', 'light'), ('colour', 'color')):
        if l.get(n) and not (n == 'color' and l[n] == [1, 1, 1]): put(param, 'Vector3(%s)' % ', '.join('%.4f' % c for c in l[n]))
    if kind != 'picture' and w['wind']: put('wind', 2 if w['wind'] == 'tree' else 1); put('trembles', float(w['leaf'] or bool(l.get('alpha'))))
    write(f'{MATS}/{k}.tres', '[gd_resource type="ShaderMaterial" format=3]\n\n' + '\n'.join(ext) + f'\n\n[resource]\nresource_name = "{k}"\nshader = ExtResource("shader")\n' + '\n'.join(sets) + '\n')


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
            m = j['materials'][p['material']]; a = p['attributes']; key = mats.key(name, m, info); turned = surface(m['name'])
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


def picture(src, dst, slope=False):
    """Squeezed for the card, with smaller copies of itself. Normal maps keep two channels."""
    write(dst, open(src, 'rb').read())
    orders(dst, ['compress/mode=2', f'compress/normal_map={1 if slope else 2}', 'mipmaps/generate=true', 'detect_3d/compress_to=0'], 'texture', 'CompressedTexture2D')


def scene(where, names):
    """props.tscn: only says what it is made of, so that whoever loads it in the background has everything when it is done."""
    ext = [f'[ext_resource type="Script" path="res://maps/{where}/props/props.gd" id="script"]', f'[ext_resource type="JSON" path="res://maps/{where}/props/place.json" id="place"]', f'[ext_resource type="JSON" path="res://maps/{where}/props/shade.json" id="shade"]']
    ext += [f'[ext_resource type="PackedScene" path="res://props/{n}.glb" id="{n}"]' for n in names]
    more = [('flat', 'PackedScene', f'maps/{where}/props/flat.glb'), ('lamp', 'Material', 'props/m/lamp_hanging.tres'), ('halo', 'Material', 'props/m/halo.tres'),
            ('glow', 'Texture3D', f'maps/{where}/props/glow.png'), ('air', 'Shader', f'maps/{where}/props/glow.gdshader')]  # tools/godot/glow.ts
    ext += [f'[ext_resource type="{t}" path="res://{f}" id="{n}"]' for n, t, f in more]
    lines = ['script = ExtResource("script")', 'place = ExtResource("place")', 'shade = ExtResource("shade")', 'shapes = Array[PackedScene]([%s])' % ', '.join(f'ExtResource("{n}")' for n in names)] + [f'{n} = ExtResource("{n}")' for n, _, _ in more]
    write(f'godot/maps/{where}/props/props.tscn', '[gd_scene format=3]\n\n' + '\n'.join(ext) + '\n\n[node name="Props" type="Node3D"]\n' + '\n'.join(lines) + '\n')


def main(where):
    map_ = json.loads(subprocess.run(['bun', 'tools/godot/props_place.ts', where], check=True, capture_output=True, text=True).stdout)
    mats = Materials(set(map_['lined'])); names = sorted({p['name'] for p in map_['props']}); baked = {p['name'] for p in map_['props'] if 'patch' in p}
    # Every material gets its name here, in one order. Then the shapes can be done side by side.
    for n in names:
        for m in load(f'public/props/{n}.glb')[0]['materials']: mats.key(n, m, map_['kinds'][n])
    with multiprocessing.get_context('fork').Pool(8) as pool: tris = dict(zip(names, pool.starmap(convert, [(n, map_['kinds'][n], n in baked, mats) for n in names], 1)))
    for n in names:
        # No second UV set of Godot's own making: ours has to fit the browser game's light picture.
        orders(f'{OUT}/{n}.glb', ['nodes/root_type="Node3D"', 'meshes/light_baking=0', 'meshes/ensure_tangents=true', 'meshes/generate_lods=true', 'meshes/create_shadow_meshes=true', 'animation/import=false', 'import_script/path="res://props/import.gd"', 'materials/extract=0'], 'scene', 'PackedScene')
    for k, w in mats.known.items():
        if 'surface' in w:
            twin(k, w['surface']); continue
        own(k, w)
        for n, id in w['look'].items():
            if n in ('map', 'nor', 'arm', 'ao', 'glow'): picture(f'public/props/t/{id}.webp', f'{PICS}/{id}.webp', n == 'nor')
    for n in names: map_['kinds'][n]['tris'] = tris[n]
    place = {k: map_[k] for k in ('props', 'kinds', 'lamps')}
    write(f'godot/maps/{where}/props/place.json', json.dumps(place, separators=(',', ':')).replace('},{"name"', '},\n{"name"') + '\n')
    scene(where, names)
    # Which of them need throw no shadow. Godot has to know the new shapes first.
    for more in (['--import'], ['--script', os.path.abspath('tools/godot/props_shade.gd'), '--', where]): subprocess.run(['godot', '--headless', '--path', 'godot', *more], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=900)
    print(len(names), 'kinds,', len(map_['props']), 'props,', len(mats.known), 'materials,', len(os.listdir(PICS)) // 2, 'pictures')


if __name__ == '__main__': main(sys.argv[1] if len(sys.argv) > 1 else 'foundry')
