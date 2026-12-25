/** Ranked: two queues, one for each kind of hand, and where you stand. */
import type { App } from '../../app.ts'
import { api, type Ranking } from '../api.ts'
import { DIVISIONS, QUEUES } from '../../../shared/modes.ts'
import type { Queue } from '../../../shared/net.ts'
import { button, h } from '../kit.ts'
import { badge, progress } from '../ranks.ts'
import { bar, inTurn, top, type Page } from './page.ts'
import { strip } from './play.ts'

export function ranked(app: App): Page {
  const input = app.input.using, pad = input === 'pad', mine = (q: Queue) => app.me?.ratings.find(r => r.queue === q && r.input === input), side = h('div', { class: 'up' }), leaders = h('div', { class: 'first3' }), boards = new Map<Queue, Promise<Ranking>>()
  /** The three on top of this queue, or nothing while there is nobody. */
  const lead = async (q: Queue) => {
    const rows = await (boards.get(q) ?? boards.set(q, api<Ranking>(`board?queue=${q}&input=${input}`).catch(() => [])).get(q)!)
    if (shown === q) leaders.replaceChildren(...rows.length ? [h('p', { class: 'label' }, 'On top now', h('button', { type: 'button', class: 'plain', key: 'board', onclick: () => { app.board.queue = q; app.board.input = input; app.tab.career = 1; app.show('career') } }, 'Leaderboard')),
      ...rows.slice(0, 3).map((r, i) => h('div', { class: `rank ${r.name === app.me?.name ? 'me' : ''}` }, h('span', {}, `${i + 1}`), badge(r.rating, 40), h('b', {}, r.name), h('b', {}, `${Math.round(r.rating)}`)))] : [])
  }
  let shown: Queue = 'duel'
  const stand = (q: Queue) => {
    const r = mine(q), p = r && progress(r.rating)
    shown = q; void lead(q)
    side.replaceChildren(
      h('div', { class: 'standing', style: p ? `--c:${p.now.color}` : '' }, badge(r ? r.rating : null, 176),
        h('div', {}, h('p', { class: 'label' }, `${QUEUES[q].name}, ${pad ? 'controller' : 'mouse'}`), h('h3', {}, p ? p.now.name : 'Unranked'),
          h('p', { class: 'num' }, r ? `${Math.round(r.rating)}` : 'Your first match sets it', r ? h('span', {}, `${r.won} won of ${r.played}, best ${Math.round(r.best)}`) : ''),
          h('div', { class: 'meter', style: `--at:${(p?.part ?? 0) * 100}%;margin:.9em 0 .5em` }, h('i')), h('p', { class: 'fine' }, p ? (p.next ? `${p.left} points to ${p.next.name}` : 'The top division') : 'Everyone starts at 1000.'))),
      h('div', { class: 'ladder' }, ...DIVISIONS.map(d => h('div', { class: p?.now === d ? 'now' : '' }, badge(d.from || 1, 72), h('b', {}, d.name), d.from ? `${d.from}` : 'Start'))), leaders)
  }
  if (!app.me) return {
    shot: 'side',
    body: [top(app, 'Ranked'), h('div', { class: 'account-page' }, h('div', { style: 'display:grid;gap:1.6em;justify-items:start' }, h('div', { class: 'empty', style: 'padding:0' }, h('h3', {}, 'You need an account'), h('p', {}, 'Ranked keeps a rating, so it has to know you. A name and a password is all it takes.')), button('Log in or sign up', () => app.show('account'), 'big first')),
      h('div', { class: 'ladder', style: 'margin:0;grid-template-columns:repeat(3,1fr)' }, ...DIVISIONS.map(d => h('div', { style: 'opacity:1' }, badge(d.from || 1, 72), h('b', {}, d.name), d.from ? `${d.from}` : 'Start')))), bar(app)],
  }
  stand('duel')
  const queue = (q: Queue, pic: string, cls = '') => { const s = strip(QUEUES[q].name, QUEUES[q].line, pic, () => app.queueUp(q), cls); s.addEventListener('focus', () => stand(q)); return s }
  return {
    shot: 'side',
    body: [
      top(app, 'Ranked', pad ? 'Controller queue. You only meet controllers. Touch the mouse to change queues.' : 'Mouse queue. You only meet mice. Press a controller button to change queues.'),
      h('div', { class: 'ranked-page' }, h('div', { class: 'strips' }, queue('duel', 'mode/duel', 'first'), queue('squad', 'mode/squad')), side),
      h('div', { class: 'under' }, h('p', { class: 'fine', style: 'padding:1vh 0' }, 'Leaving a ranked match counts as a loss.'), bar(app)),
    ],
  }
}
export function queued(app: App): Page {
  const q = app.queue, since = h('div', { class: 'time' }, '0:00')
  if (!q) return { body: [] }
  const size = QUEUES[q.queue].size
  return {
    shot: 'home',
    body: [h('div'), inTurn(h('section', { class: 'wait' }, h('p', { class: 'label' }, q.input === 'pad' ? 'Controller queue' : 'Mouse queue'), h('h2', {}, `Ranked ${QUEUES[q.queue].name}`), since,
      h('div', { class: 'seats' }, ...Array.from({ length: size }, (_, i) => h('i', { class: i < q.waiting ? 'on' : i === q.waiting ? 'next' : '' }))), h('p', {}, `${Math.min(q.waiting, size)} of ${size} found. The search widens as you wait.`), button('Cancel', () => app.back(), 'first'))), bar(app)],
    frame: () => { const s = Math.max(0, Math.floor((Date.now() - q.since) / 1000)); since.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` },
  }
}
