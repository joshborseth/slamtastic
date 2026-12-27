/** The badges of the ranked divisions. All are the same plate of cut metal. On the way up it gets better metal, then blades behind it, and the highest one is sliced like the name of the game. */
import { DIVISIONS } from '../../shared/ranks.ts'
import { S_MARK } from './brand.ts'
import { at } from './emblems.ts'

type Point = readonly [number, number]
/** From dark to bright, what the core is filled with, and how hard the light falls. */
type Metal = { low: string; mid: string; high: string; core: string; hard: number; /** Colours it plays into from left to right. */ play?: readonly string[] }
/** Blades: how many degrees from the top, how long, and half as wide as what. Each stands on both sides. */
type Blade = readonly [turn: number, long: number, wide: number]
type Make = { metal: Metal; size: number; blades: readonly Blade[]; sign: (d: Draw) => void }

const rgb = (c: string) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16))
const mix = (a: string, b: string, k: number) => { const x = rgb(a), y = rgb(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * Math.max(0, Math.min(1, k))).toString(16).padStart(2, '0')).join('') }
/** The light comes from the upper left. */
const SUN: Point = [-0.52, -0.854]
const HALF: readonly Point[] = [[50, 9], [81, 21], [80, 56], [68, 75], [50, 91]]
const PLATE: readonly Point[] = [...HALF, ...HALF.slice(1, -1).reverse().map(([x, y]) => [100 - x, y] as Point)]
const grown = (list: readonly Point[], k: number): Point[] => list.map(([x, y]) => [50 + (x - 50) * k, 50 + (y - 50) * k])

class Draw {
  constructor(readonly g: CanvasRenderingContext2D, readonly m: Metal) {}
  /** The metal of a face that looks this way, and lies so far to the right. */
  tone(nx: number, ny: number, x: number) {
    const { low, high, hard, play } = this.m, l = nx * SUN[0] + ny * SUN[1], k = Math.max(0, Math.min(0.999, x / 100)) * ((play?.length ?? 2) - 1), mid = play ? mix(play[Math.floor(k)], play[Math.floor(k) + 1], k % 1) : this.m.mid
    return l > 0 ? mix(mid, high, l * hard) : mix(mid, low, -l * hard)
  }
  fill(list: readonly Point[], colour: string) {
    const { g } = this; g.fillStyle = g.strokeStyle = colour; g.lineWidth = 0.4; g.lineJoin = 'round'; g.beginPath(); list.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); g.stroke()
  }
  /** A rim whose faces look outward, or inward with `turn` -1. */
  rim(list: readonly Point[], from: number, to: number, turn = 1) {
    const a = grown(list, from), b = grown(list, to)
    a.forEach((p, i) => { const j = (i + 1) % a.length, q = a[j], dx = q[0] - p[0], dy = q[1] - p[1], n = Math.hypot(dx, dy); this.fill([p, q, b[j], b[i]], this.tone((dy / n) * turn, (-dx / n) * turn, (p[0] + q[0]) / 2)) })
  }
  /** Something with a ridge from its foot to its tip. */
  blade(turn: number, foot: number, long: number, wide: number, cx = 50, cy = 50) {
    const t = ((turn - 90) * Math.PI) / 180, ux = Math.cos(t), uy = Math.sin(t), p = (r: number, s: number): Point => [cx + ux * r - uy * s, cy + uy * r + ux * s], knee = foot + (long - foot) * 0.42
    this.fill([p(foot, 0), p(knee, -wide), p(long, 0)], this.tone(uy, -ux, p(knee, 0)[0])); this.fill([p(foot, 0), p(long, 0), p(knee, wide)], this.tone(-uy, ux, p(knee, 0)[0]))
  }
  /** Bars that point up, one above the other. */
  bars(n: number) {
    const high = 9.5, gap = 5.5, y0 = 50 - (n * high + (n - 1) * gap) / 2 - 4
    for (let i = 0; i < n; i++) { const y = y0 + i * (high + gap); this.fill([[50, y], [50, y + high], [31, y + high + 9], [31, y + 9]], this.tone(-0.5, -0.86, 40)); this.fill([[50, y], [69, y + 9], [69, y + high + 9], [50, y + high]], this.tone(0.6, 0.1, 60)) }
  }
  star(n: number, long: number, wide: number) { for (let i = 0; i < n; i++) this.blade((360 / n) * i, 0, long, wide) }
  gem() {
    const a: Point = [50, 20], b: Point = [69, 44], c: Point = [50, 80], d: Point = [31, 44], e: Point = [50, 44]
    this.fill([a, e, d], this.tone(-0.7, -0.7, 34)); this.fill([a, b, e], this.tone(0.3, -0.7, 60)); this.fill([d, e, c], this.tone(-0.4, 0.3, 38)); this.fill([e, b, c], this.tone(0.8, 0.6, 66))
  }
}
const MAKES: readonly Make[] = [
  { metal: { low: '#26282b', mid: '#5c5f63', high: '#94989c', core: '#1c1e20', hard: 0.8 }, size: 0.94, blades: [], sign: d => d.bars(1) },
  { metal: { low: '#3a4a55', mid: '#8fa5b3', high: '#e4eef4', core: '#16202a', hard: 0.95 }, size: 0.94, blades: [], sign: d => d.bars(2) },
  { metal: { low: '#0b2a78', mid: '#2f6cf0', high: '#a5c8ff', core: '#07153a', hard: 0.9 }, size: 0.8, blades: [[78, 50, 7], [102, 45, 7]], sign: d => d.bars(3) },
  { metal: { low: '#7b8894', mid: '#d3dbe2', high: '#ffffff', core: '#27313b', hard: 1 }, size: 0.76, blades: [[54, 50, 6], [77, 53, 7], [100, 50, 7], [122, 45, 6]], sign: d => d.star(4, 28, 6.4) },
  { metal: { low: '#34128a', mid: '#8b52ff', high: '#dcc6ff', core: '#160838', hard: 0.95 }, size: 0.7, blades: [[24, 48, 5], [46, 52, 6], [68, 54, 7], [90, 54, 7], [112, 50, 7], [134, 45, 6]], sign: d => d.gem() },
  { metal: { low: '#0a5a66', mid: '#2fe6c0', high: '#f2fffb', core: '#062a30', hard: 0.95, play: ['#2f9bff', '#2fe6c0', '#b6ff9a', '#ff9ad8'] }, size: 0.66, blades: [[0, 54, 6], [22, 51, 5.4], [44, 55, 6.4], [66, 53, 6], [88, 56, 7], [110, 53, 6], [132, 50, 6], [154, 46, 5]], sign: d => { d.star(6, 25, 5); d.blade(0, 0, 31, 6); d.blade(180, 0, 31, 6) } },
  { metal: { low: '#b34700', mid: '#ffd400', high: '#fffbd0', core: '#120c02', hard: 1, play: ['#ff7a1a', '#ffd400', '#ffe11a', '#ff9a1a'] }, size: 0.76, blades: [[0, 58, 7], [15, 47, 4.4], [30, 57, 6.6], [45, 46, 4.4], [60, 58, 7], [75, 46, 4.4], [90, 58, 7], [105, 46, 4.4], [120, 56, 6.6], [135, 45, 4.4], [150, 54, 6.4], [165, 44, 4.4], [180, 55, 6.6]], sign: ({ g }) => { g.save(); g.translate(32.4, 66); g.scale(0.0245, 0.0245); g.fillStyle = '#ffe11a'; g.fill(new Path2D(S_MARK)); g.restore() } },
]
/** Nobody has a division before the placements are over: the plate alone, still raw. */
const RAW: Make = { metal: { low: '#1b1e22', mid: '#33383e', high: '#59616a', core: '#111418', hard: 0.7 }, size: 0.94, blades: [], sign: () => {} }

const made = new Map<string, HTMLCanvasElement>()
/** One division's badge on a canvas of its own, -1 for none yet. All that look alike share one drawing. */
export function drawBadge(i: number, size: number) {
  const c = document.createElement('canvas'), key = `${i}:${size}`; c.width = c.height = size
  let src = made.get(key)
  if (!src) {
    src = document.createElement('canvas'); src.width = src.height = size; made.set(key, src)
    const { metal, size: k, blades, sign } = MAKES[i] ?? RAW, last = i === DIVISIONS.length - 1, whole = document.createElement('canvas'); whole.width = whole.height = size
    const g = whole.getContext('2d')!, d = new Draw(g, metal); g.scale(size / 116, size / 116); g.translate(8, 8)
    // A dark line around everything holds it on any ground.
    const outline = (list: string) => { g.lineJoin = 'round'; g.lineWidth = 5; g.strokeStyle = g.fillStyle = '#07080a'; const p = new Path2D(list); g.stroke(p); g.fill(p) }, all = blades.flatMap(([t, l, w]) => (t % 180 ? [[t, l, w], [-t, l, w]] : [[t, l, w]]))
    for (const [t, l, w] of all) { const n = (r: number, a: number) => at(50, 50, r, a), wide = (Math.atan2(w, l * 0.42) * 180) / Math.PI, r = Math.hypot(w, l * 0.42); outline(`M50 50L${n(r, t - wide)}L${n(l, t)}L${n(r, t + wide)}Z`) }
    outline('M' + grown(PLATE, k).map(p => p.join(' ')).join('L') + 'Z')
    for (const [t, l, w] of [...all].sort((a, b) => a[1] - b[1])) d.blade(t, 0, l, w)
    if (all.length) outline('M' + grown(PLATE, k).map(p => p.join(' ')).join('L') + 'Z')
    d.rim(PLATE, k, k * 0.86); d.rim(PLATE, k * 0.86, k * 0.78, -1)
    const ground = g.createLinearGradient(0, 50 - 32 * k, 0, 50 + 34 * k); ground.addColorStop(0, mix(metal.core, metal.mid, 0.22)); ground.addColorStop(1, metal.core)
    g.fillStyle = ground; g.fill(new Path2D('M' + grown(PLATE, k * 0.78).map(p => p.join(' ')).join('L') + 'Z'))
    g.save(); g.translate(50, 50); g.scale(k * 0.92, k * 0.92); g.translate(-50, -50); sign(d); g.restore()
    const out = src.getContext('2d')!
    if (!last) out.drawImage(whole, 0, 0)
    else for (const part of [-1, 1]) {
      // Sliced from side to side, and the halves have slipped a little.
      const y = (x: number) => size * (0.5 - (x / size - 0.5) * 0.12) + part * size * 0.011; out.save(); out.beginPath(); out.moveTo(-size, y(-size)); out.lineTo(size * 2, y(size * 2)); out.lineTo(size * 2, part < 0 ? -size : size * 2); out.lineTo(-size, part < 0 ? -size : size * 2); out.closePath(); out.clip(); out.drawImage(whole, -part * size * 0.016, 0); out.restore()
    }
  }
  c.getContext('2d')!.drawImage(src, 0, 0)
  return c
}
/** The plain colour of each division, for lines and words beside its badge. */
export const inkOf = (i: number) => (i < 0 ? 'var(--faint)' : DIVISIONS[i].color)
