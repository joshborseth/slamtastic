/** Before every picture three.js works out where each single thing stands, also what hangs on something nobody sees: a second pair of hands with all its fingers, the guns that are put away. Here that waits until it is shown again. */
import * as THREE from 'three'

/** `late`: hidden, and what hangs on it still stands where it was before. */
type Thing = THREE.Object3D & { late?: boolean }
const { prototype: thing } = THREE.Object3D, whole = thing.updateMatrixWorld
let walking = false

/** Bones and cameras ask for it by way of their own, and come out here as well. */
thing.updateMatrixWorld = function (this: Thing, force?: boolean) {
  if (!walking) return whole.call(this, force)
  if (this.matrixAutoUpdate) this.updateMatrix()
  if (this.matrixWorldNeedsUpdate || force) {
    if (this.matrixWorldAutoUpdate) { if (this.parent) this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix); else this.matrixWorld.copy(this.matrix) }
    this.matrixWorldNeedsUpdate = false; force = true
  }
  if (!this.visible) { this.late = true; return }
  if (this.late) { this.late = false; force = true }
  const { children } = this; for (let i = 0; i < children.length; i++) children[i].updateMatrixWorld(force)
}
/** Puts everything in its place that can be seen. */
export function walk(scene: THREE.Scene) { walking = true; try { scene.updateMatrixWorld() } finally { walking = false } }
