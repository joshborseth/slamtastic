/** From the key to the effect, in steps of a sixtieth of a second: `bun tools/feel.ts`. Runs the real rules on an empty floor with a wall, a crate and a high ledge. (WASM=file for other rules) */
import { GUN_NAMES } from '../shared/arsenal.ts'
import { Core, type Room } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import { Builder, type GameMap } from '../shared/map.ts'
import { stormbreak } from '../shared/maps/stormbreak.ts'

const P = L.Player
const b = new Builder().box('concrete', -80, -1, -80, 80, 0, 80).box('concrete', 20, 0, -80, 21, 9, 80).box('concrete', -12, 0, -6, -8, 1.2, -2).box('concrete', -22, 0, -6, -18, 1.5, -2).spawn(0, 0, 0, 0).spot(2, 0, [0, 0, 0], [4, 3, 4])
export const floor = { ...stormbreak, id: 'floor', solids: b.solids, props: [], spots: b.spots, ground: undefined, water: undefined, bounds: [-80, -80, 80, 80] } as GameMap

/** One body on the floor, moved by keys. */
export class Feet {
  private w; readonly own: Room; private cmd: Room; readonly ev: Room; private log: Room; private seq = 0; yaw = 0; pitch = 0; heard: number[] = []
  constructor(readonly core: Core, map: GameMap = floor) { this.w = core.world(map); this.own = core.room(L.PlayerWords); this.cmd = core.room(L.CmdWords); this.ev = core.room(L.EventWords * 32); this.log = core.room(1); this.fresh() }
  get f() { return this.own.f } get u() { return this.own.u }
  get speed() { return Math.hypot(this.f[P.vx], this.f[P.vz]) }
  private guns = new Map<number, { f: Float32Array; u: Uint32Array }>()
  gun(id: number) { let g = this.guns.get(id); if (!g) { const r = this.core.room(L.GunWords); this.core.call.slam_gun(id, 0, 0, r.at, 1); this.guns.set(id, (g = { f: r.f.slice(), u: r.u.slice() })); r.free() } return g }
  fresh(id = 0, x = 0, z = 0) {
    this.gun(id); this.gun(0); this.gun(L.SIDEARM)
    const { u, f } = this.own; u.fill(0); this.yaw = this.pitch = 0; this.heard = []
    u[P.alive] = u[P.active] = u[P.ground] = 1; f[P.x] = x; f[P.z] = z; f[P.height] = 1.8; f[P.hp] = 100; u[P.lethal] = L.FRAG; u[P.tac] = L.STUN; u[P.nades] = u[P.tacs] = 1; u[P.second] = L.SIDEARM; u[P.main] = id === L.SIDEARM ? 0 : id; u[P.slot] = id === L.SIDEARM ? 1 : 0; u[P.ammo_a] = this.gun(u[P.main]).u[L.Gun.mag]; u[P.ammo_b] = this.gun(L.SIDEARM).u[L.Gun.mag]
    return this
  }
  /** One step. Returns what happened in it. */
  step(keys = 0, mx = 0, my = 0) {
    const c = this.cmd; c.u[0] = ++this.seq; c.u[1] = keys; c.f[2] = mx; c.f[3] = my; c.f[4] = this.yaw; c.f[5] = this.pitch; c.f[6] = 0; this.log.u[0] = 0
    this.core.call.slam_predict(this.own.at, 1, this.w.at, this.w.count, c.at, 1, 0, 0, 0, 0, this.ev.at, 32, this.log.at, 1)
    return (this.heard = Array.from({ length: this.log.u[0] }, (_, i) => this.ev.u[i * L.EventWords]))
  }
  run(n: number, keys = 0, mx = 0, my = 0) { for (let i = 0; i < n; i++) this.step(keys, mx, my); return this }
  /** Steps until something is so, the one in which it became so included. -1 if it never does. */
  until(so: (p: Feet) => boolean, keys: number | ((n: number) => number) = 0, mx = 0, my = 0, most = 300) { for (let n = 1; n <= most; n++) { this.step(typeof keys === 'number' ? keys : keys(n), mx, my); if (so(this)) return n } return -1 }
}
/** Metres a second over 64 m from standing: with sprint held, and with a slide every `every` steps that is broken off after `low`, and a jump `jump` steps after that (none for -1). */
export function crossing(p: Feet) {
  const go = (keys: (k: number) => number) => { p.fresh(0, 0, 70); const z = p.f[P.z]; let n = 0; while (z - p.f[P.z] < 64 && n < 2000) p.step(keys(n++), 0, 1); return ((z - p.f[P.z]) / n) * 60 }
  return { hold: go(() => L.SPRINT), chain: (every: number, low: number, jump = 2) => go(k => { const t = (k - 40) % every; return k < 40 ? L.SPRINT : L.SPRINT | (t < low ? L.CROUCH : 0) | (jump >= 0 && t >= low + jump && t < low + jump + 2 ? L.JUMP : 0) }) }
}
/** Everything a hand would notice about moving. */
export function moving(p: Feet) {
  const out: Record<string, number> = {}, { SPRINT, CROUCH, JUMP } = L
  out['forward to 90 % of a walk'] = p.fresh().until(q => q.speed > 4.8 * 0.9, 0, 0, 1)
  out['let go to nearly still'] = p.fresh().run(40, 0, 0, 1).until(q => q.speed < 0.8)
  out['left to right, turned round'] = p.fresh().run(40, 0, -1).until(q => q.f[P.vx] > 0, 0, 1); out['left to right, 90 % of full speed'] = p.fresh().run(40, 0, -1).until(q => q.f[P.vx] > 4.8 * 0.9, 0, 1)
  out['sprint to 95 % of a sprint'] = p.fresh().run(40, 0, 0, 1).until(q => q.speed > 6.5 * 0.95, SPRINT, 0, 1)
  out['sprint let go to a walk'] = p.fresh().run(60, SPRINT, 0, 1).until(q => q.speed < 4.8 * 1.08, 0, 0, 1)
  out['jump to off the floor'] = p.fresh().until(q => q.f[P.y] > 0, JUMP)
  out['crouch in a run to sliding'] = p.fresh().run(60, SPRINT, 0, 1).until(q => q.f[P.slide_t] > 0, CROUCH, 0, 1); out['slide, how long'] = p.fresh().run(60, SPRINT, 0, 1).until(q => q.f[P.slide_t] <= 0, CROUCH, 0, 1) - 1
  p.fresh().run(60, SPRINT, 0, 1).run(12, CROUCH, 0, 1); const slid = p.speed; p.step(JUMP | SPRINT, 0, 1); out['jump out of a slide keeps, % of its speed'] = Math.round((100 * p.speed) / slid)
  p.fresh().run(60, SPRINT, 0, 1).run(8, CROUCH, 0, 1); out['slide cancelled to upright'] = p.until(q => q.f[P.height] > 1.75, SPRINT, 0, 1)
  p.fresh().run(60, SPRINT, 0, 1).run(8, CROUCH, 0, 1).run(2, SPRINT, 0, 1); out['slide cancelled and jumped to its speed again'] = p.until(q => q.speed > 7.4, JUMP | SPRINT, 0, 1)
  const { hold, chain } = crossing(p); out['64 m from standing, sprint held, m/s'] = hold
  for (const [name, every, low, jump] of [['slide, cancel, jump every 1.4 s', 84, 12, 2], ['the same every 2 s', 120, 12, 2], ['a clean cancel without the jump', 84, 12, -1], ['a late cancel every 1.4 s', 84, 26, 2], ['slides ridden out', 84, 40, -1], ['a tap every 0.7 s', 42, 7, 2], ['a tap every 0.3 s', 18, 6, 2]] as const) out[`the same, ${name}, % faster`] = (chain(every, low, jump) / hold - 1) * 100
  for (const [far, x, high] of [['1.2 m', -10, 1.2], ['1.5 m', -20, 1.5]] as const) { p.fresh(0, x, 0).run(12, 0, 0, 1); out[`pull up onto ${far}, from the jump`] = p.until(q => q.f[P.y] >= high - 0.01 && q.u[P.ground] === 1, JUMP, 0, 1) }
  p.fresh().run(30, 0, 0, 1).run(4, JUMP, 0, 1); out['turn round in the air'] = p.until(q => q.f[P.vz] > 0, 0, 0, -1)
  p.fresh().run(8, JUMP).run(500); p.fresh().run(4, JUMP); let left = 0; while (!p.u[P.ground]) { p.step(); left++ } p.fresh().run(4, JUMP).run(left - 4); p.step(JUMP); out['jump pressed 3 steps before the floor, off again after'] = p.until(q => q.u[P.ground] === 1 || q.heard.includes(L.E_JUMP), JUMP)
  return out
}
/** And about one gun. Steps, and metres a second. */
export function handling(p: Feet, id: number) {
  const { SPRINT, FIRE, ADS, RELOAD, SWAP } = L, g = p.gun(id), mag = g.u[L.Gun.mag], shot = (q: Feet) => q.heard.includes(L.E_SHOT), other = id === L.SIDEARM ? 0 : L.SIDEARM
  const tap = (n: number, k = FIRE) => (i: number) => (i <= n ? k : 0), ammo = (q: Feet) => q.u[q.u[P.slot] ? P.ammo_b : P.ammo_a]
  p.fresh(id).run(60, SPRINT, 0, 1)
  const out: Record<string, number> = { 'sprint to a shot, trigger held': p.until(shot, FIRE | SPRINT, 0, 1) }
  p.fresh(id).run(60, SPRINT, 0, 1); out['sprint to a shot, trigger tapped'] = p.until(shot, n => (n <= 2 ? FIRE : 0) | SPRINT, 0, 1)
  p.fresh(id).run(60, SPRINT, 0, 1).run(12, L.CROUCH, 0, 1); out['slide to a shot'] = p.until(shot, FIRE | L.CROUCH, 0, 1)
  p.fresh(id).run(60, SPRINT, 0, 1).run(8, L.CROUCH, 0, 1); out['slide cancel to a shot'] = p.until(shot, FIRE, 0, 1)
  p.fresh(id).run(60, SPRINT, 0, 1); out['sprint to aimed in'] = p.until(q => q.f[P.ads] >= 1, ADS, 0, 1)
  out['aim in'] = p.fresh(id).until(q => q.f[P.ads] >= 1, ADS); out['aim out'] = p.fresh(id).run(60, ADS).until(q => q.f[P.ads] <= 0)
  p.fresh(id).step(FIRE); out['reload'] = p.run(1).until(q => q.f[P.reload_t] <= 0 && ammo(q) === mag, tap(2, RELOAD)); p.fresh(id); p.u[id === L.SIDEARM ? P.ammo_b : P.ammo_a] = Math.max(1, mag - 1); out['reload, rounds in after'] = p.until(q => ammo(q) === mag, tap(2, RELOAD))
  p.fresh(other === 0 ? 0 : id); if (id === L.SIDEARM) p.u[P.slot] = 0; else p.u[P.slot] = 1; p.step(SWAP); out['swap to it, to a shot'] = 1 + p.until(shot, n => (n % 6 < 3 ? FIRE : 0))
  p.fresh(id).run(60, 0, 1); out['strafe, m/s'] = p.speed; p.fresh(id).run(90, ADS, 1); out['strafe aimed, m/s'] = p.speed; p.fresh(id).run(60, SPRINT, 0, 1); out['sprint, m/s'] = p.speed
  return out
}
if (import.meta.main) {
  const p = new Feet(await Core.load(await Bun.file(process.env.WASM ?? new URL('../public/slam.wasm', import.meta.url)).arrayBuffer())), n = (x: number) => (Number.isInteger(x) ? `${x}` : x.toFixed(2))
  console.log('| moving | steps |\n|---|---|\n' + Object.entries(moving(p)).map(([k, v]) => `| ${k} | ${n(v)} |`).join('\n'))
  const all = [0, 7, 1, 8, 3, 2, 5, 6, 4].map(id => [GUN_NAMES[id], handling(p, id)] as const)
  console.log(`\n| gun, steps | ${all.map(a => a[0]).join(' | ')} |\n|---|${all.map(() => '---|').join('')}\n` + Object.keys(all[0][1]).map(k => `| ${k} | ${all.map(a => n(a[1][k])).join(' | ')} |`).join('\n'))
}
