/** Where somebody stood after each ranked match, as one line over the divisions it went through. */
import { DIVISIONS, rankOf } from '../../shared/ranks.ts'
import { h, write } from './kit.ts'
import { thousands } from './ranks.ts'

const day = (at: number) => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })
/** Going over it says each point, and `open` is told which one was pressed. */
export function graph(list: readonly { sr: number; at: number; id: number }[], open: (id: number) => void) {
  const all = list.map(p => p.sr), low = Math.min(...all), high = Math.max(...all), room = Math.max(260, (high - low) * 0.18), from = Math.max(0, low - room), to = high + room
  const x = (i: number) => (list.length < 2 ? 50 : (i / (list.length - 1)) * 100), y = (sr: number) => 100 - ((sr - from) / (to - from)) * 100, line = all.map((sr, i) => `${x(i).toFixed(2)} ${y(sr).toFixed(2)}`).join('L')
  const plot = h('div', { class: 'plot' }), cross = h('i', { class: 'cross', hidden: true }), dot = h('i', { class: 'dot' }), tip = h('div', { class: 'tip', hidden: true }), head = h('b'), under = h('span'), best = all.lastIndexOf(high), last = list.length - 1
  tip.append(head, under)
  plot.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="fill" d="M${line}L100 100L0 100Z"/><path class="line" d="M${line}"/></svg>`
  // A hairline where each division begins that is in sight.
  for (const d of DIVISIONS) if (d.from > from && d.from < to) plot.append(h('div', { class: 'step', style: `top:${y(d.from)}%` }, h('span', {}, d.name)))
  const put = (e: HTMLElement, i: number) => { e.style.left = `${x(i)}%`; e.style.top = `${y(all[i])}%` }
  if (best !== last && high - all[last] > 60) { const b = h('div', { class: 'peak' }, `Best ${thousands(high)}`); put(b, best); b.classList.toggle('late', x(best) > 80); plot.append(b) }
  put(dot, last); plot.append(cross, dot, tip)
  let at = last
  const show = (i: number, on: boolean) => {
    at = i; cross.hidden = tip.hidden = !on; put(dot, i); cross.style.left = `${x(i)}%`; if (!on) return
    const step = i ? all[i] - all[i - 1] : 0; write(head, `${thousands(all[i])} SR`); write(under, `${rankOf(all[i]).name}${step ? `, ${step > 0 ? '+' : ''}${step}` : ''}, ${day(list[i].at)}`); put(tip, i); tip.classList.toggle('late', x(i) > 70)
  }
  const box = h('button', { type: 'button', class: 'graph', key: 'graph', label: `SR over ${list.length} matches, now ${thousands(all[last])}, best ${thousands(high)}`, onclick: () => { if (list[at].id) open(list[at].id) } }, plot, h('div', { class: 'foot' }, h('span', {}, day(list[0].at)), h('span', {}, `${list.length} ${list.length === 1 ? 'match' : 'matches'}`), h('span', {}, day(list[last].at))))
  box.addEventListener('pointermove', e => { const r = plot.getBoundingClientRect(); show(Math.max(0, Math.min(last, Math.round(((e.clientX - r.left) / r.width) * last))), true) })
  box.addEventListener('pointerleave', () => show(last, false))
  // With a controller or arrow keys one goes along it point by point.
  box.addEventListener('nudge', e => show(Math.max(0, Math.min(last, at + (e as CustomEvent).detail)), true)); box.addEventListener('blur', () => show(last, false))
  return box
}
