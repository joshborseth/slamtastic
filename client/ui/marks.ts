/** One plain sign for each mode, for cards, loading and tables. */
import { at, disc, ring } from './emblems.ts'

const lines = [0, 90, 180, 270].map(d => `M${at(50, 50, 40, d - 7)}L${at(50, 50, 50, d)}L${at(50, 50, 40, d + 7)}Z`).join('')
const MARKS = [
  // Lockdown: a held circle
  `${ring(31, 38)}${lines}M50 30 64 44V62H36V44Z`,
  // Fuse: a bomb and its spark
  `${disc(29, 43, 60)}M58 30 69 19 77 27 66 38ZM74 18C76 10 82 7 89 8L88 14C83 13 81 15 80 20ZM90 20 98 22 91 27ZM84 4 85-4 90 3Z`,
  // Dunk: the core through the ring
  `${ring(33, 41, 100, 260, 50, 50)}M50 8 66 17V35L50 44 34 35V17ZM50 52 60 62H54V78H46V62H40Z`,
  // Range: a target
  `${ring(38, 46)}${ring(20, 28)}${disc(9)}`,
]
export function modeMark(mode: number, cls = 'sign') {
  const box = document.createElement('div'); box.className = cls
  box.innerHTML = `<svg viewBox="0 -4 100 108" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="${MARKS[mode] ?? MARKS[0]}"/></svg>`
  return box
}
