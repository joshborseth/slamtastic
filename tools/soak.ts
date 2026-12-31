/** Hours of play in minutes: `bun tools/soak.ts [hours] [seed] [more maps, with commas, or -] [light]`. `light`: they walk about instead of thinking, and a match is over after two or three minutes. That finds what goes wrong between matches much sooner. Forty people play ranked alone and in parties, open matches and whole series with casters, on the real rules and through the real hall. Their lines drop, they walk out,
 *  change classes, pause, break matches off, and now and then the server is started again. After every second it is checked that each page knows where the server has it, that nothing takes longer than it can, and that everybody hears how it ended.
 *  What does not fit is said at once, and every ten minutes of play what it takes: time for a step, memory, files. */
import { mkdtempSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { EARLY, type Arena } from '../server/arena.ts'
import { Films } from '../server/films.ts'
import { Hall } from '../server/hall.ts'
import { find, leave } from '../server/keep.ts'
import { Person } from '../server/person.ts'
import { Store, type Account } from '../server/store.ts'
import { Heard, Sent } from '../shared/changes.ts'
import { READY } from '../shared/classes.ts'
import { Core } from '../shared/core.ts'
import { MODES, PLAY_MAPS, PLAY_MODES } from '../shared/modes.ts'
import { readSnapshot, type Command, type Input, type Queue, type Snapshot, type ToClient } from '../shared/net.ts'
import { Brain, Ground } from '../server/bots/brain.ts'

const [hours = 1, seed = 1] = process.argv.slice(2, 4).map(Number); const light = process.argv[5] === 'light'
for (const m of process.argv[4]?.split(',') ?? []) if (m !== '-' && !(PLAY_MAPS as readonly string[]).includes(m)) (PLAY_MAPS as unknown as string[]).push(m)
let dice = (seed * 7919) % 2147483647
/** All chance comes from the seed, also the server's own, so that what went wrong once goes wrong again. */
const luck = (Math.random = () => (dice = (dice * 48271) % 2147483647) / 2147483647), any = <T,>(l: readonly T[]) => l[Math.floor(luck() * l.length)], often = (seconds: number) => luck() * seconds < 1
const dir = mkdtempSync(join(process.env.TMP_DIR ?? tmpdir(), 'soak-')), rules = await WebAssembly.compile(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer())
const store = new Store(join(dir, 'slam.db')), films = new Films(join(dir, 'films'), 60e6)
process.on('exit', () => rmSync(dir, { recursive: true, force: true })); for (const s of ['SIGINT', 'SIGTERM'] as const) process.once(s, () => process.exit(1))
/** Whoever breaks something stands here, once for each kind. */
const wrong = new Map<string, number>(), say = (kind: string, what: string) => { const n = (wrong.get(kind) ?? 0) + 1; wrong.set(kind, n); if (n < 6) console.log(`! ${clock()} ${kind}: ${what}`) }
let hall = open(), errors = 0
const error = console.error; console.error = (...x) => { errors++; if (errors < 10) error(...x) }
function open() { const h = new Hall(store, rules); h.date = () => h.now; h.films = films; return h }
const began = hall.now, clock = () => { const s = (hall.now - began) / 1000; return `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(Math.floor(s) % 60).padStart(2, '0')}` }
const grounds = new Map<string, Ground>(), ground = (id: string) => { let g = grounds.get(id); if (!g) grounds.set(id, (g = new Ground(Core.now(rules), id))); return g }

/** As what each match was written down. */
const written = new Map<number, number>()
type Part = { kind: 'ranked'; queue: Queue; input: Input } | { kind: 'open' } | { kind: 'room' }
type At = 'home' | 'queue' | 'draft' | 'lobby' | 'veto' | 'match'
/** A page, as far as it matters here: it believes what it is told, and nothing else. */
class Page {
  p!: Person; at: At = 'home'; since = hall.now; began = 0; info: Extract<ToClient, { t: 'match' }> | null = null; last: Snapshot | null = null; brain: Brain | null = null; heard = new Heard(); sent = new Sent()
  key: string | undefined; back = 0; wait = 0; ended = false; results = 0; draws = 0; matches = 0; room: Extract<ToClient, { t: 'lobby' }>['lobby'] | null = null; veto: Extract<ToClient, { t: 'veto' }>['veto'] | null = null; paused = false; cmd: Command | null = null; news = 0; /** They were not there for a while, and may have missed something. */ away = false; /** What they heard last. With a star: behind time. */ private past: string[] = []
  constructor(readonly name: string, readonly account: Account | null, readonly part: Part, readonly mates: number) { this.come() }
  /** What main.ts does with a new line. */
  come() {
    const who = hall.back(this.key, this.account) ?? new Person(null); who.account = this.account; who.name = this.name; who.load = any(READY); who.pad = this.part.kind !== 'ranked' || this.part.input === 'pad'
    this.p = who; this.heard = new Heard(); const sent = (this.sent = new Sent()), was = this.key, line = { send: (x: string | Uint8Array) => { if (this.p.line === line) typeof x === 'string' ? this.told(JSON.parse(x) as ToClient) : light ? (this.news = hall.now) : this.shown(sent.pack(x)) }, full: () => false, close() {} }
    who.line = line; this.key = who.key; this.back = 0; this.away = true; if (!hall.arrived(who) && was) who.tell({ t: 'home' })
  }
  lose(ms: number) { this.past.push(`${clock()} (gone for ${ms / 1000} s)`); this.p.line = null; hall.dropped(this.p); this.back = hall.now + ms }
  private go(at: At) { if (this.at !== at) { this.at = at; this.since = hall.now } }
  private told(m: ToClient) {
    this.past.push(`${clock()} ${m.t}${m.t === 'match' ? ` ${m.run}` : ''}${this.p.behind ? '*' : ''}`); if (this.past.length > 14) this.past.shift()
    if (m.t === 'home') { this.go('home'); this.info = null; this.room = null } else if (m.t === 'queue') { this.go('queue'); this.info = null } else if (m.t === 'draft') { this.go('draft'); this.info = null }
    else if (m.t === 'lobby') { this.go('lobby'); this.info = null; this.room = m.lobby } else if (m.t === 'veto') { this.go('veto'); this.info = null; this.veto = m.veto }
    else if (m.t === 'match') {
      if (this.info?.run !== m.run) { if (this.info && this.at === 'match' && !this.info.warm && !this.ended && !this.away && !this.p.arena?.warm && (this.info.kind !== 'casual' || hall.now - this.began >= EARLY)) say('no result', `${this.name} went from ${this.info.kind} ${this.info.run} to ${m.run} after ${Math.round((hall.now - this.began) / 1000)} s without hearing how it ended`); this.began = hall.now; this.matches++; this.ended = false; this.last = null; this.brain = null }
      this.go('match'); this.info = m; this.paused = false; this.news = hall.now; this.away = false
    } else if (m.t === 'result') { if (!this.info) return say('out of place', `${this.name} hears a result outside of a match: ${this.past.join(', ')}`); if (this.ended) return; this.ended = true; this.results++; const { run, kind } = this.info!; if (m.game && kind !== 'private') { const was = written.get(run); if (was !== undefined && was !== m.game) say('twice', `${kind} ${run} is written down as ${was} and as ${m.game}`); written.set(run, m.game) } if (m.winner > 1) this.draws++ } else if (m.t === 'pause') this.paused = !!m.pause?.on
    if ((m.t === 'home' || m.t === 'say') && m.wait) this.wait = hall.now + m.wait * 1000
  }
  private shown(d: Uint8Array) { this.last = readSnapshot(this.heard.read(d.slice())); this.news = hall.now }
  /** Moves of this step. Thinking is dear, so they do it every other step. */
  move(step: number) {
    const { info, last } = this; if (!this.p.line || !info || !last && !light || info.seat < 0) return
    if (light) { if (step % 30 === 0) hall.input(this.p, [(this.cmd = { seq: (this.cmd?.seq ?? 0) + 30, keys: 0, mx: 0, my: 1, yaw: luck() * 6, pitch: 0, view: 0 })]); return }
    const brain = (this.brain ??= new Brain(this.name, ground(info.map), 0.4 + luck() * 0.5)); if (!this.cmd || !(step & 1)) this.cmd = brain.think(last!, info); else this.cmd = { ...this.cmd, seq: this.cmd.seq + 1 }
    hall.input(this.p, [this.cmd])
  }
  /** What they feel like, once a second. */
  live() {
    if (this.back) { if (hall.now >= this.back) this.come(); return }
    const { p, part } = this, long = (hall.now - this.since) / 1000, lead = this.mates === 0
    if (often(500)) return this.lose(1000 * any([0.3, 0.3, 2, 5, 14, 25, 60, 200, 400]))
    if (this.at === 'match') {
      if (this.ended) { if (often(6)) hall.ready(p, true); return }
      if (often(90)) { p.load = any(READY); p.arena?.arm(p); return }
      if (often(part.kind === 'open' ? 600 : 5000)) return hall.leave(p)
      if (part.kind === 'room' && often(700)) hall.pause(p, true); if (part.kind === 'room' && this.paused && often(20)) hall.pause(p, false)
      if (part.kind === 'room' && lead && often(1200)) hall.stop(p)
      return
    }
    if (this.at === 'draft') { if (often(6)) hall.ban(p, Math.floor(luck() * 3)); if (often(800)) hall.leave(p); return }
    if (this.at === 'veto') { const v = this.veto!, t = v.turns[v.at]; if (t && v.captains[t.team] === v.you && often(5)) hall.veto(p, Math.floor(luck() * (t.what === 'end' ? 2 : v.maps.length))); return }
    if (this.at === 'queue') { if (often(1500)) hall.leave(p); return }
    if (long < 3 || !often(5)) return
    // Somebody whose seat is still kept goes back into it more often than not.
    if (p.out && luck() < 0.7) return hall.comeBack(p)
    if (part.kind === 'open') return hall.quick(p, luck() < 0.5 ? -1 : any(PLAY_MODES))
    // Friends come together before they do anything else.
    const boss = lead ? this : pages[pages.indexOf(this) - this.mates], size = pages.filter((o, i) => o.part === part && i - o.mates === pages.indexOf(boss)).length
    if (size > 1 && !lead) { if (this.at === 'home' && boss.room && boss.p.lobby) hall.join(p, boss.p.lobby.code); else if (this.at === 'lobby' && this.room?.check && often(2)) hall.ready(p, true); else if (this.at === 'lobby' && boss.p.lobby !== p.lobby) hall.leave(p); return }
    if (size > 1 && !p.lobby) return hall.host(p)
    if (p.lobby && p.lobby.people.size < size && long < 60 && !often(20)) return
    if (part.kind === 'ranked') { if (hall.now > this.wait) hall.rank(p, part.queue); return }
    if (this.at !== 'lobby') return
    if (p.lobby!.arena || !luck()) return
    if (!p.lobby!.broken && !p.lobby!.following()) hall.set(p, any([{ best: 5, veto: true, check: true, watch: 0 }, { best: 3, veto: false, check: false, watch: 15 }, { best: 1, mode: any(PLAY_MODES), map: any(PLAY_MAPS), watch: 0 }, { best: 1, mode: any(PLAY_MODES), from: { wins: [0, 0], score: [2, 1], clock: 40 } }]))
    hall.start(p, luck() < 0.3)
  }
}
const pages: Page[] = [], account = async (n: string) => (await store.signUp(n, 'long enough'))!
const squad = { kind: 'ranked', queue: 'squad', input: 'pad' } as const, duel = { kind: 'ranked', queue: 'duel', input: 'mouse' } as const, big = { kind: 'room' } as const, free = { kind: 'open' } as const
// Parties of four, three, two, and people alone. `mates` is how many of their friends stand before them.
for (const n of [4, 3, 2, 2, 1, 1, 1, 1, 1, 1]) { const part = { ...squad }; for (let i = 0; i < n; i++) pages.push(new Page(`Squad ${pages.length}`, await account(`Squad ${pages.length}`), part, i)) }
for (let i = 0; i < 4; i++) pages.push(new Page(`Duel ${i}`, await account(`Duel ${i}`), duel, 0))
for (let i = 0; i < 10; i++) pages.push(new Page(`Room ${i}`, i % 3 ? null : await account(`Room ${i}`), big, i))
for (let i = 0; i < 9; i++) pages.push(new Page(`Open ${i}`, null, free, 0))

/** Every match that was seen: how long it has been going, and what became of it. */
const seen = new Map<number, { a: Arena; since: number; told: boolean }>(), ends = new Map<string, number[]>(), maps = new Map<string, number>()
function look() {
  for (const a of hall.arenas) {
    let s = seen.get(a.run); if (!s) seen.set(a.run, (s = { a, since: a.began, told: false })); const age = (hall.now - a.began) / 1000
    // The winner everybody was told: the rules know none when a side walked out or the match was cut short.
    if (a.warm || a.over || !a.run) { if (a.over && !a.warm && !s.told && Number.isFinite(a.over)) { s.told = true; maps.set(a.setup.map, (maps.get(a.setup.map) ?? 0) + 1); const k = MODES[a.setup.mode].short, w = [...(a as unknown as { ends: Map<unknown, { winner: number }> }).ends.values()][0]?.winner ?? a.sim.get('winner'); (ends.get(k) ?? ends.set(k, [0, 0, 0, 0]).get(k)!)[w < 2 ? w : 2]++; ends.get(k)![3] = Math.max(ends.get(k)![3], age) } continue }
    // Two pauses and one of the host, that is all a match can stand still.
    if (age > 2400 && !s.told) { s.told = true; say('endless', `${a.kind} ${MODES[a.setup.mode].name} on ${a.place} has gone for ${Math.round(age / 60)} minutes, ${a.sim.get('score_a')} to ${a.sim.get('score_b')} of ${a.setup.limit}, phase ${a.sim.get('phase')}, clock ${a.sim.get('clock').toFixed(0)}, people ${a.people.size}`) }
  }
  for (const [run, s] of seen) if (!hall.arenas.has(s.a) || s.a.run !== run) seen.delete(run)
  for (const o of pages) {
    const { p } = o; if (o.back) continue
    const is: At = p.behind && !p.arena ? o.at : p.playing ? 'match' : p.wait ? 'queue' : p.draft ? 'draft' : p.lobby ? (p.lobby.veto ? 'veto' : 'lobby') : 'home'
    if (is !== o.at && !p.behind) say(`page ${o.at}, server ${is}`, `${o.name} (${o.part.kind})`)
    if (o.at === 'match' && o.info && !p.behind && p.arena && o.info.run !== p.arena.run) say('other match', `${o.name} sees ${o.info.run} and is in ${p.arena.run}`)
    if (o.at === 'match' && !p.behind && hall.now - o.news > 3000) say('no news', `${o.name} has heard nothing of ${p.arena?.kind} ${p.arena?.run} for ${Math.round((hall.now - o.news) / 1000)} s, over ${p.arena?.over}, out ${p.out}`), o.lose(200)
    const most = { home: 3000, queue: 2400, draft: 60, lobby: 1500, veto: 260, match: 1e9 }[o.at], t = (hall.now - o.since) / 1000
    // Ranked is closed to one of the party for a while: they wait for that.
    if (o.at === 'lobby' && [...o.p.lobby?.people.keys() ?? []].some(x => x.account && store.ladder.waits(x.account.id, hall.now))) o.since = hall.now
    if (t > most) { say(`long in ${o.at}`, `${o.name} for ${Math.round(t)} s, waits ${hall.waits.people.length}`); o.since = hall.now }
  }
}
/** The server stops and is started again, as main.ts does it, or it dies and only has its last note. */
function restart() {
  const dies = luck() < 0.5, was = hall; if (!dies) leave(hall, 'x'); const n = [...hall.arenas].filter(a => a.people.size && (!a.over || a.after)).length
  hall = open(); hall.now = was.now + 3000; const got = find(hall, luck() < 0.7 ? 'x' : 'y'); if (!dies && got !== n) say('restart', `${got} of ${n} matches came back`)
  for (const o of pages) if (!o.back) o.back = hall.now + 1000 * any([0.2, 0.5, 1, 3, 8]); seen.clear(); console.log(`  ${clock()} ${dies ? 'died' : 'stopped'} with ${n} matches, goes on with ${got}`)
}
const size = (f: string) => { try { return statSync(join(dir, f)).size } catch { return 0 } }
const t0 = performance.now(); let step = 0, took: number[] = []
function report() {
  const l = took.sort((a, b) => a - b); Bun.gc(true); const m = process.memoryUsage(), mb = (n: number) => (n / 1e6).toFixed(0), rows = store.db.query<{ n: number }, []>('SELECT count(*) AS n FROM game').get()!.n
  console.log(`${clock()} (${((performance.now() - t0) / 60e3).toFixed(1)} min) step p50 ${l[l.length >> 1]?.toFixed(2)} p99 ${l[Math.floor(l.length * 0.99)]?.toFixed(2)} max ${l.at(-1)?.toFixed(0)} ms | rss ${mb(m.rss)} heap ${mb(m.heapUsed)} ext ${mb(m.external)} MB | db ${mb(size('slam.db'))} wal ${mb(size('slam.db-wal'))} films ${mb(films.size)} MB | games ${rows} | now ${hall.people.size} people ${hall.arenas.size} matches ${hall.lobbies.size} lobbies ${hall.waits.people.length} waiting | results ${pages.reduce((n, o) => n + o.results, 0)} errors ${errors}`); took = []
}
for (let n = 1, all = hours * 3600; n <= all; n++) {
  for (let i = 0; i < 60; i++) { step++; for (const o of pages) o.move(step); const t = performance.now(); hall.step(hall.now + 1000 / 60); took.push(performance.now() - t) }
  for (const o of pages) o.live(); look()
  if (light) for (const a of [...hall.arenas]) if (!a.over && !a.warm && a.run && often(150)) (a as unknown as { finish(now: number, winner: number): void }).finish(hall.now, luck() < 0.5 ? 0 : 1)
  if (n % 15 === 0) leave(hall, 'x'); if (often(1500)) restart()
  if (n % 600 === 0) { report(); await Bun.sleep(20) } else if (n % 5 === 0) await Bun.sleep(0)
}
console.log(`Ends by mode (Vanguard, Redline, nobody, longest in s): ${[...ends].map(([k, v]) => `${k} ${v.map(Math.round).join(' ')}`).join(' | ')}. By map: ${[...maps].map(([k, v]) => `${k} ${v}`).join(', ')}`)
for (const o of pages) if (!o.back) o.lose(1e9)
hall.now += 400e3; for (let i = 0; i < 200; i++) hall.step(hall.now + 1000 / 60)
console.log(`Left over once everybody has gone: ${hall.people.size} people, ${hall.arenas.size} matches, ${hall.lobbies.size} lobbies, ${hall.drafts.size} drafts, ${hall.waits.people.length} waiting`)
console.log(wrong.size ? `What did not fit: ${[...wrong].map(([k, n]) => `${k} ${n}`).join(', ')}` : 'Everything fits.')
await films.end(); store.end(); rmSync(dir, { recursive: true, force: true }); process.exit(wrong.size || errors ? 1 : 0)
