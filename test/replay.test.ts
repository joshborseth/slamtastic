/** What one sees after falling: the film of one's own end, what the tape keeps of it, and then the friends who are left. */
import { expect, test } from 'bun:test'
import * as THREE from 'three'
import { Down } from '../client/match/down.ts'
import { KillCam } from '../client/match/killcam.ts'
import { Replay } from '../client/match/replay.ts'
import { Rules } from '../client/match/rules.ts'
import { Tape } from '../client/match/tape.ts'
import { armed } from '../shared/classes.ts'
import { Core } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import { wholeMap } from '../shared/maps/index.ts'
import { readSnapshot } from '../shared/net.ts'
import { Sim } from '../shared/sim.ts'
import { rules } from './field.ts'

const P = L.Player

test('killcam tape records exact killer health at the kill tick even if killer later heals or dies', () => {
  const map = wholeMap('foundry'), sim = new Sim(Core.now(rules), map), tape = new Tape()
  sim.sit(0, 0, armed(0), false); sim.sit(1, 1, armed(0), false); sim.start(L.M_ZONE, 200, 300, 7)
  for (let n = 0; n < 370; n++) sim.tick()
  const inner = sim as unknown as { ps: { f: Float32Array; u: Uint32Array } }, W = L.PlayerWords
  // Killer (seat 1) is hurt to 34 HP when they kill seat 0, with parts on the gun.
  inner.ps.f[W + P.hp] = 34; inner.ps.f[W + P.regen_t] = 4.5; inner.ps.u[W + P.kit] = 0x1113
  sim.tick()
  const killRaw = [...sim.news()][0][1].slice().buffer as ArrayBuffer, killSnap = readSnapshot(killRaw)
  tape.add(killRaw, killSnap.tick)
  tape.note({ kind: L.E_KILL, a: 1, b: 0, v: 0, x: 0, y: 0, z: 0, nx: 1, ny: 1, nz: 10 }, killSnap.tick, seat => seat, killSnap.seen.find(x => x.seat === 1))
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
  sim.sit(0, 0, armed(0), false); sim.sit(1, 1, armed(3), false); sim.start(L.M_ZONE, 200, 300, 7)
  const inner = sim as unknown as { ps: { f: Float32Array; u: Uint32Array } }, step = () => { sim.tick(); const r = [...sim.news()][1][1].slice().buffer as ArrayBuffer, s = readSnapshot(r); tape.add(r, s.tick); return s }
  for (let n = 0; n < 420; n++) step()
  // Down for half a second only.
  inner.ps.u[P.alive] = 0; inner.ps.f[P.spawn_t] = 0.5; const fell = step(); expect(fell.seen.find(x => x.seat === 0)?.alive).toBe(false)
  tape.note({ kind: L.E_KILL, a: 1, b: 0, v: 3, x: 0, y: 0, z: 0, nx: 1, ny: 1, nz: 10 }, fell.tick, seat => seat)
  for (let n = 0; n < 80; n++) step()
  const clip = tape.final(1)!, last = readSnapshot(clip.raw.at(-1)!); expect(last.seen.find(x => x.seat === 0)?.alive).toBe(true)
  const replay = new Replay({ people: { cut() {} }, things: { cut() {} }, fx: { cut() {} }, view: {} } as never); expect(replay.start(clip, 1, 60)).toBe(true)
  replay.tick = fell.tick - 1; expect(replay.at.seen.find(x => x.seat === 0)?.alive).toBe(true)
  for (const later of [0, 20, 50, 80]) { replay.tick = fell.tick + later; expect(replay.at.seen.find(x => x.seat === 0)?.alive).toBe(false) }
  expect(replay.guns(1)).toEqual([[3, 0]])
})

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
  // Skipping in Hardpoint releases WAIT (`want = true`) while keeping KillCam up until respawn cuts it.
  kc.skip(); expect(kc.want).toBe(true); expect(kc.frame(1 / 60)).toBe(true); expect(replay.speed).toBe(1)
  // Skipping in Search and Destroy closes KillCam immediately into teammate spectating.
  g.mode = L.M_FUSE
  const kf = new KillCam(g as never, clip)
  kf.skip(); expect(kf.frame(1 / 60)).toBe(false)
})

test('death camera stays above the floor in the first 0.75 s and watching in Search and Destroy cycles mates in 1st or 3rd person with plant/defuse status', () => {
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
  // Enter Search and Destroy spectating immediately after KillCam: defaults to 1st person through Vasquez's eyes and shows Planting.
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

test('the film gone through behind the loading screen needs no more than one step of a match, and is over at once', () => {
  const sim = new Sim(Core.now(rules), wholeMap('foundry')); sim.sit(0, 0, armed(0), false); sim.sit(1, 1, armed(0), false); sim.start(L.M_ZONE, 200, 300, 7); const raw: ArrayBuffer[] = []; for (let n = 0; n < 40; n++) { sim.tick(); raw.push([...sim.news()][0][1].slice().buffer as ArrayBuffer) }
  const did: string[] = [], last = readSnapshot(raw[39]), note = (what: string) => () => { did.push(what) }, g = { last, people: { get: () => undefined, cut: (s: unknown) => did.push(s === last ? 'as it is' : 'as it was'), show: note('people') }, things: { cut() {}, show: note('things') }, fx: { cut() {} }, news: { shown() {} }, pov: { leave() {} }, view: { cut: false } }
  for (const some of [raw, raw.slice(-1), []]) {
    did.length = 0; const r = new Replay(g as never); r.rehearse(some, 1, 0); expect(r.on).toBe(false); expect(r.first).toBe(0)
    expect(did).toEqual(some.length ? ['as it was', ...Array(6).fill(['people', 'things']).flat(), 'as it is'] : [])
  }
})
