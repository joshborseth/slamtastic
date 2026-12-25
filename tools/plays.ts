/** Plays many matches without a picture and writes down where people were, fell and came in: `bun tools/plays.ts <map> <mode> [matches] [out.json] [first seed]`.
 *  Says how often each side won, who held which zone, what became of the bomb, and how long whoever came in lived. */
import { Core } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import { wholeMap } from '../shared/maps/index.ts'
import { MAINS, setupFor } from '../shared/modes.ts'
import { readSnapshot } from '../shared/net.ts'
import { Sim } from '../shared/sim.ts'
import { Brain, Ground } from './brain.ts'

const id = process.argv[2] ?? 'drydock', mode = +(process.argv[3] ?? 0), matches = +(process.argv[4] ?? 6), out = process.argv[5], first = +(process.argv[6] ?? 1)
const rules = await WebAssembly.compile(await Bun.file(process.env.WASM ?? new URL('../public/slam.wasm', import.meta.url)).arrayBuffer()), map = wholeMap(id), ground = new Ground(Core.now(rules), id), CELL = 0.5
const [x0, z0, x1, z1] = map.bounds, nx = Math.ceil((x1 - x0) / CELL), nz = Math.ceil((z1 - z0) / CELL), names = ['Marrow', 'Teller', 'Sable', 'Quill', 'Lind', 'Pike', 'Vasquez', 'Varga']
let dice = 1
Math.random = () => (dice = (dice * 48271) % 2147483647) / 2147483647
const grid = () => new Array<number>(nx * nz).fill(0), cell = (x: number, z: number) => Math.min(nz - 1, Math.max(0, Math.floor((z - z0) / CELL))) * nx + Math.min(nx - 1, Math.max(0, Math.floor((x - x0) / CELL)))
const walked = [grid(), grid()], zones = map.spots.filter(s => s.kind === 2), sites = map.spots.filter(s => s.kind === 3)
const kills: number[][] = [], spawns = new Map<number, { n: number; soon: number; life: number; lives: number; hit: number }>(), held = zones.map(() => [0, 0, 0, 0]), entries = zones.map(() => [[] as number[], [] as number[]]), rounds: { attack: number; site: number; won: number; why: number; planted: number }[] = [], scores: number[][] = []
const spots = map.spots.map((s, i) => ({ ...s, i })).filter(s => s.kind === (mode === L.M_FUSE ? 6 : 1))
let ticks = 0, idle = 0
for (let k = 0; k < matches; k++) {
  const seed = first + k; dice = seed * 7919
  const sim = new Sim(Core.now(rules), map), brains = names.map(n => new Brain(n, ground)), s = setupFor(mode, id), born = names.map(() => ({ at: -1, spot: -1, hit: false }))
  // Everybody plays for both sides, so what is left is the map.
  names.forEach((_, i) => sim.sit(i, (i + (seed >> 1)) & 1, MAINS[(i + seed) % 6], false)); sim.start(mode, s.limit, s.minutes * 60, 12345 + seed * 977)
  let over = false, planted = 9, zone = -1, since = 0, got = [false, false]
  for (let n = 0; n < 3600 * 25 && !over; n++) {
    sim.tick(); ticks++
    const phase = sim.get('phase'), live = phase === 1
    for (const e of sim.events) {
      if (e.kind === L.E_OVER) over = true
      if (e.kind === L.E_KILL) {
        const a = e.a, b = e.b; if (b < 8 && a < 8) kills.push([sim.player(a, 'x'), sim.player(a, 'y'), sim.player(a, 'z'), sim.player(b, 'x'), sim.player(b, 'y'), sim.player(b, 'z'), sim.player(a, 'team'), a === b ? 1 : 0, e.v].map(v => Math.round(v * 100) / 100))
        const w = born[b]; if (w && w.at >= 0) { const r = spawns.get(w.spot)!; r.lives++; r.life += n - w.at; if (n - w.at < 180) r.soon++; w.at = -1 }
      }
      if (e.kind === L.E_HIT && e.b < 8) { const w = born[e.b]; if (w.at >= 0 && !w.hit && n - w.at < 150) { w.hit = true; spawns.get(w.spot)!.hit++ } }
      if (e.kind === L.E_SPAWN) { const spot = spots.reduce((p, q) => (Math.hypot(q.at[0] - e.x, q.at[2] - e.z) < Math.hypot(p.at[0] - e.x, p.at[2] - e.z) ? q : p)).i; if (live || mode === L.M_FUSE) { const r = spawns.get(spot) ?? { n: 0, soon: 0, life: 0, lives: 0, hit: 0 }; r.n++; spawns.set(spot, r); born[e.a] = { at: n, spot, hit: false } } }
      if (e.kind === L.E_PLANT) planted = e.b
      if (e.kind === L.E_SCORE && mode === L.M_FUSE) { rounds.push({ attack: sim.get('attack'), site: Math.floor(sim.get('round') * 1.7) % 2, won: e.a, why: e.v, planted }); planted = 9 }
    }
    if (mode === L.M_ZONE && live) {
      const z = sim.get('zone'); if (z !== zone) { zone = z; since = n; got = [false, false] }
      const t = sim.get('zone_team'); held[z][t]++
      const q = zones[z]; for (let i = 0; i < 8; i++) if (sim.player(i, 'alive')) { const team = sim.player(i, 'team'); if (!got[team] && Math.abs(sim.player(i, 'x') - q.at[0]) < q.size[0] && Math.abs(sim.player(i, 'z') - q.at[2]) < q.size[2] && sim.player(i, 'y') > q.at[1] - 0.6 && sim.player(i, 'y') < q.at[1] + q.size[1]) { got[team] = true; entries[z][team].push((n - since) / 60) } }
    }
    if (n % 6 === 0 && live) for (let i = 0; i < 8; i++) if (sim.player(i, 'alive')) { walked[sim.player(i, 'team')][cell(sim.player(i, 'x'), sim.player(i, 'z'))]++; if (Math.hypot(sim.player(i, 'vx'), sim.player(i, 'vz')) < 0.5) idle++ }
    for (const [i, d] of sim.news()) sim.input(i, [brains[i].think(readSnapshot(d.buffer as ArrayBuffer), { mode, map: id, seat: i, warm: false })])
  }
  scores.push([sim.get('score_a'), sim.get('score_b')])
}
const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / (l.length || 1), pct = (v: number) => `${Math.round(100 * v)} %`
console.log(`${id} mode ${mode}: ${matches} matches, ${(ticks / 3600).toFixed(0)} minutes, ${kills.length} kills. Scores ${scores.map(s => s.join(':')).join(' ')}; Vanguard's share ${pct(mean(scores.map(s => s[0] / Math.max(1, s[0] + s[1]))))}`)
const far = kills.filter(k => !k[7]).map(k => Math.hypot(k[0] - k[3], k[2] - k[5])).sort((a, b) => a - b); console.log(`  distance of kills: median ${far[far.length >> 1]?.toFixed(1)} m, a tenth over ${far[Math.floor(far.length * 0.9)]?.toFixed(1)} m; Vanguard ${pct(kills.filter(k => !k[6] && !k[7]).length / kills.length)}`)
if (mode === L.M_ZONE) zones.forEach((_, i) => { const h = held[i], all = h.reduce((a, b) => a + b, 0) || 1; console.log(`  zone ${map.zones[i].padEnd(14)} Vanguard ${pct(h[0] / all)}, Redline ${pct(h[1] / all)}, fought over ${pct(h[2] / all)}, empty ${pct(h[3] / all)}; first there after ${mean(entries[i][0]).toFixed(1)} and ${mean(entries[i][1]).toFixed(1)} s`) })
if (mode === L.M_FUSE) for (const at of [0, 1]) for (const side of [0, 1]) { const r = rounds.filter(r => r.site === at && r.attack === side); console.log(`  ${map.sites[at].padEnd(14)} ${side ? 'Redline ' : 'Vanguard'} attacks: ${r.length} rounds, won ${pct(r.filter(x => x.won === side).length / (r.length || 1))}, planted ${pct(r.filter(x => x.planted < 9).length / (r.length || 1))}; ends ${['', 'all down', 'defused', 'blown up', 'out of time'].map((n, w) => (w ? `${n} ${r.filter(x => x.why === w).length}` : '')).join(' ')}`) }
const list = [...spawns].map(([i, r]) => ({ i, ...r, at: map.spots[i].at, team: map.spots[i].team }))
for (const r of list.sort((a, b) => b.n - a.n)) console.log(`  in at ${r.at.map(v => v.toFixed(1)).join(' ').padEnd(18)} ${['Vanguard', 'Redline', 'anybody'][r.team].padEnd(8)} ${String(r.n).padStart(4)} times, hit within 2.5 s ${pct(r.hit / r.n).padStart(5)}, down within 3 s ${pct(r.soon / r.n).padStart(5)}, lives ${(r.life / 60 / (r.lives || 1)).toFixed(1)} s`)
if (out) await Bun.write(out, JSON.stringify({ id, mode, matches, bounds: map.bounds, cell: CELL, nx, nz, walked, kills, held, entries, rounds, scores, spawns: list, minutes: ticks / 3600 }))
