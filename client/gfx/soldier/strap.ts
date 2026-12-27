/** The strap a gun hangs on while both hands are busy cheering: a band from the stock round the neck to the front of the gun. */
import * as THREE from 'three'
import { told } from '../sun.ts'
import { I, rest, type Rig } from './rig.ts'

const V = THREE.Vector3, STEPS = 40, WIDE = 0.014
/** Where it lies on the body, as the soldier stands with arms out. */
const ROUND = [[0.075, 1.4, -0.165], [0.1, 1.505, -0.07], [0.085, 1.545, 0.035], [0, 1.55, 0.085], [-0.085, 1.545, 0.035], [-0.1, 1.505, -0.07], [-0.075, 1.4, -0.165]].map(p => new V(...p).sub(rest[I.chest]))
/** One for all, and never let go of: made anew for the first who cheers, the card would have to translate it in the middle of the winners' picture. */
const webbing = new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.9, side: THREE.DoubleSide })
export class Strap {
  readonly mesh: THREE.Mesh
  private at = new THREE.BufferAttribute(new Float32Array((STEPS + 1) * 6), 3); private curve = new THREE.CatmullRomCurve3([new V(), ...ROUND.map(p => p.clone()), new V()], false, 'centripetal')
  constructor() {
    const g = new THREE.BufferGeometry(), index: number[] = []
    for (let i = 0; i < STEPS; i++) { const a = i * 2; index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3) }
    g.setAttribute('position', this.at); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array((STEPS + 1) * 6), 3)); g.setIndex(index)
    this.mesh = new THREE.Mesh(g, webbing); this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.onBeforeShadow = told
  }
  /** `stock` and `front` are where it is tied to the gun, seen from the soldier. */
  lay(rig: Rig, stock: THREE.Vector3, front: THREE.Vector3) {
    const p = this.curve.points, q = rig.rot[I.chest], c = rig.pos[I.chest], out = new V(), t = new V(), a = new V(), heart = new V(0, 1.3, 0).sub(rest[I.chest]).applyQuaternion(q).add(c)
    p[0].copy(stock); p[p.length - 1].copy(front); ROUND.forEach((r, i) => p[i + 1].copy(r).applyQuaternion(q).add(c))
    const n = this.mesh.geometry.attributes.normal as THREE.BufferAttribute
    for (let i = 0; i <= STEPS; i++) {
      this.curve.getPoint(i / STEPS, a); this.curve.getTangent(i / STEPS, t); out.subVectors(a, heart).normalize(); t.cross(out).normalize().multiplyScalar(WIDE); out.crossVectors(t, this.curve.getTangent(i / STEPS)).normalize()
      this.at.setXYZ(i * 2, a.x - t.x, a.y - t.y, a.z - t.z); this.at.setXYZ(i * 2 + 1, a.x + t.x, a.y + t.y, a.z + t.z); n.setXYZ(i * 2, out.x, out.y, out.z); n.setXYZ(i * 2 + 1, out.x, out.y, out.z)
    }
    this.at.needsUpdate = n.needsUpdate = true
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.removeFromParent() }
}
