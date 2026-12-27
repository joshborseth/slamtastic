/** Eight pages that follow a match by nothing but the wire, and the server's book beside them: what each page tells its player has to be what is written down. */
import type { Game } from '../client/game.ts'
import { Calls } from '../client/match/calls.ts'
import { blank, Book } from '../server/book.ts'
import * as L from '../shared/layout.ts'
import type { GameMap } from '../shared/map.ts'
import { readSnapshot, type Snapshot } from '../shared/net.ts'
import type { Sim } from '../shared/sim.ts'

const P = L.Player, SEATS = Array.from({ length: 8 }, (_, i) => i)
/** Whatever is done to it, nothing happens. */
const idle: any = new Proxy(() => {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : idle), apply: () => idle })
/** A page without a picture and without a sound. `said` are the points it has shown. */
function page(sim: Sim, map: GameMap, mode: number, me: number) {
  const said: number[] = [], u = new Uint32Array(L.PlayerWords), own = { u, f: new Float32Array(u.buffer) }, story = { medals: new Map<string, number>(), streak: 0, longest: 0, shots: 0, hits: 0, heads: 0 }, side = (seat: number) => sim.player(seat, 'team')
  const g = {
    me, mode, map, story, side, team: side(me), time: 0, warm: false, alive: true, trainer: null, who: SEATS.map(seat => ({ seat, team: side(seat) })), people: new Map<number, { at: object; seen: object }>(), last: null as Snapshot | null, name: String, cast: () => 0, rules: { own, cast: () => 0 }, self: own, replay: { on: false }, calls: null as Calls | null,
    hud: new Proxy({ points: (n: number) => said.push(n) }, { get: (o, k) => (o as Record<string | symbol, unknown>)[k] ?? idle }), sound: idle, input: idle, eyes: idle, fx: idle, view: idle, tape: idle, things: idle,
  }
  return { g, story, said, calls: (g.calls = new Calls(g as unknown as Game)), phase: -1, score: 0 }
}
export class Stories {
  private marks = SEATS.map(blank); private book: Book; private pages
  /** Where a page showed other points than the rules gave. */
  readonly odd: string[] = []
  constructor(private sim: Sim, map: GameMap, private mode: number) { this.book = new Book(sim, s => this.marks[s]); this.pages = SEATS.map(me => page(sim, map, mode, me)) }
  /** After every step of the match. Gives back what each of them has heard. */
  step(): [number, Snapshot][] {
    this.book.step(); const heard: [number, Snapshot][] = []
    for (const [seat, d] of this.sim.news()) {
      const p = this.pages[seat], { g, calls, said } = p, s = readSnapshot(d.buffer as ArrayBuffer), phase = s.match[L.Match.phase]; heard.push([seat, s])
      g.time += 1 / 60; g.last = s; g.self.u.set(s.own); g.alive = s.own[P.alive] === 1; said.length = 0
      if (phase !== p.phase && phase === 0) calls.intro(); p.phase = phase
      for (const e of s.events) calls.heard(e); calls.medals.frame()
      for (const o of s.seen) if (o.seat !== seat) g.people.set(o.seat, { at: { x: o.x, y: o.y, z: o.z }, seen: o })
      // The ten points for each second on the hill are not shown: they would never stop.
      const told = said.reduce((a, b) => a + b, 0), got = s.own[P.score] - p.score; p.score = s.own[P.score]
      if (told !== got && !(this.mode === L.M_ZONE && got - told === 10)) this.odd.push(`step ${s.tick}: seat ${seat} is shown ${told} points and has got ${got}`)
    }
    return heard
  }
  /** For each player what their page says at the end, and what the book has. */
  get told() { return this.pages.map(({ story: s }) => ({ shots: s.shots, hits: s.hits, streak: s.streak, trades: s.medals.get('Trade') ?? 0, firsts: s.medals.get('First blood') ?? 0 })) }
  get written() { return this.marks.map(m => ({ shots: m.shots, hits: m.hits, streak: m.streak, trades: m.trades, firsts: m.firsts })) }
}
