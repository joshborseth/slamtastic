/** What a match has told so far, by when it happened: who took down whom, how long somebody has been at it, and the moments worth finding again. From a film all of it is known from the start. */
import * as L from '../../shared/layout.ts'
import { inRounds } from '../../shared/modes.ts'
import { CHAIN, Debts } from '../../shared/record.ts'
import type { Told } from './reel.ts'

export type Kill = { tick: number; by: number; to: number; /** Not themselves, and not one of their own. */ foe: boolean; how: number; head: boolean; far: number; x: number; z: number; /** From where, as far as that is known. */ from: [number, number] | null }
export type MarkKind = 'kill' | 'many' | 'hill' | 'plant' | 'safe' | 'boom' | 'round' | 'cap' | 'goal' | 'over'
/** A moment on the line of time. `team` is whose moment it is, 2 for nobody's. */
export type Mark = { tick: number; kind: MarkKind; team: number; seat: number; text: string }
const WORDS = ['', '', 'Double kill', 'Triple kill', 'Quad kill', 'Five in a row', 'Six in a row', 'Seven in a row', 'Eight in a row']
const last = (l: readonly number[], tick: number) => { let lo = 0, hi = l.length; while (lo < hi) { const m = (lo + hi) >> 1; if (l[m] <= tick) lo = m + 1; else hi = m } return lo }
export class Stats {
  readonly kills: Kill[] = []; readonly marks: Mark[] = []
  private got = new Map<number, number[]>(); private fell = new Map<number, number[]>()
  constructor(private side: (seat: number) => number, private name: (seat: number) => string, private places: { zones: readonly string[]; sites: readonly string[] }, private mode: number) {}
  private list(m: Map<number, number[]>, seat: number) { let l = m.get(seat); if (!l) m.set(seat, (l = [])); return l }
  heard({ tick, e }: Told, from: [number, number] | null = null) {
    const add = (kind: MarkKind, team: number, seat: number, text: string) => this.marks.push({ tick, kind, team, seat, text })
    switch (e.kind) {
      case L.E_KILL: {
        const foe = this.side(e.a) !== this.side(e.b); this.kills.push({ tick, by: e.a, to: e.b, foe, how: e.v, head: e.nx === 2, far: e.nz, x: e.x, z: e.z, from }); this.list(this.fell, e.b).push(tick); if (!foe) return
        this.list(this.got, e.a).push(tick); const n = this.chain(e.a, tick), team = this.side(e.a); add('kill', team, e.a, `${this.name(e.a)} kills ${this.name(e.b)}`)
        // The third in a row makes one deed of all of them.
        if (n > 2) { const at = this.marks.findLastIndex(m => m.kind === 'many' && m.seat === e.a && tick - m.tick < CHAIN * n); if (n > 3 && at >= 0) this.marks[at].text = `${this.name(e.a)}, ${WORDS[Math.min(n, 8)].toLowerCase()}`; else add('many', team, e.a, `${this.name(e.a)}, ${WORDS[Math.min(n, 8)].toLowerCase()}`) }
        return
      }
      case L.E_ZONE: return add('hill', 2, 99, this.places.zones[e.a] ?? 'New hill')
      case L.E_PLANT: return add('plant', this.side(e.a), e.a, `Bomb planted at ${this.places.sites[e.b] ?? 'AB'[e.b]}`)
      case L.E_DEFUSE: return add('safe', this.side(e.a), e.a, `Defused by ${this.name(e.a)}`)
      case L.E_BOOM: return add('boom', 2, 99, 'Bomb exploded')
      case L.E_LIVE: return add('round', 2, 99, inRounds(this.mode) ? `Round ${e.a + 1}` : 'Start')
      case L.E_CAP: return add('cap', e.a, 99, `${'AB'[e.b]}, part ${e.v} of ${L.PARTS}`)
      case L.E_SCORE: if (e.b < 8) add('goal', e.a, e.b, `Point by ${this.name(e.b)}`); return
      case L.E_OVER: return add('over', e.a, 99, 'Match over')
    }
  }
  /** How many somebody has taken down since they came in or fell last. */
  streak(seat: number, tick: number) { const f = this.fell.get(seat), g = this.got.get(seat); if (!g) return 0; const n = f ? last(f, tick) : 0; return last(g, tick) - (n ? last(g, f![n - 1]) : 0) }
  /** How many of their last ones came one right after the other. */
  chain(seat: number, tick: number) { const g = this.got.get(seat) ?? []; let i = last(g, tick), n = 0, at = tick; while (i > 0 && at - g[i - 1] <= CHAIN) { at = g[--i]; n++ } return n }
  /** When somebody takes somebody down next after a step, or falls next. Only a film knows. */
  next(seat: number, tick: number) { const g = this.got.get(seat) ?? []; return g[last(g, tick)] ?? Infinity }
  falls(seat: number, tick: number) { const g = this.fell.get(seat) ?? []; return g[last(g, tick)] ?? Infinity }
  /** The next time somebody falls after a step, or with -1 the last time before it. */
  death(seat: number, tick: number, d = 1) { return d > 0 ? this.kills.find(k => k.to === seat && k.tick > tick) : this.kills.findLast(k => k.to === seat && k.tick < tick) }
  /** When they fell last, or long ago. */
  fallen(seat: number, tick: number) { const g = this.fell.get(seat) ?? []; return g[last(g, tick) - 1] ?? -Infinity }
  /** Whether taking somebody down at a step pays back one of theirs. */
  traded(by: number, to: number, tick: number) {
    const debts = new Debts(); for (const k of this.kills) { if (k.tick > tick || k.tick === tick && k.by === by && k.to === to) break; debts.fell(k.by, k.to, k.tick, k.foe) }
    return this.side(by) !== this.side(to) && debts.paid(by, to, tick)
  }
  /** What decided a round that is over at a step: the last one taken down by an enemy, if that is no more than `long` steps ago. */
  decided(tick: number, long: number) { const k = this.kills.findLast(q => q.tick <= tick && q.foe); return k && tick - k.tick <= long ? k : undefined }
  clear() { this.kills.length = this.marks.length = 0; this.got.clear(); this.fell.clear() }
}
export const manyWord = (n: number) => WORDS[Math.min(n, 8)]
