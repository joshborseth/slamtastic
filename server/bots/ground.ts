/** A map as the bots know it: where one can go (nav.ts), and what somebody who has played there a hundred times has in their head on top of that:
 *  what one sees from where, how open every place is, which ways lead across, and good places to hold something from. */
import type { Core } from '../../shared/core.ts'
import type { GameMap, V3 } from '../../shared/map.ts'
import { wholeMap } from '../../shared/maps/index.ts'
import { flow, NEVER } from './flow.ts'
import { Nav, type Known } from './nav.ts'

type P3 = readonly [number, number, number]
export type Spot = GameMap['spots'][number]
/** How high eyes and the middle of a body are, and how far apart two of whom one sees the other can be. */
const EYE = 1.64, CHEST = 1.05, FAR = 58
/** At which parts of the way from one side's home to the other's the openings are counted. */
export const CUTS = [0.3, 0.5, 0.7] as const
/** An opening in the line across the map at a cut: from where to where along it, how high, and a place in its middle. */
export type Opening = { cut: number; from: number; to: number; y: number; at: V3 }

/** The way from the home of one side to that of the other. */
export function axisOf(map: GameMap) {
  const home = (team: number): [number, number] => { const l = map.spots.filter(s => s.kind === 1 && s.team === team); return [l.reduce((n, s) => n + s.at[0], 0) / (l.length || 1), l.reduce((n, s) => n + s.at[2], 0) / (l.length || 1)] }
  const a = home(0), b = home(1), long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, dx = (b[0] - a[0]) / long, dz = (b[1] - a[1]) / long
  return { along: (x: number, z: number) => ((x - a[0]) * dx + (z - a[1]) * dz) / long, side: (x: number, z: number) => (z - a[1]) * dx - (x - a[0]) * dz, at: (along: number, side: number): [number, number] => [a[0] + dx * along * long - dz * side, a[1] + dz * along * long + dx * side], long }
}
/** Every opening of the map at one of the cuts, floor by floor. */
export function openings(nav: Nav, cut: number): Opening[] {
  const axis = axisOf(nav.map), here: { side: number; y: number }[] = [], s = nav.spots
  for (let n = 0; n < s.length / 3; n++) if (nav.reached(n) && Math.abs(axis.along(s[n * 3], s[n * 3 + 2]) - cut) * axis.long < 0.3) here.push({ side: axis.side(s[n * 3], s[n * 3 + 2]), y: s[n * 3 + 1] })
  const open: { from: number; to: number; end: number; high: number; n: number }[] = []
  for (const h of here.sort((a, b) => a.side - b.side)) { const o = open.find(o => h.side - o.to < 0.8 && Math.abs(h.y - o.end) < 0.9); if (o) { o.to = Math.max(o.to, h.side); o.end = h.y; o.high += h.y; o.n++ } else open.push({ from: h.side, to: h.side, end: h.y, high: h.y, n: 1 }) }
  return open.map(o => { const [x, z] = axis.at(cut, (o.from + o.to) / 2), y = o.high / o.n; return { cut, from: o.from, to: o.to, y, at: [x, y, z] } })
}

export type Learnt = Known & { stands: Int32Array; standOf: Int16Array; views: Uint32Array; tolls: Float32Array; hops: Int16Array }
export class Ground extends Nav {
  /** Places about a metre and a half apart: enough to think about. For each place of the ground the one next to it, or -1. */
  readonly stands: Int32Array; readonly standOf: Int16Array
  /** For each stand a bit for every other whose body one sees from there. */
  readonly views: Uint32Array; private readonly row: number
  /** Which stands could be in sight of one another, give or take a step: whoever is not need not be looked for. */
  private readonly maybe: Uint32Array
  /** From how much of the map within fighting distance somebody at a stand is seen, 0 to 1. */
  readonly bare: Float32Array
  /** What the way from each stand to each other costs, and the stand to go to first. */
  private readonly tolls: Float32Array; private readonly hops: Int16Array
  readonly axis; readonly gates: Opening[][]
  constructor(core: Core, map: string | GameMap, had?: Learnt) {
    super(core, typeof map === 'string' ? wholeMap(map) : map, had)
    this.stands = had?.stands ?? this.pick(); this.standOf = had?.standOf ?? this.nearest().of; this.row = Math.ceil(this.stands.length / 32); this.views = had?.views ?? this.look()
    const n = this.stands.length, { row } = this; this.bare = new Float32Array(n); this.maybe = new Uint32Array(n * row)
    const both = this.views.slice(), many = new Uint32Array(n)
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) if ((this.views[a * row + (b >> 5)] >>> (b & 31)) & 1) { both[b * row + (a >> 5)] |= 1 << (a & 31); this.bare[b]++ }
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) if (a !== b) { const d = this.gap(a, b); if (d < 40) many[a]++; if (d < 3.1) for (let k = 0; k < row; k++) this.maybe[a * row + k] |= both[b * row + k] }
    for (let a = 0; a < n; a++) { this.bare[a] = Math.min(1, this.bare[a] / Math.max(1, many[a])); for (let k = 0; k < row; k++) this.maybe[a * row + k] |= both[a * row + k] }
    // People go where not everybody sees them, if it is not much farther.
    this.price(k => 1 + 0.9 * this.bare[Math.max(0, this.standOf[k])])
    if (had) { this.tolls = had.tolls; this.hops = had.hops } else ({ tolls: this.tolls, hops: this.hops } = this.measure())
    this.axis = axisOf(this.map); this.gates = this.map.spots.some(s => s.kind === 1 && s.team === 1) ? CUTS.map(c => openings(this, c).filter(o => o.to - o.from > 0.9)) : [[], [], []]
  }
  /** What it took seconds to find out, to keep or to hand on. */
  get learnt(): Learnt { return { ...this.known, stands: this.stands, standOf: this.standOf, views: this.views, tolls: this.tolls, hops: this.hops } }

  private pick() {
    const all: number[] = [], s = this.spots, taken = new Map<string, number[]>(), key = (x: number, z: number) => `${Math.floor(x / 1.5)},${Math.floor(z / 1.5)}`
    // First those with room around them, then whatever is left without one near.
    for (const round of [0, 1]) for (let n = 0; n < s.length / 3; n++) {
      if (!this.reached(n) || (!round && this.into(n).length < 8)) continue
      const [x, y, z] = s.subarray(n * 3), k = key(x, z); let near = false
      for (let i = -1; i < 2 && !near; i++) for (let j = -1; j < 2 && !near; j++) for (const m of taken.get(key(x + i * 1.5, z + j * 1.5)) ?? []) if (Math.hypot(s[m * 3] - x, s[m * 3 + 2] - z) < 1.4 && Math.abs(s[m * 3 + 1] - y) < 1) { near = true; break }
      if (near) continue
      all.push(n); taken.set(k, [...(taken.get(k) ?? []), n])
    }
    return Int32Array.from(all)
  }
  /** For every place the stand it is the least way to, and how far that is. */
  private nearest() {
    const { left, next } = flow(this.net, this.stands), of = new Int16Array(left.length).fill(-1), way: number[] = []; this.stands.forEach((n, k) => { of[n] = k })
    for (let n = 0; n < of.length; n++) { let at = n; while (at >= 0 && of[at] < 0) { way.push(at); at = next[at] } for (const k of way) of[k] = at < 0 ? -1 : of[at]; way.length = 0 }
    return { of, left }
  }
  /** All ways from stand to stand, by way of the stands next to each other. */
  private measure() {
    const n = this.stands.length, { of, left } = this.nearest(), { start, from, cost } = this.net, into: Map<number, number>[] = Array.from({ length: n }, () => new Map())
    for (let b = 0; b + 1 < start.length; b++) for (let o = start[b]; o < start[b + 1]; o++) { const a = from[o], i = of[a], j = of[b]; if (i < 0 || j < 0 || i === j) continue; const c = left[a] + cost[o] + left[b]; if (c < (into[j].get(i) ?? NEVER)) into[j].set(i, c) }
    const net = { start: new Int32Array(n + 1), from: Int32Array.from(into.flatMap(l => [...l.keys()])), cost: Float32Array.from(into.flatMap(l => [...l.values()])) }, tolls = new Float32Array(n * n), hops = new Int16Array(n * n); into.forEach((l, i) => { net.start[i + 1] = net.start[i] + l.size })
    for (let to = 0; to < n; to++) { const w = flow(net, [to]); for (let k = 0; k < n; k++) { tolls[k * n + to] = w.left[k]; hops[k * n + to] = w.next[k] } }
    return { tolls, hops }
  }
  private look() {
    const n = this.stands.length, row = Math.ceil(n / 32), out = new Uint32Array(n * row), p = Array.from({ length: n }, (_, k) => this.at(k))
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) if (a !== b && Math.hypot(p[a][0] - p[b][0], p[a][2] - p[b][2]) < FAR && this.see([p[a][0], p[a][1] + EYE, p[a][2]], [p[b][0], p[b][1] + CHEST, p[b][2]])) out[a * row + (b >> 5)] |= 1 << (b & 31)
    return out
  }
  /** Where a stand is. */
  at(k: number): V3 { const o = this.stands[k] * 3, s = this.spots; return [s[o], s[o + 1], s[o + 2]] }
  /** The stand next to a point. */
  stand(x: number, y: number, z: number) {
    const n = this.under(x, y, z); if (n >= 0 && this.standOf[n] >= 0) return this.standOf[n]
    let best = 0, least = 1e9; const s = this.spots; for (let k = 0; k < this.stands.length; k++) { const o = this.stands[k] * 3, d = Math.hypot(s[o] - x, s[o + 2] - z) + Math.abs(s[o + 1] - y) * 2; if (d < least) { least = d; best = k } }
    return best
  }
  /** Metres between two stands, a floor counting double. */
  gap(a: number, b: number) { const s = this.spots, i = this.stands[a] * 3, j = this.stands[b] * 3; return Math.hypot(s[i] - s[j], s[i + 2] - s[j + 2]) + Math.abs(s[i + 1] - s[j + 1]) * 2 }
  /** Whether somebody at `a` sees the body of somebody at `b`. */
  sees(a: number, b: number) { return ((this.views[a * this.row + (b >> 5)] >>> (b & 31)) & 1) === 1 }
  /** Whether it is worth a look at all. */
  could(a: number, b: number) { return a < 0 || b < 0 || a === b || ((this.maybe[a * this.row + (b >> 5)] >>> (b & 31)) & 1) === 1 }
  /** Stands within `r` metres of a point, on its floor or one it can see from. */
  around(p: P3, r: number, from = 0) { const out: number[] = [], s = this.spots; this.stands.forEach((n, k) => { const d = Math.hypot(s[n * 3] - p[0], s[n * 3 + 2] - p[2]); if (d < r && d >= from && Math.abs(s[n * 3 + 1] - p[1]) < 6) out.push(k) }); return out }
  private boxes = new Map<Spot, number[]>()
  /** Stands inside of a hill, a site or a goal. */
  inside(q: Spot) {
    let l = this.boxes.get(q)
    if (!l) { l = this.around(q.at, Math.hypot(q.size[0], q.size[2]) + 1).filter(k => { const [x, y, z] = this.at(k); return Math.abs(x - q.at[0]) < q.size[0] - 0.25 && Math.abs(z - q.at[2]) < q.size[2] - 0.25 && y > q.at[1] - 0.55 && y < q.at[1] + q.size[1] }); if (!l.length) l = [Math.max(0, this.stand(...q.at))]; this.boxes.set(q, l) }
    return l
  }
  /** The stands one comes by on the way from one to another. */
  trail(from: number, to: number): number[] { const l: number[] = [], n = this.stands.length; for (let k = from; k >= 0 && l.length < 400; k = this.hops[k * n + to]) { l.push(k); if (k === to) break } return l }
  /** What the way from one stand to another costs: about its metres, more in the open. */
  toll(from: number, to: number) { return from < 0 || to < 0 ? NEVER : this.tolls[from * this.stands.length + to] }
  /** Where somebody on their way from `from` to `to` first comes in sight of `me`, or where they are if that is now. */
  peek(me: number, from: number, to = me) { const l = this.trail(from, to); for (const k of l) if (this.sees(me, k)) return k; return l.at(-1) ?? from }
}
