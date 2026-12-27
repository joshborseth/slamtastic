/** A ranked match that is found but not begun: each side bans one of three maps, and one of those that are left is played. */
import { poolOf, setupFor } from '../shared/modes.ts'
import type { Draft as Told, Input, Queue } from '../shared/net.ts'
import { anHour } from './lobby.ts'
import type { Person, Waiting } from './person.ts'

/** How long the vote runs, how long the map is shown, and how long we wait for somebody whose line dropped, in ms. */
const VOTE = 14e3, SHOW = 3.5e3
export const LOST = 15e3
const some = <T,>(all: readonly T[]) => all[Math.floor(Math.random() * all.length)]
export const shuffled = <T,>(all: readonly T[]) => { const l = [...all]; for (let i = l.length - 1; i > 0; i--) { const k = Math.floor(Math.random() * (i + 1)); [l[i], l[k]] = [l[k], l[i]] } return l }

export class Draft {
  readonly votes = new Map<Person, number>(); bans: [number, number] = [-1, -1]; place = ''; until: number
  /** Who was found with a controller. What somebody picks up from now on changes neither the queue nor what they may play with. */
  readonly pads: ReadonlySet<Person>
  constructor(readonly queue: Queue, readonly input: Input, readonly mode: number, /** Who plays, and on which side. */ readonly people: Map<Person, number>, readonly srs: Map<Person, number | null>, /** Where they were in the queue, should somebody walk out. */ readonly waits: Map<Person, Waiting>, private now: () => number, readonly maps: readonly string[] = shuffled(poolOf(mode)).slice(0, 3)) { this.until = now() + VOTE; this.pads = new Set([...people.keys()].filter(p => p.pad)) }
  private tally(team: number) { return this.maps.map((_, i) => [...this.votes].filter(([o, v]) => v === i && this.people.get(o) === team).length) }
  private state(p: Person): Told {
    const team = this.people.get(p)!
    return { queue: this.queue, input: this.input, mode: this.mode, maps: [...this.maps], team, you: p.id, left: Math.max(0, (this.until - this.now()) / 1000), votes: this.tally(team), mine: this.votes.get(p) ?? -1, bans: this.bans, map: this.place, people: [...this.people].map(([o, t]) => ({ id: o.id, name: o.name, look: o.look, team: t, pad: this.pads.has(o), gun: o.gun, sr: this.srs.get(o) ?? null, away: o.gone > 0 })) }
  }
  tell(p: Person) { p.tell({ t: 'draft', draft: this.state(p) }) }
  spread() { for (const p of this.people.keys()) this.tell(p) }
  vote(p: Person, map: number) {
    if (this.place || !Number.isInteger(map) || map < 0 || map >= this.maps.length) return
    // Once everybody has said something there is a moment to think again, and no more.
    this.votes.set(p, map); if (this.votes.size === this.people.size) this.until = Math.min(this.until, this.now() + 1000)
    this.spread()
  }
  /** Counts the votes, and draws the map from what is left. A side that does not vote bans nothing. */
  settle() {
    for (const team of [0, 1]) { const n = this.tally(team), most = Math.max(...n); if (most) this.bans[team] = some(n.flatMap((x, i) => (x === most ? [i] : []))) }
    this.place = anHour(setupFor(this.mode, some(this.maps.filter((_, i) => !this.bans.includes(i))))); this.until = this.now() + SHOW; this.spread()
  }
}
