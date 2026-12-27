/** The announcer: every line there is a call for has been spoken, by both of them, and he keeps quiet where he should. */
import { beforeEach, expect, test } from 'bun:test'
import type { Game } from '../client/game.ts'
import { MEDALS, type Medal } from '../client/hud/icons.ts'
import { CALLS } from '../client/hud/wheel.ts'
import { Caller } from '../client/sound/caller.ts'
import * as L from '../shared/layout.ts'

const M = L.Match, dir = new URL('../public/sound/', import.meta.url).pathname
async function lines(pack: string) { const b = await Bun.file(`${dir}${pack}.pack`).arrayBuffer(), n = new DataView(b).getUint32(0, true); return Object.keys(JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)))).map(k => k.slice(k.indexOf('_') + 1)) }
const van = await lines('van'), red = await lines('red'), menu = await lines('voice'), crew = await lines('crew'), ever = new Set<string>()

let said: string[] = []
/** A match in which seats 0 to 3 are ours. */
function match(mode: number, more: Record<number, number> = {}, team = 0) {
  const m = new Uint32Array(64); m[M.phase] = 1; m[M.limit] = 6; m[M.attack] = 0; for (const [k, v] of Object.entries(more)) m[+k] = v
  const f = new Float32Array(m.buffer); f[M.clock] = 200; f[M.zone_t] = 40
  const g = { time: 100, team, mode, warm: false, over: false, last: { match: m }, side: (s: number) => (s < 4 ? 0 : 1), sound: { side() {}, say(n: string) { said.push(n); ever.add(n) } } }, c = new Caller(g as unknown as Game)
  return { g, m, f, c, tell: (kind: number, a = 0, b = 0, v = 0) => c.heard({ kind, a, b, v, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0 } as never), after: (s: number) => { g.time += s; said = [] } }
}
beforeEach(() => { said = [] })

test('both sides have the same lines', () => expect(red.toSorted()).toEqual(van.toSorted()))
test('every call on the wheel can be spoken, by a man and by a woman', () => { for (const c of Object.values(CALLS)) for (const text of ['Enemy', c.text, ...Object.values(c.in ?? {})]) expect([text, crew.filter(n => n === text!.toLowerCase().replaceAll(' ', '_')).length]).toEqual([text, 2]) })
test('the way into each mode', () => {
  for (const mode of [L.M_ZONE, L.M_FUSE, L.M_CTRL, L.M_DUNK, L.M_TEAM, L.M_RANGE]) for (const team of [0, 1]) { said = []; match(mode, {}, team).c.intro(0, 0); expect(said.length).toBeWithin(1, 3) }
  said = []; const { c, m } = match(L.M_FUSE); m[M.round] = 6; c.intro(5, 1); expect(said).toEqual(['match_ours', 'attack']); said = []; m[M.attack] = 1; c.intro(5, 5); expect(said).toEqual(['final', 'defend'])
  said = []; c.intro(1, 5); expect(said).toEqual(['match_theirs', 'defend'])
})
test('the hill: who has it, never what everybody knows', () => {
  const x = match(L.M_ZONE), held = (team: number, s = 1) => { x.tell(L.E_HOLD, team); for (let t = 0; t < s; t += 0.1) { x.g.time += 0.1; x.c.frame() } }; held(0); expect(said).toEqual(['hill_ours'])
  // A fight that changes nothing ends without a word, and is not announced again and again.
  x.after(10); held(2); x.after(2); held(0); held(2); expect(said).toEqual([])
  // One that is taken back at once was never lost, and what is said last is true however often it changes hands.
  held(1, 0.3); held(0); expect(said).toEqual([]); held(1); expect(said).toEqual(['hill_lost']); held(0, 2); expect(said).toEqual(['hill_lost', 'hill_ours']); held(1, 2); expect(said.at(-1)).toBe('hill_lost')
  x.after(9); x.tell(L.E_ZONE, 1); held(1); expect(said).toEqual(['hill_new', 'hill_theirs'])
  x.after(9); x.f[M.zone_t] = 9.9; x.c.frame(); x.c.frame(); expect(said).toEqual(['hill_soon'])
})
test('the bomb', () => {
  const x = match(L.M_FUSE); x.tell(L.E_GRAB, 1); expect(said).toEqual([]); x.tell(L.E_DROP, 1); x.tell(L.E_GRAB, 2); x.tell(L.E_PLANT, 2, 1); expect(said).toEqual(['bomb_down', 'bomb_ours', 'bomb_b'])
  x.tell(L.E_DEFUSE, 5); x.tell(L.E_PLANT, 2, 0); expect(said.slice(-2)).toEqual(['bomb_safe', 'bomb_a'])
  // Those who defend are not told where the bomb lies.
  said = []; const y = match(L.M_FUSE, {}, 1); y.tell(L.E_DROP, 1); expect(said).toEqual([])
})
test('rounds are told, but not the one that ends the match', () => {
  for (const [score, phase, want] of [[3, 2, ['round_win']], [6, 2, []], [5, 1, []], [4, 1, ['round_win']]] as const) { said = []; match(L.M_FUSE, { [M.score_a]: score, [M.phase]: phase }).tell(L.E_SCORE, 0, 99, 1); expect(said).toEqual([...want]) }
  match(L.M_CTRL, { [M.phase]: 2, [M.score_b]: 1 }).tell(L.E_SCORE, 1, 99, 1); expect(said.at(-1)).toBe('round_lose')
})
test('two zones and their lives', () => {
  const x = match(L.M_CTRL, { [M.lives_a]: 30, [M.lives_b]: 11 }); x.c.frame(); x.tell(L.E_CAP, 0, 0, 1); expect(said).toEqual([]); x.f[M.cap_a] = 1; x.tell(L.E_CAP, 0, 0, 3); expect(said).toEqual(['zone_a_ours'])
  x.m[M.lives_b] = 10; x.c.frame(); x.m[M.lives_b] = 9; x.c.frame(); x.m[M.lives_b] = 0; x.c.frame(); x.c.frame(); expect(said.slice(1)).toEqual(['lives_ten_theirs', 'lives_out_theirs'])
  said = []; x.tell(L.E_CAP, 0, 1, 3); expect(said).toEqual([])
  said = []; const y = match(L.M_CTRL, { [M.lives_a]: 30, [M.lives_b]: 10 }, 1); y.c.frame(); y.m[M.lives_b] = 0; y.c.frame(); y.tell(L.E_CAP, 0, 1, 3); y.g.time += 9; y.tell(L.E_CAP, 0, 0, 3); expect(said).toEqual(['lives_ten_ours', 'lives_out_ours', 'zone_b_theirs', 'zone_a_theirs'])
  match(L.M_CTRL, { [M.lives_a]: 1, [M.lives_b]: 1 }).tell(L.E_CAP, 0, 1, 3)
})
test('the core goes from hand to hand without a word', () => {
  const x = match(L.M_DUNK); x.tell(L.E_GRAB, 0); expect(said).toEqual(['core_ours']); x.after(6); x.tell(L.E_TOSS, 0); x.g.time += 1; x.tell(L.E_GRAB, 2); expect(said).toEqual([])
  x.tell(L.E_DROP, 2); x.tell(L.E_GRAB, 5); expect(said).toEqual(['core_loose', 'core_theirs']); x.tell(L.E_SCORE, 1, 5, 1); x.tell(L.E_SCORE, 0, 1, 1); x.tell(L.E_HOME); expect(said.slice(2)).toEqual(['goal_theirs', 'goal_ours', 'core_home'])
  // However fast it changes hands, what is said last is true.
  x.after(9); x.tell(L.E_GRAB, 0); x.tell(L.E_DROP, 0); x.tell(L.E_GRAB, 5); x.tell(L.E_DROP, 5); x.tell(L.E_GRAB, 1); expect(said).toEqual(['core_ours', 'core_loose', 'core_theirs', 'core_ours'])
  // The clock has run out, but the core is still on its way: said once.
  x.after(6); x.f[M.clock] = 0; x.c.frame(); expect(said).toEqual([]); x.f[M.phase_t] = 0.1; x.c.frame(); x.after(9); x.c.frame(); expect(said).toEqual([]); expect(ever.has('last_run')).toBe(true)
})
test('the end is that of the match, of a map in a series, or of the series', () => {
  const end = (winner: number, wins?: [number, number], maps = 5) => { said = []; const x = match(L.M_ZONE); Object.assign(x.g, { series: wins && { plan: Array(maps).fill({}), wins, at: wins[0] + wins[1] } }); x.c.over(winner); return said[0] }
  expect([end(0), end(1), end(2), end(0, [0, 0], 1)]).toEqual(['win', 'lose', 'draw', 'win'])
  expect([end(0, [1, 1]), end(1, [1, 1]), end(0, [2, 1]), end(1, [0, 2]), end(2, [2, 2])]).toEqual(['map_won', 'map_lost', 'series_won', 'series_lost', 'draw'])
})
/** Goes by what the tests above have called for, so it does not stand alone. */
test('everything that is called for has been spoken', async () => {
  const x = match(L.M_ZONE); x.tell(L.E_LIVE); for (const m of Object.keys(MEDALS) as Medal[]) x.c.won(m); x.g.warm = true; x.c.intro(0, 0)
  for (const f of ['match/calls', 'match/screen', 'match/killcam', 'match/yard', 'app', 'ui/pages/home', 'ui/climb', 'ui/pages/veto', 'ui/pages/ranked', 'ui/pages/lobby', 'ui/pages/draft']) for (const say of (await Bun.file(new URL(`../client/${f}.ts`, import.meta.url)).text()).matchAll(/(?:(?:caller|sound)\.say|tell)\(([^;)]*)/g)) for (const n of say[1].matchAll(/(?:^|[?:,] ?)'([a-z_]+)'/g)) ever.add(n[1])
  expect([...ever].filter(n => !van.includes(n) && !menu.includes(n))).toEqual([]); expect(ever.size).toBeGreaterThan(60)
  // And nothing lies in a pack that nobody ever says.
  expect(van.filter(n => !ever.has(n))).toEqual([])
  expect(menu.filter(n => !ever.has(n) && !n.startsWith('rank_'))).toEqual([])
})
