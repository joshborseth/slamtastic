/** Everything on the page that can be pressed: what stands on it, what it asks for, and what it is for. The board shows what is in, the shelves what could be. */
import { bannedGun, bannedPart, bannedPerk, cost, POINTS, seconds, type Load } from '../../../shared/classes.ts'
import { DANGER, GREED, GUNFIGHTER, LETHALS, OVERKILL, PERKS, PLACES, perksIn, SECOND_GUNFIGHTER, TACTICALS, WILDCARDS, type Item } from '../../../shared/gear.ts'
import { partInfo, partOf, partsFor, SLOTS, tidyKit, withPart } from '../../../shared/kits.ts'
import * as L from '../../../shared/layout.ts'
import { MAINS } from '../../../shared/modes.ts'
import { over, pressed, wish, without, type Piece } from '../../../shared/pieces.ts'
import { GUN_NAMES } from '../../gfx/guns.ts'
import { GUN_LINES } from '../bars.ts'
import type { iconArt } from '../icons.ts'

export type IconKind = Parameters<typeof iconArt>[0]
/** What a class is filled from. */
export const SHELVES = ['Primary', 'Secondary', 'Perks', 'Equipment', 'Wildcards'] as const
/** And after those the parts of either gun, which lie on the shelf of their gun but have a page of their own. */
export const PARTS_1 = SHELVES.length, PARTS_2 = PARTS_1 + 1
/** `pic` is an icon, `gun` a gun from the side, `shot` a picture of a part. `first` says whether it is about the first gun or the second one. */
export type Thing = {
  key: string; kind: string; name: string; gives: string; takes?: string; pic?: [IconKind, number]; gun?: number; shot?: { gun: number; slot: number; part: number }
  /** In the class, or there is nothing in this place. */
  on: boolean; none?: boolean; off?: boolean
  /** Which of the two guns it changes, how that gun looks with it, and what that is held against: the part that is on now, by name, or the gun as issued. */
  arm?: { gun: number; kit: number; was: number; slot: number; than?: string }
  ask?: Partial<Load>
}
export type Row = { title: string; key: string; things: Thing[]; /** The wildcard that gives this row one more. */ more?: Thing }

const item = (list: readonly Item[], i: number) => list[i]
const wild = (l: Load, bit: number): Thing => { const i = Math.log2(bit), on = !!(l.wild & bit); return { key: `wild${i}`, kind: 'Wildcard', ...item(WILDCARDS, i), pic: ['wild', i], on, ask: on ? without(l, { kind: 'wild', i }) : { wild: l.wild | bit } } }
const gunThing = (l: Load, first: boolean, g: number): Thing => {
  const on = (first ? l.gun : l.second) === g, kit = on ? (first ? l.kit : l.kit2) : tidyKit(g, first ? l.kit : l.kit2)
  // He has no numbers: he does not hold with them.
  if (g === L.BENNY) return { key: 'benny', kind: 'Wonder weapon', name: GUN_NAMES[g], gives: GUN_LINES[g], gun: g, on: true }
  return { key: `${first ? 'gun' : 'second'}${g}`, kind: first ? 'Primary' : 'Secondary', name: GUN_NAMES[g], gives: GUN_LINES[g], gun: g, on, off: bannedGun(g), arm: { gun: g, kit, was: kit, slot: -1 }, ask: first ? { gun: g, kit } : { second: g, kit2: kit } }
}
const partThing = (l: Load, first: boolean, slot: number, part: number): Thing => {
  const g = first ? l.gun : l.second, kit = first ? l.kit : l.kit2, now = withPart(kit, slot, part), p = partInfo(g, slot, part), on = partOf(kit, slot), than = on && on !== part ? partInfo(g, slot, on).name : undefined
  return { key: `${first ? 'part' : 'other'}${slot}${part}`, kind: SLOTS[slot], ...p, shot: { gun: g, slot, part }, on: on === part, none: !part, off: bannedPart(slot, part), arm: { gun: g, kit: now, was: than ? kit : withPart(kit, slot, 0), slot, than }, ask: first ? { kit: now } : { kit2: now } }
}
const nothing = (key: string, kind: string, on: boolean, ask: Partial<Load>, name = 'None'): Thing => ({ key, kind, name, gives: 'Saves a point.', on, none: true, ask })
const perkThing = (l: Load, i: number): Thing => ({ key: `perk${i}`, kind: `Perk ${Math.floor(i / 4) + 1}`, ...item(PERKS, i), pic: ['perk', i], on: !!((l.perks >> i) & 1), off: bannedPerk(i), ask: { perks: pressed(l, i) } })
const lethal = (l: Load, i: number): Thing => (i ? { key: `lethal${i}`, kind: 'Lethal', ...item(LETHALS, i), pic: ['lethal', i], on: l.lethal === i, ask: { lethal: i, lethals: Math.max(1, l.lethals) } } : nothing('lethal0', 'Lethal', !l.lethal, { lethal: 0, lethals: 0 }))
const tac = (l: Load, i: number): Thing => (i ? { key: `tac${i}`, kind: 'Tactical', ...item(TACTICALS, i), pic: ['tac', i], on: l.tac === i, ask: { tac: i, tacs: Math.max(1, l.tacs) } } : nothing('tac0', 'Tactical', !l.tac, { tac: 0, tacs: 0 }))
const twice = (key: string, name: string, gives: string, on: boolean, ask: Partial<Load>, pic: [IconKind, number]): Thing => ({ key, kind: 'Upgrade', name, gives, on, ask, pic })
const parts = (l: Load, first: boolean): Row[] => { const g = first ? l.gun : l.second; return g === L.NO_GUN ? [] : SLOTS.flatMap((title, slot) => { const all = partsFor(g, slot); return all.length > 1 ? [{ title, key: `slot${slot}`, things: all.map(p => partThing(l, first, slot, p)) }] : [] }) }

/** Everything that can go in, by the number of its page. */
export function shelf(l: Load, n: number): Row[] {
  if (n === 0) return [{ title: 'Primary', key: 'guns', things: MAINS.map(g => gunThing(l, true, g)), more: wild(l, GUNFIGHTER) }, ...parts(l, true)]
  if (n === 1) {
    const guns = seconds({ ...l, wild: OVERKILL }), none = nothing('second99', 'Secondary', l.second === L.NO_GUN, { second: L.NO_GUN, kit2: 0 })
    return [{ title: 'Secondary', key: 'guns', things: [...(l.gun === L.NO_GUN ? [] : [none]), ...guns.map(g => gunThing(l, false, g))], more: wild(l, SECOND_GUNFIGHTER) }, ...parts(l, false)]
  }
  if (n === 2) return Array.from({ length: PLACES }, (_, p) => ({ title: `Perk ${p + 1}`, key: `perks${p}`, things: perksIn(p).map(i => perkThing(l, i)), more: wild(l, GREED << p) }))
  if (n === 3) return [
    { title: 'Lethal', key: 'lethals', things: LETHALS.map((_, i) => lethal(l, i)), more: { ...twice('lethals', 'Two lethals', 'Needs the wildcard Danger Close.', l.lethals > 1, l.lethals > 1 ? { lethals: 1, wild: l.wild & ~DANGER } : { lethal: l.lethal || 1, lethals: 2 }, ['lethal', l.lethal || 1]) } },
    { title: 'Tactical', key: 'tacs', things: TACTICALS.map((_, i) => tac(l, i)), more: twice('tacs', 'Two tacticals', 'Costs one more point.', l.tacs > 1, l.tacs > 1 ? { tacs: 1 } : { tac: l.tac || 1, tacs: 2 }, ['tac', l.tac || 1]) },
  ]
  return [{ title: 'Wildcards', key: 'wilds', things: WILDCARDS.map((_, i) => wild(l, 1 << i)) }]
}
/** One line of a page: what lies side by side in it. */
export type Cat = { key: string; name: string; things: Thing[] }
const FAMILIES: readonly (readonly [string, readonly number[]])[] = [['Pistols', [L.SIDEARM]], ['Assault rifles', [0, 7]], ['Submachine guns', [1, 8]], ['Sniper rifles', [2, 3]], ['Shotguns', [5]], ['Light machine guns', [6]]]
/** The pages, by the number of a slot's `page`. On a page that is `whole` all lines lie one after the other, and one goes from each into the next: there are only one or two guns of a kind. */
export function rack(l: Load, page: number): { title: string; whole: boolean; cats: Cat[] } {
  const line = (r: Row): Cat => ({ key: r.key, name: r.title, things: r.things })
  if (page >= PARTS_1) return { title: `${SHELVES[page - PARTS_1]} attachments`, whole: false, cats: shelf(l, page - PARTS_1).slice(1).map(line) }
  const rows = shelf(l, page), title = SHELVES[page]
  if (page < 2) return { title, whole: true, cats: [...rows[0].things.filter(t => t.none).map((t): Cat => ({ key: t.key, name: 'No secondary', things: [t] })), ...FAMILIES.map(([name, of]): Cat => ({ key: name, name, things: rows[0].things.filter(t => t.gun !== undefined && of.includes(t.gun)) })).filter(c => c.things.length)] }
  return { title, whole: false, cats: rows.map(r => ({ ...line(r), things: [...r.things, ...(page === 3 && r.more ? [r.more] : [])] })) }
}
/** One place on the board: what is in it, which page it opens and what is marked there. */
export type Slot = { key: string; page: number; at: string; title: string; thing: Thing | null; /** What an empty one says. */ free?: string; /** The point it takes. */ piece?: Piece }
export type Group = { key: string; slots: Slot[] }
export function board(l: Load): Group[] {
  const arm = (first: boolean): Group => {
    const g = first ? l.gun : l.second, page = first ? 0 : 1, kit = first ? l.kit : l.kit2, on = g !== L.NO_GUN
    return { key: first ? 'primary' : 'secondary', slots: [
      { key: first ? 'gun' : 'second', page, at: on ? `${first ? 'gun' : 'second'}${g}` : first ? 'gun0' : 'second99', title: first ? 'Primary' : 'Secondary', thing: on ? gunThing(l, first, g) : null, free: first ? 'No primary' : 'No secondary', piece: on ? { kind: first ? 'gun' : 'second', i: 0 } : undefined },
      ...SLOTS.map((title, slot): Slot => {
        const part = on ? partOf(kit, slot) : 0, fits = on && partsFor(g, slot).length > 1, key = `${first ? 'part' : 'other'}${slot}`
        return { key, page: PARTS_1 + page, at: fits ? `${key}${part}` : first ? `gun${g}` : `second${g}`, title, thing: part ? partThing(l, first, slot, part) : null, free: fits ? 'Empty' : '', piece: part ? { kind: first ? 'part' : 'part2', i: slot } : undefined }
      }),
    ] }
  }
  const perks: Slot[] = Array.from({ length: PLACES }, (_, p) => { const all = perksIn(p), have = all.filter(i => (l.perks >> i) & 1), n = l.wild & (GREED << p) ? 2 : 1; return Array.from({ length: n }, (_, k): Slot => { const i = have[k]; return { key: `perk${p}${k}`, page: 2, at: `perk${i ?? all[0]}`, title: `Perk ${p + 1}`, thing: i === undefined ? null : perkThing(l, i), free: 'Empty', piece: i === undefined ? undefined : { kind: 'perk', i } } }) }).flat()
  const grenades = (kind: 'lethal' | 'tac', n: number, room: number, one: Thing): Slot[] => Array.from({ length: room }, (_, k): Slot => ({ key: `${kind}s${k}`, page: 3, at: `${kind}${kind === 'lethal' ? l.lethal : l.tac}`, title: kind === 'lethal' ? 'Lethal' : 'Tactical', thing: k < n ? one : null, free: 'Empty', piece: k < n ? { kind, i: k } : undefined }))
  const cards = WILDCARDS.map((_, i) => i).filter(i => (l.wild >> i) & 1)
  return [
    arm(true), arm(false), { key: 'perks', slots: perks },
    { key: 'gear', slots: [...grenades('lethal', l.lethals, l.wild & DANGER ? 2 : 1, lethal(l, l.lethal)), ...grenades('tac', l.tacs, 2, tac(l, l.tac))] },
    { key: 'wilds', slots: [0, 1, 2].map((k): Slot => { const i = cards[k]; return { key: `card${k}`, page: 4, at: `wild${i ?? 0}`, title: 'Wildcard', thing: i === undefined ? null : wild(l, 1 << i), free: 'Empty', piece: i === undefined ? undefined : { kind: 'wild', i } } }) },
  ]
}
/** What a press on it would cost, or give back, and whether something else has to go for it. */
export function price(l: Load, t: Thing) { if (!t.ask || (t.on && !t.none)) return { more: 0, over: 0 }; const w = wish(l, t.ask); return { more: cost(w) - cost(l), over: over(w) } }
export const left = (l: Load) => POINTS - cost(l)
