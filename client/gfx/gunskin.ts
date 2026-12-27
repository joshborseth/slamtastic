/** What guns are made of: steel, polymer and paint out of each gun's own sheet, with the camouflages laid over the painted parts.
 *  One shader draws every camouflage, so picking another never compiles anything. */
import * as THREE from 'three'
import { once } from '../file.ts'
import type { Look } from '../../shared/look.ts'
import { GUN_CAMOS } from '../../shared/look.ts'
import { lit } from './materials.ts'
import { press, type Kind } from './squeeze.ts'

export type Sheets = { base: THREE.Texture; nor: THREE.Texture; arm: THREE.Texture }
/** How a camouflage behaves. `tint` takes the gun's colour, `still` brings its own, the others move. */
type Way = 'tint' | 'still' | 'glow' | 'film' | 'deep' | 'flow'
const WAYS: Way[] = ['tint', 'still', 'glow', 'film', 'deep', 'flow']
type Camo = {
  way: Way
  /** How far the pattern goes before it repeats, in metres. */
  size: number
  /** Clear lacquer on top, how deep the bumps are, how much paint is rubbed off the edges. */
  coat?: number; bump?: number; wear?: number
  /** Lifts the grey parts of a dark pattern, so that it reads from the hip. */
  lift?: number
  /** Speed, spread through space, sharpness, and strength of what moves. */
  move?: [number, number, number, number]
  glow?: [number, number]
  /** What shows where the paint is rubbed away, if it is not the steel of the gun. */
  under?: number
}
const CAMOS: Record<string, Camo> = {
  Woodland: { way: 'tint', size: 0.34, wear: 0.9 }, Digital: { way: 'tint', size: 0.3, wear: 0.9 }, Tiger: { way: 'tint', size: 0.36, wear: 0.9 }, Splinter: { way: 'tint', size: 0.38, wear: 0.9 },
  Gold: { way: 'still', size: 0.18, bump: 0.8, wear: 0.95, under: 0xffcf78 },
  Damascus: { way: 'still', size: 0.24, bump: 0.35, wear: 0.4 },
  'Forged Carbon': { way: 'still', size: 0.26, coat: 0.6, bump: 0.9, wear: 0.15, lift: 1.8 },
  'Oil Slick': { way: 'film', size: 0.42, coat: 0.4, bump: 0.25, wear: 0.3, move: [0.03, 0.9, 1.1, 0] },
  Ember: { way: 'glow', size: 0.26, bump: 1.1, wear: 0, move: [0.9, 9, 1.6, 5.5], glow: [0xff3a06, 0xffa022] },
  Nebula: { way: 'deep', size: 0.4, coat: 0.45, wear: 0.1, move: [0.006, 1, 0, 2.4], glow: [0xffffff, 0x9fc4ff] },
  Tide: { way: 'flow', size: 0.34, coat: 0.5, bump: 0.6, wear: 0.1, move: [0.035, 1.37, 0, 2.4], glow: [0xb8fbff, 0x0c9fd8] },
  'Neon Grid': { way: 'glow', size: 0.18, coat: 0.4, bump: 0.5, wear: 0.15, move: [3.2, 16, 5, 5], glow: [0x16c8ff, 0xff2bb0] },
  Aurora: { way: 'flow', size: 0.5, coat: 0.4, wear: 0.1, move: [0.03, 0.73, 1, 2.2], glow: [0x18ff8c, 0x7a3bff] },
  'Cherry Lacquer': { way: 'still', size: 0.32, coat: 0.5, bump: 0.3, wear: 0.5, under: 0xffc060 },
  Circuit: { way: 'glow', size: 0.24, coat: 0.3, bump: 0.6, wear: 0.15, move: [3.4, 30, 7, 6], glow: [0x1fff9a, 0x37e0ff] },
  Prism: { way: 'film', size: 0.2, coat: 0.6, bump: 1.2, wear: 0.1, move: [0.02, 0.5, 0.2, 1] },
  Storm: { way: 'deep', size: 0.42, coat: 0.3, wear: 0.15, move: [0.012, 0.9, 1, 6], glow: [0xaed2ff, 0x7f6bff] },
  Kintsugi: { way: 'still', size: 0.32, coat: 0.5, bump: 0.6, wear: 0.6, under: 0xffc868 },
  Riot: { way: 'still', size: 0.36, coat: 0.35, bump: 0.15, wear: 0.8 },
  'Cast Iron': { way: 'still', size: 0.2, bump: 1.1, wear: 0.9 },
  'Cold Steel': { way: 'still', size: 0.17, bump: 0.6, wear: 0.3 },
  'Cobalt Bloom': { way: 'still', size: 0.3, coat: 0.6, bump: 0.3, wear: 0.3 },
  'Titanium Scale': { way: 'still', size: 0.24, bump: 0.9, wear: 0.25 },
  Osmium: { way: 'glow', size: 0.28, coat: 0.25, bump: 0.9, wear: 0.1, move: [0.7, 8, 2, 4.5], glow: [0x7a3cff, 0xd09cff] },
  Iridium: { way: 'glow', size: 0.32, coat: 0.3, bump: 0.6, wear: 0.1, move: [1.5, 13, 3, 3.2], glow: [0x12e6b8, 0x9dfff0] },
  Slammer: { way: 'still', size: 0.34, coat: 0.6, bump: 0.15, wear: 0.5 },
  Laurel: { way: 'still', size: 0.22, coat: 0.5, bump: 0.6, wear: 0.5, under: 0xffc868 },
  Confetti: { way: 'still', size: 0.24, coat: 0.55, bump: 0.5, wear: 0.3 },
}

/** Whether a camouflage moves by itself. */
export const alive = (i: number) => !!CAMOS[GUN_CAMOS[i]]?.move

/** A picture squeezed on the card, once it is there. */
export async function picture(path: string, kind: Kind, repeat = false) { const t = press.take(path, kind, { repeat, flip: false }); await press.here(t); return t }
const flat = new THREE.DataTexture(new Uint8Array([128, 128, 128, 0]), 1, 1); flat.needsUpdate = true
const fine = once(() => picture('/guns/camo/fine.webp', 'data', true))
const patterns = new Map<string, Promise<[THREE.Texture, THREE.Texture]>>(), worn = new Map<string, number>()
/** So many patterns nobody wears stay on the card: the locker shows them all, a match needs a few. */
const SPARE = 3
function release(name: string) {
  worn.set(name, worn.get(name)! - 1)
  const idle = [...patterns.keys()].filter(k => !worn.get(k))
  for (const k of idle.slice(0, Math.max(0, idle.length - SPARE))) { void patterns.get(k)!.then(l => { for (const t of l) press.drop(t) }); patterns.delete(k) }
}
function pattern(name: string) {
  worn.set(name, (worn.get(name) ?? 0) + 1)
  let p = patterns.get(name)
  const file = `/guns/camo/${name.toLowerCase().replace(' ', '_')}`
  if (!p) patterns.set(name, (p = Promise.all([picture(`${file}.webp`, 'colour', true), picture(`${file}_n.webp`, 'data', true)])))
  return p
}

/** Brings these camouflages and keeps them on the card until the answer is called. */
export async function holdCamos(list: Iterable<number>) {
  const names = [...new Set([...list].map(i => GUN_CAMOS[i]))].filter(n => CAMOS[n])
  await Promise.all(names.map(pattern))
  return () => { for (const n of names.splice(0)) release(n) }
}

const HEAD = /* glsl */ `
  varying vec3 vGun, vGunN; uniform mat3 normalMatrix;
  uniform sampler2D uArm, uFine, uPat, uPatN;
  uniform int uWay; uniform vec4 uCamo, uMove; uniform vec3 uGlowA, uGlowB, uUnder; uniform float uSize, uFade; uniform vec4 uHole;
  vec3 gGlow, gBump; float gRough, gMetal, gCoat, gShade;
  int gA, gB; float gMix; vec3 gX, gY;
  vec2 lay( vec3 p, int a ) { return a == 0 ? p.zy : a == 1 ? p.zx : p.xy; }
  // Pictures are laid on from the side, from above or from the front, whichever a spot faces most. The two best melt into each other where they meet.
  void sides( vec3 n ) {
    vec3 a = abs( n ) * vec3( 1.12, 1.0, 1.0 );
    gA = a.x > a.y ? ( a.x > a.z ? 0 : 2 ) : ( a.y > a.z ? 1 : 2 ); float top = max( a.x, max( a.y, a.z ) );
    a[ gA ] = -1.0; gB = a.x > a.y ? ( a.x > a.z ? 0 : 2 ) : ( a.y > a.z ? 1 : 2 );
    gMix = 0.5 - 0.5 * smoothstep( 0.0, 0.14, top - a[ gB ] ); gX = dFdx( vGun ); gY = dFdy( vGun );
  }
  vec4 one( sampler2D t, vec3 p, float k, int a, vec2 o ) { return textureGrad( t, lay( p, a ) * k + o, lay( gX, a ) * k, lay( gY, a ) * k ); }
  vec4 around( sampler2D t, vec3 p, float k, vec2 o ) { vec4 c = one( t, p, k, gA, o ); return gMix > 0.01 ? mix( c, one( t, p, k, gB, o ), gMix ) : c; }
  vec3 across( vec2 d, int a ) { return a == 0 ? vec3( 0.0, d.y, d.x ) : a == 1 ? vec3( d.y, 0.0, d.x ) : vec3( d.x, d.y, 0.0 ); }
  vec3 rainbow( float t ) { return 0.5 + 0.5 * cos( 6.2832 * ( t + vec3( 0.0, 0.33, 0.67 ) ) ); }
  // The colours oil really makes on water: magenta, violet, teal, gold.
  vec3 oil( float t ) {
    vec3 a = vec3( 0.52, 0.03, 0.33 ), b = vec3( 0.13, 0.05, 0.60 ), c = vec3( 0.01, 0.30, 0.40 ), d = vec3( 0.62, 0.29, 0.05 ); t = fract( t ) * 4.0;
    return t < 1.0 ? mix( a, b, t ) : t < 2.0 ? mix( b, c, t - 1.0 ) : t < 3.0 ? mix( c, d, t - 2.0 ) : mix( d, a, t - 3.0 );
  }`

const SURFACE = /* glsl */ `
  vec3 gunN = normalize( vGunN ); sides( gunN );
  vec4 sheet = texture2D( map, vMapUv ), arm = texture2D( uArm, vMapUv ), grain = around( uFine, vGun, 15.0, vec2( 0.0 ) ), cloud = around( uFine, vGun, 3.3, vec2( 0.37 ) );
  gRough = arm.g; gMetal = arm.b; gShade = arm.r; gGlow = vec3( 0.0 ); gCoat = 0.0; gBump = across( grain.xy - 0.5, gA ) * 0.22;
  vec3 tone = mix( vec3( dot( diffuse, vec3( 0.3, 0.6, 0.1 ) ) ), diffuse, 0.8 ) * vec3( 1.35, 1.29, 1.2 ) + 0.006, color = sheet.rgb * vec3( 1.02, 1.0, 0.97 ), ratio = clamp( sheet.rgb / 0.2159, 0.3, 2.2 ); float paint = sheet.a, rubbed = arm.a;
  // Bare steel and black polymer: rubbed edges shine, and hands have polished what they touch.
  float worn = smoothstep( 0.35, 1.1, rubbed + ( grain.b - 0.5 ) * 0.9 + ( cloud.a - 0.5 ) * 0.9 );
  bool steel = gMetal > 0.5;
  color = mix( color, steel ? vec3( 0.3, 0.295, 0.285 ) : color * 1.7 + 0.008, worn * ( steel ? 0.75 : 0.5 ) );
  gRough = clamp( gRough + ( grain.b - 0.5 ) * 0.22 + ( cloud.a - 0.5 ) * 0.2 - worn * 0.14, 0.12, 1.0 );
  if ( paint > 0.004 ) {
    vec3 c = tone * ratio, g = vec3( 0.0 ), b = gBump; float r = 0.42 + ( grain.b - 0.5 ) * 0.2 + ( cloud.a - 0.5 ) * 0.16, m = 0.0, coat = uCamo.x;
    if ( uSize > 0.0 ) {
      float k = 1.0 / uSize; vec3 eye = normalize( vViewPosition * normalMatrix ); float facing = clamp( dot( gunN, eye ), 0.0, 1.0 );
      vec4 n = around( uPatN, vGun, k, vec2( 0.0 ) );
      // Four tones of the gun's own colour. On a dark gun they would all be black, so there all but the darkest are mixed with pale paint.
      if ( uWay == 0 ) { vec3 p = clamp( around( uPat, vGun, k, vec2( 0.0 ) ).rgb / 0.2159, 0.0, 6.0 ); float dark = 1.0 - smoothstep( 0.03, 0.3, dot( tone, vec3( 0.3, 0.6, 0.1 ) ) ); c = ( tone * p + ( smoothstep( 0.35, 1.9, p ) * 0.27 + max( p - 1.0, 0.0 ) * 0.1 ) * dark ) * mix( vec3( 1.0 ), ratio, 0.6 ); r = 0.55 + ( grain.b - 0.5 ) * 0.2; }
      else {
        vec4 p = uWay == 4 ? vec4( 0.0 ) : around( uPat, vGun, k, vec2( 0.0 ) ); c = p.rgb * mix( vec3( 1.0 ), ratio, 0.55 ) * ( 1.0 + uCamo.w * smoothstep( 0.02, 0.08, p.b ) * smoothstep( 0.28, 0.14, p.r ) ); r = clamp( n.b + ( grain.b - 0.5 ) * 0.12, 0.05, 1.0 ); m = n.a; b = b * 0.35 + across( n.xy - 0.5, gA ) * uCamo.y;
        if ( uWay == 2 ) {
          float ph = dot( vGun, vec3( 0.35, 0.5, 1.0 ) ) * uMove.y - uTime * uMove.x + cloud.a * 5.0, beat = pow( 0.5 + 0.5 * sin( ph ), uMove.z ), slow = 0.5 + 0.5 * sin( ph * 0.31 + 1.7 );
          g = mix( uGlowA, uGlowB, slow ) * p.a * ( 0.16 + beat ) * uMove.w;
        } else if ( uWay == 3 ) {
          float t = facing * uMove.y + p.a * uMove.z + cloud.a * 0.2 + uTime * uMove.x, rim = pow( 1.0 - facing, 3.0 );
          if ( uMove.w < 0.5 ) { vec3 hue = oil( t ); c = mix( p.rgb, hue, 0.35 + 0.6 * smoothstep( 0.15, 0.85, fract( p.a * 3.0 + cloud.a * 0.4 ) ) ) * mix( vec3( 1.0 ), ratio, 0.5 ); g = hue * rim * 0.3; }
          else {
            // Cut glass: the colour runs along the gun and turns with the eye, each face has its own depth and flashes white when it meets the light.
            vec3 hue = mix( rainbow( 0.29 + 0.24 * sin( 6.2832 * ( t + dot( vGun, vec3( 1.6, 1.1, 1.3 ) ) ) ) ), vec3( 0.8 ), 0.12 ); float flash = pow( 0.5 + 0.5 * sin( 6.2832 * ( p.a * 13.0 + facing * 5.0 + uTime * 0.23 ) ), 26.0 );
            c = hue * hue * mix( 0.06, 0.85, fract( p.a * 7.3 ) ) + p.rgb * 0.4; g = hue * hue * fract( p.a * 7.3 ) * 0.28 + flash * ( hue + 0.6 ) * 1.6;
          }
        } else if ( uWay == 4 ) {
          // Looks into the gun: what lies deeper slides past what lies above it.
          vec2 slide = lay( - eye, gA ) / max( abs( eye[ gA ] ), 0.35 ), drift = vec2( uTime * uMove.x, uTime * uMove.x * 0.37 );
          vec4 far1 = one( uPat, vGun, k * 0.62, gA, slide * 0.055 + drift ), far2 = one( uPat, vGun, k, gA, slide * 0.03 + drift * 1.8 + 0.3 ), top = one( uPat, vGun, k * 1.9, gA, slide * 0.012 - drift );
          float beat = uMove.z > 0.5 ? step( 0.62, fract( sin( floor( uTime * 7.0 ) * 12.98 + floor( vGun.z * 9.0 ) * 4.1 ) * 43758.5 ) ) * ( 0.4 + 0.6 * fract( uTime * 7.0 ) ) + 0.12 : 0.55 + 0.45 * sin( uTime * 2.6 + cloud.a * 40.0 );
          vec3 deep = far1.rgb * 0.75 + far2.rgb * far2.rgb * 1.3; if ( uMove.z > 0.5 ) deep *= mix( 0.12, 1.5, smoothstep( 0.10, 0.62, dot( deep, vec3( 0.25, 0.35, 0.4 ) ) ) ); c = deep * 0.35; r = 0.35; m = 0.0; b = gBump * 0.2;
          g = deep * 0.55 * uMove.y + ( uGlowA * far2.a * beat + uGlowB * far1.a * 0.7 * ( 1.3 - beat ) + uGlowA * top.a * 0.35 * step( uMove.z, 0.5 ) ) * uMove.w;
        } else if ( uWay == 5 ) {
          float t = uTime * uMove.x; vec4 one1 = around( uPat, vGun, k, vec2( t, t * 0.6 ) ), two = around( uPat, vGun, k * uMove.y, vec2( - t * 1.3, t * 0.4 ) + 0.41 );
          float band = uMove.z > 0.5 ? smoothstep( 0.12, 0.9, one1.a * two.a * 2.0 ) : pow( min( one1.a, two.a ) * 1.35, 2.6 );
          c = mix( p.rgb, two.rgb, 0.5 ) * ( uMove.z > 0.5 ? 0.35 : 0.8 ); g = mix( uGlowB, uGlowA, uMove.z > 0.5 ? smoothstep( 0.25, 0.75, two.g * 1.6 + one1.a * 0.4 ) : band ) * band * uMove.w;
          b += across( around( uPatN, vGun, k * uMove.y, vec2( - t * 1.3, t * 0.4 ) + 0.41 ).xy - 0.5, gA ) * uCamo.y;
        }
      }
    }
    // Paint chips off along the edges: first a dark rim of primer, then steel. On plastic it only gets paler.
    float chip = rubbed * uCamo.z * 0.95 + ( grain.b - 0.5 ) * 0.75 + ( cloud.a - 0.5 ) * 1.1, bare = smoothstep( 0.62, 0.74, chip ), rim = smoothstep( 0.45, 0.62, chip ) - bare;
    bool gilt = uUnder.r > 0.0;
    c = mix( c * ( 1.0 - rim * 0.4 ), gilt ? uUnder : steel ? vec3( 0.34, 0.33, 0.315 ) : c * 1.5 + 0.02, bare ); m = mix( m, steel || gilt ? 1.0 : m, bare ); r = mix( r, 0.32 + ( grain.b - 0.5 ) * 0.3, bare ); g *= 1.0 - max( bare, rim ); coat *= 1.0 - bare;
    color = mix( color, c, paint ); gMetal = mix( gMetal, m, paint ); gRough = mix( gRough, r, paint ); gGlow = g * paint; gBump = mix( gBump, b, paint ); gCoat = coat * paint;
  }
  // Oil and dust sit where nothing rubs.
  color *= mix( 0.72, 1.0, gShade );
  #ifndef USE_CLEARCOAT
    gRough = mix( gRough, 0.14, gCoat * 0.75 );
  #endif
  if ( uFade > 0.0 ) { float away = distance( vWorld, cameraPosition ); if ( away < uFade && fract( sin( dot( gl_FragCoord.xy, vec2( 12.9898, 78.233 ) ) ) * 43758.5 ) > smoothstep( uFade * 0.55, uFade, away ) ) discard; }
  diffuseColor.rgb = color;`

/** The window of a scope in our own hands: its middle before the eye (across, up, ahead), and how wide it is. What lies beyond is left out, or the gun and the hand under it would stand in their own picture. */
export const hole = { value: new THREE.Vector4(0, 0, 0, 0) }
export const THROUGH = 'if ( uHole.w > 0.0 && vViewPosition.z > uHole.z + 0.006 && distance( - vViewPosition.xy / vViewPosition.z, uHole.xy ) < uHole.w ) discard;'

/** The skin of one gun. `close` is for the player's own hands: it adds the lacquer coat, `fade` melts it away when the eye gets inside. */
export async function gunskin(s: Sheets, look: Pick<Look, 'gun' | 'gunCamo'>, close: boolean) {
  const name = GUN_CAMOS[look.gunCamo] ?? 'Plain', c = CAMOS[name]
  const [grain, [pat, patN]] = await Promise.all([fine(), c ? pattern(name) : ([flat, flat] as const)])
  const more = { map: s.base, normalMap: s.nor, aoMap: s.arm, roughness: 1, metalness: 1, color: new THREE.Color(look.gun) }
  const m = close ? new THREE.MeshPhysicalMaterial({ ...more, clearcoat: 1, clearcoatRoughness: 0.06 }) : new THREE.MeshStandardMaterial(more)
  const g = c?.glow ?? [0xffffff, 0xffffff]
  if (c) { const gone = () => { m.removeEventListener('dispose', gone); release(name) }; m.addEventListener('dispose', gone) }
  return lit(m, false, {
    key: `gun:${close}`,
    uniforms: {
      uArm: { value: s.arm }, uFine: { value: grain }, uPat: { value: pat }, uPatN: { value: patN }, uWay: { value: c ? WAYS.indexOf(c.way) : 0 }, uSize: { value: c?.size ?? 0 },
      uCamo: { value: new THREE.Vector4(c?.coat ?? 0, c?.bump ?? 0, c?.wear ?? 1, c?.lift ?? 0) }, uMove: { value: new THREE.Vector4(...(c?.move ?? [0, 0, 0, 0])) },
      uGlowA: { value: new THREE.Color(g[0]) }, uGlowB: { value: new THREE.Color(g[1]) }, uUnder: { value: new THREE.Color(c?.under ?? 0) }, uFade: { value: close ? 0 : 0.5 }, uHole: hole,
    },
    vertex: [['#include <common>', '#include <common>\nvarying vec3 vGun, vGunN;'], ['#include <begin_vertex>', '#include <begin_vertex>\nvGun = position; vGunN = normal;']],
    fragment: [
      ['#include <dithering_pars_fragment>', `#include <dithering_pars_fragment>\n${HEAD}`],
      ['#include <map_fragment>', close ? THROUGH + SURFACE : SURFACE], ['#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;'], ['#include <metalnessmap_fragment>', 'float metalnessFactor = gMetal;'],
      ['#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize( normal + normalMatrix * gBump );'],
      ['#include <emissivemap_fragment>', 'totalEmissiveRadiance += gGlow;'],
      ['#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n// Held under a bright sky, paint would drown in reflections at a low angle: less of them keeps its colour deep.\nmaterial.specularF90 = mix( 0.1, 1.0, gMetal );\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat *= gCoat; material.clearcoatF0 *= 0.65; material.clearcoatF90 = 0.18;\n#endif'],
      // Black steel stays black: without this, sky and sand turn one side of it blue and the other brown. What has a colour keeps it, so blue sky does not turn gold green and evening sun does not turn navy brown.
      ['#include <opaque_fragment>', /* glsl */ `
        float most = max( diffuseColor.r, max( diffuseColor.g, diffuseColor.b ) ), hue = smoothstep( 0.06, 0.4, ( most - min( diffuseColor.r, min( diffuseColor.g, diffuseColor.b ) ) ) / ( most + 0.004 ) );
        vec3 lamp = totalEmissiveRadiance, shone = outgoingLight - lamp, weigh = vec3( 0.3, 0.6, 0.1 ); float much = dot( shone, weigh );
        shone = mix( vec3( much ), shone, mix( 0.5, 1.0, hue ) ); outgoingLight = lamp + mix( shone, diffuseColor.rgb * much / ( dot( diffuseColor.rgb, weigh ) + 0.002 ), mix( 0.45, 0.6, gMetal ) * hue );
        #include <opaque_fragment>`],
      // Indoors the sky is out of sight, but polished metal still mirrors the light of the room.
      ['#include <lights_fragment_end>', /* glsl */ `
        #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
          vec3 back = inverseTransformDirection( reflect( - geometryViewDir, geometryNormal ), viewMatrix );
          vec3 room = max( mean + 2.0 * vec3( dot( pr.yzw, back ), dot( pg.yzw, back ), dot( pb.yzw, back ) ), mean * 0.4 );
          radiance += room * ( 1.0 - open );
          #ifdef USE_CLEARCOAT
            clearcoatRadiance += room * ( 1.0 - open );
          #endif
        #endif
        #include <lights_fragment_end>`],
    ],
  })
}
