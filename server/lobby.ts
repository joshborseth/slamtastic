/** Friends in one place: for a match or a series of their own, or to play against others together. */
import { hoursOf, inRounds, mapOf, modeAt, PLAY_MAPS, setupFor } from '../shared/modes.ts'
import { roomOn, type Game, type LobbyState, type Series, type Setup } from '../shared/net.ts'
import type { Arena } from './arena.ts'
import type { Person } from './person.ts'
import type { Veto } from './veto.ts'

export const anHour = (s: Setup) => { const all = hoursOf(s.map); return s.hour || all[Math.floor(Math.random() * all.length)] }
export const anywhere = () => anHour(setupFor(0, PLAY_MAPS[Math.floor(Math.random() * PLAY_MAPS.length)]))
/** How long a ready check runs, in ms. */
export const CHECK = 30e3

export class Lobby {
  readonly people = new Map<Person, number>()
  arena: Arena | null = null
  /** Ranked rules, until somebody wants something else. */
  setup: Setup = { ...setupFor(0, PLAY_MAPS[0]), pro: true, ff: true }; place = anHour(this.setup)
  series: Series | null = null; veto: Veto | null = null
  /** The host has opened it for a private match. Until then it is a party in the menus. */
  room = false
  /** Friends of those in it can come in without being asked. The host can shut the doors. */
  doors = true
  /** The match that was broken off: started again, it goes on. */
  broken: Game | null = null
  /** Who has said they are ready, and until when we wait for the others, or 0. */
  readonly ready = new Set<Person>(); check = 0
  /** Who was sent away and does not come back: people, and accounts as numbers below 0. */
  readonly barred = new Set<number>()
  /** Whom the host has made a captain. */
  readonly named = new Set<Person>()
  /** Which side has had its pause in this series. */
  paused: [boolean, boolean] = [false, false]
  constructor(public code: string, public host: Person, private now: () => number, private stands: (p: Person, l: Lobby) => number | null) {}
  /** Those in it who are people, and those who are not. */
  get folk() { return [...this.people.keys()].filter(p => !p.bot) }
  get bots() { return [...this.people.keys()].filter(p => p.bot) }
  /** A bot of that side, the last that came: it goes when somebody wants its place. */
  spare(team: number) { return [...this.people].findLast(([p, t]) => p.bot && t === team)?.[0] }
  /** Whether there is room on a side, among the casters or for a coach, not counting `but`. */
  open(team: number, but?: Person) { return this.count(team, but) < roomOn(team, this.setup.watch) }
  /** How many are on a side, watch, or coach a side. */
  count(team: number, but?: Person) { let n = 0; for (const [p, t] of this.people) if (t === team && p !== but) n++; return n }
  /** Who bans and picks the maps for a side: whom the host has named, the host where he plays himself, or whoever came first. A bot only where there is nobody else. */
  captain(team: number): Person | null {
    const side = [...this.people].filter(([, t]) => t === team).map(([p]) => p).sort((a, b) => +a.bot - +b.bot), here = side.filter(p => !p.gone)
    return here.find(p => this.named.has(p)) ?? (side.includes(this.host) ? this.host : here[0] ?? side[0] ?? null)
  }
  /** Who would come along into ranked. */
  get here() { return this.folk.filter(p => !p.gone) }
  get faces(): LobbyState['people'] { const lead = [this.captain(0), this.captain(1)]; return [...this.people].map(([p, team]) => ({ id: p.id, name: p.name, team, bot: p.bot, pad: p.pad, host: p === this.host, captain: p === lead[team], look: p.look, gun: p.gun, kit: p.kit, ready: p.bot || this.ready.has(p), away: p.gone > 0, sr: this.stands(p, this) })) }
  state(you: Person): LobbyState { return { code: this.code, room: this.room, doors: this.doors, host: you === this.host, you: you.id, setup: this.setup, series: this.series, last: this.last, check: this.check ? Math.max(0, (this.check - this.now()) / 1000) : 0, people: this.faces } }
  /** Tells everybody who is in the lobby right now, and not in a match or a queue. */
  spread() { for (const p of this.people.keys()) if (!p.playing && !p.wait && !p.draft) this.tell(p) }
  tell(p: Person) { if (this.veto) p.tell({ t: 'veto', veto: this.veto.state(p) }); else p.tell({ t: 'lobby', lobby: this.state(p) }) }
  /** Everybody on a side who has not said they are ready. The host has, by starting. */
  get missing() { return [...this.people].filter(([p, team]) => team < 2 && p !== this.host && !p.bot && !this.ready.has(p)).map(([p]) => p) }

  /** What will be played: the mode and the map that were picked, then on through the others. A series that was broken off goes on where it was. */
  plan(settled?: readonly Game[]) {
    const { map, best, from } = this.setup, at = PLAY_MAPS.indexOf(map as 'drydock')
    this.paused = [false, false]; this.crossed = false
    const plan = settled ? [...settled] : Array.from({ length: best }, (_, i): Game => ({ map: i ? anHour(setupFor(0, PLAY_MAPS[(at + i) % PLAY_MAPS.length])) : this.place, mode: modeAt(this.setup, i), first: -1 })), wins: [number, number] = from ? [...from.wins] : [0, 0]
    this.series = best < 2 ? null : { plan, wins: [0, 0], at: 0, won: [], games: [] }; this.score(wins)
    return this.series?.plan[this.series.at] ?? plan[0]
  }
  /** Sets the series up at a score. Who won which map is only known as long as the score is the one that was played, or all of it belongs to one side. */
  score(wins: readonly [number, number]) {
    const s = this.series; if (!s) return
    const [a, b] = wins; if (s.wins[0] !== a || s.wins[1] !== b) s.won = Array<0 | 1 | null>(a + b).fill(!b ? 0 : !a ? 1 : null)
    s.games = Array.from({ length: a + b }, (_, i) => s.games[i] ?? 0); s.wins = [a, b]; s.at = Math.min(a + b, s.plan.length - 1)
  }
  /** Writes down which side won a match of the series. A draw is played again. */
  won(team: number) { const s = this.series; if (s && (team === 0 || team === 1)) { s.wins[team]++; s.at++; s.won.push(team) } }
  /** The sides have changed places since this series began. */
  crossed = false
  /** The number the last match is kept under, for whoever wants to look at it again. */
  last = 0
  kept(game: number) { this.last = game; const s = this.series; if (s && s.won.length > s.games.length) s.games.push(game) }
  /** The next match of the series, or null when it is decided. */
  following() { const s = this.series; return s && Math.max(...s.wins) * 2 < s.plan.length ? s.plan[s.at] ?? null : null }
  /** The series as the teams of a match see it. */
  seen(flip: boolean): Series | null { const s = this.series; return s && (flip ? turned(s) : { ...s, wins: [...s.wins], won: [...s.won], games: [...s.games] }) }
}
/** The same series with the sides the other way round. The ends of the maps go along with them, unless `ends` is false. */
export const turned = (s: Series, ends = true): Series => ({ at: s.at, games: [...s.games], wins: [s.wins[1], s.wins[0]], won: s.won.map(w => (w === null ? w : w ? 0 : 1)), plan: s.plan.map(g => (g.first < 0 || !ends ? g : { ...g, first: 1 - g.first })) })
/** Which side attacks first, or -1, and whether the sides change places: where there are no rounds, an end of the map belongs to a team. */
export const ends = (g: Game) => ({ attack: g.first >= 0 && inRounds(g.mode) ? g.first : -1, flip: g.first === 1 && !inRounds(g.mode) })
/** The map a place is, whatever the hour. */
export const mapIn = (place: string) => mapOf(place).of ?? place
