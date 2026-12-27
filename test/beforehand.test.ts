/** What is made ready before the picture that needs it, a little at a time, so that no single picture takes long. */
import { expect, test } from 'bun:test'
import type { Game } from '../client/game.ts'
import { Director } from '../client/match/director.ts'
import { Entrance, wayAhead } from '../client/match/entrance.ts'
import { Face } from '../client/hud/sheet.ts'
import { Replay } from '../client/match/replay.ts'
import { Tape } from '../client/match/tape.ts'
import { armed } from '../shared/classes.ts'
import { Core } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import { wholeMap } from '../shared/maps/index.ts'
import { readSnapshot, type Happening, type Snapshot } from '../shared/net.ts'
import { Sim } from '../shared/sim.ts'
import { rules } from './field.ts'

/** Steps of a real match, each of which says when it is read. */
function filmed(steps: number, kill: number) {
  const sim = new Sim(Core.now(rules), wholeMap('foundry')), tape = new Tape(), seen = { reads: 0 }; let last: Snapshot | null = null
  sim.sit(0, 0, armed(0), false); sim.sit(1, 1, armed(0), false); sim.start(L.M_ZONE, 200, 300, 7)
  for (let n = 0; n < steps; n++) {
    sim.tick(); const raw = [...sim.news()][0][1].slice().buffer as ArrayBuffer, slice = raw.slice; last = readSnapshot(raw)
    Object.defineProperty(raw, 'slice', { value(this: ArrayBuffer, from: number, to: number) { if (from === 16) seen.reads++; return slice.call(raw, from, to) } })
    tape.add(raw, last.tick)
    if (n === kill) tape.note({ kind: L.E_KILL, a: 1, b: 0, v: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 10 } as Happening, last.tick, seat => seat, last.seen.find(x => x.seat === 1))
  }
  return { tape, seen, tick: last!.tick }
}
const alone = () => new Replay({ people: { cut() {} }, things: { cut() {} }, fx: { cut() {} }, view: {} } as never), snaps = (r: Replay) => (r as unknown as { snaps: Snapshot[] }).snaps

test('a film is read a few steps with every picture before it begins, and shows the same as one read all at once', () => {
  const { tape, seen } = filmed(420, 380), deed = tape.last(1)!, once = alone(), pieces = alone()
  once.start(tape.clip(deed), 1, 100); const all = seen.reads; expect(all).toBeGreaterThan(300)
  const clip = tape.clip(deed), long = clip.raw.length; pieces.ahead(clip); expect(clip.raw.length).toBe(long)
  let most = 0; for (let n = 0; n < 30; n++) { const was = seen.reads; pieces.prepare(); most = Math.max(most, seen.reads - was) }
  expect(most).toBeLessThan(20); seen.reads = 0; expect(pieces.start(tape.clip(deed), 1, 100)).toBe(true); expect(seen.reads).toBe(0)
  expect(snaps(pieces)).toEqual(snaps(once))
  // Read once, shown once: the next film changes its own steps only.
  seen.reads = 0; pieces.start(tape.clip(deed), 1, 100); expect(seen.reads).toBe(all)
})
test('what the end of a round will show is known before its end is there, and asking for it closes nothing', () => {
  const { tape } = filmed(420, 380), soon = tape.soon(1)!, again = tape.soon(1)!; expect(soon.raw).toEqual(again.raw)
  const end = tape.final(1)!; expect(soon.deed).toBe(end.deed); expect(end.raw.slice(0, soon.raw.length)).toEqual(soon.raw); expect(tape.soon(1)).toBe(end)
})
test('what the best play will be is known while it still goes on, and asking for it ends no run', () => {
  const { tape } = filmed(420, 380), kill = (b: number, tick: number) => tape.note({ kind: L.E_KILL, a: 1, b, v: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 10 } as Happening, tick, seat => seat % 2)
  kill(2, 400); const soon = tape.playing()!, again = tape.playing()!; expect(soon.deeds.length).toBe(2); expect(again).toEqual(soon); expect(tape.best).toBeNull(); expect(tape.play()).toEqual(soon); expect(tape.best).not.toBeNull()
})
test('the film of our own end is read while we fall', () => {
  const { tape, seen, tick } = filmed(420, 380), deed = tape.last(1)!, m = new Uint32Array(64); m[L.Match.phase] = 1; m[L.Match.limit] = 200; new Float32Array(m.buffer)[L.Match.phase_t] = 100
  const g = { mode: L.M_ZONE, alive: true, over: false, settled: false, last: { match: m, tick }, tape, eyes: { dead: null as unknown }, input: { took: () => false }, people: { cut() {}, get: () => null }, things: { cut() {} }, fx: { cut() {} }, view: { look: {} }, cine: { close() {} }, rules: { own: { f: new Float32Array(L.PlayerWords) } } } as unknown as Game & { alive: boolean }
  const replay = new Replay(g), d = new Director(Object.assign(g, { replay })); d.frame(1 / 60); g.alive = false
  g.eyes.dead = { deed, time: 0 } as never; seen.reads = 0; let most = 0; for (let n = 0; n < 28; n++) { const was = seen.reads; d.frame(1 / 60); most = Math.max(most, seen.reads - was) }
  expect(most).toBeGreaterThan(0); expect(most).toBeLessThan(20); expect(seen.reads).toBe(tape.clip(deed).raw.length)
  // Back at once: nothing of it is kept.
  g.alive = true; d.frame(1 / 60); expect((replay as unknown as { read: Map<unknown, unknown> }).read.size).toBe(0)
})
test('the short way in is found behind the loading screen, and is the one that would have been looked for', async () => {
  const f = new Float32Array(64), map = wholeMap('lowtown'), P = L.Player, seen = { casts: 0 }; f[P.x] = 2; f[P.z] = 3; f[P.yaw] = 0.7
  const game = () => ({ map, rules: { own: { f } }, last: { match: new Uint32Array(64) }, view: { look: {} }, cast: (_: unknown, d: { x: number }, far: number) => { seen.casts++; return far * (0.6 + 0.3 * Math.sin(d.x * 9)) } }) as unknown as Game
  type Plan = { plan(): void; side: number; front: number; from: { toArray(): number[] }; path: unknown }; const at = (g: Game, far: boolean) => { const e = new Entrance(g, far, true) as unknown as Plan; e.plan(); return e }
  const ready = game(); for (const _ of wayAhead(ready)); seen.casts = 0; const known = at(ready, false), flight = at(ready, true); expect(seen.casts).toBe(0)
  const sought = at(game(), false); expect(seen.casts).toBeGreaterThan(5); expect([known.side, known.front, known.from.toArray(), known.path]).toEqual([sought.side, sought.front, sought.from.toArray(), sought.path])
  expect(known.path).toBeNull(); expect(flight.path).not.toBeNull()
})
test('how close two letters stand is measured once a pair, with nothing else measured beside it', () => {
  let asked = 0; const wide = (s: string) => [...s].reduce((n, c) => n + c.charCodeAt(0) / 10, 0) - (s === 'AV' ? 1.5 : 0)
  const face = new Face('x', 20, { font: '', measureText: (s: string) => (asked++, { width: wide(s), actualBoundingBoxAscent: 14 }) } as never)
  for (const c of 'AVO') face.pieces[c.charCodeAt(0)] = { x: 0, y: 0, w: 0, h: 0, dx: 0, dy: 0, go: wide(c), high: 0 }
  asked = 0; expect(face.kern(65, 86)).toBeCloseTo(-1.5); expect(face.kern(86, 79)).toBeCloseTo(0); face.kern(65, 86); expect(asked).toBe(2)
})
