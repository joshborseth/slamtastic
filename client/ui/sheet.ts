/** Numbers for a coach: a whole series added up, and matches as text that any spreadsheet takes, one line for each player. */
import type { App } from '../app.ts'
import { inRounds, mapOf, MODES, zoneClock } from '../../shared/modes.ts'
import type { Kept, Line } from '../../shared/record.ts'
import { ask } from '../helper.ts'
import { h } from './kit.ts'
import { told, TITLE } from './parts.ts'
import { per, share } from './numbers.ts'
import { thousands } from './ranks.ts'

type Col = [name: string, of: (l: Line, k: Kept) => number]
const inMode = (mode: number, of: (l: Line) => number) => (l: Line, k: Kept) => (k.mode === mode ? of(l) : 0)
/** What is counted, by mode where it only happens there. */
const COUNTED: Col[] = [
  ['Kills', l => l.kills], ['Deaths', l => l.deaths], ['Assists', l => l.assists], ['Damage', l => l.damage], ['Shots', l => l.shots], ['Hits', l => l.hits], ['Headshot kills', l => l.heads], ['First bloods', l => l.firsts], ['First deaths', l => l.falls], ['Trades', l => l.trades], ['Clutches', l => l.clutches],
  ['Hill seconds', inMode(0, l => l.a)], ['Plants', inMode(1, l => l.a)], ['Defuses', inMode(1, l => l.b)], ['Goals', inMode(2, l => l.a)], ['Captures', inMode(5, l => l.a)], ['Stops', (l, k) => (k.mode === 2 || k.mode === 5 ? l.b : 0)],
]
const lines = (rows: (string | number)[][]) => rows.map(r => r.join('\t')).join('\n')
/** Everything there is to know about some matches: first the players, one line for each match they were in, then every hill, round and point. */
export async function asText(all: readonly Kept[]) {
  const nr = (k: Kept) => Math.max(1, k.series.findIndex(s => s.id === k.id) + 1)
  const people = [['Match', 'Mode', 'Map', 'Team', 'Player', 'Won', 'Minutes', 'Rounds', 'Score', ...COUNTED.map(c => c[0])], ...all.flatMap(k => [0, 1].flatMap(t => k.lines.filter(l => l.team === t).sort((a, b) => b.score - a.score).map(l => [nr(k), MODES[k.mode].name, mapOf(k.map)?.name ?? k.map, k.teams[t], l.name, k.winner > 1 ? '' : +(k.winner === t), (k.seconds / 60).toFixed(1), inRounds(k.mode) ? k.score[0] + k.score[1] : '', l.score, ...COUNTED.map(c => c[1](l, k))])))]
  const parted = all.filter(k => k.legs.length), maps = await Promise.all(parted.map(k => (k.mode < 2 ? ask('map', k.map).catch(() => null) : null))), legs = parted.map((k, i) => { const list = told(k, 0, maps[i]); return lines([[`Match ${nr(k)}, ${MODES[k.mode].name}, ${TITLE[k.mode]?.toLowerCase()}, ${k.teams[0]} first`], Object.keys(list[0].cells), ...list.map(l => Object.values(l.cells))]) })
  return [lines(people), ...legs].join('\n\n')
}
/** Some browsers copy only in answer to a press. What is still being fetched is promised to them then. */
export function copy(app: Pick<App, 'toast'>, text: Promise<string>, said: string) {
  const { clipboard } = navigator, done = !clipboard ? Promise.reject(new Error('nowhere to copy to')) : 'ClipboardItem' in window ? clipboard.write([new ClipboardItem({ 'text/plain': text.then(t => new Blob([t], { type: 'text/plain' })) })]) : text.then(t => clipboard.writeText(t))
  // The browser's own words are for programmers. Ours are said when it was the text that did not come.
  done.then(() => app.toast(said), () => text.then(() => app.toast('Your browser does not allow copying.'), (e: Error) => app.toast(e.message)))
}
/** A series added up, one table for each side. Sides change ends between matches, so a side here is the people, by the first match: `mine` is the one that stands first. */
export function totals(all: readonly Kept[], mine: number) {
  type Sum = { name: string; me: boolean; matches: number; minutes: number; rounds: number; slain: number; n: number[] }
  const sides: Map<string, Sum>[] = [new Map(), new Map()]
  for (const k of all) for (const l of k.lines) {
    const side = sides[l.team ^ +(k.series.find(s => s.id === k.id)?.swap ?? false)], s = side.get(l.name) ?? { name: l.name, me: !!l.me, matches: 0, minutes: 0, rounds: 0, slain: 0, n: COUNTED.map(() => 0) }; side.set(l.name, s)
    s.matches++; COUNTED.forEach((c, i) => (s.n[i] += c[1](l, k))); if (k.mode === 1) { s.rounds += k.score[0] + k.score[1]; s.slain += l.kills } else s.minutes += k.seconds / 60
  }
  const at = (name: string) => COUNTED.findIndex(c => c[0] === name), [kills, deaths, assists, damage, shots, hits, firsts, falls, trades, clutches, hill] = ['Kills', 'Deaths', 'Assists', 'Damage', 'Shots', 'Hits', 'First bloods', 'First deaths', 'Trades', 'Clutches', 'Hill seconds'].map(at)
  const heads = ['Matches', 'Kills', 'Deaths', 'K/D', 'Assists', 'Damage', 'Accuracy', 'Kills per 10 min', 'Kills per round', 'Hill', 'First bloods', 'First deaths', 'Trades', 'Clutches']
  const lead = all[0], names = lead?.series.find(s => s.id === lead.id)?.swap ? [lead.teams[1], lead.teams[0]] : lead.teams
  return h('table', { class: 'list sheet' }, ...[mine, 1 - mine].map(t => h('tbody', { class: t === mine ? 'ours' : 'theirs' }, h('tr', {}, h('th', {}, names[t]), ...heads.map(x => h('th', {}, x))),
    ...[...sides[t].values()].sort((a, b) => b.n[kills] / Math.max(1, b.n[deaths]) - a.n[kills] / Math.max(1, a.n[deaths])).map(s => h('tr', { class: s.me ? 'me' : '' }, h('td', {}, s.name), ...[s.matches, s.n[kills], s.n[deaths], per(s.n[kills], s.n[deaths]), s.n[assists], thousands(s.n[damage]), share(s.n[hits], s.n[shots]), s.minutes ? ((s.n[kills] - s.slain) / s.minutes * 10).toFixed(1) : '-', s.rounds ? per(s.slain, s.rounds) : '-', s.n[hill] ? zoneClock(s.n[hill]) : '-', s.n[firsts], s.n[falls], s.n[trades], s.n[clutches]].map(x => h('td', {}, `${x}`)))))))
}
