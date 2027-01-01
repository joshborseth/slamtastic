/** Matches, queues, lobbies and seats without a network: what happens when people drop, walk out, come back as somebody else, or a match breaks. */
import { expect, setDefaultTimeout, test } from 'bun:test'
import type { Camera, Shoot } from '../server/arena.ts'
import { blank, Book } from '../server/book.ts'
import { Hall } from '../server/hall.ts'
import { find, freeze, leave, thaw } from '../server/keep.ts'
import { invite, Mates, mates, part } from '../server/mates.ts'
import { Person } from '../server/person.ts'
import { turnsOf } from '../server/veto.ts'
import { armed } from '../shared/classes.ts'
import * as L from '../shared/layout.ts'
import { tidyCamos, tidyLook } from '../shared/look.ts'
import { isLeague, LEAGUE, mapOf, MODES, ORDER, PLAY_MAPS, PLAY_MODES, played, QUEUES } from '../shared/modes.ts'
import { IDLE, readSnapshot, type Snapshot, WATCHERS, type ToClient } from '../shared/net.ts'
import { handOf, whyQueue } from '../shared/queues.ts'
import { ENOUGH, PLACEMENTS } from '../shared/ranks.ts'
import type { Sim } from '../shared/sim.ts'
import { end, hall, inside, into, known, quiet, rated, rules, type Known } from './stage.ts'

setDefaultTimeout(40000)
test('a match that breaks goes alone: the others play on, and nobody pays for it', async () => {
  const { store, h, who: [a, b, c], run } = await hall('A', 'B', 'C')
  into(h, run, [a, b]); h.quick(c, 0)
  const broken = a.arena!, fine = c.arena!; expect(broken.kind).toBe('ranked')
  broken.sim.tick = () => { throw new Error('unreachable') }
  const from = fine.sim.get('tick'); quiet(() => run(1))
  expect(fine.sim.get('tick') - from).toBe(60)
  expect(h.arenas.has(broken)).toBe(false); expect(a.arena).toBeNull(); expect(b.last('home')!.why).toBeTruthy()
  expect(rated(store, a).played + rated(store, b).played).toBe(0); expect(store.ladder.waits(a.account!.id, h.now)).toBe(0)
})

test('ranked: three maps are drawn, each side bans one, and the one that is left is played', async () => {
  const { h, who: [a, b], run } = await hall('A', 'B')
  h.rank(a, 'duel'); expect(a.last('queue')).toMatchObject({ waiting: 1, size: 2 }); h.rank(b, 'duel'); run(1.1)
  const d = a.last('draft')!.draft; expect(d.maps.length).toBe(Math.min(3, PLAY_MAPS.length)); expect(new Set(d.maps).size).toBe(d.maps.length); expect(QUEUES.duel.modes).toContain(d.mode); expect(d.people.map(p => p.name).sort()).toEqual(['A', 'B'])
  // Votes are for the own side to see, and can be changed until everybody has one.
  h.ban(a, 0); expect(a.last('draft')!.draft).toMatchObject({ mine: 0, votes: [1, 0, 0] }); expect(b.last('draft')!.draft.votes).toEqual([0, 0, 0]); h.ban(a, 7); h.ban(a, 1); h.ban(b, 2); run(1.2)
  const s = a.last('draft')!.draft; expect([...s.bans].sort()).toEqual([1, 2]); for (const p of [a, b]) { const { draft: x } = p.last('draft')!; expect(x.bans).toEqual(s.bans); expect(x.bans[x.team]).toBe(x.mine) } expect(mapOf(s.map).of ?? s.map).toBe(d.maps[0]); run(4)
  expect(a.last('match')).toMatchObject({ kind: 'ranked', queue: 'duel', map: s.map, mode: d.mode })
})

test('a button pressed twice does what it does once: nobody is thrown out of where the first press brought them', async () => {
  const { h, store, who: [a, b, c], run } = await hall('A', 'B', 'C'), places = (p: Known) => p.heard.map(m => m.t).filter(t => ['home', 'lobby', 'queue', 'draft', 'match'].includes(t))
  // The second press on ranked comes when the draft already stands. It is no walking out of it.
  h.rank(b, 'duel'); h.rank(a, 'duel'); h.rank(a, 'duel'); run(1.1); expect(a.draft).toBeTruthy(); h.rank(a, 'duel')
  expect(a.draft).toBeTruthy(); expect(b.draft).toBe(a.draft); expect(store.ladder.waits(a.account!.id, h.now)).toBe(0); expect(places(a).at(-1)).toBe('draft')
  h.ban(a, 0); h.ban(b, 1); run(6); expect(a.playing).toBe(true)
  // The code of a private match that is already running.
  h.host(b); const l = b.lobby!; h.start(b, true); expect(b.playing).toBe(true); c.heard.length = 0; h.join(c, l.code); h.join(c, l.code); expect(c.playing).toBe(true); expect(places(c)).toEqual(['match'])
})

test('ranked: whoever walks out of a draft waits, longer every time, and the others keep their place in the queue', async () => {
  const { store, h, who: [a, b, c], run } = await hall('A', 'B', 'C')
  h.rank(a, 'duel'); run(20); h.rank(b, 'duel'); run(1.1); h.leave(b)
  expect(a.wait).not.toBeNull(); expect(a.last('queue')!.waited).toBeGreaterThan(20); expect(a.says()).toContain('B left')
  const again = () => { h.rank(b, 'duel'); return b.last('home')! }; expect(again().wait).toBeWithin(100, 121); expect(b.wait).toBeNull(); expect(b.says()).toContain('closed for you for 2 minutes')
  const id = b.account!.id, waits = [store.ladder.waits(id, h.now)]; for (let i = 0; i < 3; i++) { h.blame(b); waits.push(store.ladder.waits(id, h.now)) } expect(waits.map(w => Math.round(w / 60))).toEqual([2, 10, 30, 30])
  // A day later it begins at the first step again.
  h.now += 25 * 3600e3; a.moved = h.now; h.blame(b); expect(store.ladder.waits(id, h.now)).toBe(120); h.rank(c, 'duel'); run(1.1); expect(c.draft).toBe(a.draft); expect(a.draft).not.toBeNull()
})

test('ranked: a match that somebody leaves in its first minute counts for nobody else', async () => {
  const { store, h, who: [a, b], run } = await hall('A', 'B')
  into(h, run, [a, b]); expect(a.arena).not.toBeNull(); run(5); h.leave(b)
  expect(a.arena).toBeNull(); expect(a.wait).not.toBeNull(); expect(b.last('home')).toBeTruthy(); expect(rated(store, a).played + rated(store, b).played).toBe(0); expect(store.ladder.waits(b.account!.id, h.now)).toBe(120); run(0.1); expect(h.arenas.size).toBe(0)
})

test('ranked: whoever left hears what it cost once the match is over', async () => {
  const { store, h, who: [a, b], run } = await hall('A', 'B')
  const leaves = () => { into(h, run, [a, b]); run(62); h.leave(b); h.now += 40 * 60e3; run(1); return b.heard.filter(m => m.t === 'say' && m.mine).at(-1) }
  expect(leaves()).toMatchObject({ why: 'The ranked match you left is over. It counts as a loss.' })
  store.db.run('UPDATE rating SET sr = 3000, played = 9 WHERE account = ?', [b.account!.id]); expect(leaves()).toMatchObject({ why: 'The ranked match you left is over. It cost you 50 SR.' }); expect(rated(store, b).sr).toBe(2950)
  // Also on a new line, which looks its account up anew, but not somebody else who has logged in there since.
  const left = (as: Person) => { into(h, run, [a, b]); run(62); b.account = store.account(as.account!.id); b.heard.length = 0; a.arena!.leave(b); h.now += 40 * 60e3; run(1); return b.heard.some(m => m.t === 'say' && m.mine) }
  expect(left(b)).toBe(true); expect(left(a)).toBe(false)
})

test('ranked: who comes back as somebody else, or as nobody, still pays for leaving', async () => {
  const { store, h, who: [a, b], run } = await hall('A', 'B')
  into(h, run, [a, b]); run(62)
  const id = a.account!.id
  h.dropped(a); expect(h.back(a.key, null)).toBeUndefined(); expect(h.back(a.key, b.account)).toBeUndefined()
  // The same account gets its seat back, also from a page that was loaded again and has no key.
  expect(h.back(a.key, a.account)).toBe(a); expect(h.back(undefined, a.account)).toBe(a)
  h.free(a); a.account = null; run(1)
  expect(store.ladder.rating(id, 'duel', 'pad')).toMatchObject({ played: 1, won: 0 }); expect(rated(store, b)).toMatchObject({ played: 1, won: 1 })
  expect(store.history.profile(id, true, h.today())!.played[0]).toMatchObject({ kind: 'ranked', queue: 'duel', won: 0 })
})

test('ranked: a seat somebody walked out of is kept for two minutes, and they can come back into it', async () => {
  const names = 'ABCDEFGH'.split(''), { store, h, who, run } = await hall(...names), [a] = who
  into(h, run, who, 'squad'); expect(who.every(p => p.arena === a.arena && p.arena)).toBe(true); for (const p of who) p.moved += 1e6; run(62)
  const m = a.last('match')!, { seat } = a, mate = who.find(p => p !== a && p.arena!.sim.player(p.seat, 'team') === a.arena!.sim.player(seat, 'team'))!
  h.leave(a); expect(a.last('back')!.left).toBeWithin(119, 121); expect(mate.last('who')!.who.find(w => w.seat === seat)!.away).toBe(true); expect(a.arena).not.toBeNull()
  // They see nothing of the match meanwhile, and can go on editing or look at their lobby, but not play anything else without giving it up.
  const said = a.heard.length; run(30); expect(a.heard.length).toBe(said); h.leave(a); expect(a.last('back')!.left).toBeWithin(85, 95)
  const back = a.heard.length; h.comeBack(a); h.comeBack(a); expect(a.last('match')).toMatchObject({ run: m.run, seat }); expect(a.heard.slice(back).map(m => m.t)).not.toContain('home'); expect(mate.last('who')!.who.every(w => !w.away)).toBe(true); expect(store.ladder.waits(a.account!.id, h.now)).toBe(0)
  a.moved = h.now + 1e6; h.leave(a); run(91); expect(a.arena).toBeNull(); expect(a.last('back')!.left).toBe(0); expect(store.ladder.waits(a.account!.id, h.now)).toBeWithin(110, 121)
  // They have lost, whatever becomes of it, and a side that was a player short pays nothing for losing.
  const team = mate.arena!.sim.player(mate.seat, 'team'); end(mate, team ? 9 : 3, team ? 3 : 9); const r = (p: Known) => store.ladder.rating(p.account!.id, 'squad', 'pad')
  expect(r(a)).toMatchObject({ played: 1, won: 0 }); expect(r(mate).rating).toBe(1000); expect(r(who.find(p => p.arena && p.arena.sim.player(p.seat, 'team') !== team)!).rating).toBeGreaterThan(1000)
})

test('ranked: a short drop keeps the place in the queue, a long one gives it up', async () => {
  const { h, who: [a, b, c], run } = await hall('A', 'B', 'C')
  h.rank(a, 'duel'); h.dropped(a); h.rank(b, 'duel'); run(2); expect(b.draft).toBeNull()
  h.arrived(a); run(1.1); expect(a.draft).toBe(b.draft); expect(a.draft).not.toBeNull()
  h.rank(c, 'duel'); h.dropped(c); run(22); expect(h.people.has(c.key)).toBe(false); expect(c.wait).toBeNull()
})

test('ranked: whoever loses the line in the draft comes back into it, also from a fresh page, and it waits for them a little', async () => {
  const { h, who: [a, b], run } = await hall('A', 'B')
  h.rank(a, 'duel'); h.rank(b, 'duel'); run(1.1); h.ban(a, 0); h.ban(b, 1); run(3); h.dropped(a); expect(b.last('draft')!.draft.people.find(p => p.name === 'A')!.away).toBe(true); run(6); expect(b.arena).toBeNull()
  expect(h.back(undefined, a.account)).toBe(a); a.line = a.wire; h.arrived(a); run(0.1); expect(a.arena).toBe(b.arena); expect(a.arena).not.toBeNull()
})

test('ranked: one account, one place, but a page that is gone does not hold it', async () => {
  const { h, who: [a, b] } = await hall('A', 'B')
  b.account = a.account; h.rank(a, 'duel'); h.rank(b, 'duel'); expect(b.wait).toBeNull(); expect(b.last('home')!.why).toContain('already')
  h.dropped(a); h.rank(b, 'duel'); expect(b.wait).not.toBeNull(); expect(a.wait).toBeNull()
})

test('ranked: all results of a match are kept, or none', async () => {
  const { store, h, who: [a, b], run } = await hall('A', 'B')
  into(h, run, [a, b]); run(62); store.history.write = () => { throw new Error('disk full') }
  quiet(() => h.free(b)); expect(rated(store, a).played + rated(store, b).played).toBe(0); expect(a.last('result')).toMatchObject({ game: 0, result: null })
})

test('a disk that takes nothing any more keeps nobody in a match, and everybody hears how it ended', async () => {
  const { store, h, who: [a, b, c, d], run } = await hall('A', 'B', 'C', 'D'); into(h, run, [a, b]); run(61); store.db.run('PRAGMA query_only = 1')
  quiet(() => h.leave(b)); expect(b.arena).toBeNull(); expect(b.last('home')).toBeTruthy(); expect(a.last('result')).toMatchObject({ winner: a.arena!.sim.player(a.seat, 'team'), game: 0, result: null })
  into(h, run, [c, d]); run(3); quiet(() => h.leave(d)); expect(c.arena).toBeNull(); expect(c.wait).not.toBeNull()
})
test('a party plays ranked together on one side, against another party where there is one, and comes back to its lobby', async () => {
  const { store, h, who, run } = await hall('A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'), [a, b, c, d, e, f] = who
  const party = (host: Known, ...rest: Known[]) => { h.host(host); for (const p of rest) h.join(p, host.lobby!.code) }
  party(a, b, c); party(d, e, f); h.rank(b, 'squad'); expect(b.wait).toBeNull(); into(h, run, who, 'squad')
  const side = (p: Known) => p.arena!.sim.player(p.seat, 'team'), sides = who.map(side); expect(new Set(sides.slice(0, 3)).size).toBe(1); expect(sides[3]).toBe(1 - sides[0]); expect(new Set(sides.slice(3, 6)).size).toBe(1)
  // Not a second match while friends are still in this one.
  run(62); h.leave(a); expect(a.last('lobby')!.lobby.people.length).toBe(3); h.rank(a, 'squad'); expect(a.wait).toBeNull(); expect(a.says()).toContain('still in a match'); expect(b.arena).not.toBeNull()
  // Whoever goes on to the next match straight from the results hears where their friends stand now.
  end(b, 3, 9); store.ladder['db'].run('UPDATE rating SET sr = 777, played = 9'); h.rank(d, 'squad'); expect(e.last('party')!.lobby!.people.map(p => p.sr)).toEqual([777, 777, 777]); h.leave(d)
  run(27); expect(b.arena).toBeNull(); expect(b.last('lobby')).toBeTruthy()
  // A guest does not go into ranked.
  const g = known(h, 'Guest'); h.host(d); h.join(g, d.lobby!.code); h.rank(d, 'squad'); expect(d.wait).toBeNull(); expect(d.says()).toContain('needs an account')
})

test('a party is among controllers only if all of it holds one, and with the mice if not. On their own everybody is where their hands are', async () => {
  const { store, h, who: [a, b, c] } = await hall('A', 'B', 'C'), take = (p: Known, pad: boolean) => { p.pad = pad; h.dressed(p) }, sr = (p: Known, input: string, n: number) => store.db.query("INSERT INTO rating (account, queue, input, rating, best, played, won, sr) VALUES (?, 'squad', ?, 1100, 1100, 9, 5, ?)").run(p.account!.id, input, n), srs = (p: Known) => p.last('lobby')!.lobby.people.map(x => x.sr)
  h.rank(a, 'duel'); expect(a.wait!.input).toBe('pad'); h.leave(a); take(a, false); h.rank(a, 'duel'); expect(a.wait!.input).toBe('mouse'); h.leave(a); take(a, true)
  h.host(a); for (const p of [b, c]) h.join(p, a.lobby!.code); h.rank(a, 'squad'); expect([a, b, c].map(p => p.wait!.input)).toEqual(['pad', 'pad', 'pad']); expect(c.last('queue')).toMatchObject({ queue: 'squad', input: 'pad', waiting: 3 }); h.leave(a)
  // Friends see where each of them stands in the queue they would all be in. A private match is no queue.
  for (const [i, p] of [a, b, c].entries()) { sr(p, 'pad', 1000 + i); sr(p, 'mouse', 2000 + i) } take(b, true); expect(srs(c)).toEqual([1000, 1001, 1002]); take(b, false); expect(srs(c)).toEqual([2000, 2001, 2002])
  h.room(a, true); expect(srs(c)).toEqual([1000, 2001, 1002]); h.room(a, false)
  h.rank(a, 'squad'); expect([a, b, c].map(p => p.wait!.input)).toEqual(['mouse', 'mouse', 'mouse']); h.leave(a)
  // Whoever is not here does not come along.
  h.dropped(b); expect(srs(c)).toEqual([1000, 2001, 1002]); h.rank(a, 'squad'); expect(a.wait).toMatchObject({ input: 'pad', party: [a, c] })
})

test('the line about the queue of a party names the only one who is the reason for it, and is the same for a page and the server', () => {
  const [a, b, c] = [{ name: 'Ash', pad: true }, { name: 'Birch', pad: true }, { name: 'Cedar', pad: true }]; expect(whyQueue([a], a)).toBe('Controller queue: you play with a controller'); expect(whyQueue([a, b, c], a)).toBe('Controller queue: all of you play with a controller')
  b.pad = false; expect(whyQueue([a, b, c], a)).toBe('Mouse queue: Birch plays with a mouse'); expect(whyQueue([a, b, c], b)).toBe('Mouse queue: you play with a mouse')
  c.pad = false; expect(whyQueue([a, b, c], b)).toBe('Mouse queue: 2 of you play with a mouse'); expect(whyQueue([b, c], b)).toBe('Mouse queue: all of you play with a mouse')
})

test('whoever changes what they hold while they search is searched for anew in the right queue, with all of their party, and all of them hear why', async () => {
  const { h, who: [a, b, c], run } = await hall('Ash', 'Birch', 'Cedar'), take = (p: Known, pad: boolean) => { for (const o of [a, b, c]) o.heard.length = 0; p.pad = pad; h.dressed(p) }
  h.rank(c, 'duel'); run(30); take(c, false); expect(c.wait!.input).toBe('mouse'); expect(c.last('queue')).toMatchObject({ input: 'mouse', waited: 0, waiting: 1 }); expect(c.says()).toBe('Mouse queue: you play with a mouse. The search starts again.'); expect(h.queues.duel).toEqual({ pad: 0, mouse: 1 })
  take(c, false); expect(c.heard).toEqual([]); h.leave(c)
  h.host(a); h.join(b, a.lobby!.code); h.rank(a, 'squad'); run(30); take(b, false); expect([a, b].map(p => p.wait!.input)).toEqual(['mouse', 'mouse']); expect(a.wait).toBe(b.wait); expect(h.waits.people.length).toBe(2)
  expect(a.says()).toBe('Mouse queue: Birch plays with a mouse. The search starts again.'); expect(b.says()).toBe('Mouse queue: you play with a mouse. The search starts again.'); expect(a.last('party')!.lobby!.people.map(p => p.pad)).toEqual([true, false])
  // Another mouse changes nothing about the queue, and nobody loses their place in it.
  run(10); take(a, false); expect(a.says()).toBe(''); expect(b.last('party')!.lobby!.people.map(p => p.pad)).toEqual([false, false]); run(5); expect((h.now - a.wait!.since) / 1000).toBeWithin(14, 16)
  take(a, true); take(b, true); expect(a.wait!.input).toBe('pad'); expect(a.says()).toBe('Controller queue: all of you play with a controller. The search starts again.')
  // A page that comes back may have something else in its hands.
  h.dropped(b); b.pad = false; for (const p of [a, b]) p.heard.length = 0; b.line = b.wire; h.arrived(b); expect(b.wait!.input).toBe('mouse'); expect(b.last('queue')!.input).toBe('mouse'); expect(a.says()).toContain('Birch plays with a mouse')
  // The only mouse leaves: the search is over for all of them, and the next one is among controllers.
  h.leave(b, true); expect(a.wait).toBeNull(); expect(a.last('lobby')!.lobby.people.length).toBe(1); h.join(c, a.lobby!.code); c.pad = true; h.dressed(c); h.rank(a, 'squad'); expect(a.wait).toMatchObject({ input: 'pad', party: [a, c] })
})

test('a match changes the SR of the queue it was found in, whatever somebody plays it with', async () => {
  const { store, h, who, run } = await hall(...'ABCDEFGH'.split('')), at = (p: Known, input: 'pad' | 'mouse') => store.ladder.rating(p.account!.id, 'squad', input).played, [a, b] = who
  for (const four of [who.slice(0, 4), who.slice(4)]) { h.host(four[0]); for (const p of four.slice(1)) h.join(p, four[0].lobby!.code) } for (const p of [who[1], who[5]]) { p.pad = false; h.dressed(p) }
  into(h, run, who, 'squad'); expect(a.arena!.ranked).toEqual({ queue: 'squad', input: 'mouse' }); expect(a.last('match')).toMatchObject({ input: 'mouse', only: null }); expect(b.last('match')).toMatchObject({ input: 'mouse', only: 'mouse' })
  // One of the mice goes for a controller, another has none left: it is still the same match.
  for (const p of who) p.moved += 1e6; b.pad = true; h.dressed(b); run(62); h.leave(who[5]); run(121); end(a, 250, 90); for (const p of who) expect([at(p, 'mouse'), at(p, 'pad')]).toEqual([1, 0]); expect(a.last('result')!.result).toMatchObject({ queue: 'squad', input: 'mouse', played: 1 })
})

test('the queue says honestly how long it takes: when those who are here are near enough, or at the pace people come, or nothing', async () => {
  const { store, h, who: [a, b, c, d], run } = await hall('A', 'B', 'C', 'D')
  store.ladder['db'].query("INSERT INTO rating (account, queue, input, rating, best, played, won) VALUES (?, 'duel', 'pad', 1300, 1300, 20, 10)").run(b.account!.id)
  h.rank(a, 'duel'); expect(a.last('queue')!.guess).toBeNull(); h.rank(b, 'duel'); const { guess } = a.last('queue')!; expect(guess).toBeWithin(20, 31)
  let t = 0; while (!a.draft && t < 60) { run(1); t++ } expect(Math.abs(t - guess!)).toBeLessThan(9); h.free(a); h.free(b)
  // Three came in the last minutes: the next one takes about as long as each of them did.
  h.rank(c, 'duel'); run(60); h.free(c); h.rank(d, 'duel'); expect(d.last('queue')!.guess).toBeWithin(5, 60)
})

test('who comes in while the results are up holds nobody back, and every map starts with fresh memory', async () => {
  const { h, who: [a, b, c], run } = await hall('A', 'B', 'C')
  h.quick(a, 0); h.quick(b, 0); const m = a.arena!, core = m.sim.core; expect(b.arena).toBe(m); run(1)
  end(a, 5, 3); h.quick(c, 0); expect(c.arena).toBe(m)
  m.done(a); m.done(b); run(0.1); expect(c.last('match')!.map).toBe(m.place); expect(m.sim.core).not.toBe(core)
})

test('what the host leaves out of a private match is in nobody\'s hands there, and in ranked as before', async () => {
  const { h, who: [a, b], run } = await hall('A', 'B'), l = lobby(h, [a, b], {}), gun = (p: Known) => p.last('match')!.who.find(w => w.name === p.name)!.gun; a.load = armed(1); b.load = armed(0)
  h.set(b, { out: { guns: 2, lethals: 0, tacs: 0 } }); expect(l.setup.out.guns).toBe(0); h.set(a, { out: { guns: 2, lethals: 2, tacs: -5 } }); expect(l.setup.out).toEqual({ guns: 2, lethals: 2, tacs: 0 }); h.set(a, { out: 'x' as never }); expect(l.setup.out.guns).toBe(2)
  h.start(a); expect([gun(a), gun(b)]).toEqual([8, 0]); expect(a.last('match')!.who.map(w => w.load?.lethals ?? 0)).toEqual([0, 0]); h.stop(a); h.free(a); h.free(b); into(h, run, [a, b]); expect(gun(a)).toBe(1)
})

test('quick play: a side that walks out has lost, and whoever stayed hears it, unless it had hardly begun', async () => {
  const { store, h, who: [a, b, c], run } = await hall('A', 'B', 'C'); h.quick(a, 0); h.quick(b, 0); run(20); h.leave(b); run(9); expect(a.last('result')).toBeUndefined(); expect(a.arena!.warm).toBe(true)
  h.quick(c, 0); expect(a.arena!.warm).toBe(false); run(70); const mine = a.arena!.sim.player(a.seat, 'team'); h.leave(c); run(9); expect(a.last('result')).toMatchObject({ winner: mine }); expect(store.history.profile(a.account!.id, true, h.today())!.record).toMatchObject({ matches: 1, won: 1 })
  run(27); expect(a.arena!.warm).toBe(true); expect(a.last('match')!.warm).toBe(true)
})
test('warming up alone has no end: nobody is taken to another map because nobody else came for two hours', async () => {
  const { h, run } = await hall(), p = known(h, 'Alone')
  for (const mode of [0, 4]) { h.quick(p, mode); run(3); const { place, run: was } = p.arena!; inside(p).m.f[L.Match.clock] = 2; run(35); expect([p.arena!.warm, p.arena!.place, p.arena!.run, p.arena!.over]).toEqual([true, place, was, 0]); h.leave(p) }
})
test('whoever warms up alone is shown what is played: a hill to run for where the match will go by rounds', async () => {
  const { h, run } = await hall(), a = known(h, 'Alone'), b = known(h, 'Second'), mode = () => inside(a).m.u[L.Match.mode]
  for (const m of PLAY_MODES) {
    h.quick(a, m); run(1); const told = a.last('match')!; expect([told.warm, told.mode, mode()]).toEqual([true, m, played(m, told.warm)]); expect(mode()).toBe(m === L.M_FUSE || m === L.M_CTRL ? L.M_ZONE : m)
    h.quick(b, m); run(1); const now = a.last('match')!; expect([now.warm, now.mode, mode()]).toEqual([false, m, played(m, now.warm)]); expect(mode()).toBe(m); h.leave(a); h.leave(b); run(1)
  }
})
test('whoever loses the line comes back into the same match, also when it has ended meanwhile, and hears what still matters', async () => {
  const { h, who: [a, b], run } = await hall('A', 'B')
  into(h, run, [a, b]); const m = a.last('match')!, line = a.line!, got: Uint8Array[] = []
  const note = (kind: number) => inside(a).seats[a.seat].pending.push(new Uint8Array([kind, ...Array(16).fill(0)]))
  // For a while nothing goes out. Afterwards nobody wants to hear old shots, but who has fallen.
  a.line = { ...line, full: () => true }; run(0.1); note(L.E_SHOT); note(L.E_KILL); run(1)
  a.line = { ...line, send: x => { if (typeof x !== 'string') got.push(x) } }; run(0.1)
  const events = got.flatMap(d => readSnapshot(d.slice().buffer as ArrayBuffer).events.map(e => e.kind)); expect(events).toContain(L.E_KILL); expect(events).not.toContain(L.E_SHOT)
  a.there = b.there = true; h.dropped(a); run(60); a.line = line; h.arrived(a); expect(a.last('match')).toMatchObject({ run: m.run, seat: m.seat })
  // The other one leaves, which ends it, and the line is gone again just then.
  h.dropped(a); h.free(b); run(5); expect(a.last('result')).toBeUndefined(); a.line = line; h.arrived(a)
  expect(a.last('match')!.run).toBe(m.run); expect(a.last('result')!.winner).toBe(a.seat & 1); expect(a.last('result')!.next).toBeWithin(15, 26)
})

test('whoever has walked away is sent home, however often they are shot meanwhile', async () => {
  const { h, who: [a, b], run } = await hall('A', 'B'); h.quick(a, 0); h.quick(b, 0); b.moved += 1e6; run(1)
  const move = (keys: number, mx = 0) => { a.moved = 0; h.input(a, [{ seq: 1, keys, mx, my: 0, yaw: 0, pitch: 0, view: 0 }]); return a.moved > 0 }
  // What their page sends by itself while they stand there, and while they are down, is no sign of life.
  expect([0, IDLE, IDLE | L.WAIT].map(k => move(k))).toEqual([false, false, false]); expect(move(L.CROUCH)).toBe(true); expect(move(0, 1)).toBe(true)
  run(140); expect(a.arena).not.toBeNull(); run(12); expect(a.arena).toBeNull(); expect(a.last('home')!.why).toContain('You were away'); expect(b.arena).not.toBeNull()
  // Whose page never got as far as the match was not away, and hears what it was.
  const { h: h2, who: [c, d], run: run2 } = await hall('C', 'D'); h2.quick(c, 0); h2.quick(d, 0); d.moved += 1e6; c.there = false
  run2(152); expect(c.arena).toBeNull(); expect(c.last('home')!.why).toContain('too long to load')
})

test('who watches sits in no seat, sees everything of everybody, and costs those who play nothing', async () => {
  const { h, who: [a, b, c], run } = await hall('A', 'B', 'C'), got: Uint8Array[] = [], mine: Uint8Array[] = []
  h.host(a); h.join(b, a.lobby!.code); h.join(c, a.lobby!.code); h.side(b, 1); h.side(c, 2); expect(a.last('lobby')!.lobby.people.map(p => p.team)).toEqual([0, 1, 2])
  const line = c.line!, other = a.line!; c.line = { ...line, send: x => (typeof x === 'string' ? line.send(x) : got.push(x)) }; a.line = { ...other, send: x => (typeof x === 'string' ? other.send(x) : mine.push(x)) }
  h.start(a); run(1); const m = c.last('match')!, s = readSnapshot(got.at(-1)!.slice().buffer as ArrayBuffer); expect(m.seat).toBe(-1); expect(m.who.length).toBe(2); expect(m.watch).toEqual(['C']); expect(a.last('match')!.watch).toEqual(['C'])
  expect(got.length).toBe(60); expect(s.seen.length).toBe(2); expect(s.everyone!.map(x => !!x)).toEqual([true, true, false, false, false, false, false, false])
  // The record is the one the player has, word for word.
  const own = readSnapshot(mine.at(-1)!.slice().buffer as ArrayBuffer); expect(own.everyone).toBeUndefined(); expect([...s.everyone![a.seat]!]).toEqual([...own.own]); expect(mine.at(-1)!.length).toBeLessThan(got.at(-1)!.length)
  // They say nothing in the match, and it goes on without them.
  h.input(c, [{ seq: 1, keys: L.FIRE, mx: 1, my: 0, yaw: 0, pitch: 0, view: 0 }]); expect(a.arena!.mark(c, 0, 0, false)).toBeNull(); h.free(c); run(1); expect(a.arena!.people.size).toBe(2); expect(a.last('who')!.watch).toEqual([])
})

/** What somebody's line gets from now on, read. */
function pictures(p: Known) { const line = p.line!, got: Snapshot[] = []; p.line = { ...line, send: x => { if (typeof x === 'string') line.send(x); else got.push(readSnapshot((x as Uint8Array).slice().buffer as ArrayBuffer)) } }; return got }
const whose = (s: Snapshot) => s.everyone!.flatMap((x, i) => (x ? [i] : []))

test('a coach gets the records of their own side and of nobody else, live, and hears nothing of what the others carry', async () => {
  const { h, who: [a, b, c, d, e, f], run } = await hall('A', 'B', 'C', 'D', 'E', 'F'); h.host(a); for (const p of [b, c, d, e, f]) h.join(p, a.lobby!.code)
  h.side(b, 1); h.side(c, 0); h.side(d, 1); h.side(e, 4); h.side(f, 3); h.set(a, { watch: 60, mode: 1 }); expect(a.last('lobby')!.lobby.people.map(p => p.team)).toEqual([0, 1, 0, 1, 4, 3])
  // One coach for each side.
  h.side(d, 3); expect(a.lobby!.people.get(d)).toBe(1)
  const own = pictures(a), theirs = pictures(e), ours = pictures(f); h.start(a, true); run(1); a.arena!.tellWho()
  for (const [coach, got, side] of [[f, ours, [a, c]], [e, theirs, [b, d]]] as const) {
    const m = coach.last('match')!, s = got.at(-1)!, team = coach === f ? 0 : 1, seats = side.map(p => p.seat).sort(); expect(m).toMatchObject({ seat: -1, coach: true, front: team }); expect(got.length).toBe(60); expect(whose(s)).toEqual(seats)
    expect(m.who.filter(w => w.load).map(w => w.seat).sort()).toEqual(seats); expect(coach.last('who')!.who.filter(w => w.load).map(w => w.seat).sort()).toEqual(seats)
    // The rest is what a player of that side gets, not a word more.
    expect(s.seen).toEqual(own.at(-1)!.seen); expect([...s.match]).toEqual([...own.at(-1)!.match]); expect(coach.says()).not.toContain('behind')
  }
  expect([...ours.at(-1)!.everyone![a.seat]!]).toEqual([...own.at(-1)!.own])
  // A team ping is for their own coach too.
  for (const p of [e, f]) p.heard.length = 0; run(7); expect(a.arena!.mark(a, 0, -0.5, false)).not.toBeNull(); expect(f.last('mark')!.by).toBe(a.seat); expect(e.last('mark')).toBeUndefined()
})
test('whoever coaches stays the coach as long as the match runs: no other place in it, not by leaving and coming back either', async () => {
  const { h, who: [a, b, c, d], run } = await hall('A', 'B', 'C', 'D'); h.host(a); const { code } = a.lobby!; for (const p of [b, c, d]) h.join(p, code); h.side(b, 1); h.side(c, 3); h.side(d, 2); h.start(a, true); run(1)
  for (const team of [0, 1, 2, 4]) { h.side(c, team); h.move(a, c.id, team) } expect(a.lobby!.people.get(c)).toBe(3); h.side(d, 3); h.side(d, 4); expect(a.lobby!.people.get(d)).toBe(2)
  h.leave(c, true); run(1); expect(c.lobby).toBeNull(); expect(a.arena!.watchers.size).toBe(1); h.join(c, code); expect(a.lobby!.people.get(c)).toBe(3); expect(c.last('match')).toMatchObject({ coach: true, front: 0 })
  // Also with another page and the same account.
  h.leave(c, true); const again = known(h, 'C2'); again.account = c.account; h.join(again, code); expect(a.lobby!.people.get(again)).toBe(3); const got = pictures(again); run(1); expect(whose(got.at(-1)!)).toEqual([a.seat])
  // Once it is over everybody may sit where they like.
  h.stop(a); h.side(again, 2); expect(a.lobby!.people.get(again)).toBe(2)
})
test('a coach goes along with their side: when the host swaps, where a match has the sides the other way round, and over a new start of the server', async () => {
  const { store, h, who: [a, b, c], run } = await hall('A', 'B', 'C'); h.host(a); for (const p of [b, c]) h.join(p, a.lobby!.code); h.side(b, 1); h.side(c, 3); h.set(a, { mode: 0 })
  h.swap(a); expect([a, b, c].map(p => a.lobby!.people.get(p))).toEqual([1, 0, 4]); h.start(a, true); run(1); expect(c.last('match')).toMatchObject({ coach: true, front: 1 }); let got = pictures(c); run(1); expect(whose(got.at(-1)!)).toEqual([a.seat]); h.stop(a)
  a.lobby!.broken = { map: 'drydock', mode: 0, first: 1 }; h.start(a, true); run(1); expect(a.arena!.flip).toBe(true); expect(a.arena!.sim.player(a.seat, 'team')).toBe(0); expect(c.last('match')).toMatchObject({ coach: true, front: 0 }); got = pictures(c); run(1); expect(whose(got.at(-1)!)).toEqual([a.seat])
  const next = new Hall(store, rules); next.now = h.now; expect(thaw(next, freeze(h, 'x')!, 'x')).toBe(1); const [arena] = next.arenas, again = [...arena.watchers.values()][0] as Known, seat = [...arena.people].find(([, p]) => p.name === 'A')![0]; expect(again.name).toBe('C')
  const told: Snapshot[] = []; again.line = { full: () => false, close() {}, send: x => { if (typeof x !== 'string') told.push(readSnapshot((x as Uint8Array).slice().buffer as ArrayBuffer)) } }; next.arrived(again); for (let i = 0; i < 60; i++) next.step(next.now + 1000 / 60); expect(whose(told.at(-1)!)).toEqual([seat]); expect(arena.coached(again)).toBe(4)
})

/** A private match with these people, one side after the other. */
function lobby(h: Hall, [host, ...rest]: Known[], setup = {}) { h.host(host); rest.forEach((p, i) => { h.join(p, host.lobby!.code); h.side(p, (i + 1) % 2) }); h.set(host, setup); return host.lobby! }

test('a private match has ranked rules until its host says otherwise', async () => {
  const { h, who: [a, b] } = await hall('A', 'B'), l = lobby(h, [a, b]); a.load = armed(5); expect(l.setup).toMatchObject({ pro: true, ff: true, best: 1, from: null })
  h.start(a); expect(a.last('match')!.who.find(w => w.name === 'A')!.gun).not.toBe(5); expect(a.arena!.sim.get('ff')).toBe(1); h.stop(a)
  h.set(a, { pro: false }); expect(l.setup).toMatchObject({ pro: false, ff: false }); h.set(a, { ff: true }); h.start(a); expect(a.last('match')!.who.find(w => w.name === 'A')!.gun).toBe(5); expect(a.arena!.sim.get('ff')).toBe(1)
})

test('a ready check waits for both sides, names who is missing, and the host can begin without them', async () => {
  const { h, who: [a, b, c], run } = await hall('A', 'B', 'C'), l = lobby(h, [a, b, c], { check: true }); h.side(c, 2)
  h.start(b); h.start(a); expect(l.arena).toBeNull(); expect(b.last('lobby')!.lobby.check).toBeWithin(29, 31); run(32); expect(l.check).toBe(0); expect(a.says()).toContain('Not ready: B')
  // Who watches is not asked. Saying it before the host starts counts as well.
  h.ready(b, true); expect(a.last('lobby')!.lobby.people.find(p => p.name === 'B')!.ready).toBe(true); h.start(a); expect(l.arena).not.toBeNull(); h.stop(a); expect(l.arena).toBeNull(); h.start(a); h.ready(b, true); expect(l.arena).not.toBeNull()
  h.stop(a); h.start(a, true); expect(l.arena).not.toBeNull()
})

test('the host moves people, changes sides over and sends somebody away, and nobody else does', async () => {
  const { h, who: [a, b, c] } = await hall('A', 'B', 'C'), l = lobby(h, [a, b, c]); expect([...l.people.values()]).toEqual([0, 1, 0])
  h.move(b, a.id, 1); h.swap(b); h.kick(b, a.id); expect([...l.people.values()]).toEqual([0, 1, 0]); h.move(a, c.id, 2); h.swap(a); expect([...l.people.values()]).toEqual([1, 0, 2])
  h.kick(a, a.id); h.kick(a, c.id); expect(c.lobby).toBeNull(); expect(c.last('home')!.why).toBeTruthy(); expect(l.people.size).toBe(2); h.join(c, l.code); expect(c.lobby).toBeNull(); expect(c.last('home')!.why).toContain('host removed you')
})

test('a match that was broken off goes on from its score, and one can be set up at a score', async () => {
  const { h, who: [a, b], run } = await hall('A', 'B'), l = lobby(h, [a, b], { mode: 0, map: 'foundry' }); h.start(a); run(1); const { place } = a.arena!; inside(a).m.u[L.Match.score_a] = 120; inside(a).m.u[L.Match.score_b] = 90; inside(a).m.f[L.Match.clock] = 151.5
  h.stop(b); expect(a.arena).not.toBeNull(); h.stop(a); expect(a.last('lobby')!.lobby.setup.from).toEqual({ wins: [0, 0], score: [120, 90], clock: 152 }); h.start(a); expect(a.arena!.place).toBe(place); expect([a.arena!.sim.get('score_a'), a.arena!.sim.get('score_b'), a.arena!.sim.get('clock')]).toEqual([120, 90, 152])
  expect(l.setup.from).toBeNull(); h.stop(a); h.set(a, { from: null }); h.start(a); expect(a.arena!.sim.get('score_a')).toBe(0); h.stop(a)
  // In rounds whoever attacked goes on doing so: after three rounds the sides have changed over three times.
  h.set(a, { mode: 1 }); expect(l.setup.from).toBeNull(); h.start(a); const first = a.arena!.sim.get('attack'), { u } = inside(a).m; u[L.Match.score_a] = 2; u[L.Match.score_b] = 1; u[L.Match.attack] = 1 - first; h.stop(a); h.start(a); expect(a.arena!.sim.get('attack')).toBe(1 - first)
  h.stop(a); h.set(a, { from: { wins: [0, 0], score: [99, -4], clock: 1e9 } }); expect(l.setup.from).toEqual({ wins: [0, 0], score: [5, 0], clock: 0 })
})

test('a match in rounds that goes on at a score is in the round it would be in, and still waits for whoever is on their way', async () => {
  const { h, who: [a, b], run } = await hall('A', 'B'); lobby(h, [a, b], { mode: 1 }); h.set(a, { from: { wins: [0, 0], score: [5, 4], clock: 0 } }); h.start(a); const { sim } = a.arena!; expect(sim.get('round')).toBe(9)
  a.there = true; b.there = false; run(12); expect(sim.get('phase')).toBe(0); b.there = true; run(7); expect(sim.get('phase')).toBe(1); expect(sim.get('round')).toBe(9)
})

test('in rounds a match that is broken off right after one goes on with the next one: the other side attacks', async () => {
  const { store, h, who: [a, b], run } = await hall('A', 'B'), l = lobby(h, [a, b], { mode: 1 }); h.start(a); run(1); const sim = () => a.arena!.sim, first = sim().get('attack'), after = (x: number, y: number) => { const { u, f } = inside(a).m; u[L.Match.score_a] = x; u[L.Match.score_b] = y; u[L.Match.phase] = 2; f[L.Match.phase_t] = 5; f[L.Match.clock] = 12 }
  after(1, 0); h.stop(a); h.start(a); expect(sim().get('attack')).toBe(1 - first); expect(sim().get('clock')).toBe(L.ROUND)
  // The same when the server is started again with other rules.
  after(1, 1); const at = sim().get('attack'), next = new Hall(store, rules); next.now = h.now; thaw(next, freeze(h, 'old')!, 'new'); const { sim: other } = [...next.arenas][0]; expect(other.get('attack')).toBe(1 - at); expect(other.get('clock')).toBe(L.ROUND)
  // What has been decided is only broken off to be played again.
  after(6, 1); h.stop(a); expect(l.arena).not.toBeNull(); expect(a.says()).toContain('is over')
})

test('time that has run out is not all of it again: a match broken off in its last run goes on in its last second', async () => {
  const { h, who: [a, b], run } = await hall('A', 'B'), l = lobby(h, [a, b], { mode: 2 }); h.start(a); run(1); const { f, u } = inside(a).m; u[L.Match.score_a] = 3; u[L.Match.score_b] = 2; f[L.Match.clock] = 0; h.stop(a); expect(l.setup.from!.clock).toBe(1)
})

test('a ready check is over as soon as whoever was missing has gone, or only watches', async () => {
  const { h, who: [a, b, c], run } = await hall('A', 'B', 'C'), l = lobby(h, [a, b, c], { check: true }); h.start(a); h.ready(b, true); h.free(c); run(1.1); expect(l.arena).not.toBeNull(); h.stop(a)
  h.start(a); h.side(b, 2); run(1.1); expect(l.arena).not.toBeNull(); h.stop(a); h.start(a); expect(l.arena).not.toBeNull(); h.stop(a)
  h.side(b, 1); h.start(a); expect(l.arena).toBeNull(); h.side(a, 2); h.side(b, 2); run(31); expect(l.arena).toBeNull(); expect(l.check).toBe(0); expect(a.says()).not.toContain('Not ready: .')
})

test('friends who play a quick match warm up on one side, and only change sides when there is no other way to make them even', async () => {
  const { h, who: [a, b, c, d, e, f], run } = await hall('A', 'B', 'C', 'D', 'E', 'F'), side = (p: Person) => p.arena!.sim.player(p.seat, 'team'); h.host(a); for (const p of [b, c]) h.join(p, a.lobby!.code)
  h.quick(a, 0); expect([a, b, c].map(side)).toEqual([0, 0, 0]); expect(a.arena!.warm).toBe(true); run(10); expect([a, b, c].map(side)).toEqual([0, 0, 0])
  // Strangers go over to the other side before friends do.
  h.quick(d, 0); expect(a.arena!.warm).toBe(false); expect([a.arena!.count(0), a.arena!.count(1)]).toEqual([2, 2]); h.quick(e, 0); h.quick(f, 0); expect([a.arena!.count(0), a.arena!.count(1)]).toEqual([3, 3])
  h.free(c); h.free(side(d) === side(a) ? e : d); const m = a.arena!; if (Math.abs(m.count(0) - m.count(1)) > 1) m.begin(); expect(side(a)).toBe(side(b))
})

test('a pause: each side has one of a minute, in rounds it waits for the next one, and nothing moves meanwhile', async () => {
  const { h, who: [a, b], run } = await hall('A', 'B'), l = lobby(h, [a, b], { mode: 1 }); h.start(a); run(27 + 7); expect(a.arena!.sim.get('phase')).toBe(1)
  h.pause(b, true); expect(a.last('pause')!.pause).toMatchObject({ team: 1, by: 'B', on: false, left: 60 }); run(5); expect(a.last('pause')!.pause!.on).toBe(false)
  inside(a).ps.u[b.seat * L.PlayerWords + L.Player.alive] = 0; run(7); expect(a.last('pause')!.pause).toMatchObject({ on: true, used: [false, true] }); const { sim } = a.arena!, was = [sim.get('phase_t'), sim.player(a.seat, 'x')], tick = sim.get('tick')
  h.input(a, [{ seq: 500, keys: 0, mx: 1, my: 1, yaw: 0, pitch: 0, view: 0 }]); run(20); expect([sim.get('phase_t'), sim.player(a.seat, 'x')]).toEqual(was); expect(sim.get('tick') - tick).toBe(1200); expect(sim.player(a.seat, 'seq')).toBe(500)
  // Whoever called it can end it early: then there are five more seconds. The other side cannot, and one is all there is.
  a.lobby!.host = b; h.pause(a, false); expect(a.last('pause')!.pause!.left).toBeGreaterThan(30); a.lobby!.host = a; h.pause(b, false); expect(b.last('pause')!.pause!.left).toBeWithin(4, 6); run(6); expect(a.last('pause')!.pause).toBeNull(); expect(sim.get('phase_t')).toBeLessThan(was[0])
  h.pause(b, true); expect(b.says()).toContain('already used its pause'); expect(l.paused).toEqual([false, true]); h.pause(a, true); expect(a.last('pause')!.pause).toMatchObject({ team: 0 }); h.pause(a, false); expect(l.paused).toEqual([false, true])
})

test('whoever loses their line in a pause and comes back after it hears that it is over: their page would hold them still for the rest of the match', async () => {
  const { h, who: [a, b], run } = await hall('A', 'B'); lobby(h, [a, b], { mode: 0 }); h.start(a); run(27 + 7); h.pause(b, true); run(13); expect(b.last('pause')!.pause).toMatchObject({ on: true })
  h.dropped(b); h.pause(a, false); run(70); expect(a.last('pause')!.pause).toBeNull(); expect(a.arena!.sim.still).toBe(false); b.line = b.wire; h.arrived(b); expect(b.last('pause')!.pause).toBeNull()
})

test('the captains of a series ban and pick in turn, the other side picks its end, and the series is played like that', async () => {
  for (const best of [3, 5]) {
    const t = turnsOf(best), picks = t.filter(x => x.what === 'pick'); expect(picks.map(x => x.game).sort()).toEqual([...Array(best).keys()]); for (const p of picks) expect(t.filter(x => x.what === 'end' && x.game === p.game).length).toBe(1)
    const n = (team: number, what: string) => t.filter(x => x.team === team && x.what === what).length; expect(Math.abs(n(0, 'ban') - n(1, 'ban'))).toBeLessThan(2); expect(Math.abs(n(0, 'end') - n(1, 'end'))).toBeLessThan(2)
  }
  const { h, who: [a, b, c, d], run } = await hall('A', 'B', 'C', 'D'), l = lobby(h, [a, b, c, d], { best: 3, veto: true }); h.start(a); expect(l.arena).toBeNull()
  const now = () => a.last('veto')!.veto; expect(now().captains).toEqual([a.id, b.id]); expect(now().plan.map(g => g.mode)).toEqual(ORDER.slice(0, 3)); h.veto(c, 0); h.veto(b, 0); h.veto(a, 0, 1); expect(now().at).toBe(0)
  for (let i = 0; i < 40 && now().at < now().turns.length; i++) { const v = now(), t = v.turns[v.at]; h.veto([a, b][t.team], t.what === 'end' ? 1 : 0) }
  const { plan, turns } = now(); expect(plan.every(g => g.map && g.first >= 0)).toBe(true); for (const t of turns.filter(x => x.what === 'ban')) expect(plan.some((g, i) => g.mode === t.mode && (mapOf(g.map).of ?? g.map) === t.map && turns.some(x => x.game === i))).toBe(false)
  run(7.1); expect(l.veto).toBeNull(); const m = a.last('match')!, team = (p: Known) => p.arena!.sim.player(p.seat, 'team'); expect(m).toMatchObject({ map: plan[0].map, mode: plan[0].mode })
  // Hardpoint has no rounds: whoever has the first end plays as Vanguard. The series is told as the teams of this match see it.
  expect(team(a)).toBe(plan[0].first === 0 ? 0 : 1); expect(team(a)).toBe(team(c)); expect(team(b)).toBe(1 - team(a)); end(a, team(a) ? 10 : 250, team(a) ? 250 : 10)
  const r = a.last('result')!; expect(r.series!.wins[team(a)]).toBe(1); expect(r.then).toMatchObject({ map: plan[1].map, mode: 1 }); expect(l.series!.wins).toEqual([1, 0]); h.ready(a, true); for (const p of [b, c, d]) h.ready(p, true); run(0.1)
  // In rounds it is who attacks first.
  expect(a.last('match')).toMatchObject({ mode: 1, map: plan[1].map }); expect(a.arena!.sim.get('attack')).toBe(team(plan[1].first === 0 ? a : b)); end(a, 6, 2); run(27); expect(l.arena).toBeNull(); expect(l.following()).toBeNull(); expect(a.last('lobby')!.lobby.series!.wins).toEqual([2, 0])
})

test('the host names a captain, who stays one when the sides change places, but not on the other side', async () => {
  const { h, who: [a, b, c, d] } = await hall('A', 'B', 'C', 'D'), l = lobby(h, [a, b, c, d], { best: 3, veto: true }), led = () => a.last('lobby')!.lobby.people.filter(p => p.captain).map(p => p.name).sort().join('')
  h.set(a, {}); expect(led()).toBe('AB'); h.captain(b, d.id); expect(led()).toBe('AB'); h.captain(a, d.id); expect(led()).toBe('AD'); h.captain(a, c.id); expect(led()).toBe('CD'); h.captain(a, a.id); expect(led()).toBe('AD'); h.swap(a); expect(led()).toBe('AD')
  h.start(a, true); expect([...a.last('veto')!.veto.captains].sort()).toEqual([a.id, d.id].sort()); h.stop(a); h.side(d, 2); h.side(d, l.people.get(b)!); h.free(a); expect([l.captain(0), l.captain(1)].map(p => p!.name).sort().join('')).toBe('BC')
})

test('chance decides for a captain who does not, and without a second side there is no draft', async () => {
  const { h, who: [a, b], run } = await hall('A', 'B'), l = lobby(h, [a, b], { best: 3, veto: true }); h.start(a); const n = a.last('veto')!.veto.turns.length; run(20 * n + 7); expect(l.arena).not.toBeNull(); expect(l.series!.plan.length).toBe(3); h.stop(a)
  h.set(a, { best: 5 }); h.start(a); expect([a, b].map(p => p.last('veto')!.veto.host)).toEqual([true, false]); h.stop(b); expect(l.veto).not.toBeNull(); h.stop(a); expect(l.veto).toBeNull(); expect(b.says()).toContain('The host stopped the veto.'); expect(b.last('lobby')).toBeTruthy()
  h.start(a); expect(l.veto).not.toBeNull(); h.free(b); expect(l.veto).toBeNull(); expect(a.last('lobby')).toBeTruthy(); h.start(a); expect(l.arena).not.toBeNull()
})

test('a series that was broken off goes on where it was, and can be set up at a score', async () => {
  const { h, who: [a, b], run } = await hall('A', 'B'), l = lobby(h, [a, b], { best: 5 }); h.start(a); end(a, 250, 100); run(27); expect(l.series).toMatchObject({ wins: [1, 0], at: 1 }); const { mode, map } = a.last('match')!; run(1); h.stop(a); expect(l.series!.at).toBe(1); h.start(a); expect(a.last('match')).toMatchObject({ mode, map }); h.stop(a)
  h.set(a, { from: { wins: [2, 1], score: [0, 0], clock: 0 } }); expect(l.series).toMatchObject({ wins: [2, 1], at: 3 })
  const x = lobby(h, [b, a], { best: 5, from: { wins: [1, 2], score: [0, 0], clock: 0 } }); h.start(b); expect(x.series).toMatchObject({ wins: [1, 2], at: 3 }); expect(b.last('match')!.mode).toBe(x.series!.plan[3].mode)
})

test('the score of a match that was broken off is kept by the limit of its own mode, whatever the lobby is set to', async () => {
  const { h, who: [a, b], run } = await hall('A', 'B'), l = lobby(h, [a, b], { best: 3, mode: 1 }), at = () => [a.arena!.setup.mode, a.arena!.sim.get('score_a'), a.arena!.sim.get('score_b')]; h.start(a); run(20)
  end(a, 6, 2); run(30); const { mode } = a.arena!.setup; expect(MODES[mode].limit).toBeGreaterThan(l.setup.limit); run(1); const { u } = inside(a).m; u[L.Match.score_a] = MODES[mode].limit - 1; u[L.Match.score_b] = MODES[mode].limit - 2; const was = at()
  // A team gets its name while everybody waits.
  h.stop(a); h.set(a, { names: ['Rockets', ''] }); h.start(a); expect(at()).toEqual(was); h.stop(a)
  // What is typed in for the second match has the limits of the second match, and what is played has them too.
  h.set(a, { best: 5, mode: 0, limit: 200 }); h.set(a, { from: { wins: [0, 1], score: [99, 3], clock: 0 } }); expect(l.setup.from!.score).toEqual([5, 3]); h.set(a, { from: { wins: [0, 0], score: [230, 3], clock: 1e9 } }); expect(l.setup.from).toEqual({ wins: [0, 0], score: [199, 3], clock: 3600 })
  // It is for one mode only, also when the captains are to ban maps after all and another one comes next.
  h.set(a, { mode: 4 }); h.set(a, { from: { wins: [0, 0], score: [40, 30], clock: 60 } }); h.set(a, { map: 'medina' }); expect(l.setup.from!.score).toEqual([40, 30]); h.set(a, { veto: true }); expect(l.setup.from).toBeNull()
})

test('a series remembers who won which map, also when the sides change places or it is broken off', async () => {
  const { h, who: [a, b], run } = await hall('A', 'B'), l = lobby(h, [a, b], { best: 5 }), won = () => l.series!.won
  h.start(a); end(a, 250, 100); run(27); expect(won()).toEqual([0]); expect(a.last('match')!.series!.won).toEqual([a.last('match')!.seat < 4 ? 0 : 1])
  h.stop(a); h.swap(a); expect(won()).toEqual([1]); h.start(a); expect(won()).toEqual([1]); h.stop(a)
  h.set(a, { from: { wins: [0, 1], score: [20, 10], clock: 60 } }); expect(won()).toEqual([1])
  h.set(a, { from: { wins: [0, 2], score: [0, 0], clock: 0 } }); expect(won()).toEqual([1, 1]); h.set(a, { from: { wins: [1, 2], score: [0, 0], clock: 0 } }); expect(l.series).toMatchObject({ won: [null, null, null], at: 3 })
})

test('swapping sides changes the ends of the map, also of a match that was broken off. Only an end that was picked stays with its side', async () => {
  const { h, who: [a, b], run } = await hall('A', 'B'), team = (p: Person) => p.arena!.sim.player(p.seat, 'team')
  // Both ways: at the score it had, and from zero because it began at the wrong ends.
  for (const mode of [0, 5]) for (const from of [undefined, null]) {
    const l = lobby(h, [a, b], { mode }); h.start(a); run(1); expect([team(a), team(b)]).toEqual([0, 1]); inside(a).m.u[L.Match.score_a] = 3; h.stop(a); h.swap(a); if (from === null) h.set(a, { from })
    h.start(a); expect([team(a), team(b)]).toEqual([1, 0]); expect(a.arena!.sim.get('score_b')).toBe(from === null ? 0 : 3); h.stop(a); h.start(a); expect(team(a)).toBe(1); h.stop(a); h.free(b); h.free(a); expect(l.people.size).toBe(0)
  }
  // In rounds it is who attacks.
  lobby(h, [a, b], { mode: 1 }); h.start(a); run(1); const attacks = (p: Person) => p.arena!.sim.get('attack') === team(p), first = attacks(a); h.stop(a); h.start(a); expect(attacks(a)).toBe(first); h.stop(a); h.swap(a); h.start(a); expect(attacks(a)).toBe(!first); h.stop(a); h.free(b); h.free(a)
  const l = lobby(h, [a, b], { best: 3, veto: true }); h.start(a); run(20 * a.last('veto')!.veto.turns.length + 7); const flip = l.arena!.flip, at = team(a); h.stop(a); h.swap(a); h.start(a); expect(team(a)).toBe(at); expect(l.arena!.flip).toBe(!flip)
})

test('a film is made of every ranked and private match, and its name goes out with the result', async () => {
  const { h, who: [a, b], run } = await hall('A', 'B'), rolls: Shoot[] = [], steps: number[] = [], ends: number[] = []
  h.films = { roll: (s): Camera => { rolls.push(s); return { cast() {}, add: sim => steps.push(readSnapshot(sim.view().slice().buffer as ArrayBuffer).tick), end: w => { ends.push(w); return 'reel' } } } }
  h.quick(a, 0); h.quick(b, 0); run(0.1); expect(rolls.length).toBe(0); lobby(h, [a, b]); h.start(a); run(1); expect(rolls[0]).toMatchObject({ kind: 'private', pro: true, accounts: [a.account!.id, b.account!.id, null, null, null, null, null, null] }); expect(steps).toEqual(Array.from({ length: 60 }, (_, i) => i + 1))
  end(a, 3, 1); const r = a.last('result')!; expect(r.film).toBe('reel'); expect(r.game).toBeGreaterThan(0); run(27); h.start(a); run(0.1); h.stop(a); expect(ends).toEqual([0, -1])
})

test('everything goes on after the server was started again: seats, scores, series, queue and lobbies', async () => {
  const { store, h, who: [a, b, c, d, e, f], run } = await hall('A', 'B', 'C', 'D', 'E', 'F'); into(h, run, [a, b]); run(60); const l = lobby(h, [c, d], { best: 3 }); h.start(c); run(3); e.pad = false; h.rank(e, 'duel'); h.host(f); h.captain(f, f.id); run(1)
  const first = a.arena!.sim, words = (s: typeof first) => [s.get('tick'), s.get('phase'), s.get('attack'), s.player(a.seat, 'x'), s.player(a.seat, 'z'), s.player(b.seat, 'hp')], was = words(first), { run: number } = a.last('match')!, waited = h.now - e.wait!.since
  const note = freeze(h, 'same')!, next = new Hall(store, rules); next.now = h.now + 4000; next.date = () => next.now; expect(thaw(next, note, 'same')).toBe(2)
  const back = (p: Person) => { const q = next.back(p.key, p.account)!, heard: ToClient[] = []; q.line = { send: x => { if (typeof x === 'string') heard.push(JSON.parse(x)) }, full: () => false, close() {} }; next.arrived(q); return { q, last: <T extends ToClient['t']>(t: T) => heard.filter(m => m.t === t).at(-1) as Extract<ToClient, { t: T }> } }
  const go = (s: number, ...all: Person[]) => { for (let i = 0; i < s * 60; i++) { next.step(next.now + 1000 / 60); for (const p of all) next.input(p, [{ seq: 1e6 + i, keys: 0, mx: 0, my: 0, yaw: 0, pitch: 0, view: 0 }]) } }
  const A = back(a); expect(A.last('match')).toMatchObject({ run: number, seat: a.seat, kind: 'ranked' }); expect(words(A.q.arena!.sim)).toEqual(was); expect(A.last('pause').pause).toMatchObject({ on: true, by: '' }); go(3, A.q); expect(A.q.arena!.sim.still).toBe(true)
  // Once both are there it goes on, a few seconds later.
  const B = back(b); go(7, A.q, B.q); expect(A.last('pause').pause).toBeNull(); expect(A.q.arena!.sim.still).toBe(false); next.free(B.q); expect(store.ladder.rating(a.account!.id, 'duel', 'pad')).toMatchObject({ played: 1, won: 1 })
  const C = back(c); expect(C.q.lobby!.code).toBe(l.code); expect(C.q.lobby!.series!.plan).toEqual(l.series!.plan); expect(C.last('match').kind).toBe('private'); const E = back(e); expect(E.last('queue').waited * 1000).toBeGreaterThan(waited); const F = back(f); expect(F.last('lobby').lobby.code).toBe(f.lobby!.code); expect([...F.q.lobby!.named]).toEqual([F.q])
  // With other rules the match begins again at its score. A note that is too old is let go.
  const other = new Hall(store, rules); other.now = h.now; const { u } = inside(c).m; u[L.Match.score_a] = 40; u[L.Match.score_b] = 30; expect(thaw(other, freeze(h, 'old')!, 'new')).toBe(2); const m = [...other.arenas].find(x => x.kind === 'private')!; expect([m.sim.get('score_a'), m.sim.get('score_b')]).toEqual([40, 30]); expect(m.people.size).toBe(2)
  const late = new Hall(store, rules); expect(thaw(late, JSON.stringify({ ...JSON.parse(note), at: Date.now() - 400e3 }), 'same')).toBe(0); expect(late.people.size).toBe(0)
})

test('who had left a ranked match before the server was started again has lost it all the same, and a match that is hardly begun lets everybody go', async () => {
  const { store, h, who, run } = await hall(...'ABCDEFGH'.split('')); into(h, run, who, 'squad'); for (const p of who) { p.moved += 1e6; p.there = true }
  // In the first minute: one of them does not come back, and the others are not left standing in it.
  { const next = new Hall(store, rules); next.now = h.now; next.date = () => next.now; thaw(next, freeze(h, 'x')!, 'x'); const heard = new Map(who.slice(1).map(p => { const q = next.back(p.key, p.account)!, l: ToClient[] = []; q.line = { send: x => { if (typeof x === 'string') l.push(JSON.parse(x)) }, full: () => false, close() {} }; next.arrived(q); return [q, l] })); next.free(next.back(who[0].key, who[0].account)!); for (const [q, l] of heard) { expect(q.arena).toBeNull(); expect(l.at(-1)).toMatchObject({ t: 'queue' }); expect(l.at(-2)).toMatchObject({ t: 'say' }) } store.ladder['db'].run('DELETE FROM penalty') }
  run(62); const [a] = who, team = (p: Person) => p.arena!.sim.player(p.seat, 'team'), mine = team(a), mate = who.find(p => p !== a && team(p) === mine)!; h.free(a); expect(a.arena).toBeNull(); h.dropped(a); run(21); expect(h.people.has(a.key)).toBe(false)
  { const other = new Hall(store, rules); other.now = h.now; thaw(other, freeze(h, 'x')!, 'other rules'); expect([...[...other.arenas][0].all.values()].map(t => !!t.left).filter(Boolean)).toHaveLength(1) }
  const next = new Hall(store, rules); next.now = h.now; next.date = () => next.now; thaw(next, freeze(h, 'x')!, 'x'); const back = next.back(mate.key, mate.account)!; back.line = mate.wire; end(back, mine ? 9 : 3, mine ? 3 : 9)
  expect(store.ladder.rating(a.account!.id, 'squad', 'pad')).toMatchObject({ played: 1, won: 0 }); expect(store.ladder.rating(mate.account!.id, 'squad', 'pad')).toMatchObject({ played: 1, rating: 1000 })
})

test('a match that has ended just before the server dies is not played to its end twice, the others go on', async () => {
  const { store, h, who: [a, b, c, d], run } = await hall('A', 'B', 'C', 'D'); into(h, run, [a, b]); into(h, run, [c, d]); run(62); leave(h, 'x'); end(a, 6, 2); const is = rated(store, a), { run: last } = c.arena!; expect(is.played).toBe(1)
  const next = new Hall(store, rules); next.now = h.now; next.date = () => next.now; expect(find(next, 'x')).toBe(1); expect([...next.arenas].map(x => x.run)).toEqual([last]); expect(next.back(a.key, a.account)!.arena).toBeNull(); expect(next.back(c.key, c.account)!.arena).not.toBeNull()
  // The next note knows by itself what goes on, and nothing of the last one is left.
  leave(next, 'x'); const third = new Hall(store, rules); expect(find(third, 'x')).toBe(1); expect(find(new Hall(store, rules), 'x')).toBe(0); expect(rated(store, a)).toEqual(is)
  // A note that finds no room on the disk leaves the last one as it is, together with what has ended since that one.
  into(h, run, [a, b]); run(62); leave(h, 'x'); end(a, 6, 2); const write = store.leaveNote; store.leaveNote = () => { throw new Error('full') }; expect(() => leave(h, 'x')).toThrow('full'); store.leaveNote = write; end(c, 6, 2); expect(find(new Hall(store, rules), 'x')).toBe(0)
})
test('an open match goes on to the next one when the server starts anew while everybody looks at the results, or dies right after the end', async () => {
  for (const dies of [false, true]) {
    const { store, h, who, run } = await hall('A', 'B', 'C'), [a, b, c] = who; for (const p of who) h.quick(p, -1); run(62); const team = (p: Person) => p.arena!.sim.player(p.seat, 'team'), sides = who.map(team), { run: last, place } = a.arena!
    if (dies) leave(h, 'x'); end(a, 6, 2); run(2); const { then } = a.last('result')!; expect(then).not.toBeNull(); expect(c.arena).toBe(a.arena); if (!dies) leave(h, 'x')
    const next = new Hall(store, rules); next.now = h.now; next.date = () => next.now; expect(find(next, 'x')).toBe(1); const back = who.map(p => { const q = next.back(p.key, p.account)!; q.line = p.wire; p.heard.length = 0; next.arrived(q); return q })
    const m = a.last('match')!; expect(m.run).toBeGreaterThan(last); expect(m.mode).toBe(then!.mode); if (dies) expect(m.map).not.toBe(place); else expect(m.map).toBe(then!.map)
    expect(a.last('home')).toBeUndefined(); expect(new Set(back.map(p => p.arena)).size).toBe(1); expect(back.map(team)).toEqual(sides); expect(back[0].arena!.over).toBe(0); expect(back[0].arena!.warm).toBe(false); void b
  }
})
test('ranked: a match that ends level is worth 0 SR in the record, and is not taken for a placement', async () => {
  const { store, h, who, run } = await hall('A', 'B'), [a, b] = who, sides = who.map((p, team) => ({ key: p, account: p.account!.id, party: '', team, left: false, away: false })), seen: (number | null)[] = []
  for (let i = 2; i < PLACEMENTS; i++) store.ladder.settle(sides, i % 2, 'duel', 'pad', h.today())
  for (let i = 0; i < 3; i++) { into(h, run, who); run(62); end(a, 3, 3); seen.push(store.history.profile(a.account!.id, true, h.today())!.played[0].change); h.leave(a); h.leave(b) }
  expect(seen).toEqual([null, null, 0])
})
test('ranked: somebody walks out in the first minute of a match that has come over a new start, and the others are back in the queue all the same', async () => {
  const { store, h, who, run } = await hall('A', 'B', 'C'), [a, b, c] = who; into(h, run, [a, b]); run(5); const waited = h.now - a.arena!.waits.get(a)!.since
  const next = new Hall(store, rules); next.now = h.now; next.date = () => next.now; expect(thaw(next, freeze(h, 'x')!, 'x')).toBe(1)
  const [A, B] = [a, b].map(p => { const q = next.back(p.key, p.account)!; q.line = p.wire; p.heard.length = 0; next.arrived(q); return q })
  next.leave(B); expect(A.arena).toBeNull(); expect(A.wait).not.toBeNull(); expect(next.now - A.wait!.since).toBeCloseTo(waited, -1); expect(a.last('queue')).toBeTruthy(); expect(a.says()).toContain('back in the queue'); expect(store.ladder.waits(c.account!.id, next.now)).toBe(0); expect(store.ladder.waits(b.account!.id, next.now)).toBe(120)
})
test('whoever watches behind time and comes back to a match that ended after a new start of the server hears of the match first', async () => {
  const { store, h, who: [a, b, c], run } = await hall('A', 'B', 'C'); h.host(a); for (const p of [b, c]) h.join(p, a.lobby!.code); h.side(b, 1); h.side(c, 2); h.set(a, { watch: 15, check: false }); h.start(a, true); run(20); expect(c.arena).toBe(a.arena); expect(c.behind).not.toBeNull()
  const next = new Hall(store, rules); next.now = h.now; next.date = () => next.now; expect(thaw(next, freeze(h, 'x')!, 'x')).toBe(1); const on = (s: number) => { for (let i = 0; i < s * 60; i++) next.step(next.now + 1000 / 60) }, back = (p: Known) => { const q = next.back(p.key, p.account)!; q.line = p.wire; p.heard.length = 0; next.arrived(q); return q }
  const A = back(a); back(b); on(2); end(A, 6, 2); on(1); back(c); on(18)
  const heard = c.heard.map(m => m.t).filter(t => t === 'match' || t === 'result'); expect(heard[0]).toBe('match'); expect(heard).toContain('result')
})
test('whoever joins a match to watch it behind time, and asks again because nothing comes yet, still gets to see it', async () => {
  const { h, who: [a, b, c], run } = await hall('A', 'B', 'C'); h.host(a); const { code } = a.lobby!; h.join(b, code); for (let i = 0; i < 6; i++) h.join(new Person(null), code); h.set(a, { watch: 15, check: false }); h.start(a, true); run(5)
  c.heard.length = 0; h.join(c, code); expect(a.arena!.watchers.size).toBe(1); expect(c.says()).toContain('15 seconds'); run(6); h.join(c, code); run(6); h.join(c, code); run(20)
  expect(c.heard.map(m => m.t).filter(t => t === 'match' || t === 'lobby')).toEqual(['match'])
})
test('whoever comes in between two matches hears how the last one ended and when it goes on, and nobody waits for them', async () => {
  const { h, who: [a, b, c, d], run } = await hall('A', 'B', 'C', 'D'); h.host(a); h.join(b, a.lobby!.code); h.set(a, { best: 3, veto: false, check: true }); h.start(a, true); run(20); end(a, 6, 2); run(2)
  h.join(c, a.lobby!.code); const last = c.last('result')!; expect(last.winner).toBe(0); expect(last.result).toBeNull(); expect(last.next).toBeGreaterThan(1); expect(last.then).toEqual(a.last('result')!.then)
  h.ready(a, true); h.ready(b, true); run(4); expect(c.last('match')!.run).toBe(a.last('match')!.run); expect(a.arena!.over).toBe(0)
  h.free(a); h.free(b); h.free(c); h.quick(a, 0); h.quick(b, 0); run(70); end(a, 6, 2); run(2); d.heard.length = 0; h.quick(d, 0); expect(d.arena).toBe(a.arena); expect(d.last('result')!.next).toBeGreaterThan(1)
  d.heard.length = 0; run(30); expect(d.last('match')).toBeTruthy(); expect(d.last('result')).toBeUndefined()
})
test('many matches, vanished players and same-tick churn leave no arenas, lobbies, seats or bogus records', async () => {
  const bad = { toString: null, valueOf: null }
  expect(tidyLook({ face: bad, cloth: bad, vest: bad, hat: bad, skin: bad }).cloth).toMatch(/^#[0-9a-f]{6}$/)
  expect(tidyCamos([bad, bad]).length).toBe(L.GUNS)

  const { store, h, who: [a, b], run } = await hall('SoakA', 'SoakB')
  for (let i = 0; i < 12; i++) {
    // Same-tick join and leave, and a guest who vanishes.
    const ghost = new Person(null); h.people.set(ghost.key, ghost)
    h.quick(ghost, i % 3); h.free(ghost); h.host(ghost); h.start(ghost); h.dropped(ghost)
    // A private match that nobody plays to its end leaves nothing behind.
    h.host(a); h.join(b, a.lobby!.code); h.set(a, { mode: i % 3, limit: 1, minutes: 1 }); h.start(a); run(1); h.free(a); h.free(b)
    // A ranked duel that one of them walks out of: one line for each of them.
    into(h, run, [a, b]); h.now += 61e3; a.moved = b.moved = h.now; h.free(i % 2 ? b : a); h.free(i % 2 ? a : b); run(0.1); store.ladder['db'].run('DELETE FROM penalty')
  }
  h.dropped(a); h.dropped(b); h.now += 305e3; run(1.1)
  expect(h.arenas.size).toBe(0); expect(h.people.size).toBe(0); expect(h.lobbies.size).toBe(0); expect(h.drafts.size).toBe(0); expect(h.waits.people.length).toBe(0)
  const p = store.history.profile(a.account!.id, true, h.today())!; expect(p.played.length).toBe(12); expect(p.record.matches).toBe(12); store.end()
  // A placement gives no SR, the last of them neither: there is nothing to say, and not a 0. From then on every match says something.
  expect(p.played.map(x => x.change === null).reverse()).toEqual(p.played.map((_, i) => i < PLACEMENTS))
  // The same two only play each other for SR so often in a day, and whoever leaves always pays.
  expect(p.ratings[0].played).toBeWithin(ENOUGH.duel, 12)
})

/** A match as the book sees it: who is on which side, who stands, and what happened in a step. */
function written(teams: number[]) {
  const alive = teams.map(() => 1), sim = { events: [] as object[], tick: 0, mode: L.M_FUSE as number, get(k: string) { return k === 'tick' ? this.tick : this.mode }, player: (i: number, k: string) => k === 'team' ? teams[i] : k === 'active' ? +(i < teams.length) : k === 'alive' ? alive[i] : k === 'main' ? 1 : k === 'second' ? 4 : 0 }
  const marks = teams.map(blank), book = new Book(sim as unknown as Sim, i => marks[i]), at = (secs: number, ...events: object[]) => { sim.tick = secs * 60; sim.events = events; book.step() }
  const kill = (a: number, b: number, head = false, run = 1) => { alive[b] = 0; return { kind: L.E_KILL, a, b, v: 1, nx: head ? 2 : 1, ny: run } }
  return { sim, marks, at, kill, live: () => { alive.fill(1); return { kind: L.E_LIVE } } }
}
test('the book knows first bloods, trades, who won a round alone, and a shot from its pellets', () => {
  const { marks: m, at, kill, live, sim } = written([0, 0, 1, 1])
  // 2 falls to 0, 3 pays it back at once, and 1 is alone against one and wins, which is no clutch.
  at(0, live()); at(1, kill(0, 2, true)); at(2, kill(3, 0)); at(6.5, kill(1, 3)); at(7, { kind: L.E_SCORE, a: 0 })
  expect(m.map(x => [x.firsts, x.falls, x.trades, x.clutches, x.heads])).toEqual([[1, 0, 0, 0, 1], [0, 0, 0, 0, 0], [0, 1, 0, 0, 0], [0, 0, 1, 0, 0]])
  // Against two it is one, but only once the round is won, and not for somebody who fell before that.
  at(10, live()); at(11, kill(0, 2)); at(12, kill(3, 0)); at(12.5, kill(1, 3), kill(0, 2)); at(13, { kind: L.E_SCORE, a: 0 }); expect(m[1].clutches).toBe(0)
  at(14, live()); at(15, kill(2, 0)); at(16, kill(1, 2)); at(17, kill(1, 3)); expect(m[1].clutches).toBe(0); at(18, { kind: L.E_SCORE, a: 0 }); expect(m[1].clutches).toBe(1)
  at(18.5, live()); at(19, kill(2, 0)); at(19.2, kill(3, 1)); at(19.5, { kind: L.E_SCORE, a: 0 }); expect(m[1].clutches).toBe(1)
  at(20, live()); at(21, { kind: L.E_SHOT, a: 0 }, ...Array(6).fill({ kind: L.E_HIT, a: 0, b: 3 }), { kind: L.E_SHOT, a: 1 }, { kind: L.E_HIT, a: 1, b: 0 }, { kind: L.E_HIT, a: 2, b: 0 }); expect(m.slice(0, 3).map(x => [x.shots, x.hits])).toEqual([[1, 1], [1, 0], [0, 0]]); expect(m[0].guns.get(1)).toEqual([1, 3, 1, 1, 1])
  // A shot that meets nobody, and a grenade of theirs that goes off in the same step.
  at(22, { kind: L.E_SHOT, a: 1 }, { kind: L.E_BLAST, a: 1, b: L.T_FRAG }, { kind: L.E_HIT, a: 1, b: 3 }); expect([m[1].shots, m[1].hits]).toEqual([2, 0])
  // Quick ones in a row are counted, and nobody trades for somebody who shot their own.
  sim.mode = L.M_ZONE; at(30, live(), kill(0, 2, false, 3)); at(33, kill(0, 3, false, 4)); expect(m[0]).toMatchObject({ streak: 4, multi: 2 }); at(40, kill(1, 0)); at(41, kill(2, 1)); expect(m[2].trades).toBe(0); expect(m[1].firsts).toBe(0)
})

test('ranked: whoever is still without a line when it ends has lost or won with their side, which was a player short', async () => {
  const { store, h, who, run } = await hall(...'ABCDEFGH'.split('')); into(h, run, who, 'squad'); for (const p of who) { p.moved += 1e6; p.there = true } run(62)
  const [a] = who, team = (p: Known) => p.arena!.sim.player(p.seat, 'team'), mine = team(a), mates = who.filter(p => p !== a && team(p) === mine), [foe] = who.filter(p => team(p) !== mine), r = (p: Known) => store.ladder.rating(p.account!.id, 'squad', 'pad'); h.dropped(a); run(35); end(foe, mine ? 9 : 3, mine ? 3 : 9)
  expect(mates.every(p => r(p).rating === 1000 && r(p).played === 1)).toBe(true); expect(r(a).rating).toBeLessThan(1000); expect(r(foe).rating).toBeGreaterThan(1000); expect(store.ladder.waits(a.account!.id, h.now)).toBe(0)
})

test('a guest who signs up or logs in stays in the party they came for', async () => {
  const { store, h, who: [a, b] } = await hall('A', 'B'), g = known(h, 'Recruit'); h.host(a); h.join(g, a.lobby!.code)
  h.rank(a, 'squad'); expect(a.says()).toContain('Recruit needs an account'); expect(g.says()).toContain('Sign up')
  // Their page comes back on a new line, with its key and an account.
  const joined = await store.signUp('Halm', 'long enough'); h.dropped(g); const same = h.back(g.key, joined); expect(same).toBe(g); g.account = joined; h.arrived(g)
  expect(a.last('lobby')!.lobby.people.map(p => [p.id, p.away])).toEqual([[a.id, false], [g.id, false]])
  // A seat in ranked that waits for this account comes before the party.
  h.rank(b, 'duel'); h.dropped(b); h.dropped(g); g.account = null; expect(h.back(g.key, b.account)).toBe(b)
})

test('whoever loads their page again or lost their browser gets their place in a party, a private match and a chair to watch from back', async () => {
  const { h, who: [a, b, c], run } = await hall('A', 'B', 'C'), g = known(h, 'Recruit'); h.host(a); for (const p of [b, c, g]) h.join(p, a.lobby!.code)
  // Nobody takes the place of somebody who is still there, as from a second page.
  expect(h.back(undefined, b.account)).toBeUndefined()
  const line = b.line; h.dropped(b); expect(h.back(undefined, b.account)).toBe(b); b.line = line; h.arrived(b); expect(b.last('lobby')!.lobby.people.length).toBe(4)
  h.side(b, 1); h.side(c, 2); h.start(a, true); run(1); const { seat } = b; expect(b.arena).toBe(a.arena); expect(c.arena).toBe(a.arena); expect(c.seat).toBe(-1)
  const lines = [b, c].map(p => p.line); for (const p of [b, c, g]) h.dropped(p)
  run(30); expect(h.back(undefined, b.account)).toBe(b); expect(h.back('of nobody', c.account)).toBe(c); expect(h.back(g.key, null)).toBe(g); expect(h.back(undefined, null)).toBeUndefined()
  for (const [i, p] of [b, c].entries()) { p.heard.length = 0; p.line = lines[i]; h.arrived(p) } expect(b.last('match')).toMatchObject({ seat }); expect(c.last('match')).toMatchObject({ seat: -1 })
})

test('in a full lobby the chair of a caster who is gone is there for the next one, a seat in a team is not', async () => {
  const { h, who } = await hall(...'ABCDEFGH'.split('')), [a, b] = who, [n, m, g, ...others] = ['N', 'M', ...Array.from({ length: WATCHERS }, (_, i) => `G${i}`)].map(x => known(h, x)); h.host(a); const { code } = a.lobby!
  for (const p of [...who.slice(1), g, ...others]) h.join(p, code)
  h.dropped(b); h.join(n, code); expect(n.lobby).toBeNull(); expect(n.last('home')!.why).toContain('full')
  h.dropped(g); h.join(n, code); expect(n.lobby).toBe(a.lobby); expect(g.lobby).toBeNull(); expect(b.lobby).toBe(a.lobby); h.join(m, code); expect(m.lobby).toBeNull()
})

test('whoever plays again after a ranked match keeps the lobby they are alone in: its code has been sent to friends', async () => {
  const { h, who: [a, b], run } = await hall('A', 'B'); h.host(a); const l = a.lobby!; into(h, run, [a, b]); run(62); end(a, 2, 1); expect(a.playing).toBe(true)
  h.rank(a, 'duel'); expect(a.wait).toBeTruthy(); expect(a.lobby).toBe(l); h.leave(a); expect(a.last('lobby')!.lobby.code).toBe(l.code); expect(h.lobbies.get(l.code)).toBe(l)
})

test('whoever cancels the search stays in the party, and whoever leaves the party while it searches is out of both', async () => {
  const { h, who } = await hall('A', 'B', 'C'), [a, b, c] = who; h.host(a); for (const p of [b, c]) h.join(p, a.lobby!.code)
  h.rank(a, 'squad'); expect(b.wait).toBeTruthy(); h.leave(b); expect([a.wait, b.wait]).toEqual([null, null]); expect(a.lobby!.people.size).toBe(3); expect(b.heard.at(-1)!.t).toBe('lobby')
  h.rank(a, 'squad'); h.leave(b, true); expect([a.wait, b.wait, b.lobby]).toEqual([null, null, null]); expect(b.heard.at(-1)!.t).toBe('home'); expect([...a.lobby!.people.keys()]).toEqual([a, c]); expect(a.last('lobby')!.lobby.people.length).toBe(2)
})

test('a party is not taken into a queue while one of them still keeps a seat in ranked', async () => {
  const { store, h, who, run } = await hall(...'ABCDEFGH'.split('')), [a, b] = who; h.host(a); h.join(b, a.lobby!.code); into(h, run, who, 'squad'); for (const p of who) p.moved += 1e6; run(62)
  h.leave(b); expect(b.out).toBeGreaterThan(0); end(a, 1, 2); run(27); expect(b.last('back')!.left).toBe(0); h.rank(a, 'squad'); expect(b.wait).toBeNull(); expect(a.says()).toContain('closed for B'); expect(store.ladder.waits(b.account!.id, h.now)).toBeGreaterThan(80)
})

test('watching a round from the bench is not walking away, and the end of a match throws nobody out', async () => {
  const { h, who: [a, b], run } = await hall('A', 'B'); h.quick(a, 1); h.quick(b, 1); b.moved += 1e7; run(100); a.moved = h.now
  // Down for four minutes, which no round lasts.
  for (let i = 0; i < 240; i++) { inside(a).ps.u[a.seat * L.PlayerWords + L.Player.alive] = 0; run(1) } expect(a.arena).not.toBeNull()
})

test('whatever people do, in whatever order: everybody is in one place, that place knows them, and their page shows it', async () => {
  const chance = Math.random; let seed = Number(process.env.SEED ?? 11); Math.random = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  try {
    const { store, h, who } = await hall(...Array.from({ length: 22 }, (_, i) => `P${i}`)), guests = Array.from({ length: 6 }, (_, i) => known(h, `G${i}`)), all = [...who, ...guests], any = <T,>(l: readonly T[]) => l[Math.floor(Math.random() * l.length)], n = (k: number) => Math.floor(Math.random() * k)
    const at = h; let errors = 0; const was = console.error; console.error = () => { errors++ }
    const odd = [-1, 1.5, NaN, 'length', '__proto__', null, undefined, {}] as never[], pick = (k: number) => (n(8) ? n(k) : any(odd)), codes = () => [...at.lobbies.keys(), 'ZZZZZ'], id = () => any(all).id
    const doings: ((p: Known) => void)[] = [
      p => at.quick(p, any([-1, ...PLAY_MODES])), p => at.rank(p, any(['duel', 'squad'] as const)), p => at.rank(p, 'squad'), p => at.leave(p), p => at.host(p), p => at.join(p, any(codes())), p => at.join(p, any(codes())), p => at.join(p, any(codes())), p => at.start(p, !!n(2)), p => at.start(p, true), p => at.stop(p), p => at.room(p, !!n(2)),
      p => at.side(p, pick(5)), p => at.move(p, id(), pick(5)), p => at.swap(p), p => at.kick(p, id()), p => at.captain(p, id()), p => at.ready(p, !!n(3)), p => at.pause(p, !!n(2)), p => at.comeBack(p), p => at.ban(p, pick(3)), p => at.ban(p, pick(3)), p => at.veto(p, pick(4)), p => at.veto(p, pick(2)),
      p => at.set(p, any([{ best: any([1, 3, 5, 9]) }, { veto: true, best: 3 }, { check: !!n(2) }, { mode: pick(7) }, { from: any([null, { wins: [1, 0], score: [3, 2], clock: 50 }, 'x' as never]) }, { limit: 1, minutes: 1 }, { map: any(PLAY_MAPS) }, { watch: any([0, 15, 60, -1]) }])), p => at.dropped(p), p => { p.pad = !!n(5); at.dressed(p) }, p => { p.there = true; p.moved = at.now }, p => { store.ladder['db'].run('DELETE FROM penalty'); void p },
      p => at.bot(p, pick(5)), p => at.bots(p, !!n(4)), p => { const b = p.lobby && any(p.lobby.bots); if (b) any([() => at.kick(p, b.id), () => at.move(p, b.id, pick(5)), () => at.captain(p, b.id)])() },
      p => { if (p.playing && !p.arena!.over && p.seat >= 0) end(p, n(5), n(5)) }, p => invite(at, p, any(mates(at, p))?.name ?? any(all).name), p => { const c = p.last('invited')?.code; if (c) at.join(p, c) },
    ]
    const places = new Set(['home', 'lobby', 'veto', 'queue', 'draft', 'match', 'result']), shown = (o: Known) => o.heard.findLast(m => places.has(m.t))?.t ?? 'home', place = (o: Known) => (o.playing ? 'match' : o.draft ? 'draft' : o.wait ? 'queue' : o.lobby ? (o.lobby.veto ? 'veto' : 'lobby') : 'home')
    for (let step = 0; step < 2500; step++) {
      const p = any(all)
      if (p.gone) { if (n(2)) { const back = at.back(p.key, p.account); if (back) expect(back).toBe(p); else at.people.set(p.key, p); p.heard.length = 0; p.line = p.wire; if (!at.arrived(p)) p.tell({ t: 'home' }) } } else any(doings)(p)
      // Now and then a while goes by.
      const secs = n(12) ? 1 : any([10, 30, 90, 200]) * 60; for (let i = 0; i < Math.min(secs, 60); i++) { at.now += secs > 60 ? (secs / 60 - 1) * 1000 / 60 : 0; at.step(at.now + 1000 / 60) }
      for (const o of all) {
        const w = o.wait ? 1 : 0, d = o.draft ? 1 : 0, a = o.playing ? 1 : 0; if (w + d + a > 1) throw new Error(`${step}: ${o.name} is in ${w ? 'the queue, ' : ''}${d ? 'a draft, ' : ''}${a ? 'a match' : ''}`)
        if (!o.gone && !o.behind && !o.arena?.over && shown(o) !== place(o)) throw new Error(`${step}: ${o.name} is in ${place(o)}, their page in ${shown(o)}: ${o.heard.slice(-5).map(m => m.t)}`)
        if (o.wait && o.wait.input !== handOf(o.wait.party)) throw new Error(`${step}: ${o.name} waits in the queue for ${o.wait.input}`)
        if (o.wait && !at.waits.people.includes(o)) throw new Error(`${step}: ${o.name} waits and nobody knows`); if (o.draft && (!at.drafts.has(o.draft) || !o.draft.people.has(o))) throw new Error(`${step}: ${o.name} is in a draft that is over`)
        if (o.lobby && (at.lobbies.get(o.lobby.code) !== o.lobby || !o.lobby.people.has(o))) throw new Error(`${step}: ${o.name} is in a lobby that is closed`)
        if (o.arena && (!at.arenas.has(o.arena) || (o.seat < 0 ? ![...o.arena.watchers.values()].includes(o) : o.arena.people.get(o.seat) !== o))) throw new Error(`${step}: ${o.name} is in a match that does not know them`)
      }
      for (const a of at.arenas) { if (a.count(0) > 4 || a.count(1) > 4) throw new Error(`${step}: five on a side`); for (const o of [...a.people.values(), ...a.watchers.values()]) if (o.arena !== a) throw new Error(`${step}: ${o.name} is still in a match they have left`); if (a.lobby && a.lobby.arena !== a && !a.over && a.people.size) throw new Error(`${step}: a match its lobby has forgotten`) }
      // A server started again at any moment finds all of it.
      if (step % 250 === 0) { const note = freeze(at, 'x'), next = new Hall(store, rules); next.now = at.now; next.date = () => next.now; if (note) { const on = [...at.arenas].filter(x => x.people.size && (!x.over || x.kind === 'casual')); expect(thaw(next, note, 'x')).toBe(on.length); expect(next.lobbies.size).toBe(at.lobbies.size); expect([...next.arenas].reduce((k, x) => k + x.people.size + x.watchers.size, 0)).toBe(on.reduce((k, x) => k + x.people.size + x.watchers.size, 0)); for (let i = 0; i < 3; i++) next.step(next.now + 1000 / 60) } }
      for (const l of at.lobbies.values()) { if (l.count(0) > 4 || l.count(1) > 4 || l.count(2) > 4 || l.count(3) > 1 || l.count(4) > 1) throw new Error(`${step}: a lobby too full`); if (!l.people.has(l.host) || l.host.bot) throw new Error(`${step}: a lobby without its host`); if (!l.room && l.bots.length) throw new Error(`${step}: a party with bots`); for (const o of l.people.keys()) if (o.lobby !== l) throw new Error(`${step}: a lobby with somebody who left`); if (l.arena && !at.arenas.has(l.arena)) throw new Error(`${step}: a lobby in a match that is gone`) }
    }
    console.error = was; expect(errors).toBe(0)
    for (const o of all) at.dropped(o); at.now += 400e3; for (let i = 0; i < 130; i++) at.step(at.now + 1000 / 60); expect([at.people.size, at.arenas.size, at.lobbies.size, at.drafts.size, at.waits.people.length]).toEqual([0, 0, 0, 0, 0])
  } finally { Math.random = chance }
})

test('the last step of a match is on the page before the page hears that it is over: the point that decided it stands in the table', async () => {
  const { h, who: [a, b], run } = await hall('A', 'B'); into(h, run, [a, b])
  const { send } = a.line!, order: string[] = []
  a.line = { full: () => false, close() {}, send: x => { if (typeof x === 'string') { send(x); order.push(JSON.parse(x).t); return } const s = readSnapshot((x as Uint8Array).slice().buffer as ArrayBuffer); if (s.match[L.Match.phase] === 3) order.push(`over at ${Math.max(s.match[L.Match.score_a], s.match[L.Match.score_b])}`) } }; a.there = b.there = true; run(20)
  // Both stand one round before the end, and the time of this one runs out.
  const { u, f } = inside(a).m; u[L.Match.score_a] = u[L.Match.score_b] = u[L.Match.limit] - 1; f[L.Match.clock] = 0.05; run(10)
  const at = order.indexOf('result'); expect(at).toBeGreaterThan(0); expect(order.slice(0, at)).toContain(`over at ${u[L.Match.limit]}`)
})

test('league rules are one press, and friends see where each of them stands', async () => {
  const { store, h, who: [a, b] } = await hall('A', 'B'); h.host(a); h.join(b, a.lobby!.code)
  h.set(a, { mode: 4, limit: 20, map: 'foundry' }); h.set(a, LEAGUE); const { setup } = b.last('lobby')!.lobby
  expect(setup).toMatchObject({ best: 5, veto: true, mode: 0, limit: 250, minutes: 5, pro: true, ff: true, check: true, map: 'foundry' }); expect(isLeague(setup)).toBe(true); h.set(a, { ff: false }); expect(isLeague(b.last('lobby')!.lobby.setup)).toBe(false)
  store.db.query("INSERT INTO rating (account, queue, input, rating, best, played, won, sr) VALUES (?, 'squad', 'mouse', 1100, 1100, 9, 5, 2345)").run(b.account!.id); for (const p of [a, b]) { p.pad = false; h.dressed(p) }
  expect(a.last('lobby')!.lobby.people.map(p => p.sr)).toEqual([null, 2345])
})

test('whoever watches a series sees the same people first in all of its matches, also after the host changed the sides over', async () => {
  const { h, who: [a, b, c], run } = await hall('A', 'B', 'C'), l = lobby(h, [a, b], { best: 5 }); h.join(c, l.code); h.side(c, 2); const seen: number[] = []
  const look = () => { const m = c.last('match')!; expect(m.seat).toBe(-1); expect(m.who.find(w => w.team === m.front)!.name).toBe('A'); seen.push(m.front) }
  h.start(a); l.series!.plan.forEach((g, i) => { g.first = i & 1 }); look(); end(a, 250, 100); run(27); look(); h.stop(a); h.swap(a); h.start(a); look(); expect(new Set(seen)).toEqual(new Set([0, 1]))
})
test('a side keeps its name when it changes ends', async () => {
  const { h, who: [a, b] } = await hall('A', 'B'), l = lobby(h, [a, b]); h.set(a, { names: ['Night Owls', '  '] }); expect(l.setup.names).toEqual(['Night Owls', ''])
  h.start(a); expect(a.last('match')!.teams.map(t => t.name)).toEqual(['Night Owls', 'Redline']); h.stop(a)
  // The second side begins at the first end, so in the match it is the first team.
  l.broken = { map: 'foundry', mode: 0, first: 1 }; h.start(a); const { teams, who } = a.last('match')!; expect(teams).toEqual([{ name: 'Redline', crest: 1 }, { name: 'Night Owls', crest: 0 }]); expect(who.find(w => w.name === 'A')!.team).toBe(1)
  h.stop(a); h.swap(a); expect(l.setup.names).toEqual(['', 'Night Owls'])
})

test('a server that knows more goes on with what an older one wrote down', async () => {
  const { store, h, who: [a, b], run } = await hall('A', 'B'); lobby(h, [a, b]); h.start(a); run(2)
  const note = freeze(h, 'x')!.replaceAll(',"names":["",""]', ''); expect(note).not.toContain('"names":["",""]'); const next = new Hall(store, rules); next.now = h.now; next.date = () => next.now; expect(thaw(next, note, 'x')).toBe(1)
  const q = next.back(a.key, a.account)!, heard: ToClient[] = []; q.line = { send: x => { if (typeof x === 'string') heard.push(JSON.parse(x)) }, full: () => false, close() {} }; next.arrived(q)
  expect(heard.find(m => m.t === 'match')).toMatchObject({ teams: [{ name: 'Vanguard' }, { name: 'Redline' }] })
})

test('who has been in a lobby together sees the others when they are here, and asks them along without a code', async () => {
  const { h, store, come, who: [a, b, c], run } = await hall('A', 'B', 'C'), guest = known(h, 'Guest'), list = (p: Known) => mates(h, p).map(m => `${m.name} ${m.at}`)
  h.host(a); h.join(b, a.lobby!.code); h.join(guest, a.lobby!.code)
  // Nobody is asked who is here already, a guest is known to nobody, and a stranger stays one.
  expect(list(a)).toEqual([]); h.leave(b); expect(list(a)).toEqual(['B free']); expect(list(b)).toEqual(['A party']); expect(list(c)).toEqual([]); expect(list(guest)).toEqual([])
  invite(h, a, 'C'); expect(c.last('invited')).toBeUndefined(); expect(a.says()).toContain('not online')
  invite(h, a, 'B'); invite(h, a, 'B'); expect(b.heard.filter(m => m.t === 'invited')).toEqual([{ t: 'invited', by: 'A', code: a.lobby!.code, room: false }])
  h.join(b, b.last('invited')!.code); expect(b.lobby).toBe(a.lobby)
  // Without a party there is one from the first invitation on. Whoever plays or searches is left alone.
  h.leave(a); h.leave(b); h.now += 11e3; invite(h, a, 'B'); expect(b.last('invited')!.code).toBe(a.lobby!.code); expect(a.lobby!.host).toBe(a)
  h.rank(b, 'duel'); expect(list(a)).toEqual(['B queue']); h.now += 11e3; invite(h, a, 'B'); expect(a.says()).toContain('B is searching'); expect(b.heard.filter(m => m.t === 'invited').length).toBe(2)
  h.leave(b); h.quick(b, 0); expect(list(a)).toEqual(['B match']); h.leave(b)
  // Who is not here is not shown, nor whoever was sent away, nor anybody after a month.
  b.gone = h.now; expect(list(a)).toEqual([]); b.gone = 0; expect(list(a)).toEqual(['B free'])
  h.join(c, a.lobby!.code); h.kick(a, c.id); expect(list(a)).toEqual(['B free']); expect(list(c)).toEqual([])
  const d = await come('D'); h.join(d, a.lobby!.code); h.leave(d); run(1); expect(list(a)).toEqual(['D free', 'B free'])
  h.now += 31 * 86400e3; expect(store.mates.of(a.account!.id, h.date())).toEqual([])
  // The next start of the server forgets them for good.
  store.mates.met(a.account!.id, [c.account!.id], Date.now() - 31 * 86400e3); new Mates(store.db); expect(store.db.query('SELECT 1 FROM mate WHERE b = ?').all(c.account!.id)).toEqual([]); expect(store.mates.of(a.account!.id, 0)).toEqual([d.account!.id, b.account!.id])
})

test('nobody is asked in the middle of something, a third time without an answer, or by somebody they want to hear no more of', async () => {
  const { h, who: [a, b, c], run } = await hall('A', 'B', 'C'), list = (p: Known) => mates(h, p).map(m => `${m.name} ${m.at}`), got = () => b.heard.filter(m => m.t === 'invited').length, ask = () => { h.now += 11e3; const n = got(); invite(h, a, 'B'); return got() - n }
  h.host(a); h.join(b, a.lobby!.code); h.leave(b)
  // The ban of maps before a ranked match, the match itself, the seat that is kept for whoever walked out of it, and the captains' draft of a private one.
  h.rank(b, 'duel'); h.rank(c, 'duel'); run(1.1); expect(b.draft).not.toBeNull(); expect(ask()).toBe(0); run(20); expect(b.playing).toBe(true); expect(ask()).toBe(0); expect(list(a)).toEqual(['B match'])
  b.out = h.now; expect(ask()).toBe(0); b.out = 0; h.free(b); h.free(c)
  const l = lobby(h, [b, c], { best: 3, veto: true }); h.start(b); expect(l.veto).not.toBeNull(); expect(ask()).toBe(0); h.free(c); h.start(b); expect(b.playing).toBe(true); expect(ask()).toBe(0); expect(a.says()).toContain('B is in a match'); h.stop(b); h.leave(b)
  // Twice, then an hour of silence.
  expect([ask(), ask(), ask()]).toEqual([1, 1, 0]); expect(a.says()).toContain('B has not answered yet'); h.now += 3601e3; expect([ask(), ask(), ask()]).toEqual([1, 1, 0])
  // Being together again is an answer.
  h.join(b, a.lobby!.code); h.leave(b); expect(ask()).toBe(1)
  part(h, b, 'A'); expect(list(a)).toEqual([]); expect(list(b)).toEqual(['C free']); expect(ask()).toBe(0); expect(a.says()).toContain('not online'); h.join(b, a.lobby!.code); h.leave(b); expect(list(a)).toEqual(['B free']); expect(ask()).toBe(1)
})
