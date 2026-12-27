/** A match without a rank: one press for whatever fills first, or for one mode. */
import type { App } from '../../app.ts'
import { mapOf, MODES, PLAY_MAPS, PLAY_MODES } from '../../../shared/modes.ts'
import { modeMark } from '../marks.ts'
import { h, img, write } from '../kit.ts'
import { bar, picture, top, type Page } from './page.ts'

export function play(app: App): Page {
  const line = h('p', { class: 'line' }), counts = [-1, ...PLAY_MODES].map(() => h('span', { hidden: true }))
  const say = () => counts.forEach((c, i) => { const n = i ? app.net.modes[PLAY_MODES[i - 1]] ?? 0 : app.net.modes.reduce((a, b) => a + b, 0); c.hidden = !n; write(c, `${n} playing`) })
  const tall = (name: string, about: string, pic: string, go: () => void, count: HTMLElement, mark: Node | null, cls = '') => h('button', { type: 'button', class: `tall ${cls}`, key: name, onclick: go, onfocus: () => write(line, about) }, h('i', { class: 'pic', style: picture(pic) }), mark && h('i', { class: 'mark' }, mark), h('div', { class: 'say' }, count, h('b', {}, name)))
  say()
  return {
    shot: 'side',
    body: [
      top(app, 'Quick play', 'Unranked. Controller and mouse play together, and you can leave at any time.'),
      h('div', { class: 'quick-page' },
        h('div', { class: 'talls up' }, tall('Any mode', 'The match that starts first. Modes and maps rotate.', 'mode/quick', () => app.quick(-1), counts[0], null, 'first wide'), ...PLAY_MODES.map((m, i) => tall(MODES[m].name, MODES[m].how, `mode/${m}`, () => app.quick(m), counts[i + 1], modeMark(m)))),
        line, h('div', { class: 'rotation' }, h('span', {}, 'Maps'), ...PLAY_MAPS.map(m => h('span', {}, img(`/ui/map/${m}-s.webp`), h('b', {}, mapOf(m).name))))),
      bar(app),
    ],
    frame: say,
  }
}
