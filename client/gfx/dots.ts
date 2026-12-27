/** What a laser on a gun shows: a hot dot where it points, and its lamp when it looks at us. The dot has a rim of its own colour that covers what is under it: light alone would be lost on a wall in the sun. */
import * as THREE from 'three'
import { AIR, air, AIRY, CALM, deep, eyes, METRES } from './air.ts'
import { fogs, VEIL } from './fx/veil.ts'

const MANY = 16
export class Dots {
  readonly mesh: THREE.Mesh
  private at = new THREE.InstancedBufferAttribute(new Float32Array(MANY * 4), 4); private hue = new THREE.InstancedBufferAttribute(new Float32Array(MANY * 3), 3); private geo = new THREE.InstancedBufferGeometry()
  constructor() {
    for (const a of [this.at, this.hue]) a.setUsage(THREE.DynamicDrawUsage)
    this.geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); this.geo.setIndex([0, 1, 2, 2, 1, 3]); this.geo.setAttribute('aAt', this.at); this.geo.setAttribute('aHue', this.hue); this.geo.instanceCount = 0
    this.mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { ...air, ...deep, ...eyes, ...fogs },
      vertexShader: /* glsl */ `attribute vec4 aAt; attribute vec3 aHue; varying vec2 vQ; varying vec3 vHue; varying float vCore, vK; ${METRES} ${AIR} ${CALM} ${VEIL}
        void main() {
          vec4 at = viewMatrix * vec4( aAt.xyz, 1.0 ), mid = projectionMatrix * at; float near = - at.z; vec2 size = vec2( textureSize( uDeep, 0 ) ), p = ( mid.xy / mid.w * 0.5 + 0.5 ) * size;
          bool seen = near > 0.1 && p.x >= 0.0 && p.y >= 0.0 && p.x < size.x && p.y < size.y && near - 0.1 - near * 0.01 < metres( texelFetch( uDeep, ivec2( p ), 0 ).r );
          if ( ! seen ) { gl_Position = vec4( 0.0, 0.0, 3.0, 1.0 ); return; }
          // A finger wide from close by, and never less than a few points of the screen.
          float wide = max( 0.05, near * 0.014 ) * ( aAt.w > 1.0 ? aAt.w : 1.0 ); vQ = position.xy; vCore = 0.17; vK = min( aAt.w, 1.0 ) * ( 1.0 - 0.8 * hazeAt( aAt.xyz, cameraPosition ) ) * calm() * clearTo( cameraPosition, aAt.xyz ); vHue = aHue * vK;
          at.xy += position.xy * wide; gl_Position = projectionMatrix * at;
        }`,
      fragmentShader: /* glsl */ `varying vec2 vQ; varying vec3 vHue; varying float vCore, vK;
        void main() {
          float r = length( vQ ), w = fwidth( r ), edge = max( 1.0 - r, 0.0 ), core = 1.0 - smoothstep( vCore - w, vCore + w, r );
          float rim = 1.0 - smoothstep( 0.4 - w, 0.5 + w, r );
          gl_FragColor = vec4( vHue * ( core * 9.0 + rim * 0.7 + exp( - r * r * 14.0 ) * 0.8 + edge * edge * 0.12 ) + core * dot( vHue, vec3( 1.2 ) ), rim * min( vK * 1.5, 1.0 ) );
        }`,
    }))
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 9; this.mesh.layers.set(AIRY); this.mesh.visible = false
  }
  /** Call first in every frame, then `add` for each. */
  clear() { this.geo.instanceCount = 0; this.mesh.visible = false }
  /** `k` is how strong it is, up to 1. Above that it grows. */
  add(at: THREE.Vector3, hue: THREE.Color, k = 1) {
    const i = this.geo.instanceCount; if (k < 0.02 || i >= MANY) return
    this.at.setXYZW(i, at.x, at.y, at.z, k); this.hue.setXYZ(i, hue.r, hue.g, hue.b); this.at.needsUpdate = this.hue.needsUpdate = true; this.geo.instanceCount = i + 1; this.mesh.visible = true
  }
  dispose() { this.geo.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.removeFromParent() }
}
