/** Bots in private matches: who may bring them, what they make room for, and that they play every mode, also beside people. How they think is in server/bots. */
import { expect, test } from 'bun:test'
import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Arena } from '../server/arena.ts'
import type { Players } from '../server/bots/crew.ts'
import { Minds } from '../server/bots/minds.ts'
import { Hall } from '../server/hall.ts'
import { freeze, thaw } from '../server/keep.ts'
import type { Person } from '../server/person.ts'
import * as L from '../shared/layout.ts'
import { dice, ground } from './field.ts'
import { end, hall, rules, type Known } from './stage.ts'

dice()
/** The same bots without their thread, so that a match can go faster than the clock. */
function here(): Players {
  const minds = new Minds(), on = new Set<number>()
  return {
    step(a) {
      const { bots, run } = a; if (!bots.length) return
      if (!on.has(run)) { on.add(run); minds.begin({ run, map: a.place, mode: a.setup.mode, skill: a.setup.bots }, ground(a.place)); for (const s of bots) a.people.get(s)!.there = true }
      if (!a.sim.still) for (const [s, c] of minds.step({ run, bots, events: a.sim.events, ...a.sim.record() })) a.sim.input(s, [c])
    }, end(run) { on.delete(run); minds.end(run) },
  }
}
/** A lobby is a party until its host makes a private match of it. */
const open = (h: Hall, p: Person) => { h.host(p); h.room(p, true) }
const sides = (p: Person) => [0, 1].map(t => { const l = p.lobby!, all = [...l.people].filter(([, x]) => x === t).map(([o]) => o); return [all.filter(o => !o.bot).length, all.filter(o => o.bot).length] })
const face = (p: Known, bot: boolean, team = -1) => p.last('lobby')!.lobby.people.find(o => o.bot === bot && (team < 0 || o.team === team))!
const table = (a: Arena) => [...a.people].map(([seat, p]) => ({ p, team: a.sim.player(seat, 'team'), kills: a.sim.player(seat, 'kills'), deaths: a.sim.player(seat, 'deaths'), a: a.sim.player(seat, 'obj_a'), b: a.sim.player(seat, 'obj_b') }))

test('the host brings bots one by one, fills up with them and sends them away; nobody else does', async () => {
  const { h, who: [a, b] } = await hall('A', 'B'); h.bot(a, 0); expect(a.lobby).toBeNull()
  open(h, a); h.join(b, a.lobby!.code); expect(sides(a)).toEqual([[1, 0], [1, 0]])
  h.bot(b, 0); h.bots(b, true); expect(sides(a)).toEqual([[1, 0], [1, 0]])
  h.bot(a, 1); h.bot(a, 1); h.bot(a, 2); h.bot(a, 1.5); expect(sides(a)).toEqual([[1, 0], [1, 2]])
  h.bots(a, true); expect(sides(a)).toEqual([[1, 3], [1, 3]]); h.bot(a, 0); expect(a.lobby!.people.size).toBe(8)
  const { people } = b.last('lobby')!.lobby; expect(people.filter(p => p.bot).every(p => p.ready && !p.host && !p.captain && p.look.tag === 'BOT')).toBe(true); expect(new Set(people.map(p => p.name)).size).toBe(8)
  // A bot is moved and removed like anybody, but never watches, leads or is barred.
  const bot = face(a, true, 0); h.captain(a, bot.id); expect(a.last('lobby')!.lobby.people.filter(p => p.captain).map(p => p.name)).toEqual(['A', 'B'])
  h.move(a, bot.id, 2); expect(sides(a)).toEqual([[1, 3], [1, 3]]); h.kick(b, bot.id); expect(sides(a)[0]).toEqual([1, 3]); h.kick(a, bot.id); expect(sides(a)[0]).toEqual([1, 2])
  h.move(a, face(a, true, 1).id, 0); expect(sides(a)).toEqual([[1, 3], [1, 2]]); expect(a.lobby!.barred.size).toBe(0)
  h.bots(a, false); expect(sides(a)).toEqual([[1, 0], [1, 0]]); expect(h.people.size).toBe(2)
  // As a party they queue up together, and nobody brings bots there.
  h.bots(a, true); h.room(a, false); expect(a.lobby!.people.size).toBe(2); h.bots(a, true); h.bot(a, 1); expect(a.lobby!.people.size).toBe(2)
  open(h, a); h.bots(a, true); h.quick(a, 0); expect(a.lobby ? a.lobby.bots.length : 0).toBe(0); expect([...h.arenas].every(x => !x.bots.length)).toBe(true)
})

test('a bot makes room for whoever wants its place, also in the middle of a match', async () => {
  const { h, who: [a, b, c, d], run } = await hall('A', 'B', 'C', 'D'); open(h, a); h.bots(a, true); const { code } = a.lobby!
  expect(sides(a)).toEqual([[1, 3], [0, 4]]); expect(h.reaches(b, a)).toBe(true); h.join(b, code); expect(sides(a)).toEqual([[1, 3], [1, 3]])
  // Somebody who changes sides changes places with one, and who only watched takes its place.
  h.side(b, 0); expect(sides(a)).toEqual([[2, 2], [0, 4]]); h.side(b, 2); expect(sides(a)).toEqual([[1, 2], [0, 4]]); h.side(b, 1); expect(sides(a)).toEqual([[1, 2], [1, 3]])
  h.bots(a, true); h.start(a); run(1); const match = a.arena!; expect(match.people.size).toBe(8); expect(a.last('match')!.who.filter(w => w.bot).length).toBe(6)
  h.join(c, code); run(1); expect(c.arena).toBe(match); expect(c.seat).toBeGreaterThanOrEqual(0); expect([match.people.size, match.bots.length, match.count(0), match.count(1)]).toEqual([8, 5, 4, 4]); expect(a.last('who')!.who.filter(w => w.bot).length).toBe(5)
  // Who has gone leaves the place open, and the match goes on.
  h.leave(c); h.leave(b); run(1); expect(match.people.size).toBe(6); h.join(d, code); expect(match.people.size).toBe(7); expect(d.arena).toBe(match)
})

test('bots are nobody: with the last person their match and their lobby are gone, and nobody waits for them', async () => {
  const { h, who: [a, b], run } = await hall('A', 'B'); open(h, a); h.bots(a, true); h.join(b, a.lobby!.code); const l = a.lobby!
  h.start(a); run(1); expect(h.modes.reduce((n, x) => n + x)).toBe(2); h.leave(a); expect(l.host).toBe(b); run(1); expect(h.arenas.size).toBe(1); h.leave(b); run(1); expect([h.arenas.size, h.lobbies.size]).toEqual([0, 0])
  // After a match only people say that they have seen enough.
  open(h, a); h.set(a, { best: 3 }); h.bots(a, true); h.join(b, a.lobby!.code); h.start(a); run(1); const first = a.arena!; end(a, 250, 100); run(1)
  first.done(a); expect(a.last('ready')).toMatchObject({ ready: 1, of: 2 }); first.done(b); run(1); expect(a.arena).not.toBe(first); expect(a.arena!.bots.length).toBe(6)
  // A host who only watches may have eight of them.
  h.stop(a); h.leave(b); h.side(a, 2); h.bots(a, true); h.start(a); run(2); expect(a.seat).toBe(-1); expect(a.arena!.bots.length).toBe(8)
  h.dropped(a); h.now += 400e3; run(3); expect([h.arenas.size, h.lobbies.size]).toEqual([0, 0])
})

test('against bots the maps are chosen without waiting for them, and everybody is ready but the people', async () => {
  const { h, who: [a, b], run } = await hall('A', 'B'); open(h, a); h.join(b, a.lobby!.code); h.move(a, b.id, 0); h.set(a, { best: 3, veto: true, check: true }); h.bot(a, 1)
  h.start(a); expect(a.lobby!.check).toBeGreaterThan(0); h.ready(b, true); run(1); expect(a.lobby!.veto).not.toBeNull()
  let secs = 0; while (a.lobby!.veto && secs < 120) { const v = a.lobby!.veto; if (v.turns[v.at]?.team === 0) for (let n = 0; n < 12 && a.lobby!.veto === v && v.turns[v.at]?.team === 0; n++) h.veto(a, n); run(1); secs++ }
  expect(secs).toBeLessThan(40); expect(a.arena).not.toBeNull()
})

test('a server started again still has its bots, in the lobby and in the match', async () => {
  const { store, h, who: [a, b], run } = await hall('A', 'B'); h.crew = here(); open(h, a); h.set(a, { bots: 3 }); h.bots(a, true); open(h, b); h.bot(b, 1); h.start(a); run(3)
  const next = new Hall(store, rules); next.now = h.now; next.crew = here(); expect(thaw(next, freeze(h, 'x')!, 'x')).toBe(1); expect(next.people.size).toBe(2); expect(next.lobbies.size).toBe(2)
  const [m] = next.arenas; expect([m.people.size, m.bots.length, m.setup.bots]).toEqual([8, 7, 3]); expect(next.lobbies.get(b.lobby!.code)!.bots.length).toBe(1)
  for (let i = 0; i < 60; i++) next.step(next.now + 1000 / 60); expect([...m.people.values()].filter(p => p.bot).every(p => p.there && !p.gone)).toBe(true)
})

// Both people only stand there, on the same side: whoever carries a bomb and does not move would stop the bots from planting it.
for (const [mode, name] of [[L.M_ZONE, 'Hardpoint'], [L.M_FUSE, 'Search and Destroy'], [L.M_TEAM, 'Team Deathmatch'], [L.M_CTRL, 'Control'], [L.M_DUNK, 'Overload']] as const) test(`bots play ${name} beside people, and do what it is about`, async () => {
  const { h, who: [a, b], run } = await hall('A', 'B'); h.crew = here(); open(h, a); h.join(b, a.lobby!.code); h.side(b, 0); h.set(a, { mode, map: 'foundry', bots: 2 }); h.bots(a, true); h.start(a)
  const m = a.arena!; for (const p of [a, b]) p.there = true
  let all = table(m); for (let s = 0; s < (mode === L.M_FUSE ? 300 : 120) && a.arena === m && !m.over; s++) { for (const p of [a, b]) p.moved = h.now; run(1); all = table(m) }
  const bots = all.filter(t => t.p.bot); expect(bots.length).toBe(6)
  // Two against four may well lose every round without having hit anybody.
  for (const t of mode === L.M_FUSE ? [1] : [0, 1]) expect(bots.filter(x => x.team === t).reduce((n, x) => n + x.kills, 0)).toBeGreaterThan(0)
  if (mode !== L.M_TEAM) expect(bots.reduce((n, x) => n + x.a + x.b, 0)).toBeGreaterThan(0)
}, 120e3)

test('on their own thread they get ready and go somewhere, and what they learnt of the map is kept', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'bots-'))
  try {
    const p = Bun.spawn([process.execPath, join(import.meta.dir, 'threads.ts'), dir], { stderr: 'inherit' }), { took, went, left } = JSON.parse(await new Response(p.stdout).text())
    expect(took).toBeLessThan(60e3); expect(went).toBeGreaterThan(5); expect(left).toBe(0); expect(readdirSync(dir).length).toBe(1)
  } finally { rmSync(dir, { recursive: true, force: true }) }
}, 120e3)
