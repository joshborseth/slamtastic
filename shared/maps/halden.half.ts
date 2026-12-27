/** Halden's two halves are the same place to fight in: the hotel's is the station's, turned half a circle about the middle of the train.
 *  Everything here is written in the station's numbers, and `s` says for which half: 1 the station's, -1 the hotel's. */
import { THIN } from '../layout.ts'
import { GHOST, type Builder, type Cloth, type Decal, type Prop, type Sign, type Solid, type V3 } from '../map.ts'

/** The heights one stands at: the yards, platforms and ground floors, galleries, and the tunnel under the train. */
export const P = 1, U = 4.6, DOWN = -2.6
/** An opening in a wall: from a0 to a1 along it, from y0 to y1. */
export type Hole = readonly [a0: number, a1: number, y0: number, y1: number]
type Look = Partial<Pick<Solid, 'kind' | 'flags' | 'tint' | 'soft' | 'hidden' | 'yaw'>>
type Along = 'x' | 'z'

export class Half {
  constructor(readonly b: Builder, readonly s: 1 | -1) {}
  /** The station's thing for the station's half, the hotel's for the other. */
  of<T>(station: T, hotel: T) { return this.s > 0 ? station : hotel }
  yaw(v: number) { return this.s > 0 ? v : v + Math.PI }
  at(x: number, y: number, z: number): V3 { return [x * this.s, y, z * this.s] }
  box(mat: string, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, look: Look = {}) {
    if (this.s > 0) this.b.box(mat, x0, y0, z0, x1, y1, z1, look); else this.b.box(mat, -x1, y0, -z1, -x0, y1, -z0, look)
    return this
  }
  ramp(mat: string, kind: 1 | 2 | 3 | 4, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, look: Look = {}) { return this.box(mat, x0, y0, z0, x1, y1, z1, { kind: this.turned(kind), ...look }) }
  private turned(kind: 1 | 2 | 3 | 4) { return this.s > 0 ? kind : ([0, 2, 1, 4, 3] as const)[kind] as 1 | 2 | 3 | 4 }
  stairs(mat: string, kind: 1 | 2 | 3 | 4, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, look: Look = {}) {
    if (this.s > 0) this.b.stairs(mat, kind, x0, y0, z0, x1, y1, z1, look); else this.b.stairs(mat, this.turned(kind), -x1, y0, -z1, -x0, y1, -z0, look)
    return this
  }
  /** A piece that runs along x or z: `p` is through it, `a` along it. */
  piece(mat: string, along: Along, p0: number, p1: number, a0: number, a1: number, y0: number, y1: number, look: Look = {}) {
    return along === 'x' ? this.box(mat, a0, y0, p0, a1, y1, p1, look) : this.box(mat, p0, y0, a0, p1, y1, a1, look)
  }
  /** A wall with holes in it. */
  wall(mat: string, along: Along, p0: number, p1: number, a0: number, a1: number, y0: number, y1: number, holes: readonly Hole[] = [], look: Look = {}) {
    const put = (b0: number, b1: number, h0: number, h1: number) => { if (b1 - b0 > 0.01 && h1 - h0 > 0.01) this.piece(mat, along, p0, p1, b0, b1, h0, h1, look) }
    // Holes above one another share their stretch of the wall.
    const cuts = [...new Set([a0, a1, ...holes.flatMap(h => [h[0], h[1]])])].filter(v => v >= a0 && v <= a1).sort((p, q) => p - q)
    let from = a0
    for (let i = 0; i + 1 < cuts.length; i++) {
      const mid = (cuts[i] + cuts[i + 1]) / 2, over = holes.filter(h => h[0] < mid && h[1] > mid).sort((p, q) => p[2] - q[2])
      if (!over.length) continue
      put(from, cuts[i], y0, y1); from = cuts[i + 1]; let y = y0
      for (const h of over) { put(cuts[i], cuts[i + 1], y, h[2]); y = h[3] }
      put(cuts[i], cuts[i + 1], y, y1)
    }
    put(from, a1, y0, y1)
    return this
  }
  /** Something laid on a wall, only for the eye: `p` is the wall's face, `into` the way it faces. */
  skin(mat: string, along: Along, p: number, into: 1 | -1, a0: number, a1: number, y0: number, y1: number, holes: readonly Hole[] = [], look: Look = {}, deep = 0.012) {
    return this.wall(mat, along, Math.min(p, p + into * deep), Math.max(p, p + into * deep), a0, a1, y0, y1, holes, { flags: GHOST, ...look })
  }
  ghost(mat: string, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, look: Look = {}) { return this.box(mat, x0, y0, z0, x1, y1, z1, { flags: GHOST, ...look }) }
  post(mat: string, x: number, y0: number, z: number, r: number, y1: number, look: Look = {}) { this.b.post(mat, x * this.s, y0, z * this.s, r, y1, look); return this }
  clip(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) { if (this.s > 0) this.b.clip(x0, y0, z0, x1, y1, z1); else this.b.clip(-x1, y0, -z1, -x0, y1, -z0); return this }
  rail(x0: number, y: number, z0: number, x1: number, z1: number, tint?: number) { if (this.s > 0) this.b.rail(x0, y, z0, x1, z1, tint); else this.b.rail(-x1, y, -z1, -x0, -z0, tint); return this }
  /** A railing somebody else draws: bodies stop at it, bullets do not. */
  guard(x0: number, y: number, z0: number, x1: number, z1: number) { return this.box('metal', x0 - 0.04, y, z0 - 0.04, x1 + 0.04, y + 1.05, z1 + 0.04, { flags: THIN, hidden: true }) }
  /** For the rules only: what is drawn there is a model's. */
  block(mat: string, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) { return this.box(mat, x0, y0, z0, x1, y1, z1, { hidden: true }) }
  thing(name: string, x: number, y: number, z: number, yaw = 0, more: Partial<Omit<Prop, 'name' | 'at' | 'yaw'>> & { solid?: boolean; flags?: number } = {}) { this.b.thing(name, x * this.s, y, z * this.s, this.yaw(yaw), more); return this }
  /** A big model that gets its own patch of the baked light. */
  big(name: string, x = 0, y = 0, z = 0, yaw = 0, more: Partial<Omit<Prop, 'name' | 'at' | 'yaw'>> = {}) { return this.thing(name, x, y, z, yaw, { baked: true, ...more }) }
  light(x: number, y: number, z: number, color: V3, reach = 14, lamp = false, halo?: number) { this.b.light(x * this.s, y, z * this.s, color, reach, lamp, halo); return this }
  sign(text: string, x: number, y: number, z: number, yaw: number, w: number, h: number, color = '#e8e2d0', style: Sign['style'] = 'stencil') { this.b.sign(text, x * this.s, y, z * this.s, this.yaw(yaw), w, h, color, style); return this }
  decal(kind: string, x: number, y: number, z: number, yaw: number, w: number, h: number, more: Partial<Decal> = {}) { this.b.decal(kind, x * this.s, y, z * this.s, this.yaw(yaw), w, h, more); return this }
  cloth(kind: Cloth['kind'], x: number, y: number, z: number, yaw: number, w: number, h: number, color: number, more: Partial<Cloth> = {}) { this.b.cloth(kind, x * this.s, y, z * this.s, this.yaw(yaw), w, h, color, more); return this }
}
