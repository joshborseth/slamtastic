/** The match goes on behind this one: resume, change something, or leave. */
import type { App } from '../../app.ts'
import { MODES, told } from '../../../shared/modes.ts'
import type { Place } from '../../../shared/practice/bench.ts'
import { classPick, mark } from '../classcard.ts'
import { Yard } from '../../match/yard.ts'
import { COACH_KEYS, FILM_KEYS, KEYS, PAD_COACH, PAD_FILM, PAD_KEYS } from '../../caster/show/calls.ts'
import { padGlyph } from '../glyphs.ts'
import { button, h, write } from '../kit.ts'
import { pieces } from '../bybit.ts'
import { Scores } from '../scores.ts'
import { bar, inTurn, top, type Page } from './page.ts'

export function pause(app: App): Page {
  const g = app.game
  if (!g) return { body: [] }
  // While the match stands still, going on with it and closing this page are two things.
  const range = g.kind === 'range', box = h('div'), close = g.still ? 'Close menu' : 'Resume'
  // It is looked at twice a second.
  const all = new Scores(), table = () => { if (!range) all.show(g.table(), g.team, app.tally(), g.mode, g.teams) }; if (!range) box.append(all.root)
  const pick = classPick(app, i => { app.takeClass(i); mark(pick, i) }), when = h('span'), tell = () => write(when, `Changes count ${app.counts}`)
  const go = (key: string, name: string, at: Place, cls = '') => h('button', { type: 'button', class: cls, key: `go:${key}`, onclick: () => { app.play(); g.trainer!.go(at) } }, name), goes = g.trainer?.places ?? [], ways = g.trainer?.lineups.ways ?? []
  // Throws by where they go: one button for each, in the colour its ring has on the ground.
  const onto = new Map<string, HTMLElement[]>(); ways.forEach(([name, at, did], i) => { const [, to] = name.split(' onto '), l = onto.get(to) ?? []; l.push(go(`throw${i}`, `${l.length + 1}`, at, did === 3 ? 'lethal' : 'tac')); onto.set(to, l) })
  if (goes.length) box.replaceChildren(h('h3', {}, 'Go to'), h('div', { class: 'goes' }, ...goes.map(([name, at]) => go(name, name, at))), ...(onto.size ? [h('h3', {}, 'Throws', h('span', {}, 'Orange: lethal. Blue: tactical.')), h('div', { class: 'throws' }, ...[...onto].map(([to, l]) => h('div', {}, h('b', {}, to), h('div', { class: 'goes' }, ...l))))] : []))
  // Whoever watches has no class, but many keys.
  const film = g.kind === 'film', keys = g.booth && h('div', { class: 'watch-keys' }, ...(app.input.using === 'pad'
    ? [...(g.coach ? PAD_COACH : PAD_KEYS), ...(film ? PAD_FILM : [])].map(([l, t]) => h('p', {}, h('span', {}, ...l.map(padGlyph)), t)) : [...(g.coach ? COACH_KEYS : KEYS), ...(film ? FILM_KEYS : [])].map(([k, t]) => h('p', {}, h('b', {}, k), t))))
  const panel = h('section', { class: 'panel up' }, box, ...(keys ? [h('h3', {}, 'Controls'), keys] : [h('h3', {}, 'Your class', when, h('button', { type: 'button', class: 'plain', key: 'build', onclick: () => app.show('classes') }, 'Change classes')), pick]))
  table(); tell(); let wait = 0
  return {
    late: [[panel], ...pieces(pick, 0, 2)],
    body: [
      top(app, g.map.name, range && !(g.trainer instanceof Yard) ? 'You are alone here. Sites, hills and throws are marked.' : `${MODES[g.meant].name}. ${told(MODES[g.meant].how, g.meant, g.limit)}`),
      h('div', { class: 'pause-page' }, inTurn(h('nav', { class: 'stack' }, button(close, () => { app.full(); app.play() }, 'big first'), range ? button('Practice', () => app.show('practice')) : null, button('Settings', () => app.show('settings')), app.me && !range && g.kind !== 'film' ? button('Friends', () => app.show('friends')) : null,
        // Of those who watch only the host can stop it.
        g.kind === 'private' && (g.me >= 0 || app.lobby?.host) ? button(g.still ? 'Resume the match' : 'Pause the match', () => { app.net.say({ t: 'pause', on: !g.still }); app.play() }) : null, g.kind === 'private' && app.lobby?.host ? button('End the match', () => app.net.say({ t: 'stop' })) : null,
        button('Leave', () => app.quit()), g.kind === 'ranked' ? h('p', { class: 'fine' }, `Leaving a ranked match ${app.price(g.who.length > 2 ? 'squad' : 'duel')}, and you have to wait before the next one.`) : null)),
        panel),
      bar(app, [[close, 'start']]),
    ],
    key: code => { if (keys) return false; const b = pick.children[+(/^Digit([1-5])$/.exec(code)?.[1] ?? 0) - 1] as HTMLElement | undefined; b?.click(); b?.focus(); return !!b },
    frame: dt => { tell(); if ((wait += dt) > 0.5) { wait = 0; table() } },
  }
}
