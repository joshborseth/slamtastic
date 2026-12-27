/** Every ranked and private match one has played, to look at again from anywhere. */
import type { FilmCard } from '../../../shared/film.ts'
import { mapOf, MODES, TEAMS } from '../../../shared/modes.ts'
import type { App } from '../../app.ts'
import { api } from '../api.ts'
import { matchMap } from '../../caster/matchmap.ts'
import { shelf } from '../../caster/shelf.ts'
import { begin, button, empty, h, later } from '../kit.ts'
import { needsAccount } from './account.ts'
import { KINDS } from './career.ts'
import { bar, inTurn, picture, top, type Page } from './page.ts'

let films: FilmCard[] | null = null
const when = (at: number) => { const d = new Date(at), m = Math.round((Date.now() - at) / 60000); return m < 60 ? `${Math.max(1, m)} min ago` : m < 24 * 60 ? `${Math.floor(m / 60)} h ago` : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) }
const long = (s: number) => `${Math.floor(s / 60)}:${`${Math.floor(s % 60)}`.padStart(2, '0')}`
/** Our own side comes first, whichever that was, and for whoever only watched the one they saw first. */
const first = (f: FilmCard) => (f.team === 0 || f.team === 1 ? f.team : f.front ?? 0), score = (f: FilmCard) => (first(f) ? [f.score[1], f.score[0]] : f.score), how = (f: FilmCard) => (f.team === undefined || f.team < 0 || f.team > 1 ? '' : f.winner === f.team ? 'won' : f.winner < 2 ? 'lost' : '')
export function theater(app: App): Page {
  const list = h('div', { class: 'scroll' }), more = h('div', { class: 'film-more scroll' }); let shown = ''
  const tell = (f: FilmCard) => {
    if (shown === f.id) return; shown = f.id; const map = h('div', { class: 'map-of' }); const s = score(f), mine = first(f)
    more.replaceChildren(h('div', { class: 'pic', style: picture(`map/${f.map}`) }, h('div', {}, h('h3', {}, mapOf(f.map)?.name ?? f.map), h('p', {}, `${MODES[f.mode]?.name ?? ''}, ${KINDS[f.kind] ?? ''}, ${long(f.seconds)}`)), h('em', {}, h('span', {}, `${s[0]}`), ' ', h('span', {}, `${s[1]}`)), button('Watch the film', () => void app.watch(f.id), 'big')),
      h('div', { class: 'both' }, ...[mine, 1 - mine].map(t => h('div', {}, h('h4', {}, (f.teams ?? TEAMS)[t].name), ...f.who.filter(w => w.team === t).sort((a, b) => b.kills - a.kills).map(w => h('p', {}, w.name, h('b', {}, `${w.kills} / ${w.deaths}`)))))),
      map)
    // Whoever runs down the list does not want all of them.
    later('film map', () => { if (shown === f.id && map.isConnected) map.replaceChildren(matchMap(f.id, { mine, open: (s, seat) => void app.watch(f.id, s, seat) })) }, 350)
  }
  const fill = () => {
    if (!films) { list.replaceChildren(h('p', { class: 'fine' }, 'Loading')); return }
    if (!films.length) { list.replaceChildren(app.me ? empty('No films yet', 'Every ranked and private match is filmed. Play one and it shows up here.', button('Ranked', () => app.show('ranked'), 'big first')) : needsAccount(app, 'Every ranked and private match is filmed. With an account you find yours here on any computer.')); return }
    list.replaceChildren(...films.map((f, i) => { const s = score(f), e = h('button', { type: 'button', class: `film ${how(f)} ${i ? '' : 'first'}`, key: f.id, onclick: () => void app.watch(f.id), onfocus: () => tell(f) }, h('i', { style: picture(`map/${f.map}-s`) }), h('div', {}, h('b', {}, mapOf(f.map)?.name ?? f.map), h('span', {}, `${MODES[f.mode]?.name ?? ''}, ${when(f.at)}`)), h('em', {}, `${s[0]}`, h('u', {}, ':'), `${s[1]}`)); e.onpointerenter = () => tell(f); return e })); inTurn(list); tell(films[0])
  }
  fill(); void api<FilmCard[]>(`films?ids=${shelf().join()}`).then(l => { films = l; if (app.at !== 'theater') return; fill(); if (!document.activeElement?.closest('.films')) begin(list) }).catch(() => { films ??= []; fill() })
  return { shot: 'side', body: [top(app, 'Theater', 'Films of your ranked and private matches.'), h('div', { class: 'films' }, list, more), bar(app)] }
}
