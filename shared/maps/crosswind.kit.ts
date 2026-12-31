/** Crosswind is the same on both sides, so whatever stands in one half is said once. Here `u` is how far out from the middle something is, whichever side that is. */
import type { Builder, Solid } from '../map.ts'
import { block, container, PAINT } from './yards.ts'

type Look = Partial<Pick<Solid, 'flags' | 'tint' | 'soft' | 'hidden'>>
/** The edges: the fence in the north, the brick wall in the south, the blast walls at both ends. */
export const EDGE = { n: -27.2, s: 26.5, u: 42 } as const
/** The front and the back of the hangar, half its width, and where the roof begins. */
export const HANGAR = { n: 11, s: 26.5, u: 15, high: 5 } as const
/** Each side's own paint: blue in the west, orange in the east. */
export const COATS = { w: [PAINT.blue, PAINT.teal, PAINT.navy, PAINT.white], e: [PAINT.orange, PAINT.wine, PAINT.gold, PAINT.white] } as const

export class Side {
  readonly coat
  constructor(readonly b: Builder, readonly s: 1 | -1) { this.coat = s < 0 ? COATS.w : COATS.e }
  box(mat: string, u0: number, y0: number, z0: number, u1: number, y1: number, z1: number, look: Look = {}) { const { s, b } = this; b.box(mat, Math.min(s * u0, s * u1), y0, z0, Math.max(s * u0, s * u1), y1, z1, look); return this }
  clip(u0: number, y0: number, z0: number, u1: number, y1: number, z1: number) { const { s, b } = this; b.clip(Math.min(s * u0, s * u1), y0, z0, Math.max(s * u0, s * u1), y1, z1); return this }
  rail(u0: number, y: number, z0: number, u1: number, z1: number) { const { s, b } = this; if (u0 === u1) b.rail(s * u0, y, z0, s * u1, z1, PAINT.gold); else b.rail(Math.min(s * u0, s * u1), y, z0, Math.max(s * u0, s * u1), z1, PAINT.gold); return this }
  /** What holds up a wall over a hole that runs along x or z. */
  hole(along: 'x' | 'z', p0: number, p1: number, a0: number, a1: number, y0: number, y1: number) {
    const { s, b } = this, [q0, q1, c0, c1] = along === 'x' ? [p0, p1, Math.min(s * a0, s * a1), Math.max(s * a0, s * a1)] : [Math.min(s * p0, s * p1), Math.max(s * p0, s * p1), a0, a1]
    b.opening(along, q0, q1, c0, c1, y0, y1, this.coat[0]); return this
  }
  /** A turn seen from the middle: what looks outward there looks outward here. */
  yaw(t: number) { return this.s * t }
  crate(name: string, u: number, y: number, z: number, yaw: number, size: readonly [number, number, number], mat: string, more = {}) { block(this.b, name, this.s * u, y, z, yaw, size, mat, more); return this }
  load(kind: number, u: number, y: number, z: number, along: 'x' | 'z', coat: number, door: 1 | -1 = 1) { container(this.b, kind, this.s * u, y, z, along, this.coat[coat % 4], door); return this }
}
