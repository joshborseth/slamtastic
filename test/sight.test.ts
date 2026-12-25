import { expect, test } from 'bun:test'
import * as THREE from 'three'
import { hole } from '../client/gfx/gunskin.ts'
import { FOE, FRIEND } from '../client/gfx/sides.ts'
import { SIGHTS, widened } from '../client/gfx/widen.ts'
import { Feel } from '../client/match/feel.ts'
import { spotOf, V } from '../client/match/util.ts'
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

test('the crosshair stands where the shots go while the head nods, and the sights stay in the middle', () => {
  const body = { beat: 0, speed: 0, side: 0, up: 0, ground: true, wall: 0, slide: false, jet: false, zip: false, sprint: 0 }, cam = new THREE.PerspectiveCamera(75, 16 / 9, 0.1, 200), way = new V(), at = { x: 0, y: 0 }
  for (const ads of [0, 1]) {
    const feel = new Feel(); feel.landed(12); let most = 0
    for (let n = 0; n < 60; n++) {
      feel.step(1 / 120, { ...body, ads }, 0.9); cam.rotation.set(0.2 + feel.pitch, 1 + feel.yaw, feel.roll, 'YXZ'); spotOf(cam, 0.2, 1, way, at); cam.updateMatrixWorld()
      const real = new V().copy(cam.position).addScaledVector(way, 30).project(cam); expect(at.x).toBeCloseTo(real.x, 5); expect(at.y).toBeCloseTo(real.y, 5); most = Math.max(most, Math.hypot(at.x, at.y))
    }
    if (ads) expect(most).toBeLessThan(1e-6); else expect(most).toBeGreaterThan(0.01)
  }
})
