/** Lets the test brain steer the page, to look at real play: `await import('/pilot.js')`, then `pilot()`. */
import { Core } from '../../shared/core.ts'
import type { Command } from '../../shared/net.ts'
import type { App } from '../../client/app.ts'
import { Brain, Ground } from '../../server/bots/brain.ts'

type Inside = { game: { last: import('../../shared/net.ts').Snapshot | null; map: { id: string }; mode: number; me: number; warm: boolean } | null; input: { keys(alive: boolean): number; mx: number; my: number; playing: boolean; face(y: number, p: number): void } }
const w = window as unknown as { app: App; pilot(on?: boolean): Promise<void>; learn(map: string): Promise<void> }
const rules = await WebAssembly.compile(await (await fetch('/slam.wasm')).arrayBuffer()), grounds = new Map<string, Ground>()
/** Gets to know a map before the match on it begins: that takes seconds, which nobody should count as the page's. */
w.learn = async map => { if (!grounds.has(map)) grounds.set(map, new Ground(await Core.from(rules), map)) }
w.pilot = async (on = true) => {
  const { input } = w.app as unknown as Inside, app = w.app as unknown as Inside, own = Object.getPrototypeOf(input).keys as (alive: boolean) => number
  if (!on) { clearInterval(timer); input.keys = own; return }
  let brain: Brain | null = null, map = '', alive = false, c: Command | null = null
  const core = await Core.from(rules)
  // It thinks between the pictures, in tasks of its own that say so: whoever measures how long a picture takes can leave them out.
  const think = () => {
    const g = app.game; console.timeStamp('m:pilot')
    if (!g?.last || !alive) { c = null; return }
    if (map !== g.map.id) { map = g.map.id; let there = grounds.get(map); if (!there) grounds.set(map, (there = new Ground(core, map))); brain = new Brain('Pilot', there) }
    c = brain!.think(g.last, { mode: g.mode, map, seat: g.me, warm: g.warm })
  }
  clearInterval(timer); timer = setInterval(think, 1000 / 60)
  input.keys = now => {
    alive = now; if (!c || !now) return own.call(input, now)
    input.face(c.yaw, c.pitch); input.mx = c.mx; input.my = c.my
    return c.keys
  }
}
let timer: ReturnType<typeof setInterval> | undefined
