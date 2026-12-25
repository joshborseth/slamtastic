/** Puts the wall nobody gets through right where the rock around Stormbreak is drawn: `bun tools/rim.ts` writes shared/maps/stormbreak.rim.json. Run it after moving a crag or a boulder at the edge.
 *  It walks along the edge, looks outward from shin to head, and follows what it meets with a line of walls that stand on one another's ends: x, z, length and yaw of each, in centimetres and milliradians. */
import { groundAt, type GameMap } from '../shared/map.ts'
import { wholeMap } from '../shared/maps/index.ts'
import { drawn } from './solid.ts'

// Boulders that stand further in have solids of their own.
const map = wholeMap('stormbreak'), soup = await drawn({ ...map, solids: [], ground: undefined, props: map.props.filter(p => /^(crag|rock)_/.test(p.name) && (Math.abs(p.at[0]) > 29.5 || p.at[2] > 21)) } as GameMap, 30)
const STEP = 0.3, FAR = 6.5, DEEP = 5, W = 28, S = 20.4, N = -23.4, R = 3
/** Where one stands and which way one looks, from the shore in the west around the back to the shore in the east. */
const path: [number, number, number, number][] = []
const go = (x0: number, z0: number, x1: number, z1: number, dx: number, dz: number) => { const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / STEP); for (let i = 0; i < n; i++) path.push([x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n, dx, dz]) }
const turn = (x: number, z: number, from: number) => { for (let i = 0; i < 36; i++) { const a = from - ((i / 36) * Math.PI) / 2; path.push([x + Math.cos(a) * R, z + Math.sin(a) * R, Math.cos(a), Math.sin(a)]) } }
go(-W, N, -W, S - R, -1, 0); turn(-W + R, S - R, Math.PI); go(-W + R, S, W - R, S, 0, 1); turn(W - R, S - R, Math.PI / 2); go(W, S - R, W, N, 1, 0)
const far = path.map(([x, z, dx, dz]) => { const y = groundAt(map.ground!, x, z)!.y; let d = 99; for (let h = 0.5; h < 1.85; h += 0.15) d = Math.min(d, soup.cast([x, y + h, z], [dx, 0, dz], FAR)); return d >= FAR ? NaN : Math.min(d, DEEP) })
// Gaps take what is beside them, and a crack nobody fits into is closed.
for (let i = 0; i < far.length; i++) if (Number.isNaN(far[i])) { let a = i, b = i; while (a >= 0 && Number.isNaN(far[a])) a--; while (b < far.length && Number.isNaN(far[b])) b++; const l = far[a] ?? far[b], r = far[b] ?? l; far[i] = l + ((r - l) * (i - a)) / Math.max(1, b - a) }
const near = (d: number[], f: (...v: number[]) => number) => d.map((_, i) => f(...d.slice(Math.max(0, i - 1), i + 2))), even = near(near(near(far, Math.min), Math.max), Math.min).map((v, i, l) => Math.min(far[i] + 0.08, ((l[i - 1] ?? v) + v * 2 + (l[i + 1] ?? v)) / 4 + 0.04))
const line = path.map(([x, z, dx, dz], i) => [x + dx * even[i], z + dz * even[i]]), rows: number[][] = []
for (let i = 0; i < line.length - 1;) {
  let to = i + 1
  for (let k = i + 2; k < line.length && k < i + 24; k++) {
    const [ax, az] = line[i], l = Math.hypot(line[k][0] - ax, line[k][1] - az), ux = (line[k][0] - ax) / l, uz = (line[k][1] - az) / l
    if (line.slice(i, k + 1).every(([x, z]) => Math.abs((x - ax) * uz - (z - az) * ux) < 0.11)) to = k; else break
  }
  const [ax, az] = line[i], [bx, bz] = line[to], l = Math.hypot(bx - ax, bz - az)
  // The wall is two metres deep and lies outside the line: to the left of the way we go.
  const ux = (bx - ax) / l, uz = (bz - az) / l, nx = -uz, nz = ux, [, , dx, dz] = path[i], out = nx * dx + nz * dz > 0 ? 1 : -1
  rows.push([...[(ax + bx) / 2 + nx * out, (az + bz) / 2 + nz * out, l].map(v => Math.round(v * 100)), Math.round(Math.atan2(-uz, ux) * 1000)]); i = to
}
await Bun.write(new URL('../shared/maps/stormbreak.rim.json', import.meta.url), `[\n${rows.map(r => JSON.stringify(r)).join(',\n')}]\n`)
console.log(`${rows.length} walls, ${far.filter(d => d >= FAR || Number.isNaN(d)).length} places without rock`)
