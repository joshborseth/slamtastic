/** The medals of the Range as signs of a page: none, bronze, silver, gold, platinum. */
import { h } from './kit.ts'

export const METALS = [['#2a3238', '#5b666d'], ['#b36a3a', '#e09a63'], ['#9aa6ad', '#dfe7ea'], ['#e0a21a', '#ffdf6b'], ['#8fd8e6', '#f0fdff']] as const
export function medalMark(n: number) {
  const [face, rim] = METALS[n], i = h('i', { class: 'medal-mark' })
  i.innerHTML = `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17.5" fill="${face}" stroke="${rim}" stroke-width="3.5"/><circle cx="20" cy="20" r="12.2" fill="none" stroke="${rim}" stroke-opacity=".6" stroke-width="1.4"/>${n ? `<text x="20" y="26.2" text-anchor="middle">${5 - n}</text>` : ''}</svg>`; return i
}
