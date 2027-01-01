/** How good the places are where people come back: `bun tools/spawns.ts [mode] [matches] [map,map]` lets test players play whole matches on every map, side by side, and says
 *  how often somebody was down again within three seconds, came in before an enemy's eyes, or came in behind one. */
import { PLAY_MAPS } from '../shared/modes.ts'
import { groundOf, rulesNow } from '../server/bots/grounds.ts'
import { match, type Facts, type Life } from './match.ts'

type Part = Pick<Facts, 'lives' | 'secs' | 'score' | 'stabs' | 'pinned'>
/** What many matches come to, in numbers one can compare. */
export function sum(all: readonly Part[]) {
  const l = all.flatMap(m => m.lives), n = l.length || 1, part = (f: (x: Life) => boolean) => (100 * l.filter(f).length) / n, mid = (a: number[]) => a.sort((x, y) => x - y)[a.length >> 1] ?? 0, each = (f: (m: (typeof all)[number]) => number) => all.reduce((s, m) => s + f(m), 0) / all.length
  return {
    lives: l.length, dead3: part(x => x.end >= 0 && x.end < 3), dead5: part(x => x.end >= 0 && x.end < 5), hit2: part(x => x.hit >= 0 && x.hit < 2), seen: part(x => x.seen), near: part(x => x.foe < 14), foe: mid(l.map(x => x.foe)), behind: part(x => x.back && x.foe < 24), alone: part(x => x.mate > x.foe && x.mate < 99),
    life: mid(l.filter(x => x.end >= 0).map(x => x.end)), stabs: each(m => m.stabs), pinned: each(m => m.pinned), minutes: each(m => m.secs / 60), gap: each(m => Math.abs(m.score[0] - m.score[1])), points: each(m => m.score[0] + m.score[1]),
  }
}

if (import.meta.main) {
  const [mode = 4, many = 8] = process.argv.slice(2, 4).map(Number), maps = process.argv[4]?.split(',') ?? [...PLAY_MAPS], rules = rulesNow()
  const from = Number(process.env.FROM ?? 0), worst = !!process.env.WORST
  if (process.env.PART) { const [id, seed] = process.env.PART.split(':'); const { lives, secs, score, stabs, pinned } = match(rules, groundOf(rules, id), mode, +seed); console.log(JSON.stringify({ lives, secs, score, stabs, pinned })); process.exit() }
  const jobs = maps.flatMap(id => Array.from({ length: many }, (_, k) => ({ id, seed: from + k }))), got = new Map<string, Part[]>(maps.map(m => [m, []]))
  await Promise.all(Array.from({ length: Number(process.env.WIDE ?? 6) }, async () => { for (let j; (j = jobs.shift()); ) { const p = Bun.spawn([process.execPath, import.meta.path, `${mode}`], { env: { ...process.env, PART: `${j.id}:${j.seed}` }, stderr: 'inherit' }), text = await new Response(p.stdout).text(); got.get(j.id)!.push(JSON.parse(text)) } }))
  const rows = [...got].map(([id, all]) => [id, sum(all)] as const); rows.push(['all', sum([...got.values()].flat())])
  console.table(Object.fromEntries(rows.map(([id, r]) => [id, Object.fromEntries(Object.entries(r).map(([k, v]) => [k, +v.toFixed(1)]))])))
  if (worst) for (const [id, all] of got) { const at = new Map<string, [number, number]>(); for (const l of all.flatMap(m => m.lives)) { const k = l.at.map(v => v.toFixed(0)).join(' '), v = at.get(k) ?? [0, 0]; v[0]++; if (l.end >= 0 && l.end < 3) v[1]++; at.set(k, v) } console.log(id, [...at].sort((a, b) => b[1][0] - a[1][0]).map(([k, v]) => `(${k}) ${v[0]}/${v[1]}`).join('  ')) }
}
