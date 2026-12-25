/** The glow around lamps, as air and a lens show it. How much of a lamp the eye sees is asked of the depth of the picture, so a glow fades as its lamp goes behind something, and is never cut. */
import * as THREE from 'three'
import type { GameMap } from '../../shared/map.ts'
import { AIR, air, AIRY, deep, METRES } from './air.ts'

export class Halos {
  readonly mesh: THREE.Mesh
  private size = { value: new THREE.Vector2(1, 1) }

  constructor(map: GameMap) {
    const list = map.lights.filter(l => l.halo ?? (l.lamp ? 1 : 0)), at = new Float32Array(list.length * 4), tint = new Float32Array(list.length * 3), k = map.air?.lamps ?? 1
    list.forEach((l, i) => { at.set([l.at[0], l.at[1], l.at[2], (l.halo || 1) * 1.7], i * 4); const top = Math.max(...l.color); tint.set(l.color.map(c => (c / top) * Math.min(1.6, 0.5 + top * 0.06) * k), i * 3) })
    const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); geo.setIndex([0, 1, 2, 2, 1, 3]); geo.instanceCount = list.length
    geo.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 4)); geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 3))
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { ...air, ...deep, uSize: this.size },
      vertexShader: /* glsl */ `attribute vec4 aAt; attribute vec3 aTint; varying vec2 vQ; varying vec3 vC; uniform vec2 uSize; ${METRES} ${AIR}
        void main() {
          vQ = position.xy; vec4 at = viewMatrix * vec4( aAt.xyz, 1.0 ), mid = projectionMatrix * at; float seen = 0.0, near = - at.z;
          if ( near > 0.2 ) {
            vec2 p = ( mid.xy / mid.w * 0.5 + 0.5 ) * uSize, r = vec2( projectionMatrix[ 0 ][ 0 ], projectionMatrix[ 1 ][ 1 ] ) * 0.14 / near * 0.5 * uSize;
            for ( int i = 0; i < 9; i ++ ) { float a = float( i ) * 2.4, l = sqrt( float( i ) / 8.0 ); vec2 q = p + vec2( cos( a ), sin( a ) ) * l * r; if ( q.x >= 0.0 && q.y >= 0.0 && q.x < uSize.x && q.y < uSize.y ) seen += step( near - 0.35, metres( texelFetch( uDeep, ivec2( q ), 0 ).r ) ) / 9.0; }
          }
          vC = aTint * seen * ( 1.0 - hazeAt( aAt.xyz, cameraPosition ) ) * smoothstep( 0.4, 2.0, near );
          if ( seen <= 0.0 ) { gl_Position = vec4( 0.0, 0.0, 3.0, 1.0 ); return; }
          // Far lamps keep a glow one can see.
          at.xy += position.xy * aAt.w * max( 1.0, near * 0.03 ); gl_Position = projectionMatrix * at;
        }`,
      fragmentShader: /* glsl */ `varying vec2 vQ; varying vec3 vC;
        void main() {
          float r = length( vQ ), edge = max( 1.0 - r, 0.0 ), k = edge * edge * ( 0.035 / ( r * r * 5.0 + 0.045 ) + 0.05 ) + exp( - abs( vQ.y ) * 70.0 ) * exp( - abs( vQ.x ) * 5.0 ) * edge * 0.35;
          gl_FragColor = vec4( vC * k, 0.0 );
        }`,
    }))
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.layers.set(AIRY); this.mesh.visible = list.length > 0
  }
  /** The picture's size in pixels. */
  update(w: number, h: number) { this.size.value.set(w, h) }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose() }
}
