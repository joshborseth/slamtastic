/** The grenade: a can with a lever, and a groove near its foot that glows once it is live. */
import * as THREE from 'three'
import { grenade3D } from '../guns.ts'
import { Machine } from './kit.ts'

/** Stands there at once and gets its body when that is loaded (`ready`). */
export function grenade(layer = 0) {
  const g = Object.assign(new THREE.Group(), { ready: Promise.resolve() })
  g.ready = grenade3D(layer).then(({ root, band }) => { root.add(new Machine().hoop(0.0186, 0.0016, 0x220500, { at: [0, band.y, 0], turn: [Math.PI / 2, 0, 0], glow: 9 }, 6.2832, 24).mesh({ value: new THREE.Color(1, 0.16, 0.03) }, layer)); g.add(root) })
  return g
}
