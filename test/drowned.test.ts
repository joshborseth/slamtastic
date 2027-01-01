/** Whoever drowns ends a round, and maybe the match, without a kill: none is shown for it, and never one of a round before. */
import { expect, test } from 'bun:test'
import type { Game } from '../client/game.ts'
import { Director } from '../client/match/director.ts'
import { Tape, type Clip } from '../client/match/tape.ts'
import { armed } from '../shared/classes.ts'
import { Core } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import { Builder, type GameMap } from '../shared/map.ts'
import { wholeMap } from '../shared/maps/index.ts'
import { readSnapshot, type Snapshot } from '../shared/net.ts'
import { Sim } from '../shared/sim.ts'
import { rules } from './field.ts'

const P = L.Player, M = L.Match, W = L.PlayerWords
/** How the rounds of a match between two end, one after another: seat 0 is shot by seat 1, drowns, or shoots seat 1. Says which kills were shown in which round, the end of the match as round 99. */
function play(ends: ('shot' | 'drowns' | 'shoots')[], limit: number) {
  const b = new Builder(); b.box('concrete', -30, -1, -30, 20, 0, 30).box('concrete', 20, -9, -30, 30, -8, 30).spot(6, 0, [-20, 0, 0], [1, 1, 1]).spot(6, 1, [10, 0, 0], [1, 1, 1]).spot(3, 0, [0, 0, -15], [3, 3, 3]).spot(3, 1, [0, 0, 15], [3, 3, 3])
  const field = { ...wholeMap('foundry'), solids: b.solids, props: [], spots: b.spots, bounds: [-30, -30, 30, 30], ground: undefined, zips: [], water: -1 } as GameMap
  const sim = new Sim(Core.now(rules), field); sim.sit(0, 0, armed(0), false); sim.sit(1, 1, armed(0), false); sim.start(L.M_FUSE, limit, 90, 7)
  const { ps } = sim as unknown as { ps: { f: Float32Array; u: Uint32Array } }, tape = new Tape(), shown: { round: number; by: number; to: number; tick: number }[] = [], fell: { how: number; tick: number }[] = []
  let last: Snapshot | null = null, seq = 0, after = 0
  const none = () => {}, g = {
    mode: L.M_FUSE, winner: -1, tape, series: null, eyes: { dead: null }, input: { took: () => false }, view: { look: {} }, things: {}, cine: { close: none }, pov: { dress: none }, people: { get: () => ({}) }, table: () => [], finished: none,
    replay: { start(c: Clip) { shown.push({ round: last!.match[M.phase] === 3 ? 99 : last!.match[M.round], by: c.deed.by, to: c.deed.to, tick: c.deed.tick }); return false }, stop: none, ahead: none, prepare: none, forget: none },
    get last() { return last }, get alive() { return !!last!.own[P.alive] }, get over() { return last!.match[M.phase] === 3 }, get settled() { const m = last!.match; return m[M.phase] === 3 || m[M.phase] === 2 && Math.max(m[M.score_a], m[M.score_b]) >= m[M.limit] },
  } as unknown as Game, d = new Director(g)
  for (let n = 0; n < 60 * 90 && after < 200; n++) {
    const round = sim.get('round'), end = ends[round], by = end === 'shoots' ? 0 : 1, live = sim.get('phase') === 1 && sim.get('clock') < 85
    if (live && end === 'drowns') { ps.f[P.x] = 25; ps.f[P.y] = -8 }
    // Face to face, two metres apart.
    if (live && end !== 'drowns') { for (const i of [0, 1]) { ps.f[i * W + P.x] = 0; ps.f[i * W + P.y] = 0; ps.f[i * W + P.z] = i * 2 }; ps.f[(1 - by) * W + P.hp] = 1 }
    for (const i of [0, 1]) sim.input(i, [{ seq: seq + 1, keys: live && end !== 'drowns' && i === by && n % 2 ? L.FIRE : 0, mx: 0, my: 0, yaw: i ? 0 : Math.PI, pitch: 0, view: sim.get('tick') }]); seq++
    sim.tick(); const raw = [...sim.news()][0][1].slice().buffer as ArrayBuffer; last = readSnapshot(raw); tape.add(raw, last.tick)
    for (const e of last.events) { if (e.kind === L.E_KILL) fell.push({ how: e.v, tick: last.tick }); tape.note(e, last.tick, seat => seat, last.seen.find(x => x.seat === e.a)) }
    // The way into the match is not what this is about.
    if (last.match[M.round] || last.match[M.phase]) d.frame(1 / 60)
    if (g.over) after++
  }
  expect(fell.map(f => f.how === L.HOW_FALL)).toEqual(ends.map(e => e === 'drowns')); expect(g.over).toBe(true)
  return { shown, fell }
}

test('drowning in the round after a kill does not show that kill again, neither then nor at the end of the match', () => {
  const { shown, fell } = play(['shot', 'drowns'], 2); expect(shown).toEqual([{ round: 0, by: 1, to: 0, tick: fell[0].tick }])
})
test('a match in which the only ones to fall drowned shows no kill', () => { expect(play(['drowns', 'drowns'], 2).shown).toEqual([]) })
test('the round after a drowning shows its own kill, and the one that wins the match is shown once', () => {
  const { shown, fell } = play(['shot', 'drowns', 'shoots', 'shot'], 3)
  expect(shown.map(s => [s.round, s.by, s.tick])).toEqual([[0, 1, fell[0].tick], [2, 0, fell[2].tick], [3, 1, fell[3].tick]])
})
