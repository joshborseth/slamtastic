/** Looks for places from which one sees what nobody should: `bun tools/holes.ts <map> [looks] [rows]`.
 *  From everywhere one can stand, also crouched and pressed against a wall, it looks all around as the page paints it, where most faces have but one side, and tells four kinds of holes:
 *  `behind`: through the back of a wall, a prop or the ground, into what is hollow. `void`: down past the end of the world, where nothing is painted at all. `inside`: the eye itself gets through something drawn. `floor`: under one's feet nothing is painted. */
import { Core } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import type { GameMap, V3 } from '../shared/map.ts'
import { wholeMap } from '../shared/maps/index.ts'
import { Nav } from '../server/bots/nav.ts'
import { drawn, Rules } from './solid.ts'

const W = L.WIDE, EYES = [1.8 - L.EYE, 1.1 - L.EYE], GAP = 0.12, FAR = 600
export type Hole = { kind: 'behind' | 'void' | 'inside' | 'floor'; n: number; eye: V3; at: V3; gap: number; what: string }
export async function holes(core: Core, map: GameMap, looks: number) {
  const nav = new Nav(core, map), rules = new Rules(core, nav.w), soup = await drawn(map, 500), floor: number[] = [], found = new Map<string, Hole>(), sea = map.water ?? -1e9
  for (let n = 0; n < nav.spots.length / 3; n++) if (nav.reached(n)) floor.push(n * 3)
  let seed = 4711; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  const who = () => (soup.owner === -3 ? 'ground' : soup.owner === -1 ? `solid ${soup.mats[soup.mat]}` : soup.owner < 0 ? 'nothing' : `${map.props[soup.owner].name} ${soup.mats[soup.mat]}`)
  const note = (kind: Hole['kind'], eye: V3, d: V3, t: number, gap: number, what: string) => {
    const at = eye.map((v, i) => v + d[i] * Math.min(t, 120)) as V3, k = `${kind}|${what}|${at.map(v => Math.round(v / 2)).join()}`, h = found.get(k)
    if (h) { h.n++; if (gap > h.gap) Object.assign(h, { gap, eye, at }) } else found.set(k, { kind, n: 1, eye, at, gap, what })
  }
  const count = { looks: 0, behind: 0, void: 0, inside: 0, floor: 0 }
  // Under every place one can stand, over its whole width, there has to be a floor. The box of a crate or a rock may stand a little higher than what is painted, but then something lies below.
  for (const s of floor) for (let i = 0; i < 25; i++) {
    const o: V3 = [nav.spots[s] - 0.196 + (i % 5) * 0.1, nav.spots[s + 1] + 0.45, nav.spots[s + 2] - 0.198 + Math.floor(i / 5) * 0.1], stands = rules.cast(o, [0, -1, 0], 3, L.SHOT)
    if (stands < 0.02 || stands > 0.9) continue
    const gap = soup.cast(o, [0, -1, 0], 60, true) - stands
    if (gap > 5) { count.floor++; note('floor', o, [0, -1, 0], stands, gap, 'no floor') }
  }
  for (let n = 0; n < looks; n++) {
    const s = floor[Math.floor(rnd() * floor.length)], tall = EYES[rnd() < 0.8 ? 0 : 1], foot = nav.spots[s + 1], o: V3 = [nav.spots[s], nav.spots[s + 1] + tall, nav.spots[s + 2]]
    // Two of three go as far as a wall lets them, where one sees behind things most easily.
    if (n % 3) {
      const a = rnd() * 6.2832, d: V3 = [Math.sin(a), 0, Math.cos(a)]; let free = 0.9
      for (const y of [0.55, 1, tall]) for (const side of [-W, 0, W]) free = Math.min(free, rules.cast([o[0] + d[2] * side, o[1] - tall + y, o[2] - d[0] * side], d, 0.9 + W, L.SHOT) - W)
      if (free > 0.02) {
        const t = soup.cast(o, d, free + 0.07); if (t < free + 0.07) { count.inside++; note('inside', o, d, t, free + 0.07 - t, who()) } else { o[0] += d[0] * free; o[2] += d[2] * free }
      }
    }
    const yaw = rnd() * 6.2832, pitch = (rnd() + rnd() - 1.04) * 1.35, d: V3 = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)]
    count.looks++
    const any = soup.cast(o, d, FAR), what = who(), wet = d[1] < 0 ? (o[1] - sea) / -d[1] : 1e9
    if (wet < any) continue
    const seen = Math.min(soup.cast(o, d, FAR, true), wet)
    if (any < FAR && seen > any + GAP) { count.behind++; note('behind', o, d, any, Math.min(seen, FAR) - any, what) }
    // A little below the horizon the haze takes over. It is said where the look goes through the height of the floor.
    else if (seen >= FAR && d[1] < -0.05) { count.void++; note('void', o, d, (o[1] - foot) / -d[1], 0, 'nothing') }
  }
  return { count, list: [...found.values()].sort((a, b) => b.n - a.n) }
}

if (import.meta.main) {
  const id = process.argv[2] ?? 'drydock', { count, list } = await holes(await Core.load(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer()), wholeMap(id), +(process.argv[3] ?? 400000)), say = (p: V3) => p.map(v => v.toFixed(1)).join(' ')
  console.log(`${id}: of ${count.looks} looks ${count.behind} go behind something, ${count.void} into nothing; ${count.inside} times the eye is inside something, ${count.floor} times there is no floor`)
  for (const kind of ['floor', 'void', 'behind', 'inside'] as const) for (const h of list.filter(h => h.kind === kind).slice(0, +(process.argv[4] ?? 25))) console.log(`  ${kind.padEnd(6)} ${String(h.n).padStart(5)}  from ${say(h.eye).padEnd(17)} at ${say(h.at).padEnd(18)} ${h.gap.toFixed(2).padStart(6)} m deep  ${h.what}`)
}
