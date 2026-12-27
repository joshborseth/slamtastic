import { expect, test } from 'bun:test'
import * as THREE from 'three'
import { hole } from '../client/gfx/gunskin.ts'
import { FOE, FRIEND } from '../client/gfx/sides.ts'
import { IRONS, ironShapes } from '../client/gfx/irons.ts'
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
  const body = { h: 1.8, beat: 0, speed: 0, side: 0, up: 0, ground: true, slide: false, sprint: 0, flat: 0, stun: 0 }, cam = new THREE.PerspectiveCamera(75, 16 / 9, 0.1, 200), way = new V(), at = { x: 0, y: 0 }
  for (const ads of [0, 1]) {
    const feel = new Feel(); feel.landed(12); let most = 0
    for (let n = 0; n < 60; n++) {
      feel.step(1 / 120, { ...body, ads }, 0.9); cam.rotation.set(0.2 + feel.pitch, 1 + feel.yaw, feel.roll, 'YXZ'); spotOf(cam, 0.2, 1, way, at); cam.updateMatrixWorld()
      const real = new V().copy(cam.position).addScaledVector(way, 30).project(cam); expect(at.x).toBeCloseTo(real.x, 5); expect(at.y).toBeCloseTo(real.y, 5); most = Math.max(most, Math.hypot(at.x, at.y))
    }
    if (ads) expect(most).toBeLessThan(1e-6); else expect(most).toBeGreaterThan(0.01)
  }
})

test('with the sights up the eye stays where the bullets come from, in a landing and on the way down into a crouch', () => {
  const cam = new THREE.PerspectiveCamera(75, 16 / 9, 0.1, 200), dt = 1 / 144
  for (const lands of [true, false]) {
    const feel = new Feel(); let h = 1.8, most = 0; if (lands) feel.landed(7)
    for (let t = 0; t < 1; t += dt) {
      if (!lands && t > 0.2) h = Math.max(1.12, h - 7 * dt)
      feel.step(dt, { h, beat: 0, speed: 0, side: 0, up: 0, ground: true, slide: false, ads: 1, sprint: 0, flat: 0, stun: 0 }, 0); feel.see(cam, 0, 0, 0, 0, 0, 1, { roll: 0, pitch: 0, y: lands ? -0.045 : 0 }); most = Math.max(most, Math.abs(cam.position.y - (h - 0.14)))
    }
    expect(most).toBeLessThan(0.025)
  }
})
test('out of a run and a slide the view has closed in by the time the sights are up', () => {
  const feel = new Feel(), body = { h: 1.8, beat: 0, speed: 8, side: 0, up: 0, ground: true, stun: 0 }, went: number[] = []
  for (let t = 0; t < 100; t++) {
    if (t === 60) feel.slid(0); if (t === 72) feel.cancelled(); const ads = Math.max(0, Math.min(1, (t - 72) / 14)), runs = t < 60 ? 1 : 0
    feel.step(1 / 60, { ...body, slide: t >= 60 && t < 72, ads, sprint: runs, flat: runs }, 0); went.push(feel.fov)
  }
  expect(went[71]).toBeGreaterThan(6); expect(Math.abs(went[86] - went[99])).toBeLessThan(1)
})
test('ten slides cancelled in a row never make anybody seasick, and whoever wants none of it only goes down and up', () => {
  const cam = new THREE.PerspectiveCamera(75, 16 / 9, 0.1, 200), none = { roll: 0, pitch: 0, y: 0 }, dt = 1 / 120
  for (const much of [1, 0]) {
    settings.bob = settings.shake = much
    const feel = new Feel(); let h = 1.8, roll = 0, nod = 0, over = 0, wide = 0, flips = 0, was = 0, sign = 0
    for (let n = 0; n < 11; n++) for (let t = 0; t < 1.28; t += dt) {
      const slide = n > 0 && t < 0.16, to = slide ? 1.12 : 1.8; if (slide && t === 0) feel.slid(n % 2 ? 3 : -3); if (n > 0 && t >= 0.16 && t < 0.16 + dt) feel.cancelled()
      h += Math.max(-7 * dt, Math.min(6 * dt, to - h))
      feel.step(dt, { h, beat: t * 19, speed: 8.5, side: 0, up: 0, ground: true, slide, ads: 0, sprint: 1, flat: 1, stun: 0 }, 0); feel.climb(dt, 0, true, 0); feel.see(cam, 0, 0, 0, 0, 0, 0, none)
      if (n === 0) continue
      roll = Math.max(roll, Math.abs(cam.rotation.z)); nod = Math.max(nod, Math.abs(cam.rotation.x)); over = Math.max(over, cam.position.y); wide = Math.max(wide, feel.fov)
      const d = Math.sign(feel.fov - was); if (d && d !== sign && Math.abs(feel.fov - was) > 0.01) { flips++; sign = d } was = feel.fov
    }
    expect(roll).toBeLessThan(much ? 0.05 : 1e-6); expect(nod).toBeLessThan(much ? 0.012 : 1e-6); expect(over).toBeLessThan(much ? 1.72 : 1.661); expect(wide).toBeLessThan(much ? 15 : 1e-6)
    // The view opens once and closes once for each of them.
    expect(flips).toBeLessThanOrEqual(much ? 22 : 0)
  }
  settings.bob = settings.shake = 1
})

test('Iron sights line up: the top of the post, the middle of the ring and the top of the notch are on one line, and the ring is open', () => {
  for (const [gun, i] of Object.entries(IRONS)) {
    const { ironRear, ironFront } = ironShapes(i), at = (g: THREE.BufferGeometry) => { const p = g.attributes.position; return Array.from({ length: p.count }, (_, k) => new THREE.Vector3().fromBufferAttribute(p, k)) }
    // What stands in the middle of the front sight reaches the line and no higher; a bead sits on it with its middle.
    const middle = at(ironFront).filter(v => Math.abs(v.x) < 0.0016 && Math.abs(v.z - i.front.z) < 0.003), top = Math.max(...middle.map(v => v.y))
    expect(top - i.line, gun).toBeCloseTo(i.front.kind === 'bead' ? 0.0024 : 0, 4)
    const rear = at(ironRear).filter(v => Math.abs(v.z - i.rear.z) < 0.0035)
    if (i.rear.kind === 'ring') expect(Math.min(...rear.map(v => Math.hypot(v.x, v.y - i.line))), gun).toBeGreaterThan(0.003)
    else { expect(Math.max(...rear.map(v => v.y)), gun).toBeCloseTo(i.line, 5); expect(rear.some(v => Math.abs(v.x) < 0.0015 && v.y > i.line - 0.0025), gun).toBe(false) }
    // The rear sight is nearer to the eye than the front one.
    expect(i.rear.z, gun).toBeGreaterThan(i.front.z + 0.1)
  }
})
