import { expect, test } from 'bun:test'
import * as THREE from 'three'
import { hole } from '../client/gfx/gunskin.ts'
import { FOE, FRIEND } from '../client/gfx/sides.ts'
import { SIGHTS, widened } from '../client/gfx/widen.ts'
import { ENEMIES, FRIENDS, save, settings } from '../client/settings.ts'

test('Sights open up, their housing gets thinner, and what holds them stays', () => {
  for (const [gun, s] of Object.entries(SIGHTS)) {
    const z = Math.min(s.z[1], s.fold ?? 9) - 0.007, at = (x: number, y: number) => widened(s, new THREE.Vector3(s.mid[0] + x, s.mid[1] + y, z)), w = s.half[0], grow = s.grow * (1 + (s.flare ?? 0) * (s.z[1] - z) / (s.z[1] - s.z[0]))
    expect(at(w * 0.999, 0).x / w, gun).toBeCloseTo(grow, 1)
    // A wall 3 mm thick is thinner after, and never turns inside out.
    const wall = at(w + 0.003, 0).x - at(w, 0).x; expect(wall, gun).toBeGreaterThan(0); expect(wall, gun).toBeLessThan(0.0025)
    expect(at(0, s.foot - s.mid[1] - 0.001).y, gun).toBeCloseTo(s.foot - 0.001, 6)
    let was = -1; for (let d = 0; d < s.mid[1] - s.foot; d += 0.0005) { const now = s.mid[1] - at(0, -d).y; expect(now, gun).toBeGreaterThan(was); was = now }
  }
})

test('Whatever colours a player picks, friends and enemies are lit equally strongly and in other hues', () => {
  const bright = (c: THREE.Color) => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722
  for (let i = 0; i < FRIENDS.length; i++) for (let k = 0; k < ENEMIES.length; k++) {
    settings.friend = i; settings.enemy = k; save()
    expect(bright(FRIEND)).toBeCloseTo(bright(FOE), 3)
    expect(Math.hypot(FRIEND.r - FOE.r, FRIEND.g - FOE.g, FRIEND.b - FOE.b)).toBeGreaterThan(0.8)
  }
  settings.friend = settings.enemy = 0; save()
})

test('Nothing is cut out of a gun before somebody looks through a scope', () => { expect(hole.value.w).toBe(0) })
