/** Writes a map of the browser game for the rules in Godot: exactly the solids the original rules get, its ground, its water, its places and their names.
 *    bun tools/godot/sim_map.ts foundry [where to]
 *  Without a place to write to it is godot/maps/<id>/<id>.sim.json. A name that ends in .gz is packed. godot/sim/map_data.gd reads it. */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { gzipSync } from 'node:zlib'
import { solidsOf, type GameMap } from '../../shared/map.ts'
import { wholeMap } from '../../shared/maps/index.ts'

/** Overload's goals and its ball, and the targets of the range: the port has neither. */
const GONE = new Set([4, 5, 7])
/** To a tenth of a millimetre would do, but the rules must get the very same 32-bit numbers: this is the shortest way to write one of those. */
const num = (v: number) => { const f = Math.fround(v); for (let p = 1; p < 10; p++) { const s = Number(f.toPrecision(p)); if (Math.fround(s) === f) return s } return f }

export function simMap(map: GameMap) {
  const solids = solidsOf(map), mats = [...new Set(solids.map(s => s.mat))].sort(), at = new Map(mats.map((m, i) => [m, i])), g = map.ground
  return {
    id: map.id, name: map.name, place: map.place, bounds: map.bounds, water: map.water ?? null,
    zones: map.zones, sites: map.sites, points: map.points ?? [],
    spots: map.spots.filter(s => !GONE.has(s.kind)).map(s => ({ kind: s.kind, team: s.team, at: s.at.map(num), yaw: num(s.yaw), size: s.size.map(num) })),
    calls: (map.calls ?? []).map(c => ({ name: c.name, at: c.at.map(num), size: c.size.map(num), main: c.main ?? false })),
    ground: g ? { x0: g.x0, z0: g.z0, step: g.step, nx: g.nx, nz: g.nz, h: [...g.h].map(v => (Number.isNaN(v) ? null : num(v))) } : null,
    mats,
    /** x0, y0, z0, x1, y1, z1, kind, flags, yaw, number of its material, its paint. */
    solids: solids.map(s => [...s.a.map(num), ...s.b.map(num), s.kind, s.flags, num(s.yaw ?? 0), at.get(s.mat)!, s.tint]),
  }
}
/** One line for each solid and each place, so that a change can be read. */
export function write(map: GameMap, file: string) {
  const { solids, spots, calls, ...rest } = simMap(map), lines = (l: unknown[]) => `[\n${l.map(x => JSON.stringify(x)).join(',\n')}\n]`
  const text = `{\n${Object.entries(rest).map(([k, v]) => `"${k}": ${JSON.stringify(v)}`).join(',\n')},\n"spots": ${lines(spots)},\n"calls": ${lines(calls)},\n"solids": ${lines(solids)}\n}\n`
  mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, file.endsWith('.gz') ? gzipSync(text, { level: 9 }) : text)
  console.log(`${file}: ${solids.length} solids, ${spots.length} spots, ${calls.length} calls, ${Math.round(text.length / 1024)} KB`)
}

if (import.meta.main) {
  const [id, to] = process.argv.slice(2), map = id && wholeMap(id)
  if (!map) { console.error('Which map? For example: bun tools/godot/sim_map.ts foundry'); process.exit(1) }
  write(map, to ?? `godot/maps/${id}/${id}.sim.json`)
}
