/** Whole matches, played by the test brain at full speed, and the promise that page and server walk the same way. */
import { beforeEach, expect, test } from 'bun:test'
import { Heard, Sent } from '../shared/changes.ts'
import { Core } from '../shared/core.ts'
import { anyKit } from '../shared/kits.ts'
import * as L from '../shared/layout.ts'
import { MAPS, wholeMap } from '../shared/maps/index.ts'
import { MAINS, setupFor, stakeOf } from '../shared/modes.ts'
import { IDLE, packCommands, readCommands, readSnapshot, roundStick, type Command, type Snapshot } from '../shared/net.ts'
import { Sim } from '../shared/sim.ts'
import { upright } from '../client/gfx/angle.ts'
import { Down } from '../client/match/down.ts'
import { between, clutter, within } from '../client/match/filled.ts'
import { Hits } from '../client/match/hits.ts'
import { KillCam } from '../client/match/killcam.ts'
import { Rules } from '../client/match/rules.ts'
import { Replay } from '../client/match/replay.ts'
import { Tape } from '../client/match/tape.ts'
import * as THREE from 'three'
import { Brain, Ground } from '../tools/brain.ts'
import { solidsOf, type GameMap } from '../shared/map.ts'
import { proof } from './proof.ts'

const rules = await WebAssembly.compile(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer())
const NAMES = ['Marrow', 'Teller', 'Bishop', 'Okafor', 'Lind', 'Vasquez', 'Pike', 'Sable'], P = L.Player, PLACES = Object.keys(MAPS), FIELDS = PLACES.filter(id => id !== 'range' && !wholeMap(id).of)
const grounds = new Map(PLACES.map(id => [id, new Ground(Core.now(rules), id)]))
// Test players throw dice. Here they throw the same ones every time (SEED=n for others).
let dice = 1
Math.random = () => (dice = (dice * 48271) % 2147483647) / 2147483647
beforeEach(() => { dice = Number(process.env.SEED ?? 7) * 7919 })
/** Over the wire and back, as in a real match. */
const wire = (c: Command) => readCommands(packCommands([c]))!

test('what goes over a line is small, and whole again at the other end', () => {
  const id = FIELDS[0], sim = new Sim(Core.now(rules), wholeMap(id)), brains = NAMES.map(n => new Brain(n, grounds.get(id)!)), ends = NAMES.map(() => ({ sent: new Sent(), heard: new Heard() }))
  NAMES.forEach((_, i) => sim.sit(i, i & 1, MAINS[i % 6], false, anyKit(MAINS[i % 6]))); sim.start(L.M_ZONE, 200, 300, 3)
  let whole = 0, small = 0
  for (let n = 0; n < 3600; n++) {
    sim.tick()
    // Somebody leaves and comes back, one gets nothing for a while, and one has a new line.
    if (n === 1500) sim.stand(5); if (n === 1800) sim.sit(5, 1, 0, true, 0x1311); if (n === 2400) ends[3] = { sent: new Sent(), heard: new Heard() }
    for (const [i, d] of sim.news()) {
      const snap = readSnapshot(d.buffer as ArrayBuffer)
      sim.input(i, wire(brains[i].think(snap, { mode: L.M_ZONE, map: id, seat: i, warm: false })))
      if (i === 2 && n % 700 < 90) continue
      const line = ends[i].sent.pack(d), back = new Uint8Array(ends[i].heard.read(line)); whole += d.length; small += line.length
      if (Buffer.compare(back, d)) throw new Error(`seat ${i} got something else at step ${n}`)
    }
  }
  expect(small / whole).toBeLessThan(0.35)
})

for (const id of FIELDS) for (const mode of [L.M_TEAM, L.M_ZONE, L.M_FUSE, L.M_DUNK]) test(`a full match of mode ${mode} on ${id} ends by the rules`, () => {
  const map = wholeMap(id), sim = new Sim(Core.now(rules), map), brains = NAMES.map(n => new Brain(n, grounds.get(id)!)), s = { ...setupFor(mode, id), ...(mode !== L.M_FUSE && { minutes: 4 }) }
  NAMES.forEach((_, i) => sim.sit(i, i & 1, MAINS[i % 6], false, anyKit(MAINS[i % 6]))); sim.start(mode, s.limit, s.minutes * 60, 12345 + mode)
  let over = 0, kills = 0
  for (let n = 0; n < 60 * 60 * 20 && !over; n++) {
    sim.tick()
    for (const e of sim.events) { if (e.kind === L.E_OVER) over = n; if (e.kind === L.E_KILL) kills++ }
    for (const [i, d] of sim.news()) {
      const snap = readSnapshot(d.buffer as ArrayBuffer)
      if (n % 30 === 0) for (const p of snap.seen) if (p.alive) {
        expect(p.x).toBeWithin(map.bounds[0] - 4, map.bounds[2] + 4); expect(p.z).toBeWithin(map.bounds[1] - 4, map.bounds[3] + 4); expect(p.y).toBeWithin(-7, 24); expect(p.hp).toBeWithin(1, 101)
      }
      sim.input(i, wire(brains[i].think(snap, { mode, map: id, seat: i, warm: false })))
    }
  }
  expect(over).toBeGreaterThan(0)
  expect(kills).toBeGreaterThan(10)
  const a = sim.get('score_a'), b = sim.get('score_b'), won = sim.get('winner')
  expect(won).toBe(a > b ? 0 : b > a ? 1 : 2)
  if (mode !== L.M_FUSE) expect(over / 60).toBeLessThan(s.minutes * 60 + (mode === L.M_ZONE ? s.limit * 2 : 0) + 135)
  if (mode === L.M_FUSE) expect(Math.max(a, b)).toBe(s.limit)
}, 60000)

test('objective numbers travel over the wire for Lockdown, Fuse and Dunk, and match point is known before the round', () => {
  expect(stakeOf(L.M_FUSE, 5, 3, 6)).toBe('ours')
  expect(stakeOf(L.M_FUSE, 3, 5, 6)).toBe('theirs')
  expect(stakeOf(L.M_FUSE, 5, 5, 6)).toBe('final')
  expect(stakeOf(L.M_FUSE, 4, 4, 6)).toBe('')
  expect(stakeOf(L.M_ZONE, 185, 120, 200)).toBe('ours')
  expect(stakeOf(L.M_DUNK, 18, 18, 20)).toBe('final')
  expect(stakeOf(L.M_ZONE, 100, 100, 200, true)).toBe('final')

  // Lockdown: zone seconds arrive in Seen.objA.
  const map = wholeMap('foundry'), sim = new Sim(Core.now(rules), map)
  sim.sit(0, 0, 0, false); sim.start(L.M_ZONE, 200, 300, 7)
  for (let n = 0; n < 370; n++) sim.tick()
  const z = map.spots.filter(s => s.kind === 2)[sim.get('zone')]
  const inner = sim as unknown as { ps: { f: Float32Array; u: Uint32Array } }
  inner.ps.f[P.x] = z.at[0]; inner.ps.f[P.y] = z.at[1]; inner.ps.f[P.z] = z.at[2]
  for (let n = 0; n < 185; n++) sim.tick()
  const zSnap = readSnapshot([...sim.news()][0][1].buffer as ArrayBuffer)
  expect(zSnap.seen[0].objA).toBeGreaterThanOrEqual(3)

  // Fuse: plant and defuse counts arrive in Seen.objA and Seen.objB.
  const fSim = new Sim(Core.now(rules), map), brains = NAMES.slice(0, 2).map(n => new Brain(n, grounds.get('foundry')!))
  brains.forEach((_, i) => fSim.sit(i, i, 0, false)); fSim.start(L.M_FUSE, 6, 100, 5)
  let done = false
  for (let n = 0; n < 60 * 120 && !done; n++) {
    fSim.tick()
    for (const e of fSim.events) if (e.kind === L.E_DEFUSE) done = true
    for (const [i, d] of fSim.news()) { const snap = readSnapshot(d.buffer as ArrayBuffer); snap.seen = []; snap.events = []; fSim.input(i, wire(brains[i].think(snap, { mode: L.M_FUSE, map: 'foundry', seat: i, warm: false }))) }
  }
  const fSnap = readSnapshot([...fSim.news()][0][1].buffer as ArrayBuffer)
  const att = fSim.get('attack')
  expect(fSnap.seen.find(s => s.seat === att)!.objA).toBe(1)
  expect(fSnap.seen.find(s => s.seat === 1 - att)!.objB).toBe(1)

  // Dunk: dunks arrive in Seen.objA, throws in Seen.objB.
  const dSim = new Sim(Core.now(rules), map), dIn = dSim as unknown as { ps: { f: Float32Array; u: Uint32Array }; m: { f: Float32Array; u: Uint32Array } }
  dSim.sit(0, 0, 0, false); dSim.start(L.M_DUNK, 20, 300, 7)
  for (let n = 0; n < 370; n++) dSim.tick()
  const ring = map.spots.find(s => s.kind === 4 && s.team === 1)!
  // Dunk through enemy ring.
  dIn.ps.u[P.carry] = 1; dIn.m.u[L.Match.thing] = 1; dIn.m.u[L.Match.thing_by] = 0
  dIn.m.f[L.Match.thing_x] = ring.at[0] - 0.5; dIn.m.f[L.Match.thing_y] = ring.at[1]; dIn.m.f[L.Match.thing_z] = ring.at[2]
  dIn.ps.f[P.x] = ring.at[0] + 0.5; dIn.ps.f[P.y] = ring.at[1] - 1.08; dIn.ps.f[P.z] = ring.at[2]
  dSim.tick()
  // Throw through enemy ring.
  dIn.m.u[L.Match.thing] = 2; dIn.m.u[L.Match.worker] = 0; dIn.m.f[L.Match.thing_t] = 0.1
  dIn.m.f[L.Match.thing_x] = ring.at[0] - 0.5; dIn.m.f[L.Match.thing_y] = ring.at[1]; dIn.m.f[L.Match.thing_z] = ring.at[2]
  dIn.m.f[L.Match.thing_vx] = 60; dIn.m.f[L.Match.thing_vy] = 0; dIn.m.f[L.Match.thing_vz] = 0
  dSim.tick()
  const dSnap = readSnapshot([...dSim.news()][0][1].buffer as ArrayBuffer)
  expect(dSnap.seen[0].objA).toBe(1)
  expect(dSnap.seen[0].objB).toBe(1)
})

test('respawn wait bit travels over the wire, holds spawn past the minimum, and returns on release without turning the spawn yaw', () => {
  const map = wholeMap('foundry'), sim = new Sim(Core.now(rules), map)
  sim.sit(0, 0, 0, false); sim.sit(1, 1, 0, false); sim.start(L.M_ZONE, 200, 300, 7)
  for (let n = 0; n < 370; n++) sim.tick()
  const inner = sim as unknown as { ps: { f: Float32Array; u: Uint32Array } }
  inner.ps.u[P.alive] = 0; inner.ps.f[P.hp] = 0; inner.ps.f[P.spawn_t] = 1.5
  let seq = 0
  // Hold respawn for 3 seconds (past the 1.5 s Lockdown minimum) using IDLE | WAIT over the wire.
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

test('killcam tape records exact killer health at the kill tick even if killer later heals or dies', () => {
  const map = wholeMap('foundry'), sim = new Sim(Core.now(rules), map), tape = new Tape()
  sim.sit(0, 0, 0, false); sim.sit(1, 1, 0, false); sim.start(L.M_ZONE, 200, 300, 7)
  for (let n = 0; n < 370; n++) sim.tick()
  const inner = sim as unknown as { ps: { f: Float32Array; u: Uint32Array } }, W = L.PlayerWords
  // Killer (seat 1) is hurt to 34 HP when they kill seat 0, with parts on the gun.
  inner.ps.f[W + P.hp] = 34; inner.ps.f[W + P.regen_t] = 4.5; inner.ps.u[W + P.kit] = 0x1113
  sim.tick()
  const killRaw = [...sim.news()][0][1].slice().buffer as ArrayBuffer, killSnap = readSnapshot(killRaw)
  tape.add(killRaw, killSnap.tick)
  tape.note({ kind: L.E_KILL, a: 1, b: 0, v: 0, x: 0, y: 0, z: 0, nx: 1, ny: 1, nz: 10 }, killSnap.tick, 1, killSnap.seen.find(x => x.seat === 1))
  // Half a second later killer dies (0 HP) — tape must still remember 34 HP at the kill tick!
  inner.ps.u[W + P.alive] = 0; inner.ps.f[W + P.hp] = 0
  for (let n = 0; n < 40; n++) { sim.tick(); const r = [...sim.news()][0][1].slice().buffer as ArrayBuffer; tape.add(r, readSnapshot(r).tick) }
  const clip = tape.final(1)!
  expect(clip.deed.hp).toBe(34); expect(clip.deed.kit).toBe(0x1113)
  const snapAtKill = clip.raw.map(readSnapshot).find(s => s.tick === clip.deed.tick)!
  expect(snapAtKill.seen.find(x => x.seat === 1)?.hp).toBe(34)
})

test('in a replay whoever fell stays down, even if the match had them back a moment later, and the killer has the guns of that time', () => {
  const map = wholeMap('foundry'), sim = new Sim(Core.now(rules), map), tape = new Tape()
  sim.sit(0, 0, 0, false); sim.sit(1, 1, 3, false); sim.start(L.M_ZONE, 200, 300, 7)
  const inner = sim as unknown as { ps: { f: Float32Array; u: Uint32Array } }, step = () => { sim.tick(); const r = [...sim.news()][1][1].slice().buffer as ArrayBuffer, s = readSnapshot(r); tape.add(r, s.tick); return s }
  for (let n = 0; n < 420; n++) step()
  // Down for half a second only.
  inner.ps.u[P.alive] = 0; inner.ps.f[P.spawn_t] = 0.5; const fell = step(); expect(fell.seen.find(x => x.seat === 0)?.alive).toBe(false)
  tape.note({ kind: L.E_KILL, a: 1, b: 0, v: 3, x: 0, y: 0, z: 0, nx: 1, ny: 1, nz: 10 }, fell.tick, 1)
  for (let n = 0; n < 80; n++) step()
  const clip = tape.final(1)!, last = readSnapshot(clip.raw.at(-1)!); expect(last.seen.find(x => x.seat === 0)?.alive).toBe(true)
  const replay = new Replay({ people: { cut() {} }, fx: { cut() {} }, view: {} } as never); expect(replay.start(clip, 1, 60)).toBe(true)
  replay.tick = fell.tick - 1; expect(replay.at.seen.find(x => x.seat === 0)?.alive).toBe(true)
  for (const later of [0, 20, 50, 80]) { replay.tick = fell.tick + later; expect(replay.at.seen.find(x => x.seat === 0)?.alive).toBe(false) }
  expect(replay.guns(1)).toEqual([[3, 0]])
})

test('death camera stays above the floor in the first 0.75 s and Fuse spectating cycles mates in 1st or 3rd person with plant/defuse status', () => {
  const map = wholeMap('stormbreak'), r = new Rules(Core.now(rules), map)
  const spawn = map.spots.find(s => s.kind === 1)!, cam = new THREE.PerspectiveCamera(75, 16 / 9, 0.1, 200)
  cam.position.set(spawn.at[0], spawn.at[1] + 1.6, spawn.at[2])
  let povSeat = -1, watched: [string, number, string, string] = ['', 0, '', ''], step = 0, view = false
  const mate = (seat: number, name: string, work = false) => ({ seat, at: new THREE.Vector3(spawn.at[0] + seat * 2, spawn.at[1], spawn.at[2]), yaw: 0, who: { name }, seen: { seat, alive: true, hp: 82, team: 0, work, vy: 0 }, man: { dead: false, root: { position: new THREE.Vector3(), visible: true }, doing: { h: 1.8, pitch: 0 }, headTop: (v: THREE.Vector3) => v.set(spawn.at[0], spawn.at[1] + 1.7, spawn.at[2]) } })
  const mates = [mate(1, 'Vasquez', true), mate(2, 'Teller', false), mate(3, 'Okafor', false)]
  const all = new Map(mates.map(m => [m.seat, m]))
  const g = {
    map, me: 0, team: 0, mode: L.M_FUSE, over: false, cast: r.cast,
    view: { camera: cam, look: { gone: 1, hurt: 0.35, dying: 0.5 }, cut: false, setFov() {} },
    input: { yaw: 0, using: 'mouse', watch: () => { const out = { step, view }; step = 0; view = false; return out } },
    people: { get: (s: number) => all.get(s), mates: () => mates },
    pov: { get seat() { return povSeat }, enter(o: { seat: number }) { povSeat = o.seat }, leave() { povSeat = -1 }, frame() {} },
    hud: { watching(name: string, hp: number, doing = '', hint = '') { watched = [name, hp, doing, hint] } },
    last: { match: new Uint32Array(L.MatchWords) }, snaps: [] as { events: { kind: number; a: number; b: number }[] }[],
  }
  const down = new Down(g as never, cam.position.clone(), 5, new THREE.Vector3(0, -9, 0), new THREE.Vector3(2, -4, 1))
  for (let i = 0; i < 45; i++) {
    down.frame(1 / 60)
    expect(cam.position.y).toBeGreaterThanOrEqual(spawn.at[1] + 0.45)
  }
  // Enter Fuse spectating immediately after KillCam: defaults to 1st person through Vasquez's eyes and shows Planting.
  down.readyWatch = true
  down.pick(); down.frame(1 / 60); down.show(1 / 60)
  expect(down.eyes).toBe(1); expect(povSeat).toBe(1); expect(watched[0]).toBe('Vasquez'); expect(watched[2]).toBe('Planting'); expect(g.view.look.gone).toBe(0)
  // Next -> Teller, Previous -> back to Vasquez, Previous again -> wraps to Okafor.
  step = 1; down.pick(); down.frame(1 / 60); down.show(1 / 60); expect(down.eyes).toBe(2); expect(watched[0]).toBe('Teller')
  step = -1; down.pick(); expect(down.eyes).toBe(1)
  step = -1; down.pick(); expect(down.eyes).toBe(3)
  // Toggle to over-the-shoulder (2nd choice) and back to 1st person.
  view = true; down.pick(); down.frame(1 / 60); down.show(1 / 60); expect(down.eyes).toBe(-1); expect(povSeat).toBe(-1); expect(down.third).toBe(true)
  view = true; down.pick(); expect(down.eyes).toBe(3); expect(povSeat).toBe(3)
  // The last of them falls: the picture leaves the body, turns to whoever did it, and says no name any more.
  const [last, foe] = [all.get(3)!, mate(4, 'Sable')], eye = new THREE.Vector3(last.at.x, last.at.y + 1.66, last.at.z); foe.at.set(last.at.x + 5, last.at.y, last.at.z); all.set(4, foe)
  down.frame(1 / 60); down.show(1 / 60); cam.position.copy(eye); mates.length = 0; last.seen.alive = false; last.man.dead = true; last.man.root.position.copy(last.at); last.man.headTop = v => v.set(last.at.x, last.at.y + 0.3, last.at.z); g.snaps.push({ events: [{ kind: L.E_KILL, a: 4, b: 3 }] })
  down.show(1 / 60); expect(watched[0]).toBe(''); expect(down.eyes).toBe(-1); expect(povSeat).toBe(-1)
  for (let i = 0; i < 40; i++) { down.pick(); down.frame(1 / 60); down.show(1 / 60) }
  const ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion), sees = (o: { at: THREE.Vector3 }, up: number) => o.at.clone().setY(o.at.y + up).sub(cam.position).normalize().dot(ahead)
  expect(cam.position.distanceTo(last.at)).toBeGreaterThan(1.2); expect(sees(last, 0.5)).toBeGreaterThan(0.6); expect(sees(foe, 1.2)).toBeGreaterThan(0.3)
})

for (const id of FIELDS) test(`death camera frames body and killer without near surfaces or roof traps across ${id}`, () => {
  const map = wholeMap(id), sim = new Sim(Core.now(rules), map), brains = NAMES.map(n => new Brain(n, grounds.get(id)!))
  const r = new Rules(Core.now(rules), map), boxes = clutter(map, false).filter(([a, b]) => Math.max(b[0] - a[0], b[1] - a[1], b[2] - a[2]) > 0.35 && b[1] - a[1] > 0.35)
  const none = new THREE.Vector3(), fwd = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), dir = new THREE.Vector3(), tmp = new THREE.Vector3()
  type Death = { at: THREE.Vector3; yaw: number; pitch: number; v: THREE.Vector3; killer: THREE.Vector3; head?: THREE.Vector3 }
  const combat: Death[] = []
  NAMES.forEach((_, i) => sim.sit(i, i & 1, MAINS[i % 6], false)); sim.start(L.M_ZONE, 200, 300, 101)
  for (let n = 0; n < 60 * 90 && combat.length < 30; n++) {
    sim.tick()
    for (const e of sim.events) if (e.kind === L.E_KILL && e.a !== e.b && e.a < 8 && e.b < 8)
      combat.push({ at: new THREE.Vector3(sim.player(e.b, 'x'), sim.player(e.b, 'y'), sim.player(e.b, 'z')), yaw: sim.player(e.b, 'yaw'), pitch: sim.player(e.b, 'pitch'), v: new THREE.Vector3(sim.player(e.b, 'vx'), sim.player(e.b, 'vy'), sim.player(e.b, 'vz')), killer: new THREE.Vector3(sim.player(e.a, 'x'), sim.player(e.a, 'y'), sim.player(e.a, 'z')) })
    for (const [i, d] of sim.news()) sim.input(i, wire(brains[i].think(readSnapshot(d.buffer as ArrayBuffer), { mode: L.M_ZONE, map: id, seat: i, warm: false })))
  }
  // Also place deaths right next to containers and walls (facing the surface, killer across cover, ragdoll pushed into cover).
  const cover: Death[] = [], [x0, z0, x1, z1] = map.bounds
  for (const s of solidsOf(map)) {
    if (cover.length >= 24) break
    if (s.kind !== 0 || (s.flags & (L.THIN | L.CLIP)) || s.b[1] - s.a[1] < 1.2 || s.b[1] - s.a[1] > 5 || Math.max(s.b[0] - s.a[0], s.b[2] - s.a[2]) < 1.2) continue
    if (s.a[0] <= x0 + 2 || s.b[0] >= x1 - 2 || s.a[2] <= z0 + 2 || s.b[2] >= z1 - 2) continue
    const cx = (s.a[0] + s.b[0]) / 2, cz = (s.a[2] + s.b[2]) / 2
    for (const [nx, nz, px, pz] of [[1, 0, s.b[0] + 0.5, cz], [-1, 0, s.a[0] - 0.5, cz], [0, 1, cx, s.b[2] + 0.5], [0, -1, cx, s.a[2] - 0.5]]) {
      const flD = r.cast(new THREE.Vector3(px, s.a[1] + 2, pz), new THREE.Vector3(0, -1, 0), 4, none)
      if (flD >= 4) continue
      const y = s.a[1] + 2 - flD
      if (y < (map.water ?? -99) + 0.3 || y > s.b[1] - 1) continue
      const eye = new THREE.Vector3(px, y + 1.66, pz)
      if (r.cast(new THREE.Vector3(px, y + 0.3, pz), new THREE.Vector3(0, 1, 0), 1.8, none) < 1.7 || r.cast(eye, new THREE.Vector3(nx, 0, nz), 1, none) < 0.7) continue
      const kx = px - nx * (Math.abs(nx) ? s.b[0] - s.a[0] + 5 : 0) + nz * 3, kz = pz - nz * (Math.abs(nz) ? s.b[2] - s.a[2] + 5 : 0) - nx * 3
      const kFl = r.cast(new THREE.Vector3(kx, y + 3, kz), new THREE.Vector3(0, -1, 0), 6, none)
      cover.push({ at: new THREE.Vector3(px, y, pz), yaw: Math.atan2(nx, nz), pitch: 0, v: new THREE.Vector3(-nx * 3, 0, -nz * 3), killer: new THREE.Vector3(kx, kFl < 6 ? y + 3 - kFl : y, kz), head: new THREE.Vector3(px - nx * 0.7, y + 0.3, pz - nz * 0.7) })
      break
    }
  }
  expect(combat.length).toBeGreaterThanOrEqual(25)
  expect(cover.length).toBeGreaterThanOrEqual(20)
  const check = (list: Death[], isCover: boolean) => {
    let nearCenter = 0, nearCone = 0, seesBody = 0, bodyFov = 0, seesKiller = 0, killerFov = 0, roofTrap = 0
    for (const k of list) {
      const cam = new THREE.PerspectiveCamera(upright(100), 16 / 9, 0.1, 200), eye = new THREE.Vector3(k.at.x, k.at.y + 1.66, k.at.z)
      cam.position.copy(eye); cam.rotation.set(k.pitch, k.yaw, 0, 'YXZ')
      const push = k.at.clone().sub(k.killer).setY(0).normalize().multiplyScalar(3); push.y = 1
      const head = k.head ?? new THREE.Vector3(k.at.x, k.at.y + 0.3, k.at.z)
      const us = { seat: 0, at: k.at.clone(), yaw: k.yaw, man: { dead: true, root: { position: k.at.clone(), visible: true }, doing: { h: 1.8, pitch: 0 }, headTop: (v: THREE.Vector3) => v.copy(head) } }
      const foe = { seat: 1, at: k.killer.clone(), yaw: 0, seen: { alive: true, hp: 80, team: 1, work: false, vy: 0 }, man: { dead: false, root: { position: k.killer.clone(), visible: true }, doing: { h: 1.8, pitch: 0 }, headTop: (v: THREE.Vector3) => v.set(k.killer.x, k.killer.y + 1.7, k.killer.z) } }
      const g = {
        map, me: 0, team: 0, mode: L.M_ZONE, over: false, cast: r.cast,
        view: { camera: cam, look: { gone: 0, hurt: 0, dying: 0 }, cut: false, setFov(f: number) { cam.fov = upright(f); cam.updateProjectionMatrix() } },
        input: { yaw: k.yaw, using: 'mouse', watch: () => ({ step: 0, view: false }) },
        people: { get: (s: number) => (s === 0 ? us : s === 1 ? foe : undefined), mates: () => [] },
        pov: { seat: -1, enter() {}, leave() {}, frame() {} },
        hud: { watching() {} },
        last: { match: new Uint32Array(L.MatchWords) },
      }
      const down = new Down(g as never, eye.clone(), 1, k.v, push), near = boxes.filter(b => within(b, k.at, 7) && !within(b, eye, 0.15))
      const viewDist = (o: THREE.Vector3, d: THREE.Vector3, max: number) => {
        let dist = Math.min(max, r.cast(o, d, max, none))
        const end = tmp.copy(o).addScaledVector(d, dist)
        for (const b of near) { if (within(b, o, 0.02)) continue; const u = between(b, o, end); if (u < 1) dist = Math.min(dist, dist * u) }
        return dist
      }
      let minCenter = 99, badCone = false
      // The shot throws the body away from whoever fired it, over a metre in half a second. Where somebody lies against cover it stays.
      const thrown = isCover ? 0 : Math.max(0, Math.min(1.2, r.cast(k.at.clone().setY(k.at.y + 0.4), dir.copy(push).setY(0).normalize(), 1.6, none) - 0.4)), shove = dir.clone(), root = us.man.root.position, lay = head.clone()
      for (let step = 0; step < 45; step++) {
        const gone = thrown * Math.min(1, step / 30); root.copy(k.at).addScaledVector(shove, gone); head.copy(lay).addScaledVector(shove, gone)
        down.frame(1 / 60)
        if (step >= 27) { // Settled frames (0.45..0.75 s): never fill the picture with a near surface.
          fwd.set(0, 0, -1).applyQuaternion(cam.quaternion); right.set(1, 0, 0).applyQuaternion(cam.quaternion); up.set(0, 1, 0).applyQuaternion(cam.quaternion)
          const c = viewDist(cam.position, fwd, 6)
          if (c < minCenter) minCenter = c
          let blocked = c < 1.5 ? 1 : 0
          for (const [rx, ry] of [[0.28, 0], [-0.28, 0], [0, 0.18], [0, -0.18]]) {
            dir.copy(fwd).addScaledVector(right, rx).addScaledVector(up, ry).normalize()
            if (viewDist(cam.position, dir, 6) < 1.5) blocked++
          }
          if (blocked >= 3) badCone = true
        }
      }
      if (minCenter < 1.5) nearCenter++
      if (badCone) nearCone++
      expect(Math.abs(new THREE.Euler().setFromQuaternion(cam.quaternion, 'YXZ').z)).toBeLessThan(0.05)
      cam.updateMatrixWorld()
      // As wide as ever: whoever hands the angle back to the camera the wrong way round looks through a telescope.
      expect(cam.fov).toBeGreaterThan(55)
      const bodyPt = root.clone().setY(k.at.y + 0.55), killerPt = new THREE.Vector3(k.killer.x, k.killer.y + 1.2, k.killer.z)
      const toB = bodyPt.clone().sub(cam.position), dB = toB.length(), canB = dB < 0.25 || r.cast(cam.position, toB.multiplyScalar(1 / dB), dB, none) > dB - 0.35
      const toK = killerPt.clone().sub(cam.position), dK = toK.length(), canK = dK < 0.25 || r.cast(cam.position, toK.multiplyScalar(1 / dK), dK, none) > dK - 0.5
      if (canB) seesBody++; if (canK) seesKiller++
      if (!canB && cam.position.y > k.at.y + 2.2) roofTrap++
      const pb = bodyPt.clone().project(cam), pk = killerPt.clone().project(cam)
      if (pb.z < 1 && Math.abs(pb.x) < 0.96 && Math.abs(pb.y) < 0.96) bodyFov++
      if (pk.z < 1 && Math.abs(pk.x) < 0.92 && Math.abs(pk.y) < 0.92) killerFov++
    }
    // A body that flies does not always leave the camera a good place. Of 162 deaths on the three maps 4 have a wall close by for a moment, and 2 lose sight of the body.
    const few = Math.floor(list.length * 0.08)
    expect(nearCenter).toBeLessThanOrEqual(few)
    expect(nearCone).toBeLessThanOrEqual(few)
    expect(roofTrap).toBeLessThanOrEqual(few)
    expect(seesBody).toBeGreaterThanOrEqual(list.length - few)
    expect(bodyFov).toBeGreaterThanOrEqual(list.length - few)
    expect(killerFov).toBeGreaterThanOrEqual(Math.floor(list.length * 0.8))
    expect(seesKiller).toBeGreaterThanOrEqual(Math.floor(list.length * (isCover ? 0.45 : 0.85)))
  }
  check(combat, false)
  check(cover, true)
}, 30000)

test('killcam plays at 1.0x speed, shows kill-tick HP, and skipping never drops back to a dead body', () => {
  let openedHp = -1
  const replay = { eyes: 1, speed: 99, since: -180, start: () => true, hpAt: () => 41, guns: () => [[0, 0]], frame() { this.since += 1 }, stop() {} }
  const ownF = new Float32Array(L.PlayerWords); ownF[L.Player.spawn_t] = 1.2
  const g = {
    mode: L.M_ZONE, replay, rules: { own: { f: ownF } },
    people: { get: () => ({ seen: { alive: true }, man: { dead: false } }) },
    pov: { enter() {}, frame() {} },
    sound: { play() {} },
    cine: { open(_: string, d: { hp?: number }) { openedHp = d.hp ?? -1 }, count() {}, close() {} },
  }
  const clip = { deed: { kind: 'kill' as const, tick: 300, by: 1, to: 0, how: 0, head: false, far: 12, at: [0, 0, 0] as [number, number, number] }, raw: [] }
  const kc = new KillCam(g as never, clip)
  expect(kc.ready).toBe(true); expect(openedHp).toBe(41)
  expect(kc.frame(1 / 60)).toBe(true); expect(replay.speed).toBe(1)
  // Skipping in Lockdown releases WAIT (`want = true`) while keeping KillCam up until respawn cuts it.
  kc.skip(); expect(kc.want).toBe(true); expect(kc.frame(1 / 60)).toBe(true); expect(replay.speed).toBe(1)
  // Skipping in Fuse closes KillCam immediately into teammate spectating.
  g.mode = L.M_FUSE
  const kf = new KillCam(g as never, clip)
  kf.skip(); expect(kf.frame(1 / 60)).toBe(false)
})

for (const id of FIELDS) for (const saved of [false, true]) test(`the core on ${id} is planted and ${saved ? 'defused' : 'goes off'}`, () => {
  // One against one, and nobody sees the other, so both only do their work.
  const map = wholeMap(id), sim = new Sim(Core.now(rules), map), brains = NAMES.slice(0, 2).map(n => new Brain(n, grounds.get(id)!)), kinds = new Set<number>()
  let result = -1
  brains.forEach((_, i) => sim.sit(i, i, 0, false)); sim.start(L.M_FUSE, 6, 100, 5)
  for (let n = 0; n < 60 * 170 && result < 0; n++) {
    sim.tick()
    for (const e of sim.events) { kinds.add(e.kind); if (e.kind === L.E_SCORE) result = e.v }
    for (const [i, d] of sim.news()) { const snap = readSnapshot(d.buffer as ArrayBuffer); snap.seen = []; snap.events = []; if (saved || i === sim.get('attack')) sim.input(i, wire(brains[i].think(snap, { mode: L.M_FUSE, map: id, seat: i, warm: false }))) }
  }
  expect([L.E_PLANT, L.E_DEFUSE, L.E_BOOM].map(k => kinds.has(k))).toEqual([true, saved, !saved])
  expect(sim.get(saved === (sim.get('attack') === 1) ? 'score_a' : 'score_b')).toBe(1)
}, 60000)

/** Plays one seat with `move` and checks after every step that the page, playing ahead, came to the server's answer. */
function ahead(map: GameMap, steps: number, move: (s: Snapshot, n: number) => Command) {
  const sim = new Sim(Core.now(rules), map), core = Core.now(rules), w = core.world(map), own = core.room(L.PlayerWords), cmd = core.room(L.CmdWords), ev = core.room(L.EventWords * 32), log = core.room(1), f = own.f, kinds = new Set<number>()
  sim.sit(0, 0, 5, false); sim.start(L.M_ZONE, 1e6, 6000, 7)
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
  const brain = new Brain('Marrow', grounds.get(id)!)
  ahead(wholeMap(id), 60 * 45, s => brain.think(s, { mode: id === 'range' ? L.M_RANGE : L.M_ZONE, map: id, seat: 0, warm: false }))
}, 60000)

/** Eight pages on a line of `wait` steps each way, each playing ahead as the real one does. Counts the hits they showed at once, and what the server then said. */
function hitting(id: string, wait: number, steps: number) {
  const map = wholeMap(id), sim = new Sim(Core.now(rules), map), said = { shown: 0, right: 0, wrong: 0, late: 0 }
  const pages = NAMES.map((n, me) => {
    const g = { me, team: me & 1, tick: 0, last: null as Snapshot | null, snaps: [] as Snapshot[], rules: new Rules(Core.now(rules), map), get alive() { return !!this.rules.own.u[P.alive] }, calls: { struck() { said.shown++ }, blocked() {} }, news: { struck() {} } }
    return { g, hits: new Hits(g as never), sent: new Map<number, number>(), brain: new Brain(n, grounds.get(id)!), pending: [] as Command[], up: [] as Command[], down: [] as Snapshot[], seq: 0 }
  })
  NAMES.forEach((_, i) => sim.sit(i, i & 1, MAINS[i % 6], false, anyKit(MAINS[i % 6]))); sim.start(L.M_ZONE, 1e6, 6000, 11)
  for (let n = 0; n < steps; n++) {
    sim.tick()
    for (const [i, d] of sim.news()) {
      const p = pages[i], { g } = p, own = g.rules.own; p.down.push(readSnapshot(d.slice().buffer as ArrayBuffer)); if (p.down.length <= wait) continue
      const s = p.down.shift()!, held = s.match[L.Match.phase] === 0; g.last = s; g.snaps.push(s); if (g.snaps.length > 12) g.snaps.shift(); g.tick = s.tick - 2.37
      own.u.set(s.own); while (p.pending.length && p.pending[0].seq <= s.ack) p.pending.shift(); for (const c of p.pending) g.rules.step(c, i, held)
      p.hits.settle(s); let blast = false
      for (const e of s.events) { blast = e.kind === L.E_BLAST || blast && e.kind === L.E_HIT; if (e.kind === L.E_HIT && e.a === i && e.b !== i && !blast) { if (e.told) said.right++; else said.late++; for (const q of p.sent.keys()) if (q <= s.ack && p.sent.get(q) === e.b) { p.sent.delete(q); break } } }
      // Whoever was down already, on either end, could not hit or be hit: that is the line's doing, not the page's.
      for (const [q, b] of p.sent) if (q <= s.ack) { p.sent.delete(q); if (s.own[P.alive] && s.seen.find(x => x.seat === b)?.alive) said.wrong++ }
      const c = p.brain.think(s, { mode: L.M_ZONE, map: id, seat: i, warm: false }); c.seq = ++p.seq; c.view = Math.fround(g.tick); c.mx = roundStick(c.mx); c.my = roundStick(c.my); p.pending.push(c); p.up.push(c)
      for (let k = 0, m = g.rules.step(c, i, held, p.hits.aim(c.seq)); k < m; k++) { const o = k * L.EventWords, u = g.rules.ev.u, f = g.rules.ev.f; if (u[o] === L.E_HIT) { p.sent.set(c.seq, u[o + 2]); p.hits.guess(c.seq, u[o + 2], u[o + 3], f[o + 4], f[o + 5], f[o + 6], f[o + 7]) } }
      if (p.up.length > wait) sim.input(i, wire(p.up.shift()!))
    }
  }
  return said
}
for (const wait of [0, 3, 7]) test(`a hit shown as the shot leaves the gun is one the server confirms, ${wait * 2} steps away`, () => {
  const said = hitting(FIELDS[0], wait, 60 * (150 + wait * 60)); if (process.env.TELL) console.log(wait, said)
  expect(said.right).toBeGreaterThan(200); expect(said.right / said.shown).toBeGreaterThan(wait ? 0.88 : 0.97)
  expect(said.wrong / said.shown).toBeLessThan(0.012); expect(said.late / said.right).toBeLessThan(0.03)
}, 120000)

test('slopes, turned walls, ropes and water: page and server agree, and nobody ends up inside anything', () => {
  let seed = 11, keys = 0, yaw = 0, mx = 0, dry = 0, wet = 0, slid = 0, walled = 0, turnBy = 0
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, ground = proof.ground!, solids = solidsOf(proof)
  const kinds = ahead(proof, 60 * 240, (s, n) => {
    const f = new Float32Array(s.own.buffer), u = s.own
    if (n % 25 === 0) { keys = (rnd() < 0.8 ? L.SPRINT : 0) | (rnd() < 0.4 ? L.JUMP : 0) | (rnd() < 0.25 ? L.CROUCH : 0) | (rnd() < 0.2 ? L.FIRE : 0); mx = rnd() < 0.6 ? 0 : rnd() * 2 - 1; turnBy = (rnd() - 0.5) * 0.12 }
    yaw += turnBy
    if (u[P.alive]) {
      const x = f[P.x], y = f[P.y], z = f[P.z], i = Math.floor((x + 20) * 2), j = Math.floor((z + 20) * 2), at = j * ground.nx + i
      if (i >= 0 && j >= 0 && i < 80 && j < 80) { const low = Math.min(ground.h[at], ground.h[at + 1], ground.h[at + ground.nx], ground.h[at + ground.nx + 1]); if (low === low) { dry++; expect(y).toBeGreaterThan(low - 0.05) } }
      for (const s of solids) if (s.kind === 6 && y < s.b[1] - 0.05 && y + f[P.height] > s.a[1] + 0.05) expect(Math.hypot(x - (s.a[0] + s.b[0]) / 2, z - (s.a[2] + s.b[2]) / 2)).toBeGreaterThan((s.b[0] - s.a[0]) / 2 + 0.33)
      if (f[P.wet] > 0) wet++; if (f[P.slide_t] > 0) slid++; if (u[P.wall]) walled++
    }
    const near = u[P.zip_near] > 0 && n % 3 === 0
    return { seq: n + 1, keys: keys | (near ? L.USE : 0), mx, my: 1, yaw: Math.fround(yaw), pitch: 0, view: s.tick }
  })
  for (const k of [L.E_ZIP, L.E_PELLET, L.E_WALL, L.E_SLIDE, L.E_BOOST, L.E_LAND]) expect(kinds.has(k)).toBe(true)
  expect(dry).toBeGreaterThan(5000); expect(wet).toBeGreaterThan(100); expect(slid).toBeGreaterThan(100); expect(walled).toBeGreaterThan(50)
}, 60000)

test('a broken or hostile packet is refused', () => {
  expect(readCommands(new Uint8Array([1, 3, 0]))).toBeNull()
  expect(readCommands(new Uint8Array(0))).toBeNull()
  const bad = new Uint8Array(packCommands([{ seq: 1, keys: 0, mx: 0, my: 0, yaw: 0, pitch: 0, view: 0 }])); new DataView(bad.buffer).setFloat32(10, NaN, true)
  expect(readCommands(bad)).toBeNull()
})

test('nobody can move faster by sending more', () => {
  const run = (each: number) => {
    const sim = new Sim(Core.now(rules), wholeMap('foundry')); sim.sit(0, 0, 0, false); sim.start(L.M_ZONE, 200, 480, 7)
    for (let n = 0; n < 370; n++) sim.tick()
    const x = sim.player(0, 'x'), z = sim.player(0, 'z'), yaw = sim.player(0, 'yaw'); let seq = 0
    for (let n = 0; n < 60; n++) { sim.input(0, Array.from({ length: each }, () => ({ seq: ++seq, keys: 0, mx: 0, my: 1, yaw, pitch: 0, view: 0 }))); sim.tick() }
    return Math.hypot(sim.player(0, 'x') - x, sim.player(0, 'z') - z)
  }
  expect(run(6)).toBeLessThan(run(1) * 1.25)
})
