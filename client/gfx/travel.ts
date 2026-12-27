/** Old travel posters of the mountains around Halden, drawn: peaks under a big sun, and what one comes for. */
import { dice } from '../sums.ts'

type Scene = 'peaks' | 'cable' | 'train' | 'hotel'
/** Headline, line below, sky from top to bottom, sun, three ridges from far to near, ink. */
const TRAVEL: readonly { head: string; sub: string; sky: readonly [string, string]; sun: string; far: readonly [string, string, string]; ink: string; what: Scene }[] = [
  { head: 'HALDEN', sub: 'WINTER ABOVE THE CLOUDS', sky: ['#1d5a8c', '#f2c98a'], sun: '#fff2cf', far: ['#6f9fc0', '#3f7299', '#1c4666'], ink: '#fdf6e6', what: 'peaks' },
  { head: 'CORVIN CABLE', sub: 'TO THE TOP IN SIX MINUTES', sky: ['#c8402c', '#f6b767'], sun: '#ffe9b8', far: ['#d98a5c', '#8f3b32', '#4a1f26'], ink: '#fff3dc', what: 'cable' },
  { head: 'NIGHT EXPRESS', sub: 'OVER THE PASS BY MORNING', sky: ['#0b1836', '#3a5688'], sun: '#f4f1dc', far: ['#35507f', '#1d315a', '#0c1732'], ink: '#ffd98a', what: 'train' },
  { head: 'HOTEL CORVIN', sub: 'A FIRE IN EVERY ROOM', sky: ['#2c6a60', '#e9d9a8'], sun: '#fff7de', far: ['#8fb3a2', '#4d8074', '#1f4a43'], ink: '#fff6e0', what: 'hotel' },
]
type G = CanvasRenderingContext2D
const shape = (g: G, color: string, pts: readonly (readonly [number, number])[]) => { g.fillStyle = color; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.fill() }

/** Paints one over w by h and says what is written on it. */
export function travel(g: G, n: number, w: number, h: number, seed: number) {
  const t = TRAVEL[n % TRAVEL.length], rnd = dice(seed + n * 7), sky = g.createLinearGradient(0, 0, 0, h * 0.62), X = (v: number) => v * w, Y = (v: number) => v * h
  sky.addColorStop(0, t.sky[0]); sky.addColorStop(1, t.sky[1]); g.fillStyle = sky; g.fillRect(0, 0, w, h)
  g.fillStyle = t.sun; g.beginPath(); g.arc(X(0.7), Y(0.2), w * 0.13, 0, 7); g.fill()
  t.far.forEach((color, k) => {
    const foot = 0.5 + k * 0.1, tops = [[-0.1, 0.2], [0.16 + k * 0.1, 0.24 - k * 0.05], [0.52 - k * 0.12, 0.34 - k * 0.1], [0.86 - k * 0.05, 0.22 - k * 0.03], [1.1, 0.16]] as const
    const line: [number, number][] = []; tops.forEach(([x, up], i) => { line.push([X(x), Y(foot - up)]); const next = tops[i + 1]; if (next) line.push([X((x + next[0]) / 2 + (rnd() - 0.5) * 0.04), Y(foot - Math.min(up, next[1]) * 0.35)]) })
    shape(g, color, [...line, [X(1.1), Y(0.8)], [X(-0.1), Y(0.8)]])
    // Snow on the tops, cut off by a jagged edge, lit from the right.
    if (k < 2) for (const [x, up] of tops) { const y = foot - up, d = up * 0.34; shape(g, k ? '#dfe9f2' : '#f7f4ec', [[X(x), Y(y)], [X(x + d * 0.62), Y(y + d)], [X(x + d * 0.3), Y(y + d * 0.72)], [X(x + d * 0.05), Y(y + d * 1.1)], [X(x - d * 0.25), Y(y + d * 0.7)], [X(x - d * 0.6), Y(y + d)]]) }
  })
  for (let i = 0; i < 13; i++) { const x = i / 12 + (rnd() - 0.5) * 0.06, s = 0.07 + rnd() * 0.07; if (t.what === 'peaks' || Math.abs(x - 0.5) > 0.24) for (const q of [0, 0.35, 0.65]) shape(g, t.far[2], [[X(x), Y(0.71 - s * (1 - q * 0.6))], [X(x + s * 0.34 * (0.5 + q)), Y(0.71 - s * (0.45 - q * 0.5))], [X(x - s * 0.34 * (0.5 + q)), Y(0.71 - s * (0.45 - q * 0.5))]]) }
  g.fillStyle = '#f4f1ea'; g.fillRect(0, Y(0.68), w, Y(0.04))
  if (t.what === 'cable') {
    g.strokeStyle = t.ink; g.lineWidth = w * 0.01; g.beginPath(); g.moveTo(0, Y(0.5)); g.lineTo(w, Y(0.16)); g.moveTo(X(0.46), Y(0.344)); g.lineTo(X(0.46), Y(0.42)); g.stroke()
    g.fillStyle = t.ink; g.fillRect(X(0.28), Y(0.42), X(0.36), Y(0.13)); g.fillStyle = t.far[2]; for (let i = 0; i < 4; i++) g.fillRect(X(0.305 + i * 0.08), Y(0.44), X(0.065), Y(0.05))
  } else if (t.what === 'train') {
    g.fillStyle = '#8a2620'; g.fillRect(0, Y(0.57), X(0.86), Y(0.1)); shape(g, '#8a2620', [[X(0.86), Y(0.57)], [X(0.95), Y(0.62)], [X(0.95), Y(0.67)], [X(0.86), Y(0.67)]])
    g.fillStyle = t.ink; for (let i = 0; i < 7; i++) g.fillRect(X(0.03 + i * 0.12), Y(0.59), X(0.085), Y(0.035))
    shape(g, 'rgba(255,240,190,.5)', [[X(0.95), Y(0.63)], [X(1.02), Y(0.6)], [X(1.02), Y(0.67)]])
  } else if (t.what === 'hotel') {
    g.fillStyle = '#6a3520'; g.fillRect(X(0.3), Y(0.54), X(0.4), Y(0.15)); shape(g, '#f7f4ec', [[X(0.22), Y(0.555)], [X(0.5), Y(0.43)], [X(0.78), Y(0.555)], [X(0.72), Y(0.565)], [X(0.5), Y(0.475)], [X(0.28), Y(0.565)]])
    g.fillStyle = '#ffd98a'; for (let i = 0; i < 8; i++) g.fillRect(X(0.34 + (i % 4) * 0.09), Y(i < 4 ? 0.57 : 0.63), X(0.05), Y(0.03))
  }
  g.fillStyle = t.far[2]; g.fillRect(0, Y(0.71), w, Y(0.29)); g.fillStyle = t.ink
  return { head: t.head, sub: t.sub, ink: t.ink }
}
