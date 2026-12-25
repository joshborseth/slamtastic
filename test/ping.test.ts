/** Team pings: who gets them, how often, what walls do, and what a dead player cannot do. */
import { expect, test } from 'bun:test'
import { Arena, Hall, Person, type Line } from '../server/arena.ts'
import { Store } from '../server/store.ts'
import { Core } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import type { GameMap } from '../shared/map.ts'
import { setupFor } from '../shared/modes.ts'
import type { ToClient } from '../shared/net.ts'
import { Sim } from '../shared/sim.ts'

const rules = await WebAssembly.compile(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer())

/** A small test map: flat floor, a solid wall across z = 0 (-2..2 in x, 0..4 in y), and a far back wall at z = -20. */
const WALL_MAP: GameMap = {
  id: 'walltest', name: 'Wall Test', place: 'Test', sky: 'noon', sun: [0.3, 0.8, 0.4], sunColor: [1, 1, 1], skyPower: 1, haze: 0, hazeFar: 200, exposure: 1, bounds: [-25, -25, 25, 25], zones: ['Mid'], sites: ['A', 'B'], props: [], lights: [], signs: [],
  solids: [
    { a: [-25, -1, -25], b: [25, 0, 25], kind: 0, flags: 0, mat: 'concrete', tint: 0xffffff, soft: 0 },
    { a: [-2, 0, -0.2], b: [2, 4, 0.2], kind: 0, flags: 0, mat: 'concrete', tint: 0xffffff, soft: 0 },
    { a: [-25, 0, -20.5], b: [25, 8, -20], kind: 0, flags: 0, mat: 'concrete', tint: 0xffffff, soft: 0 },
  ],
  spots: [
    { kind: 1, team: 0, at: [0, 0, 6], yaw: 0, size: [1, 1, 1] },
    { kind: 1, team: 1, at: [0, 0, -6], yaw: Math.PI, size: [1, 1, 1] },
    { kind: 2, team: 2, at: [0, 0, 0], yaw: 0, size: [4, 3, 4] },
  ],
}

/** Puts a player at exact coordinates inside a Sim. */
function put(sim: Sim, seat: number, x: number, y: number, z: number, alive = 1) {
  const ps = (sim as unknown as { ps: { f: Float32Array; u: Uint32Array } }).ps, o = seat * L.PlayerWords
  ps.f[o + L.Player.x] = x; ps.f[o + L.Player.y] = y; ps.f[o + L.Player.z] = z
  ps.f[o + L.Player.height] = 1.8; ps.u[o + L.Player.alive] = alive
}

async function squad(...names: string[]) {
  const store = new Store(':memory:'), h = new Hall(store, rules)
  const come = (name: string) => {
    const p = new Person(null), heard: ToClient[] = [], line: Line = { send: x => { if (typeof x === 'string') heard.push(JSON.parse(x)) }, full: () => false, close() {} }
    p.line = line; p.name = name; h.people.set(p.key, p)
    return Object.assign(p, { heard, marks: () => heard.filter((m): m is Extract<ToClient, { t: 'mark' }> => m.t === 'mark') })
  }
  const who = names.map(come)
  const arena = new Arena(h, 'private', setupFor(0, 'drydock'), -1, null, null, 'drydock')
  arena.sim = new Sim(Core.now(rules), WALL_MAP)
  h.arenas.add(arena)
  who.forEach((p, i) => arena.enter(p, i < 2 ? 0 : 1))
  arena.begin()
  // Place everyone cleanly alive on the floor.
  put(arena.sim, 0, 0, 0, 5, 1)
  put(arena.sim, 1, -4, 0, 5, 1)
  put(arena.sim, 2, 0, 0, -5, 1)
  put(arena.sim, 3, 4, 0, -5, 1)
  return { arena, who }
}

test('only the own team receives a ping, and never the other side', async () => {
  const { arena, who: [a, b, c, d] } = await squad('A', 'B', 'C', 'D')
  // A looks straight at the wall at z = 0.2 from z = 5.
  const m = arena.mark(a, 0, 0, false, 1000)
  expect(m).not.toBeNull()
  expect(m!.by).toBe(a.seat); expect(m!.danger).toBe(false)
  expect(m!.z).toBeGreaterThan(0.2); expect(m!.z).toBeLessThan(0.6)
  expect(a.marks().length).toBe(1); expect(b.marks().length).toBe(1)
  expect(c.marks().length).toBe(0); expect(d.marks().length).toBe(0)
})

test('walls hide enemies behind them, while an enemy in sight marks danger', async () => {
  const { arena, who: [a, b, c] } = await squad('A', 'B', 'C', 'D')
  // Enemy C stands at (0, 0, -5) behind the solid wall at z = 0. A aims straight through the wall at C.
  const blocked = arena.mark(a, 0, 0, false, 1000)
  expect(blocked).not.toBeNull()
  expect(blocked!.danger).toBe(false)
  expect(blocked!.z).toBeGreaterThan(0) // Hit the front of the wall, never C at z = -5.

  // Edge-peek anti-cheat: A aims just past the wall edge (x = 2.0) toward the back wall (z = -20),
  // while C hides 0.6 m behind the wall at (1.4, 0, -2) within cone distance of the ray.
  put(arena.sim, a.seat, 2.25, 0, 5, 1)
  put(arena.sim, c.seat, 1.4, 0, -2, 1)
  const pastEdge = arena.mark(a, 0, 0, false, 2000)
  expect(pastEdge).not.toBeNull()
  expect(pastEdge!.danger).toBe(false)
  expect(pastEdge!.z).toBeLessThan(-19) // Passed wall edge and hit back wall, did NOT reveal hidden C.

  // Now move C into clear sight at (2.25, 0, 1) in front of the wall: one press marks danger on C.
  put(arena.sim, c.seat, 2.25, 0, 1, 1)
  const spotted = arena.mark(a, 0, 0, false, 3000)
  expect(spotted).not.toBeNull()
  expect(spotted!.danger).toBe(true)
  expect(spotted!.x).toBeCloseTo(2.25, 1); expect(spotted!.z).toBeCloseTo(1, 1)
  expect(b.marks().at(-1)!.danger).toBe(true)
})

test('double press marks danger on a surface, open sky marks nothing, and a dead player cannot ping', async () => {
  const { arena, who: [a, b] } = await squad('A', 'B', 'C', 'D')
  // Open sky (straight up): nothing to mark.
  expect(arena.mark(a, 0, 1.5, false, 1000)).toBeNull()
  expect(b.marks().length).toBe(0)

  // Double press on a wall with no enemy in sight: marks danger on the wall.
  const d = arena.mark(a, 0, 0, true, 1200)
  expect(d).not.toBeNull(); expect(d!.danger).toBe(true)

  // Dead player: cannot ping surfaces or probe for enemies.
  put(arena.sim, a.seat, 0, 0, 5, 0)
  expect(arena.mark(a, 0, 0, false, 2000)).toBeNull()
  expect(arena.mark(a, 0, 0, true, 2100)).toBeNull()
  expect(b.marks().length).toBe(1)
})

test('rate limit holds each player to three pings in five seconds, while allowing a quick double-tap upgrade', async () => {
  const { arena, who: [a, b] } = await squad('A', 'B', 'C', 'D')
  // Three spot pings within 5 s succeed; a 4th is dropped.
  expect(arena.mark(a, 0, 0, false, 1000)).not.toBeNull()
  expect(arena.mark(a, 0, 0, false, 2000)).not.toBeNull()
  expect(arena.mark(a, 0, 0, false, 3000)).not.toBeNull()
  expect(arena.mark(a, 0, 0, false, 3500)).toBeNull()
  expect(b.marks().length).toBe(3)

  // Once 5 s have passed since the first ping, a new one works again.
  expect(arena.mark(a, 0, 0, false, 6001)).not.toBeNull()

  // Fresh window at t = 20000: three quick double-taps (spot -> danger within 450 ms) all work, then a 4th is blocked.
  expect(arena.mark(a, 0, 0, false, 20000)?.danger).toBe(false)
  expect(arena.mark(a, 0, 0, true, 20200)?.danger).toBe(true)
  expect(arena.mark(a, 0, 0, false, 21000)?.danger).toBe(false)
  expect(arena.mark(a, 0, 0, true, 21180)?.danger).toBe(true)
  expect(arena.mark(a, 0, 0, false, 22000)?.danger).toBe(false)
  expect(arena.mark(a, 0, 0, true, 22250)?.danger).toBe(true)
  // 4th ping (spot or danger) within the 5 s window is blocked.
  expect(arena.mark(a, 0, 0, false, 23000)).toBeNull()
  expect(arena.mark(a, 0, 0, true, 23100)).toBeNull()
})
