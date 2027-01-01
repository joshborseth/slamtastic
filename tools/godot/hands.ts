/** Everything Godot needs for the arms and the gun in first person, out of the browser game's own code: `bun tools/godot/hands.ts`.
 *  Writes into godot/actors/hands/: one glb for each gun with its moving parts and its iron sights, the arms, the knife, frag and stun, the device for the bomb,
 *  `hands_data.tres` with all numbers (how each gun is held, the moves, the throws), and the pictures. With `--referee` it also writes what the original does in many
 *  situations to godot/tests/hands/referee.json, for the test that holds the translation to it. */
import { ROOT } from './hands_env.ts'
import { glb, type Node } from './hands_glb.ts'
import * as THREE from 'three'
import { mkdirSync, copyFileSync, writeFileSync, readFileSync, readdirSync, existsSync } from 'node:fs'
import { $ } from 'bun'

const { plain } = await import('../../shared/look.ts'), { Hands, LENS } = await import('../../client/gfx/hands.ts'), { moveSets, AT } = await import('../../client/gfx/hands/moves.ts')
const { PATHS, TURN } = await import('../../client/gfx/hands/holds.ts'), { ITEMS, LEAVES } = await import('../../client/gfx/hands/items.ts'), { waysOf } = await import('../../client/gfx/hands/gait.ts')
const { GUN_FILES, bring } = await import('../../client/gfx/guns.ts'), { equipment } = await import('../../client/gfx/things/equipment.ts'), { device } = await import('../../client/gfx/hands/kit.ts'), { pulled, swapped } = await import('../../client/sound/hands.ts')
const { slopes } = await import('../../shared/mesh.ts')

const GUNS = [0, 1, 2, 4], OUT = `${ROOT}/godot/actors/hands`, look = plain(), wait = (ms: number) => new Promise(r => setTimeout(r, ms))
mkdirSync(OUT, { recursive: true })
// What the game throws by chance falls the same way every time here. Never twice the same number, though: three names its buffers by them, and takes one for the other if
// two have the same name. Every gun then has its places for normals and for where its sheet lies.
let seed = 1
Math.random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
const hands: any = new Hands(look); await hands.carry(GUNS.map(g => [g, 0]), look); while (!hands.arms) await wait(10)
const sets: any = await moveSets(), held: any[] = GUNS.map(id => [...hands.guns.values()].find((h: any) => h.gun.id === id))

/** A value as Godot writes it into a file. Three numbers are a place or a turn. */
class Bytes { constructor(readonly of: Uint8Array) {} }
function gd(v: any): string {
  const f = (x: number) => { const s = `${+x.toPrecision(9)}`; return /[.e]/.test(s) ? s : `${s}.0` }
  if (v === undefined || v === null) return 'null'
  if (typeof v === 'number') return f(v)
  if (typeof v === 'string' || typeof v === 'boolean') return JSON.stringify(v)
  if (v instanceof Bytes) return `PackedByteArray("${Buffer.from(v.of).toString('base64')}")`
  if (v instanceof THREE.Vector3) return `Vector3(${[v.x, v.y, v.z].map(f).join(', ')})`
  if (v instanceof THREE.Quaternion) return `Quaternion(${[v.x, v.y, v.z, v.w].map(f).join(', ')})`
  if (Array.isArray(v)) return v.length === 3 && v.every(x => typeof x === 'number') ? `Vector3(${v.map(f).join(', ')})` : `[${v.map(gd).join(', ')}]`
  return `{${Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${gd(x)}`).join(', ')}}`
}
const floats = (a: ArrayLike<number>) => new Bytes(new Uint8Array(Float32Array.from(a).buffer))

// ---- The guns ----
const guns: Record<string, unknown> = {}, sizes: string[] = []
for (const [i, id] of GUNS.entries()) {
  const h = held[i], { gun, hold } = h, file = GUN_FILES[id], all: any[] = [], nodes: Node[] = []
  gun.root.traverse((o: any) => { if (o.isMesh) all.push(o) })
  for (const m of all) { const g = m.geometry.clone(); if (g.attributes.disc) { g.setAttribute('uv1', g.attributes.disc); g.deleteAttribute('disc') } const up = all.indexOf(m.parent); nodes.push({ name: m.name, shape: g, ...(up >= 0 ? { up } : {}) }) }
  sizes.push(`${file} ${glb(`${OUT}/${file}.glb`, nodes)} ${nodes.map(n => n.name).join(' ')}`)
  for (const kind of ['base', 'nor', 'arm']) copyFileSync(`${ROOT}/public/guns/${file}_${kind}.webp`, `${OUT}/${file}_${kind}.webp`)
  const form: any = await bring(file, false), laid = h.laid[hold.set], [about, to] = h.pivot[hold.set], [gone, home] = swapped(id, false), [goneE, homeE] = swapped(id, true), w = waysOf(hold.set)
  guns[id] = {
    file, at: gun.at, moves: form.moves, set: hold.set, hip: hold.hip, turn: hold.turn, eye: hold.eye, dot: hold.dot ?? 0, slid: hold.slid ?? 0, kick: hold.kick, acts: hold.acts, show: hold.show, turned: hold.turned, racked: hold.racked, arm: hold.arm, rest_arm: hold.rest?.arm,
    paths: laid.paths ?? {}, by: laid.by, cup: laid.cup ? { wrist: laid.cup.wrist, turn: laid.cup.turn, fingers: floats(laid.cup.fingers) } : null, thumb: laid.thumb, about, to, mag: [gone, home, goneE, homeE], pulled: pulled(id), across: w.across, high: w.high, lain: w.slid,
  }
}

// ---- The moves: one row of numbers for each frame, 30 a second, and one of fingers for every second one ----
const USED: Record<string, string[]> = { carbine: ['reload', 'empty', 'raise', 'idle'], smg: ['reload', 'empty', 'raise', 'idle'], sniper: ['reload', 'bolt', 'raise', 'idle'], pistol: ['reload', 'empty', 'raise', 'idle'], knife: ['idle', 'slash', 'stab'] }, moves: Record<string, unknown> = {}
for (const [set, names] of Object.entries(USED)) {
  const list: Record<string, unknown> = {}
  for (const name of names) {
    const m = sets[set].moves[name], rows = new Float32Array(m.n * AT.digits), pairs = Math.ceil((m.n - 1) / 2) + 1, fingers = new Float32Array(pairs * 128), r = new Float32Array(AT.size)
    for (let f = 0; f < m.n; f++) { m.frame(f, r); rows.set(r.subarray(0, AT.digits), f * AT.digits) }
    for (let f = 0; f < pairs; f++) { m.fingers(f, r); fingers.set(r.subarray(AT.digits), f * 128) }
    list[name] = { rows: floats(rows), fingers: floats(fingers) }
  }
  moves[set] = { moves: list, shoulder_r: sets[set].shoulders.R, shoulder_l: sets[set].shoulders.L }
}

// ---- The arms ----
{
  const a = hands.arms, bones: THREE.Bone[] = a.mesh.skeleton.bones, inverse: THREE.Matrix4[] = a.mesh.skeleton.boneInverses, g = a.mesh.geometry.clone()
  // What a spot of it is made of, and two more numbers about it, go along as its colour.
  const kind = g.attributes.kind, colour = new Float32Array(kind.count * 4); for (let i = 0; i < kind.count; i++) { colour[i * 4] = kind.getX(i) / 255; colour[i * 4 + 1] = kind.getY(i) / 255; colour[i * 4 + 2] = kind.getZ(i) / 255; colour[i * 4 + 3] = 1 }
  g.deleteAttribute('kind'); g.setAttribute('color', new THREE.BufferAttribute(colour, 4))
  const rest = inverse.map(m => m.clone().invert()), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3()
  const nodes: Node[] = bones.map((b, i) => { const up = bones.indexOf(b.parent as THREE.Bone), m = up >= 0 ? inverse[up].clone().multiply(rest[i]) : rest[i]; m.decompose(p, q, s); return { name: b.name, at: p.toArray(), turn: q.toArray() as number[], ...(up >= 0 ? { up } : {}) } })
  sizes.push(`arms ${glb(`${OUT}/arms.glb`, [...nodes, { name: 'arms', shape: g, skinned: true }], { joints: bones.map((_, i) => i), inverse: inverse.flatMap(m => m.toArray()) })}`)
  copyFileSync(`${ROOT}/public/arms/arms_map.webp`, `${OUT}/arms_map.webp`); copyFileSync(`${ROOT}/public/arms/arms_nor.webp`, `${OUT}/arms_nor.webp`); copyFileSync(`${ROOT}/public/tex/camo/woodland.webp`, `${OUT}/cloth_camo.webp`); copyFileSync(`${ROOT}/public/guns/camo/fine.webp`, `${OUT}/fine.webp`)
  const weave = `${OUT}/weave_nor.png`; if (!existsSync(weave)) await $`uv run --with pillow python3 -c ${'import sys; from PIL import Image; Image.open(sys.argv[1]).convert("RGB").resize((512, 512), Image.LANCZOS).save(sys.argv[2])'} ${`${ROOT}/public${slopes('cloth')}`} ${weave}`
}
const limbs = Object.fromEntries(['R', 'L'].map(s => { const { upper, lower, armTurn, rest, frame } = hands.arms.limbs[s]; return [s, { upper, lower, arm_turn: armTurn, rest, frame }] }))

// ---- What is not a gun ----
const things = async (kind: 'frag' | 'stun') => { const o = equipment(kind, 1); await o.ready; const m: any[] = []; o.traverse((x: any) => { if (x.isMesh) m.push(x) }); return m }
for (const kind of ['frag', 'stun'] as const) {
  // The lamp in the groove of the frag was made first and has colours; the body has a sheet.
  const nodes = (await things(kind)).map((m): Node => { const g = m.geometry.clone(), lamp = !!g.attributes.aStuff; if (lamp) { g.deleteAttribute('aStuff'); g.deleteAttribute('color') } return { name: lamp ? 'lamp' : 'body', shape: g } })
  sizes.push(`${kind} ${glb(`${OUT}/${kind}.glb`, nodes)}`); for (const k of ['base', 'nor', 'arm']) copyFileSync(`${ROOT}/public/guns/${kind === 'frag' ? 'grenade' : 'gear'}_${k}.webp`, `${OUT}/${kind}_${k}.webp`)
}
sizes.push(`knife ${glb(`${OUT}/knife.glb`, [{ name: 'body', shape: hands.blade.root.children[0].children[0].geometry }])}`); for (const k of ['base', 'nor', 'arm']) copyFileSync(`${ROOT}/public/guns/knife_${k}.webp`, `${OUT}/knife_${k}.webp`)
{
  const d = device(), nodes = d.root.children.map((m: any, i): Node => { const g = m.geometry.clone(); if (m.position.lengthSq() > 0) g.translate(m.position.x, m.position.y, m.position.z); if (g.attributes.finish) { g.setAttribute('uv', g.attributes.finish); g.deleteAttribute('finish') } return { name: ['body', 'screen', 'lamp'][i], shape: g } })
  sizes.push(`device ${glb(`${OUT}/device.glb`, nodes)}`)
}

const poses = Object.fromEntries(Object.entries<any>(hands.poses).map(([name, p]) => [name, { R: floats(p.R), L: floats(p.L) }]))
const items = { frag: ITEMS.frag, stun: ITEMS.stun }
writeFileSync(`${OUT}/hands_data.tres`, `[gd_resource type="Resource" script_class="HandsData" load_steps=2 format=3]\n\n[ext_resource type="Script" path="res://actors/hands/hands_data.gd" id="1"]\n\n[resource]\nscript = ExtResource("1")\n${Object.entries({ guns, moves, limbs, poses, items, knife: { from: hands.blade.from, tip: hands.blade.tip }, bolt: TURN, leaves: LEAVES, lens: [...LENS] }).map(([k, v]) => `${k} = ${gd(v)}`).join('\n')}\n`)
console.log(sizes.join('\n'))

// ---- How Godot takes them in: pictures squeezed for the card with smaller ones of themselves, shapes as they are. What it has written there itself stays. ----
const SHAPE = { 'meshes/generate_lods': false, 'meshes/create_shadow_meshes': false, 'meshes/light_baking': 0, 'animation/import': false }
for (const name of readdirSync(OUT)) {
  const shape = name.endsWith('.glb'); if (!shape && !/\.(webp|png)$/.test(name)) continue
  const slope = name.includes('_nor.'), want: Record<string, unknown> = shape ? SHAPE : { 'compress/mode': 2, 'compress/high_quality': !slope, 'compress/normal_map': slope ? 1 : 2, 'mipmaps/generate': true, 'process/fix_alpha_border': false, 'detect_3d/compress_to': 0 }, path = `${OUT}/${name}.import`
  let text = existsSync(path) ? readFileSync(path, 'utf8') : `[remap]\n\nimporter="${shape ? 'scene' : 'texture'}"\n\n[params]\n\n`
  for (const [k, v] of Object.entries(want)) { const line = `${k}=${v}`, at = new RegExp(`^${k}=.*$`, 'm'); text = at.test(text) ? text.replace(at, line) : `${text.trimEnd()}\n${line}\n` }
  writeFileSync(path, text)
}

if (process.argv.includes('--referee')) Math.random = () => 0.5
if (process.argv.includes('--referee')) await (await import('./hands_referee.ts')).referee(hands, look, `${ROOT}/godot/tests/hands`)
process.exit(0)
