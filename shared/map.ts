/** Maps are lists of solids, props, lights and places. The rules see only boxes and ramps. The page draws more. */
import { THIN, CLIP, SHOT, SOFT } from './layout.ts'
import { PROPS } from './props.ts'
import { SHAPES } from './shapes.ts'

export type V3 = [number, number, number]
export type Solid = {
  a: V3; b: V3; mat: string
  /** 0 is a box. 1 to 4 are ramps that rise toward +x, -x, +z and -z. 5 is a box turned by `yaw` about its middle. 6 is an upright cylinder as wide as x. */
  kind: number; flags: number; yaw?: number
  tint: number
  /** Rounds the edges by this much, in metres. */
  soft: number
  hidden?: boolean
  /** Its flags before `fitted` left it to bodies. */
  was?: number
  /** Added by `fitted`. */
  made?: boolean
  /** What `snug` cut this from. */
  of?: Solid
}
/** `tilt` leans it about x and z after the yaw, `stretch` scales each axis, `baked` gives it its own patch of the light map (big things that stay put). */
export type Prop = { name: string; at: V3; yaw: number; size: number; tilt?: [number, number]; stretch?: V3; tint?: number; baked?: boolean; move?: Move }
/** How a prop moves on its own, `far` metres (or turns, for swing and spin, in radians) within `every` seconds: `bob` floats on water, `swing` hangs from its origin, `spin` turns, `slide` goes along `along` and back, `sail` goes along it and starts again. */
export type Move = { kind: 'bob' | 'swing' | 'spin' | 'slide' | 'sail'; far: number; every: number; along?: V3; from?: number }
/** Uneven ground: heights in metres on a square grid, row after row along x. The rules walk and shoot on it, the page draws it.
 *  `mix` says how much of each of the four `layers` shows at a node, four bytes a node. */
export type Ground = { x0: number; z0: number; step: number; nx: number; nz: number; h: Float32Array; mix: Uint8Array; layers: [string, string, string, string] }
/** Cloth that moves in the wind, `w` wide and `h` high (or deep), facing `yaw`. `banner` hangs from the middle of its top edge at `at`, torn below, with an emblem of client/ui/emblems.ts.
 *  `awning` is a striped roof with its middle over `at`, whose front edge (toward `yaw`) hangs `lean` metres lower. `sail` hangs from a yard and fills with wind.
 *  `flags` is a string of pennants of that size from `at` to `to`. */
export type Cloth = { kind: 'banner' | 'awning' | 'flags' | 'sail'; at: V3; to?: V3; yaw: number; w: number; h: number; color: number; second?: number; emblem?: string; lean?: number }
/** Grass spread over a place: `name` is `grass`, `meadow` (long), `dune` (on sand) or `reeds`, `many` tufts within `r` metres (35 a square metre is a thick lawn, `r` 10 takes 11000). It only grows where its kind of ground shows. */
export type Plants = { name: string; at: V3; r: number; many: number; size: [number, number]; seed: number }
/** On `frost` nothing falls but a glitter in the air, and snow lies on everything open to the sky, as it does under `snow` and in a `blizzard`. */
export type Weather = 'clear' | 'rain' | 'snow' | 'embers' | 'dust' | 'leaves' | 'frost' | 'blizzard'
/** `mist` is how much a metre of mist hides (0.01 is thin, 0.05 thick), `ground` how many metres deep it lies above `floor`. `shafts` is how strongly
 *  the sun shows in the air (1 is usual), `lamps` the same for lamps. `hazeFar` of the map is how far one sees. */
export type Air = { ground?: number; floor?: number; mist?: number; shafts?: number; lamps?: number }
/** The colour of the finished picture. Each of the first three is a number a channel around 0, 1 and 1. `shade` and `light` are colours the dark and the bright parts lean toward. */
export type Grade = { lift?: V3; gamma?: V3; gain?: V3; saturation?: number; contrast?: number; shade?: number; light?: number }
/** Paint, dirt and damage on a wall or floor, `w` by `h` metres. `yaw` is the way the wall faces, `up` is 1 on a floor and -1 under a ceiling. On a floor the top of the picture points along `yaw`.
 *  Marks that darken: `leak`, `rust`, `dirt` (along the foot of a wall), `moss`, `crack`, `scorch`, `oil`, `rustpatch`. Water on a floor: `puddle`. Paint in `tint`: `arrow`, `stripes`, `line`, `box`, `circle`, `cross`, `text:B-7`, `emblem:vanguard` and `poster:0` to `poster:5`. */
export type Decal = { kind: string; at: V3; yaw: number; up?: number; turn?: number; w: number; h: number; tint?: number; fade?: number }
/** The water around a place. `lagoon` is clear and turquoise over sand, `ocean` blue and lively, `harbour` dark green and calm. `waves` and `foam` make more or less of it, 1 is usual. */
export type Sea = { kind: 'lagoon' | 'ocean' | 'harbour'; waves?: number; foam?: number }
/** Small things that move on their own. `gulls` circle `r` metres around `at`, `moths` flutter within `r` metres of it, `smoke` rises `h` metres from a far chimney `r` metres wide.
 *  `sparks` fly `r` metres a second along `to` and bounce off the floor `h` metres below, `steam` blows `h` metres along `to` and is `r` metres wide there; both come in bursts `every` so many seconds, or all the time.
 *  A `fire` of wood burns on `at`, `r` wide to each side and `h` high.
 *  A `beam` shines from a strong lamp along `to`, `h` metres far and `r` wide out there; with `every` it turns once in so many seconds. For a boat or a lamp give a prop a `move`. */
export type Life = { kind: 'gulls' | 'moths' | 'smoke' | 'sparks' | 'steam' | 'beam' | 'fire'; at: V3; r?: number; h?: number; many?: number; tint?: number; to?: V3; every?: number }
/** `lamp` hangs a lamp there. `halo` is how wide it glows in the air, in metres; lamps have one of their own accord. */
export type Light = { at: V3; color: V3; reach: number; lamp?: boolean; halo?: number }
export type Spot = { kind: number; team: number; at: V3; yaw: number; size: V3 }
/** What a team shouts for a place: one or two short words, no two alike on a map. `at` is the middle of its floor, `size` half its width, its height and half its depth, as with a `Spot`.
 *  Where several lie over each other the smallest counts (a room in a yard, a balcony over a hall). `main` ones are written on the minimap. */
export type Call = { name: string; at: V3; size: V3; main?: boolean }
export type Sign = { text: string; at: V3; yaw: number; w: number; h: number; color: string; style?: 'stencil' | 'hazard' | 'board' | 'paint' }
export type GameMap = {
  id: string; name: string; place: string; sky: keyof typeof SKY_SUN
  /** Where the sun is, as a direction, and its color and strength. */
  sun: V3; sunColor: V3; skyPower: number; haze: number; hazeFar: number; exposure: number
  /** The part worth drawing on the minimap: x0, z0, x1, z1. */
  bounds: [number, number, number, number]
  /** The height most of the place is walked at, if that is not the ground's: what is no higher counts as floor on the minimap. */
  deck?: number
  /** How high the water stands, if there is any, and what it is like. */
  water?: number; sea?: Sea
  /** What the places are called: those of Hardpoint, the bomb sites and the two zones of Control. */
  zones: string[]; sites: [string, string]; points?: [string, string]
  solids: Solid[]; props: Prop[]; lights: Light[]; spots: Spot[]; signs: Sign[]
  /** Every place by the name a team calls it. `callAt` finds the one somebody stands in. */
  calls?: Call[]
  air?: Air; grade?: Grade
  /** Stars from 0 to 1, and a thunderstorm far out. */
  stars?: number; storm?: boolean
  ground?: Ground; cloths?: Cloth[]; plants?: Plants[]; decals?: Decal[]; life?: Life[]; weather?: Weather
  /** Same place at another hour: the id of the map whose name and minimap this one shares. */
  of?: string
}
/** How far around each sky picture its sun is, from 0 to 1. The sky is turned until that matches the map's sun. */
export const SKY_SUN = { dusk: 0.5, noon: 0.5, dawn: 0.5, gold: 0.5, storm: 0.5, night: 0.5, mist: 0.5 }
export const skyTurn = (m: GameMap) => SKY_SUN[m.sky] - (Math.atan2(m.sun[2], m.sun[0]) / (2 * Math.PI) + 0.5)
type Look = Partial<Pick<Solid, 'kind' | 'flags' | 'tint' | 'soft' | 'hidden' | 'yaw'>>
type Placed = Partial<Omit<Prop, 'name' | 'at' | 'yaw'>> & { solid?: boolean; flags?: number }

/** How high the ground is at a place and which way it faces. Undefined outside the grid. Each square is cut from its corner at (x + 1, z) to the one at (x, z + 1). */
export function groundAt(g: Ground, x: number, z: number) {
  const fx = (x - g.x0) / g.step, fz = (z - g.z0) / g.step
  if (!(fx >= 0 && fz >= 0 && fx <= g.nx - 1 && fz <= g.nz - 1)) return
  const i = Math.min(g.nx - 2, Math.floor(fx)), k = Math.min(g.nz - 2, Math.floor(fz)), a = fx - i, b = fz - k, at = k * g.nx + i
  const h00 = g.h[at], h10 = g.h[at + 1], h01 = g.h[at + g.nx], h11 = g.h[at + g.nx + 1], near = a + b < 1
  const dx = near ? h10 - h00 : h11 - h01, dz = near ? h01 - h00 : h11 - h10, l = Math.hypot(dx, g.step, dz)
  return { y: near ? h00 + dx * a + dz * b : h11 - dx * (1 - a) - dz * (1 - b), n: [-dx / l, g.step / l, -dz / l] as V3 }
}

/** Whether a point is in a hill, a zone or a site, by the measure of the rules. */
export const inSpot = (s: Pick<Spot, 'at' | 'size'>, x: number, y: number, z: number) => Math.abs(x - s.at[0]) < s.size[0] && Math.abs(z - s.at[2]) < s.size[2] && y > s.at[1] - 0.6 && y < s.at[1] + s.size[1]
/** The name of the place at a point: the smallest that holds it, or else the nearest. */
export function callAt(calls: readonly Call[] | undefined, x: number, y: number, z: number): Call | undefined {
  let best: Call | undefined, least = Infinity
  for (const c of calls ?? []) {
    const { at, size } = c, out = Math.hypot(Math.max(0, Math.abs(x - at[0]) - size[0]), Math.max(0, at[1] - 0.6 - y, y - at[1] - size[1]) * 2, Math.max(0, Math.abs(z - at[2]) - size[2]))
    // Inside, the smaller one wins; outside, any distance counts more than any size.
    const far = out * 1e4 + Math.sqrt(size[0] * size[2]); if (far < least) { least = far; best = c }
  }
  return best
}

/** Small goods that stand in the way, and those of them that are round. */
const GOODS = /^(barrel|drum|gas|barrier|crate|case|generator|carton)$/, ROUND = /^(barrel|drum|gas)$/

/** Barriers with sloping sides: up to which share of its height each layer goes, and which share of the depth it has. */
const SLOPING: Record<string, number[][]> = { jersey: [[0.1, 1], [0.2, 0.8], [0.31, 0.6], [1, 0.4]], barrier: [[0.13, 0.98], [0.25, 0.78], [0.4, 0.5], [1, 0.36]] }

export class Builder {
  solids: Solid[] = []; props: Prop[] = []; lights: Light[] = []; spots: Spot[] = []; signs: Sign[] = []
  cloths: Cloth[] = []; plants: Plants[] = []; decals: Decal[] = []; life: Life[] = []; calls: Call[] = []; ground?: Ground

  box(mat: string, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, look: Look = {}) {
    this.solids.push({ a: [x0, y0, z0], b: [x1, y1, z1], mat, kind: 0, flags: 0, tint: 0xffffff, soft: 0, ...look })
    return this
  }
  ramp(mat: string, kind: 1 | 2 | 3 | 4, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, look: Look = {}) {
    return this.box(mat, x0, y0, z0, x1, y1, z1, { kind, ...look })
  }
  /** A box around (x, z), `w` by `d` metres, turned by `yaw`. */
  askew(mat: string, x: number, y0: number, z: number, w: number, y1: number, d: number, yaw: number, look: Look = {}) {
    return this.box(mat, x - w / 2, y0, z - d / 2, x + w / 2, y1, z + d / 2, { kind: 5, yaw, ...look })
  }
  /** An upright cylinder. */
  post(mat: string, x: number, y0: number, z: number, r: number, y1: number, look: Look = {}) {
    return this.box(mat, x - r, y0, z - r, x + r, y1, z + r, { kind: 6, ...look })
  }
  /** Uneven ground from (x0, z0) to (x1, z1). `high` gives the height at a place, `mix` how much of each of the four layers shows there, given the height and how steep it is (0 flat, 1 upright). */
  land(x0: number, z0: number, x1: number, z1: number, step: number, layers: Ground['layers'], high: (x: number, z: number) => number, mix: (x: number, z: number, y: number, steep: number) => number[]) {
    const nx = Math.round((x1 - x0) / step) + 1, nz = Math.round((z1 - z0) / step) + 1, h = new Float32Array(nx * nz), m = new Uint8Array(nx * nz * 4)
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) h[k * nx + i] = high(x0 + i * step, z0 + k * step)
    const at = (i: number, k: number) => h[Math.max(0, Math.min(nz - 1, k)) * nx + Math.max(0, Math.min(nx - 1, i))]
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      const dx = (at(i + 1, k) - at(i - 1, k)) / 2 / step, dz = (at(i, k + 1) - at(i, k - 1)) / 2 / step
      const w = mix(x0 + i * step, z0 + k * step, at(i, k), 1 - 1 / Math.hypot(dx, 1, dz)).map(v => Math.max(0, v)), all = w.reduce((a, b) => a + b, 0) || 1
      for (let c = 0; c < 4; c++) m[(k * nx + i) * 4 + c] = Math.round(((w[c] ?? 0) / all) * 255)
    }
    this.ground = { x0, z0, step, nx, nz, h, mix: m, layers }
    return this
  }
  /** How high the ground is here. */
  high(x: number, z: number) { return (this.ground && groundAt(this.ground, x, z)?.y) ?? 0 }
  /** Stops bodies and nothing else. */
  clip(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
    return this.box('none', x0, y0, z0, x1, y1, z1, { flags: CLIP, hidden: true })
  }
  /** A flight of steps to look at, with a ramp to walk on. */
  stairs(mat: string, kind: 1 | 2 | 3 | 4, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, look: Look = {}) {
    this.ramp('none', kind, x0, y0, z0, x1, y1, z1, { hidden: true })
    const n = Math.round((y1 - y0) / 0.2)
    for (let i = 0; i < n; i++) {
      const lo = i / n, top = y0 + ((y1 - y0) * (i + 0.5)) / n
      const s = [x0, x1, z0, z1]
      if (kind === 1) s[0] = x0 + (x1 - x0) * lo
      if (kind === 2) s[1] = x1 - (x1 - x0) * lo
      if (kind === 3) s[2] = z0 + (z1 - z0) * lo
      if (kind === 4) s[3] = z1 - (z1 - z0) * lo
      this.box(mat, s[0], Math.max(y0, top - 0.32), s[2], s[1], top, s[3], { flags: GHOST, soft: 0.012, ...look })
    }
    return this
  }
  /** A shipping container, 2.44 wide and 2.6 high, along x or z. `open` leaves both ends and the inside free. */
  container(x: number, y: number, z: number, along: 'x' | 'z', tint: number, long = 6.1, open = false) {
    const w = 1.22, h = 2.6, l = long / 2
    const [hx, hz] = along === 'x' ? [l, w] : [w, l]
    const side = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, mat = 'container') =>
      this.box(mat, x + x0, y + y0, z + z0, x + x1, y + y1, z + z1, { tint })
    if (open) {
      side(-hx, h - 0.12, -hz, hx, h, hz)
      this.box('planks', x - hx, y, z - hz, x + hx, y + 0.12, z + hz)
      if (along === 'x') { side(-hx, 0.12, -hz, hx, h - 0.12, -hz + 0.08); side(-hx, 0.12, hz - 0.08, hx, h - 0.12, hz) }
      else { side(-hx, 0.12, -hz, -hx + 0.08, h - 0.12, hz); side(hx - 0.08, 0.12, -hz, hx, h - 0.12, hz) }
    } else side(-hx, 0, -hz, hx, h, hz)
    // The frame stands a little proud of the sheet metal. It is only for the eye.
    const beam = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) =>
      this.box('painted', x + x0, y + y0, z + z0, x + x1, y + y1, z + z1, { tint, flags: GHOST, soft: 0.015 })
    const t = 0.13, o = 0.035
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const px = sx * hx, pz = sz * hz
      beam(Math.min(px + sx * o, px - sx * t), 0, Math.min(pz + sz * o, pz - sz * t), Math.max(px + sx * o, px - sx * t), h, Math.max(pz + sz * o, pz - sz * t))
    }
    for (const y0 of [-0.005, h - t + 0.02]) {
      for (const s of [-1, 1]) {
        beam(-hx, y0, Math.min(s * (hz + o), s * (hz - t)), hx, y0 + t, Math.max(s * (hz + o), s * (hz - t)))
        beam(Math.min(s * (hx + o), s * (hx - t)), y0, -hz, Math.max(s * (hx + o), s * (hx - t)), y0 + t, hz)
      }
    }
    if (!open) for (const s of [-1, 1]) for (const k of [-0.72, -0.32, 0.32, 0.72]) {
      // Lock rods on the doors.
      if (along === 'x') beam(Math.min(s * (hx + 0.02), s * (hx + 0.055)), 0.1, k - 0.02, Math.max(s * (hx + 0.02), s * (hx + 0.055)), h - 0.1, k + 0.02)
      else beam(k - 0.02, 0.1, Math.min(s * (hz + 0.02), s * (hz + 0.055)), k + 0.02, h - 0.1, Math.max(s * (hz + 0.02), s * (hz + 0.055)))
    }
    return this
  }
  /** A railing bullets pass through, along x or z. */
  rail(x0: number, y: number, z0: number, x1: number, z1: number, tint = 0xb58a2a) {
    const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0)
    const long = alongX ? x1 - x0 : z1 - z0, n = Math.max(1, Math.round(long / 1.6))
    this.box('none', x0 - 0.04, y, z0 - 0.04, x1 + 0.04, y + 1.05, z1 + 0.04, { flags: THIN, hidden: true })
    const bar = (a: V3, b: V3) => this.box('painted', a[0], a[1], a[2], b[0], b[1], b[2], { flags: GHOST, tint, soft: 0.012 })
    for (const h of [0.52, 1.0]) bar([x0 - 0.025, y + h, z0 - 0.025], [x1 + 0.025, y + h + 0.05, z1 + 0.025])
    for (let i = 0; i <= n; i++) {
      const px = alongX ? x0 + (long * i) / n : x0, pz = alongX ? z0 : z0 + (long * i) / n
      bar([px - 0.025, y, pz - 0.025], [px + 0.025, y + 1.05, pz + 0.025])
    }
    return this
  }
  // ---- Trim: only for the eye. `p` runs through the wall, `a` along it. ----
  /** A piece on a wall that runs along x or z. */
  trim(along: 'x' | 'z', p0: number, p1: number, a0: number, a1: number, y0: number, y1: number, mat: string, look: Look = {}) {
    return along === 'x' ? this.box(mat, a0, y0, p0, a1, y1, p1, { flags: GHOST, ...look }) : this.box(mat, p0, y0, a0, p1, y1, a1, { flags: GHOST, ...look })
  }
  /** What holds up the wall over a door or a hole, its edges, and a sill if it does not reach the floor. */
  opening(along: 'x' | 'z', p0: number, p1: number, a0: number, a1: number, y0: number, y1: number, tint: number, sill = 0xa9a396) {
    this.trim(along, p0 - 0.05, p1 + 0.05, a0 - 0.28, a1 + 0.28, y1 - 0.012, y1 + 0.3, 'painted', { tint, soft: 0.015 })
    this.trim(along, p0 - 0.09, p1 + 0.09, a0 - 0.28, a1 + 0.28, y1 + 0.26, y1 + 0.3, 'painted', { tint, soft: 0.01 })
    for (const a of [a0, a1]) this.trim(along, p0 - 0.02, p1 + 0.02, a - 0.035, a + 0.035, y0, y1, 'painted', { tint, soft: 0.01 })
    if (y0 > 0.3) this.trim(along, p0 - 0.09, p1 + 0.09, a0 - 0.12, a1 + 0.12, y0 - 0.09, y0 + 0.012, 'concrete', { tint: sill, soft: 0.02 })
    return this
  }
  /** A blind industrial window with a steel frame, on both faces of a wall. */
  window(along: 'x' | 'z', p0: number, p1: number, a0: number, a1: number, y0: number, y1: number, tint = 0x353b3d, across = 4, down = 3, sill = 0xa9a396) {
    this.trim(along, p0 - 0.012, p1 + 0.012, a0, a1, y0, y1, 'glass')
    const bar = (b0: number, b1: number, h0: number, h1: number, out = 0.035) => this.trim(along, p0 - out, p1 + out, b0, b1, h0, h1, 'painted', { tint, soft: 0.008 })
    for (let i = 0; i <= across; i++) { const a = a0 + ((a1 - a0) * i) / across, w = i % across ? 0.018 : 0.045; bar(a - w, a + w, y0, y1, i % across ? 0.03 : 0.045) }
    for (let i = 0; i <= down; i++) { const y = y0 + ((y1 - y0) * i) / down, w = i % down ? 0.018 : 0.045; bar(a0, a1, y - w, y + w, i % down ? 0.03 : 0.045) }
    this.trim(along, p0 - 0.1, p1 + 0.1, a0 - 0.14, a1 + 0.14, y0 - 0.16, y0 - 0.04, 'concrete', { tint: sill, soft: 0.02 })
    return this.trim(along, p0 - 0.04, p1 + 0.04, a0 - 0.2, a1 + 0.2, y1 + 0.04, y1 + 0.3, 'concrete', { tint: sill, soft: 0.02 })
  }
  /** A round pipe with collars, from (x, y, z) onward. */
  pipe(along: 'x' | 'y' | 'z', x: number, y: number, z: number, long: number, r: number, tint = 0x6b7173, mat = 'painted', every = 2.6) {
    const piece = (from: number, to: number, w: number) => along === 'x' ? this.box(mat, x + from, y - w, z - w, x + to, y + w, z + w, { flags: GHOST, tint, soft: w }) : along === 'y' ? this.box(mat, x - w, y + from, z - w, x + w, y + to, z + w, { flags: GHOST, tint, soft: w }) : this.box(mat, x - w, y - w, z + from, x + w, y + w, z + to, { flags: GHOST, tint, soft: w })
    piece(0, long, r)
    const n = Math.max(1, Math.round(long / every)), half = Math.min(0.05, r * 0.4)
    for (let i = 0; i <= n; i++) { const at = Math.min(long - half, Math.max(half, (long * i) / n)); piece(at - half, at + half, r * 1.25 + 0.008) }
    return this
  }
  /** A steel box on a wall with a conduit going up. `out` is the way it faces along p. */
  fusebox(along: 'x' | 'z', p: number, out: 1 | -1, a: number, y: number, top: number, tint = 0x7c8480) {
    const at = (d0: number, d1: number, a0: number, a1: number, y0: number, y1: number, t: number, soft: number) => this.trim(along, Math.min(p + out * d0, p + out * d1), Math.max(p + out * d0, p + out * d1), a0, a1, y0, y1, 'painted', { tint: t, soft })
    at(0, 0.16, a - 0.26, a + 0.26, y, y + 0.74, tint, 0.02); at(0.15, 0.175, a - 0.22, a + 0.22, y + 0.04, y + 0.7, tint, 0.01); at(0.17, 0.2, a + 0.13, a + 0.17, y + 0.3, y + 0.44, 0x202426, 0.008)
    at(0.03, 0.08, a - 0.14, a - 0.09, y + 0.72, top, 0x565c5e, 0.02); return at(0.03, 0.08, a + 0.04, a + 0.09, y + 0.72, top, 0x565c5e, 0.02)
  }
  prop(name: string, x: number, y: number, z: number, yaw = 0, size = 1, solid = true) {
    this.props.push({ name, at: [x, y, z], yaw, size })
    if (!solid || !GOODS.test(name)) return this
    // Round things are round, and what stands askew is a box turned with it: a body slides along both.
    const { min: lo, max: hi } = PROPS[name], [w, h, d] = [0, 1, 2].map(i => (hi[i] - lo[i]) * size), mx = ((lo[0] + hi[0]) / 2) * size, mz = ((lo[2] + hi[2]) / 2) * size, c = Math.cos(yaw), n = Math.sin(yaw), px = x + mx * c + mz * n, pz = z + mz * c - mx * n, look = { hidden: true }
    if (ROUND.test(name)) return this.post('none', px, y, pz, w / 2, y + h, look)
    return this.askew('none', px, y, pz, w, y + h, d, yaw, look).sloping(name, px, y, pz, yaw, [w, h, d])
  }
  /** If this prop is a barrier with sloping sides, leaves the solid just made to bodies, as deep as it is at the hip, and gives bullets one that narrows with it. */
  sloping(name: string, x: number, y: number, z: number, yaw: number, [w, h, d]: readonly [number, number, number]) {
    const layers = SLOPING[name]
    if (!layers) return this
    const { mat } = this.solids.pop()!
    this.askew(mat, x, y, z, w, y + h, d * 0.55, yaw, { hidden: true, flags: THIN })
    layers.forEach(([top, deep], i) => this.askew(mat, x, y + (layers[i - 1]?.[0] ?? 0) * h, z, w, y + top * h, d * deep, yaw, { hidden: true, flags: SHOT }))
    return this
  }
  /** Any prop of the tables, tilted, stretched or painted. `solid` fills it with the boxes from its table, turned with it. */
  thing(name: string, x: number, y: number, z: number, yaw = 0, { solid, flags = 0, ...more }: Placed = {}) {
    const p: Prop = { name, at: [x, y, z], yaw, size: 1, ...more }, info = PROPS[name]
    this.props.push(p)
    if (!solid) return this
    if (!info) throw new Error(`No table knows the prop ${name}`)
    const s = [0, 1, 2].map(i => p.size * (p.stretch?.[i] ?? 1)), c = Math.cos(yaw), n = Math.sin(yaw), quarter = Math.abs(Math.sin(yaw * 2)) < 0.01, side = quarter && Math.abs(n) > 0.5
    for (const b of SHAPES[name] ?? info.boxes) {
      const round = b.length === 5, mx = (round ? b[0] : (b[0] + b[3]) / 2) * s[0], mz = (round ? b[2] : (b[2] + b[5]) / 2) * s[2], px = x + mx * c + mz * n, pz = z + mz * c - mx * n, y0 = y + b[1] * s[1], y1 = y + b[4] * s[1]
      if (round) { this.post('none', px, y0, pz, b[3] * s[0], y1, { hidden: true, flags }); continue }
      const w = (b[3] - b[0]) * s[0], d = (b[5] - b[2]) * s[2]
      if (b[6]) this.askew('none', px, y0, pz, w, y1, d, yaw + b[6], { hidden: true, flags })
      else this.askew('none', px, y0, pz, side ? d : w, y1, side ? w : d, yaw, { hidden: true, flags, ...(quarter ? { kind: 0 } : {}) })
    }
    return this
  }
  cloth(kind: Cloth['kind'], x: number, y: number, z: number, yaw: number, w: number, h: number, color: number, more: Partial<Cloth> = {}) { this.cloths.push({ kind, at: [x, y, z], yaw, w, h, color, ...more }); return this }
/** Spreads grass (see Plants) or any prop within `r` metres. Props stand upright, turned at random, off paths and out of the solids placed so far, at most `steep` leaning ground. */
  grow(name: string, x: number, z: number, r: number, many: number, size: [number, number] = [0.8, 1.25], { seed = this.plants.length + this.props.length + 1, off = /cobble|flag|gravel|concrete|asphalt|slab/, steep = 0.75, ...more }: Placed & { seed?: number; off?: RegExp; steep?: number } = {}) {
    if (!PROPS[name]) { this.plants.push({ name, at: [x, this.high(x, z), z], r, many, size, seed }); return this }
    let n = seed * 7919 + 13; const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647, g = this.ground
    for (let i = 0; i < many; i++) {
      const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * r, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, s = size[0] + rnd() * (size[1] - size[0]), yaw = rnd() * Math.PI * 2, at = g && groundAt(g, px, pz)
      if (g && (!at || at.n[1] < steep || g.layers.reduce((sum, l, j) => sum + (off.test(l) ? g.mix[(Math.round((pz - g.z0) / g.step) * g.nx + Math.round((px - g.x0) / g.step)) * 4 + j] : 0), 0) > 80)) continue
      const y = at?.y ?? 0
      if (this.solids.some(q => px > q.a[0] - 0.2 && px < q.b[0] + 0.2 && pz > q.a[2] - 0.2 && pz < q.b[2] + 0.2 && q.a[1] < y + 1 && q.b[1] > y + 0.05)) continue
      this.thing(name, px, y - 0.03, pz, yaw, { size: s, ...more })
    }
    return this
  }
  decal(kind: string, x: number, y: number, z: number, yaw: number, w: number, h: number, more: Partial<Decal> = {}) { this.decals.push({ kind, at: [x, y, z], yaw, w, h, ...more }); return this }
  alive(kind: Life['kind'], x: number, y: number, z: number, more: Omit<Partial<Life>, 'kind' | 'at'> = {}) { this.life.push({ kind, at: [x, y, z], ...more }); return this }
  light(x: number, y: number, z: number, color: V3, reach = 14, lamp = true, halo?: number) { this.lights.push({ at: [x, y, z], color, reach, lamp, halo }); return this }
  spawn(team: number, x: number, z: number, yaw: number, y = 0, kind = 1) { this.spots.push({ kind, team, at: [x, y, z], yaw, size: [0, 0, 0] }); return this }
  spot(kind: number, team: number, at: V3, size: V3 = [0, 0, 0], yaw = 0) { this.spots.push({ kind, team, at, yaw, size }); return this }
  /** What a team calls the place from (x0, z0) to (x1, z1), `high` metres from the floor at y. */
  call(name: string, x0: number, z0: number, x1: number, z1: number, { y = 0, high = 3, main = false } = {}) { this.calls.push({ name, at: [(x0 + x1) / 2, y, (z0 + z1) / 2], size: [(x1 - x0) / 2, high, (z1 - z0) / 2], ...(main && { main }) }); return this }
  sign(text: string, x: number, y: number, z: number, yaw: number, w: number, h: number, color = '#e8e2d0', style: Sign['style'] = 'stencil') {
    this.signs.push({ text, at: [x, y, z], yaw, w, h, color, style }); return this
  }
}
/** What tools/fit.ts measured, in centimetres: solids that stand in front of what is drawn and are left to bodies, posts that stop everything, and boxes that stop only bullets. */
export type Fits = { mats: string[]; thin: number[][]; posts: number[][]; boxes: number[][] }
/** Lets bullets meet what one sees. Returns how many solids it did not find again: any at all, and the map has changed since it was measured. */
export function fitted(solids: Solid[], fits: Fits) {
  const all = new Map(solids.map(s => [[...s.a, ...s.b].map(v => Math.round(v * 100)).join(), s])); let lost = 0
  for (const t of fits.thin) { const s = all.get(t.join()); if (s) { s.was = s.flags; s.flags |= THIN } else lost++ }
  for (const [rows, flags] of [[fits.posts, 0], [fits.boxes, SHOT]] as const) for (const [mat, ...r] of rows) { const [x0, y0, z0, x1, y1, z1] = r.map(v => v / 100); solids.push({ a: [x0, y0, z0], b: [x1, y1, z1], mat: fits.mats[mat], kind: 0, flags, tint: 0xffffff, soft: 0, hidden: true, made: true }) }
  return lost
}
/** What tools/snug.ts measured, in centimetres: a solid only bodies meet, and the smaller ones that stand in its place because no more than that is drawn. */
export type Snug = { from: number[]; to: number[][] }[]
/** Lets bodies meet what one sees. Comes after `fitted`. Returns how many solids it did not find again, like that. */
export function snug(solids: Solid[], rows: Snug) {
  const all = new Map(solids.map((s, i) => [[...s.a, ...s.b].map(v => Math.round(v * 100)).join(), i])); let lost = 0
  for (const { from, to } of rows) {
    const i = all.get(from.join()), of = i === undefined ? undefined : solids[i]; if (!of) { lost++; continue }
    // The first takes the old one's place and the others go to the end: the number of a solid decides how worn it looks.
    // A lid over nothing goes away, as something nobody can meet.
    if (!to.length) solids[i!] = { ...of, a: [of.a[0], -99, of.a[2]], b: [of.b[0], -98, of.b[2]], of }
    to.forEach((r, k) => { const v = r.map(n => n / 100), s: Solid = { ...of, a: [v[0], v[1], v[2]], b: [v[3], v[4], v[5]], of }; if (k) solids.push(s); else solids[i!] = s })
  }
  return lost
}
/** Drawn, but the rules never hear about it. */
export const GHOST = 256
/** What a bullet gets through where it is thin enough: boards, sheet metal, cloth, glass. Stone, brick, plaster and the thick steel of machines stop it. */
const SOFT_MATS = new Set(['timber', 'planks', 'thatch', 'canvas', 'flag', 'glass', 'plastic', 'corrugated', 'container', 'metal', 'rust'])
export const solidsOf = (m: GameMap) => m.solids.filter(s => !(s.flags & GHOST)).map(s => (SOFT_MATS.has(s.mat) && !(s.flags & (THIN | CLIP | SOFT)) ? { ...s, flags: s.flags | SOFT } : s))
