/** What the broadcast says is what happened, and the director is there before it does. */
import { expect, test } from 'bun:test'
import { Auto } from '../client/caster/auto.ts'
import { cloud } from '../client/caster/matchmap.ts'
import { Notes, plain } from '../client/caster/notes.ts'
import { faced, facing, inOrder } from '../client/caster/show/front.ts'
import { FilmReel, LiveReel, type Told } from '../client/caster/reel.ts'
import { placesOf, type Place } from '../client/caster/spots.ts'
import { Stats } from '../client/caster/stats.ts'
import { EVERY, Tracks } from '../client/caster/tracks.ts'
import { Rules } from '../client/match/rules.ts'
import { READY } from '../shared/classes.ts'
import { Core } from '../shared/core.ts'
import { Film, FilmWriter } from '../shared/film.ts'
import * as L from '../shared/layout.ts'
import { plain as look } from '../shared/look.ts'
import { wholeMap } from '../shared/maps/index.ts'
import { readSnapshot, type Happening, type Who } from '../shared/net.ts'
import { Sim } from '../shared/sim.ts'
import { Brain } from '../server/bots/brain.ts'
import { groundOf } from '../server/bots/grounds.ts'

const map = wholeMap('drydock'), who: Who[] = Array.from({ length: 8 }, (_, seat) => ({ seat, team: seat & 1, name: `P${seat}`, look: look(), gun: 0, kit: 0, away: false, pad: false }) as unknown as Who)
const e = (kind: number, a: number, b: number, more: Partial<Happening> = {}) => ({ kind, a, b, v: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, ...more }) as Happening
const stats = (l: Told[], mode: number = L.M_FUSE) => { const s = new Stats(x => x & 1, x => `P${x}`, map, mode); for (const t of l) s.heard(t); return s }

test('one of their own taken down is a death, but no kill of anybody', () => {
  const s = stats([[100, 0, 1], [200, 0, 2], [300, 4, 4]].map(([tick, a, b]) => ({ tick, e: e(L.E_KILL, a, b) }))); expect(s.kills.map(k => k.foe)).toEqual([true, false, false])
  expect(s.decided(300, 240)!.to).toBe(1); expect(s.decided(400, 240)).toBeUndefined(); expect(s.decided(99, 240)).toBeUndefined()
})
test('kills in a row, and right after one another, are counted at any moment of a match', () => {
  const s = stats([[100, 0, 1], [200, 0, 3], [300, 0, 5], [900, 0, 7], [1000, 1, 0], [1200, 0, 1]].map(([tick, a, b]) => ({ tick, e: e(L.E_KILL, a, b) })))
  // The last one takes revenge for themselves, which is no trade. One of theirs would have made it one, until 1 has fallen.
  expect([s.traded(0, 1, 1200), s.traded(2, 1, 1190), s.traded(2, 1, 1230)]).toEqual([false, true, false])
  expect([99, 100, 300, 950, 1000, 1199, 1200].map(t => s.streak(0, t))).toEqual([0, 1, 3, 4, 0, 0, 1])
  expect([100, 200, 300, 900].map(t => s.chain(0, t))).toEqual([1, 2, 3, 1])
  expect(s.next(0, 300)).toBe(900); expect(s.falls(0, 300)).toBe(1000); expect(s.fallen(0, 1500)).toBe(1000); expect(s.next(4, 0)).toBe(Infinity)
  expect(s.marks.filter(m => m.kind === 'many').map(m => m.text)).toEqual(['P0, triple kill'])
})
test('the team shown first stays first, whichever side of the match it is on', () => {
  const m = new Uint32Array(L.MatchWords).map((_, i) => 100 + i), M = L.Match; m[M.attack] = 1; m[M.zone_team] = 2; m[M.at_a] = 0; m[M.at_b] = 3; m[M.zone] = 1; m[M.site] = 0
  expect(faced(m, 0)).toBe(m); const o = faced(m, 1); expect([o[M.score_a], o[M.score_b], o[M.lives_a], o[M.lives_b]]).toEqual([m[M.score_b], m[M.score_a], m[M.lives_b], m[M.lives_a]])
  // Whose something is turns around. Nobody, both, and which place it is do not.
  expect([o[M.attack], o[M.zone_team], o[M.at_a], o[M.at_b], o[M.zone], o[M.site]]).toEqual([0, 2, 1, 3, 1, 0]); expect(faced(o, 1)).toEqual(m); expect([0, 1, 2, 3].map(t => facing(t, 1))).toEqual([1, 0, 2, 3])
  expect(inOrder(who, 0).map(w => w.seat)).toEqual([0, 2, 4, 6, 1, 3, 5, 7]); expect(inOrder(who, 1).map(w => w.seat)).toEqual([1, 3, 5, 7, 0, 2, 4, 6])
})
test('from one death of somebody to the next, and back', () => {
  const s = stats([{ tick: 100, e: e(L.E_KILL, 1, 0) }, { tick: 300, e: e(L.E_KILL, 0, 1) }, { tick: 900, e: e(L.E_KILL, 3, 0) }])
  expect([0, 100, 899, 900].map(t => s.death(0, t)?.tick)).toEqual([100, 900, 900, undefined]); expect([100, 101, 2000].map(t => s.death(0, t, -1)?.by)).toEqual([undefined, 1, 3]); expect(s.death(5, 0)).toBeUndefined()
})
test('whoever takes themselves or a friend down gets nothing for it', () => {
  const s = stats([{ tick: 10, e: e(L.E_KILL, 2, 2) }, { tick: 20, e: e(L.E_KILL, 2, 4) }]); expect(s.streak(2, 30)).toBe(0); expect(s.kills.length).toBe(2); expect(s.marks.length).toBe(0)
})
test('rounds are counted where a match has rounds', () => {
  const l = [10, 500, 900].map((tick, i) => ({ tick, e: e(L.E_LIVE, i, 0) })); expect(stats(l).marks.map(m => m.text)).toEqual(['Round 1', 'Round 2', 'Round 3']); expect(stats(l.slice(0, 1), L.M_ZONE).marks[0].text).toBe('Start')
})
test('a line that is drawn keeps its corners and loses the rest', () => {
  const l = [...Array(50).keys()].flatMap(i => [i * 0.4, 0]), corner = [...l, ...[...Array(50).keys()].flatMap(i => [19.6, i * 0.4])]
  expect(plain(l)).toEqual([0, 0, 19.6, 0]); expect(plain(corner).length).toBe(6); expect(plain([1, 2])).toEqual([1, 2])
})
test('the cloud is thickest where somebody stayed', () => {
  const stood = Array.from({ length: 200 }, () => [10, 10]).flat(), went = Array.from({ length: 40 }, (_, i) => [i, 30]).flat(), { w, v } = cloud([[...stood, NaN, NaN, ...went]], [0, 0, 60, 40]), at = (x: number, z: number) => v[Math.floor(z / 0.5) * w + Math.floor(x / 0.5)]
  expect(at(10, 10)).toBe(1); expect(at(20, 30)).toBeGreaterThan(0); expect(at(20, 30)).toBeLessThan(0.3); expect(at(50, 5)).toBe(0)
})

const rules = await WebAssembly.compile(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer())
test('there is a tripod for everything that is fought over, on every map', () => {
  const kind = { [L.M_ZONE]: 2, [L.M_FUSE]: 3, [L.M_DUNK]: 4, [L.M_CTRL]: 9 }, bad: string[] = []
  for (const id of ['crosswind', 'drydock', 'foundry', 'halden', 'lowtown', 'medina', 'stormbreak']) {
    const m = wholeMap(id), { cast } = new Rules(Core.now(rules), m)
    for (const [mode, k] of Object.entries(kind)) { const n = m.spots.filter(s => s.kind === k).length, l = placesOf(m, +mode, cast); if (l.length !== n + 3 || new Set(l.map(p => p.name)).size !== l.length) bad.push(`${id} ${mode}: ${n} and ${l.map(p => p.name).join(', ')}`) }
  }
  expect(bad).toEqual([])
})
/** A real match of test players, as a film and as whoever watched it live got it. */
function match(seconds: number) {
  const sim = new Sim(Core.now(rules), map), ground = groundOf(rules, 'drydock'), brains = who.map(w => new Brain(w.name, ground)), roll = new FilmWriter(), live = new LiveReel(), tracks = new Tracks()
  for (const w of who) sim.sit(w.seat, w.team, READY[w.seat % 4], false)
  sim.start(L.M_ZONE, 250, 300, 77, true); roll.cast(who)
  for (let i = 0; i < seconds * 60; i++) { sim.tick(); const raw = sim.view().slice().buffer as ArrayBuffer, s = readSnapshot(raw); roll.add(s); live.add(s, raw); tracks.add(s); for (const [k, d] of sim.news()) sim.input(k, [brains[k].think(readSnapshot(d.buffer as ArrayBuffer), { mode: L.M_ZONE, map: 'drydock', seat: k, warm: false })]) }
  return { live, tracks, film: new Film(roll.end({ run: 1, map: 'drydock', mode: L.M_ZONE, limit: 250, kind: 'ranked', pro: true, at: 0, score: [0, 0], winner: 0 })) }
}
test('live and from its film a match is the same, and the director shows most kills through the eyes of whoever gets them', () => {
  const { live, tracks, film } = match(45), reel = new FilmReel(film), kills = (l: Told[]) => l.filter(t => t.e.kind === L.E_KILL).map(t => [t.tick, t.e.a, t.e.b])
  expect(live.first).toBe(reel.first); expect(live.last).toBe(reel.last); expect(kills(live.between(live.first - 1, live.last))).toEqual(kills(reel.between(reel.first - 1, reel.last)))
  // Ways are the same too, to the centimetres a film keeps.
  const from = Tracks.of(film); for (const seat of [0, 5]) { const a = tracks.trail(seat, live.last, 5), b = from.trail(seat, live.last, 5); expect(a.length).toBe(b.length); a.forEach((v, i) => expect(Math.abs(v - b[i])).toBeLessThan(0.02)) }
  expect(from.trail(0, reel.first + EVERY * 3, 60).length).toBe(8)
  const s = new Stats(x => x & 1, x => `P${x}`, map, L.M_ZONE), all = reel.between(reel.first - 1, reel.last); for (const t of all) s.heard(t)
  const place: Place = { name: 'Center', at: [0, 5, 0], yaw: 0, pitch: 0, across: 80 }, auto = new Auto(s, i => (i < 7 ? place : undefined)); let at = -1, cuts = 0, seen = 0, many = 0
  for (let t = reel.first; t <= reel.last; t++) {
    const w = auto.frame(reel.at(t), 1 / 60); if (w) { cuts++; at = 'seat' in w ? w.seat : -1 }
    for (const x of reel.between(t - 1, t)) if (x.e.kind === L.E_KILL && x.e.a !== x.e.b) { many++; if (at === x.e.a || at === x.e.b) seen++ }
  }
  expect(many).toBeGreaterThan(8); expect(seen / many).toBeGreaterThan(0.45); expect(cuts).toBeLessThan(45 / 2)
  console.log(`director: ${seen} of ${many} kills in the picture, ${cuts} cuts in 45 s`)
}, 40000)

test('what is drawn before the notes kept earlier have come is kept as well', async () => {
  const real = { fetch: globalThis.fetch, window: globalThis.window }, sent: { from: number }[][] = [], old = { from: 5, till: 9, color: 1, text: 'Old', lines: [] }; let come = () => {}
  const first = new Promise<void>(r => { come = r }), draw = (n: Notes, at: number) => { n.from(at, 0, 0); n.to(3, 0); n.end() }
  Object.assign(globalThis, { window: { setTimeout: (f: () => void) => setTimeout(f) }, fetch: async (_: string, o: { body?: string }) => { if (o.body) { sent.push(JSON.parse(o.body).notes); return Response.json({}) } await first; return Response.json({ team: 1, notes: [old] }) } })
  try {
    const n = new Notes('x'), loaded = n.load(); draw(n, 20); await Bun.sleep(5); expect(sent).toEqual([]); come(); await loaded; await Bun.sleep(5)
    expect(sent.at(-1)?.map(x => x.from)).toEqual([5, 19.8])
    // Only looking at a film sends nothing.
    sent.length = 0; const m = new Notes('x'); await m.load(); await Bun.sleep(5); expect(sent).toEqual([])
  } finally { Object.assign(globalThis, real) }
})
