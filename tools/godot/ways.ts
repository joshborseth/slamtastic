/** What the bots have to know about a map, worked out once: where one can stand, the way from everywhere to everywhere, what one sees from where, and where people like to sit.
 *  The bots of the browser game (server/bots/) find it out with the original rules. Here it is written down for those in Godot, which then look for nothing during a match.
 *    bun tools/godot/ways.ts foundry
 *  Run it again whenever godot/maps/<id>/<id>.sim.json has changed: it writes <id>.ways.tres next to it, and godot/tests/bots/ fails until it has. godot/bots/bot_ground.gd reads it. */
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { zstdCompressSync } from 'bun'
import { flow } from '../../server/bots/flow.ts'
import { CUTS, type Ground } from '../../server/bots/ground.ts'
import { groundOf, rulesNow } from '../../server/bots/grounds.ts'
import { Sights } from '../../server/bots/sights.ts'
import { Squad } from '../../server/bots/squad.ts'
import { M_FUSE, M_ZONE } from '../../shared/layout.ts'
import { wholeMap } from '../../shared/maps/index.ts'
import { simMap } from './sim_map.ts'

/** How many places are kept of those the others come by on their way to a place, and of those to look after it from. */
const COME = 32, SIT = 12
const NONE = 255, FAR = 65535, STEP = 16
const some = (l: readonly number[], n: number) => (l.length <= n ? l : Array.from({ length: n }, (_, i) => l[Math.floor((i * l.length) / n)]))
/** What is private in the original, and read all the same. */
type Inside = { net: { start: Int32Array; from: Int32Array; cost: Float32Array }; maybe: Uint32Array; mode: number; approach(to: number, end: number): number[]; corners(at: number, end: number): number[]; across(cut: number): number[] }

export function ways(g: Ground): Record<string, ArrayBufferView> {
  const l = g.learnt, n = l.stands.length, many = l.spots.length / 3, { net, maybe } = g as unknown as Inside
  // From each place the places one can go on to, and for each stand which of them is next on the way there.
  const out: number[][] = Array.from({ length: many }, () => []); for (let b = 0; b < many; b++) for (let o = l.start[b]; o < l.start[b + 1]; o++) out[l.from[o]].push(b)
  const go = new Int32Array(many + 1); out.forEach((o, i) => { if (o.length >= NONE) throw new Error('Too many ways from one place'); go[i + 1] = go[i] + o.length })
  const next = new Uint8Array(n * many).fill(NONE)
  for (let k = 0; k < n; k++) { const w = flow(net, [l.stands[k]]); for (let i = 0; i < many; i++) if (w.next[i] >= 0) next[k * many + i] = out[i].indexOf(w.next[i]) }
  // What a way costs is nearly the same from two stands next to each other. So only the difference to the stand before is written, its low bytes first and then the high ones: that packs to a sixth.
  const cost = Uint16Array.from(l.tolls, v => (v >= 1e8 ? FAR : Math.min(FAR - 1, Math.round(v * STEP)))), tolls = new Uint8Array(cost.length * 2)
  cost.forEach((v, i) => { const d = (v - (i < n ? 0 : cost[i - n])) & 65535; tolls[i] = d & 255; tolls[cost.length + i] = d >> 8 })
  // For the two kinds of homes, those to come back at and those a round of Search and Destroy begins at, and for both ends of the map.
  const come = new Int16Array(4 * n * COME).fill(-1), sit = new Int16Array(4 * n * SIT).fill(-1); let lines: number[][] = []
  ;[M_ZONE, M_FUSE].forEach((mode, h) => {
    const q = new Squad(g, new Sights(g)) as unknown as Inside; q.mode = mode
    for (const end of [0, 1]) for (let k = 0; k < n; k++) { const row = (h * 2 + end) * n + k; come.set(some(q.approach(k, end), COME), row * COME); sit.set(q.corners(k, end).slice(0, SIT), row * SIT) }
    lines = CUTS.map((_, c) => q.across(c))
  })
  const a = g.axis.at(0, 0), b = g.axis.at(1, 0)
  return {
    spots: l.spots, first: l.first, open: l.open, go, to: Int32Array.from(out.flat()), next, stands: l.stands, stand_of: Int32Array.from(l.standOf),
    hops: l.hops, tolls, views: l.views, maybe, bare: g.bare, come, sit, axis: Float32Array.from([...a, ...b]),
    line_a: Int32Array.from(lines[0]), line_b: Int32Array.from(lines[1]), line_c: Int32Array.from(lines[2]),
  }
}

if (import.meta.main) {
  const id = process.argv[2], map = id && wholeMap(id)
  if (!map) { console.error('Which map? For example: bun tools/godot/ways.ts foundry'); process.exit(1) }
  const dir = `godot/maps/${id}`, file = readFileSync(`${dir}/${id}.sim.json`)
  const have = JSON.parse(file.toString()), now = simMap(map) as Record<string, unknown>
  if (Object.keys(now).some(k => JSON.stringify(have[k]) !== JSON.stringify(now[k]))) { console.error(`${dir}/${id}.sim.json is not what shared/maps has. Run tools/godot/sim_map.ts first.`); process.exit(1) }
  const all = ways(groundOf(rulesNow(), map)), parts: string[] = [], bytes: Uint8Array[] = []; let at = 0, whole = 0
  for (const [k, v] of Object.entries(all)) { const b = zstdCompressSync(Buffer.from(v.buffer, v.byteOffset, v.byteLength), { level: 19 }); parts.push(`"${k}": Vector3i(${at}, ${b.length}, ${v.byteLength})`); bytes.push(b); at += b.length; whole += v.byteLength }
  const packed = Buffer.concat(bytes)
  // A resource written as text, so every export takes it along.
  writeFileSync(`${dir}/${id}.ways.tres`, `[gd_resource type="Resource" script_class="BotWays" format=4]

[ext_resource type="Script" path="res://bots/bot_ways.gd" id="1"]

[resource]
script = ExtResource("1")
map = "${id}"
made_from = "${createHash('sha256').update(file).digest('hex')}"
parts = {
${parts.join(',\n')}
}
packed = PackedByteArray("${packed.toString('base64')}")
`)
  console.log(`${dir}/${id}.ways.tres: ${all.stands.byteLength / 4} stands, ${all.open.byteLength} places, ${Math.round(whole / 1024)} KB, packed ${Math.round(packed.length / 1024)} KB`)
}
