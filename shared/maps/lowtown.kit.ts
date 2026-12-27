/** What Lowtown's houses are made of: walls with doors and windows in them, and the heights everything shares. */
import { type Builder, GHOST, type Solid } from '../map.ts'
import { pick } from './yards.ts'

type Look = Partial<Pick<Solid, 'flags' | 'tint' | 'soft' | 'hidden'>>
/** A door or window in a wall: from and to along it, foot and head. */
export type Hole = readonly [a0: number, a1: number, y0: number, y1: number]
/** The upper floor everywhere: the arcade's gallery, the footbridge and the top deck. The alley's middle lies at `ALLEY`. */
export const UP = 3.4, ALLEY = 1.4, DOOR = 2.7

/** A wall along x or z, `p0` to `p1` thick, with holes in it. */
export function wall(b: Builder, mat: string, along: 'x' | 'z', p0: number, p1: number, a0: number, a1: number, y0: number, y1: number, holes: readonly Hole[] = [], look: Look = {}) {
  const put = (u0: number, u1: number, v0: number, v1: number) => along === 'x' ? b.box(mat, u0, v0, p0, u1, v1, p1, look) : b.box(mat, p0, v0, u0, p1, v1, u1, look)
  const cuts = [...new Set([a0, a1, ...holes.flatMap(h => [h[0], h[1]]).filter(v => v > a0 && v < a1)])].sort((p, q) => p - q)
  let from = a0, was = ''
  const parts = (m: number) => { const l = holes.filter(h => m > h[0] && m < h[1]).sort((p, q) => p[2] - q[2]), out: number[][] = []; let y = y0; for (const h of l) { if (h[2] > y) out.push([y, h[2]]); y = Math.max(y, h[3]) } if (y < y1) out.push([y, y1]); return out }
  // Pieces side by side with the same holes above and below are one.
  for (let i = 0; i < cuts.length; i++) {
    const now = i + 1 < cuts.length ? JSON.stringify(parts((cuts[i] + cuts[i + 1]) / 2)) : ''
    if (now === was) continue
    if (was) for (const [v0, v1] of JSON.parse(was) as number[][]) put(from, cuts[i], v0, v1)
    from = cuts[i]; was = now
  }
}
type Flat = { holes?: readonly Hole[]; tint?: number; thick?: number }
/** A coat on a wall that runs along x or z at `p`, on the side that looks toward `face`: tiles, paint, a lit strip. Only for the eye. */
export const skin = (b: Builder, mat: string, along: 'x' | 'z', p: number, face: 1 | -1, a0: number, a1: number, y0: number, y1: number, { holes, tint = 0xffffff, thick = 0.02 }: Flat = {}) =>
  wall(b, mat, along, Math.min(p, p + face * thick), Math.max(p, p + face * thick), a0, a1, y0, y1, holes, { flags: GHOST, tint })
/** Which way a prop on such a wall looks, and where it goes. */
export const facing = (along: 'x' | 'z', face: 1 | -1) => along === 'x' ? (face > 0 ? 0 : Math.PI) : face * Math.PI / 2
export const hang = (b: Builder, name: string, along: 'x' | 'z', p: number, face: 1 | -1, a: number, y: number, more: Parameters<Builder['thing']>[5] = {}) =>
  along === 'x' ? b.thing(name, a, y, p, facing(along, face), more) : b.thing(name, p, y, a, facing(along, face), more)
/** A house's upper floors: a window every few metres, no two neighbours alike, coolers under some, balconies where `balcony` says so, a ledge under every row. */
export function facade(b: Builder, along: 'x' | 'z', p: number, face: 1 | -1, a0: number, a1: number, rows: readonly number[], { every = 2.7, tint = 0xd8d2c4, ledge = 0xb4ada0, balcony = 0, off = [] }: { every?: number; tint?: number; ledge?: number; balcony?: number; off?: readonly (readonly [number, number])[] } = {}) {
  const n = Math.max(1, Math.round((a1 - a0) / every)), step = (a1 - a0) / n
  for (const y of rows) {
    skin(b, 'concrete', along, p, face, a0, a1, y - 1.36, y - 1.2, { tint: ledge, thick: 0.09 })
    for (let i = 0; i < n; i++) {
      const a = a0 + (i + 0.5) * step, k = pick(Math.round(a * 7 + p * 13 + y * 31)), q = pick(Math.round(a * 17 + p * 3 + y * 5))
      if (off.some(([u, v]) => a > u - 0.9 && a < v + 0.9)) continue
      hang(b, k < 0.34 ? 'lt_win_home' : k < 0.52 ? 'lt_win_blind' : k < 0.6 ? 'lt_win_party' : 'lt_win_dark', along, p, face, a, y, { tint })
      // A hair above the ledge, or the two floors flicker.
      if (q < balcony) hang(b, 'lt_balcony', along, p, face, a, y - 1.195, { tint: 0x5a666c })
      else if (q > 0.72 && step > 2.4) hang(b, 'lt_aircon', along, p, face, a + step / 2, Math.max(y - 0.7, 2.5))
    }
  }
}
/** A solid with a model in its place: from (x0, z0) to (x1, z1), `h` high. The model fills it exactly at size 1, or is stretched a little. */
export function stand(b: Builder, name: string, x0: number, y: number, z0: number, x1: number, h: number, z1: number, mat: string, yaw = 0, more: Parameters<Builder['thing']>[5] = {}) {
  b.box(mat, x0, y, z0, x1, y + h, z1, { hidden: true }); b.thing(name, (x0 + x1) / 2, y, (z0 + z1) / 2, yaw, more)
}
