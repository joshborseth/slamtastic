/** What light and haze do to things in the air, and how they fly. Shared by every batch of effects. */
import * as THREE from 'three'
import { AIR, air, CALM, deep, eyes } from '../air.ts'
import { FLARES_HEAD, uniforms } from '../materials.ts'
import { common } from '../numbers.ts'
import { fogs, VEIL } from './veil.ts'

/** When whatever is born now was born: the time of the next picture. */
export const spawn = { now: 0 }
/** The time of the picture, which runs slower in slow motion, and the wind. */
export const clock = common({ uNow: { value: 0 }, uWind: { value: new THREE.Vector3(0.5, 0, 0.25) } })
export const airUniforms = { ...uniforms, ...air, ...deep, ...eyes, ...clock, ...fogs }

export const HEAD = /* glsl */ `
  uniform highp sampler3D uP0, uP1, uP2; uniform vec3 uOrigin, uStep, uCount, uSun, uGlow, uWind; uniform float uNow;
  ${FLARES_HEAD}
  ${AIR}
  ${CALM}
  ${VEIL}
  // Light from the baked probes: the mean, and which way it leans.
  void skyAt( vec3 p, out vec3 mean, out vec3 lean ) {
    vec3 at = ( ( p - uOrigin ) / uStep + 0.5 ) / uCount; vec4 r = textureLod( uP0, at, 0.0 ), g = textureLod( uP1, at, 0.0 ), b = textureLod( uP2, at, 0.0 );
    mean = max( vec3( r.x, g.x, b.x ), vec3( 0.004 ) ); lean = ( r.yzw + g.yzw + b.yzw ) / ( mean.r + mean.g + mean.b );
  }
  void flaresAt( vec3 p, out vec3 tint, out vec3 way ) {
    tint = vec3( 0.0 ); way = vec3( 0.0, 0.0001, 0.0 );
    for ( int i = 0; i < uFlares; i ++ ) { vec3 to = uFlareAt[ i ].xyz - p; float d2 = dot( to, to ), e = 1.0 - d2 / ( uFlareAt[ i ].w * uFlareAt[ i ].w ); if ( e <= 0.0 ) continue; vec3 c = uFlareTint[ i ].rgb * e * e / ( d2 + 0.8 ); tint += c; way += to * inversesqrt( d2 + 0.01 ) * ( c.r + c.g + c.b ); }
    way = normalize( way ); tint *= 0.318; tint /= 1.0 + dot( tint, vec3( 0.12 ) );
  }
  // Where something thrown is after t seconds. move: fall, drag, height of the floor, bounce.
  void fly( vec3 p0, vec3 v0, vec4 move, float windy, float t, out vec3 p, out vec3 v ) {
    float k = max( move.y, 0.001 ), e = exp( - k * t ), run = ( 1.0 - e ) / k;
    if ( move.w > 0.0 ) {
      p = p0 + v0 * run; v = v0 * e; float y = max( p0.y - move.z, 0.0 ), vy = v0.y, g = move.x, left = t; bool rests = true;
      for ( int i = 0; i < 4; i ++ ) { float hit = ( vy + sqrt( vy * vy + 2.0 * g * y ) ) / g; if ( left < hit ) { rests = false; break; } left -= hit; vy = ( g * hit - vy ) * move.w; y = 0.0; }
      if ( rests ) { p.y = move.z; v.y = 0.0; } else { p.y = move.z + y + vy * left - 0.5 * g * left * left; v.y = vy - g * left; }
    } else { vec3 end = vec3( 0.0, - move.x / k, 0.0 ) + uWind * windy; p = p0 + end * t + ( v0 - end ) * run; v = end + ( v0 - end ) * e; }
  }`
