/** What floats and flies, on the graphics card. Each bit is written down once, when it is born. The card works out where it is in every picture. */
import * as THREE from 'three'
import { AIRY, DEEP, METRES } from '../air.ts'
import { airUniforms, clock, HEAD, spawn } from './air.ts'

type V = THREE.Vector3
/** How a picture is turned: to the eye, drawn out along its way, standing on its way like a jet, or lying flat across it. */
export const FACE = 0, STREAK = 1, JET = 2, FLAT = 3
export type Bit = {
  life: number
  /** Size when born and when it dies, in metres. */
  a: number; b: number
  r: number; g: number; bl: number
  /** Opacity. */
  k: number
  /** First picture, and how many are played over its life. */
  pic: number; many: number
  how: number
  /** For streaks: seconds of its way that show at once. For jets: how long for its width. */
  long: number
  rot: number; spin: number
  fall: number; drag: number
  /** Height of the floor it bounces on, and how much speed it keeps. No bounce falls through. Smoke frays where it meets its floor. */
  floor: number; bounce: number
  /** Parts of its life spent coming and going. */
  rise: number; fade: number
  /** Light adds to what is behind it. Below 1 it also covers some of that, so its colour holds before a bright wall. */
  glow: number
  /** For burning gas: how bright the fire is. For wet things: how much they shine. For light: how much it cools. */
  heat: number
  /** How much sun reaches it. Left out, the place decides. */
  sun: number
  /** Seconds until it is born. */
  wait: number
  windy: number; wobble: number
  /** How far it reaches into the scene before it is cut, in metres. */
  soft: number
}
const PLAIN: Bit = { life: 1, a: 0.1, b: 0.1, r: 1, g: 1, bl: 1, k: 1, pic: 0, many: 1, how: FACE, long: 0, rot: NaN, spin: 0, fall: 0, drag: 0, floor: -99, bounce: 0, rise: 0, fade: 1, glow: 1, heat: 0, sun: NaN, wait: 0, windy: 0, wobble: 0, soft: 0.25 }
const WORDS = 32
const NAMES = ['aAt', 'aGo', 'aMove', 'aSize', 'aTint', 'aPic', 'aMore', 'aLast']

const VERTEX = (matter: boolean, held: boolean) => /* glsl */ `
  ${HEAD}
  attribute vec4 ${NAMES.join(', ')};
  uniform vec4 uDeepIn; uniform vec2 uDeepTo; varying vec2 vUv, vUvNext, vQ; varying vec4 vTint; varying vec3 vMore; varying float vSoft, vRound; varying vec4 vHaze;
  ${matter ? 'flat varying int vBook; flat varying vec2 vRim; varying float vBase; varying vec3 vSun, vSunTint, vSky, vLean, vNear, vNearTint;' : 'varying float vHot; flat varying vec2 vKind;'}
  void main() {
    float t = uNow - aAt.w, part = t / aGo.w;
    if ( part < 0.0 || part >= 1.0 ) { gl_Position = vec4( 0.0, 0.0, 3.0, 1.0 ); return; }
    vec3 p, v; fly( aAt.xyz, aGo.xyz, aMove, aLast.y, t, p, v );
    p += aLast.z * sqrt( part ) * vec3( sin( t * 2.1 + aAt.x * 9.0 ), sin( t * 1.7 + aAt.z * 7.0 ) * 0.5, cos( t * 1.9 + aAt.y * 8.0 ) );
    vec3 world = ( modelMatrix * vec4( p, 1.0 ) ).xyz, go = mat3( modelMatrix ) * v; vec4 at = viewMatrix * vec4( world, 1.0 );
    float size = mix( aSize.x, aSize.y, 1.0 - ( 1.0 - part ) * ( 1.0 - part ) * ( 1.0 - part ) ), turn = aSize.z + aSize.w * t, c = cos( turn ), s = sin( turn ); vec2 q = position.xy;
    vec3 X, Y; float pale = 1.0; int how = int( aPic.z );
    if ( how == 1 ) {
      vec3 d = mat3( viewMatrix ) * go * aPic.w, side = normalize( cross( d, at.xyz ) + vec3( 1e-6 ) ); float l = length( d );
      // Thinner than two pixels a streak falls between them: it stays that wide and pales instead.
      float w = max( size, - at.z * 4.4 * uDeepIn.y / ( projectionMatrix[ 1 ][ 1 ] * uDeepTo.y ) ); pale = sqrt( size / w ); d *= max( l, w ) / max( l, 1e-5 ); X = d; Y = side * w;
    } else if ( how == 2 ) {
      vec3 d = mat3( viewMatrix ) * normalize( go + vec3( 0.0, 1e-5, 0.0 ) ); float flatness = length( d.xy ); vec2 up = d.xy / max( flatness, 0.001 );
      Y = vec3( up, 0.0 ) * size * aPic.w * mix( 0.45, 1.0, flatness ); X = vec3( up.y, - up.x, 0.0 ) * size * sign( c ); at.xyz += Y * 0.5 * flatness;
    } else if ( how == 3 ) {
      vec3 n = normalize( mat3( modelMatrix ) * aGo.xyz ), u = normalize( cross( n, abs( n.y ) > 0.9 ? vec3( 1.0, 0.0, 0.0 ) : vec3( 0.0, 1.0, 0.0 ) ) ), w = cross( n, u ); world = aAt.xyz + n * 0.02; at = viewMatrix * vec4( world, 1.0 );
      X = mat3( viewMatrix ) * ( u * c + w * s ) * size; Y = mat3( viewMatrix ) * ( w * c - u * s ) * size;
    } else { X = vec3( c, s, 0.0 ) * size; Y = vec3( - s, c, 0.0 ) * size; }
    at.xyz += X * q.x + Y * q.y;
    ${matter ? 'vBase = ( world.y - aMove.z + dot( viewMatrix[ 1 ].xyz, X * q.x + Y * q.y ) ) / size;' : ''}
    // What flies past the eye must not fill it.
    float near = how == 3 ? 1.0 : smoothstep( 0.15, max( 0.3, size * 0.7 ), - at.z );
    #ifdef HELD
      near = 1.0;
    #endif
    gl_Position = projectionMatrix * at; vSoft = aLast.w; vRound = 0.0; vQ = position.xy * 2.0; float ease2 = calm();
    float come = aMore.x > 0.0 ? min( 1.0, part / aMore.x ) : 1.0, go1 = aMore.y > 0.0 ? min( 1.0, ( 1.0 - part ) / aMore.y ) : 1.0;
    vTint = vec4( aTint.rgb, aTint.a * come * near * pale ${held ? '' : '* clearTo( cameraPosition, world )'} );
    // Too close to be drawn: not a single pixel of it.
    if ( vTint.a < 0.003 ) gl_Position = vec4( 0.0, 0.0, 2.0, 1.0 );
    ${matter ? `// Soot is black while it burns and grey once it has thinned. Only the blackest smoke stays black.
    if ( aPic.x < 400.0 && aMore.w > 0.0 ) vTint.rgb = mix( vTint.rgb, vec3( 0.33, 0.31, 0.29 ), smoothstep( 0.12, 0.8, part ) * smoothstep( 0.055, 0.09, aTint.r ) * 0.8 );` : ''}
    vMore = vec3( go1, aMore.w ${matter ? '* ( aPic.x < 400.0 ? ease2 : 1.0 )' : ''}, part ); float haze = hazeAt( world, cameraPosition ); vHaze = vec4( haze > 0.002 ? airColor( normalize( world - cameraPosition ) ) : vec3( 0.0 ), haze );
    ${matter ? `
      // The moments in a sheet are close together at the start, where most happens.
      float ease = aPic.x < 100.0 ? 1.8 : aPic.x < 228.0 || aPic.x >= 324.0 && aPic.x < 400.0 ? 1.5 : aPic.x >= 260.0 && aPic.x < 400.0 ? 1.4 : 1.0;` : 'const float ease = 1.0;'}
    float shot = clamp( aPic.y * pow( part, 1.0 / ease ) - 1.0, 0.0, aPic.y - 1.0 ), first = floor( shot ); vec2 corner = vec2( uv.x, 1.0 - uv.y ) * 0.985 + 0.0075;
    ${matter ? /* glsl */ `
      // Three books: big blasts, 8 by 8. Smoke and dust, 16 by 16, from 100. Wet things, 8 by 8, from 400.
      float cell = aPic.x; vBook = cell >= 400.0 ? 2 : cell >= 100.0 ? 1 : 0; cell -= vBook == 2 ? 400.0 : vBook == 1 ? 100.0 : 0.0; float wide = vBook == 1 ? 16.0 : 8.0;
      vRim = aPic.x >= 400.0 ? vec2( 0.0 ) : aPic.x >= 164.0 && aPic.x < 260.0 || aPic.x >= 324.0 ? vec2( 1.0, 0.0 ) : vec2( 0.0, 1.0 );
      if ( how == 0 ) vRound = min( size * 0.32, - at.z * 0.5 ) * vRim.y;
      float one = cell + first, two = cell + min( first + 1.0, aPic.y - 1.0 ); vMore.z = shot - first;
      vUv = ( corner + vec2( mod( one, wide ), floor( one / wide ) ) ) / wide; vUvNext = ( corner + vec2( mod( two, wide ), floor( two / wide ) ) ) / wide;
      vec3 x = normalize( X ), y = normalize( Y ), z = cross( x, y ), mean, lean, way, tint; mat3 local = transpose( mat3( x, y, z ) ); vec3 mid = ( modelMatrix * vec4( p, 1.0 ) ).xyz;
      skyAt( mid, mean, lean ); flaresAt( mid, tint, way ); vSun = local * mat3( viewMatrix ) * uSun; vSunTint = uGlow * 1.9 * aLast.x; vSky = mean; vLean = local * mat3( viewMatrix ) * lean; vNear = local * mat3( viewMatrix ) * way; vNearTint = tint;
    ` : /* glsl */ `
      if ( how == 0 && aLast.w >= 0.3 ) vRound = min( size * 0.3, - at.z * 0.5 );
      vTint.rgb *= ease2; float cell = aPic.x + first; vUv = vUvNext = ( corner + vec2( mod( cell, 8.0 ), floor( cell / 8.0 ) ) ) / vec2( 8.0, 4.0 ); vHot = aMore.w * part; vKind = vec2( cell, 1.0 - aMore.z );
    `}
  }`
/** Soft where it meets a surface. A cloud is a ball, so its middle reaches out toward the eye. What belongs to the hands has no surface behind it. */
const MELT = /* glsl */ `
  varying float vSoft, vRound; varying vec2 vQ;
  float melt() {
    #ifdef HELD
      return 1.0;
    #else
      return clamp( ( behind() - metres( gl_FragCoord.z ) + vRound * sqrt( max( 0.0, 1.0 - dot( vQ, vQ ) ) ) ) / vSoft, 0.0, 1.0 );
    #endif
  }`
const MATTER = /* glsl */ `
  ${DEEP}
  ${MELT}
  uniform sampler2D uBlastA, uBlastB, uSmokeA, uSmokeB, uWet; uniform vec3 uGlow;
  varying vec2 vUv, vUvNext; varying vec4 vTint, vHaze; varying vec3 vMore; flat varying int vBook; flat varying vec2 vRim; varying float vBase; varying vec3 vSun, vSunTint, vSky, vLean, vNear, vNearTint;
  void main() {
    // What cannot be seen costs next to nothing: too thin, outside the round of a cloud, or behind a wall.
    float veil = vTint.a; if ( veil < 0.003 || vRim.y * dot( vQ, vQ ) > 1.0 ) discard;
    veil *= melt(); if ( veil < 0.003 ) discard;
    vec3 light, more = vec3( 0.0 ); float cover;
    if ( vBook == 2 ) {
      vec3 w = mix( texture2D( uWet, vUv ).rgb, texture2D( uWet, vUvNext ).rgb, vMore.z ); cover = smoothstep( 0.0, 0.7, w.r - ( 1.0 - vMore.x ) * 0.8 ); float water = smoothstep( 0.3, 0.7, vTint.g );
      vec3 n = vec3( w.gb * 2.0 - 1.0, 0.0 ); n.z = sqrt( max( 0.05, 1.0 - dot( n.xy, n.xy ) ) );
      light = vSunTint * ( max( dot( n, vSun ), 0.0 ) * 0.75 + 0.25 ) + vSky * ( 1.0 + 0.8 * dot( n, vLean ) ) + vNearTint * ( max( dot( n, vNear ), 0.0 ) + 0.3 );
      vec3 h = normalize( vSun + vec3( 0.0, 0.0, 1.0 ) ), h2 = normalize( vNear + vec3( 0.0, 0.0, 1.0 ) );
      more = ( vSunTint * pow( max( dot( n, h ), 0.0 ), 60.0 ) * 1.6 + vNearTint * pow( max( dot( n, h2 ), 0.0 ), 40.0 ) + vSky * 0.12 * ( 0.4 + n.y ) ) * vMore.y;
      // Thin blood is bright, thick blood nearly black. Water is clear in the middle and white where it breaks up.
      light *= mix( mix( 1.7, 0.55, w.r ), 1.0, water ); cover *= mix( 1.0, 0.45 + 0.55 * smoothstep( 0.97, 0.7, n.z ), water );
    } else {
      vec3 a, b;
      if ( vBook == 0 ) { a = mix( texture2D( uBlastA, vUv ).rgb, texture2D( uBlastA, vUvNext ).rgb, vMore.z ); b = mix( texture2D( uBlastB, vUv ).rgb, texture2D( uBlastB, vUvNext ).rgb, vMore.z ); }
      else { a = mix( texture2D( uSmokeA, vUv ).rgb, texture2D( uSmokeA, vUvNext ).rgb, vMore.z ); b = mix( texture2D( uSmokeB, vUv ).rgb, texture2D( uSmokeB, vUvNext ).rgb, vMore.z ); }
      // Smoke goes in holes, not all at once.
      float dip = 1.0 - smoothstep( 0.0, 0.2, vBase ), eat = max( ( 1.0 - vMore.x ) * 0.7, dip ); cover = clamp( ( a.r - eat ) / ( 1.0 - eat * 0.9 ), 0.0, 1.0 );
      // Thin dust has soft edges and little shape of its own.
      cover = pow( cover, 1.0 + 1.2 * ( 1.0 - vTint.a ) );
      // Clouds are round, and never show the square they are drawn on.
      cover *= mix( 1.0, smoothstep( 1.0, 0.7, abs( vQ.x ) ), vRim.x ) * mix( 1.0, smoothstep( 1.0, 0.6, length( vQ ) ), vRim.y ); vec3 slope = ( b - 0.5 ) * 1.111 * ( 0.5 + 0.5 * vTint.a );
      light = vSunTint * max( a.b + dot( slope, vSun ), 0.02 ) + vSky * max( a.b * 1.15 + dot( slope, vLean ) * 1.6, 0.05 ) + vNearTint * max( a.b + dot( slope, vNear ), 0.02 );
      // Burning gas: dark orange where it is thin, then yellow, then nearly white. Never red alone, which the film turns to pink.
      float f = pow( a.g, 2.6 ) * vMore.y; more = vec3( f * 7.5, pow( f, 1.15 ) * 2.9, pow( f, 2.3 ) * 0.55 ) * vMore.x * ( 1.0 - dip );
    }
    float k = cover * veil; if ( k < 0.003 ) discard;
    vec3 c = vTint.rgb * light; c = mix( c, vHaze.rgb, vHaze.a );
    gl_FragColor = vec4( c * k + more * ( vBook == 2 ? k : veil ) * ( 1.0 - vHaze.a ), k );
  }`
const LIGHT = /* glsl */ `
  ${DEEP}
  ${MELT}
  uniform sampler2D uSpark; varying vec2 vUv; varying vec4 vTint, vHaze; varying vec3 vMore; varying float vHot; flat varying vec2 vKind;
  float hill( float x, float w ) { x /= w; return exp( - x * x ); }
  void main() {
    // Glows and rings can fill the screen, where a picture of them would show its steps: those are worked out.
    vec2 s; float r = length( vQ ), w = fwidth( r );
    if ( vKind.x == 12.0 ) { float e = max( 0.0, 1.0 - r * r ); s = vec2( ( 0.6 * exp( - r * r * 8.0 ) + 0.4 / ( 1.0 + r * r * 60.0 ) ) * e * e, exp( - r * r * 60.0 ) ); }
    else if ( vKind.x == 15.0 ) s = vec2( ( hill( r - 0.8, 0.09 ) * 0.8 + smoothstep( 0.2, 0.8, r ) * smoothstep( 0.82, 0.78, r ) * 0.25 ) * smoothstep( 1.0, 0.93, r ), hill( r - 0.83, 0.025 ) * 0.5 );
    else if ( vKind.x == 18.0 ) { float t = max( 0.022, w * 0.9 ); s = vec2( hill( r - 0.9, t ) * 0.022 / t + hill( r - 0.88, 0.07 ) * 0.18, hill( r - 0.9, max( 0.01, w * 0.6 ) ) * 0.6 ) * smoothstep( 1.0, 0.97, r ); }
    // Squeezed pictures are never quite black, and fire is bright enough to show it as a square.
    else s = max( texture2D( uSpark, vUv ).rg - 0.014, 0.0 ) * 1.014;
    float k = vTint.a * vMore.x * melt() * ( 1.0 - vHaze.a );
    // Hot things turn white in the middle, and red as they cool.
    vec3 c = vTint.rgb * s.r + vec3( dot( vTint.rgb, vec3( 0.4 ) ) ) * s.g; c *= vec3( 1.0, max( 0.0, 1.0 - vHot * 0.75 ), max( 0.0, 1.0 - vHot * 1.3 ) );
    if ( k * ( s.r + s.g ) < 0.002 ) discard;
    gl_FragColor = vec4( c * k, min( 1.0, s.r * k * 1.5 ) * vKind.y );
  }`
/** Heat and pressure push the picture behind them aside: how far across and up, as parts of its size. `rot` must be 0, as the push is on the screen. */
const PUSH = /* glsl */ `
  ${METRES}
  uniform vec2 uShrink; uniform float uNow; varying vec2 vUv, vQ; varying vec4 vTint, vHaze; varying vec3 vMore; varying float vSoft; flat varying vec2 vKind;
  float rise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); vec4 h = fract( sin( vec4( 0.0, 1.0, 57.0, 58.0 ) + i.x + i.y * 57.0 ) * 43758.5453 ); return mix( mix( h.x, h.y, f.x ), mix( h.z, h.w, f.x ), f.y ) - 0.5; }
  void main() {
    float seen = clamp( ( metres( texelFetch( uDeep, ivec2( gl_FragCoord.xy * uShrink ), 0 ).r ) - metres( gl_FragCoord.z ) ) / vSoft, 0.0, 1.0 ), r = length( vQ ), k = vTint.a * vMore.x * seen * ( 1.0 - vHaze.a ); vec2 push;
    if ( vKind.x == 15.0 ) { float d = ( r - 0.8 ) / 0.13; push = vQ / max( r, 0.01 ) * d * exp( - d * d ) * 2.3; }
    else { vec2 p = vQ * vec2( 5.0, 3.0 ) + vTint.x / vTint.y * 9.0; push = vec2( rise( p - vec2( 0.0, uNow * 9.0 ) ) + rise( p * 2.3 - vec2( 4.0, uNow * 17.0 ) ) * 0.6, rise( p * 1.4 - vec2( 8.0, uNow * 12.0 ) ) ) * exp( - dot( vQ, vQ ) * 2.6 ) * smoothstep( 1.0, 0.7, max( abs( vQ.x ), abs( vQ.y ) ) ); }
    gl_FragColor = vec4( push * k * vec2( 0.6, 1.0 ), 0.0, 0.0 );
  }`

export type Batch = 'matter' | 'light' | 'push'
export class Bits {
  readonly mesh: THREE.Mesh
  private geo = new THREE.InstancedBufferGeometry(); private data: THREE.InstancedInterleavedBuffer; private f: Float32Array
  private next = 0; private high = 0; private lo = -1; private hi = 0; private last = 0

  /** `held` bits live in the space of what the player holds and are drawn with it. */
  constructor(readonly max: number, what: Batch, pics: Record<string, THREE.IUniform>, private sun: ((p: V) => number) | null = null, held = false) {
    const matter = what === 'matter', push = what === 'push'
    const q = new THREE.PlaneGeometry(1, 1); this.geo.index = q.index; this.geo.setAttribute('position', q.attributes.position); this.geo.setAttribute('uv', q.attributes.uv)
    this.f = new Float32Array(max * WORDS); this.data = new THREE.InstancedInterleavedBuffer(this.f, WORDS); this.data.setUsage(THREE.DynamicDrawUsage)
    NAMES.forEach((n, i) => this.geo.setAttribute(n, new THREE.InterleavedBufferAttribute(this.data, 4, i * 4)))
    for (let i = 0; i < max; i++) this.f[i * WORDS + 3] = -99
    this.mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({
      // Mirrored flames show their back.
      side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: push ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor, depthTest: !push, uniforms: { ...airUniforms, ...pics }, defines: held ? { HELD: 1 } : {},
      vertexShader: VERTEX(matter, held), fragmentShader: matter ? MATTER : push ? PUSH : LIGHT,
    }))
    this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = this.mesh.matrixWorldAutoUpdate = false; this.mesh.renderOrder = matter ? 10 : 11; this.mesh.layers.set(held ? 1 : AIRY); this.mesh.visible = false
  }
  add(p: V, vx: number, vy: number, vz: number, o: Partial<Bit>, k = 1) {
    const f = this.f, i = this.next * WORDS, b = Object.assign(SCRATCH, PLAIN, o), now = spawn.now + b.wait
    f[i] = p.x; f[i + 1] = p.y; f[i + 2] = p.z; f[i + 3] = now
    f[i + 4] = vx; f[i + 5] = vy; f[i + 6] = vz; f[i + 7] = b.life
    f[i + 8] = b.fall; f[i + 9] = b.drag; f[i + 10] = b.floor; f[i + 11] = b.bounce
    f[i + 12] = b.a; f[i + 13] = b.b; f[i + 14] = Number.isNaN(b.rot) ? Math.random() * 6.283 : b.rot; f[i + 15] = b.spin
    f[i + 16] = b.r; f[i + 17] = b.g; f[i + 18] = b.bl; f[i + 19] = b.k * k
    f[i + 20] = b.pic; f[i + 21] = b.many; f[i + 22] = b.how; f[i + 23] = b.long
    f[i + 24] = b.rise; f[i + 25] = b.fade; f[i + 26] = b.glow; f[i + 27] = b.heat
    f[i + 28] = Number.isNaN(b.sun) && this.sun ? this.sun(p) : b.sun; f[i + 29] = b.windy; f[i + 30] = b.wobble; f[i + 31] = b.soft
    this.last = Math.max(this.last, now + b.life)
    if (this.lo < 0) { this.lo = this.next; this.hi = 0 }
    if (this.next < this.lo) this.hi = Math.max(this.hi, this.next + 1)
    this.next = (this.next + 1) % this.max; this.high = Math.max(this.high, this.next || this.max)
  }
  clear() { for (let i = 0; i < this.max; i++) this.f[i * WORDS + 3] = -99; this.next = this.high = this.last = 0; this.lo = -1; this.data.clearUpdateRanges(); this.data.needsUpdate = true; this.mesh.visible = false }
  /** Sends what was born since the last picture to the card. */
  update() {
    if (this.lo >= 0) {
      const end = this.hi ? this.max : this.next || this.max
      this.data.addUpdateRange(this.lo * WORDS, (end - this.lo) * WORDS); if (this.hi) this.data.addUpdateRange(0, this.hi * WORDS)
      this.data.needsUpdate = true; this.lo = -1
    }
    const alive = clock.uNow.value < this.last
    // With nothing left in the air, the next one starts at the front again.
    if (!alive && this.next) { this.next = this.high = 0 }
    this.geo.instanceCount = this.high; this.mesh.visible = alive
  }
}
const SCRATCH = { ...PLAIN }
