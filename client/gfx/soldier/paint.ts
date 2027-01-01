/** How soldiers look: skin, cloth in any colour and camouflage, their badges, their side's colour and where they have been hit. One shader for all of it, so one soldier is one thing to draw. */
import * as THREE from 'three'
import type { Look } from '../../../shared/look.ts'
import { CALM, eyes } from '../air.ts'
import { lit } from '../materials.ts'
import { DYES, LIGHT, lum, OURS, THEIRS } from '../sides.ts'
import { LAYERS, sheets } from './sheets.ts'
import { asset } from '../../file.ts'
import { ask } from '../../helper.ts'
import { FIELD, PATTERNS } from '../../helper/patterns.ts'

/** What a corner is made of, as tools/soldiers/common.py writes it. */
export const SKIN = 1, METAL = 2, TEAM = 4, LAMP = 8, EYE = 16, KNIT = 32, HAIR = 64, HITS = 4
/** The sheet of the visor helmet: nothing on it is woven. */
const HARD = 9
const camos = { value: new THREE.DataArrayTexture(new Uint8Array(PATTERNS * 4).fill(0), 1, 1, PATTERNS) }
/** The patterns' outlines, three to a pattern. Taken apart once, in the helper. */
export const camo = (async () => {
  const out = await ask('camo', asset('/soldiers/camo.webp'))
  const t = new THREE.DataArrayTexture(out, FIELD, FIELD, PATTERNS)
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true
  camos.value.dispose(); camos.value = t
})()

/** Three more colours for each pattern, all made from the cloth's own: how far toward its companion, how strong, how light. */
const TINTS: [number, number, number][][] = [
  [[0, 1, 1], [0, 1, 1], [0, 1, 1]],
  [[1, 1, 0.55], [0.3, 0.8, 0.16], [0.5, 0.8, 1.75]],
  [[0.3, 0.9, 0.45], [0, 0.6, 1.8], [0.2, 0.8, 0.18]],
  [[0.5, 1, 0.48], [0, 0.6, 0.11], [0.3, 0.9, 1.5]],
  [[1, 1, 0.55], [0.2, 0.9, 0.26], [0.4, 0.75, 1.7]],
  [[1, 1.05, 0.5], [0.2, 0.9, 0.14], [0.6, 0.9, 1.6]],
  [[0.8, 1, 0.45], [0, 0.8, 0.17], [0.5, 0.9, 1.65]],
  [[0, 0.9, 1.6], [0, 1, 0.42], [0, 0.9, 1.6]],
  [[0, 0.9, 0.5], [0.4, 0.8, 1.5], [0, 0.7, 0.2]],
]
/** Greens go with brown, sand and brown with olive. Blues, greys and the loud ones keep to themselves. */
const companion = (h: number) => h < 0.15 && h > 0.03 ? h + 0.09 : h >= 0.15 && h < 0.45 ? 0.085 : h
const hsl = { h: 0, s: 0, l: 0 }
function tints(cloth: THREE.Color, pattern: number) {
  return TINTS[pattern].map(([turn, strong, light]) => {
    const c = cloth.clone(); c.getHSL(hsl); c.setHSL(hsl.h + (companion(hsl.h) - hsl.h) * turn, Math.min(1, hsl.s * strong), Math.min(0.92, hsl.l))
    return c.multiplyScalar(light)
  })
}

const deep = new THREE.Color()
/** How much of the other side's colour is in a colour, 0 to 1. */
function strange(c: THREE.Color, side: number) { const l = Math.max(lum(c), 1e-4), o = DYES[1 - side], [r, g, b] = [o.r - 1, o.g - 1, o.b - 1]; return THREE.MathUtils.smoothstep(((c.r / l - 1) * r + (c.g / l - 1) * g + (c.b / l - 1) * b) / (r * r + g * g + b * b), 0.35, 1.1) }
/** Leans a colour toward the side's, by `k`, and nearly all the way if it is the other side's. It stays as light as it is. */
const lean = (c: THREE.Color, side: number, k: number) => c.lerp(deep.copy(DYES[side]).multiplyScalar(lum(c)), Math.max(k, strange(c, side) * 0.8))
/** In a match the armour is in the side's colour, as light or dark as the player chose it. Cloth and gear keep their own, unless that is the other side's; cloth is never nearly black or white either. That is what one sees first from far away. */
function sided(look: Look, side: number) {
  const cloth = new THREE.Color(look.cloth), vest = new THREE.Color(look.vest), gear = new THREE.Color(look.gear)
  if (side < 0) return { cloth, vest, gear, near: vest }
  // Dark yellow is olive and dark orange brown, so those and white are worn lighter.
  const at = side ? THEIRS : OURS, light = vest.getHSL(hsl).l; at.getHSL(hsl)
  vest.setHSL(hsl.h, 0.75 * (Math.max(at.r, at.g, at.b) - Math.min(at.r, at.g, at.b)), (0.08 + 0.08 * Math.min(1, light * 1.5)) * (1 + 1.4 * at.r * at.g))
  // Close by it is a deep shade of the same: dyed webbing, not a bright plastic toy. The hue stays pure, or red on sand would be brown and blue on olive grey, and nobody would know whose it is.
  vest.getHSL(hsl); const near = new THREE.Color().setHSL(hsl.h, hsl.s * 0.9, hsl.l * 0.6)
  const l = lum(cloth); lean(cloth, side, 0.15).multiplyScalar(Math.min(0.08, Math.max(0.02, l)) / Math.max(l, 1e-4)); lean(gear, side, 0)
  return { cloth, vest, gear, near }
}

const VERTEX = /* glsl */ `#include <common>
  attribute vec2 cuv; attribute vec4 kind;
  varying vec2 vSheet, vCut, vMarks; varying vec3 vBody; flat varying ivec2 vKind; flat varying float vCalm, vFar, vEdge, vOwn; uniform float uLight; ${CALM}`
const FRAGMENT = /* glsl */ `#include <common>
  varying vec2 vSheet, vCut, vMarks; varying vec3 vBody; flat varying ivec2 vKind; flat varying float vCalm, vFar, vEdge, vOwn; uniform float uSided; uniform vec3 uDye;
  uniform highp sampler2DArray uColour, uSlope, uWhat, uCamos; uniform sampler2D uBadge;
  uniform vec3 uCloth, uVest, uVestNear, uGear, uSkin, uTone, uTeam, uTints[ 3 ]; uniform vec4 uHits[ ${HITS} ]; uniform int uCamo; uniform float uWet, uFlash, uRim, uBare, uLive;
  /** The pattern's outlines are kept as distances, so its edges stay sharp however close one looks. */
  vec3 dyed( vec2 m ) {
    if ( uCamo == 0 ) return uCloth;
    vec2 p = m * ( uCamo == 5 ? 1.7 : uCamo == 8 ? 1.5 : 1.15 );
    if ( uCamo == 2 ) { vec2 c = p * 96.0, f = floor( c + 0.5 ); p = ( f - 0.5 + clamp( ( c + 0.5 - f ) / max( fwidth( c ), 1e-4 ) , -0.5, 0.5 ) + 0.5 ) / 96.0; }
    vec3 f = texture( uCamos, vec3( p, float( uCamo - 1 ) ) ).rgb, w = clamp( ( f - 0.5 ) / max( fwidth( f ), vec3( 0.012 ) ) + 0.5, 0.0, 1.0 );
    return mix( mix( mix( uCloth, uTints[ 0 ], w.r ), uTints[ 1 ], w.g ), uTints[ 2 ], w.b );
  }
  float grain( vec2 p ) { return texture( uCamos, vec3( p, 4.0 ) ).r; }`
const COLOUR = /* glsl */ `
  int type = vKind.y; bool badge = vKind.x == 255; vec3 spot = vec3( vSheet, float( min( vKind.x, ${LAYERS - 1} ) ) );
  vec4 what = texture( uWhat, spot ); vec3 ink = texture2D( uBadge, vSheet ).rgb, raw = texture( uColour, spot ).rgb;
  vec3 bright = max( uTeam / max( max( uTeam.r, uTeam.g ), uTeam.b ), 0.02 );
  if ( ( type & ${SKIN} ) != 0 && vKind.x < 4 ) raw *= uSkin;
  if ( badge ) { raw = ink; what = vec4( 0.0, 0.0, 0.0, 0.78 ); }
  if ( uBare > 0.5 ) { raw = ( type & ${SKIN} ) != 0 ? uTone : vec3( 0.3 ); what = ( type & ${SKIN} ) != 0 ? vec4( 0.0, 0.0, 0.0, 0.6 ) : vec4( 1.0, 0.0, 0.0, 0.8 ); }
  vec3 dye = dyed( vCut );
  raw = raw * ( 1.0 - min( what.r + what.g + what.b, 1.0 ) ) + raw * 2.0 * ( dye * what.r + mix( uVest, uVestNear, vOwn ) * what.g + uGear * what.b );
  if ( ( type & ${TEAM} ) != 0 ) raw *= bright * 1.6;
  // Knitted: rows of stitches, two legs to each. "knit" is their slope, across and along.
  vec2 knit = vec2( 0.0 );
  if ( ( type & ${KNIT} ) != 0 ) {
    vec2 k = vCut * 312.5; float near = 1.0 - smoothstep( 0.22, 0.6, max( fwidth( k.x ), fwidth( k.y ) ) );
    if ( near > 0.0 ) {
      float x = fract( k.x ) - 0.5, leg = abs( x ) * 2.0, y = k.y * 1.25 + leg * 0.62, along = sin( y * 6.2832 );
      knit = near * vec2( - cos( leg * 3.1416 ) * sign( x ), along * 0.8 );
      raw *= mix( 1.0, ( 0.6 + 0.62 * sin( leg * 3.1416 ) ) * ( 0.86 + 0.14 * cos( y * 6.2832 ) ), near * 0.8 );
    }
  }
  // The band on each upper arm: the team's colour between two dark seams, with a line of light.
  float down = vMarks.x * 0.3, soft = max( fwidth( down ), 0.0004 ), in0 = clamp( ( 0.0265 - abs( down - 0.2 ) ) / soft + 0.5, 0.0, 1.0 ), in1 = clamp( ( 0.0235 - abs( down - 0.2 ) ) / soft + 0.5, 0.0, 1.0 ), line = clamp( ( 0.0042 - abs( down - 0.2 ) ) / soft + 0.5, 0.0, 1.0 );
  if ( down < 0.05 || badge ) { in0 = 0.0; in1 = 0.0; line = 0.0; }
  float folds = dot( raw, vec3( 0.333 ) ) / max( dot( dye, vec3( 0.333 ) ), 0.02 );
  raw = mix( raw, mix( vec3( 0.02 ), bright * 0.62, in1 ) * clamp( folds, 0.45, 1.3 ), in0 );
  // Dust from the ground up.
  float speck = grain( vCut * 3.1 ), low = 1.0 - smoothstep( 0.02, 0.42, vBody.y );
  if ( ! badge ) raw = mix( raw, vec3( 0.2, 0.165, 0.12 ) * ( 0.75 + speck * 0.5 ), low * ( 0.18 + 0.4 * speck ) * 0.75 );
  // From afar cloth and gear take on more of the side's colour, light and dark as they are. "vFar" goes by how large they are in the picture: a sight brings them near.
  if ( uSided > 0.5 ) raw = mix( raw, uDye * dot( raw, vec3( 0.25, 0.65, 0.1 ) ), mix( ( type & ${SKIN} ) != 0 ? 0.0 : 0.05, 0.4, vFar ) );
  // Where they were hit, and all over once there is a lot of it.
  float blood = uWet * smoothstep( 0.62 - uWet * 0.3, 0.72, grain( vBody.xy * 1.7 + vBody.zz ) ) * 0.7;
  for ( int i = 0; i < ${HITS}; i ++ ) {
    vec4 h = uHits[ i ]; if ( h.w <= 0.0 ) continue;
    vec3 d = vBody - h.xyz; d.y *= d.y < 0.0 ? 0.55 : 1.15; float r = length( d ) / h.w + ( grain( vCut * 4.7 ) - 0.5 ) * 0.7 + ( speck - 0.5 ) * 0.35;
    blood = max( blood, 1.0 - smoothstep( 0.62, 0.8, r ) );
  }
  raw = mix( raw, vec3( 0.082, 0.002, 0.0015 ) * ( 0.55 + 0.45 * speck ), blood * 0.93 );
  diffuseColor.rgb = raw;`
const NORMAL = /* glsl */ `
  { vec2 s = texture( uSlope, spot ).xy * 2.0 - 1.0; float held = badge || uBare > 0.5 ? 0.0 : ( type & ${EYE} ) != 0 ? 0.3 : 1.0; s *= held * 1.15;
    // Threads, and the thicker ones among them. They fade before they would shimmer.
    vec2 m = vCut * 1000.0; float seen = 1.0 - smoothstep( 0.25, 0.9, fwidth( m.x ) + fwidth( m.y ) );
    s += knit * 0.3;
    if ( seen > 0.0 && vKind.x != ${HARD} && ( type & ${SKIN | EYE | METAL | KNIT} ) == 0 ) s += ( vec2( cos( m.x * 5.2 ), cos( m.y * 5.2 ) ) * 0.2 + vec2( step( 0.9, fract( m.x / 6.0 ) ), step( 0.9, fract( m.y / 6.0 ) ) ) * 0.12 * what.r ) * seen * ( badge ? 1.4 : what.r + what.g * 1.3 + what.b * 0.5 );
    // Seams and folds lie deeper than what is round them, and dirt and shade collect there. Only close by, and by the true distance, not the one through a sight: in a fight nothing may make a side's colour darker.
    diffuseColor.rgb *= 1.0 - held * ( ( type & ${SKIN | EYE} ) != 0 ? 0.0 : 0.42 * max( vOwn, 1.0 - uSided ) ) * smoothstep( 0.12, 0.75, length( texture( uSlope, spot ).xy * 2.0 - 1.0 ) );
    s *= 1.0 - blood * 0.5;
    vec3 q0 = dFdx( - vViewPosition ), q1 = dFdy( - vViewPosition ), a = cross( q1, normal ), b = cross( normal, q0 ); vec2 u0 = dFdx( vSheet ), u1 = dFdy( vSheet );
    vec3 T = a * u0.x + b * u1.x, B = a * u0.y + b * u1.y; float l = max( dot( T, T ), dot( B, B ) );
    if ( l > 0.0 ) normal = normalize( ( T * s.x - B * s.y ) * inversesqrt( l ) * faceDirection + normal * sqrt( max( 0.04, 1.0 - dot( s, s ) ) ) ); }`
const GLOW = /* glsl */ `
  { float edge = 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) );
    // Friend or foe has to be seen at once, in the shade as well: as if a lamp of the side's colour stood behind them, up on the right. More of it from afar, and a little more light on all of them than the place gives. It stays at the edge, and close by there is none: they are people in cloth and not made of light.
    vec3 body = normalize( vNormal ); float side = 1.0 - saturate( dot( body, normalize( vViewPosition ) ) ), from = 0.25 + 0.75 * saturate( dot( body, vec3( 0.45, 0.8, -0.4 ) ) * 1.2 + 0.25 ), up = 0.4 + 0.6 * saturate( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).y * normal.y + 0.4 );
    if ( uSided > 0.5 ) totalEmissiveRadiance += vCalm * uLive * ( uTeam * ( pow( side, mix( 5.0, 3.2, vFar ) ) * from * vEdge ) + diffuseColor.rgb * 0.4 * up );
    else totalEmissiveRadiance += uTeam * uRim * 0.1 * edge * edge * edge * up;
    totalEmissiveRadiance += uTeam * uLive * ( line * 0.55 + ( ( type & ${LAMP} ) != 0 ? 1.6 : 0.0 ) ) 
      // A hit runs over the edges. All in white they would be a ghost for as long as one keeps hitting them.
      + vCalm * uFlash * vec3( 1.0, 0.72, 0.5 ) * ( 0.02 + side * side * side * 0.9 ); }`

/** What one soldier's shader is told. */
const fresh = () => ({
  uCloth: { value: new THREE.Color() }, uVest: { value: new THREE.Color() }, uVestNear: { value: new THREE.Color() }, uGear: { value: new THREE.Color() }, uSkin: { value: new THREE.Color(1, 1, 1) }, uTone: { value: new THREE.Color(0.3, 0.2, 0.15) }, uTints: { value: [new THREE.Color(), new THREE.Color(), new THREE.Color()] }, uCamo: { value: 0 },
  uTeam: { value: new THREE.Color(0.35, 1.6, 4) }, uRim: { value: 0.1 }, uHits: { value: Array.from({ length: HITS }, () => new THREE.Vector4(0, 0, 0, 0)) }, uWet: { value: 0 }, uFlash: { value: 0 }, uBare: { value: 1 }, uLive: { value: 1 }, uSided: { value: 0 }, uDye: { value: new THREE.Color() }, uBadge: { value: null as THREE.Texture | null },
})
export type Paint = THREE.MeshStandardMaterial & { own: ReturnType<typeof fresh>; 
  /** `side` is 0 for ours, 1 for theirs, -1 for a soldier who is only looked at and wears just what was chosen. */
  wear(look: Look, side: number): void
}
export function paint(): Paint {
  const own = fresh(), m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }) as Paint
  m.own = own
  m.wear = (look, side) => { const { cloth, vest, gear, near } = sided(look, side); own.uCloth.value.copy(cloth); own.uVest.value.copy(vest); own.uVestNear.value.copy(near); own.uGear.value.copy(gear); own.uCamo.value = look.camo; own.uTints.value = tints(cloth, look.camo); own.uSided.value = side < 0 ? 0 : 1; own.uDye.value.copy(DYES[Math.max(0, side)]) }
  return lit(m, false, {
    key: 'soldier', uniforms: { ...own, ...eyes, uLight: LIGHT, uColour: { value: sheets.colour }, uSlope: { value: sheets.slope }, uWhat: { value: sheets.what }, uCamos: camos },
    vertex: [['#include <common>', VERTEX], ['#include <uv_vertex>', `#include <uv_vertex>\nvSheet = uv; vCut = cuv * ${(32767 / 8000).toFixed(5)}; vBody = position; vKind = ivec2( kind.xy + 0.5 ); vMarks = kind.zw / 255.0; vCalm = calm() / uEyesAt;`], ['#include <project_vertex>', `#include <project_vertex>\nfloat off = length( mvPosition.xyz ) * 1.78 / projectionMatrix[ 1 ][ 1 ]; vFar = smoothstep( 4.0, 34.0, off ); vOwn = 1.0 - smoothstep( 3.0, 7.0, length( mvPosition.xyz ) ); vEdge = uLight * mix( 0.5, 1.5, vFar ) * smoothstep( 3.0, 8.0, off );`]],
    fragment: [['#include <common>', FRAGMENT], ['#include <map_fragment>', COLOUR],
      ['#include <roughnessmap_fragment>', `float roughnessFactor = ( type & ${EYE} ) != 0 ? 0.12 : mix( what.a, 0.3, blood * 0.8 );`],
      ['#include <metalnessmap_fragment>', `float metalnessFactor = ( type & ${METAL} ) != 0 ? 0.75 : 0.0;`],
      ['#include <normal_fragment_maps>', NORMAL], ['#include <emissivemap_fragment>', GLOW],
      // Of the haze in front of them only a third is drawn: the place may be hidden by it, people may not.
      ['gl_FragColor.rgb = hazed( gl_FragColor.rgb, vWorld, cameraPosition );', 'gl_FragColor.rgb = mix( hazed( gl_FragColor.rgb, vWorld, cameraPosition ), gl_FragColor.rgb, 0.7 * uSided );'],
      ['#include <aomap_fragment>', `reflectedLight.indirectDiffuse *= vMarks.y;\n// Woven things do not mirror the sky at their edges the way plastic does.\nreflectedLight.indirectSpecular *= vMarks.y * ( ( type & ${SKIN | EYE | METAL} ) != 0 || vKind.x == ${HARD} ? 1.0 : 0.35 );`]],
  }) as Paint
}
