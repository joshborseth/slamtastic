import { expect, test } from 'bun:test'
import * as THREE from 'three'
import { Gait, LONG } from '../client/gfx/hands/gait.ts'
import { HOLDS } from '../client/gfx/hands/holds.ts'
import { ITEMS, LEAVES, PRICK, using, type Item } from '../client/gfx/hands/items.ts'
import { Reach } from '../client/gfx/hands/places.ts'
import type { Game } from '../client/game.ts'
import { WebGLAttributes } from 'three/src/renderers/webgl/WebGLAttributes.js'
import { WebGLGeometries } from 'three/src/renderers/webgl/WebGLGeometries.js'
import type { Effects } from '../client/gfx/fx.ts'
import type { Gun3D } from '../client/gfx/guns.ts'
import { Shins } from '../client/gfx/hands/shins.ts'
import { NAMES } from '../client/gfx/soldier/bones.ts'
import { Magazines } from '../client/match/magazines.ts'
import { Self } from '../client/match/self.ts'
import * as L from '../shared/layout.ts'

const all = Object.keys(ITEMS) as Item[], deg = 180 / Math.PI

test('no throw goes across the middle of the picture, and each thing leaves the hand when the rules let go of it', () => {
  for (const item of all) for (const held of [0, 1]) {
    const r = new Reach('L'), tip = new THREE.Vector3(); let gone = -1
    if (held && !ITEMS[item].hold) continue
    for (let n = held ? -30 : 0; n <= 100; n++) {
      const t = n / 100, there = using(r, item, t < 0 ? -1 : t, t < 0 ? 1 : 0, (n + 30) / 60, { x: 0.12, y: -0.12, z: -0.3 })
      if (!there && gone < 0) gone = t
      if (item === 'stim' || r.k < 0.5) continue
      for (const far of [0, 0.09, 0.18]) { tip.copy(r.wrist).addScaledVector(r.f, far); expect(Math.hypot(tip.x, tip.y) / -tip.z * deg, `${item} ${t} ${far}`).toBeGreaterThan(5) }
    }
    if (item !== 'stim') expect(gone).toBeCloseTo(LEAVES, 1)
  }
  expect(PRICK * L.NEEDLE).toBeCloseTo(L.NEEDLE - L.IN, 5)
})

test('out of a cancelled slide the gun is where the shots go within a tenth of a second, and ten in a row end like the first', () => {
  const g = new Gait(), dt = 1 / 120, body = { gun: 0, ads: 0, speed: 8.5, ground: true, carry: false, work: 0, reload: -1, empty: false, melee: -1, nade: -1, swap: -1, shot: 9, turnX: 0, turnY: 0, low: 0, up: 0 }, ends: number[] = []
  for (let n = 0; n < 10; n++) {
    g.slide(1); for (let t = 0; t < 0.16; t += dt) g.step(dt, { ...body, sprint: 0, slide: true, low: 1 }, 1, 0)
    expect(g.slid).toBeGreaterThan(0.95)
    g.cancel(1); for (let t = 0; t < 0.1; t += dt) g.step(dt, { ...body, sprint: 0, slide: false }, 1, 0)
    const at = new THREE.Vector3(...HOLDS[0].hip), e = new THREE.Euler(...HOLDS[0].turn, 'YXZ'); g.lie(at, e, HOLDS[0], 1, 1, 0, 0)
    expect(g.slid).toBeLessThan(0.1); expect(Math.abs(e.x - HOLDS[0].turn[0])).toBeLessThan(0.09); expect(Math.abs(e.y - HOLDS[0].turn[1])).toBeLessThan(0.06); expect(at.y).toBeLessThan(HOLDS[0].hip[1] + 0.03); ends.push(at.y)
    for (let t = 0; t < 1; t += dt) g.step(dt, { ...body, sprint: Math.min(L.FLAT_OUT, t / 0.12), flat: 1, slide: false }, 1, 0)
    expect(g.run).toBeGreaterThan(0.99); expect(g.high).toBeGreaterThan(0.95)
  }
  expect(Math.max(...ends) - Math.min(...ends)).toBeLessThan(0.002); expect(LONG.high[0][0]).toBeGreaterThan(0.2)
})

test('our own legs borrow the corners of a soldier, and whoever they were borrowed from keeps them on the card', () => {
  const soldier = () => {
    const g = new THREE.BufferGeometry(), leg = NAMES.indexOf('legL')
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(12).fill(leg), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array([255, 0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0]), 4)); g.setIndex([0, 1, 2])
    return { shape: g, range: [0, 3] as [number, number], paint: new THREE.MeshBasicMaterial() }
  }
  // three.js's own books over a card that only counts what is still on it.
  let much = 0; const gl = new Proxy({ createBuffer: () => ({ n: ++much }), deleteBuffer: () => { much-- } }, { get: (o, k) => o[k as 'createBuffer'] ?? (() => 0) }) as unknown as WebGL2RenderingContext, corners = new WebGLAttributes(gl), shapes = new (WebGLGeometries as unknown as new (...a: unknown[]) => WebGLGeometries)(gl, corners, { memory: { geometries: 0 } }, { releaseStatesOfGeometry() {} })
  const draw = (g: THREE.BufferGeometry) => { shapes.get(new THREE.Object3D(), g); shapes.update(g); corners.update(g.index!, 1) }, legs = new Shins(), [a, b, c] = [soldier(), soldier(), soldier()]
  // Their clothes change while they are there and we have slid: their corners stay until they are gone, and with them goes what the legs had.
  draw(a.shape); legs.wear(a); expect(legs.mesh.geometry.index!.count).toBe(3); draw(legs.mesh.geometry)
  legs.wear(b); expect(much).toBeGreaterThanOrEqual(4); a.shape.dispose(); expect(much).toBe(0)
  // Only the legs were ever drawn: the renderer does not know the soldier, and yet nothing may stay behind.
  draw(legs.mesh.geometry); b.shape.dispose(); expect(much).toBe(0)
  legs.wear(c); draw(legs.mesh.geometry); legs.dispose(); c.shape.dispose(); expect(much).toBe(0)
})

test('a case leaves the gun with the shot, or when the bolt or the pump is pulled, and never out of a gun that was only taken up', () => {
  const thrown: number[] = [], view = { camera: new THREE.PerspectiveCamera(), near: new THREE.PerspectiveCamera() }, still = new THREE.Vector3(), dt = 1 / 120; let now = 0
  const mags = new Magazines({ shell: () => { thrown.push(now) } } as unknown as Effects, view)
  /** When cases fly if `gun` fires at these times. */
  const fire = (gun: number, shots: number[], hidden = false) => { let shot = 9; thrown.length = 0; mags.reset(); for (now = 0; now < 4; now += dt) { shot += dt; if (shots.some(t => now >= t && now < t + dt)) shot = 0; mags.frame({ gun: { id: gun, parts: {} } as Gun3D, port: p => p }, { gun, reload: -1, empty: false, shot }, still, hidden) } return thrown.map(t => Math.round(t * 20) / 20) }
  expect(fire(0, [1, 1.1, 1.2])).toEqual([1, 1.1, 1.2]); expect(fire(2, [1, 2.2])).toEqual([1.45, 2.65]); expect(fire(5, [1, 2])).toEqual([1.25, 2.25]); expect(fire(2, [1], true)).toEqual([])
  // The pistol fires, and the rifle comes up before its own bolt would have been pulled.
  for (const [gun, shot] of [[4, 0], [4, 0.1], [2, 9], [2, 9.1], [2, 9.6]]) mags.frame({ gun: { id: gun, parts: {} } as Gun3D, port: p => p }, { gun, reload: -1, empty: false, shot }, still, false)
  expect(thrown.length).toBe(1)
})
test('a shot stays with the gun that fired it: no bolt works by itself because the pistol went off before the swap', () => {
  const idle: any = new Proxy(() => {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : idle), apply: () => idle }), ev = { u: new Uint32Array(L.EventWords), f: new Float32Array(L.EventWords) }
  const rules = { own: { u: new Uint32Array(L.PlayerWords), f: new Float32Array(L.PlayerWords) }, ev, arsenal: { of: () => ({ [L.Gun.gap]: 1.15 }) }, under: () => '' }, self = new Self(new Proxy({ rules }, { get: (o, k) => (k === 'rules' ? o.rules : idle) }) as unknown as Game), did = (kind: number, gun: number) => { ev.u[0] = kind; ev.u[2] = gun; (self as unknown as { did(o: number): void }).did(0) }
  did(L.E_SHOT, 4); expect([self.shot, self.spent]).toEqual([0, 0]); did(L.E_SWAP, 2); expect([self.shot, self.spent]).toEqual([0, 9])
  // Unless the rifle itself was put away in the middle of it.
  rules.own.f[L.Player.fire_cd] = 0.8; did(L.E_SWAP, 2); expect(self.spent).toBeCloseTo(0.35)
})
