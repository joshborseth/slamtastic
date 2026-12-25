/** The grenade: a can with a lever, and a groove near its foot that glows once it is live. */
import * as THREE from 'three'
import { free } from '../free.ts'
import { grenade3D } from '../guns.ts'
import { Machine } from './kit.ts'

export type Grenade = THREE.Group & { ready: Promise<void>; dispose(): void }
/** Stands there at once and gets its body when that is loaded (`ready`). */
export function grenade(layer = 0): Grenade {
  let gone = false, skin: THREE.Material | null = null, ringMat: THREE.Material | null = null
  const g = Object.assign(new THREE.Group(), {
    ready: Promise.resolve(),
    dispose() { gone = true; skin?.dispose(); ringMat?.dispose(); skin = ringMat = null; free(g) },
  })
  g.ready = grenade3D(layer).then(({ root, band, skin: mat }) => {
    if (gone) { mat.dispose(); return }
    skin = mat
    const ring = new Machine().hoop(0.0186, 0.0016, 0x220500, { at: [0, band.y, 0], turn: [Math.PI / 2, 0, 0], glow: 9 }, 6.2832, 24).mesh({ value: new THREE.Color(1, 0.16, 0.03) }, layer)
    ringMat = ring.material as THREE.Material
    root.add(ring); g.add(root)
  })
  return g
}
