/** Paints the banners, awnings and sails of a map, one after the other on one sheet. Runs in the helper: there are up to fifty soft stains on each, half a second of work for a town. */
import type { Cloth } from '../../shared/map.ts'
import { EMBLEMS, paint, type EmblemId } from '../ui/emblems.ts'
import { dice } from '../sums.ts'
import { paper, sheet } from './glass.ts'

/** One painted cloth: where it lies on the sheet, in pixels. */
export type Painting = { x: number; y: number; w: number; h: number; c: Cloth; seed: number }
const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`

/** Weather: sun has bleached the top, dirt has gathered below, and rain has run down. */
function wear(g: OffscreenCanvasRenderingContext2D, w: number, h: number, rnd: () => number) {
  g.globalCompositeOperation = 'source-atop'
  const fade = g.createLinearGradient(0, 0, 0, h)
  fade.addColorStop(0, 'rgba(255,240,210,.16)'); fade.addColorStop(0.35, 'rgba(255,240,210,0)'); fade.addColorStop(0.7, 'rgba(40,26,12,0)'); fade.addColorStop(1, 'rgba(40,26,12,.42)')
  g.fillStyle = fade; g.fillRect(0, 0, w, h)
  for (let i = 0; i < 26; i++) { const r = (0.05 + rnd() * 0.2) * w, x = rnd() * w, y = rnd() * h, s = g.createRadialGradient(x, y, 0, x, y, r), dark = rnd() < 0.7; s.addColorStop(0, dark ? 'rgba(50,34,18,.16)' : 'rgba(255,236,200,.1)'); s.addColorStop(1, 'rgba(50,34,18,0)'); g.fillStyle = s; g.fillRect(x - r, y - r, r * 2, r * 2) }
  for (let i = 0; i < 22; i++) { const x = rnd() * w, y = rnd() * h * 0.6, l = (0.15 + rnd() * 0.5) * h, s = g.createLinearGradient(0, y, 0, y + l); s.addColorStop(0, 'rgba(40,28,16,.2)'); s.addColorStop(1, 'rgba(40,28,16,0)'); g.fillStyle = s; g.fillRect(x, y, 1 + rnd() * 5, l) }
  g.globalCompositeOperation = 'source-over'
}
/** Tears the lower edge into strips, and moth holes above it. */
function tear(g: OffscreenCanvasRenderingContext2D, w: number, h: number, rnd: () => number, deep: number) {
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = g.strokeStyle = '#000'
  g.beginPath(); g.moveTo(-2, h + 2); g.lineTo(-2, h * (1 - deep * rnd() * 0.5))
  for (let x = 0; x < w;) {
    const strip = w * (0.03 + rnd() * 0.09), y = h * (1 - deep * (0.08 + rnd() ** 2 * 0.55))
    g.lineTo(x + strip * 0.25, y); g.lineTo(x + strip * 0.6, y + h * deep * (rnd() - 0.4) * 0.08); x += strip
    if (rnd() < 0.6) { const up = h * (1 - deep * (0.4 + rnd() * 0.9)); g.lineTo(x - 1, y); g.lineTo(x + w * 0.004, up); g.lineTo(x + w * 0.012, y) }
  }
  g.lineTo(w + 2, h + 2); g.fill()
  for (let i = 0; i < 9; i++) { const x = rnd() * w, y = h * (0.45 + rnd() * 0.5), r = w * (0.004 + rnd() ** 3 * 0.035); g.beginPath(); for (let a = 0; a < 7; a++) { const q = (a / 7) * Math.PI * 2, d = r * (0.6 + rnd() * 0.7); g.lineTo(x + Math.cos(q) * d, y + Math.sin(q) * d * 1.6) } g.fill() }
  g.globalCompositeOperation = 'source-over'
}
function draw(g: OffscreenCanvasRenderingContext2D, c: Cloth, w: number, h: number, seed: number) {
  const rnd = dice(seed), second = c.second ?? 0xe8dcc0, first = hex(c.color), other = hex(second), m = w / c.w
  g.fillStyle = first; g.fillRect(0, 0, w, h)
  if (c.kind === 'banner') {
    const rim = Math.min(w, h) * 0.045
    g.fillStyle = other; g.fillRect(rim * 1.6, 0, rim * 0.7, h); g.fillRect(w - rim * 2.3, 0, rim * 0.7, h)
    // Below the emblem two chevrons point down.
    const top = h * 0.66, step = w * 0.13
    for (let i = 0; i < 2; i++) { const y = top + i * step * 1.7; g.beginPath(); g.moveTo(rim * 3.2, y); g.lineTo(w / 2, y + w * 0.22); g.lineTo(w - rim * 3.2, y); g.lineTo(w - rim * 3.2, y + step); g.lineTo(w / 2, y + w * 0.22 + step); g.lineTo(rim * 3.2, y + step); g.fill() }
    if (c.emblem && c.emblem in EMBLEMS) { const s = Math.min(w * 0.74, h * 0.5); paint(g, c.emblem as EmblemId, (w - s) / 2, h * 0.34 - s / 2, s, undefined, 4) }
    g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, 0, w, h * 0.018)
  } else if (c.kind === 'awning') {
    const n = Math.max(3, Math.round(c.w / 0.34)) | 1
    g.fillStyle = other; for (let i = 0; i < n; i += 2) g.fillRect((i / n) * w, 0, w / n + 1, h)
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, h * 0.88 - 2, w, 4)
  } else {
    // Strips of canvas sewn together, with a patch or two.
    g.strokeStyle = 'rgba(0,0,0,.22)'; g.lineWidth = Math.max(1.5, m * 0.012)
    const n = Math.max(2, Math.round(c.w / 0.7)); for (let i = 1; i < n; i++) { g.beginPath(); g.moveTo((i / n) * w, 0); g.lineTo((i / n) * w, h); g.stroke() }
    for (let i = 0; i < 3; i++) { const s = m * (0.2 + rnd() * 0.3), x = rnd() * (w - s), y = rnd() * (h - s); g.fillStyle = i % 2 ? other : 'rgba(255,245,220,.35)'; g.fillRect(x, y, s, s * 0.8); g.setLineDash([m * 0.02, m * 0.015]); g.strokeRect(x + 3, y + 3, s - 6, s * 0.8 - 6); g.setLineDash([]) }
    if (c.emblem && c.emblem in EMBLEMS) { const s = Math.min(w, h) * 0.55; paint(g, c.emblem as EmblemId, (w - s) / 2, h * 0.45 - s / 2, s, undefined, 4) }
  }
  wear(g, w, h, rnd)
  if (c.kind === 'banner') tear(g, w, h, rnd, 0.16)
  if (c.kind === 'sail') tear(g, w, h, rnd, 0.05)
  if (c.kind === 'awning') { g.globalCompositeOperation = 'destination-out'; const n = Math.max(6, Math.round(c.w / 0.17)), r = w / n / 2; g.beginPath(); for (let i = 0; i < n; i++) { g.rect(i * r * 2, h - r, r * 2, r + 2); g.moveTo(i * r * 2 + r * 2, h - r); g.arc(i * r * 2 + r, h - r, r, 0, Math.PI, false) } g.fill('evenodd'); g.globalCompositeOperation = 'source-over' }
}

/** `rest` lets others in between two cloths: a map's light must not wait for its flags. */
export async function paintCloths(list: Painting[], w: number, h: number, rest: () => Promise<unknown>) {
  const all = paper(w, h)
  for (const s of list) { await rest(); const g = paper(s.w, s.h); draw(g, s.c, s.w, s.h, s.seed); all.drawImage(g.canvas, s.x, s.y) }
  await rest(); return sheet(all.getImageData(0, 0, w, h).data, w, h)
}
