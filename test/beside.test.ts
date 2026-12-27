/** The camera that stays beside whoever fell. */
import { expect, test } from 'bun:test'
import * as THREE from 'three'
import type { Game } from '../client/game.ts'
import { Beside } from '../client/match/shots.ts'

const V = THREE.Vector3
/** An open place where nothing is in the way but what hangs there. */
const open = (props: object[]) => ({ cast: (_from: unknown, _way: unknown, far: number) => far, map: { solids: [], props } }) as unknown as Game
/** How near the look from the camera to `at` comes to `lamp`. */
const past = (cam: THREE.Vector3, at: THREE.Vector3, lamp: THREE.Vector3) => new THREE.Line3(at, cam).closestPointToPoint(lamp, true, new V()).distanceTo(lamp)

test('a lantern never hangs between the camera of a film and whoever falls', () => {
  const at = new V(0, 1.2, 0), way = new V(0, 0, 1), lamp = new V(0, 1.6, 1.2), out = new V()
  const plain = new Beside(open([])); plain.place(at, way, 2.6, 0.6, 1 / 60, out); expect(past(out, at, lamp)).toBeLessThan(0.2)
  const b = new Beside(open([{ name: 'md_lampa', at: [0, 2.06, 1.2], yaw: 0, size: 1 }]))
  for (let i = 0; i < 90; i++) { b.place(at, way, 2.6, 0.6, 1 / 60, out); if (i > 60) { expect(past(out, at, lamp)).toBeGreaterThan(0.2); expect(out.distanceTo(at)).toBeGreaterThan(1.7) } }
})
