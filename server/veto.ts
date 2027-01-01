/** Before a series: the captains ban and pick its maps in turn, and whoever did not pick a map picks the end to begin from. */
import { ORDER, poolOf, setupFor, teamsOf } from '../shared/modes.ts'
import type { Game, Turn, Veto as Told } from '../shared/net.ts'
import { anHour, type Lobby } from './lobby.ts'
import type { Person } from './person.ts'

/** How long a captain has for a turn, and how long everybody looks at the plan once it stands, in ms. */
const TURN = 20e3, SHOW = 6e3
/** A bot makes up its mind sooner. */
const BOT = 2e3
/** All turns of a best of `best`, mode by mode. Each side bans one map of a mode as long as enough are left to play, then the maps are picked. The side that begins a mode is the one that did not begin the one before. */
export function turnsOf(best: number): Turn[] {
  const modes = ORDER.slice(0, best), out: Turn[] = []; let first = 0
  for (const mode of new Set(modes)) {
    const games = modes.flatMap((m, i) => (m === mode ? [i] : [])), pool = poolOf(mode).length, bans = Math.min(2, Math.max(0, pool - games.length))
    for (let i = 0; i < bans; i++) out.push({ what: 'ban', team: (first + i) % 2, mode, game: -1, map: '', end: -1 })
    // With an odd number of bans the other side picks first, so that neither of them has the say in everything.
    games.forEach((game, i) => {
      const team = (first + bans + i) % 2, only = pool - bans - i === 1
      out.push({ what: 'pick', team: only ? 2 : team, mode, game, map: '', end: -1 }, { what: 'end', team: 1 - team, mode, game, map: '', end: -1 })
    })
    first = 1 - first
  }
  return out
}

export class Veto {
  readonly turns: Turn[]; at = 0; until: number; readonly plan: Game[]
  constructor(private lobby: Lobby, private now: () => number) { const { best } = lobby.setup; this.turns = turnsOf(best); this.plan = ORDER.slice(0, best).map(mode => ({ map: '', mode, first: -1 })); this.until = now() + TURN; this.leftovers() }
  get done() { return this.at >= this.turns.length }
  /** What can still be taken in this turn. */
  get maps(): string[] { const t = this.turns[this.at]; return !t || t.what === 'end' ? [] : poolOf(t.mode).filter(m => !this.turns.some(o => o.mode === t.mode && o.what !== 'end' && o.map === m)) }
  state(you: Person): Told { return { turns: this.turns, at: this.at, maps: this.maps, left: Math.max(0, (this.until - this.now()) / 1000), captains: [this.lobby.captain(0)?.id ?? -1, this.lobby.captain(1)?.id ?? -1], you: you.id, host: this.lobby.host === you, plan: this.plan, people: this.lobby.faces, teams: teamsOf(this.lobby.setup.names) } }
  /** A captain has made up their mind about turn `at`. What comes too late for it is not meant for the next one. */
  take(p: Person, n: number, at = this.at) { const t = this.turns[this.at]; if (t && at === this.at && this.lobby.captain(t.team) === p) this.settle(n) }
  private settle(n: number) {
    const t = this.turns[this.at], { maps } = this
    if (t.what === 'end') { if (n !== 0 && n !== 1) return; t.end = n; t.map = this.plan[t.game].map; this.plan[t.game].first = n ? 1 - t.team : t.team }
    else { if (!Number.isInteger(n) || n < 0 || n >= maps.length) return; t.map = maps[n]; if (t.what === 'pick') this.plan[t.game].map = anHour(setupFor(t.mode, maps[n])) }
    this.at++; this.until = this.now() + (this.done ? SHOW : TURN); this.leftovers(); this.lobby.spread()
  }
  /** Where only one map is left nobody has to pick it. */
  private leftovers() { if (this.turns[this.at]?.team === 2) this.settle(0) }
  /** Chance decides for a captain who does not. True once the plan stands and everybody has seen it. */
  step() {
    const quick = !this.done && this.lobby.captain(this.turns[this.at].team)?.bot ? TURN - BOT : 0; if (this.now() < this.until - quick) return false
    if (this.done) return true
    this.settle(Math.floor(Math.random() * (this.turns[this.at].what === 'end' ? 2 : this.maps.length))); return false
  }
}
