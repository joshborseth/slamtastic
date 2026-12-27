/** Standing smoke is the same for everybody, hides what is behind it on every map, and never comes through a wall. */
import { expect, test } from 'bun:test'
import * as THREE from 'three'
import { Clouds } from '../client/gfx/fx/clouds.ts'
import { Rules } from '../client/match/rules.ts'
import { Core } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import { PLACES } from '../shared/maps/index.ts'
import { PLAY_MAPS } from '../shared/modes.ts'

const V = THREE.Vector3, core = await Core.load(await Bun.file('public/slam.wasm').arrayBuffer())
/** A cloud that stands, two seconds old. */
function stands(cast: Rules['cast'], at: THREE.Vector3) { const c = new Clouds(cast); c.stand(1, at, L.SMOKE_TIME - 2); for (let i = 0; i < 30; i++) { c.stand(1, at, L.SMOKE_TIME - 2 - i / 60); c.update(1 / 60) } return c }

for (const map of PLAY_MAPS) test(`smoke on ${map}`, () => {
  const rules = new Rules(core, PLACES[map]), { cast } = rules, n = new V(), spots = PLACES[map].spots.filter(s => s.kind === 2 || s.kind === 3 || s.kind === 9)
  let hidden = 0, asked = 0
  for (const s of spots) {
    const at = new V(s.at[0], s.at[1] + 0.6, s.at[2]); at.y -= cast(at, new V(0, -1, 0), 4, n) - 0.07; const c = stands(cast, at), mid = at.clone().setY(at.y + 1.2)
    // From one side of it to the other, through its middle.
    for (let a = 0; a < 6.28; a += 0.196) { const way = new V(Math.cos(a), 0, Math.sin(a)); if (cast(mid, way, 9, n) > 6 && cast(mid, way.clone().negate(), 9, n) > 6) { asked++; if (c.through(mid.clone().addScaledVector(way, 5.9), mid.clone().addScaledVector(way, -5.9)) < 0.01) hidden++ } }
    c.dispose()
  }
  expect(asked).toBeGreaterThan(30); expect(hidden).toBe(asked)
})

/** A floor at 0 and a wall 20 cm thick at x = 1.1, with a door in it from z = -0.7 to 0.7 if there is one. */
const yard = (door: boolean): Rules['cast'] => (o, d, max, n) => {
  let t = d.y < 0 ? -o.y / d.y : 1e9; n.set(0, 1, 0)
  for (const x of [1.1, 1.3]) { const k = (x - o.x) / d.x, z = o.z + d.z * k, y = o.y + d.y * k; if (k >= 0 && k < t && !(door && Math.abs(z) < 0.7 && y < 2.1)) { t = k; n.set(-Math.sign(d.x), 0, 0) } }
  return t < max ? t : 1e9
}
test('smoke lies against a wall and only a door lets it out', () => {
  const at = new V(0, 0.07, 0), closed = stands(yard(false), at), open = stands(yard(true), at), up = (x: number, z: number) => [new V(x, 0.3, z), new V(x, 1.5, z)] as const
  for (const c of [closed, open]) expect(c.through(...up(1, 1.6))).toBeLessThan(0.03)
  expect(closed.through(...up(1.65, 0))).toBeGreaterThan(0.9); expect(open.through(...up(1.8, 0))).toBeLessThan(0.05)
  closed.dispose(); open.dispose()
})

test('it comes in a second, stands for seven and is gone after nine', () => {
  const c = new Clouds(yard(false)), at = new V(-1, 0.07, 0), from = new V(-6, 1, 0), to = new V(1, 1, 0), at_ = (s: number) => { c.clear(); for (let i = 0; i < 20; i++) { c.stand(1, at, L.SMOKE_TIME - s); c.update(0) } return c.through(from, to) }
  expect(at_(0.02)).toBeGreaterThan(0.3); for (const s of [1, 3, 7.5]) expect(at_(s)).toBeLessThan(0.01); expect(at_(8.95)).toBeGreaterThan(0.7)
  c.dispose()
})

test('a cloud that spreads is worked out a little ahead of its edge, never all at once, and looks as if it had been known all along', () => {
  const rules = new Rules(core, PLACES.medina), n = new V(); let asks = 0; const cast: Rules['cast'] = (o, d, max, out) => { asks++; return rules.cast(o, d, max, out) }
  const s = PLACES.medina.spots.find(s => s.kind === 2)!, at = new V(s.at[0], s.at[1] + 0.6, s.at[2]); at.y -= rules.cast(at, new V(0, -1, 0), 4, n) - 0.07
  // From 144 pictures a second to as few as anybody plays with.
  for (const [rate, most] of [[144, 330], [60, 330], [30, 600]] as const) {
    const all = stands(rules.cast, at), c = new Clouds(cast), of = (x: Clouds) => (x as unknown as { list: { age: number }[] }).list[0], left = (i: number) => L.SMOKE_TIME - i / rate; let longest = 0
    for (let i = 1; i < rate; i++) {
      asks = 0; c.stand(1, at, left(i)); c.update(i > 1 ? 1 / rate : 0); longest = Math.max(longest, asks); of(all).age = of(c).age
      // In the first thirtieth of a second there is hardly anything to see yet.
      if (i / rate > 0.034) for (let a = 0; a < 6.28; a += 0.7) for (const up of [0.4, 1.4, 2.6]) { const x = new V(Math.cos(a), 0, Math.sin(a)), eye = at.clone().addScaledVector(x, 5).setY(at.y + up), to = at.clone().addScaledVector(x, -2 - (i % 3)).setY(at.y + 3 - up); expect(c.through(eye, to)).toBeCloseTo(all.through(eye, to), 9) }
    }
    expect(longest).toBeLessThan(most); c.dispose(); all.dispose()
  }
})
