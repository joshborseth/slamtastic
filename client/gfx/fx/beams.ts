/** Lines drawn from one place to another: tracers, the glow they leave, and the trail of vapour behind a heavy round. */
import * as THREE from 'three'
import { AIRY, DEEP } from '../air.ts'
import { airUniforms, HEAD, spawn, clock } from './air.ts'

const MAX = 160, WORDS = 16, NAMES = ['aFrom', 'aTo', 'aInk', 'aHow']
export class Beams {
  readonly mesh: THREE.Mesh
  private geo = new THREE.InstancedBufferGeometry(); private f = new Float32Array(MAX * WORDS); private data = new THREE.InstancedInterleavedBuffer(this.f, WORDS); private next = 0; private last = 0; private fresh = false
  constructor() {
    const q = new THREE.PlaneGeometry(1, 1, 12, 1); this.geo.index = q.index; this.geo.setAttribute('position', q.attributes.position); this.data.setUsage(THREE.DynamicDrawUsage)
    NAMES.forEach((n, i) => this.geo.setAttribute(n, new THREE.InterleavedBufferAttribute(this.data, 4, i * 4)))
    this.geo.instanceCount = MAX; for (let i = 0; i < MAX; i++) this.f[i * WORDS + 3] = -99
    this.mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: airUniforms,
      vertexShader: /* glsl */ `
        ${HEAD}
        // from + born, to + life, colour + width, speed (0: the whole line at once) + length + vapour + strength
        attribute vec4 aFrom, aTo, aInk, aHow; varying vec2 vAt; varying vec4 vInk; varying vec3 vHow; varying float vLong;
        void main() {
          float t = uNow - aFrom.w, part = t / aTo.w;
          if ( part < 0.0 || part >= 1.0 ) { gl_Position = vec4( 0.0, 0.0, 3.0, 1.0 ); return; }
          vec3 way = aTo.xyz - aFrom.xyz; float far = length( way ); way /= max( far, 0.001 ); float u = position.x + 0.5, head = far, tail = 0.0;
          if ( aHow.x > 0.0 ) { head = min( far, aHow.x * t + aHow.y * 0.6 ); tail = clamp( aHow.x * t - aHow.y * 0.4, 0.0, far ); }
          float s = mix( tail, head, u ); vec3 p = aFrom.xyz + way * s; float wide = aInk.w;
          if ( aHow.z > 0.0 ) { wide *= 1.0 + part * 5.0; p += ( vec3( sin( s * 1.7 + 3.0 ), sin( s * 2.3 ) + 0.4, cos( s * 1.9 ) ) * 0.05 + uWind * 0.25 ) * t; }
          vec4 v = viewMatrix * vec4( p, 1.0 ); vec3 side = normalize( cross( mat3( viewMatrix ) * way, v.xyz ) + vec3( 1e-6 ) );
          // Never thinner than a pixel or so: far lines get fainter instead.
          // And never a bar across the picture, however close it passes.
          if ( aHow.z <= 0.0 ) wide = min( wide, 0.012 - v.z * 0.012 );
          float w = max( wide, - v.z * ( aHow.x > 0.0 ? 0.0095 : 0.0045 ) ); v.xyz += side * position.y * w; gl_Position = projectionMatrix * v;
          float haze = hazeAt( p, cameraPosition ); vAt = vec2( u, position.y * 2.0 ); vLong = s; vHow = vec3( aHow.z, part, haze );
          float near = smoothstep( 0.2, 1.2, - v.z ); vInk = vec4( aInk.rgb * ( aHow.z > 0.0 ? 1.0 : calm() ), aHow.w * near * sqrt( wide / w ) * clearTo( cameraPosition, p ) );
          if ( aHow.z > 0.0 ) { vec3 mean, lean; skyAt( p, mean, lean ); vInk.rgb *= mean * 1.3 + uGlow * 0.9; }
        }`,
      fragmentShader: /* glsl */ `
        ${DEEP}
        varying vec2 vAt; varying vec4 vInk; varying vec3 vHow; varying float vLong;
        float n1( float x ) { float i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f ); return mix( fract( sin( i * 12.9898 ) * 43758.5453 ), fract( sin( ( i + 1.0 ) * 12.9898 ) * 43758.5453 ), f ); }
        void main() {
          float y = abs( vAt.y ), seen = soft( 0.06 ); if ( seen <= 0.0 ) discard;
          if ( vHow.x > 0.0 ) {
            float n = n1( vLong * 3.0 + vAt.y ) * 0.6 + n1( vLong * 9.0 - vAt.y * 2.0 ) * 0.4, a = smoothstep( 1.0, 0.1, y ) * smoothstep( vHow.y * 1.1 - 0.15, vHow.y * 1.1 + 0.25, n + 0.25 ) * ( 1.0 - vHow.y ) * vInk.a * ( 1.0 - vHow.z ) * seen;
            if ( a < 0.003 ) discard; gl_FragColor = vec4( vInk.rgb * a, a ); return;
          }
          // It also covers a little of what is behind it, or it would drown before a bright wall.
          float core = exp( - y * y * 26.0 ), glow = exp( - y * y * 4.0 ) * ( 1.0 - y ), ends = smoothstep( 0.0, 0.5, vAt.x ) * smoothstep( 1.0, 0.94, vAt.x ), k = seen * vInk.a * ends * ( 1.0 - vHow.y * vHow.y ) * ( 1.0 - vHow.z );
          gl_FragColor = vec4( ( vInk.rgb * glow * 0.55 + ( vInk.rgb * 0.8 + dot( vInk.rgb, vec3( 0.1 ) ) ) * core * 1.6 ) * k, min( 0.8, k ) * glow );
        }`,
    }))
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 9; this.mesh.layers.set(AIRY); this.mesh.visible = false
  }
  add(from: THREE.Vector3, to: THREE.Vector3, r: number, g: number, b: number, wide: number, life: number, speed = 0, long = 0, k = 1, vapour = false) {
    const o = this.next * WORDS, f = this.f; this.next = (this.next + 1) % MAX
    f[o] = from.x; f[o + 1] = from.y; f[o + 2] = from.z; f[o + 3] = spawn.now; f[o + 4] = to.x; f[o + 5] = to.y; f[o + 6] = to.z; f[o + 7] = life
    f[o + 8] = r; f[o + 9] = g; f[o + 10] = b; f[o + 11] = wide; f[o + 12] = speed; f[o + 13] = long; f[o + 14] = +vapour; f[o + 15] = k
    this.last = Math.max(this.last, spawn.now + life); this.fresh = true
  }
  clear() { for (let i = 0; i < MAX; i++) this.f[i * WORDS + 3] = -99; this.last = 0; this.fresh = true }
  update() { if (this.fresh) { this.fresh = false; this.data.needsUpdate = true } this.mesh.visible = clock.uNow.value < this.last }
}
