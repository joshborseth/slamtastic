/** The cheat and the vandal: ways to rank up without winning, to spoil it for others, and to pass for somebody else. Each of these worked once. */
import { expect, setDefaultTimeout, test } from 'bun:test'
import { Behind } from '../server/behind.ts'
import { mixed } from '../server/guard.ts'
import { freeze, thaw } from '../server/keep.ts'
import { Hall } from '../server/hall.ts'
import type { Person } from '../server/person.ts'
import type { Store } from '../server/store.ts'
import * as L from '../shared/layout.ts'
import { tidyText } from '../shared/look.ts'
import { readSnapshot, type Queue } from '../shared/net.ts'
import { ENOUGH, settle } from '../shared/ranks.ts'
import { end, hall, inside, into, known, rules, type Known } from './stage.ts'

setDefaultTimeout(40000)
const EIGHT = 'ABCDEFGH'.split('')
/** Friends in one lobby, all on a controller. */
const party = (h: Hall, [host, ...rest]: Known[]) => { h.host(host); for (const p of rest) h.join(p, host.lobby!.code) }
/** Gives them an SR of 1800, with nothing free any more. */
const settled = (s: Store, h: Hall, all: readonly Person[], queue: Queue = 'squad') => { for (const p of all) s.db.query('INSERT INTO rating (account, queue, input, rating, best, played, won, season_played, season_won, sr, top, spared, paid) VALUES (?1, ?2, ?3, 1000, 1000, 9, 5, 9, 5, 1800, 1800, ?4, ?4)').run(p.account!.id, queue, 'pad', h.today()) }
const row = (s: Store, p: Person, queue: Queue = 'squad') => s.ladder.rating(p.account!.id, queue, 'pad')
const side = (p: Person) => p.arena!.sim.player(p.seat, 'team'), waits = (s: Store, h: Hall, p: Person) => s.ladder.waits(p.account!.id, h.now)
/** Goes on in time without playing all of it. */
const skip = (h: Hall, seconds: number) => { h.now += seconds * 1000; h.step(h.now); for (let i = 0; i < 61; i++) h.step(h.now + 1000 / 60) }
/** Two parties of four in a ranked match that has begun for good. */
async function fours() { const t = await hall(...EIGHT), { h, who, run, store } = t; party(h, who.slice(0, 4)); party(h, who.slice(4)); settled(store, h, who); into(h, run, who, 'squad'); for (const p of who) { p.moved += 1e6; p.there = true } skip(h, 60); return t }

test('a host takes nobody out of a ranked match, neither with a match of their own nor by sending them away', async () => {
  const { store, h, who: [a, b, c, d], run } = await fours(), { code } = a.lobby!
  h.leave(a); run(1); h.start(a, true); expect(a.says()).toContain('still in a match')
  for (const p of [b, c, d]) expect(p.arena?.kind).toBe('ranked')
  h.kick(a, b.id); expect(b.lobby).toBeNull(); expect(b.arena?.kind).toBe('ranked'); expect(waits(store, h, b)).toBe(0); expect(b.says()).toContain('host removed you')
  h.join(b, code); expect(b.lobby).toBeNull()
  // After the match they are at home, and the others back in the lobby.
  end(c, 1, 0); skip(h, 27); expect(b.arena).toBeNull(); expect(b.last('home')).toBeTruthy(); expect(c.last('lobby')!.lobby.people.length).toBe(3)
})

test('a party is not spared because one of its own went missing, somebody who came alone is', async () => {
  const { store, h, who } = await fours(), [a, b, c, d] = who, mine = side(a)
  h.dropped(d); skip(h, 34); end(a, mine ? 6 : 1, mine ? 1 : 6)
  for (const p of [a, b, c, d]) expect(row(store, p).sr).toBeLessThan(1800)
  const x = await hall(...EIGHT); settled(x.store, x.h, x.who); into(x.h, x.run, x.who, 'squad'); for (const p of x.who) { p.moved += 1e6; p.there = true } skip(x.h, 60)
  const team = side(x.who[0]), [gone, ...left] = x.who.filter(p => side(p) === team); x.h.dropped(gone); skip(x.h, 34); end(left[0], team ? 6 : 1, team ? 1 : 6)
  expect(left.map(p => row(x.store, p).sr)).toEqual([1800, 1800, 1800]); expect(row(x.store, gone).sr).toBeLessThan(1800)
})

test('whoever comes along with somebody who walks out of the draft waits too, a step behind, and the other side does not', async () => {
  const { store, h, who, run } = await hall(...EIGHT); party(h, who.slice(0, 4)); party(h, who.slice(4)); const seen: number[][] = []
  for (let i = 0; i < 3; i++) { for (const p of [who[0], who[4]]) if (!p.wait) h.rank(p, 'squad'); run(1.1); expect(who[0].draft).not.toBeNull(); h.leave(who[3]); seen.push([waits(store, h, who[3]), waits(store, h, who[0]), waits(store, h, who[4])]); store.db.run('UPDATE penalty SET until = 0') }
  expect(seen).toEqual([[120, 0, 0], [600, 120, 0], [1800, 600, 0]]); expect(who[0].says()).toContain('D from your party')
})

test('two accounts cannot hand each other wins: after a few duels in a day it changes nothing, and others come first', async () => {
  const { store, h, who: [a, b, c], run } = await hall('A', 'B', 'C'), again = (l: Known[]) => { into(h, run, l); a.moved = b.moved = h.now + 1e6; skip(h, 60); h.leave(b); skip(h, 25); store.db.run('DELETE FROM penalty') }
  settled(store, h, [a, b, c], 'duel'); const sr: number[] = []
  for (let i = 0; i < ENOUGH.duel + 3; i++) { again([a, b]); sr.push(row(store, a, 'duel').sr!) }
  const last = sr[ENOUGH.duel - 1]; expect(last).toBeGreaterThan(1800); expect(sr.slice(ENOUGH.duel)).toEqual([last, last, last]); expect(a.last('result')!.result).toMatchObject({ change: 0, note: 'again', played: 9 + ENOUGH.duel }); expect(a.says()).toContain('does not change your SR')
  // Leaving still costs. With somebody else there they are not put together at once.
  expect(row(store, b, 'duel').sr).toBeLessThan(1600); h.rank(a, 'duel'); h.rank(b, 'duel'); run(3); expect(a.draft).toBeNull()
  store.db.run("UPDATE rating SET rating = 1000"); h.rank(c, 'duel'); run(2); expect(c.draft).not.toBeNull()
  // A day later all of it counts again.
  expect(store.history.met([[a.account!.id], [b.account!.id]], h.now - 86400e3)).toBe(ENOUGH.duel + 3); expect(store.history.met([[a.account!.id], [b.account!.id]], h.now)).toBe(0)
})

test('the same two sides of four are known by three of each, and people who only change places are not', async () => {
  const { store, who } = await hall(...EIGHT, 'I'), id = who.map(p => p.account!.id), play = (x: number[], y: number[], at: number) => { const lines = [...x, ...y].map((_, i) => ({ seat: i, team: i < 4 ? 0 : 1, name: '', left: false, sr: null, change: 0, guns: [], ...Object.fromEntries(['kills', 'deaths', 'assists', 'damage', 'heads', 'score', 'shots', 'hits', 'a', 'b', 'firsts', 'falls', 'trades', 'clutches', 'streak', 'multi'].map(k => [k, 0])) })) as never; store.history.write({ at, seconds: 1, map: 'drydock', mode: 0, kind: 'ranked', queue: 'squad', input: 'pad', season: 1, score: [1, 0], winner: 0, film: null, lines, legs: [], teams: ['', ''] }, [...x, ...y].map(account => ({ account, seconds: 1 }))) }
  const a = id.slice(0, 4), b = id.slice(4, 8); for (let i = 0; i < 5; i++) play(i & 1 ? b : a, i & 1 ? a : b, 100 + i)
  expect(store.history.met([a, b], 0)).toBe(5); expect(store.history.met([b, a], 0)).toBe(5); expect(store.history.met([a, [...b.slice(1), id[8]]], 0)).toBe(5); expect(store.history.met([a, b], 102)).toBe(2)
  expect(store.history.met([[a[0], a[1], b[0], b[1]], [a[2], a[3], b[2], b[3]]], 0)).toBe(0); expect(ENOUGH.squad).toBeGreaterThan(ENOUGH.duel)
})

test('a win against somebody who had no chance is worth next to nothing', () => {
  const s = { sr: 6000, streak: 0, shield: 0, reached: 4, spared: 'x', paid: 'x' }, win = (hope: number) => settle(s, { rating: 1200, hope, won: 1, left: false, short: false, day: 'x', played: 50, last: null }).change
  expect(win(0.99)).toBe(1); expect(win(0.95)).toBe(5); expect(win(0.5)).toBeGreaterThan(5)
})

test('new accounts in a party do not hide how good its best one is', async () => {
  const { store, h, who } = await hall(...EIGHT), four = who.slice(0, 4), rate = (p: Person, rating: number) => store.db.query('UPDATE rating SET rating = ? WHERE account = ?').run(rating, p.account!.id); settled(store, h, who); rate(who[0], 2000); party(h, four); h.rank(who[0], 'squad'); expect(who[0].wait!.rating).toBe(1625)
  // Against four who are as good as their average a win is worth much less than against equals.
  const all = who.map((p, i) => ({ key: p, account: p.account!.id, team: i < 4 ? 0 : 1, left: false })); for (const p of who.slice(4)) rate(p, 1250); expect(new Map(store.ladder.settle(all, 0, 'squad', 'pad', h.today())).get(who[1])!.parts[0].change).toBeLessThan(15)
})

test('a controller among mice does not make somebody a beginner again: the search goes by the better of their two ratings', async () => {
  const { store, h, who: [a, b] } = await hall('A', 'B'), rate = (p: Person, input: string, rating: number) => store.db.query("INSERT INTO rating (account, queue, input, rating, best, played, won) VALUES (?1, 'squad', ?2, ?3, ?3, 50, 30)").run(p.account!.id, input, rating), sought = () => { h.rank(a, 'squad'); const { rating } = a.wait!; h.leave(a); return rating }
  rate(a, 'pad', 2000); rate(b, 'mouse', 1200); party(h, [a, b]); b.pad = false; h.dressed(b); expect(sought()).toBe(1800)
  // With a mouse in their own hands they are as good as they are with a mouse.
  a.pad = false; h.dressed(a); expect(sought()).toBe(1150); h.rank(a, 'squad'); a.pad = true; h.dressed(a); expect(a.wait!.rating).toBe(1150); b.pad = true; h.dressed(b); expect(a.wait).toMatchObject({ input: 'pad', rating: 1750 })
})

test('nobody gets among mice with a mouse and then plays with a controller, nor the other way round: what they held when they were found is what they play with', async () => {
  const { store, h, who: [a, b, c], run } = await hall('A', 'B', 'C'), only = (p: Known) => p.last('match')!.only
  // Changed in the draft.
  for (const p of [a, b]) { p.pad = false; h.rank(p, 'duel') } run(1.1); a.pad = true; h.dressed(a); expect(a.draft!.input).toBe('mouse'); expect(b.last('draft')!.draft.people.map(p => p.pad)).toEqual([false, false]); for (const p of [a, b]) h.ban(p, 0); run(5)
  expect(a.last('match')).toMatchObject({ input: 'mouse', only: 'mouse' })
  // Changed in the match, on a new line, and after a new start of the server.
  h.dressed(a); h.dropped(a); a.heard.length = 0; a.line = a.wire; h.arrived(a); expect(only(a)).toBe('mouse')
  const next = new Hall(store, rules); next.now = h.now; next.date = h.date; thaw(next, freeze(h, 'x')!, 'x'); const again = next.back(a.key, a.account)! as Known, heard: string[] = []; again.line = { send: x => { if (typeof x === 'string') heard.push(x) }, full: () => false, close() {} }; next.arrived(again); expect(heard.map(x => JSON.parse(x)).findLast(m => m.t === 'match').only).toBe('mouse')
  // Among controllers there is no mouse at all, whatever is in their hands when it begins.
  run(62); h.leave(a); run(121); h.free(b); b.pad = c.pad = true; into(h, run, [b, c]); expect(only(b)).toBe('pad'); b.pad = false; h.dressed(b); h.dropped(b); b.heard.length = 0; b.line = b.wire; h.arrived(b); expect(only(b)).toBe('pad')
})

test('when a draft falls apart, whoever has changed hands meanwhile does not go back to the queue they came from', async () => {
  const { h, who: [a, b], run } = await hall('A', 'B'); for (const p of [a, b]) h.rank(p, 'duel'); run(1.1); expect(a.draft).toBeTruthy(); a.pad = false; h.dressed(a); expect(a.draft!.input).toBe('pad')
  h.leave(b); expect(a.wait).toMatchObject({ input: 'mouse', since: h.now }); expect(a.last('queue')!.input).toBe('mouse'); expect(a.says()).toContain('Mouse queue: you play with a mouse. The search starts again.')
})

test('ranked: whoever goes on shooting their own side is warned, then out, and their side pays nothing for it', async () => {
  const { store, h, who, run } = await hall(...EIGHT); settled(store, h, who); into(h, run, who, 'squad'); for (const p of who) { p.moved += 1e6; p.there = true } skip(h, 60)
  const team = side(who[0]), [bad, mate, ...rest] = who.filter(p => side(p) === team), a = bad.arena!, foe = who.find(p => side(p) !== team)!, tick = a.sim.tick.bind(a.sim)
  const hit = (by: Person, of: Person, much: number) => { a.sim.tick = () => { tick(); a.sim.events.push({ kind: L.E_HIT, a: by.seat, b: of.seat, v: much, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0 }) }; h.step(h.now + 17); a.sim.tick = tick }
  for (let i = 0; i < 9; i++) hit(bad, foe, 100); expect(bad.says()).toBe(''); hit(bad, mate, 150); hit(bad, mate, 90); expect(bad.says()).toBe(''); hit(bad, mate, 60); expect(bad.says()).toContain('Stop shooting your teammates'); expect(bad.arena).toBe(a)
  // Somebody who hits the others far more often than their own side only had bad luck.
  inside(bad).ps.u[bad.seat * L.PlayerWords + L.Player.damage] = 3000; for (let i = 0; i < 4; i++) hit(bad, mate, 100); expect(bad.arena).toBe(a)
  inside(bad).ps.u[bad.seat * L.PlayerWords + L.Player.damage] = 200; hit(bad, mate, 40); expect(bad.arena).toBeNull(); expect(bad.last('home')!.why).toContain('friendly fire'); expect(waits(store, h, bad)).toBe(120)
  end(mate, team ? 6 : 1, team ? 1 : 6); expect([mate, ...rest].map(p => row(store, p).sr)).toEqual([1800, 1800, 1800]); expect(row(store, bad).sr).toBe(1750)
})

test('the two minutes out of a ranked match are two minutes in all', async () => {
  const { store, h, who: [a] } = await fours()
  h.leave(a); skip(h, 99); h.comeBack(a); expect(a.out).toBe(0); expect(a.playing).toBe(true); h.leave(a); expect(a.last('back')!.left).toBeWithin(19, 21)
  // Also over a new start of the server.
  h.comeBack(a); const next = new Hall(store, rules); next.now = h.now; next.date = () => next.now; thaw(next, freeze(h, 'x')!, 'x'); expect([...[...next.arenas][0].all.values()].find(t => t.name === 'A')).toMatchObject({ spent: expect.closeTo(100e3, -3), party: expect.stringMatching(/\w{5}/) })
  h.leave(a); skip(h, 21); expect(a.arena).toBeNull(); expect(waits(store, h, a)).toBeGreaterThan(0)
})

test('whoever was sent out of a lobby does not come back as a new guest', async () => {
  const { h, who: [a, b] } = await hall('A', 'B'); h.host(a); const { code } = a.lobby!, pest = known(h, 'Pest'); h.join(pest, code); h.join(b, code); h.kick(a, pest.id)
  const same = known(h, 'Pest'); h.join(same, code); expect(same.lobby).toBeNull(); expect(a.lobby!.code).not.toBe(code); expect(b.last('lobby')!.lobby.code).toBe(a.lobby!.code); expect(h.lobbies.size).toBe(1)
})

test('names can be read, and nobody has one that only looks like another', () => {
  for (const x of ['\u3164', '\u2800\u2800', '\u200b\u202e', '\u0301\u0301\u0301', '\u115f\u1160']) expect(tidyText(x, 16)).toBe('')
  expect(tidyText(`Z${'\u0353'.repeat(12)}algo`, 16)).toBe('Z\u0353\u0353algo'); expect(tidyText('Jos\u202eh', 16)).toBe('Jos h'); expect(tidyText('Zoë  क्षि', 16)).toBe('Zoë क्षि')
  expect(mixed('J\u043esh')).toBe(true); expect(mixed('Иван')).toBe(false); expect(mixed('Zoë 2')).toBe(false)
})

test('who watches can be kept so many seconds behind, or out altogether, and a new page does not catch up', async () => {
  const { h, who: [a, b, c, d], run } = await hall('A', 'B', 'C', 'D'); h.host(a); for (const p of [b, c, d]) h.join(p, a.lobby!.code); h.side(b, 1); h.side(c, 2); h.side(d, 2); h.set(a, { watch: 15, mode: 0 }); expect(b.last('lobby')!.lobby.setup.watch).toBe(15)
  const pictures: number[] = [], line = (p: Known) => ({ ...p.wire, send: (x: string | Uint8Array) => { if (typeof x === 'string') p.wire.send(x); else if (p === c) pictures.push(readSnapshot(x.slice().buffer as ArrayBuffer).tick) } }); c.line = line(c)
  h.start(a); const { sim } = a.arena!; for (const p of [a, b]) p.there = true; run(14.9); expect(a.last('match')).toBeTruthy(); expect(c.last('match')).toBeUndefined(); expect(pictures.length).toBe(0); expect(c.says()).toContain('15 seconds behind'); run(5.1)
  expect(c.last('match')!.seat).toBe(-1); expect(pictures.length).toBeWithin(298, 303); expect(sim.get('tick') - pictures.at(-1)!).toBeWithin(898, 902)
  // Their page is loaded again: it hears what it knew, and goes on where it was. What they missed meanwhile is gone.
  h.dropped(c); run(1); c.heard.length = 0; pictures.length = 0; c.line = line(c); h.arrived(c); expect(c.last('match')).toBeTruthy(); expect(pictures.length).toBe(0); run(1); expect(pictures.length).toBeWithin(59, 62); expect(sim.get('tick') - pictures.at(-1)!).toBeWithin(898, 902)
  // The end comes as late as everything else, the lobby after it, and then they are with the others again.
  end(a, 9, 3); expect(a.last('result')).toBeTruthy(); run(14.8); expect(c.last('result')).toBeUndefined(); run(0.4); expect(c.last('result')).toMatchObject({ winner: 0, result: null }); run(12); expect(a.last('lobby')).toBeTruthy(); expect(c.last('lobby')).toBeUndefined(); run(15); expect(c.last('lobby')).toBeTruthy(); expect(c.behind).toBeNull()
  // Whoever takes a side plays at once, and a match broken off keeps nobody waiting.
  h.start(a); run(3); c.heard.length = 0; h.stop(a); expect(c.last('lobby')).toBeTruthy(); h.start(a); run(1); h.stop(a); h.side(c, 0); h.start(a); expect(c.last('match')!.seat).toBeGreaterThan(-1); h.stop(a)
  // Nobody: who was there before stays in the lobby.
  d.heard.length = 0; h.set(a, { watch: -1 }); h.side(b, 2); expect(a.lobby!.count(2)).toBe(1); h.start(a); run(20); expect(d.arena).toBeNull(); expect(d.last('match')).toBeUndefined(); h.set(a, { watch: 7 }); expect(a.lobby!.setup.watch).toBe(-1)
})

test('a slow line holds nobody up, and what waits for it has an end', () => {
  let now = 0, full = true; const sent: unknown[] = [], b = new Behind(() => now, 1000), line = { send: (x: unknown) => { sent.push(x) }, full: () => full, close() {} }
  for (let i = 0; i < 1200; i++) { now += 1000 / 60; b.add(null, new Uint8Array(1)); if (i === 60) b.add('result', 'end'); b.flush(line) }
  expect(sent).toEqual(['end']); expect((b as unknown as { held: unknown[] }).held.length).toBeWithin(600, 670); full = false; b.on = false; now += 1000; expect(b.flush(line)).toBe(false)
})
