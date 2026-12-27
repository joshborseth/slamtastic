/** What Drydock, Foundry and the Range share: fresh paint, and things that stand where a plain box stands for the rules. */
import { type Builder, GHOST, type Prop } from '../map.ts'

export const PAINT = {
  red: 0xc23c22, blue: 0x24598f, teal: 0x187a7c, sky: 0x5596b4, gold: 0xdc9c26, orange: 0xdd6420, white: 0xe6dfcd, green: 0x3d7350, wine: 0x8f3340, navy: 0x2b4268, slate: 0x71879a, dark: 0x343c40,
} as const
type More = Partial<Omit<Prop, 'name' | 'at' | 'yaw'>>

/** A prop and the box the rules know in its place. `size` is that box before the turn, which goes in quarters. */
export function block(b: Builder, name: string, x: number, y: number, z: number, yaw: number, [w, h, d]: readonly [number, number, number], mat: string, more: More = {}, lift = 0) {
  const side = Math.abs(Math.sin(yaw)) > 0.5, hw = (side ? d : w) / 2, hd = (side ? w : d) / 2
  b.box(mat, x - hw, y, z - hd, x + hw, y + h, z + hd, { hidden: true }).sloping(name, x, y, z, yaw, [w, h, d])
  b.thing(name, x, y + lift, z, yaw, more)
}
const BOXES = ['boxnorth', 'boxkestrel', 'boxsable', 'boxplain'] as const
const LONG = [6.1, 2.6, 2.44] as const
/** A closed container. `door` is the end its doors are at: 1 or -1 along its axis. */
export function container(b: Builder, kind: number, x: number, y: number, z: number, along: 'x' | 'z', tint: number, door: 1 | -1 = 1) {
  block(b, BOXES[kind % 4], x, y, z, along === 'x' ? (door > 0 ? 0 : Math.PI) : door > 0 ? -Math.PI / 2 : Math.PI / 2, LONG, 'container', { tint, baked: true })
}
/** A container to run through, 6.1 or 12.2 metres long. */
export function tunnel(b: Builder, x: number, z: number, along: 'x' | 'z', tint: number, long: 6.1 | 12.2 = 6.1) {
  const l = long / 2, w = 1.22, h = 2.6, flat = along === 'x'
  const part = (a0: number, y0: number, p0: number, a1: number, y1: number, p1: number, mat = 'container') => flat ? b.box(mat, x + a0, y0, z + p0, x + a1, y1, z + p1, { hidden: true }) : b.box(mat, x + p0, y0, z + a0, x + p1, y1, z + a1, { hidden: true })
  part(-l, h - 0.12, -w, l, h, w); part(-l, 0, -w, l, 0.12, w, 'planks'); part(-l, 0.12, -w, l, h - 0.12, -w + 0.08); part(-l, 0.12, w - 0.08, l, h - 0.12, w)
  b.thing(long > 10 ? 'boxlong' : 'boxopen', x, 0, z, flat ? 0 : Math.PI / 2, { tint, baked: true })
}
/** Seen, never touched: a far container without a box. */
export const farBox = (b: Builder, kind: number, x: number, y: number, z: number, yaw: number, tint: number) => b.thing(BOXES[kind % 4], x, y, z, yaw, { tint })
/** The same little choice every time: a number from 0 to 1 for any whole number. */
export const pick = (i: number) => { const s = Math.sin(i * 127.1 + 3.7) * 43758.5; return s - Math.floor(s) }
/** Ground that only the eye sees. The rules walk on a plain box under it. */
export const paving = (b: Builder, mat: string, x0: number, z0: number, x1: number, z1: number, tint: number, deep = 0.3) => b.box(mat, x0, -deep, z0, x1, 0, z1, { flags: GHOST, tint })
/** The same with holes left open in it, each [x0, z0, x1, z1]. */
export function paveAround(b: Builder, mat: string, x0: number, z0: number, x1: number, z1: number, holes: readonly (readonly [number, number, number, number])[], tint: number, top = 0, deep = 0.3) {
  const cuts = (a: number, z: number, i: number) => [...new Set([a, z, ...holes.flatMap(h => [h[i], h[i + 2]]).filter(v => v > a && v < z)])].sort((p, q) => p - q)
  const xs = cuts(x0, x1, 0), zs = cuts(z0, z1, 1)
  for (let k = 0; k + 1 < zs.length; k++) for (let i = 0, from = -1; i < xs.length; i++) {
    const mx = (xs[i] + xs[i + 1]) / 2, mz = (zs[k] + zs[k + 1]) / 2, open = i + 1 === xs.length || holes.some(h => mx > h[0] && mx < h[2] && mz > h[1] && mz < h[3])
    if (!open && from < 0) from = i
    if (open && from >= 0) { b.box(mat, xs[from], top - deep, zs[k], xs[i], top, zs[k + 1], { flags: GHOST, tint }); from = -1 }
  }
}
/** Weeds in a crack: a few tufts along a line, never two alike. */
export function weeds(b: Builder, x0: number, z0: number, x1: number, z1: number, many: number, size = 1) {
  for (let i = 0; i < many; i++) {
    const n = b.props.length, t = (i + pick(n)) / many
    b.thing((['weed', 'nettle', 'weed2', 'nettle2'] as const)[Math.floor(pick(n + 9) * 4)], x0 + (x1 - x0) * t, 0, z0 + (z1 - z0) * t, pick(n + 5) * 6.3, { size: size * (0.9 + pick(n + 3) * 1.1) })
  }
}
/** Leaves of ivy up a wall that faces `yaw`, each patch about two metres wide. */
export function ivy(b: Builder, places: readonly (readonly [number, number, number])[], yaw: number, y = 0) {
  const dx = Math.sin(yaw), dz = Math.cos(yaw)
  for (const [x, z, size] of places) {
    // It clings to the wall, whose face is looked for from the front. Where something stands before the wall nobody would see it.
    const free = (t: number) => { const p = [x + dx * t, y + 1.4 * size, z + dz * t]; return !b.solids.some(s => p.every((v, i) => v > s.a[i] && v < s.b[i])) }
    let t = 0.4; while (t > -0.4 && free(t)) t -= 0.01
    if (Math.abs(t) < 0.4) b.thing('ivy', x + dx * t, y, z + dz * t, yaw, { size: size * 0.9 })
  }
}
/** Where rain has not dried: each is [x, z, width, depth]. */
export function puddles(b: Builder, list: readonly (readonly [number, number, number, number])[], y = 0) { for (const [x, z, w, d] of list) b.decal('puddle', x, y, z, x * 7 + z, w, d, { up: 1 }) }
/** Letters and signs painted on the floor. `yaw` is where somebody looks who reads them upright. */
export const floorPaint = (b: Builder, kind: string, x: number, z: number, yaw: number, w: number, h: number, tint: number, fade = 0.8, y = 0) => b.decal(kind, x, y, z, yaw, w, h, { up: 1, tint, fade })
