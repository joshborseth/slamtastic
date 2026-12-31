/** The film of a match shows what the server saw, step for step, and stays small. */
import { expect, test } from 'bun:test'
import { brotliCompressSync, constants } from 'node:zlib'
import { READY } from '../shared/classes.ts'
import { Core } from '../shared/core.ts'
import { Film, FilmWriter } from '../shared/film.ts'
import * as L from '../shared/layout.ts'
import { plain } from '../shared/look.ts'
import { readSnapshot, type Snapshot, type Who } from '../shared/net.ts'
import { wholeMap } from '../shared/maps/index.ts'
import { Sim } from '../shared/sim.ts'
import { Brain } from '../server/bots/brain.ts'
import { groundOf } from '../server/bots/grounds.ts'

const rules = await WebAssembly.compile(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer()), who: Who[] = Array.from({ length: 8 }, (_, seat) => ({ seat, team: seat & 1, name: `P${seat}`, look: plain(), gun: 0, kit: 0, pad: false, away: false, guest: true }))
/** Some seconds of a match, and the film of it. */
function shoot(mode: number, seconds: number) {
  const map = wholeMap('drydock'), sim = new Sim(Core.now(rules), map), ground = groundOf(rules, 'drydock'), brains = who.map(w => new Brain(w.name, ground)), film = new FilmWriter(), was: Snapshot[] = []
  for (const w of who) sim.sit(w.seat, w.team, READY[w.seat % 4], false)
  sim.start(mode, 250, 300, 77, true); film.cast(who)
  for (let i = 0; i < seconds * 60; i++) {
    // Somebody leaves in the middle of it.
    if (i === seconds * 40) { sim.stand(6); film.cast(who.filter(w => w.seat !== 6)) }
    sim.tick(); const s = readSnapshot(sim.view().buffer as ArrayBuffer); film.add(s); was.push(s)
    for (const [k, d] of sim.news()) sim.input(k, [brains[k].think(readSnapshot(d.buffer as ArrayBuffer), { mode, map: 'drydock', seat: k, warm: false })])
  }
  return { was, bytes: film.end({ run: 1, map: 'drydock', mode, limit: 250, kind: 'ranked', pro: true, at: 0, score: [3, 4], winner: 1 }) }
}
/** The same number; a full turn is none. */
const near = (a: unknown, b: unknown, by: number) => (typeof a === 'number' ? Math.min(Math.abs(a - (b as number)), Math.abs(Math.abs(a - (b as number)) - 2 * Math.PI)) <= by : a === b)

test('a film gives back every step as it was, in any order', () => {
  const { was, bytes } = shoot(L.M_ZONE, 30), film = new Film(bytes)
  expect(film.steps).toBe(was.length); expect(film.head.who.length).toBe(2); expect(film.who(0).length).toBe(8); expect(film.who(film.steps - 1).length).toBe(7)
  const look = [...was.keys()].filter(i => i % 7 === 0), wrong: string[] = []
  for (const i of [...look, ...look.reverse()]) {
    const a = was[i], b = film.at(i)
    if (a.tick !== b.tick || a.seen.length !== b.seen.length || a.nades.length !== b.nades.length || a.events.length !== b.events.length) wrong.push(`step ${i}: not as many`)
    a.seen.forEach((x, k) => { for (const n of Object.keys(x) as (keyof typeof x)[]) if (!near(x[n], b.seen[k][n], 1e-9)) wrong.push(`step ${i} seat ${x.seat} ${n}: ${x[n]} is ${b.seen[k][n]}. A film keeps what is in SEEN of shared/film.ts.`) })
    a.nades.forEach((x, k) => { for (const n of Object.keys(x) as (keyof typeof x)[]) if (!near(x[n], b.nades[k][n], 1e-9)) wrong.push(`step ${i} thrown ${n}`) })
    a.events.forEach((x, k) => { for (const n of Object.keys(x) as (keyof typeof x)[]) if (!near(x[n], b.events[k][n], 1e-9)) wrong.push(`step ${i} event ${n}`) })
    const fa = new Float32Array(a.match.buffer), fb = new Float32Array(b.match.buffer); for (const [n, w] of Object.entries(L.Match)) if (L.MatchFloats.includes(w) ? Math.abs(fa[w] - fb[w]) > 0.003 : a.match[w] !== b.match[w]) wrong.push(`step ${i} match ${n}`)
    a.everyone!.forEach((u, s) => { for (const n of ['ammo_a', 'ammo_b', 'main', 'second', 'perks', 'nades', 'tacs', 'slot', 'run', 'damage', 'kills', 'alive'] as const) if (u && u[L.Player[n]] !== b.everyone![s]![L.Player[n]]) wrong.push(`step ${i} seat ${s} record ${n}`) })
    if (wrong.length) break
  }
  expect(wrong.slice(0, 5)).toEqual([])
}, 40000)

test('a match of ten minutes weighs less than a megabyte and a half', () => {
  const { was, bytes } = shoot(L.M_TEAM, 40), small = brotliCompressSync(bytes, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } }).length
  expect(small / was.length * 36000 / 1024).toBeLessThan(1500)
}, 40000)
