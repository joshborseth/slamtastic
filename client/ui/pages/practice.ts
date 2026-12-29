/** Practice: what there is to get better at in the Range, how good one is, what others do, and every map to walk alone. */
import type { App } from '../../app.ts'
import { catless } from '../../../shared/classes.ts'
import { mapOf, PLAY_MAPS } from '../../../shared/modes.ts'
import { markOf, medalOf, MEDALS, shown, type Card } from '../../../shared/practice/drill.ts'
import { CARDS } from '../../../shared/practice/list.ts'
import type { PracticeBoard } from '../../../shared/record.ts'
import { GUN_NAMES } from '../../gfx/guns.ts'
import { bestOf, scoresOf } from '../../scores.ts'
import { save } from '../../settings.ts'
import { api } from '../api.ts'
import { button, h, tabs } from '../kit.ts'
import { medalMark } from '../medal.ts'
import { bar, inTurn, picture, top, type Page } from './page.ts'

/** The first so many of the list are run, the others shot. */
const RUN = CARDS.filter(c => !c.guns), SHOT = CARDS.filter(c => c.guns), ROWS = 8

/** How it went, oldest first: a line through every result, the medals as lines across, and the best of all marked. */
function graph(c: Card, gun: number) {
  const list = scoresOf(c, gun), W = 640, H = 190, L = 6, R = 128, T = 18, B = 18, fig = h('figure', { class: 'progress' })
  if (list.length < 2) { fig.append(h('p', { class: 'fine' }, list.length ? 'One result so far. After the second you see a graph.' : 'No result yet.')); return fig }
  const xs = list.map(s => s.x), best = bestOf(c, gun)!, medal = medalOf(c, best, gun), near = [1, 2, 3, 4].map(m => ({ m, x: markOf(c, m, gun) })).filter(q => Math.abs(q.m - medal) <= 1)
  const lo = Math.min(...xs, ...near.map(q => q.x)), hi = Math.max(...xs, ...near.map(q => q.x)), good = c.unit === '%', at = (v: number) => { const k = (v - lo) / Math.max(0.01, hi - lo); return T + (good ? 1 - k : k) * (H - T - B) }, px = (i: number) => L + (i / (xs.length - 1)) * (W - L - R)
  // Better is always up. Labels that would touch step apart.
  let last = -99; const lines = near.map(q => ({ ...q, y: at(q.x) })).sort((a, b) => a.y - b.y).map(q => { const say = Math.max(q.y + 5, last + 19); last = say; return `<path class="grid" d="M${L} ${q.y}H${W - R + 6}"/><text x="${W - R + 14}" y="${say}">${MEDALS[q.m]} ${shown(c, q.x)}</text>` })
  const top = xs.indexOf(best), box = h('div'); box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="The last ${xs.length} results">${lines.join('')}<path class="way" d="M${xs.map((x, i) => `${px(i).toFixed(1)} ${at(x).toFixed(1)}`).join('L')}"/>${xs.map((x, i) => `<circle class="${i === top ? 'best' : ''}" cx="${px(i).toFixed(1)}" cy="${at(x).toFixed(1)}" r="${i === top ? 6 : 3.4}"><title>${shown(c, x)}</title></circle>`).join('')}</svg>`
  fig.append(h('figcaption', {}, h('b', {}, `Last ${xs.length} results`), h('span', {}, 'Higher is better')), box); return fig
}
/** The best of everybody with this kind of input. */
function board(app: App, c: Card, gun: number) {
  const input = app.input.using, box = h('div', { class: 'runs' }), head = h('p', { class: 'label' }, `Leaderboard, ${input === 'pad' ? 'controller' : 'mouse'}`)
  const row = (n: number, name: string, x: number, me: boolean) => h('div', { class: me ? 'me' : '' }, h('span', {}, `${n}`), h('b', {}, name), h('em', {}, shown(c, x)))
  void api<PracticeBoard>(`runs?card=${c.id}&gun=${gun}&input=${input}`).then(({ rows, mine }) => {
    const me = app.me?.name, list = rows.slice(0, ROWS), far = mine?.place && mine.x !== null && mine.place > ROWS
    box.replaceChildren(head, ...(list.length ? list.map((r, i) => row(i + 1, r.name, r.x, r.name === me)) : [h('p', { class: 'fine' }, 'Nobody yet.')]), ...(far ? [row(mine.place!, me ?? '', mine.x!, true)] : []), ...(app.me ? [] : [h('p', { class: 'fine' }, 'With an account, your best results show here.')]))
  }, () => box.replaceChildren(head, h('p', { class: 'fine' }, 'The server cannot be reached right now.')))
  if (c.guns) { box.append(head); return box }
  // Who runs beside us: the first of this list, or we ourselves.
  const pick = tabs(['Your best', 'The best run'], +(app.settings.against === 'first'), i => { app.settings.against = i ? 'first' : 'best'; save(); [...pick.children].forEach((t, k) => { t.classList.toggle('on', k === i); t.ariaSelected = `${k === i}` }) })
  box.append(head); return h('div', {}, box, h('div', { class: 'against' }, h('span', {}, 'Race against'), pick))
}
export function practice(app: App): Page {
  const at = app.tab.practice ?? 0, gun = catless(app.settings.load).gun, side = h('section', { class: 'panel up card-of' }), here = app.game?.map.id === 'range'
  const show = (c: Card) => {
    app.tab.drill = CARDS.indexOf(c); const best = bestOf(c, gun), medal = best === null ? 0 : medalOf(c, best, gun)
    for (const t of tiles) t.classList.toggle('on', t.dataset.key === `drill:${c.id}`)
    side.replaceChildren(h('div', { class: 'what' }, medalMark(medal), h('div', {}, h('h3', {}, c.name), h('p', {}, c.line)), h('div', { class: 'best' }, h('b', {}, best === null ? '-' : shown(c, best)), h('span', {}, c.guns ? `Best, ${GUN_NAMES[gun]}` : 'Your best'))),
      h('div', { class: 'marks' }, ...[1, 2, 3, 4].map(m => h('div', { class: m <= medal ? 'done' : '' }, medalMark(m), h('b', {}, shown(c, markOf(c, m, gun))), h('span', {}, MEDALS[m])))),
      h('div', { class: 'two' }, graph(c, gun), board(app, c, gun)))
  }
  const tile = (c: Card) => { const best = bestOf(c, gun), t = h('button', { type: 'button', class: 'drill', key: `drill:${c.id}`, onclick: () => app.practice(c.id), onfocus: () => show(c) }, medalMark(best === null ? 0 : medalOf(c, best, gun)), h('b', {}, c.name), h('span', {}, best === null ? 'No result' : shown(c, best))); return t }
  const tiles = CARDS.map(tile), of = (l: readonly Card[]) => l.map(c => tiles[CARDS.indexOf(c)])
  const drills = () => { tiles[app.tab.drill ?? CARDS.indexOf(RUN[0])].classList.add('first'); show(CARDS[app.tab.drill ?? 0]); return h('div', { class: 'practice-page' }, inTurn(h('main', {}, h('h4', {}, 'Movement'), h('div', { class: 'drills' }, ...of(RUN)), h('h4', {}, 'Aim', h('span', {}, `with your ${GUN_NAMES[gun]}`)), h('div', { class: 'drills' }, ...of(SHOT)),
    h('div', { class: 'do' }, here ? null : button('Free practice', () => app.range()), button('Tutorial', () => app.lesson())))), side) }
  const maps = () => h('div', { class: 'walks' }, ...PLAY_MAPS.map((m, i) => h('button', { type: 'button', class: `walk ${i ? '' : 'first'}`, key: `walk:${m}`, style: picture(`map/${m}`), onclick: () => app.walk(m) }, h('b', {}, mapOf(m).name), h('span', {}, mapOf(m).place))), h('p', { class: 'fine' }, 'Alone, with no time limit. Hills and sites are marked, equipment never runs out, and you see where every throw will land.'))
  return {
    shot: 'side',
    body: [top(app, 'Practice', at ? 'Learn a map before you play it.' : 'Warm up before your first match.'), h('div', { class: 'practice' }, tabs(['Drills', 'Maps'], at, i => { app.tab.practice = i; app.fresh() }), at ? maps() : drills()), bar(app, [['Tabs', 'rb'], ...(at ? [] : [['Start', 'a', 'Enter'] as [string, 'a', string]])])],
  }
}
