/** Light without a body: walls, films and beams of energy. Drawn with the smoke, so it knows how far behind it the world is. */
import * as THREE from 'three'
import { AIR, air, AIRY, CALM, DEEP, deep, eyes } from '../air.ts'
import { shared } from '../materials.ts'
import { fogs, VEIL } from '../fx/veil.ts'

export const NOISE = /* glsl */ `
  float n21( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
  float vn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( n21( i ), n21( i + vec2( 1.0, 0.0 ) ), f.x ), mix( n21( i + vec2( 0.0, 1.0 ) ), n21( i + 1.0 ), f.x ), f.y ); }
  float fbm( vec2 p ) { return vn( p ) * 0.55 + vn( p * 2.1 + 7.0 ) * 0.28 + vn( p * 4.3 + 3.0 ) * 0.17; }
  // How near the edge of its hexagon a place is: 0 in the middle, 1 on the line. And which hexagon.
  float hex( vec2 p, out vec2 id ) { vec2 r = vec2( 1.0, 1.732 ), h = r * 0.5, a = mod( p, r ) - h, b = mod( p - h, r ) - h, g = dot( a, a ) < dot( b, b ) ? a : b; id = p - g; g = abs( g ); return max( dot( g, normalize( r ) ), g.x ) * 2.0; }`

/** `body` sets `vec3 c`. It may use vUv, vP, `gap` (metres to the world behind this pixel) and `near` (metres to the eye). */
export function energy(uniforms: Record<string, THREE.IUniform>, head: string, body: string, layer = AIRY) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...air, ...deep, ...eyes, ...fogs, uTime: shared.time, ...uniforms },
    vertexShader: `varying vec2 vUv; varying vec3 vP, vN; varying float vCalm; ${CALM} void main() { vCalm = calm(); vUv = uv; vec4 w = modelMatrix * vec4( position, 1.0 ); vP = w.xyz; vN = normalize( mat3( modelMatrix ) * normal ); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vP, vN; varying float vCalm; uniform float uTime; ${AIR} ${layer === AIRY ? DEEP + VEIL : ''} ${NOISE} ${head}
      void main() {
        ${layer === AIRY ? 'float gap = behind() - metres( gl_FragCoord.z ); if ( gap <= 0.0 ) discard;' : 'const float gap = 9.0;'}
        float near = distance( vP, cameraPosition ); vec3 c = vec3( 0.0 );
        ${body}
        c *= vCalm;
        // It covers a little of what is behind, so its colour holds in the sun.
        float clear = ( 1.0 - hazeAt( vP, cameraPosition ) )${layer === AIRY ? ' * clearTo( cameraPosition, vP )' : ''}; gl_FragColor = vec4( c * clear, min( 0.5, dot( c, vec3( 0.16 ) ) ) * clear ); }`,
  })
}
/** Something made of light goes on the layer of the smoke. */
export function airy(g: THREE.BufferGeometry, m: THREE.Material, order = 8, layer = AIRY) { const x = new THREE.Mesh(g, m); x.layers.set(layer); x.renderOrder = order; x.frustumCulled = layer !== AIRY; return x }
