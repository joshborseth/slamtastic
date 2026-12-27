/** Rain, snow, frost, embers, dust and leaves, all worked out on the graphics card: every drop has a number, and from that and the time the card knows where it is.
 *  They live in a box that goes with the eye, so there are never more of them than one can see. Roofs keep them out. */
import * as THREE from 'three'
import type { GameMap, V3, Weather } from '../../shared/map.ts'
import { AIRY, DEEP, NO_SUN } from './air.ts'
import { airUniforms, HEAD } from './fx/air.ts'
import { Roof, ROOF, roofs, wetUniforms } from './roof.ts'

const own = { uClock: wetUniforms.uClock, uFall: { value: new THREE.Vector3(0, -9, 0) }, uEyeGo: { value: new THREE.Vector3() }, uPixel: { value: 0.001 }, uWater: { value: -99 }, uShadow: { value: NO_SUN as THREE.Texture }, uToSun: { value: new THREE.Matrix4() } }
/** The most of it any quality asks for. */
const MOST = 1.5
type Many = Record<string, THREE.IUniform>

const COMMON = /* glsl */ `
  attribute vec4 aSeed; varying vec2 vQ; varying vec4 vC;
  uniform float uClock, uPixel, uWater; uniform vec3 uFall, uEyeGo; uniform highp sampler2DShadow uShadow; uniform mat4 uToSun;
  ${HEAD} ${ROOF}
  // Keeps a place inside a box around the eye: what leaves on one side comes back on the other. \`rim\` fades it out before that shows.
  vec3 around( vec3 p, vec3 box, out float rim ) { vec3 q = mod( p - cameraPosition, box ) - box * 0.5, e = abs( q ) / box * 2.0; rim = 1.0 - smoothstep( 0.7, 1.0, max( e.x, max( e.y, e.z ) ) ); return cameraPosition + q; }
  float inSun( vec3 p ) { vec3 s = ( uToSun * vec4( p, 1.0 ) ).xyz; return s.x < 0.0 || s.y < 0.0 || s.x > 1.0 || s.y > 1.0 ? 1.0 : texture( uShadow, vec3( s.xy, min( s.z, 0.9999 ) ) ); }
  vec3 random3( float n ) { return fract( sin( vec3( n, n + 1.7, n + 3.1 ) * vec3( 12.9898, 78.233, 37.719 ) ) * 43758.5453 ); }
  vec3 lightAt( vec3 p ) { vec3 mean, lean, tint, way; skyAt( p, mean, lean ); flaresAt( p, tint, way ); return mean * 3.0 * ( 1.0 + uAirFlash ) + tint; }
  const vec4 AWAY = vec4( 0.0, 0.0, 3.0, 1.0 );`

/** Long thin drops, drawn out along the way they fall as the eye sees it. */
const RAIN = /* glsl */ `${COMMON}
  void main() {
    // Two in three hang far out, where many thin lines make the rain look deep.
    float far = step( 0.36, aSeed.w ), rim; vec3 box = mix( vec3( 13.0, 11.0, 13.0 ), vec3( 38.0, 19.0, 38.0 ), far ), go = uFall * ( 0.85 + 0.3 * aSeed.w );
    vec3 p = around( aSeed.xyz * box + go * uClock, box, rim ); vQ = position.xy * 2.0;
    if ( ! openAbove( p ) || p.y < uWater ) { gl_Position = AWAY; return; }
    vec4 at = viewMatrix * vec4( p, 1.0 ); float near = - at.z;
    vec3 along = mat3( viewMatrix ) * ( go - uEyeGo ) * mix( 0.03, 0.055, far ), side = normalize( cross( along, at.xyz ) + vec3( 1e-6 ) );
    float w = mix( 0.0017, 0.0034, far ), seen = max( w, near * uPixel * 0.62 );
    at.xyz += along * position.y + side * seen * position.x * 2.0;
    vec3 d = normalize( p - cameraPosition ), light = lightAt( p );
    vC = vec4( mix( light, airColor( d ) * ( 0.75 + uAirFlash ), 0.5 ) * 1.5 + uGlow * pow( max( dot( d, uSun ), 0.0 ), 12.0 ) * inSun( p ), rim * ( w / seen ) * smoothstep( 0.4, 2.2, near ) * mix( 0.34, 0.8, far ) );
    gl_Position = projectionMatrix * at;
  }`
const LINE = /* glsl */ `varying vec2 vQ; varying vec4 vC; ${DEEP}
  void main() { float k = vC.a * ( 1.0 - vQ.x * vQ.x ) * ( 1.0 - vQ.y * vQ.y ) * soft( 0.05 ); gl_FragColor = vec4( vC.rgb * k, k ); }`

/** Where drops land: a crown that jumps up, and on the sea a ring that runs out. Both hang together, so they are one shape of two squares. */
const SPLASH = /* glsl */ `${COMMON}
  attribute float aFlat; flat varying vec2 vWhat; varying float vPart;
  void main() {
    float beat = uClock * ( 4.0 + 2.0 * aSeed.w ) + aSeed.w * 9.0, turn = floor( beat ), part = fract( beat ), rim; vec3 n = random3( aSeed.x * 91.0 + aSeed.y * 37.0 + mod( turn, 512.0 ) );
    vec3 box = vec3( 24.0, 40.0, 24.0 ), p = around( vec3( n.x * 24.0, cameraPosition.y + 20.0, n.y * 24.0 ), box, rim );
    vec2 spot = ( uRain * vec4( p, 1.0 ) ).xy;
    if ( spot.x < 0.0 || spot.y < 0.0 || spot.x > 1.0 || spot.y > 1.0 || textureLod( uRoof, spot, 0.0 ).r > 0.9999 ) { if ( uWater < -50.0 ) { gl_Position = AWAY; return; } p -= uFall * ( p.y - uWater ) / uFall.y; }
    else {
      p = struck( spot ); vec3 px = struck( spot + vec2( 0.0016, 0.0 ) ) - p, py = struck( spot + vec2( 0.0, 0.0016 ) ) - p, sn = cross( px, py );
      if ( p.y < uWater ) p -= uFall * ( p.y - uWater ) / uFall.y; else if ( abs( sn.y ) < 0.7 * max( length( sn ), 1e-6 ) ) { gl_Position = AWAY; return; }
    }
    vec4 at = viewMatrix * vec4( p + vec3( 0.0, 0.012, 0.0 ), 1.0 ); float near = - at.z;
    if ( near > 24.0 || near < 0.3 || ( aFlat > 0.5 && p.y > uWater + 0.02 ) ) { gl_Position = AWAY; return; }
    float size = max( 0.028 + 0.036 * n.z * n.z, near * uPixel * 1.6 ); vWhat = vec2( aFlat, n.z ); vPart = part; vQ = position.xy * 2.0;
    if ( aFlat > 0.5 ) at.xyz += mat3( viewMatrix ) * vec3( position.x, 0.0, - position.y ) * size * 3.4;
    else at.xyz += vec3( position.x * 2.0, ( position.y + 0.42 ) * 1.6, 0.0 ) * size * ( 0.6 + 0.4 * n.x ) + vec3( 0.0, 0.0, 0.02 );
    vC = vec4( lightAt( p + vec3( 0.0, 0.3, 0.0 ) ) * 1.35 + uGlow * 0.5 * inSun( p + vec3( 0.0, 0.1, 0.0 ) ), rim * smoothstep( 24.0, 9.0, near ) );
    gl_Position = projectionMatrix * at;
  }`
const CROWN = /* glsl */ `varying vec2 vQ; varying vec4 vC; flat varying vec2 vWhat; varying float vPart; ${DEEP}
  void main() {
    float k = 0.0;
    if ( vWhat.x > 0.5 ) k = smoothstep( 0.16, 0.0, abs( length( vQ ) - 0.12 - 0.8 * sqrt( vPart ) ) ) * ( 1.0 - vPart ) * ( 1.0 - vPart ) * 0.4;
    else {
      float t = min( vPart * 1.25, 1.0 );
      for ( int i = 0; i < 7; i ++ ) {
        float a = fract( sin( float( i ) * 7.13 + vWhat.y * 41.0 ) * 91.7 ), b = fract( a * 37.3 ); vec2 to = vec2( ( a - 0.5 ) * ( 0.25 + 1.9 * t ), - 0.92 + ( 1.6 + 3.0 * b ) * t - ( 2.4 + 2.2 * b ) * t * t );
        k += smoothstep( 0.13, 0.0, length( ( vQ - to ) * vec2( 1.0, 0.45 ) ) ) * ( 0.4 + 0.6 * b );
      }
      // What it leaves hanging: a breath of spray.
      k = min( k, 1.0 ) * ( 1.0 - t * t ) * 0.42 + smoothstep( 0.8, 0.0, length( ( vQ + vec2( 0.0, 0.7 ) ) * vec2( 1.0, 1.6 ) ) ) * t * ( 1.0 - t ) * 0.35;
    }
    k *= vC.a * step( metres( gl_FragCoord.z ) - 0.06, behind() ); if ( k < 0.004 ) discard;
    gl_FragColor = vec4( vC.rgb * k, k );
  }`

/** What floats rather than falls. The words in capitals are filled in for each kind. */
const floats = (k: Kind) => /* glsl */ `${COMMON}
  varying float vTurn;
  void main() {
    float far = step( ${k.near.toFixed(3)}, aSeed.w ), rim, n = fract( aSeed.w * 71.3 ); vec3 box = vec3( ${k.box.map(v => v.toFixed(2)).join(', ')} ) * mix( 1.0, ${k.far.toFixed(2)}, far );
    vec3 go = ( ${k.go} ) * ( 0.7 + 0.6 * n ), base = aSeed.xyz * box + go * uClock; float s = uClock * ${k.sway[1].toFixed(2)} * ( 0.6 + 0.8 * n ) + aSeed.x * 40.0;
    vec3 p = around( base + vec3( sin( s ) + 0.4 * sin( s * 2.3 + 1.0 ), 0.35 * sin( s * 1.31 ), cos( s * 0.83 + aSeed.z * 9.0 ) ) * ${k.sway[0].toFixed(2)}, box, rim ); vQ = position.xy * 2.0; vTurn = s;
    ${k.lies ?? ''}
    if ( ${k.roof ? '! openAbove( p ) || ' : ''}p.y < uWater ) { gl_Position = AWAY; return; }
    vec4 at = viewMatrix * vec4( p, 1.0 ); float near = - at.z, size = mix( ${k.size[0]}, ${k.size[1]}, n * n ), seen = max( size, near * uPixel * 0.8 ), a = rim * size * size / ( seen * seen ) * smoothstep( ${k.close.toFixed(2)}, ${(k.close * 3).toFixed(2)}, near );
    vec3 d = ( p - cameraPosition ) / max( near, 0.1 ), X = vec3( 1.0, 0.0, 0.0 ), Y = vec3( 0.0, 1.0, 0.0 ), light = vec3( 0.0 );
    ${k.look}
    at.xyz += ( X * position.x + Y * position.y ) * seen * 2.0;
    vC = vec4( light, a ); if ( a < 0.004 ) { gl_Position = AWAY; return; }
    gl_Position = projectionMatrix * at;
  }`
const DOT = /* glsl */ `varying vec2 vQ; varying vec4 vC; varying float vTurn; ${DEEP}
  void main() { float r = dot( vQ, vQ ), k = vC.a * ( 1.0 - r ) * ( 1.0 - r * 0.6 ) * soft( 0.08 ); if ( k < 0.004 ) discard; gl_FragColor = vec4( vC.rgb * k, COVER * k ); }`
const LEAF = /* glsl */ `varying vec2 vQ; varying vec4 vC; varying float vTurn; ${DEEP}
  void main() {
    float w = 0.62 * pow( max( 1.0 - vQ.y * vQ.y, 0.0 ), 0.8 ) * ( 0.9 + 0.22 * vQ.y ), rib = smoothstep( 0.07, 0.0, abs( vQ.x ) ) + 0.35 * smoothstep( 0.12, 0.0, abs( fract( ( vQ.y - abs( vQ.x ) * 0.8 ) * 4.0 ) - 0.5 ) );
    float k = vC.a * smoothstep( w, w - 0.1, abs( vQ.x ) ) * soft( 0.03 ); if ( k < 0.01 ) discard;
    gl_FragColor = vec4( vC.rgb * ( 0.86 + 0.35 * rib ) * k, k );
  }`
/** Veils of dust that run low over the ground. */
const VEIL = /* glsl */ `varying vec2 vQ; varying vec4 vC; varying float vTurn; uniform sampler2D uNoise; ${DEEP}
  void main() {
    vec2 u = vQ * vec2( 0.22, 0.1 ) + vec2( vTurn * 0.11, vTurn * 0.013 ); float n = texture2D( uNoise, u ).r * 0.6 + texture2D( uNoise, u * 2.7 + 0.3 ).g * 0.4;
    float k = vC.a * smoothstep( 0.34, 0.85, n ) * smoothstep( 1.0, 0.2, vQ.x * vQ.x ) * smoothstep( 1.0, 0.0, vQ.y * vQ.y ) * soft( 1.6 ); if ( k < 0.004 ) discard;
    gl_FragColor = vec4( vC.rgb * k, k );
  }`

/** `near` of them live in `box`, the others in one `far` times as big. `go` is the way they drift, `sway` how far and how quickly they swing, `close` how near to the eye they may come. `lies` may put them somewhere else, `look` sets their light, and may change `a`, `seen`, `X` and `Y`. */
type Kind = { many: number; near: number; far: number; box: V3; go: string; sway: [number, number]; size: [string, string]; close: number; roof?: boolean; adds?: boolean; lies?: string; look: string; shape?: string }
/** Bright toward the sun, as small things in the air are. */
const GLINT = 'float glint = inSun( p ) * ( 0.25 + 2.6 * pow( max( dot( normalize( d ), uSun ), 0.0 ), 5.0 ) );'
const TUMBLE = 'float c1 = cos( s * 2.1 ), s1 = sin( s * 2.1 ), c2 = cos( s * 1.3 + n * 6.0 ), s2 = sin( s * 1.3 + n * 6.0 ); X = vec3( c1, s1 * s2, s1 * c2 ); Y = vec3( 0.0, c2, - s2 ); vec3 N = cross( X, Y );'
/** Veils run low over whatever they lie on, and one that would reach the eye (on a platform, on luggage) fades: it would hide a whole man thirty metres behind it. Those on roofs stay. */
const LOW = 'p.y = cameraPosition.y; p = struck( ( uRain * vec4( p, 1.0 ) ).xy ) + vec3( 0.0, 0.2, 0.0 );'
const FLAT = ' float over = p.y + size * 0.1 - cameraPosition.y; a *= max( smoothstep( 0.0, - 0.6, over ), smoothstep( 2.5, 5.0, over ) ); Y = ( mat3( viewMatrix ) * vec3( 0.0, 1.0, 0.0 ) ) * 0.1;'
const KINDS: Record<string, Kind> = {
  motes: { many: 1500, near: 0.5, far: 3, box: [4.5, 3.5, 4.5], go: 'uWind * 0.12 + vec3( 0.0, - 0.02, 0.0 )', sway: [0.25, 0.5], size: ['0.0012', '0.0034'], close: 0.3, adds: true, look: `${GLINT} light = uGlow * glint * 1.7 + lightAt( p ) * 0.3; a *= 0.55 + 0.45 * sin( s * 5.0 );` },
  snow: { many: 11000, near: 0.4, far: 3.2, box: [9, 7, 9], go: 'vec3( uWind.x * 1.6, - 1.35, uWind.z * 1.6 )', sway: [0.28, 1.1], size: ['0.007', '0.017'], close: 0.4, roof: true, look: 'light = lightAt( p ) * 1.25 + uGlow * inSun( p ) * 1.1; a *= 0.92;' },
  // Ice crystals that hang in cold still air: each flashes for a moment as it turns, most of them toward the sun.
  glitter: { many: 2600, near: 0.5, far: 3, box: [5, 4, 5], go: 'uWind * 0.3 + vec3( 0.0, - 0.14, 0.0 )', sway: [0.2, 0.7], size: ['0.0014', '0.0042'], close: 0.3, adds: true, roof: true, look: 'float spark = pow( max( 0.0, sin( s * 9.0 + n * 50.0 ) ), 10.0 ); light = uGlow * inSun( p ) * ( 0.35 + 9.0 * spark ) * ( 0.3 + 2.2 * pow( max( dot( normalize( d ), uSun ), 0.0 ), 3.0 ) ) + lightAt( p ) * ( 0.1 + spark );' },
  gale: { many: 12000, near: 0.35, far: 3, box: [10, 7, 10], go: 'vec3( uWind.x * 7.5, - 2.3, uWind.z * 7.5 )', sway: [0.4, 1.5], size: ['0.007', '0.017'], close: 0.45, roof: true, look: 'Y = mat3( viewMatrix ) * normalize( go - uEyeGo * 0.5 ) * 2.4; X = normalize( cross( Y, at.xyz ) + vec3( 1e-6 ) ) * 0.8; light = lightAt( p ) * 1.3 + uGlow * inSun( p ) * 0.9; a *= 0.75;' },
  drifts: { many: 70, near: 0, far: 1, box: [46, 40, 46], go: 'uWind * 7.0', sway: [0.3, 0.6], size: ['3.0', '6.5'], close: 1.2, shape: VEIL, lies: LOW, look: 'light = vec3( 0.86, 0.93, 1.0 ) * ( lightAt( p + vec3( 0.0, 0.6, 0.0 ) ) * 1.1 + uGlow * 0.4 * inSun( p + vec3( 0.0, 1.0, 0.0 ) ) ); a *= 0.34;' + FLAT },
  embers: { many: 1500, near: 0.45, far: 2.8, box: [8, 6, 8], go: 'vec3( uWind.x * 1.8, 0.75, uWind.z * 1.8 )', sway: [0.45, 1.5], size: ['0.0025', '0.0075'], close: 0.4, adds: true, look: 'float pulse = 0.55 + 0.45 * sin( s * 6.0 + n * 20.0 ); light = mix( vec3( 8.0, 1.2, 0.08 ), vec3( 12.0, 3.4, 0.35 ), n ) * pulse * ( 1.0 - hazeAt( p, cameraPosition ) );' },
  ash: { many: 1500, near: 0.5, far: 2.6, box: [8, 6, 8], go: 'vec3( uWind.x * 1.2, - 0.3, uWind.z * 1.2 )', sway: [0.3, 0.9], size: ['0.004', '0.012'], close: 0.4, roof: true, look: `${TUMBLE} light = ( lightAt( p ) + uGlow * inSun( p ) * 0.8 ) * 0.32; a *= 0.8;` },
  sand: { many: 3500, near: 0.5, far: 2.8, box: [7, 5, 7], go: 'uWind * 7.0 + vec3( 0.0, - 0.12, 0.0 )', sway: [0.25, 1.7], size: ['0.0015', '0.0045'], close: 0.4, look: `${GLINT} light = vec3( 1.0, 0.8, 0.58 ) * ( lightAt( p ) * 0.8 + uGlow * ( glint + inSun( p ) * 0.3 ) ); a *= 0.8;` },
  leaves: { many: 420, near: 0.35, far: 2.6, box: [10, 7, 10], go: 'vec3( uWind.x * 3.4, - 0.55, uWind.z * 3.4 )', sway: [0.6, 1.4], size: ['0.022', '0.045'], close: 0.5, roof: true, shape: LEAF, look: `${TUMBLE} vec3 lit = mix( vec3( 0.30, 0.34, 0.05 ), mix( vec3( 0.62, 0.30, 0.05 ), vec3( 0.42, 0.10, 0.04 ), step( 0.66, n ) ), step( 0.4, n ) ); float face = dot( normalize( N ), mat3( viewMatrix ) * uSun ); light = lit * ( lightAt( p ) * 1.1 + uGlow * inSun( p ) * ( 1.6 * abs( face ) + 0.9 * max( dot( normalize( d ), uSun ), 0.0 ) ) );` },
  veils: { many: 60, near: 0, far: 1, box: [46, 40, 46], go: 'uWind * 5.0', sway: [0.3, 0.6], size: ['3.0', '6.5'], close: 1.2, shape: VEIL, lies: LOW, look: 'light = vec3( 1.0, 0.84, 0.64 ) * ( lightAt( p + vec3( 0.0, 0.6, 0.0 ) ) * 0.8 + uGlow * 0.55 * inSun( p + vec3( 0.0, 1.0, 0.0 ) ) ); a *= 0.3;' + FLAT },
}
const PARTS: Record<Weather, string[]> = { clear: ['motes'], rain: [], snow: ['snow'], frost: ['motes', 'glitter'], blizzard: ['gale', 'drifts'], embers: ['embers', 'ash', 'motes'], dust: ['sand', 'veils'], leaves: ['leaves', 'motes'] }

export class Falls {
  readonly group = new THREE.Group()
  /** How much of it lands on the lens now, from 0 to 1. */
  drops = 0
  /** Whether the sky is open above the eye, 0 to 1, for how rain sounds. */
  open = 1
  private roof?: Roof; private trash: { dispose(): void }[] = []; private was = new THREE.Vector3(NaN); private all: { geo: THREE.InstancedBufferGeometry; many: number }[] = []

  constructor(private map: GameMap, private sun: THREE.DirectionalLight, still: THREE.Object3D[], scene: THREE.Scene, renderer: THREE.WebGLRenderer, noise: THREE.Texture) {
    const kind = map.weather ?? 'clear', gale = map.storm ? 1 : 0.55
    own.uFall.value.set(1.9 * gale, -9.5, 1.1 * gale); own.uWater.value = map.water ?? -99
    if (kind !== 'clear') { this.roof = new Roof(map, kind === 'rain' ? own.uFall.value : new THREE.Vector3(0.0001, -1, 0), still, scene, renderer); this.trash.push(this.roof) }
    if (kind === 'rain') { this.add(8000, RAIN, LINE, {}); this.add(3600, SPLASH, CROWN, {}, true) }
    for (const name of PARTS[kind]) { const k = KINDS[name]; this.add(k.many, floats(k), (k.shape ?? DOT).replace('COVER', k.adds ? '0.0' : '1.0'), k.shape === VEIL ? { uNoise: { value: noise } } : {}) }
  }
  private add(many: number, vertexShader: string, fragmentShader: string, more: Many, two = false) {
    const geo = new THREE.InstancedBufferGeometry(), at = [-0.5, -0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0], i = [0, 1, 2, 2, 1, 3], seed = new Float32Array(Math.ceil(many * MOST) * 4)
    let n = 20077; for (let k = 0; k < seed.length; k++) seed[k] = (n = (n * 16807) % 2147483647) / 2147483647
    geo.setAttribute('position', new THREE.Float32BufferAttribute(two ? [...at, ...at] : at, 3)); geo.setIndex(two ? [...i, ...i.map(v => v + 4)] : i)
    if (two) geo.setAttribute('aFlat', new THREE.Float32BufferAttribute([0, 0, 0, 0, 1, 1, 1, 1], 1))
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...airUniforms, ...roofs, ...own, ...more }, vertexShader, fragmentShader })
    const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.layers.set(AIRY)
    this.group.add(mesh); this.trash.push(geo, mat); this.all.push({ geo, many })
  }
  /** `amount` of it is drawn, up to `MOST`. `tall` is how many pixels high the picture is. */
  update(dt: number, cam: THREE.PerspectiveCamera, amount: number, tall: number) {
    const at = cam.position, shadow = this.sun.shadow
    own.uClock.value = (own.uClock.value + dt) % 7200
    own.uPixel.value = (2 * Math.tan((cam.fov * Math.PI) / 360)) / tall
    own.uShadow.value = shadow.map?.depthTexture ?? NO_SUN; own.uToSun.value.copy(shadow.matrix)
    for (const a of this.all) a.geo.instanceCount = Math.round(a.many * amount)
    // How fast the eye goes tilts the rain. A jump to another place does not count.
    const go = own.uEyeGo.value; this.was.sub(at).divideScalar(-Math.max(dt, 0.001)); if (!(this.was.lengthSq() < 900)) this.was.set(0, 0, 0)
    go.lerp(this.was, 1 - Math.exp(-dt * 14)); this.was.copy(at)
    if (!this.roof) return
    const free = this.roof.open(at), up = -cam.matrixWorld.elements[9]
    this.open += ((free ? 1 : 0) - this.open) * (1 - Math.exp(-dt * 4))
    if (this.map.weather !== 'rain') return
    const want = free ? Math.min(1, Math.max(0, 0.2 + up * 1.4)) : 0
    this.drops += (want - this.drops) * (1 - Math.exp(-dt * (want > this.drops ? 1.6 : 0.5)))
  }
  dispose() { own.uShadow.value = NO_SUN; for (const t of this.trash) t.dispose() }
}
