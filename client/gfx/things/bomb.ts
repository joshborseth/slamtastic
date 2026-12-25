/** The bomb: a case with canisters, cables, a keypad that is lit, and a clock that runs once it is set. */
import * as THREE from 'three'
import { AIR, air } from '../air.ts'
import { shared } from '../materials.ts'
import { airy, energy } from './energy.ts'
import { machine } from './kit.ts'

const RED = new THREE.Color(1, 0.1, 0.03)
export class Bomb extends THREE.Group {
  private left = { value: -1 }; private lamp = { value: new THREE.Color() }; private beat = { value: 0 }; private beam: THREE.Object3D
  constructor() {
    super()
    this.add(machine('bomb', this.lamp, 0, m => {
      const shell = 0x3b4032, dark = 0x17191a, steel = 0x6d7376
      m.box(0.5, 0.11, 0.36, shell, { at: [0, 0.075, 0], metal: 0.25, rough: 0.6 }).box(0.46, 0.03, 0.32, dark, { at: [0, 0.135, 0], metal: 0.3, rough: 0.55 })
      for (const x of [-1, 1]) for (const z of [-1, 1]) m.box(0.075, 0.13, 0.075, 0x1f2223, { at: [x * 0.222, 0.075, z * 0.152], metal: 0.4, rough: 0.5 }, 0.22)
      for (const x of [-0.12, 0.12]) m.box(0.035, 0.125, 0.375, 0x52584a, { at: [x, 0.077, 0], metal: 0.3, rough: 0.65 })
      // Three canisters under a strap, with a band of warning paint.
      for (let i = 0; i < 3; i++) { const z = -0.1 + i * 0.1; m.add(new THREE.CapsuleGeometry(0.043, 0.2, 6, 18), 0x7d1a0e, { at: [-0.085, 0.185, z], turn: [0, 0, Math.PI / 2], metal: 0.35, rough: 0.38 }).tube(0.0445, 0.0445, 0.035, 0xd8a012, { at: [-0.13, 0.185, z], turn: [0, 0, Math.PI / 2], rough: 0.45 }).tube(0.045, 0.045, 0.012, dark, { at: [-0.03, 0.185, z], turn: [0, 0, Math.PI / 2], metal: 0.7, rough: 0.4 }).tube(0.016, 0.014, 0.03, steel, { at: [0.045, 0.185, z], turn: [0, 0, -Math.PI / 2], metal: 1, rough: 0.25 }, 10) }
      m.box(0.03, 0.014, 0.27, 0x24282a, { at: [-0.085, 0.229, 0], metal: 0.6, rough: 0.5 })
      // The box that decides, tilted toward whoever kneels in front of it.
      m.box(0.17, 0.07, 0.25, 0x202425, { at: [0.142, 0.18, 0], turn: [0, 0, -0.22], metal: 0.45, rough: 0.45 })
      m.cable([[0.06, 0.185, -0.1], [0.09, 0.25, -0.12], [0.12, 0.23, -0.1], [0.12, 0.2, -0.08]], 0.007, 0xb01d10, { rough: 0.4 }).cable([[0.06, 0.185, 0], [0.085, 0.265, 0.01], [0.11, 0.24, 0.02], [0.1, 0.2, 0.03]], 0.007, 0x1b4fae, { rough: 0.4 }).cable([[0.06, 0.185, 0.1], [0.09, 0.26, 0.13], [0.13, 0.24, 0.12], [0.13, 0.2, 0.1]], 0.007, 0xc9a015, { rough: 0.4 })
      m.tube(0.005, 0.003, 0.2, dark, { at: [0.2, 0.28, -0.13], metal: 0.8, rough: 0.4 }, 8).tube(0.012, 0.012, 0.03, dark, { at: [0.2, 0.19, -0.13], metal: 0.6, rough: 0.4 }, 10).add(new THREE.SphereGeometry(0.011, 10, 8), 0x220500, { at: [0.2, 0.385, -0.13], glow: 1 })
      for (const z of [-1, 1]) m.box(0.02, 0.02, 0.1, steel, { at: [0.0, 0.11, z * 0.19], metal: 1, rough: 0.3 }).hoop(0.045, 0.008, steel, { at: [0, 0.1, z * 0.195], metal: 1, rough: 0.3 }, Math.PI, 16)
      m.add(new THREE.TorusGeometry(0.06, 0.0045, 6, 40), 0x111111, { at: [-0.215, 0.153, 0], turn: [Math.PI / 2, 0, 0], glow: 0.35 })
    }))
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.225, 0.15), new THREE.ShaderMaterial({
      uniforms: { ...air, uTime: shared.time, uLeft: this.left, uBeat: this.beat }, vertexShader: 'varying vec2 vUv; varying vec3 vP; void main() { vUv = uv; vec4 w = modelMatrix * vec4( position, 1.0 ); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */ `varying vec2 vUv; varying vec3 vP; uniform float uTime, uLeft, uBeat; ${AIR}
        float bar( vec2 p, vec2 a, vec2 b ) { vec2 d = b - a, q = p - a; return smoothstep( 0.075, 0.045, length( q - d * clamp( dot( q, d ) / dot( d, d ), 0.0, 1.0 ) ) ); }
        // Seven bars, lit by the bits of a number.
        float digit( vec2 p, int n ) { int s = n == 0 ? 119 : n == 1 ? 36 : n == 2 ? 93 : n == 3 ? 109 : n == 4 ? 46 : n == 5 ? 107 : n == 6 ? 123 : n == 7 ? 37 : n == 8 ? 127 : n == 9 ? 111 : 8; float k = 0.0;
          k += float( s & 1 ) * bar( p, vec2( -0.3, 0.8 ), vec2( 0.3, 0.8 ) ) + float( ( s >> 1 ) & 1 ) * bar( p, vec2( -0.4, 0.12 ), vec2( -0.4, 0.7 ) ) + float( ( s >> 2 ) & 1 ) * bar( p, vec2( 0.4, 0.12 ), vec2( 0.4, 0.7 ) ) + float( ( s >> 3 ) & 1 ) * bar( p, vec2( -0.3, 0.0 ), vec2( 0.3, 0.0 ) ) + float( ( s >> 4 ) & 1 ) * bar( p, vec2( -0.4, -0.7 ), vec2( -0.4, -0.12 ) ) + float( ( s >> 5 ) & 1 ) * bar( p, vec2( 0.4, -0.7 ), vec2( 0.4, -0.12 ) ) + float( ( s >> 6 ) & 1 ) * bar( p, vec2( -0.3, -0.8 ), vec2( 0.3, -0.8 ) );
          return min( k, 1.0 ); }
        void main() {
          vec2 p = vUv * vec2( 1.5, 1.0 ); vec3 c = vec3( 0.012 ); bool on = uLeft >= 0.0;
          // The clock on the left, twelve keys on the right.
          vec2 d = ( p - vec2( 0.4, 0.68 ) ) / 0.17; float s = max( uLeft, 0.0 ), t = floor( s * 10.0 ); int n[ 3 ]; n[ 0 ] = int( mod( floor( s / 10.0 ), 10.0 ) ); n[ 1 ] = int( mod( floor( s ), 10.0 ) ); n[ 2 ] = int( mod( t, 10.0 ) );
          float glass = step( abs( p.x - 0.42 ), 0.36 ) * step( abs( p.y - 0.68 ), 0.23 ), k = 0.0, ghost = 0.0;
          for ( int i = 0; i < 3; i ++ ) { vec2 q = d - vec2( float( i ) * 1.32 - 1.25 + ( i == 2 ? 0.22 : 0.0 ), 0.0 ); q.x -= q.y * 0.08; k += digit( q, on ? n[ i ] : -1 ); ghost += digit( q, 8 ); }
          k += smoothstep( 0.13, 0.08, length( d - vec2( 0.78, -0.8 ) ) ); vec3 ink = on ? vec3( 9.0, 0.7, 0.16 ) : vec3( 0.7, 2.6, 0.5 ); c += glass * ( ink * k * ( on ? 1.0 : 0.6 + 0.4 * step( 0.5, fract( uTime * 0.7 ) ) ) + ink * ghost * 0.012 + 0.01 );
          float part = p.x < 0.78 && p.x > 0.06 && abs( p.y - 0.3 ) < 0.055 ? step( ( p.x - 0.06 ) / 0.72, on ? s / 40.0 : 1.0 ) : 0.0; c += ink * part * 0.5 * step( 0.25, fract( p.x * 22.0 ) );
          vec2 g = ( p - vec2( 0.87, 0.1 ) ) / vec2( 0.185, 0.2 ), id = floor( g ), f = fract( g ) - 0.5;
          if ( id.x >= 0.0 && id.x < 3.0 && id.y >= 0.0 && id.y < 4.0 ) { float e = max( abs( f.x ), abs( f.y ) ), key = smoothstep( 0.42, 0.36, e ), rim = smoothstep( 0.05, 0.0, abs( e - 0.37 ) ); vec3 tone = id.y == 0.0 && id.x == 0.0 ? vec3( 3.0, 0.2, 0.05 ) : id.y == 0.0 && id.x == 2.0 ? vec3( 0.2, 2.4, 0.4 ) : vec3( 1.5, 1.7, 1.8 ); c += key * 0.05 + tone * ( rim * 0.35 + key * 0.22 ); }
          c += vec3( 3.0, 0.15, 0.03 ) * uBeat * 0.25;
          gl_FragColor = vec4( hazed( c, vP, cameraPosition ), 1.0 ); }`,
    }))
    face.rotation.set(-Math.PI / 2, 0, 0); const tilt = new THREE.Group(); face.rotation.z = Math.PI / 2; tilt.add(face); tilt.position.set(0.149, 0.2165, 0); tilt.rotation.z = -0.22; this.add(tilt)
    // The beam that shows everyone where it stands. Not to whoever is beside it: so near it only hides who comes.
    const u = { uBeat: this.beat, uRed: { value: RED } }, head = 'uniform vec3 uRed; uniform float uBeat;'
    const column = airy(new THREE.CylinderGeometry(0.26, 0.09, 30, 24, 1, true).translate(0, 15.2, 0), energy(u, head, /* glsl */ `
      float h = vUv.y, f = abs( dot( normalize( vN ), normalize( vec3( cameraPosition.x - vP.x, 0.0, cameraPosition.z - vP.z ) ) ) ), run = fract( h * 5.0 - uTime * 0.9 ); if ( ! gl_FrontFacing ) discard;
      float k = pow( f, 3.0 ) * ( 0.22 + 0.4 * uBeat ) + pow( f, 22.0 ) * ( 1.1 + uBeat * 2.0 ) + pow( f, 4.0 ) * smoothstep( 0.8, 1.0, run ) * 0.35; c = ( uRed * 2.6 + vec3( 0.5 ) * pow( f, 18.0 ) * uBeat ) * k * pow( max( 1.0 - h, 0.0 ), 1.8 ) * smoothstep( 0.0, 0.4, gap ) * smoothstep( 1.0, 8.0, near );`), 8)
    this.beam = column; this.beam.visible = false; this.add(column)
  }
  /** `left` is how many seconds it still has, or below 0 when it is not set. `beat` flashes from 1 to 0 with every beep. */
  show(left: number, beat: number) { this.left.value = left; this.beat.value = beat; this.beam.visible = left >= 0; this.lamp.value.copy(RED).multiplyScalar(left >= 0 ? 1.2 + beat * 14 : 1.1) }
}
