/** The guns: loads their parts and puts them together. The barrel points to -z, the web of the right hand is near 0. */
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { camoOf, type Look, type Paint } from '../../shared/look.ts'
import { keep } from './free.ts'
import { gunskin, holdCamos, picture, type Sheets } from './gunskin.ts'
import { spread } from './spread.ts'
import { press } from './squeeze.ts'
import { darkGlass, frontGlass, sightGlass } from './gunglass.ts'
import { glazed, SIGHTS, splinter, widened, type Sight } from './widen.ts'
import { inBox, IRONS, ironDot, ironShapes, ironSkin, lowered, type Irons } from './irons.ts'
import { again } from '../file.ts'
import { BENNY } from '../../shared/layout.ts'
import { benny3D } from './benny.ts'

export const GUN_FILES = ['ripsaw', 'hornet', 'verdict', 'anvil', 'sidekick', 'breaker', 'mauler', 'kestrel', 'stiletto'] as const
export { GUN_NAMES } from '../../shared/arsenal.ts'
export type Mark = 'eye' | 'muzzle' | 'grip' | 'fore' | 'eject' | 'well' | 'bolt'
/** Where parts of a kit go: on the rail, where the barrel ends, under the fore end and beside it. */
export type Seat = 'rail' | 'nose' | 'under' | 'side'
/** `lens` is the glass one looks through. `slide` is the pistol's, `cover` the lid over the `belt`, `handle` what the Ripsaw is charged with, `shell` a loose round for the hand. */
export type PartName = 'body' | 'bolt' | 'mag' | 'trigger' | 'pump' | 'slide' | 'cover' | 'belt' | 'handle' | 'shell' | 'lens' | 'ironRear' | 'ironFront' | 'ironDots'
/** One stretch of a part's way, for `k` within `of`: a shift, and a turn about a line through `about`. */
type Step = { part: string; of: [number, number]; by?: [number, number, number]; axis?: [number, number, number]; turn?: number; about?: [number, number, number] }
export type Shapes = Map<string, THREE.BufferGeometry>
/** What can come off a gun: which part it is drawn with, and where in its list of corners. */
export type Loose = Record<string, { part: string; at: number; n: number }>
type Form = { parts: Shapes; at: Record<string, THREE.Vector3>; moves: Record<string, Step[]>; ride: Record<string, string>; loose: Loose }
type Kit = Form & { sheets: Sheets }

const loader = new GLTFLoader()
const kits = new Map<string, Promise<Kit>>()
/** Full guns weigh a lot on the graphics card. This many stay, besides those in use. */
const SPARE = 1, users = new Map<string, number>()
function kit(file: string, far: boolean) {
  const key = far ? `${file}_far` : file
  let p = kits.get(key)
  if (p) { kits.delete(key); kits.set(key, p); return p }
  kits.set(key, (p = Promise.all([form(key), picture(`/guns/${key}_base.webp`, 'colour'), picture(`/guns/${key}_nor.webp`, 'slope'), picture(`/guns/${key}_arm.webp`, 'data')]).then(([f, base, nor, arm]) => ({ ...f, sheets: { base, nor, arm } })).catch(e => { kits.delete(key); throw e })))
  void tidy()
  return p
}
/** The light ones stay, so whoever needs only the shape does not wait for the pictures on it. */
const forms = new Map<string, Promise<Form>>()
function form(key: string) {
  const far = key.endsWith('_far'); let p = forms.get(key); if (p) return p
  p = again(() => loader.loadAsync(`/guns/${key}.glb`)).then(async g => {
    const { at, moves, ride, loose = {} } = g.scene.userData as { at: Record<string, [number, number, number]> } & Pick<Form, 'moves' | 'ride' | 'loose'>, irons = IRONS[key.replace(/_far$/, '')]
    const f: Form = { parts: await shapes(g, far || irons ? undefined : SIGHTS[key], irons), loose, at: Object.fromEntries(Object.entries(at).map(([k, p]) => [k, new THREE.Vector3(...p)])), moves, ride }
    if (irons) ironsOn(f, irons)
    return f
  })
  if (far) forms.set(key, (p = p.catch(e => { forms.delete(key); throw e })))
  return p
}
/** A light gun as it is at rest, in one colour. Its shapes belong to all. */
export async function bare(id: number, colour: THREE.Material) {
  const all = new THREE.Group(); for (const [name, g] of (await form(`${GUN_FILES[id]}_far`)).parts) if (name !== 'shell' && name !== 'ironDots') all.add(new THREE.Mesh(g, colour))
  return all
}
async function shapes(g: { scene: THREE.Group }, sight?: Sight, irons?: Irons): Promise<Shapes> {
  const all = g.scene.children as THREE.Mesh[], work = function* () { for (const m of all) yield* unpack(m, sight, irons) }
  await spread.whole(work())
  return new Map(all.map(m => [called(m), m.geometry]))
}
/** For parts that go on guns (kit3d.ts): loads them, and says from when to when somebody holds them. */
export const bring = kit
export const stay = (file: string, far: boolean) => { const key = far ? `${file}_far` : file; users.set(key, (users.get(key) ?? 0) + 1) }
export const leave = (file: string, far: boolean) => { const key = far ? `${file}_far` : file; users.set(key, users.get(key)! - 1); void tidy() }
/** The other magazines of a gun, whole and light. They wear the gun's own sheet and weigh little, so they stay. */
const others = new Map<number, Promise<Shapes>>()
export function magazines(id: number) {
  let p = others.get(id)
  if (!p) others.set(id, (p = again(() => loader.loadAsync(`/guns/${GUN_FILES[id]}_mags.glb`)).then(g => shapes(g)).catch(e => { others.delete(id); throw e })))
  return p
}
/** Places come as short numbers to load quickly. Everyone else expects metres. Hands back every few milliseconds, for a whole gun may arrive in the middle of a match. */
function* unpack(m: THREE.Mesh, sight?: Sight, irons?: Irons) {
  const g = m.geometry, from = g.attributes.position, to = new Float32Array(from.count * 3), k = m.scale.x, v = new THREE.Vector3()
  for (let i = 0; i < from.count; i++) { v.set(from.getX(i) * k, from.getY(i) * k, from.getZ(i) * k); if (sight) widened(sight, v, m.name !== 'body'); else if (irons) lowered(irons.low, v); to[i * 3] = v.x; to[i * 3 + 1] = v.y; to[i * 3 + 2] = v.z; if (i % 1024 === 1023) yield }
  g.setAttribute('position', new THREE.BufferAttribute(to, 3))
  if (sight?.fold && m.name === 'body') { yield; g.setIndex(new THREE.BufferAttribute(yield* clean(sight, to, g.index!.array as Uint16Array), 1)) }
  if (sight?.rim && (m.name === 'lens' || m.name === 'pane')) { m.geometry = keep(glazed(sight, g, m.name === 'pane')); return }
  yield; g.computeBoundingSphere(); g.computeBoundingBox()
  if (/(^|[.])(glass|back)$/.test(called(m))) round(g)
  keep(g)
}
const called = (m: THREE.Object3D) => (m.userData.name as string) ?? m.name
/** The corners without what is left standing in the window of a torn sight. What goes shrinks to a point and keeps its place in the list, for `loose` counts by it. */
function* clean(sight: Sight, p: Float32Array, was: Uint16Array | Uint32Array) {
  let seen = 0; const all = was.slice(), [near, far] = sight.z, c = [0, 1, 2].map(() => new THREE.Vector3()), v = new THREE.Vector3()
  for (let t = 0; t < all.length; t += 3) {
    // Most of a gun is nowhere near its sight.
    const a = p[all[t] * 3 + 2], b = p[all[t + 1] * 3 + 2], d = p[all[t + 2] * 3 + 2]; if ((a < near && b < near && d < near) || (a > far && b > far && d > far)) continue
    if (!(++seen % 256)) yield
    for (const j of [0, 1, 2]) c[j].fromArray(p, all[t + j] * 3)
    if ([0, 1, 2].some(j => splinter(sight, c[j]) || splinter(sight, v.lerpVectors(c[j], c[(j + 1) % 3], 0.5)))) all[t + 1] = all[t + 2] = all[t]
  }
  return all
}
/** A gun that comes with iron sights: the glass it was made with goes, every triangle of it shrinks to a point and keeps its place in the list, for `loose` counts by it. The irons come in its place, and the eye on their line. */
function ironsOn(f: Form, irons: Irons) {
  const shrink = (part: string, keep: (t: number, ix: THREE.TypedArray, p: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) => boolean) => {
    const g = f.parts.get(part); if (!g?.index) return
    const ix = g.index.array, p = g.attributes.position; for (let t = 0; t < ix.length; t += 3) if (!keep(t, ix, p)) ix[t + 1] = ix[t + 2] = ix[t]
    g.index.needsUpdate = true
  }
  for (const name of ['sight', 'post']) { const l = f.loose[name]; if (l) shrink(l.part, t => t < l.at || t >= l.at + l.n) }
  const c = [0, 1, 2].map(() => new THREE.Vector3())
  for (const [part, b] of irons.gone ?? []) shrink(part, (t, ix, p) => !inBox(b, c.map((v, j) => v.fromBufferAttribute(p, ix[t + j]))))
  for (const name of ['lens', 'pane', 'glass']) { f.parts.get(name)?.dispose(); f.parts.delete(name) }
  for (const [name, g] of Object.entries(ironShapes(irons))) f.parts.set(name, keep(g))
  f.ride = { ...f.ride, ironRear: irons.on?.rear ?? 'body', ironFront: irons.on?.front ?? 'body', ironDots: irons.on?.front ?? 'body' }
  f.at.eye.y = irons.line
}
/** Tells every corner of a scope's lenses where it lies on its own round, -1 to 1, so a flat disc can be drawn as a bulging one. */
function round(g: THREE.BufferGeometry) {
  const p = g.attributes.position, n = g.attributes.normal, disc = new Float32Array(p.count * 2), v = new THREE.Vector3(), ends = [new THREE.Box3(), new THREE.Box3()], end = (i: number) => ends[+(n.getZ(i) > 0)]
  for (let i = 0; i < p.count; i++) end(i).expandByPoint(v.fromBufferAttribute(p, i))
  const mid = ends.map(b => b.getCenter(new THREE.Vector3())), wide = ends.map(b => (b.max.y - b.min.y) / 2 || 1)
  for (let i = 0; i < p.count; i++) { const k = +(n.getZ(i) > 0); disc[i * 2] = (p.getX(i) - mid[k].x) / wide[k]; disc[i * 2 + 1] = (p.getY(i) - mid[k].y) / wide[k] }
  g.setAttribute('disc', new THREE.BufferAttribute(disc, 2))
}
/** Lets go of full guns nobody has held for a while. */
async function tidy() {
  const idle = [...kits.keys()].filter(k => !k.endsWith('_far') && !users.get(k))
  for (const key of idle.slice(0, Math.max(0, idle.length - SPARE))) {
    // While one was taken apart, another may have gone already or be in somebody's hands again.
    const p = kits.get(key); if (!p || users.get(key)) continue
    kits.delete(key)
    const k = await p
    for (const g of k.parts.values()) g.dispose()
    for (const t of Object.values(k.sheets)) press.drop(t)
  }
}

export type Gun3D = {
  root: THREE.Group; id: number; skin: THREE.MeshStandardMaterial
  /** The light one, and what it is painted with. */
  far: boolean; paint: Pick<Look, 'gun' | 'gunCamo'>; loose: Loose
  parts: { body: THREE.Object3D } & Partial<Record<PartName, THREE.Object3D>>
  /** Places on the gun, in metres: `well` is where the magazine goes in, `bolt` where a hand pulls. */
  at: Record<Mark, THREE.Vector3> & Partial<Record<Seat, THREE.Vector3>>
  /** Where a laser leaves the gun, the front glass of a scope put on it, and the window one looks into: its middle and how wide it is. */
  beam: THREE.Vector3 | null; front: THREE.Vector3 | null; window: { at: THREE.Vector3; wide: number } | null
  /** What the left hand has: the fore end, an upright grip, or an angled one. */
  fist: 0 | 1 | 2
  /** Moves a part along its own way: 0 is at rest, 1 all the way. A gun without that part ignores it. */
  set(part: PartName, k: number): void
  /** One more magazine, in the world where this one is now, to let fall. Good for some seconds. */
  spent(): THREE.Object3D | null
  /** Frees what only this gun uses. */
  dispose(): void
}
/** `layer` 1 is the player's own hands. `detail` 1 is the light one for other people's hands. */
export async function gun3D(id: number, look: Paint, layer = 0, detail = layer ? 0 : 1): Promise<Gun3D> {
  if (id === BENNY) return benny3D(id, look, layer, detail > 0)
  const file = GUN_FILES[id], key = detail ? `${file}_far` : file
  users.set(key, (users.get(key) ?? 0) + 1)
  const k = await kit(file, detail > 0).catch(e => { users.set(key, users.get(key)! - 1); throw e }), paint = { gun: look.gun, gunCamo: camoOf(id, look) }, skin = await gunskin(k.sheets, paint, !detail), root = new THREE.Group(), parts: Record<string, THREE.Object3D> = {}
  for (const [name, geo] of k.parts) {
    const glass = name === 'lens' ? sightGlass[id] : name === 'pane' ? frontGlass : name === 'glass' ? darkGlass : name === 'ironDots' ? ironDot : null, m = new THREE.Mesh(geo, glass ?? (name.startsWith('iron') ? ironSkin : skin))
    m.name = name; m.layers.set(layer); m.castShadow = m.receiveShadow = !glass
    if (glass?.transparent) m.renderOrder = 5
    parts[name] = m
  }
  for (const [name, m] of Object.entries(parts)) (parts[k.ride[name]] ?? root).add(m)
  if (parts.shell) parts.shell.visible = false
  const q = new THREE.Quaternion(), axis = new THREE.Vector3(), about = new THREE.Vector3(), by = new THREE.Vector3(), set = (part: string, t: number) => {
    const steps = k.moves[part]
    if (!steps) return
    for (const s of steps) { const o = parts[s.part]; o?.position.set(0, 0, 0); o?.quaternion.identity() }
    for (const s of steps) {
      const o = parts[s.part], x = Math.min(1, Math.max(0, (t - s.of[0]) / (s.of[1] - s.of[0])))
      if (!o || !x) continue
      if (s.axis) { q.setFromAxisAngle(axis.fromArray(s.axis), s.turn! * x); o.quaternion.premultiply(q); about.fromArray(s.about!); o.position.sub(about).applyQuaternion(q).add(about) }
      if (s.by) o.position.add(by.fromArray(s.by).multiplyScalar(x))
    }
  }
  const letGo = () => leave(file, detail > 0)
  let gone = false
  return {
    root, parts: parts as Gun3D['parts'], at: Object.fromEntries(Object.entries(k.at).map(([n, p]) => [n, p.clone()])) as Gun3D['at'], id, skin, set, far: detail > 0, paint, loose: k.loose, beam: null, front: null, window: null, fist: 0,
    spent() {
      const m = parts.mag as THREE.Mesh | undefined
      if (!m) return null
      const o = new THREE.Group(), copy = new THREE.Mesh(m.geometry, skin), mid = m.geometry.boundingBox!.getCenter(new THREE.Vector3())
      copy.position.copy(mid).negate(); copy.castShadow = copy.receiveShadow = true; o.add(copy)
      // What is strapped to it falls too.
      for (const x of m.children as THREE.Mesh[]) { const y = new THREE.Mesh(x.geometry, x.material); y.castShadow = y.receiveShadow = true; copy.add(y) }
      m.updateWorldMatrix(true, false); o.position.copy(mid).applyMatrix4(m.matrixWorld); m.getWorldQuaternion(o.quaternion)
      // Its sheets have to stay while it lies there, even if the gun is put away.
      users.set(key, users.get(key)! + 1); const more = m.children.length > 0; if (more) stay('kit', detail > 0); setTimeout(() => { letGo(); if (more) leave('kit', detail > 0) }, 13000)
      return o
    },
    dispose() { if (gone) return; gone = true; skin.dispose(); letGo() },
  }
}

/** Behind the loading screen: the light version of every gun and every camouflage of these people, so nobody who changes guns stops the picture. The full guns come along quietly once the match has `begun`, those in `hands` first: whoever takes us down is seen through their own eyes a moment later. On shared-memory cards or Competitive only the player's own guns stay pinned in full detail. Call the answer when the match is over. */
export async function stock(looks: Paint[], hands: number[], begun: Promise<void>, lean = false) {
  let over = false; const kept: string[] = []
  const [letGo] = await Promise.all([holdCamos(looks.flatMap(l => [l.gunCamo, l.sideCamo ?? 0])), ...GUN_FILES.map(f => kit(f, true))])
  const full = lean ? [hands[0] ?? 0, 4] : [...hands, ...GUN_FILES.keys()]
  const rest = async () => { await begun; for (const file of new Set(full.map(i => GUN_FILES[i]).filter(Boolean))) { if (over) return; kept.push(file); users.set(file, (users.get(file) ?? 0) + 1); await kit(file, false).catch(() => {}) } }
  void rest()
  return () => { over = true; for (const f of kept) users.set(f, users.get(f)! - 1); void tidy(); letGo() }
}

/** One mesh, one skin: for what comes in one piece. */
async function single(file: string, look: Pick<Look, 'gun' | 'gunCamo'>, layer: number, part = 'body') {
  users.set(file, 1)
  const k = await kit(file, false), root = new THREE.Group(), skin = await gunskin(k.sheets, look, !!layer), m = new THREE.Mesh(k.parts.get(part)!, skin)
  m.layers.set(layer); m.castShadow = m.receiveShadow = true; root.add(m)
  return { root, at: k.at, skin }
}
/** The knife: the handle is in the fist, the blade points to -z with its edge down. */
export async function knife3D(look: Pick<Look, 'gun' | 'gunCamo'>, layer = 0) { const { root, at, skin } = await single('knife', look, layer); return { root, tip: at.tip, skin } }
/** What is thrown, and the needle, by name: the frag has a sheet of its own, the others share one. `at` says where something on it burns. See things/equipment.ts. */
export const gear3D = (name: string, layer = 0) => single(name === 'frag' ? 'grenade' : 'gear', { gun: '#3b4149', gunCamo: 0 }, layer, name === 'frag' ? 'body' : name)
