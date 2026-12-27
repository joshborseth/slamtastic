/** The graph beside the class editor against the rules themselves: as many hits and as long as it says, with real shots at somebody who stands still. */
import { expect, test } from 'bun:test'
import { alike, FAR, kills, steps } from '../client/ui/loadout/ttk.ts'
import { armed } from '../shared/classes.ts'
import { Core, type Room } from '../shared/core.ts'
import { partsFor, SLOTS, withPart } from '../shared/kits.ts'
import * as L from '../shared/layout.ts'
import { MAINS } from '../shared/modes.ts'
import { plain } from '../tools/duel.ts'
import { Sim } from '../shared/sim.ts'

const rules = await WebAssembly.compile(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer()), P = L.Player, W = L.PlayerWords, G = L.Gun, all = [...MAINS, L.SIDEARM]
/** One gun at one distance: how many shots land on the body until the other is down, the milliseconds from the first to the last, and how far the bullet flew. */
function shoot(gun: number, kit: number, far: number) {
  const sim = new Sim(Core.now(rules), plain), first = gun !== L.SIDEARM, load = { ...armed(first ? gun : 0), perks: 0, ...(first ? { kit } : { kit2: kit }) }, { f, u } = (sim as unknown as { ps: Room }).ps
  sim.sit(0, 0, load, false); sim.sit(1, 1, armed(0), false); sim.start(L.M_ZONE, 9999, 99999, 7); while (sim.get('phase') !== 1) sim.tick()
  const eye = 1.66, chest = 1.1, g = sim.arsenal.of(gun, kit); let seq = 0, hits = 0, from = 0, off = 0
  if (!first) { sim.input(0, [{ seq: ++seq, keys: L.SWAP, mx: 0, my: 0, yaw: 0, pitch: 0, view: 0 }]); for (let i = 0; i < 90; i++) sim.tick() }
  for (let t = 0; t < 900; t++) {
    for (const i of [0, 1]) { f[i * W + P.x] = 0; f[i * W + P.z] = i ? -far / 2 : far / 2; f[i * W + P.y] = f[i * W + P.vx] = f[i * W + P.vz] = 0 }
    // Hands that hold every kick: here only the damage and the clock count.
    f[P.kick_p] = f[P.kick_y] = 0
    const fire = t > 40 && (g[G.auto] || t % 2), pitch = Math.atan2(chest - eye, far), view = sim.get('tick') - 3
    sim.input(0, [{ seq: ++seq, keys: L.ADS | (fire ? L.FIRE : 0), mx: 0, my: 0, yaw: 0, pitch, view }]); sim.input(1, [{ seq, keys: 0, mx: 0, my: 0, yaw: Math.PI, pitch: 0, view }]); sim.tick()
    for (const e of sim.events) if (e.kind === L.E_HIT && e.a === 0 && e.b === 1) { expect([gun, kit, far, e.nx]).toEqual([gun, kit, far, 1]); if (!hits++) from = t; off = Math.hypot(e.x, eye - e.y, far / 2 - e.z) }
    if (!u[W + P.alive]) return { hits, off, ms: ((t - from) * 1000) / 60 }
  }
  return { hits, off, ms: -1 }
}
test('as many hits and as many milliseconds as the graph says, up close, in the middle and far away', () => {
  const sim = new Sim(Core.now(rules), plain)
  for (const gun of all) for (const kit of [0, ...partsFor(gun, 1).slice(1).map(p => withPart(0, 1, p))]) {
    const g = sim.arsenal.of(gun, kit); if (g[G.pellets] > 1) continue
    for (const far of [5, 20, 42]) { const is = shoot(gun, kit, far), says = kills(g, is.off), at = [gun, kit, far]; expect([...at, is.hits]).toEqual([...at, says.hits]); expect([...at, is.ms, Math.abs(is.ms - says.ms) < 45]).toEqual([...at, is.ms, true]) }
  }
})
test('its steps cover every distance once, in order, and a gun never needs fewer hits farther away', () => {
  const sim = new Sim(Core.now(rules), plain)
  for (const gun of all) for (const slot of SLOTS.keys()) for (const part of partsFor(gun, slot)) {
    const s = steps(sim.arsenal.of(gun, withPart(0, slot, part))); expect(s[0].from).toBe(0); expect(s.at(-1)!.to).toBe(FAR)
    s.forEach((x, i) => { if (i) { expect(x.from).toBe(s[i - 1].to); expect(x.hits).toBeGreaterThan(s[i - 1].hits) } })
  }
})
test('a gun that needs one hit more far away is not the same as before, whichever of the two came first', () => {
  const sim = new Sim(Core.now(rules), plain), long = sim.arsenal.of(0), quiet = sim.arsenal.of(8)
  expect(steps(long).length).not.toBe(steps(quiet).length); expect(alike(long, quiet)).toBe(false); expect(alike(quiet, long)).toBe(false); expect(alike(long, long)).toBe(true)
})
