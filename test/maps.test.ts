/** Every map one can play on is sound. When this fails, `bun tools/check.ts <map>` says the same and more. */
import { expect, test } from 'bun:test'
import { Core } from '../shared/core.ts'
import { CARDS } from '../shared/maps/cards.ts'
import { MAPS, wholeMap } from '../shared/maps/index.ts'
import { PLAY_MAPS } from '../shared/modes.ts'
import { THIN, CLIP, HitWords, Hit } from '../shared/layout.ts'
import { Builder, callAt, type GameMap } from '../shared/map.ts'
import { astray as crosswind } from '../shared/maps/crosswind.ts'
import { astray as drydock } from '../shared/maps/drydock.ts'
import { astray as foundry } from '../shared/maps/foundry.ts'
import { astray as halden } from '../shared/maps/halden.ts'
import { astray as lowtown } from '../shared/maps/lowtown.ts'
import { astray as medina } from '../shared/maps/medina.ts'
import { astray as range } from '../shared/maps/range.ts'
import { astray, stormbreak } from '../shared/maps/stormbreak.ts'
import { check } from '../tools/check.ts'
import { needs } from '../tools/needs.ts'
import { compare } from '../tools/solid.ts'

const rules = await WebAssembly.compile(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer())
for (const id of [...PLAY_MAPS, 'range']) test(`nobody gets stuck on ${id}, and its spawns and zones work`, () => {
  const { bad, odd } = check(Core.now(rules), wholeMap(id), 60)
  expect(bad).toEqual([])
  expect(odd.filter(o => o.includes('outside the map'))).toEqual([])
}, 60000)

test('on Stormbreak a bullet stops where something is drawn, and only there', async () => {
  // Solids or props have moved: `bun tools/fit.ts stormbreak` measures them again.
  expect(astray).toBe(0)
  const r = await compare(Core.now(rules), stormbreak, 30000)
  expect(r.through).toBeLessThan(0.035); expect(r.near).toBeLessThan(0.01); expect(r.stop).toBeLessThan(0.06)
}, 60000)

test('what stops bullets on the yards, in Lowtown, in Medina and on the Range still fits what is drawn', () => {
  // Not 0: solids have moved, run `bun tools/fit.ts <map>` again.
  expect([crosswind, drydock, foundry, halden, lowtown, medina, range]).toEqual([0, 0, 0, 0, 0, 0, 0])
})

test('shots pass above the sloping sides of a barrier, bodies do not', () => {
  const b = new Builder().prop('barrier', 0, 0, 0, 0, 1.3), core = Core.now(rules), w = core.world({ ...stormbreak, solids: b.solids, ground: undefined } as GameMap), hit = core.room(HitWords)
  const over = (y: number, z: number, skip: number) => { core.call.slam_cast(w.at, w.count, -5, y, z, 1, 0, 0, 10, skip, hit.at, 1); return hit.u[Hit.hit] === 0 }
  expect(over(0.9, 0.2, THIN | CLIP)).toBe(true); expect(over(0.9, 0, THIN | CLIP)).toBe(false); expect(over(0.1, 0.3, THIN | CLIP)).toBe(false); expect(over(0.9, 0.2, 0)).toBe(false)
})

test('what the pages say about a map before it is there is what the map says', () => {
  expect(Object.keys(CARDS).sort()).toEqual(Object.keys(MAPS).sort())
  for (const [id, m] of Object.entries<GameMap>(MAPS)) { const { name, place, sky, of } = m, { ends, ...card } = CARDS[id]; expect(card).toEqual({ id, name, place, sky, ...(of && { of }) }); expect(!ends).toBe(!!of || id === 'range')
    // Where a side is said to begin, many of its places to begin are.
    ends?.forEach((end, team) => { const all = m.spots.filter(s => s.kind === 1 && s.team === team); expect(all.filter(s => callAt(m.calls, ...s.at)?.name === end).length * 3).toBeGreaterThanOrEqual(all.length) }) }
})

test('what a page brings ahead for a place is what stands there', async () => {
  const root = new URL('..', import.meta.url).pathname, files = [...new Bun.Glob('**/*').scanSync(`${root}/public`)].map(f => `/${f}`), lists = await needs(files), of = (id: string) => new Set(lists[id].map(i => files[i]))
  for (const [id, map] of Object.entries(MAPS)) for (const f of ['/slam.wasm', `/maps/${id}.light`, `/sky/${map.sky}.webp`, ...map.props.map(p => `/props/${p.name}.glb`)]) expect(of(id).has(f)).toBe(true)
})
