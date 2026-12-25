/** After the match: who won, how you did, what it did to your rating, and what comes next. */
import type { App } from '../../app.ts'
import { mapOf, modeCols, MODES } from '../../../shared/modes.ts'
import { MEDALS, medalArt, type Medal } from '../../hud/icons.ts'
import { button, h } from '../kit.ts'
import { badge, progress } from '../ranks.ts'
import { bar, inTurn, picture, type Page } from './page.ts'
import { scores } from './pause.ts'

/** When the rating starts to move, how long it takes, and how long a new division waits after that. */
const START = 0.7, CLIMB = 1.2, NEW = 0.25
/** The rating as it was, on its way to what it is. A new division gets its own moment. */
function climb(rating: number, change: number) {
  const was = rating - change, from = progress(was), to = progress(rating), turned = from.now !== to.now
  const num = h('span', {}, `${was}`), name = h('b', {}, from.now.name), fill = h('i', { style: 'transition:none' }), meter = h('div', { class: 'meter' }, fill), left = h('p', { class: 'fine' }), face = h('div', { class: 'face' }, badge(was, 118))
  const box = h('div', { class: 'climb' }, face, h('div', {}, name, h('div', { class: 'num' }, num, h('em', { class: change >= 0 ? 'up' : 'down' }, `${change >= 0 ? '+' : ''}${change}`)), meter, left))
  let told = false
  const tell = (p: ReturnType<typeof progress>) => { box.style.setProperty('--c', p.now.color); name.textContent = p.now.name; left.textContent = p.next ? `${p.left} points to ${p.next.name}` : 'The top division' }
  tell(from)
  return { box, frame(t: number, turn: () => void) {
    const k = Math.min(1, Math.max(0, (t - START) / CLIMB)), e = 1 - (1 - k) ** 3, late = Math.min(1, Math.max(0, (t - START - CLIMB - NEW) / 0.7)), end = change >= 0 ? 1 : 0
    num.textContent = `${Math.round(was + change * e)}`
    fill.style.transform = `translateX(${100 * (!turned ? from.part + (to.part - from.part) * e : late === 0 ? from.part + (end - from.part) * e : (1 - end) + (to.part - (1 - end)) * (1 - (1 - late) ** 3)) - 100}%)`
    if (!told && k === 1 && (!turned || t > START + CLIMB + NEW)) { told = true; tell(to); if (turned) { face.replaceChildren(badge(rating, 118)); box.classList.add(change > 0 ? 'new' : 'lost'); name.textContent = change > 0 ? `Up to ${to.now.name}` : `Down to ${to.now.name}`; turn() } }
  } }
}

export function results(app: App): Page {
  const g = app.game, e = app.ended
  if (!g || !e) return { body: [] }
  const mine = g.team, won = e.winner === mine, even = e.winner > 1, rows = g.table(), me = rows.find(r => r.me), tally = app.tally() ?? [0, 0], story = app.story(), best = rows[0]?.score ? rows[0].seat : -1
  const n = (v: string | number, what: string) => h('div', {}, h('b', {}, `${v}`), h('span', {}, what)), part = (a: number, b: number) => `${Math.round((100 * a) / Math.max(1, b))}%`
  const sums = me ? [n(me.kills, 'Kills'), n(me.deaths, 'Deaths'), n(me.assists, 'Assists'), n(me.score, 'Score'), ...modeCols(g.mode).map(c => n(c.value(me.objA, me.objB), c.label)), ...(story?.shots ? [n(part(story.hits, story.shots), 'Hit'), n(part(story.heads, story.hits), 'To the head'), n(story.streak, 'Best streak'), n(`${Math.round(story.longest)} m`, 'Longest kill')] : [])] : []
  const r = e.result && climb(e.result.rating, e.result.change), ids = Object.keys(MEDALS) as Medal[]
  const medals = [...(story?.medals ?? [])].flatMap(([name, k]) => { const id = ids.find(x => MEDALS[x][0] === name); return id ? [{ id, k }] : [] }).sort((a, b) => MEDALS[b.id][2] - MEDALS[a.id][2] || b.k - a.k).slice(0, 10)
  const medal = ({ id, k }: { id: Medal; k: number }) => { const m = h('div'); m.innerHTML = medalArt(id); m.append(h('span', {}, MEDALS[id][0])); if (k > 1) m.append(h('em', {}, `${k}`)); return m }
  // What comes next, and how long that takes.
  const clock = h('b'), say = h('span'), then = e.then && mapOf(e.then.map), ready = button('Ready', () => { app.net.say({ t: 'ready' }); ready.classList.add('done') }, 'big first')
  const go = g.kind === 'ranked' ? button('Queue again', () => app.again(), 'big first') : ready
  let t = 0
  return {
    body: [
      h('header', { class: 'cap' }, h('div', { class: `outcome ${even ? 'even' : won ? '' : 'bad'}` }, h('h2', {}, even ? 'Draw' : won ? 'Victory' : 'Defeat'), h('div', { class: 'tally' }, `${tally[mine]}`, h('span', {}, ':'), `${tally[1 - mine]}`)), h('div', { class: 'aside' }, h('p', { style: 'border:0' }, `${MODES[g.mode].name}, ${g.map.name}`))),
      h('div', { class: 'results-page' },
        h('section', { class: 'panel up' }, scores(rows.map(x => ({ ...x, best: x.seat === best, look: g.who.find(w => w.seat === x.seat)?.look })), mine, null, g.mode)),
        inTurn(h('section', { class: 'yours' }, r?.box ?? null,
          sums.length ? h('div', { class: 'numbers', style: `--n:${sums.length > 5 ? Math.ceil(sums.length / 2) : sums.length}` }, ...sums) : null,
          medals.length ? h('div', { class: 'medal-row' }, ...medals.map(medal)) : h('p', { class: 'fine' }, 'No medals this time.')))),
      h('div', { class: 'under next up' }, then ? h('div', { class: 'then', style: picture(`map/${e.then!.map}-s`) }, h('span', {}, 'Next'), h('b', {}, `${MODES[e.then!.mode].name}, ${then.name}`)) : null, h('p', { class: 'when' }, clock, say), h('div', { class: 'pair' }, go, button('Leave', () => app.quit())), bar(app, [], false)),
    ],
    frame: dt => {
      t += dt; r?.frame(t, () => app.sound.play(e.result!.change > 0 ? 'medal3' : 'slow'))
      const left = Math.max(0, Math.ceil((e.until - performance.now()) / 1000)), [some, of] = e.ready
      clock.textContent = g.kind === 'ranked' || e.alone ? '' : `${left}`
      say.textContent = g.kind === 'ranked' ? 'The match is over. Take your time.' : some ? `${some} of ${of} ready` : g.kind === 'private' ? 'until everyone is back in the lobby' : 'until the next match'
    },
  }
}
