/** The one button everything is about. While a search is on, the search stands in its place, and after a match was left by accident the way back into it. */
import type { App } from '../app.ts'
import { MODES, QUEUES } from '../../shared/modes.ts'
import { button, h, write } from './kit.ts'
import { picture } from './pages/page.ts'
import { clock, found } from './queue.ts'

/** The first and largest thing on the list: its name, a line about it, and what a press does. */
function lead(title: string, line: string | HTMLElement, does: string, go: () => void, off = false) {
  return h('button', { type: 'button', class: 'pick big first', key: 'ranked', label: title, disabled: off, style: `${picture('mode/0')};--at:36%`, onclick: go }, h('div', {}, h('b', {}, title), typeof line === 'string' ? h('span', {}, line) : line), does && h('i', { class: 'go' }, does))
}
export function playbox(app: App): { root: HTMLElement; live: () => void } {
  const { queue: q, me } = app, which = app.settings.queue, line = h('span')
  if (q) {
    const time = h('b'), say = h('span'), seats = h('div', { class: 'seats' }, ...Array.from({ length: q.size }, () => h('i')))
    const live = () => {
      const q = app.queue; if (!q) return
      write(time, clock((performance.now() - q.since) / 1000)); write(say, found(app))
      ;[...seats.children].forEach((s, i) => s.classList.toggle('on', i < q.waiting))
    }
    live()
    return { root: h('div', { class: 'hunt' }, h('div', { class: 'top' }, h('b', { class: 'name' }, `Ranked ${QUEUES[q.queue].name}`), time), seats, h('div', { class: 'end' }, say, app.led ? null : button('Cancel', () => app.unqueue(), 'first'))), live }
  }
  const left = (until: number) => Math.max(0, (until - performance.now()) / 1000)
  if (left(app.wayBack) > 0) return { root: lead('Rejoin match', line, 'Rejoin', () => app.net.say({ t: 'back' })), live: () => { const s = left(app.wayBack); write(line, `Your team is a player short. ${clock(s)} left`); if (!s) app.fresh() } }
  if (left(app.shutOut) > 0) return { root: lead('Ranked play', line, '', () => {}, true), live: () => { const s = left(app.shutOut); write(line, `You left a match. Ranked opens again in ${clock(s)}`); if (!s) app.fresh() } }
  return { root: lead('Ranked play', app.led ? 'Your party leader starts the search' : me ? QUEUES[which].modes.map(m => MODES[m].name).join(', ') : 'Needs an account: just a name and a password', app.led ? '' : 'Find match', () => app.playRanked()), live: () => {} }
}
/** Which of the ranked queues is meant, and for which hands: each pair has a rank of its own. */
export function queues(app: App) {
  return h('div', { class: 'queues' }, ...(['squad', 'duel'] as const).map(k => h('button', { type: 'button', key: `queue:${k}`, class: k === app.settings.queue ? 'on' : '', onclick: () => app.pickQueue(k) }, QUEUES[k].name)), h('span', { class: 'crowd' }, crowd(app)), app.input.using === 'pad' ? h('button', { type: 'button', key: 'hand', class: 'plain', onclick: () => app.input.take('mouse') }, 'Use the mouse') : null)
}
/** Which queue that is and why, if the party holds this and that, and otherwise how many are in it right now. */
export const crowd = (app: App) => { const { queue } = app.settings, hand = app.hand(queue), n = app.net.queues?.[queue][hand] ?? 0; return (queue === 'squad' && app.why) || `${hand === 'pad' ? 'Controller' : 'Mouse and keyboard'}${n ? `, ${n} in ranked now` : ''}` }
