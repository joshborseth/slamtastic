/** Judges the places a map gives to its modes, without playing: `bun tools/places.ts <map>`.
 *  How long each side runs to every zone, site and ring, from how many sides one gets in, who can look in from afar, and how open the places are where people come in. */
import { Core } from '../shared/core.ts'
import { wholeMap } from '../shared/maps/index.ts'
import type { GameMap, V3 } from '../shared/map.ts'
import { Nav } from './nav.ts'

/** Metres a second at a sprint, and how high eyes are. */
const RUN = 7, EYE = 1.6, KIND = { spawn: 1, zone: 2, site: 3, ring: 4, core: 5, fuse: 6 }
const TEAM = ['Vanguard', 'Redline', 'anybody']

export function places(core: Core, map: GameMap) {
  const nav = new Nav(core, map), s = nav.spots, all: number[] = [], at = (n: number): V3 => [s[n * 3], s[n * 3 + 1], s[n * 3 + 2]], of = (kind: number) => map.spots.filter(x => x.kind === kind)
  for (let n = 0; n < s.length / 3; n++) if (nav.reached(n)) all.push(n)
  const eye = (p: V3): V3 => [p[0], p[1] + EYE, p[2]], flat = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[2] - b[2])
  /** Seconds from a side's places to a point: the nearest one, and the middle one. */
  const times = (to: V3, kind: number) => [0, 1].map(team => { const l = of(kind).filter(x => x.team === team).map(x => nav.far(x.at, to) / RUN).sort((a, b) => a - b); return { near: l[0], mid: l[l.length >> 1] } })
  const areas = [...of(KIND.zone).map((x, i) => ({ ...x, name: map.zones[i], from: KIND.spawn })), ...of(KIND.site).map((x, i) => ({ ...x, name: `${map.sites[i]} (bomb)`, from: KIND.fuse }))].map(({ at: c, size, name, from }) => {
    const within = (p: V3) => Math.abs(p[0] - c[0]) < size[0] && Math.abs(p[2] - c[2]) < size[2] && p[1] > c[1] - 0.6 && p[1] < c[1] + size[1], inside = all.filter(n => within(at(n)))
    // Steps over the border, gathered into ways in: what lies side by side is one way.
    const steps: { p: V3; up: number }[] = []
    for (const n of inside) for (const [m, cost] of nav.into(n)) if (nav.reached(m) && !within(at(m)) && cost < 3) { const a = at(m), b = at(n); steps.push({ p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], up: b[1] - a[1] }) }
    const left = new Set(steps.keys()), ways: { wide: number; at: V3; up: number }[] = []
    for (const first of steps.keys()) {
      if (!left.delete(first)) continue
      const group = [first]
      for (const i of group) for (const j of [...left]) if (Math.hypot(...steps[i].p.map((v, k) => v - steps[j].p[k])) < 0.95) { left.delete(j); group.push(j) }
      const l = group.map(i => steps[i]), box = [0, 1, 2].map(k => [Math.min(...l.map(x => x.p[k])), Math.max(...l.map(x => x.p[k]))]), wide = Math.hypot(box[0][1] - box[0][0], box[2][1] - box[2][0])
      if (wide > 0.4) ways.push({ wide, at: box.map(([a, b]) => (a + b) / 2) as V3, up: l.reduce((n, x) => n + x.up, 0) / l.length })
    }
    // Who can look in from more than twelve metres away, and how much of the place that one sees.
    const some = inside.filter((_, i) => i % Math.max(1, Math.floor(inside.length / 40)) === 0), away = all.filter((n, i) => i % 3 === 0 && flat(at(n), c) > 12)
    const views = away.map(n => ({ n, part: some.filter(m => nav.see(eye(at(n)), eye(at(m)))).length / some.length })).sort((a, b) => b.part - a.part)
    // How much of the place is out of everybody's sight from afar, taken by the best quarter of its corners.
    const safe = some.map(m => away.filter((_, i) => i % 8 === 0).filter(n => nav.see(eye(at(n)), eye(at(m)))).length / (away.length / 8)).sort((a, b) => a - b)
    return { name, at: c, floor: inside.length * 0.25, times: times(c, from), ways, over: views.filter(v => v.part > 0.5).length / views.length, best: views[0] && { at: at(views[0].n), part: views[0].part, far: flat(at(views[0].n), c) }, calm: safe[safe.length >> 2], open: safe[safe.length >> 1] }
  })
  const middle = times(of(KIND.core)[0]?.at ?? [0, 0, 0], KIND.spawn), rings = of(KIND.ring).map(r => ({ team: r.team, launch: nav.launch(r.at), run: 0, home: 0 }))
  for (const r of rings) if (r.launch && of(KIND.core)[0]) { r.run = nav.far(of(KIND.core)[0].at, r.launch.run) / RUN; const own = of(KIND.spawn).filter(x => x.team === r.team).map(x => nav.far(x.at, r.launch!.run) / RUN); r.home = own.reduce((a, b) => a + b, 0) / own.length }
  // How much of the map looks at each place where people come in, how much room there is around them, and how far they see ahead.
  const spawns = [...of(KIND.spawn), ...of(KIND.fuse)].map(x => {
    const round = (from: number, to: number, high: number) => { let d = 60; for (let a = from; a <= to; a += 0.15) d = Math.min(d, nav.cast(x.at[0], x.at[1] + high, x.at[2], -Math.sin((x.yaw ?? 0) + a), 0, -Math.cos((x.yaw ?? 0) + a), 60)); return d }
    return { ...x, seen: all.filter((_, i) => i % 5 === 0).filter(n => nav.see(eye(at(n)), eye(x.at))).length / (all.length / 5), room: round(-3.1, 3.1, 0.7), ahead: round(-0.3, 0.3, 1) }
  })
  // The long looks: how often one stands forty metres from somebody in plain sight, and along which lines.
  const few = all.filter((_, i) => i % 5 === 2), lines = new Map<string, { n: number; a: V3; b: V3 }>(); let pairs = 0, long = 0
  few.forEach((n, i) => { for (const m of few.slice(i + 1)) { pairs++; const a = at(n), b = at(m); if (flat(a, b) < 40 || !nav.see(eye(a), eye(b))) continue; long++; const [l, r] = a[0] < b[0] ? [a, b] : [b, a], key = [l[0], l[2], r[0], r[2]].map(v => Math.round(v / 7)).join(), x = lines.get(key) ?? { n: 0, a: l, b: r }; x.n++; lines.set(key, x) } })
  return { areas, middle, rings, spawns, long: long / pairs, lines: [...lines.values()].sort((a, b) => b.n - a.n).slice(0, 6) }
}

if (import.meta.main) {
  const map = wholeMap(process.argv[2] ?? 'drydock'), r = places(await Core.load(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer()), map), t = (v: number) => (v > 999 ? '?' : v.toFixed(1)), p = (v: readonly number[]) => v.map(x => x.toFixed(1)).join(' '), pc = (v: number) => `${(v * 100).toFixed(0)} %`
  for (const a of r.areas) {
    console.log(`${a.name.padEnd(22)} ${String(Math.round(a.floor)).padStart(3)} m2  Vanguard ${t(a.times[0].near)} s (middle ${t(a.times[0].mid)})  Redline ${t(a.times[1].near)} s (middle ${t(a.times[1].mid)})  ${a.ways.length} ways in: ${a.ways.map(w => `${w.wide.toFixed(1)} m wide at ${p(w.at)}${w.up > 0.4 ? ' up' : w.up < -0.4 ? ' down' : ''}`).join(', ')}`)
    console.log(`${''.padEnd(22)} seen half or more from ${pc(a.over)} of the map, most of it (${pc(a.best?.part ?? 0)}) from ${p(a.best?.at ?? [])}, ${a.best?.far.toFixed(0)} m off; its middle corner is in sight of ${pc(a.open)}, its calm ones of ${pc(a.calm)}`)
  }
  console.log(`core                   Vanguard ${t(r.middle[0].near)} s (middle ${t(r.middle[0].mid)})  Redline ${t(r.middle[1].near)} s (middle ${t(r.middle[1].mid)})`)
  for (const x of r.rings) console.log(`${TEAM[x.team]}'s ring: ${x.launch ? `${t(x.run)} s from the core to the run-up at ${p(x.launch.run)}, off at ${p(x.launch.off)}; its own side is there ${t(x.home)} s after coming in` : 'no way up'}`)
  console.log(`${(r.long * 100).toFixed(1)} % of all pairs of places see one another over more than forty metres, most of them between ${r.lines.map(l => `${p([l.a[0], l.a[2]])} and ${p([l.b[0], l.b[2]])}`).join(', ')}`)
  for (const x of r.spawns) console.log(`${x.kind === KIND.fuse ? 'Fuse ' : ''}in at ${p(x.at).padEnd(16)} ${TEAM[x.team].padEnd(8)} in sight of ${pc(x.seen).padStart(4)} of the map, ${x.room.toFixed(1)} m of room, ${x.ahead.toFixed(1)} m free ahead`)
}
