/** The wall that shows the kick. The last magazine stays on it as dots, over the pattern the gun draws when nobody holds against it. The same goes to the screen, larger. */
import * as THREE from 'three'
import type { Load } from '../../shared/classes.ts'
import * as L from '../../shared/layout.ts'
import { KICK } from '../../shared/practice/aim.ts'
import type { Bench } from '../../shared/practice/bench.ts'
import { shared } from '../gfx/materials.ts'

const P = L.Player, MOST = 60, Z = KICK.wall + 0.014, QUIET = 0.45, SOME = 12
/** Places in metres from the first shot: sideways, up. */
export type Plot = { own: [number, number][]; pattern: [number, number][] }
/** Where a magazine goes that nobody holds against, seen from the mark. The rules shoot it on a bench of their own, a few steps at a time. */
function* pattern(b: Bench, load: Load): Generator<undefined, [number, number][]> {
  b.fresh(load); b.from(1000); b.clear(); b.put(0, { x: KICK.x, z: KICK.z, yaw: 0 }); const { can } = b.gun(0), many = Math.min(MOST, can[L.Gun.mag]), out: [number, number][] = [], far = KICK.z - KICK.wall; let from: [number, number] | null = null, side = 0, up = 0, calm = 1
  for (let n = 1; n < 60 * 20 && out.length < many; n++) {
    b.play({ seq: n, keys: L.ADS | (n > 60 ? L.FIRE : 0), mx: 0, my: 0, yaw: 0, pitch: 0, view: b.now }); const y = -Math.tan(b.f(0, P.kick_y)) * far, p = Math.tan(b.f(0, P.kick_p)) * far
    // A shot leaves before its own kick, and after the gun has come back a little more, as much as it did in the step before.
    if (b.events.some(e => e.kind === L.E_SHOT && e.a === 0)) { from ??= [side * calm, up * calm]; out.push([side * calm - from[0], up * calm - from[1]]) } else if (up > 0.001) calm = Math.min(1, p / up)
    side = y; up = p; if (n % SOME === 0) yield
  }
  return out
}
const dots = (color: number, hollow: boolean, order: number) => {
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTint: { value: new THREE.Color(color) }, uTime: shared.time }, vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy * 2.0; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4( position, 1.0 ); }',
    fragmentShader: hollow ? 'varying vec2 vAt; uniform vec3 uTint; void main() { float r = length( vAt ), e = fwidth( r ); float k = smoothstep( 1.0, 1.0 - e, r ) * smoothstep( 0.6 - e, 0.6, r ); gl_FragColor = vec4( uTint * 1.4, k * 0.9 ); }' : 'varying vec2 vAt; uniform vec3 uTint; void main() { float r = length( vAt ), e = fwidth( r ); gl_FragColor = vec4( mix( vec3( 0.02 ), uTint * 2.2, smoothstep( 0.8, 0.8 - e, r ) ), smoothstep( 1.0, 1.0 - e, r ) ); }' }), MOST)
  m.count = 0; m.frustumCulled = false; m.renderOrder = order; return m
}
const m4 = new THREE.Matrix4()
export class Wall {
  readonly group = new THREE.Group(); private own = dots(0xffc414, false, 4); private true_ = dots(0x39c6ff, true, 3); private n = 0; private quiet = 99; private from: [number, number] = [0, 0]; private known = new Map<string, [number, number][]>(); /** The pattern of the gun in hand, while it is being shot. */ private job: ReturnType<typeof pattern> | null = null; private jobKey = ''
  /** What the screen shows of it, for as long as it is worth looking at. */
  plot: Plot | null = null; private age = 99
  constructor(private scratch: Bench) { this.group.add(this.true_, this.own) }
  /** After each step of the rules. */
  step(b: Bench, load: Load) {
    this.quiet += L.DT; this.age += L.DT; if (this.age > 12) this.plot = null; this.know(b, load, false)
    for (const e of b.events) {
      if (e.kind !== L.E_SHOT || e.a !== 0 || Math.abs(e.z - KICK.wall) > 0.03 || Math.abs(e.x - KICK.x) > 3.7) continue
      if (this.quiet > QUIET) this.begin(b, load, e.x, e.y); this.quiet = this.age = 0; if (this.n >= MOST) continue
      this.own.setMatrixAt(this.n, m4.makeScale(0.055, 0.055, 1).setPosition(e.x, e.y, Z + 0.002)); this.own.count = ++this.n; this.own.instanceMatrix.needsUpdate = true; this.plot!.own.push([e.x - this.from[0], e.y - this.from[1]])
    }
  }
  /** The pattern of what is in hand: a piece of it each step, and all of it at once only when somebody shoots before it is done. */
  private know(b: Bench, load: Load, now: boolean) {
    const key = `${b.gun(0).id} ${b.u(0, P.kit)} ${b.u(0, P.kit_b)} ${b.u(0, P.perks)}`, p = this.known.get(key); if (p) return p
    if (key !== this.jobKey || !this.job) { this.jobKey = key; this.job = pattern(this.scratch, b.u(0, P.slot) ? { ...load, gun: L.NO_GUN } : load) }
    for (let r = this.job.next(); ; r = this.job.next()) { if (r.done) { this.known.set(key, r.value); this.job = null; return r.value } if (!now) return null }
  }
  /** A new magazine: the pattern begins where the first shot went. */
  private begin(b: Bench, load: Load, x: number, y: number) {
    this.n = 0; this.from = [x, y]; const p = this.know(b, load, true)!
    p.forEach(([dx, dy], i) => this.true_.setMatrixAt(i, m4.makeScale(0.07, 0.07, 1).setPosition(x + dx, y + dy, Z))); this.true_.count = p.length; this.true_.instanceMatrix.needsUpdate = true; this.plot = { own: [], pattern: p }
  }
  dispose() { this.group.removeFromParent(); for (const m of [this.own, this.true_]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.dispose() } }
}
