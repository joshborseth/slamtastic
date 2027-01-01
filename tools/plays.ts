/** The balance report. Test players play every mode on every map, side by side on many cores, and what they did becomes one page of text and one picture for each map:
 *  who wins, where people fall, how long hills hold, what becomes of the sites, how soon both sides meet, where people come in badly, and which ways nobody takes.
 *
 *    bun tools/plays.ts                       every map in play, every mode, a little under two minutes
 *    bun tools/plays.ts medina                one map: the same time, so more matches and surer numbers
 *    bun tools/plays.ts drydock,foundry 0,1   some maps, some modes (0 Hardpoint, 1 Search and Destroy, 5 Control, 2 Overload, 4 Team Deathmatch)
 *
 *  SECS=100 is how long it may play, WIDE=8 how many cores work, SKILL=0.7 how good the players are, OUT=folder where the pages go (plays/ if nothing is said). */
import { availableParallelism, getPriority, setPriority } from 'node:os'
import { wholeMap } from '../shared/maps/index.ts'
import { isMode, MODES, PLAY_MAPS, PLAY_MODES } from '../shared/modes.ts'
import type { Ground } from '../server/bots/ground.ts'
import { groundOf, rulesNow } from '../server/bots/grounds.ts'
import { picture } from './heat.ts'
import { match, type Facts } from './match.ts'
import { judge, matchesWon } from './report.ts'

type Job = { map: string; mode: number; seed: number }

if (Bun.isMainThread) {
  const begun = performance.now(), took = () => ((performance.now() - begun) / 1000).toFixed(0)
  const maps = (process.argv[2] ?? 'all') === 'all' ? [...PLAY_MAPS] : process.argv[2].split(','), modes = process.argv[3] ? process.argv[3].split(',').map(Number) : PLAY_MODES
  for (const m of maps) if (!wholeMap(m)) { console.log(`There is no map called ${m}.`); process.exit(1) }
  for (const m of modes) if (!isMode(m)) { console.log(`There is no mode ${m}.`); process.exit(1) }
  const secs = Number(process.env.SECS ?? 100), wide = Number(process.env.WIDE ?? Math.max(2, Math.min(14, availableParallelism() - 6))), skill = Number(process.env.SKILL ?? 0.6), dir = process.env.OUT ?? 'plays', first = Number(process.env.SEED ?? 1), got: Facts[] = []
  // Whoever builds something at the same time goes first.
  if (getPriority() < 10) setPriority(10)
  const next = maps.map(() => ({ mode: 0, round: 0 })), home = (i: number) => i % maps.length
  /** Each worker stays with one map, because getting to know one takes seconds. All modes come around before one is played again. */
  const job = (i: number): Job => { const n = next[home(i)], j = { map: maps[home(i)], mode: modes[n.mode], seed: first + n.round }; if (++n.mode === modes.length) { n.mode = 0; n.round++ } return j }
  /** How long a match of each mode takes here and now, as far as is known: whatever would not be over in time is not begun, or short matches would count more than long ones. */
  const last = new Map<number, number>()
  await Promise.all(Array.from({ length: Math.max(wide, maps.length) }, (_, i) => new Promise<void>((done, fail) => {
    const w = new Worker(import.meta.url, { env: { ...process.env, SKILL: `${skill}` } as Record<string, string> })
    // Everything is played at least once.
    let since = 0
    const more = () => { const n = next[home(i)], late = n.round > 0 && performance.now() + (last.get(modes[n.mode]) ?? 0) - begun > secs * 1000; if (late) { w.terminate(); done() } else { since = performance.now(); w.postMessage(job(i)) } }
    w.onmessage = e => { const f = e.data as Facts | null; if (f) { got.push(f); last.set(f.mode, Math.max(performance.now() - since, (last.get(f.mode) ?? 0) * 0.8)) } more() }; w.onerror = e => fail(new Error(e.message))
  })))
  const rules = rulesNow()
  for (const id of maps) {
    const ground = groundOf(rules, id), mine = got.filter(f => f.map === id).sort((a, b) => a.mode - b.mode || a.seed - b.seed), r = judge(ground.map, ground, mine)
    await Bun.write(`${dir}/${id}.txt`, r.text); await Bun.write(`${dir}/${id}.png`, picture(ground.map, ground, mine, r.unused)); console.log(r.text)
  }
  console.log('MATCHES WON, Vanguard : Redline (!! outside of 42 to 58 in 100 by more than chance, ? may be chance)')
  for (const m of modes) console.log(`  ${MODES[m].name.padEnd(20)}${maps.map(id => { const w = matchesWon(got.filter(f => f.map === id && f.mode === m)); return `${wholeMap(id).name} ${w.v}:${w.r}${w.mark && ` ${w.mark}`}` }).join('   ')}`)
  console.log(`${got.length} matches, ${Math.round(got.reduce((n, f) => n + f.secs, 0) / 60)} minutes of play in ${took()} seconds. Pages and pictures are in ${dir}/.`)
} else {
  const rules = rulesNow(), grounds = new Map<string, Ground>(), skill = Number(process.env.SKILL)
  self.onmessage = e => { const j = e.data as Job; let g = grounds.get(j.map); if (!g) grounds.set(j.map, (g = groundOf(rules, j.map))); postMessage(match(rules, g, j.mode, j.seed, { skill: Array(8).fill(skill) })) }
  // Ready: what is sent before somebody listens is lost.
  postMessage(null)
}
