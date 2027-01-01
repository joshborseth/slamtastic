/** Climbs everywhere one can climb: `bun tools/crawl.ts <map> [seconds] [rounds]`.
 *  From every place somebody has stood it runs, jumps, slides and pulls itself up in many directions under the real rules, and goes on from wherever that ends.
 *  What nobody should stand on comes out: roofs, the tops of walls and stacks, whatever sees more than any good place of the map, and what lies outside. For those it prints rows for `shared/maps/lids.ts`.
 *  With more than one round it puts these lids on and climbs again, until nothing is left. */
import { Core } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import type { GameMap, Solid } from '../shared/map.ts'
import { wholeMap } from '../shared/maps/index.ts'
import { lidOf, type Lid as Row } from '../shared/maps/lids.ts'
import { Body } from './check.ts'
import { Nav } from '../server/bots/nav.ts'

const P = L.Player, W = L.WIDE, CELL = 0.45
/** Where somebody stood, how tall they were, and how they got there. */
export type Perch = { x: number; y: number; z: number; tall: number; from: string; how: string; known: boolean }
type Lid = [...Row]
/** What the hands do: its name, how many steps, how often of ten it is tried from ordinary places, and the keys at a step. */
const STYLES: [string, number, number, (t: number) => number][] = [
  ['jump', 95, 10, () => L.SPRINT | L.JUMP], ['step and jump', 105, 10, t => L.SPRINT | (t >= 9 ? L.JUMP : 0)], ['run and jump', 120, 10, t => L.SPRINT | (t >= 22 ? L.JUMP : 0)],
  ['slide and jump', 140, 5, t => (t < 26 ? L.SPRINT : t < 38 ? L.CROUCH | L.SPRINT : L.SPRINT | L.JUMP)], ['walk', 70, 0, () => 0], ['crouch', 60, 0, () => L.CROUCH],
]
/** How far above the floor beside it a top may lie before nobody has any business there: what one can pull oneself up to from that floor. */
const HIGH = 2.65

/** Climbs about for so long, or from so many places. `nav` knows the places the map is made for. */
export function crawl(core: Core, map: GameMap, nav: Nav, secs: number, seed = 1, most = Infinity) {
  const body = new Body(core, map), { f, u } = body, seen = new Map<string, Perch>(), plain: string[] = [], odd: string[] = []
  let dice = seed * 7919; const rnd = () => (dice = (dice * 48271) % 2147483647) / 2147483647
  const known = (x: number, y: number, z: number) => { const n = nav.near(x, y, z), s = nav.spots; return n >= 0 && Math.hypot(s[n * 3] - x, s[n * 3 + 2] - z) < 0.75 && Math.abs(s[n * 3 + 1] - y) < 0.55 }
  const add = (from: string, how: string) => {
    const x = f[P.x], y = f[P.y], z = f[P.z], k = `${Math.floor(x / CELL)},${Math.round(y / 0.35)},${Math.floor(z / CELL)}`
    if (!seen.has(k)) { const p = { x, y, z, tall: f[P.height], from, how, known: known(x, y, z) }; seen.set(k, p); (p.known ? plain : odd).push(k) }
  }
  // As tall as they were: whoever is made to stand up under a low roof ends inside it, and that is no way in.
  const put = (p: Pick<Perch, 'x' | 'y' | 'z' | 'tall'>) => { body.put(p.x, p.y + 0.002, p.z); f[P.height] = p.tall; u[P.ground] = 1 }
  for (const s of map.spots) if (s.kind === 1 || s.kind === 6 || s.kind === 8) { put({ x: s.at[0], y: s.at[1], z: s.at[2], tall: 1.8 }); add('', 'comes in') }
  const end = performance.now() + secs * 1000
  while ((odd.length || plain.length) && most-- > 0 && performance.now() < end) {
    // First from where nobody was meant to be, then from anywhere else.
    const rare = odd.length > 0, i = rare ? 0 : Math.floor(rnd() * plain.length), k = rare ? odd.shift()! : plain[i], p = seen.get(k)!, ways = rare ? 16 : 10, turn = rnd() * 6.28
    if (!rare) { plain[i] = plain[plain.length - 1]; plain.pop() }
    for (const [how, long, often, keys] of STYLES) for (let w = 0; w < ways; w++) {
      if (!rare && w >= often) continue
      put(p); const yaw = turn + (w / Math.min(ways, rare ? 99 : often)) * 6.2832; let still = 0, flew = false, down = 0
      for (let t = 0; t < long; t++) {
        const x = f[P.x], z = f[P.z]; body.step(keys(t), yaw, 1)
        if (!u[P.ground]) flew = true; else { if (t % 3 === 0) add(k, how); if (flew && ++down > 14) break }
        if (f[P.y] < -12 || f[P.wet] > 3) break
        if (Math.hypot(f[P.x] - x, f[P.z] - z) < 0.004) { if (++still > 40) break } else still = 0
      }
      if (u[P.ground]) add(k, how)
    }
  }
  return { seen, left: plain.length + odd.length }
}

/** Which of these places nobody should get to, and why. */
export function wrong(map: GameMap, nav: Nav, seen: Map<string, Perch>) {
  const s = nav.spots, floor: number[] = [], [x0, z0, x1, z1] = map.bounds; for (let n = 0; n < s.length / 3; n++) if (nav.reached(n)) floor.push(n)
  const some = floor.filter((_, i) => i % 6 === 0), sees = (x: number, y: number, z: number) => some.filter(n => nav.see([x, y + 1.62, z], [s[n * 3], s[n * 3 + 1] + 1.4, s[n * 3 + 2]])).length / some.length
  const usual = floor.filter((_, i) => i % 23 === 0).map(n => sees(s[n * 3], s[n * 3 + 1], s[n * 3 + 2])).sort((a, b) => a - b), best = usual[Math.floor(usual.length * 0.99)], bad: (Perch & { why: string; sees: number })[] = [], views = new Map<string, number>()
  // Whoever is in deep water drowns there.
  for (const p of seen.values()) if (!p.known && p.y > (map.water ?? -99) - 1) {
    // The highest floor of the map within two and a half metres that does not lie above.
    let under = -99; for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) for (const n of nav.column(p.x + i * 0.5, p.z + j * 0.5)) if (nav.reached(n) && s[n * 3 + 1] < p.y + 0.3) under = Math.max(under, s[n * 3 + 1])
    const k = `${Math.round(p.x)},${Math.round(p.y)},${Math.round(p.z)}`, look = views.get(k) ?? sees(p.x, p.y, p.z); views.set(k, look)
    // The gaps between a wall's teeth are made to look out of, and see a little more than the floor behind them.
    const why = p.x < x0 || p.x > x1 || p.z < z0 || p.z > z1 ? 'outside' : under > -99 && p.y - under > HIGH ? 'high' : look > best + 0.08 ? 'sees too much' : ''
    if (why) bad.push({ ...p, why, sees: look })
  }
  return { bad, best }
}

/** The same things on the other half of the map: its halves are mirrored, or turned about the middle, and chance does not lead to both. */
export function twins(map: GameMap, bad: readonly Perch[]): Perch[] {
  const tops = map.solids.filter(q => !(q.flags & (L.CLIP | L.SHOT | 256)) && (!q.kind || q.kind > 4)), more: Perch[] = []
  for (const p of bad) for (const [x, z] of [[-p.x, p.z], [-p.x, -p.z]]) { const q = tops.find(q => Math.abs(q.b[1] - p.y) < 0.12 && x > q.a[0] - 0.3 && x < q.b[0] + 0.3 && z > q.a[2] - 0.3 && z < q.b[2] + 0.3); if (q) more.push({ ...p, x, y: q.b[1], z }) }
  return more
}

/** A lid for each thing people stand on there: as wide as the thing, unless part of it belongs to the map. */
export function lids(map: GameMap, nav: Nav, bad: readonly Perch[]): Lid[] {
  const s = nav.spots, tops = map.solids.filter(q => !(q.flags & (L.CLIP | L.SHOT | 256))), rows = new Map<string, Lid>(), loose: Perch[] = [], r = (v: number) => Math.round(v * 100) / 100
  const over = (q: Solid, x: number, z: number, by: number) => { const mx = (q.a[0] + q.b[0]) / 2, mz = (q.a[2] + q.b[2]) / 2, c = Math.cos(q.yaw ?? 0), n = Math.sin(q.yaw ?? 0), dx = x - mx, dz = z - mz, [lx, lz] = q.kind === 5 ? [dx * c - dz * n, dx * n + dz * c] : [dx, dz]; return Math.abs(lx) < (q.b[0] - q.a[0]) / 2 + by && Math.abs(lz) < (q.b[2] - q.a[2]) / 2 + by }
  const floorOver = (q: Solid, y: number) => { let low = 99, on = false; for (let n = 0; n < s.length / 3; n++) if (nav.reached(n) && s[n * 3 + 1] > y - 0.5 && over(q, s[n * 3], s[n * 3 + 2], W)) { if (s[n * 3 + 1] < y + 1.2) on = true; else low = Math.min(low, s[n * 3 + 1]) } return { on, low } }
  for (const p of bad) {
    const q = tops.filter(q => over(q, p.x, p.z, W + 0.02) && (q.kind >= 1 && q.kind <= 4 ? p.y > q.a[1] - 0.05 && p.y < q.b[1] + 0.05 : Math.abs(q.b[1] - p.y) < 0.07)).sort((a, b) => (b.b[0] - b.a[0]) * (b.b[2] - b.a[2]) - (a.b[0] - a.a[0]) * (a.b[2] - a.a[2]))[0]
    if (!q) { loose.push(p); continue }
    const y = q.kind >= 1 && q.kind <= 4 ? q.a[1] : q.b[1], k = [q.a[0], y, q.a[2], q.b[0], q.b[2]].map(r).join()
    if (rows.has(k)) continue
    const { on, low } = floorOver(q, y)
    if (on) { loose.push(p); continue }
    rows.set(k, [r(q.a[0]), r(y), r(q.a[2]), r(q.b[0]), r(q.b[2]), ...(q.kind === 5 && q.yaw ? [r(q.yaw)] : low < 99 ? [0] : []), ...(low < 99 ? [r(low - 0.35)] : [])] as Lid)
  }
  // Rocks, and parts of something larger: a lid as wide as the places themselves.
  const rest = new Set(loose)
  for (const a of loose) if (rest.delete(a)) { const g = [a]; for (const b of g) for (const c of rest) if (Math.abs(b.x - c.x) < 0.95 && Math.abs(b.z - c.z) < 0.95 && Math.abs(a.y - c.y) < 0.8) { rest.delete(c); g.push(c) } const x = g.map(p => p.x), z = g.map(p => p.z), l: Lid = [r(Math.min(...x) - 0.1), r(Math.min(...g.map(p => p.y)) + 0.05), r(Math.min(...z) - 0.1), r(Math.max(...x) + 0.1), r(Math.max(...z) + 0.1)]; rows.set(`~${l.join()}`, l) }
  // What lies in a bigger lid needs none of its own.
  const all = [...rows].sort((a, b) => (b[1][3] - b[1][0]) * (b[1][4] - b[1][2]) - (a[1][3] - a[1][0]) * (a[1][4] - a[1][2])), kept: Lid[] = []
  for (const [, l] of all) if (!kept.some(m => !m[5] && !m[6] && m[0] <= l[0] + 0.02 && m[1] <= l[1] + 0.02 && m[2] <= l[2] + 0.02 && m[3] >= l[3] - 0.02 && m[4] >= l[4] - 0.02)) kept.push(l)
  return kept
}

/** Fewer and larger ones: what lies side by side shares a lid, as long as nobody who stands where the map wants them would touch it. */
export function merged(nav: Nav, all: readonly Lid[]): Lid[] {
  const s = nav.spots, open: number[] = [], area = (l: Lid) => (l[3] - l[0]) * (l[4] - l[2]), list = all.map(l => [...l] as Lid); for (let n = 0; n < s.length / 3; n++) if (nav.reached(n)) open.push(n * 3)
  const free = (l: Lid) => !open.some(o => s[o] > l[0] - W && s[o] < l[3] + W && s[o + 2] > l[2] - W && s[o + 2] < l[4] + W && s[o + 1] + 1.9 > l[1] && s[o + 1] < (l[6] ?? 24))
  for (let again = true; again;) {
    again = false
    for (let i = 0; i < list.length && !again; i++) for (let k = i + 1; k < list.length; k++) {
      const a = list[i], b = list[k]; if (a[5] || b[5] || a[6] || b[6]) continue
      const u: Lid = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2]), Math.max(a[3], b[3]), Math.max(a[4], b[4])]
      if (area(u) > Math.max(5, (area(a) + area(b)) * 1.25) || Math.abs(a[1] - b[1]) > 1.6 || !free(u)) continue
      list[i] = u; list.splice(k, 1); again = true; break
    }
  }
  return list
}

if (import.meta.main) {
  const id = process.argv[2] ?? 'foundry', secs = +(process.argv[3] ?? 60), rounds = +(process.argv[4] ?? 1), rules = await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer(), map = wholeMap(id), nav = new Nav(await Core.load(rules), map), more: Lid[] = []
  for (let n = 1; n <= rounds; n++) {
    const now = { ...map, solids: [...map.solids, ...more.map(lidOf)] }, { seen, left } = crawl(await Core.load(rules), now, nav, secs, n), { bad, best } = wrong(now, nav, seen), rows = lids(now, nav, [...bad, ...(bad.length ? twins(now, bad) : [])])
    console.log(`${id}, round ${n}: ${seen.size} places, ${left} of them not climbed from yet. ${bad.length} nobody should get to, a good place of the map sees ${(best * 100).toFixed(0)} %.`)
    const groups = new Map<string, typeof bad>(); for (const p of bad) { const k = `${p.why} ${Math.round(p.x / 4)} ${Math.round(p.y / 1.5)} ${Math.round(p.z / 4)}`; groups.set(k, [...(groups.get(k) ?? []), p]) }
    const say = (p: Perch) => `${p.x.toFixed(1)} ${p.y.toFixed(1)} ${p.z.toFixed(1)}`
    for (const g of [...groups.values()].sort((a, b) => +(b[0].why === 'outside') - +(a[0].why === 'outside') || b.length - a.length).slice(0, 12)) { let way = '', p: Perch | undefined = g[0]; for (let i = 0; p && i < 4; i++) { const q = seen.get(p.from); way += q ? `, ${p.how} from ${say(q)}` : ''; p = q; if (p?.known) break } console.log(`   ${say(g[0])}: ${g[0].why}, sees ${(Math.max(...g.map(p => p.sees)) * 100).toFixed(0)} %, ${g.length} places${way}`) }
    if (!rows.length) break
    more.push(...rows); more.splice(0, more.length, ...merged(nav, more))
  }
  if (more.length) console.log(`  ${id}: [\n    ${more.map(l => JSON.stringify(l)).join(', ')},\n  ],`)
}
