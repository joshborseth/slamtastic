/** Nobody sees into a wall or out of a map, stands on a floor that is not painted, or squeezes past a prop on a way everybody takes. */
import { expect, test } from 'bun:test'
import { Core } from '../shared/core.ts'
import { wholeMap } from '../shared/maps/index.ts'
import { holes } from '../tools/holes.ts'
import { ways } from '../tools/ways.ts'

const core = await Core.load(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer())
for (const id of ['crosswind', 'drydock', 'foundry', 'halden', 'lowtown', 'medina', 'stormbreak', 'range']) test(id, async () => {
  const map = wholeMap(id), { count } = await holes(core, map, 40000)
  // A look in ten thousand may slip through a seam as fine as a hair.
  expect(count.floor).toBeLessThan(5); expect(count.void).toBeLessThan(5); expect(count.behind).toBeLessThan(20)
  // A body is 0.68 wide. The gaps in the fort's battlements are meant to be tight: few go through them.
  expect(ways(core, map).tight.filter(t => t.trips > 60 && t.wide < 1)).toEqual([])
}, 60000)
