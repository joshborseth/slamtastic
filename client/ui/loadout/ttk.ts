/** How long a gun takes to bring somebody down at each distance, straight from the rules: every bullet to the body, from the first one that lands. */
import * as L from '../../../shared/layout.ts'
import { h } from '../kit.ts'

const G = L.Gun, HEALTH = 100
type Numbers = ArrayLike<number>
/** How far the picture goes, in metres, and the longest times it knows, in milliseconds. */
export const FAR = 50, QUICK = 600, SLOW = 1200
export function kills(g: Numbers, d: number) {
  const k = Math.max(0, Math.min(1, (d - g[G.range_a]) / (g[G.range_b] - g[G.range_a]))), hits = Math.max(1, Math.ceil(HEALTH / ((g[G.near] + (g[G.far] - g[G.near]) * k) * g[G.pellets]) - 1e-4))
  return { hits, ms: Math.round((hits - 1) * g[G.gap] * 1000) }
}
/** Where it takes one hit more: each step from where to where. */
export function steps(g: Numbers) {
  const out: { from: number; to: number; hits: number; ms: number }[] = []
  for (let i = 0; i <= FAR * 4; i++) { const d = i / 4, k = kills(g, d), last = out.at(-1); if (last?.hits === k.hits) last.to = d; else { if (last) last.to = d; out.push({ from: d, to: d, ...k }) } }
  return out
}
/** Whether two guns are the same at every distance. */
export const alike = (a: Numbers, b: Numbers) => JSON.stringify(steps(a)) === JSON.stringify(steps(b))
const W = 820, H = 176, X0 = 58, X1 = W - 12, Y0 = 16, Y1 = H - 28, NS = 'http://www.w3.org/2000/svg'
const svg = (tag: string, at: Record<string, string | number>, text = '') => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(at)) e.setAttribute(k, `${v}`); if (text) e.textContent = text; return e }
export class Graph {
  readonly root = h('figure', { class: 'ttk' }); private pic = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Time to kill by distance' }); private said = h('b'); private now: Numbers | null = null; private was: Numbers | null = null; private top = 600; private mark = svg('g', { class: 'mark' })
  constructor() {
    this.root.append(h('figcaption', {}, h('span', {}, 'Time to kill, body shots only'), this.said), this.pic as unknown as Node as HTMLElement)
    this.pic.addEventListener('pointermove', e => { const r = this.pic.getBoundingClientRect(); this.point((((e as PointerEvent).clientX - r.left) / r.width * W - X0) / (X1 - X0) * FAR) })
    this.pic.addEventListener('pointerleave', () => this.point(-1))
  }
  private x = (d: number) => X0 + (d / FAR) * (X1 - X0)
  private y = (ms: number) => Y1 - (Math.min(ms, this.top) / this.top) * (Y1 - Y0)
  private line(g: Numbers) { return steps(g).map((s, i) => `${i ? 'V' : 'M'}${i ? this.y(s.ms).toFixed(1) : `${X0} ${this.y(s.ms).toFixed(1)}`}H${this.x(s.to).toFixed(1)}`).join('') }
  /** `was` is what it is held against, drawn behind it. */
  show(now: Numbers, was: Numbers | null) {
    this.now = now; this.was = was && !alike(was, now) ? was : null
    // The same height for all guns that fit, so one can go from one to the other and compare.
    this.top = Math.max(...[now, ...(this.was ? [this.was] : [])].flatMap(g => steps(g).map(s => s.ms))) > QUICK ? SLOW : QUICK
    const lines = steps(now), tall = this.top > QUICK ? 400 : 200
    this.pic.replaceChildren(
      ...Array.from({ length: Math.floor(this.top / tall) + 1 }, (_, i) => i * tall).flatMap(ms => [svg('path', { class: 'grid', d: `M${X0} ${this.y(ms)}H${X1}` }), svg('text', { class: 'tick', x: X0 - 8, y: this.y(ms) + 5, 'text-anchor': 'end' }, ms ? `${ms}` : '0 ms')]),
      ...[0, 10, 20, 30, 40, 50].map(d => svg('text', { class: 'tick', x: this.x(d), y: H - 6, 'text-anchor': d === FAR ? 'end' : 'middle' }, d === FAR ? '50 m' : `${d}`)),
      ...(this.was ? [svg('path', { class: 'was', d: this.line(this.was) })] : []), svg('path', { class: 'under', d: `${this.line(now)}V${Y1}H${X0}Z` }), svg('path', { class: 'now', d: this.line(now) }),
      // Each step that is wide enough says how many hits it takes.
      ...lines.filter(s => this.x(s.to) - this.x(s.from) > 58).map(s => svg('text', { class: 'hits', x: (this.x(s.from) + this.x(s.to)) / 2, y: this.y(s.ms) - 7, 'text-anchor': 'middle' }, `${s.hits} ${s.hits > 1 ? 'hits' : 'hit'}`)), this.mark)
    this.point(-1)
  }
  /** What stands at the pointer, or up close when there is none. */
  private point(d: number) {
    const on = d >= 0 && d <= FAR, at = on ? Math.round(d) : 5; if (!this.now) return
    const a = kills(this.now, at), b = this.was && kills(this.was, at); this.said.textContent = `${a.ms} ms at ${at} m${b && b.ms !== a.ms ? `, was ${b.ms}` : ''}`
    this.mark.replaceChildren(...(on ? [svg('path', { d: `M${this.x(at)} ${Y0}V${Y1}` }), svg('circle', { cx: this.x(at), cy: this.y(a.ms), r: 5 })] : []))
  }
}
