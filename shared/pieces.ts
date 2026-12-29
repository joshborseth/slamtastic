/** A class as the list of what its points went into, and what happens when one more thing goes in than ten points can pay for. */
import { GUN_NAMES } from './arsenal.ts'
import { EACH, GREED, GUNFIGHTER, LETHALS, many, bits, DANGER, OVERKILL, PERKS, PLACES, perksIn, SECOND_GUNFIGHTER, TACTICALS, WILDCARDS } from './gear.ts'
import { atMost, bannedGun, bannedPart, bannedPerk, cost, MOST_WILD, partsOn, POINTS, roomFor, strict, within, type Load } from './classes.ts'
import { partInfo, partOf, SLOTS, withPart } from './kits.ts'
import * as L from './layout.ts'

/** One point. `i` is the place on the gun, the bit of a perk or wildcard, or which of two grenades. A gun counts for itself, without what is on it. */
export type Piece = { kind: 'gun' | 'part' | 'second' | 'part2' | 'perk' | 'lethal' | 'tac' | 'wild'; i: number }
export const same = (a: Piece, b: Piece) => a.kind === b.kind && a.i === b.i
const upTo = (n: number) => Array.from({ length: n }, (_, i) => i)
/** Everything in it, in the order of the page. There are as many as it costs. */
export function pieces(l: Load): Piece[] {
  const parts = (kind: 'part' | 'part2', kit: number): Piece[] => upTo(SLOTS.length).filter(slot => partOf(kit, slot)).map(i => ({ kind, i }))
  return [
    ...(l.gun === L.NO_GUN ? [] : [{ kind: 'gun', i: 0 } as Piece, ...parts('part', l.kit)]), ...(l.second === L.NO_GUN ? [] : [{ kind: 'second', i: 0 } as Piece, ...parts('part2', l.kit2)]),
    ...bits(l.perks).map((i): Piece => ({ kind: 'perk', i })), ...upTo(l.lethals).map((i): Piece => ({ kind: 'lethal', i })), ...upTo(l.tacs).map((i): Piece => ({ kind: 'tac', i })), ...bits(l.wild).map((i): Piece => ({ kind: 'wild', i })),
  ]
}
/** What it is called. */
export function pieceName(l: Load, p: Piece): string {
  if (p.kind === 'gun') return GUN_NAMES[l.gun]
  if (p.kind === 'second') return GUN_NAMES[l.second]
  if (p.kind === 'part') return partInfo(l.gun, p.i, partOf(l.kit, p.i)).name
  if (p.kind === 'part2') return partInfo(l.second, p.i, partOf(l.kit2, p.i)).name
  return (p.kind === 'perk' ? PERKS[p.i] : p.kind === 'wild' ? WILDCARDS[p.i] : p.kind === 'lethal' ? LETHALS[l.lethal] : TACTICALS[l.tac]).name
}
/** The class without it, and without whatever hung on it. The last gun stays. */
export function without(l: Load, p: Piece): Load {
  const o = { ...l }
  if (p.kind === 'gun') { if (l.second === L.NO_GUN) return l; o.gun = L.NO_GUN; o.kit = 0 }
  if (p.kind === 'second') { if (l.gun === L.NO_GUN) return l; o.second = L.NO_GUN; o.kit2 = 0 }
  if (p.kind === 'part') o.kit = withPart(l.kit, p.i, 0)
  if (p.kind === 'part2') o.kit2 = withPart(l.kit2, p.i, 0)
  if (p.kind === 'perk') o.perks &= ~(1 << p.i)
  if (p.kind === 'wild') { o.wild &= ~(1 << p.i); if (1 << p.i === OVERKILL && l.second !== L.SIDEARM && l.second !== L.NO_GUN) { o.second = L.SIDEARM; o.kit2 = 0 } }
  if (p.kind === 'lethal' && !--o.lethals) o.lethal = 0
  if (p.kind === 'tac' && !--o.tacs) o.tac = 0
  return within(o)
}

/** Which wildcards everything that is in it needs. */
function needs(l: Load) {
  const room = roomFor({ ...l, wild: 0 }); let w = 0
  if (partsOn(l.kit) > room.kit) w |= GUNFIGHTER
  if (partsOn(l.kit2) > room.kit2) w |= SECOND_GUNFIGHTER
  if (l.second !== L.NO_GUN && l.second !== L.SIDEARM) w |= OVERKILL
  if (l.lethals > room.lethals) w |= DANGER
  for (const place of upTo(PLACES)) if (perksIn(place).filter(i => (l.perks >> i) & 1).length > room.perks(place)) w |= GREED << place
  return w
}
/** The class as somebody wishes it, with the wildcards that takes. It may cost more than there are points: `over` says how much, and `offers` what could go. */
export function wish(l: Load, x: Partial<Load>): Load {
  const o = { ...l, ...x }
  // The gun from the second place comes first: the two change places. Benny does not go second. He goes.
  if (x.gun !== undefined && x.gun === l.second && l.second !== L.NO_GUN) { o.kit = l.kit2; o.second = l.gun === L.BENNY ? L.SIDEARM : l.gun; o.kit2 = l.gun === L.NO_GUN ? 0 : atMost(l.kit, roomFor(l).kit2) }
  return { ...o, wild: o.wild | needs(o) }
}
/** The perks after a press on one of them: off if it was on, else in, and where its place is full it takes the place of another. */
export function pressed(l: Load, i: number) {
  if ((l.perks >> i) & 1) return l.perks & ~(1 << i)
  const place = Math.floor(i / EACH), there = perksIn(place).filter(k => (l.perks >> k) & 1), out = there.length < roomFor(l).perks(place) ? 0 : 1 << there.at(-1)!
  return (l.perks & ~out) | (1 << i)
}
/** Points, or wildcards, there are too many of. */
export const over = (l: Load) => Math.max(0, cost(l) - POINTS, many(l.wild) - MOST_WILD)
/** The first to go is the one that is missed least. */
const MISSED: Piece['kind'][] = ['part2', 'tac', 'lethal', 'part', 'perk', 'second', 'wild', 'gun']
/** Takes one thing out of a wish. A wildcard that only came along with what was asked for goes again when nothing needs it any more. */
export function spare(l: Load, was: Load, p: Piece): Load {
  const o = without(l, p), asked = pieces({ ...l, wild: 0 }).length === pieces({ ...was, wild: 0 }).length && cost(l) !== cost(was)
  return asked ? o : { ...o, wild: o.wild & (was.wild | needs(o)) }
}
/** What was asked for: everything that is in `l` and was not in `was`. */
const fresh = (l: Load, was: Load) => {
  const had = pieces(was), other = (a: number, b: number, slot: number) => partOf(a, slot) !== partOf(b, slot)
  return pieces(l).filter(p => !had.some(q => same(p, q)) || (p.kind === 'gun' && l.gun !== was.gun) || (p.kind === 'second' && l.second !== was.second) || (p.kind === 'part' && other(l.kit, was.kit, p.i)) || (p.kind === 'part2' && other(l.kit2, was.kit2, p.i)))
}
/** What could be taken out of a wish to make room for it. First what settles it in one go, and of that the thing that is missed least. What has just been asked for stays, and the first gun is always the last to go. */
export function offers(l: Load, was: Load): Piece[] {
  const asked = fresh(l, was), left = (p: Piece) => over(spare(l, was, p))
  return pieces(l).filter(p => {
    // Too many wildcards: only another one makes room. Of two grenades alike the second goes.
    if (asked.some(q => same(p, q)) || (many(l.wild) > MOST_WILD && p.kind !== 'wild') || (p.kind === 'lethal' && p.i < l.lethals - 1) || (p.kind === 'tac' && p.i < l.tacs - 1)) return false
    const o = spare(l, was, p), rest = pieces(o)
    return over(o) < over(l) && asked.every(q => (q.kind === 'wild' && !(needs(o) & (1 << q.i)) && cost(l) - cost(was) > 1) || rest.some(r => same(q, r))) && o.second === (p.kind === 'second' ? L.NO_GUN : l.second)
  }).sort((a, b) => +(a.kind === 'gun') - +(b.kind === 'gun') || left(a) - left(b) || MISSED.indexOf(a.kind) - MISSED.indexOf(b.kind) || b.i - a.i)
}

/** What ranked makes of a class, in words: what is swapped, and what comes off. Nothing when it is good as it is. */
export function swaps(l: Load): string[] {
  const s = strict(l), out: string[] = []
  if (l.gun !== L.NO_GUN && bannedGun(l.gun)) out.push(`${GUN_NAMES[l.gun]} becomes ${GUN_NAMES[s.gun]}.`)
  if (l.second !== L.NO_GUN && bannedGun(l.second)) out.push(`${GUN_NAMES[l.second]} becomes ${GUN_NAMES[s.second]}.`)
  const off = [...new Set([[l.gun, l.kit], [l.second, l.kit2]].filter(([g]) => g !== L.NO_GUN && !bannedGun(g)).flatMap(([g, k]) => upTo(SLOTS.length).filter(slot => bannedPart(slot, partOf(k, slot))).map(slot => partInfo(g, slot, partOf(k, slot)).name)))]
  const all = [...off, ...bits(l.perks).filter(bannedPerk).map(i => PERKS[i].name)]
  if (all.length) out.push(`${all.join(' and ')} ${all.length > 1 ? 'come' : 'comes'} off.`)
  return out
}
