/** One plain sign for each mode, for cards, loading and tables. */
import { at, disc, ring } from './emblems.ts'

const lines = [0, 90, 180, 270].map(d => `M${at(50, 50, 40, d - 7)}L${at(50, 50, 50, d)}L${at(50, 50, 40, d + 7)}Z`).join('')
const MARKS = [
  // Hardpoint: a held circle
  `${ring(31, 38)}${lines}M50 30 64 44V62H36V44Z`,
  // Search and Destroy: a bomb and its spark
  `${disc(29, 43, 60)}M58 30 69 19 77 27 66 38ZM74 18C76 10 82 7 89 8L88 14C83 13 81 15 80 20ZM90 20 98 22 91 27ZM84 4 85-4 90 3Z`,
  // Overload: the core on its way into the goal
  `M58 8H94V92H58V80H82V20H58ZM30 28 50 39V61L30 72 10 61V39ZM56 44H66V36L80 50 66 64V56H56Z`,
  // Range: a target
  `${ring(38, 46)}${ring(20, 28)}${disc(9)}`,
  // Team Deathmatch: a skull between two sides
  `${ring(41, 48, 20, 160)}${ring(41, 48, 200, 340)}M50 20.6C67.2 20.6 77.7 32.5 77.7 47 77.7 56.3 73.8 62.2 67.2 65.5L65.8 78.7H56.6V70.8H52.6V78.7H47.4V70.8H43.4V78.7H34.2L32.8 65.5C26.2 62.2 22.3 56.3 22.3 47 22.3 32.5 32.8 20.6 50 20.6ZM28.9 47 44.7 51C44.7 58.9 31.5 60.2 28.9 47ZM71.1 47 55.3 51C55.3 58.9 68.5 60.2 71.1 47ZM50 57.6 53.3 64.9H46.7Z`,
  // Control: two zones, one of them taken
  `M30 12 56 27V57L30 72 4 57V27ZM70 28 96 43V73L70 88 44 73V66L58 58V49L70 42ZM70 40 85 48.6V67.4L70 76 55 67.4V66L62 62V44.6Z`,
]
export function modeMark(mode: number, cls = 'sign') {
  const box = document.createElement('div'); box.className = cls
  box.innerHTML = `<svg viewBox="0 -4 100 108" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="${MARKS[mode] ?? MARKS[0]}"/></svg>`
  return box
}
