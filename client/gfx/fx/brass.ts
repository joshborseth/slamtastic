/** Spent cartridges, and magazines let go of: they fall, ring, roll and lie there for a while. */
import * as THREE from 'three'
import type { Cast } from '../soldier.ts'
import { free } from '../free.ts'
import { lit } from '../materials.ts'

const V = THREE.Vector3, rnd = (a: number, b: number) => a + Math.random() * (b - a), any = (n: number) => (Math.random() - 0.5) * 2 * n
type V = THREE.Vector3
/** Turned from a profile, lying along y: base, rim, wall, shoulder, neck and the dark inside. */
function shell(profile: [number, number][], color: (y: number, inside: boolean) => THREE.Color) {
  const g = new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(p[0], p[1])), 10), p = g.attributes.position, c = new Float32Array(p.count * 3), rows = profile.length
  for (let i = 0; i < p.count; i++) color(p.getY(i), i % rows >= rows - 2).toArray(c, i * 3)
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g
}
const BRASS = new THREE.Color(0xe09c38), DARK = new THREE.Color(0x1a120a), RED = new THREE.Color(0xa3150d)
const KINDS = [
  { long: 0.045, geo: () => shell([[0, -0.022], [0.0058, -0.022], [0.0058, -0.0205], [0.0048, -0.02], [0.0056, -0.019], [0.0054, 0.011], [0.0036, 0.015], [0.0036, 0.0225], [0.003, 0.0225], [0.003, 0.012]], (_, i) => (i ? DARK : BRASS)) },
  { long: 0.022, geo: () => shell([[0, -0.0105], [0.0052, -0.0105], [0.0052, -0.0095], [0.0043, -0.009], [0.005, -0.008], [0.0049, 0.0105], [0.0043, 0.0105], [0.0043, 0]], (_, i) => (i ? DARK : BRASS)) },
  { long: 0.07, geo: () => shell([[0, -0.034], [0.0112, -0.034], [0.0112, -0.032], [0.0102, -0.0315], [0.0102, -0.018], [0.0098, -0.0175], [0.0099, 0.033], [0.0085, 0.036], [0.0075, 0.02]], (y, i) => (i ? DARK : y < -0.0176 ? BRASS : RED)) },
]
type Piece = { p: V; v: V; q: THREE.Quaternion; axis: V; turn: number; age: number; still: boolean; size: number; rings: number }
const MAX = 40, d = new V(), n = new V(), m = new THREE.Matrix4(), s = new V(), dq = new THREE.Quaternion(), side = new V(), UP = new V(0, 1, 0)

export class Brass {
  readonly group = new THREE.Group()
  /** Told when something lands: what, where, how hard. */
  heard: (what: 'shell' | 'hull' | 'mag', at: V, hard: number) => void = () => {}
  private meshes: THREE.InstancedMesh[]; private lists: Piece[][] = [[], [], []]; private spare: Piece[] = []; private mags: { o: THREE.Object3D; b: Piece }[] = []
  constructor(private cast: Cast, private eye: THREE.Camera) {
    const paint = lit(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.92, roughness: 0.24, envMapIntensity: 1.6 }), false, { key: 'brass', fragment: [['#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif ( vColor.r > vColor.g * 4.0 ) { metalnessFactor = 0.0; roughnessFactor = 0.45; }']] })
    this.meshes = KINDS.map(k => { const g = new THREE.InstancedMesh(k.geo(), paint, MAX); g.count = 0; g.visible = false; g.frustumCulled = false; this.group.add(g); return g })
  }
  /** `out` is the way the port throws, `go` the speed of whoever fires. */
  throw(at: V, out: V, id: number, go: V) {
    const kind = id === 5 ? 2 : id === 1 || id === 4 || id === 8 ? 1 : 0, list = this.lists[kind], b = list.length >= MAX ? list.shift()! : (this.spare.pop() ?? { p: new V(), v: new V(), q: new THREE.Quaternion(), axis: new V(), turn: 0, age: 0, still: false, size: 1, rings: 0 })
    b.p.copy(at); b.v.copy(out).multiplyScalar(rnd(2.1, 3.3)).add(d.set(any(0.35), rnd(0.5, 1.3), any(0.35))).add(go); b.q.setFromUnitVectors(UP, d.copy(out).cross(UP).normalize()); b.axis.set(any(1), any(1) + 0.4, any(1)).normalize(); b.turn = rnd(14, 34); b.age = 0; b.still = false; b.size = id === 2 ? 1.35 : 1; b.rings = 0
    list.push(b)
  }
  /** Lets go of something solid, like a magazine. It is ours from now on. */
  drop(o: THREE.Object3D, v: V, turn = 3) {
    const b: Piece = { p: o.position.clone(), v: v.clone(), q: o.quaternion.clone(), axis: new V(any(1), any(0.4), any(1)).normalize(), turn, age: 0, still: false, size: 1, rings: 0 }
    if (this.mags.length > 5) this.group.remove(this.mags.shift()!.o)
    this.mags.push({ o, b }); this.group.add(o)
  }
  private move(b: Piece, dt: number, half: number, flat: V | null) {
    b.age += dt
    if (b.still) return 0
    b.v.y -= 11.5 * dt; d.copy(b.v); const l = d.length(); d.multiplyScalar(1 / (l || 1)); const t = this.cast(b.p, d, l * dt + half, n); let hard = 0
    if (t < l * dt + half) {
      b.p.addScaledVector(d, Math.max(0, t - half)); hard = -b.v.dot(n); b.v.addScaledVector(n, hard * 1.42).multiplyScalar(0.62); b.turn *= 0.7; b.axis.set(any(1), any(1), any(1)).normalize()
      if (n.y > 0.7 && b.v.length() < 0.45) {
        // It comes to lie on its side.
        b.still = true; side.set(0, 1, 0).applyQuaternion(b.q); if (flat) side.copy(flat).applyQuaternion(b.q)
        if (flat) dq.setFromUnitVectors(side, side.dot(n) < 0 ? d.copy(n).negate() : n); else { side.addScaledVector(n, -side.dot(n)); if (side.lengthSq() < 0.01) side.set(1, 0, 0); dq.setFromUnitVectors(d.set(0, 1, 0).applyQuaternion(b.q), side.normalize()) }
        b.q.premultiply(dq)
      }
    } else b.p.addScaledVector(b.v, dt)
    if (!b.still) b.q.premultiply(dq.setFromAxisAngle(b.axis, b.turn * dt))
    return hard
  }
  update(dt: number) {
    for (let k = 0; k < 3; k++) {
      const list = this.lists[k], g = this.meshes[k]; let i = 0
      while (list.length && list[0].age > 14) this.spare.push(list.shift()!)
      for (const b of list) {
        const hard = this.move(b, dt, KINDS[k].long * 0.16, null); if (hard > 0.7 && b.rings++ < 2) this.heard(k === 2 ? 'hull' : 'shell', b.p, hard)
        // Near the eye they would fill the picture; far off they would be lost.
        const near = b.p.distanceTo(this.eye.position), size = b.size * Math.min(1.3, 0.42 + near * 0.5) * Math.min(1, (14 - b.age) * 2); g.setMatrixAt(i++, m.compose(b.p, b.q, s.setScalar(size)))
      }
      if (g.count || i) g.instanceMatrix.needsUpdate = true
      g.count = i; g.visible = i > 0
    }
    for (let i = this.mags.length - 1; i >= 0; i--) {
      const { o, b } = this.mags[i], hard = this.move(b, dt, 0.022, FLAT); if (hard > 0.5 && b.rings++ < 2) this.heard('mag', b.p, hard)
      o.position.copy(b.p); o.quaternion.copy(b.q); o.scale.setScalar(Math.min(1, (12 - b.age) * 2))
      if (b.age >= 12) { this.group.remove(o); this.mags.splice(i, 1) }
    }
  }
  clear() { for (const l of this.lists) this.spare.push(...l.splice(0)); for (const { o } of this.mags.splice(0)) this.group.remove(o) }
  dispose() { free(...this.meshes) }
}
/** Magazines come to lie on their flat side, which faces x. */
const FLAT = new V(1, 0, 0)
