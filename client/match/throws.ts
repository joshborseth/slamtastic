/** Throws worth knowing, shown where they are made: a ring on the floor to stand in, and from there a mark in the air to aim at. */
import * as THREE from 'three'
import * as L from '../../shared/layout.ts'
import type { GameMap } from '../../shared/map.ts'
import type { Place } from '../../shared/practice/bench.ts'
import { lineupsOf, type Lineup } from '../../shared/practice/lineups.ts'
import { shared } from '../gfx/materials.ts'
import type { Rules } from './rules.ts'

const P = L.Player, HOT = new THREE.Color(0xff7a1e), COOL = new THREE.Color(0x35c8ff), m4 = new THREE.Matrix4(), flat = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), size = new THREE.Vector3(), at = new THREE.Vector3()
/** From how far off a ring can be seen, how close one has to stand to be in it, and how far away the mark hangs. */
const SEEN = 42, IN = 0.5, NEAR = 5, AWAY = 9
const WHAT = { 3: 'Lethal', 6: 'Tactical' } as const
export class Throws {
  readonly group = new THREE.Group(); readonly list: Lineup[]; private rings: THREE.InstancedMesh; private aim: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private lit = 0
  /** The one we stand at. */
  here: Lineup | null = null
  constructor(rules: Rules, private map: GameMap) {
    this.list = lineupsOf(rules.core, map)
    // A ring with an arrow that says which way one looks.
    const ring = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: { uTime: shared.time, uHeat: { value: 0 } }, vertexShader: `varying vec2 vAt; varying vec3 vTint; varying float vFar; void main() { vAt = position.xz; vTint = instanceColor; vec4 p = modelViewMatrix * instanceMatrix * vec4( position, 1.0 ); vFar = -p.z; gl_Position = projectionMatrix * p; }`,
      fragmentShader: `varying vec2 vAt; varying vec3 vTint; varying float vFar; uniform float uTime, uHeat; void main() { float r = length( vAt ), e = fwidth( r ) + 0.004, beat = 0.75 + 0.25 * sin( uTime * 3.0 ); float k = smoothstep( 0.045 + e, 0.045, abs( r - 0.72 ) ) + 0.16 * step( r, 0.72 ); float y = -vAt.y - 0.8, w = 0.17 - y; k += smoothstep( e, -e, abs( vAt.x ) - w ) * step( 0.0, y ) * step( y, 0.17 ) * 1.2; gl_FragColor = vec4( vTint * k * beat * 1.8 * uHeat * smoothstep( ${SEEN.toFixed(1)}, ${(SEEN - 14).toFixed(1)}, vFar ), 1.0 ); }` })
    this.rings = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), ring, Math.max(1, this.list.length)); this.rings.count = this.list.length; this.rings.frustumCulled = false; this.rings.renderOrder = 7
    this.list.forEach((l, i) => { this.rings.setMatrixAt(i, m4.compose(at.set(l.at[0], l.at[1] + 0.03, l.at[2]), flat.setFromAxisAngle(UP, l.yaw), size.setScalar(0.62))); this.rings.setColorAt(i, l.did === 3 ? HOT : COOL) })
    this.aim = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: { uTint: { value: new THREE.Color() }, uHeat: { value: 0 }, uTime: shared.time }, vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy * 2.0; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: 'varying vec2 vAt; uniform vec3 uTint; uniform float uHeat; void main() { float r = length( vAt ), e = fwidth( r ); float k = smoothstep( e, 0.0, abs( r - 0.86 ) - 0.05 ) + smoothstep( e, 0.0, r - 0.1 ), dark = smoothstep( e * 2.0, 0.0, abs( r - 0.86 ) - 0.11 ) + smoothstep( e * 2.0, 0.0, r - 0.16 ); gl_FragColor = vec4( uTint * 1.6 * min( 1.0, k ), min( 1.0, max( k, dark * 0.55 ) ) * uHeat ); }' })); this.aim.renderOrder = 12; this.aim.visible = false
    // A map without throws has no ring to draw, and three cannot make their shader without a colour for one.
    if (this.list.length) this.group.add(this.rings, this.aim)
  }
  /** What a throw is called, and where one stands for it. */
  say(l: Lineup) { const s = this.map.spots[l.spot], same = this.map.spots.filter(o => o.kind === s.kind), i = same.indexOf(s); return `${WHAT[l.did]} onto ${s.kind === 3 ? `Site ${'AB'[i]}: ${this.map.sites[i]}` : this.map.zones[i]}` }
  /** Everywhere one can throw from, by where it goes. */
  get ways(): [name: string, at: Place, did: 3 | 6][] { return this.list.map(l => [this.say(l), { x: l.at[0], y: l.at[1], z: l.at[2], yaw: l.yaw }, l.did]) }
  frame(on: boolean, f: Float32Array, eye: THREE.Camera, dt: number) {
    this.lit += ((on ? 1 : 0) - this.lit) * (1 - Math.exp(-dt * 8)); (this.rings.material as THREE.ShaderMaterial).uniforms.uHeat.value = this.lit; this.rings.visible = this.lit > 0.02 && this.list.length > 0
    let near: Lineup | null = null, least = NEAR; if (on) for (const l of this.list) { const d = Math.hypot(l.at[0] - f[P.x], l.at[2] - f[P.z]); if (d < least && Math.abs(l.at[1] - f[P.y]) < 1.2) { least = d; near = l } }
    this.here = near && least < IN ? near : null; this.aim.visible = !!near; if (!near) return
    const c = Math.cos(near.pitch); this.aim.position.set(near.at[0] - Math.sin(near.yaw) * c * AWAY, near.at[1] + 1.66 + Math.sin(near.pitch) * AWAY, near.at[2] - Math.cos(near.yaw) * c * AWAY); this.aim.quaternion.copy(eye.quaternion); this.aim.scale.setScalar(0.42)
    const u = this.aim.material.uniforms; u.uTint.value.copy(near.did === 3 ? HOT : COOL); u.uHeat.value = this.lit * (this.here ? 1 : 0.35 * (1 - least / NEAR))
  }
  dispose() { this.group.removeFromParent(); for (const m of [this.rings, this.aim]) { m.geometry.dispose(); (m.material as THREE.Material).dispose() } this.rings.dispose() }
}
