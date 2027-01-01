/** Says what of a map can be reached on foot, and how far it is from each side's spawns to every hill, site, goal and Control zone. `bun tools/foot.ts [map]` */
import { Core } from '../shared/core.ts'
import { MAPS, wholeMap } from '../shared/maps/index.ts'
import { Nav } from '../server/bots/nav.ts'
const NAME: Record<number, string> = { 2: 'hill', 3: 'site', 4: 'goal', 5: 'core', 9: 'zone' }
const core = Core.now(new WebAssembly.Module(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer()))
for (const id of process.argv[2] ? [process.argv[2]] : Object.keys(MAPS).filter(id => !id.includes('_'))) { // A map at another hour has the same ground.
  const map = { ...wholeMap(id) }
  const g = new Nav(core, map); let on = 0, all = g.spots.length / 3; const high: number[] = Array(12).fill(0), open: number[] = Array(12).fill(0)
  for (let n = 0; n < all; n++) { const y = Math.max(0, Math.min(11, Math.floor(g.spots[n * 3 + 1]))); high[y]++; if (g.reached(n)) { on++; open[y]++ } }
  console.log(`${id}: ${(on * 0.25).toFixed(0)} m2 open of ${(all * 0.25).toFixed(0)}; by height ${open.map((v, y) => `${y}:${Math.round(v / 4)}/${Math.round(high[y] / 4)}`).join(' ')}`)
  const s = map.spots, mean = (kind: number, team: number, to: readonly number[]) => { const l = s.filter(x => x.kind === kind && x.team === team).map(x => g.far(x.at, to as never)); return l.length ? `${Math.min(...l).toFixed(0)}..${Math.max(...l).toFixed(0)}` : '-' }
  s.filter(x => x.kind in NAME).forEach((x, i) => console.log(`  ${NAME[x.kind]} ${i} [${x.at.map(v => v.toFixed(1))}] size [${x.size.map(v => v.toFixed(1))}]: spawns 0 ${mean(1, 0, x.at)}  1 ${mean(1, 1, x.at)} | rounds 0 ${mean(6, 0, x.at)} 1 ${mean(6, 1, x.at)}`))
  const bad = s.filter(x => [1, 6, 8].includes(x.kind) && g.far(x.at, s.find(q => q.kind === 2 || q.kind === 7)!.at as never) > 1e6)
  console.log(`  spots with no way out: ${bad.length}`, bad.map(b => `${b.kind}[${b.at.map(v => v.toFixed(1))}]`).join(' '))
}
