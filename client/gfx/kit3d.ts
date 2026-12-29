/** Puts the parts of a kit on a gun: a sight, a muzzle, a grip, a magazine. All of them share one sheet and take the gun's camouflage, and what goes on one gun is drawn in one go. */
import * as THREE from 'three'
import { COMPENSATOR, FAST, FOREGRIP, GRIP, HOLO, LASER, LIGHT, LONG, MAGAZINE, MUZZLE, partOf, QUICKDRAW, REFLEX, SCOPE, SIGHT, SUPPRESSOR } from '../../shared/kits.ts'
import { keep, listed } from './free.ts'
import { darkGlass, kitGlass } from './gunglass.ts'
import { bring, GUN_FILES, leave, magazines, stay, type Gun3D, type PartName, type Shapes } from './guns.ts'
import { gunskin } from './gunskin.ts'
import { joined } from './join.ts'
import { spread } from './spread.ts'

const V = THREE.Vector3, SIDEKICK = 4, BREAKER = 5, MAULER = 6, VERDICT = 2, HORNET = 1, STILETTO = 8
/** What a part is called in `kit.glb`, by the number it has in a kit. The Verdict's second sight is a short scope. */
const SIGHTS: Record<number, string> = { [REFLEX]: 'reflex', [HOLO]: 'holo', [SCOPE]: 'scope' }, MUZZLES: Record<number, string> = { [SUPPRESSOR]: 'suppressor', [COMPENSATOR]: 'compensator', [LONG]: 'long' }, GRIPS: Record<number, string> = { [FOREGRIP]: 'foregrip', [QUICKDRAW]: 'quickdraw', [LASER]: 'laser' }, MAGS = ['', 'extended', 'fast', 'light']
/** Barrels are thick or thin: how wide a muzzle is on each gun, how far it is pushed on, and how much of its length is left. */
const NOSE: Record<number, Record<string, readonly [wide: number, on: number, long?: number]>> = { [SIDEKICK]: { suppressor: [0.84, 0, 0.78], compensator: [0.86, 0, 0.6] }, [VERDICT]: { suppressor: [1.16, 0] }, [BREAKER]: { suppressor: [1.2, 0], long: [1.5, 0.03] }, [MAULER]: { compensator: [1.05, 0] } }
/** A laser stands beside the fore end, but hangs under these. The Sidekick lets go of its lamp for it. */
const ROLL: Record<number, number> = { [SIDEKICK]: Math.PI, [HORNET]: Math.PI, [STILETTO]: Math.PI }
/** The rubber boot with the strap: how wide and long it is drawn, and how it leans with the magazine. */
const BOOT: Record<number, { size: readonly [number, number, number]; lean?: number }> = { 0: { size: [1.02, 1, 0.98], lean: 0.27 }, 1: { size: [0.98, 0.9, 0.68] }, 2: { size: [1.02, 0.8, 1.36] }, 3: { size: [1.1, 1, 1.22] }, 6: { size: [2.1, 1.1, 1.24] }, 7: { size: [1, 1, 1], lean: 0.41 }, 8: { size: [0.92, 0.9, 0.6], lean: 0.33 } }
/** Where the boot goes: the middle of a magazine's lowest centimetre, as it leans. */
function foot(g: THREE.BufferGeometry, lean: number) {
  const p = g.attributes.position, v = new V(), up = new V(0, Math.cos(lean), Math.sin(lean)), ahead = new V(0, -up.z, up.y), box = new THREE.Box3(); let low = 9
  for (let i = 0; i < p.count; i++) low = Math.min(low, v.fromBufferAttribute(p, i).dot(up))
  for (let i = 0; i < p.count; i++) if (v.fromBufferAttribute(p, i).dot(up) < low + 0.01) box.expandByPoint(v.set(v.x, 0, v.dot(ahead)))
  box.getCenter(v); return new V(v.x, 0, 0).addScaledVector(up, low).addScaledVector(ahead, v.z)
}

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

/** One part on its way onto a gun: its name in `kit.glb`, the part of the gun it goes along with, and where. */
type Want = { name: string; on: PartName; m: THREE.Matrix4 }
/** What of these parts goes on this gun. A gun without a place for a part is drawn without it: better than no gun in the hands. */
function wants(gun: Pick<Gun3D, 'id' | 'far'> & { parts: Partial<Record<PartName, unknown>>; at: Gun3D['at'] }, kit: number, mags: Shapes | null) {
  const { id, far, parts, at } = gun, all: Want[] = [], { sight, muzzle, grip, mag } = names(id, kit), add = (name: string, on: PartName, m: THREE.Matrix4) => { all.push({ name, on: parts[on] ? on : 'body', m: m.clone() }) }
  if (sight) add(sight, 'cover', m4.makeTranslation(at.rail!))
  if (muzzle && at.nose) { const [wide, on, long = 1] = NOSE[id]?.[muzzle] ?? [1, 0]; add(muzzle, 'body', m4.makeScale(wide, wide, long).setPosition(at.nose.x, at.nose.y, at.nose.z - on)) }
  const laser = grip === 'laser', to = laser ? at.side : at.under; if (grip && to) add(grip, laser ? 'body' : 'pump', m4.compose(to, laser ? q.setFromAxisAngle(AHEAD, ROLL[id] ?? Math.PI / 2) : q.identity(), new V(1, 1, 1)))
  const boot = BOOT[id]; if (mag === FAST && boot && mags && parts.mag) add('loop', 'mag', m4.compose(foot(mags.get(magazine(mag, far))!, boot.lean ?? 0), q.setFromAxisAngle(ACROSS, boot.lean ?? 0), new V(...boot.size)))
  return all
}
const names = (id: number, kit: number) => ({ sight: id === VERDICT && partOf(kit, SIGHT) === HOLO ? 'short' : SIGHTS[partOf(kit, SIGHT)], muzzle: MUZZLES[partOf(kit, MUZZLE)], grip: GRIPS[partOf(kit, GRIP)], mag: partOf(kit, MAGAZINE) })
const magazine = (mag: number, far: boolean) => `${MAGS[mag]}${far ? '_far' : ''}`

/** What goes along with one part of a gun, in one piece. The next gun with the same parts on it has it at once, and what nobody wears any more stays for a while: people change between the same few guns all evening. */
type Fit = { g: THREE.BufferGeometry; used: number }
const fits = new Map<string, Fit>(), IDLE = 40
const fitName = (gun: Pick<Gun3D, 'id' | 'far'>, on: string, list: readonly Want[]) => `${gun.id}${gun.far ? ' far' : ''} ${on}: ${list.map(w => w.name).join()}`
const byPart = (all: readonly Want[]) => { const l = new Map<PartName, Want[]>(); for (const w of all) l.set(w.on, [...(l.get(w.on) ?? []), w]); return l }
/** Puts together what is not there yet. A step brings one part where it belongs, joins one list of them all, or measures the whole: each goes through every corner. */
function* make(gun: Pick<Gun3D, 'id' | 'far'>, lib: Shapes, all: readonly Want[]) {
  for (const [on, list] of byPart(all)) {
    const name = fitName(gun, on, list); if (fits.has(name)) continue
    const l: THREE.BufferGeometry[] = []; for (const w of list) { l.push(lib.get(w.name)!.clone().applyMatrix4(w.m)); yield }
    const g = l.length > 1 ? yield* joined(l) : l[0]; if (l.length > 1) for (const x of l) x.dispose()
    g.computeBoundingBox(); yield; g.computeBoundingSphere()
    // Another gun may have been quicker.
    if (fits.has(name)) g.dispose(); else fits.set(name, { g: keep(g), used: 0 })
    yield
  }
}
/** While somebody plays, a step with every picture. */
const fit = (gun: Pick<Gun3D, 'id' | 'far'>, lib: Shapes, all: readonly Want[]) => spread.made(make(gun, lib, all))
function wear(name: string) { const f = fits.get(name)!; f.used++; fits.delete(name); fits.set(name, f); return f.g }
function shed(name: string) {
  const f = fits.get(name)!; f.used--
  const idle = [...fits].filter(([, f]) => !f.used); for (const [k, f] of idle.slice(0, Math.max(0, idle.length - IDLE))) { fits.delete(k); f.g.dispose() }
}

/** Puts these parts on, and takes off what was there. Asked again before it is done, the later one counts. `gun.at` tells where eye, muzzle and hand belong now. */
export async function fitKit(gun: Gun3D, kit: number, layer = 0) {
  const own = fitted.get(gun) ?? begin(gun), turn = ++own.turn
  if (own.kit === kit || own.gone) return
  const { sight, muzzle, grip, mag } = names(gun.id, kit); let shapes: Shapes | null = null, mags: Shapes | null = null, marks: Record<string, THREE.Vector3> = {}, all: Want[] = []
  if (kit) {
    const first = !own.skin; if (first) stay('kit', gun.far)
    const [lib, other] = await Promise.all([library(gun.far), mag ? magazines(gun.id) : null]).catch(e => { if (first) leave('kit', gun.far); throw e }), skin = own.skin ?? await gunskin(lib.sheets, gun.paint, !gun.far)
    // Two calls at once each asked for a skin: one is enough. And the gun may be gone by now.
    if (first && (own.skin || own.gone)) { if (skin !== own.skin) skin.dispose(); leave('kit', gun.far) } else own.skin = skin
    if (turn !== own.turn) return
    shapes = lib.parts; marks = lib.at; mags = other; all = wants(gun, kit, mags); await fit(gun, shapes, all)
    if (turn !== own.turn) return
  }
  if (shapes) for (const _ of make(gun, shapes, all)); // Nothing is left to do here, unless what nobody wore was thrown out while we waited.
  own.away(); own.kit = kit
  const undo: (() => void)[] = []; own.away = () => { for (const u of undo.splice(0)) u(); own.away = () => {} }
  if (!shapes) return
  const { parts, at } = gun, skin = own.skin!, far = gun.far, was = Object.fromEntries((['eye', 'muzzle', 'fore'] as const).map(k => [k, at[k].clone()])); undo.push(() => { for (const k in was) at[k as 'eye'].copy(was[k]); gun.beam = gun.front = gun.window = null; gun.fist = 0 })
  const glass: [THREE.Object3D, THREE.BufferGeometry, THREE.Material][] = [], gone: string[] = [], mark = (name: string, k: string) => { const w = all.find(w => w.name === name)!; return marks[`${name}.${k}`]?.clone().applyMatrix4(w.m) ?? null }, has = (name: string | undefined) => all.some(w => w.name === name)

  if (sight) {
    gone.push('sight', 'post'); const on = parts.cover, { m } = all.find(w => w.name === sight)!; at.eye.copy(mark(sight, 'eye')!)
    for (const k of ['lens', 'pane', 'glass', 'ironRear', 'ironFront', 'ironDots'] as const) if (parts[k as 'lens']) { const o = parts[k as 'lens']!; o.visible = false; undo.push(() => { o.visible = true }) }
    for (const [k, g] of shapes) if (k.startsWith(`${sight}.`)) { const own = g.clone().applyMatrix4(m), what = k.slice(sight.length + 1); glass.push([on ?? parts.body, own, what === 'lens' ? kitGlass[sight as 'reflex'] : darkGlass]); if (sight === 'scope' && what === 'lens') { own.computeBoundingBox(); const b = own.boundingBox!; gun.window = { at: b.getCenter(new V()), wide: (b.max.y - b.min.y) / 2 + 0.0012 } } }
    gun.front = mark(sight, 'front')
  }
  if (has(muzzle)) { gone.push('muzzle'); at.muzzle.copy(mark(muzzle, 'muzzle')!) }
  if (has(grip)) {
    const laser = grip === 'laser'; gone.push(laser ? 'lamp' : 'stop')
    if (laser) gun.beam = mark(grip, 'beam'); else { at.fore.copy(mark(grip, 'fore')!); gun.fist = grip === 'foregrip' ? 1 : 2 }
  }
  if (mag && mags) {
    const geo = mags.get(magazine(mag, far))!, m = parts.mag as THREE.Mesh | undefined
    if (m) { const old = m.geometry; m.geometry = geo; undo.push(() => { m.geometry = old }) }
    else { if (mag !== FAST) gone.push('tube'); if (mag === LIGHT) gone.push('shells'); const o = new THREE.Mesh(geo, gun.skin); dress(o, 'kit', layer, true); parts.body.add(o); undo.push(() => o.removeFromParent()) }
  }

  for (const [on, list] of byPart(all)) { const name = fitName(gun, on, list), mesh = new THREE.Mesh(wear(name), skin); dress(mesh, 'kit', layer, true); parts[on]!.add(mesh); undo.push(() => { mesh.removeFromParent(); shed(name) }) }
  for (const [o, g, material] of glass) { const mesh = new THREE.Mesh(g, material); dress(mesh, 'pane', layer, false); if (material.transparent) mesh.renderOrder = 5; o.add(mesh); undo.push(() => { mesh.removeFromParent(); g.dispose() }) }
  for (const o of [parts.body, parts.cover] as (THREE.Mesh | undefined)[]) if (o) { const less = without(o, gun.loose, gone); if (less) undo.push(less) }
}
const dress = (m: THREE.Mesh, name: string, layer: number, shade: boolean) => { m.name = name; m.layers.set(layer); m.castShadow = m.receiveShadow = shade }
/** Draws a part of the gun without what came off. All corners stay where they are on the card, only the list of triangles is a new one. */
function without(o: THREE.Mesh, loose: Gun3D['loose'], gone: string[]) {
  const holes = gone.map(k => loose[k]).filter(l => l && l.part === o.name); if (!holes.length) return
  const all = o.geometry
  o.geometry = listed(all, gone.join(), () => {
    const ix = all.index!, left = new Uint16Array(ix.count - holes.reduce((n, h) => n + h.n, 0))
    let n = 0; for (let from = 0; from < ix.count;) { const hole = holes.find(h => h.at === from), to = hole ? from + hole.n : Math.min(ix.count, ...holes.filter(h => h.at > from).map(h => h.at)); if (!hole) { left.set((ix.array as Uint16Array).subarray(from, to), n); n += to - from } from = to }
    return new THREE.BufferAttribute(left, 1)
  })
  return () => { o.geometry = all }
}

/** Behind the loading screen: all parts and every gun's other magazines, so that a new kit in the middle of a match, ours or anybody's, waits for nothing. The `whole` ones are for our own hands and the killcam: they fill some of the graphics card. Call the answer when the match is over. */
export async function stockKits(whole: boolean) {
  const held = whole ? [true, false] : [true]; for (const far of held) stay('kit', far)
  // Only the light ones are on everybody. What else does not arrive is asked for again when somebody wants it.
  await Promise.all([library(true), whole ? library(false).catch(() => {}) : null, ...GUN_FILES.map((_, id) => magazines(id).catch(() => {}))])
  return () => { for (const far of held) leave('kit', far) }
}
/** Fits these parts to guns nobody holds yet, one after the other: whoever comes back with another class has it in hand at once. */
export async function fitAhead(guns: readonly (readonly [gun: number, kit: number])[]) {
  for (const [id, kit] of guns) if (kit && GUN_FILES[id]) {
    const file = GUN_FILES[id]; stay(file, false); stay('kit', false)
    try {
      const [lib, gun, mags] = await Promise.all([library(false), bring(file, false), partOf(kit, MAGAZINE) ? magazines(id) : null])
      await fit({ id, far: false }, lib.parts, wants({ id, far: false, parts: Object.fromEntries(gun.parts), at: gun.at as Gun3D['at'] }, kit, mags))
    } catch { /* It is asked for again when it is taken in hand. */ } finally { leave(file, false); leave('kit', false) }
  }
}
export const kitted = (gun: Gun3D) => fitted.get(gun)?.kit ?? 0

