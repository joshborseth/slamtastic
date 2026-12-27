/** Does ranked put people where they belong? `bun tools/ladder.ts [people] [days]` lets a made-up crowd play a season through the real matchmaker and the real ladder, and says how well the order it ends in
 *  is the order of how good they are. Who wins is thrown by dice that know the skill of both sides, weighted as whole matches of test players came out (tools/match.ts).
 *  SURE=14 is how much a side's skill decides, SEED=1 other dice, PARTY=0.3 the share who queue as two. */
import { Database } from 'bun:sqlite'
import { Ladder } from '../server/ladder.ts'
import { pick, sides, type Unit } from '../server/pairs.ts'
import { DIVISIONS, divisionAt, fair, PLACEMENTS } from '../shared/ranks.ts'

const [people = 300, days = 30] = process.argv.slice(2).map(Number), SURE = Number(process.env.SURE ?? 14), PARTY = Number(process.env.PARTY ?? 0.3), HOUR = 3600e3
let dice = (Number(process.env.SEED ?? 1) + 1) * 7919
const rnd = () => (dice = (dice * 48271) % 2147483647) / 2147483647, bell = () => (rnd() + rnd() + rnd() + rnd() + rnd() + rnd() - 3) * Math.SQRT2
/** How good somebody is, 0 to 1, and how many matches they play on an evening. */
type One = { id: number; skill: number; keen: number; left: number; free: number; mate: One | null; played: number }
const crowd: One[] = Array.from({ length: people }, (_, i) => ({ id: i + 1, skill: Math.min(1, Math.max(0, 0.5 + bell() * 0.17)), keen: Math.exp(bell() * 0.8) * 3.2, left: 0, free: 0, mate: null, played: 0 }))
// Friends are about as good as each other, but not quite.
const byChance = [...crowd].sort((a, b) => a.skill + bell() * 0.12 - b.skill - bell() * 0.12); for (let i = 0; i + 1 < byChance.length; i += 2) if (rnd() < PARTY) { byChance[i].mate = byChance[i + 1]; byChance[i + 1].mate = byChance[i] }

const ladder = new Ladder(new Database(':memory:')), rating = (o: One) => ladder.rating(o.id, 'squad', 'mouse')
/** From 0 to 1: how much two orders agree. */
function agree(a: number[], b: number[]) { const rank = (l: number[]) => { const at = l.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]), r = Array<number>(l.length); at.forEach(([, i], k) => (r[i] = k)); return r }, x = rank(a), y = rank(b), n = a.length; return 1 - (6 * x.reduce((s, v, i) => s + (v - y[i]) ** 2, 0)) / (n * (n * n - 1)) }
const mid = (l: number[], p = 0.5) => [...l].sort((a, b) => a - b)[Math.floor((l.length - 1) * p)] ?? 0, part = (n: number, of: number) => `${Math.round((100 * n) / Math.max(1, of))} %`

type Waiting = Unit & { party: One[] }
/** `gap` is how unlike the sides truly were, `hope` what the ladder gave the better side by its rating. */
const played: { day: number; gap: number; fav: number; favWon: boolean; wait: number }[] = []
/** What everybody saw after their matches, once the first third of the season is over. */
const shown: { id: number; day: number; was: number; sr: number; won: boolean; parts: { note: string; change: number }[] }[] = []
function evening(day: number) {
  const queue: Waiting[] = [], on = new Set<One>(); for (const o of crowd) { o.left = Math.floor(o.keen + rnd()); if (rnd() < 0.3) o.left = 0; o.free = rnd() * 3 * HOUR }
  // Five hours, looked at every five seconds as the hall does.
  for (let t = 0; t < 5 * HOUR; t += 5000) {
    for (const o of crowd) if (o.left > 0 && o.free <= t && !on.has(o)) {
      const m = o.mate && o.mate.left > 0 && o.mate.free <= t && !on.has(o.mate) ? o.mate : null, party = m ? [o, m] : [o]; for (const p of party) on.add(p)
      queue.push({ party, size: party.length, since: t, rating: party.reduce((n, p) => n + rating(p).rating, 0) / party.length })
    }
    for (let g; (g = pick(queue, 8, t)); ) {
      const two = sides(g, 4)!; for (const u of g) queue.splice(queue.indexOf(u), 1)
      const team = two.map(s => s.flatMap(u => u.party)), skill = team.map(l => l.reduce((n, p) => n + p.skill, 0) / 4), means = team.map(l => l.reduce((n, p) => n + rating(p).rating, 0) / 4), won = rnd() < 1 / (1 + Math.exp((skill[1] - skill[0]) * SURE)) ? 0 : 1
      const hope = 1 / (1 + 10 ** ((means[1] - means[0]) / 400)); played.push({ day, gap: Math.abs(skill[0] - skill[1]), fav: Math.max(hope, 1 - hope), favWon: (hope >= 0.5 ? 0 : 1) === won, wait: mid(g.map(u => (t - u.since) / 1000)) })
      const were = new Map(team.flat().map(p => [p.id, rating(p).sr]))
      for (const [id, r] of ladder.settle(team.flatMap((l, k) => l.map(p => ({ key: p.id, account: p.id, team: k, left: false }))), won, 'squad', 'mouse', `${day}`)) { const was = were.get(id); if (was != null && r?.sr != null && day > days / 3) shown.push({ id, day, was, sr: r.sr, won: team[won].some(p => p.id === id), parts: r.parts }) }
      for (const p of team.flat()) { p.left--; p.played++; p.free = t + (8 + rnd() * 5) * 60e3; on.delete(p) }
    }
  }
}
function tell(day: number) {
  const l = crowd.map(o => ({ o, r: rating(o) })).filter(x => x.r.sr !== null), often = l.filter(x => x.r.played >= 50), look = (l: typeof often) => (l.length > 9 ? agree(l.map(x => x.o.skill), l.map(x => x.r.sr!)).toFixed(2) : '-')
  console.log(`day ${`${day}`.padStart(2)}: ${l.length} have a rank; order against skill ${look(l)} (rating ${agree(l.map(x => x.o.skill), l.map(x => x.r.rating)).toFixed(2)}), of the ${often.length} with 50 matches or more ${look(often)}.  ${DIVISIONS.map((d, i) => `${d.name} ${part(l.filter(x => divisionAt(x.r.sr!) === i).length, l.length)}`).join('  ')}`)
}
for (let day = 1; day <= days; day++) { evening(day); if ([3, 7, 14, 21].includes(day) || day === days) tell(day) }

const l = crowd.map(o => ({ o, r: rating(o) })).filter(x => x.r.sr !== null).sort((a, b) => b.o.skill - a.o.skill), tenth = Math.ceil(l.length / 10)
console.log('\nBy how good they are, a tenth each:   ' + Array.from({ length: 10 }, (_, k) => { const t = l.slice(k * tenth, (k + 1) * tenth); return t.length ? `${mid(t.map(x => x.r.sr!)).toFixed(0)}` : '' }).join('  '))
console.log(`The best tenth: ${part(l.slice(0, tenth).filter(x => l.filter(y => y.r.sr! > x.r.sr!).length < tenth * 2).length, tenth)} of them stand in the first fifth. SR is ${mid(l.map(x => Math.abs(x.r.sr! - fair(x.r.rating)))).toFixed(0)} from where the rating says they belong.`)
const late = played.filter(m => m.day > days / 3), step = [0.5, 0.55, 0.6, 0.65, 0.7, 0.8, 1.01]
console.log(`${played.length} matches, ${mid(crowd.map(o => o.played)).toFixed(0)} for each in the middle (a tenth over ${mid(crowd.map(o => o.played), 0.9)}). Waiting: ${mid(played.map(m => m.wait)).toFixed(0)} s, a tenth over ${mid(played.map(m => m.wait), 0.9).toFixed(0)} s. The sides differ by ${mid(late.map(m => m.gap)).toFixed(3)} in skill.`)
console.log('What the ladder expects of the better side, and what came of it: ' + step.slice(0, -1).map((a, i) => { const s = late.filter(m => m.fav >= a && m.fav < step[i + 1]); return s.length > 15 ? `${Math.round((100 * s.reduce((n, m) => n + m.fav, 0)) / s.length)} % → ${part(s.filter(m => m.favWon).length, s.length)} (${s.length})` : '' }).filter(Boolean).join(', '))
const three = (l: number[]) => `${mid(l, 0.1)} / ${mid(l)} / ${mid(l, 0.9)}`, own = (won: boolean) => shown.filter(x => x.won === won && !x.parts.some(p => ['new', 'day', 'again'].includes(p.note))), sum = (x: (typeof shown)[number]) => x.sr - x.was
const byNight = new Map<string, typeof shown>(); for (const x of shown) { const k = `${x.id} ${x.day}`, l = byNight.get(k); if (l) l.push(x); else byNight.set(k, [x]) }
const nights = [...byNight.values()].filter(l => l.length >= 4), even = nights.filter(l => l.filter(x => x.won).length * 2 === l.length), up = shown.filter(x => divisionAt(x.sr) > divisionAt(x.was)).length, down = shown.filter(x => divisionAt(x.sr) < divisionAt(x.was)).length
console.log(`What a player sees, a tenth under / the middle / a tenth over. A win: ${three(own(true).map(sum))}. A loss that costs: ${three(own(false).map(sum))}. ${part(shown.filter(x => !x.won && x.sr === x.was).length, shown.filter(x => !x.won).length)} of all losses are free. ${part(own(true).filter(x => sum(x) < 15).length, own(true).length)} of the wins give less than 15, ${part(own(false).filter(x => sum(x) <= -40).length, own(false).length)} of the losses that cost take 40 or more.`)
console.log(`An evening of four matches or more: ${three(nights.map(l => l.at(-1)!.sr - l[0].was))}; with as many wins as losses ${three(even.map(l => l.at(-1)!.sr - l[0].was))}. A new division every ${Math.round(shown.length / Math.max(1, up))} matches, one lost every ${Math.round(shown.length / Math.max(1, down))}.`)
console.log(`Placed after ${PLACEMENTS} matches; a rank is worth what the season says only for those who played often.`)
