/** One match and everybody in it: who sits where, what they are told, and what it means for them when it is over. */
import { allowed, inHand } from '../shared/classes.ts'
import * as L from '../shared/layout.ts'
import { wholeMap } from '../shared/maps/index.ts'
import { inRounds, modeAfter, PLAY_MAPS, played, setupFor, type Team, teamsOf } from '../shared/modes.ts'
import { across, sideOf, WATCHERS, type From, type Input, type Pause, type Queue, type Result, type Setup, type ToClient, type Who } from '../shared/net.ts'
import { DAY, dayStart, ENOUGH, PLACEMENTS } from '../shared/ranks.ts'
import { Pings } from '../shared/ping.ts'
import type { Kept, Line } from '../shared/record.ts'
import { Sim } from '../shared/sim.ts'
import { Behind } from './behind.ts'
import { blank, Book, untold, type Mark } from './book.ts'
import type { Hall } from './hall.ts'
import { settled } from './keep.ts'
import { anHour, mapIn, type Lobby } from './lobby.ts'
import type { Person, Waiting } from './person.ts'
import type { Account } from './store.ts'

export type Kind = 'casual' | 'ranked' | 'private'
/** Keeps the film of a match, step by step. What `end` gives back is what the film is called, or null if there is none. */
export type Camera = { add(sim: Sim): void; /** Who is there from now on, and their accounts by seat. Whoever was there once may see it. */ cast(who: Who[], accounts: (number | null)[]): void; /** `watched` are the accounts of casters and coaches: it is theirs, too. */ end(winner: number, watched?: readonly number[]): string | null }
/** `accounts` are those who may see it, by seat, and `pro` is for ranked rules. */
export type Shoot = { run: number; map: string; mode: number; limit: number; kind: Kind; pro: boolean; who: Who[]; accounts: (number | null)[]; teams?: readonly [Team, Team]; front?: number }
type Stats = Record<'kills' | 'deaths' | 'assists' | 'damage' | 'score' | 'a' | 'b', number>
/** Someone's part in a match. The account they came with is the one that wins or loses, whoever they are later. `left` is what they had when they went. */
export type Tracked = { person: Person; account: Account | null; name: string; team: number; seat: number; mark: Mark; left: Stats | null; since: number; /** The lobby they came from, in ranked, how long they were out of the match and came back, in ms, and how much they have hurt their own side. */ party: string; spent: number; harm: number; /** Whether they were found with a controller, in ranked. */ pad: boolean }
/** A match that stands still, or will as soon as it is calm. `team` 2 is the host who watches. */
type Halt = { team: number; name: string; asked: number; on: boolean; until: number }

/** How long the first countdown waits for everybody to have the map, how long the end is shown, and how long a series waits for everybody to be ready again, in ms. */
const LOAD = 25e3, SHOWN = 26e3, READY = 120e3
/** A match that somebody walks out on this early counts for nobody else. A side with somebody whose line has been gone this long at the end was a player short. */
export const EARLY = 60e3
const MISSED = 30e3
/** How much harm to one's own side is no accident any more: from when on they are warned, and from when on they are out, if it is also more than a third of what they did to the others. A life is 100. */
const WARNED = 250, OUT = 500
/** A side's pause, the longest one of the host, how it ends when it is called off, how long nobody may have been hit before it begins, and how long that is waited for. */
const PAUSE = 60e3, LONG = 900e3, AGAIN = 5e3, CALM = 3e3, HURRY = 12e3
let runs = 0
/** Matches that were kept over a restart keep their number, and new ones go on from there. */
export const countFrom = (n: number) => { runs = Math.max(runs, n) }

export class Arena {
  sim: Sim
  /** What an open arena plays after this match, drawn when it ends: the pages get that map while they show how it went. */
  after: { map: string; mode: number } | null = null
  readonly people = new Map<number, Person>()
  /** Those who watch, by chair. */
  readonly watchers = new Map<number, Person>()
  /** Who has coached in here, by person and, below 0, by account, with their place in the lobby. */
  private coaches = new Map<number, number>()
  /** Everyone who played this match, also those who left. */
  readonly all = new Map<number, Tracked>()
  warm = false
  /** The first side of a lobby plays as the second team here. */
  flip = false
  /** The side whoever watches sees first: the one that was first in the lobby when its series began. */
  private get front() { return this.flip === !!this.lobby?.crossed ? 0 : 1 }
  /** Who has seen enough of the last match. */
  private ready = new Set<Person>()
  /** For ranked and private matches, if there is anybody who makes films. */
  private film: Camera | null = null
  private book!: Book; /** The match part by part. */ tale = untold(); private halt: Halt | null = null; private hit = 0
  private alone = 0; over = 0; began = 0; run = 0
  /** What everybody was told at the end. */
  private ends = new Map<Person, Extract<ToClient, { t: 'result' }>>()
  /** Recent team pings per seat, to hold each player to three in five seconds (with one quick danger upgrade per spot). */
  private marks = new Map<number, Pings>()
  /** Where everybody stood when the match began. */
  readonly srs = new Map<number, number | null>()
  /** Where everybody was in the queue, should this one not count. */
  waits: ReadonlyMap<Person, Waiting> = new Map()
  constructor(readonly hall: Hall, readonly kind: Kind, public setup: Setup, readonly playlist: number, readonly lobby: Lobby | null, readonly ranked: { queue: Queue; input: Input } | null, /** The map at the hour this match is played. */ public place: string) { this.sim = new Sim(hall.core(), wholeMap(place)) }
  /** Where somebody who comes in now will play. */
  get soon() { return this.after?.map ?? this.place }

  /** Ranked rules: classes without what ranked leaves out, and friendly fire. */
  get strict() { return this.kind === 'ranked' || this.setup.pro }
  private get ff() { return this.kind === 'ranked' || this.setup.ff }
  private loadOf(p: Person) { return this.kind === 'casual' ? p.load : allowed(p.load, this.strict, this.setup.out) }
  /** They picked another class. */
  arm(p: Person) { if (p.seat < 0) return; this.sim.arm(p.seat, this.loadOf(p)); this.tellWho() }
  /** Where it stands, for another match to go on from. In rounds that one begins with a whole round, and one that has been counted already has changed the sides. A clock that has run out is not a whole one again. */
  get standing() {
    const { sim } = this, attack = sim.get('attack'), score: [number, number] = [sim.get('score_a'), sim.get('score_b')]
    return { score, clock: inRounds(this.setup.mode) ? 0 : Math.max(1, Math.ceil(sim.get('clock'))), attack: sim.get('phase') === 2 ? 1 - attack : attack }
  }
  /** The last round has been won, and all that is missing is the end of its scene. */
  get decided() { return this.sim.get('phase') === 2 && Math.max(...this.standing.score) >= this.setup.limit }

  // ---- Who is here ----
  /** Everybody, with their classes. What a player may see of that is in `seen`. */
  who(): Who[] { return [...this.people].map(([seat, p]) => ({ seat, team: this.sim.player(seat, 'team'), name: p.name, look: p.look, ...inHand(this.loadOf(p)), pad: p.pad, away: p.gone > 0 || p.out > 0, guest: !p.account, ...(p.bot && { bot: true as const }), ...(this.ranked && { sr: this.srs.get(p.id) ?? null }), load: this.loadOf(p), ...(p.trip && { ping: p.trip }) })) }
  /** Nobody is told what the other side carries. */
  private seen(p: Person, who: Who[]): Who[] { const mine = p.seat < 0 ? this.coaching(p) : this.sim.player(p.seat, 'team'); return mine < 0 ? who : who.map(w => (w.team === mine ? w : { ...w, load: undefined })) }
  private get watch() { return [...this.watchers.values()].map(p => p.name) }
  /** What both sides are called: in a private match as its host wants it. */
  private get teams() { return teamsOf(this.kind === 'private' ? this.setup.names : [], this.flip) }
  /** The seats the server plays itself. */
  get bots() { const l: number[] = []; for (const [s, p] of this.people) if (p.bot) l.push(s); return l }
  /** Those in a seat who are people. */
  get folk() { return [...this.people.values()].filter(p => !p.bot) }
  /** Bots do not play on for themselves. */
  get live() { return this.people.size > 0 && this.everybody.some(p => !p.bot) }
  count(team: number) { let n = 0; for (const [s] of this.people) if (this.sim.player(s, 'team') === team) n++; return n }
  private get everybody() { return [...this.people.values(), ...this.watchers.values()] }
  private get accounts() { return Array.from({ length: 8 }, (_, i) => this.people.get(i)?.account?.id ?? null) }
  spread(m: ToClient) { for (const p of this.people.values()) if (!p.out) p.tell(m); for (const p of this.watchers.values()) p.tell(m) }
  tellWho() { const who = this.who(), { watch } = this; for (const p of this.everybody) if (!p.out) p.tell({ t: 'who', who: this.seen(p, who), watch }); this.film?.cast(who, this.accounts) }
  private greet(p: Person) {
    p.told = this.hall.now; p.there = p.bot && !this.hall.crew; const coach = this.coaching(p)
    p.tell({ t: 'match', run: this.run, key: p.key, seat: p.seat, map: this.place, mode: this.setup.mode, limit: this.setup.limit, kind: this.kind, input: this.ranked?.input ?? null, queue: this.ranked?.queue ?? null, only: this.only(p), warm: this.warm, who: this.seen(p, this.who()), watch: this.watch, series: this.lobby?.seen(this.flip) ?? null, teams: this.teams, ...(coach < 0 ? { front: this.front } : { front: coach, coach: true as const }) })
    // Also when there is none: whoever lost their line in a pause may have missed its end.
    p.tell({ t: 'pause', pause: this.pause() })
  }
  /** Sends someone who came back everything they need. */
  again(p: Person) {
    if (p.behind?.again(p.line)) return this.tellWho()
    this.greet(p); this.tellWho(); this.tellEnd(p)
  }
  /** Whoever comes after the end, for the first time or again, hears how it ended and when it goes on. Otherwise they would stand in a match where nothing happens. */
  private tellEnd(p: Person) {
    const end = this.ends.get(p) ?? [...this.ends.values()].map(e => ({ ...e, result: null }))[0]
    if (this.over && end) p.tell({ ...end, next: Math.max(0, (this.over - this.hall.now) / 1000) })
  }

  enter(p: Person, team = -1, pad = p.pad) {
    let seat = 0
    while (this.people.has(seat)) seat++
    if (seat > 7) return false
    const a = this.count(0), b = this.count(1)
    if (team < 0 || this.count(team) > 3) team = a === b ? Math.floor(Math.random() * 2) : a < b ? 0 : 1
    p.arena = this; p.seat = seat; p.moved = this.hall.now; p.out = 0; p.behind = null
    this.people.set(seat, p)
    this.sim.sit(seat, team, this.loadOf(p), this.began > 0)
    if (this.ranked && p.account) this.srs.set(p.id, this.hall.store.ladder.rating(p.account.id, this.ranked.queue, this.ranked.input).sr)
    this.track(p, team, pad)
    // The last match is no concern of theirs: nobody waits for them to have seen its end.
    if (this.over) this.ready.add(p)
    return true
  }
  /** Puts somebody where they are in the lobby. */
  sit(p: Person, team: number) { const at = this.flip ? across(team) : team; return at < 2 ? this.enter(p, at) : this.look(p, sideOf(at)) }
  /** The place in the lobby of whoever has coached this match. */
  coached(p: Person) { return this.coaches.get(p.id) ?? (p.account && this.coaches.get(-p.account.id)) }
  /** Which side somebody coaches, or -1. Coaches have the chairs after the casters. */
  private coaching(p: Person) { for (const [chair, o] of this.watchers) if (o === p) return Math.max(-1, chair - WATCHERS); return -1 }
  /** Somebody sits down to watch: a caster, or the coach of a side, who sees no more than its players and so has no delay. */
  look(p: Person, coach = -1) {
    let chair = coach < 0 ? 0 : WATCHERS + coach
    while (coach < 0 && this.watchers.has(chair)) chair++
    const late = coach < 0 ? this.lobby?.setup.watch ?? 0 : 0; if (late < 0 || this.watchers.has(chair) || (coach < 0 && chair >= WATCHERS)) return false
    if (coach >= 0) for (const id of [p.id, p.account && -p.account.id]) if (id) this.coaches.set(id, 3 + (this.flip ? 1 - coach : coach))
    if (late) { if (!p.behind) { p.behind = new Behind(() => this.hall.now, 0); p.tell({ t: 'say', why: `You watch ${late} seconds behind the match. It starts for you in ${late} seconds.` }) } p.behind.on = true; p.behind.ms = late * 1000 } else p.behind = null
    p.arena = this; p.seat = -1; this.watchers.set(chair, p); this.sim.watch(chair, true, coach)
    return true
  }
  /** Puts somebody back into the seat they had before the server was started again. */
  resume(p: Person, seat: number, t: Omit<Tracked, 'person' | 'account' | 'seat'>) { p.arena = this; p.seat = seat; p.moved = this.hall.now; this.people.set(seat, p); this.all.set(p.id, { ...t, person: p, account: p.account, seat }) }
  private track(p: Person, team: number, pad: boolean) { this.all.set(p.id, { person: p, account: p.account, name: p.name, team, seat: p.seat, mark: blank(), left: null, since: this.hall.now, party: (this.ranked && p.lobby?.code) || '', spent: 0, harm: 0, pad }) }
  private stats(seat: number): Stats { const n = (k: keyof typeof L.Player) => this.sim.player(seat, k); return { kills: n('kills'), deaths: n('deaths'), assists: n('assists'), damage: n('damage'), score: n('score'), a: n('obj_a'), b: n('obj_b') } }
  /** Among controllers there is no mouse. Among mice whoever was found with one keeps to it: who wants to play with a controller searches with it. */
  private only(p: Person): Input | null { const t = this.all.get(p.id); return !this.ranked || !t ? null : this.ranked.input === 'pad' ? 'pad' : t.pad ? null : 'mouse' }
  leave(p: Person) {
    if (p.arena !== this) return
    for (const [chair, o] of this.watchers) if (o === p) { this.watchers.delete(chair); this.sim.watch(chair, false); p.arena = null; if (p.behind) p.behind.on = false; return this.tellWho() }
    const t = this.all.get(p.id), fair = !this.over, wasOut = p.out > 0
    if (t && fair) { if (this.kind === 'casual') this.all.delete(p.id); else t.left = this.stats(p.seat) }
    this.sim.stand(p.seat); this.people.delete(p.seat); this.marks.delete(p.seat)
    p.arena = null; p.seat = -1; p.out = 0; this.ready.delete(p)
    if (wasOut) p.tell({ t: 'back', left: 0 })
    this.tellWho()
    if (this.over) this.tellReady()
    if (!this.ranked || !fair) return
    // A match nobody has really begun counts for nobody. Later on, one without another side is over at once.
    if (this.hall.now - this.began < EARLY) return this.hall.scrapped(this, p)
    this.hall.blame(p)
    if (this.people.size && (!this.count(0) || !this.count(1))) this.finish(this.hall.now, this.count(0) ? 0 : 1)
  }
  /** They walk out of a ranked match, but may still come back: their seat is kept and their body stands there. False if there is nothing to keep. */
  stepOut(p: Person) {
    if (!this.ranked || this.over || this.ranked.queue === 'duel' || this.hall.now - this.began < EARLY) return false
    const mine = this.sim.player(p.seat, 'team'), rest = [...this.people].filter(([s, o]) => o !== p && !o.out && this.sim.player(s, 'team') === mine)
    // The last one of a side does not leave a match behind that anybody could come back to.
    if (!rest.length) { for (const [s, o] of [...this.people]) if (o.out && this.sim.player(s, 'team') === mine) this.leave(o); return false }
    // The two minutes are for the whole match. Otherwise one could stand around in it from the first to the last.
    p.out = this.hall.now - this.all.get(p.id)!.spent; this.tellWho(); return true
  }
  /** They are back in the seat they had walked out of. */
  returns(p: Person) { this.all.get(p.id)!.spent = this.hall.now - p.out; p.out = 0 }
  /** In ranked bullets do not ask whose they are, so somebody has to: whoever goes on hurting their own side is out, as if they had walked away. */
  private hurts(seat: number, much: number) {
    const p = this.people.get(seat), t = p && this.all.get(p.id); if (!p || !t || this.over) return
    const was = t.harm; t.harm += Math.min(100, much)
    if (was < WARNED && t.harm >= WARNED) p.tell({ t: 'say', why: 'Stop shooting your teammates, or you will be removed from the match.' })
    if (t.harm >= OUT && t.harm * 3 > this.sim.player(seat, 'damage')) { this.hall.free(p); p.tell({ t: 'home', why: 'Removed for friendly fire. This counts as leaving the match.' }) }
  }

  // ---- From the beginning to the end ----
  /** `from` is where another match broke off, `attack` the team that attacks first, or -1 for chance. */
  begin(from: From | null = null, attack = -1) {
    if (this.kind === 'casual') this.even()
    this.warm = this.kind === 'casual' && (!this.count(0) || !this.count(1))
    this.over = 0; this.ready.clear(); this.ends.clear(); this.marks.clear(); this.began = this.hall.now; this.run = ++runs; this.halt = null; this.hit = 0
    const { mode, limit, minutes } = this.setup, seed = Math.floor(Math.random() * 2 ** 30) * 2 + (attack < 0 ? Math.round(Math.random()) : attack)
    if (this.warm) this.sim.start(played(mode, true), 1e6, 5999, seed)
    else { this.sim.start(mode, limit, minutes * 60, seed, this.ff); if (from) this.sim.carry(...from.score, from.clock) }
    const was = new Map(this.all); this.all.clear(); this.tale = untold(this.sim.get('tick'))
    for (const [s, p] of this.people) { this.track(p, this.sim.player(s, 'team'), was.get(p.id)?.pad ?? p.pad); p.moved = this.hall.now }
    this.note()
    this.film = this.kind === 'casual' ? null : this.hall.films?.roll({ run: this.run, map: this.place, mode, limit, kind: this.kind, pro: this.strict, who: this.who(), accounts: this.accounts, ...(this.kind === 'private' && { teams: this.teams, front: this.front }) }) ?? null
    for (const p of this.everybody) this.greet(p)
  }
  /** Even sides: the last to come in moves over, and friends only if there is nobody else. Friends who are alone in here wait for the others side by side. */
  private even() {
    const friends = (p: Person, o: Person) => p === o || (p.lobby !== null && p.lobby === o.lobby)
    while (Math.abs(this.count(0) - this.count(1)) > 1) {
      const big = this.count(0) > this.count(1) ? 0 : 1, side = [...this.people].filter(([s]) => this.sim.player(s, 'team') === big)
      if (side.length === this.people.size && side.every(([, p]) => friends(p, side[0][1]))) return
      const single = side.filter(([, p]) => !side.some(([, o]) => o !== p && friends(p, o)))
      this.sim.team((single.length ? single : side).at(-1)![0], 1 - big)
    }
  }
  /** Begins to write along. */
  note() { this.book = new Book(this.sim, seat => { const p = this.people.get(seat); return p && this.all.get(p.id)?.mark }, this.tale) }
  /** Someone came in late: greets them, and starts for real if that is what everyone waited for. */
  welcome(p: Person) {
    if (this.warm && this.people.size > 1) return this.begin()
    this.greet(p); this.tellWho(); this.tellEnd(p)
  }
  /** What an open match plays after this one. The others go somewhere else. */
  private then() {
    if (this.kind !== 'casual') return null
    const mode = this.playlist >= 0 ? this.playlist : modeAfter(this.setup.mode)
    return { map: anHour(setupFor(mode, PLAY_MAPS[(PLAY_MAPS.indexOf(this.setup.map as 'drydock') + 1) % PLAY_MAPS.length])), mode }
  }
  /** Once everybody has seen enough, nobody waits for the clock. */
  done(p: Person) { if (!this.over || p.arena !== this || p.seat < 0) return; this.ready.add(p); this.tellReady() }
  private tellReady() { this.spread({ t: 'ready', ready: this.ready.size, of: this.folk.length }) }
  /** Everybody out of here, without a word. A film of what was not played to the end has no winner. */
  empty() { this.hall.crew?.end(this.run); this.film?.end(-1); this.film = null; for (const p of this.everybody) this.leave(p); if (this.lobby?.arena === this) this.lobby.arena = null }
  /** After a new start of the server: this open match is over, and whoever was in it plays the next one. */
  goOn(after?: Arena['after']) { this.after = after ?? this.then(); this.next() }
  private next() {
    const all = this.everybody
    if (this.kind === 'ranked') { for (const p of all) { this.leave(p); this.hall.home(p) } return }
    if (this.kind === 'private') { this.empty(); if (!this.hall.further(this.lobby!)) this.lobby!.spread(); return }
    const { map, mode } = this.after!, teams = new Map([...this.people.keys()].map(s => [s, this.sim.player(s, 'team')]))
    this.setup = setupFor(mode, mapIn(map)); this.place = map; this.after = null; this.sim = new Sim(this.hall.core(), wholeMap(map))
    for (const [s, p] of this.people) this.sim.sit(s, teams.get(s)!, this.loadOf(p), false)
    this.begin()
  }
  /** Who sits in a seat, or from 8 on in a chair. */
  private at(seat: number) { return seat < 8 ? this.people.get(seat) : this.watchers.get(seat - 8) }
  step(now: number) {
    // The countdown waits until everybody has loaded the map, but not forever.
    if (now - this.began < LOAD && [...this.people.values()].some(p => !p.there && !p.gone)) this.sim.hold()
    if (this.halt) this.stand(this.halt, now)
    this.sim.tick(); this.film?.add(this.sim)
    const own: [number, number][] = []; let over = false
    if (this.sim.events.length) {
      if (!this.warm) this.book.step()
      for (const e of this.sim.events) if (e.kind === L.E_HIT) { this.hit = now; if (this.ranked && e.a !== e.b && e.a < 8 && this.sim.player(e.a, 'team') === this.sim.player(e.b, 'team')) own.push([e.a, e.v]) } else if (e.kind === L.E_OVER) over = true
      for (const [seat, much] of own) this.hurts(seat, much)
    }
    for (const [seat, data] of this.sim.news(seat => { const p = this.at(seat); return !!p?.behind || (!!p?.line && !p.out && !p.line.full()) })) { const p = this.at(seat)!; if (p.behind) p.behind.add(null, data); else p.line!.send(data) }
    this.hall.crew?.step(this)
    // The picture of the last step goes first: the page writes its table from it, with the kill or the point that decided the match.
    if (over) this.finish(now)
    if (this.sim.get('tick') % 240 === 0) this.spread({ t: 'pings', ms: Array.from({ length: 8 }, (_, i) => this.people.get(i)?.trip ?? 0) })
    if (this.over) { if (now > this.over || (this.ready.size && this.folk.every(p => p.gone || this.ready.has(p)))) this.next(); return }
    // Warming up has no end, however long nobody else comes.
    if (this.warm && this.sim.get('clock') < 5000) this.sim.carry(0, 0, 5999)
    if (this.warm || this.kind !== 'casual') return
    this.alone = this.count(0) && this.count(1) ? 0 : this.alone + 1
    if (this.alone <= 480) return
    // The other side has walked out: whoever stayed has won, unless it had hardly begun.
    this.alone = 0; if (now - this.began < EARLY) this.begin(); else this.finish(now, this.count(0) ? 0 : 1)
  }
  /** Something in here went wrong for good. Everybody goes home, and nobody pays for it. */
  broke() {
    this.over = Infinity
    for (const p of this.everybody) { this.hall.free(p); p.tell({ t: 'home', why: 'The match ended because of a server error. It does not count.' }) }
  }

  // ---- Standing still ----
  private pause(): Pause | null {
    const h = this.halt, used = this.lobby?.paused ?? [false, false]
    return h && { team: h.team, by: h.name, on: h.on, left: Math.max(0, h.on ? (h.until - this.hall.now) / 1000 : (h.team === 2 ? LONG : PAUSE) / 1000), used: this.flip ? [used[1], used[0]] : [...used] }
  }
  /** In a private match: each side has one pause of a minute in a series, and a host who watches has as many as they need. */
  ask(p: Person, on: boolean) {
    const team = p.seat < 0 ? 2 : this.sim.player(p.seat, 'team'), side = this.flip ? 1 - team : team, h = this.halt, { now } = this.hall
    if (this.kind !== 'private' || this.over || (team === 2 && this.lobby?.host !== p)) return
    if (!on) {
      if (!h || (h.team !== team && this.lobby!.host !== p)) return
      // Called off before it began it is not spent. Otherwise everybody gets a moment to find their keys.
      if (h.on) h.until = Math.min(h.until, now + AGAIN); else this.halt = null
      return this.spread({ t: 'pause', pause: this.pause() })
    }
    if (h) return
    if (team < 2 && this.lobby!.paused[side]) return p.tell({ t: 'say', why: 'Your team has already used its pause.' })
    if (p.behind) p.tell({ t: 'say', why: `The match pauses now. You see it ${p.behind.ms / 1000} seconds later.` })
    this.halt = { team, name: p.name, asked: now, on: false, until: 0 }; this.spread({ t: 'pause', pause: this.pause() })
  }
  /** A match that comes back after a restart stands still until everybody is there again, or for this long. */
  waitFor(ms: number) { this.halt = { team: 2, name: '', asked: this.hall.now, on: true, until: this.hall.now + ms }; this.sim.still = true }
  private stand(h: Halt, now: number) {
    if (!h.on) {
      const phase = this.sim.get('phase'), calm = phase === 0 || (phase === 1 && !inRounds(this.setup.mode) && (now - this.hit > CALM || now - h.asked > HURRY))
      if (phase === 3) { this.halt = null; return this.spread({ t: 'pause', pause: null }) }
      if (!calm) return
      h.on = this.sim.still = true; h.until = now + (h.team === 2 ? LONG : PAUSE); if (h.team < 2) this.lobby!.paused[this.flip ? 1 - h.team : h.team] = true
      return this.spread({ t: 'pause', pause: this.pause() })
    }
    // After a restart it goes on as soon as nobody is missing.
    if (!h.name && h.until - now > AGAIN && [...this.people.values()].every(p => p.there || p.out)) { h.until = now + AGAIN; this.spread({ t: 'pause', pause: this.pause() }) }
    if (now < h.until) return
    this.halt = null; this.sim.still = false; this.spread({ t: 'pause', pause: null })
  }

  // ---- Team pings ----
  /** Casts a team ping from `p`'s live eyes, limited to three in five seconds, and tells only their own side and its coach. */
  mark(p: Person, yaw: number, pitch: number, danger: boolean, now = this.hall.now, said: unknown = 0) {
    if (p.arena !== this || this.over || p.seat < 0) return null
    let pings = this.marks.get(p.seat); if (!pings) this.marks.set(p.seat, (pings = new Pings()))
    // A call is worth hearing also when its caller looks into the sky.
    const call = Number.isInteger(said) && (said as number) > 0 && (said as number) <= 8 ? (said as number) : 0, at = (k: 'x' | 'y' | 'z') => this.sim.player(p.seat, k)
    const hit = pings.take(now, danger, () => this.sim.castMark(p.seat, yaw, pitch, danger) ?? (call && this.sim.player(p.seat, 'alive') ? { x: at('x'), y: at('y') + 1, z: at('z'), danger } : null))
    if (!hit) return null
    const team = this.sim.player(p.seat, 'team')
    const msg: Extract<ToClient, { t: 'mark' }> = { t: 'mark', by: p.seat, x: hit.x, y: hit.y, z: hit.z, danger: hit.danger, ...(call && { call }) }
    for (const [seat, o] of this.people) if (this.sim.player(seat, 'team') === team && !o.out) o.tell(msg)
    this.watchers.get(WATCHERS + team)?.tell(msg)
    return msg
  }

  // ---- The end ----
  private finish(now: number, winner = this.sim.get('winner')) {
    if (this.over) return
    if (this.halt) { this.halt = null; this.sim.still = false; this.spread({ t: 'pause', pause: null }) }
    this.over = now + SHOWN; this.after = this.then()
    const film = this.film?.end(winner, [...this.watchers.values()].flatMap(p => p.account?.id ?? [])) ?? null; this.film = null
    if (this.warm) return
    this.book.shut(); this.lobby?.won(this.flip && winner < 2 ? 1 - winner : winner)
    const next = this.lobby ? this.lobby.following() : this.after; let results = new Map<Tracked, Result>(), game = 0
    // In a series with a ready check the next match waits for everybody.
    if (next && this.lobby?.setup.check) this.over = now + READY
    // All of it is written down or none of it, and everybody hears that it is over either way.
    try { [game, results] = this.hall.store.once(() => { const all = this.tally(now, winner, film); if (this.kind !== 'private') settled(this.hall, this.run); return all }) } catch (e) { console.error(e) }
    this.lobby?.kept(game); const series = this.lobby?.seen(this.flip) ?? null
    const end = { t: 'result' as const, winner, next: (this.over - now) / 1000, then: next && { map: next.map, mode: next.mode }, series, game, film }
    for (const p of this.everybody) { const t = this.all.get(p.id), mine = { ...end, result: (t && results.get(t)) ?? null }; this.ends.set(p, mine); if (!p.out) p.tell(mine) }
    // Whoever left is somewhere else by now, and their page still shows the SR from before.
    for (const [t, r] of results) if (t.left && r && t.person.account?.id === t.account?.id) t.person.tell({ t: 'say', why: `The ranked match you left is over. ${r.sr === null ? 'It counts as a loss' : r.change ? `It cost you ${-r.change} SR` : 'It cost you no SR'}.`, mine: true })
    // Whoever walked out and could still have come back has nothing to come back to.
    for (const p of [...this.people.values()]) if (p.out) { this.hall.blame(p); this.leave(p) }
  }
  /** Writes down the match, and what it means for everybody with an account. */
  private tally(now: number, winner: number, film: string | null): [number, Map<Tracked, Result>] {
    const { store } = this.hall, r = this.ranked, all = [...this.all.values()].sort((a, b) => a.team - b.team || a.seat - b.seat), { map, mode } = this.setup, results = new Map<Tracked, Result>()
    if (!all.some(t => t.account)) return [0, results]
    // Whoever is still away when it ends has left it.
    for (const t of all) if (r && t.person.arena === this && t.person.out) t.left = this.stats(t.seat)
    const met = !r ? 0 : store.history.met([0, 1].map(team => all.flatMap(t => (t.team === team ? [t.account!.id] : []))), dayStart(this.hall.date()))
    if (r?.queue === 'duel' && all.length === 2 && met + 1 >= ENOUGH.duel) this.hall.waits.tire(all[0].account!.id, all[1].account!.id, now, dayStart(this.hall.date()) + DAY - this.hall.date())
    if (r) for (const [t, result] of store.ladder.settle(all.map(t => ({ key: t, account: t.account!.id, party: t.party, team: t.team, left: !!t.left, away: t.person.arena === this && t.person.gone > 0 && now - t.person.gone > MISSED })), winner, r.queue, r.input, this.hall.today(), met >= ENOUGH[r.queue])) results.set(t, result)
    const lines = all.map((t): Line => {
      const s = t.left ?? this.stats(t.seat), m = t.mark, x = results.get(t)
      return { seat: t.seat, team: t.team, name: t.name, look: t.person.look, guest: !t.account, pad: t.person.pad, left: !!t.left, ...s, firsts: m.firsts, falls: m.falls, trades: m.trades, clutches: m.clutches, shots: m.shots, hits: m.hits, heads: m.heads, streak: m.streak, multi: m.multi, guns: [...m.guns.values()].sort((a, b) => b[1] - a[1] || b[2] - a[2]), sr: x?.sr ?? null, change: x && x.sr !== null && (x.played > PLACEMENTS || x.note === 'again') ? x.change : null }
    })
    const kept: Omit<Kept, 'id' | 'series'> = { at: this.hall.date(), seconds: Math.round((now - this.began) / 1000), map, mode, kind: this.kind, queue: r?.queue ?? null, input: r?.input ?? null, season: store.ladder.season, score: [this.sim.get('score_a'), this.sim.get('score_b')], winner, film, lines, legs: this.tale.legs, teams: [this.teams[0].name, this.teams[1].name] }, l = this.lobby
    return [store.history.write(kept, all.map(t => ({ account: t.account?.id ?? null, seconds: Math.round((now - t.since) / 1000) })), { seen: [...this.watchers.values()].flatMap(p => p.account?.id ?? []), series: l?.series ? l.series.games.find(Boolean) ?? 0 : null, swap: this.flip !== !!l?.crossed }), results]
  }
}
