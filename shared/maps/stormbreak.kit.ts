/** What the fort is made of: every call leaves simple solids for the rules, and one line of `art` from which tools/props/stormbreak.py builds the stone and timber one sees. */
import { Builder, type V3 } from '../map.ts'

/** An opening in a wall: from a0 to a1 along it, from y0 to y1. `arch` is how much of its height is curved. */
export type Hole = { a0: number; a1: number; y0: number; y1: number; arch?: number }
export type Art = { t: string; [k: string]: unknown }
/** Until its art stands, everything is drawn as plain boxes. */
export const BARE = false

export class Kit extends Builder {
  art: Art[] = []
  /** `bare` draws the plain solids, for a map whose art does not stand yet. */
  constructor(readonly bare = BARE) { super() }
  /** A box the rules see. `mat` says what it sounds like. */
  block(mat: string, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, flags = 0, tint = 0xffffff) {
    return this.box(mat, x0, y0, z0, x1, y1, z1, { flags, hidden: !this.bare, tint })
  }
  /** A box turned by `yaw` about its middle. */
  turned(mat: string, x: number, y0: number, z: number, w: number, h: number, d: number, yaw: number, flags = 0, tint = 0xffffff) {
    return this.box(mat, x - w / 2, y0, z - d / 2, x + w / 2, y0 + h, z + d / 2, { kind: 5, yaw, flags, hidden: !this.bare, tint })
  }
  /** An upright cylinder. */
  round(mat: string, x: number, y0: number, z: number, r: number, h: number, flags = 0, tint = 0xffffff) {
    return this.box(mat, x - r, y0, z - r, x + r, y0 + h, z + r, { kind: 6, flags, hidden: !this.bare, tint })
  }
  /** A slope to walk on. */
  slope(mat: string, kind: 1 | 2 | 3 | 4, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, tint = 0xffffff) {
    return this.box(mat, x0, y0, z0, x1, y1, z1, { kind, hidden: !this.bare, tint })
  }
  /** A wall along x or z, `p0` to `p1` thick, with holes. The corners over an arch are filled in steps that follow its curve. */
  wall(mat: string, along: 'x' | 'z', p0: number, p1: number, a0: number, a1: number, y0: number, y1: number, holes: Hole[] = [], look: { style?: string; flags?: number; tint?: number } = {}) {
    const put = (b0: number, b1: number, h0: number, h1: number) => { if (b1 - b0 > 0.01 && h1 - h0 > 0.01) along === 'x' ? this.block(mat, b0, h0, p0, b1, h1, p1, look.flags ?? 0, look.tint) : this.block(mat, p0, h0, b0, p1, h1, b1, look.flags ?? 0, look.tint) }
    let at = a0
    for (const h of [...holes].sort((a, b) => a.a0 - b.a0)) {
      put(at, h.a0, y0, y1); put(h.a0, h.a1, y0, h.y0); put(h.a0, h.a1, h.y1, y1); at = h.a1
      if (!h.arch) continue
      const half = (h.a1 - h.a0) / 2, mid = (h.a0 + h.a1) / 2, spring = h.y1 - h.arch, steps = 3
      for (let i = 0; i < steps; i++) {
        // Between two heights, the stone reaches in as far as the curve does halfway up.
        const lo = spring + (h.arch * i) / steps, hi = spring + (h.arch * (i + 1)) / steps, open = half * Math.sqrt(1 - ((i + 0.5) / steps) ** 2)
        put(h.a0, mid - open, lo, hi); put(mid + open, h.a1, lo, hi)
      }
    }
    put(at, a1, y0, y1)
    this.art.push({ t: 'wall', mat, along, p0, p1, a0, a1, y0, y1, holes, ...look })
    return this
  }
  /** A broad parapet with gaps, along x or z, on a deck at y. `out` is the side it guards: its outer face stands there. */
  parapet(along: 'x' | 'z', p0: number, p1: number, a0: number, a1: number, y: number, low: number, high: number, gaps: [number, number][] = []) {
    const put = (b0: number, b1: number, h: number) => along === 'x' ? this.block('fort', b0, y, p0, b1, y + h, p1) : this.block('fort', p0, y, b0, p1, y + h, b1)
    let at = a0
    for (const [g0, g1] of gaps) { if (g0 > at) put(at, g0, high); if (low > 0) put(g0, g1, low); at = g1 }
    if (a1 > at) put(at, a1, high)
    this.art.push({ t: 'parapet', along, p0, p1, a0, a1, y, low, high, gaps })
    return this
  }
  /** A flight of steps to look at with a slope to walk on, and a low wall on the open sides. */
  steps(mat: string, kind: 1 | 2 | 3 | 4, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, look: { solid?: boolean; style?: string } = {}) {
    this.slope(mat, kind, x0, y0, z0, x1, y1, z1)
    this.art.push({ t: 'steps', mat, kind, x0, y0, z0, x1, y1, z1, ...look })
    return this
  }
  /** Something built at a place, for the modeller only. */
  made(t: string, more: Record<string, unknown> = {}) { this.art.push({ t, ...more }); return this }
  /** A floor of stone or planks, solid from y0 to y1. */
  floor(mat: string, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, style = 'slab') {
    this.block(mat, x0, y0, z0, x1, y1, z1)
    this.art.push({ t: 'floor', mat, x0, y0, z0, x1, y1, z1, style })
    return this
  }
}
export type { V3 }
