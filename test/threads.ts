/** For bots.test.ts: a match against bots on their real threads, in a process of its own, because other tests put something deaf where threads come from. Says how long they took to get ready, and how many of them went somewhere. */
import { Crew } from '../server/bots/crew.ts'
import * as L from '../shared/layout.ts'
import { hall } from './stage.ts'

const { h, who: [a] } = await hall('A'); h.crew = new Crew(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer(), process.argv[2])
h.host(a); h.room(a, true); h.set(a, { mode: L.M_TEAM, map: 'foundry', bots: 3 }); h.bots(a, true); h.start(a); a.there = true
const m = a.arena!, from = performance.now(), step = async (on: boolean) => { h.step(h.now + 1000 / 60); if (!on) h.now -= 1000 / 60; a.moved = h.now; await Bun.sleep(on ? 2 : 5) }, at = () => m.bots.map(s => [m.sim.player(s, 'x'), m.sim.player(s, 'z')])
while (![...m.people.values()].every(p => p.there) && performance.now() - from < 60e3) await step(false)
const took = performance.now() - from, was = at(); for (let i = 0; i < 900; i++) await step(true)
const went = at().filter(([x, z], i) => Math.hypot(x - was[i][0], z - was[i][1]) > 3).length; h.leave(a); h.step(h.now + 1000 / 60)
console.log(JSON.stringify({ took, went, left: h.arenas.size })); process.exit()
