/** The gates of the course: frames of light across the way. The next one burns, the one after it glows. */
import * as THREE from 'three'
import { GATES } from '../../shared/practice/yard.ts'
import { shared } from '../gfx/materials.ts'
import { V } from './util.ts'

const HIGH = 2.55
class Frame {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; readonly at: V; private heat = 0; private flash = 0
  constructor(g: (typeof GATES)[number], plane: THREE.BufferGeometry, look: THREE.ShaderMaterial) {
    const wide = g.b - g.a - 0.5, mid = (g.a + g.b) / 2, x = g.along === 'x' ? g.at : mid, z = g.along === 'x' ? mid : g.at; this.at = new V(x, g.floor + 1.5, z)
    const m = look.clone(); m.uniforms = { uTime: shared.time, uHeat: { value: 0 }, uFlash: { value: 0 }, uSize: { value: new THREE.Vector2(wide, HIGH) } }
    this.mesh = new THREE.Mesh(plane, m); this.mesh.scale.set(wide, HIGH, 1); this.mesh.position.set(x, g.floor + 0.05, z); this.mesh.rotation.y = g.along === 'x' ? (g.way > 0 ? -Math.PI / 2 : Math.PI / 2) : g.way > 0 ? Math.PI : 0; this.mesh.renderOrder = 8; this.mesh.visible = false
  }
  /** `turn` is 0 for the next one, 1 for the one after it, more for later ones, and below 0 for what is behind us. */
  show(turn: number, dt: number) {
    const want = turn === 0 ? 1 : turn === 1 ? 0.22 : 0, u = this.mesh.material.uniforms; this.heat += (want - this.heat) * (1 - Math.exp(-dt * 9)); this.flash = Math.max(0, this.flash - dt * 2.6)
    this.mesh.visible = this.heat + this.flash > 0.02; u.uHeat.value = this.heat; u.uFlash.value = this.flash
  }
  passed() { this.flash = 1 }
}
export class Gates {
  readonly group = new THREE.Group(); private frames: Frame[]; private plane = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0)
  constructor() {
    const look = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 vAt; void main() { vAt = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: /* glsl */ `varying vec2 vAt; uniform float uTime, uHeat, uFlash; uniform vec2 uSize;
        void main() {
          vec2 p = vAt * uSize, d = min( p, uSize - p ); float e = min( d.x, d.y ), rim = smoothstep( 0.05, 0.03, abs( e - 0.05 ) ) + 0.3 * exp( -e * 9.0 );
          // Two arrows at each side point through it, and a light runs up the posts.
          float run = pow( 0.5 + 0.5 * cos( ( p.y - uTime * 3.4 ) * 2.4 ), 8.0 ) * smoothstep( 0.16, 0.1, d.x );
          float foot = exp( -p.y * 5.0 ) * 0.5 * ( 0.6 + 0.4 * sin( uTime * 6.0 ) );
          float k = ( rim + run * 1.2 + foot * 0.5 ) * uHeat * 2.6 + ( rim * 5.0 + 0.5 ) * uFlash * uFlash;
          gl_FragColor = vec4( mix( vec3( 1.0, 0.66, 0.05 ), vec3( 0.5, 1.0, 0.5 ), uFlash ) * k, 1.0 );
        }`,
    })
    this.frames = GATES.map(g => new Frame(g, this.plane, look)); look.dispose(); this.group.add(...this.frames.map(f => f.mesh))
  }
  /** Which one is next, or -1 when none is asked for. */
  frame(next: number, dt: number) { this.frames.forEach((f, i) => f.show(next < 0 ? 9 : i - next, dt)) }
  passed(i: number) { this.frames[i]?.passed() }
  mark(i: number) { return this.frames[i] ? { at: this.frames[i].at, label: GATES[i].name } : null }
  dispose() { this.group.removeFromParent(); this.plane.dispose(); for (const f of this.frames) f.mesh.material.dispose() }
}
