/** Five classes for each player: a name, a gun, and what is on it. */
import { tidyKit } from './kits.ts'
import { tidyText } from './look.ts'
import { mainOr } from './modes.ts'

/** Without a `name` it is called after its gun. */
export type Class = { name: string; gun: number; kit: number }
/** All five, and which one is in hand. */
export type Classes = { at: number; list: Class[] }
/** How many letters a name may have. */
export const CLASS_NAME = 14
const TRADES: Record<number, string> = { 0: 'Assault', 1: 'Runner', 2: 'Sniper', 3: 'Marksman', 5: 'Breacher', 6: 'Gunner' }
export const className = (c: Class) => c.name || TRADES[c.gun]

const kit = (sight: number, muzzle: number, grip: number, mag: number) => sight | (muzzle << 4) | (grip << 8) | (mag << 12), ready = (gun: number, on: number): Class => ({ name: '', gun, kit: on })
/** What everybody finds on the first visit: something for every distance, none of them bare and none of them strange. */
export const READY: readonly Class[] = [ready(0, kit(1, 0, 1, 0)), ready(1, kit(1, 0, 3, 3)), ready(5, kit(0, 0, 2, 0)), ready(6, kit(2, 2, 0, 0)), ready(2, 0)]
const copy = (c: Class): Class => ({ ...c })

/** Five sound classes out of whatever was kept or sent. Who had only a gun until now keeps it as it was, in the first class and in hand. */
export function tidyClasses(x: unknown, gun?: unknown): Classes {
  const o = (x && typeof x === 'object' ? x : {}) as { at?: unknown; list?: unknown }
  if (!Array.isArray(o.list)) return { at: 0, list: (gun === undefined ? [...READY] : [{ name: '', gun: mainOr(gun), kit: 0 }, ...READY.filter(c => c.gun !== mainOr(gun))]).slice(0, READY.length).map(copy) }
  const list = READY.map((r, i): Class => {
    const c = (o.list as unknown[])[i] as Partial<Class> | null | undefined
    if (!c || typeof c !== 'object') return copy(r)
    const g = mainOr(c.gun); return { name: tidyText(c.name, CLASS_NAME), gun: g, kit: tidyKit(g, c.kit) }
  })
  return { at: Number.isInteger(o.at) && list[o.at as number] ? (o.at as number) : 0, list }
}
