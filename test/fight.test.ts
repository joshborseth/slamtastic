/** What a hand feels: from the key to the effect, in steps, by the real rules. The tables behind it come from `bun tools/feel.ts`. */
import { beforeEach, expect, test } from 'bun:test'
import { Core } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import { Feet, handling } from '../tools/feel.ts'

const P = L.Player, G = L.Gun, { SPRINT, FIRE, ADS, RELOAD, SWAP } = L, GUNS = [0, 1, 2, 3, 4, 5, 6]
const p = new Feet(await Core.load(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer())), shot = (q: Feet) => q.heard.includes(L.E_SHOT)
beforeEach(() => { p.fresh() })

test('a shot asked for in a run comes as soon as the gun is up, however short the press', () => {
  for (const id of GUNS) {
    const h = handling(p, id), out = Math.ceil(p.gun(id).f[G.out] * 60)
    expect(h['sprint to a shot, trigger tapped']).toBe(h['sprint to a shot, trigger held'])
    expect(h['sprint to a shot, trigger tapped']).toBeWithin(1, out + 2)
  }
})
test('the rounds count once the magazine is in, and what is left of the move can be cut off', () => {
  for (const id of GUNS.filter(g => !p.gun(g).u[G.each])) {
    const g = p.gun(id), mag = g.u[G.mag], k = id === L.SIDEARM ? P.ammo_b : P.ammo_a, full = Math.round(g.f[G.reload] * 60)
    p.fresh(id).u[k] = 3
    const inside = p.until(q => q.u[k] === mag, n => (n < 3 ? RELOAD : 0))
    expect(Math.abs(inside / full - g.f[G.seat])).toBeLessThan(0.03); expect(p.f[P.reload_t]).toBeGreaterThan(0)
    // From here on a shot goes off at once, and before it none does.
    expect(p.until(shot, FIRE)).toBeLessThan(3)
    p.fresh(id).u[k] = 0
    expect(p.until(q => q.u[k] === mag, 0) / full).toBeGreaterThan(g.f[G.seat] + 0.04)
  }
  // Asked for while the bolt still works, it comes as soon as that is done.
  for (const id of [2, 5]) { p.fresh(id).step(FIRE); p.run(4); expect(p.until(q => q.f[P.reload_t] > 0, n => (n < 3 ? RELOAD : 0))).toBeWithin(1, Math.ceil(p.gun(id).f[G.gap] * 60) + 1) }
  // Changing guns keeps what is in, and loses what is not.
  p.fresh(0).u[P.ammo_a] = 3; p.run(2, RELOAD).run(85).run(2, SWAP); expect(p.u[P.ammo_a]).toBe(32)
  p.fresh(0).u[P.ammo_a] = 3; p.run(2, RELOAD).run(60).run(2, SWAP); expect(p.u[P.ammo_a]).toBe(3)
})
test('the kick of a gun is the same every time: up first, then it hangs and drifts', () => {
  for (const id of [0, 1, 6]) {
    const spray = (keys: number) => { p.fresh(id).run(40, keys); const up: number[] = [], side: number[] = []; for (let n = 0; up.length < 16 && n < 400; n++) { p.step(keys | FIRE); if (shot(p)) { up.push(p.f[P.kick_p]); side.push(p.f[P.kick_y]) } } return { up, side } }
    const a = spray(0), again = spray(0), aimed = spray(ADS), deg = 180 / Math.PI
    expect(again).toEqual(a)
    expect(a.up[4]).toBeGreaterThan(a.up[0] * 1.8); expect(Math.abs(a.side[3])).toBeLessThan(a.up[3] * 0.2)
    // Once it is up it stays about there, and wanders to a side instead.
    expect(Math.max(...a.up.slice(8)) / Math.min(...a.up.slice(8))).toBeLessThan(1.6); expect(Math.max(...a.side.map(Math.abs)) * deg).toBeGreaterThan(0.3)
    expect(aimed.up[8] / a.up[8]).toBeCloseTo(0.7, 1)
  }
})
test('letting go of the trigger is enough to run on, and taps do not bring the gun down in between', () => {
  p.fresh(0).run(30, SPRINT, 0, 1)
  let least = 1; for (let n = 0; n < 90; n++) { p.step(SPRINT | (n % 9 < 3 ? FIRE : 0), 0, 1); if (n > 20) least = Math.min(least, 1 - p.f[P.sprint]) }
  expect(least).toBe(1)
  expect(p.until(q => q.f[P.sprint] >= 1, SPRINT, 0, 1)).toBeLessThan(22)
  p.fresh(0).run(30, SPRINT | ADS, 0, 1); expect(p.until(q => q.f[P.sprint] > 0, SPRINT, 0, 1)).toBe(1)
})
