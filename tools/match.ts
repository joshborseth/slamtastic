/** One match of test players from beginning to end, without a picture, and everything a map maker wants to know about it. The balance report (plays.ts) plays hundreds of them. */
import { strict, tidyLoad, type Load } from '../shared/classes.ts'
import { Core } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import { inSpot, type V3 } from '../shared/map.ts'
import { inRounds, setupFor } from '../shared/modes.ts'
import type { Seen, Snapshot, Thrown } from '../shared/net.ts'
import { Sim } from '../shared/sim.ts'
import { Brain } from './brain.ts'
import { axisOf, CUTS, type Ground } from './ground.ts'
import { Sights } from './sights.ts'
import { Squad } from './squad.ts'

const P = L.Player, W = L.PlayerWords, EYE = 1.66
export const NAMES = ['Marrow', 'Teller', 'Bishop', 'Okafor', 'Lind', 'Vasquez', 'Pike', 'Sable']
/** How many steps lie between two looks at where everybody is. */
export const LOOK = 6

/** Somebody's time between coming in and going down. Times are in seconds, -1 for what never happened. `foe` and `mate` are how far off the nearest of either were, `back` whether that enemy had their back to them, `far` is how far from where they came in they fell. */
export type Life = { seat: number; team: number; at: V3; foe: number; mate: number; back: boolean; seen: boolean; hit: number; end: number; far: number }
/** Where the shooter stood, where the other one fell, and with what. `team` is the shooter's: 0 or 1, or attackers and defenders where the sides change ends. */
export type Kill = { from: V3; to: V3; team: number; how: number; head: boolean; alone: boolean }
/** One turn of a hill: when each side first got there, how long each had it alone, how long both were on it, and how long nobody was. */
export type Turn = { hill: number; first: [number, number]; held: [number, number]; fought: number; empty: number }
/** One side has a hill, for so many seconds, until the other side takes it or the hill moves on. */
export type Hold = { hill: number; team: number; secs: number; broken: boolean }
/** `site` is where it was planted, or -1, `planted` when, `left` how many of the attackers and defenders stood at that moment, `last` the most enemies somebody who was the last of their side had against them and won. */
export type Round = { attack: number; won: number; why: number; secs: number; site: number; planted: number; left: [number, number]; last: number; caps: [number, number]; lives: [number, number] }
/** Somebody had the core: from how far to their goal, how near they got, and whether they scored. */
export type Run = { team: number; secs: number; from: number; to: number; scored: boolean }
/** Somebody came by one of the cuts: how far to the side of the middle, how high, and whether with the core. */
export type Pass = { cut: number; side: number; y: number; team: number; core: boolean }
export type Facts = {
  map: string; mode: number; seed: number; secs: number; score: [number, number]; over: boolean
  /** Seconds from the start of each round until two enemies saw each other, and until the first of them was hit. */
  sight: number[]; contact: number[]
  /** How often each side was seen at each place of the ground, and the carrier of the core. Where the sides change ends it is the attackers and the defenders instead. */
  walked: [Uint16Array, Uint16Array]; core: Uint16Array
  lives: Life[]; kills: Kill[]; turns: Turn[]; holds: Hold[]; rounds: Round[]; runs: Run[]; passes: Pass[]
  /** How often three of a side in a row fell close to where they had just come in. */
  pinned: number
  /** How often somebody was shot in the back by one who had come in less than five seconds before. */
  stabs: number
  /** By seat: kills, deaths, assists, and what they did for the mode. */
  people: [number, number, number, number][]
  /** What everybody did with their feet and hands. */
  did: { slides: number; cancels: number; finished: number; jumps: number; lethals: number; tacticals: number; stood: number; looks: number }
}

const kit = (sight: number, muzzle: number, grip: number, mag: number) => sight | (muzzle << 4) | (grip << 8) | (mag << 12), load = (l: Partial<Load>) => strict(tidyLoad({ second: L.SIDEARM, ...l }))
/** What a ranked side of four brings: two who go in first, one for everything, and one for the long ways. */
const SLAYER = [load({ gun: 1, kit: kit(1, 0, 2, 3), perks: L.PK_FLAK | L.PK_GUNG | L.PK_LIGHT, lethal: L.SEMTEX, tac: L.STUN }), load({ gun: 8, kit: kit(1, 3, 0, 0), perks: L.PK_QUICK | L.PK_GUNG | L.PK_DOUBLE, lethal: L.SEMTEX, tac: L.STIM })]
const FLEX = load({ gun: 7, kit: kit(1, 0, 1, 0), perks: L.PK_FLAK | L.PK_HANDS | L.PK_DOUBLE, lethal: L.FRAG, tac: L.SMOKE })
const ANCHOR = [load({ gun: 0, kit: kit(1, 3, 1, 0), perks: L.PK_TOUGH | L.PK_HANDS | L.PK_AWARE, lethal: L.FRAG, tac: L.STUN }), load({ gun: 3, kit: kit(0, 0, 1, 0), perks: L.PK_FLAK | L.PK_HANDS | L.PK_AWARE, lethal: L.FRAG, tac: L.SMOKE }), load({ gun: 2, kit: kit(0, 0, 2, 0), perks: L.PK_FLAK | L.PK_HANDS | L.PK_DOUBLE, lethal: L.FRAG, tac: L.SMOKE })]
/** By their place in the side, 0 to 3. Both sides always bring the same, so what is left is the map. */
export const bring = (place: number, seed: number) => (place < 2 ? SLAYER[place] : place === 2 ? FLEX : ANCHOR[[0, 1, 0, 2][seed % 4]])

export type Asked = { limit?: number; minutes?: number; /** From 0 to 1, by seat. */ skill?: readonly number[]; /** The steps after which it is broken off. */ most?: number; /** Looks over everybody's shoulder after each step. Whoever returns true has seen enough. */ each?: (sim: Sim, squads: Squad[], step: number, brains: Brain[]) => unknown }
/** Plays it. The same `seed` gives the same match, as long as nobody else throws `Math.random` in between. */
export function match(rules: WebAssembly.Module, ground: Ground, mode: number, seed: number, x: Asked = {}): Facts {
  let dice = (seed + 1) * 7919 % 2147483647
  ground.forget()
  const luck = Math.random; Math.random = () => (dice = (dice * 48271) % 2147483647) / 2147483647
  try { return play(rules, ground, mode, seed, x) } finally { Math.random = luck }
}
function play(rules: WebAssembly.Module, ground: Ground, mode: number, seed: number, x: Asked): Facts {
  const { map } = ground, sim = new Sim(Core.now(rules), map), set = { ...setupFor(mode, map.id), ...x }, inner = sim as unknown as { ps: { f: Float32Array; u: Uint32Array } }; let { f, u } = inner.ps
  const sights = new Sights(ground), skill = (i: number) => x.skill?.[i] ?? 0.6, team0 = (i: number) => (i + seed) & 1, squads = [0, 1].map(t => new Squad(ground, sights, NAMES.reduce((n, _, i) => n + (team0(i) === t ? skill(i) / 4 : 0), 0))), brains = NAMES.map((n, i) => new Brain(n, ground, skill(i), squads[team0(i)]))
  // Everybody plays for both sides by turns, so nobody's place at the table counts.
  NAMES.forEach((_, i) => sim.sit(i, team0(i), bring(i >> 1, seed), false)); sim.start(mode, set.limit, set.minutes * 60, 12345 + seed * 977)
  const grid = () => new Uint16Array(ground.spots.length / 3), axis = axisOf(map), hills = map.spots.filter(s => s.kind === 2), goals = map.spots.filter(s => s.kind === 4), rounds = inRounds(mode)
  const out: Facts = { map: map.id, mode, seed, secs: 0, score: [0, 0], over: false, sight: [], contact: [], walked: [grid(), grid()], core: grid(), lives: [], kills: [], turns: [], holds: [], rounds: [], runs: [], passes: [], pinned: 0, stabs: 0, people: [], did: { slides: 0, cancels: 0, finished: 0, jumps: 0, lethals: 0, tacticals: 0, stood: 0, looks: 0 } }
  const at = (i: number): V3 => { const o = i * W; return [f[o], f[o + 1], f[o + 2]] }, is = (i: number, k: number) => u[i * W + k], team = (i: number) => is(i, P.team), side = (i: number) => (rounds ? (team(i) === sim.get('attack') ? 0 : 1) : (team(i) as 0 | 1)), looks = (i: number) => f[i * W + P.yaw], flat = (a: V3, b: readonly number[]) => Math.hypot(a[0] - b[0], a[2] - b[2])
  const now: (Life | null)[] = NAMES.map(() => null), born = NAMES.map(() => 0), row = [0, 0], where = NAMES.map(() => -1), alone = [0, 0]
  let live = -1, seen = false, hit = false, zone = -1, turn = null as Turn | null, hold = null as Hold | null, round = null as Round | null, run = null as (Run & { by: number; n: number }) | null, n = 0
  const alive = (t: number) => { let k = 0; for (let i = 0; i < 8; i++) if (is(i, P.alive) && team(i) === t) k++; return k }
  const drop = (scored: boolean) => { if (!run) return; const { by, n: since, ...r } = run; out.runs.push({ ...r, secs: (n - since) / 60, scored, to: scored ? 0 : flat(at(by), goals[1 - r.team]?.at ?? [0, 0, 0]) }); run = null }
  for (; n < (x.most ?? 3600 * 25) && !out.over; n++) {
    sim.tick(); ({ f, u } = inner.ps)
    const phase = sim.get('phase'), on = phase === 1
    for (const e of sim.events) {
      if (e.kind === L.E_OVER) out.over = true
      if (e.kind === L.E_LIVE) { live = n; seen = hit = false; alone[0] = alone[1] = 0; if (rounds) round = { attack: sim.get('attack'), won: -1, why: 0, secs: 0, site: -1, planted: -1, left: [0, 0], last: 0, caps: [0, 0], lives: [0, 0] } }
      if (e.kind === L.E_SPAWN && (on || mode === L.M_FUSE)) {
        const p = at(e.a), life: Life = { seat: e.a, team: team(e.a), at: p, foe: 99, mate: 99, back: false, seen: false, hit: -1, end: -1, far: 0 }
        for (let j = 0; j < 8; j++) if (j !== e.a && is(j, P.alive)) { const q = at(j), eye: V3 = [q[0], q[1] + EYE, q[2]], d = flat(p, q); if (team(j) === life.team) { life.mate = Math.min(life.mate, d); continue } if (d < life.foe) { life.foe = d; life.back = Math.cos(looks(j) - Math.atan2(q[0] - p[0], q[2] - p[2])) < -0.2 } if (on && (ground.see(eye, [p[0], p[1] + 1.6, p[2]]) || ground.see(eye, [p[0], p[1] + 0.9, p[2]]))) life.seen = true }
        now[e.a] = life; born[e.a] = n; out.lives.push(life); where[e.a] = -1
      }
      if (e.kind === L.E_HIT && e.a < 8 && e.b < 8 && team(e.a) !== team(e.b)) { if (!hit && live >= 0) { hit = true; out.contact.push((n - live) / 60) } const l = now[e.b]; if (l && l.hit < 0) l.hit = (n - born[e.b]) / 60 }
      if (e.kind === L.E_KILL && e.b < 8) {
        const l = now[e.b], t = team(e.b)
        if (e.a < 8 && t !== team(e.a) && n - born[e.a] < 300 && now[e.a]) { const p = at(e.a), q = at(e.b); if (Math.cos(looks(e.b) - Math.atan2(q[0] - p[0], q[2] - p[2])) < 0) out.stabs++ }
        if (e.a < 8) out.kills.push({ from: at(e.a), to: at(e.b), team: side(e.a), how: e.v, head: e.nx === 2, alone: e.a === e.b })
        if (l) { l.end = (n - born[e.b]) / 60; l.far = flat(at(e.b), l.at); now[e.b] = null; row[t] = l.end < 6 && l.far < 14 ? row[t] + 1 : 0; if (row[t] === 3) out.pinned++ }
        if (mode === L.M_FUSE && on && alive(t) === 1) alone[t] = Math.max(alone[t], alive(1 - t))
      }
      if (e.kind === L.E_PLANT && round) { round.site = e.b; round.planted = (n - live) / 60; round.left = [alive(round.attack), alive(1 - round.attack)] }
      if (e.kind === L.E_CAP && round) round.caps[e.b as 0 | 1] = e.v
      if (e.kind === L.E_SCORE && round) { round.won = e.a; round.why = e.v; round.secs = (n - live) / 60; round.last = alone[e.a]; round.lives = [sim.get(round.attack ? 'lives_b' : 'lives_a'), sim.get(round.attack ? 'lives_a' : 'lives_b')]; out.rounds.push(round); round = null }
      if (mode === L.M_DUNK) {
        if (e.kind === L.E_GRAB) { drop(false); const t = team(e.a); run = { team: t, secs: 0, from: flat(at(e.a), goals[1 - t]?.at ?? [0, 0, 0]), to: 0, scored: false, by: e.a, n } }
        if (e.kind === L.E_SCORE) drop(true)
        if (e.kind === L.E_DROP || e.kind === L.E_TOSS) drop(false)
      }
      if (e.kind === L.E_SLIDE) out.did.slides++; if (e.kind === L.E_CANCEL && e.v === 2) out.did.finished++; else if (e.kind === L.E_CANCEL) out.did.cancels++; if (e.kind === L.E_JUMP) out.did.jumps++
      if (e.kind === L.E_THROW) { if (e.v === L.T_STUN || e.v === L.T_SMOKE) out.did.tacticals++; else out.did.lethals++ }
      if (e.kind === L.E_STIM) out.did.tacticals++
    }
    if (on && mode === L.M_ZONE) {
      const z = sim.get('zone'), own = sim.get('zone_team'), q = hills[z]
      if (z !== zone) { zone = z; if (hold) out.holds.push(hold); hold = null; out.turns.push((turn = { hill: z, first: [-1, -1], held: [0, 0], fought: 0, empty: 0 })); live = Math.max(live, 0) }
      if (own < 2) turn!.held[own as 0 | 1] += 1 / 60; else if (own === 2) turn!.fought += 1 / 60; else turn!.empty += 1 / 60
      if (own < 2 && hold?.team !== own) { if (hold) { hold.broken = true; out.holds.push(hold) } hold = { hill: z, team: own, secs: 0, broken: false } }
      if (hold) hold.secs += 1 / 60
      if (turn!.first[0] < 0 || turn!.first[1] < 0) for (let i = 0; i < 8; i++) if (is(i, P.alive) && turn!.first[team(i) as 0 | 1] < 0) { if (inSpot(q, ...at(i))) turn!.first[team(i) as 0 | 1] = 60 - sim.get('zone_t') }
    }
    if (on && n % LOOK === 0) {
      out.secs += LOOK / 60
      for (let i = 0; i < 8; i++) if (is(i, P.alive)) {
        const p = at(i), t = team(i), c = ground.under(...p), carries = !!is(i, P.carry), a = axis.along(p[0], p[2]), part = CUTS.filter(k => a > k).length
        if (c >= 0) { out.walked[side(i)][c]++; if (carries) out.core[c]++ } out.did.looks++
        if (Math.hypot(f[i * W + P.vx], f[i * W + P.vz]) < 0.5) out.did.stood++
        if (where[i] >= 0 && Math.abs(part - where[i]) === 1) out.passes.push({ cut: Math.min(part, where[i]), side: axis.side(p[0], p[2]), y: p[1], team: t, core: carries })
        where[i] = part
        if (!seen && t === 0) for (let j = 0; j < 8; j++) if (is(j, P.alive) && team(j) === 1) { const q = at(j); if (ground.see([p[0], p[1] + EYE, p[2]], [q[0], q[1] + 1.3, q[2]])) { seen = true; out.sight.push((n - live) / 60); break } }
      }
    }
    if (x.each?.(sim, squads, n, brains) === true) break
    for (const [i, s] of heard(sim)) sim.input(i, [brains[i].think(s, { mode, map: map.id, seat: i, warm: false })])
  }
  if (hold) out.holds.push(hold); drop(false)
  out.score = [sim.get('score_a'), sim.get('score_b')]
  out.people = NAMES.map((_, i) => [is(i, P.kills), is(i, P.deaths), is(i, P.assists), is(i, P.obj_a) + is(i, P.obj_b)])
  return out
}
/** What each seat hears after a step, taken straight out of the rules' memory. Packing it for eight lines and unpacking it again would take longer than the match itself. */
function* heard(sim: Sim): Generator<[number, Snapshot]> {
  const { m, ps, pr } = sim as unknown as { m: { u: Uint32Array }; ps: { f: Float32Array; u: Uint32Array }; pr: { f: Float32Array; u: Uint32Array; words: number } }, { f, u } = ps, match = m.u.slice(), nades: Thrown[] = [], seen: Seen[] = []
  for (let i = 0; i < 8; i++) {
    const o = i * W, main = u[o + P.slot] === 0
    if (u[o + P.active]) seen.push({
      seat: i, alive: !!u[o + P.alive], ground: !!u[o + P.ground], slide: f[o + P.slide_t] > 0, stunned: f[o + P.stun_t] > 0, carry: !!u[o + P.carry], work: f[o + P.work] > 0, safe: f[o + P.safe_t] > 0, dummy: !!u[o + P.dummy], team: u[o + P.team], hush: !!(u[o + P.perks] & L.PK_SILENT), flat: f[o + P.sprint] > 1, tac: f[o + P.tac_t] > 0, stim: false, climb: f[o + P.mantle_t] > 0, cook: false, other: false,
      x: f[o], y: f[o + 1], z: f[o + 2], vx: f[o + P.vx], vy: f[o + P.vy], vz: f[o + P.vz], yaw: f[o + P.yaw] + f[o + P.kick_y], pitch: f[o + P.pitch], h: f[o + P.height], ads: f[o + P.ads], sprint: Math.min(1, f[o + P.sprint]), reload: f[o + P.reload_t] > 0 ? 0.5 : -1, melee: -1, nade: -1, swap: -1, gun: u[o + (main ? P.main : P.second)], hp: Math.ceil(f[o + P.hp]), kit: u[o + (main ? P.kit : P.kit_b)],
      kills: u[o + P.kills], deaths: u[o + P.deaths], assists: u[o + P.assists], score: u[o + P.score], spawn: f[o + P.spawn_t], objA: u[o + P.obj_a], objB: u[o + P.obj_b],
    })
  }
  for (let o = 0, k = 0; o < pr.words; o += L.ProjWords, k++) if (pr.u[o]) { const kind = pr.u[o + L.Proj.kind], q = pr.f; nades.push({ k, kind, x: q[o + L.Proj.x], y: q[o + L.Proj.y], z: q[o + L.Proj.z], vx: q[o + L.Proj.vx], vy: q[o + L.Proj.vy], vz: q[o + L.Proj.vz], left: kind === L.T_CLOUD ? q[o + L.Proj.t] : 0 }) }
  for (const o of seen) { const at = o.seat * W; yield [o.seat, { tick: match[L.Match.tick], ack: u[at + P.seq], queued: 0, owed: 0, own: u.slice(at, at + W), match, seen, events: sim.events, nades }] }
}
