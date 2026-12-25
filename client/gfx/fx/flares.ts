/** Short-lived lights: flashes, blasts, jets. The strongest few shine on everything that goes through `lit()`, without shadows. */
import * as THREE from 'three'
import { FLARE_MAX, shared } from '../materials.ts'

type Flare = { x: number; y: number; z: number; r: number; g: number; b: number; reach: number; born: number; life: number }

export class Flares {
  private list: Flare[] = Array.from({ length: 24 }, () => ({ x: 0, y: 0, z: 0, r: 0, g: 0, b: 0, reach: 1, born: -9, life: 0 }))
  private next = 0; private now = 0
  private best: { f: Flare; k: number; say: number }[] = this.list.map(f => ({ f, k: 0, say: 0 }))

  /** A light that dies away over `life` seconds. Zero lasts for one picture. */
  add(at: THREE.Vector3, r: number, g: number, b: number, reach: number, life = 0) {
    const f = this.list[this.next]; this.next = (this.next + 1) % this.list.length
    f.x = at.x; f.y = at.y; f.z = at.z; f.r = r; f.g = g; f.b = b; f.reach = reach; f.born = this.now; f.life = life
  }
  clear() { for (const f of this.list) f.born = -9; shared.flares.value = 0 }
  update(dt: number, eye: THREE.Vector3) {
    for (const b of this.best) {
      const f = b.f, age = this.now - f.born
      b.k = f.life > 0 ? (age < f.life ? (1 - age / f.life) ** 2 : 0) : age <= 0 ? 1 : 0
      // What is weak or far from the eye gives way first.
      b.say = b.k ? (b.k * (f.r + f.g + f.b) * f.reach) / (4 + Math.hypot(f.x - eye.x, f.y - eye.y, f.z - eye.z)) : 0
    }
    this.best.sort((a, b) => b.say - a.say)
    const at = shared.flareAt.value, tint = shared.flareTint.value; let n = 0
    for (; n < FLARE_MAX && this.best[n].say > 0; n++) {
      const { f, k } = this.best[n], o = n * 4
      at[o] = f.x; at[o + 1] = f.y; at[o + 2] = f.z; at[o + 3] = f.reach; tint[o] = f.r * k; tint[o + 1] = f.g * k; tint[o + 2] = f.b * k
    }
    shared.flares.value = n; this.now += dt
  }
}
