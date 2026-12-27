/** What is made ready behind the loading screen stays ready until it is needed. */
import { expect, test } from 'bun:test'
import * as THREE from 'three'
import { Strap } from '../client/gfx/soldier/strap.ts'
import { Rules } from '../client/match/rules.ts'
import { Core } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import { wholeMap } from '../shared/maps/index.ts'
import { armed } from '../shared/classes.ts'
import { Sim } from '../shared/sim.ts'
import { readSnapshot, stirred, type Command, type Seen } from '../shared/net.ts'

test('the strap of whoever cheers is one the card knows already: letting go of one leaves the next its program', () => {
  const first = new Strap(), stuff = first.mesh.material as THREE.Material; let gone = 0; stuff.addEventListener('dispose', () => { gone++ }); first.dispose()
  expect(new Strap().mesh.material).toBe(stuff); expect(gone).toBe(0)
})
test('the moves gone through before a match leave us as we were, and the first real one comes out the same', async () => {
  const code = await WebAssembly.compile(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer()), map = wholeMap('lowtown'), sim = new Sim(Core.now(code), map); sim.sit(0, 0, armed(0), false); sim.sit(1, 1, armed(0), false); sim.start(L.M_ZONE, 200, 480, 7); for (let n = 0; n < 400; n++) sim.tick()
  const news = readSnapshot([...sim.news()][0][1].buffer as ArrayBuffer), page = () => { const r = new Rules(Core.now(code), map); r.own.u.set(news.own); return r }, cold = page(), warm = page(); warm.rehearse(0)
  expect([...warm.own.u]).toEqual([...news.own])
  for (let n = 1; n < 40; n++) { const c: Command = { seq: n, keys: n % 9 < 3 ? L.FIRE | L.SPRINT : L.JUMP, mx: 0.3, my: 1, yaw: n / 20, pitch: 0.1, view: 0 }; expect(warm.step(c, 0, 0)).toBe(cold.step(c, 0, 0)); expect([...warm.own.u]).toEqual([...cold.own.u]) }
})
test('the news gone through before a match has somebody in the middle of everything, and every number that can have a fraction has one', async () => {
  const code = await WebAssembly.compile(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer()), sim = new Sim(Core.now(code), wholeMap('lowtown')); for (let i = 0; i < 4; i++) sim.sit(i, i % 2, armed(0), false); sim.start(L.M_ZONE, 200, 480, 7); for (let n = 0; n < 400; n++) sim.tick()
  const raw = [...sim.news()][0][1].slice().buffer as ArrayBuffer, before = raw.slice(0), was = readSnapshot(raw), all = stirred(raw, 2).map(readSnapshot), seen = all.flatMap(s => s.seen.slice(0, 2)), whole = (k: keyof Seen) => seen.every(s => Number.isInteger(s[k]))
  expect(raw).toEqual(before); expect(all.length).toBeGreaterThan(12); expect(all.map(s => s.tick)).toEqual(all.map((_, i) => was.tick + i * 2))
  // Who it is, on which side, with what in hand and where: as it was. The others are left alone, but for who has just come back into play.
  for (const s of all) { expect(s.seen.map(x => [x.seat, x.team, x.gun, x.kit, x.x, x.y, x.z])).toEqual(was.seen.map(x => [x.seat, x.team, x.gun, x.kit, x.x, x.y, x.z])); expect(s.seen.slice(2)).toEqual(was.seen.slice(2)); expect(s.seen.every(x => x.alive)).toBe(true); expect([...s.own]).toEqual([...was.own]); expect([...s.match]).toEqual([...was.match]) }
  expect((['vx', 'vy', 'vz', 'h', 'ads', 'sprint', 'pitch', 'reload', 'melee', 'nade', 'swap'] as const).filter(whole)).toEqual([])
  expect((['slide', 'stunned', 'carry', 'work', 'flat', 'tac', 'stim', 'climb', 'cook'] as const).filter(k => !seen.some(s => s[k]) || seen.every(s => s[k]))).toEqual([]); expect(seen.some(s => !s.ground)).toBe(true)
  const { events: [e], nades } = all.at(-1)!; expect([e.x, e.y, e.z, e.nx, e.ny, e.nz].some(Number.isInteger)).toBe(false); expect(nades.map(n => n.kind)).toEqual([L.T_FRAG, L.T_CLOUD])
})
