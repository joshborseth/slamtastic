/** Between the matches and the thread their bots think on: hands over every step, and puts the moves that come back where those of people go. */
import type { Arena } from '../arena.ts'
import type { Lesson } from './learning.ts'
import type { Says, Told } from './thinking.ts'

/** What a match wants of whoever plays its bots. */
export type Players = { /** After every step. */ step(a: Arena): void; /** That match is over, or goes on without bots. */ end(run: number): void }
/** So many steps may lie there unanswered: a thread that is behind catches up sooner without more of them. Then how long after it broke nobody asks it for anything, in ms. */
const BEHIND = 12, REST = 5e3

export class Crew implements Players {
  private tables = new Map<number, { arena: Arena; ready: boolean; owed: number }>()
  private hand: Worker | null = null; private lessons = new Map<string, Worker>(); private rest = 0
  constructor(private wasm: ArrayBuffer, /** Where it is kept what the maps are like, or '' for where the tools keep it. */ private dir = '') {}
  step(a: Arena) {
    const { bots } = a; if (!bots.length || performance.now() < this.rest) return
    const t = this.tables.get(a.run)
    if (!t) { this.tables.set(a.run, { arena: a, ready: false, owed: 0 }); return this.tell({ t: 'begin', run: a.run, map: a.place, mode: a.setup.mode, skill: a.setup.bots }) }
    if (!t.ready || a.sim.still || t.owed >= BEHIND) return
    t.owed++; this.tell({ t: 'step', run: a.run, bots, events: a.sim.events, ...a.sim.record() })
  }
  end(run: number) { if (this.tables.delete(run)) this.tell({ t: 'end', run }) }

  private tell(m: Told) { this.thinker().postMessage(m) }
  private thinker() {
    if (this.hand) return this.hand
    const w = (this.hand = new Worker(new URL('./thinking.ts', import.meta.url).href, { ref: false }))
    w.onmessage = ({ data }: MessageEvent<Says>) => this.hear(data); w.onerror = e => { if (this.hand === w) this.lose(e.message) }
    w.postMessage({ t: 'rules', wasm: this.wasm } satisfies Told); return w
  }
  private hear(m: Says) {
    if (m.t === 'need') return this.learn(m.map)
    const t = this.tables.get(m.run); if (!t || t.arena.run !== m.run) return
    if (m.t === 'ready') { t.ready = true; for (const seat of t.arena.bots) t.arena.people.get(seat)!.there = true; return }
    t.owed--; for (const [seat, c] of m.moves) if (t.arena.people.get(seat)?.bot) t.arena.sim.input(seat, [c])
  }
  private learn(map: string) {
    if (this.lessons.has(map)) return
    const w = new Worker(new URL('./learning.ts', import.meta.url).href, { ref: false }), over = () => { this.lessons.delete(map); w.terminate() }; this.lessons.set(map, w)
    w.onmessage = ({ data }: MessageEvent<Uint8Array>) => { over(); this.tell({ t: 'learnt', map, bytes: data }) }
    w.onerror = e => { over(); this.lose(e.message) }
    w.postMessage({ wasm: this.wasm, map, dir: this.dir } satisfies Lesson)
  }
  /** The bots of all matches stand still for a moment, and then somebody new plays them. */
  private lose(why: string) { console.error(`The thread the bots think on broke: ${why}`); this.hand?.terminate(); this.hand = null; this.tables.clear(); this.rest = performance.now() + REST }
}
