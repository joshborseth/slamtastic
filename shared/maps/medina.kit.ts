/** Medina is built in two halves that are nearly the same. `half(b, s)` takes every place as it is in the east (x from the middle outward) and puts it on side s: 1 east, -1 west. */
import type { Hole, Kit } from './stormbreak.kit.ts'

/** The town climbs from the sea: the seafront at 0, the market and the square a step up, the embassy another, then roofs and the balcony. */
export const MID = 1.2, HIGH = 2.4, ROOF = 4.7, BALCONY = 5.9
/** How far from the middle the walls of the two camps are, and the outer walls. */
export const CAMP = 25, EDGE = 35
/** How thick a house wall is. */
export const T = 0.55

/** How high the ground lies: the lanes run level, the ways up from the sea climb. */
export const rise = (z: number) => { const t = Math.min(1, Math.max(0, (z + 14) / 4)); return MID * t * t * (3 - 2 * t) }

export const door = (a0: number, a1: number, y0 = MID, high = 2.7, arch = 0.7): Hole => ({ a0, a1, y0, y1: y0 + high, arch })
export const pane = (a0: number, a1: number, y0: number, high = 1.5, arch = 0): Hole => ({ a0, a1, y0, y1: y0 + high, ...(arch && { arch }) })

/** A solid of the map and one line for the modeller: `style` says what it is in tools/props/souk.py. */
export function put(b: Kit, style: string, mat: string, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) { b.block(mat, x0, y0, z0, x1, y1, z1); b.made('block', { style, x0, y0, z0, x1, y1, z1 }) }
/** A booth with goods on shelves along its two long sides: solid up to the counter, a core behind the shelves, a roof. `g` is the ground it stands on. The shelves are as deep as `shop` in tools/props/souk.py draws them. */
export function stall(b: Kit, x0: number, z0: number, x1: number, z1: number, g: number, y1: number) {
  const w = x1 - x0, d = z1 - z0, deep = 0.06 + Math.min(0.42, (Math.min(w, d) - 0.3) / 2), [ix, iz] = w >= d ? [0.06, deep] : [deep, 0.06]
  b.block('planks', x0, 0, z0, x1, g + 1.02, z1); b.block('planks', x0 + ix, g + 1.02, z0 + iz, x1 - ix, y1 - 0.14, z1 - iz); b.block('planks', x0, y1 - 0.14, z0, x1, y1, z1); b.made('block', { style: 'stall', x0, y0: 0, z0, x1, y1, z1 })
}
export function ring(b: Kit, style: string, mat: string, x: number, y0: number, z: number, r: number, h: number, more: Record<string, unknown> = {}) { b.round(mat, x, y0, z, r, h); b.made('round', { style, x, y0, z, r, h, ...more }) }
/** Everything built since the last call belongs to one piece of the town. */
export function part(b: Kit, name: string) { for (const a of b.art) a.part ??= name }
/** A window, a door, a panel of tiles or a row of slits on a wall nobody can enter. It lies flat on the face at p that looks toward `out`. */
export function blind(b: Kit, kind: 'window' | 'door' | 'tile' | 'slit', along: 'x' | 'z', p: number, out: 1 | -1, a: number, y: number, w: number, h: number, more: { arch?: number; col?: number } = {}) { b.made('face', { kind, along, p, out, a, y, w, h, ...more }) }
/** A lattice window that stands out over the street. */
export function bay(b: Kit, along: 'x' | 'z', p: number, out: 1 | -1, a: number, y: number, w = 1.7, h = 1.9, d = 0.6) {
  const [p0, p1] = [Math.min(p, p + out * d), Math.max(p, p + out * d)]
  along === 'x' ? b.block('timber', a - w / 2, y, p0, a + w / 2, y + h, p1) : b.block('timber', p0, y, a - w / 2, p1, y + h, a + w / 2); b.made('bay', { along, p, out, a, y, w, h, d })
}

export function half(b: Kit, s: number) {
  const x = (a: number, c: number): [number, number] => (s < 0 ? [-c, -a] : [a, c]), turn = (h: Hole): Hole => (s < 0 ? { ...h, a0: -h.a1, a1: -h.a0 } : h)
  return {
    s, team: s < 0 ? 0 : 1,
    /** Walls along x and along z, `p` through them, `a` along them. */
    wx: (mat: string, z0: number, z1: number, a: number, c: number, y0: number, y1: number, holes: Hole[], style: string) => { b.wall(mat, 'x', z0, z1, ...x(a, c), y0, y1, holes.map(turn), { style }) },
    wz: (mat: string, p: number, q: number, z0: number, z1: number, y0: number, y1: number, holes: Hole[], style: string) => { b.wall(mat, 'z', ...x(p, q), z0, z1, y0, y1, holes, { style }) },
    floor: (mat: string, a: number, c: number, z0: number, z1: number, y0: number, y1: number, style: string) => { const [p, q] = x(a, c); b.floor(mat, p, y0, z0, q, y1, z1, style) },
    /** Steps that climb toward +z (3), -z (4), away from the middle (1) or toward it (2). */
    steps: (mat: string, kind: 1 | 2 | 3 | 4, a: number, c: number, z0: number, z1: number, y0: number, y1: number, style: string) => { const [p, q] = x(a, c); b.steps(mat, s < 0 && kind < 3 ? (kind === 1 ? 2 : 1) : kind, p, y0, z0, q, y1, z1, { solid: true, style }) },
    block: (style: string, mat: string, a: number, c: number, z0: number, z1: number, y0: number, y1: number) => { const [p, q] = x(a, c); put(b, style, mat, p, y0, z0, q, y1, z1) },
    px: (z0: number, z1: number, a: number, c: number, y: number, high: number, gaps: [number, number][] = [], low = 0) => { b.parapet('x', z0, z1, ...x(a, c), y, low, high, gaps.map(g => x(...g)).sort((p, q) => p[0] - q[0])) },
    pz: (p: number, q: number, z0: number, z1: number, y: number, high: number, gaps: [number, number][] = [], low = 0) => { b.parapet('z', ...x(p, q), z0, z1, y, low, high, gaps) },
    stall: (a: number, c: number, z0: number, z1: number, g: number, y1: number) => { const [p, q] = x(a, c); stall(b, p, z0, q, z1, g, y1) },
    round: (style: string, mat: string, a: number, z: number, r: number, y0: number, high: number, more = {}) => ring(b, style, mat, s * a, y0, z, r, high, more),
    /** What is blind on a wall along x, and on a wall along z whose face at p looks away from the middle (1) or toward it (-1). */
    onx: (kind: 'window' | 'door' | 'tile' | 'slit', p: number, out: 1 | -1, a: number, y: number, w: number, h: number, more = {}) => blind(b, kind, 'x', p, out, s * a, y, w, h, more),
    onz: (kind: 'window' | 'door' | 'tile' | 'slit', p: number, out: 1 | -1, z: number, y: number, w: number, h: number, more = {}) => blind(b, kind, 'z', s * p, (s * out) as 1 | -1, z, y, w, h, more),
  }
}
