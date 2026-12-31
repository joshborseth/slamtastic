/** Every place on every map has a name a team can shout. */
import { expect, test } from 'bun:test'
import { Radar } from '../client/hud/radar.ts'
import { Core } from '../shared/core.ts'
import { type Call, callAt } from '../shared/map.ts'
import { wholeMap } from '../shared/maps/index.ts'
import { PLAY_MAPS } from '../shared/modes.ts'
import { Nav } from '../server/bots/nav.ts'

const rules = await WebAssembly.compile(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer())
/** How far a point is from a named place, in metres. */
const off = (c: Call, x: number, y: number, z: number) => Math.hypot(Math.max(0, Math.abs(x - c.at[0]) - c.size[0]), Math.max(0, c.at[1] - 0.6 - y, y - c.at[1] - c.size[1]), Math.max(0, Math.abs(z - c.at[2]) - c.size[2]))

test('the smallest place that holds a point has its name, or else the nearest', () => {
  const yard: Call = { name: 'Yard', at: [0, 0, 0], size: [10, 3, 10] }, well: Call = { name: 'Well', at: [2, 0, 0], size: [2, 3, 2] }, top: Call = { name: 'Top', at: [0, 3.4, 0], size: [10, 3, 2] }, all = [yard, well, top], at = (x: number, y: number, z: number) => callAt(all, x, y, z)?.name
  expect([at(-5, 0, 0), at(2, 0, 0), at(2, 3.4, 0), at(30, 0, 0), at(0, 9, 0)]).toEqual(['Yard', 'Well', 'Top', 'Yard', 'Top']); expect(callAt(undefined, 0, 0, 0)).toBeUndefined()
})

for (const id of PLAY_MAPS) test(`every place on ${id} has a name`, () => {
  const map = wholeMap(id), calls = map.calls ?? [], names = calls.map(c => c.name)
  expect(new Set(names).size).toBe(names.length)
  for (const n of names) expect(n).toMatch(/^[A-Z][A-Za-z0-9 ]{1,13}$/)
  const on = calls.filter(c => c.main); expect(on.length).toBeGreaterThan(4); expect(on.length).toBeLessThan(13)
  // What a match is about always lies in a place with a name of its own.
  for (const s of map.spots.filter(s => [2, 3, 4, 9].includes(s.kind))) expect({ at: s.at, named: calls.some(c => off(c, ...s.at) === 0) }).toEqual({ at: s.at, named: true })
  // The hill the caller names is the place it lies in: once Halden's two platforms had each other's names.
  const of = (kind: number) => map.spots.filter(s => s.kind === kind).map(s => callAt(calls, ...s.at)!.name)
  expect([of(2), of(3), of(9)]).toEqual([map.zones, map.sites, map.points ?? []])
  // On top of a crate one still stands in the yard around it; nowhere is it further than that to a name.
  const nav = new Nav(Core.now(rules), map), lost: string[] = []; let all = 0
  for (let n = 0; n < nav.spots.length; n += 3) if (nav.reached(n / 3)) { const p = [nav.spots[n], nav.spots[n + 1], nav.spots[n + 2]] as const; all++; if (off(callAt(calls, ...p)!, ...p) > 1.6) lost.push(p.map(v => v.toFixed(0)).join(' ')) }
  if (lost.length > all * 0.004) throw new Error(`No name within reach of ${[...new Set(lost)].slice(0, 12).join(', ')}`)
})

test('on the map of the whole place no name lies on another', () => {
  for (const id of PLAY_MAPS) {
    const map = wholeMap(id), [x0, z0, x1, z1] = map.bounds, E = 16, m = Math.min(392 / (x1 - x0), 260 / (z1 - z0)), said: { s: string; x: number; y: number }[] = [], wide = (s: string) => s.length * 0.42 * E
    const ink = { E, wide: (_: string, s: string) => wide(s), text: (_: string, s: string, x: number, y: number) => said.push({ s, x, y }) }, radar = Object.assign(Object.create(Radar.prototype), { map, px: (x: number) => x * m, py: (_: number, z: number) => z * m })
    radar.names(ink, []); expect(said.length).toBe((map.calls ?? []).filter(c => c.main).length)
    for (const [i, a] of said.entries()) for (const b of said.slice(i + 1)) if (Math.abs(a.x - b.x) < (wide(a.s) + wide(b.s)) / 2) expect(`${id}: ${a.s}, ${b.s}: ${Math.abs(a.y - b.y) >= 0.9 * E}`).toEndWith('true')
  }
})
