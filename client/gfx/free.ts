import type * as THREE from 'three'

const made = new Map<string, THREE.BufferGeometry>(), shared = new WeakSet<THREE.BufferGeometry>()
/** Marks a geometry owned by a shared cache so `free()` leaves it alive for other users. */
export function keep<T extends THREE.BufferGeometry>(g: T) { shared.add(g); return g }
/** A shape that is the same every time is put together once: the next match has it at once, and so has whoever takes a rope in the middle of one. */
export function kept(name: string, make: () => THREE.BufferGeometry) { let g = made.get(name); if (!g) made.set(name, (g = keep(make()))); return g }

/** Lets go of the shapes of something that is not shown again. Its materials may stay: they take no room on the card, and the next match finds their programs ready. */
export function free(...things: THREE.Object3D[]) {
  for (const t of things) t.traverse(o => { const { geometry, skeleton } = o as THREE.SkinnedMesh; if (geometry && !shared.has(geometry)) geometry.dispose(); skeleton?.dispose(); (o as THREE.InstancedMesh).isInstancedMesh && (o as THREE.InstancedMesh).dispose() })
}
/** Lets go of materials a moment later. By then what took their place has been drawn and holds the programs they share, which the card would otherwise build all over again. */
export const retire = (l: readonly THREE.Material[]) => { setTimeout(() => { for (const m of l) m.dispose() }, 2000) }
