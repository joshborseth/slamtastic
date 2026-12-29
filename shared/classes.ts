/** Five classes for each player. A class is ten points to spend on whatever one wants: guns, what is on them, perks, what one throws, and wildcards that bend the rules. */
import { GUN_NAMES } from './arsenal.ts'
import { bits, DANGER, GREED, GUNFIGHTER, LETHALS, many, OVERKILL, PERKS, PLACES, perksIn, SECOND_GUNFIGHTER, TACTICALS, WILDCARDS } from './gear.ts'
import { GRIP, LASER, partInfo, partOf, SLOTS, tidyKit, withPart } from './kits.ts'
import * as L from './layout.ts'
import { tidyText } from './look.ts'
import { MAINS } from './modes.ts'
import type { Out } from './net.ts'

/** What somebody takes into a match. `gun` and `second` are NO_GUN when that place is empty, `perks` and `wild` have a bit for each, `lethals` and `tacs` say how many. */
export type Load = { gun: number; kit: number; second: number; kit2: number; perks: number; lethal: number; lethals: number; tac: number; tacs: number; wild: number }
/** Without a `name` it is called after its gun. */
export type Class = { name: string } & Load
/** All five, and which one is in hand. */
export type Classes = { at: number; list: Class[] }
export const POINTS = 10, MOST_WILD = 3
/** How many letters a name may have. */
export const CLASS_NAME = 14
const TRADES: Record<number, string> = { 0: 'Anchor', 1: 'Entry', 2: 'Sniper', 3: 'Marksman', [L.SIDEARM]: 'Pistol', 5: 'Breacher', 6: 'Gunner', 7: 'Flex', 8: 'Slayer', [L.BENNY]: 'Cat person' }
/** The gun in the hands when a life begins, and what is on it. */
export const inHand = (l: Load) => (l.gun === L.NO_GUN ? { gun: l.second, kit: l.kit2 } : { gun: l.gun, kit: l.kit })
export const className = (c: Class) => c.name || TRADES[inHand(c).gun]

export const partsOn = (kit: number) => SLOTS.reduce((n, _, slot) => n + (partOf(kit, slot) ? 1 : 0), 0)
/** How much of each a class may hold with its wildcards. */
export const roomFor = (l: Load) => ({ kit: l.wild & GUNFIGHTER ? 4 : 3, kit2: l.wild & SECOND_GUNFIGHTER ? 4 : 2, lethals: l.wild & DANGER ? 2 : 1, tacs: 2, perks: (place: number) => (l.wild & (GREED << place) ? 2 : 1) })
/** What a class costs. Each thing in it is one point. */
export const cost = (l: Load) => (l.gun === L.NO_GUN ? 0 : 1 + partsOn(l.kit)) + (l.second === L.NO_GUN ? 0 : 1 + partsOn(l.kit2)) + many(l.perks) + l.lethals + l.tacs + many(l.wild)
/** What can go in the second place: the pistol, or with Overkill any other gun. */
export const seconds = (l: Load): readonly number[] => (l.wild & OVERKILL ? [L.SIDEARM, ...MAINS.filter(g => g !== l.gun)] : [L.SIDEARM])

/** Takes the last parts off until no more than `most` are on. */
export const atMost = (kit: number, most: number) => { for (let slot = SLOTS.length - 1; slot >= 0 && partsOn(kit) > most; slot--) kit = withPart(kit, slot, 0); return kit }
/** A class with nothing in it that its wildcards do not allow. There is always one gun. */
export function within(l: Load): Load {
  const o = { ...l, wild: bits(l.wild).slice(0, MOST_WILD).reduce((w, i) => w | (1 << i), 0) }, room = roomFor(o)
  if (o.second !== L.NO_GUN && !seconds(o).includes(o.second)) o.second = L.SIDEARM
  if (o.gun === L.NO_GUN && o.second === L.NO_GUN) o.second = L.SIDEARM
  o.kit = o.gun === L.NO_GUN ? 0 : atMost(tidyKit(o.gun, o.kit), room.kit); o.kit2 = o.second === L.NO_GUN ? 0 : atMost(tidyKit(o.second, o.kit2), room.kit2)
  o.perks = Array.from({ length: PLACES }, (_, p) => perksIn(p).filter(i => (o.perks >> i) & 1).slice(0, room.perks(p))).flat().reduce((w, i) => w | (1 << i), 0)
  o.lethals = o.lethal ? Math.max(1, Math.min(o.lethals, room.lethals)) : 0; o.tacs = o.tac ? Math.max(1, Math.min(o.tacs, room.tacs)) : 0
  return o
}
/** Leaves out the least important thing. */
function lighter(l: Load): Load {
  if (l.tacs > 1) return { ...l, tacs: 1 }
  if (l.perks) return { ...l, perks: l.perks & ~(1 << bits(l.perks).at(-1)!) }
  if (l.kit2) return { ...l, kit2: atMost(l.kit2, partsOn(l.kit2) - 1) }
  if (l.tac) return { ...l, tac: 0, tacs: 0 }
  if (l.lethals > 1) return { ...l, lethals: 1 }
  if (l.wild) return { ...l, wild: l.wild & ~(1 << bits(l.wild).at(-1)!) }
  return { ...l, kit: atMost(l.kit, partsOn(l.kit) - 1) }
}
const whole = (x: unknown, below: number, or = 0) => (Number.isInteger(x) && (x as number) >= 0 && (x as number) < below ? (x as number) : or)
/** The same class for wherever cats are not allowed: with a plain rifle in his place. */
export const catless = <T extends Load>(l: T): T => (l.gun === L.BENNY ? { ...l, gun: MAINS.find(g => g !== l.second)!, kit: 0 } : l)
/** Whatever somebody sent, as a class that keeps to the rules. Benny can only be the first gun, and nothing can be put on him. */
export function tidyLoad(x: unknown): Load {
  const o = (x && typeof x === 'object' ? x : {}) as Record<keyof Load, unknown>, gun = MAINS.includes(o.gun as number) || o.gun === L.NO_GUN || o.gun === L.BENNY ? (o.gun as number) : MAINS[0]
  let l = within({
    gun, kit: whole(o.kit, 65536), second: o.second === L.SIDEARM || MAINS.includes(o.second as number) ? (o.second as number) : L.NO_GUN, kit2: whole(o.kit2, 65536), perks: whole(o.perks, 1 << PERKS.length),
    lethal: whole(o.lethal, LETHALS.length), lethals: whole(o.lethals, 3), tac: whole(o.tac, TACTICALS.length), tacs: whole(o.tacs, 3), wild: whole(o.wild, 1 << WILDCARDS.length),
  })
  while (cost(l) > POINTS) l = within(lighter(l))
  return l
}
/** A gun with everything around it that most people want. */
export const armed = (gun: number, kit = 0): Load => tidyLoad({ gun, kit, second: L.SIDEARM, kit2: 0, perks: L.PK_FLAK | L.PK_HANDS | L.PK_DOUBLE, lethal: L.FRAG, lethals: 1, tac: L.STUN, tacs: 1, wild: 0 })

const kit = (sight: number, muzzle: number, grip: number, mag: number) => sight | (muzzle << 4) | (grip << 8) | (mag << 12), ready = (l: Partial<Load>): Class => ({ name: '', ...tidyLoad({ second: L.SIDEARM, ...l }) })
/** What everybody finds on the first visit, one for each role of a team: ten points well spent, and all of it good for ranked. */
export const READY: readonly Class[] = [
  // The anchor holds the back of the hill: long lanes, their own spawn, and whatever is thrown at them.
  ready({ gun: 0, kit: kit(2, 2, 1, 0), perks: L.PK_FLAK | L.PK_HANDS | L.PK_AWARE, lethal: L.FRAG, tac: L.STUN }),
  // The flex does a bit of both and is always on the way.
  ready({ gun: 7, kit: kit(2, 2, 2, 0), perks: L.PK_QUICK | L.PK_GUNG | L.PK_LIGHT, lethal: L.SEMTEX, tac: L.STIM }),
  // Two slayers: the first one through the door, and the one who trades.
  ready({ gun: 1, kit: kit(1, 0, 2, 1), second: L.NO_GUN, perks: L.PK_FLAK | L.PK_GUNG | L.PK_LIGHT, lethal: L.SEMTEX, tac: L.STIM, tacs: 2 }),
  ready({ gun: 8, kit: kit(1, 2, 2, 0), second: L.NO_GUN, perks: L.PK_QUICK | L.PK_GUNG | L.PK_SILENT, lethal: L.FRAG, tac: L.STIM, tacs: 2 }),
  ready({ gun: 2, kit: kit(0, 0, 2, 0), kit2: kit(0, 0, 0, 1), perks: L.PK_MASK | L.PK_HANDS | L.PK_SILENT, lethal: L.FRAG, tac: L.SMOKE, tacs: 2 }),
]
/** What each of them is for. */
export const ROLES: readonly string[] = ['Holds the lanes and the hill. Steady at any range.', 'Goes where it is needed. Fast rifle, fast feet.', 'First one in. Fast feet, no pistol, two stims.', 'Trades every kill. Quiet, with two stims.', 'Opens rounds from far away. Two smokes for the way in.']
const copy = (c: Class): Class => ({ ...c })

/** Five sound classes out of whatever was kept or sent. One from before there were ten points keeps its gun and gets the usual things around it. */
export function tidyClasses(x: unknown, gun?: unknown): Classes {
  const o = (x && typeof x === 'object' ? x : {}) as { at?: unknown; list?: unknown }
  if (!Array.isArray(o.list)) return { at: 0, list: (MAINS.includes(gun as number) ? [{ name: '', ...armed(gun as number) }, ...READY.filter(c => c.gun !== gun)] : [...READY]).slice(0, READY.length).map(copy) }
  const list = READY.map((r, i): Class => {
    const c = (o.list as unknown[])[i] as Partial<Class> | null | undefined
    if (!c || typeof c !== 'object') return copy(r)
    return { name: tidyText(c.name, CLASS_NAME), ...(c.second === undefined ? armed(c.gun as number, c.kit) : tidyLoad(c)) }
  })
  return { at: Number.isInteger(o.at) && list[o.at as number] ? (o.at as number) : 0, list }
}

/** What ranked leaves out: guns, the laser, and grenades that come back by themselves. */
const NO_GUNS: readonly number[] = [5, 6], NO_PERKS = L.PK_RESTOCK
export const bannedGun = (gun: number) => NO_GUNS.includes(gun)
export const bannedPart = (slot: number, part: number) => slot === GRIP && part === LASER
export const bannedPerk = (i: number) => !!(NO_PERKS & (1 << i))
/** What of a class ranked does not allow, by name. */
export function banned(l: Load): string[] {
  const held = [[l.gun, l.kit], [l.second, l.kit2]].filter(([g]) => g !== L.NO_GUN)
  return [...new Set([...held.filter(([g]) => bannedGun(g)).map(([g]) => GUN_NAMES[g]), ...held.filter(([g, k]) => !bannedGun(g) && partOf(k, GRIP) === LASER).map(([g]) => partInfo(g, GRIP, LASER).name), ...bits(l.perks).filter(bannedPerk).map(i => PERKS[i].name)])]
}
/** The same class as ranked allows it: without what is not allowed, and with a rifle where that leaves no gun. */
export function strict(l: Load): Load {
  const o = { ...l, perks: l.perks & ~NO_PERKS }, bare = (k: number) => (partOf(k, GRIP) === LASER ? withPart(k, GRIP, 0) : k)
  if (bannedGun(o.gun)) { o.gun = o.second === 0 ? 1 : 0; o.kit = 0 }
  if (bannedGun(o.second)) { o.second = L.SIDEARM; o.kit2 = 0 }
  o.kit = bare(o.kit); o.kit2 = bare(o.kit2); return within(o)
}
/** Who takes the place of a gun that is left out: the nearest to it, or else the first that is there. */
const NEAREST: Record<number, number> = { 0: 7, 1: 8, 2: 3, 3: 2, 5: 1, 6: 0, 7: 0, 8: 1 }
/** The same class in a match with ranked rules or without, and without what its teams have agreed to leave out. Where no gun is left there is the pistol. */
export function allowed(l: Load, pro: boolean, out: Out): Load {
  const off = (g: number) => !!((out.guns >> g) & 1) || (pro && bannedGun(g)), o = { ...(pro ? strict(l) : l) }
  if (o.gun !== L.NO_GUN && off(o.gun)) { o.gun = [NEAREST[o.gun], ...MAINS].find(g => !off(g) && g !== o.second) ?? L.NO_GUN; o.kit = 0 }
  if (o.second !== L.NO_GUN && o.second !== L.SIDEARM && off(o.second)) { o.second = L.SIDEARM; o.kit2 = 0 }
  if ((out.lethals >> o.lethal) & 1) o.lethal = o.lethals = 0
  if ((out.tacs >> o.tac) & 1) o.tac = o.tacs = 0
  return within(o)
}
/** What can be left out by agreement, and what is: a name, where its bit is, and which one. */
export const leavable = (pro: boolean): [name: string, kind: keyof Out, i: number][] => [...MAINS.filter(g => !pro || !bannedGun(g)).map((g): [string, 'guns', number] => [GUN_NAMES[g], 'guns', g]), ...([['lethals', LETHALS], ['tacs', TACTICALS]] as const).flatMap(([kind, all]) => all.flatMap((x, i): [string, keyof Out, number][] => (i ? [[x.name, kind, i]] : [])))]
export const leftOut = (pro: boolean, out: Out) => leavable(pro).filter(([, kind, i]) => (out[kind] >> i) & 1).map(([name]) => name)
