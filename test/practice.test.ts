import { expect, test } from 'bun:test'
import { Alone } from '../client/match/alone.ts'
import { Practice } from '../server/practice.ts'
import { Store } from '../server/store.ts'
import { armed } from '../shared/classes.ts'
import { Core } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import { drydock } from '../shared/maps/drydock.ts'
import { foundry } from '../shared/maps/foundry.ts'
import { range } from '../shared/maps/range.ts'
import { stormbreak } from '../shared/maps/stormbreak.ts'
import type { Command } from '../shared/net.ts'
import { KICK } from '../shared/practice/aim.ts'
import { Bench } from '../shared/practice/bench.ts'
import { COUNT } from '../shared/practice/drill.ts'
import { lineupsOf, Thrower } from '../shared/practice/lineups.ts'
import { CARDS, cardOf } from '../shared/practice/list.ts'
import { Rhythm, type Said } from '../shared/practice/rhythm.ts'
import { pack, Player, unpack, type Tape } from '../shared/practice/tape.ts'
import { LAP, onTrack, TRACK, trackAt } from '../shared/practice/yard.ts'

const core = await Core.load(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer()), P = L.Player
type Do = { keys: number; mx?: number; my?: number; yaw: number; pitch?: number }
/** Somebody who does as told, and whose moves are kept. */
export function runner(id: string, seed = 5, gun = 0) {
  const b = new Bench(core, range, armed(gun)); let seq = 0; const moves: Command[] = [], step = (d: Do) => { const c = { seq: ++seq, keys: d.keys, mx: d.mx ?? 0, my: d.my ?? 0, yaw: Math.fround(d.yaw), pitch: Math.fround(d.pitch ?? 0), view: b.now - 2 }; moves.push(c); b.play(c) }
  for (let i = 0; i < 20; i++) step({ keys: 0, yaw: 0 }); moves.length = 0
  const tick = b.now, drill = (b.going = cardOf(id)!.make(b, seed)); return { b, drill, step, tape: (): Tape => ({ card: id, load: armed(gun), seed, tick, moves }) }
}
const angle = (dx: number, dz: number) => Math.atan2(-dx, -dz)
/** Looks at the head of whoever stands nearest to the sight, and shoots. */
export function shoot(b: Bench, n: number, high = 0.18): Do {
  const x = b.f(0, P.x), z = b.f(0, P.z), eye = b.f(0, P.y) + b.f(0, P.height) - 0.14, up = [1, 2, 3, 4, 5, 6, 7].filter(s => b.u(s, P.alive)), kp = b.f(0, P.kick_p), ky = b.f(0, P.kick_y); if (!up.length) return { keys: L.ADS, yaw: b.f(0, P.yaw), pitch: b.f(0, P.pitch) }
  const s = up[0], dx = b.f(s, P.x) - x, dz = b.f(s, P.z) - z, dy = b.f(s, P.y) + b.f(s, P.height) - high - eye
  return { keys: L.ADS | (b.f(0, P.ads) > 0.95 && (b.arsenal.of(b.u(0, P.main))[L.Gun.auto] || n % 4 < 2) ? L.FIRE : 0), yaw: angle(dx, dz) - ky, pitch: Math.atan2(dy, Math.hypot(dx, dz)) - kp }
}

test('the track leads round and back to where it began', () => {
  for (let s = 0; s < LAP; s += 0.7) for (const off of [-2, 0, 2]) { const p = trackAt(s, off), back = onTrack(p.x, p.z); expect(Math.abs(back.off - off)).toBeLessThan(0.01); expect(Math.abs(((back.s - s + LAP * 1.5) % LAP) - LAP / 2)).toBeLessThan(0.02) }
})

/** Runs along the west side of the track; `slides` say when crouch goes down, how long it is held, in steps, and how many steps after that a jump comes: 2 if not said, none for -1. */
function listen(slides: ([number, number] | [number, number, number])[], long: number) {
  const b = new Bench(core, range, { ...armed(0), perks: 0 }), said: Said[] = [], r = new Rhythm(s => { if (s) said.push(s) }); let seq = 0
  const step = (keys: number, my: number, yaw: number) => { b.play({ seq: ++seq, keys, mx: 0, my, yaw: Math.fround(yaw), pitch: 0, view: b.now - 2 }); r.step(b) }
  for (let i = 0; i < 20; i++) step(0, 0, 0); b.put(0, { x: TRACK.x0, z: 9, yaw: 0 })
  for (let n = 0; n < long; n++) { const p = onTrack(b.f(0, P.x), b.f(0, P.z)), to = trackAt(p.s + 1.6), on = slides.some(([from, held]) => n >= from && n < from + held), hop = slides.some(([from, held, jump = 2]) => jump >= 0 && n >= from + held + jump && n < from + held + jump + 2); step(L.SPRINT | (on ? L.CROUCH : 0) | (hop ? L.JUMP : 0), 1, angle(to.x - b.f(0, P.x), to.z - b.f(0, P.z))) }
  return { said, r }
}
test('slides in rhythm are good and make a chain', () => {
  const { said, r } = listen([[40, 9], [124, 9], [208, 9], [292, 9]], 320)
  expect(said.map(s => s.what)).toEqual(['good', 'good', 'good', 'good']); expect(r.chain).toBe(4); expect(r.mean).toBeGreaterThan(6.7)
})
test('a slide too soon after the last says by how much', () => {
  const { said, r } = listen([[40, 9], [90, 9]], 130)
  expect(said.map(s => s.what)).toEqual(['good', 'early']); expect(said[1].by).toBeCloseTo(L.NEXT_SLIDE - 50 / 60, 1); expect(r.chain).toBe(0)
})
test('crouch let go too late, or never', () => {
  const { said } = listen([[40, 26], [140, 50]], 200)
  expect(said.map(s => s.what)).toEqual(['held', 'out']); expect(said[0].by).toBeCloseTo(26 / 60 - L.CLEAN, 1)
})
test('a cancel without the jump, or with one too late, breaks the chain', () => {
  const { said, r } = listen([[40, 9], [124, 9], [208, 9, -1], [292, 9, 20]], 340)
  expect(said.map(s => s.what)).toEqual(['good', 'good', 'hop', 'hop']); expect(r.chain).toBe(0); expect(r.best).toBe(2)
})

/** A lap with crouch held so many steps for each slide, or none. */
function lap(held: number) {
  const r = runner('lap'), { b, drill, step } = r; let down = 0
  while (!drill.over) { const p = onTrack(b.f(0, P.x), b.f(0, P.z)), to = trackAt(p.s + 2, -0.8); if (held && down <= 0 && b.f(0, P.slide_cd) <= 0 && Math.hypot(b.f(0, P.vx), b.f(0, P.vz)) > L.RUN + 0.5) down = held; step({ keys: L.SPRINT | (down-- > 0 ? L.CROUCH : 0) | (held && down <= -2 && down > -4 ? L.JUMP : 0), my: 1, yaw: angle(to.x - b.f(0, P.x), to.z - b.f(0, P.z)) }) }
  return r
}
test('a lap with clean slides is the fast one', () => { const a = lap(9), b = lap(0); expect(a.drill.result!).toBeLessThan(b.drill.result! - 1) })

test('every drill for the eye can be done, and its tape comes to the same', () => {
  for (const c of CARDS.filter(c => c.guns)) {
    const { b, drill, step, tape } = runner(c.id)
    for (let n = 0; n < 60 * 100 && !drill.over; n++) {
      if (c.id === 'kick') { const y = KICK.high - (b.f(0, P.y) + b.f(0, P.height) - 0.14); step({ keys: L.ADS | (drill.n > 20 ? L.FIRE : 0), yaw: -b.f(0, P.kick_y), pitch: Math.atan2(y, KICK.z - KICK.wall) - b.f(0, P.kick_p) }); continue }
      const d = shoot(b, n); if (c.id === 'hill') { const x = -13.5 - b.f(0, P.x), z = -21.4 - b.f(0, P.z), up = [1, 2, 3, 4, 5, 6, 7].some(s => b.u(s, P.alive)); if (Math.hypot(x, z) > 1.2 || !up) step(up ? { ...d, my: 1, mx: n % 200 < 60 ? 1 : 0 } : { keys: L.SPRINT | (n % 40 < 4 ? L.JUMP : 0), my: 1, yaw: angle(x, z - 3) }); else step(d); continue }
      step(d)
    }
    const again = new Player(new Bench(core, range, armed(3)), { ...tape(), moves: unpack(pack(tape().moves))! }, c); again.go(1e6)
    expect(drill.result).not.toBeNull(); expect(again.drill.result).toBe(drill.result)
  }
})
test('a gun that throws pellets gets targets it can bring down, or is told so', () => {
  for (const id of ['flicks', 'switch']) {
    const { b, drill, step } = runner(id, 5, 5)
    for (let n = 0; n < 60 * 100 && !drill.over; n++) {
      step(shoot(b, n))
      for (let s = 1; s < 8; s++) if (b.u(s, P.alive)) expect(b.f(s, P.z)).toBeGreaterThan(-13)
    }
    expect(drill.result).not.toBeNull()
  }
  expect(runner('heads', 5, 5).drill.over).toBe(true)
})

test('the server plays a run again, keeps the best one and knows places', async () => {
  const store = new Store(':memory:'), rules = await WebAssembly.compile(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer()), p = new Practice(store.db, rules), ids = await Promise.all(['Ada', 'Bo'].map(async n => (await store.signUp(n, 'long enough words'))!.id))
  const send = (t: Tape, more = {}) => ({ ...t, card: t.card, moves: Buffer.from(pack(t.moves)).toString('base64'), input: 'pad', ...more })
  const quick = lap(9), slow = lap(0), fast = quick.drill.result!, late = slow.drill.result!, a = await p.take(ids[0], send(slow.tape())), b = await p.take(ids[1], send(quick.tape()))
  expect(a).toEqual({ x: late, best: late, place: 1 }); expect(b).toEqual({ x: fast, best: fast, place: 1 })
  expect(p.board('lap', 0, 'pad', ids[0])).toEqual({ rows: [{ name: 'Bo', x: fast }, { name: 'Ada', x: late }], mine: { x: late, place: 2 } }); expect(p.board('lap', 0, 'mouse', null)).toEqual({ rows: [], mine: null })
  expect(p.first('lap', 'pad')).toMatchObject({ name: 'Bo', x: fast })
  // A tape cut short, or one that says it was another drill, is worth nothing.
  const cut = quick.tape(); expect(await p.take(ids[0], send({ ...cut, moves: cut.moves.slice(0, 900) }))).toBeNull(); expect(await p.take(ids[0], send(cut, { card: 'flicks' }))).toBeNull(); expect(await p.take(ids[0], send(cut, { card: 'nothing' }))).toBeNull()
})
test('nobody moves before the clock runs', () => {
  const { b, step } = runner('lap'); for (let i = 0; i < COUNT - 1; i++) step({ keys: L.SPRINT, my: 1, yaw: 0 }); expect(b.f(0, P.z)).toBe(TRACK.start + 1); step({ keys: L.SPRINT, my: 1, yaw: 0 }); step({ keys: L.SPRINT, my: 1, yaw: 0 }); expect(b.f(0, P.z)).toBeLessThan(TRACK.start + 1)
})
test('the page hears of us, and never takes the body of a drill for ours', () => {
  const link = new Alone(core, range, armed(0)); let heard = 0, wrong = 0
  link.onSnapshot = s => { heard++; const main = s.own[P.main], x = new Float32Array(s.own.buffer, s.own.byteOffset)[P.x]; if (main !== 0 || Math.abs(x - link.bench.f(0, P.x)) > 0.01) wrong++ }
  link.begin(cardOf('track')!, 5); for (let i = 0; i < 300; i++) link.commands([{ seq: i + 1, keys: 0, mx: 0, my: 0, yaw: 0, pitch: 0, view: 0 }])
  expect([1, 2, 3].some(s => link.bench.u(s, P.alive) && !link.bench.u(s, P.dummy))).toBe(true); expect(heard).toBeGreaterThan(100); expect(wrong).toBe(0)
})
test('what cannot be a tape is not one', () => { expect(unpack(new Uint8Array(3))).toBeNull(); expect(unpack(new Uint8Array(25))).toBeNull(); expect(unpack(new Uint8Array(24).fill(255))).toBeNull() })

test('a throw goes where the line says it will', () => {
  const b = new Bench(core, range, { ...armed(0), tac: L.STUN, tacs: 1 }), t = new Thrower(core, range), pitch = Math.fround(0.4), end: number[][] = []; b.from(100); b.clear(); b.put(0, { x: KICK.x, z: KICK.wall - 1.6, yaw: 0 })
  for (let i = 0; i < 60 * 3; i++) { b.play({ seq: i + 1, keys: i > 3 && i < 8 ? L.TAC : 0, mx: 0, my: 0, yaw: 0, pitch, view: b.now - 2 }); for (const e of b.events) if (e.kind === L.E_POP && e.b === L.T_STUN) end.push([e.x, e.y, e.z]) }
  const told = t.from(L.T_STUN, KICK.x, b.f(0, P.y), KICK.wall - 1.6, 0, pitch); expect(end.length).toBe(1); expect(Math.hypot(end[0][0] - told[0], end[0][1] - told[1], end[0][2] - told[2])).toBeLessThan(0.5)
})
test('throws worth knowing are found for every map in play, and still land there', () => {
  for (const map of [stormbreak, drydock, foundry]) {
    const list = lineupsOf(core, map); expect(list.length).toBeGreaterThan(10)
    for (const l of list) expect(map.spots[l.spot].kind === 2 || map.spots[l.spot].kind === 3).toBe(true)
  }
})
