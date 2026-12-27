/** One match that was played, whole: both sides, everybody's numbers, and its film if there is one. */
import { matchKnown, matchOf } from '../api.ts'
import type { App } from '../../app.ts'
import { inRounds, mapOf, modeCols, MODES } from '../../../shared/modes.ts'
import type { Line } from '../../../shared/record.ts'
import { GUN_NAMES } from '../../gfx/guns.ts'
import { patch } from '../card.ts'
import { matchMap } from '../../caster/matchmap.ts'
import { button, empty, h } from '../kit.ts'
import { modeMark } from '../marks.ts'
import { share } from '../numbers.ts'
import { parts } from '../parts.ts'
import { badge, thousands } from '../ranks.ts'
import { mapName } from '../series.ts'
import { asText, copy, totals } from '../sheet.ts'
import { ago, KINDS } from './career.ts'
import { bar, cut, picture, type Hint, type Page } from './page.ts'

export function match(app: App): Page {
  const id = app.gameId, k = matchKnown(id)
  if (!k) {
    const box = h('div', { class: 'career-page alone' }); void matchOf(id).then(() => { if (app.at === 'match' && app.gameId === id) app.fresh(true) }, (e: Error) => box.replaceChildren(empty('Match not found', e.message, button('Back', () => app.back(), 'first'))))
    return { shot: 'side', body: [h('header', { class: 'cap' }), box, bar(app)] }
  }
  // Whoever only watched sees the same people first in every match of a series.
  const own = k.lines.find(l => l.me), mine = own?.team ?? +(k.series.find(c => c.id === id)?.swap ?? false), won = own?.left ? 'You left' : k.winner > 1 ? 'Draw' : own ? (k.winner === mine ? 'Victory' : 'Defeat') : `${k.teams[k.winner]} won`, cols = modeCols(k.mode), ranked = k.kind === 'ranked', long = Math.max(1, Math.round(k.seconds / 60)), time = `${long} ${long === 1 ? 'minute' : 'minutes'} long`
  const heads = ['', 'Score', ...cols.map(c => c.label), 'Kills', 'Deaths', 'Assists', 'Damage', 'Accuracy', 'First bloods', ...(inRounds(k.mode) ? ['First deaths'] : []), 'Trades', 'Best gun', ...(ranked ? ['SR'] : [])]
  const row = (l: Line) => {
    const gun = [...l.guns].sort((a, b) => b[1] - a[1])[0], who = h('div', { class: 'of' }, l.look ? patch(l.look.patch, 64) : h('i', { class: 'patch' }), l.guest ? l.name : h('button', { type: 'button', class: `plain ${l.me ? 'first' : ''}`, key: `who:${l.seat}`, onclick: () => app.openPerson(l.name) }, l.name), l.left && h('u', {}, 'Left'), ranked && badge(l.sr, 40))
    return h('tr', { class: l.me ? 'me' : '' }, h('td', {}, who), ...[thousands(l.score), ...cols.map(c => c.value(l.a, l.b)), `${l.kills}`, `${l.deaths}`, `${l.assists}`, thousands(l.damage), share(l.hits, l.shots), `${l.firsts}`, ...(inRounds(k.mode) ? [`${l.falls}`] : []), `${l.trades}`, gun?.[1] ? GUN_NAMES[gun[0]] : '-'].map(x => h('td', {}, x)), ranked && h('td', { class: !l.change ? '' : l.change < 0 ? 'bad' : 'good' }, l.change === null ? 'Placement' : `${l.change > 0 ? '+' : ''}${l.change}`))
  }
  const side = (t: number) => h('tbody', { class: t === mine ? 'ours' : 'theirs' }, h('tr', {}, ...heads.map((x, i) => h('th', {}, i ? x : k.teams[t]))), ...k.lines.filter(l => l.team === t).sort((a, b) => b.score - a.score).map(row))
  // A series is one page: a plate for each of its matches, and one for all of them together. A side is the people in it, also where they changed ends.
  const chain = k.series.length > 1 ? k.series : [], here = chain.find(c => c.id === id), front = mine ^ +(here?.swap ?? false), whole = !!app.tab.whole && !!here, wins = [0, 1].map(t => chain.filter(c => c.winner < 2 && (c.winner ^ +c.swap) === t).length)
  const go = (to: number, all = 0) => { app.tab.whole = all; if (to === id) return app.fresh(); void matchOf(to).then(() => { if (app.at !== 'match' || app.gameId !== id) return; app.gameId = to; app.fresh() }, (e: Error) => app.toast(e.message)) }
  const strip = here && h('nav', { class: 'chain', label: 'Series' }, ...chain.map((c, i) => { const s = front ^ +c.swap; return h('button', { type: 'button', key: `leg${i}`, class: `${!whole && c.id === id ? 'on first' : ''} ${c.winner > 1 ? '' : c.winner === s ? 'ours' : 'theirs'}`, onclick: () => go(c.id) }, modeMark(c.mode), h('span', {}, mapName(c.map)), h('b', {}, `${c.score[s]} : ${c.score[1 - s]}`)) }),
    h('button', { type: 'button', key: 'whole', class: whole ? 'on first' : '', onclick: () => go(id, 1) }, h('span', {}, 'Whole series'), h('b', {}, `${wins[front]} : ${wins[1 - front]}`)))
  const all = () => Promise.all(chain.map(c => matchOf(c.id))), sheet = () => copy(app, (whole ? all() : Promise.resolve([k])).then(asText), 'Stats copied. Paste them into a spreadsheet.'), film = whole || !k.film ? null : () => void app.watch(k.film!), foot = () => bar(app, [...(film ? [['Watch the film', 'x'] as Hint] : []), ['Copy stats', 'y']])
  const pad = (b: string) => { if (b === 'x' && film) film(); else if (b === 'y') sheet(); else return false; return true }
  if (whole) {
    const box = h('div', { class: 'tables' }); void all().then(l => box.replaceChildren(totals(l, front)), (e: Error) => box.replaceChildren(empty('Not all of it could be loaded', e.message)))
    const [us, them] = [wins[front], wins[1 - front]]
    return { shot: 'side', pad, body: [h('header', { class: `cap outcome ${us === them ? 'even' : us < them ? 'bad' : ''}` }, h('h2', {}, cut('Series')), h('p', { class: 'tally' }, h('b', {}, `${us}`), h('b', {}, `${them}`)), h('div', { class: 'aside' }, h('p', {}, `${chain.length} matches`), button('Copy stats', sheet))), h('div', { class: 'match-page scroll up' }, strip!, box), foot()] }
  }
  return {
    shot: 'side', pad,
    body: [
      h('header', { class: `cap outcome ${k.winner > 1 ? 'even' : own?.left || k.winner !== mine ? 'bad' : ''}` }, h('h2', {}, cut(won)), h('p', { class: 'tally' }, h('b', {}, `${k.score[mine]}`), h('b', {}, `${k.score[1 - mine]}`)), h('div', { class: 'aside' }, h('p', {}, `${KINDS[k.kind] ?? ''}, ${ago(k.at)}, ${time}`), button('Copy stats', sheet), film && button('Watch the film', film, 'big'))),
      h('div', { class: 'match-page scroll up' }, strip ?? null, h('div', { class: 'where', style: picture(`map/${k.map}`) }, h('span', {}, MODES[k.mode].name), h('b', {}, mapOf(k.map)?.name ?? k.map)), h('table', { class: 'list sheet' }, side(mine), side(1 - mine)), k.legs.length ? parts(k, mine, k.film ? s => void app.watch(k.film!, s) : null) : null,
        k.film ? h('section', { class: 'film-of' }, h('h3', {}, 'Map'), matchMap(k.film, { mine, seat: own?.seat, open: (s, seat) => void app.watch(k.film!, s, seat) })) : null),
      foot(),
    ],
  }
}
