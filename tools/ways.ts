/** Looks for ways that are hard to walk: `bun tools/ways.ts <map> [rows]`. Three lists:
 *  `tight`: where the ways people take between their homes, the goals and the corners of the map narrow to less than a body and a half, and what stands on either side.
 *  `blocked`: where a prop fills a gap between walls that would be a way without it. `climb`: ledges one has to pull oneself up although there is no way around within a few steps. */
import { Core } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import type { GameMap, Solid, V3 } from '../shared/map.ts'
import { wholeMap } from '../shared/maps/index.ts'
import { flow, NEVER } from '../server/bots/flow.ts'
import { Nav } from '../server/bots/nav.ts'
import { Rules } from './solid.ts'

/** Narrower than this is hard to run through: a body is 0.68 wide. */
export const NARROW = 1.3
const WAYS = 8, FEET = [0.56, 1, 1.5]
class Walk extends Nav { get links() { return this.net } }
/** What somebody carried here rather than built: it can be moved. */
export const loose = (s: Solid) => !!s.made || (!!s.hidden && (s.mat === 'none' || s.b[1] - s.a[1] < 2.7) && Math.max(s.b[0] - s.a[0], s.b[2] - s.a[2]) < 3.6 && !(s.flags & L.CLIP))
export type Tight = { at: V3; wide: number; trips: number; spots: number; left: string; right: string }

export function ways(core: Core, map: GameMap) {
  const nav = new Walk(core, map), rules = new Rules(core, nav.w), s = nav.spots, many = s.length / 3, list = map.solids.filter(q => !(q.flags & 256)), net = nav.links
  const said = (i: number) => { const b = list[i]; return i >= 65534 ? 'ground' : b ? `${b.mat}${b.made ? ' fit' : b.hidden && loose(b) ? ' prop' : ''}${b.flags & L.CLIP ? ' clip' : ''} ${b.a.map(v => v.toFixed(1)).join(' ')}..${b.b.map(v => v.toFixed(1)).join(' ')}` : '-' }
  /** The narrowest line through a place: how wide, and what ends it on both sides. */
  const room = (n: number) => {
    let best = { wide: 9, a: -1, b: -1, w: 0 }
    for (let w = 0; w < WAYS; w++) {
      const t = (w / WAYS) * Math.PI, side = (k: number) => { let far = 3, who = -1; for (const y of FEET) { const r = rules.cast([s[n * 3], s[n * 3 + 1] + y, s[n * 3 + 2]], [Math.sin(t) * k, 0, Math.cos(t) * k], 3, L.SHOT); if (r < far) { far = r; who = rules.brush } } return [far, who] }
      const [p, a] = side(1), [q, b] = side(-1); if (a >= 0 && b >= 0 && p + q < best.wide) best = { wide: p + q, a, b, w }
    }
    return best
  }
  // Where people go: from every place to come in to every goal, and across to the far corners.
  const homes = map.spots.filter(p => p.kind === 1 || p.kind === 6 || p.kind === 8).map(p => nav.near(...p.at)), aims = [...map.spots.filter(p => [2, 3, 4, 5, 9].includes(p.kind)).map(p => nav.near(...p.at)), ...homes], trips = new Uint32Array(many)
  for (const goal of new Set(aims)) if (goal >= 0) { const { next } = flow(net, [goal]); for (const h of new Set(homes)) for (let n = h, k = 0; n >= 0 && n !== goal && k < 900; n = next[n], k++) trips[n]++ }
  const tight: Tight[] = []
  for (let n = 0; n < many; n++) if (nav.reached(n)) {
    const r = room(n); if (r.wide >= NARROW) continue
    const at: V3 = [s[n * 3], s[n * 3 + 1], s[n * 3 + 2]], near = tight.find(t => Math.hypot(t.at[0] - at[0], t.at[2] - at[2]) < 1.6 && Math.abs(t.at[1] - at[1]) < 1)
    if (near) { near.spots++; near.trips = Math.max(near.trips, trips[n]); if (r.wide < near.wide) Object.assign(near, { at, wide: r.wide, left: said(r.a), right: said(r.b) }) } else tight.push({ at, wide: r.wide, trips: trips[n], spots: 1, left: said(r.a), right: said(r.b) })
  }
  // The same place without what was carried into it: what one can walk there and not here.
  const bare: GameMap = { ...map, solids: map.solids.filter(q => !loose(q)) }, open = new Walk(core, bare), blocked: { at: V3; what: string; saves: number }[] = []
  const goods = list.filter(q => loose(q) && !q.made && q.b[1] - q.a[1] > 0.5)
  const legs = (w: Walk, a: V3, b: V3) => { const n = w.near(...a), m = w.near(...b); return n < 0 || m < 0 || Math.hypot(w.spots[n * 3] - a[0], w.spots[n * 3 + 2] - a[2]) > 0.8 || Math.hypot(w.spots[m * 3] - b[0], w.spots[m * 3 + 2] - b[2]) > 0.8 || Math.abs(w.spots[n * 3 + 1] - a[1]) > 0.6 || Math.abs(w.spots[m * 3 + 1] - b[1]) > 0.6 ? NEVER : flow(w.links, [m]).left[n] }
  for (const q of goods) {
    const x = (q.a[0] + q.b[0]) / 2, z = (q.a[2] + q.b[2]) / 2, y = q.a[1], r = Math.hypot(q.b[0] - q.a[0], q.b[2] - q.a[2]) / 2 + 0.7; let most = 0
    for (let w = 0; w < 4; w++) { const t = (w / 4) * Math.PI, a: V3 = [x + Math.sin(t) * r, y, z + Math.cos(t) * r], b: V3 = [x - Math.sin(t) * r, y, z - Math.cos(t) * r], now = legs(nav, a, b); if (now >= NEVER) continue; const then = legs(open, a, b); if (then < NEVER) most = Math.max(most, now - then) }
    if (most > 7) blocked.push({ at: [x, y, z], what: said(list.indexOf(q)), saves: most })
  }
  // Ledges: how far it is around for somebody who does not climb.
  const flat = { start: net.start, from: net.from, cost: net.cost.slice() }, up: [number, number, number][] = []
  for (let b = 0; b < many; b++) for (let o = net.start[b]; o < net.start[b + 1]; o++) { const a = net.from[o], h = s[b * 3 + 1] - s[a * 3 + 1]; if (h > 0.5 && h > Math.hypot(s[a * 3] - s[b * 3], s[a * 3 + 2] - s[b * 3 + 2]) * 1.12) { flat.cost[o] = NEVER; if (nav.reached(a) && nav.reached(b)) up.push([a, b, h]) } }
  const climbs: { at: V3; to: V3; high: number; around: number; many: number }[] = []
  for (const [a, b, high] of up) {
    const at: V3 = [s[a * 3], s[a * 3 + 1], s[a * 3 + 2]], known = climbs.find(c => Math.hypot(c.at[0] - at[0], c.at[2] - at[2]) < 3 && Math.abs(c.to[1] - s[b * 3 + 1]) < 0.6)
    if (known) { known.many++; continue }
    const around = flow(flat, [b]).left[a]; if (around > 12) climbs.push({ at, to: [s[b * 3], s[b * 3 + 1], s[b * 3 + 2]], high, around, many: 1 })
  }
  return { tight: tight.sort((a, b) => b.trips - a.trips || a.wide - b.wide), blocked: blocked.sort((a, b) => b.saves - a.saves), climbs: climbs.sort((a, b) => b.many - a.many) }
}

if (import.meta.main) {
  const id = process.argv[2] ?? 'drydock', rows = +(process.argv[3] ?? 30), r = ways(await Core.load(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer()), wholeMap(id)), say = (p: V3) => p.map(v => v.toFixed(1)).join(' ').padEnd(16)
  console.log(`${id}: ${r.tight.length} tight places, ${r.tight.filter(t => t.trips).length} of them on a way people take; ${r.blocked.length} props in the way; ${r.climbs.length} ledges without a way around`)
  for (const t of r.tight.slice(0, rows)) console.log(`  tight   ${say(t.at)} ${t.wide.toFixed(2)} m wide, ${String(t.trips).padStart(4)} trips  ${t.left}  |  ${t.right}`)
  for (const t of r.blocked.slice(0, rows)) console.log(`  blocked ${say(t.at)} ${t.saves >= 1e8 ? 'only way' : `${t.saves.toFixed(0)} m longer`}  ${t.what}`)
  for (const t of r.climbs.slice(0, rows)) console.log(`  climb   ${say(t.at)} up to ${say(t.to)} ${t.high.toFixed(1)} m, ${t.around >= 1e8 ? 'no other way' : `${t.around.toFixed(0)} m around`}, ${t.many} places`)
}
