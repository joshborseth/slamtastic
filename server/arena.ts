/** Matches, lobbies and queues: everything between coming in and leaving. */
import { Core } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import { plain, type Look } from '../shared/look.ts'
import { wholeMap } from '../shared/maps/index.ts'
import { hoursOf, mapOf, modeAfter, MODES, PLAY_MAPS, PLAY_MODES, QUEUES, setupFor, tidySetup } from '../shared/modes.ts'
import { IDLE, type Command, type Input, type LobbyState, type Queue, type Result, type Setup, type ToClient, type Who } from '../shared/net.ts'
import { Sim } from '../shared/sim.ts'
import { START, type Account, type Store } from './store.ts'

export type Line = { send(data: string | Uint8Array): void; full(): boolean; close(): void }
export type Kind = 'casual' | 'ranked' | 'private'
let made = 0, runs = 0

/** Somebody who is here, whether or not their connection is up right now. */
export class Person {
  readonly id = ++made
  key = Buffer.from(crypto.getRandomValues(new Uint8Array(18))).toString('base64url')
  name = 'Recruit'; look: Look = plain(); gun = 0; kit = 0; pad = false
  account: Account | null = null
  arena: Arena | null = null; seat = -1; lobby: Lobby | null = null; wait: Waiting | null = null
  /** When the connection dropped, or 0. */
  gone = 0
  moved = Date.now()
  /** When they were told of the match they are in, and whether they have it on the screen: then their moves begin to come. */
  told = 0; there = false
  constructor(public line: Line | null) {}
  tell(m: ToClient) { this.line?.send(JSON.stringify(m)) }
}
type Waiting = { queue: Queue; input: Input; since: number; rating: number }
/** Someone's part in a match. The account they came with is the one that wins or loses, whoever they are later. */
type Tracked = { heads: number; person: Person; account: Account | null; team: number; left: Stats | null; since: number }
type Stats = Record<'kills' | 'deaths' | 'assists' | 'damage' | 'score', number>

const anHour = (s: Setup) => { const all = hoursOf(s.map); return s.hour || all[Math.floor(Math.random() * all.length)] }
const anywhere = () => anHour(setupFor(0, PLAY_MAPS[Math.floor(Math.random() * PLAY_MAPS.length)]))

export class Arena {
  sim: Sim
  /** What an open arena plays after this match, drawn when it ends: the pages get that map while they show how it went. */
  private after: { map: string; mode: number } | null = null
  readonly people = new Map<number, Person>()
  /** Everyone who played this match, also those who left. */
  readonly all = new Map<number, Tracked>()
  warm = false
  /** Who has seen enough of the last match. */
  private ready = new Set<Person>()
  private alone = 0; private over = 0; private began = 0; private run = 0
  /** What everybody was told at the end. */
  private ends = new Map<Person, Extract<ToClient, { t: 'result' }>>()
  /** Recent team pings per seat, to hold each player to three in five seconds (with one quick danger upgrade per spot). */
  private marks = new Map<number, { times: number[]; lastDanger: boolean; lastAt: number; upgraded: boolean }>()
  constructor(readonly hall: Hall, readonly kind: Kind, public setup: Setup, readonly playlist: number, readonly lobby: Lobby | null, readonly ranked: { queue: Queue; input: Input } | null, /** The map at the hour this match is played. */ public place: string) { this.sim = new Sim(hall.core(), wholeMap(place)) }
  /** Where somebody who comes in now will play. */
  get soon() { return this.after?.map ?? this.place }

  who(): Who[] { return [...this.people].map(([seat, p]) => ({ seat, team: this.sim.player(seat, 'team'), name: p.name, look: p.look, gun: p.gun, kit: p.kit, pad: p.pad, away: p.gone > 0, guest: !p.account })) }
  count(team: number) { let n = 0; for (const [s] of this.people) if (this.sim.player(s, 'team') === team) n++; return n }
  spread(m: ToClient) { for (const p of this.people.values()) p.tell(m) }
  tellWho() { this.spread({ t: 'who', who: this.who() }) }
  private greet(p: Person) { p.told = Date.now(); p.there = false; p.tell({ t: 'match', run: this.run, key: p.key, seat: p.seat, map: this.place, mode: this.setup.mode, limit: this.setup.limit, kind: this.kind, input: this.ranked?.input ?? null, warm: this.warm, who: this.who() }) }
  /** Sends someone who came back everything they need. */
  again(p: Person) { this.greet(p); this.tellWho(); const end = this.ends.get(p); if (end) p.tell({ ...end, next: Math.max(0, (this.over - Date.now()) / 1000) }) }

  enter(p: Person, team = -1) {
    let seat = 0
    while (this.people.has(seat)) seat++
    if (seat > 7) return false
    const a = this.count(0), b = this.count(1)
    if (team < 0 || this.count(team) > 3) team = a === b ? Math.floor(Math.random() * 2) : a < b ? 0 : 1
    p.arena = this; p.seat = seat; p.moved = Date.now()
    this.people.set(seat, p)
    this.sim.sit(seat, team, p.gun, this.began > 0, p.kit)
    this.track(p, team)
    // The last match is no concern of theirs: nobody waits for them to have seen its end.
    if (this.over) this.ready.add(p)
    return true
  }
  private track(p: Person, team: number) { this.all.set(p.id, { heads: 0, person: p, account: p.account, team, left: null, since: Date.now() }) }
  private stats(seat: number): Stats { const n = (k: keyof Stats) => this.sim.player(seat, k); return { kills: n('kills'), deaths: n('deaths'), assists: n('assists'), damage: n('damage'), score: n('score') } }
  leave(p: Person) {
    if (p.arena !== this) return
    const t = this.all.get(p.id)
    if (t) { if (this.ranked) t.left = this.stats(p.seat); else this.all.delete(p.id) }
    this.sim.stand(p.seat); this.people.delete(p.seat); this.marks.delete(p.seat)
    p.arena = null; p.seat = -1; this.ready.delete(p)
    this.tellWho()
    if (this.over) this.tellReady()
    // A ranked match without another side is over at once.
    if (this.ranked && !this.over && this.people.size && (!this.count(0) || !this.count(1))) this.finish(Date.now(), this.count(0) ? 0 : 1)
  }
  begin() {
    // Even sides: the last to come in moves over.
    if (this.kind === 'casual') while (Math.abs(this.count(0) - this.count(1)) > 1) {
      const big = this.count(0) > this.count(1) ? 0 : 1, last = [...this.people.keys()].filter(s => this.sim.player(s, 'team') === big).pop()!
      this.sim.team(last, 1 - big)
    }
    this.warm = this.kind === 'casual' && (!this.count(0) || !this.count(1))
    this.over = 0; this.ready.clear(); this.ends.clear(); this.marks.clear(); this.began = Date.now(); this.run = ++runs
    const { mode, limit, minutes } = this.setup
    if (this.warm) this.sim.start(mode === L.M_FUSE ? L.M_ZONE : mode, 1e6, 5999, Math.random() * 2 ** 31)
    else this.sim.start(mode, limit, minutes * 60, Math.random() * 2 ** 31)
    this.all.clear()
    for (const [s, p] of this.people) { this.track(p, this.sim.player(s, 'team')); p.moved = Date.now() }
    for (const p of this.people.values()) this.greet(p)
  }
  /** Someone came in late: greets them, and starts for real if that is what everyone waited for. */
  welcome(p: Person) {
    if (this.warm && this.people.size > 1) return this.begin()
    this.greet(p); this.tellWho()
  }
  /** What an open match plays after this one. The others go somewhere else. */
  private then() {
    if (this.kind !== 'casual') return null
    const mode = this.playlist >= 0 ? this.playlist : modeAfter(this.setup.mode)
    return { map: anHour(setupFor(mode, PLAY_MAPS[(PLAY_MAPS.indexOf(this.setup.map as 'drydock') + 1) % PLAY_MAPS.length])), mode }
  }
  /** Once everybody has seen enough, nobody waits for the clock. */
  done(p: Person) { if (!this.over || p.arena !== this) return; this.ready.add(p); this.tellReady() }
  /** Casts a team ping from `p`'s live eyes, limited to three in five seconds, and tells only their own side. */
  mark(p: Person, yaw: number, pitch: number, danger: boolean, now = Date.now()) {
    if (p.arena !== this || this.over || p.seat < 0) return null
    let rec = this.marks.get(p.seat)
    if (!rec) this.marks.set(p.seat, (rec = { times: [], lastDanger: false, lastAt: -1e9, upgraded: false }))
    rec.times = rec.times.filter(t => now - t < 5000)
    const upgrade = danger && !rec.lastDanger && !rec.upgraded && now - rec.lastAt <= 450
    if (!upgrade && rec.times.length >= 3) return null
    const hit = this.sim.castMark(p.seat, yaw, pitch, danger)
    if (!hit) return null
    if (upgrade) { rec.upgraded = true; rec.lastDanger = true; rec.lastAt = now }
    else { rec.times.push(now); rec.lastDanger = hit.danger; rec.lastAt = now; rec.upgraded = false }
    const team = this.sim.player(p.seat, 'team')
    const msg: Extract<ToClient, { t: 'mark' }> = { t: 'mark', by: p.seat, x: hit.x, y: hit.y, z: hit.z, danger: hit.danger }
    for (const [seat, o] of this.people) if (this.sim.player(seat, 'team') === team) o.tell(msg)
    return msg
  }
  private tellReady() { this.spread({ t: 'ready', ready: this.ready.size, of: this.people.size }) }
  private next() {
    if (this.kind === 'ranked') { for (const p of [...this.people.values()]) { this.leave(p); p.tell({ t: 'home' }) } return }
    if (this.kind === 'private') { for (const p of [...this.people.values()]) this.leave(p); this.lobby!.arena = null; this.lobby!.spread(); return }
    const { map, mode } = this.after!
    const teams = new Map([...this.people.keys()].map(s => [s, this.sim.player(s, 'team')]))
    this.setup = setupFor(mode, mapOf(map).of ?? map)
    this.place = map; this.after = null; this.sim = new Sim(this.hall.core(), wholeMap(this.place))
    for (const [s, p] of this.people) this.sim.sit(s, teams.get(s)!, p.gun, false, p.kit)
    this.begin()
  }
  step(now: number) {
    // The countdown waits until everybody has loaded the map, but not forever.
    if (now - this.began < 25000 && [...this.people.values()].some(p => !p.there && !p.gone)) this.sim.hold()
    this.sim.tick()
    for (const e of this.sim.events) {
      if (e.kind === L.E_KILL && e.nx === 2) { const p = this.people.get(e.a), t = p && this.all.get(p.id); if (t) t.heads++ }
      if (e.kind === L.E_OVER) this.finish(now)
    }
    for (const [seat, data] of this.sim.news(seat => { const l = this.people.get(seat)?.line; return !!l && !l.full() })) this.people.get(seat)!.line!.send(data)
    if (this.over) { if (now > this.over || (this.ready.size && [...this.people.values()].every(p => p.gone || this.ready.has(p)))) this.next(); return }
    if (this.warm || this.kind !== 'casual') return
    this.alone = this.count(0) && this.count(1) ? 0 : this.alone + 1
    if (this.alone > 480) { this.alone = 0; this.begin() }
  }
  /** Something in here went wrong for good. Everybody goes home, and nobody pays for it. */
  broke() {
    this.over = Infinity
    for (const p of [...this.people.values()]) { this.hall.free(p); p.tell({ t: 'home', why: 'That match broke on our side. It does not count.' }) }
  }
  private finish(now: number, winner = this.sim.get('winner')) {
    if (this.over) return
    this.over = now + 26000; this.after = this.then()
    if (this.warm) return
    let results = new Map<Tracked, Result>()
    // All of it is written down or none of it, and everybody hears that it is over either way.
    try { results = this.hall.store.once(() => this.tally(now, winner)) } catch (e) { console.error(e) }
    for (const t of this.all.values()) if (t.person.arena === this) { const end = { t: 'result' as const, winner, result: results.get(t) ?? null, next: 26, then: this.after }; this.ends.set(t.person, end); t.person.tell(end) }
  }
  /** Writes down what the match means for everybody with an account. */
  private tally(now: number, winner: number) {
    const score = [this.sim.get('score_a'), this.sim.get('score_b')], store = this.hall.store, all = [...this.all.values()], r = this.ranked, results = new Map<Tracked, Result>()
    const was = new Map(all.map(t => [t, t.account && r ? store.rating(t.account.id, r.queue, r.input) : null]))
    const means = [0, 1].map(team => { const l = all.filter(t => t.team === team); return l.reduce((n, t) => n + (was.get(t)?.rating ?? START), 0) / Math.max(1, l.length) })
    for (const t of all) {
      if (!t.account || this.kind === 'private') continue
      const a = t.account.id, won = !t.left && winner === t.team, half = winner > 1 && !t.left, old = was.get(t)
      let change: number | null = null
      if (r && old) {
        const to = this.sim.core.call.slam_rate(old.rating, means[1 - t.team], won ? 1 : half ? 0.5 : 0, old.played)
        store.setRating(a, r.queue, r.input, to, won)
        change = Math.round(to) - Math.round(old.rating)
        results.set(t, { rating: Math.round(to), change, queue: r.queue })
      }
      store.tally(a, { ...(t.left ?? this.stats(t.person.seat)), heads: t.heads, won: won ? 1 : 0, seconds: (now - t.since) / 1000 }, { map: this.setup.map, mode: this.setup.mode, kind: this.kind, mine: score[t.team], theirs: score[1 - t.team], change })
    }
    return results
  }
}

export class Lobby {
  readonly people = new Map<Person, number>()
  arena: Arena | null = null
  setup = setupFor(0, PLAY_MAPS[0]); place = anHour(this.setup)
  constructor(readonly code: string, public host: Person) {}
  state(you: Person): LobbyState { return { code: this.code, host: you === this.host, you: you.id, setup: this.setup, people: [...this.people].map(([p, team]) => ({ id: p.id, name: p.name, team, pad: p.pad, host: p === this.host, look: p.look, gun: p.gun, kit: p.kit })) } }
  spread() { for (const p of this.people.keys()) if (!p.arena) p.tell({ t: 'lobby', lobby: this.state(p) }) }
}

export class Hall {
  readonly people = new Map<string, Person>()
  readonly arenas = new Set<Arena>()
  /** Those with a line open right now. */
  get online() { let n = 0; for (const p of this.people.values()) if (!p.gone) n++; return n }
  /** How many are in a match of each mode, ranked and private ones too. */
  get modes() { const n: number[] = MODES.map(() => 0); for (const a of this.arenas) n[a.setup.mode] += a.people.size; return n }
  private lobbies = new Map<string, Lobby>()
  private queue: Person[] = []
  /** Where the next new match is played. Drawn ahead, so that whoever is about to play can have it by then. */
  private next = anywhere()
  constructor(readonly store: Store, private rules: WebAssembly.Module) {}
  /** Fresh rules for one match, with memory of their own. */
  core() { return Core.now(this.rules) }

  private arena(kind: Kind, setup: Setup, place: string, playlist = -1, lobby: Lobby | null = null, ranked: Arena['ranked'] = null) {
    const a = new Arena(this, kind, setup, playlist, lobby, ranked, place)
    this.arenas.add(a)
    return a
  }
  /** An arena at the place that was drawn ahead. */
  private fresh(kind: Kind, mode: number, playlist: number, ranked: Arena['ranked'] = null) { const place = this.next; this.next = anywhere(); return this.arena(kind, setupFor(mode, mapOf(place).of ?? place), place, playlist, null, ranked) }
  /** The open match somebody who wants to play this gets into: the fullest one with a seat. */
  private open(mode: number) { return [...this.arenas].filter(a => a.kind === 'casual' && a.people.size < 8 && (mode < 0 || a.playlist === mode)).sort((a, b) => b.people.size - a.people.size)[0] as Arena | undefined }
  /** Where somebody most likely plays next. */
  soon(p: Person) { return p.arena?.soon ?? p.lobby?.place ?? (p.wait ? this.next : this.open(-1)?.soon ?? this.next) }
  /** Takes someone out of whatever they are in. */
  free(p: Person) {
    const w = p.wait
    if (w) { p.wait = null; this.queue = this.queue.filter(x => x !== p); this.tellQueue(w.queue, w.input) }
    p.arena?.leave(p)
    const l = p.lobby
    if (l) {
      l.people.delete(p); p.lobby = null
      if (!l.people.size) this.lobbies.delete(l.code)
      else { if (l.host === p) l.host = l.people.keys().next().value!; l.spread() }
    }
  }
  quick(p: Person, mode: number) {
    this.free(p)
    const best = this.open(mode)
    if (best) { best.enter(p); best.welcome(p); return }
    const a = this.fresh('casual', mode >= 0 ? mode : PLAY_MODES[Math.floor(Math.random() * PLAY_MODES.length)], mode)
    a.enter(p); a.begin()
  }
  rank(p: Person, queue: Queue, input: Input) {
    if (!p.account) return p.tell({ t: 'home', why: 'Ranked needs an account.' })
    const others = [...this.people.values()].filter(o => o !== p && o.account?.id === p.account!.id)
    // A page that was closed while it waited does not keep the next one out.
    for (const o of others) if (o.wait && o.gone) this.free(o)
    if (others.some(o => o.wait || o.arena?.ranked)) return p.tell({ t: 'home', why: 'This account is already in ranked somewhere else.' })
    this.free(p)
    p.wait = { queue, input, since: Date.now(), rating: this.store.rating(p.account.id, queue, input).rating }
    this.queue.push(p)
    this.tellQueue(queue, input)
  }
  tellQueue(queue: Queue, input: Input) {
    const l = this.queue.filter(p => p.wait!.queue === queue && p.wait!.input === input)
    for (const p of l) p.tell({ t: 'queue', queue, input, waiting: l.length, since: p.wait!.since })
  }
  /** Looks for people of like rating. The longer somebody waits, the wider the search. */
  private pair(now: number) {
    for (const queue of ['duel', 'squad'] as const) for (const input of ['pad', 'mouse'] as const) {
      const l = this.queue.filter(p => p.wait!.queue === queue && p.wait!.input === input && !p.gone).sort((a, b) => a.wait!.rating - b.wait!.rating), n = QUEUES[queue].size
      for (let i = 0; i + n <= l.length; i++) {
        const g = l.slice(i, i + n), gap = g[n - 1].wait!.rating - g[0].wait!.rating, reach = 120 + Math.max(...g.map(p => now - p.wait!.since)) / 1000 * 8
        if (gap > reach) continue
        this.queue = this.queue.filter(p => !g.includes(p))
        for (const p of g) p.wait = null
        const modes = QUEUES[queue].modes, a = this.fresh('ranked', modes[Math.floor(Math.random() * modes.length)], -1, { queue, input })
        // Strongest with weakest: 0 1 1 0 0 1 1 0.
        g.reverse().forEach((p, k) => a.enter(p, [0, 1, 1, 0][k % 4]))
        a.begin()
        this.tellQueue(queue, input)
        break
      }
    }
  }
  /** Two people warming up alone in two matches are better off in one. */
  private gather() {
    for (const a of this.arenas) {
      if (a.kind !== 'casual' || !a.warm || a.people.size !== 1) continue
      const [p] = a.people.values(), to = [...this.arenas].filter(o => o !== a && o.kind === 'casual' && o.people.size > 0 && o.people.size < 8 && (a.playlist < 0 || o.playlist === a.playlist)).sort((x, y) => y.people.size - x.people.size)[0]
      if (!to || p.gone) continue
      a.leave(p); to.enter(p); to.welcome(p)
    }
  }
  host(p: Person) {
    this.free(p)
    let code: string
    do code = Array.from(crypto.getRandomValues(new Uint8Array(5)), x => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[x % 31]).join(''); while (this.lobbies.has(code))
    const l = new Lobby(code, p)
    this.lobbies.set(code, l); l.people.set(p, 0); p.lobby = l
    l.spread()
  }
  join(p: Person, code: string) {
    const l = this.lobbies.get(code.toUpperCase())
    if (!l) return p.tell({ t: 'home', why: 'That lobby is closed.' })
    if (p.lobby === l) return l.arena && !p.arena ? this.late(p, l) : p.tell({ t: 'lobby', lobby: l.state(p) })
    if (l.people.size >= 8) return p.tell({ t: 'home', why: 'That lobby is full.' })
    this.free(p)
    const n = [0, 1].map(t => [...l.people.values()].filter(x => x === t).length)
    l.people.set(p, n[1] < n[0] ? 1 : 0); p.lobby = l
    if (l.arena) this.late(p, l); else l.spread()
  }
  private late(p: Person, l: Lobby) { if (l.arena!.enter(p, l.people.get(p))) l.arena!.welcome(p) }
  side(p: Person, team: number) {
    const l = p.lobby
    if (!l || l.arena || (team !== 0 && team !== 1) || [...l.people].filter(([o, t]) => t === team && o !== p).length > 3) return
    l.people.set(p, team); l.spread()
  }
  set(p: Person, x: Partial<Setup>) { const l = p.lobby; if (l?.host === p && !l.arena && x && typeof x === 'object') { const { map, hour } = l.setup; l.setup = tidySetup(l.setup, x); if (l.setup.map !== map || l.setup.hour !== hour) l.place = anHour(l.setup); l.spread() } }
  start(p: Person) {
    const l = p.lobby
    if (!l || l.host !== p || l.arena) return
    const a = (l.arena = this.arena('private', l.setup, l.place, -1, l))
    l.place = anHour(l.setup)
    for (const [o, team] of l.people) a.enter(o, team)
    a.begin()
  }
  input(p: Person, list: Command[]) {
    if (!p.arena) return
    const now = Date.now()
    // The page itself marks the moves of whoever is down: that is no sign of anybody there.
    if (list.some(c => c.keys & ~(IDLE | L.WAIT) || c.mx || c.my)) p.moved = now
    if (now - p.told > 400) p.there = true
    p.arena.sim.input(p.seat, list)
  }
  /** How long the line of somebody takes there and back, in ms. */
  line(p: Person, ms: number) { p.arena?.sim.line(p.seat, ms) }
  dropped(p: Person) { p.line = null; p.gone = Date.now(); p.arena?.tellWho() }
  /** Who a new line belongs to, if they were here before: by the key they were given, or, for a seat in a ranked match, by their account. Nobody gets out of ranked by coming back as somebody else. */
  back(key: unknown, account: Account | null) {
    const p = typeof key === 'string' ? this.people.get(key) : undefined
    if (p && (p.account?.id === account?.id || !(p.wait || p.arena?.ranked))) return p
    return account ? [...this.people.values()].find(o => o.gone && o.arena?.ranked && o.account?.id === account.id) : undefined
  }
  private slow = 0
  step(now: number) {
    for (const a of this.arenas) {
      // One match that breaks must not stop the ones after it.
      if (a.people.size) try { a.step(now) } catch (e) { console.error(e); a.broke() }
      if (!a.people.size) { this.arenas.delete(a); if (a.lobby?.arena === a) { a.lobby.arena = null; a.lobby.spread() } }
    }
    if (++this.slow % 60) return
    this.pair(now); this.gather()
    for (const p of [...this.people.values()]) {
      const patience = p.arena ? (p.arena.kind === 'ranked' ? 90e3 : 30e3) : 20e3
      if (p.gone && now - p.gone > patience) { this.free(p); this.people.delete(p.key) }
      else if (p.arena && p.arena.kind !== 'private' && !p.gone && now - p.moved > 150e3 && p.arena.people.size > 1) { this.free(p); p.tell({ t: 'home', why: 'You were away too long.' }) }
    }
  }
}
