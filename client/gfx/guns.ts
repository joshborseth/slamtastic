/** The guns: loads their parts and puts them together. The barrel points to -z, the web of the right hand is near 0. */
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { camoOf, type Look, type Paint } from '../../shared/look.ts'
import { keep } from './free.ts'
import { gunskin, holdCamos, picture, type Sheets } from './gunskin.ts'
import { press } from './squeeze.ts'
import { darkGlass, frontGlass, sightGlass } from './gunglass.ts'
import { SIGHTS, splinter, widened, type Sight } from './widen.ts'
import { again } from '../file.ts'

export const GUN_FILES = ['ripsaw', 'hornet', 'verdict', 'anvil', 'sidekick', 'breaker', 'mauler'] as const
export const GUN_NAMES = ['Ripsaw', 'Hornet', 'Verdict', 'Anvil', 'Sidekick', 'Breaker', 'Mauler']
export type Mark = 'eye' | 'muzzle' | 'grip' | 'fore' | 'eject' | 'well' | 'bolt'
/** Where parts of a kit go: on the rail, where the barrel ends, under the fore end and beside it. */
export type Seat = 'rail' | 'nose' | 'under' | 'side'
/** `lens` is the glass one looks through. `slide` is the pistol's, `cover` the lid over the `belt`, `handle` what the Ripsaw is charged with, `shell` a loose round for the hand. */
export type PartName = 'body' | 'bolt' | 'mag' | 'trigger' | 'pump' | 'slide' | 'cover' | 'belt' | 'handle' | 'shell' | 'lens'
/** One stretch of a part's way, for `k` within `of`: a shift, and a turn about a line through `about`. */
type Step = { part: string; of: [number, number]; by?: [number, number, number]; axis?: [number, number, number]; turn?: number; about?: [number, number, number] }
export type Shapes = Map<string, THREE.BufferGeometry>
/** What can come off a gun: which part it is drawn with, and where in its list of corners. */
export type Loose = Record<string, { part: string; at: number; n: number }>
type Kit = { parts: Shapes; at: Record<string, THREE.Vector3>; moves: Record<string, Step[]>; ride: Record<string, string>; loose: Loose; sheets: Sheets }

const loader = new GLTFLoader()
const kits = new Map<string, Promise<Kit>>()
/** Full guns weigh a lot on the graphics card. This many stay, besides those in use. */
const SPARE = 1, users = new Map<string, number>()
function kit(file: string, far: boolean) {
  const key = far ? `${file}_far` : file
  let p = kits.get(key)
  if (p) { kits.delete(key); kits.set(key, p); return p }
  kits.set(key, (p = Promise.all([again(() => loader.loadAsync(`/guns/${key}.glb`)), picture(`/guns/${key}_base.webp`, 'colour'), picture(`/guns/${key}_nor.webp`, 'slope'), picture(`/guns/${key}_arm.webp`, 'data')]).then(([g, base, nor, arm]) => {
    const { at, moves, ride, loose = {} } = g.scene.userData as { at: Record<string, [number, number, number]> } & Pick<Kit, 'moves' | 'ride' | 'loose'>
    return { parts: shapes(g, far ? undefined : SIGHTS[file]), loose, at: Object.fromEntries(Object.entries(at).map(([k, p]) => [k, new THREE.Vector3(...p)])), moves, ride, sheets: { base, nor, arm } }
  }).catch(e => { kits.delete(key); throw e })))
  void tidy()
  return p
}
const shapes = (g: { scene: THREE.Group }, sight?: Sight): Shapes => new Map(g.scene.children.map(o => [(o.userData.name as string) ?? o.name, unpack(o as THREE.Mesh, sight)]))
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
/** Places come as short numbers to load quickly. Everyone else expects metres. */
function unpack(m: THREE.Mesh, sight?: Sight) {
  const g = m.geometry, from = g.attributes.position, to = new Float32Array(from.count * 3), k = m.scale.x, v = new THREE.Vector3()
  for (let i = 0; i < from.count; i++) { v.set(from.getX(i) * k, from.getY(i) * k, from.getZ(i) * k); if (sight) widened(sight, v, m.name !== 'body'); to[i * 3] = v.x; to[i * 3 + 1] = v.y; to[i * 3 + 2] = v.z }
  g.setAttribute('position', new THREE.BufferAttribute(to, 3))
  if (sight?.fold && m.name === 'body') g.setIndex(clean(sight, g))
  g.computeBoundingSphere(); g.computeBoundingBox()
  if (/(^|[.])(glass|back)$/.test((m.userData.name as string) ?? m.name)) round(g)
  return keep(g)
}
/** The corners without what is left standing in the window of a torn sight. What goes shrinks to a point and keeps its place in the list, for `loose` counts by it. */
function clean(sight: Sight, g: THREE.BufferGeometry) {
  const p = g.attributes.position, all = [...g.index!.array], c = [0, 1, 2].map(() => new THREE.Vector3()), v = new THREE.Vector3()
  for (let t = 0; t < all.length; t += 3) { for (const j of [0, 1, 2]) c[j].fromBufferAttribute(p, all[t + j]); if ([0, 1, 2].some(j => splinter(sight, c[j]) || splinter(sight, v.lerpVectors(c[j], c[(j + 1) % 3], 0.5)))) all[t + 1] = all[t + 2] = all[t] }
  return all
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
  const file = GUN_FILES[id], key = detail ? `${file}_far` : file
  users.set(key, (users.get(key) ?? 0) + 1)
  const k = await kit(file, detail > 0).catch(e => { users.set(key, users.get(key)! - 1); throw e }), paint = { gun: look.gun, gunCamo: camoOf(id, look) }, skin = await gunskin(k.sheets, paint, !detail), root = new THREE.Group(), parts: Record<string, THREE.Object3D> = {}
  for (const [name, geo] of k.parts) {
    const glass = name === 'lens' ? sightGlass[id] : name === 'pane' ? frontGlass : name === 'glass' ? darkGlass : null, m = new THREE.Mesh(geo, glass ?? skin)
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
async function single(file: string, look: Pick<Look, 'gun' | 'gunCamo'>, layer: number) {
  users.set(file, 1)
  const k = await kit(file, false), root = new THREE.Group(), skin = await gunskin(k.sheets, look, !!layer), m = new THREE.Mesh(k.parts.get('body')!, skin)
  m.layers.set(layer); m.castShadow = m.receiveShadow = true; root.add(m)
  return { root, at: k.at, skin }
}
/** The knife: the handle is in the fist, the blade points to -z with its edge down. */
export async function knife3D(look: Pick<Look, 'gun' | 'gunCamo'>, layer = 0) { const { root, at, skin } = await single('knife', look, layer); return { root, tip: at.tip, skin } }
/** The grenade: it stands upright about the middle of the fist, and lights up at `band`. */
export async function grenade3D(layer = 0) { const { root, at, skin } = await single('grenade', { gun: '#3b4149', gunCamo: 0 }, layer); return { root, band: at.band, skin } }
