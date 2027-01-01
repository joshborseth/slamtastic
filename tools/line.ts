/** Whole matches of eight test players over lines of every kind, in a clock of their own, so a minute of play takes seconds and comes out the same each time.
 *  The parts are the real ones: the server's rules and queues, the page's own prediction, clock and walk of the others. Only the picture is missing.
 *  bun tools/line.ts [maps] [seconds] [matches on each] [mode]   prints what each kind of line does to a fight. `BAD=1` takes the lines of a full train instead of good ones. */
import { armed } from '../shared/classes.ts'
import { Clock } from '../client/match/clock.ts'
import { Hits } from '../client/match/hits.ts'
import { Own } from '../client/match/own.ts'
import { Rules } from '../client/match/rules.ts'
import { Self } from '../client/match/self.ts'
import { around, Walk } from '../client/match/walk.ts'
import { Heard, Sent } from '../shared/changes.ts'
import { Core } from '../shared/core.ts'
import { anyKit } from '../shared/kits.ts'
import * as L from '../shared/layout.ts'
import { MAINS } from '../shared/modes.ts'
import { packCommands, readCommands, readSnapshot, TICK, type Command, type Happening, type Seen, type Snapshot } from '../shared/net.ts'
import { Sim } from '../shared/sim.ts'
import { Builder, type GameMap } from '../shared/map.ts'
import { Brain, type Ground } from '../server/bots/brain.ts'
import { groundOf } from '../server/bots/grounds.ts'

const P = L.Player, M = L.Match, NAMES = ['Marrow', 'Teller', 'Bishop', 'Okafor', 'Lind', 'Vasquez', 'Pike', 'Sable']
/** There and back in ms, what is added at random, and the share of packets that get lost and have to be sent again. */
export type Kind = { trip: number; jitter: number; loss: number }
export const BAD: Kind[] = [{ trip: 30, jitter: 8, loss: 0.02 }, { trip: 60, jitter: 15, loss: 0.02 }, { trip: 100, jitter: 25, loss: 0.03 }, { trip: 150, jitter: 40, loss: 0.05 }]
export const KINDS: Kind[] = process.env.BAD ? BAD : [{ trip: 20, jitter: 2, loss: 0.001 }, { trip: 60, jitter: 6, loss: 0.003 }, { trip: 100, jitter: 12, loss: 0.005 }, { trip: 150, jitter: 20, loss: 0.01 }]
/** One way of a line that keeps its order, as all lines of a browser do: what is lost comes a round trip later, and everything behind it waits. */
export class Way<T> {
  private queue: { at: number; what: T }[] = []; private last = 0; stalled = 0
  constructor(private kind: Kind, private rnd: () => number) {}
  put(now: number, what: T) {
    const { trip, jitter, loss } = this.kind
    this.last = Math.max(this.last, this.stalled, now + trip / 2 + this.rnd() ** 2 * jitter * 2 + (this.rnd() < loss ? trip + 50 : 0)); this.queue.push({ at: this.last, what })
  }
  *out(now: number) { while (this.queue.length && this.queue[0].at <= now) yield this.queue.shift()!.what }
  /** Nothing gets through until then. */
  stall(until: number) { this.stalled = until; for (const q of this.queue) q.at = Math.max(q.at, until); this.last = Math.max(this.last, until) }
}
/** The share `k` of all numbers lies below this one. */
export const upTo = (l: number[], k: number) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * k))] : 0 }
const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / Math.max(1, l.length)

/** After so many ms without a word the page makes a new line. */
const NEW = 2500
type Frame = { now: number; me: number[]; them: number[][] }
/** What one player went through. */
export class Told {
  /** Metres the server moved us by, each time; the same for a blast or a stun of somebody else, which no page can know ahead, and for one of our own; milliseconds others are behind; ms since we were last in the killer's sight; ms a shot looked back;
   *  ms between standing somewhere on our own screen and hearing there that we were hit just then. */
  pulls: number[] = []; blown: number[] = []; mine: number[] = []; behind: number[] = []; cover: number[] = []; back: number[] = []; late: number[] = []
  /** Bodies hit on the shooter's screen, those the server did not count, and why; hits the screen did not show. */
  hits = 0; lost = 0; dead = 0; far = 0; gift = 0
  /** Frames in which somebody ran, and those in which they went at another speed than their legs; leaps of more than a hand; frames without news. */
  run = 0; slid = 0; leaps = 0; dry = 0; frames = 0
  down = 0; up = 0; shots = 0; kills = 0; queue: number[] = []
}
const H = L.Hit
/** One player's page, without the picture. */
export class Page {
  private own: Own; private hits: Hits; readonly clock = new Clock(); readonly self: Self; readonly told = new Told(); readonly rules: Rules; snaps: Snapshot[] = []; last: Snapshot | null = null
  up: Way<ArrayBuffer>; down: Way<Uint8Array>; sent = new Sent(); private heard = new Heard(); /** Until when no line of ours holds. */ private dead = 0
  /** Where the others stand in the picture right now. */
  readonly shown = new Map<number, { x: number; y: number; z: number; h: number; s: Seen }>(); private walks = new Map<number, Walk>(); private film: Frame[] = []; private news: Happening[] = []
  /** Whom each of our shots met on our screen, by command. */
  readonly met = new Map<number, Set<number>>(); /** When we made each move, and when we stood where we were hit. */ readonly made = new Map<number, number>(); readonly struck: { tick: number; at: number }[] = []; next = 0; then = 0; /** When the last news came. */ private heardAt = 0; brain: { think(s: Snapshot, i: { mode: number; map: string; seat: number; warm: boolean }): Command }; private cmd: Command | null = null; private seq = 0
  constructor(readonly seat: number, readonly kind: Kind, readonly fps: number, core: Core, readonly map: GameMap, brain: Page['brain'], readonly mode: number, private rnd: () => number) {
    this.up = new Way(kind, rnd); this.down = new Way(kind, rnd); this.rules = new Rules(core, map); this.brain = brain
    const page = this, input = { turn() {}, body: {}, urgent: false, keys: () => page.think().keys, get mx() { return page.cmd!.mx }, get my() { return page.cmd!.my }, get yaw() { return page.cmd!.yaw }, get pitch() { return page.cmd!.pitch } }
    const link = { get stuck() { return page.then - page.heardAt > 1000 }, commands: (list: Command[]) => { if (this.dead && page.then - page.heardAt > NEW) return false; const b = packCommands(list); this.told.up += b.byteLength; for (const c of list) this.made.set(c.seq, page.then); this.up.put(page.then, b); return true } }
    const game = { rules: this.rules, input, link, me: seat, hits: null as unknown as Hits, things: { own: null as unknown as Own }, news: { shown() {}, struck() {} }, calls: { struck() {}, blocked() {} }, snaps: this.snaps, get still() { return page.still }, get alive() { return page.rules.own.u[P.alive] === 1 }, get team() { return page.rules.own.u[P.team] }, get tick() { return page.clock.tick }, get last() { return page.last }, held: (seq: number) => page.clock.held(seq), get over() { return page.last?.match[M.phase] === 3 } }
    this.own = game.things.own = new Own(game as never); this.hits = game.hits = new Hits(game as never); this.self = new Self(game as never); (this.self as unknown as { did(o: number): void }).did = o => this.did(o)
  }
  /** When somebody was last thrown or stunned, and whether by their own hand. */
  private blew = -99; private blewUs = false; felt = 0; /** The match stands still, as the server has told us. */ still = false
  private think() {
    const s = this.last!, seen = s.seen.map(x => { const v = this.shown.get(x.seat); return v && x.seat !== this.seat ? { ...x, x: v.x, y: v.y, z: v.z } : x }), events = this.news.splice(0)
    return (this.cmd = this.brain.think({ ...s, own: this.rules.own.u.slice(), seen, events, ack: this.seq++ }, { mode: this.mode, map: this.map.id, seat: this.seat, warm: false }))
  }
  private did(o: number) {
    const u = this.rules.ev.u, f = this.rules.ev.f
    if (u[o] === L.E_THROW || u[o] === L.E_TOSS) Object.assign(this.self, u[o] === L.E_THROW ? { threw: u[o + 2] } : { left: u[o + 2] ? 'pass' : 'toss' })
    if (u[o] === L.E_SHOT) this.told.shots++
    if (u[o] !== L.E_HIT) return
    const seq = this.rules.own.u[P.seq]; this.hits.guess(seq, u[o + 2], u[o + 3], f[o + 4], f[o + 5], f[o + 6], f[o + 7])
    let l = this.met.get(seq); if (!l) this.met.set(seq, (l = new Set())); l.add(u[o + 2])
  }
  /** Nothing gets through for so long, neither way. Longer than the page waits it makes a new line, and what was on the old one is lost (client/link.ts). */
  stall(ms: number) { const till = this.then + ms, old = ms < NEW ? till : Infinity; this.up.stall(old); this.down.stall(old); if (ms >= NEW) this.dead = till }
  /** Whether the server has a line to us. */
  get open() { return !this.dead }
  /** What the line brings, in its order. */
  listen(now: number) {
    if (this.dead) { if (now < this.dead) return; this.dead = 0; this.up = new Way(this.kind, this.rnd); this.down = new Way(this.kind, this.rnd); this.sent = new Sent(); this.heard = new Heard() }
    for (const d of this.down.out(now)) {
      this.told.down += d.length; this.heardAt = now
      const s = readSnapshot(this.heard.read(d)), first = !this.last, f = this.rules.own.f, was = [f[P.x], f[P.y], f[P.z]], lived = this.rules.own.u[P.alive]
      this.clock.heard(s, now / 1000); for (const e of s.events) if (e.kind === L.E_BLAST || (e.kind === L.E_DAZE && e.b === this.seat)) { this.blewUs = e.a === this.seat; this.blew = s.tick; if (this.blewUs) this.felt++ }
      if (this.last && s.tick <= this.last.tick) this.snaps.length = 0
      this.last = s; this.snaps.push(s); if (this.snaps.length > 50) this.snaps.shift()
      if (this.self.take(s, first)) this.self.back()
      else if (lived && this.rules.own.u[P.alive] && !s.events.some(e => e.kind === L.E_SPAWN && e.a === this.seat)) { const by = Math.hypot(f[P.x] - was[0], f[P.y] - was[1], f[P.z] - was[2]); if (by > 0.01) (this.blew < s.tick - 20 ? this.told.pulls : this.blewUs ? this.told.mine : this.told.blown).push(by) }
      this.hits.settle(s); this.own.heard(s); this.news.push(...s.events)
      for (const e of s.events) if (e.kind === L.E_HIT && e.b === this.seat && e.a !== e.b) { this.hit?.(this.hidden(now, e.a)); while (this.struck.length && this.struck[0].tick < s.tick) this.struck.shift(); if (this.struck[0]?.tick === s.tick) this.told.late.push(now - this.struck.shift()!.at) }
      for (const e of s.events) if (e.kind === L.E_KILL && e.b === this.seat && e.a !== e.b && e.v < 7) this.told.cover.push(this.hidden(now, e.a))
    }
  }
  /** Told of each hit we take, and how long our screen had shown us safe from it. */
  hit?: (ms: number) => void
  /** For how many ms our own screen had shown us out of the killer's sight when it told us that we were dead. */
  private hidden(now: number, by: number) {
    for (const x of [...this.film].reverse()) {
      const k = x.them[by]; if (!k) return 0
      for (const y of [x.me[3] - 0.2, x.me[3] * 0.6, x.me[3] * 0.25]) if (this.free([k[0], k[1] + k[3] - 0.14, k[2]], [x.me[0], x.me[1] + y, x.me[2]])) return x === this.film.at(-1) ? 0 : now - x.now
    }
    return 0
  }
  private free(a: number[], b: number[]) { const d = b.map((v, i) => v - a[i]), l = Math.hypot(...d), r = this.rules as unknown as { w: { at: number; count: number }; hit: { at: number; f: Float32Array; u: Uint32Array }; core: Core }; r.core.call.slam_cast(r.w.at, r.w.count, a[0], a[1], a[2], d[0] / l, d[1] / l, d[2] / l, l, L.THIN | L.CLIP, r.hit.at, 1); return !r.hit.u[H.hit] || r.hit.f[H.t] >= l - 0.01 }
  frame(now: number) {
    const dt = Math.min(0.1, (now - this.then) / 1000), t = this.told; this.then = now; this.next = now + (1000 / this.fps) * (0.92 + 0.16 * this.rnd()) + (this.rnd() < 0.004 ? 25 : 0)
    if (!this.last) return
    const was = this.clock.tick; this.clock.frame(now / 1000, dt); if (this.clock.tick < was - 1e-6) t.leaps += 100
    t.frames++; t.behind.push(now - (this.clock.tick - 1) * TICK * 1000)
    const [a, b, k, over] = around(this.snaps, this.clock.tick); if (over) t.dry++
    for (const s of b.seen) {
      if (s.seat === this.seat) continue
      const p = a.seen.find(x => x.seat === s.seat) ?? s; let w = this.walks.get(s.seat); if (!w) this.walks.set(s.seat, (w = new Walk()))
      const old = this.shown.get(s.seat), at = w.go(p, s, k, over, dt, this.rules.cast), x = { x: at.x, y: at.y, z: at.z, h: p.h + (s.h - p.h) * k, s }
      // Whether the body goes the way its legs do. Who has just come back or fallen is somewhere else.
      if (old && old.s.alive && s.alive && p.alive && Math.abs(old.x - x.x) + Math.abs(old.z - x.z) < 4) {
        const vx = (p.vx + s.vx) / 2, vz = (p.vz + s.vz) / 2, off = Math.hypot(x.x - old.x - vx * dt, x.z - old.z - vz * dt)
        if (Math.hypot(vx, vz) > 2) { t.run++; if (off / dt > 2) t.slid++ } if (off > 0.12) t.leaps++
      }
      this.shown.set(s.seat, x)
    }
    this.self.frame(dt)
    const f = this.rules.own.f, them: number[][] = []; for (const [seat, v] of this.shown) them[seat] = [v.x, v.y, v.z, v.h]
    if (this.rules.own.u[P.alive]) { this.film.push({ now, me: [f[P.x], f[P.y], f[P.z], f[P.height]], them }); if (this.film.length > 200) this.film.shift() }
  }
}

export type Table = { sim: Sim; pages: Page[]; now: number; run(ms: number): void }
/** Eight pages at one match. `kinds` are dealt out in pairs, one for each side. */
export function table(rules: WebAssembly.Module, ground: { map: GameMap }, mode: number, kinds: readonly Kind[] = KINDS, seed = 1, brains = NAMES.map((n): Page['brain'] => new Brain(n, ground as Ground))): Table {
  let dice = seed * 7919 + 1; const rnd = () => (dice = (dice * 48271) % 2147483647) / 2147483647
  const sim = new Sim(Core.now(rules), ground.map), FPS = [144, 60, 90, 120], pages = brains.map((b, i) => new Page(i, kinds[(i >> 1) % kinds.length], FPS[(i * 3) % 4], Core.now(rules), ground.map, b, mode, rnd))
  // The kits have dice of their own: the luck of the lines must not hang on them.
  let deal = seed * 6007 + 1; const kits = () => (deal = (deal * 48271) % 2147483647) / 2147483647
  brains.forEach((_, i) => { const gun = MAINS[(i * 5 + (i >> 1)) % MAINS.length]; sim.sit(i, i & 1, armed(gun, anyKit(gun, kits)), false) }); sim.start(mode, 1e6, 6000, 7 + seed)
  // Every command as the server runs it, with what came of it.
  const inner = sim as unknown as { drive(seat: number, c: Command, guess?: boolean): void; log: { u: Uint32Array }; ev: { u: Uint32Array } }, drive = inner.drive.bind(sim), done = new Set<string>(), stood: number[][] = []
  inner.drive = (seat, c, guess) => {
    if (guess) return drive(seat, c, true)
    const n = inner.log.u[0], alive = Array.from({ length: 8 }, (_, i) => sim.player(i, 'alive')), t = pages[seat].told, fire = sim.player(seat, 'ammo_a') + sim.player(seat, 'ammo_b'); drive(seat, c)
    const hit = new Set<number>(), screen = pages[seat].met.get(c.seq), u = inner.ev.u
    for (let k = n; k < inner.log.u[0]; k++) { const o = k * L.EventWords; if (u[o] === L.E_HIT && u[o + 1] === seat) { hit.add(u[o + 2]); pages[u[o + 2]].struck.push({ tick: sim.get('tick') + 1, at: stood[Math.max(Math.floor(c.view), sim.get('tick') - 26) % 512]?.[u[o + 2]] ?? me.now }) } if (u[o] === L.E_KILL && u[o + 1] === seat) t.kills++ }
    if (done.has(`${seat} ${c.seq}`)) return
    if (fire !== sim.player(seat, 'ammo_a') + sim.player(seat, 'ammo_b')) t.back.push((sim.get('tick') + 1 - c.view) * TICK * 1000)
    if (!screen && !hit.size) return
    done.add(`${seat} ${c.seq}`); pages[seat].met.delete(c.seq)
    for (const j of screen ?? []) { t.hits++; if (hit.has(j)) continue; if (!alive[seat] || !alive[j]) t.dead++; else if (sim.get('tick') + 1 - c.view > 26) t.far++; else t.lost++ }
    for (const j of hit) if (!screen?.has(j)) t.gift++
  }
  let due = 0
  const me: Table = {
    sim, pages, now: 0,
    run(ms) {
      for (const end = me.now + ms; me.now < end; me.now++) {
        const { now } = me
        for (const p of pages) { for (const b of p.up.out(now)) sim.input(p.seat, readCommands(b)!); p.listen(now) }
        // The server wakes up a little late now and then.
        if (now >= due + (due % 7 < 1 ? 2 : 0)) { due += 1000 / 60; sim.tick(); stood[sim.get('tick') % 512] = pages.map((p, i) => { const s = sim.seats[i]!; return (p.made.get(s.last.seq) ?? now) + (s.owed * 1000) / 60 }); for (const [i, d] of sim.news(i => pages[i].open)) { pages[i].told.queue.push((sim.seats[i]?.cmds.length ?? 0)); pages[i].down.put(now, pages[i].sent.pack(d)) } }
        for (const p of pages) if (now >= p.next) p.frame(now)
      }
    },
  }
  return me
}

/** Somebody runs out from behind a wall and back again and again, and somebody else shoots at whatever of them is on the screen. For each hit: for how many ms
 *  the runner's own screen had shown them safe behind the wall. And how many of the hits on the shooter's screen the server did not count. */
export function peek(rules: WebAssembly.Module, shooter: Kind, runner: Kind, seconds = 40, seed = 1) {
  const b = new Builder(); b.box('concrete', -20, -1, -20, 20, 0, 20).box('concrete', 0, 0, -2, 9, 3, -1.6).spawn(0, 0, 12, 0).spawn(1, 1.5, -4, 0).spot(2, 0, [15, 1, 15], [1, 1, 1])
  const map: GameMap = { id: 'peek', name: '', place: '', sky: 'dawn', sun: [0.5, 0.5, 0.5], sunColor: [1, 1, 1], skyPower: 1, haze: 0, hazeFar: 300, exposure: 1, bounds: [-20, -20, 20, 20], zones: [''], sites: ['A', 'B'], solids: b.solids, props: [], lights: [], spots: b.spots, signs: [] }
  const safe: number[] = []; let out = false, turn = 0
  const own = (s: Snapshot) => new Float32Array(s.own.buffer), move = (s: Snapshot, keys: number, mx: number, yaw: number, pitch: number): Command => ({ seq: s.ack + 1, keys, mx, my: 0, yaw, pitch, view: s.tick })
  const t = table(rules, { map }, L.M_ZONE, [shooter], seed, [
    { think(s) { const f = own(s), o = s.seen.find(x => x.seat === 1), eye = f[P.y] + f[P.height] - L.EYE; if (!o) return move(s, 0, 0, 0, 0); const dx = o.x - f[P.x], dy = o.y + 1.15 - eye, dz = o.z - f[P.z]; return move(s, L.ADS | (o.x < 0.6 ? L.FIRE : 0), 0, Math.atan2(-dx, -dz) - f[P.kick_y], Math.atan2(dy, Math.hypot(dx, dz)) - f[P.kick_p]) } },
    // In cover for somewhat over half a second, out for as long as it takes to be seen.
    { think(s) { const x = own(s)[P.x]; if (out && x < -1.8) out = false; else if (!out && x > 1.8 && ++turn > 45) { out = true; turn = 0 } return move(s, 0, out ? -1 : x < 2 ? 1 : 0, 0, 0) } },
  ])
  const [a, r] = t.pages, inner = t.sim as unknown as { ps: { f: Float32Array; u: Uint32Array } }; (r as { kind: Kind }).kind = runner; (r as { up: unknown }).up = new Way(runner, Math.random); (r as { down: unknown }).down = new Way(runner, Math.random)
  r.hit = ms => safe.push(ms)
  // Nobody dies of it, and nobody runs dry.
  for (let n = 0; n < seconds * 20; n++) { t.run(50); for (const i of [0, 1]) { inner.ps.f[i * L.PlayerWords + P.hp] = 5000; inner.ps.u[i * L.PlayerWords + P.ammo_a] = 30 } }
  return { safe, hits: a.told.hits, lost: a.told.lost + a.told.far }
}

/** One row for each kind of line. `told` holds what the players of each kind went through. */
export function rows(kinds: readonly Kind[], told: Told[][], seconds: number) {
  return kinds.map((kind, n) => {
    const l = told[n], all = (k: (t: Told) => number[]) => l.flatMap(k), sum = (k: (t: Told) => number) => l.reduce((n, t) => n + k(t), 0), mins = (l.length * seconds) / 60, r = (x: number, n = 0) => +x.toFixed(n)
    const cover = all(t => t.cover), pulls = all(t => t.pulls), hits = sum(t => t.hits), far = (ms: number) => r((cover.filter(x => x > ms).length / cover.length) * 100)
    return {
      line: `${kind.trip} ms`, 'pulls/min': r(pulls.length / mins, 1), 'half under cm': r(upTo(pulls, 0.5) * 100, 1), '95 % under cm': r(upTo(pulls, 0.95) * 100), '>25 cm/min': r(pulls.filter(x => x > 0.25).length / mins, 2), 'blown/min': r(all(t => t.blown).length / mins, 1), 'half under': r(upTo(all(t => t.blown), 0.5) * 100, 1), 'by own/min': r(all(t => t.mine).length / mins, 2),
      hits, 'lost %': r((sum(t => t.lost) / hits) * 100, 1), 'too old %': r((sum(t => t.far) / hits) * 100, 1), 'was dead %': r((sum(t => t.dead) / hits) * 100, 1), 'unseen %': r((sum(t => t.gift) / hits) * 100, 1),
      'behind ms': r(mean(all(t => t.behind))), 'behind 95 %': r(upTo(all(t => t.behind), 0.95)), 'rewind ms': r(upTo(all(t => t.back), 0.5)), 'rewind 95 %': r(upTo(all(t => t.back), 0.95)),
      'slid %': r((sum(t => t.slid) / sum(t => t.run)) * 100, 1), 'leaps/min': r(sum(t => t.leaps) / mins), 'no news %': r((sum(t => t.dry) / sum(t => t.frames)) * 100, 1),
      'hit late ms': r(upTo(all(t => t.late), 0.5)), 'late 95 %': r(upTo(all(t => t.late), 0.95)), 'late 99 %': r(upTo(all(t => t.late), 0.99)),
      deaths: cover.length, 'cover >100': far(100), '>200 ms %': far(200), '>300 ms %': far(300), '98 % under': r(upTo(cover, 0.98)),
      queue: r(mean(all(t => t.queue)), 2), 'KB/s down': r(sum(t => t.down) / l.length / seconds / 1024, 1), 'KB/s up': r(sum(t => t.up) / l.length / seconds / 1024, 1),
    }
  })
}
/** Turned on its side, so it can be read. */
export function show(r: Record<string, string | number>[]) { for (const k of Object.keys(r[0])) console.log(k.padEnd(14), ...r.map(x => `${x[k]}`.padStart(8))) }

if (import.meta.main) {
  const [maps = 'drydock,foundry,stormbreak', secs = '60', seeds = '4', mode = `${L.M_ZONE}`] = process.argv.slice(2), seconds = +secs, one = process.env.ONE
  if (one) {
    const [map, seed] = one.split(' '), rules = await WebAssembly.compile(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer())
    let s = +seed * 31; Math.random = () => (s = (s * 48271) % 2147483647) / 2147483647
    const t = table(rules, groundOf(rules, map), +mode, KINDS, +seed); t.run(7000 + seconds * 1000)
    await Bun.write(Bun.stdout, JSON.stringify(t.pages.map(p => ({ kind: KINDS.indexOf(p.kind), told: p.told }))))
  } else {
    // A match is one thread's work, so they go side by side.
    const jobs = maps.split(',').flatMap(m => Array.from({ length: +seeds }, (_, i) => `${m} ${i + 1}`)), told: Told[][] = KINDS.map(() => [])
    await Promise.all(Array.from({ length: 4 }, async () => { for (let j = jobs.shift(); j; j = jobs.shift()) for (const { kind, told: t } of await new Response(Bun.spawn(['bun', import.meta.path, maps, secs, seeds, mode], { env: { ...process.env, ONE: j }, stderr: 'inherit' }).stdout).json()) told[kind].push(t) }))
    show(rows(KINDS, told, seconds))
  }
}
