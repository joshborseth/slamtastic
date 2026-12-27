/** The boxes a camera's rays are asked about, packed: the same answers as one box after the other. */
import { expect, test } from 'bun:test'
import * as THREE from 'three'
import { around, between, Cover, cover as whole, standing, within } from '../client/match/filled.ts'
import { wholeMap } from '../shared/maps/index.ts'

test('a way through a whole map is as open as if every box had been asked', () => {
  const map = wholeMap('medina'), all = standing(map), [x0, z0, x1, z1] = map.bounds, cover = new Cover(all), near = new Cover(); let seed = 3, shut = 0, held = 0; const dice = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const place = () => new THREE.Vector3(x0 + dice() * (x1 - x0), dice() * 5, z0 + dice() * (z1 - z0))
  for (let n = 0; n < 1500; n++) {
    // Along the axes too, where a way has no width at all.
    const p = place(), q = n % 5 ? p.clone().add(place().sub(p).setLength(0.2 + dice() * 9)) : p.clone().setComponent(n % 3, dice() * 6), r = [0, 0.02, 0.15][n % 3], inside = all.filter(b => within(b, p, 6.5)); near.take(all, p, 6.5)
    let first = 1, rest = 1; for (const b of all) { if (within(b, p, r)) continue; const u = between(b, p, q); if (u < 1) { first = Math.min(first, u); rest = Math.min(rest, rest * u) } }
    expect(cover.open(p, q, r)).toBe(first); expect(cover.open(p, q, r, true)).toBe(rest); if (first < 1) shut++
    expect(near.holds(p, 0.32)).toBe(inside.some(b => within(b, p, 0.32))); if (near.holds(p, 0.32)) held++
  }
  expect(shut).toBeGreaterThan(120); expect(held).toBeGreaterThan(40)
})
test('a film that asks only about what stands near gets the answers of the whole map', () => {
  const maps = ['medina', 'lowtown'].map(wholeMap); let seed = 5, shut = 0; const dice = () => (seed = (seed * 16807) % 2147483647) / 2147483647, to = new THREE.Vector3()
  for (let n = 0; n < 160; n++) {
    // Dozens of ways from about one place, further and further, and then somewhere else, also on another map.
    const map = maps[n % 7 ? 0 : 1], [x0, z0, x1, z1] = map.bounds, at = new THREE.Vector3(x0 + dice() * (x1 - x0), 0.2 + dice() * 3, z0 + dice() * (z1 - z0))
    for (let k = 0; k < 40; k++) {
      const far = 0.3 + dice() * (k > 30 ? 9 : 3), p = to.set(dice() - 0.5, dice() - 0.5, dice() - 0.5).multiplyScalar(k > 20 ? 5 : 0.4).add(at).clone(), q = to.set(dice() - 0.5, dice() * 0.5, dice() - 0.5).setLength(far).add(p).clone(), a = whole(map).open(p, q, 0.15)
      expect(around(map, p, far).open(p, q, 0.15)).toBe(a); if (a < 1) shut++
    }
  }
  expect(shut).toBeGreaterThan(300)
})
