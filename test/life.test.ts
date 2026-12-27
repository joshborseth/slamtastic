/** A server lives, stops and crashes while people press everything: every match counts once and the right way round, and every page shows where its player is. SEED and STEPS for more of it. */
import { expect, setDefaultTimeout, test } from 'bun:test'
import { Arena, type Tracked } from '../server/arena.ts'
import { Hall } from '../server/hall.ts'
import { find, leave } from '../server/keep.ts'
import { invite, mates } from '../server/mates.ts'
import { Person } from '../server/person.ts'
import { Waits } from '../server/queue.ts'
import { Store, type Account } from '../server/store.ts'
import { PLAY_MAPS, PLAY_MODES } from '../shared/modes.ts'
import type { Result, Setup, ToClient } from '../shared/net.ts'
import { DAY, dayStart } from '../shared/ranks.ts'
import { end, rules } from './stage.ts'

setDefaultTimeout(400000)
/** Somebody's page: what it has been told on the line it has now, and the key it comes back with. */
type Page = { name: string; account: Account | null; pad: boolean; key?: string; p: Person | null; heard: ToClient[] }
const PLACES = new Set(['home', 'lobby', 'veto', 'queue', 'draft', 'match', 'result'])

test('a server that stops and crashes at any moment counts every match once, and everybody finds their place again', async () => {
  const chance = Math.random, clock = Date.now, say = console.error, arena = Arena.prototype as unknown as { tally(at: number, winner: number, film: string | null): [number, Map<Tracked, Result>] }, { tally } = arena
  let seed = Number(process.env.SEED ?? 23); const errors: string[] = []; Math.random = () => (seed = (seed * 48271) % 2147483647) / 2147483647; console.error = (...x) => { errors.push(x.map(e => (e as Error)?.stack ?? `${e}`).join(' ')) }
  try {
    const store = new Store(':memory:'), n = (k: number) => Math.floor(Math.random() * k), any = <T,>(l: readonly T[]) => l[n(l.length)]; let now = dayStart(clock()) + DAY * 1.5; Date.now = () => now
    const start = () => { const h = new Hall(store, rules); h.date = () => h.now; return Object.assign(h, { now, waits: new Waits(now) }) }; let h = start()
    const pages = await Promise.all(Array.from({ length: 24 }, async (_, i): Promise<Page> => ({ name: `P${i}`, account: i < 20 ? await store.signUp(`P${i}`, 'long enough') : null, pad: i % 5 > 0, p: null, heard: [] })))

    // What every match did to those who played it.
    const runs = new Set<string>(), due = new Map<number, number>(); let kept = 0
    arena.tally = function (this: Arena, at, winner, film) {
      const { ranked: r } = this, rating = (t: Tracked) => store.ladder.rating(t.account!.id, r!.queue, r!.input), all = [...this.all.values()], was = new Map(r && all.map(t => [t, rating(t)])), id = `${this.kind} ${this.run}`
      const [game, results] = tally.call(this, at, winner, film); if (!game) return [game, results]
      // A private one that ends in the seconds before a crash is played to its end again, for the sake of the series.
      kept++; if (this.kind === 'private') return [game, results]
      if (runs.has(id)) throw new Error(`${id} counted twice`); runs.add(id)
      for (const t of all) if (t.account) due.set(t.account.id, (due.get(t.account.id) ?? 0) + 1)
      if (r) expect(results.size).toBe(all.length)
      for (const [t, r] of results) {
        const { change, note } = r!, old = was.get(t)!, is = rating(t), won = winner === t.team && !t.left, why = `${id}: ${t.name} ${won ? 'won' : 'did not win'}, ${old.sr} to ${is.sr}, ${change}`
        if (is.played - old.played !== (note === 'again' ? 0 : 1) || (won ? change < 0 || is.rating < old.rating : (winner < 2 || t.left) && (change > 0 || is.rating > old.rating)) || (old.sr !== null && is.sr !== old.sr + change)) throw new Error(why)
      }
      return [game, results]
    }

    const hello = (g: Page) => {
      const account = g.account && store.account(g.account.id), who = h.back(g.key, account) ?? new Person(null), old = who.line
      for (const o of pages) if (o.p === who) o.p = null
      g.heard = []; const { heard } = g; Object.assign(who, { account, name: g.name, pad: g.pad, line: { send: (x: unknown) => { if (typeof x === 'string') heard.push(JSON.parse(x)) }, full: () => false, close() {} } })
      old?.close(); g.p = who; g.key = who.key; if (!h.arrived(who)) who.tell({ t: 'home' })
    }
    const code = () => any([...h.lobbies.keys()]) ?? '', setups: Partial<Setup>[] = [{ best: 1 }, { best: 3 }, { veto: true, best: 3 }, { check: true }, { check: false }, { from: { wins: [1, 0], score: [3, 2], clock: 50 } }, { limit: 1, minutes: 1 }, { watch: 0 }, { watch: 15 }]
    const queue = (p: Person) => h.rank(p, any(['duel', 'squad'] as const)), over = () => { const p = any(pages.flatMap(({ p }) => (p?.playing && p.seat >= 0 && !p.arena!.over && h.now - p.arena!.began > 61e3 ? [p] : []))); if (p) end(p, n(5), n(5)) }
    const doings: ((p: Person) => void)[] = [
      queue, queue, queue, queue, queue, over, over, over, over, p => h.quick(p, any([-1, ...PLAY_MODES])), p => h.leave(p), p => h.host(p), p => h.join(p, code()), p => h.join(p, code()), p => h.start(p, true), p => h.start(p), p => h.stop(p), p => h.room(p, !!n(2)),
      p => h.side(p, n(3)), p => h.move(p, any(pages).p?.id ?? 0, n(3)), p => h.swap(p), p => h.kick(p, any(pages).p?.id ?? 0), p => h.ready(p, !!n(3)), p => h.pause(p, !!n(2)), p => h.comeBack(p), p => h.ban(p, n(3)), p => h.ban(p, n(3)), p => h.veto(p, n(4)), p => invite(h, p, any(mates(h, p))?.name ?? ''),
      p => h.set(p, any([...setups, { mode: any(PLAY_MODES) }, { map: any(PLAY_MAPS) }])), () => { if (n(3)) store.db.run('DELETE FROM penalty') },
    ]
    for (let step = 0; step < Number(process.env.STEPS ?? 600); step++) {
      const g = any(pages)
      if (!g.p) { if (n(3)) hello(g) } else if (n(25)) any(doings)(g.p); else { g.p.line = null; h.dropped(g.p); g.p = null }
      for (const { p } of pages) if (p?.playing && n(4)) { p.there = true; p.moved = h.now }
      const secs = n(12) ? 1 : any([10, 30, 90, 200]); for (let i = 0; i < 60; i++) h.step((now += (secs * 1000) / 60))
      // It writes a note now and then. When it stops it writes one more, and when it crashes it does not.
      if (step % 40 === 20) leave(h, 'x')
      if (step % 90 === 89) { if (n(2)) leave(h, 'x'); h = start(); find(h, 'x'); for (const o of pages) o.p = null; for (const o of pages) if (n(5)) hello(o) }
      if (errors.length) throw new Error(`${step}: ${errors[0]}`)
      for (const { p, heard, name } of pages) if (p && !p.behind && !p.arena?.over) {
        const page = heard.findLast(m => PLACES.has(m.t))?.t, is = p.playing ? 'match' : p.draft ? 'draft' : p.wait ? 'queue' : p.lobby ? (p.lobby.veto ? 'veto' : 'lobby') : 'home'
        if (page !== is) throw new Error(`${step}: ${name} is in ${is}, their page in ${page}`)
      }
    }
    expect(runs.size).toBeGreaterThan(3); expect(store.db.query<{ n: number }, []>('SELECT count(*) AS n FROM game').get()!.n).toBe(kept)
    for (const [account, matches] of due) expect(store.db.query('SELECT matches FROM record WHERE account = ?').get(account)).toEqual({ matches })
  } finally { Math.random = chance; Date.now = clock; console.error = say; arena.tally = tally }
})
