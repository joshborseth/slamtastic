/** The promise that page and server walk the same way, and what goes over the wire between them. Whole matches are in `whole.*.test.ts`, the bomb in `bomb`, hits in `hits` and `far`, what one sees after falling in `fallen` and `replay`. */
import { expect, test } from 'bun:test'
import { armed } from '../shared/classes.ts'
import { Heard, Sent } from '../shared/changes.ts'
import { Core } from '../shared/core.ts'
import { anyKit } from '../shared/kits.ts'
import * as L from '../shared/layout.ts'
import { MAPS, wholeMap } from '../shared/maps/index.ts'
import { MAINS, stakeOf } from '../shared/modes.ts'
import { IDLE, packCommands, readCommands, readSnapshot, roundStick, type Command, type Snapshot } from '../shared/net.ts'
import { Sim } from '../shared/sim.ts'
import { solidsOf, type GameMap } from '../shared/map.ts'
import { Brain } from '../server/bots/brain.ts'
import { proof } from './proof.ts'
import { dice, ground, NAMES, rules, wire } from './field.ts'

const P = L.Player, PLACES = Object.keys(MAPS), FIELDS = PLACES.filter(id => id !== 'range' && !wholeMap(id).of)
dice()

test('what goes over a line is small, and whole again at the other end', () => {
  const id = FIELDS[0], sim = new Sim(Core.now(rules), wholeMap(id)), brains = NAMES.map(n => new Brain(n, ground(id))), ends = NAMES.map(() => ({ sent: new Sent(), heard: new Heard() }))
  NAMES.forEach((_, i) => sim.sit(i, i & 1, armed(MAINS[i % MAINS.length], anyKit(MAINS[i % MAINS.length])), false)); sim.start(L.M_ZONE, 200, 300, 3)
  let whole = 0, small = 0
  for (let n = 0; n < 2700; n++) {
    sim.tick()
    // Somebody leaves and comes back, one gets nothing for a while, and one has a new line.
    if (n === 1500) sim.stand(5); if (n === 1800) sim.sit(5, 1, armed(0, 0x1311), true); if (n === 2400) ends[3] = { sent: new Sent(), heard: new Heard() }
    for (const [i, d] of sim.news()) {
      const snap = readSnapshot(d.buffer as ArrayBuffer)
      sim.input(i, wire(brains[i].think(snap, { mode: L.M_ZONE, map: id, seat: i, warm: false })))
      if (i === 2 && n % 700 < 90) continue
      const line = ends[i].sent.pack(d), back = new Uint8Array(ends[i].heard.read(line)); whole += d.length; small += line.length
      if (Buffer.compare(back, d)) throw new Error(`seat ${i} got something else at step ${n}`)
    }
  }
  expect(small / whole).toBeLessThan(0.35)
}, 60000)

test('what everybody has done for the mode goes over the line, and match point is known before the round', () => {
  expect([stakeOf(L.M_FUSE, 5, 3, 6), stakeOf(L.M_FUSE, 3, 5, 6), stakeOf(L.M_FUSE, 5, 5, 6), stakeOf(L.M_FUSE, 4, 4, 6)]).toEqual(['ours', 'theirs', 'final', ''])
  expect([stakeOf(L.M_ZONE, 235, 120, 250), stakeOf(L.M_DUNK, 7, 7, 8), stakeOf(L.M_CTRL, 1, 2, 3), stakeOf(L.M_ZONE, 100, 100, 250, true)]).toEqual(['ours', 'final', 'theirs', 'final'])

  // Hardpoint: seconds on the hill arrive in Seen.objA.
  const map = wholeMap('foundry'), sim = new Sim(Core.now(rules), map)
  sim.sit(0, 0, armed(0), false); sim.start(L.M_ZONE, 200, 300, 7)
  for (let n = 0; n < 370; n++) sim.tick()
  const z = map.spots.filter(s => s.kind === 2)[sim.get('zone')]
  const inner = sim as unknown as { ps: { f: Float32Array; u: Uint32Array } }
  inner.ps.f[P.x] = z.at[0]; inner.ps.f[P.y] = z.at[1]; inner.ps.f[P.z] = z.at[2]
  for (let n = 0; n < 185; n++) sim.tick()
  const zSnap = readSnapshot([...sim.news()][0][1].buffer as ArrayBuffer)
  expect(zSnap.seen[0].objA).toBeGreaterThanOrEqual(3)

  // Search and Destroy: plant and defuse counts arrive in Seen.objA and Seen.objB.
  const fSim = new Sim(Core.now(rules), map), brains = NAMES.slice(0, 2).map(n => new Brain(n, ground('foundry')))
  brains.forEach((_, i) => fSim.sit(i, i, armed(0), false)); fSim.start(L.M_FUSE, 6, 100, 5)
  let done = false
  for (let n = 0; n < 60 * 120 && !done; n++) {
    fSim.tick()
    for (const e of fSim.events) if (e.kind === L.E_DEFUSE) done = true
    for (const [i, d] of fSim.news()) { const snap = readSnapshot(d.buffer as ArrayBuffer); snap.seen = snap.seen.filter(o => o.seat === i); snap.events = []; fSim.input(i, wire(brains[i].think(snap, { mode: L.M_FUSE, map: 'foundry', seat: i, warm: false }))) }
  }
  const fSnap = readSnapshot([...fSim.news()][0][1].buffer as ArrayBuffer)
  const att = fSim.get('attack')
  expect(fSnap.seen.find(s => s.seat === att)!.objA).toBe(1)
  expect(fSnap.seen.find(s => s.seat === 1 - att)!.objB).toBe(1)

  // Overload: goals arrive in Seen.objA, stops (whoever carried the core fell) in Seen.objB.
  const dSim = new Sim(Core.now(rules), map), dIn = dSim as unknown as { ps: { f: Float32Array; u: Uint32Array }; m: { f: Float32Array; u: Uint32Array } }
  dSim.sit(0, 0, armed(0), false); dSim.start(L.M_DUNK, 8, 300, 7)
  for (let n = 0; n < 370; n++) dSim.tick()
  const goal = map.spots.find(s => s.kind === 4 && s.team === 1)!
  dIn.ps.u[P.carry] = 1; dIn.ps.u[P.obj_b] = 1; dIn.m.u[L.Match.thing] = 1; dIn.m.u[L.Match.thing_by] = 0
  dIn.ps.f[P.x] = goal.at[0]; dIn.ps.f[P.y] = goal.at[1]; dIn.ps.f[P.z] = goal.at[2]
  dSim.tick()
  const dSnap = readSnapshot([...dSim.news()][0][1].buffer as ArrayBuffer)
  expect(dSnap.seen[0].objA).toBe(1)
  expect(dSnap.seen[0].objB).toBe(1)
}, 60000)

test('respawn wait bit travels over the wire, holds spawn past the minimum, and returns on release without turning the spawn yaw', () => {
  const map = wholeMap('foundry'), sim = new Sim(Core.now(rules), map)
  sim.sit(0, 0, armed(0), false); sim.sit(1, 1, armed(0), false); sim.start(L.M_ZONE, 200, 300, 7)
  for (let n = 0; n < 370; n++) sim.tick()
  const inner = sim as unknown as { ps: { f: Float32Array; u: Uint32Array } }
  inner.ps.u[P.alive] = 0; inner.ps.f[P.hp] = 0; inner.ps.f[P.spawn_t] = 1.5
  let seq = 0
  // Hold respawn for 3 seconds (past the 1.5 s of Hardpoint) using IDLE | WAIT over the wire.
  for (let n = 0; n < 180; n++) {
    sim.input(0, wire({ seq: ++seq, keys: IDLE | L.WAIT, mx: 0, my: 0, yaw: 2.5, pitch: 0.5, view: 0 }))
    sim.tick()
  }
  expect(sim.player(0, 'alive')).toBe(0)
  // Release WAIT: player spawns immediately, and IDLE must not clobber their spawn pitch/yaw.
  sim.input(0, wire({ seq: ++seq, keys: IDLE, mx: 0, my: 0, yaw: 2.5, pitch: 0.5, view: 0 }))
  sim.tick()
  expect(sim.player(0, 'alive')).toBe(1)
  expect(sim.player(0, 'pitch')).toBeCloseTo(0, 3)
})

/** Plays one seat with `move` and checks after every step that the page, playing ahead, came to the server's answer. */
function ahead(map: GameMap, steps: number, move: (s: Snapshot, n: number) => Command) {
  const sim = new Sim(Core.now(rules), map), core = Core.now(rules), w = core.world(map), own = core.room(L.PlayerWords), cmd = core.room(L.CmdWords), ev = core.room(L.EventWords * 32), log = core.room(1), f = own.f, kinds = new Set<number>()
  sim.sit(0, 0, armed(5), false); sim.start(L.M_ZONE, 1e6, 6000, 7)
  let worst = 0, checked = 0, spawned = false
  for (let n = 0; n < steps; n++) {
    sim.tick()
    for (const e of sim.events) kinds.add(e.kind)
    const got = readSnapshot([...sim.news()][0][1].buffer as ArrayBuffer), g = new Float32Array(got.own.buffer)
    if (spawned && own.u[P.alive] && got.own[P.alive]) { worst = Math.max(worst, Math.hypot(f[P.x] - g[P.x], f[P.y] - g[P.y], f[P.z] - g[P.z])); checked++ }
    own.u.set(got.own); spawned = !!got.own[P.alive]
    const c = move(got, n); c.mx = roundStick(c.mx); c.my = roundStick(c.my)
    sim.input(0, wire(c))
    cmd.u[0] = c.seq; cmd.u[1] = c.keys; cmd.f[2] = c.mx; cmd.f[3] = c.my; cmd.f[4] = c.yaw; cmd.f[5] = c.pitch; cmd.f[6] = c.view; log.u[0] = 0
    core.call.slam_predict(own.at, 1, w.at, w.count, cmd.at, 1, 0, got.match[L.Match.phase] === 0 ? 1 : 0, 0, 0, ev.at, 32, log.at, 1)
  }
  expect(checked).toBeGreaterThan(steps * 0.7)
  expect(worst).toBeLessThan(0.0001)
  return kinds
}

for (const id of PLACES) test(`the page plays ahead exactly as the server does on ${id}`, () => {
  const brain = new Brain('Marrow', ground(id))
  ahead(wholeMap(id), 60 * 45, s => brain.think(s, { mode: id === 'range' ? L.M_RANGE : L.M_ZONE, map: id, seat: 0, warm: false }))
}, 60000)

test('slopes, turned walls and water: page and server agree, and nobody ends up inside anything', () => {
  let seed = 11, keys = 0, yaw = 0, mx = 0, dry = 0, wet = 0, slid = 0, turnBy = 0
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, ground = proof.ground!, solids = solidsOf(proof)
  const kinds = ahead(proof, 60 * 240, (s, n) => {
    const f = new Float32Array(s.own.buffer), u = s.own
    if (n % 25 === 0) { keys = (rnd() < 0.8 ? L.SPRINT : 0) | (rnd() < 0.4 ? L.JUMP : 0) | (rnd() < 0.25 ? L.CROUCH : 0) | (rnd() < 0.2 ? L.FIRE : 0); mx = rnd() < 0.6 ? 0 : rnd() * 2 - 1; turnBy = (rnd() - 0.5) * 0.12 }
    yaw += turnBy
    if (u[P.alive]) {
      const x = f[P.x], y = f[P.y], z = f[P.z], i = Math.floor((x + 20) * 2), j = Math.floor((z + 20) * 2), at = j * ground.nx + i
      if (i >= 0 && j >= 0 && i < 80 && j < 80) { const low = Math.min(ground.h[at], ground.h[at + 1], ground.h[at + ground.nx], ground.h[at + ground.nx + 1]); if (low === low) { dry++; expect(y).toBeGreaterThan(low - 0.05) } }
      for (const s of solids) if (s.kind === 6 && y < s.b[1] - 0.05 && y + f[P.height] > s.a[1] + 0.05) expect(Math.hypot(x - (s.a[0] + s.b[0]) / 2, z - (s.a[2] + s.b[2]) / 2)).toBeGreaterThan((s.b[0] - s.a[0]) / 2 + 0.33)
      if (f[P.wet] > 0) wet++; if (f[P.slide_t] > 0) slid++
    }
    return { seq: n + 1, keys, mx, my: 1, yaw: Math.fround(yaw), pitch: 0, view: s.tick }
  })
  for (const k of [L.E_PELLET, L.E_SLIDE, L.E_CANCEL, L.E_LAND]) expect(kinds.has(k)).toBe(true)
  expect(dry).toBeGreaterThan(5000); expect(wet).toBeGreaterThan(100); expect(slid).toBeGreaterThan(100)
}, 60000)

test('a broken or hostile packet is refused', () => {
  expect(readCommands(new Uint8Array([1, 3, 0]))).toBeNull()
  expect(readCommands(new Uint8Array(0))).toBeNull()
  const bad = new Uint8Array(packCommands([{ seq: 1, keys: 0, mx: 0, my: 0, yaw: 0, pitch: 0, view: 0 }])); new DataView(bad.buffer).setFloat32(10, NaN, true)
  expect(readCommands(bad)).toBeNull()
})

test('nobody can move faster by sending more', () => {
  const run = (each: number) => {
    const sim = new Sim(Core.now(rules), wholeMap('foundry')); sim.sit(0, 0, armed(0), false); sim.start(L.M_ZONE, 200, 480, 7)
    for (let n = 0; n < 370; n++) sim.tick()
    const x = sim.player(0, 'x'), z = sim.player(0, 'z'), yaw = sim.player(0, 'yaw'); let seq = 0
    for (let n = 0; n < 60; n++) { sim.input(0, Array.from({ length: each }, () => ({ seq: ++seq, keys: 0, mx: 0, my: 1, yaw, pitch: 0, view: 0 }))); sim.tick() }
    return Math.hypot(sim.player(0, 'x') - x, sim.player(0, 'z') - z)
  }
  expect(run(6)).toBeLessThan(run(1) * 1.25)
})
