/** The ring the core goes through: a hovering machine that holds a skin of light. It waits, it hums, and it goes wild when somebody scores. */
import * as THREE from 'three'
import { airy, energy } from './energy.ts'
import { Machine } from './kit.ts'

export class Ring {
  readonly group = new THREE.Group(); private kick = { value: 0 }; private light; private hum; private from = { value: new THREE.Vector2() }; private near = { value: 0 }; private flow; private to = new THREE.Vector3()
  constructor(readonly r: number, readonly color: THREE.Color) {
    this.light = { value: color.clone() }; this.hum = { value: color.clone() }
    const m = new Machine(), steel = 0x33393d, dark = 0x15181a
    m.hoop(r + 0.2, 0.085, steel, { metal: 0.9, rough: 0.34 }).hoop(r + 0.2, 0.05, dark, { at: [0, 0, 0.075], metal: 0.6, rough: 0.5 }).hoop(r + 0.2, 0.05, dark, { at: [0, 0, -0.075], metal: 0.6, rough: 0.5 }).hoop(r + 0.31, 0.03, 0x565d61, { metal: 0.95, rough: 0.28 })
    // The lamp that runs around inside.
    m.hoop(r + 0.075, 0.022, dark, { glow: 6 })
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * 6.2832 + 0.2618, big = i % 3 === 0, x = Math.cos(a), y = Math.sin(a), at = (q: number, z = 0): [number, number, number] => [x * q, y * q, z]
      m.box(big ? 0.34 : 0.2, big ? 0.34 : 0.2, big ? 0.36 : 0.27, big ? 0x2a2f33 : steel, { at: at(r + (big ? 0.27 : 0.21)), turn: [0, 0, a], metal: 0.82, rough: 0.42 })
      if (!big) { m.box(0.05, 0.12, 0.29, dark, { at: at(r + 0.3), turn: [0, 0, a], metal: 0.6, rough: 0.4 }); continue }
      // Four heavy blocks with fins, lamps and pipes.
      for (const s of [-1, 1]) { m.box(0.2, 0.2, 0.03, dark, { at: at(r + 0.27, s * 0.185), turn: [0, 0, a], metal: 0.5, rough: 0.5 }); m.box(0.16, 0.035, 0.012, dark, { at: at(r + 0.27, s * 0.204), turn: [0, 0, a], glow: 8 }) }
      for (let k = -2; k < 3; k++) m.box(0.13, 0.018, 0.3, 0x6a7175, { at: [x * (r + 0.47) - y * k * 0.052, y * (r + 0.47) + x * k * 0.052, 0], turn: [0, 0, a], metal: 0.95, rough: 0.3 })
      m.tube(0.05, 0.02, 0.16, 0x23272a, { at: at(r + 0.06), turn: [0, 0, a + 1.5708], metal: 0.9, rough: 0.3 }, 12)
    }
    for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.2832 + 0.85, p: [number, number, number][] = []; for (let k = 0; k < 6; k++) { const b = a + k * 0.14, q = r + 0.33 + Math.sin(k * 1.9) * 0.018; p.push([Math.cos(b) * q, Math.sin(b) * q, 0.075]) } m.cable(p, 0.016, 0x0c0d0e, { rough: 0.7 }) }
    this.group.add(m.mesh(this.light))
    const head = 'uniform vec3 uLight; uniform float uKick, uNear, uFlow; uniform vec2 uFrom;', u = { uLight: this.hum, uKick: this.kick, uFrom: this.from, uNear: this.near, uFlow: (this.flow = { value: 0 }) }
    this.group.add(airy(new THREE.CircleGeometry(r + 0.07, 64), energy(u, head, /* glsl */ `
      vec2 p = vUv * 2.0 - 1.0; float r = length( p ), a = atan( p.y, p.x ), d = distance( p, uFrom ); if ( r > 1.0 ) discard;
      // A skin that turns slowly, thin in the middle and bright where it is held.
      vec2 q = p * mat2( cos( uFlow * 0.5 - r * 2.2 ), sin( uFlow * 0.5 - r * 2.2 ), - sin( uFlow * 0.5 - r * 2.2 ), cos( uFlow * 0.5 - r * 2.2 ) );
      float f = fbm( q * 3.2 + uFlow * 0.18 ), g = fbm( q * 6.0 - f * 2.0 - uFlow * 0.3 ), vein = pow( 1.0 - abs( g * 2.0 - 1.0 ), 7.0 );
      float k = pow( r, 9.0 ) * 1.3 + pow( r, 3.0 ) * f * 0.4 + vein * ( 0.05 + r * r * 0.6 ) + 0.02;
      k += smoothstep( 0.05, 0.0, abs( r - fract( - uFlow * 0.16 ) ) ) * 0.28 * r;
      // Whatever comes close pushes it in.
      k += uNear * exp( - d * d * 9.0 ) * ( 0.8 + sin( d * 34.0 - uTime * 16.0 ) * 0.6 );
      // Scored: rings run out from where it went through.
      float t = 1.0 - uKick; k += uKick * ( smoothstep( 0.1, 0.0, abs( d - t * 2.6 ) ) * 5.0 + smoothstep( 0.07, 0.0, abs( d - t * 1.7 ) ) * 3.0 + ( 0.8 + sin( d * 40.0 - uTime * 30.0 ) * 0.4 ) * uKick );
      c = uLight * k * 1.5 + vec3( dot( uLight, vec3( 0.33 ) ) ) * ( vein * r * 0.5 + uKick * uKick * 1.6 );
      c *= smoothstep( 0.1, 0.9, near );`), 8))
    // Its halo, seen from far.
    const halo = airy(new THREE.RingGeometry(r + 0.02, r + 1.1, 64, 1), energy(u, head, /* glsl */ `float r = length( vUv * 2.0 - 1.0 ) , e = clamp( ( r - ${(r / (r + 1.1)).toFixed(3)} ) * ${((r + 1.1) / 1.1).toFixed(3)}, 0.0, 1.0 ); c = uLight * pow( 1.0 - e, 3.0 ) * ( 0.32 + 0.07 * sin( uTime * 5.0 ) + uKick * 2.0 );`), 7)
    this.group.add(halo); this.group.rotation.y = Math.PI / 2
  }
  /** Goes off. `at` is where the core went through. */
  scored(at?: THREE.Vector3) { this.kick.value = 1; if (at) this.point(at) }
  private point(at: THREE.Vector3) { const p = this.group.worldToLocal(this.to.copy(at)); this.from.value.set(p.x, p.y).multiplyScalar(1 / this.r); return p }
  /** `core` is where the core is, if it is in the game. */
  update(dt: number, core?: THREE.Vector3) {
    this.kick.value *= Math.exp(-dt * 1.7); const k = this.kick.value; let near = 0
    if (core && k < 0.05) { const p = this.point(core); near = Math.max(0, 1 - Math.abs(p.z) / 4) * Math.max(0, 1.4 - Math.hypot(p.x, p.y) / this.r) }
    this.near.value += (Math.min(1, near) - this.near.value) * (1 - Math.exp(-dt * 10)); this.flow.value += dt * (1 + near * 2.5 + k * 9)
    this.light.value.copy(this.color).multiplyScalar(1 + k * 3 + near * 0.5); this.hum.value.copy(this.color).multiplyScalar(1 + k * 0.8)
  }
  /** How hard it hums, for the sound and the light around it. */
  get heat() { return 0.35 + this.near.value * 0.4 + this.kick.value }
}
