/** Two people who see each other at the same moment, each with one gun: who wins how often. `bun tools/duel.ts [duels a pairing]` (WASM=file for other rules)
 *  Runs the real rules with hands that tremble, lag a tenth of a second behind, have to find the target first and hold about two thirds of the kick. Both strafe, both shoot, the hits make both flinch.
 *  Each gun is fired the way that wins more with it at that range: from the hip or aimed. The last table is on paper: every shot on the body, the gun already up. */
import { Core, type Room } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import { Builder, type GameMap } from '../shared/map.ts'
import { stormbreak } from '../shared/maps/stormbreak.ts'
import { Sim } from '../shared/sim.ts'

export const RANGES = [5, 12, 25, 45], NAMES = ['Ripsaw', 'Hornet', 'Verdict', 'Anvil', 'Sidekick', 'Breaker', 'Mauler'], ORDER = [0, 1, 5, 2, 3, 6, 4], MAINS = ORDER.slice(0, 6)
/** Steps between two pulls of the trigger; 0 holds it. */
const PULL = [0, 0, 0, 15, 9, 0, 0], P = L.Player, G = L.Gun, W = L.PlayerWords, LONG = 600
const b = new Builder().box('concrete', -80, -1, -80, 80, 0, 80).spawn(0, 0, 10, 0).spawn(1, 0, -10, 0).spot(2, 0, [0, 0, 0], [4, 3, 4]).spot(2, 0, [9, 0, 0], [4, 3, 4])
const plain = { ...stormbreak, id: 'plain', solids: b.solids, props: [], spots: b.spots, zips: [], ground: undefined, water: undefined, bounds: [-80, -80, 80, 80] } as GameMap
type Hand = { id: number; aimed: boolean; skill: number; sway: number[]; tremble: number[]; dir: number; flip: number; pulled: number; up: number; open: number; slow: number; was: [number, number][] }

export class Duel {
  readonly sim: Sim; readonly guns: Float32Array[] = []; private readonly inside: { ps: Room; m: Room }; private n = 1; seed = 99
  constructor(core: Core) {
    this.sim = new Sim(core, plain); this.sim.sit(0, 0, 0, false); this.sim.sit(1, 1, 0, false); this.sim.start(L.M_ZONE, 9999, 99999, 7)
    this.inside = this.sim as unknown as { ps: Room; m: Room }
    for (let i = 0; i < L.GUNS; i++) { const r = core.room(L.GunWords); core.call.slam_gun(i, r.at, 1); this.guns.push(Float32Array.from(r.u, (n, k) => (L.GunFloats.includes(k) ? r.f[k] : n))) }
    while (this.sim.get('phase') !== 1) this.sim.tick()
  }
  private rnd() { return (this.seed = (this.seed * 48271) % 2147483647) / 2147483647 }
  private bell() { return (this.rnd() + this.rnd() + this.rnd() + this.rnd() - 2) * 1.73 }
  /** One duel. Who won, 0 or 1, or 0.5, and how long it took. */
  fight(ids: readonly [number, number], far: number, aimed: readonly [boolean, boolean]): { won: number; t: number } {
    const { sim, guns } = this, { f, u } = this.inside.ps, m = this.inside.m; m.f[L.Match.clock] = 500; m.u[L.Match.score_a] = m.u[L.Match.score_b] = 0
    const hands = [0, 1].map((i): Hand => {
      const o = i * W, seq = u[o + P.seq], id = ids[i]
      u.fill(0, o, o + W); u[o + P.seq] = seq; u[o + P.active] = u[o + P.alive] = u[o + P.ground] = 1; u[o + P.team] = i; u[o + P.main] = id === L.SIDEARM ? 0 : id; u[o + P.slot] = id === L.SIDEARM ? 1 : 0
      f[o + P.z] = i ? -far / 2 : far / 2; f[o + P.x] = this.bell() * 0.5; f[o + P.height] = 1.8; f[o + P.boost] = 1; f[o + P.hp] = 100; f[o + P.wall_y] = 1000; u[o + P.ammo_a] = sim.mags[u[o + P.main]]; u[o + P.ammo_b] = sim.mags[L.SIDEARM]
      return { id, aimed: aimed[i], skill: 0.85 + this.rnd() * 0.3, sway: [this.bell() * 0.07, this.bell() * 0.035], tremble: [0, 0], dir: this.rnd() < 0.5 ? 1 : -1, flip: 20 + this.rnd() * 40, pulled: -99, up: 0, open: 0, slow: 11 + this.rnd() * 6, was: [] }
    })
    for (let t = 0; t < LONG; t++) {
      for (const i of [0, 1]) hands[i].was.push([f[i * W + P.x], f[i * W + P.z]])
      const go = this.n++, cmds = hands.map((h, i) => {
        const o = i * W, them = hands[1 - i].was, g = guns[h.id], zoom = g[G.zoom], ads = f[o + P.ads], away = Math.abs(f[o + P.z] - f[(1 - i) * W + P.z])
        if (t >= h.flip) { h.flip = t + 20 + this.rnd() * 40; h.dir = this.rnd() < 0.5 ? 1 : -1 } else if (Math.abs(f[o + P.x]) > 3) h.dir = -Math.sign(f[o + P.x])
        // What one sees is three steps old, and the rules know that. The eyes are a tenth of a second behind it, and guess where a steady target will be.
        const seen = them[Math.max(0, t - 3)][0], back = them[Math.max(0, t - 9)][0], speed = (back - them[Math.max(0, t - 15)][0]) * 10, x = back + speed * 0.1 - f[o + P.x], still = (1 - ads * 0.35) / (1 + ads * (zoom ** 0.6 - 1)) * h.skill
        // A strong scope steadies the hands, but while it comes up the target is lost for a moment.
        if (h.up < 0.5 && ads >= 0.5) { h.sway[0] += this.bell() * 0.03 * (zoom - 1); h.sway[1] += this.bell() * 0.015 * (zoom - 1) }
        h.up = ads; h.open = ads >= 1 ? h.open + 1 : 0
        for (const k of [0, 1]) { h.tremble[k] += -h.tremble[k] * 0.07 + this.bell() * (k ? 0.0042 : 0.006) * still; if (t > 6) h.sway[k] *= h.aimed && zoom > 3 ? 0.92 : 0.9 }
        const s = i ? -1 : 1, yaw = Math.atan2(-x * s, away) + h.tremble[0] + h.sway[0] - f[o + P.kick_y] * 0.65, pitch = Math.atan2(1.26 - 1.66, away) + h.tremble[1] + h.sway[1] - f[o + P.kick_p] * 0.65
        const off = Math.abs(yaw + f[o + P.kick_y] - Math.atan2(-(seen - f[o + P.x]) * s, away)), size = 0.3 / away + 0.004, one = h.id === 2 || h.id === 5, high = Math.abs(pitch + f[o + P.kick_p] - Math.atan2(-0.4, away))
        // Whoever has one shot waits until the sight is on the body, and needs a moment to see where it is through a strong scope.
        const on = one ? off < 0.26 / away && high < 0.45 / away : off < size * 2.5, ready = !h.aimed || (zoom > 3 ? h.open > 9 : ads > (one ? 0.97 : 0.7))
        let keys = h.aimed ? L.ADS : 0
        if (on && ready && t > h.slow && (PULL[h.id] ? t - h.pulled >= PULL[h.id] : one ? t - h.pulled > 3 : true)) { keys |= L.FIRE; h.pulled = t }
        const face = i ? Math.PI : 0, mx = h.dir * s
        return { seq: go, keys, mx: mx * Math.cos(yaw), my: -mx * Math.sin(yaw), yaw: yaw + face, pitch, view: sim.get('tick') - 3 }
      })
      cmds.forEach((c, i) => sim.input(i, [c])); sim.tick()
      const dead = [0, 1].filter(i => !u[i * W + P.alive])
      if (dead.length) return { won: dead.length > 1 ? 0.5 : 1 - dead[0], t: (t + 1) / 60 }
    }
    return { won: 0.5, t: LONG / 60 }
  }
  /** How often the first gun wins against the second, and the middle of how long it takes. */
  many(ids: readonly [number, number], far: number, aimed: readonly [boolean, boolean], many: number) { let won = 0; const t: number[] = []; for (let i = 0; i < many; i++) { const r = this.fight(ids, far, aimed); won += 1 - r.won; t.push(r.t) } return { won: won / many, t: t.sort((x, y) => x - y)[many >> 1] } }
  /** Whether a gun does better aimed at this range. */
  way(id: number, far: number, many = 80) { const foe = [0, 3], as = (a: boolean) => foe.reduce((n, x) => n + this.many([id, x], far, [a, true], many).won, 0); return as(true) >= as(false) }
  /** Seconds to drop somebody at this range with every shot on the trunk, the gun already up. */
  paper(id: number, far: number) { const g = this.guns[id], k = Math.min(1, Math.max(0, (far - g[G.range_a]) / (g[G.range_b] - g[G.range_a]))), hit = (g[G.near] + (g[G.far] - g[G.near]) * k) * g[G.pellets]; return (Math.ceil(100 / hit) - 1) * g[G.gap] }
}

if (import.meta.main) {
  const d = new Duel(await Core.load(await Bun.file(process.env.WASM ?? new URL('../public/slam.wasm', import.meta.url)).arrayBuffer())), many = +(process.argv[2] ?? 200), pc = (x: number) => `${Math.round(x * 100)}%`
  const mean: Record<string, number[]> = {}
  for (const far of RANGES) {
    const way = Object.fromEntries(ORDER.map(id => [id, d.way(id, far)])), won: number[][] = ORDER.map(() => Array(7).fill(0.5)), secs = ORDER.map(() => [] as number[])
    ORDER.forEach((a, i) => ORDER.forEach((b, j) => { if (j < i) return; const r = d.many([a, b], far, [way[a], way[b]], many), back = d.many([b, a], far, [way[b], way[a]], many); won[i][j] = (r.won + 1 - back.won) / 2; won[j][i] = 1 - won[i][j]; secs[i].push(r.t); secs[j].push(r.t) }))
    console.log(`\n| ${far} m, wins against | ${ORDER.map(id => NAMES[id]).join(' | ')} | all mains | seconds |\n|---|${ORDER.map(() => '---|').join('')}---|---|`)
    ORDER.forEach((id, i) => { const against = MAINS.flatMap((x, j) => (x === id ? [] : [won[i][j]])), all = against.reduce((n, x) => n + x, 0) / against.length; (mean[NAMES[id]] ??= []).push(all); console.log(`| ${NAMES[id]}, ${way[id] ? 'aimed' : 'hip'} | ${won[i].map((x, j) => (i === j ? '-' : pc(x))).join(' | ')} | **${pc(all)}** | ${secs[i].sort((x, y) => x - y)[3].toFixed(2)} |`) })
  }
  console.log(`\n| wins against the mains | ${RANGES.map(r => `${r} m`).join(' | ')} | mean |\n|---|${RANGES.map(() => '---|').join('')}---|\n` + Object.entries(mean).map(([k, v]) => `| ${k} | ${v.map(pc).join(' | ')} | ${pc(v.reduce((n, x) => n + x, 0) / v.length)} |`).join('\n'))
  console.log(`\n| on paper, seconds | ${[...RANGES].map(r => `${r} m`).join(' | ')} | aim in | sprint to a shot |\n|---|${RANGES.map(() => '---|').join('')}---|---|\n` + ORDER.map(id => `| ${NAMES[id]} | ${RANGES.map(r => d.paper(id, r).toFixed(2)).join(' | ')} | ${d.guns[id][G.ads].toFixed(2)} | ${d.guns[id][G.out].toFixed(2)} |`).join('\n'))
}
