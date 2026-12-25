import type * as THREE from 'three'

/** Lets go of the shapes of something that is not shown again. Its materials may stay: they take no room on the card, and the next match finds their programs ready. */
export function free(...things: THREE.Object3D[]) {
  for (const t of things) t.traverse(o => { const { geometry, skeleton } = o as THREE.SkinnedMesh; geometry?.dispose(); skeleton?.dispose(); (o as THREE.InstancedMesh).isInstancedMesh && (o as THREE.InstancedMesh).dispose() })
}
