/** Our own legs in a slide, at the lower edge of the picture. They are the soldier's, so trousers, pads and boots are the ones others see on us. */
import * as THREE from 'three'
import { NAMES, REST, type Bone } from '../soldier/bones.ts'
import { mix } from '../../sums.ts'
import { listed } from '../free.ts'

const V = THREE.Vector3, M = THREE.Matrix4, I = Object.fromEntries(NAMES.map((n, i) => [n, i])) as Record<Bone, number>, at = (b: Bone) => new V(...REST[I[b]])
type V = THREE.Vector3; type N3 = readonly [number, number, number]
/** What is drawn of a soldier: all corners, the triangles of the finest step, and the paint. */
export type Worn = { shape: THREE.BufferGeometry; range: readonly [number, number] | undefined; paint: THREE.Material }
/** A leg as the eye sees it: hip, ankle, where the knee points, and where the toes do. */
type Leg = { hip: N3; ankle: N3; knee: N3; toe: N3 }
/** The one is stretched out ahead, from the lower left up to its boot, the other one drawn up beside us. We lean back, so the hip is before the eye. */
export const LEGS: Record<'L' | 'R', Leg> = {
  L: { hip: [-0.25, -0.42, -0.3], ankle: [-0.52, -0.42, -1.05], knee: [-0.5, 1, 0], toe: [-0.1, 0.9, -0.4] },
  R: { hip: [0.12, -0.62, 0.02], ankle: [0.3, -0.6, -0.42], knee: [0.55, 1, -0.5], toe: [0.3, 0.05, -1] },
}
const t1 = new V(), t2 = new V(), t3 = new V(), a1 = new V(), a2 = new V(), k1 = new V(), b1 = new M(), b2 = new M(), m = new M()
/** A bone from `a` to `b` whose front looks along `front`, taken from where it rests. */
function lay(out: Float32Array, i: number, from: V, to: V, front: V, a: V, b: V, ahead: V) {
  const basis = (o: THREE.Matrix4, p: V, q: V, f: V) => { t1.copy(q).sub(p).normalize(); t2.crossVectors(t1, f).normalize(); t3.crossVectors(t2, t1); return o.makeBasis(t2, t1, t3) }
  basis(b1, from, to, front); basis(b2, a, b, ahead); m.multiplyMatrices(b2, b1.transpose()); m.setPosition(t1.copy(from).applyMatrix4(m).negate().add(a)); m.toArray(out, i * 16)
}
const AHEAD = new V(0, 0, -1), BONES = { L: ['legL', 'shinL', 'footL', 'toeL'], R: ['legR', 'shinR', 'footR', 'toeR'] } as const, SPOTS = { L: BONES.L.map(at), R: BONES.R.map(at) }
/** Nothing but numbers: the bones have no use for things of their own. */
class Bones extends THREE.Skeleton {
  constructor() { super([], []); this.bones = NAMES.map(() => new THREE.Bone()); this.boneMatrices = new Float32Array(NAMES.length * 16); this.computeBoneTexture() }
  override init() {}
  override update() { if (this.boneTexture) this.boneTexture.needsUpdate = true }
}
const LEG = new Uint8Array(NAMES.length); for (const b of [...BONES.L, ...BONES.R]) LEG[I[b]] = 1
/** The legs of these clothes, and only them. Worked out behind the loading screen for everybody in a match, or the first film through somebody's eyes would stumble over it. */
export const legsOf = (w: Worn) => w.range?.[1] ? listed(w.shape, 'legs', () => { const all = only(w); for (;;) { const { done, value } = all.next(); if (done) return value! } }) : null
/** The same in steps, for clothes somebody puts on in the middle of a match. */
export function* legsAhead(w: Worn): Generator<void, void> { if (w.range?.[1]) { const legs = yield* only(w); listed(w.shape, 'legs', () => legs) } }
function* only({ shape, range = [0, 0] }: Worn): Generator<void, THREE.BufferAttribute> {
  const bone = shape.attributes.skinIndex.array, much = shape.attributes.skinWeight.array, index = shape.index!.array, own = new Uint8Array(shape.attributes.position.count), list = new Uint32Array(range[1]); let n = 0
  for (let i = 0, j = 0; i < own.length; i++, j += 4) { own[i] = LEG[bone[j]] * much[j] + LEG[bone[j + 1]] * much[j + 1] + LEG[bone[j + 2]] * much[j + 2] + LEG[bone[j + 3]] * much[j + 3] > 150 ? 1 : 0; if (i % 8192 === 8191) yield }
  yield
  for (let i = range[0]; i < range[0] + range[1]; i += 3) { const a = index[i], b = index[i + 1], c = index[i + 2]; if (own[a] && own[b] && own[c]) { list[n++] = a; list[n++] = b; list[n++] = c } if (i % 24576 === 0) yield }
  return new THREE.BufferAttribute(list.slice(0, n), 1)
}
export class Shins {
  readonly mesh: THREE.SkinnedMesh; private bones = new Bones(); private from: THREE.BufferGeometry | null = null
  constructor() {
    // three.js would work out a sphere from bones that have no pose at rest, and lose the picture in which one first slides.
    const g = this.mesh = new THREE.SkinnedMesh(new THREE.BufferGeometry()); g.bindMode = THREE.DetachedBindMode; g.bind(this.bones, new M()); g.frustumCulled = false; g.visible = false; g.boundingSphere = new THREE.Sphere(); g.receiveShadow = true; g.layers.set(1)
  }
  wear(worn: Worn) {
    this.mesh.material = worn.paint; if (worn.shape === this.from) return
    const legs = legsOf(worn); if (legs) { this.from = worn.shape; this.mesh.geometry = legs }
  }
  /** `k` is how much they are there, `shiver` how hard the ground shakes them, `t` counts seconds. */
  pose(k: number, t: number, shiver: number) {
    this.mesh.visible = k > 0.02 && !!this.from; if (!this.mesh.visible) return
    const out = this.bones.boneMatrices as Float32Array
    for (const s of ['L', 'R'] as const) {
      const l = LEGS[s], [hip, knee, ankle, toe] = SPOTS[s], thigh = hip.distanceTo(knee), shin = knee.distanceTo(ankle), shake = Math.sin(t * (s === 'L' ? 83 : 67)) * 0.0035 * shiver * k
      a1.set(...l.hip); a2.set(...l.ankle); a2.y += shake - (1 - k) * 0.3; a2.z += (1 - k) * 0.24; a1.y -= (1 - k) * 0.12
      // The knee lies on the circle that both bones reach.
      const way = k1.copy(a2).sub(a1), far = Math.min(way.length(), thigh + shin - 0.004); way.normalize(); a2.copy(a1).addScaledVector(way, far)
      const along = (thigh * thigh - shin * shin + far * far) / (2 * far), off = Math.sqrt(Math.max(0, thigh * thigh - along * along)), pole = new V(...l.knee); pole.addScaledVector(way, -pole.dot(way)).normalize()
      const bend = new V().copy(a1).addScaledVector(way, along).addScaledVector(pole, off), tip = new V(...l.toe).normalize()
      lay(out, I[BONES[s][0]], hip, knee, AHEAD, a1, bend, pole); lay(out, I[BONES[s][1]], knee, ankle, AHEAD, bend, a2, pole)
      const sole = toe.distanceTo(ankle), end = a2.clone().addScaledVector(tip, sole), back = new V().copy(bend).sub(a2)
      lay(out, I[BONES[s][2]], ankle, toe, new V(0, 1, 0), a2, end, back); out.copyWithin(I[BONES[s][3]] * 16, I[BONES[s][2]] * 16, I[BONES[s][2]] * 16 + 16)
    }
    // What hangs on the hips a little goes with the nearer leg.
    for (const b of ['hips', 'waist'] as const) for (let i = 0; i < 16; i++) out[I[b] * 16 + i] = mix(out[I.legL * 16 + i], out[I.legR * 16 + i], 0.5)
    this.bones.update()
  }
  dispose() { this.bones.dispose() }
}
