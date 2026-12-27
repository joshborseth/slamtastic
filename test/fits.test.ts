/** Parts on guns: put together once for all who wear the same, a step with every picture while somebody plays. */
import { expect, mock, test } from 'bun:test'
import * as THREE from 'three'
import type { Gun3D } from '../client/gfx/guns.ts'
import { COMPENSATOR, FAST, FOREGRIP, REFLEX, withPart } from '../shared/kits.ts'

const box = (x: number) => { const g = new THREE.BoxGeometry(x, x, x); g.computeBoundingBox(); return g }, at = (v: number) => new THREE.Vector3(v, v, v)
const lib = { parts: new Map(['reflex', 'compensator', 'foregrip', 'loop'].map((n, i) => [n, box(0.01 + i / 100)])), at: { 'reflex.eye': at(1), 'reflex.front': at(2), 'compensator.muzzle': at(3), 'foregrip.fore': at(4) }, sheets: {} }
let held = 0
mock.module('../client/gfx/guns.ts', () => ({ GUN_FILES: ['ripsaw', 'hornet'], bring: async (file: string) => file === 'kit' ? lib : { parts: new Map(Object.entries({ body: box(0.3), mag: box(0.05), pump: box(0.06) })), at: places() }, stay: () => { held++ }, leave: () => { held-- }, magazines: async () => new Map([['fast', box(0.07)], ['fast_far', box(0.08)]]) }))
mock.module('../client/gfx/gunskin.ts', () => ({ gunskin: async () => new THREE.MeshStandardMaterial() }))
mock.module('../client/gfx/gunglass.ts', () => ({ darkGlass: new THREE.MeshBasicMaterial(), kitGlass: {} }))
const places = () => ({ eye: at(0), muzzle: at(0.1), fore: at(0.2), rail: at(0.3), nose: at(0.4), under: at(0.5), side: at(0.6) })
const { fitAhead, fitKit } = await import('../client/gfx/kit3d.ts'), { spread } = await import('../client/gfx/spread.ts')
Object.assign(globalThis, { document: { hidden: false } }); let pictures = 0; globalThis.requestAnimationFrame = (f: FrameRequestCallback) => { setTimeout(() => { pictures++; f(0) }, 1); return 0 }

const kitOf = (...parts: number[]) => parts.reduce((k, p, slot) => withPart(k, slot, p), 0), KIT = kitOf(REFLEX, COMPENSATOR, FOREGRIP, FAST)
function gun(far = true): Gun3D {
  const parts = { body: new THREE.Mesh(box(0.3)), mag: new THREE.Mesh(box(0.05)), pump: new THREE.Mesh(box(0.06)) }; for (const [k, m] of Object.entries(parts)) m.name = k
  return { root: new THREE.Group(), id: 0, skin: new THREE.MeshStandardMaterial(), far, paint: { gun: '', gunCamo: 0 }, loose: {}, parts, at: places(), beam: null, front: null, window: null, fist: 0, set() {}, spent: () => null, dispose() {} } as unknown as Gun3D
}
const worn = (g: Gun3D) => Object.values(g.parts).flatMap(o => o!.children.filter(c => c.name === 'kit').map(c => (c as THREE.Mesh).geometry))

test('two guns with the same parts share their shapes, and whoever puts one away leaves the other what it wears', async () => {
  const a = gun(), b = gun(), gone: string[] = []; await fitKit(a, KIT); await fitKit(b, KIT); const all = worn(a); expect(all.length).toBe(3)
  expect(worn(b)).toEqual(all); for (const [i, g] of worn(b).entries()) { expect(g).toBe(all[i]); g.addEventListener('dispose', () => gone.push(g.uuid)) }
  a.dispose(); expect(gone).toEqual([]); expect(worn(a).length).toBe(0); expect(worn(b).length).toBe(3); b.dispose(); expect(held).toBe(0)
})
test('what goes along with one part of the gun is in one piece and where each belongs', async () => {
  const g = gun(); await fitKit(g, KIT); const [body] = g.parts.body.children.map(c => (c as THREE.Mesh).geometry), b = new THREE.Box3()
  // The sight on its rail and the muzzle on its nose.
  for (const [name, to] of [['reflex', 0.3], ['compensator', 0.4]] as const) { const one = lib.parts.get(name)!.clone().translate(to, to, to); one.computeBoundingBox(); b.union(one.boundingBox!) }
  expect(body.boundingBox!.min.distanceTo(b.min)).toBeLessThan(1e-6); expect(body.boundingBox!.max.distanceTo(b.max)).toBeLessThan(1e-6)
  expect(g.at.eye.toArray()).toEqual([1.3, 1.3, 1.3]); expect(g.fist).toBe(1); expect(g.at.fore.x).toBeCloseTo(4.5); await fitKit(g, 0); expect(g.at.eye.toArray()).toEqual([0, 0, 0]); expect(worn(g).length).toBe(0)
})
test('while somebody plays a new kit takes a picture for every step, a known one none, and one that was fitted ahead none either', async () => {
  spread.gentle = true
  try {
    // The grip is there from the kit before, the sight alone on the body is not: brought where it belongs, then measured twice, for its box and for the ball around it.
    const other = kitOf(REFLEX, 0, FOREGRIP, 0); pictures = 0; await fitKit(gun(), other); expect(pictures).toBe(3)
    pictures = 0; await fitKit(gun(), other); expect(pictures).toBe(0)
    const was = held; await fitAhead([[0, KIT], [99, KIT], [0, 0]]); expect(held).toBe(was); pictures = 0; await fitKit(gun(false), KIT); expect(pictures).toBe(0)
  } finally { spread.gentle = false }
})
