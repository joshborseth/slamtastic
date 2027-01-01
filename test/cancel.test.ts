/** Slide after slide, broken off with crouch and finished with a jump or not, over every line between 20 and 150 ms: the page does it at once, the server in the very same step, and nobody is ever put back. */
import { expect, test } from 'bun:test'
import { ALWAYS, HELD, Legs, type Press, type Ways } from '../client/input/legs.ts'
import * as L from '../shared/layout.ts'
import { type Command, type Snapshot } from '../shared/net.ts'
import { groundOf } from '../server/bots/grounds.ts'
import { table, type Kind, type Page } from '../tools/line.ts'

const rules = await WebAssembly.compile(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer()), P = L.Player
/** Runs, slides and breaks it off to a beat of its own, turns where something is in the way, and jumps now and then. */
class Dancer {
  page!: Page; private legs = new Legs(); private n = 0; private yaw = 0; private at = 0; private late = 0; private stuck = 0; private was = [false, false]; private ways: Ways
  constructor(private i: number) { this.ways = { standFirst: true, crouchHold: false, sprint: i & 1 ? ALWAYS : HELD, pad: false } }
  think(s: Snapshot): Command {
    const { f, u } = this.page.rules.own, n = this.n++, beat = 84 + this.i * 7, t = n % beat, speed = Math.hypot(f[P.vx], f[P.vz])
    if (t === 0) { this.at = 8 + ((n * 7) % 9); this.late = 2 + ((n * 5) % 4) }
    if (speed < 1.5 && n > this.stuck) { this.yaw += 1.9; this.stuck = n + 20 } this.yaw += Math.sin(n * 0.03) * 0.012
    // Tapped and tapped again, mostly with the jump right after, now and then late or in the slide.
    const down = (t >= 20 && t < 20 + this.late) || (t >= 20 + this.at && t < 24 + this.at), lag = this.i % 4 === 3 ? 18 : this.i === 6 ? -4 : 3, hop = (this.i % 4 !== 1 || n % (beat * 5) > beat * 4) && t >= 24 + this.at + lag && t < 28 + this.at + lag
    const press = (k: 0 | 1, on: boolean): Press => { const hit = on && !this.was[k]; this.was[k] = on; return { hit, hold: on } }, crouch = press(0, down), jump = press(1, hop)
    // The step after a press does not wait for its turn.
    if (crouch.hit || jump.hit) (this.page.self as unknown as { g: { input: { urgent: boolean } } }).g.input.urgent = n % 2 === 0; else (this.page.self as unknown as { g: { input: { urgent: boolean } } }).g.input.urgent = false
    const keys = this.legs.step(crouch, jump, { hit: n === 0, hold: true }, true, false, this.ways, { sliding: f[P.slide_t] > 0, grounded: !!u[P.ground], speed })
    return { seq: s.ack + 1, keys, mx: 0, my: 1, yaw: this.yaw, pitch: 0, view: 0 }
  }
}
for (const line of [{ trip: 20, jitter: 3, loss: 0.002 }, { trip: 60, jitter: 10, loss: 0.01 }, { trip: 100, jitter: 18, loss: 0.02 }, { trip: 150, jitter: 25, loss: 0.03 }] as Kind[]) test(`nobody is put back in a slide cancel at ${line.trip} ms`, () => {
  const all = Array.from({ length: 8 }, (_, i) => new Dancer(i)), t = table(rules, groundOf(rules, 'drydock'), L.M_ZONE, [line], 3, all); t.pages.forEach((p, i) => { all[i].page = p })
  // Whatever each page and the server tell of slides, by the steps they were made in.
  const said = (list: Set<string>, seat: number, seq: number, kind: number, v: number) => { if (kind === L.E_SLIDE || kind === L.E_CANCEL) list.add(`${seat} ${seq} ${kind} ${v}`) }, ours = new Set<string>(), theirs = new Set<string>()
  for (const p of t.pages) { const self = p.self as unknown as { did(o: number): void }, did = self.did; self.did = o => { did(o); const u = p.rules.ev.u; said(ours, p.seat, p.rules.own.u[P.seq], u[o], u[o + 3]) } }
  const inner = t.sim as unknown as { drive(seat: number, c: Command, guess?: boolean): void; log: { u: Uint32Array }; ev: { u: Uint32Array } }, drive = inner.drive
  inner.drive = (seat, c, guess) => { const n = inner.log.u[0]; drive(seat, c, guess); if (!guess) for (let k = n; k < inner.log.u[0]; k++) { const u = inner.ev.u, o = k * L.EventWords; if (u[o + 1] === seat) said(theirs, seat, c.seq, u[o], u[o + 3]) } }
  t.run(+(process.env.SECS ?? 14) * 1000)
  const pulls = t.pages.flatMap(p => p.told.pulls), clean = [...ours].filter(x => x.endsWith(`${L.E_CANCEL} 2`)).length, last = t.pages.map(p => p.last!.ack), done = [...ours].filter(x => { const [seat, seq] = x.split(' '); return +seq <= last[+seat] })
  if (process.env.SHOW) console.log(line.trip, 'ms:', ours.size, 'slides and cancels,', clean, 'clean,', pulls.length, 'corrections', Math.max(0, ...pulls).toFixed(3), 'm,', done.filter(x => !theirs.has(x)).length, 'at another step')
  expect(clean).toBeGreaterThan(5); expect(done.filter(x => !theirs.has(x))).toEqual([]); expect(pulls).toEqual([])
}, 120000)
