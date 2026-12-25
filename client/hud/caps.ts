/** Keys and controller buttons for the sheet of the HUD: the same pictures the menus show, drawn onto a canvas. */
import type * as THREE from 'three'
import { padBinds, type PadButton } from '../input.ts'
import { settings, type Action } from '../settings.ts'
import { keyWord, mouseSvg, padArt, padNow } from '../ui/glyphs.ts'
import type { Sheet } from './sheet.ts'

/** What does `a` right now, as a name for its picture. */
function capOf(a: Action, pad: boolean) {
  if (!pad) return `key ${settings.keys[a]}`
  // Plant and defuse also sit on the reload button, which is the one people know.
  const b = padBinds(); return `pad ${padNow()} ${a === 'use' && settings.layout < 2 ? 'x' : ((Object.keys(b) as PadButton[]).find(k => b[k] === a) ?? 'a')}`
}
/** Draws one of our own small pictures. Its words are written here, because a picture in the page cannot use the page's letters. */
async function fromSvg(svg: string, high: number) {
  const plain = svg.replaceAll('var(--ink)', '#f4f1ea'), [, w, h] = /viewBox="0 0 (\d+) (\d+)"/.exec(plain)!.map(Number), k = high / h, c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true })!, i = new Image(); c.width = Math.ceil(w * k); c.height = high
  i.src = `data:image/svg+xml,${encodeURIComponent(plain.replace(/<text.*?<\/text>/g, '').replace(/<svg ([^>]*?)style="[^"]*"/, `<svg xmlns="http://www.w3.org/2000/svg" width="${c.width}" height="${c.height}" $1`))}`; await i.decode(); g.drawImage(i, 0, 0)
  for (const [, x, y, size, fill, word] of plain.matchAll(/<text x="([\d.]+)" y="([\d.]+)" font-size="([\d.]+)" fill="([^"]+)"[^>]*>([^<]*)</g)) { g.font = `800 ${+size * k}px Slam`; g.textAlign = 'center'; g.fillStyle = fill; g.fillText(word, +x * k, +y * k) }
  return c
}
function keyCap(word: string, high: number) {
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true })!, font = `600 ${high * 0.5}px "Slam Text", system-ui, sans-serif`; g.font = font
  c.width = Math.ceil(Math.max(high, g.measureText(word).width + high * 0.62)); c.height = high; const l = high * 0.05, r = high * 0.16
  g.beginPath(); g.roundRect(l / 2, l / 2, c.width - l, high - l, r); g.fillStyle = '#1b222a'; g.fill(); g.strokeStyle = '#8f9aa5'; g.lineWidth = l; g.stroke()
  g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#f4f1ea'; g.fillText(word, c.width / 2, high * 0.53); return c
}
/** How high the pictures are kept, in ems. */
const HIGH = 1.9
export class Caps {
  private asked = new Set<string>()
  /** Makes the pictures of whatever does these things now. */
  async ready(sheet: Sheet, r: THREE.WebGLRenderer | null, actions: readonly Action[], pad: boolean) { await Promise.all(actions.map(a => this.make(sheet, r, capOf(a, pad)))) }
  private async make(sheet: Sheet, r: THREE.WebGLRenderer | null, name: string) {
    if (sheet.piece(name)) return
    const high = Math.ceil(sheet.em * HIGH), [kind, a, b] = name.split(' '), mouse = kind === 'key' ? mouseSvg(a) : null
    const c = kind === 'pad' ? await fromSvg(padArt(b as PadButton), high) : mouse ? await fromSvg(mouse, high) : keyCap(keyWord(a), high)
    sheet.add(name, HIGH, c.width / c.height, (g, x, y, w, h) => g.drawImage(c, x, y, w, h), r)
  }
  /** The name of the picture to draw, or nothing while it is being made. */
  now(sheet: Sheet, r: THREE.WebGLRenderer | null, a: Action, pad: boolean) { return this.have(sheet, r, capOf(a, pad)) }
  /** The same for one button of the controller. */
  button(sheet: Sheet, r: THREE.WebGLRenderer | null, b: PadButton) { return this.have(sheet, r, `pad ${padNow()} ${b}`) }
  private have(sheet: Sheet, r: THREE.WebGLRenderer | null, n: string) {
    if (sheet.piece(n)) return n
    if (!this.asked.has(n)) { this.asked.add(n); void this.make(sheet, r, n).finally(() => this.asked.delete(n)) }
    return ''
  }
}
