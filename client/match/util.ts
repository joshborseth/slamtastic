/** The small sums everything in a match is made of. */
import * as THREE from 'three'
export { clamp, ease, mix } from '../sums.ts'

export const V = THREE.Vector3
export type V = THREE.Vector3
export const UP: Readonly<V> = new V(0, 1, 0), DOWN: Readonly<V> = new V(0, -1, 0)
/** How much of the way to go in this frame, whatever the frame rate. */
export const part = (dt: number, rate: number) => 1 - Math.exp(-dt * rate)
/** The short way round from one angle to another. */
export const turnBy = (a: number, b: number) => ((b - a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI
export const turnTo = (a: number, b: number, t: number) => a + turnBy(a, b) * t
const back = new THREE.Quaternion(), seen = new V()
/** Where in the picture of `cam` a look with this pitch and yaw goes, from -1 to 1 both ways. `way` is which way that is. */
export function spotOf(cam: THREE.PerspectiveCamera, pitch: number, yaw: number, way: V, out: { x: number; y: number }) {
  way.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)); seen.copy(way).applyQuaternion(back.copy(cam.quaternion).invert())
  const k = 1 / (Math.tan((cam.fov * Math.PI) / 360) * Math.max(0.1, -seen.z)); out.x = (seen.x * k) / cam.aspect; out.y = seen.y * k
}
/** The same words, read as numbers with a point. */
export const floats = (u: Uint32Array) => new Float32Array(u.buffer, u.byteOffset, u.length)
/** The gun that fires pellets. */
export const BREAKER = 5
