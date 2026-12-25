/** Looks a map over before anybody plays on it: `bun tools/check.ts <map> [minutes]`. Says which spawns, zones, rings and ropes do not work,
 *  then lets somebody run, climb and fly about without a plan for that long and says where they got stuck, got out or fell. */
import { Core } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import type { GameMap } from '../shared/map.ts'
import { wholeMap } from '../shared/maps/index.ts'
import { Nav } from './nav.ts'

const P = L.Player, C = L.Cmd, HANDS = 1.62
type Place = readonly [number, number, number]
const say = (p: ArrayLike<number>) => `(${[p[0], p[1], p[2]].map(v => v.toFixed(1)).join(', ')})`

/** One body under the rules, without a match around it. */
export class Body {
  readonly own; readonly f; readonly u; private cmd; private ev; private log; private w; private seq = 0
  constructor(readonly core: Core, map: GameMap) { this.w = core.world(map); this.own = core.room(L.PlayerWords); this.cmd = core.room(L.CmdWords); this.ev = core.room(L.EventWords * 32); this.log = core.room(1); this.f = this.own.f; this.u = this.own.u }
  put(x: number, y: number, z: number) { this.u.fill(0); this.f[P.x] = x; this.f[P.y] = y; this.f[P.z] = z; this.f[P.height] = 1.8; this.f[P.boost] = 1; this.u[P.alive] = 1; this.f[P.hp] = 100 }
  get at(): Place { return [this.f[P.x], this.f[P.y], this.f[P.z]] }
  step(keys: number, yaw: number, my: number, mx = 0, pitch = 0) {
    const { u, f } = this.cmd
    u[C.seq] = ++this.seq; u[C.keys] = keys; f[C.mx] = mx; f[C.my] = my; f[C.yaw] = yaw; f[C.pitch] = pitch; this.log.u[0] = 0
    this.core.call.slam_predict(this.own.at, 1, this.w.at, this.w.count, this.cmd.at, 1, 0, 0, 0, 0, this.ev.at, 32, this.log.at, 1)
  }
}

export function check(core: Core, map: GameMap, minutes = 20, nav = new Nav(core, map)) {
  const bad: string[] = [], odd: string[] = [], body = new Body(core, map), of = (kind: number) => map.spots.filter(s => s.kind === kind), fits = (x: number, y: number, z: number, h: number) => core.call.slam_fits(nav.w.at, nav.w.count, x, y, z, h) > 0

  // Where people come in, and where they have to go.
  const home = of(1)[0].at, reach = (p: Place) => { const n = nav.near(...p); return n < 0 ? 99 : Math.hypot(nav.spots[n * 3] - p[0], nav.spots[n * 3 + 1] - p[1], nav.spots[n * 3 + 2] - p[2]) }
  for (const s of [...of(1), ...of(6), ...of(8)]) {
    const [x, y, z] = s.at, drop = nav.cast(x, y + 0.5, z, 0, -1, 0, 9) - 0.5
    if (!fits(x, y + 0.02, z, 1.8)) bad.push(`spawn ${say(s.at)} is inside something`)
    else if (drop > 0.6) bad.push(`spawn ${say(s.at)} hangs ${drop.toFixed(1)} m above the floor`)
    else if (reach(s.at) > 1.2) bad.push(`spawn ${say(s.at)} has no way to the rest of the map`)
  }
  for (const s of of(6).length ? [...of(2), ...of(3)] : []) {
    let n = 0
    for (let k = 0; k < nav.spots.length; k += 3) if (Math.abs(nav.spots[k] - s.at[0]) < s.size[0] && Math.abs(nav.spots[k + 2] - s.at[2]) < s.size[2] && nav.spots[k + 1] > s.at[1] - 0.6 && nav.spots[k + 1] < s.at[1] + s.size[1] && nav.reached(k / 3)) n++
    if (n < 12) bad.push(`${s.kind === 2 ? 'zone' : 'site'} ${say(s.at)} has only ${n / 4} square metres one can get to`)
  }
  for (const s of of(5)) if (reach(s.at) > 1.6) bad.push(`the core at ${say(s.at)} is out of reach`)
  for (const s of of(6).length ? of(4) : []) if (!nav.launch(s.at)) odd.push(`ring ${say(s.at)} has no straight run-up`)

  // Every rope, both ways: from where one can grab it near one end to the other end.
  map.zips?.forEach((zip, i) => {
    let ways = 0
    for (const [a, b] of [[zip.a, zip.b], [zip.b, zip.a]]) {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l], yaw = Math.atan2(-d[0], -d[2]), name = `rope ${i} from ${say(a)}`
      let from = -1, least = 4.5
      for (let n = 0; n < nav.spots.length / 3; n++) {
        const x = nav.spots[n * 3], h = nav.spots[n * 3 + 1] + HANDS, z = nav.spots[n * 3 + 2], t = Math.max(0.8, (x - a[0]) * d[0] + (h - a[1]) * d[1] + (z - a[2]) * d[2]), r: Place = [a[0] + d[0] * t, a[1] + d[1] * t, a[2] + d[2] * t]
        if (t < least && nav.reached(n) && Math.hypot(x - r[0], h - r[1], z - r[2]) < 1.6 && nav.see([x, h - 0.36, z], [r[0], r[1] - 0.1, r[2]])) { least = t; from = n }
      }
      if (from < 0) continue
      ways++
      body.put(nav.spots[from * 3], nav.spots[from * 3 + 1] + 0.03, nav.spots[from * 3 + 2]); body.step(0, yaw, 0); body.step(L.USE, yaw, 0)
      if (!body.u[P.zip]) { bad.push(`${name} cannot be grabbed from ${say(body.at)}`); continue }
      let far = 0
      for (let n = 0; body.u[P.zip] && n < 3600; n++) { far = body.f[P.zip_v] < 0 ? l - body.f[P.zip_at] : body.f[P.zip_at]; body.step(0, yaw, 0) }
      if (l - far > 1.6) bad.push(`${name} drops people after ${far.toFixed(1)} of ${l.toFixed(1)} m, at ${say(body.at)}: something is in the way`)
    }
    if (!ways) bad.push(`rope ${i} from ${say(zip.a)} to ${say(zip.b)} cannot be reached at either end`)
    if (ways === 1) odd.push(`rope ${i} from ${say(zip.a)} to ${say(zip.b)} works one way only`)
  })

  // USE plants and defuses. Where a rope hangs in reach, it would take the rope instead.
  for (const s of of(6).length ? of(3) : []) map.zips?.forEach(({ a, b }, i) => {
    for (let k = 0; k <= 200; k++) { const [x, y, z] = [0, 1, 2].map(c => a[c] + ((b[c] - a[c]) * k) / 200); if (Math.hypot(Math.max(0, Math.abs(x - s.at[0]) - s.size[0]), Math.max(0, y - s.at[1] - HANDS), Math.max(0, Math.abs(z - s.at[2]) - s.size[2])) < 1.8) return void bad.push(`rope ${i} hangs in reach of the site ${say(s.at)} and takes the USE key from whoever wants to plant`) }
  })

  // Somebody without a plan.
  let seed = 4711
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, [x0, z0, x1, z1] = map.bounds, stuck = new Map<string, Place>(), wedged = new Map<string, Place>(), out = new Map<string, Place>(), fell = new Map<string, Place>(), note = (m: Map<string, Place>, p: Place, wide = 3) => { const k = p.map(v => Math.round(v / wide)).join(); if (!m.has(k)) m.set(k, p) }
  let yaw = 0, turn = 0, keys = 0, jet = 0, my = 1, mx = 0, least: number[] = [], most: number[] = [], since = 0, inside = 0
  /** Tries every way out of a place: on foot, crouched, with a jump and with the jet. */
  const trapped = ([x, y, z]: Place) => {
    for (let k = 0; k < 64; k++) {
      body.put(x, y + 0.002, z); body.u[P.ground] = 1
      for (let t = 0; t < 110; t++) { body.step(k & 32 ? (k & 16 ? L.CROUCH : 0) : t < 6 || (k & 16 && t > 11 && t < 46) ? L.JUMP : 0, ((k & 15) / 16) * 6.2832, 1); const p = body.at; if (Math.hypot(p[0] - x, p[2] - z) > 1.2) return false }
    }
    return true
  }
  const again = () => { const s = of(1), at = s[Math.floor(rnd() * s.length)].at; body.put(at[0], at[1], at[2]); since = 0 }
  again()
  for (let n = 0; n < minutes * 3600; n++) {
    if (n % 24 === 0) {
      keys = (rnd() < 0.7 ? L.SPRINT : 0) | (rnd() < 0.12 ? L.CROUCH : 0) | (rnd() < 0.1 ? L.USE : 0); jet = rnd() < 0.45 ? 1 + rnd() * 6 : 0; turn = rnd() < 0.5 ? 0 : (rnd() - 0.5) * 0.14; my = rnd() < 0.85 ? 1 : rnd() * 2 - 1; mx = rnd() < 0.6 ? 0 : rnd() * 2 - 1
      if (rnd() < 0.25) yaw = rnd() * 6.28
    }
    yaw += turn
    const t = n % 24, up = jet ? (t < 5 || (t > 9 && t < 9 + jet * 3) ? L.JUMP : 0) : 0
    body.step(keys | up, yaw, my, mx)
    const p = body.at
    // A fifth of a second inside something is a bug in the rules, not in the map.
    if (fits(p[0], p[1] + 0.03, p[2], body.f[P.height] - 0.06)) inside = 0; else if (++inside === 12) note(wedged, p)
    if (body.u[P.ground] && (p[0] < x0 - 1 || p[0] > x1 + 1 || p[2] < z0 - 1 || p[2] > z1 + 1)) note(out, p)
    if (body.f[P.deep_t] > 1.5 || body.f[P.wet] > 3.2 || p[1] < -30 || (body.f[P.vy] < -31 && !body.u[P.ground])) { note(fell, p, 8); again(); continue }
    if (since++ === 0) { least = [...p]; most = [...p] }
    for (let k = 0; k < 3; k++) { least[k] = Math.min(least[k], p[k]); most[k] = Math.max(most[k], p[k]) }
    if (since > 420) { if (Math.hypot(most[0] - least[0], most[2] - least[2]) < 0.6) { if (trapped(p)) note(stuck, p); again() } else since = 0 }
    if (n % 5400 === 5399) again()
  }
  for (const p of stuck.values()) bad.push(`one gets stuck at ${say(p)}`)
  for (const p of wedged.values()) bad.push(`a body is wedged into something at ${say(p)}`)
  for (const p of out.values()) odd.push(`one can stand outside the map at ${say(p)}`)
  if (fell.size) odd.push(`people drown or fall at ${[...fell.values()].map(say).join(' ')}`)
  return { bad, odd }
}

if (import.meta.main) {
  const id = process.argv[2] ?? 'drydock', core = await Core.load(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer()), { bad, odd } = check(core, wholeMap(id), +(process.argv[3] ?? 240))
  for (const b of bad) console.log('WRONG ', b)
  for (const o of odd) console.log('look  ', o)
  console.log(`${id}: ${bad.length ? `${bad.length} things to put right` : 'fine'}`)
}
