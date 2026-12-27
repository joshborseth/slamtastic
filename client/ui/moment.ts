/** A new division gets the whole screen for a moment. Any press, or a few seconds, and it is over. */
import type { App } from '../app.ts'
import { rankOf } from '../../shared/ranks.ts'
import { h } from './kit.ts'
import { cut } from './pages/page.ts'
import { badge } from './ranks.ts'

const LONG = 4200
export function moment(app: App, title: string, sr: number, more = '') {
  const r = rankOf(sr), box = h('div', { class: 'moment', role: 'status', style: `--c:${r.now.color}` }, h('i', { class: 'ray' }), h('div', { class: 'stamp' }, badge(sr, 260)), h('p', {}, title), h('h2', {}, cut(r.now.name)), more && h('p', {}, more))
  const go = (e?: Event) => { if (e instanceof KeyboardEvent) { e.preventDefault(); e.stopPropagation() } removeEventListener('keydown', go, true); app.cover = null; box.classList.add('over'); setTimeout(() => box.remove(), 350) }
  box.addEventListener('pointerdown', go); addEventListener('keydown', go, true); app.cover = go; setTimeout(() => { if (app.cover === go) go() }, LONG)
  document.body.append(box); app.sound.play('medal3'); return { root: box, go }
}
