/** The end of the picture's way: glow around bright things, eyes that get used to the light, the film, what being hurt or under water does, and clean edges. */
import * as THREE from 'three'
import { once } from '../file.ts'
import { ask } from '../helper.ts'
import type { Sheet } from '../helper/glass.ts'
import { FILM, noFilm } from './film.ts'
import { retire } from './free.ts'
import { OVER, pass, SLIM, sheet, type Painter } from './passes.ts'

const v2 = () => ({ value: new THREE.Vector2() }), none = () => ({ value: null as THREE.Texture | null }), num = (n = 0) => ({ value: n })

/** Puts light in the air and smear into one picture at full size. `focus` softens what is too near or too far. */
export const compose = (motion: string) => pass(/* glsl */ `uniform sampler2D uTex, uShade, uMoved; uniform highp sampler2D uDeep, uNear2; uniform vec2 uPart2, uTexel2, uSize2; uniform vec4 uEnds; uniform float uMoves; uniform vec3 uMen[ 8 ]; uniform int uMany; uniform mat4 uEyeTo;
  ${motion}
  void main() {
    ivec2 px = ivec2( gl_FragCoord.xy ); float d = texelFetch( uDeep, px, 0 ).r; bool held = d < 0.02;
    float z = held ? - uEnds.z * uEnds.w / ( uEnds.w - d * 50.0 * ( uEnds.w - uEnds.z ) ) : uEnds.x * uEnds.y / ( uEnds.y - d * ( uEnds.y - uEnds.x ) );
    // The small picture is laid over the big one without bleeding over edges.
    vec2 at = vUv * uSize2 - 0.5; ivec2 lo = ivec2( floor( at ) ), top = ivec2( uSize2 ) - 1; vec2 f = at - vec2( lo ); vec4 s = vec4( 0.0 ); float n = 0.0, k = 10.0 / ( abs( z ) + 0.02 );
    for ( int i = 0; i < 4; i ++ ) {
      ivec2 o = ivec2( i & 1, i >> 1 ), q = clamp( lo + o, ivec2( 0 ), top );
      float w = ( o.x == 0 ? 1.0 - f.x : f.x ) * ( o.y == 0 ? 1.0 - f.y : f.y ) + 0.01; w /= 0.02 + abs( texelFetch( uNear2, q, 0 ).r - z ) * k;
      s += texelFetch( uShade, q, 0 ) * w; n += w;
    }
    s /= n;
    vec3 c = texelFetch( uTex, px, 0 ).rgb; float bright = max( c.r, max( c.g, c.b ) );
    // Corners lose the sky's light, not the sun's.
    c = max( c * mix( s.a * ( 0.35 + 0.65 * s.a ), 1.0, smoothstep( 0.4, 3.0, bright ) * 0.8 ) + ( held ? vec3( 0.0 ) : s.rgb ), 0.0 );
    if ( uMoves > 0.5 && ! held ) {
      vec2 v = way( vUv, z ); vec3 at3 = ( uEyeTo * vec4( ( vUv * 2.0 - 1.0 ) * uRays.xy * z, - z, 1.0 ) ).xyz;
      // People are never smeared.
      for ( int i = 0; i < uMany; i ++ ) { vec3 o = at3 - uMen[ i ]; if ( dot( o.xz, o.xz ) < 0.8 && o.y > - 0.2 && o.y < 2.2 ) v = vec2( 0.0 ); }
      c = mix( c, textureLod( uMoved, min( vUv * uPart2, uPart2 - uTexel2 ), 0.0 ).rgb, smoothstep( 1.2, 4.0, length( v / uTexel2 ) ) ); }
    gl_FragColor = vec4( c, 1.0 );
  }`, { uTex: none(), uShade: none(), uMoved: none(), uDeep: none(), uNear2: none(), uPart2: v2(), uTexel2: v2(), uSize2: v2(), uEnds: { value: new THREE.Vector4() }, uMoves: num(), uBefore: { value: new THREE.Matrix4() }, uRays: { value: new THREE.Vector4() }, uOpen: { value: new THREE.Vector3() }, uMen: { value: Array.from({ length: 8 }, () => new THREE.Vector3()) }, uMany: num(), uEyeTo: { value: new THREE.Matrix4() } })

/** Takes back what the glow leaves out, to see the soft picture as it was. */
const WHOLE = 'vec3 whole( vec3 g ) { float l = max( g.r, max( g.g, g.b ) ); return g * ( 0.5 + sqrt( 0.25 + 4.0 / max( l, 0.0001 ) ) ); }'
const down = () => pass(/* glsl */ `uniform sampler2D uTex; uniform vec2 uTexel, uPart; uniform float uFirst;
  vec3 tap( vec2 o ) { return min( textureLod( uTex, min( vUv * uPart + o * uTexel, uPart - uTexel * 0.5 ), 0.0 ).rgb, vec3( 40.0 ) ); }
  vec4 calm( vec3 c ) { return uFirst > 0.5 ? vec4( c, 1.0 ) / ( 1.0 + max( c.r, max( c.g, c.b ) ) ) : vec4( c, 1.0 ); }
  void main() {
    vec4 c = calm( tap( vec2( 0.0 ) ) ) * 0.125;
    c += ( calm( tap( vec2( -2.0, 0.0 ) ) ) + calm( tap( vec2( 2.0, 0.0 ) ) ) + calm( tap( vec2( 0.0, -2.0 ) ) ) + calm( tap( vec2( 0.0, 2.0 ) ) ) ) * 0.0625;
    c += ( calm( tap( vec2( -2.0 ) ) ) + calm( tap( vec2( 2.0 ) ) ) + calm( tap( vec2( -2.0, 2.0 ) ) ) + calm( tap( vec2( 2.0, -2.0 ) ) ) ) * 0.03125;
    c += ( calm( tap( vec2( -1.0 ) ) ) + calm( tap( vec2( 1.0 ) ) ) + calm( tap( vec2( -1.0, 1.0 ) ) ) + calm( tap( vec2( 1.0, -1.0 ) ) ) ) * 0.125;
    vec3 o = c.rgb / c.a;
    // The brighter a thing, the larger the share of its light that spreads. A plain bright sky must not lie over everything like milk.
    if ( uFirst > 0.5 ) { float l = max( o.r, max( o.g, o.b ) ); o *= l / ( l + 4.0 ); }
    gl_FragColor = vec4( o, 1.0 );
  }`, { uTex: none(), uTexel: v2(), uPart: v2(), uFirst: num() })
const up = () => pass(/* glsl */ `uniform sampler2D uTex, uSame; uniform vec2 uTexel, uPart, uPart1, uTexel1; uniform float uWide;
  vec3 tap( float x, float y ) { return textureLod( uTex, clamp( vUv * uPart + vec2( x, y ) * uTexel, uTexel * 0.5, uPart - uTexel * 0.5 ), 0.0 ).rgb; }
  void main() {
    vec3 c = tap( 0.0, 0.0 ) * 4.0 + ( tap( -1.0, 0.0 ) + tap( 1.0, 0.0 ) + tap( 0.0, -1.0 ) + tap( 0.0, 1.0 ) ) * 2.0 + tap( -1.0, -1.0 ) + tap( 1.0, -1.0 ) + tap( -1.0, 1.0 ) + tap( 1.0, 1.0 );
    gl_FragColor = vec4( mix( textureLod( uSame, min( vUv * uPart1, uPart1 - uTexel1 * 0.5 ), 0.0 ).rgb, c / 16.0, uWide ), 1.0 );
  }`, { uTex: none(), uSame: none(), uTexel: v2(), uPart: v2(), uPart1: v2(), uTexel1: v2(), uWide: num(0.6) })
/** One pixel that remembers how bright it has been lately. */
const eye = () => pass(/* glsl */ `uniform sampler2D uTex, uWas; uniform vec2 uPart; uniform float uDt, uFresh;
  ${WHOLE}
  void main() {
    float sum = 0.0, n = 0.0;
    for ( int y = 0; y < 6; y ++ ) for ( int x = 0; x < 8; x ++ ) {
      vec2 p = ( vec2( x, y ) + 0.5 ) / vec2( 8.0, 6.0 ), o = p - vec2( 0.5, 0.48 ); float w = exp( - dot( o, o ) * 5.0 );
      sum += log( dot( whole( textureLod( uTex, p * uPart, 0.0 ).rgb ), vec3( 0.25, 0.65, 0.1 ) ) * 0.3 + 0.004 ) * w; n += w;
    }
    float now = exp( sum / n ), was = texelFetch( uWas, ivec2( 0 ), 0 ).r;
    gl_FragColor = vec4( uFresh > 0.5 ? now : exp( mix( log( max( was, 0.001 ) ), log( now ), 1.0 - exp( - uDt * ( now > was ? 2.6 : 1.5 ) ) ) ) );
  }`, { uTex: none(), uWas: none(), uPart: v2(), uDt: num(), uFresh: num(1) })

/** How light the picture is at a sixteenth of its size, in stops from middle grey, and the square of that. */
const survey = () => pass(/* glsl */ `uniform sampler2D uTex; uniform vec2 uTexel, uPart;
  void main() {
    vec2 s = vec2( 0.0 );
    for ( int i = 0; i < 16; i ++ ) {
      vec2 o = ( vec2( float( i & 3 ), float( i >> 2 ) ) - 1.5 ) * 4.0; float l = log2( dot( textureLod( uTex, min( vUv * uPart + o * uTexel, uPart - uTexel * 0.5 ), 0.0 ).rgb, vec3( 0.25, 0.65, 0.1 ) ) / 0.18 + 0.002 );
      s += vec2( l, l * l );
    }
    gl_FragColor = vec4( s / 16.0, 0.0, 1.0 );
  }`, { uTex: none(), uTexel: v2(), uPart: v2() })
/** Blurs that. The second time round it first finds, for each place, the line that leads from the light of a pixel to the light of its surroundings: flat where little happens, steep at the edge of a roof. That way nothing bright leaks a halo into the dark. */
const spread = () => pass(/* glsl */ `uniform sampler2D uTex; uniform vec2 uStep, uPart, uTexel; uniform float uSolve;
  vec2 tap( float o ) { vec2 s = textureLod( uTex, clamp( vUv * uPart + uStep * o, uTexel * 0.5, uPart - uTexel * 0.5 ), 0.0 ).rg; if ( uSolve < 0.5 ) return s; float a = max( s.y - s.x * s.x, 0.0 ); a /= a + 1.0; return vec2( a, s.x - a * s.x ); }
  void main() {
    vec2 s = tap( 0.0 ) * 0.5; float n = 0.5;
    for ( int i = 0; i < 6; i ++ ) { float o = float( i ) * 2.0 + 1.5, w = exp( - o * o / 72.0 ); s += ( tap( o ) + tap( - o ) ) * w; n += w * 2.0; }
    gl_FragColor = vec4( s / n, 0.0, 1.0 );
  }`, { uTex: none(), uStep: v2(), uPart: v2(), uTexel: v2(), uSolve: num() })

/** Fourteen soft taps in a spiral. A sharp thing never leaks into a soft one behind it. */
const soften = () => pass(/* glsl */ `uniform sampler2D uTex; uniform highp sampler2D uNear2; uniform vec2 uPart, uTexel, uSize2; uniform vec3 uFocus; uniform float uTight;
  float off( float z ) { return z < 0.0 ? clamp( ( 0.2 + z ) * 7.0, 0.0, 1.0 ) * uFocus.z : clamp( abs( 1.0 - uFocus.x / z ) - 0.06, 0.0, 1.0 ) * uFocus.y; }
  void main() {
    float me = off( texelFetch( uNear2, ivec2( gl_FragCoord.xy ), 0 ).r ), n = 0.0, wide[ 16 ], any = 0.0; vec3 c = vec3( 0.0 ); vec2 far[ 16 ];
    for ( int i = 0; i < 16; i ++ ) {
      float a = float( i ) * 2.39996, r = sqrt( ( float( i ) + 0.3 ) / 16.0 ); far[ i ] = vec2( cos( a ), sin( a ) ) * r * uTight * vec2( uSize2.y / uSize2.x, 1.0 ) * 0.022;
      wide[ i ] = i == 0 ? 0.2 : max( me, off( texelFetch( uNear2, ivec2( min( clamp( vUv + far[ i ], vec2( 0.0 ), vec2( 1.0 ) ) * uSize2, uSize2 - 1.0 ) ), 0 ).r ) ); if ( i > 0 ) any = max( any, wide[ i ] );
    }
    // Most of the picture is sharp and has nothing soft near it. There the first look is all there is.
    for ( int i = 0; i < ( any > 0.0 ? 16 : 1 ); i ++ ) {
      vec2 at = clamp( vUv + far[ i ] * wide[ i ], vec2( 0.0 ), vec2( 1.0 ) );
      float k = off( texelFetch( uNear2, ivec2( min( at * uSize2, uSize2 - 1.0 ) ), 0 ).r ); k = i == 0 ? 0.3 : smoothstep( 0.0, 0.35, k );
      c += min( textureLod( uTex, min( at * uPart, uPart - uTexel ), 0.0 ).rgb, vec3( 16.0 ) ) * k; n += k;
    }
    gl_FragColor = vec4( c / n, 1.0 );
  }`, { uTex: none(), uNear2: none(), uPart: v2(), uTexel: v2(), uSize2: v2(), uFocus: { value: new THREE.Vector3() }, uTight: num(1) })

/** Eyes see into the shade and up to the sky at once. How strongly dark places are lifted and by how many stops at most, how strongly bright ones are held back and from how many stops over middle grey. */
const EVEN = [0.36, 1.9, 0.29, 0.45] as const
const print = () => new THREE.ShaderMaterial({
  depthTest: false, depthWrite: false,
  uniforms: { uTex: none(), uGlow: none(), uEye: none(), uSoft: none(), uDirt: none(), uDeep: none(), uNear2: none(), uFilm: { value: null as THREE.Data3DTexture | null }, uPart: v2(), uTexel: v2(), uPartG: v2(), uTexelG: v2(), uPart2: v2(), uTexel2: v2(), uSize2: v2(), uSunAt: { value: new THREE.Vector3() }, uSunC: { value: new THREE.Color() }, uFocus: { value: new THREE.Vector3() }, uExposure: num(1), uAspect: num(1), uTime: num(), uAdapt: num(1), uHurt: num(), uNearDeath: num(), uFlash: num(), uDark: num(), uWater: num(), uDazed: { value: 0 }, uGone: num(), uSlow: num(), uCine: num(), uBlur: num(), uDrops: num(), uWarp: none(), uBlood: none(), uRain: none(), uWarps: num(), uAround: none(), uPartA: v2(), uWord: none(), uWordAt: { value: new THREE.Vector4( 0.5, 0.5, 1, 1 ) }, uGrey: { value: new THREE.Vector4() }, uSplit: { value: new THREE.Vector2( 5, 6 ) }, uEven: { value: new THREE.Vector4(...EVEN) } },
  vertexShader: /* glsl */ `varying vec2 vUv; varying float vBright, vSun; uniform sampler2D uEye; uniform highp sampler2D uDeep; uniform vec3 uSunAt; uniform vec2 uPart; uniform float uExposure, uAdapt, uAspect;
    void main() {
      ${OVER}
      // Eyes open up in the dark and close a little in glare, but never all the way: night stays night.
      vBright = uExposure * mix( 1.0, clamp( pow( 0.3 / max( texelFetch( uEye, ivec2( 0 ), 0 ).r * uExposure, 0.002 ), 0.42 ), 0.72, 3.0 ), uAdapt );
      vSun = 0.0;
      if ( uSunAt.z > 0.0 ) for ( int i = 0; i < 12; i ++ ) {
        float a = float( i ) * 2.4, r = 0.018 * sqrt( float( i ) / 12.0 ); vec2 p = uSunAt.xy + vec2( cos( a ) / uAspect, sin( a ) ) * r;
        if ( p.x > 0.0 && p.y > 0.0 && p.x < 1.0 && p.y < 1.0 && textureLod( uDeep, p * uPart, 0.0 ).r > 0.99999 ) vSun += 1.0 / 12.0;
      }
      vSun *= uSunAt.z;
    }`,
  fragmentShader: /* glsl */ `varying vec2 vUv; varying float vBright, vSun; uniform sampler2D uTex, uGlow, uSoft, uDirt, uWarp, uBlood, uRain, uAround, uWord; uniform highp sampler2D uNear2; uniform vec2 uPartA, uSplit; uniform vec4 uGrey, uWordAt; uniform vec4 uEven; uniform vec2 uPart, uTexel, uPartG, uTexelG, uPart2, uTexel2, uSize2; uniform vec3 uSunAt, uSunC, uFocus;
    uniform float uAspect, uTime, uHurt, uDazed, uNearDeath, uFlash, uDark, uWater, uGone, uSlow, uCine, uBlur, uDrops, uWarps;
    ${FILM} ${WHOLE}
    float rimAt( vec2 p ) { p *= p; p *= p * p; return pow( max( p.x + p.y, 1e-8 ), 0.16667 ); }
    vec3 pic( vec2 p ) { return textureLod( uTex, clamp( p * uPart, uTexel * 0.5, uPart - uTexel * 0.5 ), 0.0 ).rgb; }
    vec3 glow( vec2 p ) { return textureLod( uGlow, clamp( p * uPartG, uTexelG * 0.5, uPartG - uTexelG * 0.5 ), 0.0 ).rgb; }
    vec3 softly( vec2 p ) { return textureLod( uSoft, clamp( p * uPart2, uTexel2, uPart2 - uTexel2 ), 0.0 ).rgb; }
    float off( float z ) { return z < 0.0 ? clamp( ( 0.2 + z ) * 7.0, 0.0, 1.0 ) * uFocus.z : clamp( abs( 1.0 - uFocus.x / z ) - 0.06, 0.0, 1.0 ) * uFocus.y; }
    void main() {
      vec2 o = vUv - 0.5, r = o * vec2( min( uAspect, 1.9 ), 1.0 ); float edge = dot( r, r ) / 1.04, wet = 0.0; vec2 uv = vUv, lean = vec2( 0.0 );
      if ( uWarps > 0.5 ) uv += textureLod( uWarp, vUv, 0.0 ).rg;
      if ( uWater > 0.0 ) uv += vec2( sin( vUv.y * 11.0 + uTime * 2.1 ), cos( vUv.x * 9.0 + uTime * 1.7 ) ) * 0.0045 * uWater * ( 1.0 - smoothstep( 0.4, 0.5, max( abs( o.x ), abs( o.y ) ) ) );
      if ( uDrops > 0.0 ) {
        // Rain on the lens: each drop comes, shows the world upside down, and dries. In play none falls where one looks for people.
        vec4 d = textureLod( uRain, vUv, 0.0 );
        if ( d.a > 0.0 ) {
          float life = fract( d.b * 23.0 + uTime * 0.09 ); lean = d.rg * 2.0 - 1.0; wet = d.a * step( d.b, uDrops * 0.75 ) * smoothstep( 0.0, 0.015, life ) * smoothstep( 1.0, 0.7, life ) * mix( smoothstep( 0.5, 0.85, rimAt( o * 2.0 ) ), 1.0, uCine );
          uv -= lean * vec2( 1.0 / uAspect, 1.0 ) * 0.13 * wet;
        }
      }
      vec3 c = pic( uv );
      // Stunned, one sees everything twice: the two pictures drift about each other until the eyes find together again.
      if ( uDazed > 0.0 ) { vec2 q = vec2( sin( uTime * 1.9 ), 0.6 * cos( uTime * 1.4 ) + 0.25 ) * 0.017 * uDazed; c = mix( pic( uv - q * 0.4 ), pic( uv + q ), 0.46 ); c *= 1.0 - 0.5 * uDazed * edge; }
      // Colours part at the rim only while something is wrong.
      float split = ( ( uHurt * 0.0035 + uNearDeath * 0.003 ) * smoothstep( 0.35, 0.8, edge ) + uSlow * 0.0022 + uFlash * 0.004 + uWater * 0.002 ) * edge * 3.0;
      if ( split > 0.0002 ) { c.r = pic( uv + o * split ).r; c.b = pic( uv - o * split ).b; }
      if ( uFocus.y + uFocus.z > 0.0 ) c = mix( c, softly( uv ), smoothstep( 0.03, 0.3, off( texelFetch( uNear2, clamp( ivec2( vUv * uSize2 ), ivec2( 0 ), ivec2( uSize2 ) - 1 ), 0 ).r ) ) );
      float haze = clamp( uBlur + wet * 0.45 + uWater * 0.5 + uGone * smoothstep( 0.1, 0.6, edge ) * 0.6, 0.0, 1.0 );
      vec3 g = glow( uv );
      if ( haze > 0.0 ) c = mix( c, whole( g ), haze * 0.88 );
      if ( wet > 0.0 ) c = c * ( 1.0 - 0.45 * wet * smoothstep( 0.55, 1.0, dot( lean, lean ) ) ) * ( 1.0 + 0.35 * wet * lean.y ) + g * wet * 0.25 * smoothstep( 0.25, 0.0, length( lean - vec2( - 0.45, 0.55 ) ) );
      vec3 dirt = textureLod( uDirt, vUv, 0.0 ).rgb;
      c += g * ( 0.07 + dirt * 0.2 );
      if ( vSun > 0.0 ) {
        // A little of what a real lens does when it looks into the sun: a veil, a thin streak, a few ghosts on the far side.
        vec2 s = ( vUv - uSunAt.xy ) * vec2( uAspect, 1.0 ), axis = ( uSunAt.xy - 0.5 ) * vec2( uAspect, 1.0 ), at = o * vec2( uAspect, 1.0 ); float d = length( s ), a = atan( s.y, s.x );
        float veil = 0.09 / ( 1.0 + d * d * 26.0 ) + 0.028 * ( 0.6 + 0.4 * sin( a * 7.0 + 1.3 ) * sin( a * 3.0 ) ) * exp( - d * 3.4 ) + 0.05 * exp( - abs( s.y ) * 90.0 ) * exp( - abs( s.x ) * 2.6 );
        vec3 f = uSunC * veil * ( 1.0 + dirt * 7.0 );
        float g1 = length( at + axis * 0.55 ), g2 = length( at + axis * 0.95 ), g3 = length( at - axis * 0.45 );
        f += vec3( 0.10, 0.30, 0.45 ) * smoothstep( 0.075, 0.05, g1 ) * 0.022 + vec3( 0.45, 0.22, 0.08 ) * smoothstep( 0.17, 0.15, g2 ) * smoothstep( 0.08, 0.17, g2 ) * 0.03 + vec3( 0.2, 0.4, 0.15 ) * smoothstep( 0.03, 0.018, g3 ) * 0.03;
        c += f * vSun;
      }
      // What lies in the dark comes up, what lies in the glare comes down, and the small lights and shades in both stay.
      vec2 around = textureLod( uAround, vUv * uPartA, 0.0 ).rg; float off2 = around.x * log2( dot( c, vec3( 0.25, 0.65, 0.1 ) ) / 0.18 + 0.002 ) + around.y + log2( vBright );
      c *= exp2( uEven.y * ( 1.0 - exp( min( off2 + 0.3, 0.0 ) * uEven.x / uEven.y ) ) - uEven.z * max( off2 - uEven.w, 0.0 ) );
      c *= vBright * ( 1.0 - edge * ( 0.3 + uSlow * 0.35 + uGone * 0.3 + uCine * 0.2 ) );
      if ( uWater > 0.0 ) {
        // Red goes first, then everything, into the green dark.
        float far = abs( texelFetch( uNear2, clamp( ivec2( vUv * uSize2 ), ivec2( 0 ), ivec2( uSize2 ) - 1 ), 0 ).r ); vec3 deep = mix( vec3( 0.03, 0.34, 0.36 ), vec3( 0.0, 0.07, 0.11 ), smoothstep( 0.75, 0.1, vUv.y ) );
        c = mix( c, mix( deep, c * vec3( 0.5, 0.95, 0.95 ), vec3( exp( - far * 0.3 ), exp( - far * 0.1 ), exp( - far * 0.09 ) ) ), uWater );
      }
      c = c * ( 1.0 + uFlash * 7.0 ) + uFlash * uFlash * vec3( 3.2, 3.0, 2.7 );
      c = film( c );
      float l = dot( c, vec3( 0.299, 0.587, 0.114 ) );
      // Hurt: the rim darkens and loses its colour, and blood creeps in from it. Near death it beats with the pulse. The middle two thirds stay as they are, to fight in.
      float bad = max( uHurt, uNearDeath );
      if ( bad > 0.01 ) {
        float beat = pow( 0.5 + 0.5 * sin( uTime * 7.0 ), 3.0 ), rim = smoothstep( 0.64 - 0.04 * beat * uNearDeath, 1.04, rimAt( abs( o * 2.0 ) ) );
        c = mix( c, vec3( l ), rim * bad * 0.8 );
        c *= mix( vec3( 1.0 ), vec3( 0.7, 0.36, 0.34 ), rim * bad ) * ( 1.0 - uNearDeath * rim * ( 0.45 + 0.3 * beat ) );
        vec2 b = textureLod( uBlood, vUv, 0.0 ).rg; float there = smoothstep( 1.0 - bad * 0.95, 1.12 - bad * 0.95, b.r );
        // Thin blood colours what is behind it, thick blood hides it, and its wet upper edge catches the light.
        vec2 slope = b.g - vec2( textureLod( uBlood, vUv + vec2( 0.0014, 0.0 ), 0.0 ).g, textureLod( uBlood, vUv + vec2( 0.0, 0.0025 ), 0.0 ).g ); float thick = smoothstep( 0.35, 1.0, b.g );
        vec3 red = mix( c * vec3( 0.62, 0.05, 0.05 ) + vec3( 0.16, 0.004, 0.004 ), vec3( 0.1, 0.0, 0.003 ) + c * vec3( 0.12, 0.0, 0.0 ), thick * 0.85 ) + vec3( 0.75, 0.5, 0.48 ) * smoothstep( 0.03, 0.12, dot( slope, vec2( - 0.45, 0.9 ) ) ) * ( 0.12 + 0.5 * l );
        c = mix( c, red, there * ( 0.86 + 0.1 * uNearDeath * beat ) );
      }
      c = mix( c, vec3( l ) * vec3( 0.86, 0.95, 1.06 ), uGone * 0.72 );
      c = mix( c, c * c * ( 3.0 - 2.0 * c ), uSlow * 0.5 );
      // The menus are black and white. What stands nearer than uSplit is lit up, or keeps its colours; all behind it goes dark, and may have a word written on it.
      if ( uGrey.x + uGrey.y > 0.0 ) {
        vec2 q = vUv * uSize2 - 0.5, f = fract( q ); ivec2 lo = ivec2( floor( q ) ), top = ivec2( uSize2 ) - 1;
        vec4 z = abs( vec4( texelFetch( uNear2, clamp( lo, ivec2( 0 ), top ), 0 ).r, texelFetch( uNear2, clamp( lo + ivec2( 1, 0 ), ivec2( 0 ), top ), 0 ).r, texelFetch( uNear2, clamp( lo + ivec2( 0, 1 ), ivec2( 0 ), top ), 0 ).r, texelFetch( uNear2, clamp( lo + ivec2( 1, 1 ), ivec2( 0 ), top ), 0 ).r ) );
        z = smoothstep( vec4( uSplit.x ), vec4( uSplit.y ), z ); float far = smoothstep( 0.0, 0.7, mix( mix( z.x, z.y, f.x ), mix( z.z, z.w, f.x ), f.y ) ), g = dot( c, vec3( 0.299, 0.587, 0.114 ) );
        c = mix( mix( c, vec3( clamp( g * 1.24 - 0.08, 0.0, 1.0 ) ), uGrey.y ), mix( c, vec3( clamp( g * 0.65 - 0.1, 0.0, 1.0 ) ), uGrey.x ), far );
        if ( uGrey.z > 0.0 ) { vec2 w = ( vUv - uWordAt.xy ) / uWordAt.zw + 0.5; if ( w.x > 0.0 && w.x < 1.0 && w.y > 0.0 && w.y < 1.0 ) { vec4 t = textureLod( uWord, w, 0.0 ); c = mix( c, t.rgb / max( t.a, 0.001 ), t.a * far * uGrey.z ); } }
      }
      gl_FragColor = vec4( c * ( 1.0 - uDark ), 1.0 );
    }`,
})

/** Smooths the stairs that several samples a pixel leave on bright edges, sharpens everything else a little, and brings a smaller picture to full size. */
const edges = () => pass(/* glsl */ `uniform sampler2D uTex; uniform vec2 uTexel, uPart; uniform float uSharp, uGrain, uTime, uBright;
  vec3 at( vec2 p ) { return textureLod( uTex, clamp( p, uTexel * 0.5, uPart - uTexel * 0.5 ), 0.0 ).rgb; }
  float lum( vec3 c ) { return dot( c, vec3( 0.299, 0.587, 0.114 ) ); }
  void main() {
    vec2 p = vUv * uPart; vec3 m = at( p ), n = at( p + vec2( 0.0, uTexel.y ) ), s = at( p - vec2( 0.0, uTexel.y ) ), e = at( p + vec2( uTexel.x, 0.0 ) ), w = at( p - vec2( uTexel.x, 0.0 ) );
    float lm = lum( m ), ln = lum( n ), ls = lum( s ), le = lum( e ), lw = lum( w ), lo = min( lm, min( min( ln, ls ), min( le, lw ) ) ), hi = max( lm, max( max( ln, ls ), max( le, lw ) ) ), range = hi - lo;
    vec3 c;
    if ( range < max( 0.05, hi * 0.13 ) ) {
      // Sharpening that holds back where there is contrast already.
      vec3 a = min( m, min( min( n, s ), min( e, w ) ) ), b = max( m, max( max( n, s ), max( e, w ) ) ), k = sqrt( clamp( min( a, 1.0 - b ) / max( b, 0.001 ), 0.0, 1.0 ) ) * - uSharp;
      c = clamp( ( m + ( n + s + e + w ) * k ) / ( 1.0 + 4.0 * k ), 0.0, 1.0 );
    } else {
      float lnw = lum( at( p + vec2( - uTexel.x, uTexel.y ) ) ), lne = lum( at( p + uTexel ) ), lsw = lum( at( p - uTexel ) ), lse = lum( at( p + vec2( uTexel.x, - uTexel.y ) ) );
      float across = abs( lnw + lsw - 2.0 * lw ) + 2.0 * abs( ln + ls - 2.0 * lm ) + abs( lne + lse - 2.0 * le ), down = abs( lnw + lne - 2.0 * ln ) + 2.0 * abs( lw + le - 2.0 * lm ) + abs( lsw + lse - 2.0 * ls );
      bool flat2 = across >= down; float a = flat2 ? ls : lw, b = flat2 ? ln : le, step2 = flat2 ? uTexel.y : uTexel.x, ga = a - lm, gb = b - lm; bool first = abs( ga ) >= abs( gb );
      float g = 0.25 * max( abs( ga ), abs( gb ) ), mean = 0.5 * ( ( first ? a : b ) + lm ); if ( first ) step2 = - step2;
      vec2 q = p, go = flat2 ? vec2( uTexel.x, 0.0 ) : vec2( 0.0, uTexel.y ); if ( flat2 ) q.y += step2 * 0.5; else q.x += step2 * 0.5;
      vec2 q1 = q - go, q2 = q + go; float d1 = lum( at( q1 ) ) - mean, d2 = lum( at( q2 ) ) - mean; bool r1 = abs( d1 ) >= g, r2 = abs( d2 ) >= g; float jump = 1.5;
      for ( int i = 0; i < 7 && ! ( r1 && r2 ); i ++ ) {
        if ( ! r1 ) { q1 -= go * jump; d1 = lum( at( q1 ) ) - mean; r1 = abs( d1 ) >= g; }
        if ( ! r2 ) { q2 += go * jump; d2 = lum( at( q2 ) ) - mean; r2 = abs( d2 ) >= g; }
        jump = i < 3 ? 2.0 : 4.0;
      }
      float t1 = flat2 ? p.x - q1.x : p.y - q1.y, t2 = flat2 ? q2.x - p.x : q2.y - p.y; bool one = t1 < t2;
      float end = ( ( one ? d1 : d2 ) < 0.0 ) != ( lm < mean ) ? 0.5 - min( t1, t2 ) / ( t1 + t2 ) : 0.0;
      float all = ( 2.0 * ( ln + ls + le + lw ) + lnw + lne + lsw + lse ) / 12.0, sub = smoothstep( 0.0, 1.0, clamp( abs( all - lm ) / range, 0.0, 1.0 ) ); sub = sub * sub * 0.55;
      end = max( end, sub ); if ( flat2 ) p.y += end * step2; else p.x += end * step2;
      c = at( p );
    }
    float grain = fract( 52.9829189 * fract( dot( gl_FragCoord.xy + fract( uTime * 7.13 ) * 317.0, vec2( 0.06711056, 0.00583715 ) ) ) ) - 0.5;
    c = pow( max( c, 0.0 ), vec3( uBright ) );
    gl_FragColor = vec4( c + grain * ( 0.0045 + uGrain * ( 1.0 - lum( c ) * 0.7 ) ), 1.0 );
  }`, { uTex: none(), uTexel: v2(), uPart: v2(), uSharp: num(0.1), uGrain: num(), uTime: num(), uBright: num(1) })

/** What sticks to it: painted once, by the helper, and the same however large the picture is. */
const glass = { uDirt: none(), uBlood: none(), uRain: none() }
export const glassReady = once(() => ask('glass').then(g => {
  const put = ({ d, w, h }: Sheet, flipY: boolean) => { const t = new THREE.DataTexture(d, w, h); t.minFilter = t.magFilter = THREE.LinearFilter; t.flipY = flipY; t.needsUpdate = true; return t }
  glass.uDirt.value = put(g.dirt, true); glass.uBlood.value = put(g.blood, true); glass.uRain.value = put(g.drops, false)
}))

export class Lens {
  private levels: THREE.WebGLRenderTarget[]; private ups: THREE.WebGLRenderTarget[]; private eyes: THREE.WebGLRenderTarget[]; private turn = 0
  readonly whole: THREE.WebGLRenderTarget; private flat: THREE.WebGLRenderTarget; private soft1: THREE.WebGLRenderTarget; private soft2: THREE.WebGLRenderTarget; private around: THREE.WebGLRenderTarget[]
  private down = down(); private up = up(); private eye = eye(); private soften = soften(); private survey = survey(); private spread = spread(); readonly print = print(); private edges = edges()
  fresh = true
  constructor(w: number, h: number, glow: number) {
    this.levels = Array.from({ length: glow }, (_, i) => sheet(w >> (i + 1), h >> (i + 1))); this.ups = this.levels.slice(0, -1).map(t => sheet(t.width, t.height))
    this.eyes = [0, 1].map(() => sheet(1, 1, { format: THREE.RedFormat, type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }))
    this.whole = sheet(w, h, SLIM); this.flat = sheet(w, h, { type: THREE.UnsignedByteType }); this.soft1 = sheet(w >> 1, h >> 1); this.soft2 = sheet(w >> 1, h >> 1)
    this.around = [0, 1].map(() => sheet(w >> 4, h >> 4, { format: THREE.RGFormat, type: THREE.HalfFloatType }))
    Object.assign(this.print.uniforms, glass)
  }
  /** How bright the last picture was, in one pixel. */
  get seen() { return this.eyes[this.turn].texture }
  get all() { return [this.down, this.up, this.eye, this.soften, this.survey, this.spread, this.print] }
  get last() { return [this.edges] }
  /** How light the player wants the picture: 1 is as it was made. Black stays black. */
  bright(k: number) { this.edges.uniforms.uBright.value = 1 / k }
  grade(film: THREE.Data3DTexture = noFilm) { this.print.uniforms.uFilm.value = film; this.fresh = true }
  /** Spreads what is bright. Wide and even, because every step down and up is smooth. */
  glow(p: Painter, w: number, h: number, dt: number) {
    const d = this.down.uniforms, u = this.up.uniforms, size = (i: number): [number, number] => [Math.max(1, w >> (i + 1)), Math.max(1, h >> (i + 1))]
    let from = this.whole, fw = w, fh = h
    this.levels.forEach((t, i) => {
      const [tw, th] = size(i)
      d.uTex.value = from.texture; d.uTexel.value.set(1 / from.width, 1 / from.height); d.uPart.value.set(fw / from.width, fh / from.height); d.uFirst.value = i ? 0 : 1
      p.draw(this.down, t, tw, th); from = t; fw = tw; fh = th
    })
    const e = this.eye.uniforms, last = this.levels[this.levels.length - 1], was = this.eyes[this.turn]; this.turn ^= 1
    e.uTex.value = last.texture; e.uWas.value = was.texture; e.uPart.value.set(fw / last.width, fh / last.height); e.uDt.value = dt; e.uFresh.value = this.fresh ? 1 : 0; this.fresh = false
    p.draw(this.eye, this.eyes[this.turn])
    for (let i = this.levels.length - 2; i >= 0; i--) {
      const same = this.levels[i], wide = i === this.levels.length - 2 ? last : this.ups[i + 1], [ww, wh] = size(i + 1), [tw, th] = size(i)
      u.uTex.value = wide.texture; u.uSame.value = same.texture; u.uTexel.value.set(1 / wide.width, 1 / wide.height); u.uPart.value.set(ww / wide.width, wh / wide.height)
      u.uTexel1.value.set(1 / same.width, 1 / same.height); u.uPart1.value.set(tw / same.width, th / same.height)
      p.draw(this.up, this.ups[i], tw, th)
    }
  }
  /** Finds how light it is around each place, without looking over edges. */
  even(p: Painter, w: number, h: number) {
    const [a, b] = this.around, s = this.survey.uniforms, u = this.spread.uniforms, sw = Math.max(1, w >> 4), sh = Math.max(1, h >> 4), tx = 1 / a.width, ty = 1 / a.height
    s.uTex.value = this.whole.texture; s.uTexel.value.set(1 / this.whole.width, 1 / this.whole.height); s.uPart.value.set(w / this.whole.width, h / this.whole.height)
    p.draw(this.survey, a, sw, sh)
    u.uPart.value.set(sw * tx, sh * ty); u.uTexel.value.set(tx, ty)
    for (const [from, to, x, y, solve] of [[a, b, tx, 0, 0], [b, a, 0, ty, 0], [a, b, tx, 0, 1], [b, a, 0, ty, 0]] as const) { u.uTex.value = from.texture; u.uStep.value.set(x, y); u.uSolve.value = solve; p.draw(this.spread, to, sw, sh) }
  }
  /** Softens what is out of focus. `focus` is how far away things are sharp, how soft the rest gets, and how soft the near end of the gun. */
  focus(p: Painter, w: number, h: number, near2: THREE.Texture, focus: THREE.Vector3) {
    const u = this.soften.uniforms, hw = w >> 1, hh = h >> 1
    u.uNear2.value = near2; u.uSize2.value.set(hw, hh); u.uFocus.value.copy(focus)
    for (const [from, to, fw, fh, tight] of [[this.whole, this.soft1, w, h, 1], [this.soft1, this.soft2, hw, hh, 0.35]] as const) {
      u.uTex.value = from.texture; u.uPart.value.set(fw / from.width, fh / from.height); u.uTexel.value.set(0.5 / from.width, 0.5 / from.height); u.uTight.value = tight
      p.draw(this.soften, to, hw, hh)
    }
  }
  finish(p: Painter, w: number, h: number, near2: THREE.Texture, deep: THREE.Texture, time: number, sharp: number, grain: number) {
    const u = this.print.uniforms, g = this.ups[0], e = this.edges.uniforms, hw = w >> 1, hh = h >> 1
    u.uTex.value = this.whole.texture; u.uPart.value.set(w / this.whole.width, h / this.whole.height); u.uTexel.value.set(1 / this.whole.width, 1 / this.whole.height)
    u.uGlow.value = g.texture; u.uPartG.value.set(hw / g.width, hh / g.height); u.uTexelG.value.set(1 / g.width, 1 / g.height)
    u.uAround.value = this.around[0].texture; u.uPartA.value.set((w >> 4) / this.around[0].width, (h >> 4) / this.around[0].height)
    u.uSoft.value = this.soft2.texture; u.uPart2.value.set(hw / this.soft2.width, hh / this.soft2.height); u.uTexel2.value.set(0.5 / this.soft2.width, 0.5 / this.soft2.height); u.uSize2.value.set(hw, hh)
    u.uNear2.value = near2; u.uDeep.value = deep; u.uEye.value = this.eyes[this.turn].texture; u.uTime.value = time % 100
    p.draw(this.print, this.flat, w, h)
    e.uTex.value = this.flat.texture; e.uTexel.value.set(1 / this.flat.width, 1 / this.flat.height); e.uPart.value.set(w / this.flat.width, h / this.flat.height); e.uSharp.value = sharp; e.uGrain.value = grain; e.uTime.value = time % 10
    p.draw(this.edges, null)
  }
  dispose() { for (const t of [...this.levels, ...this.ups, ...this.eyes, this.whole, this.flat, this.soft1, this.soft2, ...this.around]) t.dispose(); retire([...this.all, ...this.last]) }
}

