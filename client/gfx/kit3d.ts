/** Puts the parts of a kit on a gun: a sight, a muzzle, a grip, a magazine. All of them share one sheet and take the gun's camouflage, and what goes on one gun is drawn in one go. */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { COMPENSATOR, FAST, FOREGRIP, GRIP, HOLO, LASER, LIGHT, LONG, MAGAZINE, MUZZLE, partOf, QUICKDRAW, REFLEX, SCOPE, SIGHT, SUPPRESSOR } from '../../shared/kits.ts'
import { darkGlass, frontGlass, kitGlass } from './gunglass.ts'
import { bring, GUN_FILES, leave, magazines, stay, type Gun3D, type Shapes } from './guns.ts'
import { gunskin } from './gunskin.ts'

const V = THREE.Vector3, BREAKER = 5, MAULER = 6, VERDICT = 2, HORNET = 1
/** What a part is called in `kit.glb`, by the number it has in a kit. The Verdict's second sight is a short scope. */
const SIGHTS: Record<number, string> = { [REFLEX]: 'reflex', [HOLO]: 'holo', [SCOPE]: 'scope' }, MUZZLES: Record<number, string> = { [SUPPRESSOR]: 'suppressor', [COMPENSATOR]: 'compensator', [LONG]: 'long' }, GRIPS: Record<number, string> = { [FOREGRIP]: 'foregrip', [QUICKDRAW]: 'quickdraw', [LASER]: 'laser' }, MAGS = ['', 'extended', 'fast', 'light']
/** Barrels are thick or thin: how wide a muzzle is on each gun, and how far it is pushed on. */
const NOSE: Record<number, Record<string, readonly [number, number]>> = { [VERDICT]: { suppressor: [1.16, 0] }, [BREAKER]: { suppressor: [1.2, 0], long: [1.5, 0.03] }, [MAULER]: { compensator: [1.05, 0] } }
/** A laser stands beside the fore end, but hangs under the Hornet. */
const ROLL: Record<number, number> = { [HORNET]: Math.PI }
/** The rubber boot with the strap: how wide and long it is drawn, and how it leans with the magazine. */
const BOOT: Record<number, { size: readonly [number, number, number]; lean?: number }> = { 0: { size: [1.02, 1, 0.98], lean: 0.27 }, 1: { size: [0.98, 0.9, 0.68] }, 2: { size: [1.02, 0.8, 1.36] }, 3: { size: [1.1, 1, 1.22] }, 6: { size: [2.1, 1.1, 1.24] } }

type Fitted = { kit: number; turn: number; skin: THREE.Material | null; gone: boolean; away: () => void }
const fitted = new WeakMap<Gun3D, Fitted>()
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), AHEAD = new V(0, 0, 1), ACROSS = new V(1, 0, 0)

function begin(gun: Gun3D) {
  const own: Fitted = { kit: 0, turn: 0, skin: null, gone: false, away: () => {} }, { dispose } = gun; fitted.set(gun, own)
  gun.dispose = () => { if (own.gone) return; own.gone = true; own.turn++; own.away(); if (own.skin) { own.skin.dispose(); leave('kit', gun.far) } dispose() }
  return own
}
/** The parts everybody shares, kept as long as somebody holds one. */
const library = (far: boolean) => bring('kit', far)

/** Puts these parts on, and takes off what was there. Asked again before it is done, the later one counts. `gun.at` tells where eye, muzzle and hand belong now. */
export async function fitKit(gun: Gun3D, kit: number, layer = 0) {
  const own = fitted.get(gun) ?? begin(gun), turn = ++own.turn
  if (own.kit === kit || own.gone) return
  const sight = gun.id === VERDICT && partOf(kit, SIGHT) === HOLO ? 'short' : SIGHTS[partOf(kit, SIGHT)], muzzle = MUZZLES[partOf(kit, MUZZLE)], grip = GRIPS[partOf(kit, GRIP)], mag = partOf(kit, MAGAZINE)
  let shapes: Shapes | null = null, mags: Map<string, THREE.BufferGeometry> | null = null
  if (kit) {
    const first = !own.skin; if (first) stay('kit', gun.far)
    const [lib, other] = await Promise.all([library(gun.far), mag ? magazines(gun.id) : null]).catch(e => { if (first) leave('kit', gun.far); throw e }), skin = own.skin ?? await gunskin(lib.sheets, gun.paint, !gun.far)
    // Two calls at once each asked for a skin: one is enough. And the gun may be gone by now.
    if (first && (own.skin || own.gone)) { if (skin !== own.skin) skin.dispose(); leave('kit', gun.far) } else own.skin = skin
    if (turn !== own.turn) return
    shapes = lib.parts; mags = other
  }
  own.away(); own.kit = kit
  const undo: (() => void)[] = []; own.away = () => { for (const u of undo.splice(0)) u(); own.away = () => {} }
  if (!shapes) return
  const { parts, at } = gun, skin = own.skin!, far = gun.far, was = Object.fromEntries((['eye', 'muzzle', 'fore'] as const).map(k => [k, at[k].clone()])); undo.push(() => { for (const k in was) at[k as 'eye'].copy(was[k]); gun.beam = gun.front = gun.window = null; gun.fist = 0 })
  const lib = shapes, marks = (await library(far)).at
  /** What is put on, by the part of the gun it goes along with. */
  const loads = new Map<THREE.Object3D, THREE.BufferGeometry[]>(), glass: [THREE.Object3D, THREE.BufferGeometry, THREE.Material][] = [], gone: string[] = []
  const put = (name: string, on: THREE.Object3D | undefined, m: THREE.Matrix4) => {
    const o = on ?? parts.body, g = lib.get(name)!.clone().applyMatrix4(m); loads.set(o, [...(loads.get(o) ?? []), g]); return (k: string) => marks[`${name}.${k}`]?.clone().applyMatrix4(m) ?? null
  }

  if (sight) {
    gone.push('sight', 'post'); const on = parts.cover, m = m4.makeTranslation(at.rail!).clone(), mark = put(sight, on, m); at.eye.copy(mark('eye')!)
    for (const k of ['lens', 'pane', 'glass'] as const) if (parts[k as 'lens']) { const o = parts[k as 'lens']!; o.visible = false; undo.push(() => { o.visible = true }) }
    for (const [k, g] of lib) if (k.startsWith(`${sight}.`)) { const own = g.clone().applyMatrix4(m), what = k.slice(sight.length + 1); glass.push([on ?? parts.body, own, what === 'lens' ? kitGlass[sight as 'reflex'] : darkGlass]); if (sight === 'scope' && what === 'lens') { own.computeBoundingBox(); const b = own.boundingBox!; gun.window = { at: b.getCenter(new V()), wide: (b.max.y - b.min.y) / 2 + 0.0012 } } }
    gun.front = mark('front')
  }
  if (muzzle) {
    gone.push('muzzle'); const [wide, on] = NOSE[gun.id]?.[muzzle] ?? [1, 0]
    at.muzzle.copy(put(muzzle, undefined, m4.makeScale(wide, wide, 1).setPosition(at.nose!.x, at.nose!.y, at.nose!.z - on).clone())('muzzle')!)
  }
  if (grip) {
    const laser = grip === 'laser', to = laser ? at.side! : at.under!, turned = laser ? q.setFromAxisAngle(AHEAD, ROLL[gun.id] ?? Math.PI / 2) : q.identity()
    if (!laser) gone.push('stop')
    const mark = put(grip, laser ? undefined : parts.pump, m4.compose(to, turned, new V(1, 1, 1)).clone())
    if (laser) gun.beam = mark('beam'); else { at.fore.copy(mark('fore')!); gun.fist = grip === 'foregrip' ? 1 : 2 }
  }
  if (mag) {
    const geo = mags!.get(`${MAGS[mag]}${far ? '_far' : ''}`)!, m = parts.mag as THREE.Mesh | undefined
    if (m) {
      const old = m.geometry; m.geometry = geo; undo.push(() => { m.geometry = old })
      const boot = BOOT[gun.id]
      if (mag === FAST && boot) { const b = geo.boundingBox!, foot = new V((b.min.x + b.max.x) / 2, b.min.y, (b.min.z + b.max.z) / 2); if (gun.id === 0) foot.set(foot.x, b.min.y + 0.008, b.min.z + 0.043); put('loop', m, m4.compose(foot, q.setFromAxisAngle(ACROSS, boot.lean ?? 0), new V(...boot.size)).clone()) }
    } else { if (mag !== FAST) gone.push('tube'); if (mag === LIGHT) gone.push('shells'); const o = new THREE.Mesh(geo, gun.skin); dress(o, 'kit', layer, true); parts.body.add(o); undo.push(() => o.removeFromParent()) }
  }

  for (const [o, list] of loads) {
    const g = list.length > 1 ? mergeGeometries(list) : list[0]; if (list.length > 1) for (const x of list) x.dispose()
    g.computeBoundingBox(); g.computeBoundingSphere(); const mesh = new THREE.Mesh(g, skin); dress(mesh, 'kit', layer, true); o.add(mesh); undo.push(() => { mesh.removeFromParent(); g.dispose() })
  }
  for (const [o, g, material] of glass) { const mesh = new THREE.Mesh(g, material); dress(mesh, 'pane', layer, false); if (material.transparent) mesh.renderOrder = 5; o.add(mesh); undo.push(() => { mesh.removeFromParent(); g.dispose() }) }
  for (const o of [parts.body, parts.cover] as (THREE.Mesh | undefined)[]) if (o) { const less = without(o, gun.loose, gone); if (less) undo.push(less) }
}
const dress = (m: THREE.Mesh, name: string, layer: number, shade: boolean) => { m.name = name; m.layers.set(layer); m.castShadow = m.receiveShadow = shade }
/** Draws a part of the gun without what came off. All corners stay where they are on the card, only the list of triangles is a new one. */
function without(o: THREE.Mesh, loose: Gun3D['loose'], gone: string[]) {
  const holes = gone.map(k => loose[k]).filter(l => l && l.part === o.name); if (!holes.length) return
  const all = o.geometry, ix = all.index!, geo = new THREE.BufferGeometry(), left = new Uint16Array(ix.count - holes.reduce((n, h) => n + h.n, 0))
  let n = 0; for (let from = 0; from < ix.count;) { const hole = holes.find(h => h.at === from), to = hole ? from + hole.n : Math.min(ix.count, ...holes.filter(h => h.at > from).map(h => h.at)); if (!hole) { left.set((ix.array as Uint16Array).subarray(from, to), n); n += to - from } from = to }
  for (const [k, a] of Object.entries(all.attributes)) geo.setAttribute(k, a)
  geo.setIndex(new THREE.BufferAttribute(left, 1)); geo.boundingBox = all.boundingBox; geo.boundingSphere = all.boundingSphere; o.geometry = geo
  // The corners belong to the whole gun: they must not go with this list.
  return () => { o.geometry = all; for (const k in geo.attributes) geo.deleteAttribute(k); geo.dispose() }
}

/** Behind the loading screen: the light version of all parts. The whole ones and every gun's other magazines come along quietly once the match has `begun`, so a new kit in the middle of it waits for nothing. A `lean` card gets the whole ones only when they are in our own hands. Call the answer when the match is over. */
export async function stockKits(begun: Promise<void>, lean: boolean) {
  let over = false; const held = [true]; stay('kit', true); await library(true)
  const rest = async () => { await begun; if (over) return; if (!lean) { held.push(false); stay('kit', false) } await Promise.all([lean ? null : library(false), ...GUN_FILES.map((_, id) => (id === 4 ? null : magazines(id)))]).catch(() => {}) }
  void rest(); return () => { over = true; for (const far of held) leave('kit', far) }
}
/** The glass of all sights, too small to see. It stands in the place while that is made ready, so the first scope of a match compiles nothing. */
export function panes() {
  const g = new THREE.PlaneGeometry(0.001, 0.001), all = new THREE.Group(); g.setAttribute('disc', g.attributes.uv); all.add(...[kitGlass.reflex, frontGlass, darkGlass].map(m => new THREE.Mesh(g, m))); return all
}
export const kitted = (gun: Gun3D) => fitted.get(gun)?.kit ?? 0

