/** From one round into the next: whoever is left standing begins it like everybody else. */
import { expect, test } from 'bun:test'
import { Rules } from '../client/match/rules.ts'
import { Self } from '../client/match/self.ts'
import { armed } from '../shared/classes.ts'
import { Core } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import { Builder, type GameMap } from '../shared/map.ts'
import { wholeMap } from '../shared/maps/index.ts'
import { readSnapshot, type Command, type Snapshot } from '../shared/net.ts'
import { Sim } from '../shared/sim.ts'

const code = await WebAssembly.compile(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer()), P = L.Player, M = L.Match, W = L.PlayerWords
const turn = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))

/** One of two is shot, the other walks about and looks somewhere until the next round has begun, over a line of `line` steps each way. */
function survive(line: number) {
  const b = new Builder(); b.box('concrete', -30, -1, -30, 30, 0, 30).spot(6, 0, [-20, 0, 0], [1, 1, 1]).spot(6, 1, [20, 0, 0], [1, 1, 1]).spot(3, 0, [0, 0, -15], [3, 3, 3]).spot(3, 1, [0, 0, 15], [3, 3, 3])
  const field = { ...wholeMap('foundry'), solids: b.solids, props: [], spots: b.spots, bounds: [-30, -30, 30, 30], ground: undefined, zips: [], water: undefined } as GameMap
  const sim = new Sim(Core.now(code), field); sim.sit(0, 0, armed(0), false); sim.sit(1, 1, armed(0), false); sim.start(L.M_FUSE, 6, 90, 7)
  const { ps } = sim as unknown as { ps: { f: Float32Array; u: Uint32Array } }, rules = new Rules(Core.now(code), field), none = () => {}
  const input = { yaw: 2, pitch: 0.4, mx: 0, my: 1, urgent: false, body: {}, keys: () => 0, turn: none, shake: none }, up: Command[][] = [], down: Snapshot[] = []; let start = 0, last: Snapshot | null = null, seq = 0
  const g = { rules, me: 0, input, tick: 0, still: false, link: { stuck: false, commands: (l: Command[]) => { up.push(l); seq = l.at(-1)!.seq; return true } }, hits: { aim: () => false, guess: none }, things: { own: { before: none, again: none, step: none } }, get last() { return last },
    held: () => (last!.match[M.phase] === 0 ? 1 : last!.match[M.phase] === 2 ? 2 : 0), sound: new Proxy({}, { get: () => none }), people: new Proxy({}, { get: () => none }), fx: new Proxy({}, { get: () => none }), eyes: new Proxy({}, { get: () => none }), hud: { hints: { did: none } } }
  const self = new Self(g as never), backs: { round: number; yaw: number; pitch: number; x: number; z: number }[] = []
  for (let n = 0; n < 60 * 20 && sim.get('round') < 2; n++) {
    if (sim.get('phase') === 1 && sim.get('clock') < 85) { ps.u[W * (sim.get('round') ? 0 : 1) + P.alive] = 0; if (sim.get('round')) break }
    if (up.length > line) sim.input(0, up.shift()!)
    sim.tick(); down.push(readSnapshot([...sim.news()].find(([seat]) => seat === 0)![1].slice().buffer as ArrayBuffer))
    if (down.length > line) {
      const s = down.shift()!, first = !last, anew = !first && s.match[M.round] !== last!.match[M.round]; last = s
      if (self.take(s, first, anew)) { backs.push({ round: s.match[M.round], yaw: self.f[P.yaw], pitch: self.f[P.pitch], x: self.f[P.x], z: self.f[P.z] }); input.yaw = self.f[P.yaw]; input.pitch = 0; start = n }
      // Between the rounds they turn away again.
      if (s.match[M.phase] === 2) { input.yaw = 2; input.pitch = 0.4 }
    }
    if (last) self.frame(1 / 60); else up.push([])
  }
  return { backs, seq, start, spawn: { x: ps.f[P.x], z: ps.f[P.z], yaw: ps.f[P.yaw] } }
}
test('whoever outlived a round begins the next one at the new place, looking where the map has them look, on any line', () => {
  const near = survive(0).backs
  expect(near.map(b => b.round)).toEqual([0, 1]); expect(Math.sign(near[0].x)).toBe(-Math.sign(near[1].x)); expect(turn(near[1].yaw, 2)).toBeGreaterThan(0.2)
  for (const line of [3, 9]) { const { backs, spawn } = survive(line); expect(backs.map(b => b.round)).toEqual([0, 1]); expect(turn(backs[1].yaw, near[1].yaw)).toBeLessThan(0.01); expect(backs[1].pitch).toBe(0); expect(Math.hypot(backs[1].x - near[1].x, backs[1].z - near[1].z)).toBeLessThan(0.01); expect(turn(spawn.yaw, near[1].yaw)).toBeLessThan(0.01) }
})
