/** Is any kit the one right answer? Two people with the same hands fight at 5, 12, 25 and 45 m, one with the kit, one with the same gun as issued: `bun tools/kits.ts [kills a cell] [gun, or -1] [all]`.
 *  A cell is the part of the kills that went to the kit, in percent. Without `all` it is one part at a time, with it every kit a gun can carry, and only the ends of the list are printed. `FAR=3,6,9` asks about other distances.
 *  Runs the real rules. Hands tremble, lag behind and have to find the target first; whoever wins goes on to the next with what is left in the magazine. */
import { availableParallelism } from 'node:os'
import { Core, type Room } from '../shared/core.ts'
import { kitsFor, partInfo, partOf, partsFor, SLOTS, withPart } from '../shared/kits.ts'
import * as L from '../shared/layout.ts'
import { Builder, type GameMap } from '../shared/map.ts'
import { stormbreak } from '../shared/maps/stormbreak.ts'
import { MAINS } from '../shared/modes.ts'
import { Sim } from '../shared/sim.ts'

export const FARS = (process.env.FAR ?? '5,12,25,45').split(',').map(Number), NAMES = ['Ripsaw', 'Hornet', 'Verdict', 'Anvil', 'Sidekick', 'Breaker', 'Mauler']
/** Steps between two pulls of the trigger; 0 holds it. */
const PULL = [0, 0, 0, 14, 9, 0, 0], P = L.Player, G = L.Gun, W = L.PlayerWords, LONG = 60 * 12
const b = new Builder().box('concrete', -80, -1, -80, 80, 0, 80).spawn(0, 0, 10, 0).spawn(1, 0, -10, 0).spot(2, 0, [0, 0, 0], [4, 3, 4]).spot(2, 0, [9, 0, 0], [4, 3, 4])
const plain = { ...stormbreak, id: 'plain', solids: b.solids, props: [], spots: b.spots, zips: [], ground: undefined, water: undefined, bounds: [-80, -80, 80, 80] } as GameMap

/** One pair of hands. */
class Hands {
  sway = [0, 0]; tremble = [0, 0]; dir = 1; flip = 0; pulled = -99; up = 0; open = 0; late = 0; pull = 0
  was: number[] = []
}
/** From the hip, aimed, or with the pistol. */
export type Way = 0 | 1 | 2
export const WAYS = ['from the hip', 'aimed', 'with the pistol']
export type Side = { gun: number; kit: number; way: Way }

export class Versus {
  readonly sim: Sim; private readonly inside: { ps: Room; m: Room }; private n = 1
  constructor(core: Core, private seed = 99) {
    this.sim = new Sim(core, plain); this.sim.sit(0, 0, 0, false); this.sim.sit(1, 1, 0, false); this.sim.start(L.M_ZONE, 9999, 99999, 7)
    this.inside = this.sim as unknown as { ps: Room; m: Room }
    while (this.sim.get('phase') !== 1) this.sim.tick()
  }
  private rnd() { return (this.seed = (this.seed * 48271) % 2147483647) / 2147483647 }
  private bell() { return (this.rnd() + this.rnd() + this.rnd() + this.rnd() - 2) * 1.73 }

  /** Fights until there were this many kills. Returns how many of them were the first one's. */
  fight(a: Side, b: Side, far: number, kills: number) { return (this.half([a, b], far, kills >> 1) + 1 - this.half([b, a], far, kills >> 1)) / 2 }
  /** Two shots in the same step go to the lower seat a little more often, so both sit in both. */
  private half(sides: readonly [Side, Side], far: number, kills: number) {
    const { sim } = this, { f, u } = this.inside.ps, m = this.inside.m, guns = sides.map(s => sim.arsenal.of(s.gun, s.kit)), pistol = sim.arsenal.of(L.SIDEARM)
    let won = 0, done = 0, dry = 0
    const fresh = (i: number) => {
      const o = i * W, seq = u[o + P.seq]
      u.fill(0, o, o + W); u[o + P.seq] = seq; u[o + P.active] = u[o + P.alive] = u[o + P.ground] = 1; u[o + P.team] = i; u[o + P.main] = sides[i].gun; u[o + P.kit] = sides[i].kit
      f[o + P.height] = 1.8; f[o + P.boost] = 1; u[o + P.ammo_a] = guns[i][G.mag]; u[o + P.ammo_b] = pistol[G.mag]; u[o + P.slot] = sides[i].way === 2 ? 1 : 0
    }
    fresh(0); fresh(1)
    while (done < kills && dry < 20) {
      m.f[L.Match.clock] = 500; m.u[L.Match.score_a] = m.u[L.Match.score_b] = 0
      const h = [new Hands(), new Hands()]
      for (const i of [0, 1]) {
        const o = i * W, k = h[i]
        // A third of the time one waits with the sights up already.
        const ready = sides[i].way > 0 && this.rnd() < 0.33
        f[o + P.x] = this.bell(); f[o + P.y] = 0; f[o + P.z] = i ? -far : 0; f[o + P.vx] = f[o + P.vz] = 0; f[o + P.hp] = 100; f[o + P.ads] = ready ? 1 : 0; f[o + P.fire_cd] = 0; f[o + P.kick_p] = f[o + P.kick_y] = 0
        k.dir = this.rnd() < 0.5 ? 1 : -1; k.sway = [this.bell() * 0.07, this.bell() * 0.035]; k.late = 9 + Math.abs(this.bell()) * 6; k.up = ready ? 1 : 0; k.open = ready ? 20 : 0
      }
      let over = false
      for (let t = 0; t < LONG && !over; t++) {
        for (const i of [0, 1]) h[i].was.push(f[i * W + P.x])
        const go = this.n++
        for (const i of [0, 1]) sim.input(i, [{ seq: go, view: sim.get('tick') - 3, ...this.play(sides[i], guns[i], h[i], h[1 - i], i, far, t) }])
        sim.tick()
        for (const e of sim.events) if (e.kind === L.E_KILL) { done++; if (e.a === 0) won++; over = true; this.next(sides, e.b, fresh) }
      }
      if (!over) { dry++; fresh(0); fresh(1) }
    }
    return done ? won / done : 0.5
  }
  /** The one who fell comes back whole. The other has a moment, sometimes enough for a new magazine and sometimes not. */
  private next(sides: readonly [Side, Side], fell: number, fresh: (i: number) => void) {
    const { f, u } = this.inside.ps, i = 1 - fell, o = i * W, g = this.sim.arsenal.of(sides[i].gun, sides[i].kit), mag = g[G.mag]; fresh(fell)
    if (sides[i].way === 2) { u[o + P.ammo_b] = 12; f[o + P.reload_t] = 0; return }
    let rest = 0.4 + this.rnd() * 3.2
    if (u[o + P.slot]) { u[o + P.slot] = 0; rest -= g[G.raise] + 0.2 }
    u[o + P.ammo_b] = 12; f[o + P.swap_t] = f[o + P.reload_t] = f[o + P.melee_t] = 0
    if (u[o + P.ammo_a] >= mag * 0.7) return
    if (g[G.each]) { u[o + P.ammo_a] = Math.max(1, Math.min(mag, u[o + P.ammo_a] + Math.floor(Math.max(0, rest) / g[G.reload]))); return }
    // Whoever is not done when the next one comes along has to see it through.
    if (rest >= g[G.reload]) u[o + P.ammo_a] = mag; else f[o + P.reload_t] = g[G.reload] - Math.max(0, rest)
  }
  /** What one of them does in this step. */
  private play(s: Side, g: Float32Array, h: Hands, foe: Hands, i: number, far: number, t: number) {
    const { f, u } = this.inside.ps, o = i * W, slot = u[o + P.slot], id = slot ? L.SIDEARM : s.gun, zoom = slot ? 1.15 : g[G.zoom], ads = f[o + P.ads], aimed = s.way === 1 || (slot > 0 && far > 9)
    if (t >= h.flip) { h.flip = t + 20 + this.rnd() * 40; h.dir = this.rnd() < 0.5 ? 1 : -1 } else if (Math.abs(f[o + P.x]) > 3) h.dir = -Math.sign(f[o + P.x])
    // What one sees is three steps old, and the rules know that. The eyes are a tenth of a second behind it, and guess where a steady target will be.
    const { was } = foe, at = (n: number) => was[Math.max(0, t - n)], now = at(3), back = at(9), speed = (back - at(15)) * 10, way = i ? -1 : 1, x = (back + speed * 0.1 - f[o + P.x]) * way, still = (1 - ads * 0.35) / (1 + ads * (zoom ** 0.6 - 1))
    // A strong scope steadies the hands, but while it comes up the target is lost for a moment, and the nearer it is the longer.
    if (h.up < 0.5 && ads >= 0.5) { const lost = Math.log(zoom) * 2.2 * Math.max(1, 14 / far) ** 0.5; h.sway[0] += this.bell() * 0.03 * lost; h.sway[1] += this.bell() * 0.015 * lost }
    h.up = ads; h.open = ads >= 1 ? h.open + 1 : 0
    // The climb is learned. The way it wanders sideways only in part.
    for (const k of [0, 1]) { h.tremble[k] += -h.tremble[k] * 0.07 + this.bell() * (k ? 0.0042 : 0.006) * still; if (t > h.late) h.sway[k] *= aimed && zoom > 3 ? 0.92 : 0.9 }
    const yaw = Math.atan2(-x, far) + h.tremble[0] + h.sway[0] - f[o + P.kick_y] * 0.5, pitch = Math.atan2(1.26 - 1.66, far) + h.tremble[1] + h.sway[1] - f[o + P.kick_p] * 0.8
    const off = Math.abs(yaw + f[o + P.kick_y] - Math.atan2(-(now - f[o + P.x]) * way, far)), high = Math.abs(pitch + f[o + P.kick_p] - Math.atan2(-0.4, far)), size = 0.3 / far + 0.004, one = id === 2 || id === 5
    // Whoever has one shot waits until the sight is on the body, and needs a moment to see where it is through a strong scope.
    const on = one ? off < 0.26 / far && high < 0.45 / far : off < size * 2.5, ready = !aimed || (one ? h.open > Math.log(zoom) * 6 : ads > 0.7)
    let keys = aimed && t > h.late * 0.6 ? L.ADS : 0
    // One shot is a decision, and the finger needs a moment for it. By then the sight has moved on.
    if (one && h.pull && t >= h.pull) { h.pull = 0; h.pulled = t; return this.move(h, way, yaw, pitch, i, keys | L.FIRE) }
    if (!slot && !u[o + P.ammo_a] && f[o + P.fire_cd] <= 0 && f[o + P.reload_t] <= 0 && g[G.reload] > 0.8 && f[o + P.swap_t] <= 0) keys = L.SWAP
    else if (on && ready && t > h.late && (PULL[id] ? t - h.pulled >= PULL[id] : true)) { if (one) h.pull ||= t + 4 + Math.floor(this.rnd() * 4); else { keys |= L.FIRE; h.pulled = t } }
    return this.move(h, way, yaw, pitch, i, keys)
  }
  /** Sideways on the ground, whichever way one looks: the second of them looks the other way. */
  private move(h: Hands, way: number, yaw: number, pitch: number, i: number, keys: number) { return { keys, mx: h.dir * way * Math.cos(yaw), my: -h.dir * way * Math.sin(yaw), yaw: yaw + (i ? Math.PI : 0), pitch } }
}

/** Everybody fights the way that suits what they hold. That is the way of `them`, who fight as well as they can, unless another one is clearly better. */
export function best(v: Versus, gun: number, kit: number, far: number, kills: number, them: Way): Way {
  const won = ([0, 1, 2] as const).map(way => (way === 2 && far < 9 ? 0 : v.fight({ gun, kit, way }, { gun, kit: 0, way: them }, far, kills) + (way === them ? 0.06 : 0)))
  return won.indexOf(Math.max(...won)) as Way
}
export const share = (v: Versus, gun: number, kit: number, far: number, kills: number, issued: Way) => v.fight({ gun, kit, way: best(v, gun, kit, far, kills / 5, issued) }, { gun, kit: 0, way: issued }, far, kills)
export const kitName = (gun: number, kit: number) => SLOTS.flatMap((_, s) => { const p = partOf(kit, s); return p ? [partInfo(gun, s, p).name] : [] }).join(' + ') || 'As issued'

type Ask = { gun: number; kits: number[]; kills: number; ways: Way[]; seed: number }
type Row = { gun: number; kit: number; won: number[] }
declare const self: { onmessage: ((e: MessageEvent<Ask>) => void) | null; postMessage(x: unknown): void }
if (!Bun.isMainThread) {
  const core = await Core.load(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer())
  // Without kits the question is how the gun as issued fights best at each distance.
  self.onmessage = e => { const { gun, kits, kills, ways, seed } = e.data, v = new Versus(core, seed); self.postMessage(kits.length ? kits.map(kit => ({ gun, kit, won: FARS.map((far, k) => share(v, gun, kit, far, kills, ways[k])) })) : FARS.map(far => best(v, gun, 0, far, 800, best(v, gun, 0, far, 400, 1)))) }
  self.postMessage('ready')
} else if (import.meta.main) {
  const kills = +(process.argv[2] ?? 1000), only = +(process.argv[3] ?? -1), all = process.argv[4] === 'all', guns = only < 0 ? [...MAINS] : [only]
  /** Hands the questions out to as many as there is room for. */
  const work = async <T,>(asks: Ask[]) => {
    const out: T[] = Array(asks.length); let next = 0
    await Promise.all(Array.from({ length: Math.min(asks.length, Math.ceil(availableParallelism() * 0.5)) }, () => new Promise<void>(done => {
      const w = new Worker(import.meta.url); let at = -1
      w.onmessage = e => { if (at >= 0) out[at] = e.data as T; if (next < asks.length) w.postMessage(asks[(at = next++)]); else { w.terminate(); done() } }
    })))
    return out
  }
  const ways = await work<Way[]>(guns.map(gun => ({ gun, kits: [], kills, ways: [], seed: 99 + gun }))), asks: Ask[] = []
  guns.forEach((gun, i) => {
    console.log(`${NAMES[gun]} as issued: ${FARS.map((far, k) => `${far} m ${WAYS[ways[i][k]]}`).join(', ')}`)
    const kits = all ? kitsFor(gun).slice(1) : [0, ...SLOTS.flatMap((_, s) => partsFor(gun, s).slice(1).map(p => withPart(0, s, p)))], many = all ? 6 : 1
    for (let k = 0; k < kits.length; k += many) asks.push({ gun, kits: kits.slice(k, k + many), kills, ways: ways[i], seed: 1000 + asks.length * 77 })
  })
  const rows = (await work<Row[]>(asks)).flat(), mean = (r: Row) => r.won.reduce((a, x) => a + x, 0) / r.won.length, wide = all ? 62 : 16
  for (const gun of guns) {
    const mine = rows.filter(r => r.gun === gun); if (all) mine.sort((a, b) => mean(b) - mean(a))
    console.log(`\n${NAMES[gun].padEnd(wide)}${FARS.map(x => `${x} m`.padStart(6)).join('')}   mean${all ? `   (${mine.length} kits, ${mine.filter(r => mean(r) > 0.57).length} over 57, ${mine.filter(r => mean(r) < 0.43).length} under 43)` : ''}`)
    for (const r of all && mine.length > 16 ? [...mine.slice(0, 8), ...mine.slice(-8)] : mine) console.log(kitName(gun, r.kit).padEnd(wide) + r.won.map(x => (x * 100).toFixed(0).padStart(6)).join('') + `  ${(mean(r) * 100).toFixed(1).padStart(5)}`)
  }
}
