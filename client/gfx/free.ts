import * as THREE from 'three'

const made = new Map<string, THREE.BufferGeometry>(), shared = new WeakSet<THREE.BufferGeometry>()
/** Marks a geometry owned by a shared cache so `free()` leaves it alive for other users. */
export function keep<T extends THREE.BufferGeometry>(g: T) { shared.add(g); return g }
/** A shape that is the same every time is put together once: the next match has it at once. */
export function kept(name: string, make: () => THREE.BufferGeometry) { let g = made.get(name); if (!g) made.set(name, (g = keep(make()))); return g }

/** Lets go of the shapes of something that is not shown again. Its materials may stay: they take no room on the card, and the next match finds their programs ready. */
export function free(...things: THREE.Object3D[]) {
  for (const t of things) t.traverse(o => { const { geometry, skeleton } = o as THREE.SkinnedMesh; if (geometry && !shared.has(geometry)) geometry.dispose(); skeleton?.dispose(); (o as THREE.InstancedMesh).isInstancedMesh && (o as THREE.InstancedMesh).dispose() })
}
const lists = new WeakMap<THREE.BufferGeometry, Map<string, THREE.BufferGeometry>>()
/** Another list of triangles over the corners of a shape, put together once and gone when the shape goes. The renderer clears away only shapes it has drawn itself: of one that was never seen but through such a list, every corner would stay on the card for good. */
export function listed(of: THREE.BufferGeometry, name: string, list: () => THREE.BufferAttribute | number[]) {
  let all = lists.get(of); if (!all) { const own = (all = new Map()); lists.set(of, own); of.addEventListener('dispose', () => { for (const g of own.values()) g.dispose() }) }
  let g = all.get(name); if (g) return g
  all.set(name, (g = keep(new THREE.BufferGeometry()))); for (const [k, a] of Object.entries(of.attributes)) g.setAttribute(k, a)
  g.setIndex(list()); g.boundingBox = of.boundingBox; g.boundingSphere = of.boundingSphere; return g
}
/** Lets go of materials a moment later. By then what took their place has been drawn and holds the programs they share, which the card would otherwise build all over again. */
export const retire = (l: readonly THREE.Material[]) => { setTimeout(() => { for (const m of l) m.dispose() }, 2000) }
