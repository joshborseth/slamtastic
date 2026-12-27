/** Where somebody stands, drawn: the badge of a division, and the block with everything about it. */
import { DIVISIONS, divisionAt, PLACEMENTS, rankName, rankOf } from '../../shared/ranks.ts'
import type { Input, Queue } from '../../shared/net.ts'
import type { Profile, Rating } from './api.ts'
import { drawBadge, inkOf } from './badges.ts'
import { h } from './kit.ts'

/** The browser's own way loads its tables first, 10 ms in the middle of a match. */
export const thousands = (n: number) => `${Math.round(n)}`.replace(/\B(?=(\d{3})+$)/g, ',')
/** The badge of an SR, or a raw plate for someone without one. */
export function badge(sr: number | null, size: number) {
  const i = sr === null ? -1 : divisionAt(sr), c = h('div', { class: 'badge', role: 'img', label: sr === null ? 'No division yet' : DIVISIONS[i].name, style: `--c:${inkOf(i)}` }, drawBadge(i, size * 2))
  return c
}
/** How far through the division: three fields, one for each third of it. The highest has one long one. */
export function thirds(sr: number) {
  const r = rankOf(sr); return h('div', { class: `thirds ${r.next ? '' : 'whole'}` }, ...(r.next ? [0, 1, 2] : [0]).map(i => h('i', { style: `--at:${r.next ? (i < r.tier ? 100 : i > r.tier ? 0 : r.part * 100) : 100}%` })))
}
/** The five matches before there is a division: won, lost, or still to come. `form` is what became of them, oldest first. */
export function fields(played: number, form: readonly number[] = []) {
  return h('div', { class: 'fields' }, ...Array.from({ length: PLACEMENTS }, (_, i) => { const w = form[i]; return h('i', { class: i < played ? (w === 1 ? 'won' : w === 0 ? 'lost' : 'done') : i === played ? 'now' : '' }, i < played ? (w === 1 ? 'W' : w === 0 ? 'L' : w === 0.5 ? 'D' : '') : `${i + 1}`) }))
}
/** What a match of somebody's history was for them, in a word. */
export const outcome = (p: { won: number; left?: number }) => (p.left ? 'Left' : p.won === 1 ? 'Won' : p.won ? 'Draw' : 'Lost')
/** What became of the last `n` ranked matches in this queue, oldest first: 1 won, 0 lost, 0.5 a draw, -1 for those the page of somebody no longer goes back to. `but` leaves out the match with that number. */
export function form(c: Pick<Profile, 'played'> | null, queue: Queue, input: Input, n: number, but = 0) {
  const l = (c?.played ?? []).filter(p => p.kind === 'ranked' && p.queue === queue && p.input === input && p.id !== but).slice(0, n).map(p => p.won).reverse()
  return [...Array<number>(n - l.length).fill(-1), ...l]
}
/** All about one queue: the badge, the division, the number, and what is missing to the next third. `note` is said instead to whoever has no account. */
export function standing(r: Rating | null, o: { form?: readonly number[]; note?: string } = {}) {
  const sr = r?.sr ?? null
  if (sr === null) {
    const played = Math.min(r?.played ?? 0, PLACEMENTS), left = PLACEMENTS - played
    return h('section', { class: 'standing' }, badge(null, 160), h('div', {}, h('h3', {}, 'Placements'), fields(played, o.form), h('p', { class: 'fine' }, o.note ?? (played ? `${left} more ${left === 1 ? 'match' : 'matches'} until you get your division.` : 'Five matches decide your division.'))))
  }
  const rank = rankOf(sr)
  return h('section', { class: 'standing', style: `--c:${rank.now.color}` }, badge(sr, 160), h('div', {}, h('h3', {}, rankName(sr, r!.place)), h('p', { class: 'sr' }, thousands(sr), h('small', {}, 'SR')), thirds(sr), h('p', { class: 'fine' }, rank.next ? `${thousands(rank.left)} to ${rank.next}` : r!.place ? `#${r!.place} on the leaderboard` : 'The highest division')))
}
