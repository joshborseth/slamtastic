/** What standing smoke hides. Everything that shines or floats asks here how much of it still gets to the eye, so nothing is ever drawn on top of a cloud that stands before it. */
import * as THREE from 'three'
import * as L from '../../../shared/layout.ts'
import { common } from '../numbers.ts'

/** The room one cloud can fill, in cells of half a metre, and how many can stand at once: two for each of eight players. */
export const CELL = 0.5, NX = 20, NY = 14, NZ = 20, MANY = 16
/** The row of cells the cloud starts in. How much lower than wide it is, up and down. */
export const LOW = 6, UP = 0.8, DOWN = 0.62
/** How thick smoke is: this much of the light is lost on a metre. Two metres of it hide everything. */
export const THICK = 5
/** Over which part of its size the edge goes from nothing to thick, and how rough it is. */
export const EDGE = 0.13, ROUGH = 0.3
const far = (n: number) => n.toFixed(3)

/** `uFog` holds the rooms side by side: is there air in a cell (red), and how far has smoke to go to get there (green). `uFogAt` is where the first cell of each is and which room it has, `uFogNow` how far it has spread, how thick it still is, which billows it shows and how far they push its edge in and out. */
export const fogs = common({ uFog: { value: null as THREE.Texture | null }, uFogAt: { value: new Float32Array(MANY * 4) }, uFogNow: { value: new Float32Array(MANY * 4) }, uFogs: { value: 0 } })

/** `inFog(place, cloud)`: the two channels. `clearTo(eye, place)`: how much of what is at a place gets to the eye, from 0 to 1. */
export const VEIL = /* glsl */ `
  uniform highp sampler3D uFog; uniform vec4 uFogAt[ ${MANY} ], uFogNow[ ${MANY} ]; uniform int uFogs;
  const vec3 FOG_WIDE = vec3( ${far(L.SMOKE_WIDE * 1.17)}, ${far(L.SMOKE_WIDE * 1.17 * UP)}, ${far(L.SMOKE_WIDE * 1.17)} );
  vec2 inFog( vec3 p, int i ) {
    vec3 q = ( p - uFogAt[ i ].xyz ) * ${far(1 / CELL)};
    if ( any( lessThan( q, vec3( 0.0 ) ) ) || any( greaterThan( q, vec3( ${NX - 1}.0, ${NY - 1}.0, ${NZ - 1}.0 ) ) ) ) return vec2( 0.0, 1.3 );
    q.z += uFogAt[ i ].w * ${NZ}.0; vec2 v = textureLod( uFog, ( q + 0.5 ) / vec3( ${NX}.0, ${NY}.0, ${NZ * MANY}.0 ), 0.0 ).rg; return vec2( smoothstep( 0.1, 0.5, v.r ), v.g * 1.3 );
  }
  // The part of a way that lies in the round of a cloud: begin and end, from 0 to 1 of \`ray\`.
  vec2 roundOf( vec3 eye, vec3 ray, int i ) {
    vec3 k = 1.0 / FOG_WIDE, o = ( eye - uFogAt[ i ].xyz - vec3( ${far((NX - 1) / 2 * CELL)}, ${far(LOW * CELL)}, ${far((NZ - 1) / 2 * CELL)} ) ) * k, d = ray * k;
    float a = dot( d, d ), b = dot( o, d ), h = b * b - a * ( dot( o, o ) - 1.0 ); if ( h <= 0.0 ) return vec2( 0.0 );
    h = sqrt( h ); return clamp( vec2( - b - h, - b + h ) / a, 0.0, 1.0 );
  }
  float clearTo( vec3 eye, vec3 p ) {
    float sum = 0.0; vec3 ray = p - eye; float l = length( ray );
    for ( int i = 0; i < uFogs; i ++ ) {
      vec2 t = roundOf( eye, ray, i ); if ( t.y <= t.x ) continue; float s = ( t.y - t.x ) / 8.0;
      for ( int k = 0; k < 8; k ++ ) { vec2 v = inFog( eye + ray * ( t.x + s * ( float( k ) + 0.5 ) ), i ); sum += v.r * smoothstep( 0.0, ${far(EDGE)}, uFogNow[ i ].x - v.g ) * uFogNow[ i ].y * s * l; }
    }
    return exp( - ${far(THICK)} * sum );
  }`
