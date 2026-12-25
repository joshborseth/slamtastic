/** What the eye can see, asked once a frame for thousands of things: the sides of the view as plain numbers. */
import * as THREE from 'three'

const f = new THREE.Frustum(), m = new THREE.Matrix4(), side = new Float64Array(20)
/** Where the eye is, and how much of the view's height one metre fills at a distance of one. */
export const eye = { x: 0, y: 0, z: 0, zoom: 1 }
export function look(camera: THREE.Camera) {
  camera.updateMatrixWorld(); f.setFromProjectionMatrix(m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
  // Five sides: the last one is the far end, behind the haze.
  for (let i = 0; i < 5; i++) { const { normal: n, constant } = f.planes[i]; side[i * 4] = n.x; side[i * 4 + 1] = n.y; side[i * 4 + 2] = n.z; side[i * 4 + 3] = constant }
  const e = camera.matrixWorld.elements; eye.x = e[12]; eye.y = e[13]; eye.z = e[14]; eye.zoom = camera.projectionMatrix.elements[5] / 2
}
/** Whether any of a ball may be in view. */
export function sees(x: number, y: number, z: number, r: number) {
  for (let i = 0; i < 20; i += 4) if (side[i] * x + side[i + 1] * y + side[i + 2] * z + side[i + 3] < -r) return false
  return true
}
