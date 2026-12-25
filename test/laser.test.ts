/** What a laser takes for what it gives: everybody sees where it points. On every map, against the real walls. */
import { expect, test } from 'bun:test'
import * as THREE from 'three'
import type { Game } from '../client/game.ts'
import { Lasers } from '../client/match/lasers.ts'
import type { Other } from '../client/match/people.ts'
import { Rules } from '../client/match/rules.ts'
import { GRIP, LASER, withPart } from '../shared/kits.ts'
import { Core } from '../shared/core.ts'
import { wholeMap } from '../shared/maps/index.ts'
import { PLAY_MAPS } from '../shared/modes.ts'

const V = THREE.Vector3, wasm = await WebAssembly.compile(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer()), EYE = 1.66
for (const id of PLAY_MAPS) test(`the dot of a laser is on the wall it points at, on ${id}`, () => {
  const map = wholeMap(id), { cast } = new Rules(Core.now(wasm), map), all = new Map<number, Other>(), group = new THREE.Group(), camera = new THREE.PerspectiveCamera(), none = new V()
  const lasers = new Lasers({ cast, group, team: 0, people: { all }, view: { camera } } as unknown as Game), geo = (group.children[0] as THREE.Mesh).geometry as THREE.InstancedBufferGeometry, spot = geo.getAttribute('aAt') as THREE.InstancedBufferAttribute
  /** Where the dots are, how far along the way. */
  const dots = (eye: THREE.Vector3, draw: () => void) => { lasers.clear(); draw(); return Array.from({ length: geo.instanceCount }, (_, i) => new V().fromBufferAttribute(spot, i).distanceTo(eye)) }
  const man = (seat: number, at: THREE.Vector3, yaw = 0) => ({ seat, yaw, at, seen: { alive: true, team: 1, kit: withPart(0, GRIP, LASER), sprint: 0, reload: -1, melee: -1, nade: -1, swap: -1, carry: false, work: 0 }, man: { dead: false, doing: { h: 1.8, pitch: 0 }, root: { visible: false }, beam: () => false } }) as unknown as Other
  let walls = 0
  for (const s of map.spots.filter(s => s.kind === 1)) for (let yaw = 0; yaw < 6.28; yaw += 0.13) {
    const eye = new V(s.at[0], s.at[1] + EYE, s.at[2]), way = new V(-Math.sin(yaw), 0, -Math.cos(yaw)), wall = cast(eye, way, 90, none); if (wall > 60 || wall < 1) continue
    walls++; camera.position.copy(eye); camera.rotation.set(0, yaw, 0); camera.updateMatrixWorld()
    const own = () => lasers.own(0, 0), foe = man(0, eye.clone().setY(s.at[1]), yaw), on = (far: number) => eye.clone().addScaledVector(way, far).setY(s.at[1]), near = (got: number[], far: number, off = 0.1) => expect([yaw, got.length, Math.abs(got[0] - far) < off]).toEqual([yaw, 1, true])
    // Our own, and the one of an enemy who stands there.
    near(dots(eye, own), wall); near(dots(eye, () => lasers.of(foe, 7)), wall)
    // Nobody behind the wall gets it, whoever stands before it does, and it is not drawn in the eye of the one it hits.
    all.set(5, man(5, on(wall + 3))); near(dots(eye, own), wall)
    if (wall > 2) { all.set(5, man(5, on(wall * 0.6))); near(dots(eye, own), wall * 0.6, 0.4); expect(dots(eye, () => lasers.of(foe, 5))).toEqual([]) }
    all.clear()
  }
  expect(walls).toBeGreaterThan(200)
})
