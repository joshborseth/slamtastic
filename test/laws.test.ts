/** Eight people press whatever comes to hand, and what must always hold is asked after every step: no trick of the fingers beats a gun's own numbers, and the page's own step is the server's to the last word. */
import { expect, test } from 'bun:test'
import { Rules } from '../client/match/rules.ts'
import { Core } from '../shared/core.ts'
import { anyKit } from '../shared/kits.ts'
import * as L from '../shared/layout.ts'
import { wholeMap } from '../shared/maps/index.ts'
import { Sim } from '../shared/sim.ts'
import { rules } from './field.ts'

const P = L.Player, G = L.Gun, W = L.PlayerWords, KEYS: [number, number][] = [[L.JUMP, 0.03], [L.CROUCH, 0.05], [L.SPRINT, 0.04], [L.FIRE, 0.1], [L.ADS, 0.05], [L.RELOAD, 0.02], [L.SWAP, 0.07], [L.MELEE, 0.02], [L.NADE, 0.02], [L.USE, 0.02], [L.TAC, 0.015]]
/** What only the server knows, or counts down for everybody. */
const LEFT = new Set(['hp', 'regen_t', 'alive', 'spawn_t', 'safe_t', 'carry', 'work', 'hurt_by', 'kills', 'deaths', 'assists', 'score', 'damage', 'run', 'fell', 'obj_a', 'obj_b', 'back_t', 'nades', 'tacs', 'cut', 'jolt_p', 'jolt_y', 'dummy', 'stim_t'])
/** Something of somebody else's came between: the page hears of it later. */
const TOUCHED = new Set<number>([L.E_HIT, L.E_DAZE, L.E_SPAWN, L.E_GRAB, L.E_DROP, L.E_TOSS, L.E_KILL])

function minutes(id: string, mode: number, seed: number, long: number) {
  let x = seed * 7919; const dice = () => (x = (x * 48271) % 2147483647) / 2147483647, int = (n: number) => Math.floor(dice() * n), core = Core.now(rules), map = wholeMap(id), sim = new Sim(core, map), page = new Rules(core, map), odd = new Set<string>()
  const raw = (sim as unknown as { ps: { u: Uint32Array; f: Float32Array } }).ps, word = (s: number, k: keyof typeof P) => sim.player(s, k), load = () => { const gun = int(L.GUNS), second = dice() < 0.6 ? L.SIDEARM : int(L.GUNS); return { gun, kit: anyKit(gun, dice), second, kit2: anyKit(second, dice), perks: int(4096), lethal: 1 + int(2), lethals: 1 + int(2), tac: 1 + int(3), tacs: 1 + int(2), wild: 0 } }
  const all = Array.from({ length: 8 }, (_, s) => ({ s, keys: 0, yaw: dice() * 6, mx: 0, my: 1, shot: [-1e9, -1e9], drawn: -1e9, loads: -1e9 })); for (const { s } of all) sim.sit(s, s & 1, load(), false)
  sim.start(mode, 9999, 1e6, seed); let shots = 0, same = 0
  for (let t = 0; t < long * 3600; t++) {
    const phase = sim.get('phase'), was = raw.u.slice(), guess = all.map(m => {
      for (const [k, often] of KEYS) if (dice() < often * (m.keys & k ? 2.5 : 1)) m.keys ^= k
      if (dice() < 0.02) { m.mx = int(3) - 1; m.my = dice() < 0.8 ? 1 : int(3) - 1 }
      m.yaw += (dice() - 0.5) * 0.12; const c = { seq: t + 1, keys: m.keys, mx: m.mx, my: m.my, yaw: Math.fround(m.yaw), pitch: Math.fround(Math.sin(t / 90) * 0.3), view: t }
      page.own.u.set(was.subarray(m.s * W, m.s * W + W)); if (page.own.u[P.alive]) page.step(c, m.s, phase === 1 ? 0 : phase === 2 ? 2 : 1); if (t % 1200 === 1199) sim.arm(m.s, load()); sim.input(m.s, [c]); return page.own.u.slice()
    })
    sim.tick(); const touched = new Set<number>(), fired = Array<number>(8).fill(0), born = new Set<number>(); let blast = false
    for (const e of sim.events) {
      const m = all[e.a], g = () => sim.arsenal.of(e.b, word(e.a, word(e.a, 'slot') ? 'kit_b' : 'kit'), word(e.a, 'perks')); if (TOUCHED.has(e.kind)) { touched.add(e.a); touched.add(e.b) } if (e.kind === L.E_BLAST || e.kind === L.E_POP) blast = true
      if (e.kind === L.E_SPAWN) { born.add(e.a); m.shot = [-1e9, -1e9]; m.drawn = m.loads = -1e9 } else if (e.kind === L.E_SWAP) { m.drawn = t; m.loads = -1e9 } else if (e.kind === L.E_RELOAD) m.loads = t
      else if (e.kind === L.E_SHOT) {
        const slot = word(e.a, 'slot'), after = (n: number) => (t - n + 1.5) * L.DT; shots++; fired[e.a]++; if (phase !== 1) odd.add('a shot between two rounds')
        if (after(m.shot[slot]) < g()[G.gap]) odd.add(`gun ${e.b} shoots again after ${t - m.shot[slot]} steps`); if (after(m.drawn) < g()[G.raise]) odd.add(`gun ${e.b} shoots ${t - m.drawn} steps after it was drawn`); m.shot[slot] = t
      }
    }
    for (const { s, loads } of all) {
      const o = s * W, hp = word(s, 'hp'); if (word(s, 'alive') ? !(hp > 0 && hp <= 100) : hp > 0) odd.add(`health ${hp}`); if (!word(s, 'alive') || !was[o + P.alive] || born.has(s)) continue
      if (!(Math.hypot(word(s, 'vx'), word(s, 'vz')) < 13)) odd.add('faster than anybody can be'); if (word(s, 'nades') > word(s, 'nades_of') || word(s, 'tacs') > word(s, 'tacs_of')) odd.add('more to throw than they came with')
      const slot = word(s, 'slot'), k = slot ? P.ammo_b : P.ammo_a, g = sim.arsenal.of(word(s, slot ? 'second' : 'main'), word(s, slot ? 'kit_b' : 'kit'), word(s, 'perks')), more = raw.u[o + k] - was[o + k]
      if (more < 0 ? more !== -fired[s] : raw.u[o + k] > g[G.mag]) odd.add(`${more} rounds with ${fired[s]} shots`); if (more > 0 && !g[G.each] && (t - loads + 1.5) * L.DT < g[G.reload] * Math.min(g[G.seat], 0.86)) odd.add(`rounds after ${t - loads} steps of a reload`)
      if (touched.has(s) || blast || sim.get('phase') !== phase) continue
      same++; const f = new Float32Array(guess[s].buffer); for (const [name, i] of Object.entries(P)) if (!LEFT.has(name) && (L.PlayerFloats.includes(i) ? !(Math.abs(f[i] - raw.f[o + i]) < 1e-4) : guess[s][i] !== raw.u[o + i])) odd.add(`${name} is ${L.PlayerFloats.includes(i) ? `${f[i]}, not ${raw.f[o + i]}` : `${guess[s][i]}, not ${raw.u[o + i]}`} on the page`)
    }
  }
  return { odd: [...odd].slice(0, 9), shots, same }
}
for (const [id, mode, seed] of [['drydock', L.M_ZONE, 1], ['lowtown', L.M_CTRL, 2], ['halden', L.M_DUNK, 3]] as const) test(`whatever the fingers do, the guns keep their numbers and the page its word, on ${id}`, () => {
  const { odd, shots, same } = minutes(id, mode, seed + Number(process.env.SEED ?? 0), 1); expect(odd).toEqual([]); expect(shots).toBeGreaterThan(80); expect(same).toBeGreaterThan(10000)
}, 60000)
