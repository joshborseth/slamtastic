/** Turns many matches on one map into one page a map maker can work from. What is wrong stands first, with how sure that is. */
import * as L from '../shared/layout.ts'
import { callAt, type GameMap, type V3 } from '../shared/map.ts'
import { inRounds, MODES, TEAMS } from '../shared/modes.ts'
import { axisOf, CUTS, openings } from '../server/bots/ground.ts'
import { LOOK, type Facts, type Life } from './match.ts'
import type { Nav } from '../server/bots/nav.ts'

const sum = (l: readonly number[]) => l.reduce((a, b) => a + b, 0), mean = (l: readonly number[]) => sum(l) / (l.length || 1), part = (l: readonly number[], k: number) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * k))] : NaN }
const pc = (v: number) => (Number.isFinite(v) ? `${Math.round(v * 100)} %` : '-'), one = (v: number, d = 1) => (Number.isFinite(v) && v >= 0 ? v.toFixed(d) : '-')
/** The share of something, and how far off it may be nineteen times in twenty: `each` is that share match by match, or hill by hill. */
type Share = { is: number; off: number; n: number }
/** Two or three that happen to agree prove nothing, so to what they differ by comes what such shares usually differ by, as if four more of them had been seen. */
const shareOf = (each: readonly number[], usual = 0.12): Share => { const m = mean(each), n = each.length; return { is: m, n, off: n ? 2.1 * Math.sqrt((sum(each.map(v => (v - m) ** 2)) + 4 * usual ** 2) / (n + 3) / n) : 1 } }
const partOf = (yes: number, n: number): Share => { const k = (yes + 1) / (n + 2); return { is: n ? yes / n : NaN, n, off: n ? 1.96 * Math.sqrt((k * (1 - k)) / n) : 1 } }
const say = (s: Share) => (s.n ? `${pc(s.is)} (+-${Math.round(s.off * 100)})` : '-')
const pad = (s: string | number, n: number) => `${s}`.padEnd(n), left = (s: string | number, n: number) => `${s}`.padStart(n)
/** What the brief asks of a map: how often each side may win, seconds until both meet, metres between who shoots and who falls. */
const SIDES = [0.45, 0.55], WON = [0.42, 0.58], MEET = [6, 9], FAR = [12, 18]
/** How many matches Vanguard and Redline won. Even points are not enough: a few in a hundred more on every hill, and nearly every match goes to the same end.
 *  `!!` when that lies outside of 42 to 58 by more than chance, `?` when it may be chance. */
export function matchesWon(all: readonly Pick<Facts, 'score'>[]) {
  const v = all.filter(f => f.score[0] > f.score[1]).length, r = all.filter(f => f.score[1] > f.score[0]).length, share = partOf(v, v + r), out = share.is < WON[0] ? WON[0] - share.is : share.is > WON[1] ? share.is - WON[1] : 0
  return { v, r, share, mark: v + r > 1 && out > share.off ? '!!' : v + r > 9 && out > 0.005 ? '?' : '' }
}

export function judge(map: GameMap, nav: Nav, all: readonly Facts[]) {
  const wrong: { much: number; text: string }[] = [], lines: string[] = [], put = (s = '') => lines.push(s), name = (p: V3 | readonly number[]) => callAt(map.calls, p[0], p[1], p[2])?.name ?? `${p[0].toFixed(0)} ${p[2].toFixed(0)}`, of = (mode: number) => all.filter(f => f.mode === mode)
  /** A place by its name, if it has one, and where that is. */
  const where = (p: V3 | readonly number[], up = false) => { const n = callAt(map.calls, p[0], p[1], p[2])?.name; return `${n ? `${n}, ` : ''}${up ? 'up there, ' : ''}at ${p[0].toFixed(0)} ${p[2].toFixed(0)}` }
  /** Notes what lies outside of `range`. It is only called wrong when chance alone would hardly do it. */
  const ask = (what: string, s: Share, [a, b]: readonly number[], hint = '') => { const out = s.is < a ? a - s.is : s.is > b ? s.is - b : 0; if (out > 0.005 && s.n > 1) wrong.push({ much: out / s.off + out * 4, text: `${out > s.off ? '!!' : ' ?'} ${what} ${say(s)}${hint}` }) }
  const note = (much: number, text: string, sure = true) => wrong.push({ much: sure ? much : much / 2, text: `${sure ? '!!' : ' ?'} ${text}` })
  const minutes = sum(all.map(f => f.secs)) / 60, spots = (kind: number) => map.spots.filter(s => s.kind === kind)

  // Who wins.
  let few = 99; const wins: string[] = [], early: string[] = [], near: string[] = [], modes = [0, 1, 5, 2, 4].filter(m => of(m).length)
  for (const m of modes) {
    const l = of(m), r = l.flatMap(f => f.rounds), kills = l.flatMap(f => f.kills.filter(k => !k.alone)), far = kills.map(k => Math.hypot(k.from[0] - k.to[0], k.from[2] - k.to[2])), meet = l.flatMap(f => f.contact), secs = sum(l.map(f => f.secs))
    const s = inRounds(m) ? partOf(r.filter(x => x.won === x.attack).length, r.length) : shareOf(l.map(f => (f.score[0] + f.score[1] ? f.score[0] / (f.score[0] + f.score[1]) : 0.5))), who = inRounds(m) ? 'attackers' : 'Vanguard', won = matchesWon(l)
    wins.push(`  ${pad(MODES[m].name, 20)}${left(l.length, 4)}  ${pad(`${who} ${say(s)}`, 27)}${left(won.v, 3)}:${pad(`${won.r} ${won.mark}`, 7)}${left(one(secs / 60 / l.length), 6)}${left(one(kills.length / (secs / 60)), 8)}${left(one(part(l.flatMap(f => f.sight), 0.5)), 8)}${left(one(part(meet, 0.5)), 7)}${left(one(part(far, 0.5)), 9)}${left(one(part(far, 0.9)), 7)}${left(pc(kills.filter(k => k.head).length / kills.length), 8)}`)
    ask(`${MODES[m].name}: ${who} ${who === 'Vanguard' ? 'take' : 'win'}`, s, m === L.M_FUSE ? [0.45, 0.5] : SIDES, who === 'Vanguard' ? ' of what there is to win' : ' of the rounds')
    if (won.mark) ask(`${MODES[m].name}: Vanguard win`, won.share, WON, ` of the matches, ${won.v}:${won.r}. The end one begins at decides too much.`)
    const t = part(meet, 0.5); if (t < MEET[0] - 0.5 || (t > MEET[1] + 1 && !inRounds(m))) { early.push(`${MODES[m].short} ${one(t)} s`); few = Math.min(few, meet.length) }
    const d = part(far, 0.5); if (kills.length > 60 && (d < FAR[0] - 0.5 || d > FAR[1] + 0.5)) near.push(`${MODES[m].short} ${one(d)} m`)
  }
  if (early.length) note(0.6, `The first shot should land after ${MEET[0]} to ${MEET[1]} s: ${early.join(', ')}.`, few > 4)
  if (near.length) note(0.7, `Half the kills should be ${FAR[0]} to ${FAR[1]} m, so that all guns have their place: ${near.join(', ')}.`)
  put('WHO WINS'); put(`  ${pad('', 20)}played  ${pad('share', 25)}matches    minutes kills/m  see s  hit s  median m tenth m   heads`); wins.forEach(put); put()

  // Hardpoint, hill by hill.
  const zone = of(L.M_ZONE)
  if (zone.length) {
    put('HARDPOINT'); put(`  ${pad('', 18)}Vanguard  Redline  fought  empty   first there V / R   broken after    never broken`)
    spots(2).forEach((_, i) => {
      const t = zone.flatMap(f => f.turns.filter(t => t.hill === i)), h = zone.flatMap(f => f.holds.filter(h => h.hill === i && h.secs > 3)), v = sum(t.map(x => x.held[0])), r = sum(t.map(x => x.held[1])), c = sum(t.map(x => x.fought)), e = sum(t.map(x => x.empty)), full = v + r + c + e || 1, broken = h.filter(x => x.broken), n = map.zones[i], first = [0, 1].map(s => part(t.map(x => x.first[s]).filter(x => x >= 0), 0.5)), s = shareOf(t.filter(x => x.held[0] + x.held[1] > 0).map(x => x.held[0] / (x.held[0] + x.held[1])), 0.3)
      put(`  P${i + 1} ${pad(n, 15)}${left(pc(v / full), 8)}${left(pc(r / full), 9)}${left(pc(c / full), 8)}${left(pc(e / full), 7)}${left(`${one(first[0])} / ${one(first[1])} s`, 20)}${left(`${one(part(broken.map(x => x.secs), 0.5))} s`, 15)}${left(pc(1 - broken.length / (h.length || 1)), 16)}`)
      ask(`Hardpoint, ${n}: Vanguard have it`, s, [0.38, 0.62], ' of the time somebody has it')
      if (e / full > 0.45 && t.length > 3) note(0.5, `Hardpoint, ${n}: nobody is on it ${pc(e / full)} of the time. Hard to get into, or too open to stay.`)
      if (h.length > 9 && broken.length / h.length < 0.3) note(0.6, `Hardpoint, ${n}: whoever has it keeps it. Only ${pc(broken.length / h.length)} of the holds are broken.`)
    })
    put()
  }
  // Search and Destroy, site by site.
  const fuse = of(L.M_FUSE).flatMap(f => f.rounds)
  if (fuse.length) {
    const ends = (w: number) => fuse.filter(r => r.why === w).length, planted = fuse.filter(r => r.site >= 0), clutch = fuse.filter(r => r.last > 1)
    put('SEARCH AND DESTROY'); put(`  ${fuse.length} rounds, ${one(part(fuse.map(r => r.secs), 0.5), 0)} s in the middle, planted in ${pc(planted.length / fuse.length)}. They end with everybody down ${ends(1)}, blown up ${ends(3)}, defused ${ends(2)}, out of time ${ends(4)}. Won by the last one standing against two or more: ${clutch.length}.`)
    ;[0, 1].forEach(i => { const p = planted.filter(r => r.site === i), s = partOf(p.filter(r => r.won === r.attack).length, p.length); put(`  ${'AB'[i]} ${pad(map.sites[i], 16)} planted ${left(p.length, 3)} times (${pc(p.length / fuse.length)} of the rounds), after ${one(part(p.map(r => r.planted), 0.5), 0)} s. From there the attackers win ${say(s)}, with ${one(mean(p.map(r => r.left[0])))} against ${one(mean(p.map(r => r.left[1])))} standing.`); if (p.length > 9) ask(`Search and Destroy, ${map.sites[i]}: once planted, attackers win`, s, [0.55, 0.8]) })
    if (planted.length > 14) { const a = planted.filter(r => r.site === 0).length / planted.length; if (a < 0.25 || a > 0.75) note(0.5, `Search and Destroy: ${pc(Math.max(a, 1 - a))} of the plants are at ${map.sites[a > 0.5 ? 0 : 1]}. The other site is not worth going to.`) }
    const down = partOf(planted.length, fuse.length); if (down.is < 0.25) note(0.4, `Search and Destroy: the bomb goes down in only ${say(down)} of the rounds.`, down.is + down.off < 0.25)
    put()
  }
  const ctrl = of(L.M_CTRL).flatMap(f => f.rounds)
  if (ctrl.length) {
    put('CONTROL'); const ends = (w: number) => ctrl.filter(r => r.why === w).length
    put(`  ${ctrl.length} rounds, ${one(part(ctrl.map(r => r.secs), 0.5), 0)} s in the middle. They end with both zones taken ${ends(5)}, out of time ${ends(4)}, out of lives ${ends(1)}. Lives left: attackers ${one(mean(ctrl.map(r => r.lives[0])))}, defenders ${one(mean(ctrl.map(r => r.lives[1])))}.`)
    ;[0, 1].forEach(i => { const got = ctrl.map(r => r.caps[i]); put(`  ${'AB'[i]} ${pad(map.points?.[i] ?? '', 16)} taken in ${pc(got.filter(c => c === 3).length / got.length)} of the rounds, begun in ${pc(got.filter(c => c > 0).length / got.length)}`) })
    const [a, b] = [0, 1].map(i => ctrl.filter(r => r.caps[i] === 3).length / ctrl.length); if (ctrl.length > 9 && Math.abs(a - b) > 0.3) note(0.5, `Control: ${map.points?.[a > b ? 0 : 1]} falls in ${pc(Math.max(a, b))} of the rounds, ${map.points?.[a > b ? 1 : 0]} in ${pc(Math.min(a, b))}.`)
    put()
  }
  const runs = of(L.M_DUNK).flatMap(f => f.runs)
  if (runs.length) {
    put('OVERLOAD')
    ;[0, 1].forEach(t => { const r = runs.filter(r => r.team === t), s = partOf(r.filter(x => x.scored).length, r.length); put(`  ${pad(TEAMS[t].name, 9)} pick it up ${left(r.length, 4)} times, ${one(part(r.map(x => x.from), 0.5), 0)} m from the goal, carry it ${one(mean(r.map(x => x.secs)))} s and ${one(mean(r.map(x => x.from - x.to)), 0)} m, and score with ${say(s)}`) })
    const o = of(L.M_DUNK), points = sum(o.map(f => f.score[0] + f.score[1])) / o.length; if (points < 4) note(0.4, `Overload: ${one(points)} points a match. The goals are too hard to get into.`, o.length > 3)
    put()
  }

  // Which ways people take: the openings in a line across the map.
  const axis = axisOf(map), passes = all.flatMap(f => f.passes)
  put('LANES (north to south, or low to high across the way from one home to the other)')
  CUTS.forEach((cut, i) => {
    const open = openings(nav, cut).map(o => ({ ...o, n: 0, core: 0 }))
    const list = passes.filter(p => p.cut === i); for (const p of list) { let best = open[0], least = 1e9; for (const o of open) { const d = Math.max(0, o.from - p.side, p.side - o.to) * 2 + Math.abs(p.y - o.y); if (d < least) { least = d; best = o } } if (best) { best.n++; if (p.core) best.core++ } }
    const real = open.filter(o => o.to - o.from > 0.9 || o.n > list.length * 0.02), cores = list.filter(p => p.core).length
    put(`  ${['Vanguard side', 'middle', 'Redline side'][i]}: ${real.map(o => { const [x, z] = axis.at(cut, (o.from + o.to) / 2); return `${name([x, o.y + 0.5, z])}${o.y > 2 ? ' (up)' : ''} ${(o.to - o.from + 0.7).toFixed(0)} m wide ${pc(o.n / (list.length || 1))}${cores > 20 ? `, core ${pc(o.core / cores)}` : ''}` }).join('  |  ')}`)
    if (list.length > 200) for (const o of real) if (o.n / list.length < 0.05 && o.to - o.from > 1.4) { const [x, z] = axis.at(cut, (o.from + o.to) / 2); note(0.35 + (0.05 - o.n / list.length) * 4, `Hardly anybody (${(100 * o.n / list.length).toFixed(1)} %) goes by ${where([x, o.y + 0.5, z], o.y > 2)}, a way ${(o.to - o.from + 0.7).toFixed(0)} m wide.`) }
  })
  put()

  // Floor hardly anybody sets foot on: three metres by three, and what lies side by side together.
  const time = new Float32Array(nav.spots.length / 3); for (const f of all) for (const w of f.walked) w.forEach((v, n) => { time[n] += v })
  const tiles = new Map<string, { n: number[]; t: number }>(); let floor = 0
  for (let n = 0; n < time.length; n++) if (nav.reached(n)) { floor++; const [x, y, z] = nav.spots.subarray(n * 3), k = [x / 3, y / 2.2, z / 3].map(Math.floor).join(), t = tiles.get(k) ?? { n: [], t: 0 }; t.n.push(n); t.t += time[n]; tiles.set(k, t) }
  const usual = sum([...time]) / floor, dull = new Map([...tiles].filter(([, t]) => t.t / t.n.length < usual * 0.07)), unused: { at: V3; area: number; cells: number[] }[] = []
  for (const [k] of dull) {
    if (!dull.has(k)) continue
    const todo = [k], cells: number[] = []
    for (let q; (q = todo.pop()); ) { const t = dull.get(q); if (!t) continue; dull.delete(q); cells.push(...t.n); const [i, j, l] = q.split(',').map(Number); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) todo.push([i + a, j + b, l + c].join()) }
    if (cells.length >= 72) unused.push({ at: [0, 1, 2].map(k => mean(cells.map(n => nav.spots[n * 3 + k]))) as V3, area: cells.length / 4, cells })
  }
  unused.sort((a, b) => b.area - a.area)
  put('GROUND NOBODY USES'); const lost = sum(unused.map(u => u.area)) / (floor / 4)
  put(unused.length ? `  ${pc(lost)} of the ${Math.round(floor / 4)} m2 one can reach: ${unused.map(u => `${where(u.at)} ${Math.round(u.area)} m2`).join(', ')}` : '  None worth telling.'); if (lost > 0.12) note(0.4 + lost, `${pc(lost)} of the ground is hardly ever stood on, most of it ${where(unused[0].at)}.`); put()

  // Where people shoot from and where they fall, by the names of the places.
  const kills = all.flatMap(f => f.kills.filter(k => !k.alone)), places = new Map<string, { by: number; fell: number; t: number; far: number[] }>(), at = (n: string) => { let p = places.get(n); if (!p) places.set(n, (p = { by: 0, fell: 0, t: 0, far: [] })); return p }
  for (const k of kills) { const p = at(name(k.from)); p.by++; p.far.push(Math.hypot(k.from[0] - k.to[0], k.from[2] - k.to[2])); at(name(k.to)).fell++ }
  for (let n = 0; n < time.length; n++) if (time[n]) at(name([nav.spots[n * 3], nav.spots[n * 3 + 1] + 0.3, nav.spots[n * 3 + 2]])).t += time[n]
  const been = sum([...time])
  put('PLACES'); put(`  ${pad('', 18)}time there   kills from   falls in    for each fall   median m`)
  for (const [n, p] of [...places].sort((a, b) => b[1].by + b[1].fell - a[1].by - a[1].fell)) {
    if (p.t / been < 0.005) continue
    const ratio = p.by / Math.max(1, p.fell); put(`  ${pad(n, 18)}${left(pc(p.t / been), 10)}${left(pc(p.by / kills.length), 13)}${left(pc(p.fell / kills.length), 11)}${left(one(ratio, 2), 17)}${left(one(part(p.far, 0.5)), 11)}`)
    if (p.by > kills.length * 0.04 && p.fell > 10 && ratio > 1.9) note(0.3 + ratio / 6, `${n} is too strong: ${one(ratio)} kills from it for each one who falls there.`)
  }
  put()

  // Where people come in. Rounds of Search and Destroy begin with everybody there, so they say nothing about it.
  const back = all.filter(f => f.mode !== L.M_FUSE), lives = back.flatMap(f => f.lives.filter(l => l.foe < 90)), soon = (l: Life) => l.end >= 0 && l.end < 4 && l.far < 15, byPlace = new Map<string, Life[]>(); for (const l of lives) { const k = l.at.map(v => v.toFixed(0)).join(' '); byPlace.set(k, [...(byPlace.get(k) ?? []), l]) }
  put('COMING BACK'); put(`  ${lives.length} times. In an enemy's sight ${pc(lives.filter(l => l.seen).length / lives.length)}, hit within 2 s ${pc(lives.filter(l => l.hit >= 0 && l.hit < 2).length / lives.length)}, down within 4 s ${pc(lives.filter(soon).length / lives.length)}, nearest enemy ${one(part(lives.map(l => l.foe), 0.5), 0)} m away (a tenth under ${one(part(lives.map(l => l.foe), 0.1), 0)}). A side was held in its home ${sum(back.map(f => f.pinned))} times in ${back.length} matches.`)
  if (sum(back.map(f => f.pinned)) > back.length) note(0.6, `A side is held in its home ${one(sum(back.map(f => f.pinned)) / back.length)} times a match.`, back.length > 3)
  put(`  ${pad('at', 20)}times   in sight   hit in 2 s   down in 4 s   lives`)
  const list = [...byPlace].sort((a, b) => b[1].length - a[1].length); list.forEach(([k, l], i) => {
    const seen = l.filter(x => x.seen).length / l.length, hit = l.filter(x => x.hit >= 0 && x.hit < 2).length / l.length, down = l.filter(soon).length / l.length
    if (i < 14) put(`  ${pad(`${name(l[0].at)} ${k}`, 28).slice(0, 28)}${left(l.length, 5)}${left(pc(seen), 9)}${left(pc(hit), 12)}${left(pc(down), 13)}${left(one(part(l.filter(x => x.end >= 0).map(x => x.end), 0.5)), 8)} s`)
    if (l.length > 15 && (seen > 0.12 || down - partOf(l.filter(soon).length, l.length).off > 0.05)) note(0.3 + seen * 2 + down * 6, `Coming back at ${name(l[0].at)} (${k}): in an enemy's sight ${pc(seen)}, down within 4 s ${pc(down)}.`)
  })
  const asked = new Set(lives.map(l => l.at.map(v => v.toFixed(0)).join(' '))), idle = spots(1).filter(s => !asked.has(s.at.map(v => v.toFixed(0)).join(' '))); if (idle.length && lives.length > 300) put(`  Never used: ${idle.map(s => `${name(s.at)} ${s.at.map(v => v.toFixed(0)).join(' ')}`).join(', ')}`)
  put()
  const did = (k: keyof Facts['did']) => sum(all.map(f => f.did[k])), looks = did('looks'), lived = (looks * LOOK) / 3600
  put(`THE PLAYERS\n  A minute of life: ${one(did('slides') / lived)} slides (${pc(did('cancels') / did('slides'))} cancelled, ${pc(did('finished') / did('slides'))} with the jump), ${one(did('jumps') / lived)} jumps, ${one((did('lethals') + did('tacticals')) / lived, 2)} grenades. Standing still ${pc(did('stood') / looks)}.\n  They fall about a quarter more often than good people do, and their rounds end sooner. Trust who wins, where and by which way more than how long it takes.`)

  wrong.sort((a, b) => b.much - a.much)
  const head = `${map.name.toUpperCase()}: ${all.length} matches, ${Math.round(minutes)} minutes, ${kills.length} kills\n\nLOOK AT THIS FIRST (!! is sure, ? may be chance: play more)\n${wrong.length ? wrong.slice(0, 16).map(w => `  ${w.text}`).join('\n') : '  Nothing. It plays as it should.'}\n`
  return { text: `${head}\n${lines.join('\n')}\n`, unused }
}
