/** The ground a team has to hold: walls of light that follow the terrain, answer to whoever comes near, and take the colours of the side inside. */
import * as THREE from 'three'
import type { Cast } from '../soldier.ts'
import { airy, energy } from './energy.ts'
import { FOUGHT, Machine, NOBODY } from './kit.ts'

const V = THREE.Vector3, TALL = 4.2, STEP = 0.45, DOWN = new V(0, -1, 0)
/** White light is brighter to the eye than any colour, so it gets less. */
const PALE = '( 1.0 - 0.7 * min( uLight.r, min( uLight.g, uLight.b ) ) )'
export class Zone {
  readonly mesh = new THREE.Group()
  private light = { value: NOBODY.clone() }; private men = { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }; private kick = { value: 0 }; private fight = { value: 0 }; private was = NOBODY; private lit = 1
  /** `at` is the middle, `half` how far it reaches. The floor is felt for along the edge. */
  constructor(at: readonly number[], half: readonly number[], cast: Cast) {
    const [x, , z] = half, c: [number, number][] = [[-x, -z], [x, -z], [x, z], [-x, z]], p = new V(), n = new V(), floor = (a: number, b: number) => { const t = cast(p.set(at[0] + a, at[1] + 1.6, at[2] + b), DOWN, 5, n); return t < 5 ? 1.6 - t : 0 }
    const wall: number[] = [], wuv: number[] = [], wi: number[] = [], foot: number[] = [], fuv: number[] = [], fi: number[] = []; let run = 0
    for (let s = 0; s < 4; s++) {
      const [a, b] = [c[s], c[(s + 1) % 4]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.ceil(l / STEP), ox = (b[1] - a[1]) / l, oz = -(b[0] - a[0]) / l
      for (let i = 0; i <= k; i++) {
        const q = i / k, u = a[0] + (b[0] - a[0]) * q, v = a[1] + (b[1] - a[1]) * q, y = floor(u, v), o = wall.length / 3, f = foot.length / 3
        wall.push(u, y - 0.12, v, u, y + TALL, v); wuv.push(run + l * q, -0.12, run + l * q, TALL)
        if (i < k) wi.push(o, o + 2, o + 3, o, o + 3, o + 1)
        // A strip of light on the ground to both sides, highest at the wall.
        for (const e of [-1, 0, 1]) { const g = 0.9 * e; foot.push(u + ox * g, floor(u + ox * g, v + oz * g) + 0.03, v + oz * g); fuv.push(run + l * q, e) }
        if (i < k) for (const j of [0, 1]) fi.push(f + j, f + j + 3, f + j + 4, f + j, f + j + 4, f + j + 1)
      }
      run += l
    }
    const make = (pos: number[], uv: number[], idx: number[]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g }
    const uniforms = { uLight: this.light, uMen: this.men, uKick: this.kick, uFight: this.fight }
    this.mesh.add(airy(make(wall, wuv, wi), energy(uniforms, 'uniform vec3 uLight; uniform vec4 uMen[ 8 ]; uniform float uKick, uFight;', /* glsl */ `
      float h = vUv.y; vec2 id; float line = smoothstep( 0.9, 0.99, hex( vec2( vUv.x, h ) * 2.6, id ) ), cell = n21( id * 3.7 );
      // The foot burns, the veil above it thins out.
      float k = exp( - max( h, 0.0 ) * 9.0 ) * 1.5 + smoothstep( 0.05, 0.0, abs( h - 0.035 ) ) * 3.2 + exp( - max( h, 0.0 ) * 1.5 ) * 0.1;
      float drift = fbm( vec2( vUv.x * 0.7 + uTime * 0.12, h * 1.6 - uTime * 0.55 ) ); k += exp( - h * 1.1 ) * smoothstep( 0.42, 0.85, drift ) * 0.3;
      // A bar of cells that climbs, and cells that light up by themselves.
      float bar = fract( h * 0.3 - uTime * 0.16 ); k += line * ( smoothstep( 0.86, 1.0, bar ) * 0.55 + smoothstep( 0.93, 1.0, fract( cell * 7.0 + uTime * 0.13 ) ) * 0.5 ) * exp( - h * 0.8 );
      k += pow( 0.5 + 0.5 * sin( ( vUv.x + h ) * 5.0 - uTime * 7.0 ), 6.0 ) * uFight * 0.3 * exp( - h * 1.6 );
      // Where somebody comes close the wall shows itself and shivers.
      for ( int i = 0; i < 8; i ++ ) { if ( uMen[ i ].w <= 0.0 ) continue; float d = distance( vP, uMen[ i ].xyz + vec3( 0.0, 0.9, 0.0 ) ); float w = exp( - d * d * 1.3 ); k += w * ( line * 0.7 + 0.1 + 0.2 * pow( 0.5 + 0.5 * sin( d * 13.0 - uTime * 11.0 ), 4.0 ) ); }
      // What it touches is drawn along with a line of light. A wall that stands right behind it must not fill up with it.
      k += exp( - gap * 24.0 ) * 0.8 * exp( - h * 0.9 );
      // The ring that climbs when it changes hands dims as it passes the height of the eyes, or it would cut across what we aim at.
      k += uKick * ( smoothstep( 0.09, 0.0, abs( h - ( 1.0 - uKick ) * 4.4 ) ) * mix( 0.15, 1.6, smoothstep( 0.1, 1.0, abs( vP.y - cameraPosition.y ) ) ) + 0.2 * exp( - h * 0.7 ) );
      // Whoever stands at the wall must see through it, and whoever is inside has seen it. Nobody hides behind it either: at the height of bodies it is never more than a veil.
      k *= smoothstep( 4.2, 2.2, h ) * smoothstep( 0.4, 6.5, near + max( 0.0, 0.4 - h ) * 3.0 ) * mix( 0.7, dot( vN, cameraPosition - vP ) > 0.0 ? 0.36 : 0.6, smoothstep( 0.04, 0.3, h ) );
      k = mix( k, min( k, 0.1 ), smoothstep( 0.2, 0.6, h ) );
      c = mix( uLight, vec3( dot( uLight, vec3( 0.4 ) ) ), 0.12 ) * ${PALE} * k * 1.7;`), 7))
    this.mesh.add(airy(make(foot, fuv, fi), energy(uniforms, 'uniform vec3 uLight; uniform float uKick, uFight;', /* glsl */ `
      if ( gap > 0.6 ) discard; float e = abs( vUv.y ), k = pow( max( 1.0 - e, 0.0 ), 2.4 ) * 0.6, dash = smoothstep( 0.3, 0.36, abs( fract( vUv.x * 0.7 - uTime * 0.25 ) - 0.5 ) );
      k += smoothstep( 0.05, 0.02, abs( vUv.y + 0.42 ) ) * dash * 0.7; c = uLight * ${PALE} * k * ( 0.7 + uKick * 2.0 + uFight * 0.4 * sin( uTime * 9.0 ) );`), 6))
    // The posts at the corners that hold it up.
    const m = new Machine()
    for (const [a, b] of c) {
      const y = floor(a, b), t = Math.atan2(a, b)
      m.tube(0.17, 0.11, 0.1, 0x24282b, { at: [a, y + 0.05, b], metal: 0.8, rough: 0.45 }, 8).tube(0.07, 0.05, 0.34, 0x3a3f43, { at: [a, y + 0.25, b], metal: 0.85, rough: 0.4 }, 8).tube(0.052, 0.052, 0.05, 0x101214, { at: [a, y + 0.3, b], glow: 7 }, 12).tube(0.062, 0.03, 0.07, 0x24282b, { at: [a, y + 0.44, b], metal: 0.8, rough: 0.4 }, 8).tube(0.02, 0.014, 0.05, 0x101214, { at: [a, y + 0.49, b], glow: 11 }, 8)
      for (let i = 0; i < 3; i++) { const q = t + i * 2.094; m.box(0.05, 0.035, 0.24, 0x2f3437, { at: [a + Math.sin(q) * 0.2, y + 0.025, b + Math.cos(q) * 0.2], turn: [0.12, q, 0], metal: 0.7, rough: 0.5 }) }
    }
    this.mesh.add(m.mesh(this.light)); this.mesh.position.set(at[0], at[1], at[2])
  }
  /** Who holds it now. The old colour goes out before the new one flares up: mixed on the way, blue and red would be pink. */
  tint(c: THREE.Color, dt: number) {
    if (c === this.was) this.lit = Math.min(1, this.lit + dt * 11); else if (!(this.lit = Math.max(0, this.lit - dt * 13))) { this.was = c; this.kick.value = 1 }
    this.kick.value *= Math.exp(-dt * 1.9); this.fight.value += ((c === FOUGHT ? 1 : 0) - this.fight.value) * (1 - Math.exp(-dt * 8)); this.light.value.copy(this.was).multiplyScalar(this.lit)
  }
  /** Tells the walls where somebody stands. Call `alone` first, every frame. */
  alone() { this.n = 0; for (const m of this.men.value) m.w = 0 }
  private n = 0
  near(p: THREE.Vector3) { if (this.n < 8) this.men.value[this.n++].set(p.x, p.y, p.z, 1) }
}
