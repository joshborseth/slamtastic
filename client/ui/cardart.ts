/** The ground of a player's card, for CSS. */
import { ask } from '../helper.ts'

const asked = new Set<number>()
/** The helper paints it, once. Until then the card is plain, and every card that shows it changes by itself. */
export function cardArt(i: number) {
  if (!asked.has(i)) { asked.add(i); ask('card', i).then(b => document.documentElement.style.setProperty(`--card${i}`, `url(${URL.createObjectURL(b)})`), () => asked.delete(i)) }
  return `var(--card${i}, linear-gradient(#2a3542, #141b23))`
}
