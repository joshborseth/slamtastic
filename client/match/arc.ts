/** Where a throw would go: a line of dots from the hand to where it stops, and a ring as wide as it reaches. The rules throw it, so it goes there. What was thrown last stays to be seen for a while. */
import * as THREE from 'three'
import * as L from '../../shared/layout.ts'
import type { GameMap } from '../../shared/map.ts'
import { Thrower } from '../../shared/practice/lineups.ts'
import { shared } from '../gfx/materials.ts'
import type { Rules } from './rules.ts'

const P = L.Player, DOTS = 72
/** Metres from one dot to the next, and how far each kind reaches. */
const APART = 0.42, REACH: Record<number, number> = { [L.T_FRAG]: 6.2, [L.T_SEMTEX]: 5.6, [L.T_STUN]: 7.5, [L.T_SMOKE]: L.SMOKE_WIDE }
export type Hand = 'lethal' | 'tac'

class Line {
  readonly group = new THREE.Group(); private pos = new Float32Array(DOTS * 3); private dots: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>; private ring: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; readonly end = new THREE.Vector3(); private heat = { value: 0 }
  constructor(color: number, ring: THREE.BufferGeometry) {
    const uniforms = { uTint: { value: new THREE.Color(color) }, uHeat: this.heat, uTime: shared.time, uTall: { value: 1080 } }, g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('nth', new THREE.BufferAttribute(Float32Array.from({ length: DOTS }, (_, i) => i), 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6)
    const look = { uniforms, transparent: true, depthWrite: false }
    this.dots = new THREE.Points(g, new THREE.ShaderMaterial({ ...look, vertexShader: 'attribute float nth; uniform float uTime, uTall; varying float vLit; void main() { vec4 p = modelViewMatrix * vec4( position, 1.0 ); gl_Position = projectionMatrix * p; gl_PointSize = clamp( uTall * 0.1 / -p.z, 7.0, 30.0 ) * uTall / 1080.0; vLit = ( 0.7 + 0.5 * smoothstep( 0.72, 1.0, fract( nth * 0.11 - uTime * 1.3 ) ) ) * smoothstep( 0.4, 1.6, -p.z ); }', fragmentShader: 'uniform vec3 uTint; uniform float uHeat; varying float vLit; void main() { float r = length( gl_PointCoord - 0.5 ); gl_FragColor = vec4( mix( uTint * vLit, vec3( 0.01 ), smoothstep( 0.26, 0.36, r ) ), smoothstep( 0.5, 0.4, r ) * mix( 1.0, 0.55, smoothstep( 0.26, 0.36, r ) ) * min( 1.0, vLit ) * uHeat ); }' }))
    this.ring = new THREE.Mesh(ring, new THREE.ShaderMaterial({ ...look, side: THREE.DoubleSide, /* Seen through walls and grass: one has to know where it ends. */ depthTest: false, vertexShader: 'varying vec2 vAt; void main() { vAt = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }', fragmentShader: 'uniform vec3 uTint; uniform float uHeat, uTime; varying vec2 vAt; void main() { float r = length( vAt ), a = atan( vAt.y, vAt.x ), e = fwidth( r ); float k = smoothstep( e * 2.0 + 0.012, 0.0, abs( r - 0.985 ) ) * step( 0.35, fract( a * 3.8197 + uTime * 0.3 ) ) + smoothstep( e * 1.5 + 0.004, 0.0, abs( r - 0.05 ) ) * 1.6; gl_FragColor = vec4( uTint * 1.2, min( 1.0, k + 0.1 * step( r, 0.985 ) ) * uHeat ); }' }))
    this.dots.frustumCulled = this.ring.frustumCulled = false; this.dots.renderOrder = this.ring.renderOrder = 9; this.group.add(this.dots, this.ring); this.group.visible = false
  }
  /** Lays the dots along a way of places, three numbers each. */
  lay(way: Float32Array, n: number, reach: number) {
    let k = 0, left = APART * 1.5
    for (let i = 1; i < n && k < DOTS; i++) {
      const a = (i - 1) * 3, b = i * 3, dx = way[b] - way[a], dy = way[b + 1] - way[a + 1], dz = way[b + 2] - way[a + 2], l = Math.hypot(dx, dy, dz)
      while (left <= l && k < DOTS) { const q = left / l; this.pos[k * 3] = way[a] + dx * q; this.pos[k * 3 + 1] = way[a + 1] + dy * q; this.pos[k * 3 + 2] = way[a + 2] + dz * q; k++; left += APART }
      left -= l
    }
    this.dots.geometry.setDrawRange(0, k); this.dots.geometry.attributes.position.needsUpdate = true; const e = (n - 1) * 3; this.end.set(way[e], way[e + 1], way[e + 2]); this.ring.position.copy(this.end).y += 0.02; this.ring.scale.setScalar(reach)
  }
  show(k: number, tall: number) { this.heat.value = k; this.group.visible = k > 0.01; this.dots.material.uniforms.uTall.value = tall }
  dispose() { this.dots.geometry.dispose(); this.dots.material.dispose(); this.ring.material.dispose() }
}
export class Arcs {
  readonly group = new THREE.Group(); private disc = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2); private lines: Record<Hand | 'last', Line>
  private hand: Thrower; private turn = 0; private age = 99; private a = { lethal: 0, tac: 0 }
  constructor(private rules: Rules, map: GameMap) {
    this.hand = new Thrower(rules.core, map)
    this.lines = { lethal: new Line(0xff7a1e, this.disc), tac: new Line(0x35c8ff, this.disc), last: new Line(0xb8c4cc, this.disc) }; for (const l of Object.values(this.lines)) this.group.add(l.group)
  }
  /** Lays a line along the way of a throw from here. False when there is nothing to throw. */
  private draw(l: Line, did: number, burns: number) { const { hand } = this; hand.fly(this.rules.own, did, burns); if (hand.steps) l.lay(hand.way, hand.steps, REACH[hand.kind] ?? 3); return hand.steps > 0 }
  /** Something has left the hand: 3 the lethal, 6 the tactical. */
  threw(did: number, cook: number) { if (this.draw(this.lines.last, did, cook)) this.age = 0 }
  /** Where the last throw went. */
  get last() { return this.age < 20 ? this.lines.last.end : null }
  /** `on` is whether the ways are shown before anything is thrown. */
  frame(on: boolean, dt: number, tall: number) {
    const { f, u } = this.rules.own, has = { lethal: on && u[P.nades_of] > 0, tac: on && u[P.tacs_of] > 0 && u[P.tac] !== L.STIM }; this.age += dt
    // One of the two in each picture: nobody sees the difference, and it costs half.
    const hand: Hand = (this.turn ^= 1) ? 'lethal' : 'tac'
    if (has[hand]) this.draw(this.lines[hand], hand === 'lethal' ? 3 : 6, f[P.cook] > 0 ? f[P.cook] : L.FUSE)
    for (const h of ['lethal', 'tac'] as const) { this.a[h] += ((has[h] ? (h === 'lethal' && f[P.cook] > 0 ? 1 : 0.55) : 0) - this.a[h]) * (1 - Math.exp(-dt * 10)); this.lines[h].show(this.a[h], tall) }
    this.lines.last.show(Math.max(0, 0.6 - Math.max(0, this.age - 5) * 0.3) * (this.age < 0.05 ? 0 : 1), tall)
  }
  dispose() { this.group.removeFromParent(); for (const l of Object.values(this.lines)) l.dispose(); this.disc.dispose(); this.hand.free() }
}
