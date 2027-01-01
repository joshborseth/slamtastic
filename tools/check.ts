/** Looks a map over before anybody plays on it: `bun tools/check.ts <map> [minutes]`. Says which spawns, zones and goals do not work,
 *  then lets somebody run, slide and climb about without a plan for that long and says where they got stuck, got out or fell. */
import { Core } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import { inSpot, type GameMap } from '../shared/map.ts'
import { wholeMap } from '../shared/maps/index.ts'
import { Nav } from '../server/bots/nav.ts'

const P = L.Player, C = L.Cmd
type Place = readonly [number, number, number]
const say = (p: ArrayLike<number>) => `(${[p[0], p[1], p[2]].map(v => v.toFixed(1)).join(', ')})`

/** One body under the rules, without a match around it. */
export class Body {
  readonly own; readonly f; readonly u; private cmd; private ev; private log; private w; private seq = 0
  constructor(readonly core: Core, map: GameMap) { this.w = core.world(map); this.own = core.room(L.PlayerWords); this.cmd = core.room(L.CmdWords); this.ev = core.room(L.EventWords * 32); this.log = core.room(1); this.f = this.own.f; this.u = this.own.u }
  put(x: number, y: number, z: number) { this.u.fill(0); this.f[P.x] = x; this.f[P.y] = y; this.f[P.z] = z; this.f[P.height] = 1.8; this.u[P.alive] = 1; this.f[P.hp] = 100 }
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
  const reach = (p: Place) => { const n = nav.near(...p); return n < 0 ? 99 : Math.hypot(nav.spots[n * 3] - p[0], nav.spots[n * 3 + 1] - p[1], nav.spots[n * 3 + 2] - p[2]) }
  for (const s of [...of(1), ...of(6), ...of(8)]) {
    const [x, y, z] = s.at, drop = nav.cast(x, y + 0.5, z, 0, -1, 0, 9) - 0.5
    if (!fits(x, y + 0.02, z, 1.8)) bad.push(`spawn ${say(s.at)} is inside something`)
    else if (drop > 0.6) bad.push(`spawn ${say(s.at)} hangs ${drop.toFixed(1)} m above the floor`)
    else if (reach(s.at) > 1.2) bad.push(`spawn ${say(s.at)} has no way to the rest of the map`)
  }
  for (const s of of(6).length ? [...of(2), ...of(3), ...of(4), ...of(9)] : []) {
    let n = 0
    for (let k = 0; k < nav.spots.length; k += 3) if (inSpot(s, nav.spots[k], nav.spots[k + 1], nav.spots[k + 2]) && nav.reached(k / 3)) n++
    if (n < 12) bad.push(`${({ 2: 'zone', 3: 'site', 4: 'goal', 9: 'Control zone' } as Record<number, string>)[s.kind]} ${say(s.at)} has only ${n / 4} square metres one can get to`)
  }
  for (const s of of(5)) if (reach(s.at) > 1.6) bad.push(`the core at ${say(s.at)} is out of reach`)

  // Somebody without a plan.
  let seed = 4711
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, [x0, z0, x1, z1] = map.bounds, stuck = new Map<string, Place>(), wedged = new Map<string, Place>(), out = new Map<string, Place>(), fell = new Map<string, Place>(), note = (m: Map<string, Place>, p: Place, wide = 3) => { const k = p.map(v => Math.round(v / wide)).join(); if (!m.has(k)) m.set(k, p) }
  let yaw = 0, turn = 0, keys = 0, hop = 0, my = 1, mx = 0, least: number[] = [], most: number[] = [], since = 0, inside = 0
  /** Tries every way out of a place: on foot, crouched and with a jump. */
  const trapped = ([x, y, z]: Place) => {
    for (let k = 0; k < 48; k++) {
      body.put(x, y + 0.002, z); body.u[P.ground] = 1
      for (let t = 0; t < 110; t++) { body.step(k & 32 ? L.CROUCH : k & 16 && t < 6 ? L.JUMP : 0, ((k & 15) / 16) * 6.2832, 1); const p = body.at; if (Math.hypot(p[0] - x, p[2] - z) > 1.2) return false }
    }
    return true
  }
  const again = () => { const s = of(1), at = s[Math.floor(rnd() * s.length)].at; body.put(at[0], at[1], at[2]); since = 0 }
  again()
  for (let n = 0; n < minutes * 3600; n++) {
    if (n % 24 === 0) {
      keys = (rnd() < 0.7 ? L.SPRINT : 0) | (rnd() < 0.12 ? L.CROUCH : 0) | (rnd() < 0.1 ? L.USE : 0); hop = rnd() < 0.45 ? 1 : 0; turn = rnd() < 0.5 ? 0 : (rnd() - 0.5) * 0.14; my = rnd() < 0.85 ? 1 : rnd() * 2 - 1; mx = rnd() < 0.6 ? 0 : rnd() * 2 - 1
      if (rnd() < 0.25) yaw = rnd() * 6.28
    }
    yaw += turn
    const t = n % 24, up = hop && t < 5 ? L.JUMP : 0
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
