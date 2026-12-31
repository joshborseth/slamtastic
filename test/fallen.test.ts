/** The camera of whoever has fallen, on every map: our body and who did it in the picture, and no wall in front of it. */
import { expect, test } from 'bun:test'
import * as THREE from 'three'
import { upright } from '../client/gfx/angle.ts'
import { Down } from '../client/match/down.ts'
import { between, clutter, within } from '../client/match/filled.ts'
import { Rules } from '../client/match/rules.ts'
import { Core } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import { solidsOf } from '../shared/map.ts'
import { MAPS, wholeMap } from '../shared/maps/index.ts'
import { match } from '../tools/match.ts'
import { dice, ground, rules } from './field.ts'

const FIELDS = Object.keys(MAPS).filter(id => id !== 'range' && !wholeMap(id).of)
dice()

for (const id of FIELDS) test(`it frames body and killer without near surfaces or roof traps across ${id}`, () => {
  const map = wholeMap(id)
  const r = new Rules(Core.now(rules), map), boxes = clutter(map, false).filter(([a, b]) => Math.max(b[0] - a[0], b[1] - a[1], b[2] - a[2]) > 0.35 && b[1] - a[1] > 0.35)
  const none = new THREE.Vector3(), fwd = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), dir = new THREE.Vector3(), tmp = new THREE.Vector3()
  type Death = { at: THREE.Vector3; yaw: number; pitch: number; v: THREE.Vector3; killer: THREE.Vector3; head?: THREE.Vector3 }
  const combat: Death[] = []
  // As many at every hill of the map, and enough of them that chance does not decide.
  const hills = map.spots.filter(s => s.kind === 2).length
  for (let hill = 0; hill < hills; hill++) match(rules, ground(id), L.M_ZONE, 101 + hill, { most: 60 * 126, each: sim => {
    if (sim.get('phase') === 1 && sim.get('zone') !== hill) (sim as unknown as { m: { u: Uint32Array } }).m.u[L.Match.zone] = hill
    const v = (i: number, x: 'x' | 'vx', y: 'y' | 'vy', z: 'z' | 'vz') => new THREE.Vector3(sim.player(i, x), sim.player(i, y), sim.player(i, z))
    for (const e of sim.events) if (e.kind === L.E_KILL && e.a !== e.b && e.a < 8 && e.b < 8) combat.push({ at: v(e.b, 'x', 'y', 'z'), yaw: sim.player(e.b, 'yaw'), pitch: sim.player(e.b, 'pitch'), v: v(e.b, 'vx', 'vy', 'vz'), killer: v(e.a, 'x', 'y', 'z') })
    return combat.length >= (90 * (hill + 1)) / hills
  } })
  // Also place deaths right next to containers and walls (facing the surface, killer across cover, ragdoll pushed into cover).
  // What `snug` cut into pieces is still one thing to fall beside.
  const cover: Death[] = [], [x0, z0, x1, z1] = map.bounds, whole = [...new Set(solidsOf(map).map(s => s.of ?? s))]
  for (const s of whole) {
    if (cover.length >= 24) break
    if (s.kind !== 0 || (s.flags & (L.THIN | L.CLIP)) || s.b[1] - s.a[1] < 1.2 || s.b[1] - s.a[1] > 5 || Math.max(s.b[0] - s.a[0], s.b[2] - s.a[2]) < 1.2) continue
    if (s.a[0] <= x0 + 2 || s.b[0] >= x1 - 2 || s.a[2] <= z0 + 2 || s.b[2] >= z1 - 2) continue
    const cx = (s.a[0] + s.b[0]) / 2, cz = (s.a[2] + s.b[2]) / 2
    for (const [nx, nz, px, pz] of [[1, 0, s.b[0] + 0.5, cz], [-1, 0, s.a[0] - 0.5, cz], [0, 1, cx, s.b[2] + 0.5], [0, -1, cx, s.a[2] - 0.5]]) {
      const flD = r.cast(new THREE.Vector3(px, s.a[1] + 2, pz), new THREE.Vector3(0, -1, 0), 4, none)
      if (flD >= 4) continue
      const y = s.a[1] + 2 - flD
      if (y < (map.water ?? -99) + 0.3 || y > s.b[1] - 1) continue
      const eye = new THREE.Vector3(px, y + 1.66, pz)
      // Nobody falls inside the wall next to it.
      if (whole.some(w => w.kind === 0 && px > w.a[0] && px < w.b[0] && pz > w.a[2] && pz < w.b[2] && w.a[1] < y + 1.7 && w.b[1] > y + 0.3)) continue
      if (r.cast(new THREE.Vector3(px, y + 0.3, pz), new THREE.Vector3(0, 1, 0), 1.8, none) < 1.7 || r.cast(eye, new THREE.Vector3(nx, 0, nz), 1, none) < 0.7) continue
      const kx = px - nx * (Math.abs(nx) ? s.b[0] - s.a[0] + 5 : 0) + nz * 3, kz = pz - nz * (Math.abs(nz) ? s.b[2] - s.a[2] + 5 : 0) - nx * 3
      const kFl = r.cast(new THREE.Vector3(kx, y + 3, kz), new THREE.Vector3(0, -1, 0), 6, none)
      cover.push({ at: new THREE.Vector3(px, y, pz), yaw: Math.atan2(nx, nz), pitch: 0, v: new THREE.Vector3(-nx * 3, 0, -nz * 3), killer: new THREE.Vector3(kx, kFl < 6 ? y + 3 - kFl : y, kz), head: new THREE.Vector3(px - nx * 0.7, y + 0.3, pz - nz * 0.7) })
      break
    }
  }
  expect(combat.length).toBeGreaterThanOrEqual(90)
  expect(cover.length).toBeGreaterThanOrEqual(20)
  const check = (list: Death[], isCover: boolean) => {
    let nearCenter = 0, nearCone = 0, seesBody = 0, bodyFov = 0, seesKiller = 0, killerFov = 0, roofTrap = 0
    for (const k of list) {
      const cam = new THREE.PerspectiveCamera(upright(100), 16 / 9, 0.1, 200), eye = new THREE.Vector3(k.at.x, k.at.y + 1.66, k.at.z)
      cam.position.copy(eye); cam.rotation.set(k.pitch, k.yaw, 0, 'YXZ')
      const push = k.at.clone().sub(k.killer).setY(0).normalize().multiplyScalar(3); push.y = 1
      const head = k.head ?? new THREE.Vector3(k.at.x, k.at.y + 0.3, k.at.z)
      const us = { seat: 0, at: k.at.clone(), yaw: k.yaw, man: { dead: true, root: { position: k.at.clone(), visible: true }, doing: { h: 1.8, pitch: 0 }, headTop: (v: THREE.Vector3) => v.copy(head) } }
      const foe = { seat: 1, at: k.killer.clone(), yaw: 0, seen: { alive: true, hp: 80, team: 1, work: false, vy: 0 }, man: { dead: false, root: { position: k.killer.clone(), visible: true }, doing: { h: 1.8, pitch: 0 }, headTop: (v: THREE.Vector3) => v.set(k.killer.x, k.killer.y + 1.7, k.killer.z) } }
      const g = {
        map, me: 0, team: 0, mode: L.M_ZONE, over: false, cast: r.cast,
        view: { camera: cam, look: { gone: 0, hurt: 0, dying: 0 }, cut: false, setFov(f: number) { cam.fov = upright(f); cam.updateProjectionMatrix() } },
        input: { yaw: k.yaw, using: 'mouse', watch: () => ({ step: 0, view: false }) },
        people: { get: (s: number) => (s === 0 ? us : s === 1 ? foe : undefined), mates: () => [] },
        pov: { seat: -1, enter() {}, leave() {}, frame() {} },
        hud: { watching() {} },
        last: { match: new Uint32Array(L.MatchWords) },
      }
      const down = new Down(g as never, eye.clone(), 1, k.v, push), near = boxes.filter(b => within(b, k.at, 7) && !within(b, eye, 0.15))
      const viewDist = (o: THREE.Vector3, d: THREE.Vector3, max: number) => {
        let dist = Math.min(max, r.cast(o, d, max, none))
        const end = tmp.copy(o).addScaledVector(d, dist)
        for (const b of near) { if (within(b, o, 0.02)) continue; const u = between(b, o, end); if (u < 1) dist = Math.min(dist, dist * u) }
        return dist
      }
      let minCenter = 99, badCone = false
      // The shot throws the body away from whoever fired it, over a metre in half a second. Where somebody lies against cover it stays.
      const thrown = isCover ? 0 : Math.max(0, Math.min(1.2, r.cast(k.at.clone().setY(k.at.y + 0.4), dir.copy(push).setY(0).normalize(), 1.6, none) - 0.4)), shove = dir.clone(), root = us.man.root.position, lay = head.clone()
      for (let step = 0; step < 45; step++) {
        const gone = thrown * Math.min(1, step / 30); root.copy(k.at).addScaledVector(shove, gone); head.copy(lay).addScaledVector(shove, gone)
        down.frame(1 / 60)
        if (step >= 27) { // Settled frames (0.45..0.75 s): never fill the picture with a near surface.
          fwd.set(0, 0, -1).applyQuaternion(cam.quaternion); right.set(1, 0, 0).applyQuaternion(cam.quaternion); up.set(0, 1, 0).applyQuaternion(cam.quaternion)
          const c = viewDist(cam.position, fwd, 6)
          if (c < minCenter) minCenter = c
          let blocked = c < 1.5 ? 1 : 0
          for (const [rx, ry] of [[0.28, 0], [-0.28, 0], [0, 0.18], [0, -0.18]]) {
            dir.copy(fwd).addScaledVector(right, rx).addScaledVector(up, ry).normalize()
            if (viewDist(cam.position, dir, 6) < 1.5) blocked++
          }
          if (blocked >= 3) badCone = true
        }
      }
      if (minCenter < 1.5) nearCenter++
      if (badCone) nearCone++
      expect(Math.abs(new THREE.Euler().setFromQuaternion(cam.quaternion, 'YXZ').z)).toBeLessThan(0.05)
      cam.updateMatrixWorld()
      // As wide as ever: whoever hands the angle back to the camera the wrong way round looks through a telescope.
      expect(cam.fov).toBeGreaterThan(55)
      const bodyPt = root.clone().setY(k.at.y + 0.55), killerPt = new THREE.Vector3(k.killer.x, k.killer.y + 1.2, k.killer.z)
      const toB = bodyPt.clone().sub(cam.position), dB = toB.length(), canB = dB < 0.25 || r.cast(cam.position, toB.multiplyScalar(1 / dB), dB, none) > dB - 0.35
      const toK = killerPt.clone().sub(cam.position), dK = toK.length(), canK = dK < 0.25 || r.cast(cam.position, toK.multiplyScalar(1 / dK), dK, none) > dK - 0.5
      if (canB) seesBody++; if (canK) seesKiller++
      if (!canB && cam.position.y > k.at.y + 2.2) roofTrap++
      const pb = bodyPt.clone().project(cam), pk = killerPt.clone().project(cam)
      if (pb.z < 1 && Math.abs(pb.x) < 0.96 && Math.abs(pb.y) < 0.96) bodyFov++
      if (pk.z < 1 && Math.abs(pk.x) < 0.92 && Math.abs(pk.y) < 0.92) killerFov++
    }
    // A body that flies does not always leave the camera a good place. Of 162 deaths on the three maps 4 have a wall close by for a moment, and 2 lose sight of the body.
    const few = Math.floor(list.length * 0.08)
    expect(nearCenter).toBeLessThanOrEqual(few)
    expect(nearCone).toBeLessThanOrEqual(few)
    expect(roofTrap).toBeLessThanOrEqual(few)
    expect(seesBody).toBeGreaterThanOrEqual(list.length - few)
    expect(bodyFov).toBeGreaterThanOrEqual(list.length - few)
    expect(killerFov).toBeGreaterThanOrEqual(Math.floor(list.length * 0.8))
    expect(seesKiller).toBeGreaterThanOrEqual(Math.floor(list.length * (isCover ? 0.45 : 0.85)))
  }
  check(combat, false)
  check(cover, true)
}, 120000)
