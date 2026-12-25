/** How good the places are where people come back: `bun tools/spawns.ts [mode] [matches] [map,map]` lets test players play whole matches on every map, side by side, and says
 *  how often somebody was down again within three seconds, came in before an enemy's eyes, or came in behind one, and how long both sides kept their ends. */
import { Core } from '../shared/core.ts'
import { anyKit } from '../shared/kits.ts'
import * as L from '../shared/layout.ts'
import { MAINS, mapOf, PLAY_MAPS, setupFor } from '../shared/modes.ts'
import { packCommands, readCommands, readSnapshot } from '../shared/net.ts'
import { Sim } from '../shared/sim.ts'
import { Brain, Ground } from './brain.ts'

const NAMES = ['Marrow', 'Teller', 'Bishop', 'Okafor', 'Lind', 'Vasquez', 'Pike', 'Sable']
export type Life = { seat: number; tick: number; at: [number, number, number]; foe: number; friend: number; seen: boolean; first: number; met: number; end: number; back: boolean }
export type Played = { lives: Life[]; seconds: number; score: [number, number]; turns: number; stabs: number; pinned: number; overtime: boolean }

/** One match from beginning to end. */
export function play(rules: WebAssembly.Module, ground: Ground, mode: number, seed: number, x: { limit?: number; minutes?: number } = {}): Played {
  const map = ground.map, sim = new Sim(Core.now(rules), map), brains = NAMES.map(n => new Brain(n, ground)), s = { ...setupFor(mode, map.id), ...x }, P = (j: number, f: keyof typeof L.Player) => sim.player(j, f)
  let r = seed + 1; const rnd = () => (r = (r * 48271) % 2147483647) / 2147483647
  NAMES.forEach((_, i) => { const gun = MAINS[(i * 5 + seed) % 6]; sim.sit(i, i & 1, gun, false, anyKit(gun, rnd)) }); sim.start(mode, s.limit, s.minutes * 60, 999 + seed * 77)
  const now: (Life | null)[] = NAMES.map(() => null), out: Played = { lives: [], seconds: 0, score: [0, 0], turns: 0, stabs: 0, pinned: 0, overtime: false }, last: number[][] = [[], []], quick = [0, 0]; let side = 0
  for (let k = 0; k < 60 * 60 * 20; k++) {
    sim.tick(); let over = false
    for (const e of sim.events) {
      if (e.kind === L.E_OVER) over = true
      if (e.kind === L.E_SPAWN && sim.get('phase') === 1) {
        const at: Life['at'] = [P(e.a, 'x'), P(e.a, 'y'), P(e.a, 'z')], life: Life = { seat: e.a, tick: k, at, foe: 99, friend: 99, seen: false, first: -1, met: -1, end: -1, back: false }
        for (let j = 0; j < 8; j++) if (j !== e.a && P(j, 'alive')) {
          const d = Math.hypot(P(j, 'x') - at[0], P(j, 'z') - at[2]), foe = (j & 1) !== (e.a & 1), eye = [P(j, 'x'), P(j, 'y') + 1.62, P(j, 'z')] as const
          if (!foe) { life.friend = Math.min(life.friend, d); continue }
          if (ground.see(eye, [at[0], at[1] + 1.6, at[2]]) || ground.see(eye, [at[0], at[1] + 0.9, at[2]])) life.seen = true
          if (d < life.foe) { life.foe = d; const a = Math.atan2(-(at[0] - eye[0]), -(at[2] - eye[2])) - P(j, 'yaw'); life.back = Math.cos(a) < -0.2 }
        }
        now[e.a] = life; out.lives.push(life)
        const l = last[e.a & 1]; l.push(at[0]); if (l.length > 3) l.shift()
        if (last[0].length > 2 && last[1].length > 2) { const mean = (a: number[]) => a.reduce((p, q) => p + q, 0) / a.length, gap = mean(last[0]) - mean(last[1]); if (Math.abs(gap) > 12) { const to = Math.sign(gap); if (side && to !== side) out.turns++; side = to } }
      }
      if (e.kind === L.E_HIT && e.a !== e.b) { const v = now[e.b], a = now[e.a]; if (v && v.first < 0) v.first = (k - v.tick) / 60; for (const l of [v, a]) if (l && l.met < 0) l.met = (k - l.tick) / 60 }
      if (e.kind === L.E_KILL) {
        const v = now[e.b], a = now[e.a]; if (v && v.end < 0) v.end = (k - v.tick) / 60
        // Shot in the back by somebody who has only just come in.
        if (a && e.a !== e.b && (k - a.tick) / 60 < 5 && Math.cos(Math.atan2(-(P(e.a, 'x') - P(e.b, 'x')), -(P(e.a, 'z') - P(e.b, 'z'))) - P(e.b, 'yaw')) < 0) out.stabs++
        // Three of a side in a row who never got away from where they came in: that side is pinned down.
        const t = e.b & 1; quick[t] = v && v.end < 5 ? quick[t] + 1 : 0; if (quick[t] === 3) out.pinned++
      }
    }
    if (over) { out.seconds = k / 60; break }
    for (const [i, d] of sim.news()) sim.input(i, readCommands(packCommands([brains[i].think(readSnapshot(d.buffer as ArrayBuffer), { mode, map: map.id, seat: i, warm: false })]))!)
  }
  out.score = [sim.get('score_a'), sim.get('score_b')]; out.overtime = !!sim.get('overtime')
  return out
}

/** What many matches come to, in numbers one can compare. */
export function sum(all: Played[]) {
  const l = all.flatMap(m => m.lives), n = l.length || 1, part = (f: (x: Life) => boolean) => (100 * l.filter(f).length) / n, mid = (a: number[], p: number) => a.sort((x, y) => x - y)[Math.floor(a.length * p)] ?? 0, each = (f: (m: Played) => number) => all.reduce((s, m) => s + f(m), 0) / all.length
  return {
    lives: l.length, dead3: part(x => x.end >= 0 && x.end < 3), dead5: part(x => x.end >= 0 && x.end < 5), hit2: part(x => x.first >= 0 && x.first < 2), seen: part(x => x.seen), near: part(x => x.foe < 14), foe: mid(l.map(x => x.foe), 0.5), behind: part(x => x.back && x.foe < 24), alone: part(x => x.friend > x.foe && x.friend < 99),
    met: mid(l.filter(x => x.met >= 0).map(x => x.met), 0.5), life: mid(l.filter(x => x.end >= 0).map(x => x.end), 0.5), turns: each(m => m.turns), stabs: each(m => m.stabs), pinned: each(m => m.pinned), minutes: each(m => m.seconds / 60), gap: each(m => Math.abs(m.score[0] - m.score[1])), points: each(m => m.score[0] + m.score[1]),
  }
}

if (import.meta.main) {
  const [mode = 4, many = 8] = process.argv.slice(2, 4).map(Number), maps = process.argv[4]?.split(',') ?? [...PLAY_MAPS], rules = await WebAssembly.compile(await Bun.file(process.env.WASM ?? new URL('../public/slam.wasm', import.meta.url)).arrayBuffer())
  const from = Number(process.env.FROM ?? 0), worst = !!process.env.WORST
  if (process.env.PART) { const [id, seed] = process.env.PART.split(':'); const g = new Ground(Core.now(rules), id); console.log(JSON.stringify(play(rules, g, mode, +seed))); process.exit() }
  const jobs = maps.flatMap(id => Array.from({ length: many }, (_, k) => ({ id, seed: from + k }))), got = new Map<string, Played[]>(maps.map(m => [m, []]))
  await Promise.all(Array.from({ length: Number(process.env.WIDE ?? 6) }, async () => { for (let j; (j = jobs.shift()); ) { const p = Bun.spawn([process.execPath, import.meta.path, `${mode}`], { env: { ...process.env, PART: `${j.id}:${j.seed}` }, stderr: 'inherit' }), text = await new Response(p.stdout).text(); got.get(j.id)!.push(JSON.parse(text)) } }))
  const rows = [...got].map(([id, all]) => [id, sum(all)] as const); rows.push(['all', sum([...got.values()].flat())])
  console.table(Object.fromEntries(rows.map(([id, r]) => [id, Object.fromEntries(Object.entries(r).map(([k, v]) => [k, +v.toFixed(1)]))])))
  if (worst) for (const [id, all] of got) { const at = new Map<string, [number, number]>(); for (const l of all.flatMap(m => m.lives)) { const k = l.at.map(v => v.toFixed(0)).join(' '), v = at.get(k) ?? [0, 0]; v[0]++; if (l.end >= 0 && l.end < 3) v[1]++; at.set(k, v) } console.log(id, [...at].sort((a, b) => b[1][0] - a[1][0]).map(([k, v]) => `(${k}) ${v[0]}/${v[1]}`).join('  ')) }
}
