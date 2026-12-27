/** Everything effects are made with, in one hand: what floats, flies, glows, lies and shines. */
import * as THREE from 'three'
import type { Cast } from '../soldier.ts'
import { uniforms } from '../materials.ts'
import { wind } from '../wind.ts'
import { clock, spawn } from './air.ts'
import { Beams } from './beams.ts'
import { Bits } from './bits.ts'
import { Brass } from './brass.ts'
import { Chips } from './chips.ts'
import { Clouds } from './clouds.ts'
import { Flares } from './flares.ts'
import { Marks } from './marks.ts'
import { pictures } from './pictures.ts'
import { Warps } from './warps.ts'

export const V = THREE.Vector3
export type V = THREE.Vector3
export const rnd = (a: number, b: number) => a + Math.random() * (b - a)
export const any = (n: number) => (Math.random() - 0.5) * 2 * n
export const pick = (first: number, many: number) => first + Math.floor(Math.random() * many)

/** First cells of the sheets, by what they show. */
export const BLAST = 0, PUFF = [100, 132] as const, JETS = [164, 196] as const, WISP = 228, FLAME = 260, SPIKES = [292, 308] as const, KICK = 324, BURST = 400, SPRAY = 416, CROWN = 432, DROP = 448, THREAD = 454
export const SIDE = 0, WIDE = 4, BIG = 6, FRONT = 8, SOFT = 12, GLINT = 13, LINE = 14, SHOCK = 15, SPARK = 16, EVEN = 17, RING = 18, SHARD = 20, ARC = 21, EMBER = 23, SPECK = 27, RAYS = 29, STAR = 30

const CELL = 0.7, DOWN = new V(0, -1, 0), from = new V(), hit = new V(), grip = new THREE.Matrix4()
export class Kit {
  readonly group = new THREE.Group()
  readonly smoke = new Bits(1600, 'matter', pictures().matter, p => this.sun(p)); readonly glow = new Bits(1600, 'light', pictures().light)
  /** The same for what happens at the end of our own gun. Its place is counted from the muzzle, with the barrel along -z. */
  readonly nearSmoke = new Bits(64, 'matter', pictures().matter, () => this.sun(this.eye.position), true); readonly nearGlow = new Bits(128, 'light', pictures().light, null, true)
  readonly clouds: Clouds
  readonly beams = new Beams(); readonly chips = new Chips(500, p => this.sun(p)); readonly holes: Marks; readonly stains: Marks; readonly brass: Brass; readonly flares = new Flares(); readonly warps = new Warps()
  /** Our gun, if it can be seen. */
  gun: { root: THREE.Object3D; muzzle: V } | null = null
  /** How hard the camera shakes. */
  shake = 0
  private waits: { at: number; run: () => void }[] = []

  constructor(readonly cast: Cast, readonly eye: THREE.Camera) {
    this.holes = new Marks(cast, 200, 1); this.stains = new Marks(cast, 80, 6); this.brass = new Brass(cast, eye); this.clouds = new Clouds(cast)
    for (const b of [this.nearSmoke, this.nearGlow]) b.mesh.onBeforeRender = () => { if (this.gun) b.mesh.matrixWorld.multiplyMatrices(this.gun.root.matrixWorld, grip.makeTranslation(this.gun.muzzle)) }
    this.group.add(this.chips.mesh, this.holes.mesh, this.stains.mesh, this.clouds.mesh, this.beams.mesh, this.smoke.mesh, this.glow.mesh, this.nearSmoke.mesh, this.nearGlow.mesh, this.brass.group)
  }
  /** 1 where the sun shines, next to nothing in the shade. Asked for once for every bit of the place, and remembered: neither walls nor the sun move. */
  sun(p: V) {
    const key = Math.floor(p.x / CELL) * 4e6 + Math.floor(p.y / CELL) * 2e3 + Math.floor(p.z / CELL); let s = this.sunny.get(key)
    if (s === undefined) { if (this.sunny.size > 9000) this.sunny.clear(); this.sunny.set(key, (s = this.cast(from.copy(p).addScaledVector(DOWN, -0.08), uniforms.uSun.value, 80, hit) < 80 ? 0.06 : 1)) }
    return s
  }
  private sunny = new Map<number, number>()
  /** The height of the floor below. */
  floor(p: V, deep = 9) { const t = this.cast(from.copy(p).setY(p.y + 0.1), DOWN, deep, hit); return t < deep ? from.y - t : -99 }
  /** How much of an effect is worth drawing at this distance. */
  some(p: V, n: number) { return Math.max(1, Math.round(n * Math.min(1, Math.max(0.3, 1.25 - this.eye.position.distanceTo(p) / 60)))) }
  /** Does something later in the same clock, so it waits in slow motion too. */
  later(wait: number, run: () => void) { this.waits.push({ at: spawn.now + wait, run }) }
  /** Bends the picture around a place: `much` 1 is hard to miss. `ring` runs outward, or else it shimmers like hot air. */
  bend(at: V, ring: boolean, a: number, b: number, life: number, much: number, up = 0) { this.warps.bits.add(at, 0, up, 0, { life, a, b, pic: ring ? SHOCK : SOFT, r: Math.random(), rot: 0, k: much * 0.02, rise: ring || life < 0.01 ? 0 : 0.15, fade: life < 0.01 ? 0 : 1, soft: 0.3 }) }
  /** Shakes the camera: `much` at one metre, less farther away. */
  jolt(at: V, much: number) { this.shake = Math.max(this.shake, Math.min(1, much / Math.max(1, this.eye.position.distanceTo(at)))) }

  /** Empties the air. */
  cut() { this.waits.length = 0; this.shake = 0; for (const x of [this.smoke, this.glow, this.nearSmoke, this.nearGlow, this.beams, this.chips, this.flares, this.warps.bits]) x.clear(); this.clouds.clear() }
  clear() { this.cut(); this.holes.clear(); this.stains.clear(); this.brass.clear() }
  update(dt: number) {
    for (let i = this.waits.length - 1; i >= 0; i--) if (this.waits[i].at <= spawn.now) this.waits.splice(i, 1)[0].run()
    this.brass.update(dt); this.clouds.update(dt); this.flares.update(dt, this.eye.position); this.shake *= Math.exp(-dt * 5)
    clock.uNow.value = spawn.now; clock.uWind.value.set(wind.value.x, 0, wind.value.y).multiplyScalar(wind.value.z * 0.55)
    for (const x of [this.smoke, this.glow, this.nearSmoke, this.nearGlow, this.beams, this.chips, this.holes, this.stains, this.warps.bits]) x.update()
    spawn.now += dt
  }
  dispose() { this.clear(); for (const x of [this.smoke, this.glow, this.nearSmoke, this.nearGlow, this.beams, this.chips, this.warps.bits]) { x.mesh.geometry.dispose(); (x.mesh.material as THREE.Material).dispose() } this.holes.dispose(); this.stains.dispose(); this.brass.dispose(); this.clouds.dispose(); this.warps.dispose() }
}
