/** Where a body can stand on a map, floor above floor, and the way from anywhere to anywhere: on foot, up ledges and down drops.
 *  For the bots and the test players. */
import { Arsenal } from '../../shared/arsenal.ts'
import type { Core, Room } from '../../shared/core.ts'
import * as L from '../../shared/layout.ts'
import type { GameMap } from '../../shared/map.ts'
import { flow, NEVER as FAR, type Net } from './flow.ts'

const CELL = 0.5, TALL = 1.75, STEP = 0.5, CLIMB = 2.6
/** What nobody stands on: fences and rails, and what stops only bullets. */
const FLOOR = L.THIN | L.CLIP | L.SHOT
const AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const
const HERE = [[0, 0], ...AROUND] as const
type P3 = readonly [number, number, number]
/** The next thing to do on a way: get to a place, `to`, from the place before it, `from`. `left` what the whole way still costs, `eye` a place a few steps further on, to look at. */
export type Leg = { x: number; y: number; z: number; how: 'there' | 'walk' | 'climb'; from: number; to: number; left: number; eye: P3 }

/** What takes seconds to find out about a map. */
export type Known = { spots: Float32Array; first: Int32Array; start: Int32Array; from: Int32Array; cost: Float32Array; open: Uint8Array }

export class Nav {
  readonly w; private hit: Room; private readonly own: Room; private readonly cmd: Room; private readonly ev: Room; private readonly log: Room
  private readonly x0: number; private readonly z0: number; private readonly nx: number; private readonly nz: number
  /** The places, three numbers each, and where each square's places start. */
  readonly spots: Float32Array; private readonly first: Int32Array
  /** For each place who can get there: from where, at what cost. */
  private readonly start: Int32Array; private readonly from: Int32Array; private readonly cost: Float32Array; private plain: Float32Array
  /** 3 for places one can get to and away from again, 2 for those one can only leave. */
  private open: Uint8Array | null = null
  private readonly arsenal: Arsenal; private ways = new Map<number, { left: Float32Array; next: Int32Array }>(); private readonly areas = new Map<string, number>()

  constructor(readonly core: Core, readonly map: GameMap, had?: Known) {
    this.arsenal = new Arsenal(core)
    const [x0, z0, x1, z1] = map.bounds, places: number[] = [], first: number[] = []
    this.w = core.world(map); this.hit = core.room(L.HitWords); this.own = core.room(L.PlayerWords); this.cmd = core.room(L.CmdWords); this.ev = core.room(L.EventWords * 32); this.log = core.room(1); this.x0 = x0; this.z0 = z0; this.nx = Math.ceil((x1 - x0) / CELL); this.nz = Math.ceil((z1 - z0) / CELL)
    if (had) { ({ spots: this.spots, first: this.first, start: this.start, from: this.from, open: this.open } = had); this.cost = had.cost.slice(); this.plain = had.cost; return }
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
    // Along the middle of a way rather than along its wall: a place without neighbours all around costs more.
    const room = new Uint8Array(into.length)
    for (let a = 0; a < into.length; a++) for (const b of out[a]) if (Math.abs(this.spots[b * 3] - this.spots[a * 3]) < 0.6 && Math.abs(this.spots[b * 3 + 2] - this.spots[a * 3 + 2]) < 0.6 && Math.abs(this.spots[b * 3 + 1] - this.spots[a * 3 + 1]) < 0.6) room[a]++
    // And one step out from that a little more, so corners are taken wide.
    into.forEach((l, b) => { const k = room[b] < 8 ? 1.4 : out[b].some(n => room[n] < 8) ? 1.12 : 1; if (k > 1) for (let i = 1; i < l.length; i += 2) l[i] *= k })
    const total = into.reduce((n, l) => n + l.length / 2, 0)
    this.start = new Int32Array(into.length + 1); this.from = new Int32Array(total); this.cost = new Float32Array(total)
    into.forEach((l, b) => { let o = this.start[b]; for (let k = 0; k < l.length; k += 2, o++) { this.from[o] = l[k]; this.cost[o] = l[k + 1] } this.start[b + 1] = o })
    // Only places one can get to and away from again count: not the tops of walls, not pits.
    const home = map.spots.find(x => x.kind === 1)!.at, seen = new Uint8Array(into.length), todo = [this.near(...home)]
    for (let n: number | undefined; (n = todo.pop()) !== undefined;) if (!(seen[n] & 1)) { seen[n] |= 1; todo.push(...out[n]) }
    todo.push(this.near(...home))
    for (let n: number | undefined; (n = todo.pop()) !== undefined;) if (!(seen[n] & 2)) { seen[n] |= 2; for (let o = this.start[n]; o < this.start[n + 1]; o++) todo.push(this.from[o]) }
    this.open = seen; this.plain = this.cost.slice()
  }
  /** What one found out, without what one has learnt since. */
  get known(): Known { return { spots: this.spots, first: this.first, start: this.start, from: this.from, cost: this.plain, open: this.open! } }
  /** Makes every place as much dearer to go to as `by` says. */
  protected price(by: (n: number) => number) { this.dear = by; this.worn = false; for (let n = 0; n + 1 < this.start.length; n++) { const k = by(n); for (let o = this.start[n]; o < this.start[n + 1]; o++) this.cost[o] = this.plain[o] * k } this.ways.clear() }
  private dear = (_: number) => 1; private worn = false
  /** Takes back all that whoever ran here has left behind: the ground as it was measured. */
  forget() { if (this.worn) this.price(this.dear) }
  /** The places in the square under a point, floor above floor. */
  *column(x: number, z: number) { for (let c = this.square(x, z), n = this.first[c]; n < this.first[c + 1]; n++) yield n }
  /** All its ways. */
  protected get net(): Net { return { start: this.start, from: this.from, cost: this.cost } }
  cast(x: number, y: number, z: number, dx: number, dy: number, dz: number, max: number, skip = L.THIN | L.CLIP) { this.core.call.slam_cast(this.w.at, this.w.count, x, y, z, dx, dy, dz, max, skip, this.hit.at, 1); return this.hit.u[L.Hit.hit] ? this.hit.f[L.Hit.t] : FAR }
  private fits(x: number, y: number, z: number, tall = TALL) { return this.core.call.slam_fits(this.w.at, this.w.count, x, y, z, tall) > 0 }
  /** How many rounds a gun holds. */
  mag(id: number, kit: number) { return this.arsenal.of(id, kit)[L.Gun.mag] }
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
      if (!this.climbs(a, b)) return 0
      return long + 3 + up * 3
    }
    if (up < -STEP && up > -14) return this.fits(bx, by + 0.05, bz, TALL - up) && this.fits(mx, ay + 0.05, mz) ? long + 0.5 - up * 0.25 : 0
    return 0
  }
  /** Really climbs from a to b, under the rules. Returns whether that works. */
  private climbs(a: number, b: number) {
    const { f, u } = this.own, { f: cf, u: cu } = this.cmd, s = this.spots, P = L.Player, C = L.Cmd, [bx, by, bz] = s.subarray(b * 3), yaw = Math.atan2(s[a * 3] - bx, s[a * 3 + 2] - bz)
    u.fill(0); f[P.x] = s[a * 3]; f[P.y] = s[a * 3 + 1] + 0.002; f[P.z] = s[a * 3 + 2]; f[P.height] = 1.8; f[P.hp] = 100; u[P.alive] = u[P.ground] = 1
    for (let t = 0; t < 75; t++) {
      const away = Math.hypot(bx - f[P.x], bz - f[P.z])
      if (t > 8 && u[P.ground]) return away < 0.8 && Math.abs(f[P.y] - by) < 0.45
      cu[C.seq] = t; cu[C.keys] = t < 6 ? L.JUMP : 0; cf[C.my] = away < 0.15 ? 0 : 1; cf[C.yaw] = away < 0.15 ? yaw : Math.atan2(f[P.x] - bx, f[P.z] - bz); this.log.u[0] = 0
      this.core.call.slam_predict(this.own.at, 1, this.w.at, this.w.count, this.cmd.at, 1, 0, 0, 0, 0, this.ev.at, 32, this.log.at, 1)
    }
    return false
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
  /** The place under somebody's feet, also while they are in the air above it, or -1. Next to a wall or a crate the square beside theirs counts. */
  under(x: number, y: number, z: number) {
    let best = -1, least = 1e9
    for (const [i, j] of HERE) { for (let c = this.square(x + i * CELL, z + j * CELL), n = this.first[c]; n < this.first[c + 1]; n++) { const up = y - this.spots[n * 3 + 1], d = up < -0.6 ? -up * 4 : Math.abs(up); if (d < least) { least = d; best = n } } if (least < 2.5) break }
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
    w = flow(this.net, [goal])
    this.ways.set(goal, w); if (this.ways.size > 500) this.ways.delete(this.ways.keys().next().value!)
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
    const here = this.near(...a, true), at = this.near(...b), goal = at < 0 || here < 0 ? -1 : this.rough(at, here), end: Leg = { x: b[0], y: b[1], z: b[2], how: 'there', from: -1, to: -1, left: 0, eye: b }
    if (goal < 0 || goal === here) return end
    const { left, next } = this.way(goal), s = this.spots
    if (left[here] >= FAR) return end
    let far = here
    for (let k = 0; k < 12 && far !== goal && Math.hypot(s[far * 3] - a[0], s[far * 3 + 2] - a[2]) < 3.5; k++) far = next[far]
    const eye: P3 = [s[far * 3], s[far * 3 + 1], s[far * 3 + 2]]
    const leg = (n: number, how: Leg['how'], from: number): Leg => ({ x: s[n * 3], y: s[n * 3 + 1], z: s[n * 3 + 2], how, from, to: next[from], left: left[here], eye })
    let best = -1
    for (let n = here, k = 0; k < 14 && n !== goal; k++) {
      const to = next[n], up = s[to * 3 + 1] - s[n * 3 + 1], l = Math.hypot(s[to * 3] - s[n * 3], s[to * 3 + 2] - s[n * 3 + 2])
      if (up > STEP && up > l * 1.12) {
        // First get to where the climb starts.
        if (best >= 0 && Math.hypot(s[n * 3] - a[0], s[n * 3 + 2] - a[2]) > 0.45) return leg(n, 'walk', here)
        return leg(to, 'climb', n)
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
    this.worn = true
    for (let o = this.start[to]; o < this.start[to + 1]; o++) if (this.from[o] === from) this.cost[o] += 12
    this.ways.clear()
  }
  /** Any place, or one within `r` metres of a point, not on the floor above it. Only one square in nine counts, so ways are thought out once and used again. */
  any(at?: P3, r = 0): P3 {
    for (let k = 0; k < 40; k++) {
      const snap = (v: number, v0: number) => v0 + (Math.floor((v - v0) / CELL / 3) * 3 + 1.5) * CELL, [x0, z0, x1, z1] = this.map.bounds
      const x = snap(at ? at[0] + (Math.random() - 0.5) * 2 * r : x0 + Math.random() * (x1 - x0), this.x0), z = snap(at ? at[2] + (Math.random() - 0.5) * 2 * r : z0 + Math.random() * (z1 - z0), this.z0), c = this.square(x, z), many = this.first[c + 1] - this.first[c]
      if (!many) continue
      const n = this.first[c] + Math.floor(Math.random() * many), y = this.spots[n * 3 + 1]
      if (this.reached(n) && (!at || Math.hypot(x - at[0], z - at[2]) < r && Math.abs(y - at[1]) < 2.6)) return [x, y, z]
    }
    return at ?? [0, 0, 0]
  }
}
