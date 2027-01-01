/** Sends bodies about a map from everywhere one can stand, every way: running, sliding and jumping. Says where they lose speed at something nobody sees: `bun tools/snag.ts <map> [out.json]`.
 *  What stops a body has to be drawn, no more than a hand's breadth away. Also says how much sooner than what is drawn a body stops in general. */
import { Core } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import { groundAt, type GameMap, type Solid, type V3 } from '../shared/map.ts'
import { wholeMap } from '../shared/maps/index.ts'
import { Body } from './check.ts'
import { Nav } from '../server/bots/nav.ts'
import { drawn, Rules, type Soup } from './solid.ts'

const P = L.Player, W = L.WIDE, HAND = 0.15, BESIDE = 0.05, WAYS = 16
export type Snag = { n: number; at: V3; dir: [number, number]; lost: number; ways: Record<string, number>; brush: string; drawn: string }
/** How each run goes: the keys at a step. */
const STYLES: Record<string, (t: number) => number> = {
  run: () => L.SPRINT, slide: t => (t < 16 ? L.SPRINT : L.CROUCH), jump: t => L.SPRINT | (t >= 8 && t < 14 ? L.JUMP : 0),
}

/** Whether a body with its feet at (x, y, z) stands in a solid that is higher than `step` above them. */
export function touching(s: Solid, x: number, y: number, z: number, high: number, step: number) {
  if (y + high <= s.a[1] || y + step >= s.b[1]) return false
  const mx = (s.a[0] + s.b[0]) / 2, mz = (s.a[2] + s.b[2]) / 2, hx = (s.b[0] - s.a[0]) / 2, hz = (s.b[2] - s.a[2]) / 2, c = s.kind === 5 ? Math.cos(s.yaw ?? 0) : 1, n = s.kind === 5 ? Math.sin(s.yaw ?? 0) : 0, dx = x - mx, dz = z - mz, lx = dx * c - dz * n, lz = dx * n + dz * c
  if (s.kind === 6) return Math.hypot(lx, lz) < hx + W
  if (Math.abs(lx) >= hx + W || Math.abs(lz) >= hz + W) return false
  const k = [1, (lx + hx) / 2 / hx, (hx - lx) / 2 / hx, (lz + hz) / 2 / hz, (hz - lz) / 2 / hz][s.kind] ?? 1
  return y + step < s.a[1] + (s.b[1] - s.a[1]) * Math.max(0, Math.min(1, k))
}

export async function snags(core: Core, map: GameMap, every = 2) {
  const nav = new Nav(core, map), soup = await drawn(map, 6, true), rules = new Rules(core, nav.w), body = new Body(core, map), list = map.solids.filter(s => !(s.flags & 256)), { f, u } = body, [x0, z0, x1, z1] = map.bounds
  let low = 1e9; for (let n = 0; n < nav.spots.length / 3; n++) if (nav.reached(n)) low = Math.min(low, nav.spots[n * 3 + 1])
  const found = new Map<string, Snag>(), counts: Record<string, { runs: number; stops: number; blind: number; air: number }> = {}
  /** Whether something drawn is right there, beside a body at p that was stopped on its way toward d. */
  const shown = (s: Soup, p: V3, high: number, from: number, d: [number, number], hand = HAND) => {
    const side = [-d[1], d[0]], w = W + BESIDE
    if (s.within([p[0] - w + Math.min(0, d[0] * hand), p[1] + from, p[2] - w + Math.min(0, d[1] * hand)], [p[0] + w + Math.max(0, d[0] * hand), p[1] + high + 0.06, p[2] + w + Math.max(0, d[1] * hand)])) return true
    // Ground too steep to walk up.
    const rise = map.ground && groundAt(map.ground, p[0] + d[0] * 0.45, p[2] + d[1] * 0.45); if (rise && rise.y > p[1] + 0.3) return true
    // Something flat lies right below the head or above the step.
    for (const a of [0, 0.3]) if (s.cast([p[0] + d[0] * (W + 0.06) + side[0] * a, p[1] + high + 0.1, p[2] + d[1] * (W + 0.06) + side[1] * a], [0, -1, 0], high + 0.1 - from) < high + 0.1 - from) return true
    return false
  }
  /** A solid in words. */
  const said = (brush: number) => { const b = list[brush]; return brush >= 65534 ? 'ground' : b ? `${b.mat}${b.made ? ' fit' : ''}${b.flags & L.CLIP ? ' clip' : ''}${b.flags & L.THIN ? ' thin' : ''} k${b.kind} ${b.a.map(v => v.toFixed(1)).join(' ')} .. ${b.b.map(v => v.toFixed(1)).join(' ')}` : 'overhead?' }
  for (const [style, keys] of Object.entries(STYLES)) {
    const c = (counts[style] = { runs: 0, stops: 0, blind: 0, air: 0 })
    for (let n = 0; n < nav.spots.length / 3; n += every) {
      if (!nav.reached(n)) continue
      for (let w = 0; w < WAYS; w++) {
        const yaw = ((w + (n % 7) / 7) / WAYS) * 6.2832, dx = -Math.sin(yaw), dz = -Math.cos(yaw)
        body.put(nav.spots[n * 3], nav.spots[n * 3 + 1] + 0.002, nav.spots[n * 3 + 2]); f[P.vx] = dx * 7; f[P.vz] = dz * 7; f[P.sprint] = 1; u[P.ground] = 1; c.runs++
        for (let t = 0; t < 46; t++) {
          const vx = f[P.vx], vz = f[P.vz], was = Math.hypot(vx, vz), g = u[P.ground], from: V3 = [f[P.x], f[P.y], f[P.z]]
          body.step(keys(t), yaw, 1)
          const lx = vx - f[P.vx], lz = vz - f[P.vz], lost = Math.hypot(lx, lz)
          if (was < 3 || lost < 2.2 || lx * vx + lz * vz < 0) continue
          c.stops++
          const d: [number, number] = [lx / lost, lz / lost], p = body.at as V3
          if (shown(soup, p, f[P.height], g ? 0.42 : 0.12, d)) break
          // Whoever fell into the sea is lost anyway.
          if (p[1] < low - 0.4) break
          if (p[0] < x0 - 0.5 || p[0] > x1 + 0.5 || p[2] < z0 - 0.5 || p[2] > z1 + 0.5) break
          c.blind++; if (!shown(soup, p, f[P.height], g ? 0.42 : 0.12, d, 0.6)) c.air++
          // Rays would slip past a corner: whatever a body a little further on would stand in is what stopped it.
          const stop = list.findIndex(s => !(s.flags & L.SHOT) && touching(s, p[0] + d[0] * 0.05, p[1], p[2] + d[1] * 0.05, f[P.height], g ? 0.42 : 0.02) && !touching(s, p[0], p[1], p[2], f[P.height], 0.42)), brush = stop < 0 ? 65534 : stop
          const seen = soup.cast([p[0], p[1] + 1, p[2]], [d[0], 0, d[1]], 8), who = seen >= 8 ? 'nothing' : soup.owner === -3 ? 'ground' : soup.owner < 0 ? 'the map' : map.props[soup.owner].name
          const key = `${brush}|${Math.round(p[0] * (Math.abs(d[0]) > 0.5 ? 1 : 0.3))}|${Math.round(p[2] * (Math.abs(d[1]) > 0.5 ? 1 : 0.3))}|${Math.round(p[1] / 1.5)}|${Math.round(d[0])}${Math.round(d[1])}`, s = found.get(key) ?? { n: 0, at: from, dir: d, lost: 0, ways: {}, brush: '', drawn: '' }
          s.n++; s.lost += lost; s.ways[style] = (s.ways[style] ?? 0) + 1
          s.brush = said(brush); s.drawn = `${who} ${seen >= 8 ? '' : `${(seen - W).toFixed(1)} m on`}`
          found.set(key, s); break
        }
      }
    }
  }
  // Level looks at shin, hip and chest: how far a body gets, and how far what one sees is.
  let met = 0, early = 0, late = 0; const edges = new Map<string, number>(), count = (k: string) => edges.set(k, (edges.get(k) ?? 0) + 1)
  for (let n = 0; n < nav.spots.length / 3; n++) if (nav.reached(n)) for (const y of [0.55, 1, 1.45]) for (let w = 0; w < 8; w++) {
    const o = [nav.spots[n * 3], nav.spots[n * 3 + 1] + y, nav.spots[n * 3 + 2]], d = [Math.sin(w * 0.7854), 0, Math.cos(w * 0.7854)], b = rules.cast(o, d, 1.2, L.SHOT), who = rules.brush, a = soup.cast(o, d, 1.6)
    if (Math.min(a, b) >= 1.2) continue
    met++; if (b < 1.2 && a > b + 0.15) { early++; count(`early ${said(who)}`) } else if (a < b - 0.15) { late++; count(`late ${soup.owner === -3 ? 'ground' : soup.owner < 0 ? 'the map' : map.props[soup.owner].name}`) }
  }
  return { counts, list: [...found.values()].sort((a, b) => b.n - a.n), early: early / met, late: late / met, edges: [...edges].sort((a, b) => b[1] - a[1]).map(([k, n]) => [k, n / met] as const), spots: nav.spots.length / 3 }
}

if (import.meta.main) {
  const id = process.argv[2] ?? 'drydock', r = await snags(await Core.load(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer()), wholeMap(id), +(process.env.EVERY ?? 2))
  console.log(`${id}: ${Object.entries(r.counts).map(([k, c]) => `${k} ${c.runs} runs, ${((100 * c.blind) / c.runs).toFixed(2)} % stopped by nothing one sees, ${((100 * c.air) / c.runs).toFixed(2)} % with nothing within a step`).join('; ')}\n  level looks: stopped more than 15 cm early ${(100 * r.early).toFixed(1)} %, into something drawn ${(100 * r.late).toFixed(1)} %`)
  for (const s of r.list.slice(0, +(process.env.ROWS ?? 40))) console.log(`  ${String(s.n).padStart(5)}  ${s.at.map(v => v.toFixed(1)).join(' ').padEnd(18)} toward ${s.dir.map(v => v.toFixed(1)).join(' ').padEnd(9)} -${(s.lost / s.n).toFixed(1)} m/s  ${s.brush.padEnd(60)} sees ${s.drawn}  ${Object.entries(s.ways).map(([k, v]) => `${k} ${v}`).join(' ')}`)
  for (const [k, n] of r.edges.slice(0, +(process.env.EDGES ?? 0))) console.log(`  ${(100 * n).toFixed(2)} % ${k}`)
  if (process.argv[3]) await Bun.write(process.argv[3], JSON.stringify(r))
}
