/** How a map looks, for Godot: `bun tools/godot/look.ts foundry [pictures]`.
 *  Takes the same triangles, baked light, sky and film as the browser game and writes:
 *    godot/surfaces/pictures/*     the pictures of the surfaces (only with `pictures`, or when one is missing)
 *    godot/surfaces/*.tres         one material for each surface, for brushes and props alike
 *    godot/maps/<map>/*.res, sky.* the brushes, the light map, the light for what moves, the film and the sky, through look_build.gd
 *  The numbers of the sun, the sky and the air stand in godot/maps/foundry/foundry.tscn, written by hand after shared/maps/foundry.ts; how far the sky is turned is printed at the end.
 *  Needs `godot` and, for the normal maps (AVIF, which Godot cannot read), `uv` with Pillow. */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { CLIP } from '../../shared/layout.ts'
import { skyTurn, type GameMap } from '../../shared/map.ts'
import { MAPS } from '../../shared/maps/index.ts'
import { about, buildMap, linear, MATERIALS, probeGrid } from '../../shared/mesh.ts'
import { unpackLight } from '../../shared/light.ts'
import { filmBox, HIGH, LOW, N } from '../../client/helper/film.ts'

const id = process.argv[2] ?? 'foundry', fresh = process.argv.includes('pictures'), map = (MAPS as Record<string, GameMap>)[id]
if (!map) throw new Error(`No map called ${id}`)
const ROOT = new URL('../../', import.meta.url).pathname, GODOT = `${ROOT}godot/`, OUT = `${GODOT}maps/${id}/`, SURF = `${GODOT}surfaces/`, PICS = `${SURF}pictures/`
const RAW = `${process.env.XDG_CACHE_HOME ?? `${homedir()}/.cache`}/slamtastic-godot/look-${id}/`
for (const d of [OUT, PICS, RAW]) mkdirSync(d, { recursive: true })

/** Every surface the brushes and the props of this map wear. */
const mesh = buildMap(map), names = new Set<string>([...mesh.groups.keys(), 'glow', 'brick', 'metal', 'molten'])
for (const n of new Set(map.props.map(p => p.name))) {
  const b = readFileSync(`${ROOT}public/props/${n}.glb`), j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString())
  for (const m of j.materials ?? []) { const k = /^(?:@|tex:)(.+)$/.exec(m.name ?? ''); if (k) names.add(k[1]) }
}

// ---- Light. Eyes get used to the dark, and the browser brightens a picture of a dark room while one stands in it. Here the exposure never changes, which is fairer in a match,
// so what little light there is in dark places is raised once and for all, in the light itself: shade keeps its drawing and a fight through a door is seen from both sides.
/** `KNEE` is the light (as a white wall would show it) below which it is raised, `RAISE` how much of the way in stops. */
const KNEE = 0.9, RAISE = 0.46
const raised = (r: number, g: number, b: number) => { const l = Math.max(r * 0.25 + g * 0.65 + b * 0.1, 1e-4) / Math.PI; return l < KNEE ? Math.min(6, (KNEE / l) ** RAISE) : 1 }

const grid = probeGrid(map), got = unpackLight(Bun.gunzipSync(readFileSync(`${ROOT}public/maps/${id}.light`)))
if (!got) throw new Error(`public/maps/${id}.light is something else`)
const head = new Uint32Array(got.buffer, 0, 8), [, key, w, h] = head, texels = w * h, cells = grid.n[0] * grid.n[1] * grid.n[2]
if (key !== mesh.key || h !== mesh.height || head[4] * head[5] * head[6] !== cells) throw new Error(`The light of ${id} was baked for another version of it. Run: bun tools/bake.ts ${id}`)
const packed = new Uint32Array(got.buffer, 32, texels), lean = got.slice(32 + texels * 4, 32 + texels * 8), light = new Uint32Array(texels)
/** Three numbers with one power of two between them, as the graphics card keeps them. */
const e5 = (r: number, g: number, b: number) => {
  const top = Math.max(r, g, b); if (!(top > 0)) return 0
  let e = Math.max(0, Math.min(31, Math.floor(Math.log2(top)) + 16)), k = 2 ** (24 - e); if (Math.round(top * k) > 511) { e++; k /= 2 }
  const c = (v: number) => Math.min(511, Math.round(v * k)); return (c(r) | (c(g) << 9) | (c(b) << 18) | (e << 27)) >>> 0
}
for (let i = 0; i < texels; i++) {
  const v = packed[i]; if (!v) continue
  const s = 2 ** ((v >>> 27) - 24), r = (v & 511) * s, g = ((v >>> 9) & 511) * s, b = ((v >>> 18) & 511) * s, k = raised(r, g, b) / Math.PI
  light[i] = e5(r * k, g * k, b * k)
}
/** The grid of probes: for each place and colour the mean light and the way it grows. Kept as `mean + 2 * dot(slope, normal)`, which is what Godot calls IRRADIANCE. */
const from = new Float32Array(got.buffer, 32 + texels * 8, cells * 12), probes = new Float32Array(cells * 12)
for (let i = 0; i < cells; i++) {
  const k = raised(from[i * 12] * Math.PI, from[i * 12 + 4] * Math.PI, from[i * 12 + 8] * Math.PI)
  for (let c = 0; c < 3; c++) {
    const o = i * 12 + c * 4, mean = from[o], s = [from[o + 1], from[o + 2], from[o + 3]], l = Math.hypot(...s), most = mean * 0.3, t = l > most ? most / l : 1
    probes[o] = mean * k; for (let a = 0; a < 3; a++) probes[o + 1 + a] = s[a] * t * k
  }
}

// ---- Brushes: one surface each. Godot winds its triangles the other way round and counts v from the top.
const groups: object[] = [], parts: Uint8Array[] = []; let at = 0
const put = (a: Float32Array | Uint32Array) => { const from = at; parts.push(new Uint8Array(a.buffer, a.byteOffset, a.byteLength)); at += a.byteLength; return [from, a.byteLength] }
for (const [name, g] of mesh.groups) {
  const n = g.pos.length / 3, tan = new Float32Array(n * 4), nor = new Float32Array(n * 3), col = new Float32Array(n * 4), T = new Float64Array(n * 3), B = new Float64Array(n * 3)
  for (let i = 0; i < g.idx.length; i += 3) {
    const [a, b, c] = [g.idx[i], g.idx[i + 1], g.idx[i + 2]], e1 = [0, 1, 2].map(k => g.pos[b * 3 + k] - g.pos[a * 3 + k]), e2 = [0, 1, 2].map(k => g.pos[c * 3 + k] - g.pos[a * 3 + k])
    const u1 = g.uv[b * 2] - g.uv[a * 2], v1 = g.uv[b * 2 + 1] - g.uv[a * 2 + 1], u2 = g.uv[c * 2] - g.uv[a * 2], v2 = g.uv[c * 2 + 1] - g.uv[a * 2 + 1], d = Math.sign(u1 * v2 - u2 * v1)
    for (const p of [a, b, c]) for (let k = 0; k < 3; k++) { T[p * 3 + k] += (e1[k] * v2 - e2[k] * v1) * d; B[p * 3 + k] += (e2[k] * u1 - e1[k] * u2) * d }
  }
  for (let i = 0; i < n; i++) {
    const l = Math.hypot(g.nor[i * 3], g.nor[i * 3 + 1], g.nor[i * 3 + 2]) || 1, N3 = [0, 1, 2].map(k => g.nor[i * 3 + k] / l); nor.set(N3, i * 3)
    const on = N3[0] * T[i * 3] + N3[1] * T[i * 3 + 1] + N3[2] * T[i * 3 + 2]; let t = [0, 1, 2].map(k => T[i * 3 + k] - N3[k] * on); const m = Math.hypot(...t); t = m > 1e-9 ? t.map(v => v / m) : [1, 0, 0]
    const x = [N3[1] * t[2] - N3[2] * t[1], N3[2] * t[0] - N3[0] * t[2], N3[0] * t[1] - N3[1] * t[0]]
    tan.set([...t, x[0] * B[i * 3] + x[1] * B[i * 3 + 1] + x[2] * B[i * 3 + 2] < 0 ? -1 : 1], i * 4)
    col.set([g.col[i * 3], g.col[i * 3 + 1], g.col[i * 3 + 2], 1], i * 4)
  }
  const idx = Uint32Array.from(g.idx); for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t }
  groups.push({ name, n, pos: put(Float32Array.from(g.pos)), nor: put(nor), tan: put(tan), uv: put(Float32Array.from(g.uv, (v, i) => (i & 1 ? 1 - v : v))), uv2: put(Float32Array.from(g.uv2)), col: put(col), face: put(Float32Array.from(g.face)), idx: put(idx) })
}

// ---- The film: the browser's box of colours, asked for the places where Godot will look. Godot bends light with Reinhard (white at WHITE), writes it as sRGB and looks that up.
const WHITE = 16, SIDE = 64
const whole = (v: number) => { const e = (v >> 10) & 31, m = v & 1023; return e ? (1 + m / 1024) * 2 ** (e - 15) : m * 2 ** -24 }
const sun = map.sunColor, mean = sun[0] * 0.25 + sun[1] * 0.65 + sun[2] * 0.1, used = sun[0] > sun[2] ? 0.42 : 0.12, own = map.grade?.gain ?? [1, 1, 1]
const box = filmBox({ ...map.grade, gain: sun.map((v, i) => (mean / v) ** used * own[i]) as [number, number, number] }), film = new Uint8Array(SIDE ** 3 * 4), sums = [0, 0, 0]
/** Eyes see into the shade and into the glare at once. The browser looks at what is around each pixel for that; here each colour is moved by its own light, which costs nothing, reaches
 *  the map, the props and the soldiers alike and has no halos. How strongly dark is lifted and by how many stops at most, how strongly bright is held back and from how many stops over middle grey. */
const EVEN = [0.36, 1.9, 0.29, 0.45]
const axis = Array.from({ length: SIDE }, (_, i) => { const s = (i + 0.5) / SIDE, t = s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4, q = 1 - t, W2 = WHITE * WHITE; return (-q + Math.sqrt(q * q + (4 * t) / W2)) * W2 / 2 })
for (let z = 0, o = 0; z < SIDE; z++) for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++, o += 4) {
  const c = [axis[x], axis[y], axis[z]], at = Math.log2((c[0] * 0.25 + c[1] * 0.65 + c[2] * 0.1) / 0.18 + 0.002)
  const even = 2 ** (EVEN[1] * (1 - Math.exp(Math.min(at + 0.3, 0) * EVEN[0] / EVEN[1])) - EVEN[2] * Math.max(at - EVEN[3], 0))
  const p = c.map(v => Math.max(0, Math.min(1, (Math.log2(v * even + 2 ** LOW) - LOW) / (HIGH - LOW))) * (N - 1)), lo = p.map(v => Math.min(N - 2, Math.floor(v)))
  for (let k = 0; k < 8; k++) {
    let f = 1, at = 0; for (let a = 2; a >= 0; a--) { const up = (k >> a) & 1, t = p[a] - lo[a]; f *= up ? t : 1 - t; at = at * N + lo[a] + up }
    if (f) for (let a = 0; a < 3; a++) sums[a] += f * whole(box[at * 4 + a])
  }
  for (let a = 0; a < 3; a++) { film[o + a] = Math.round(Math.max(0, Math.min(1, sums[a])) * 255); sums[a] = 0 }
  film[o + 3] = 255
}

const was = existsSync(`${RAW}film.bin`) ? readFileSync(`${RAW}film.bin`) : Buffer.alloc(0), again = fresh || !was.equals(film) || !existsSync(`${GODOT}.godot/imported`)
writeFileSync(`${RAW}mesh.bin`, Buffer.concat(parts)); writeFileSync(`${RAW}light.bin`, light); writeFileSync(`${RAW}lean.bin`, lean); writeFileSync(`${RAW}probes.bin`, probes); writeFileSync(`${RAW}film.bin`, film)
// What one cannot look through, a little smaller than it is, so that Godot need not draw what stands behind it. Only what hides a good deal.
const hides = map.solids.filter(s => !s.hidden && s.kind === 0 && !(s.flags & CLIP) && !/glass|lamp|glow/.test(s.mat) && s.b[1] > 0.5).map(s => [...s.a.map(v => v + 0.02), ...s.b.map(v => v - 0.02)])
  .filter(b => { const d = [b[3] - b[0], b[4] - b[1], b[5] - b[2]].sort((p, q) => q - p); return d[2] > 0.1 && d[1] >= 1.1 && d[0] * d[1] >= 3 && Math.max(Math.abs(b[0]), Math.abs(b[3])) < 60 })
writeFileSync(`${RAW}look.json`, JSON.stringify({ id, hides, out: OUT, groups, light: [w, h], grid, film: SIDE, haze: linear(map.haze) }))

// ---- Pictures.
const PLAIN = new Set(['glass', 'glow', 'lamp', 'metal', 'molten']), file = (n: string) => (MATERIALS[n] ? n : 'concrete')
const need = [...new Set([...names].filter(n => !PLAIN.has(n)).map(file))], slopes = new Set([...need, 'painted'])
const settings = (kind: 'colour' | 'data' | 'slope' | 'sky') => `[remap]

importer="texture"
type="CompressedTexture2D"

[params]

compress/mode=2
compress/high_quality=${kind === 'sky' || kind === 'data'}
compress/normal_map=${kind === 'slope' ? 1 : 2}
compress/channel_pack=0
mipmaps/generate=${kind !== 'sky'}
mipmaps/limit=-1
roughness/mode=0
process/fix_alpha_border=false
detect_3d/compress_to=0
`
let added = false
/** A picture and how Godot is to take it in. What Godot has already written beside it stays. */
const keep = (to: string, kind: Parameters<typeof settings>[0], make: () => void) => { if (fresh || !existsSync(to)) make(); if (!existsSync(`${to}.import`)) { writeFileSync(`${to}.import`, settings(kind)); added = true } }
for (const n of need) {
  keep(`${PICS}${n}_diff.webp`, 'colour', () => copyFileSync(`${ROOT}public/tex/${n}_diff.webp`, `${PICS}${n}_diff.webp`))
  keep(`${PICS}${n}_arm.webp`, 'data', () => copyFileSync(`${ROOT}public/tex/${n}_arm.webp`, `${PICS}${n}_arm.webp`))
}
keep(`${PICS}noise.webp`, 'data', () => copyFileSync(`${ROOT}public/tex/noise.webp`, `${PICS}noise.webp`))
keep(`${OUT}sky.webp`, 'sky', () => copyFileSync(`${ROOT}public/sky/${map.sky}.webp`, `${OUT}sky.webp`))
if (fresh || !existsSync(`${OUT}sky_light.hdr`)) copyFileSync(`${ROOT}public/sky/${map.sky}.hdr`, `${OUT}sky_light.hdr`)
if (!existsSync(`${OUT}film.png.import`)) writeFileSync(`${OUT}film.png.import`, `[remap]\n\nimporter="3d_texture"\ntype="CompressedTexture3D"\n\n[params]\n\ncompress/mode=0\nmipmaps/generate=false\nslices/horizontal=${SIDE}\nslices/vertical=1\n`)
const avif = [...slopes].filter(n => fresh || !existsSync(`${PICS}${n}_nor.webp`))
if (avif.length) {
  // The third number follows from the other two, and Godot works it out: without it the file is a third smaller.
  const py = `import sys
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
def go(n):
    r, g, _ = Image.open(f"{sys.argv[1]}/{n}_nor.avif").convert("RGB").split()
    Image.merge("RGB", (r, g, Image.new("L", r.size, 255))).save(f"{sys.argv[2]}/{n}_nor.webp", lossless=True, quality=90, method=6)
with ThreadPoolExecutor(4) as p: list(p.map(go, sys.argv[3:]))`
  const r = Bun.spawnSync(['uv', 'run', '-q', '--with', 'pillow', 'python3', '-c', py, `${ROOT}public/tex`, PICS, ...avif], { stderr: 'inherit' }); if (r.exitCode) process.exit(1)
}
for (const n of slopes) keep(`${PICS}${n}_nor.webp`, 'slope', () => {})

// ---- Materials: one file for each surface, written out again every time. What they have in common is in godot/shaders.
for (const n of names) {
  const ext: string[] = [], set: string[] = [], use = (path: string, as: string) => { ext.push(`[ext_resource type="Texture2D" path="${path}" id="${as}"]`); set.push(`shader_parameter/${as} = ExtResource("${as}")`) }
  const value = (k: string, v: string | number) => set.push(`shader_parameter/${k} = ${v}`), pic = (kind: string, as: string, of = file(n)) => use(`res://surfaces/pictures/${of}_${kind}.webp`, as)
  let shader = 'surface'
  if (n === 'molten') { shader = 'molten'; use('res://surfaces/pictures/noise.webp', 'noise') }
  else if (PLAIN.has(n)) {
    shader = 'plain'
    const [c, rough, metal, emit] = n === 'glass' ? [linear(0x5d7078), 0.08, 0.88, [0, 0, 0]] : n === 'metal' ? [[1, 1, 1], 0.3, 1, [0, 0, 0]] : n === 'glow' ? [linear(0x110400), 1, 0, MATERIALS.glow.emit!] : [[0, 0, 0], 1, 0, MATERIALS.lamp.emit!]
    value('colour', `Vector3(${c.join(', ')})`); value('rough', rough as number); value('metal', metal as number); value('shine', `Vector3(${(emit as number[]).join(', ')})`)
    if (n === 'metal') { pic('nor', 'slopes', 'painted'); value('relief', 1) }
  } else {
    const { ground, gain, albedo } = about(n)
    pic('diff', 'picture'); pic('nor', 'slopes'); pic('arm', 'arm'); use('res://surfaces/pictures/noise.webp', 'noise')
    if (n === 'worn') shader = 'worn'
    else { value('gain', gain ?? (albedo[0] === albedo[1] && albedo[0] > 0.35 ? 1.45 : 1)); value('metal', ground ? 0 : 1); if (n === 'canvas') value('repeat', 2) }
  }
  ext.push(`[ext_resource type="Shader" path="res://shaders/${shader}.gdshader" id="shader"]`)
  for (const k of ['light', 'lean']) ext.push(`[ext_resource type="Texture2D" path="res://maps/${id}/${k}.res" id="place_${k}"]`), set.push(`shader_parameter/place_${k} = ExtResource("place_${k}")`)
  writeFileSync(`${SURF}${n}.tres`, `[gd_resource type="ShaderMaterial" format=3]\n\n${ext.join('\n')}\n\n[resource]\nresource_name = "${n}"\nshader = ExtResource("shader")\n${set.join('\n')}\n`)
}

const run = (...a: string[]) => { const r = Bun.spawnSync(['timeout', '900', process.env.GODOT ?? 'godot', '--headless', '--path', GODOT, ...a]), said = r.stdout.toString() + r.stderr.toString(); if (r.exitCode || /SCRIPT ERROR|Parse Error/.test(said)) { console.error(said.slice(-4000)); process.exit(1) } return said }
// First the light and the film, which the materials point at, then a look at all the files, then the brushes, which wear the materials.
console.log(run('-s', `${ROOT}tools/godot/look_build.gd`, '--', RAW, 'light').split('\n').filter(l => l.startsWith('look:')).join('\n'))
if (again || added) run('--import')
console.log(run('-s', `${ROOT}tools/godot/look_build.gd`, '--', RAW, 'mesh').split('\n').filter(l => l.startsWith('look:')).join('\n'))
console.log(`look: ${names.size} surfaces (${[...names].join(' ')}), turn of the sky ${skyTurn(map).toFixed(5)}`)
