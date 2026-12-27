/** The first page: where you stand, one button that puts you in a ranked match, and your people beside you. */
import type { App } from '../../app.ts'
import { className } from '../../../shared/classes.ts'
import { MODES } from '../../../shared/modes.ts'
import { CODE } from '../../../shared/net.ts'
import { FIRST_WIN, rankName } from '../../../shared/ranks.ts'
import { GUN_NAMES } from '../../gfx/guns.ts'
import type { Played } from '../api.ts'
import { button, h } from '../kit.ts'
import { playbox, queues } from '../playbox.ts'
import { badge, form, outcome, standing } from '../ranks.ts'
import { bar, inTurn, top, type Hint, type Page } from './page.ts'

/** One match as a letter and what it gave. */
export const past = (app: App, p: Played) => h('button', { type: 'button', class: `past ${outcome({ won: p.won }).toLowerCase()}`, key: `past:${p.at}`, label: `${outcome(p)}, ${MODES[p.mode]?.name}`, onclick: () => (p.id ? app.openGame(p.id) : app.go('career')) },
  h('b', {}, outcome(p)[0]), h('span', {}, MODES[p.mode]?.short ?? ''), h('em', {}, p.change === null ? '' : `${p.change > 0 ? '+' : ''}${p.change}`))

export function home(app: App): Page {
  const { lobby: l, me } = app, which = app.settings.queue, input = app.hand(which), r = app.rating(which), box = playbox(app)
  const list = (app.career?.played ?? []).filter(p => p.kind === 'ranked' && p.queue === which && p.input === input).slice(0, 5), run = r?.streak ?? 0
  const facts = [run > 1 && `${run} wins in a row`, run < -1 && `${-run} losses in a row`, r?.sr != null && r.first && `Your first win today gives ${FIRST_WIN} SR more`, r?.sr != null && r.spare && 'If you lose your first match today, it costs no SR'].filter(x => !!x) as string[]
  const main = h('main', { class: 'front' },
    queues(app), standing(r, { form: form(app.career, which, input, r?.played ?? 0), note: me ? undefined : 'Sign up and play five placement matches to get your rank.' }), box.root,
    h('div', { class: 'ways' }, button('Quick play', () => app.show('play')), button('Private match', () => app.host()), button('Practice', () => app.show('practice')), button('Theater', () => app.show('theater'))),
    list.length ? h('div', { class: 'pasts' }, ...list.map(p => past(app, p))) : null,
    facts.length ? h('p', { class: 'fine' }, facts.join('. ') + '.') : null,
    app.settings.taught || (app.career?.played.length ?? 0) > 4 ? null : h('button', { type: 'button', class: 'plain new', key: 'lesson', onclick: () => app.lesson() }, 'New here? The tutorial takes 90 seconds'))
  // A friend's code, for whoever was told it instead of being sent the link.
  const code = h('input', { type: 'text', key: 'code', label: 'Party code of a friend', maxLength: CODE, placeholder: 'Party code', autocomplete: 'off', autocapitalize: 'characters', oninput: () => { code.value = code.value.toUpperCase(); if (code.value.length === CODE) { app.join(code.value); code.value = '' } } }), enter = h('label', { class: 'mate open enter' }, h('b', {}, 'Join a friend'), code)
  const others = (l?.people ?? []).filter(p => p.id !== l!.you), leads = !l || l.host
  const party = h('section', { class: `party up` },
    h('button', { type: 'button', class: 'mate me', key: 'mine', onclick: () => app.show('locker') }, h('b', {}, app.name || 'Guest'), h('span', {}, className(app.settings.classes.list[app.settings.classes.at])), l && leads && others.length ? h('u', {}, 'Leader') : null, me ? badge(r?.sr ?? null, 60) : null),
    ...others.map(p => h('div', { class: `mate ${p.away ? 'away' : ''}` }, h('b', {}, p.name), h('span', {}, p.away ? 'Away' : `${p.sr === null ? 'No rank yet' : rankName(p.sr)}, ${GUN_NAMES[p.gun]}`), p.host ? h('u', {}, 'Leader') : null, badge(p.sr, 60))),
    others.length < 3 ? h('button', { type: 'button', class: 'mate open', key: 'invite', onclick: () => (me ? app.go('friends') : app.invite()) }, h('b', {}, l && others.length ? 'Invite' : 'Invite friends'), h('span', {}, l ? `Code ${l.code}` : 'Up to four play ranked together')) : null,
    others.length ? null : enter, app.mates.row(others.length < 3))
  return {
    shot: 'home',
    body: [top(app, 'Play'), inTurn(main), app.mates.chat(), party,
      bar(app, [...(app.mates.called ? [['Join', 'y', 'KeyJ'] as Hint] : []), ...(others.length ? [['Leave party', 'x', 'KeyX'] as Hint] : [])], false, h('button', { type: 'button', class: 'plain', key: 'credits', onclick: () => app.show('credits') }, 'Credits'))],
    pad: b => { if (b === 'y') return app.mates.join(); if (b !== 'x' || !others.length) return false; app.part(); return true },
    key: code => { if (code === 'KeyJ') return app.mates.join(); if (code !== 'KeyX' || !others.length) return false; app.part(); return true },
    frame: box.live,
  }
}
