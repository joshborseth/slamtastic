/** Lets the test brain steer the page, to look at real play: `await import('/pilot.js')`, then `pilot()`. */
import { Core } from '../../shared/core.ts'
import type { Command } from '../../shared/net.ts'
import type { App } from '../../client/app.ts'
import { Brain, Ground } from '../brain.ts'

type Inside = { game: { last: import('../../shared/net.ts').Snapshot | null; map: { id: string }; mode: number; me: number; warm: boolean } | null; input: { keys(alive: boolean): number; mx: number; my: number; playing: boolean; face(y: number, p: number): void } }
const w = window as unknown as { app: App; pilot(on?: boolean): Promise<void> }
const rules = await WebAssembly.compile(await (await fetch('/slam.wasm')).arrayBuffer()), grounds = new Map<string, Ground>()
w.pilot = async (on = true) => {
  const { input } = w.app as unknown as Inside, app = w.app as unknown as Inside, own = Object.getPrototypeOf(input).keys as (alive: boolean) => number
  if (!on) { input.keys = own; return }
  let brain: Brain | null = null, map = '', yaw = 0, pitch = 0, c: Command | null = null
  const core = await Core.from(rules)
  // Half the steps come between two pictures. The view glides over both.
  input.keys = alive => {
    const g = app.game
    if (!g?.last || !alive) return own.call(input, alive)
    if (map !== g.map.id) { map = g.map.id; let there = grounds.get(map); if (!there) grounds.set(map, (there = new Ground(core, map))); brain = new Brain('Pilot', there) }
    c = brain!.think(g.last, { mode: g.mode, map, seat: g.me, warm: g.warm })
    yaw = c.yaw; pitch = c.pitch; input.face(yaw, pitch); input.mx = c.mx; input.my = c.my
    return c.keys
  }
}
