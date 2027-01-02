/** What the left hand finds under the fore end of a gun: how low it is and how wide, from where the hand belongs back toward the magazine. */
import * as THREE from 'three'
import type { Gun3D } from '../guns.ts'

/** One slice each four centimetres, the first at the front: how far its underside is above the mark of the hand, and half its width. */
export type Guard = readonly { low: number; half: number }[]
const STEP = 0.04, SLICES = 5, known = new Map<string, Guard>()
const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), m = new THREE.Matrix4(), into = new THREE.Matrix4()
/** Cuts through the triangles of the gun, once for each kind of gun. */
export function guard(g: Gun3D): Guard {
  const key = String(g.id), was = known.get(key); if (was) return was
  const { x, y, z } = g.at.fore, low = Array(SLICES).fill(9), half = Array(SLICES).fill(0); g.root.updateMatrixWorld(true); into.copy(g.root.matrixWorld).invert()
  g.root.traverse(o => {
    const mesh = o as THREE.Mesh; if (!mesh.isMesh || o.name === 'mag') return
    const p = mesh.geometry.attributes.position, index = mesh.geometry.index, n = index ? index.count : p.count, at = (i: number, out: THREE.Vector3) => out.fromBufferAttribute(p, index ? index.getX(i) : i).applyMatrix4(m); m.multiplyMatrices(into, mesh.matrixWorld)
    const cut = (s: number, p: THREE.Vector3, q: THREE.Vector3) => {
      const at = z + s * STEP; if ((p.z - at) * (q.z - at) >= 0) return
      const k = (at - p.z) / (q.z - p.z), h = p.y + (q.y - p.y) * k - y, w = Math.abs(p.x + (q.x - p.x) * k - x)
      // Only what lies in the palm, not a sight above it or a bipod that hangs below.
      if (h > -0.03 && h < 0.04) { if (h < low[s]) low[s] = h; if (w > half[s]) half[s] = w }
    }
    for (let i = 0; i < n; i += 3) { at(i, a); at(i + 1, b); at(i + 2, c); for (let s = 0; s < SLICES; s++) { cut(s, a, b); cut(s, b, c); cut(s, c, a) } }
  })
  const out = low.map((l, i) => ({ low: l > 1 ? 0 : l, half: Math.min(0.036, Math.max(0.014, half[i])) })); known.set(key, out); return out
}
