/** Where somebody stands in ranked. Behind it is a hidden rating that finds even matches. What people see and climb is SR: it moves a little faster toward where the rating says they belong,
 *  gives something for a run of wins, and spares those who are not to blame. */
import type { Queue } from './net.ts'

export const DIVISIONS = [
  { name: 'Iron', from: 0, color: '#8d8f94' }, { name: 'Steel', from: 900, color: '#a9c0cf' }, { name: 'Cobalt', from: 2100, color: '#4f86ff' }, { name: 'Titanium', from: 3600, color: '#d9dde2' },
  { name: 'Osmium', from: 5400, color: '#8f6bff' }, { name: 'Iridium', from: 7500, color: '#2fe6c0' }, { name: 'Slammer', from: 10000, color: '#ffe11a' },
] as const
/** How many matches it takes before there is an SR at all, how many people the very top has, and how many losses are free in a division one is new to. */
export const PLACEMENTS = 5, TOP = 250, SHIELDS = 3
const TIERS = ['I', 'II', 'III'], LAST = DIVISIONS.length - 1
export const divisionAt = (sr: number) => DIVISIONS.findLastIndex(d => sr >= d.from)
/** The division, the third of it, and how far that is from the next one. The highest has no thirds. */
export function rankOf(sr: number) {
  const at = divisionAt(sr), now = DIVISIONS[at], next = DIVISIONS[at + 1]
  if (!next) return { at, now, tier: -1, name: now.name, next: null, part: 1, left: 0 }
  const third = (next.from - now.from) / 3, tier = Math.min(2, Math.floor((sr - now.from) / third)), end = now.from + third * (tier + 1)
  return { at, now, tier, name: `${now.name} ${TIERS[tier]}`, next: tier < 2 ? `${now.name} ${TIERS[tier + 1]}` : at + 1 === LAST ? next.name : `${next.name} ${TIERS[0]}`, part: (sr - (end - third)) / third, left: Math.ceil(end - sr) }
}
/** `place` is the place on the leaderboard, from 1. */
export const rankName = (sr: number, place = 0) => (divisionAt(sr) === LAST && place > 0 && place <= TOP ? `Top ${TOP}, #${place}` : rankOf(sr).name)

/** The SR somebody with this rating belongs at. Far above the middle ratings lie further and further apart, so there it bends upward: along a straight line nobody would ever see the last two divisions. */
export const fair = (rating: number) => Math.max(0, Math.round(1800 + (rating - 1000) * 8 + Math.max(0, rating - 1200) ** 2 / 40))
/** What a change of SR is made of. '' is the match itself. */
export type Note = '' | 'again' | 'new' | 'day' | 'short' | 'streak' | 'first' | 'left'
/** Why a win gave more or less than usual, or a loss took it: how strong the others were, or where one plays against where one stands. */
export type Why = 'strong' | 'weak' | 'above' | 'below'
export const WHYS: Record<Why, [won: string, lost: string]> = {
  strong: ['Win as the underdog', 'Loss as the underdog'], weak: ['Win as the favorite', 'Loss as the favorite'],
  above: ['Win, worth more: you play above your rank', 'Loss, costs less: you play above your rank'], below: ['Win, worth less: your rank is ahead of your results', 'Loss, costs more: your rank is ahead of your results'],
}
export type Part = { note: Note; change: number; why?: Why }
export const NOTES: Record<Note, string> = { '': '', again: 'You have played each other too often today. No SR for this match.', new: 'New division: your first losses cost no SR.', day: 'A loss in your first match of the day costs no SR.', short: 'Your team was a player short. No SR lost.', streak: 'Win streak bonus.', first: 'First win of the day.', left: 'You left the match.' }
/** What the first win of a day brings on top, and the highest SR one can be placed at who has no season behind them. */
export const FIRST_WIN = 15, PLACED_AT_MOST = 5000
/** How long a day is in ms, and how many matches in one the same people can play against each other for SR. Without an end to it two accounts could hand each other wins for as long as they like. High enough for an evening among friends. */
export const DAY = 86400e3, ENOUGH: Record<Queue, number> = { duel: 5, squad: 8 }
/** The hour (UTC) at which a new day begins in ranked: the middle of the night in America and before noon in Europe, so that no evening is cut in two. */
export const DAWN = 10
/** The day something belongs to, and when that day began. */
export const dayOf = (at: number) => new Date(at - DAWN * 3600e3).toISOString().slice(0, 10), dayStart = (at: number) => at - ((at - DAWN * 3600e3) % DAY)
/** What people are worth together. The best of them counts for more than the others, or somebody good would only have to bring new accounts along to be put against beginners. */
export const strength = (ratings: readonly number[]) => (ratings.reduce((a, b) => a + b, 0) / ratings.length + Math.max(...ratings)) / 2
/** The least a win is worth. Against somebody who had no chance it is next to nothing, or beating the same weak players would lead to the top. */
const least = (hope: number) => Math.max(1, Math.min(15, Math.round(100 * (1 - hope))))
/** The most a loss takes. Nobody plays on who sees a win give 15 and the next loss take 50. */
const MOST = 38
export type Standing = { sr: number | null; streak: number; shield: number; /** The highest division they have been in this season. */ reached: number; /** The days of the last match and of the last win: the first of each day is worth something. */ spared: string; paid: string }
/** Where the season before left somebody is where the next one can put them again, one division lower at the most: nobody starts above that, or above Titanium. */
export const placedAt = (rating: number, last: number | null) => Math.min(Math.max(PLACED_AT_MOST, last === null ? 0 : DIVISIONS[Math.max(0, divisionAt(last) - 1)].from), fair(rating))
/** What one match does to SR. `hope` is how likely the win was, 0 to 1, `won` 1, 0.5 or 0, `rating` the hidden one after the match, `played` the ranked matches of this season with this one, and `last` the SR at the end of the season before. */
export function settle(s: Standing, m: { rating: number; hope: number; won: number; left: boolean; short: boolean; day: string; played: number; last: number | null }): { to: Standing; change: number; note: Note; parts: Part[] } {
  const streak = m.won === 1 ? Math.max(0, s.streak) + 1 : m.won === 0 ? Math.min(0, s.streak) - 1 : 0, spared = m.day, paid = m.won === 1 ? m.day : s.paid
  if (s.sr === null) {
    if (m.played < PLACEMENTS) return { to: { ...s, streak, spared, paid }, change: 0, note: '', parts: [] }
    const sr = placedAt(m.rating, m.last); return { to: { sr, streak, reached: divisionAt(sr), shield: SHIELDS, spared, paid }, change: 0, note: '', parts: [] }
  }
  // Up it goes faster than down: what was given for nothing is taken back slowly.
  const gap = fair(m.rating) - s.sr, pull = Math.max(-24, Math.min(30, gap / (gap > 0 ? 35 : 50))), tilt = 50 * (0.5 - m.hope), parts: Part[] = []; let note: Note = '', { shield } = s
  // Whichever of the two did more is said, if it did anything one would ask about.
  const why: Pick<Part, 'why'> = Math.max(Math.abs(pull), Math.abs(tilt)) < 6 ? {} : { why: Math.abs(tilt) > Math.abs(pull) ? (tilt > 0 ? 'strong' : 'weak') : pull > 0 ? 'above' : 'below' }
  if (m.left) { note = 'left'; parts.push({ note, change: -50 }) }
  else if (m.won === 1) {
    parts.push({ note, change: Math.max(least(m.hope), Math.round(53 * (1 - m.hope) + pull)), ...why })
    if (s.paid !== m.day) { note = 'first'; parts.push({ note, change: FIRST_WIN }) }
    if (streak > 2) { note = 'streak'; parts.push({ note, change: Math.min(15, 5 * (streak - 2)) }) }
  } else if (m.won === 0) {
    if (m.short) note = 'short'
    else if (s.spared !== m.day) note = 'day'
    else if (shield > 0) { shield--; note = 'new' }
    parts.push(note ? { note, change: 0 } : { note, change: -Math.max(8, Math.min(MOST, Math.round(48 * m.hope - pull))), ...why })
  }
  const sr = Math.max(0, s.sr + parts.reduce((n, p) => n + p.change, 0)), at = divisionAt(sr), higher = at > s.reached
  return { to: { sr, streak, shield: higher ? SHIELDS : shield, reached: Math.max(at, s.reached), spared, paid }, change: sr - s.sr, note, parts }
}
/** The hidden rating as a new season begins with it: a quarter of the way back to where everybody starts. */
export const softened = (rating: number, start: number) => start + (rating - start) * 0.75
