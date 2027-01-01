/** What the server has to do for full matches: `bun tools/load.ts [matches] [seconds]`. Eight test players play one match for real, and all the others get the same moves. Only the server's own work is counted: the rules, what everybody is told, packing it, and the record. */
import { Films } from '../server/films.ts'
import { Hall } from '../server/hall.ts'
import { freeze } from '../server/keep.ts'
import { Person } from '../server/person.ts'
import { Store } from '../server/store.ts'
import { Heard, Sent } from '../shared/changes.ts'
import { READY } from '../shared/classes.ts'
import { readSnapshot, type Command, type Snapshot, type ToClient } from '../shared/net.ts'
import { Brain } from '../server/bots/brain.ts'
import { groundOf } from '../server/bots/grounds.ts'

const [many = 50, seconds = 20] = process.argv.slice(2).map(Number), rules = await WebAssembly.compile(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer())
const hall = new Hall(new Store(':memory:'), rules), films = (hall.films = new Films('')), first: { p: Person; last: Snapshot | null; info: Extract<ToClient, { t: 'match' }> | null; brain: Brain | null }[] = []
let bytes = 0, watched = 0
const come = (reads: boolean, watches = false) => {
  const sent = new Sent(), heard = new Heard(), me = { p: new Person(null), last: null as Snapshot | null, info: null as Extract<ToClient, { t: 'match' }> | null, brain: null as Brain | null }
  me.p.line = { full: () => false, close() {}, send: x => { if (typeof x === 'string') { const m = JSON.parse(x) as ToClient; if (m.t === 'match') me.info = m; return } const d = sent.pack(x); if (watches) watched += d.length; else bytes += d.length; if (reads) got.push([me, d.slice(), heard]) } }
  me.p.load = READY[Math.floor(Math.random() * READY.length)]; hall.people.set(me.p.key, me.p); return me
}
/** What the players of the first match still have to read. That is not the server's work, so it waits. */
const got: [(typeof first)[number], Uint8Array, Heard][] = []
/** A lobby of eight, and with `caster` one more who watches. */
const match = (reads: boolean, caster = false) => {
  const all = Array.from({ length: 8 }, () => come(reads)), [host] = all; hall.host(host.p); for (const o of all.slice(1)) hall.join(o.p, host.p.lobby!.code)
  if (caster) hall.join(come(false, true).p, host.p.lobby!.code)
  hall.set(host.p, { map: 'foundry', hour: 'foundry', mode: 0, minutes: 30, limit: 1000 }); hall.start(host.p); return all
}
const crowds: Person[][] = []; let seq = 0
/** Plays on, eight moves for each step, and gives back what that took of a processor, in ms for each step, whatever else the machine is doing. */
function play(steps: number, moves: (step: number) => Omit<Command, 'seq'>[], after = () => {}) {
  const was = process.cpuUsage()
  for (let i = 0; i < steps; i++) { seq++; const now = moves(i); for (const all of crowds) all.forEach((p, k) => hall.input(p, [{ ...now[k], seq }])); hall.step(hall.now + 1000 / 60); after() }
  const { user, system } = process.cpuUsage(was); return (user + system) / 1000 / steps
}
const say = (what: string, ms: number, n: number) => console.log(`${what}: ${(ms * 6).toFixed(1)} % of a core${n > 1 ? `, ${((ms * 6) / n).toFixed(2)} % each` : ''}`)
first.push(...match(true)); const ground = groundOf(rules, 'foundry'); first.forEach((o, i) => (o.brain = new Brain(`P${i}`, ground))); crowds.push(first.map(o => o.p))
// They play it once, and what they did is played again from here on: thinking is not the server's work.
const film: Omit<Command, 'seq'>[][] = [], still = { keys: 0, mx: 0, my: 0, yaw: 0, pitch: 0, view: 0 }
play((seconds + 15) * 60, () => { const all = first.map(o => (o.last && o.brain && o.info ? o.brain.think(o.last, o.info) : still)); film.push(all); return all }, () => { for (const [me, d, heard] of got.splice(0)) me.last = readSnapshot(heard.read(d)) })
const kills = () => hall.arenas.values().next().value!.sim, tail = film.slice(15 * 60), again = (i: number) => tail[i % tail.length]
for (const o of first) o.p.line = { ...o.p.line!, send: ((sent: Sent) => (x: string | Uint8Array) => { if (typeof x !== 'string') bytes += sent.pack(x).length })(new Sent()) }
play(120, again); bytes = 0; say('1 match', play(seconds * 60, again), 1); console.log(`${(bytes / 8 / seconds / 1024).toFixed(1)} KB/s for each player, ${first.reduce((n, o) => n + kills().player(o.p.seat, 'kills'), 0)} kills so far`)
hall.films = null; crowds.length = 0; for (const o of first) hall.free(o.p)
while (crowds.length < 10) crowds.push(match(false).map(o => o.p)); play(900, again); say('10 matches without films', play(600, again), 10)
hall.films = films; while (crowds.length < 20) crowds.push(match(false, true).map(o => o.p)); play(900, again); watched = 0; say('20, and ten of them filmed and watched', play(600, again), 20); console.log(`${(watched / 100 / 1024).toFixed(1)} KB/s for whoever watches`)
while (crowds.length < many) crowds.push(match(false).map(o => o.p)); play(900, again); say(`${many} matches`, play(300, again), many)
const t = performance.now(), note = freeze(hall, 'x')!; console.log(`Writing all of it down for a restart: ${(performance.now() - t).toFixed(0)} ms, ${(note.length / 1e6).toFixed(1)} MB`)
await films.end(); process.exit(0)
