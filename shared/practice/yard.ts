/** Where everything is in the yard of the Range: the track that goes round it, and the course inside. The map is built from this, the page draws it, and the server judges by it. */

/** The middle line of the track: a rectangle with round corners, run clockwise as seen from above. `half` is half its width. */
export const TRACK = { x0: 26.4, z0: -42.4, x1: 58.4, z1: 10.4, r: 7.2, half: 2.2, /** The line one starts from, on the west side. */ start: 1 } as const
const { x0, z0, x1, z1, r, start } = TRACK, BEND = (Math.PI / 2) * r, SIDE = z1 - r - (z0 + r), WIDE = x1 - r - (x0 + r)
/** The pieces in the order one runs them from the start: how long each is and where it begins. A straight has a direction, a bend the middle it goes round and the angle it starts at. */
const PIECES: ({ long: number; x: number; z: number; dx: number; dz: number } | { long: number; x: number; z: number; from: number })[] = [
  { long: start - (z0 + r), x: x0, z: start, dx: 0, dz: -1 }, { long: BEND, x: x0 + r, z: z0 + r, from: Math.PI },
  { long: WIDE, x: x0 + r, z: z0, dx: 1, dz: 0 }, { long: BEND, x: x1 - r, z: z0 + r, from: -Math.PI / 2 },
  { long: SIDE, x: x1, z: z0 + r, dx: 0, dz: 1 }, { long: BEND, x: x1 - r, z: z1 - r, from: 0 },
  { long: WIDE, x: x1 - r, z: z1, dx: -1, dz: 0 }, { long: BEND, x: x0 + r, z: z1 - r, from: Math.PI / 2 },
  { long: z1 - r - start, x: x0, z: z1 - r, dx: 0, dz: -1 },
]
/** Once round, in metres. */
export const LAP = PIECES.reduce((a, p) => a + p.long, 0)
/** The place `s` metres along from the start, `off` metres to the outside, and which way one runs there. */
export function trackAt(s: number, off = 0) {
  s = ((s % LAP) + LAP) % LAP
  for (const p of PIECES) {
    if (s > p.long && p !== PIECES.at(-1)) { s -= p.long; continue }
    if ('dx' in p) return { x: p.x + p.dx * s + p.dz * off, z: p.z + p.dz * s - p.dx * off, dx: p.dx, dz: p.dz }
    const a = p.from + s / r, c = Math.cos(a), n = Math.sin(a); return { x: p.x + c * (r + off), z: p.z + n * (r + off), dx: -n, dz: c }
  }
  throw new Error('nowhere')
}
/** How far along the track a place is, and how far outside its middle line. */
export function onTrack(x: number, z: number) {
  let at = 0, best = { s: 0, off: 1e9 }
  for (const p of PIECES) {
    let s: number, off: number
    if ('dx' in p) { s = (x - p.x) * p.dx + (z - p.z) * p.dz; off = (x - p.x) * p.dz - (z - p.z) * p.dx; if (s < -0.01 || s > p.long + 0.01) { at += p.long; continue } }
    else { const dx = x - p.x, dz = z - p.z, a = ((Math.atan2(dz, dx) - p.from) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI); if (a > Math.PI / 2 + 0.001) { at += p.long; continue } s = a * r; off = Math.hypot(dx, dz) - r }
    if (Math.abs(off) < Math.abs(best.off)) best = { s: (at + s) % LAP, off }; at += p.long
  }
  return best
}

/** The large board with one's numbers, left of the lanes: its middle, which way it looks, its size and how high over the ground it begins, so that nobody's shot down the lanes ends in it. */
export const BOARD = { x: -7.8, z: -5.8, yaw: 0.55, w: 5.4, h: 1.95, low: 1.95 } as const
/** The course: four lanes side by side between walls, up, down, up and down again. `lanes` are the walls between them, from west to east. */
export const COURSE = { lanes: [29.4, 35.9, 42.4, 48.9, 55.4], north: -39.4, south: 7.4, tall: 2.9 } as const
/** Where one starts, and which way one looks. */
export const COURSE_START = { x: 32.6, z: 5.6, yaw: 0 } as const
/** A line across the way: what counts is to go through it from the right side, between `a` and `b` and below `top`. `along` is the axis one runs along there, and `way` which way. */
export type Gate = { name: string; along: 'x' | 'z'; at: number; way: 1 | -1; a: number; b: number; floor: number; top: number }
const gate = (name: string, along: 'x' | 'z', at: number, way: 1 | -1, a: number, b: number, floor = 0): Gate => ({ name, along, at, way, a, b, floor, top: floor + 2.9 })
const [L0, L1, L2, L3, L4] = COURSE.lanes
export const GATES: readonly Gate[] = [
  gate('Corners', 'z', -12, -1, L0, L1), gate('Turn', 'x', L1, 1, COURSE.north, -34.4), gate('Window', 'z', -27.4, 1, L1, L2), gate('Low', 'z', -8.4, 1, L1, L2),
  gate('Climb', 'z', -4, -1, L2, L3, 1.4), gate('Gap', 'z', -19.5, -1, L2, L3, 1.4), gate('Straight', 'x', L3, 1, COURSE.north, -34.4), gate('Home', 'z', 5, 1, L3, L4),
]
/** Whether one has gone through a gate between two steps. */
export function through(g: Gate, ax: number, az: number, bx: number, by: number, bz: number) {
  const from = g.along === 'x' ? ax : az, to = g.along === 'x' ? bx : bz, side = g.along === 'x' ? bz : bx
  return (from - g.at) * g.way < 0 && (to - g.at) * g.way >= 0 && side >= g.a && side <= g.b && by < g.top && by > g.floor - 1
}
