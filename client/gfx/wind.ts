/** Wind, for everything that bends in it: crowns, bushes, grass. One gust field, so neighbours move together. */
import * as THREE from 'three'
import { shared } from './materials.ts'
import { common } from './numbers.ts'
import { packed } from './pack.ts'
import type { PropInfo } from '../../shared/props.ts'

/** Which way it blows and how hard (1 is a fresh breeze). */
export const wind = { value: new THREE.Vector3(0.8, 0.6, 1) }
/** Where people stand, so grass leans away from them: x, y, z, and how strongly. */
export const feet = { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, -999, 0, 0)) }
/** Tells the grass who stands in it: whoever looks, and everybody else. */
export function tread(eye: THREE.Vector3, others: Iterable<{ at: THREE.Vector3; seen: { alive: boolean } | null }>) {
  let n = 0; feet.value[n++].set(eye.x, eye.y - 1.5, eye.z, 1)
  for (const o of others) if (o.seen?.alive && n < 8 && Math.hypot(o.at.x - eye.x, o.at.z - eye.z) > 0.7) feet.value[n++].set(o.at.x, o.at.y, o.at.z, 1)
  while (n < 8) feet.value[n++].w = 0
}

export const WIND = /* glsl */ `
  uniform vec3 uWind; uniform float uTime;
  /** How hard it blows at a place just now, 0 to about 1.6. */
  float gust( vec2 p ) {
    float along = dot( p, uWind.xy );
    return uWind.z * ( 0.55 + 0.3 * sin( along * 0.11 - uTime * 1.1 ) + 0.22 * sin( along * 0.37 + p.x * 0.13 - uTime * 2.3 ) + 0.12 * sin( p.y * 0.9 - uTime * 3.7 ) );
  }`
/** `whole` is the height at which a tree moves by its full sway, `leaf` is 1 for leaves. */
const BEND = (kind: NonNullable<PropInfo['wind']>, leaf: boolean) => /* glsl */ `
  {
    #ifdef USE_INSTANCING
      vec3 root = ( modelMatrix * instanceMatrix[ 3 ] ).xyz; mat3 turn = mat3( instanceMatrix );
    #else
      vec3 root = modelMatrix[ 3 ].xyz; mat3 turn = mat3( 1.0 );
    #endif
    vec3 w = turn * transformed; float big = length( turn[ 1 ] ), up = max( w.y, 0.0 ), out1 = length( w.xz );
    float g = gust( root.xz + w.xz * 0.5 ), phase = dot( root.xz, vec2( 1.7, 2.9 ) );
    vec3 push = vec3( 0.0 );
    ${kind === 'tree' ? /* glsl */ `
      float lean = up * up * 0.0024 / max( big, 0.4 );
      push.xz = uWind.xy * lean * ( g + 0.25 * sin( uTime * 1.3 + phase ) );
      push.y = - out1 * 0.018 * sin( uTime * 1.9 + phase + atan( w.z, w.x ) * 2.0 ) * g;
      ${leaf ? 'push += vec3( sin( uTime * 5.3 + w.x * 2.1 + w.y * 1.7 ), sin( uTime * 6.1 + w.z * 2.7 + w.x ), cos( uTime * 4.7 + w.z * 1.9 + w.y * 2.3 ) ) * 0.018 * ( 0.4 + g ) * min( out1, 1.5 );' : ''}`
    : kind === 'hang' ? 'push.xz = uWind.xy * - w.y * 0.05 * ( g + 0.5 * sin( uTime * 1.7 + phase ) );'
    : /* glsl */ `
      float part = clamp( up * 1.6, 0.0, 1.0 );
      push.xz = uWind.xy * part * ( 0.05 * g + 0.03 * sin( uTime * 3.1 + phase + w.x * 3.0 ) );
      push.y = sin( uTime * 4.3 + phase + ( w.x + w.z ) * 5.0 ) * 0.012 * out1 * g;
      for ( int i = 0; i < 8; i ++ ) {
        vec3 from = root + w - uFeet[ i ].xyz; float d = length( from.xz ), near = ( 1.0 - smoothstep( 0.15, 0.85, d ) ) * uFeet[ i ].w * ( 1.0 - smoothstep( 0.8, 1.6, abs( from.y ) ) );
        push += vec3( from.x, - 0.55 * d, from.z ) / max( d, 0.05 ) * near * part * 0.4;
      }`}
    // Back into the space of the copy: its turn is a rotation times its size.
    transformed += transpose( turn ) * push / dot( turn[ 0 ], turn[ 0 ] );
  }`
const HEAD = (kind: NonNullable<PropInfo['wind']>) => `#include <common>\n${WIND}\n${kind === 'plant' ? 'uniform vec4 uFeet[ 8 ];' : ''}`
const uniforms = common({ uWind: wind, uTime: shared.time, uFeet: feet })

/** Light that shines through a leaf from behind, and leaves that stay whole far away. */
const LEAF: [string, string][] = [
  ['#include <alphatest_fragment>', /* glsl */ `
    // Small copies of the picture lose their thin parts: sharpen the edge to one pixel.
    #ifdef USE_ALPHATEST
      diffuseColor.a = ( diffuseColor.a - alphaTest ) / max( fwidth( diffuseColor.a ), 0.0001 ) + 0.5;
      if ( diffuseColor.a < 0.02 ) discard;
    #endif`],
  ['#include <lights_fragment_end>', /* glsl */ `
    // Leaves shade each other from most of the sky they would mirror. Without this they turn pale blue.
    #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
      radiance *= 0.18;
    #endif
    // What reaches a leaf in the shade has come through other leaves: less blue than the open sky.
    irradiance = mix( irradiance, dot( irradiance, vec3( 0.3, 0.55, 0.15 ) ) * vec3( 1.0, 1.06, 0.72 ), 0.6 );
    #include <lights_fragment_end>
    #if NUM_DIR_LIGHTS > 0
      float through = max( dot( - normal, directionalLights[ 0 ].direction ), 0.0 ) * 0.65 + pow( max( dot( - normalize( vViewPosition ), directionalLights[ 0 ].direction ), 0.0 ), 6.0 ) * 0.5;
      reflectedLight.directDiffuse += through * directLight.color * diffuseColor.rgb * vec3( 0.95, 1.05, 0.35 ) * RECIPROCAL_PI;
    #endif
    // The light of the sky comes through as well, so nothing green looks grey from below.
    reflectedLight.indirectDiffuse += irradiance * 0.4 * diffuseColor.rgb * vec3( 1.0, 1.1, 0.5 ) * RECIPROCAL_PI;`],
]

/** What a material needs so its shape bends. */
export function sway(kind: PropInfo['wind'], leaf: boolean, more: [string, string][] = []) {
  const patch: [string, string][] = more.length ? [['#include <uv_vertex>', `#include <uv_vertex>\n${more[0][1]}`]] : []
  return {
    uniforms: kind ? uniforms : undefined,
    // Leaves do not shade themselves, so light can come through them from behind.
    vertex: [...(leaf ? [['#include <common>', '#include <common>\nuniform vec3 uSun;'], ['#include <shadowmap_vertex>', 'worldPosition.xyz += uSun * 0.14;\n#include <shadowmap_vertex>']] as [string, string][] : []), ...patch, ...(kind ? [['#include <common>', HEAD(kind)], ['#include <begin_vertex>', `#include <begin_vertex>\n${BEND(kind, leaf)}`]] as [string, string][] : [])],
    fragment: leaf ? LEAF : [],
  }
}

const depths = new Map<string, THREE.MeshDepthMaterial>()
/** Shadows of the same shapes, for packs. */
export function swayDepth(kind: PropInfo['wind'], leaf: THREE.Texture | null) {
  const key = `${kind}${leaf?.uuid}`
  let m = depths.get(key)
  if (!m) {
    depths.set(key, (m = new THREE.MeshDepthMaterial(leaf ? { map: leaf, alphaTest: 0.35, side: THREE.DoubleSide } : {})))
    if (kind) {
      m.onBeforeCompile = s => {
        Object.assign(s.uniforms, uniforms)
        s.vertexShader = s.vertexShader.replace('#include <common>', HEAD(kind)).replace('#include <begin_vertex>', `#include <begin_vertex>\n${BEND(kind, !!leaf)}`)
      }
      m.customProgramCacheKey = () => `sway${kind}${leaf ? 'leaf' : ''}`
    }
    if (leaf) {
      const drop = () => { leaf.removeEventListener('dispose', drop); depths.delete(key); m!.dispose() }
      leaf.addEventListener('dispose', drop)
    }
    packed(m)
  }
  return m
}
