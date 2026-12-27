/** One mode on every map, each a whole match of test players at full speed, a little shorter than a real one. A file to itself for every mode, so that they run side by side.
 *  On one map for each mode, and another for every mode, eight pages follow it as well. */
import { expect, test } from 'bun:test'
import { Book, untold } from '../server/book.ts'
import * as L from '../shared/layout.ts'
import { MAPS, wholeMap } from '../shared/maps/index.ts'
import { inRounds, setupFor } from '../shared/modes.ts'
import { readSnapshot } from '../shared/net.ts'
import type { Leg } from '../shared/record.ts'
import { match } from '../tools/match.ts'
import { dice, ground, rules } from './field.ts'
import { Stories } from './story.ts'

const FIELDS = Object.keys(MAPS).filter(id => id !== 'range' && !wholeMap(id).of)

export function wholeMatches(mode: number) {
  dice()
  const rounds = inRounds(mode)
  for (const id of FIELDS) test(`on ${id} it ends by the rules`, () => {
    const [x0, z0, x1, z1] = wholeMap(id).bounds, full = setupFor(mode, id), { limit, minutes } = rounds ? { limit: Math.ceil((full.limit * 2) / 3), minutes: full.minutes } : { limit: full.limit, minutes: 3 }, lost: string[] = []
    let won = -1, [a, b] = [0, 0], [farA, farB] = [0, 0], over = 0, stories: Stories | null = null, book: Book | null = null; const tale = untold()
    const f = match(rules, ground(id), mode, 3 + mode, { limit, minutes, each: (sim, _, n) => {
      // What everybody hears over the wire: nobody is ever outside of the map, or alive without health.
      (book ??= new Book(sim, () => undefined, tale)).step()
      if (id === FIELDS[mode % FIELDS.length]) stories ??= new Stories(sim, wholeMap(id), mode)
      for (const [seat, s] of stories ? stories.step() : n % 30 ? [] : [...sim.news()].map(([seat, d]) => [seat, readSnapshot(d.buffer as ArrayBuffer)] as const)) for (const p of s.seen)
        if (p.alive && !(p.x >= x0 - 4 && p.x <= x1 + 4 && p.z >= z0 - 4 && p.z <= z1 + 4 && p.y >= -7 && p.y <= 24 && p.hp >= 1 && p.hp <= 101)) lost.push(`step ${n}: ${seat} hears that ${p.seat} is at ${p.x} ${p.y} ${p.z} with ${p.hp}`)
      a = sim.get('score_a'); b = sim.get('score_b'); farA = sim.get('cap_a'); farB = sim.get('cap_b'); won = sim.get('winner'); over = n
    } })
    expect(lost.slice(0, 5)).toEqual([]); expect(f.over).toBe(true); expect(f.kills.length).toBeGreaterThan(10)
    // Level in Overload: it goes to whoever carried the core farther.
    expect(won).toBe(a > b ? 0 : b > a ? 1 : farA > farB ? 0 : farB > farA ? 1 : 2)
    const s = stories as Stories | null; if (s) { expect(s.odd.slice(0, 5)).toEqual([]); expect(s.told).toEqual(s.written) }
    // Part by part it comes to the same: every point belongs to a hill, a round or a way to it.
    const { legs } = tale, sum = (of: (l: Leg) => [number, number]) => legs.reduce((n, l) => [n[0] + of(l)[0], n[1] + of(l)[1]], [0, 0])
    if (mode === L.M_TEAM) expect(legs).toEqual([]); else expect(sum(l => l.score)).toEqual([a, b])
    for (const l of legs) { expect(l.secs).toBeGreaterThanOrEqual(0); expect(l.first ? l.kills[0] + l.kills[1] : 1).toBeGreaterThan(0) }
    if (rounds) { expect(legs.length).toBe(a + b); for (const l of legs) { expect(l.score[l.by]).toBe(1); expect(l.how).toBeGreaterThan(0); expect([0, 1]).toContain(l.attack!) } }
    if (mode === L.M_ZONE) { expect(legs.length).toBeGreaterThan(2); legs.slice(1).forEach((l, i) => expect(l.at).toBeGreaterThanOrEqual(legs[i].at + legs[i].secs - 1)) }
    if (mode === L.M_DUNK) for (const l of legs) expect(l.who).toBeLessThan(8)
    if (rounds) expect(Math.max(a, b)).toBe(limit)
    else expect(over / 60).toBeLessThan(minutes * 60 + (mode === L.M_ZONE ? limit * 2 : 0) + 135)
  }, 240000)
}
