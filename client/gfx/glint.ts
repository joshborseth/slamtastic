/** The sun in the glass of a scope: a small star where somebody takes aim through one, brighter the straighter they aim at us. */
import * as THREE from 'three'
import { AIR, air, AIRY, CALM, deep, eyes, METRES } from './air.ts'
import { fogs, VEIL } from './fx/veil.ts'

const MANY = 4, WIDE = 0.24, NEAR = 13, FAR = 18, way = new THREE.Vector3(), to = new THREE.Vector3()
/** How strongly glass at `at`, turned by `yaw` and `pitch`, shines into `eye`: 0 when it looks elsewhere or is close by, 1 when it looks right into it. */
export function glare(at: THREE.Vector3, yaw: number, pitch: number, eye: THREE.Vector3) {
  const far = to.copy(eye).sub(at).length(); if (far < NEAR) return 0
  const off = way.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)).angleTo(to)
  return Math.max(0, 1 - off / WIDE) ** 2 * Math.min(1, (far - NEAR) / (FAR - NEAR))
}

export class Glints {
  readonly mesh: THREE.Mesh
  private at = new THREE.InstancedBufferAttribute(new Float32Array(MANY * 4), 4); private geo = new THREE.InstancedBufferGeometry()
  constructor() {
    this.at.setUsage(THREE.DynamicDrawUsage)
    this.geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); this.geo.setIndex([0, 1, 2, 2, 1, 3]); this.geo.setAttribute('aAt', this.at); this.geo.instanceCount = 0
    this.mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { ...air, ...deep, ...eyes, ...fogs },
      vertexShader: /* glsl */ `attribute vec4 aAt; varying vec2 vQ; varying float vK; ${METRES} ${AIR} ${CALM} ${VEIL}
        void main() {
          vQ = position.xy; vec4 at = viewMatrix * vec4( aAt.xyz, 1.0 ), mid = projectionMatrix * at; float near = - at.z, seen = 0.0; vec2 size = vec2( textureSize( uDeep, 0 ) ), p = ( mid.xy / mid.w * 0.5 + 0.5 ) * size, r = vec2( projectionMatrix[ 0 ][ 0 ], projectionMatrix[ 1 ][ 1 ] ) * 0.03 / max( near, 0.2 ) * 0.5 * size;
          // The glass is small: what stands in front of it is asked for at five places on it.
          if ( near > 0.2 ) for ( int i = 0; i < 5; i ++ ) { vec2 q = p + ( i == 0 ? vec2( 0.0 ) : vec2( cos( float( i ) * 1.571 ), sin( float( i ) * 1.571 ) ) * r ); if ( q.x >= 0.0 && q.y >= 0.0 && q.x < size.x && q.y < size.y ) seen += step( near - 0.35, metres( texelFetch( uDeep, ivec2( q ), 0 ).r ) ) * 0.2; }
          vK = aAt.w * seen * ( 1.0 - 0.7 * hazeAt( aAt.xyz, cameraPosition ) ) * calm() * clearTo( cameraPosition, aAt.xyz );
          if ( vK <= 0.0 ) { gl_Position = vec4( 0.0, 0.0, 3.0, 1.0 ); return; }
          // As large to the eye from any distance.
          at.xy += position.xy * near * mix( 0.014, 0.065, aAt.w ); gl_Position = projectionMatrix * at;
        }`,
      fragmentShader: /* glsl */ `varying vec2 vQ; varying float vK;
        void main() {
          float r = length( vQ ), edge = max( 1.0 - r, 0.0 ); vec2 q = abs( mat2( 0.966, 0.259, -0.259, 0.966 ) * vQ );
          float k = exp( - r * r * 90.0 ) * 5.0 + edge * edge * 0.12 + ( exp( - q.y * 45.0 ) * exp( - q.x * 4.5 ) + exp( - q.x * 45.0 ) * exp( - q.y * 6.5 ) ) * edge * 1.6;
          gl_FragColor = vec4( vec3( 1.0, 0.95, 0.84 ) * k * ( 0.35 + 1.4 * vK ) * smoothstep( 0.0, 0.06, vK ), 0.0 );
        }`,
    }))
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 9; this.mesh.layers.set(AIRY); this.mesh.visible = false
  }
  /** Call first in every frame, then `add` for each. */
  clear() { this.geo.instanceCount = 0; this.mesh.visible = false }
  add(at: THREE.Vector3, k: number) {
    const i = this.geo.instanceCount; if (k < 0.01 || i >= MANY) return
    this.at.setXYZW(i, at.x, at.y, at.z, k); this.at.needsUpdate = true; this.geo.instanceCount = i + 1; this.mesh.visible = true
  }
  dispose() { this.geo.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.removeFromParent() }
}
