/** The first page: what one can play on the left, and on the right where one stands and who comes along. Your soldier stands between them. */
import type { App } from '../../app.ts'
import { className } from '../../../shared/classes.ts'
import { mapOf, MODES, PLAY_MAPS, QUEUES } from '../../../shared/modes.ts'
import { CODE } from '../../../shared/net.ts'
import { FIRST_WIN, PLACEMENTS, rankName, rankOf } from '../../../shared/ranks.ts'
import type { Played } from '../api.ts'
import { patch } from '../card.ts'
import { h, write } from '../kit.ts'
import { per, rate } from '../numbers.ts'
import { crowd, playbox } from '../playbox.ts'
import { badge, fields, form, outcome, thirds, thousands } from '../ranks.ts'
import { bar, inTurn, picture, top, type Hint, type Page } from './page.ts'

const CHEVRON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 2l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2"/></svg>'
/** One thing to play: its name, what it is in a line, its picture and which part of its height is seen, and what stands at its end. */
function way(name: string, line: string, pic: string, at: number, go: () => void, end?: HTMLElement) {
  const arrow = h('i', { class: 'chev' }); arrow.innerHTML = CHEVRON
  return h('button', { type: 'button', class: 'pick', key: name, style: `${picture(pic)};--at:${at}%`, onclick: go }, h('div', {}, h('b', {}, name), h('span', {}, line)), end ?? arrow)
}
/** One of the last matches as a letter. */
const past = (app: App, p: Played) => h('button', { type: 'button', class: outcome({ won: p.won }).toLowerCase(), key: `past:${p.at}`, label: `${outcome(p)}, ${MODES[p.mode]?.name}${p.change ? `, ${p.change > 0 ? '+' : ''}${p.change} SR` : ''}`, title: `${outcome(p)}, ${MODES[p.mode]?.name}`, onclick: () => (p.id ? app.openGame(p.id) : app.go('career')) }, outcome(p)[0])

/** Where one stands in the queue that is chosen, and the switch between the two. */
function stand(app: App) {
  const { me } = app, which = app.settings.queue, input = app.hand(which), r = app.rating(which), sr = r?.sr ?? null, rank = sr === null ? null : rankOf(sr), s = app.career?.season ?? me?.season
  const days = s?.ends ? Math.ceil((s.ends - Date.now()) / 864e5) : 0, played = Math.min(r?.played ?? 0, PLACEMENTS), left = PLACEMENTS - played
  const list = (app.career?.played ?? []).filter(p => p.kind === 'ranked' && p.queue === which && p.input === input).slice(0, 10).reverse(), run = r?.streak ?? 0, all = app.career?.record
  const facts = [run > 1 && `${run} wins in a row`, run < -1 && `${-run} losses in a row`, sr !== null && r!.first && `Your first win today gives ${FIRST_WIN} SR more`, sr !== null && r!.spare && 'If you lose your first match today, it costs no SR'].filter(x => !!x) as string[]
  const cell = (name: string, v: string) => h('div', {}, h('span', { class: 'label' }, name), h('b', {}, v))
  return h('section', { class: 'panel stand-now', style: rank ? `--c:${rank.now.color}` : '' },
    h('header', {}, h('h3', { class: 'label' }, 'Your standing'), s && h('span', { class: 'serial' }, `Season ${s.n}${days > 0 ? `, ${days} ${days === 1 ? 'day' : 'days'} left` : ''}`)),
    h('div', { class: 'seg' }, ...(['squad', 'duel'] as const).map(k => h('button', { type: 'button', key: `queue:${k}`, class: k === which ? 'on' : '', onclick: () => app.pickQueue(k) }, QUEUES[k].name))),
    h('div', { class: 'is' }, badge(sr, 130), h('div', {}, h('b', { class: 'name' }, rank ? rankName(sr!, r!.place) : 'Placements'),
      rank ? h('p', {}, h('em', {}, thousands(sr!)), ' SR') : h('p', {}, me ? (played ? `${left} more ${left === 1 ? 'match' : 'matches'} until you get your division` : 'Five matches decide your division') : 'Sign up and play five matches to get your rank'),
      h('p', { class: 'crowd' }, crowd(app)))),
    rank ? h('div', { class: 'way-up' }, thirds(sr!), h('p', {}, rank.next ? `${thousands(rank.left)} to ${rank.next}` : r!.place ? `#${r!.place} on the leaderboard` : 'The highest division')) : fields(played, form(app.career, which, input, r?.played ?? 0)),
    list.length > 0 && h('div', { class: 'form' }, ...list.map(p => past(app, p))),
    r && r.played > 0 && h('div', { class: 'sums' }, cell('Win rate', rate(r, r.played)), cell('K/D', all?.matches ? per(all.kills, all.deaths) : '-'), cell('Best', r.top === null ? '-' : thousands(r.top))),
    facts.length > 0 && h('p', { class: 'fine' }, facts.join('. ') + '.'),
    app.input.using === 'pad' && h('button', { type: 'button', key: 'hand', class: 'plain', onclick: () => app.input.take('mouse') }, 'Use the mouse'),
    h('div', { class: 'pool' }, h('h3', { class: 'label' }, 'Map pool'), h('div', {}, ...PLAY_MAPS.map(m => h('figure', { style: picture(`map/${m}-s`) }, h('figcaption', {}, mapOf(m).name))))))
}
/** Who comes along: four places, and the ways to fill them. */
function squad(app: App) {
  const { lobby: l, me } = app, others = (l?.people ?? []).filter(p => p.id !== l!.you), leads = !l || l.host, many = others.length + 1
  // A friend's code, for whoever was told it instead of being sent the link.
  const code = h('input', { type: 'text', key: 'code', label: 'Party code of a friend', maxLength: CODE, placeholder: 'Code', autocomplete: 'off', autocapitalize: 'characters', oninput: () => { code.value = code.value.toUpperCase(); if (code.value.length === CODE) { app.join(code.value); code.value = '' } } })
  const mine = className(app.settings.classes.list[app.settings.classes.at]), lead = () => h('i', { class: 'lead' })
  const seats: HTMLElement[] = [
    h('button', { type: 'button', class: 'tag', key: 'mine', label: `${app.name || 'Guest'}, ${mine}. Your locker`, onclick: () => app.show('locker') }, others.length > 0 && leads && lead(), patch(app.settings.look.patch, 96), h('b', {}, app.name || 'Guest'), h('span', {}, others.length && leads ? 'Leader' : mine)),
    ...others.map(p => h('div', { class: `tag ${p.away ? 'away' : ''}` }, p.host && lead(), patch(p.look.patch, 96), h('b', {}, p.name), h('span', {}, p.away ? 'Away' : p.host ? 'Leader' : p.sr === null ? 'No rank yet' : rankName(p.sr)))),
  ]
  for (let i = many; i < (others.length ? 4 : 3); i++) seats.push(h('button', { type: 'button', class: 'tag open', key: i === many ? 'invite' : `invite${i}`, label: 'Invite friends', onclick: () => (me ? app.go('friends') : app.invite()) }, h('i', { class: 'plus' }, '+'), h('b', {}, 'Invite')))
  if (!others.length) seats.push(h('label', { class: 'tag open enter' }, code, h('b', {}, 'Join a friend')))
  return h('section', { class: 'panel squad' }, h('header', {}, h('h3', { class: 'label' }, `Squad ${many}/4`), h('span', { class: 'serial' }, l ? `Code ${l.code}` : me ? 'Up to four play ranked together' : '')), h('div', { class: 'tags' }, ...seats), app.mates.row(others.length < 3), app.mates.chat())
}

export function home(app: App): Page {
  const box = playbox(app), others = (app.lobby?.people.length ?? 1) - 1, count = h('span', { class: 'live', hidden: true })
  const say = () => { const n = app.net.modes.reduce((a, b) => a + b, 0); count.hidden = !n; write(count, `${n} playing`) }; say()
  const main = h('main', { class: 'front' }, h('div', { class: 'picks-of' }, box.root,
    way('Quick play', 'Unranked. Join and leave at any time', 'mode/quick', 24, () => app.show('play'), count),
    way('Private match', 'Scrims, map veto, casters and coaches', 'map/medina-s', 42, () => app.host()),
    way('Practice', 'The range, aim drills and any map alone', 'map/range-s', 34, () => app.show('practice')),
    way('Theater', 'Films of your ranked and private matches', 'map/drydock-s', 24, () => app.show('theater'))),
    app.settings.taught || (app.career?.played.length ?? 0) > 4 ? null : h('button', { type: 'button', class: 'lesson', key: 'lesson', onclick: () => app.lesson() }, h('u', {}, 'New'), 'First time here?', h('b', {}, 'The tutorial takes 90 seconds')))
  inTurn(main.firstElementChild as HTMLElement)
  return {
    shot: 'home',
    body: [top(app, 'Play'), main, h('aside', { class: 'beside up' }, stand(app), squad(app)),
      bar(app, [...(app.mates.called ? [['Join', 'y', 'KeyJ'] as Hint] : []), ...(others ? [['Leave party', 'x', 'KeyX'] as Hint] : [])], false, h('button', { type: 'button', class: 'plain', key: 'credits', onclick: () => app.show('credits') }, 'Credits'))],
    pad: b => { if (b === 'y') return app.mates.join(); if (b !== 'x' || !others) return false; app.part(); return true },
    key: code => { if (code === 'KeyJ') return app.mates.join(); if (code !== 'KeyX' || !others) return false; app.part(); return true },
    frame: () => { box.live(); say() },
  }
}
