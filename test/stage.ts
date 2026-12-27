/** A hall without a network for the tests: people who remember what they were told, and a clock of its own. */
import { Hall } from '../server/hall.ts'
import { Person, type Wire } from '../server/person.ts'
import { Waits } from '../server/queue.ts'
import { Store } from '../server/store.ts'
import * as L from '../shared/layout.ts'
import type { Queue, ToClient } from '../shared/net.ts'
import { DAY, dayStart } from '../shared/ranks.ts'

export const rules = await WebAssembly.compile(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer())
/** Somebody with a controller who remembers what they were told. */
export function known(h: Hall, name: string) {
  const p = new Person(null), heard: ToClient[] = [], line: Wire = { send: x => { if (typeof x === 'string') heard.push(JSON.parse(x)) }, full: () => false, close() {} }
  p.line = line; p.name = name; p.pad = true; h.people.set(p.key, p)
  return Object.assign(p, { heard, wire: line, last: <T extends ToClient['t']>(t: T) => heard.filter(m => m.t === t).at(-1) as Extract<ToClient, { t: T }> | undefined, says: () => heard.flatMap(m => ('why' in m && m.why ? [m.why] : [])).join(' | ') })
}
/** A hall with its own clock and accounts for these people. It opens in the middle of tomorrow's ranked day, or whatever counts by the day would come out differently for those who test shortly before a new one begins. */
export async function hall(...names: string[]) {
  const store = new Store(':memory:'), h = new Hall(store, rules), noon = dayStart(h.now) + DAY * 1.5; h.date = () => h.now; Object.assign(h, { now: noon, waits: new Waits(noon) })
  const come = async (name: string) => { const p = known(h, name); p.account = await store.signUp(name, 'long enough'); return p }
  return { store, h, come, who: await Promise.all(names.map(come)), run: (seconds: number) => { for (let i = 0; i < seconds * 60; i++) h.step(h.now + 1000 / 60) } }
}
export type Known = ReturnType<typeof known>
export const rated = (s: Store, p: Person) => s.ladder.rating(p.account!.id, 'duel', 'pad')
/** Everybody into ranked, and through the vote until the match is on. Who has met too often is only put together after a while. */
export function into(h: Hall, run: (s: number) => void, all: readonly Person[], queue: Queue = 'duel') { for (const p of all) if (!p.lobby || p.lobby.host === p) h.rank(p, queue); run(1.1); if (!all[0].draft) { h.now += 46e3; run(1.1) } for (const p of all) h.ban(p, 0); run(5) }
/** Reaches into the rules' memory. */
export const inside = (p: Person) => p.arena!.sim as unknown as { m: { u: Uint32Array; f: Float32Array }; ps: { u: Uint32Array; f: Float32Array }; seats: { pending: Uint8Array[] }[] }
/** Ends the match somebody is in, with these points. */
export const end = (p: Person, a: number, b: number) => { const { u } = inside(p).m; u[L.Match.score_a] = a; u[L.Match.score_b] = b; (p.arena as unknown as { finish(now: number, w: number): void }).finish(p.arena!.hall.now, a > b ? 0 : b > a ? 1 : 2) }
export const quiet = <T>(f: () => T) => { const say = console.error; console.error = () => {}; try { return f() } finally { console.error = say } }
