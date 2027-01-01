/** What is gone through behind the loading screen is only there for a smooth picture. Whatever fails in it, and whatever the match is in the middle of, the match begins and bears no trace of it. */
import { afterEach, expect, test } from 'bun:test'
import * as THREE from 'three'
import { Core } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import { wholeMap } from '../shared/maps/index.ts'
import { readSnapshot, type Snapshot } from '../shared/net.ts'
import { match } from '../tools/match.ts'
import { ground, rules as wasm } from './field.ts'

const any: object = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : any), apply: () => any, construct: () => any, set: () => true })
class Deaf { postMessage() {} addEventListener() {} terminate() {} }
Object.assign(globalThis, { document: any, window: globalThis, Path2D: Deaf, Worker: Deaf, localStorage: { getItem: () => null, setItem() {} }, matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener() {}, location: { search: '', href: 'http://x/', origin: 'http://x' } })
const { pieces, tried, unseen } = await import('../client/match/dry.ts'), { Rules } = await import('../client/match/rules.ts'), { People } = await import('../client/match/people.ts'), { Walk } = await import('../client/match/walk.ts'), { Replay } = await import('../client/match/replay.ts'), { News } = await import('../client/match/news.ts'), { Rounds } = await import('../client/match/rounds.ts'), { Screen } = await import('../client/match/screen.ts'), { Tape } = await import('../client/match/tape.ts'), { Things } = await import('../client/match/things.ts'), { Eyes } = await import('../client/match/eyes.ts'), { Pov } = await import('../client/match/pov.ts'), { still } = await import('../client/gfx/soldier/rig.ts')
type Page = Parameters<typeof pieces>[0]
const P = L.Player, M = L.Match, here = new AbortController().signal, said = console.error; let told: string[] = []
/** What is told to the console while `f` runs. */
const hears = async (f: () => unknown) => { told = []; console.error = (...a: unknown[]) => { told.push(a.map(x => (x instanceof Error ? x.message : String(x))).join(' ')) }; try { await f() } finally { console.error = said } return told }
afterEach(() => { console.error = said })

test('a piece that fails is told once by its name, and the others go on', async () => {
  const did: string[] = [], bad = (n: string) => () => { did.push(n); throw new Error(`no ${n}`) }, list = [['a', () => { did.push('a') }], ['b', bad('b')], ['c', function* () { try { did.push('c1'); yield; throw new Error('no c') } finally { did.push('c2') } }], ['d', function* () { did.push('d1'); yield; did.push('d2') }]] as const
  expect(await hears(() => tried(list, here))).toEqual(['Left out before the match: b. no b', 'Left out before the match: c. no c']); expect(did).toEqual(['a', 'b', 'c1', 'c2', 'd1', 'd2'])
  // Also when it is the list itself that fails.
  expect(await hears(() => tried((function* () { yield list[0]; throw new Error('no list') })(), here))).toEqual(['Left out before the match: all that was still to come. no list'])
})
test('whoever leaves meanwhile waits for none of it and hears of nothing that fails then', async () => {
  const did: string[] = [], off = new AbortController()
  expect(await hears(() => tried([['a', function* () { try { did.push('a1'); yield; off.abort(); yield; did.push('a2') } finally { did.push('a3') } }], ['b', () => { did.push('b') }]], off.signal))).toEqual([]); expect(did).toEqual(['a1', 'a3'])
  const gone = new AbortController(); expect(await hears(() => tried([['a', () => { gone.abort(); throw new Error('nobody is there') }], ['b', () => { did.push('b') }]], gone.signal))).toEqual([]); expect(did).toEqual(['a1', 'a3'])
})

/** The rules of each map, made once. */
const book = new Map<string, InstanceType<typeof Rules>>()
/** A page in the middle of a match: its rules, bodies without a shape, and everything it is told, from what the server sent. */
function page(mode: number, id: string, raws: ArrayBuffer[], me: number): Page & Record<string, any> {
  const map = wholeMap(id), rules = book.get(id) ?? new Rules(Core.now(wasm), map), snaps = raws.map(readSnapshot), last = snaps.at(-1)!, look = { hurt: 0, dying: 0, flash: 0, exposure: 1, dark: 0, blur: 0, gone: 0, dazed: 0, slow: 0, cine: 0, aim: 0, water: 0, drops: 0, focus: 0 }; rules.own.u.set(last.own); book.set(id, rules)
  const calls: string[] = [], idle = (of: string, more = {}) => new Proxy(more as Record<string | symbol, unknown>, { get: (t, k) => (k in t ? t[k] : (...a: unknown[]) => { calls.push(`${of} ${String(k)}`); return a.length ? undefined : null }) }), camera = new THREE.PerspectiveCamera(), side = (seat: number) => last.seen.find(s => s.seat === seat)?.team ?? seat & 1
  const g = {
    me, mode, map, rules, cast: rules.cast, side, team: side(me), time: 20, tick: last.tick, warm: false, over: false, series: null, trainer: null, booth: null, last, snaps, kept: [], pings: new Map(), smoke: [], calls_: calls, kind: 'ranked', teams: [{ name: 'X' }, { name: 'Y' }], who: last.seen.map(s => ({ seat: s.seat, team: s.team, name: `P${s.seat}`, look: {}, gun: s.gun })), name: String, table: () => [], veiled: () => false, story: { medals: new Map(), streak: 0 }, group: new THREE.Group(),
    get alive() { return rules.own.u[P.alive] === 1 }, stats: [],
    input: { yaw: 0, pitch: 0, playing: false, using: 'pad', numb: false, scores: false, near: false, body: {}, face(yaw: number) { this.yaw = yaw }, peeked: () => 0, shake() { if (!this.numb) calls.push('input shake') } },
    sound: idle('sound', { quiet: false, hum: () => ({ set() {}, stop() {} }) }), cine: { *ahead() { yield } }, director: { away: false, done: false }, tape: new Tape(),
    fx: idle('fx', { shake: 0, thin: 1, flares: { add() {} }, kit: { glow: { add() {} }, later() {}, smoke: { add() {} } }, through: () => 1 }), view: { camera, near: camera, look, handsOn: false, cut: false, people: [], setFov() {} },
  } as unknown as Page & Record<string, any>
  const told: Record<string, unknown> = { hud: { hints: { did() {} }, *rehearse() { yield }, hit() { calls.push('hud hit') }, frame() { calls.push('hud frame') }, watching() {} }, calls: { tick() { calls.push('calls tick') }, last() { calls.push('calls last') }, nearly() { calls.push('calls nearly') }, home: null, thrown: new Map(), score() { calls.push('calls score') } }, self: { alive: true, own: rules.own, f: rules.own.f, u: rules.own.u, shot: 9, spent: 9, gun: rules.own.u[P.main], kit: 0, ammo: 30, silent: false, soft: new THREE.Vector3(), stats: rules.arsenal.of(rules.own.u[P.main], 0), at: (k: number) => rules.own.f[k], was: (k: number) => rules.own.f[k], remains: (k: number) => rules.own.f[k], back() {} } }; Object.assign(g, told)
  for (const [i, raw] of raws.entries()) g.tape.add(raw, snaps[i].tick)
  const man = () => { const m = { dead: false, wounds: 0, kit: 0, worn: null, gun: { id: 0, spent: () => null }, doing: still(), root: new THREE.Group(), rig: { steps: 0, reset() {} }, paint: { own: { uFlash: { value: 0 }, uWet: { value: 0 } } }, die() { m.dead = true }, rise() { m.dead = false; m.wounds = 0; m.paint.own.uWet.value = 0 }, hit() { m.wounds++ }, chest: (v: THREE.Vector3) => v.copy(m.root.position), hand: (v: THREE.Vector3) => v, muzzle: (v: THREE.Vector3) => v.copy(m.root.position), headTop: (v: THREE.Vector3) => v.copy(m.root.position), glass: (v: THREE.Vector3) => v, beam: () => false, update() { m.rig.steps++ }, arm() { return Promise.resolve() }, dispose() {} }; return m }
  const list = { clear() {}, add() {}, of() {}, own() {} }, people = Object.assign(Object.create(People.prototype) as object, { g, all: new Map(), rest: [], parted: new Set(), hush: false, glints: list, lasers: list }) as unknown as Page['people'] & { add(seat: number, x: number, y: number, z: number): unknown }; (g as { people: unknown }).people = people
  people.add = ((seat: number, x: number, y: number, z: number) => { const o = { seat, man: man(), who: g.who.find(w => w.seat === seat) ?? null, seen: null, shot: 9, down: 99, fell: 0, steps: 0, last: new THREE.Vector3(x, y, z), loud: -9, hitAt: -9, walk: new Walk(), gone: false, at: new THREE.Vector3(x, y, z), yaw: 0, edge: 0, climb: false }; people.all.set(seat, o as never); people.rest = [...people.all.values()].filter(o => o.seat !== me); return o }) as never
  for (const s of last.seen) people.add(s.seat, s.x, s.y, s.z)
  const eyes = { ...{ hands: { begin() {}, root: new THREE.Group(), sway: { head: 0 } }, noise: { begin() {}, rest() {} }, feel: { still() {}, step() {}, see() {} } }, scoped: false, dead: null, aim: { x: 0, y: 0 }, way: new THREE.Vector3(0, 0, -1), frame() { look.hurt = 0.5; this.scoped = true; g.view.handsOn = true }, lens() {} }
  Object.assign(g, { rounds: new Rounds(g), news: new News(g), replay: new Replay(g), eyes: Object.assign(Object.create(Eyes.prototype) as object, { g }, eyes), pov: Object.assign(Object.create(Pov.prototype) as object, { g, seat: -1, guns: [], hands: { root: new THREE.Group() }, mags: { reset() {} }, noise: { rest() {} }, feel: { still() {} }, dress() {}, did() {}, hit() {}, frame() { eyes.scoped = true } }) })
  Object.assign(g, { things: new Things(g) }); Object.assign(g, { screen: new Screen(g) })
  // As it is behind the loading screen: everybody stands where they are, and nobody has been heard yet.
  people.hush = g.sound.quiet = true; people.show(snaps, last.tick, 1 / 60, me, true); people.hush = g.sound.quiet = false; calls.length = 0
  return g
}
/** Everything somebody could notice of it afterwards. Whoever lay there has fallen before we looked, and is not seen any more. */
const traces = (g: Page & Record<string, any>) => ({ own: [...g.rules.own.u].join(), quiet: g.sound.quiet, hush: g.people.hush, numb: g.input.numb, replay: g.replay.on, pov: g.pov.seat, scoped: g.eyes.scoped, dead: g.eyes.dead, hands: g.view.handsOn, look: { ...g.view.look }, thrown: [...g.news.thrown], smoke: g.smoke.length, eye: g.view.camera.position.toArray(), told: g.calls_.filter((c: string) => /^(hud|calls|input|sound (say|mate|music|scene|side))/.test(c)), rest: g.people.rest.length, people: [...g.people.all.values()].map(o => [o.seat, o.seen?.alive, o.seen?.x, o.man.dead || o.gone, o.shot, o.loud, o.hitAt, o.down, o.fell, o.yaw, o.climb, o.at.toArray(), o.man.root.position.toArray(), o.man.root.visible && !o.man.dead, (o.man as unknown as { wounds: number }).wounds, o.man.paint.own.uWet.value]) })
/** Moments of whole short matches, each with a second of what somebody who is alive in it has heard: one match, and more of them until all that `must` be there has been. */
function moments(mode: number, id: string, must: readonly string[]) {
  const found = new Map<string, { raws: ArrayBuffer[]; me: number }>(), tapes = Array.from({ length: 8 }, () => [] as ArrayBuffer[]), goal = mode === L.M_ZONE ? 40 : 2
  for (let seed = 3; seed < 100 && (!found.size || must.some(m => !found.has(m))); seed += 5) { for (const t of tapes) t.length = 0; match(wasm, ground(id), mode, seed, { limit: goal, minutes: 1.5, each: (sim, _, n) => {
    for (const [seat, d] of sim.news()) { const t = tapes[seat]; t.push(d.slice().buffer as ArrayBuffer); if (t.length > 62) t.shift() }
    if (n % 5 && sim.get('phase') !== 3) return
    const raw = tapes[0].at(-1); if (!raw) return
    const s = readSnapshot(raw), m = s.match, f = new Float32Array(m.buffer, m.byteOffset), dead = s.seen.filter(x => !x.alive).length, kinds = new Set(tapes[0].slice(-30).flatMap(b => readSnapshot(b).events.map(e => e.kind))), is: Record<string, boolean> = {
      'the start': m[M.phase] === 0, 'a fight': m[M.phase] === 1, 'the bomb or the core carried': m[M.thing] === 1, 'it lies there': m[M.thing] === 2, 'planted': mode === L.M_FUSE && m[M.thing] === 3, 'overtime': m[M.overtime] > 0, 'a round over': m[M.phase] === 2, 'the end': m[M.phase] === 3, 'one dead': dead === 1, 'four dead': dead > 3, 'things in the air': s.nades.length > 1, 'smoke': s.nades.some(x => x.kind === L.T_CLOUD), 'somebody stunned': s.seen.some(x => x.stunned), 'somebody throws': s.seen.some(x => x.nade > 0), 'somebody climbs': s.seen.some(x => x.climb), 'somebody at work': s.seen.some(x => x.work), 'one point to go': Math.max(m[M.score_a], m[M.score_b]) === goal - 1, 'the last seconds': m[M.phase] === 1 && f[M.clock] < 4,
      'a blast': kinds.has(L.E_BLAST), 'a stun': kinds.has(L.E_DAZE), 'the bomb goes off': kinds.has(L.E_BOOM), 'a kill': kinds.has(L.E_KILL),
    }
    for (const [name, yes] of Object.entries(is)) if (yes && !found.has(name)) { const me = [...tapes.keys()].find(i => { const b = tapes[i].at(-1); return b && readSnapshot(b).own[P.alive] === 1 }); if (me !== undefined) found.set(name, { raws: [...tapes[me]], me }) }
  } }) }
  expect([...found.keys()]).toEqual(expect.arrayContaining([...must])); return found
}
const odd: [string, (g: Page & Record<string, any>) => void][] = [
  ['as it is', () => {}], ['only ourselves', g => { for (const s of [g.last as Snapshot, ...(g.snaps as Snapshot[])]) s.seen = s.seen.filter(x => x.seat === g.me); for (const seat of [...g.people.all.keys()]) if (seat !== g.me) g.people.all.delete(seat); g.people.rest = [] }],
  ['somebody without a body', g => { g.people.all.delete(g.people.rest[0].seat); g.people.rest.shift() }], ['somebody nobody knows', g => { for (const o of g.people.rest.slice(0, 2)) { o.who = null; o.seen = null } }], ['one who has just left', g => { const gone = g.people.rest[0].seat; g.people.all.delete(gone); g.people.rest.shift(); g.last = { ...g.last!, seen: g.last!.seen.filter(s => s.seat !== gone) } as never; (g as { who: unknown }).who = g.who.filter(w => w.seat !== gone) }],
]
for (const [mode, id, must] of [[L.M_ZONE, 'medina', ['somebody throws']], [L.M_FUSE, 'drydock', ['planted', 'overtime', 'the bomb or the core carried', 'a round over']], [L.M_DUNK, 'foundry', ['the bomb or the core carried', 'overtime', 'the last seconds']], [L.M_CTRL, 'stormbreak', ['a round over', 'overtime', 'the last seconds', 'somebody throws']]] as const) test(`whatever a match in mode ${mode} is in the middle of, nothing fails and nothing is left behind`, async () => {
  const found = moments(mode, id, ['the start', 'a fight', 'a kill', 'things in the air', 'one point to go', 'the end', ...must])
  for (const [name, { raws, me }] of found) for (const [how, change] of odd) for (const many of how === 'as it is' ? [62, 9, 1] : [62]) {
    const g = page(mode, id, raws.slice(-many), me); change(g)
    // The way in is the same whoever is there, and takes the longest: once for every moment.
    const before = traces(g), all = [...pieces(g)].filter(([n]) => n !== 'the way in' || (how === 'as it is' && many === 62))
    expect([name, how, many, await hears(() => tried(all, here))]).toEqual([name, how, many, []]); expect({ name, how, many, ...traces(g) }).toEqual({ name, how, many, ...before })
  }
}, 240000)

test('whatever fails in the middle of it, the rest goes on and everything stands as it stood', async () => {
  const { raws, me } = moments(L.M_ZONE, 'medina', ['a fight']).get('a fight')!, no = (what: string) => () => { throw new Error(`no ${what}`) }
  /** Lets `f` fail when it has been asked so many times, in the middle of whatever asks. */
  const breaks = (o: any, f: string, after: number) => { const was = o[f]; let n = 0; o[f] = function (...a: unknown[]) { if (n++ === after) throw new Error(`no ${f}`); return was.apply(this, a) } }
  const ways: [string, string, (g: Page & Record<string, any>) => void][] = [
    ['a fall', 'no die', g => { breaks(g.people.rest[0].man, 'die', 0) }], ['the display', 'no hud', g => { g.hud.rehearse = function* () { yield; no('hud')() } as never }], ['the films', 'no films', g => { g.cine.ahead = no('films') as never }], ['what lies around', 'no show', g => { breaks(g.things, 'show', 0) }],
    ['a film', 'no show', g => { breaks(g.people, 'show', 2) }], ['the first shots', 'no blood', g => { g.fx.blood = no('blood') as never }], ['the others', 'no frame', g => { breaks(g.pov, 'frame', 3) }], ['our hands', 'no frame', g => { breaks(g.eyes, 'frame', 5) }], ['our own fall', 'no setFov', g => { g.view.setFov = no('setFov') as never }], ['what the display is told', 'no rehearse', g => { g.screen.rehearse = no('rehearse') as never }],
  ]
  const good = page(L.M_ZONE, 'medina', raws, me); expect(await hears(() => tried(pieces(good), here))).toEqual([]); const names = [...pieces(page(L.M_ZONE, 'medina', raws, me))].map(([n]) => n); expect(names).toEqual(expect.arrayContaining(ways.map(([n]) => n)))
  for (const [name, why, spoil] of ways) {
    const g = page(L.M_ZONE, 'medina', raws, me), before = traces(g), done: string[] = []; spoil(g)
    const heard = await hears(() => tried((function* () { for (const [n, go] of pieces(g)) yield [n, function* () { yield* go() ?? []; done.push(n) }] as const })(), here))
    expect([name, heard]).toEqual([name, [`Left out before the match: ${name}. ${why}`]]); expect(done).toEqual(names.filter(n => n !== name)); expect({ name, ...traces(g) }).toEqual({ name, ...before })
  }
  // Even if putting back fails somewhere, the rest is put back and nobody stays unheard.
  const g = page(L.M_ZONE, 'medina', raws, me), before = traces(g); g.things.cut = no('cut') as never; expect(await hears(() => unseen(g, () => { expect([g.sound.quiet, g.people.hush, g.input.numb]).toEqual([true, true, true]); g.rules.own.u.fill(7); g.smoke.push({} as never); g.news.thrown.push(true) }))).toEqual(['Not put back before the match: no cut']); expect(traces(g)).toEqual(before)
}, 240000)
