/** The badges of the ranked divisions: one plate that gathers wings, stars and fire on the way up. */
import { DIVISIONS, divisionOf } from '../../shared/modes.ts'
import { S_MARK } from './brand.ts'
import { emblem, star, type Emblem, type Layer } from './emblems.ts'

const PLATE = 'M50 14L22 24V54C22 70 34 82 50 90Z', INNER = 'M50 22L29 29.6V53C29 65 38 74 50 81Z'
const CHEVRON = (y: number) => `M50 ${y}L35 ${y + 9}V${y + 18}L50 ${y + 9}Z`
const WING = 'M20 30L2 18L4 34L10 36L6 46L13 47L11 57L20 56Z', SPIKES = 'M50 -2L44 9L34 2L32 13L50 9Z', FIRE = 'M20 58L4 40L8 58L0 54L8 74L4 74L18 88L36 96L50 98V88C36 82 24 74 20 58Z'
const plate: Layer[] = [['a', PLATE, -1], ['k', INNER, 1]]
const LAYERS: Layer[][] = [
  [...plate, ['a', CHEVRON(42), -1]],
  [...plate, ['a', CHEVRON(33), -1], ['a', CHEVRON(49), -1]],
  [['b', WING, -1], ...plate, ['a', CHEVRON(26), -1], ['a', CHEVRON(41), -1], ['a', CHEVRON(56), -1]],
  [['b', WING, -1], ...plate, ['a', star(5, 8.5, 21, 50, 50)]],
  [['b', WING, -1], ['b', SPIKES, -1], ...plate, ['a', 'M50 26L34 46L50 74Z', -1], ['w', 'M50 26L42 46L50 74Z', -1]],
  [['b', FIRE, -1], ['b', WING, -1], ['b', SPIKES, -1], ...plate],
]
const PAINT: [string, string, string, string][] = [
  ['#8c9096', '#5f646b', '#1b1e22', '#ffffff'], ['#b9d2e2', '#7c98a9', '#152028', '#ffffff'], ['#3f8cff', '#8fc0ff', '#0a1a38', '#ffffff'], ['#e9eef3', '#a4b4c2', '#222b34', '#ffffff'],
  ['#a36bff', '#d3b6ff', '#1a0f33', '#efe4ff'], ['#ffe11a', '#ff6a1f', '#1a0f05', '#ffffff'],
]
export const BADGES: Emblem[] = DIVISIONS.map((d, i) => ({ name: d.name, colours: PAINT[i], layers: LAYERS[i] }))
/** The badge of a rating, or an empty plate for someone without one. */
export function badge(rating: number | null, size: number) {
  const c = document.createElement('div'), i = rating === null ? -1 : DIVISIONS.indexOf(divisionOf(rating))
  c.className = 'badge'; c.style.setProperty('--c', rating === null ? 'var(--faint)' : PAINT[i][0]); c.role = 'img'; c.ariaLabel = rating === null ? 'No division yet' : DIVISIONS[i].name
  c.append(emblem(i < 0 ? { name: '', colours: ['#59636e', '#59636e', '#12181e', '#ffffff'], layers: plate } : BADGES[i], size * 2, undefined, 4))
  if (i === DIVISIONS.length - 1) c.insertAdjacentHTML('beforeend', `<svg viewBox="0 0 100 100" aria-hidden="true"><path transform="translate(37.4 58) scale(.0172)" fill="#ffe11a" d="${S_MARK}"/></svg>`)
  return c
}
/** How far through the division a rating is, 0 to 1, and what comes next. */
export function progress(rating: number) {
  const i = DIVISIONS.indexOf(divisionOf(rating)), next = DIVISIONS[i + 1], from = i ? DIVISIONS[i].from : 800
  return { now: DIVISIONS[i], next, part: next ? Math.max(0, Math.min(1, (rating - from) / (next.from - from))) : 1, left: next ? next.from - Math.round(rating) : 0 }
}
