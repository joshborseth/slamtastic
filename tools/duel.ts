/** Two people who see each other at the same moment, each with one gun: who wins how often. `bun tools/duel.ts [duels a pairing]` (WASM=file for other rules)
 *  `bun tools/duel.ts pad [duels a pairing]` gives one of them a controller instead of a mouse, the same gun in both hands: how often the pad wins with the help and without.
 *  Runs the real rules with hands that tremble, lag a tenth of a second behind, have to find the target first and hold about two thirds of the kick. Half of the time one comes out of a sprint. Both strafe, both shoot, the hits make both flinch.
 *  Each gun is fired the way that wins more with it at that range: from the hip or aimed. The last table is on paper: every shot on the body, the gun already up. */
import { availableParallelism } from 'node:os'
import { GUN_NAMES } from '../shared/arsenal.ts'
import { armed } from '../shared/classes.ts'
import { Core, type Room } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import { Builder, type GameMap } from '../shared/map.ts'
import { stormbreak } from '../shared/maps/stormbreak.ts'
import { Sim } from '../shared/sim.ts'
import { pace, Push } from './stick.ts'
import { Rules } from '../client/match/rules.ts'
import { padTurn } from '../client/input.ts'
import { V } from '../client/match/util.ts'

export const RANGES = [5, 12, 20, 30, 45], ORDER = [0, 7, 1, 8, 3, 2, 5, 6, 4], RANKED = ORDER.slice(0, 6)
/** Steps between two pulls of the trigger; 0 holds it. */
const PULL = [0, 0, 0, 17, 9, 0, 0, 0, 0], P = L.Player, G = L.Gun, W = L.PlayerWords, LONG = 600
const b = new Builder().box('concrete', -80, -1, -80, 80, 0, 80).spawn(0, 0, 10, 0).spawn(1, 0, -10, 0).spot(2, 0, [0, 0, 0], [4, 3, 4]).spot(2, 0, [9, 0, 0], [4, 3, 4])
export const plain = { ...stormbreak, id: 'plain', solids: b.solids, props: [], spots: b.spots, ground: undefined, water: undefined, bounds: [-80, -80, 80, 80] } as GameMap
type Hand = { id: number; aimed: boolean; skill: number; sway: number[]; tremble: number[]; dir: number; flip: number; pulled: number; up: number; open: number; slow: number; was: [number, number][]; /** A thumb instead of a mouse: where it looks, and the kick it has held so far. */ pad: { push: Push; yaw: number; pitch: number; ky: number; kp: number } | null }

export class Duel {
  readonly sim: Sim; readonly guns: Float32Array[] = []; private readonly inside: { ps: Room; m: Room }; private n = 1; seed = 99; /** Who holds a controller, and whether it is helped. */ pads = [false, false]; help = true; private rules: Rules; private eye = new V()
  constructor(core: Core) {
    this.rules = new Rules(core, plain); this.sim = new Sim(core, plain); this.sim.sit(0, 0, armed(0), false); this.sim.sit(1, 1, armed(0), false); this.sim.start(L.M_ZONE, 9999, 99999, 7)
    this.inside = this.sim as unknown as { ps: Room; m: Room }
    for (let i = 0; i < L.GUNS; i++) this.guns.push(this.sim.arsenal.of(i))
    while (this.sim.get('phase') !== 1) this.sim.tick()
  }
  private rnd() { return (this.seed = (this.seed * 48271) % 2147483647) / 2147483647 }
  private bell() { return (this.rnd() + this.rnd() + this.rnd() + this.rnd() - 2) * 1.73 }
  /** One duel. Who won, 0 or 1, or 0.5, and how long it took. */
  fight(ids: readonly [number, number], far: number, aimed: readonly [boolean, boolean]): { won: number; t: number } {
    const { sim, guns } = this, { f, u } = this.inside.ps, m = this.inside.m; m.f[L.Match.clock] = 500; m.u[L.Match.score_a] = m.u[L.Match.score_b] = 0
    const hands = [0, 1].map((i): Hand => {
      const o = i * W, seq = u[o + P.seq], id = ids[i]
      u.fill(0, o, o + W); u[o + P.seq] = seq; u[o + P.active] = u[o + P.alive] = u[o + P.ground] = 1; u[o + P.team] = i; u[o + P.main] = id === L.SIDEARM ? 0 : id; u[o + P.second] = L.SIDEARM; u[o + P.slot] = id === L.SIDEARM ? 1 : 0
      f[o + P.z] = i ? -far / 2 : far / 2; f[o + P.x] = this.bell() * 0.5; f[o + P.height] = 1.8; f[o + P.hp] = 100; f[o + P.sprint] = this.rnd() < 0.5 ? L.FLAT_OUT : 0; u[o + P.ammo_a] = guns[u[o + P.main]][G.mag]; u[o + P.ammo_b] = guns[L.SIDEARM][G.mag]
      return { id, aimed: aimed[i], skill: 0.85 + this.rnd() * 0.3, sway: [this.bell() * 0.07, this.bell() * 0.035], tremble: [0, 0], dir: this.rnd() < 0.5 ? 1 : -1, flip: 20 + this.rnd() * 40, pulled: -99, up: 0, open: 0, slow: 11 + this.rnd() * 6, was: [], pad: null }
    })
    // A thumb starts as far off as a hand on a mouse does.
    hands.forEach((h, i) => { if (this.pads[i]) h.pad = { push: new Push(() => this.bell()), yaw: h.sway[0], pitch: h.sway[1], ky: 0, kp: 0 } })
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
        const s = i ? -1 : 1; let yaw = Math.atan2(-x * s, away) + h.tremble[0] + h.sway[0] - f[o + P.kick_y] * 0.65, pitch = Math.atan2(1.26 - 1.66, away) + h.tremble[1] + h.sway[1] - f[o + P.kick_p] * 0.65
        if (h.pad) [yaw, pitch] = this.thumb(h.pad, i, x, speed, seen - f[o + P.x], seen - them[Math.max(0, t - 4)][0], away, zoom)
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
  /** Where a thumb looks after this step. `x` is where the eyes think the other one is and `speed` how fast they go, `is` where the screen has them, and `went` how far they went by in the last picture. */
  private thumb(k: NonNullable<Hand['pad']>, i: number, x: number, speed: number, is: number, went: number, away: number, zoom: number): [number, number] {
    const { f } = this.inside.ps, o = i * W, s = i ? -1 : 1, ads = f[o + P.ads], at = 1 + (zoom - 1) * ads, { rules } = this, ky = f[o + P.kick_y], kp = f[o + P.kick_p]
    // What a pattern does is held by heart, though a thumb is worse at it than a hand.
    k.yaw -= (ky - k.ky) * 0.5; k.pitch -= (kp - k.kp) * 0.5; k.ky = ky; k.kp = kp
    const [px, py] = k.push.to(Math.atan2(-x * s, away) - k.yaw - ky, Math.atan2(1.26 - 1.66, away) - k.pitch - kp, ((f[o + P.vx] - speed) * s) / away, pace(ads, at)); let slow = 1, hy = 0, hp = 0
    if (this.help) {
      rules.own.f.set(f.subarray(o, o + W)); rules.foe(0, is * s, 0, -away, 1.8, (went - f[o + P.vx] / 60) * s, 0, 0)
      ;[slow, hy, hp] = rules.aim(1, this.eye.set(0, 1.66, 0), k.yaw + ky, k.pitch + kp, at, 1, 1 / 60)
    }
    const [ay, ap] = padTurn(px, py, ads, at, 1 / 60, slow); k.yaw += ay + hy; k.pitch += ap + hp
    return [k.yaw, k.pitch]
  }
  /** How often the first gun wins against the second, and the middle of how long it takes. */
  many(ids: readonly [number, number], far: number, aimed: readonly [boolean, boolean], many: number) { let won = 0; const t: number[] = []; for (let i = 0; i < many; i++) { const r = this.fight(ids, far, aimed); won += 1 - r.won; t.push(r.t) } return { won: won / many, t: t.sort((x, y) => x - y)[many >> 1] } }
  /** Whether a gun does better aimed at this range. */
  way(id: number, far: number, many = 80) { const foe = [0, 3], as = (a: boolean) => foe.reduce((n, x) => n + this.many([id, x], far, [a, true], many).won, 0); return as(true) >= as(false) }
  /** Seconds to drop somebody at this range with every shot on the trunk, the gun already up. */
  paper(id: number, far: number) { const g = this.guns[id], k = Math.min(1, Math.max(0, (far - g[G.range_a]) / (g[G.range_b] - g[G.range_a]))), hit = (g[G.near] + (g[G.far] - g[G.near]) * k) * g[G.pellets]; return (Math.ceil(100 / hit) - 1) * g[G.gap] }
}

type Ask = { a: number; b: number; far: number; way: Record<number, boolean>; many: number; /** The first of them holds a controller, with the help or without. */ pad?: 'helped' | 'bare' }
declare const self: { onmessage: ((e: MessageEvent<Ask>) => void) | null; postMessage(x: unknown): void }
const load = async () => new Duel(await Core.load(await Bun.file(process.env.WASM ?? new URL('../public/slam.wasm', import.meta.url)).arrayBuffer()))
if (!Bun.isMainThread) {
  // With `a` alone the question is whether it does better aimed. Everybody sits in both seats.
  const d = await load()
  self.onmessage = e => {
    const { a, b, far, way, many, pad } = e.data; d.seed = 99 + a * 7 + b * 131 + far * 977
    if (b < 0) { self.postMessage(d.way(a, far)); return }
    d.help = pad === 'helped'; d.pads = [!!pad, false]; const r = d.many([a, b], far, [way[a], way[b]], many); d.pads = [false, !!pad]; const back = d.many([b, a], far, [way[b], way[a]], many); self.postMessage({ won: (r.won + 1 - back.won) / 2, t: r.t })
  }
  self.postMessage('ready')
} else if (import.meta.main) {
  const pads = process.argv[2] === 'pad', many = +(process.argv[pads ? 3 : 2] ?? 200), pc = (x: number) => `${Math.round(x * 100)}%`, d = await load()
  const crew = Array.from({ length: Math.ceil(availableParallelism() * 0.4) }, () => new Worker(import.meta.url))
  /** Hands the questions out to as many as there is room for. */
  const ask = async <T,>(asks: Ask[]) => { const out: T[] = Array(asks.length); let next = 0; await Promise.all(crew.map(w => new Promise<void>(done => { let at = -1; const go = () => { if (next < asks.length) w.postMessage(asks[(at = next++)]); else done() }; w.onmessage = e => { if (at >= 0) out[at] = e.data as T; go() }; if (up) go() }))); up = true; return out }
  let up = false
  const ways = await ask<boolean>(RANGES.flatMap(far => ORDER.map(a => ({ a, b: -1, far, way: {}, many })))), wayAt = (far: number) => Object.fromEntries(ORDER.map((id, i) => [id, ways[RANGES.indexOf(far) * ORDER.length + i]]))
  if (pads) {
    const all = (['helped', 'bare'] as const).flatMap(pad => RANGES.flatMap(far => RANKED.map(a => ({ a, b: a, far, way: wayAt(far), many, pad })))), got = await ask<{ won: number }>(all); for (const w of crew) w.terminate()
    const at = (pad: string, a: number, far: number) => got[all.findIndex(x => x.pad === pad && x.a === a && x.far === far)].won, mean = (l: number[]) => l.reduce((n, x) => n + x, 0) / l.length
    console.log(`| pad against mouse, without > with help | ${RANGES.map(r => `${r} m`).join(' | ')} | mean |\n|---|${RANGES.map(() => '---|').join('')}---|`)
    for (const [name, ids] of [...RANKED.map(id => [GUN_NAMES[id], [id]] as const), ['All of them', RANKED] as const]) { const row = (pad: string) => RANGES.map(far => mean(ids.map(id => at(pad, id, far)))), a = row('bare'), b = row('helped'); console.log(`| ${name} | ${a.map((x, i) => `${pc(x)} > ${pc(b[i])}`).join(' | ')} | ${pc(mean(a))} > ${pc(mean(b))} |`) }
    process.exit()
  }
  const pairs = RANGES.flatMap(far => ORDER.flatMap((a, i) => ORDER.slice(i + 1).map(b => ({ a, b, far, way: wayAt(far), many })))), got = await ask<{ won: number; t: number }>(pairs); for (const w of crew) w.terminate()
  const mean: Record<string, number[]> = {}
  for (const far of RANGES) {
    const way = wayAt(far), won: number[][] = ORDER.map(() => Array(ORDER.length).fill(0.5)), secs = ORDER.map(() => [] as number[])
    pairs.forEach((p, k) => { if (p.far !== far) return; const i = ORDER.indexOf(p.a), j = ORDER.indexOf(p.b); won[i][j] = got[k].won; won[j][i] = 1 - got[k].won; secs[i].push(got[k].t); secs[j].push(got[k].t) })
    console.log(`\n| ${far} m, wins against | ${ORDER.map(id => GUN_NAMES[id]).join(' | ')} | ranked mains | seconds |\n|---|${ORDER.map(() => '---|').join('')}---|---|`)
    ORDER.forEach((id, i) => { const against = RANKED.filter(x => x !== id).map(x => won[i][ORDER.indexOf(x)]), all = against.reduce((n, x) => n + x, 0) / against.length; (mean[GUN_NAMES[id]] ??= []).push(all); console.log(`| ${GUN_NAMES[id]}, ${way[id] ? 'aimed' : 'hip'} | ${won[i].map((x, j) => (i === j ? '-' : pc(x))).join(' | ')} | **${pc(all)}** | ${secs[i].sort((x, y) => x - y)[4].toFixed(2)} |`) })
  }
  console.log(`\n| wins against the ranked mains | ${RANGES.map(r => `${r} m`).join(' | ')} | mean |\n|---|${RANGES.map(() => '---|').join('')}---|\n` + Object.entries(mean).map(([k, v]) => `| ${k} | ${v.map(pc).join(' | ')} | ${pc(v.reduce((n, x) => n + x, 0) / v.length)} |`).join('\n'))
  console.log(`\n| on paper, seconds | ${[...RANGES].map(r => `${r} m`).join(' | ')} | aim in | sprint to a shot |\n|---|${RANGES.map(() => '---|').join('')}---|---|\n` + ORDER.map(id => `| ${GUN_NAMES[id]} | ${RANGES.map(r => d.paper(id, r).toFixed(2)).join(' | ')} | ${d.guns[id][G.ads].toFixed(2)} | ${d.guns[id][G.out].toFixed(2)} |`).join('\n'))
}
