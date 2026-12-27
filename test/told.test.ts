/** What the page tells about a match is what the server counts, and nothing is announced that did not happen. */
import { expect, test } from 'bun:test'
import * as THREE from 'three'
import type { Game } from '../client/game.ts'
import { Body } from '../client/hud/body.ts'
import { Ink, OURS } from '../client/hud/ink.ts'
import { Top } from '../client/hud/top.ts'
import type { Frame } from '../client/hud/types.ts'
import { Calls } from '../client/match/calls.ts'
import { Medals } from '../client/match/medals.ts'
import { scene } from '../client/ui/scene.ts'
import * as L from '../shared/layout.ts'
import { CARDS } from '../shared/maps/cards.ts'
import { hourName } from '../shared/modes.ts'
import type { Happening } from '../shared/net.ts'
import { CHAIN, TRADE } from '../shared/record.ts'

/** Whatever is done to it, nothing happens. */
const idle: any = new Proxy(() => {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : idle), apply: () => idle })
/** Four against four, we are seat 0. */
function field(mode: number = L.M_TEAM) {
  const match = new Uint32Array(64), own = { f: new Float32Array(128), u: new Uint32Array(128) }, story = { medals: new Map<string, number>(), streak: 0, longest: 0, shots: 0, hits: 0, heads: 0 }, hill = { kind: 2, team: 0, at: [0, 0, 0], yaw: 0, size: [3, 2.5, 3] }; match[L.Match.phase] = 1
  const g = { me: 0, team: 0, mode, time: 10, warm: false, alive: true, trainer: null, story, side: (seat: number) => (seat > 3 ? 1 : 0), who: Array.from({ length: 8 }, (_, seat) => ({ seat, team: seat > 3 ? 1 : 0 })), people: new Map<number, unknown>(), map: { spots: [hill], zones: ['Yard'] }, last: { tick: 0, match, events: [] as Happening[] }, rules: { own }, name: String, hud: idle, sound: idle, input: idle, eyes: idle, fx: idle, calls: { caller: idle } }
  return { g, story, match, of: (kind: number, a: number, b: number, more: Partial<Happening> = {}) => ({ kind, a, b, v: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, ...more }) as Happening }
}
test('a shot hits once at most, a blast is no shot, and one of ours is no enemy', () => {
  const { g, story, of } = field(), c = new Calls(g as unknown as Game), at = (tick: number, ...l: Happening[]) => { g.last.tick = tick; for (const e of l) c.heard(e) }
  at(1, of(L.E_SHOT, 0, 0), of(L.E_HIT, 0, 5, { nx: 2 }), of(L.E_HIT, 0, 6)); at(2, of(L.E_SHOT, 0, 0), of(L.E_SHOT, 5, 0), of(L.E_HIT, 5, 0)); at(3, of(L.E_BLAST, 0, 1), of(L.E_HIT, 0, 5), of(L.E_HIT, 0, 6), of(L.E_HIT, 0, 7)); at(4, of(L.E_SHOT, 0, 0), of(L.E_HIT, 0, 1))
  expect([story.shots, story.hits, story.heads]).toEqual([3, 1, 1])
  // We miss, and in the same step our grenade goes off among them.
  at(4.5, of(L.E_SHOT, 0, 0), of(L.E_BLAST, 0, 0), of(L.E_HIT, 0, 5)); expect([story.shots, story.hits]).toEqual([4, 1])
  at(5, of(L.E_KILL, 0, 1, { ny: 9, nz: 90 })); expect([story.streak, story.longest, c.duel(1)]).toEqual([0, 0, [0, 0]]); at(6, of(L.E_KILL, 0, 5, { ny: 2, nz: 30 }), of(L.E_KILL, 6, 0)); expect([story.streak, story.longest, c.duel(5), c.duel(6)]).toEqual([2, 30, [1, 0], [0, 1]])
})
test('a kill on the hill is worth what the rules give for it, and breaks the hill of whoever had it until then', () => {
  const { g, story, match, of } = field(L.M_ZONE), said: number[] = [], c = new Calls(Object.assign(g, { hud: new Proxy({ points: (n: number) => said.push(n) }, { get: (o, k) => (o as Record<string | symbol, unknown>)[k] ?? idle }), calls: null as unknown as Calls }) as unknown as Game); g.calls = c as never; g.rules.own.f[L.Player.x] = 20
  const told = (...l: Happening[]) => { story.medals.clear(); said.length = 0; g.last.tick += 600; g.last.events = l; for (const e of l) c.heard(e); return [[...story.medals.keys()], said[0]] }, hold = (who: number) => of(L.E_HOLD, who, 0), fell = (y = 0, x = 0) => of(L.E_KILL, 0, 5, { x, y })
  told(of(L.E_KILL, 5, 6), hold(1)); match[L.Match.zone_team] = 3
  // The last of them on their hill: once they are down nobody has it. Up on its roof nobody was in it.
  expect(told(fell(), hold(3))).toEqual([['Hill break'], 125]); expect(told(fell(4))).toEqual([[], 100])
  // They fight over it, we get it with this kill, and it still was theirs. After that it is ours to hold.
  told(hold(2)); match[L.Match.zone_team] = 0; expect(told(fell(), hold(0))).toEqual([['Hill break'], 125]); expect(told(fell())).toEqual([['Hill held'], 125]); g.rules.own.f[L.Player.x] = 1; expect(told(fell(0, 30))).toEqual([[], 125])
  // The hill moves on in the very step of the kill: that was still at the one before.
  g.map.spots.push({ ...g.map.spots[0], at: [60, 0, 0] }); match[L.Match.zone] = 1; g.rules.own.f[L.Player.x] = 20; expect(told(fell(), of(L.E_ZONE, 1, 0))).toEqual([['Hill held'], 125]); expect(told(fell())).toEqual([[], 100])
})
test('the medals mean what the page after the match counts', () => {
  const { g, story, of } = field(L.M_CTRL), m = new Medals(g as unknown as Game), at = (tick: number, a: number, b: number) => { g.last.tick = tick; story.medals.clear(); m.fell(of(L.E_KILL, a, b, { x: 50 })); return [...story.medals.keys()] }; g.map.spots = []
  // Whoever comes in late has not seen the first one. In rounds every round has its own.
  expect(at(100, 0, 4)).toEqual([]); m.live(); expect(at(1000, 0, 1)).toEqual([]); expect(at(1001, 0, 4)).toEqual(['First blood'])
  // One kill after the other, each soon after the last one, is one run.
  expect([at(1200, 0, 5), at(1400, 0, 6), at(1400 + CHAIN + 1, 0, 7)]).toEqual([['Double kill'], ['Triple kill'], []])
  at(3000, 5, 1); expect(at(3000 + TRADE, 0, 5)).toEqual(['Trade']); at(4000, 5, 1); expect(at(4001 + TRADE, 0, 5)).toEqual([])
  // Nobody pays back themselves, and whoever has fallen since owes nothing any more.
  at(6000, 5, 0); expect(at(6100, 0, 5)).toEqual([]); at(7000, 5, 1); at(7050, 2, 5); expect(at(7100, 0, 5)).toEqual([])
})
test('the clock lights up when Control gives more time, not when a round begins', () => {
  const top = new Top(), said: number[] = [], ink = new Proxy({ E: 10, W: 1000, H: 600, Y: 10, X: 10, px: 1, wide: () => 10, text: (_: string, s: string, __: number, ___: number, c: number) => { if (/^\d+:\d\d$/.test(s)) said.push(c) } } as object, { get: (o, k) => (o as Record<string | symbol, unknown>)[k] ?? (() => 0) }) as unknown as Ink
  const lit = (round: number, clock: number) => { said.length = 0; top.frame(ink, { ours: [], theirs: [], us: 0, them: 0, limit: 3, bomb: false, urgent: false, series: null, hill: null, status: null, stake: '', attack: true, zones: [], lives: [30, 30], round, clock } as unknown as Frame, 0.02); return said[0] === OURS }
  top.start('Control'); expect([lit(1, 90), lit(1, 40), lit(1, 99)]).toEqual([false, false, true]); for (let i = 0; i < 120; i++) lit(1, 98); expect([lit(1, 20), lit(2, 90), lit(2, 89)]).toEqual([false, false, false])
})
test('from where the last life was hurt is not told in the next one, though the killcam came between', () => {
  let arcs = 0; const body = new Body(), ink = new Proxy({ E: 10, W: 1000, H: 600, Y: 10, X: 10, px: 1, fade: 1, wide: () => 10, arc: () => { arcs++ } } as object, { get: (o, k) => (o as Record<string | symbol, unknown>)[k] ?? (() => 0), set: () => true }) as unknown as Ink
  const told = (alive: boolean) => { arcs = 0; body.frame(ink, { alive, over: false, hp: 100, me: { x: 0, z: 0, yaw: 0 }, aim: { x: 0, y: 0 }, frags: [], cook: -1, reload: -1, lethal: null, tac: null, prompt: null, gun: 0, spare: 1, ammo: 9, mag: 9, spread: 0, ads: 1, sprint: 0, legs: 1, perks: 0, target: '' } as unknown as Frame, 0.016, {} as never, 1, () => ''); return arcs }
  body.start(); told(true); body.hurt(1, 1); expect(told(true)).toBe(2); expect(told(false)).toBe(2); expect(told(true)).toBe(0)
})
test('every hour of every map is told as what it is', () => {
  for (const id of Object.keys(CARDS)) expect(scene(id)).not.toContain('undefined'); for (const id of Object.keys(CARDS)) if (hourName(id) === 'Dawn') expect(scene(id)).toContain('First light')
})
test('the plan of a map that is over is not drawn once more: it would stay on the card, four megabytes after every match', () => {
  const ink = new Ink(), plan = new THREE.Texture({ width: 8, height: 8 }), sheet = new THREE.Texture(); let on: unknown; ink.sheet = { texture: sheet, canvas: { width: 8, height: 8 }, em: 16 } as unknown as NonNullable<Ink['sheet']>
  const card = { setRenderTarget() {}, render: (s: THREE.Scene) => { on = ((s.children[0] as THREE.Mesh).material as THREE.RawShaderMaterial).uniforms.uPlan.value } } as unknown as THREE.WebGLRenderer
  ink.begin(100, 100, 16); ink.plan(plan, 0, 0, 9, 9, 4, 4, 0, 0, 0, 1, 0, 0); ink.draw(card); expect(on).toBe(plan)
  ink.begin(1, 1, 1); ink.warm(card); expect(on).toBe(sheet)
})
