/** Choosing a match: one press for anything, or a mode, or the range. */
import type { App } from '../../app.ts'
import { mapOf, MODES, PLAY_MAPS } from '../../../shared/modes.ts'
import { modeMark } from '../marks.ts'
import { h, img } from '../kit.ts'
import { bar, picture, top, type Page } from './page.ts'

export function strip(name: string, about: string, pic: string, go: () => void, cls = '', mark?: Node, count?: HTMLElement) {
  return h('button', { type: 'button', class: `strip ${cls}`, key: name, onclick: go }, h('i', { class: 'pic', style: picture(pic) }), count, mark && h('i', { class: 'mark' }, mark), h('div', { class: 'say' }, h('h3', {}, name), h('p', {}, about)))
}
export function play(app: App): Page {
  const counts = [-1, 0, 1, 2].map(() => h('span', { class: 'pop', hidden: true })), say = () => counts.forEach((c, i) => { const n = i ? app.net.modes[i - 1] ?? 0 : app.net.modes.reduce((a, b) => a + b, 0); c.hidden = !n; c.textContent = `${n} playing` })
  say()
  return {
    shot: 'side',
    body: [
      top(app, 'Play', 'Controller and mouse together. Come and go as you like.'),
      h('div', { class: 'strips up' },
        strip('Quick play', 'Whatever fills first. Modes and maps take turns.', 'mode/quick', () => app.quick(-1), 'first hot', undefined, counts[0]),
        ...[0, 1, 2].map(i => strip(MODES[i].name, MODES[i].how, `mode/${i}`, () => app.quick(i), '', modeMark(i), counts[i + 1])),
        strip('Range', 'Alone with every gun, moving targets and walls to run on.', 'mode/3', () => app.range(), 'narrow', modeMark(3))),
      h('div', { class: 'under' }, h('div', { class: 'rotation' }, 'Maps in turn', ...PLAY_MAPS.map(m => h('span', {}, img(`/ui/map/${m}-s.webp`), h('b', {}, mapOf(m).name)))), bar(app)),
    ],
    frame: say,
  }
}
