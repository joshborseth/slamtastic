/** Who you are here: your card, your numbers, the matches you played, and how you stand against everyone. */
import { api, type Career, type Played, type Ranking } from '../api.ts'
import type { App } from '../../app.ts'
import { divisionOf, mapOf, MODES } from '../../../shared/modes.ts'
import { playerCard } from '../card.ts'
import { button, choice, empty, h, tabs } from '../kit.ts'
import { badge } from '../ranks.ts'
import { needsAccount } from './account.ts'
import { bar, inTurn, picture, top, type Page } from './page.ts'

const ago = (at: number) => { const m = Math.round((Date.now() - at) / 60000); return m < 2 ? 'Just now' : m < 60 ? `${m} minutes ago` : m < 120 ? 'An hour ago' : m < 1440 ? `${Math.floor(m / 60)} hours ago` : m < 2880 ? 'Yesterday' : `${Math.floor(m / 1440)} days ago` }
const game = (p: Played) => h('div', { class: `game ${p.won ? 'won' : ''}`, style: picture(`map/${p.map}-s`) }, h('b', {}, p.won ? 'Won' : p.mine === p.theirs ? 'Draw' : 'Lost'), h('div', {}, `${MODES[p.mode]?.name ?? ''}, ${mapOf(p.map)?.name ?? p.map}`, h('span', {}, `${p.kind === 'ranked' ? 'Ranked, ' : ''}${ago(p.at).toLowerCase()}`)), h('div', {}, `${p.mine} : ${p.theirs}`, h('span', {}, 'Score')), h('div', {}, `${p.kills} / ${p.deaths} / ${p.assists}`, h('span', {}, 'K / D / A')), h('em', { class: (p.change ?? 0) >= 0 ? 'up' : 'down' }, p.change === null ? '' : `${p.change >= 0 ? '+' : ''}${p.change}`))

export function career(app: App): Page {
  const at = app.tab.career ?? 0, me = app.me, best = app.best(), list = h('div', { class: 'scroll' }, h('p', { class: 'fine', style: 'padding:1em' }, 'Loading')), facts = h('div', { class: 'numbers' })
  const fail = (e: Error) => list.replaceChildren(empty('No answer', e.message, button('Try again', () => app.fresh(), 'first')))
  if (at === 0) {
    if (!me) list.replaceChildren(needsAccount(app, 'You are playing as a guest. With an account every match counts toward your record.'))
    else void api<Career>('career').then(c => {
      const r = c.record, n = (v: string | number, what: string) => h('div', {}, h('b', {}, `${v}`), h('span', {}, what))
      if (r) facts.replaceChildren(n(r.matches, 'Matches'), n(`${Math.round((100 * r.won) / Math.max(1, r.matches))}%`, 'Won'), n((r.kills / Math.max(1, r.deaths)).toFixed(2), 'Kills per death'), n(r.kills, 'Kills'), n(`${Math.round((100 * r.heads) / Math.max(1, r.kills))}%`, 'To the head'), n((r.seconds / 3600).toFixed(1), 'Hours'))
      list.replaceChildren(c.played.length ? h('div', { class: 'games' }, ...c.played.map(game)) : empty('No matches yet', 'Play one and it shows up here.', button('Play', () => app.show('play'), 'big first')))
    }, fail)
  } else {
    const k = app.board, body = h('div'), draw = () => void api<Ranking>(`board?queue=${k.queue}&input=${k.input}`).then(rows => body.replaceChildren(rows.length
      ? h('table', { class: 'list' }, h('tr', {}, ...['', 'Name', 'Division', 'Rating', 'Won', 'Played'].map(x => h('th', {}, x))), ...rows.map((r, i) => { const d = h('td', {}, badge(r.rating, 40), divisionOf(r.rating).name); return h('tr', { class: r.name === me?.name ? 'me' : '' }, h('td', {}, `${i + 1}`), h('td', {}, r.name), d, h('td', {}, `${r.rating}`), h('td', {}, `${Math.round((100 * r.won) / Math.max(1, r.played))}%`), h('td', {}, `${r.played}`)) }))
      : empty('Nobody here yet', 'The first ranked match puts someone on top. It might as well be you.', button('Play ranked', () => app.show('ranked'), 'big'))), fail)
    list.replaceChildren(choice('Queue', ['1v1', '4v4'], k.queue === 'duel' ? 0 : 1, i => { k.queue = i ? 'squad' : 'duel'; draw() }), choice('Input', ['Controller', 'Mouse'], k.input === 'pad' ? 0 : 1, i => { k.input = i ? 'mouse' : 'pad'; draw() }), h('div', { style: 'height:1em' }), body); draw()
  }
  return {
    shot: 'side',
    body: [
      top(app, 'Profile', '', me ? h('button', { type: 'button', class: 'plain', key: 'account', onclick: () => app.show('account') }, me.safe ? 'Account' : 'Account: get a recovery code') : null),
      h('div', { class: 'career-page' }, inTurn(h('aside', {}, playerCard({ name: app.name, look: app.settings.look, rating: me ? best?.rating ?? null : undefined }), facts, button('Edit card', () => { app.tab.locker = 2; app.show('locker') }))),
        tabs(['Matches', 'Leaderboards'], at, i => { app.tab.career = i; app.board.input = app.input.using; app.fresh() }), list),
      bar(app, [['Tabs', 'rb']]),
    ],
  }
}
