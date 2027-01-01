/** Everything between coming in and leaving: matches, lobbies, queues, and who is allowed into which. */
import { Core } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import { inRounds, lengthOf, MODES, PLAY_MODES, QUEUES, setupFor, tidySetup } from '../shared/modes.ts'
import { dayOf, dayStart, ENOUGH, strength } from '../shared/ranks.ts'
import { handOf, whyQueue } from '../shared/queues.ts'
import { across, CODE, IDLE, type Command, type From, type Game, type Input, type Queue, type Setup } from '../shared/net.ts'
import { Arena, EARLY, type Camera, type Kind, type Shoot } from './arena.ts'
import type { Players } from './bots/crew.ts'
import { recruit } from './bots/recruit.ts'
import { Draft, LOST } from './draft.ts'
import { anHour, anywhere, CHECK, ends, Lobby, mapIn, turned } from './lobby.ts'
import { newKey, Person, type Waiting } from './person.ts'
import { Waits } from './queue.ts'
import type { Account, Store } from './store.ts'
import { Veto } from './veto.ts'

/** How long a seat is kept for somebody whose line dropped, or who walked out of ranked, in ms, and how long somebody may stand around. */
export const KEEP: Record<Kind, number> = { ranked: 120e3, private: 300e3, casual: 30e3 }
const NOWHERE = 20e3, IDLING = 150e3, FIRST = 'left in the first minute, so the match does not count.'
const names = (l: readonly Person[]) => l.map(p => p.name).join(', ')
const span = (s: number) => (s < 90 ? `${Math.ceil(s)} seconds` : `${Math.ceil(s / 60)} minutes`)

export class Hall {
  readonly people = new Map<string, Person>()
  readonly arenas = new Set<Arena>()
  readonly lobbies = new Map<string, Lobby>()
  readonly drafts = new Set<Draft>()
  /** Which matches have been written down since the last note of all that goes on (keep.ts). */
  readonly ended = new Set<number>()
  /** The hall's own clock in ms. It only ever goes forward, whatever happens to that of the machine. */
  now = Date.now()
  /** The time of day, for what is written down. */
  date = () => Date.now()
  today = () => dayOf(this.date())
  readonly waits = new Waits(this.now)
  /** Where the next new match is played. Drawn ahead, so that whoever is about to play can have it by then. */
  private next = anywhere()
  /** Whoever makes films of matches: one line in main.ts puts them here. */
  films: { roll(s: Shoot): Camera } | null = null
  /** Whoever plays the bots, in the same way. Without them they only stand there. */
  crew: Players | null = null
  constructor(readonly store: Store, private rules: WebAssembly.Module) {}
  /** Fresh rules for one match, with memory of their own. */
  core() { return Core.now(this.rules) }
  /** Those with a line open right now. */
  get online() { let n = 0; for (const p of this.people.values()) if (!p.gone) n++; return n }
  /** How many are in a match of each mode, ranked and private ones too. */
  get modes() { const n: number[] = MODES.map(() => 0); for (const a of this.arenas) n[a.setup.mode] += a.folk.length; return n }
  /** How many are in ranked, waiting, choosing maps or playing. */
  get queues() {
    const n: Record<Queue, Record<Input, number>> = { duel: { pad: 0, mouse: 0 }, squad: { pad: 0, mouse: 0 } }
    for (const p of this.waits.people) n[p.wait!.queue][p.wait!.input]++
    for (const d of this.drafts) n[d.queue][d.input] += d.people.size
    for (const a of this.arenas) if (a.ranked) n[a.ranked.queue][a.ranked.input] += a.people.size
    return n
  }

  arena(kind: Kind, setup: Setup, place: string, playlist = -1, lobby: Lobby | null = null, ranked: Arena['ranked'] = null) {
    const a = new Arena(this, kind, setup, playlist, lobby, ranked, place)
    this.arenas.add(a)
    return a
  }

  // ---- In and out ----
  /** Takes someone out of the match they are in, or are waiting for. Whoever waits with them stops waiting too. */
  private pull(p: Person) {
    const { wait: w, draft: d } = p
    if (w) { this.waits.remove(w); this.tellQueue(w.queue, w.input); for (const o of w.party) if (o !== p) this.home(o) }
    if (d) { this.blame(p, d.waits.get(p)?.party); this.scrap(d, p) }
    p.arena?.leave(p)
  }
  /** Takes someone out of whatever they are in. */
  free(p: Person) { this.pull(p); this.part(p); p.behind = null }
  /** Takes someone out of their lobby, and out of nothing else. */
  private part(p: Person) {
    const l = p.lobby; if (!l) return
    l.people.delete(p); l.ready.delete(p); l.named.delete(p); p.lobby = null
    if (!l.folk.length) { this.clear(l); this.lobbies.delete(l.code); return }
    // Only the host can end a match, so whoever leads from now on has to know it in the middle of one.
    if (l.host === p) { l.host = l.folk.find(o => !o.gone) ?? l.folk[0]; if (l.arena && l.host.arena === l.arena) this.company(l.host) }
    // One side alone has nobody to ban maps against.
    if (l.veto && (!l.count(0) || !l.count(1))) l.veto = null
    l.spread()
  }
  /** Back to their lobby if they have one, or home. Whoever still has a seat in a ranked match hears that too. */
  home(p: Person) { if (this.busy(p)) return; if (p.lobby) p.lobby.tell(p); else p.tell({ t: 'home' }); this.tellBack(p) }
  private tellBack(p: Person) { if (p.out) p.tell({ t: 'back', left: Math.max(0, (p.out + KEEP.ranked - this.now) / 1000) }) }
  /** They want out. Whoever plays or waits with a party goes back to it, unless they want out of the `party` too. Everybody else goes home. */
  leave(p: Person, party = false) {
    if (p.playing && p.arena!.stepOut(p)) return this.home(p)
    const seat = p.out
    if (!party && p.lobby && (p.playing ? p.arena!.lobby !== p.lobby : p.wait || p.draft)) { this.pull(p); return this.home(p) }
    // A seat that is still kept outlasts everything but the next match.
    if (seat) { const { arena } = p; p.arena = null; this.free(p); p.arena = arena; return this.home(p) }
    this.free(p); p.tell({ t: 'home' })
  }
  /** Whether somebody is in the middle of something. A second press on what brought them there must not take them out of it again. */
  private busy(p: Person) { return (p.playing && !p.arena!.over) || !!p.wait || !!p.draft }
  /** That does not work, and why. They stay where they are. */
  private refuse(p: Person, why: string, wait?: number) { if (p.lobby || p.playing || this.busy(p)) { this.home(p); p.tell({ t: 'say', why, wait }) } else { p.tell({ t: 'home', why, wait }); this.tellBack(p) } }
  /** Back into the ranked match they walked out of. */
  comeBack(p: Person) { if (!p.out || !p.arena) return this.home(p); if (this.busy(p)) return; p.arena.returns(p); p.moved = this.now; p.arena.again(p) }
  /** Leaving ranked costs time, more every time. Where it undoes the match for everybody, `party` are those who came along: they are a step behind, so that nobody brings somebody whose job it is to walk out. */
  blame(p: Person, party: readonly Person[] = []) {
    for (const o of [p, ...party.filter(o => o !== p)]) {
      if (!o.account) continue
      // A disk that is full must not keep anybody in a match, nor the others in one that is over.
      try { this.store.ladder.blame(o.account.id, this.date(), o !== p) } catch (e) { console.error(e) }
      const wait = this.store.ladder.waits(o.account.id, this.date())
      if (wait) o.tell({ t: 'say', why: `${o === p ? 'You left a ranked match.' : `${p.name} from your party left another ranked match.`} Ranked is closed for you for ${span(wait)}.`, wait })
    }
  }

  // ---- Quick play ----
  /** An arena at the place that was drawn ahead. */
  private fresh(mode: number, playlist: number) { const place = this.next; this.next = anywhere(); return this.arena('casual', setupFor(mode, mapIn(place)), place, playlist) }
  /** The open match somebody who wants to play this gets into: the fullest one with room for all of them on one side. */
  private open(mode: number, many = 1) { return [...this.arenas].filter(a => a.kind === 'casual' && a.people.size + many <= 8 && Math.min(a.count(0), a.count(1)) + many <= 4 && (mode < 0 || a.playlist === mode)).sort((a, b) => b.people.size - a.people.size)[0] as Arena | undefined }
  /** Where somebody most likely plays next. */
  soon(p: Person) { return (p.playing && p.arena!.soon) || p.draft?.place || p.lobby?.place || (p.wait ? this.next : this.open(-1)?.soon ?? this.next) }
  /** Everybody who comes along when `p` looks for a match: the whole lobby for its host, or nobody else. Null for somebody who has to wait for the host, or for friends who are still playing. */
  private party(p: Person) {
    const l = p.lobby
    // Alone in a lobby one keeps it, so that its code goes on being good, unless it is the lobby of the match one comes from.
    if (!l || l.folk.length < 2) { if (!l || (p.playing && p.arena!.lobby === l)) this.free(p); else this.clear(l); return [p] }
    if (l.host !== p || l.arena || l.veto) return null
    this.clear(l)
    const all = [...l.people.keys()].filter(o => !o.gone), busy = all.filter(o => o !== p && o.arena && !o.arena.over)
    if (busy.length) { this.home(p); p.tell({ t: 'say', why: `${names(busy)} ${busy.length > 1 ? 'are' : 'is'} still in a match.` }); return null }
    l.check = 0; l.ready.clear(); l.room = false; return all
  }
  quick(p: Person, mode: number) {
    const all = this.party(p); if (!all) return
    if (all.length > 4) return this.home(p), p.tell({ t: 'say', why: 'A team is four players at most. Play a private match, or split up.' })
    for (const o of all) this.pull(o)
    const best = this.open(mode, all.length)
    if (best) { const team = all.length > 1 ? (best.count(0) <= best.count(1) ? 0 : 1) : -1; for (const o of all) { best.enter(o, team); best.welcome(o) } return }
    const a = this.fresh(mode >= 0 ? mode : PLAY_MODES[Math.floor(Math.random() * PLAY_MODES.length)], mode)
    for (const o of all) a.enter(o, all.length > 1 ? 0 : -1)
    a.begin()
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

  // ---- Ranked ----
  rank(p: Person, queue: Queue) {
    const no = (why: string, wait?: number) => this.refuse(p, why, wait)
    if (!p.account) return no('Ranked needs an account.')
    if (p.draft) return
    const all = this.party(p); if (!all) return
    if (all.length > QUEUES[queue].size / 2) return no(queue === 'duel' ? '1v1 is played alone. Leave your party first.' : 'A ranked team is four players at most.')
    const guests = all.filter(o => !o.account)
    if (guests.length) { for (const o of guests) o.tell({ t: 'say', why: 'Your party wants to play ranked. Sign up or log in first.' }); return no(`${names(guests)} ${guests.length > 1 ? 'need' : 'needs'} an account for ranked.`) }
    for (const o of all) {
      const others = [...this.people.values()].filter(x => x !== o && x.account?.id === o.account!.id)
      // A page that was closed while it waited does not keep the next one out.
      for (const x of others) if (x.wait && x.gone) this.free(x)
      if (all.some(x => x !== o && x.account!.id === o.account!.id) || others.some(x => x.wait || x.draft || x.arena?.ranked)) return no(o === p ? 'This account is already playing ranked in another window.' : `${o.name} is already playing ranked in another window.`)
      const wait = this.store.ladder.waits(o.account!.id, this.date())
      if (wait > 0) return no(`Ranked is closed for ${o === p ? 'you' : o.name} for ${span(wait)}, because a match was left.`, wait)
    }
    for (const o of all) this.pull(o)
    // Giving up a seat that was still kept is leaving, too.
    const late = Math.max(...all.map(o => this.store.ladder.waits(o.account!.id, this.date()))); if (late > 0) return no(`You left a ranked match. Wait ${span(late)}.`, late)
    const input = this.search(queue, all)
    // Straight out of the last match on to the next one nobody hears of their lobby, and that match has changed where everybody stands.
    if (all.length > 1) for (const o of all) this.company(o)
    this.tellQueue(queue, input)
  }
  /** Puts them into the queue for what they hold. With a controller among mice somebody is as good as with it anywhere else, however little they have played there: the search goes by the better of the two. */
  private search(queue: Queue, party: Person[]) {
    const input = handOf(party), { ladder } = this.store, good = (o: Person) => Math.max(...(o.pad ? ['pad', input] as const : [input]).map(i => ladder.rating(o.account!.id, queue, i).rating))
    this.waits.add({ queue, input, since: this.now, rating: strength(party.map(good)), party }, this.now); return input
  }
  /** Somebody has put on something else, or taken something else in hand. */
  dressed(p: Person) {
    p.arena?.tellWho(); p.lobby?.spread(); const w = p.wait; if (!w) return
    if (w.party.length > 1) for (const o of w.party) this.company(o)
    this.sort(w)
  }
  /** A search goes on only in the queue for what they hold now: in the other one it begins anew. A match that is found stays what it is. */
  private sort(w: Waiting) {
    if (handOf(w.party) === w.input) return
    this.waits.remove(w); this.tellQueue(w.queue, w.input); this.tellQueue(w.queue, this.search(w.queue, w.party))
    for (const o of w.party) o.tell({ t: 'say', why: `${whyQueue(w.party, o)}. The search starts again.` })
  }
  tellQueue(queue: Queue, input: Input) {
    const l = this.waits.in(queue, input), known = new Map<Waiting, number | null>()
    for (const p of l) {
      const w = p.wait!; if (!known.has(w)) known.set(w, this.waits.guess(w, this.now))
      p.tell({ t: 'queue', queue, input, waiting: l.length, size: QUEUES[queue].size, waited: (this.now - w.since) / 1000, guess: known.get(w)! })
    }
  }
  /** Looks for people of like rating. The longer somebody waits, the wider the search. */
  private pair() {
    for (const queue of ['duel', 'squad'] as const) for (const input of ['pad', 'mouse'] as const) {
      let found = 0
      for (let both = this.waits.match(queue, input, this.now); both; both = ++found < 20 ? this.waits.match(queue, input, this.now) : null) {
        const people = new Map(both.flatMap((side, team) => side.flatMap(w => w.party.map((p): [Person, number] => [p, team])))), srs = new Map([...people.keys()].map(p => [p, this.store.ladder.rating(p.account!.id, queue, input).sr]))
        const waits = new Map(both.flat().flatMap(w => w.party.map((p): [Person, Waiting] => [p, w]))), d = new Draft(queue, input, this.mode(QUEUES[queue].modes, [...people.keys()]), people, srs, waits, () => this.now)
        for (const p of people.keys()) { p.draft = d; p.mode = d.mode }
        this.drafts.add(d); d.spread()
        const often = this.store.history.met(both.map(side => side.flatMap(w => w.party.map(p => p.account!.id))), dayStart(this.date()))
        if (often >= ENOUGH[queue]) for (const p of people.keys()) p.tell({ t: 'say', why: `You have played each other ${often} times today. This match does not change your SR.` })
      }
      if (found) this.tellQueue(queue, input)
    }
  }
  /** The mode that the fewest of them have just played. */
  private mode(modes: readonly number[], all: readonly Person[]) { const often = modes.map(m => all.filter(p => p.mode === m).length + Math.random() * 0.9); return modes[often.indexOf(Math.min(...often))] }
  /** Somebody walked out before it began. The others go on waiting where they were in the queue. */
  private scrap(d: Draft, who: Person) {
    this.drafts.delete(d)
    for (const p of d.people.keys()) p.draft = null
    this.waitOn(d.waits, who, d.queue, d.input)
  }
  /** The same once it had begun, but only just. The match counts for nobody. */
  scrapped(a: Arena, who: Person) {
    this.blame(who, a.waits.get(who)?.party); a.over = Infinity
    const all = [...a.people.values()]; for (const p of all) a.leave(p)
    this.waitOn(new Map([...a.waits].filter(([p]) => p === who || all.includes(p))), who, a.ranked!.queue, a.ranked!.input, FIRST)
    // A note of an older server does not say where they were in the queue.
    for (const p of all) if (!a.waits.has(p)) { this.home(p); p.tell({ t: 'say', why: `${who.name} ${FIRST}` }) }
  }
  private waitOn(waits: ReadonlyMap<Person, Waiting>, who: Person, queue: Queue, input: Input, what = 'left before the match began.') {
    const again: Waiting[] = []
    for (const w of new Set(waits.values())) {
      if (!w.party.includes(who) && w.party.every(p => waits.has(p))) { this.waits.add(w, this.now, true); again.push(w) }
      else for (const p of w.party) if (p !== who && waits.has(p)) this.home(p)
    }
    for (const p of waits.keys()) if (p !== who) p.tell({ t: 'say', why: `${who.name} ${what}${p.wait ? ' You are back in the queue, ahead of the others.' : ''}` })
    this.tellQueue(queue, input); for (const w of again) this.sort(w)
  }
  ban(p: Person, map: number) { p.draft?.vote(p, map) }
  /** A match is only begun with everybody there: whoever lost their line has a little while to come back, also into this. */
  private draw() {
    for (const d of [...this.drafts]) {
      const lost = [...d.people.keys()].filter(p => p.gone)
      const late = lost.find(p => this.now - p.gone > LOST); if (late) { this.pull(late); continue }
      if (this.now < d.until) continue
      if (!d.place) { d.settle(); continue }
      if (lost.length) continue
      this.drafts.delete(d)
      const a = this.arena('ranked', setupFor(d.mode, mapIn(d.place)), d.place, -1, null, { queue: d.queue, input: d.input }); a.waits = d.waits
      for (const [p, team] of d.people) { p.draft = null; a.enter(p, team, d.pads.has(p)) }
      a.begin()
    }
  }

  // ---- Lobbies ----
  /** Where somebody stands in ranked 4v4, for their friends to see: in the queue their party would play in, and for a private match with what is in their own hands. */
  readonly stands = (p: Person, l: Lobby) => (p.account ? this.store.ladder.rating(p.account.id, 'squad', handOf(l.room || p.gone ? [p] : l.here)).sr : null)
  host(p: Person) {
    this.free(p)
    const l = new Lobby(this.code(), p, () => this.now, this.stands)
    this.lobbies.set(l.code, l); l.people.set(p, 0); p.lobby = l
    l.spread()
  }
  /** A code no lobby has. */
  private code() { let c: string; do c = Array.from(crypto.getRandomValues(new Uint8Array(CODE)), x => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[x % 31]).join(''); while (this.lobbies.has(c)); return c }
  join(p: Person, code: string) {
    const l = this.lobbies.get(code.toUpperCase()), no = (why: string) => this.refuse(p, why)
    if (!l) return no('That lobby is closed.')
    if (l.barred.has(p.id) || (p.account && l.barred.has(-p.account.id))) return no('The host removed you from that lobby.')
    if (p.lobby === l) return l.arena && !p.playing ? this.late(p, l) : this.home(p)
    if (p.account && l.host.account && this.store.friends.blocks(l.host.account.id, p.account.id)) return no('That lobby is closed.')
    // Nothing is lost with a chair to watch from, so one whose owner is gone is there for the next.
    if (l.count(0) + l.count(1) > 7 && !l.bots.length && !l.open(2)) for (const [o, t] of l.people) if (t === 2 && o.gone) { this.free(o); break }
    // The smaller side first, and whoever finds both of them full watches. Who has coached a side in this match knows too much for any other place in it.
    const coached = l.arena?.coached(p) ?? -1, room = coached >= 0 ? (l.open(coached) || l.spare(coached) ? coached : -1) : [0, 1].filter(t => l.open(t)).sort((a, b) => l.count(a) - l.count(b))[0] ?? this.taken(l) ?? (l.open(2) ? 2 : -1)
    if (room < 0) return no('That lobby is full.')
    if ([...l.people.keys()].some(o => o.wait || o.draft)) return no('That party is in the queue. Try again later.')
    this.free(p); if (!l.open(room)) this.dismiss(l.spare(room)!); l.people.set(p, room); p.lobby = l; this.meet(l, p)
    if (l.arena) this.late(p, l); else { if (l.veto) this.company(p); l.spread() }
  }
  /** Whether a friend of `o` can go to them as things stand: into their party or private match while its doors are open, or into the open match they play, if nobody waits with them. */
  reaches(p: Person, o: Person) {
    const l = o.lobby, a = o.arena; if (l && (l === p.lobby || !l.doors)) return false
    if (l && (l.people.size > 1 || l.room)) return !l.barred.has(p.id) && !(p.account && l.barred.has(-p.account.id)) && (l.room ? l.open(0) || l.open(1) || l.open(2) || l.bots.length > 0 : l.people.size < 4) && ![...l.people.keys()].some(x => x.wait || x.draft)
    return o.playing && a!.kind === 'casual' && a !== p.arena && a!.people.size < 8
  }
  /** Goes to a friend: into their lobby, if they have one, and also into the open match they are playing, on their side if there is room. Whoever leads a party brings it along into a match. */
  follow(p: Person, o: Person) {
    const say = (why: string) => p.tell({ t: 'say', why }); if (this.busy(p) || p.out) return say('You are already playing or searching.')
    if (!this.reaches(p, o)) return say(`You can't join ${o.name} right now.`)
    const l = o.lobby, a = o.playing && o.arena!.kind === 'casual' ? o.arena! : null
    if (l && (l.people.size > 1 || l.room)) { this.join(p, l.code); if (p.lobby !== l || !a || a.people.size > 7) return; a.enter(p, a.sim.player(o.seat, 'team')); return a.welcome(p) }
    const all = this.party(p); if (!all) return say('Your party leader decides where you play.')
    if (a!.people.size + all.length > 8) return this.home(p), say(`There is no room for all of you in the match of ${o.name}.`)
    for (const x of all) this.pull(x)
    for (const x of all) { a!.enter(x, a!.sim.player(o.seat, 'team')); a!.welcome(x) }
  }
  doors(p: Person, open: boolean) { const l = p.lobby; if (l?.host === p && l.doors !== open) { l.doors = open; if (p.playing || p.wait || p.draft) this.company(p); l.spread() } }
  /** Whoever comes into a lobby knows the others from now on. */
  private meet(l: Lobby, p: Person) { if (p.account) try { this.store.mates.met(p.account.id, [...l.people.keys()].flatMap(o => o.account?.id ?? []), this.date()) } catch (e) { console.error(e) } }
  private late(p: Person, l: Lobby) { const a = l.arena!; if (a.sit(p, l.people.get(p)!)) { a.welcome(p); this.company(p) } else l.tell(p) }
  /** The lobby somebody leads, while it is not busy with something. */
  private mine(p: Person) { const l = p.lobby; return l?.host === p && !l.arena && !l.veto && !p.wait && !p.draft ? l : null }
  side(p: Person, team: number) {
    const l = p.lobby
    if (!l || l.arena || l.veto || p.wait || p.draft || ![0, 1, 2, 3, 4].includes(team) || (p.bot && team > 1)) return
    // On a side that is full a bot makes room, and goes to where they come from.
    if (!l.open(team, p)) { const b = p.bot ? undefined : l.spare(team), from = l.people.get(p)!; if (!b) return; if (from < 2) l.people.set(b, from); else this.dismiss(b) }
    if (team !== 2) p.behind = null
    if (l.people.get(p) !== team) l.named.delete(p)
    l.people.set(p, team); l.ready.delete(p); l.spread()
  }
  move(p: Person, id: number, team: number) { const o = [...this.mine(p)?.people.keys() ?? []].find(x => x.id === id); if (o) this.side(o, team) }
  /** The host says who bans and picks the maps for a side. */
  captain(p: Person, id: number) {
    const l = this.mine(p), o = l && [...l.people.keys()].find(x => x.id === id), team = o ? l!.people.get(o)! : 2; if (!l || !o || o.bot || team > 1) return
    for (const [q, t] of l.people) if (t === team) l.named.delete(q)
    l.named.add(o); l.spread()
  }
  swap(p: Person) {
    const l = this.mine(p); if (!l) return
    for (const [o, t] of l.people) l.people.set(o, across(t))
    // What has been played and what a side is called go along with the people.
    l.setup = { ...l.setup, names: [l.setup.names[1], l.setup.names[0]] }; if (l.series) { l.series = turned(l.series, l.setup.veto); l.crossed = !l.crossed }
    // An end that a captain has picked stays with their side. Anywhere else this is how the ends are changed, also of a match that was broken off because they were wrong.
    if (l.setup.veto && l.broken && l.broken.first >= 0) l.broken.first = 1 - l.broken.first
    if (l.setup.from) l.setup = { ...l.setup, from: { wins: [...l.setup.from.wins].reverse() as [number, number], score: [...l.setup.from.score].reverse() as [number, number], clock: l.setup.from.clock } }
    l.paused.reverse(); l.spread()
  }
  kick(p: Person, id: number) {
    const l = p.lobby, o = l?.host === p && !p.wait && !p.draft ? [...l.people.keys()].find(x => x.id === id && x !== p) : undefined
    if (!l || !o) return
    if (o.bot) { this.dismiss(o); if (l.veto && (!l.count(0) || !l.count(1))) l.veto = null; return l.spread() }
    l.barred.add(o.id); if (o.account) l.barred.add(-o.account.id)
    // A guest is somebody new with every page they open. So the lobby has a new code from now on, and they do not know it.
    this.lobbies.delete(l.code); l.code = this.code(); this.lobbies.set(l.code, l)
    // A match that is not of this lobby is none of the host's business.
    const why = 'The host removed you from the lobby.'; if (o.arena && o.arena !== l.arena) { this.part(o); this.company(o); o.tell({ t: 'say', why }) } else { this.free(o); o.tell({ t: 'home', why }) }
    if (p.account && o.account) this.store.mates.part(p.account.id, o.account.id)
  }
  /** The host puts a bot on a side. */
  bot(p: Person, team: number) { const l = this.mine(p); if (l?.room && (team === 0 || team === 1) && l.open(team)) { this.hire(l, team); l.spread() } }
  /** One in every open seat, or none at all. */
  bots(p: Person, on: boolean) { const l = this.mine(p); if (!l?.room) return; if (on) for (const t of [0, 1]) while (l.open(t)) this.hire(l, t); else this.clear(l); l.spread() }
  private hire(l: Lobby, team: number) { const b = recruit([...l.people.keys()], [...l.people].flatMap(([o, t]) => (t === team ? [o] : []))); l.people.set(b, team); b.lobby = l }
  /** Away with a bot, also out of the middle of a match. */
  private dismiss(b: Person) { b.arena?.leave(b); b.lobby?.people.delete(b); b.lobby = null }
  private clear(l: Lobby) { const { bots } = l; if (!bots.length) return; for (const b of bots) this.dismiss(b); if (!l.count(0) || !l.count(1)) l.veto = null }
  /** The side on which somebody new takes the place of a bot: the one with fewer people. */
  private taken(l: Lobby) { const folk = (t: number) => l.count(t) - l.bots.filter(b => l.people.get(b) === t).length; return [0, 1].filter(t => l.spare(t)).sort((a, b) => folk(a) - folk(b))[0] as number | undefined }
  set(p: Person, x: Partial<Setup>) {
    const l = this.mine(p); if (!l || !x || typeof x !== 'object') return
    const was = l.setup, now = (l.setup = tidySetup(was, x)), other = now.map !== was.map || now.mode !== was.mode || now.best !== was.best || now.veto !== was.veto
    if (now.map !== was.map || now.hour !== was.hour) l.place = anHour(now)
    // Something else is played now, so what was broken off is forgotten. Other maps won are only another score.
    if (other || now.hour !== was.hour) l.broken = null
    if (other) l.series = null; else if (x.from !== undefined) l.score(now.from?.wins ?? [0, 0])
    l.check = 0; l.ready.clear(); l.spread()
  }
  /** In a lobby somebody says that they are ready to begin, or not any more. After a match they have seen enough of it. */
  ready(p: Person, on: boolean) {
    if (p.playing) return p.arena!.done(p)
    const l = p.lobby; if (!l || l.arena || p.wait || p.draft) return
    if (on) l.ready.add(p); else l.ready.delete(p)
    if (l.check && !l.missing.length) this.go(l); else l.spread()
  }
  room(p: Person, on: boolean) { const l = this.mine(p); if (l && l.room !== on) { l.room = on; l.check = 0; if (!on) this.clear(l); l.spread() } }
  start(p: Person, now = false) {
    const l = this.mine(p); if (!l) return
    // Nobody is taken out of another match for this one, least of all out of ranked.
    const busy = [...l.people.keys()].filter(o => o.arena && !o.arena.over); if (busy.length) return p.tell({ t: 'say', why: `${names(busy)} ${busy.length > 1 ? 'are' : 'is'} still in a match.` })
    l.room = true
    if (!l.count(0) && !l.count(1)) return p.tell({ t: 'say', why: 'Nobody has joined a team yet. Join one first.' })
    if (l.setup.check && !now && l.missing.length) { l.check = this.now + CHECK; return l.spread() }
    this.go(l)
  }
  /** Everybody is ready. A series that was broken off goes on, a new one may begin with the captains. */
  private go(l: Lobby) {
    l.check = 0; l.ready.clear()
    const next = l.broken ?? l.following()
    if (next) return this.play(l, next)
    if (l.setup.veto && l.setup.best > 1 && l.count(0) && l.count(1)) { l.series = null; l.veto = new Veto(l, () => this.now); return l.spread() }
    this.play(l, l.plan()); l.place = anHour(l.setup)
  }
  veto(p: Person, n: number, at?: number) { p.lobby?.veto?.take(p, n, at) }
  private play(l: Lobby, game: Game) {
    const { pro, ff, from, names, out, bots } = l.setup, a = (l.arena = this.arena('private', { ...setupFor(game.mode, mapIn(game.map)), ...lengthOf(l.setup, game.mode), pro, ff, names, out, bots }, game.map, -1, l)), { flip, attack } = ends(game)
    a.flip = flip; l.broken = null
    for (const [o, team] of l.people) { this.pull(o); a.sit(o, team) }
    let at: From | null = null, first = attack
    if (from) {
      l.setup = { ...l.setup, from: null }; const { score, clock } = from
      if (score[0] || score[1] || clock) at = { ...from, score: flip ? [score[1], score[0]] : score }
      // In rounds the sides have changed ends once for each of them.
      if (at && inRounds(game.mode)) first = (first < 0 ? Math.round(Math.random()) : first) ^ ((score[0] + score[1]) & 1)
    }
    a.begin(at, first)
  }
  /** On to the next match of a series, if there is one. */
  further(l: Lobby) { const n = l.following(); if (!n) return false; this.play(l, n); return true }
  /** The host breaks a match off. Started again it goes on from the same score, unless the host sets it up anew. A veto that began with the wrong people or rules only ends. */
  stop(p: Person) {
    const l = p.lobby, a = l?.arena; if (!l || l.host !== p) return
    if (l.veto) { l.veto = null; l.spread(); for (const o of l.people.keys()) if (o !== p) o.tell({ t: 'say', why: 'The host stopped the veto.' }); return }
    if (!a || a.over) return
    if (a.decided) return p.tell({ t: 'say', why: 'That match is over.' })
    const { flip, standing: { score, clock, attack } } = a
    l.broken = { map: a.place, mode: a.setup.mode, first: inRounds(a.setup.mode) ? attack ^ ((score[0] + score[1]) & 1) : flip ? 1 : 0 }
    if (l.series) l.series.plan[l.series.at] = l.broken
    l.setup = { ...l.setup, from: { wins: l.series ? [...l.series.wins] : [0, 0], score: flip ? [score[1], score[0]] : score, clock } }
    const all = [...l.people.keys()].filter(o => o.arena === a); for (const o of all) o.behind = null; a.empty(); this.arenas.delete(a); l.spread()
    for (const o of all) o.tell({ t: 'say', why: 'The host ended the match.' })
  }
  pause(p: Person, on: boolean) { if (p.playing) p.arena!.ask(p, on) }

  // ---- Lines ----
  input(p: Person, list: Command[]) {
    if (!p.playing || p.seat < 0) return
    // The page itself marks the moves of whoever is down: that is no sign of anybody there.
    if (list.some(c => c.keys & ~(IDLE | L.WAIT) || c.mx || c.my)) p.moved = this.now
    if (this.now - p.told > 400) p.there = true
    p.arena!.sim.input(p.seat, list)
  }
  /** How long the line of somebody takes there and back, in ms. */
  line(p: Person, ms: number) { p.trip = Math.round(ms); if (p.seat >= 0) p.arena?.sim.line(p.seat, ms) }
  dropped(p: Person) {
    p.line = null; p.gone = this.now; this.known(p)
    // The file may be shut already, when it is the server that goes.
    if (p.account) try { this.store.friends.left(p.account.id, this.date()) } catch {}
  }
  /** Somebody has a line again: they hear where they are, and the others that they are back. */
  arrived(p: Person) {
    p.gone = 0; this.people.set(p.key, p); if (p.behind && !p.playing) p.behind.again(p.line)
    if (p.playing) { p.arena!.again(p); this.company(p); return true }
    if (!p.draft && !p.wait && !p.lobby && !p.out) return false
    if (p.draft || p.wait || p.lobby?.veto) this.company(p)
    if (p.wait) this.dressed(p)
    if (p.draft) p.draft.spread(); else if (p.wait) this.tellQueue(p.wait.queue, p.wait.input); else { this.home(p); if (p.lobby) { this.meet(p.lobby, p); p.lobby.spread() } }
    return true
  }
  /** With whom somebody searches, bans maps or plays may be new to them: it has changed meanwhile, or the page was loaded again. */
  private company(p: Person) { p.tell({ t: 'party', lobby: p.lobby?.state(p) ?? null }) }
  private known(p: Person) { if (p.playing) p.arena!.tellWho(); else if (p.draft) p.draft.spread(); else if (p.lobby && !p.wait) p.lobby.spread() }
  /** Who a new line belongs to, if they were here before: by the key they were given, or by their account, a place in ranked before any other. Nobody gets out of ranked by coming back as somebody else. A guest who signs up stays who they are, so that their party keeps them. */
  back(key: unknown, account: Account | null) {
    const p = typeof key === 'string' ? this.people.get(key) : undefined
    if (p && p.account?.id === account?.id) return p
    // The page that has lost its line still holds the old key. With the same one, both would take the place from each other in turns for as long as they are open.
    const left = (there: (o: Person) => unknown) => { const o = account && [...this.people.values()].find(o => o.gone && o.account?.id === account.id && there(o)); if (!o) return; this.people.delete(o.key); o.key = newKey(); this.people.set(o.key, o); return o }
    return left(o => o.arena?.ranked || o.draft || o.wait) ?? (p && !(p.wait || p.draft || p.arena?.ranked) ? p : left(o => o.arena || o.lobby))
  }
  /** Whether somebody plays or waits on another page with the same account. */
  elsewhere(p: Person) { return !!p.account && [...this.people.values()].some(o => o !== p && o.line && o.account?.id === p.account!.id && (o.lobby || this.busy(o))) }
  private slow = 0
  step(now: number) {
    this.now = Math.max(this.now, now)
    for (const a of this.arenas) {
      // One match that breaks must not stop the ones after it.
      if (a.live) try { a.step(this.now) } catch (e) { console.error(e); a.broke() }
      if (!a.live) { a.empty(); this.arenas.delete(a); if (a.lobby && !a.lobby.arena) a.lobby.spread() }
    }
    for (const p of this.people.values()) if (p.behind && !p.behind.flush(p.line)) p.behind = null
    if (this.drafts.size) this.draw()
    if (++this.slow % 60) return
    this.pair(); this.gather()
    // What a queue tells its people grows old.
    if (this.slow % 300 === 0) for (const queue of ['duel', 'squad'] as const) for (const input of ['pad', 'mouse'] as const) this.tellQueue(queue, input)
    for (const l of this.lobbies.values()) {
      if (l.veto?.step()) { const { plan } = l.veto; l.veto = null; this.play(l, l.plan(plan)) }
      // The last one who was missing may also have gone, or only watch now.
      if (l.check && !l.missing.length) { if (l.count(0) || l.count(1)) this.go(l); else { l.check = 0; l.spread() } }
      if (l.check && this.now > l.check) { const late = names(l.missing); l.check = 0; for (const p of l.people.keys()) p.tell({ t: 'say', why: `Not ready: ${late}.` }); l.spread() }
    }
    for (const p of [...this.people.values()]) {
      if (p.gone && this.now - p.gone > (p.arena ? KEEP[p.arena.kind] : NOWHERE)) { this.free(p); this.people.delete(p.key) }
      else if (p.out && this.now - p.out > KEEP.ranked) p.arena!.leave(p)
      else if (p.playing && p.arena!.ranked && !p.there && !p.arena!.over && p.gone && this.now - p.arena!.began > EARLY - 2e3 && this.now - p.arena!.began < EARLY) this.free(p)
      else if (p.playing && p.seat >= 0 && p.arena!.kind !== 'private' && !p.arena!.over && !p.gone && p.arena!.people.size > 1) {
        // Watching a round from the bench or waiting through a pause is not walking away.
        if (p.arena!.sim.still || (p.arena!.setup.mode === L.M_FUSE && !p.arena!.sim.player(p.seat, 'alive'))) p.moved = Math.min(this.now, p.moved + 1000)
        else if (this.now - p.moved > IDLING) { const { there } = p; this.free(p); p.tell({ t: 'home', why: there ? 'You were away too long and lost your place.' : 'The match took too long to load on your side and goes on without you.' }) }
      }
    }
  }
}
