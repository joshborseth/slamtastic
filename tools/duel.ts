/** How long each gun takes to kill somebody who strafes, from the hip and aimed: `bun tools/duel.ts [duels a cell]`. Runs the real rules with hands that tremble, lag behind and have to find the target first.
 *  The clock starts with the gun up but not aimed. A cell is the middle of all duels in seconds, `-` when half of them took over 15, and how many duels it would win against the other main guns at that range. */
import { Core, type Room } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import { Builder, type GameMap } from '../shared/map.ts'
import { stormbreak } from '../shared/maps/stormbreak.ts'
import { Sim } from '../shared/sim.ts'

export const FAR = [3, 6, 10, 15, 25, 40], NAMES = ['Ripsaw', 'Hornet', 'Verdict', 'Anvil', 'Sidekick', 'Breaker', 'Mauler'], ORDER = [0, 1, 5, 3, 2, 6, 4]
/** Steps between two pulls of the trigger; 0 holds it. */
const PULL = [0, 0, 0, 14, 9, 0, 0], P = L.Player, W = L.PlayerWords, LONG = 900
const b = new Builder().box('concrete', -80, -1, -80, 80, 0, 80).spawn(0, 0, 10, 0).spawn(1, 0, -10, 0).spot(2, 0, [0, 0, 0], [4, 3, 4]).spot(2, 0, [9, 0, 0], [4, 3, 4])
const plain = { ...stormbreak, id: 'plain', solids: b.solids, props: [], spots: b.spots, zips: [], ground: undefined, water: undefined, bounds: [-80, -80, 80, 80] } as GameMap

export class Duel {
  readonly sim: Sim; private readonly inside: { ps: Room; m: Room }; private n = 1; seed = 99
  constructor(core: Core) {
    this.sim = new Sim(core, plain); this.sim.sit(0, 0, 0, false); this.sim.sit(1, 1, 0, false); this.sim.start(L.M_ZONE, 9999, 99999, 7)
    this.inside = this.sim as unknown as { ps: Room; m: Room }
    while (this.sim.get('phase') !== 1) this.sim.tick()
  }
  private rnd() { return (this.seed = (this.seed * 48271) % 2147483647) / 2147483647 }
  private bell() { return (this.rnd() + this.rnd() + this.rnd() + this.rnd() - 2) * 1.73 }
  private readonly zooms: number[] = []
  private zoom(id: number) { return (this.zooms[id] ??= (() => { const r = this.sim.core.room(L.GunWords); this.sim.core.call.slam_gun(id, r.at, 1); return r.f[L.Gun.zoom] })()) }
  /** One duel, or several one after the other: seconds to the last kill, and how many of the shots hit. */
  fight(id: number, far: number, aimed: boolean, foes = 1) {
    this.zoom(id)
    const { sim } = this, { f, u } = this.inside.ps
    const m = this.inside.m; m.f[L.Match.clock] = 500; m.u[L.Match.score_a] = m.u[L.Match.score_b] = 0
    for (const [i, z] of [[0, 0], [1, -far]] as const) {
      const o = i * W, seq = u[o + P.seq]
      u.fill(0, o, o + W); u[o + P.seq] = seq; u[o + P.active] = u[o + P.alive] = u[o + P.ground] = 1; u[o + P.team] = i; u[o + P.main] = id === L.SIDEARM ? 0 : id; u[o + P.slot] = id === L.SIDEARM ? 1 : 0
      f[o + P.z] = z; f[o + P.height] = 1.8; f[o + P.boost] = 1; f[o + P.hp] = 100; u[o + P.ammo_a] = sim.mags[u[o + P.main]]; u[o + P.ammo_b] = sim.mags[L.SIDEARM]
    }
    const was: number[] = [], sway = [this.bell() * 0.07, this.bell() * 0.035], tremble = [0, 0], dir = [1, -1], flip = [0, 0]
    let shots = 0, hits = 0, pulled = -99, up = 0, open = 0
    for (let t = 0; t < LONG; t++) {
      for (const i of [0, 1]) if (t >= flip[i]) { flip[i] = t + 20 + this.rnd() * 40; dir[i] = this.rnd() < 0.5 ? 1 : -1 } else if (Math.abs(f[i * W + P.x]) > 3) dir[i] = -Math.sign(f[i * W + P.x])
      was.push(f[W + P.x])
      // What one sees is three steps old, and the rules know that. The eyes are a tenth of a second behind it, and guess where a steady target will be.
      const now = was[Math.max(0, t - 3)], back = was[Math.max(0, t - 9)], speed = (back - was[Math.max(0, t - 15)]) * 10, x = back + speed * 0.1 - f[P.x], ads = f[P.ads], still = (1 - ads * 0.35) / (1 + ads * (this.zoom(id) ** 0.6 - 1))
      // A strong scope steadies the hands, but while it comes up the target is lost for a moment.
      if (up < 0.5 && ads >= 0.5) { sway[0] += this.bell() * 0.03 * (this.zoom(id) - 1); sway[1] += this.bell() * 0.015 * (this.zoom(id) - 1) }
      up = ads; open = ads >= 1 ? open + 1 : 0
      for (const i of [0, 1]) { tremble[i] += -tremble[i] * 0.07 + this.bell() * (i ? 0.0042 : 0.006) * still; sway[i] *= aimed && this.zoom(id) > 3 ? 0.92 : 0.9 }
      const yaw = Math.atan2(-x, far) + tremble[0] + sway[0] - f[P.kick_y] * 0.75, pitch = Math.atan2(1.26 - 1.66, far) + tremble[1] + sway[1] - f[P.kick_p] * 0.75
      const off = Math.abs(yaw + f[P.kick_y] - Math.atan2(-(now - f[P.x]), far)), size = 0.3 / far + 0.004, one = id === 2 || id === 5, high = Math.abs(pitch + f[P.kick_p] - Math.atan2(-0.4, far))
      // Whoever has one shot waits until the sight is on the body, and needs a moment to see where it is through a strong scope.
      const on = one ? off < 0.26 / far && high < 0.45 / far : off < size * 2.5, ready = !aimed || (this.zoom(id) > 3 ? open > 9 : ads > (one ? 0.97 : 0.7))
      let keys = aimed ? L.ADS : 0
      if (on && ready && t > 5 && (PULL[id] ? t - pulled >= PULL[id] : one ? t - pulled > 3 : true)) { keys |= L.FIRE; pulled = t }
      const go = this.n++
      sim.input(0, [{ seq: go, keys, mx: dir[0] * 0.8 * Math.cos(yaw), my: -dir[0] * 0.8 * Math.sin(yaw), yaw, pitch, view: sim.get('tick') - 3 }]); sim.input(1, [{ seq: go, keys: 0, mx: dir[1], my: 0, yaw: 0, pitch: 0, view: 0 }])
      sim.tick()
      for (const e of sim.events) { if (e.kind === L.E_SHOT && e.a === 0) shots++; if (e.kind === L.E_HIT && e.a === 0) hits++; if (e.kind === L.E_KILL) {
        if (!--foes) return { t: (t + 1) / 60, shots, hits }
        // The next one, somewhere else.
        const o = W; u[o + P.alive] = 1; f[o + P.hp] = 100; f[o + P.spawn_t] = 0; f[o + P.x] = this.bell() * 2; was.fill(f[o + P.x]); sway[0] += this.bell() * 0.07; sway[1] += this.bell() * 0.035
      } }
    }
    return { t: 99, shots, hits }
  }
  /** The times of many, in order. */
  many(id: number, far: number, aimed: boolean, many: number, foes = 1) { return Array.from({ length: many }, () => this.fight(id, far, aimed, foes).t).sort((x, y) => x - y) }
}
/** How often somebody with the first times is quicker than somebody with the second. */
export const beats = (a: number[], b: number[]) => a.reduce((n, x) => n + b.reduce((m, y) => m + (x < y ? 1 : x === y ? 0.5 : 0), 0), 0) / a.length / b.length

if (import.meta.main) {
  const d = new Duel(await Core.load(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer())), many = +(process.argv[2] ?? 160), mid = (t: number[]) => t[t.length >> 1]
  const ways = [false, true].map(aimed => ORDER.map(id => FAR.map(far => d.many(id, far, aimed, many)))), best = ORDER.map((_, r) => FAR.map((_, k) => [ways[0][r][k], ways[1][r][k]].sort((a, b) => beats(b, a) - beats(a, b))[0]))
  for (const [title, rows] of [['hip', ways[0]], ['aimed', ways[1]], ['better way', best], ['four, aimed', ORDER.map(id => FAR.map(far => d.many(id, far, true, many >> 1, 4)))]] as const) {
    console.log(`| ${title.padEnd(11)} | ${FAR.map(f => `${f} m`.padEnd(13)).join(' | ')} |\n|-------------|${FAR.map(() => '---------------|').join('')}`)
    // Against the other main guns, one duel each. The pistol is only a second gun.
    const won = rows.map((r, i) => r.map((t, k) => { const them = rows.filter((_, j) => j !== i && ORDER[j] !== L.SIDEARM); return them.reduce((n, x) => n + beats(t, x[k]), 0) / them.length }))
    ORDER.forEach((id, r) => console.log(`| ${NAMES[id].padEnd(11)} | ${rows[r].map((t, k) => { const top = won[r][k] >= Math.max(...won.map(w => w[k])) ? '**' : ''; return `${mid(t) > 90 ? '-' : mid(t).toFixed(2)} ${top}${(won[r][k] * 100).toFixed(0)}%${top}`.padEnd(13) }).join(' | ')} |`))
  }
}
