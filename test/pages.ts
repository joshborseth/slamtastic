/** Eight pages at once, each on a line of its own: what they show as the shot leaves the gun, and what the server says a moment later. */
import { expect, test } from 'bun:test'
import { armed } from '../shared/classes.ts'
import { Core } from '../shared/core.ts'
import { anyKit } from '../shared/kits.ts'
import * as L from '../shared/layout.ts'
import { wholeMap } from '../shared/maps/index.ts'
import { MAINS } from '../shared/modes.ts'
import { readSnapshot, roundStick, type Command, type Snapshot } from '../shared/net.ts'
import { Sim } from '../shared/sim.ts'
import { Hits } from '../client/match/hits.ts'
import { Rules } from '../client/match/rules.ts'
import { Brain } from '../server/bots/brain.ts'
import { Sights } from '../server/bots/sights.ts'
import { Squad } from '../server/bots/squad.ts'
import { ground, NAMES, reseed, rules, SEED, wire } from './field.ts'

const P = L.Player

/** Eight pages on a line of `wait` steps each way, each playing ahead as the real one does. Counts the hits they showed at once, and what the server then said. */
function hitting(id: string, wait: number, steps: number) {
  const map = wholeMap(id), sim = new Sim(Core.now(rules), map), said = { shown: 0, right: 0, wrong: 0, late: 0 }
  const known = ground(id), sights = new Sights(known), squads = [0, 1].map(() => new Squad(known, sights, 0.6))
  const pages = NAMES.map((n, me) => {
    const g = { me, team: me & 1, tick: 0, last: null as Snapshot | null, snaps: [] as Snapshot[], rules: new Rules(Core.now(rules), map), get alive() { return !!this.rules.own.u[P.alive] }, calls: { struck() { said.shown++ }, blocked() {} }, news: { struck() {} } }
    return { g, hits: new Hits(g as never), sent: new Map<number, number>(), brain: new Brain(n, known, 0.6, squads[me & 1]), pending: [] as Command[], up: [] as Command[], down: [] as Snapshot[], seq: 0 }
  })
  NAMES.forEach((_, i) => sim.sit(i, i & 1, armed(MAINS[i % MAINS.length], anyKit(MAINS[i % MAINS.length])), false)); sim.start(L.M_ZONE, 1e6, 6000, 11)
  for (let n = 0; n < steps; n++) {
    sim.tick()
    for (const [i, d] of sim.news()) {
      const p = pages[i], { g } = p, own = g.rules.own; p.down.push(readSnapshot(d.slice().buffer as ArrayBuffer)); if (p.down.length <= wait) continue
      const s = p.down.shift()!, held = +(s.match[L.Match.phase] === 0); g.last = s; g.snaps.push(s); if (g.snaps.length > 12) g.snaps.shift(); g.tick = s.tick - 2.37
      own.u.set(s.own); while (p.pending.length && p.pending[0].seq <= s.ack) p.pending.shift(); for (const c of p.pending) g.rules.step(c, i, held)
      p.hits.settle(s); let blast = false
      for (const e of s.events) { blast = e.kind === L.E_BLAST || blast && e.kind === L.E_HIT; if (e.kind === L.E_HIT && e.a === i && e.b !== i && !blast) { if (e.told) said.right++; else said.late++; for (const q of p.sent.keys()) if (q <= s.ack && p.sent.get(q) === e.b) { p.sent.delete(q); break } } }
      // Whoever was down already, on either end, could not hit or be hit: that is the line's doing, not the page's.
      for (const [q, b] of p.sent) if (q <= s.ack) { p.sent.delete(q); if (s.own[P.alive] && s.seen.find(x => x.seat === b)?.alive) said.wrong++ }
      const c = p.brain.think(s, { mode: L.M_ZONE, map: id, seat: i, warm: false }); c.seq = ++p.seq; c.view = Math.fround(g.tick); c.mx = roundStick(c.mx); c.my = roundStick(c.my); p.pending.push(c); p.up.push(c)
      for (let k = 0, m = g.rules.step(c, i, held, p.hits.aim(c.seq)); k < m; k++) { const o = k * L.EventWords, u = g.rules.ev.u, f = g.rules.ev.f; if (u[o] === L.E_HIT) { p.sent.set(c.seq, u[o + 2]); p.hits.guess(c.seq, u[o + 2], u[o + 3], f[o + 4], f[o + 5], f[o + 6], f[o + 7]) } }
      if (p.up.length > wait) sim.input(i, wire(p.up.shift()!))
    }
  }
  return said
}
/** One match is a thousand hits or so, and a dozen wrong ones is the whole margin: a few matches on dice of their own, counted together, say more than one. */
const MATCHES = 4
/** A test for each of these lines. The nearer the server, the sooner the match has seen enough of them. */
export const confirmed = (waits: readonly number[]) => { for (const wait of waits) test(`a hit shown as the shot leaves the gun is one the server confirms, ${wait * 2} steps away`, () => {
  const said = { shown: 0, right: 0, wrong: 0, late: 0 }
  for (let k = 0; k < MATCHES; k++) {
    reseed(SEED + k * 1000); const one = hitting('drydock', wait, 60 * (150 + wait * 60)); if (process.env.TELL) console.log(wait, JSON.stringify(one))
    said.shown += one.shown; said.right += one.right; said.wrong += one.wrong; said.late += one.late
  }
  console.log(`${wait * 2} steps away, ${MATCHES} matches:`, JSON.stringify(said))
  expect(said.right).toBeGreaterThan(200 * MATCHES); expect(said.right / said.shown).toBeGreaterThan(wait ? 0.88 : 0.97)
  expect(said.wrong / said.shown).toBeLessThan(0.012); expect(said.late / said.right).toBeLessThan(0.03)
}, 240000) }
