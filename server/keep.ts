/** Carries everything that is going on over a new start of the server: matches with every bullet in the air, lobbies, series and queues. Pages come back by themselves, and find their seats. */
import type { Load } from '../shared/classes.ts'
import { wholeMap } from '../shared/maps/index.ts'
import type { Look } from '../shared/look.ts'
import { setupFor } from '../shared/modes.ts'
import { WATCHERS, type Game, type Input, type Queue, type Series, type Setup } from '../shared/net.ts'
import type { GunLine } from '../shared/record.ts'
import type { Sim } from '../shared/sim.ts'
import { countFrom, type Arena, type Kind, type Tracked } from './arena.ts'
import type { Mark, Tale } from './book.ts'
import type { Hall } from './hall.ts'
import { Lobby } from './lobby.ts'
import { Person, type Waiting } from './person.ts'

/** How old a note may be, and how long a match waits for its people, in ms. */
const OLD = 300e3, WAIT = 25e3
type Who = { id: number; key: string; name: string; look: Look; load: Load; pad: boolean; account: number | null; mode: number; out: number; bot?: true }
type Seat = Omit<Tracked, 'person' | 'account' | 'mark'> & { who: number; mark: Omit<Mark, 'guns'> & { guns: [number, GunLine][] } }
type Match = { kind: Kind; setup: Setup; place: string; form: string; playlist: number; lobby: string | null; ranked: { queue: Queue; input: Input } | null; run: number; flip: boolean; warm: boolean; age: number; sim: ReturnType<Sim['save']>; score: [number, number]; clock: number; attack: number; all: Seat[]; watchers: [number, number][]; srs: [number, number | null][]; waits?: Wait[]; /** It is over, and this comes next. */ after?: Arena['after']; /** What a note from an older server does not have. */ tale?: Tale }
/** Somebody in a queue, or where they were in it. */
type Wait = Omit<Waiting, 'party' | 'since'> & { waited: number; party: number[] }
type Room = { code: string; room: boolean; doors?: boolean; host: number; people: [number, number][]; setup: Setup; place: string; series: Series | null; last?: number; crossed?: boolean; broken: Game | null; paused: [boolean, boolean]; named?: number[] }
type Note = { at: number; rules: string; people: Who[]; matches: Match[]; lobbies: Room[]; waits: Wait[] }

/** What a note from an older server does not say of a seat. */
const NEW = { party: '', spent: 0, harm: 0, pad: false }
/** What a map is made of, as a few letters: a match can only go on exactly where it was on the same ground. */
const formOf = (place: string) => { const m = wholeMap(place); return Bun.hash(JSON.stringify([m.solids, m.spots, m.bounds])).toString(36) }

/** Everything there is to go on with, or null if there is nothing. `rules` names the rules the matches were played by. */
export function freeze(hall: Hall, rules: string, forms = new Map<string, string>()): string | null {
  const { now } = hall, wait = ({ since, party, ...w }: Waiting): Wait => ({ ...w, waited: now - since, party: party.map(p => p.id) }), form = (place: string) => { let f = forms.get(place); if (!f) forms.set(place, (f = formOf(place))); return f }
  const matches = [...hall.arenas].filter(a => a.people.size && (!a.over || a.after)).map((a): Match => ({
    kind: a.kind, setup: a.setup, place: a.place, form: form(a.place), playlist: a.playlist, lobby: a.lobby?.code ?? null, ranked: a.ranked, run: a.run, flip: a.flip, warm: a.warm, age: now - a.began, sim: a.sim.save(), ...a.standing,
    srs: [...a.srs], tale: a.tale, watchers: [...a.watchers].map(([chair, p]) => [chair, p.id]), waits: [...new Set(a.waits.values())].map(wait), after: a.after,
    all: [...a.all.values()].map(({ person, account: _, mark, since, ...t }) => ({ ...t, since: now - since, who: person.id, mark: { ...mark, guns: [...mark.guns] } })),
  }))
  // A draft goes back to where it came from: everybody in it is found again at once.
  const waits = new Set([...hall.waits.people.map(p => p.wait!), ...[...hall.drafts].flatMap(d => [...d.waits.values()])])
  const lobbies = [...hall.lobbies.values()].map((l): Room => ({ code: l.code, room: l.room, doors: l.doors, host: l.host.id, people: [...l.people].map(([p, team]) => [p.id, team]), setup: l.setup, place: l.place, series: l.series, last: l.last, crossed: l.crossed, broken: l.broken, paused: l.paused, named: [...l.named].map(p => p.id) }))
  if (!matches.length && !waits.size && !lobbies.length) return null
  // Whoever has left a match has still played it, and pays for it when it ends.
  const played = new Set([...hall.arenas].flatMap(a => [...a.all.values()].map(t => t.person))), bots = [...hall.lobbies.values()].flatMap(l => l.bots)
  return JSON.stringify({
    at: Date.now(), rules, matches, lobbies, waits: [...waits].map(wait),
    people: [...new Set([...hall.people.values(), ...bots, ...played])].filter(p => p.arena || p.wait || p.draft || p.lobby || played.has(p)).map(p => ({ id: p.id, key: p.key, name: p.name, look: p.look, load: p.load, pad: p.pad, account: p.account?.id ?? null, mode: p.mode, out: p.out ? now - p.out : 0, ...(p.bot && { bot: true as const }) })),
  } satisfies Note)
}

/** Writes the note for a server that may be gone in a moment. False if there is nothing to go on with. */
export function leave(hall: Hall, rules: string, forms?: Map<string, string>) {
  const note = freeze(hall, rules, forms)
  hall.store.once(() => { if (note) hall.store.leaveNote('running', note); else hall.store.takeNote('running'); hall.store.takeNote('ended') }); hall.ended.clear(); return !!note
}
/** A match is over and counts. Should the server die before it writes the next note, the last one still has it going on: it must not be played to its end twice. */
export function settled(hall: Hall, run: number) { hall.ended.add(run); hall.store.leaveNote('ended', JSON.stringify([...hall.ended])) }
/** Goes on with what the last note says, if there is one. Says with how many matches. */
export function find(hall: Hall, rules: string) { const note = hall.store.takeNote('running'), ended = hall.store.takeNote('ended'); return note ? thaw(hall, note, rules, ended ? JSON.parse(ended) as number[] : []) : 0 }

/** Puts all of it back. Everybody counts as gone until their page has a line again. */
export function thaw(hall: Hall, text: string, rules: string, ended: readonly number[] = []) {
  const note = JSON.parse(text) as Note, { now } = hall; if (Date.now() - note.at > OLD) return 0
  // Whoever plays an open match stays for the next one, also when this one ended after the last note.
  const done = (m: Match) => !!m.after || ended.includes(m.run); note.matches = note.matches.filter(m => m.kind === 'casual' || !done(m)); countFrom(Math.max(0, ...ended))
  const people = new Map(note.people.map(w => {
    const p = new Person(null); Object.assign(p, { key: w.key, name: w.name, look: w.look, load: w.load, pad: w.pad, mode: w.mode, account: w.account === null ? null : hall.store.account(w.account), gone: w.bot ? 0 : now, out: w.out ? now - w.out : 0, bot: !!w.bot })
    if (!p.bot) hall.people.set(p.key, p); return [w.id, p]
  })), wait = ({ waited, party, ...w }: Wait): Waiting => ({ ...w, since: now - waited, party: party.flatMap(id => people.get(id) ?? []) })
  const lobbies = new Map(note.lobbies.map(r => {
    const all = r.people.flatMap(([id, team]): [Person, number][] => { const p = people.get(id); return p ? [[p, team]] : [] }), l = new Lobby(r.code, people.get(r.host) ?? all[0][0], () => hall.now, hall.stands)
    Object.assign(l, { room: r.room, doors: r.doors ?? true, setup: { ...l.setup, ...r.setup }, place: r.place, series: r.series && { ...r.series, games: r.series.games ?? [] }, last: r.last ?? 0, crossed: !!r.crossed, broken: r.broken, paused: r.paused }); for (const [p, team] of all) { l.people.set(p, team); p.lobby = l }
    for (const id of r.named ?? []) { const p = people.get(id); if (p && l.people.has(p)) l.named.add(p) }
    hall.lobbies.set(l.code, l); return [r.code, l]
  }))
  for (const m of note.matches) {
    const lobby = m.lobby === null ? null : lobbies.get(m.lobby) ?? null, a = hall.arena(m.kind, { ...setupFor(m.setup.mode, m.setup.map), ...m.setup }, m.place, m.playlist, lobby, m.ranked), same = rules === note.rules && formOf(m.place) === m.form, seated = m.all.filter(t => m.sim.seats.includes(t.seat) && !t.left && people.has(t.who))
    if (lobby) lobby.arena = a
    // Should somebody walk out before it counts, the others go back to where they were in the queue.
    a.waits = new Map((m.waits ?? []).map(wait).flatMap(w => w.party.map((p): [Person, Waiting] => [p, w])))
    countFrom(m.run)
    const part = ({ who, mark, since, ...t }: Seat) => ({ ...NEW, ...t, since: now - since, mark: { ...mark, guns: new Map(mark.guns) } }), only = (t: Seat) => { const p = people.get(t.who); if (p) a.all.set(p.id, { ...part(t), person: p, account: p.account }) }
    a.flip = m.flip; for (const [id, sr] of m.srs) { const p = people.get(id); if (p) a.srs.set(p.id, sr) }
    if (done(m)) {
      for (const t of seated) a.enter(people.get(t.who)!, t.team)
      a.goOn(m.after)
    } else if (same) {
      a.sim.load(m.sim); a.warm = m.warm; a.run = m.run; a.began = now - m.age
      for (const t of m.all) if (seated.includes(t)) a.resume(people.get(t.who)!, t.seat, part(t)); else only(t)
      // A seat whose player we do not know any more is free.
      for (const seat of m.sim.seats) if (!a.people.has(seat)) a.sim.stand(seat)
      if (m.tale) a.tale = m.tale; a.note()
    } else {
      // Other rules, or another ground: the match begins again from its score.
      for (const t of seated) a.enter(people.get(t.who)!, t.team)
      a.begin(m.warm ? null : { wins: [0, 0], score: m.score, clock: m.clock }, m.attack)
      for (const t of m.all) if (t.left) only(t)
    }
    for (const [chair, id] of m.watchers) { const p = people.get(id); if (p) a.look(p, chair - WATCHERS) }
    if (a.people.size) a.waitFor(WAIT)
  }
  for (const w of note.waits) { const back = wait(w); if (back.party.length === w.party.length) hall.waits.add(back, now) }
  return note.matches.length
}
