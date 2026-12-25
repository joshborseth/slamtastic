/** Dust in the air of the gun room. A mote only shows where the sun reaches it through the arch. */
import * as THREE from 'three'
import { AIR, air, deep, DEEP } from '../gfx/air.ts'
import { AIRY } from '../gfx/view.ts'

const MANY = 420, BOX = [5.4, 3.6, 8.4], FROM = [-2.7, 0.05, -4.2]
export class Motes {
  readonly points: THREE.Points
  private time = { value: 0 }
  private tall = { value: 1 }
  constructor(sun: readonly [number, number, number], color: THREE.Color) {
    const geo = new THREE.BufferGeometry(), seed = new Float32Array(MANY * 4).map(() => Math.random())
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MANY * 3), 3)); geo.setAttribute('seed', new THREE.BufferAttribute(seed, 4))
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
      uniforms: { ...air, ...deep, uClock: this.time, uTall: this.tall, uTo: { value: new THREE.Vector3(...sun).normalize() }, uTone: { value: color }, uBox: { value: new THREE.Vector3(...BOX) }, uFrom: { value: new THREE.Vector3(...FROM) } },
      vertexShader: /* glsl */ `attribute vec4 seed; uniform float uClock, uTall; uniform vec3 uTo, uBox, uFrom; varying float vGlow; varying vec3 vAt;
        void main() {
          // Slow drift toward the sea, with a lazy curl of its own.
          vec3 p = seed.xyz * uBox; p += vec3( sin( uClock * 0.21 + seed.w * 40.0 ) * 0.35, - uClock * 0.018 * ( 0.4 + seed.w ), uClock * 0.05 * ( 0.3 + seed.x ) );
          p = mod( p, uBox ) + uFrom; p.y += sin( uClock * 0.4 + seed.z * 30.0 ) * 0.06;
          // Back along the light to the arch: inside its outline the sun gets here.
          vec3 q = p + uTo * ( ( -4.5 - p.z ) / uTo.z ); float side = length( vec2( q.x, max( q.y - 1.95, 0.0 ) ) );
          float lit = 1.0 - smoothstep( 1.75, 2.1, side );
          vAt = p; vec4 e = viewMatrix * vec4( p, 1.0 );
          float twinkle = 0.45 + 0.55 * sin( uClock * ( 0.7 + seed.y * 1.6 ) + seed.w * 60.0 );
          vGlow = lit * twinkle * smoothstep( 0.35, 1.1, - e.z ) * ( 0.25 + seed.w * seed.w );
          gl_Position = projectionMatrix * e; gl_PointSize = uTall * ( 0.0022 + 0.0034 * seed.w * seed.w ) / max( - e.z, 0.4 );
        }`,
      fragmentShader: /* glsl */ `uniform vec3 uTone; varying float vGlow; varying vec3 vAt; ${AIR} ${DEEP}
        void main() { float d = length( gl_PointCoord - 0.5 ) * 2.0, a = ( 1.0 - smoothstep( 0.2, 1.0, d ) ) * vGlow * soft( 0.05 ); if ( a < 0.003 ) discard; gl_FragColor = vec4( uTone * a, 1.0 ); }`,
    })
    this.points = new THREE.Points(geo, mat); this.points.frustumCulled = false; this.points.layers.set(AIRY)
  }
  update(time: number, tall: number, fov: number) { this.time.value = time; this.tall.value = tall / Math.tan((fov * Math.PI) / 360) }
  dispose() { this.points.geometry.dispose(); (this.points.material as THREE.Material).dispose() }
}
