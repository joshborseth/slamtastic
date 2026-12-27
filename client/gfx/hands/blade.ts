/** The knife in the left hand and the light it leaves in the air. The moves were made for a right hand; here they are seen in a mirror. */
import * as THREE from 'three'
import type { Look } from '../../../shared/look.ts'
import { free, retire } from '../free.ts'
import { knife3D } from '../guns.ts'
import { shared } from '../materials.ts'
import { AT, row, type MoveSet } from './moves.ts'
import { hump } from './springs.ts'
import { clamp, ramp } from '../../sums.ts'

const V = THREE.Vector3, Q = THREE.Quaternion
type V = THREE.Vector3; type Q = THREE.Quaternion
const N = 44, BACK = 7, WAY = BACK + 3, base = new V(0, 0, -0.05), a = new V(), b = new V(), q = new Q()
const X = new V(1, 0, 0), UP = new V(0, 1, 0), SPINS = 3
/** For the spin: where the knife's grip is, the point it turns about, and how the blade stands when it lies still. */
const FIST = new V(-0.075, -0.1, -0.5), GUARD = new V(0, 0, -0.045), UPRIGHT = stands(new V(0.22, 0.96, -0.14), new V(-0.68, 0.05, -0.72))
/** The shoulder these moves hang from, for a right hand. */
const SHOULDER = new V(0.17, -0.165, 0.09)

const LIGHTS = [[[0.03, 0.62, 1.5], [1.5, 4.2, 5.6]], [[1.7, 0.32, 0.03], [6, 2.6, 0.9]]] as const
/** A band between two lines of points, brightest at its new end and its outer edge. */
export class Trail {
  readonly mesh: THREE.Mesh; private at = new Float32Array(N * 6)
  readonly paint = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uInner: { value: new THREE.Color() }, uEdge: { value: new THREE.Color() }, uK: { value: 1 }, uTime: shared.time },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    // It covers a little of what is behind it, so it keeps its colour before a bright sky.
    fragmentShader: /* glsl */ `varying vec2 vUv; uniform vec3 uInner, uEdge; uniform float uK, uTime;
      float h( float n ) { return fract( sin( n * 91.7 ) * 4375.5 ); }
      void main() { float old = clamp( vUv.x, 0.0, 1.0 ), far = vUv.y, lane = floor( far * 17.0 ), reach = 0.3 + 0.7 * h( lane ), fade = pow( 1.0 - old, 1.3 ) * uK;
        float edge = smoothstep( 0.86, 0.965, far ) * ( 1.0 - smoothstep( 0.985, 1.0, far ) ), glow = smoothstep( 0.45, 1.0, far ), body = smoothstep( 0.0, 0.5, far ) * ( 0.35 + 0.65 * h( lane + 3.0 ) ) * ( 1.0 - smoothstep( reach * 0.6, reach, old ) );
        vec2 g = vec2( old * 70.0 - uTime * 9.0, far * 24.0 ), cell = floor( g ), o = fract( g ) - 0.5; float spark = step( 0.965, h( cell.x * 1.7 + cell.y * 31.0 ) ) * smoothstep( 0.5, 0.1, length( o ) ) * smoothstep( 0.3, 0.8, far );
        vec3 c = uInner * ( body * 0.75 + glow * glow * 0.8 ) + uEdge * ( edge + spark );
        gl_FragColor = vec4( c * fade, clamp( body * 0.38 + glow * 0.3 + edge * 0.5, 0.0, 0.85 ) * fade ); }`,
  })
  /** Drawn in the colour of a side: 0 blue, 1 red. */
  dye(side: number) { const [inner, edge] = LIGHTS[side]; this.paint.uniforms.uInner.value.setRGB(...inner); this.paint.uniforms.uEdge.value.setRGB(...edge) }
  constructor() {
    this.dye(0)
    const g = new THREE.BufferGeometry(), uv: number[] = [], ix: number[] = []
    for (let i = 0; i < N; i++) { uv.push(i / (N - 1), 0, i / (N - 1), 1); if (i) ix.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2) }
    g.setAttribute('position', new THREE.BufferAttribute(this.at, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix)
    this.mesh = new THREE.Mesh(g, this.paint); this.mesh.frustumCulled = false; this.mesh.layers.set(1); this.mesh.renderOrder = 8; this.mesh.visible = false
  }
  /** `where(i, from, to)` tells the band's two edges, `i` running from now (0) back to its end (1). */
  draw(k: number, where: (i: number, from: V, to: V) => void) {
    this.mesh.visible = k > 0.01; if (!this.mesh.visible) return
    for (let i = 0; i < N; i++) { where(i / (N - 1), a, b); a.toArray(this.at, i * 6); b.toArray(this.at, i * 6 + 3) }
    this.paint.uniforms.uK.value = k; this.mesh.geometry.attributes.position.needsUpdate = true
  }
}

export class Blade {
  readonly root = new THREE.Group(); readonly trail = new Trail(); readonly wrist = new V(); readonly turn = new Q(); readonly bend = new Q(); readonly fingers = new Float32Array(64)
  private point = new V(); private middle = new V(); private blade = new Q(); private inner = Array.from({ length: WAY }, () => new V()); private outer = Array.from({ length: WAY }, () => new V())
  private r = row(); private r2 = row(); private from = new V(); private tip = new V(0, 0, -0.22); private key = ''; private skin: THREE.Material | null = null
  constructor(private set: MoveSet) {
    set.moves.idle.read(0, this.r); this.from.copy(set.shoulders.R).applyQuaternion(q.fromArray(this.r, AT.gun + 3)).add(a.fromArray(this.r, AT.gun)).negate().add(SHOULDER); this.root.visible = false
  }
  async wear(look: Look) {
    const key = `${look.gun}:${look.gunCamo}`; if (key === this.key) return
    this.key = key; const k = await knife3D(look, 1); if (key !== this.key) { k.skin.dispose(); return }
    this.skin?.dispose(); this.skin = k.skin; this.root.clear(); this.root.add(k.root); this.tip.copy(k.tip)
  }
  dispose() { this.key = ''; this.skin?.dispose(); free(this.trail.mesh); retire([this.trail.paint]) }
  /** Takes the hand and the knife in it from the moment in `r`, seen in the mirror. */
  private grasp() {
    const r = this.r; this.blade.fromArray(r, AT.gun + 3); this.point.fromArray(r, AT.gun).add(this.from); flip(this.point, this.blade)
    q.fromArray(r, AT.gun + 3); this.wrist.fromArray(r, AT.right).applyQuaternion(q).add(a.fromArray(r, AT.gun)).add(this.from); this.turn.fromArray(r, AT.right + 3).premultiply(q); flip(this.wrist, this.turn)
    this.bend.fromArray(r, AT.right + 7); flip(a, this.bend)
    for (let i = 0; i < 64; i++) this.fingers[i] = r[AT.digits + i] * (i % 4 === 1 || i % 4 === 2 ? -1 : 1)
    // The knife as the hand has it.
    q.copy(this.turn).invert(); this.point.sub(this.wrist).applyQuaternion(q); this.blade.premultiply(q)
  }
  /** Works out the hand for part `t` of a cut, and draws what the blade leaves behind. */
  cut(move: 'slash' | 'stab' | 'back' | 'low', t: number, bright: number) {
    const m = this.set.moves[move], f = t * (m.n - 1); m.read(f, this.r); this.grasp()
    if (bright > 0.01) {
      // The blade's way through the last frames, rounded between them.
      for (let i = 0; i < WAY; i++) { m.read(first(f) + i, this.r2); const p = this.r2; q.fromArray(p, AT.gun + 3); for (const [v, l] of [[base, this.inner[i]], [this.tip, this.outer[i]]] as const) { l.copy(v).applyQuaternion(q).add(a.fromArray(p, AT.gun)).add(this.from); l.x *= -1 } }
    }
    this.trail.draw(bright, (i, from, to) => { const x = f - first(f) - i * (BACK - 1); curve(this.inner, x, from); curve(this.outer, x, to) })
  }
  /** Spins the knife about its guard over the open hand, thrown up a little for the last turn and caught. Says how open the hand is. */
  spin(t: number) {
    this.set.moves.idle.read(0, this.r); this.grasp()
    const round = ramp(t, 0.12, 0.7) * SPINS * Math.PI * 2, up = Math.sin(clamp((t - 0.45) / 0.25) * Math.PI), caught = Math.sin(clamp((t - 0.7) / 0.14) * Math.PI)
    // The blade stands up in the fist with its flat side toward the eye, and the hand is wherever that takes it.
    q.copy(this.blade).invert(); this.turn.copy(UPRIGHT).multiply(q); this.wrist.copy(FIST).addScaledVector(UP, up * 0.03 - caught * 0.02 + Math.sin(t * 9) * 0.004).sub(a.copy(this.point).applyQuaternion(this.turn))
    const mid = b.copy(GUARD).applyQuaternion(this.blade).add(this.point), lift = a.copy(UP).multiplyScalar(up * 0.11).applyQuaternion(q.copy(this.turn).invert())
    this.middle.copy(mid).add(lift).applyQuaternion(this.turn).add(this.wrist)
    this.blade.multiply(q.setFromAxisAngle(X, -round)); this.point.copy(mid).add(lift).sub(a.copy(GUARD).applyQuaternion(this.blade))
    const long = this.tip.length() + GUARD.z, span = Math.min(round, 5.4)
    this.trail.draw(hump(t, 0.14, 0.28, 0.58, 0.74), (i, from, to) => { from.set(0, 0, -1).applyAxisAngle(X, 0.07 + i * span - round).applyQuaternion(UPRIGHT); to.copy(from).multiplyScalar(long).add(this.middle); from.multiplyScalar(0.045).add(this.middle) })
    return hump(t, 0.1, 0.17, 0.67, 0.71)
  }
  /** Lays the knife into the hand, wherever that has gone. */
  held(wrist: V, turn: Q) { this.root.position.copy(this.point).applyQuaternion(turn).add(wrist); this.root.quaternion.copy(turn).multiply(this.blade) }
}
/** A knife whose blade points along `along`, with its left side toward `to`. */
function stands(along: V, to: V) { const z = along.normalize().clone().negate(), x = to.addScaledVector(z, -to.dot(z)).normalize(); return new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new V().crossVectors(z, x), z)) }
const first = (f: number) => Math.floor(f) - BACK
/** A smooth line through points, at `x` counted in points. */
function curve(l: V[], x: number, out: V) {
  x = Math.min(l.length - 1.001, Math.max(0, x)); const i = Math.floor(x), t = x - i, p0 = l[Math.max(0, i - 1)], p1 = l[i], p2 = l[i + 1], p3 = l[Math.min(l.length - 1, i + 2)], t2 = t * t, t3 = t2 * t, w0 = (-t + 2 * t2 - t3) / 2, w1 = (2 - 5 * t2 + 3 * t3) / 2, w2 = (t + 4 * t2 - 3 * t3) / 2, w3 = (t3 - t2) / 2
  out.set(p0.x * w0 + p1.x * w1 + p2.x * w2 + p3.x * w3, p0.y * w0 + p1.y * w1 + p2.y * w2 + p3.y * w3, p0.z * w0 + p1.z * w1 + p2.z * w2 + p3.z * w3)
}
function flip(p: V, r: Q) { p.x *= -1; r.set(r.x, -r.y, -r.z, r.w) }
