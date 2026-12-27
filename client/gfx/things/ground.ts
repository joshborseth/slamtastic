/** What is marked on the ground: the border of the hill, the next one, the zones of Control, the bays of Overload and the bomb sites.
 *  It is painted onto the finished picture by its depth, so it lies on stairs, slopes and kerbs alike, and from anywhere its line is sharp and at least as wide as a pixel. */
import * as THREE from 'three'
import { AIR, air, CALM, DEEP, deep, eyes } from '../air.ts'
import { VEIL, fogs } from '../fx/veil.ts'
import { shared } from '../materials.ts'
import { HELD } from '../passes.ts'
import type { Cast } from '../soldier.ts'
import { airy, energy } from './energy.ts'
import { FOUGHT, NOBODY } from './kit.ts'

const V = THREE.Vector3, DOWN = new V(0, -1, 0), STEP = 0.35, FENCE = 0.6
/** How high above the ground of the place it is still painted, on crates and on what lies about. */
const HIGH = 1.7
/** At how many places around its border the shader knows the height of the floor. */
const KNOWN = 64
/** `hill` is a border that says who holds the place, `next` the hill that comes, `zone` one that is taken in three parts, `bay` a goal of a side, `site` where the bomb goes. */
export type Mark = 'hill' | 'next' | 'zone' | 'bay' | 'site'
const KINDS: Mark[] = ['hill', 'next', 'zone', 'bay', 'site']

const VERTEX = /* glsl */ `varying vec3 vP; varying float vCalm; ${CALM} void main() { vCalm = calm(); vec4 w = modelMatrix * vec4( position, 1.0 ); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`
const FRAGMENT = /* glsl */ `
  varying vec3 vP; varying float vCalm; ${AIR} ${DEEP} ${VEIL}
  uniform vec3 uAt, uHalf, uLight, uTheirs; uniform vec2 uUp; uniform vec4 uMen[ 8 ], uFloor[ ${KNOWN / 4} ]; uniform float uTime, uKick, uFight, uDone, uHot, uLetter, uDim, uLit; uniform int uKind; uniform bool uLawn;
  float seg( vec2 p, vec2 a, vec2 b ) { vec2 d = b - a, q = p - a; return length( q - d * clamp( dot( q, d ) / dot( d, d ), 0.0, 1.0 ) ); }
  float letter( vec2 p ) {
    if ( uLetter < 1.5 ) return min( min( seg( p, vec2( -0.55, -0.8 ), vec2( 0.0, 0.8 ) ), seg( p, vec2( 0.55, -0.8 ), vec2( 0.0, 0.8 ) ) ), seg( p, vec2( -0.34, -0.24 ), vec2( 0.34, -0.24 ) ) );
    vec2 q = vec2( p.x, abs( p.y ) ); float d = min( seg( p, vec2( -0.42, -0.8 ), vec2( -0.42, 0.8 ) ), min( seg( q, vec2( -0.42, 0.8 ), vec2( 0.2, 0.8 ) ), seg( p, vec2( -0.42, 0.0 ), vec2( 0.24, 0.0 ) ) ) );
    return min( min( d, seg( q, vec2( 0.2, 0.8 ), vec2( 0.42, 0.6 ) ) ), min( seg( q, vec2( 0.42, 0.6 ), vec2( 0.42, 0.24 ) ), seg( q, vec2( 0.42, 0.24 ), vec2( 0.24, 0.0 ) ) ) );
  }
  // A stripe pattern: \`on\` of every part is lit. Where the stripes get finer than a pixel it is an even tone.
  float stripes( float s, float on, float foot ) { float w = clamp( foot, 0.01, 1.0 ); return mix( smoothstep( on + w, on - w, abs( fract( s ) - 0.5 ) * 2.0 ), on, smoothstep( 0.35, 0.9, w ) ); }
  // The floor under the border, \`t\` of the way round it. What stands on the border is no floor.
  float floorAt( int i ) { i = i % ${KNOWN}; return uFloor[ i / 4 ][ i % 4 ]; }
  float under( float t ) { t *= ${KNOWN}.0; return mix( floorAt( int( t ) ), floorAt( int( t ) + 1 ), fract( t ) ); }
  // The way round the border from one corner, in metres.
  float wayAt( vec2 q, vec2 e ) { vec2 h = uHalf.xz; return clamp( e.x > e.y ? ( q.x > 0.0 ? 2.0 * h.x + h.y + q.y : 4.0 * h.x + 3.0 * h.y - q.y ) : ( q.y > 0.0 ? 3.0 * h.x + 2.0 * h.y - q.x : h.x + q.x ), 0.0, 4.0 * ( h.x + h.y ) ); }
  void main() {
    float raw = texelFetch( uDeep, ivec2( gl_FragCoord.xy ), 0 ).r; vec3 ray = vP - cameraPosition, p = cameraPosition + ray * metres( raw ) / metres( gl_FragCoord.z ), q = p - uAt; vec2 e = abs( q.xz ) - uHalf.xz;
    vec3 up = normalize( cross( dFdx( p ), dFdy( p ) ) + vec3( 0.0, 1e-9, 0.0 ) ); float pixel = length( dFdy( normalize( ray ) ) ) * length( p - cameraPosition ); ray = normalize( ray );
    // Outside of its room, too far from its line, or on our own hands.
    float d = length( max( e, 0.0 ) ) + min( max( e.x, e.y ), 0.0 ), whole = 4.0 * ( uHalf.x + uHalf.z ); if ( raw < ${HELD} || d > 0.6 || q.y < - 1.1 || q.y > ${HIGH.toFixed(2)} ) discard;
    // Blades of grass lie each at a place and a slope of their own, and stripes on them would glitter. What is as low as a lawn is painted like the floor behind it, but not where the ground itself climbs.
    if ( uLawn ) { float low = under( wayAt( q.xz, e ) / whole ) * smoothstep( - 1.2, - 0.5, d ), tall = q.y - low, blade = smoothstep( 0.5, 0.3, abs( tall ) ) * smoothstep( 0.25, 0.1, abs( low ) ); up = normalize( mix( up.y < 0.0 ? - up : up, vec3( 0.0, 1.0, 0.0 ), blade ) ); q.xz += ray.xz * max( tall, 0.0 ) * blade / max( - ray.y, 0.1 ); e = abs( q.xz ) - uHalf.xz; d = length( max( e, 0.0 ) ) + min( max( e.x, e.y ), 0.0 ); }
    // How much of the ground one pixel covers, across the line and along it.
    vec2 ahead = normalize( ray.xz + 1e-5 ), across = e.x > e.y ? vec2( 1.0, 0.0 ) : vec2( 0.0, 1.0 ); float steep = max( abs( dot( ray, up ) ), 0.02 ), side = abs( dot( across, vec2( - ahead.y, ahead.x ) ) ), front = abs( dot( across, ahead ) );
    float foot = pixel * ( front / steep + side ), along = pixel * ( side / steep + front ), any2 = pixel / steep;
    float way = wayAt( q.xz, e ), over = q.y - under( way / whole ) * smoothstep( - 1.2, - 0.5, d );
    // Nobody who stands on it is painted, nor the foot they run ahead with. That far out only what is above the floor counts, or stairs would lose their paint.
    for ( int i = 0; i < 8; i ++ ) { vec3 m = p - uMen[ i ].xyz; float r = dot( m.xz, m.xz ); if ( uMen[ i ].w > 0.0 && m.y > 0.05 && m.y < 2.1 && ( r < 0.3 || r < 0.65 && over > 0.05 ) ) discard; }
    float corner = smoothstep( 0.05, 0.0, max( - e.x, - e.y ) - 0.95 ), thick = 0.05, strong = 1.0, veil = 0.17, more = 0.0; vec3 hue = uLight; float march = stripes( way * 0.75 - uTime * 0.8, 0.62, along * 1.5 );
    if ( uKind == 0 ) { thick = mix( 0.05, 0.085, corner ); strong = mix( 1.0, march, uFight ); }
    if ( uKind == 1 ) { thick = mix( 0.03, 0.05, corner ); strong = max( stripes( way * 0.9, 0.5, along * 1.8 ) * 0.62, corner * 0.8 ); veil = 0.05; }
    if ( uKind == 2 ) {
      // What is taken is thick and theirs, the rest thin and still ours. A gap says where one part ends.
      float third = way / whole * 3.0, full = step( third, uDone * 3.0 ), notch = min( fract( third ), 1.0 - fract( third ) ) * whole / 3.0, tip = exp( - abs( third - uDone * 3.0 ) * whole * 0.5 ) * step( 0.001, uDone ) * step( uDone, 0.999 );
      hue = mix( uLight, uTheirs, full ); thick = mix( 0.034, 0.085, full ); strong = ( mix( 0.8, 1.0, full ) + tip * 1.5 ) * smoothstep( 0.1, 0.1 + max( along, 0.02 ), notch ) * mix( 1.0, 0.35 + 0.65 * march, uFight );
    }
    if ( uKind == 3 ) thick = 0.06;
    if ( uKind == 4 ) { strong = mix( max( corner, 0.3 ), march, uFight ); thick = mix( 0.024, 0.07, max( corner, uFight ) ); veil = 0.07 + 0.1 * uFight; }
    float wide = max( thick, foot * 0.8 ), from = abs( d + wide ), line = smoothstep( wide + foot * 0.5, wide - foot * 0.5, from ) * strong * min( 1.0, 0.45 + thick / max( foot, 1e-4 ) * 4.0 );
    // A thin dark rim keeps it readable on a floor of its own colour. Light runs in from the line, so one sees which side of it counts.
    float rim = smoothstep( wide + 0.05 + foot, wide, from ) * 0.4 * min( 1.0, strong ), inside = step( d, 0.0 ); veil *= inside * exp( d * 1.9 ) * ( 1.0 + uFight * 0.5 * sin( uTime * 9.0 ) );
    vec2 l = vec2( dot( q.xz, vec2( - uUp.y, uUp.x ) ), dot( q.xz, uUp ) );
    if ( uKind == 3 ) {
      // Stripes that run in from the edge, and a dock in the middle for what has to get there.
      float band = inside * smoothstep( - 0.62 - foot, - 0.62 + foot, d ) * step( d, - 0.16 ); vec2 a = abs( q.xz ); float o = max( max( a.x, a.y ), ( a.x + a.y ) * 0.7071 ), r = max( 0.035, any2 * 0.7 );
      more = band * stripes( ( q.x + q.z ) * 1.3 - uTime * 0.22, 0.5, any2 * 2.6 ) * 0.7;
      more = max( more, ( smoothstep( r + any2 * 0.5, r - any2 * 0.5, abs( o - 0.62 ) ) + smoothstep( r + any2 * 0.5, r - any2 * 0.5, abs( o - 0.4 - 0.05 * sin( uTime * 3.0 ) * uHot ) ) * ( 0.35 + 0.65 * uHot ) ) * 0.9 );
      veil = max( veil, inside * ( 0.07 + 0.1 * uHot * ( 0.6 + 0.4 * sin( uTime * 6.0 ) ) ) );
    }
    if ( uLetter > 0.0 ) more = smoothstep( 0.1 + any2 * 1.2, 0.1 - any2 * 1.2, letter( l / 0.8 ) ) * 0.62;
    if ( uKind == 2 && uDim > 0.9 ) {
      // Three bars in the middle, filled one after the other.
      float id = floor( l.x / 0.5 + 1.5 );
      if ( id >= 0.0 && id < 3.0 ) {
        vec2 c = abs( vec2( l.x - ( id - 1.0 ) * 0.5, l.y ) ) - vec2( 0.19, 0.55 ); float b = max( c.x, c.y ), on = smoothstep( any2 * 0.6, - any2 * 0.6, b ), edge2 = on * smoothstep( - 0.05 - any2, - 0.05 + any2, b ), fill = on * smoothstep( any2 * 0.6, - any2 * 0.6, l.y + 0.55 - clamp( uDone * 3.0 - id, 0.0, 1.0 ) * 1.1 );
        if ( on > 0.0 ) { hue = fill > 0.5 ? uTheirs : uLight; more = max( edge2 * 0.6, fill * 0.8 ); }
      }
    }
    line = max( line, more ) * ( 1.0 + uKick * 1.2 ); veil += inside * uKick * 0.25 * exp( d * 0.8 );
    // The line lies on the floor. It does not climb what stands on it, be it the tyres of a truck or ivy on a wall. The light inside does, weaker the higher, so a room shows whose it is.
    float lies = smoothstep( 0.3, 0.65, abs( up.y ) ), climbs = mix( 0.35 * smoothstep( 0.45, 0.0, over ) * smoothstep( - 0.3, 0.0, over ), smoothstep( 0.44, 0.36, abs( over ) ), lies );
    line *= climbs; rim *= climbs; veil *= mix( 0.6 * exp( - 1.1 * max( over, 0.0 ) ) * smoothstep( - 0.4, 0.0, over ), 1.0, lies );
    // A goal is a place on the ground: no stripes on the sides of what stands in it, nor on leaves.
    if ( uKind == 3 ) { float low = smoothstep( 0.75, 0.35, q.y ); line *= low * mix( 0.4, 1.0, lies ); rim *= low; veil *= mix( 0.3, 1.0, low ); }
    if ( line + rim + veil < 0.004 ) discard;
    float seen = ( 1.0 - hazeAt( p, cameraPosition ) ) * clearTo( cameraPosition, p ) * smoothstep( ${HIGH.toFixed(2)}, 1.2, q.y ) * uDim * uLit, k = min( 1.0, line ) * 0.92; if ( ( line + rim + veil ) * seen < 0.004 ) discard;
    // White is brighter to the eye than any colour, so it gets less.
    vec3 c = mix( hue, vec3( dot( hue, vec3( 0.4 ) ) ), 0.08 ) * ( 1.0 - 0.45 * min( hue.r, min( hue.g, hue.b ) ) ) * vCalm;
    gl_FragColor = vec4( c * ( line * 1.25 + veil ) * seen, ( k + ( 1.0 - k ) * max( rim, veil * 0.35 ) ) * seen );
  }`
/** The people on the ground, the same for all of them. */
const men = { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }; let many = 0
/** Tells where somebody stands. Call `alone` first, in every frame. */
export function alone() { many = 0; for (const m of men.value) m.w = 0 }
export function near(p: THREE.Vector3) { if (many < 8) men.value[many++].set(p.x, p.y, p.z, 1) }

type Place = { u: number; v: number; y: number; run: number; end: boolean }
/** Once round the border, beginning at a corner: where it is, how high the floor lies there, and how far one has come. */
function round(at: readonly number[], x: number, z: number, cast: Cast): Place[] {
  const c = [[-x, -z], [x, -z], [x, z], [-x, z]], p = new V(), n = new V(); let run = 0
  const floor = (a: number, b: number) => { const t = cast(p.set(at[0] + a, at[1] + 1.4, at[2] + b), DOWN, 4, n); return t < 4 ? 1.4 - t : 0 }
  const way = c.flatMap((a, s) => { const b = c[(s + 1) % 4], l = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.ceil(l / STEP), from = run; run += l; return Array.from({ length: k + 1 }, (_, i) => { const t = i / k, u = a[0] + (b[0] - a[0]) * t, v = a[1] + (b[1] - a[1]) * t; return { u, v, y: floor(u, v), run: from + l * t, end: i === k } }) })
  // It climbs steps and slopes, but not what stands on the border: over a counter or a planter it would shine between the goods and the leaves. There it goes on along the ground, from one side to the other.
  const first = way.reduce((m, w, i) => (Math.abs(w.y) < Math.abs(way[m].y) ? i : m), 0); let last = way[first].y, on = false
  for (let i = 0; i < way.length; i++) { const w = way[(first + i) % way.length]; on = w.y > 0.3 && w.y - last > (on ? 0.3 : 0.6); if (on) w.y = last; else last = w.y }
  return way
}

export class Ground {
  readonly mesh = new THREE.Group(); readonly at: THREE.Vector3
  private light = { value: NOBODY.clone() }; private theirs = { value: NOBODY.clone() }; private up = { value: new THREE.Vector2(0, 1) }; private kick = { value: 0 }; private fight = { value: 0 }; private done = { value: 0 }; private hot = { value: 0 }; private dim = { value: 1 }; private was = NOBODY; private lit = { value: 1 }; private fresh = true; private turn = NaN; private to = 0
  /** `at` is the middle on the floor, `half` how far it reaches. A site has its `letter`. On a `lawn` grass grows. */
  constructor(at: readonly number[], half: readonly number[], cast: Cast, readonly kind: Mark, letter = '', lawn = false) {
    const [x, y, z] = half; this.at = new V(at[0], at[1], at[2]); this.mesh.position.copy(this.at)
    const way = round(at, x, z, cast), whole = 4 * (x + z), known = Array.from({ length: KNOWN }, (_, i) => { const t = i / KNOWN * whole, k = Math.max(1, way.findIndex(w => w.run > t)), a = way[k - 1], b = way[k]; return a.y + (b.y - a.y) * (t - a.run) / (b.run - a.run) })
    this.mesh.add(airy(new THREE.BoxGeometry(2 * x + 1.4, HIGH + 1.2, 2 * z + 1.4).translate(0, HIGH / 2 - 0.5, 0), new THREE.ShaderMaterial({
      side: THREE.BackSide, transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: VERTEX, fragmentShader: FRAGMENT,
      uniforms: { ...air, ...deep, ...eyes, ...fogs, uTime: shared.time, uAt: { value: this.at }, uHalf: { value: new V(x, y, z) }, uLight: this.light, uTheirs: this.theirs, uUp: this.up, uMen: men, uFloor: { value: Array.from({ length: KNOWN / 4 }, (_, i) => new THREE.Vector4(...known.slice(i * 4, i * 4 + 4))) }, uKick: this.kick, uFight: this.fight, uDone: this.done, uHot: this.hot, uDim: this.dim, uLit: this.lit, uKind: { value: KINDS.indexOf(kind) }, uLawn: { value: lawn }, uLetter: { value: Math.max(0, ' AB'.indexOf(letter || ' ')) } },
    })))
    if (kind !== 'next' && kind !== 'site') this.mesh.add(this.fence(way))
  }
  /** A low breath of light above the line, for whoever looks along the ground from far away. Nothing of it is left near the eye. */
  private fence(way: Place[]) {
    const pos: number[] = [], uv: number[] = [], idx: number[] = []
    way.forEach(({ u, v, y, run, end }, o) => { pos.push(u, y - 0.3, v, u, y + FENCE, v); uv.push(run, -0.3, run, FENCE); if (!end) idx.push(2 * o, 2 * o + 2, 2 * o + 3, 2 * o, 2 * o + 3, 2 * o + 1) })
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals()
    return airy(g, energy({ uLight: this.light, uKick: this.kick, uFight: this.fight, uDim: this.dim, uLit: this.lit }, 'uniform vec3 uLight; uniform float uKick, uFight, uDim, uLit;', /* glsl */ `
      float h = max( vUv.y, 0.0 ), k = exp( - h * 7.0 ) * smoothstep( ${FENCE.toFixed(2)}, 0.2, h ) * ( 0.5 + uKick * 1.2 + uFight * 0.25 * sin( uTime * 9.0 + vUv.x * 2.0 ) ) * smoothstep( 2.5, 9.0, near ) * smoothstep( 0.0, 0.12, gap );
      c = uLight * ( 1.0 - 0.6 * min( uLight.r, min( uLight.g, uLight.b ) ) ) * k * uDim * uLit;`))
  }
  /** Who has it now. The old colour goes out before the new one flares up: mixed on the way, blue and red would be pink. */
  tint(c: THREE.Color, dt: number) {
    const { lit } = this; if (this.fresh) { this.fresh = false; this.was = c; lit.value = 1; this.kick.value = 0 }
    if (c === this.was) lit.value = Math.min(1, lit.value + dt * 11); else if (!(lit.value = Math.max(0, lit.value - dt * 13))) { this.was = c; this.kick.value = 1 }
    this.kick.value *= Math.exp(-dt * 2.6); this.fight.value += ((c === FOUGHT ? 1 : 0) - this.fight.value) * (1 - Math.exp(-dt * 10)); this.light.value.copy(this.was)
  }
  /** Control: from 0 to 1, how much of it the side of colour `c` has taken from the other, whose colour is `own`. `fight` when both are in it. What is taken for good is only a shade of itself. */
  taken(done: number, own: THREE.Color, c: THREE.Color, fight: boolean, dt: number) {
    if (Math.floor(done * 3 + 1e-3) > Math.floor(this.done.value * 3 + 1e-3)) this.flare()
    this.done.value = done; this.light.value.copy(own); this.theirs.value.copy(c); this.kick.value *= Math.exp(-dt * 2.6); this.fight.value += ((fight && done < 1 ? 1 : 0) - this.fight.value) * (1 - Math.exp(-dt * 10)); this.dim.value += ((done < 1 ? 1 : 0.3) - this.dim.value) * (1 - Math.exp(-dt * 3))
  }
  /** Where we look at it from: the sign in the middle turns to the side we stand on. */
  face(eye: THREE.Vector3, dt: number) {
    const a = Math.atan2(this.at.x - eye.x, this.at.z - eye.z), q = Math.PI / 2, off = Math.atan2(Math.sin(a - this.to), Math.cos(a - this.to)); if (Math.abs(off) > q * 0.6 || isNaN(this.turn)) this.to = Math.round(a / q) * q
    if (isNaN(this.turn)) this.turn = this.to; this.turn += Math.atan2(Math.sin(this.to - this.turn), Math.cos(this.to - this.turn)) * (1 - Math.exp(-dt * 9)); this.up.value.set(Math.sin(this.turn), Math.cos(this.turn))
  }
  /** A bay that somebody runs for, from 0 to 1. */
  hope(k: number, dt: number) { this.hot.value += (k - this.hot.value) * (1 - Math.exp(-dt * 6)) }
  /** After a jump in time it has its colour at once. */
  cut() { this.fresh = true }
  /** Something happened here: it flares up. */
  flare(k = 1.4) { this.kick.value = k }
}
