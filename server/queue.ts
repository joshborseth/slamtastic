/** Who waits for ranked, and how long that will honestly take. */
import { QUEUES } from '../shared/modes.ts'
import type { Input, Queue } from '../shared/net.ts'
import { pick, sides } from './pairs.ts'
import type { Person, Waiting } from './person.ts'

type Group = Waiting & { size: number }
/** How far back arrivals are looked at, in ms, how many it takes to say anything, and the longest guess that is worth telling, in s. */
const BACK = 900e3, FEW = 3, LONGEST = 900
const AHEAD = [3, 5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240, 300, 420, 600]

export class Waits {
  readonly people: Person[] = []
  /** When somebody came into each queue in the last quarter of an hour. */
  private came = new Map<string, number[]>()
  /** Until when two accounts have met too often in duels. */
  private met = new Map<string, number>()
  constructor(private began: number) {}
  /** These two have met too often, for so long. */
  tire(a: number, b: number, now: number, ms: number) { for (const [k, t] of this.met) if (t < now) this.met.delete(k); this.met.set(`${Math.min(a, b)} ${Math.max(a, b)}`, now + ms) }
  /** For `pick`: whether they have. Only in duels, where there is nobody else in the match. */
  private worn(queue: Queue, now: number) { return queue === 'squad' || !this.met.size ? undefined : (a: Group, b: Group) => { const [x, y] = [a, b].map(g => g.party[0].account?.id ?? 0); return (this.met.get(`${Math.min(x, y)} ${Math.max(x, y)}`) ?? 0) > now } }
  in(queue: Queue, input: Input) { return this.people.filter(p => p.wait!.queue === queue && p.wait!.input === input) }
  /** Puts a party in. `again` are people who were in already. */
  add(w: Waiting, now: number, again = false) {
    for (const p of w.party) { p.wait = w; this.people.push(p) }
    if (!again) { const k = `${w.queue} ${w.input}`, l = (this.came.get(k) ?? []).filter(t => now - t < BACK); l.push(...w.party.map(() => now)); this.came.set(k, l.slice(-200)) }
  }
  remove(w: Waiting) { for (const p of w.party) { p.wait = null; const i = this.people.indexOf(p); if (i >= 0) this.people.splice(i, 1) } }
  private groups(queue: Queue, input: Input): Group[] { return [...new Set(this.in(queue, input).map(p => p.wait!))].filter(w => w.party.every(p => !p.gone)).map(w => ({ ...w, size: w.party.length })) }
  /** Two sides that can play right now, taken out of the queue, or null. */
  match(queue: Queue, input: Input, now: number): [Waiting[], Waiting[]] | null {
    const { size } = QUEUES[queue], g = pick(this.groups(queue, input), size, now, undefined, this.worn(queue, now)); if (!g) return null
    // Which of them is Vanguard is for chance to say.
    const [a, b] = sides(g, size / 2)!.map(side => side.map(u => u.party[0].wait!)), both: [Waiting[], Waiting[]] = Math.random() < 0.5 ? [a, b] : [b, a]
    for (const w of both.flat()) this.remove(w)
    return both
  }
  /** How many seconds it will still take for one who waits, or null when nobody can say. If those who are here are enough, it is the moment from which they are near enough to each other.
   *  Otherwise it is how long the rest will take at the pace at which people have come lately. */
  guess(w: Waiting, now: number): number | null {
    const { size } = QUEUES[w.queue], all = this.groups(w.queue, w.input), me = all.find(g => g.party === w.party), here = all.reduce((n, g) => n + g.size, 0)
    if (me && here >= size) for (const t of AHEAD) if (pick(all, size, now + t * 1000, me, this.worn(w.queue, now))) return t
    const came = (this.came.get(`${w.queue} ${w.input}`) ?? []).filter(t => now - t < BACK), mine = came.filter(t => t >= w.since && t < w.since + 1).length, need = Math.max(1, size - here)
    if (came.length - Math.min(mine, w.party.length) < FEW) return null
    const each = Math.min(BACK, Math.max(60e3, now - this.began)) / came.length / 1000, s = Math.round(need * each)
    return s <= LONGEST ? Math.max(5, s) : null
  }
}
