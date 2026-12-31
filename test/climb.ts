/** Nobody gets onto a roof or out of a map by jumping: test players climb everything they can for a few seconds. */
import { expect, test } from 'bun:test'
import { Core } from '../shared/core.ts'
import { wholeMap } from '../shared/maps/index.ts'
import { crawl, wrong } from '../tools/crawl.ts'
import { Nav } from '../server/bots/nav.ts'

const rules = await WebAssembly.compile(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer())

export const climbs = (id: string) => test(`nobody climbs onto the roofs of ${id}`, () => {
  // Something moved, or there is a new stack to climb: `bun tools/crawl.ts <map> 60 6` prints the lids it needs, for shared/maps/lids.ts.
  const map = wholeMap(id), core = Core.now(rules), nav = new Nav(core, map), { seen } = crawl(core, map, nav, 30, 5, 600)
  expect(wrong(map, nav, seen).bad.map(p => `${p.x.toFixed(1)} ${p.y.toFixed(1)} ${p.z.toFixed(1)}: ${p.why}`)).toEqual([])
}, 60000)
