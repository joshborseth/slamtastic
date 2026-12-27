/** Solid bits that fly, tumble, bounce and lie: gravel, splinters, shards, leaves, scraps. The card moves them, like the bits. */
import * as THREE from 'three'
import { AIR } from '../air.ts'
import { airUniforms, clock, HEAD, spawn } from './air.ts'

const WORDS = 20, NAMES = ['aAt', 'aGo', 'aMove', 'aSize', 'aTint']
/** A lump with flat faces. */
function lump() {
  const g = new THREE.IcosahedronGeometry(0.5, 0), p = g.attributes.position, seen = new Map<string, number>()
  for (let i = 0; i < p.count; i++) { const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)}`; let s = seen.get(k); if (!s) seen.set(k, (s = 0.72 + ((seen.size * 7919) % 100) / 180)); p.setXYZ(i, p.getX(i) * s, p.getY(i) * s, p.getZ(i) * s) }
  g.computeVertexNormals(); return g
}
export class Chips {
  readonly mesh: THREE.Mesh
  private geo = new THREE.InstancedBufferGeometry(); private f: Float32Array; private data: THREE.InstancedInterleavedBuffer; private next = 0; private last = 0; private lo = -1; private hi = 0; private high = 0
  constructor(readonly max: number, private sun: (p: THREE.Vector3) => number) {
    const g = lump(); this.geo.setAttribute('position', g.attributes.position); this.geo.setAttribute('normal', g.attributes.normal)
    this.f = new Float32Array(max * WORDS); this.data = new THREE.InstancedInterleavedBuffer(this.f, WORDS); this.data.setUsage(THREE.DynamicDrawUsage)
    NAMES.forEach((n, i) => this.geo.setAttribute(n, new THREE.InterleavedBufferAttribute(this.data, 4, i * 4))); this.clear()
    this.mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({
      uniforms: airUniforms,
      vertexShader: /* glsl */ `
        ${HEAD}
        // place + born, speed + life, fall + drag + floor + bounce, size (long, thick, flat) + turns a second, colour + shine, ten more in the shade
        attribute vec4 ${NAMES.join(', ')}; varying vec3 vNormal, vEye, vTint, vMean, vLean, vNear, vNearTint, vAtWorld; varying float vShine, vSun;
        mat3 turn( vec3 a, float t ) { float c = cos( t ), s = sin( t ), k = 1.0 - c; return mat3( a.x * a.x * k + c, a.x * a.y * k + a.z * s, a.x * a.z * k - a.y * s, a.x * a.y * k - a.z * s, a.y * a.y * k + c, a.y * a.z * k + a.x * s, a.x * a.z * k + a.y * s, a.y * a.z * k - a.x * s, a.z * a.z * k + c ); }
        void main() {
          float t = uNow - aAt.w, part = t / aGo.w;
          if ( part < 0.0 || part >= 1.0 ) { gl_Position = vec4( 0.0, 0.0, 3.0, 1.0 ); return; }
          vec3 p, v; fly( aAt.xyz, aGo.xyz, aMove, 0.6, t, p, v );
          // It stops turning about when it comes to rest.
          float roll = aMove.w > 0.0 ? 1.1 * ( 1.0 - exp( - t / 1.1 ) ) : t; vec3 seed = fract( aAt.xyz * 7.31 + aGo.xyz * 3.17 ) - 0.5; mat3 m = turn( normalize( seed + 0.01 ), seed.x * 40.0 + aSize.w * roll );
          if ( aMove.x < 4.0 && aMove.w == 0.0 ) p += vec3( sin( t * 5.0 + seed.x * 30.0 ), 0.0, cos( t * 4.3 + seed.z * 30.0 ) ) * 0.09 * min( t, 1.5 );
          // What flies past the eye must not hide whoever is behind it.
          vec3 at = p + m * ( position * aSize.xyz * min( 1.0, ( 1.0 - part ) * 6.0 ) * smoothstep( 0.3, 1.1, distance( p, cameraPosition ) ) ); vNormal = normalize( m * ( normal / aSize.xyz ) ); vEye = cameraPosition - at; vAtWorld = at; vSun = aTint.w < 5.0 ? 1.0 : 0.05; vShine = mod( aTint.w, 10.0 ); vTint = aTint.rgb;
          skyAt( p, vMean, vLean ); flaresAt( p, vNearTint, vNear ); gl_Position = projectionMatrix * viewMatrix * vec4( at, 1.0 );
        }`,
      fragmentShader: /* glsl */ `
        ${AIR}
        uniform vec3 uSun, uGlow; varying vec3 vNormal, vEye, vTint, vMean, vLean, vNear, vNearTint, vAtWorld; varying float vShine, vSun;
        void main() {
          vec3 n = normalize( vNormal ), e = normalize( vEye ), h = normalize( e + uSun ); float sun = max( dot( n, uSun ), 0.0 );
          vec3 light = uGlow * vSun, c = vTint * ( light * 1.9 * sun + vMean * ( 1.0 + dot( n, vLean ) ) + vNearTint * max( dot( n, vNear ) * 0.8 + 0.2, 0.0 ) * 1.6 );
          c += vShine * ( light * 9.0 * pow( max( dot( n, h ), 0.0 ), 50.0 ) + vMean * 0.5 * pow( 1.0 - clamp( dot( n, e ), 0.0, 1.0 ), 3.0 ) );
          gl_FragColor = vec4( hazed( c, vAtWorld, cameraPosition ), 1.0 );
        }`,
    }))
    this.mesh.frustumCulled = false; this.mesh.visible = false
  }
  add(p: THREE.Vector3, vx: number, vy: number, vz: number, life: number, fall: number, drag: number, floor: number, bounce: number, long: number, thick: number, flat: number, spin: number, r: number, g: number, b: number, shine = 0) {
    const f = this.f, o = this.next * WORDS
    f[o] = p.x; f[o + 1] = p.y; f[o + 2] = p.z; f[o + 3] = spawn.now; f[o + 4] = vx; f[o + 5] = vy; f[o + 6] = vz; f[o + 7] = life; f[o + 8] = fall; f[o + 9] = drag; f[o + 10] = floor; f[o + 11] = bounce
    f[o + 12] = long; f[o + 13] = thick; f[o + 14] = flat; f[o + 15] = spin; f[o + 16] = r; f[o + 17] = g; f[o + 18] = b; f[o + 19] = shine + (this.sun(p) > 0.5 ? 0 : 10)
    this.last = Math.max(this.last, spawn.now + life)
    if (this.lo < 0) { this.lo = this.next; this.hi = 0 }
    if (this.next < this.lo) this.hi = Math.max(this.hi, this.next + 1)
    this.next = (this.next + 1) % this.max; this.high = Math.max(this.high, this.next || this.max)
  }
  clear() { for (let i = 0; i < this.max; i++) this.f[i * WORDS + 3] = -99; this.next = this.high = this.last = 0; this.lo = -1; this.data.clearUpdateRanges(); this.data.needsUpdate = true }
  update() {
    if (this.lo >= 0) { const end = this.hi ? this.max : this.next || this.max; this.data.addUpdateRange(this.lo * WORDS, (end - this.lo) * WORDS); if (this.hi) this.data.addUpdateRange(0, this.hi * WORDS); this.data.needsUpdate = true; this.lo = -1 }
    const alive = clock.uNow.value < this.last
    if (!alive && this.next) this.next = this.high = 0
    this.geo.instanceCount = this.high; this.mesh.visible = alive
  }
}
