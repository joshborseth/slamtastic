/** Tables of what was played: how often, how much of it won, and what was done there. */
import type { Profile } from './api.ts'
import { mapOf, modeCols, MODES } from '../../shared/modes.ts'
import { h } from './kit.ts'
import { modeMark } from './marks.ts'
import { thousands } from './ranks.ts'

export const share = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : '-')
/** A draw is neither won nor lost, so it is no part of the share of wins. */
export const rate = (r: { won: number; drawn: number }, played: number) => share(r.won, played - r.drawn)
export const wins = (r: { won: number; drawn: number; played: number }) => [r.won, r.played - r.won - r.drawn, ...(r.drawn ? [r.drawn] : [])].join('-')
export const per = (a: number, b: number) => (a / Math.max(1, b)).toFixed(2)
type Split = Profile['split'][number]
/** Several lines as one. */
const sum = (list: readonly Split[]) => list.reduce((o, s) => ({ matches: o.matches + s.matches, won: o.won + s.won, drawn: o.drawn + s.drawn, kills: o.kills + s.kills, deaths: o.deaths + s.deaths, damage: o.damage + s.damage, seconds: o.seconds + s.seconds, a: o.a + s.a, b: o.b + s.b }), { matches: 0, won: 0, drawn: 0, kills: 0, deaths: 0, damage: 0, seconds: 0, a: 0, b: 0 })
const place = (id: string) => mapOf(id)?.of ?? id
const head = (first: string, last: string) => h('tr', {}, ...[first, 'Played', 'Win rate', '', 'K/D', 'Damage per match', last].map(x => h('th', {}, x)))
const line = (name: string, list: readonly Split[], mark: HTMLElement | null, last: string) => { const t = sum(list); return h('tr', {}, h('td', {}, h('div', { class: 'of' }, mark, name)), h('td', {}, `${t.matches}`), h('td', {}, rate(t, t.matches)), h('td', { class: 'long' }, h('s', { class: 'meter half', style: `--at:${(100 * t.won) / Math.max(1, t.matches - t.drawn)}%` }, h('i'))), h('td', {}, per(t.kills, t.deaths)), h('td', {}, thousands(Math.round(t.damage / Math.max(1, t.matches)))), h('td', {}, last)) }
export function byMode(all: readonly Split[], modes: readonly number[]) {
  return h('table', { class: 'list' }, head('Mode', 'Objective per match'), ...modes.filter(m => all.some(s => s.mode === m)).map(m => {
    const list = all.filter(s => s.mode === m), t = sum(list), n = Math.max(1, t.matches), each = (x: number) => Math.round((x / n) * (m ? 10 : 1)) / (m ? 10 : 1)
    return line(MODES[m].name, list, modeMark(m), modeCols(m).map(c => { const v = c.value(each(t.a), each(t.b)); return `${m ? (+v).toFixed(1) : v} ${c.label.toLowerCase()}` }).join(', '))
  }))
}
export function byMap(all: readonly Split[]) {
  return h('table', { class: 'list' }, head('Map', 'Best mode'), ...[...new Set(all.map(s => place(s.map)))].map(id => {
    const list = all.filter(s => place(s.map) === id), won = (m: number) => { const t = sum(list.filter(s => s.mode === m)); return t.won / Math.max(1, t.matches - t.drawn) }, best = [...new Set(list.map(s => s.mode))].sort((a, b) => won(b) - won(a))[0]
    return line(mapOf(id)?.name ?? id, list, null, MODES[best].name)
  }))
}
