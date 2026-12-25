/** What happens in whole matches of test players: how safe one comes back, and what each gun does in them. Runs the real rules without a picture.
 *  bun tools/fights.ts [matches of each kind] [map or all] [mode or all]   (WASM=file for other rules, SEED=n for other dice) */
import { Core } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import { wholeMap } from '../shared/maps/index.ts'
import { MAINS, PLAY_MAPS, setupFor } from '../shared/modes.ts'
import { readSnapshot } from '../shared/net.ts'
import { Sim } from '../shared/sim.ts'
import { Brain, Ground } from './brain.ts'

const NAMES = ['Marrow', 'Teller', 'Bishop', 'Okafor', 'Lind', 'Vasquez', 'Pike', 'Sable'], GUNS = ['Ripsaw', 'Hornet', 'Verdict', 'Anvil', 'Sidekick', 'Breaker', 'Mauler'], SHORT = ['LOCK', 'FUSE', 'DUNK']
type Kill = { gun: number; main: number; far: number; by: number; victim: number; life: number; owner: number; duel: number }
type Told = { map: string; mode: number; secs: number; backs: number; seen: number; watched: number; near: number[]; flips: number; turns: number; kills: Kill[]; seats: number[]; spots: Record<string, number> }

/** One match, and what came of it. */
async function match(rules: WebAssembly.Module, ground: Ground, id: string, mode: number, seed: number): Promise<Told> {
  let dice = seed * 7919 + 1; Math.random = () => (dice = (dice * 48271) % 2147483647) / 2147483647
  const map = wholeMap(id), sim = new Sim(Core.now(rules), map), brains = NAMES.map(n => new Brain(n, ground)), s = setupFor(mode, id), guns = NAMES.map((_, i) => MAINS[(i * 5 + seed + (i >> 1)) % 6])
  const told: Told = { map: id, mode, secs: 0, backs: 0, seen: 0, watched: 0, near: [], flips: 0, turns: 0, kills: [], seats: Array(7).fill(0), spots: {} }
  guns.forEach(g => told.seats[g]++); NAMES.forEach((_, i) => sim.sit(i, i & 1, guns[i], false)); sim.start(mode, s.limit, s.minutes * 60, 999 + seed)
  const at = (i: number) => [sim.player(i, 'x'), sim.player(i, 'y'), sim.player(i, 'z')] as const, born = NAMES.map(() => -1), where = NAMES.map(() => ''), side: ({ x: number; z: number; k: number } | null)[] = [null, null], fresh = new Set<number>(), looked = NAMES.map(() => false), hurt = NAMES.map(() => -1)
  /** Whether an enemy could shoot at them, and with `eyes` whether it is on his screen too. */
  const spotted = (i: number, eyes: boolean) => { const [x, y, z] = at(i); return NAMES.some((_, j) => { if ((j & 1) === (i & 1) || !sim.player(j, 'alive')) return false; const [ex, ey, ez] = at(j), yaw = sim.player(j, 'yaw'); if (eyes && (-Math.sin(yaw) * (x - ex) - Math.cos(yaw) * (z - ez)) / Math.hypot(x - ex, z - ez, 0.01) < 0.6) return false; return ground.see([ex, ey + 1.62, ez], [x, y + 1.2, z]) || ground.see([ex, ey + 1.62, ez], [x, y + 1.7, z]) }) }
  for (let k = 0, over = false; k < 60 * 60 * 14 && !over; k++) {
    sim.tick(); told.secs = k / 60
    for (const e of sim.events) {
      if (e.kind === L.E_OVER) over = true
      if (e.kind === L.E_SPAWN && k > 480 && mode !== L.M_FUSE) {
        const [x, , z] = at(e.a), team = e.a & 1, old = side[team]
        told.backs++; born[e.a] = k; where[e.a] = `${x.toFixed(0)},${z.toFixed(0)}`; looked[e.a] = false; fresh.add(e.a); if (spotted(e.a, false)) told.seen++
        told.near.push(Math.min(...NAMES.flatMap((_, j) => ((j & 1) !== team && sim.player(j, 'alive') ? [Math.hypot(at(j)[0] - x, at(j)[2] - z)] : [99]))))
        // A flip: the team now comes in on the other half of the map.
        if (old && k - old.k < 900) { told.turns++; if (old.x * x < 0 && Math.abs(old.x - x) > 20) told.flips++ }
        side[team] = { x, z, k }
      }
      if (e.kind === L.E_HIT && e.a !== e.b) hurt[e.b] = hurt[e.b] < 0 ? k : hurt[e.b]
      if (e.kind === L.E_KILL && e.b < 8) {
        const life = born[e.b] < 0 ? 99 : (k - born[e.b]) / 60
        told.kills.push({ gun: e.v, main: guns[e.a], far: e.nz, by: e.a, victim: guns[e.b], life, owner: e.b, duel: (k - hurt[e.b]) / 60 }); fresh.delete(e.b); hurt[e.b] = -1
        if (life < 3) told.spots[where[e.b]] = (told.spots[where[e.b]] ?? 0) + 1
      }
    }
    if (k % 10 === 0) for (const i of fresh) { if (k - born[i] > 120) fresh.delete(i); else if (!looked[i] && spotted(i, true)) { looked[i] = true; told.watched++ } }
    for (let i = 0; i < 8; i++) if (sim.player(i, 'hp') >= 100) hurt[i] = -1
    for (const [i, d] of sim.news()) sim.input(i, [brains[i].think(readSnapshot(d.buffer as ArrayBuffer), { mode, map: id, seat: i, warm: false })])
  }
  return told
}

if (process.argv[2] === 'one') {
  const [id, mode, from, many] = process.argv.slice(3), rules = await WebAssembly.compile(await Bun.file(process.env.WASM ?? new URL('../public/slam.wasm', import.meta.url)).arrayBuffer()), ground = new Ground(Core.now(rules), id), out: Told[] = []
  for (let n = 0; n < +many; n++) out.push(await match(rules, ground, id, +mode, +from + n))
  console.log(JSON.stringify(out))
} else {
  const many = +(process.argv[2] ?? 4), maps = !process.argv[3] || process.argv[3] === 'all' ? PLAY_MAPS : [process.argv[3]], modes = !process.argv[4] || process.argv[4] === 'all' ? [0, 2] : [+process.argv[4]], seed = +(process.env.SEED ?? 1)
  const jobs = maps.flatMap(id => modes.flatMap(mode => Array.from({ length: Math.ceil(many / 2) }, (_, k) => [id, mode, seed + k * 2, Math.min(2, many - k * 2)]))), told: Told[] = []
  await Promise.all(Array.from({ length: 6 }, async () => { for (let j; (j = jobs.shift());) told.push(...JSON.parse(await new Response(Bun.spawn(['bun', import.meta.path, 'one', ...j.map(String)], { stdout: 'pipe' }).stdout).text()) as Told[]) }))
  const pc = (a: number, b: number) => `${((100 * a) / Math.max(1, b)).toFixed(1)}%`, q = (a: number[], p: number) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length * p)].toFixed(1) : '-'), sum = (l: Told[], f: (t: Told) => number) => l.reduce((n, t) => n + f(t), 0)
  console.log('| place | back | an enemy could shoot | on an enemy\'s screen within 2 s | dead in 3 s | side flips | nearest enemy, closest 5 % / middle | life, middle |\n|---|---|---|---|---|---|---|---|')
  const line = (name: string, l: Told[]) => { const b = sum(l, t => t.backs), kills = l.flatMap(t => t.kills); console.log(`| ${name} | ${b} | ${pc(sum(l, t => t.seen), b)} | ${pc(sum(l, t => t.watched), b)} | ${pc(kills.filter(k => k.life < 3).length, b)} | ${pc(sum(l, t => t.flips), sum(l, t => t.turns))} | ${q(l.flatMap(t => t.near), 0.05)} / ${q(l.flatMap(t => t.near), 0.5)} | ${q(kills.map(k => k.life).filter(x => x < 99), 0.5)} |`) }
  for (const id of maps) for (const mode of modes) if (mode !== L.M_FUSE) line(`${id} ${SHORT[mode]}`, told.filter(t => t.map === id && t.mode === mode))
  if (told.length > 1) line('all', told)
  const spots: Record<string, number> = {}; for (const t of told) for (const [k, n] of Object.entries(t.spots)) spots[`${t.map} ${k}`] = (spots[`${t.map} ${k}`] ?? 0) + n
  console.log('worst places:', Object.entries(spots).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, n]) => `${k} x${n}`).join(', '))
  const kills = told.flatMap(t => t.kills), foes = kills.filter(k => k.gun < 7)
  console.log('\n| brought | kills / deaths a match | with it, with the pistol, other | its kills at, 25 / 50 / 75 % | killed from, 50 % | first hit to kill |\n|---|---|---|---|---|---|')
  for (const g of MAINS) { const n = sum(told, t => t.seats[g]), mine = kills.filter(k => k.main === g && k.by !== k.owner), own = mine.filter(k => k.gun === g), dead = kills.filter(k => k.victim === g); console.log(`| ${GUNS[g]} | ${(mine.length / n).toFixed(1)} / ${(dead.length / n).toFixed(1)} | ${[own.length, mine.filter(k => k.gun === 4).length, mine.filter(k => k.gun > 6).length].map(x => (x / n).toFixed(1)).join(', ')} | ${[0.25, 0.5, 0.75].map(p => q(own.map(k => k.far), p)).join(' / ')} | ${q(dead.map(k => k.far), 0.5)} | ${q(own.map(k => k.duel), 0.5)} |`) }
  const bands = [6, 12, 20, 30, 99]; console.log('kills by distance: ' + bands.map((b, i) => `${i ? bands[i - 1] : 0}-${b} m ${pc(foes.filter(k => k.far < b && k.far >= (bands[i - 1] ?? 0)).length, foes.length)}`).join(', ') + `; ${told.length} matches, ${(sum(told, t => t.secs) / 60 / told.length).toFixed(1)} minutes each`)
}
