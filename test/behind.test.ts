/** The match behind its loading screen, and what is put together there because the first one to need it would hold up a picture. */
import { expect, test } from 'bun:test'
import * as THREE from 'three'
import * as L from '../shared/layout.ts'
import type { Snapshot } from '../shared/net.ts'

const any: object = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : any), apply: () => any, construct: () => any, set: () => true })
class Deaf { postMessage() {} addEventListener() {} terminate() {} }
Object.assign(globalThis, { document: any, window: globalThis, Path2D: Deaf, Worker: Deaf, localStorage: { getItem: () => null, setItem() {} }, matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener() {}, location: { search: '', href: 'http://x/', origin: 'http://x' } })
const { Game } = await import('../client/game.ts'), { News } = await import('../client/match/news.ts'), { Rounds } = await import('../client/match/rounds.ts'), { shapeOf } = await import('../client/gfx/things/kit.ts'), { fists } = await import('../client/gfx/soldier/held.ts'), { legsAhead, legsOf } = await import('../client/gfx/hands/shins.ts'), { NAMES } = await import('../client/gfx/soldier/bones.ts')

test('what happens behind the loading screen is over when the match comes up, and only what is still to come is shown', () => {
  const seen: number[] = [], clock = { tick: 100, frame() { this.tick++ } }, show = () => {}
  const g = Object.assign(Object.create(Game.prototype) as object, { ready: true, last: {}, time: 0, clock, snaps: [], booth: null, trainer: null, me: 0, rules: { own: { f: new Float32Array(64) } }, view: { camera: new THREE.PerspectiveCamera() }, sound: {}, people: { show }, things: { show }, news: { shown: (e: { v: number }) => seen.push(e.v) }, late: Array.from({ length: 40 }, (_, i) => ({ tick: 91 + i, e: { v: 91 + i } })) }) as unknown as InstanceType<typeof Game>
  for (let n = 0; n < 20; n++) g.behind(n * 16, 1 / 60)
  expect(seen).toEqual([]); clock.tick = 122; g.live(1 / 60, 0); expect(seen).toEqual([121, 122]); clock.tick = 125; g.live(1 / 60, 0); expect(seen).toEqual([121, 122, 123, 124, 125])
})
test('everything somebody can have in a fist is put together a piece with every step', () => {
  let steps = 0; for (const _ of fists()) steps++; expect(steps).toBe(5)
  for (const what of ['frag', 'can', 'needle', 'set', 'cutter']) expect(shapeOf(`fist-${what}`, () => { throw new Error('only now') }).attributes.position.count).toBeGreaterThan(100)
})
test('the legs of clothes put on in the middle of a match are picked out in steps, and are the same legs', () => {
  const N = 30000, worn = () => {
    const shape = new THREE.BufferGeometry(), bone = new Uint8Array(N * 4), much = new Uint8Array(N * 4), index = new Uint32Array(N * 3)
    for (let i = 0; i < N; i++) { bone[i * 4] = Math.floor(i / 300) % NAMES.length; much[i * 4] = 255; index.set([i, (i + 1) % N, (i + 2) % N], i * 3) }
    shape.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)).setAttribute('skinIndex', new THREE.BufferAttribute(bone, 4)).setAttribute('skinWeight', new THREE.BufferAttribute(much, 4)).setIndex(new THREE.BufferAttribute(index, 1)); return { shape, range: [0, N * 3] as const, paint: new THREE.Material() }
  }
  const once = worn(), slow = worn(); let steps = 0; for (const _ of legsAhead(slow)) steps++; expect(steps).toBeGreaterThan(5)
  slow.shape.index = null; expect([...legsOf(slow)!.index!.array]).toEqual([...legsOf(once)!.index!.array]); expect(legsOf(once)!.index!.count).toBeGreaterThan(300)
})
test('the first shots of a match are gone through before it, and nobody bears a trace of them', () => {
  const did: string[] = [], all = (of: string) => new Proxy({} as Record<string, unknown>, { get: (t, k) => k in t ? t[k as string] : () => { did.push(`${of} ${String(k)}`); return of === 'people' ? 'stone' : undefined } })
  const other = (seat: number) => { const o = { seat, shot: 9, loud: -9, at: new THREE.Vector3(seat, 0, 5), seen: { team: seat & 1, kit: 0 }, bled: 0, man: { root: new THREE.Group(), paint: { own: { uWet: { value: 0 } } }, muzzle: (v: THREE.Vector3) => v.set(seat, 1.5, 5), hit() { o.bled++ }, rise() { o.bled = 0; o.man.paint.own.uWet.value = 0 } } }; return o }, rest = [other(1), other(2)]
  const people = Object.assign(all('people'), { rest, get: (n: number) => rest.find(o => o.seat === n), cry() {}, floor: () => 'stone' }), rules = { matOf: (v: number) => (v === 3 ? 'stone' : ''), tintOf: () => 0, under: () => 'stone', arsenal: { of: () => new Float32Array(64) } }
  const g = { me: 0, team: 0, time: 5, side: (n: number) => n & 1, people, rules, fx: all('fx'), sound: all('sound'), replay: { on: false, quiet: false }, map: { solids: Array(9) }, things: { own: { has: () => false } }, smoke: [], view: { camera: new THREE.PerspectiveCamera() }, cast: () => 99 } as never as { rounds: unknown; smoke: unknown[] }
  g.rounds = new Rounds(g as never); const news = new News(g as never); news.rehearse()
  for (const what of ['shot', 'tracer', 'impact', 'blood', 'vest', 'land', 'stun', 'hiss', 'stim']) expect(did).toContain(`fx ${what}`)
  for (const o of rest) expect([o.shot, o.loud, o.bled, o.man.paint.own.uWet.value]).toEqual([9, -9, 0, 0]); expect(news.thrown).toEqual([]); expect(g.smoke).toEqual([])
  // Alone on a map there is nobody to show it with.
  rest.length = 0; did.length = 0; news.rehearse(); expect(did).toEqual([])
})
test('our hands go through everything they can do before a match, and lie still again when it begins', async () => {
  const { Eyes } = await import('../client/match/eyes.ts'), P = L.Player, u = Uint32Array.from({ length: L.PlayerWords }, (_, i) => i * 7), own = { u, f: new Float32Array(u.buffer) }, was = [...u]; let shown = 0, still = 0, stale = 0
  const half = new Set<number>(), timers = [P.ads, P.sprint, P.reload_t, P.nade_t, P.tac_t, P.melee_t, P.swap_t, P.mantle_t, P.cook, P.stun_t, P.wet, P.work], self = { taken: [] as number[], back() { this.taken = [...u] } }
  const rules = { own, rehearse(_: number, each: () => void) { const kept = u.slice(); for (let i = 0; i < 6; i++) { u[3] = i + 100; each() } u.set(kept) } }
  const eyes = Object.assign(Object.create(Eyes.prototype) as object, { g: { rules, self, me: 0 }, frame() { shown++; if ([...u].join() !== self.taken.join()) stale++; still = [...u].join() === was.join() ? still + 1 : 0; for (const k of timers) if (u[k] !== was[k] && !Number.isInteger(own.f[k])) half.add(k) } }) as unknown as InstanceType<typeof Eyes>
  eyes.rehearse(); expect([...u]).toEqual(was); expect(self.taken).toEqual(was); expect(stale).toBe(0); expect(half.size).toBe(timers.length); expect(shown).toBeGreaterThan(30); expect(still).toBeGreaterThanOrEqual(30)
})
test('some of the others do everything there is to do before a match, unheard, and stand where they stood', async () => {
  const { People } = await import('../client/match/people.ts'), { Walk } = await import('../client/match/walk.ts'), { still } = await import('../client/gfx/soldier/rig.ts')
  const seen = (seat: number, more = {}) => ({ seat, team: seat & 1, alive: true, x: seat, y: 0, z: 5, vx: 0, vy: 0, vz: 0, h: 1.8, yaw: 0, pitch: 0, ads: 0, sprint: 0, reload: -1, melee: -1, nade: -1, swap: -1, gun: 0, kit: 0, hp: 100, ground: true, climb: false, ...more }), at = (tick: number, more = {}) => ({ tick, match: new Uint32Array(64), seen: [0, 1, 2, 3].map(n => seen(n, n < 3 ? more : {})) }) as never as Snapshot
  let steps = 0, sunk = 0; const man = () => { const m = { dead: false, wounds: 0, kit: 0, gun: { id: 0, spent: () => null }, doing: still(), root: new THREE.Group(), rig: { steps: 0, reset() {} }, paint: { own: { uFlash: { value: 0 } } }, die() { m.dead = true; sunk++ }, rise() { m.dead = false; m.wounds = 0 }, hit() { m.wounds++ }, chest: (v: THREE.Vector3) => v, beam: () => false, update() { steps++ }, arm() { throw new Error('a gun nobody has') } }; return m }
  const other = (seat: number) => ({ seat, man: man(), who: null, seen: null, shot: 9, down: 99, fell: 0, steps: 0, last: new THREE.Vector3(seat, 0, 5), loud: -9, hitAt: -9, walk: new Walk(), gone: false, at: new THREE.Vector3(seat, 0, 5), yaw: 0, edge: 0, climb: false }), all = new Map([0, 1, 2, 3].map(n => [n, other(n)]))
  const g = { me: 0, team: 0, time: 5, trainer: null, view: { camera: new THREE.PerspectiveCamera() }, last: at(100), cast: () => 0.9, map: {}, fx: { slide() {}, litter() {} }, rules: { under: () => 'stone' }, sound: { slid() {}, mantle() {}, play() {} }, news: { wade() { throw new Error('a splash') } } }
  const people = Object.assign(Object.create(People.prototype) as object, { g, all, rest: [1, 2, 3].map(n => all.get(n)), hush: false, parted: new Set(), glints: { clear() {}, add() {} }, lasers: { clear() {}, of() {} } }) as unknown as InstanceType<typeof People>, did: string[] = [], eyes = new Set<number>()
  people.stirred([at(100), at(102, { vx: 5.25, sprint: 0.5 }), at(104, { slide: true, h: 1 }), at(106, { climb: true, vy: 2 }), at(108, { reload: 0.4 })], o => { eyes.add(o.seat); const d = o.man.doing; did.push(...(['slide'] as const).filter(k => d[k])); if (d.ledge >= 0) did.push('ledge'); if (d.reload > 0) did.push('reload'); if (d.sprint > 0 && d.sprint < 0.5) did.push('sprint') })
  expect([...new Set(did)].sort()).toEqual(['ledge', 'reload', 'slide', 'sprint']); expect([...eyes]).toEqual([1]); expect(steps).toBeGreaterThan(20); expect(sunk).toBe(0); expect(people.hush).toBe(false)
  for (const [n, o] of all) { expect([o.man.dead, o.man.wounds, o.shot, o.climb]).toEqual([false, 0, 9, false]); expect(o.man.root.position.toArray()).toEqual([n, 0, 5]) }
})
test('the display works out its first pictures behind the loading screen, and the real one, the voice and the calls hear nothing of it', async () => {
  const { Screen } = await import('../client/match/screen.ts'), { wholeMap } = await import('../shared/maps/index.ts'), told: string[] = [], tell = (of: string, more = {}) => new Proxy(more as Record<string, unknown>, { get: (t, k) => (k in t ? t[k as string] : (...a: unknown[]) => { told.push(`${of} ${String(k)}`); return a.length ? undefined : null }) })
  const u = new Uint32Array(L.PlayerWords), match = new Uint32Array(L.MatchWords); new Float32Array(match.buffer)[L.Match.phase_t] = 2.5
  const g = { me: 0, team: 0, mode: L.M_TEAM, time: 5, over: false, warm: false, series: null, trainer: null, map: wholeMap('lowtown'), who: [{ seat: 0, team: 0, name: 'A' }, { seat: 1, team: 1, name: 'B' }], teams: [{ name: 'X' }, { name: 'Y' }], last: { match, seen: [{ seat: 1, alive: true, hp: 100 }], nades: [] }, pings: new Map(), input: { yaw: 0, playing: true, using: 'mouse', scores: true, near: false }, side: (n: number) => n, name: () => '', table: () => [], veiled: () => false, cast: () => 99,
    self: { alive: true, f: new Float32Array(u.buffer), u, stats: new Float32Array(64), shot: 9, gun: 0, ammo: 30, at: () => 0, remains: () => 0 }, rules: { own: { f: new Float32Array(u.buffer), u }, cone: () => 0.1 }, view: { camera: new THREE.PerspectiveCamera() }, eyes: { aim: { x: 0, y: 0 }, way: new THREE.Vector3(), scoped: false, dead: null }, people: { get: () => undefined, rest: [] },
    hud: tell('hud', { hints: tell('hints') }), sound: tell('sound'), calls: tell('calls', { home: null, thrown: new Map() }) }
  const screen = new Screen(g as never), before = JSON.stringify(screen, (k, v: unknown) => (k === 'g' ? undefined : v)); expect(screen.rehearse()).not.toBe(screen)
  expect(told).toEqual([]); expect(JSON.stringify(screen, (k, v: unknown) => (k === 'g' ? undefined : v))).toBe(before)
  // Asked itself, it tells all of them: the count before the start is still to come.
  screen.frame(0.01); expect(new Set(told)).toEqual(new Set(['hints did', 'hud frame', 'calls score', 'sound play', 'sound say']))
})
test('the first picture of a match is drawn while the loading screen still covers everything', async () => {
  let emptied = 0; const { Loading } = await import('../client/ui/loading.ts'), has = new Set<string>(), raw = Object.assign(Object.create(Loading.prototype) as object, { root: { classList: { add: (c: string) => has.add(c), contains: (c: string) => has.has(c) }, replaceChildren: () => { emptied++ } }, turn: 0, since: 0, road: null }), load = raw as unknown as InstanceType<typeof Loading>
  let up: boolean | null = null; await load.hide(async () => { up = load.up; await Promise.resolve(); up &&= load.up }); expect([up, load.up]).toEqual([true, false])
  // Another match has been found while it was drawn: its loading screen stays.
  await Bun.sleep(500); expect(emptied).toBe(1); has.clear(); await load.hide(async () => { raw.turn++ }); expect(load.up).toBe(true)
  // Or in the moment in which this one faded: what the new one shows is not taken away.
  await load.hide(); expect(load.up).toBe(false); raw.turn++; await Bun.sleep(500); expect(emptied).toBe(1)
})
test('the shore is looked for while the map loads, and not in the picture in which the match begins', async () => {
  const { Places } = await import('../client/sound/places.ts'), { wholeMap } = await import('../shared/maps/index.ts'), laps: { x: number; z: number }[] = []; let looks = 0
  const map = { ...wholeMap('stormbreak'), bounds: [-20, -20, 20, 20] as [number, number, number, number] }, node = { frequency: { setTargetAtTime() {} }, Q: {}, connect() {} }
  // An island, twenty metres across.
  const cast = (o: THREE.Vector3) => { looks++; return Math.hypot(o.x, o.z) < 10 ? 2 : 5 }, bank = { keep() {}, load: async () => {}, piecewise: () => null, has: (n: string) => n === 'lap' }
  const places = new Places(bank as never, { cast, roof: 0 } as never, { play() {}, hum: name => ({ set(gain, at) { if (name === 'lap' && gain && at) laps.push(at) }, stop() {} }) })
  await places.enter(map); expect(looks).toBeGreaterThan(200); looks = 0
  places.frame({ currentTime: 1, state: 'running', createBiquadFilter: () => node } as never, node as never, { x: 0, y: 2, z: 0 })
  expect(looks).toBe(0); expect(laps.length).toBeGreaterThan(2); for (const at of laps) expect(Math.hypot(at.x, at.z)).toBeWithin(7, 10)
})
