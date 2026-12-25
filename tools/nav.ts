/** Where a body can stand on a map, floor above floor, and the way from anywhere to anywhere: on foot, up ledges, down drops and along ropes.
 *  Only for the test players. */
import type { Core, Room } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import type { GameMap } from '../shared/map.ts'

const CELL = 0.5, TALL = 1.75, STEP = 0.5, CLIMB = 3.8, FAR = 1e9
/** What nobody stands on: fences and rails, and what stops only bullets. */
const FLOOR = L.THIN | L.CLIP | L.SHOT
const AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const
type P3 = readonly [number, number, number]
/** The next thing to do on a way: get to a place, `to`, from the place before it, `from`. `rope` is its number for `how: 'rope'`, `jet` whether a climb takes more than a jump, `left` what the whole way still costs, `eye` a place a few steps further on, to look at. */
export type Leg = { x: number; y: number; z: number; how: 'there' | 'walk' | 'climb' | 'rope'; rope: number; jet: boolean; from: number; to: number; left: number; eye: P3 }

export class Nav {
  readonly w; private hit: Room; private readonly own: Room; private readonly cmd: Room; private readonly ev: Room; private readonly log: Room
  private readonly x0: number; private readonly z0: number; private readonly nx: number; private readonly nz: number
  /** The places, three numbers each, and where each square's places start. */
  readonly spots: Float32Array; private readonly first: Int32Array
  /** For each place who can get there: from where, at what cost. */
  private readonly start: Int32Array; private readonly from: Int32Array; private readonly cost: Float32Array
  /** 3 for places one can get to and away from again, 2 for those one can only leave. */
  private open: Uint8Array | null = null
  /** The climbs that need the jetpack. */
  private readonly jets = new Set<string>()
  private readonly mags: number[] = []; private ways = new Map<number, { left: Float32Array; next: Int32Array }>(); private readonly areas = new Map<string, number>()
  /** The queue of the way search. */
  private readonly keys: Float32Array; private readonly ids: Int32Array

  constructor(readonly core: Core, readonly map: GameMap) {
    const [x0, z0, x1, z1] = map.bounds, places: number[] = [], first: number[] = []
    this.w = core.world(map); this.hit = core.room(L.HitWords); this.own = core.room(L.PlayerWords); this.cmd = core.room(L.CmdWords); this.ev = core.room(L.EventWords * 32); this.log = core.room(1); this.x0 = x0; this.z0 = z0; this.nx = Math.ceil((x1 - x0) / CELL); this.nz = Math.ceil((z1 - z0) / CELL)
    for (let c = 0; c < this.nx * this.nz; c++) {
      first.push(places.length / 3)
      const x = x0 + ((c % this.nx) + 0.5) * CELL, z = z0 + (((c / this.nx) | 0) + 0.5) * CELL
      for (let y = 40, n = 0; n < 8; n++) {
        const t = this.cast(x, y, z, 0, -1, 0, 60, FLOOR)
        if (t > 60) break
        const floor = y - t
        // Next to a kerb one stands on the kerb.
        if (this.hit.f[L.Hit.ny] > 0.68 && (map.water ?? -99) - floor < 1.2) for (const up of [0.03, 0.18, 0.33, 0.5]) if (this.fits(x, floor + up, z)) { places.push(x, floor + up - 0.03, z); break }
        y = floor - 0.05
      }
    }
    first.push(places.length / 3, places.length / 3)
    this.spots = Float32Array.from(places); this.first = Int32Array.from(first)
    const into: number[][] = Array.from({ length: places.length / 3 }, () => []), out: number[][] = into.map(() => []), link = (a: number, b: number, cost: number) => { into[b].push(a, cost); out[a].push(b) }
    for (let a = 0; a < into.length; a++) for (const [dx, dz] of AROUND) for (const far of [1, 2]) for (let c = this.square(this.spots[a * 3] + dx * far * CELL, this.spots[a * 3 + 2] + dz * far * CELL), b = this.first[c]; b < this.first[c + 1]; b++) { const cost = this.step(a, b, far * Math.hypot(dx, dz) * CELL, far); if (cost) link(a, b, cost) }
    map.zips?.forEach((zip, i) => { for (const back of [false, true]) this.string(back ? zip.b : zip.a, back ? zip.a : zip.b, link) })
    // Along the middle of a way rather than along its wall: a place without neighbours all around costs more.
    const room = new Uint8Array(into.length)
    for (let a = 0; a < into.length; a++) for (const b of out[a]) if (Math.abs(this.spots[b * 3] - this.spots[a * 3]) < 0.6 && Math.abs(this.spots[b * 3 + 2] - this.spots[a * 3 + 2]) < 0.6 && Math.abs(this.spots[b * 3 + 1] - this.spots[a * 3 + 1]) < 0.6) room[a]++
    into.forEach((l, b) => { if (room[b] < 8) for (let k = 1; k < l.length; k += 2) l[k] *= 1.4 })
    const total = into.reduce((n, l) => n + l.length / 2, 0)
    this.start = new Int32Array(into.length + 1); this.from = new Int32Array(total); this.cost = new Float32Array(total); this.keys = new Float32Array(total + 1); this.ids = new Int32Array(total + 1)
    into.forEach((l, b) => { let o = this.start[b]; for (let k = 0; k < l.length; k += 2, o++) { this.from[o] = l[k]; this.cost[o] = l[k + 1] } this.start[b + 1] = o })
    // Only places one can get to and away from again count: not the tops of walls, not pits.
    const home = map.spots.find(x => x.kind === 1)!.at, seen = new Uint8Array(into.length), todo = [this.near(...home)]
    for (let n: number | undefined; (n = todo.pop()) !== undefined;) if (!(seen[n] & 1)) { seen[n] |= 1; todo.push(...out[n]) }
    todo.push(this.near(...home))
    for (let n: number | undefined; (n = todo.pop()) !== undefined;) if (!(seen[n] & 2)) { seen[n] |= 2; for (let o = this.start[n]; o < this.start[n + 1]; o++) todo.push(this.from[o]) }
    this.open = seen
  }
  cast(x: number, y: number, z: number, dx: number, dy: number, dz: number, max: number, skip = L.THIN | L.CLIP) { this.core.call.slam_cast(this.w.at, this.w.count, x, y, z, dx, dy, dz, max, skip, this.hit.at, 1); return this.hit.u[L.Hit.hit] ? this.hit.f[L.Hit.t] : FAR }
  private fits(x: number, y: number, z: number, tall = TALL) { return this.core.call.slam_fits(this.w.at, this.w.count, x, y, z, tall) > 0 }
  /** How many rounds a gun holds. */
  mag(id: number) { if (!this.mags.length) for (let i = 0; i < L.GUNS; i++) { const r = this.core.room(L.GunWords); this.core.call.slam_gun(i, r.at, 1); this.mags.push(r.u[L.Gun.mag]); r.free() } return this.mags[id] }
  see(a: P3, b: P3) { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d); return l < 0.1 || this.cast(a[0], a[1], a[2], d[0] / l, d[1] / l, d[2] / l, l) > l - 0.1 }

  /** The square under (x, z), or the empty one after the last. */
  private square(x: number, z: number) {
    const i = Math.floor((x - this.x0) / CELL), j = Math.floor((z - this.z0) / CELL)
    return i < 0 || j < 0 || i >= this.nx || j >= this.nz ? this.nx * this.nz : j * this.nx + i
  }
  /** What it costs to get from a to b in one go, or 0 when that does not work. */
  private step(a: number, b: number, long: number, far: number) {
    const s = this.spots, [ax, ay, az] = s.subarray(a * 3), [bx, by, bz] = s.subarray(b * 3), up = by - ay, mx = (ax + bx) / 2, mz = (az + bz) / 2, wet = Math.max(0, (this.map.water ?? -99) - by) > 0.35 ? 1.6 : 1
    if (Math.abs(up) <= Math.max(STEP, long * 1.12)) {
      if (far > 1) return 0
      const mid = Math.max(ay, by) + 0.05 - this.cast(mx, Math.max(ay, by) + 0.05, mz, 0, -1, 0, 3, FLOOR)
      if ((Math.abs(up) <= STEP || Math.abs(mid - (ay + by) / 2) < 0.2) && this.fits(mx, Math.max(ay, by) + 0.04, mz)) return long * wet * (up > 0.2 ? 1.2 : 1)
    }
    if (up > STEP && up < CLIMB) {
      if (!this.fits(ax, ay + 0.05, az, up + TALL) || !this.fits(mx, by + 0.05, mz)) return 0
      const jet = up > 2.6 || !this.climbs(a, b, false)
      if (jet && !this.climbs(a, b, true)) return 0
      if (jet) this.jets.add(`${a},${b}`)
      return long + 3 + up * 3
    }
    if (up < -STEP && up > -14) return this.fits(bx, by + 0.05, bz, TALL - up) && this.fits(mx, ay + 0.05, mz) ? long + 0.5 - up * 0.25 : 0
    return 0
  }
  /** Really climbs from a to b, under the rules, with a jump or with the jetpack as well. Returns whether that works. */
  private climbs(a: number, b: number, jet: boolean) {
    const { f, u } = this.own, { f: cf, u: cu } = this.cmd, s = this.spots, P = L.Player, C = L.Cmd, [bx, by, bz] = s.subarray(b * 3), yaw = Math.atan2(s[a * 3] - bx, s[a * 3 + 2] - bz)
    u.fill(0); f[P.x] = s[a * 3]; f[P.y] = s[a * 3 + 1] + 0.002; f[P.z] = s[a * 3 + 2]; f[P.height] = 1.8; f[P.boost] = 1; f[P.hp] = 100; f[P.wall_y] = 1000; u[P.alive] = u[P.ground] = 1
    for (let t = 0; t < 75; t++) {
      const away = Math.hypot(bx - f[P.x], bz - f[P.z])
      if (t > 8 && u[P.ground]) return away < 0.8 && Math.abs(f[P.y] - by) < 0.45
      cu[C.seq] = t; cu[C.keys] = t < 6 || (jet && t > 11 && t < 46) ? L.JUMP : 0; cf[C.my] = away < 0.15 ? 0 : 1; cf[C.yaw] = away < 0.15 ? yaw : Math.atan2(f[P.x] - bx, f[P.z] - bz); this.log.u[0] = 0
      this.core.call.slam_predict(this.own.at, 1, this.w.at, this.w.count, this.cmd.at, 1, 0, 0, 0, 0, this.ev.at, 32, this.log.at, 1)
    }
    return false
  }
  /** Links everywhere the hands reach a rope to the place where it lets go. */
  private string(a: P3, b: P3, link: (a: number, b: number, cost: number) => void) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l], end = this.near(b[0] + d[0] * 0.8, b[1] - 2.6, b[2] + d[2] * 0.8)
    if (end < 0) return
    for (let n = 0; n < this.spots.length / 3; n++) {
      const [x, y, z] = this.spots.subarray(n * 3), h = y + 1.62, t = Math.min(l - 6, Math.max(0.8, (x - a[0]) * d[0] + (h - a[1]) * d[1] + (z - a[2]) * d[2])), r: P3 = [a[0] + d[0] * t, a[1] + d[1] * t, a[2] + d[2] * t]
      if (t < l - 6 && Math.hypot(x - r[0], h - r[1], z - r[2]) < 1.5 && this.see([x, y + 1.26, z], [r[0], r[1] - 0.1, r[2]])) link(n, end, 4 + (l - t) * 0.65)
    }
  }
  /** Whether one can get to a place and away from it again. */
  reached(n: number) { return this.open?.[n] === 3 }
  /** The place nearest to a point, or -1. With `lost` also one that nobody can walk to, for whoever is up there already. */
  near(x: number, y: number, z: number, lost = false) {
    let best = -1, least = FAR
    for (let r = 0; r < 9; r++) {
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (Math.max(Math.abs(i), Math.abs(j)) === r) for (let c = this.square(x + i * CELL, z + j * CELL), n = this.first[c]; n < this.first[c + 1]; n++) if (!this.open || (lost ? this.open[n] & 2 : this.open[n] === 3)) {
        const up = this.spots[n * 3 + 1] - y, d = Math.hypot(this.spots[n * 3] - x, this.spots[n * 3 + 2] - z) + Math.abs(up) * (up > 0.6 ? 3 : 1)
        if (d < least) { least = d; best = n }
      }
      if (least < r * CELL) break
    }
    return best
  }
  /** From where one gets to a place, and what each step costs in metres. */
  into(n: number) { const r: [number, number][] = []; for (let o = this.start[n]; o < this.start[n + 1]; o++) r.push([this.from[o], this.cost[o]]); return r }
  /** How many metres of running it is from one point to another. */
  far(a: P3, b: P3) { const n = this.near(...a), g = this.near(...b); return n < 0 || g < 0 ? FAR : this.way(g).left[n] }
  /** The way from everywhere to one place. */
  private way(goal: number) {
    let w = this.ways.get(goal)
    if (w) return w
    w = { left: new Float32Array(this.spots.length / 3).fill(FAR), next: new Int32Array(this.spots.length / 3).fill(-1) }
    const { left, next } = w, { start, from, cost, keys, ids } = this
    let n = 1
    left[goal] = 0; keys[0] = 0; ids[0] = goal
    while (n) {
      const d = keys[0], b = ids[0], key = keys[--n], id = ids[n]
      for (let i = 0; ;) { let k = i * 2 + 1; if (k < n && k + 1 < n && keys[k + 1] < keys[k]) k++; if (k >= n || keys[k] >= key) { keys[i] = key; ids[i] = id; break } keys[i] = keys[k]; ids[i] = ids[k]; i = k }
      if (d > left[b]) continue
      for (let o = start[b], end = start[b + 1]; o < end; o++) {
        const a = from[o], to = Math.fround(d + cost[o])
        if (to >= left[a]) continue
        left[a] = to; next[a] = b
        let i = n++
        while (i) { const p = (i - 1) >> 1; if (keys[p] <= to) break; keys[i] = keys[p]; ids[i] = ids[p]; i = p }
        keys[i] = to; ids[i] = a
      }
    }
    this.ways.set(goal, w); if (this.ways.size > 300) this.ways.delete(this.ways.keys().next().value!)
    return w
  }
  /** Things that move are chased by way of their neighbourhood until they are close, so their ways are thought out once too. */
  private rough(goal: number, here: number) {
    const s = this.spots, x = s[goal * 3], y = s[goal * 3 + 1], z = s[goal * 3 + 2]
    if (Math.hypot(x - s[here * 3], z - s[here * 3 + 2]) < 6) return goal
    const key = `${Math.round(x / 2)},${Math.round(y / 1.5)},${Math.round(z / 2)}`, known = this.areas.get(key)
    if (known === undefined) this.areas.set(key, goal)
    return known ?? goal
  }
  /** Whether one can simply run from here to a place without leaving the floor. */
  private straight(x: number, y: number, z: number, n: number) {
    const bx = this.spots[n * 3], bz = this.spots[n * 3 + 2], l = Math.hypot(bx - x, bz - z), steps = Math.ceil(l / 0.3)
    for (let k = 1; k <= steps; k++) {
      let ok = false
      for (let c = this.square(x + ((bx - x) * k) / steps, z + ((bz - z) * k) / steps), m = this.first[c]; m < this.first[c + 1]; m++) if (Math.abs(this.spots[m * 3 + 1] - y) < 0.55) { y = this.spots[m * 3 + 1]; ok = true; break }
      if (!ok) return false
    }
    return Math.abs(y - this.spots[n * 3 + 1]) < 0.1
  }
  /** What to do next on the way from `a` to `b`. */
  next(a: P3, b: P3): Leg {
    const here = this.near(...a, true), at = this.near(...b), goal = at < 0 || here < 0 ? -1 : this.rough(at, here), end: Leg = { x: b[0], y: b[1], z: b[2], how: 'there', rope: 0, jet: false, from: -1, to: -1, left: 0, eye: b }
    if (goal < 0 || goal === here) return end
    const { left, next } = this.way(goal), s = this.spots
    if (left[here] >= FAR) return end
    let far = here
    for (let k = 0; k < 12 && far !== goal && Math.hypot(s[far * 3] - a[0], s[far * 3 + 2] - a[2]) < 3.5; k++) far = next[far]
    const eye: P3 = [s[far * 3], s[far * 3 + 1], s[far * 3 + 2]]
    const leg = (n: number, how: Leg['how'], from: number, rope = 0): Leg => ({ x: s[n * 3], y: s[n * 3 + 1], z: s[n * 3 + 2], how, rope, jet: how === 'climb' && this.jets.has(`${from},${n}`), from, to: next[from], left: left[here], eye })
    let best = -1
    for (let n = here, k = 0; k < 14 && n !== goal; k++) {
      const to = next[n], up = s[to * 3 + 1] - s[n * 3 + 1], l = Math.hypot(s[to * 3] - s[n * 3], s[to * 3 + 2] - s[n * 3 + 2])
      if (l > 1.6 || (up > STEP && up > l * 1.12)) {
        // A rope or a climb: first get to where it starts.
        if (best >= 0 && Math.hypot(s[n * 3] - a[0], s[n * 3 + 2] - a[2]) > 0.45) return leg(n, 'walk', here)
        return l > 1.6 ? leg(to, 'rope', n, this.ropeTo(to, n)) : leg(to, 'climb', n)
      }
      // Down from a ledge right where it goes down, not slantwise into the post of a door.
      if (up < -STEP && best >= 0 && Math.hypot(s[n * 3] - a[0], s[n * 3 + 2] - a[2]) > 0.45) return leg(best, 'walk', here)
      if (k === 0 || this.straight(a[0], a[1], a[2], to) || up < -STEP) best = to; else break
      if (up < -STEP) break
      n = to
    }
    return best < 0 ? end : leg(best, 'walk', here)
  }
  /** Remembers that a step did not work out, so everybody looks for another way. */
  avoid({ from, to }: Leg) {
    if (from < 0) return
    for (let o = this.start[to]; o < this.start[to + 1]; o++) if (this.from[o] === from) this.cost[o] += 12
    this.ways.clear()
  }
  /** The rope that leads from one place to another. */
  private ropeTo(to: number, from: number) {
    const s = this.spots, d = (p: P3, n: number) => Math.hypot(p[0] - s[n * 3], p[2] - s[n * 3 + 2])
    let best = 0, least = FAR
    this.map.zips!.forEach((z, i) => { const e = Math.min(d(z.a, to), d(z.b, to)), l = Math.hypot(z.b[0] - z.a[0], z.b[2] - z.a[2]), t = Math.max(0, Math.min(1, ((s[from * 3] - z.a[0]) * (z.b[0] - z.a[0]) + (s[from * 3 + 2] - z.a[2]) * (z.b[2] - z.a[2])) / (l * l))), off = d([z.a[0] + (z.b[0] - z.a[0]) * t, 0, z.a[2] + (z.b[2] - z.a[2]) * t], from); if (e + off < least) { least = e + off; best = i } })
    return best
  }
  /** Where to take off to fly through a ring, from either side, and where to start running for it: rather on the side where the core lies. Null when nothing leads there. */
  launch(ring: P3): { off: P3; run: P3 } | null {
    const s = this.spots, core = this.map.spots.find(p => p.kind === 5)?.at ?? ring
    let best: { off: P3; run: P3 } | null = null, least = FAR
    for (let n = 0; n < s.length / 3; n++) {
      const [x, y, z] = s.subarray(n * 3), dx = ring[0] - x, dz = ring[2] - z, l = Math.hypot(dx, dz), up = ring[1] - 1.08 - y
      if (l < 5.4 || l > 8.6 || Math.abs(dx) < l * 0.8 || up < 0.4 || up > 4) continue
      const bad = Math.abs(l - 6.9) + Math.abs(dz) * 0.5 + Math.hypot(x - core[0], z - core[2]) * 0.1
      if (bad >= least) continue
      // A jump, then the jet, at a run of 7.7 m a second.
      let free = true
      for (let t = 0.1; t * 7.7 < l + 0.8 && free; t += 0.1) free = this.fits(x + (dx / l) * t * 7.7, y + Math.min(up, t < 0.2 ? t * 4.7 : 0.94 + (t - 0.2) * 5.4) + 0.05, z + (dz / l) * t * 7.7, 1.7)
      const back = this.near(x - (dx / l) * 3, y, z - (dz / l) * 3)
      if (!free || back < 0 || !this.straight(s[back * 3], s[back * 3 + 1], s[back * 3 + 2], n)) continue
      least = bad; best = { off: [x, y, z], run: [s[back * 3], s[back * 3 + 1], s[back * 3 + 2]] }
    }
    return best
  }
  /** Any place, or one within `r` metres of a point. Only one square in nine counts, so ways are thought out once and used again. */
  any(at?: P3, r = 0): P3 {
    for (let k = 0; k < 40; k++) {
      const snap = (v: number, v0: number) => v0 + (Math.floor((v - v0) / CELL / 3) * 3 + 1.5) * CELL, [x0, z0, x1, z1] = this.map.bounds
      const x = snap(at ? at[0] + (Math.random() - 0.5) * 2 * r : x0 + Math.random() * (x1 - x0), this.x0), z = snap(at ? at[2] + (Math.random() - 0.5) * 2 * r : z0 + Math.random() * (z1 - z0), this.z0), c = this.square(x, z), many = this.first[c + 1] - this.first[c]
      if (!many) continue
      const n = this.first[c] + Math.floor(Math.random() * many), y = this.spots[n * 3 + 1]
      if (this.reached(n) && (!at || Math.hypot(x - at[0], z - at[2]) < r && Math.abs(y - at[1]) < 4)) return [x, y, z]
    }
    return at ?? [0, 0, 0]
  }
}
