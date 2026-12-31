/** What the bots of all matches think. A match gives a step of the rules' memory, and gets back what each of its bots does next. Knows nothing of threads: crew.ts sees to those. */
import type { Command, Happening } from '../../shared/net.ts'
import type { Recorded } from '../../shared/sim.ts'
import { Brain } from './brain.ts'
import type { Ground } from './ground.ts'
import { heard } from './heard.ts'
import { Sights } from './sights.ts'
import { Squad } from './squad.ts'

/** How good each of `BOTS` in shared/modes.ts is. Each of them gets about half as many kills against the next one as that one gets; below 0 they only aim and react worse still. */
export const SKILLS: readonly number[] = [-0.4, 0.2, 0.6, 0.9]
/** `skill` is a place in `SKILLS`. */
export type Table = { run: number; map: string; mode: number; skill: number }
/** `bots` are their seats in this step: people come and take one, or go. */
export type Step = Recorded & { run: number; bots: number[]; events: Happening[] }
export type Move = [seat: number, command: Command]

type Seated = Table & { squads: Squad[]; brains: Map<number, Brain> }
export class Minds {
  private tables = new Map<number, Seated>()
  begin(t: Table, g: Ground) {
    // What was learnt here in a match before is not known any more, unless one is still on.
    if (!this.uses(g)) g.forget()
    const sights = new Sights(g), skill = SKILLS[t.skill]; this.tables.set(t.run, { ...t, squads: [0, 1].map(() => new Squad(g, sights, skill)), brains: new Map() })
  }
  end(run: number) { this.tables.delete(run) }
  private uses(g: Ground) { return [...this.tables.values()].some(t => t.squads[0].g === g) }
  /** Whether a match is on there. */
  on(map: string) { return [...this.tables.values()].some(t => t.map === map) }
  step(s: Step): Move[] {
    const t = this.tables.get(s.run), moves: Move[] = []; if (!t) return moves
    for (const q of t.squads) q.bots = s.bots
    for (const seat of t.brains.keys()) if (!s.bots.includes(seat)) t.brains.delete(seat)
    for (const [seat, now] of heard(s, s.events)) {
      if (!s.bots.includes(seat)) continue
      const squad = t.squads[now.seen.find(o => o.seat === seat)!.team]; let b = t.brains.get(seat)
      if (b?.squad !== squad) t.brains.set(seat, (b = new Brain(`${seat}`, squad.g, SKILLS[t.skill], squad)))
      // One that trips over something begins anew, and the others play on.
      try { moves.push([seat, b.think(now, { mode: t.mode, map: t.map, seat, warm: false })]) } catch (e) { console.error(e); t.brains.delete(seat) }
    }
    return moves
  }
}
