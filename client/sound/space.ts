/** Feels out the space around the ears with rays: how big it is, whether it has a roof, and what stands between us and a sound. */
import * as THREE from 'three'
import type { Cast } from '../gfx/soldier.ts'
import { ramp } from '../sums.ts'

export type At = { x: number; y: number; z: number }
export const PLACES = ['room', 'hall', 'yard', 'open'] as const
export type Place = (typeof PLACES)[number]
const o = new THREE.Vector3(), d = new THREE.Vector3(), n = new THREE.Vector3(), FAR = 60

export class Space {
  /** How much the place is each of these. They add up to 1. */
  readonly is: Record<Place, number> = { room: 0, hall: 0, yard: 0, open: 1 }
  /** 1 under a roof, 0 under the sky. */
  roof = 0
  private turn = 0; private walls = new Map<string, { k: number; until: number }>()
  cast: Cast | null = null
  /** A few rays a few times a second are enough: each round looks between the last ones. */
  feel(ear: At) {
    if (!this.cast) return
    this.turn += 0.39; let size = 0, over = 0
    for (let i = 0; i < 8; i++) { const a = this.turn + (i * Math.PI) / 4; size += this.ray(ear, Math.cos(a), 0.05, Math.sin(a), FAR) / 8 }
    for (let i = 0; i < 5; i++) { const a = this.turn + (i * Math.PI) / 2; over += (i ? this.ray(ear, Math.cos(a) * 0.55, 0.83, Math.sin(a) * 0.55, 18) : this.ray(ear, 0, 1, 0, 18)) < 17.9 ? 0.2 : 0 }
    const roof = ramp(over, 0.35, 0.85), big = ramp(size, 5, 13), wide = ramp(size, 14, 34), k = 0.4, want = { room: roof * (1 - big), hall: roof * big, yard: (1 - roof) * (1 - wide), open: (1 - roof) * wide }
    this.roof += (roof - this.roof) * k; for (const p of PLACES) this.is[p] += (want[p] - this.is[p]) * k
  }
  private ray(from: At, x: number, y: number, z: number, max: number) { return this.cast!(o.set(from.x, from.y, from.z), d.set(x, y, z), max, n) }
  private free(a: At, up: number, side: number, b: At, up2: number) {
    const dx = b.x - a.x, dz = b.z - a.z, flat = Math.hypot(dx, dz) || 1, x = a.x + (dz / flat) * side, z = a.z - (dx / flat) * side, y = a.y + up, l = Math.hypot(b.x - x, b.y + up2 - y, b.z - z)
    return l < 0.6 || this.cast!(o.set(x, y, z), d.set((b.x - x) / l, (b.y + up2 - y) / l, (b.z - z) / l), l, n) > l - 0.45
  }
  /** 0 when a sound comes straight here, 1 when solid walls are in the way all round. */
  behind(ear: At, at: At, now: number) {
    if (!this.cast) return 0
    const key = `${Math.round(at.x)},${Math.round(at.y)},${Math.round(at.z)}`, was = this.walls.get(key)
    if (was && was.until > now) return was.k
    // Straight, over the top, and round both sides.
    const k = this.free(ear, 0, 0, at, 0.1) ? 0 : 0.34 + (this.free(ear, 1, 0, at, 1.4) ? 0 : 0.22) + (this.free(ear, 0, 1.3, at, 0.2) ? 0 : 0.22) + (this.free(ear, 0, -1.3, at, 0.2) ? 0 : 0.22)
    if (this.walls.size > 200) this.walls.clear()
    this.walls.set(key, { k, until: now + 0.12 }); return k
  }
}
