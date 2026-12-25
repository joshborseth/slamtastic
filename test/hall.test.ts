/** Matches, queues and seats without a network: what happens when people drop, come back as somebody else, or a match breaks. */
import { expect, test } from 'bun:test'
import { Hall, Person, type Line } from '../server/arena.ts'
import { Store } from '../server/store.ts'
import * as L from '../shared/layout.ts'
import { tidyCamos, tidyLook } from '../shared/look.ts'
import { IDLE, readSnapshot, type ToClient } from '../shared/net.ts'

const rules = await WebAssembly.compile(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer())
/** A hall with its own clock, and people who remember what they were told. */
async function hall(...names: string[]) {
  const store = new Store(':memory:'), h = new Hall(store, rules)
  let now = Date.now()
  const come = async (name: string) => {
    const p = new Person(null), heard: ToClient[] = [], line: Line = { send: x => { if (typeof x === 'string') heard.push(JSON.parse(x)) }, full: () => false, close() {} }
    p.line = line; p.account = await store.signUp(name, 'long enough'); h.people.set(p.key, p)
    return Object.assign(p, { heard, last: <T extends ToClient['t']>(t: T) => heard.filter(m => m.t === t).at(-1) as Extract<ToClient, { t: T }> | undefined })
  }
  return { store, h, come, who: await Promise.all(names.map(come)), run: (seconds: number) => { for (let i = 0; i < seconds * 60; i++) h.step(now += 1000 / 60) } }
}
const rated = (s: Store, p: Person) => s.rating(p.account!.id, 'duel', 'pad')

test('a match that breaks goes alone: the others play on, and nobody pays for it', async () => {
  const { store, h, who: [a, b, c], run } = await hall('A', 'B', 'C')
  h.rank(a, 'duel', 'pad'); h.rank(b, 'duel', 'pad'); run(1.1); h.quick(c, 0)
  const broken = a.arena!, fine = c.arena!; expect(broken.kind).toBe('ranked')
  broken.sim.tick = () => { throw new Error('unreachable') }
  const say = console.error; console.error = () => {}; const from = fine.sim.get('tick'); run(1); console.error = say
  expect(fine.sim.get('tick') - from).toBe(60)
  expect(h.arenas.has(broken)).toBe(false); expect(a.arena).toBeNull(); expect(b.last('home')!.why).toBeTruthy()
  expect(rated(store, a).played + rated(store, b).played).toBe(0)
})

test('ranked: who comes back as somebody else, or as nobody, still pays for leaving', async () => {
  const { store, h, who: [a, b], run } = await hall('A', 'B')
  h.rank(a, 'duel', 'pad'); h.rank(b, 'duel', 'pad'); run(1.1)
  const id = a.account!.id
  h.dropped(a); expect(h.back(a.key, null)).toBeUndefined(); expect(h.back(a.key, b.account)).toBeUndefined()
  // The same account gets its seat back, also from a page that was loaded again and has no key.
  expect(h.back(a.key, a.account)).toBe(a); expect(h.back(undefined, a.account)).toBe(a)
  h.free(a); a.account = null; run(1)
  expect(store.rating(id, 'duel', 'pad')).toMatchObject({ played: 1, won: 0 }); expect(rated(store, b)).toMatchObject({ played: 1, won: 1 })
  expect((store.career(id).played[0] as { theirs: number })).toBeTruthy()
})

test('ranked: a short drop keeps the place in the queue, a long one gives it up', async () => {
  const { h, who: [a, b, c], run } = await hall('A', 'B', 'C')
  h.rank(a, 'duel', 'pad'); h.dropped(a); h.rank(b, 'duel', 'pad'); run(2); expect(b.arena).toBeNull()
  a.gone = 0; run(1.1); expect(a.arena).toBe(b.arena); expect(a.arena).not.toBeNull()
  h.rank(c, 'duel', 'pad'); h.dropped(c); run(22); expect(h.people.has(c.key)).toBe(false); expect(c.wait).toBeNull()
})

test('ranked: one account, one place, but a page that is gone does not hold it', async () => {
  const { h, who: [a, b] } = await hall('A', 'B')
  b.account = a.account; h.rank(a, 'duel', 'pad'); h.rank(b, 'duel', 'pad'); expect(b.wait).toBeNull(); expect(b.last('home')!.why).toContain('already')
  h.dropped(a); h.rank(b, 'duel', 'pad'); expect(b.wait).not.toBeNull(); expect(a.wait).toBeNull()
})

test('ranked: all results of a match are kept, or none', async () => {
  const { store, h, who: [a, b], run } = await hall('A', 'B')
  h.rank(a, 'duel', 'pad'); h.rank(b, 'duel', 'pad'); run(1.1)
  const tally = store.tally.bind(store); let n = 0
  store.tally = (...x) => { if (++n === 2) throw new Error('disk full'); tally(...x) }
  const say = console.error; console.error = () => {}; h.free(b); console.error = say
  expect(rated(store, a).played + rated(store, b).played).toBe(0); expect(a.last('result')).toBeTruthy()
})

test('who comes in while the results are up holds nobody back, and every map starts with fresh memory', async () => {
  const { h, who: [a, b, c], run } = await hall('A', 'B', 'C')
  h.quick(a, 0); h.quick(b, 0); const m = a.arena!, core = m.sim.core; expect(b.arena).toBe(m); run(1)
  ;(m as unknown as { finish(now: number): void }).finish(Date.now()); h.quick(c, 0); expect(c.arena).toBe(m)
  m.done(a); m.done(b); run(0.1); expect(c.last('match')!.map).toBe(m.place); expect(m.sim.core).not.toBe(core)
})

test('whoever loses the line comes back into the same match, also when it has ended meanwhile, and hears what still matters', async () => {
  const { h, who: [a, b], run } = await hall('A', 'B')
  h.rank(a, 'duel', 'pad'); h.rank(b, 'duel', 'pad'); run(1.1); const m = a.last('match')!, line = a.line!, got: Uint8Array[] = []
  const inner = a.arena!.sim as unknown as { seats: { pending: Uint8Array[] }[] }, note = (kind: number) => inner.seats[a.seat].pending.push(new Uint8Array([kind, ...Array(16).fill(0)]))
  // For a while nothing goes out. Afterwards nobody wants to hear old shots, but who has fallen.
  a.line = { ...line, full: () => true }; run(0.1); note(L.E_SHOT); note(L.E_KILL); run(1)
  a.line = { ...line, send: x => { if (typeof x !== 'string') got.push(x) } }; run(0.1)
  const events = got.flatMap(d => readSnapshot(d.slice().buffer as ArrayBuffer).events.map(e => e.kind)); expect(events).toContain(L.E_KILL); expect(events).not.toContain(L.E_SHOT)
  h.dropped(a); run(1); a.line = line; a.gone = 0; a.arena!.again(a); expect(a.last('match')).toMatchObject({ run: m.run, seat: m.seat })
  // The other one leaves, which ends it, and the line is gone again just then.
  h.dropped(a); h.free(b); run(5); expect(a.last('result')).toBeUndefined(); a.line = line; a.gone = 0; a.arena!.again(a)
  expect(a.last('match')!.run).toBe(m.run); expect(a.last('result')!.winner).toBe(a.seat & 1); expect(a.last('result')!.next).toBeWithin(15, 26)
})

test('whoever has walked away is sent home, however often they are shot meanwhile', async () => {
  const { h, who: [a, b], run } = await hall('A', 'B'); h.quick(a, 0); h.quick(b, 0); b.moved += 1e6
  const move = (keys: number, mx = 0) => { a.moved = 0; h.input(a, [{ seq: 1, keys, mx, my: 0, yaw: 0, pitch: 0, view: 0 }]); return a.moved > 0 }
  // What their page sends by itself while they stand there, and while they are down, is no sign of life.
  expect([0, IDLE, IDLE | L.WAIT].map(k => move(k))).toEqual([false, false, false]); expect(move(L.CROUCH)).toBe(true); expect(move(0, 1)).toBe(true)
  run(140); expect(a.arena).not.toBeNull(); run(12); expect(a.arena).toBeNull(); expect(a.last('home')!.why).toContain('away'); expect(b.arena).not.toBeNull()
})

test('many matches, vanished players and same-tick churn leave no arenas, lobbies, seats or bogus records', async () => {
  const bad = { toString: null, valueOf: null }
  expect(tidyLook({ face: bad, cloth: bad, vest: bad, hat: bad, skin: bad }).cloth).toMatch(/^#[0-9a-f]{6}$/)
  expect(tidyCamos([bad, bad]).length).toBe(7)

  const { store, h, who: [a, b], run } = await hall('SoakA', 'SoakB')
  for (let i = 0; i < 12; i++) {
    // Same-tick join/leave and vanished guest.
    const ghost = new Person(null); h.people.set(ghost.key, ghost)
    h.quick(ghost, i % 3); h.free(ghost); h.host(ghost); h.start(ghost); h.dropped(ghost)
    // Shortened private match (writes no DB rows).
    h.host(a); h.join(b, a.lobby!.code); h.set(a, { mode: i % 3, limit: 1, minutes: 1 }); h.start(a)
    ;(a.arena!.sim as unknown as { m: { f: Float32Array } }).m.f[L.Match.clock] = 0.2
    run(1); h.free(a); h.free(b)
    // Shortened ranked duel (forfeit -> writes 1 played row per account).
    h.rank(a, 'duel', 'pad'); h.rank(b, 'duel', 'pad'); run(1.1)
    h.free(i % 2 ? a : b); h.free(i % 2 ? b : a); run(0.1)
  }
  h.dropped(a); h.dropped(b); run(95)
  expect(h.arenas.size).toBe(0); expect(h.people.size).toBe(0)
  expect((h as unknown as { lobbies: Map<string, unknown> }).lobbies.size).toBe(0)
  expect((h as unknown as { queue: unknown[] }).queue.length).toBe(0)
  expect(store.career(a.account!.id).played.length).toBe(12)
  expect(store.rating(a.account!.id, 'duel', 'pad').played).toBe(12)
  store.end()
})
