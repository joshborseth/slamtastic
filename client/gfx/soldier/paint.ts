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
/** The sheet of the visor helmet: nothing on it is woven but the packs that share it. */
const HARD = 9
/** What a piece of kit is, as tools/soldiers/shade.py tells them apart: it goes for what is dyed like the vest. */
const POUCH = 1, SHOULDER = 2, BACK = 3, SHELL = 4, PACK = 5
const camos = { value: new THREE.DataArrayTexture(new Uint8Array(PATTERNS * 4).fill(0), 1, 1, PATTERNS) }
/** The patterns' outlines, three to a pattern. Taken apart once, in the helper. */
export const camo = (async () => {
  const out = await ask('camo', asset('/soldiers/camo.webp'))
  const t = new THREE.DataArrayTexture(out, FIELD, FIELD, PATTERNS)
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true
  camos.value.dispose(); camos.value = t
})()

const deep = new THREE.Color()
/** The film of every place draws light and dark, and with them the colours, further apart by a third and more: an olive would come out lime, and skin orange. So colours go in paler than they are meant. */
const PALE = 0.74, pale = (c: THREE.Color) => c.lerp(deep.setScalar(lum(c)), 1 - PALE)
/** Three more colours for each pattern, all made from the cloth's own: how far toward its companion, how strong, how light. For the same reason light and dark are brought closer. */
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
    return c.multiplyScalar(light ** 0.68)
  })
}

/** How much of the other side's colour is in a colour, 0 to 1. */
function strange(c: THREE.Color, side: number) { const l = Math.max(lum(c), 1e-4), o = DYES[1 - side], [r, g, b] = [o.r - 1, o.g - 1, o.b - 1]; return THREE.MathUtils.smoothstep(((c.r / l - 1) * r + (c.g / l - 1) * g + (c.b / l - 1) * b) / (r * r + g * g + b * b), 0.35, 1.1) }
/** Leans a colour toward the side's, by `k`, and nearly all the way if it is the other side's. It stays as light as it is. */
const lean = (c: THREE.Color, side: number, k: number) => c.lerp(deep.copy(DYES[side]).multiplyScalar(lum(c)), Math.max(k, strange(c, side) * 0.8))
const bound = (c: THREE.Color, low: number, high: number) => { const l = lum(c); return c.multiplyScalar(Math.min(high, Math.max(low, l)) / Math.max(l, 1e-4)) }
/** What somebody wears. In a match the carrier is a dark shade of the side's colour and the pads on the shoulders are the pure one, as light or dark as the player chose the vest; pouches, belts and straps are webbing in the vest's own colour. Cloth and gear keep theirs, unless that is the other side's; cloth is never nearly black or white either. */
function sided(look: Look, side: number) {
  const cloth = pale(new THREE.Color(look.cloth)), vest = pale(new THREE.Color(look.vest)), gear = pale(new THREE.Color(look.gear)), pouch = vest.clone().multiplyScalar(0.82), near = new THREE.Color(), pad = new THREE.Color()
  if (side < 0) { near.copy(vest); pad.copy(pouch) } else {
    // Dark yellow is olive and dark orange brown, so those and white are worn lighter.
    const at = side ? THEIRS : OURS, light = Math.min(1, vest.getHSL(hsl).l * 1.5), much = (0.08 + 0.08 * light) * (1 + 1.4 * at.r * at.g), strong = Math.max(at.r, at.g, at.b) - Math.min(at.r, at.g, at.b); at.getHSL(hsl)
    // The hue stays pure, or red on sand would be brown and blue on olive grey, and nobody would know whose it is. From afar it is lighter and stronger than it is close by.
    vest.setHSL(hsl.h, Math.min(1, 1.12 * strong), much * 0.76); near.setHSL(hsl.h, 0.56 * strong, much * 0.42); pad.setHSL(hsl.h, 0.66 * strong, much * 0.78)
    bound(lean(cloth, side, 0.15), 0.02, 0.08); bound(lean(pouch, side, 0.1), 0.014, 0.07); lean(gear, side, 0)
  }
  // Boots go with the trousers, in leather or suede: darker than both.
  const boot = bound(gear.clone().lerp(cloth, 0.45).multiplyScalar(0.6), 0.012, 0.055)
  return { cloth, vest, gear, near, pouch, pad, boot }
}
/** Where on the cloth somebody's dirt, wear and pattern begin. Two who wear the same are not alike. */
function lot(look: Look, out: THREE.Vector2) { let n = 7; for (const c of `${look.face} ${look.cloth} ${look.vest} ${look.kit} ${look.patch} ${look.tag} ${look.head} ${look.build}`) n = (n * 31 + c.charCodeAt(0)) % 65521; return out.set((n % 251) / 251, (n % 241) / 241) }

const VERTEX = /* glsl */ `#include <common>
  attribute vec2 cuv; attribute vec4 kind;
  varying vec2 vSheet, vCut, vMarks; varying vec3 vBody; flat varying ivec3 vKind; flat varying float vCalm, vFar, vEdge, vOwn; uniform float uLight; uniform vec2 uLot; ${CALM}`
const FRAGMENT = /* glsl */ `#include <common>
  const vec3 GRAIN = vec3( 0.432, 0.303, 0.24 ); const float BAND = 1.768;
  varying vec2 vSheet, vCut, vMarks; varying vec3 vBody; flat varying ivec3 vKind; flat varying float vCalm, vFar, vEdge, vOwn; uniform float uSided; uniform vec3 uDye;
  uniform highp sampler2DArray uColour, uSlope, uWhat, uCamos; uniform sampler2D uBadge;
  uniform vec3 uCloth, uVest, uVestNear, uGear, uPouch, uPad, uBoot, uSkin, uTone, uTeam, uTints[ 3 ]; uniform vec4 uHits[ ${HITS} ]; uniform int uCamo; uniform float uWet, uFlash, uRim, uBare, uLive;
  /** The pattern's outlines are kept as distances, so its edges stay sharp however close one looks. */
  vec3 dyed( vec2 m ) {
    if ( uCamo == 0 ) return uCloth;
    vec2 p = m * ( uCamo == 5 ? 2.5 : uCamo == 8 ? 2.2 : 1.7 );
    if ( uCamo == 2 ) { vec2 c = p * 96.0, f = floor( c + 0.5 ); p = ( f - 0.5 + clamp( ( c + 0.5 - f ) / max( fwidth( c ), 1e-4 ) , -0.5, 0.5 ) + 0.5 ) / 96.0; }
    vec3 f = texture( uCamos, vec3( p, float( uCamo - 1 ) ) ).rgb, w = clamp( ( f - 0.5 ) / max( fwidth( f ), vec3( 0.012 ) ) + 0.5, 0.0, 1.0 );
    return mix( mix( mix( uCloth, uTints[ 0 ], w.r ), uTints[ 1 ], w.g ), uTints[ 2 ], w.b );
  }
  float grain( vec2 p ) { return texture( uCamos, vec3( p, 4.0 ) ).r; }
  /** Three grains of the same size that know nothing of each other, each about 0. */
  vec3 grains( vec2 p ) { return texture( uCamos, vec3( p, 4.0 ) ).rgb - GRAIN; }
  float light( vec3 c ) { return dot( c, vec3( 0.25, 0.65, 0.1 ) ); }`
const COLOUR = /* glsl */ `
  int type = vKind.y, piece = vKind.z; bool badge = vKind.x == 255, skin = ( type & ${SKIN} ) != 0 && ! badge, eye = ( type & ${EYE} ) != 0, hard = vKind.x == ${HARD} && piece != ${PACK}; vec3 spot = vec3( vSheet, float( min( vKind.x, ${LAYERS - 1} ) ) );
  vec4 what = texture( uWhat, spot ); vec3 ink = texture2D( uBadge, vSheet ).rgb, raw = texture( uColour, spot ).rgb;
  vec3 bright = max( uTeam / max( max( uTeam.r, uTeam.g ), uTeam.b ), 0.02 );
  if ( skin && vKind.x < 4 ) raw *= uSkin;
  // See PALE: skin as it was photographed comes out of the film orange.
  if ( skin ) { float l = light( raw ); raw = mix( vec3( l ), raw, 0.72 ) * max( 0.95 - 0.8 * l, 0.58 ); }
  if ( badge ) { raw = ink * 0.8; what = vec4( 0.0, 0.0, 0.0, 0.78 ); }
  if ( uBare > 0.5 ) { raw = skin ? uTone : vec3( 0.3 ); what = skin ? vec4( 0.0, 0.0, 0.0, 0.6 ) : vec4( 1.0, 0.0, 0.0, 0.8 ); }
  // Where something is dyed, its picture holds the shade in green, and in what there is more of red and blue how rubbed and how dusty it is: tools/soldiers/shade.py.
  float dyedHere = min( what.r + what.g + what.b, 1.0 ), shade = raw.g * ( piece == ${PACK} ? 2.5 : 1.0 ); vec2 used = dyedHere * clamp( ( raw.rb - raw.g ) / ( 1.02 - raw.g ) * 1.35, 0.0, 1.0 );
  // A hand's breadth, a finger's breadth, and threads that run along the cloth.
  vec3 wide = grains( vCut * vec2( 1.1, 0.75 ) + 0.37 ), fine = grains( vCut * 3.1 ), slub = grains( vCut * vec2( 31.0, 8.3 ) );
  vec3 dye = dyed( vCut ), vest = piece == ${SHOULDER} ? mix( uVest * 1.45, uPad, vOwn ) : mix( uVest, uVestNear, vOwn );
  // Pouches and straps are webbing of no side. From farther off those on the chest take on a deep shade of it, or there would be too little left to tell a side by; belts and pads never do.
  float far = 1.0 - vOwn, mark = 1.0;
  if ( piece == ${POUCH} ) { mark = far * 0.94 * smoothstep( 1.0, 1.06, vBody.y ); vest = mix( uPouch, uVest * 0.7, mark ); }
  mark *= what.g * uSided;
  raw = raw * ( 1.0 - dyedHere ) + shade * 2.0 * ( dye * what.r + vest * what.g + ( vBody.y < 0.3 ? uBoot : uGear ) * what.b );
  // Steel: buckles, magazines, clasps. In the kit's sheets nothing but that is smoother than hard plastic.
  float steel = ( vKind.x == 2 || vKind.x == 8 ) && ! badge ? ( 1.0 - dyedHere ) * smoothstep( 0.485, 0.44, what.a ) : 0.0;
  raw *= 1.0 - 0.5 * steel;
  // Nothing takes dye evenly or keeps it for long: paler where it was in the sun and the wash, browner where it was handled. By light and dark more than by hue, or it would eat up the side's colour.
  raw *= 1.0 + dyedHere * clamp( wide.r * 0.44 + fine.g * 0.17 + slub.r * 0.13, -0.4, 0.45 );
  raw *= 1.0 + dyedHere * ( wide.b + fine.b ) * vec3( 0.09, 0.03, -0.09 );
  // Threads over and under, thick ones in webbing and thin ones in cloth, for as long as the eye can tell them apart.
  vec2 web = vCut * ( what.r > 0.5 ? 590.0 : 385.0 ); float told = dyedHere * ( 1.0 - smoothstep( 0.3, 0.75, max( fwidth( web.x ), fwidth( web.y ) ) ) );
  if ( told > 0.0 && ( type & ${KNIT} ) == 0 && what.a > 0.68 ) { vec2 in_ = fract( web ) - 0.5, id = floor( web ); if ( mod( id.x + id.y, 2.0 ) < 0.5 ) in_ = in_.yx; raw *= mix( 1.0, 0.6 + 0.62 * cos( in_.x * 3.0 ) * ( 1.0 - 1.6 * in_.y * in_.y ), told * ( what.r > 0.5 ? 0.4 : 0.7 ) ); }
  // Rubbed edges: the dye has gone and the fibre shows. Dust lies in what is deep.
  used.y *= 0.5 + 1.2 * clamp( 0.5 + fine.r + wide.g, 0.0, 1.0 );
  raw = mix( raw, mix( vec3( light( raw ) ), raw, piece == ${POUCH} ? 0.55 : 0.8 ) * 1.75 + 0.011, used.x * 0.62 );
  raw = mix( raw, vec3( 0.105, 0.09, 0.068 ), used.y * ( piece == ${POUCH} || what.r > 0.5 ? 0.34 : 0.2 ) );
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
  // The band on each upper arm: the team's colour between two dark seams, with a line of light. All of these are a little wider on somebody farther off.
  // Strips in the side's pure colour where a soldier wears them: round the helmet, and across the back.
  float strip = 0.0, hem = max( fwidth( vBody.y ), 0.0004 );
  if ( piece == ${SHELL} && ( vKind.x == 8 || vKind.x == ${LAYERS - 1} ) ) strip = clamp( ( 0.0105 + 0.007 * far - abs( vBody.y - BAND ) ) / hem + 0.5, 0.0, 1.0 );
  else if ( piece == ${BACK} ) strip = clamp( ( 0.024 + 0.016 * far - abs( vBody.y - 1.37 ) ) / hem + 0.5, 0.0, 1.0 ) * clamp( ( 0.105 - abs( vBody.x ) ) / hem + 0.5, 0.0, 1.0 );
  if ( strip > 0.0 && uSided > 0.5 ) raw = mix( raw, mix( uPad * 1.7, uVest * 2.2, far ) * clamp( shade * 2.0, 0.3, 1.2 ) * ( 1.0 + fine.g * 0.5 ), strip ); mark = max( mark, strip * uSided );
  float down = vMarks.x * 0.3, soft = max( fwidth( down ), 0.0004 ), in0 = clamp( ( 0.0265 + 0.012 * far - abs( down - 0.2 ) ) / soft + 0.5, 0.0, 1.0 ), in1 = clamp( ( 0.0235 + 0.012 * far - abs( down - 0.2 ) ) / soft + 0.5, 0.0, 1.0 ), line = clamp( ( 0.0042 - abs( down - 0.2 ) ) / soft + 0.5, 0.0, 1.0 );
  if ( down < 0.05 || badge ) { in0 = 0.0; in1 = 0.0; line = 0.0; }
  float folds = dot( raw, vec3( 0.333 ) ) / max( dot( dye, vec3( 0.333 ) ), 0.02 );
  raw = mix( raw, mix( vec3( 0.02 ), bright * 0.46, in1 ) * clamp( folds, 0.45, 1.3 ), in0 );
  // Dust from the ground up.
  float speck = fine.r + GRAIN.r, low = 1.0 - smoothstep( 0.02, 0.42, vBody.y );
  if ( ! badge ) raw = mix( raw, vec3( 0.11, 0.092, 0.07 ) * ( 0.7 + speck * 0.6 ), low * ( 0.1 + 0.42 * speck ) * 0.7 );
  // From afar cloth and gear take on more of the side's colour, light and dark as they are. "vFar" goes by how large they are in the picture: a sight brings them near.
  if ( uSided > 0.5 ) raw = mix( raw, uDye * light( raw ), mix( skin ? 0.0 : 0.05, 0.48, vFar ) );
  // Where they were hit, and all over once there is a lot of it.
  float blood = 0.0; if ( uWet > 0.0 ) blood = uWet * smoothstep( 0.62 - uWet * 0.3, 0.72, grain( vBody.xy * 1.7 + vBody.zz ) ) * 0.7;
  for ( int i = 0; i < ${HITS}; i ++ ) {
    vec4 h = uHits[ i ]; if ( h.w <= 0.0 ) continue;
    vec3 d = vBody - h.xyz; d.y *= d.y < 0.0 ? 0.55 : 1.15; float r = length( d ) / h.w + ( grain( vCut * 4.7 ) - 0.5 ) * 0.7 + ( speck - 0.5 ) * 0.35;
    blood = max( blood, 1.0 - smoothstep( 0.62, 0.8, r ) );
  }
  raw = mix( raw, vec3( 0.082, 0.002, 0.0015 ) * ( 0.55 + 0.45 * speck ), blood * 0.93 );
  diffuseColor.rgb = raw;`
const NORMAL = /* glsl */ `
  { vec2 s = texture( uSlope, spot ).xy * 2.0 - 1.0; float held = badge || uBare > 0.5 ? 0.0 : eye ? 0.3 : 1.0, steep = length( s ); s *= held * 1.15;
    // Threads, and the thicker ones among them. They fade before they would shimmer.
    vec2 m = vCut * 1000.0; float seen = 1.0 - smoothstep( 0.25, 0.9, fwidth( m.x ) + fwidth( m.y ) );
    s += knit * 0.3;
    if ( seen > 0.0 && ! hard && ( type & ${SKIN | EYE | METAL | KNIT} ) == 0 ) s += ( vec2( cos( m.x * 5.2 ), cos( m.y * 5.2 ) ) * 0.2 + vec2( step( 0.9, fract( m.x / 6.0 ) ), step( 0.9, fract( m.y / 6.0 ) ) ) * 0.12 * what.r ) * seen * ( badge ? 1.4 : what.r + what.g * 1.3 + what.b * 0.5 );
    // Seams and folds lie deeper than what is round them, and dirt and shade collect there. Only close by, and by the true distance, not the one through a sight: in a fight nothing may make a side's colour darker.
    diffuseColor.rgb *= 1.0 - held * ( skin || eye ? 0.0 : 0.42 * max( vOwn, 1.0 - uSided ) ) * smoothstep( 0.12, 0.75, steep );
    s *= 1.0 - blood * 0.5;
    vec3 q0 = dFdx( - vViewPosition ), q1 = dFdy( - vViewPosition ), a = cross( q1, normal ), b = cross( normal, q0 ); vec2 u0 = dFdx( vSheet ), u1 = dFdy( vSheet );
    vec3 T = a * u0.x + b * u1.x, B = a * u0.y + b * u1.y; float l = max( dot( T, T ), dot( B, B ) );
    if ( l > 0.0 ) normal = normalize( ( T * s.x - B * s.y ) * inversesqrt( l ) * faceDirection + normal * sqrt( max( 0.04, 1.0 - dot( s, s ) ) ) ); }`
const GLOW = /* glsl */ `
  float open0 = badge ? 1.0 : vMarks.y;
  { float edge = 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) );
    // Friend or foe has to be seen at once, in the shade as well: as if a lamp of the side's colour stood behind them, up on the right. More of it from afar, and a little more light on all of them than the place gives. It stays at the edge, and close by there is none: they are people in cloth and not made of light. What is in the side's colour gets twice the light of the rest from a few metres on: in the sun nobody sees it, in the dark it is what tells them apart.
    vec3 body = normalize( vNormal ); float side = 1.0 - saturate( dot( body, normalize( vViewPosition ) ) ), from = 0.25 + 0.75 * saturate( dot( body, vec3( 0.45, 0.8, -0.4 ) ) * 1.2 + 0.25 ), up = 0.4 + 0.6 * saturate( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).y * normal.y + 0.4 );
    if ( uSided > 0.5 ) totalEmissiveRadiance += vCalm * uLive * ( uTeam * ( pow( side, mix( 5.0, 3.2, vFar ) ) * from * vEdge ) * ( 0.92 + 0.16 * open0 ) + diffuseColor.rgb * ( skin ? 0.2 : 0.36 + mark * far * 1.15 ) * up * mix( open0, 1.0, mark * far * 0.5 ) );
    else totalEmissiveRadiance += uTeam * uRim * 0.1 * edge * edge * edge * up;
    totalEmissiveRadiance += uTeam * uLive * ( line * 0.4 + ( ( type & ${LAMP} ) != 0 ? 1.6 : 0.0 ) ) 
      // A hit runs over the edges. All in white they would be a ghost for as long as one keeps hitting them.
      + vCalm * uFlash * vec3( 1.0, 0.72, 0.5 ) * ( 0.02 + side * side * side * 0.9 );
    // A glint, so that eyes never look dead.
    if ( eye ) totalEmissiveRadiance += vCalm * 0.5 * smoothstep( 0.975, 0.992, dot( reflect( - normalize( vViewPosition ), normal ), vec3( -0.3015, 0.4523, 0.8393 ) ) ); }`

/** What light falls on them is taken once more in hand: how open a place is, and what the stuff does with it. */
const LIT = /* glsl */ `
  { float nv = saturate( dot( normal, normalize( vViewPosition ) ) ), open = open0; bool woven = ! skin && ! eye && steel < 0.5 && ( type & ${METAL} ) == 0 && ! hard;
    // Light that is thrown about in a hollow takes on its colour: red webbing gets deep red there and not grey (the fit of Jimenez and others, "Practical Realtime Strategies for Accurate Indirect Occlusion", 2016).
    vec3 a = diffuseColor.rgb, hollow = max( vec3( open ), ( ( open * ( 2.0404 * a - 0.3324 ) + ( 0.6417 - 4.7951 * a ) ) * open + ( 2.7552 * a + 0.6903 ) ) * open );
    reflectedLight.indirectDiffuse *= hollow;
    reflectedLight.indirectSpecular *= saturate( pow( nv + open, exp2( - 16.0 * roughnessFactor - 1.0 ) ) - 1.0 + open ) * ( woven ? 0.35 : skin ? 0.5 : 1.0 );
    #if NUM_DIR_LIGHTS > 0
      // The sun gets into a hollow only from straight above it. Its own shadows are too coarse for what lies under a strap.
      float nl = dot( normal, directionalLights[ 0 ].direction ), slit = saturate( abs( nl ) + 2.0 * open * open - 1.0 );
      reflectedLight.directDiffuse *= mix( 1.0, slit, 0.8 ); reflectedLight.directSpecular *= slit;
      if ( skin ) {
        reflectedLight.directSpecular *= 0.7;
        // Under the skin light goes on a little way, red the furthest: it sees a smoother face, and the edge of the shade is soft and a little warmer than the rest.
        vec3 reach = vec3( 0.13, 0.06, 0.04 ), bent = ( mix( vec3( nl ), vec3( dot( nonPerturbedNormal, directionalLights[ 0 ].direction ) ), vec3( 0.55, 0.25, 0.2 ) ) + reach ) / ( 1.0 + reach );
        reflectedLight.directDiffuse += BRDF_Lambert( a ) * sunny.color * ( saturate( bent ) - saturate( nl ) ) * mix( 1.0, open, 0.6 );
      }
    #endif
    // Cloth has fluff: it does not shine, and seen along it it is lighter.
    if ( woven ) { float fluff = 1.0 - nv; fluff *= fluff * fluff; reflectedLight.directSpecular *= 0.4; reflectedLight.directDiffuse *= 1.0 + 0.7 * fluff; reflectedLight.indirectDiffuse *= 1.0 + 1.1 * fluff; }
    // The lids shade what they lie over, more than corners this far apart can say.
    if ( eye ) { reflectedLight.directDiffuse *= 0.55; reflectedLight.indirectDiffuse *= 0.6; }
  }`
/** The sun of lights_fragment_begin, as client/gfx/thrift.ts left it: on skin it is asked for a little beyond where a surface turns away, and what it said is kept. */
function beyond() {
  let sun = THREE.ShaderChunk.lights_fragment_begin
  for (const [a, b] of [['! defined( BACKLIT ) && ', ''], ['directLight.direction ) <= 0.0', 'directLight.direction ) <= ( skin ? - 0.2 : 0.0 )']]) { if (!sun.includes(a)) throw new Error('client/gfx/thrift.ts has changed'); sun = sun.replace(a, b) }
  return `${sun}\nIncidentLight sunny = directLight;`
}

/** What one soldier's shader is told. */
const fresh = () => ({
  uCloth: { value: new THREE.Color() }, uVest: { value: new THREE.Color() }, uVestNear: { value: new THREE.Color() }, uGear: { value: new THREE.Color() }, uPouch: { value: new THREE.Color() }, uPad: { value: new THREE.Color() }, uBoot: { value: new THREE.Color() }, uLot: { value: new THREE.Vector2() }, uSkin: { value: new THREE.Color(1, 1, 1) }, uTone: { value: new THREE.Color(0.3, 0.2, 0.15) }, uTints: { value: [new THREE.Color(), new THREE.Color(), new THREE.Color()] }, uCamo: { value: 0 },
  uTeam: { value: new THREE.Color(0.35, 1.6, 4) }, uRim: { value: 0.1 }, uHits: { value: Array.from({ length: HITS }, () => new THREE.Vector4(0, 0, 0, 0)) }, uWet: { value: 0 }, uFlash: { value: 0 }, uBare: { value: 1 }, uLive: { value: 1 }, uSided: { value: 0 }, uDye: { value: new THREE.Color() }, uBadge: { value: null as THREE.Texture | null },
})
export type Paint = THREE.MeshStandardMaterial & { own: ReturnType<typeof fresh>; 
  /** `side` is 0 for ours, 1 for theirs, -1 for a soldier who is only looked at and wears just what was chosen. */
  wear(look: Look, side: number): void
}
export function paint(): Paint {
  const own = fresh(), m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }) as Paint
  m.own = own
  m.wear = (look, side) => { const { cloth, vest, gear, near, pouch, pad, boot } = sided(look, side); own.uPouch.value.copy(pouch); own.uPad.value.copy(pad); own.uBoot.value.copy(boot); lot(look, own.uLot.value); own.uCloth.value.copy(cloth); own.uVest.value.copy(vest); own.uVestNear.value.copy(near); own.uGear.value.copy(gear); own.uCamo.value = look.camo; own.uTints.value = tints(cloth, look.camo); own.uSided.value = side < 0 ? 0 : 1; own.uDye.value.copy(DYES[Math.max(0, side)]) }
  return lit(m, false, {
    key: 'soldier', uniforms: { ...own, ...eyes, uLight: LIGHT, uColour: { value: sheets.colour }, uSlope: { value: sheets.slope }, uWhat: { value: sheets.what }, uCamos: camos },
    vertex: [['#include <common>', VERTEX], ['#include <uv_vertex>', `#include <uv_vertex>\nvSheet = uv; vCut = cuv * ${(32767 / 8000).toFixed(5)} + uLot; vBody = position; ivec2 sort = ivec2( kind.xy + 0.5 ); vKind = sort.x == 255 ? ivec3( sort, 0 ) : ivec3( sort.x & 15, sort.y, sort.x >> 4 ); vMarks = kind.zw / 255.0; vCalm = calm() / uEyesAt;`], ['#include <project_vertex>', `#include <project_vertex>\nfloat off = length( mvPosition.xyz ) * 1.78 / projectionMatrix[ 1 ][ 1 ]; vFar = smoothstep( 4.0, 34.0, off ); vOwn = 1.0 - smoothstep( 2.6, 5.4, length( mvPosition.xyz ) ); vEdge = uLight * mix( 0.5, 1.5, vFar ) * smoothstep( 3.0, 8.0, off );`]],
    fragment: [['#include <common>', FRAGMENT], ['#include <map_fragment>', COLOUR],
      // Skin: the scans say where it is oily, but far too quietly. Lips, nose and brow shine, cheeks do not.
      ['#include <roughnessmap_fragment>', `float roughnessFactor = eye ? 0.1 : skin ? clamp( ( what.a - 0.7 ) * 1.7 + 0.64 + fine.r * 0.1, 0.42, 0.8 ) : what.a - used.x * 0.26 + used.y * 0.1 + dyedHere * ( fine.b * 0.28 + wide.r * 0.14 ) - steel * 0.06; roughnessFactor = mix( clamp( roughnessFactor, 0.05, 1.0 ), 0.3, blood * 0.8 );`],
      ['#include <metalnessmap_fragment>', `float metalnessFactor = ( type & ${METAL} ) != 0 ? 0.75 : steel * 0.7;`],
      ['#include <lights_fragment_begin>', beyond()],
      ['#include <normal_fragment_maps>', NORMAL], ['#include <emissivemap_fragment>', GLOW],
      // Of the haze in front of them only a third is drawn: the place may be hidden by it, people may not.
      ['gl_FragColor.rgb = hazed( gl_FragColor.rgb, vWorld, cameraPosition );', 'gl_FragColor.rgb = mix( hazed( gl_FragColor.rgb, vWorld, cameraPosition ), gl_FragColor.rgb, 0.7 * uSided );'],
      ['#include <aomap_fragment>', LIT]],
  }) as Paint
}
