/** The bomb by itself on every map: planted and defused, planted and gone off. */
import { expect, test } from 'bun:test'
import { armed } from '../shared/classes.ts'
import { Core } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import { MAPS, wholeMap } from '../shared/maps/index.ts'
import { readSnapshot } from '../shared/net.ts'
import { Sim } from '../shared/sim.ts'
import { Brain } from '../server/bots/brain.ts'
import { dice, ground, NAMES, rules, wire } from './field.ts'

const FIELDS = Object.keys(MAPS).filter(id => id !== 'range' && !wholeMap(id).of)
dice()

for (const id of FIELDS) for (const saved of [false, true]) test(`the bomb on ${id} is planted and ${saved ? 'defused' : 'goes off'}`, () => {
  // One against one, and nobody sees the other, so both only do their work.
  const sim = new Sim(Core.now(rules), wholeMap(id)), brains = NAMES.slice(0, 2).map(n => new Brain(n, ground(id))), kinds = new Set<number>(); let result = -1
  brains.forEach((_, i) => sim.sit(i, i, armed(0), false)); sim.start(L.M_FUSE, 6, 100, 5)
  for (let n = 0; n < 60 * 170 && result < 0; n++) {
    sim.tick()
    for (const e of sim.events) { kinds.add(e.kind); if (e.kind === L.E_SCORE) result = e.v }
    for (const [i, d] of sim.news()) { const s = readSnapshot(d.buffer as ArrayBuffer); s.seen = s.seen.filter(o => o.seat === i); s.events = []; if (saved || i === sim.get('attack')) sim.input(i, wire(brains[i].think(s, { mode: L.M_FUSE, map: id, seat: i, warm: false }))) }
  }
  expect([L.E_PLANT, L.E_DEFUSE, L.E_BOOM].map(k => kinds.has(k))).toEqual([true, saved, !saved])
  expect(sim.get(saved === (sim.get('attack') === 1) ? 'score_a' : 'score_b')).toBe(1)
}, 60000)
