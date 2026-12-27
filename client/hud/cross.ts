/** The crosshair as a player builds it, and the short code to share it with. Drawn the same way over the match and on a canvas in the settings. */
import { FIGHT } from './ink.ts'

export type Cross = { shape: number; size: number; thick: number; gap: number; moves: number; dot: number; color: number; edge: number; clear: number; warn: number }
export const COLORS = [['White', 0xffffff], ['Green', 0x4dff6a], ['Cyan', 0x3df0ff], ['Yellow', 0xffee33], ['Pink', 0xff5ec8], ['Red', 0xff3b30], ['Orange', 0xff9a1f], ['Black', 0x101418]] as const
/** Every choice in the order of the code: what it is called, and what one can pick, by name or as a number up to so much. */
export const CROSS: { key: keyof Cross; name: string; about: string; picks: readonly string[] | [from: number, to: number] }[] = [
  { key: 'shape', name: 'Shape', about: 'What the crosshair is made of.', picks: ['Cross', 'T', 'Dot', 'Circle', 'Chevron', 'Corners'] },
  { key: 'size', name: 'Size', about: 'How long the lines are.', picks: [1, 20] }, { key: 'thick', name: 'Thickness', about: 'How thick the lines are.', picks: [1, 8] }, { key: 'gap', name: 'Gap', about: 'How far the crosshair is open in the middle.', picks: [0, 20] },
  { key: 'moves', name: 'Movement', about: 'Dynamic: the crosshair opens with the spread of the gun.\nStatic: it never moves.', picks: ['Static', 'Dynamic'] }, { key: 'dot', name: 'Dot', about: 'A dot in the middle.', picks: ['Off', 'On'] },
  { key: 'color', name: 'Color', about: 'The color of the crosshair.', picks: COLORS.map(c => c[0]) }, { key: 'edge', name: 'Outline', about: 'A dark edge, so you see it over bright ground.', picks: ['Off', 'On'] },
  { key: 'clear', name: 'Opacity', about: 'How solid the crosshair is.', picks: [2, 10] }, { key: 'warn', name: 'Enemy color', about: 'The crosshair changes color over an enemy.', picks: ['Off', 'On'] },
]
export const USUAL: Cross = { shape: 0, size: 8, thick: 2, gap: 4, moves: 1, dot: 1, color: 0, edge: 1, clear: 10, warn: 1 }
const span = (c: (typeof CROSS)[number]): [number, number] => (typeof c.picks[0] === 'number' ? (c.picks as [number, number]) : [0, c.picks.length - 1])
/** One letter or digit for each choice, with a sign in front that tells the way it is written. */
export const spelled = (c: Cross) => `X${CROSS.map(o => c[o.key].toString(36)).join('')}`.toUpperCase()
/** The same as it is kept: the usual one is no code at all. */
export const codeOf = (c: Cross) => { const s = spelled(c); return s === spelled(USUAL) ? '' : s }
/** What a code says. Whatever makes no sense in it is as usual. */
export function crossOf(code: string): Cross {
  const s = code.trim().toLowerCase(), out = { ...USUAL }; if (s[0] !== 'x' || s.length !== CROSS.length + 1) return out
  for (const [i, o] of CROSS.entries()) { const v = parseInt(s[i + 1], 36), [a, b] = span(o); if (v >= a && v <= b) out[o.key] = v } return out
}
/** Whether somebody pasted a code that means something. */
export const isCross = (code: string) => code.trim() === '' || spelled(crossOf(code)) === code.trim().toUpperCase()

export type Pen = { slab(x: number, y: number, w: number, h: number, c: number, a?: number): void; line(x0: number, y0: number, x1: number, y1: number, thick: number, c: number, a?: number): void; arc(x: number, y: number, r0: number, r1: number, mid: number, half: number, c: number, a?: number, soft?: number): void }
/** `E` is a step of the HUD in pixels, `spread` how far the shots go from the middle in pixels, `foe` the colour while an enemy is under it, or 0. */
export function drawCross(d: Pen, c: Cross, x: number, y: number, E: number, spread: number, foe = 0, a = 1) {
  const ink = foe && c.warn ? foe : COLORS[c.color][1], k = (a * c.clear) / 10, px = Math.max(1, Math.round(E / 13)), t = Math.max(1, Math.round((c.thick * E) / 12.5)), s = Math.floor(t / 2), odd = t & 1, l = Math.max(1, Math.round(c.size * 0.105 * E)), g = Math.round(c.gap * 0.1 * E + (c.moves ? spread : 0.35 * E))
  for (const [w, col, o] of c.edge ? ([[px, 0, 0.7 * k], [0, ink, k]] as const) : ([[0, ink, k]] as const)) {
    if (c.shape < 2) { d.slab(x + g - w, y - s - w, l + 2 * w, t + 2 * w, col, o); d.slab(x - g - l - w + odd, y - s - w, l + 2 * w, t + 2 * w, col, o); d.slab(x - s - w, y + g - w, t + 2 * w, l + 2 * w, col, o); if (c.shape === 0) d.slab(x - s - w, y - g - l - w + odd, t + 2 * w, l + 2 * w, col, o) }
    if (c.shape === 3) { const r = g + l; d.arc(x + odd / 2, y + odd / 2, r - t / 2 - w, r + t / 2 + w, 0, 4, col, o, 1.2) }
    if (c.shape === 4) { const q = l + g * 0.6; for (const i of [-1, 1]) d.line(x + odd / 2 - i * t * 0.3, y, x + i * q, y + q, t + 2 * w, col, o) }
    if (c.shape === 5) for (const i of [-1, 1]) for (const j of [-1, 1]) { const p = g * 0.75 - w * 0.5, q = g * 0.75 + l * 0.75 + w * 0.5; d.line(x + i * p + odd / 2, y + j * p + odd / 2, x + i * q + odd / 2, y + j * q + odd / 2, t + 2 * w, col, o) }
    // The dot alone is as large as its size says.
    if (c.shape === 2) { const r = Math.max(1, (c.size * 0.105 * E) / 2.6); d.arc(x + odd / 2, y + odd / 2, 0, r + w, 0, 4, col, o, 1.2) } else if (c.dot && c.shape !== 4) d.slab(x - s - w, y - s - w, t + 2 * w, t + 2 * w, col, o)
  }
}
/** The same on a canvas of the page, in the middle of it. */
export function paintCross(to: HTMLCanvasElement, c: Cross, E: number, spread = 1.2 * E) {
  const g = to.getContext('2d')!, css = (v: number, a: number) => `rgba(${v >> 16},${(v >> 8) & 255},${v & 255},${a})`; g.clearRect(0, 0, to.width, to.height)
  drawCross({
    slab(x, y, w, h, v, a = 1) { g.fillStyle = css(v, a); g.fillRect(x, y, w, h) },
    line(x0, y0, x1, y1, thick, v, a = 1) { g.strokeStyle = css(v, a); g.lineWidth = thick; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke() },
    arc(x, y, r0, r1, _mid, _half, v, a = 1) { g.fillStyle = css(v, a); g.beginPath(); g.arc(x, y, r1, 0, 7); if (r0 > 0) g.arc(x, y, r0, 7, 0, true); g.fill() },
  }, c, Math.round(to.width / 2), Math.round(to.height / 2), E, spread)
}
/** The frag burns in our own hand: what is left of the fuse goes round the sights, and warns when it is time. */
export function drawCook(d: Pen, x: number, y: number, E: number, left: number) {
  const half = Math.PI * left, late = left < 0.3, r = 3.9 * E, t = 0.13 * E; d.arc(x, y, r - 1.7 * t, r + 1.7 * t, 0, 4, 0, 0.42, 1.2); if (half > 0.01) d.arc(x, y, r - t, r + t, half - Math.PI / 2, half, late ? 0xff4a33 : FIGHT, 1, 1.2)
}
