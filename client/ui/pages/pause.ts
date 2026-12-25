/** The match goes on behind this one: resume, change something, or leave. */
import type { App } from '../../app.ts'
import { modeCols, MODES, TEAMS, told } from '../../../shared/modes.ts'
import type { Look } from '../../../shared/look.ts'
import { patch } from '../card.ts'
import { classPick, mark } from '../classcard.ts'
import { h, write } from '../kit.ts'
import { bar, inTurn, top, type Page } from './page.ts'

type Line = { name: string; team: number; ours: boolean; me: boolean; away: boolean; kills: number; deaths: number; assists: number; score: number; objA?: number; objB?: number; look?: Look; best?: boolean }
/** Both sides with their numbers. */
export function scores(rows: Line[], mine: number, tally: [number, number] | null, mode = 3) {
  const extra = modeCols(mode)
  const side = (t: number) => { const list = rows.filter(r => r.team === t); return [h('h4', { class: t === mine ? '' : 'theirs' }, TEAMS[t].name, tally && h('em', {}, `${tally[t]}`)),
    ...(list.length ? list : []).map(r => h('div', { class: `line ${r.me ? 'me' : ''} ${r.away ? 'away' : ''}` }, h('div', {}, r.look ? patch(r.look.patch, 64) : null, h('span', {}, r.name), r.best && h('u', {}, 'MVP')), h('span', {}, `${r.score}`), ...extra.map(c => h('span', {}, c.value(r.objA ?? 0, r.objB ?? 0))), h('span', {}, `${r.kills}`), h('span', {}, `${r.deaths}`), h('span', {}, `${r.assists}`))), !list.length && h('div', { class: 'line' }, h('div', {}, h('span', {}, 'Nobody yet')))] }
  return h('div', { class: 'scores', style: `--cols:${4 + extra.length}` }, h('div', { class: 'line head' }, h('span', {}, ''), ...['Score', ...extra.map(c => c.label), 'Kills', 'Deaths', 'Assists'].map(x => h('span', {}, x))), ...side(mine), ...side(1 - mine))
}
export function pause(app: App): Page {
  const g = app.game
  if (!g) return { body: [] }
  const range = g.kind === 'range', line = h('p', { class: 'line' }), box = h('div')
  const nav = (name: string, about: string, go: () => void, cls = '') => h('button', { type: 'button', class: `nav ${cls}`, key: name, onclick: go, onfocus: () => { line.textContent = about } }, h('b', {}, name))
  const table = () => { if (!range) box.replaceChildren(scores(g.table().map(r => ({ ...r, look: g.who.find(w => w.name === r.name)?.look })), g.team, app.tally(), g.mode)) }
  const pick = classPick(app, i => { app.takeClass(i); mark(pick, i) }), when = h('span'), tell = () => write(when, `Counts ${app.counts}`)
  table(); tell(); let wait = 0
  return {
    body: [
      top(app, g.map.name, `${MODES[g.mode].name}. ${told(MODES[g.mode].how, g.mode, g.limit)}`),
      h('div', { class: 'pause-page' }, h('main', { class: 'home', style: 'padding:0' }, inTurn(h('nav', {}, nav('Resume', 'Back into it.', () => { app.full(); app.play() }, 'first'), nav('Settings', 'Controller, mouse, picture and sound.', () => app.show('settings')), nav('Leave', g.kind === 'ranked' ? 'Leaving a ranked match counts as a loss.' : 'Back to the menu.', () => app.quit()))), line),
        h('section', { class: 'panel up' }, box, h('h3', {}, 'Your class', when, h('button', { type: 'button', class: 'plain', key: 'build', onclick: () => app.show('locker') }, 'Change classes')), pick)),
      bar(app, [['Resume', 'start']]),
    ],
    key: code => { const b = pick.children[+(/^Digit([1-5])$/.exec(code)?.[1] ?? 0) - 1] as HTMLElement | undefined; b?.click(); b?.focus(); return !!b },
    frame: dt => { tell(); if ((wait += dt) > 0.5) { wait = 0; table() } },
  }
}
