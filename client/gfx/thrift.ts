/** Work that would be done for nothing: light worked out where none falls, one picture read three times for one answer, and surfaces nobody will see because something stands before them. The picture is the same without it. */
import * as THREE from 'three'

const chunk = THREE.ShaderChunk as Record<string, string>
const swap = (name: string, a: string, b: string) => { if (!chunk[name].includes(a)) throw new Error(`three.js has changed: ${name}`); chunk[name] = chunk[name].replaceAll(a, b) }
// How a surface mirrors, seen from the eye, is looked up once and not three times.
swap('lights_physical_pars_fragment', 'uniform sampler2D dfgLUT;', 'uniform sampler2D dfgLUT; vec2 dfgSeen;')
swap('lights_physical_pars_fragment', 'vec2 fab = texture2D( dfgLUT, vec2( roughness, dotNV ) ).rg;', 'vec2 fab = dfgSeen;')
swap('lights_physical_pars_fragment', 'vec2 dfgV = texture2D( dfgLUT, vec2( material.roughness, dotNV ) ).rg;', 'vec2 dfgV = dfgSeen;')
swap('lights_fragment_begin', 'vec3 geometryClearcoatNormal = vec3( 0.0 );', `vec3 geometryClearcoatNormal = vec3( 0.0 );
  #ifdef STANDARD
    dfgSeen = texture2D( dfgLUT, vec2( material.roughness, saturate( dot( geometryNormal, geometryViewDir ) ) ) ).rg;
  #endif`)
// The sun asks for its shadow only where a surface faces it, and shines only where the shadow lets it. `BACKLIT` things let light through from behind, and lacquer has a slope of its own.
swap('lights_fragment_begin', 'getDirectionalLightInfo( directionalLight, directLight );', `getDirectionalLightInfo( directionalLight, directLight );
    #if ! defined( BACKLIT ) && ! defined( USE_CLEARCOAT )
      if ( dot( geometryNormal, directLight.direction ) <= 0.0 ) { directLight.visible = false; directLight.color = vec3( 0.0 ); }
    #endif`)
const shine = chunk.lights_fragment_begin.indexOf('RE_Direct(', chunk.lights_fragment_begin.indexOf('getDirectionalLightInfo'))
chunk.lights_fragment_begin = `${chunk.lights_fragment_begin.slice(0, shine)}if ( max( directLight.color.r, directLight.color.b ) > 0.0 ) ${chunk.lights_fragment_begin.slice(shine)}`

// Three.js finds out whether a list for the card holds numbers by comparing its first entry with one, and a vector becomes a text for that, each time. This is quicker, and just as little of a number.
for (const V of [THREE.Vector2, THREE.Vector3, THREE.Vector4, THREE.Color, THREE.Matrix4]) (V.prototype as { valueOf(): unknown }).valueOf = () => NaN

/** Roughness, metal and shade of most surfaces are one picture: read it once. */
export function once(m: THREE.MeshStandardMaterial): [string, string][] {
  const arm = m.roughnessMap; if (!arm) return []
  return [
    ...(m.metalnessMap === arm ? [['#include <metalnessmap_fragment>', chunk.metalnessmap_fragment.replace('texture2D( metalnessMap, vMetalnessMapUv )', 'texelRoughness')] as [string, string]] : []),
    ...(m.aoMap === arm ? [['#include <aomap_fragment>', chunk.aomap_fragment.replace('texture2D( aoMap, vAoMapUv )', 'texelRoughness')] as [string, string]] : []),
  ]
}

/** Draws only how far away a thing is, a hair further than it is, so its own surface passes and whatever stands behind it does not. */
const veil = new THREE.ShaderMaterial({
  vertexShader: 'void main() {\n#include <begin_vertex>\n#include <project_vertex>\n}', fragmentShader: 'void main() { gl_FragColor = vec4( 1.0 ); }',
  colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 8,
})
const first = <T extends THREE.Mesh>(m: T) => { m.renderOrder = -1000; m.castShadow = m.receiveShadow = false; m.name = 'ahead'; return m }
/** All walls of a map in one go, before everything else. */
export function wallsAhead(groups: { pos: Float32Array; idx: Uint16Array | Uint32Array }[]) {
  const size = (k: 'pos' | 'idx') => groups.reduce((n, g) => n + g[k].length, 0), pos = new Float32Array(size('pos')), idx = new Uint32Array(size('idx')); let p = 0, q = 0
  for (const g of groups) { pos.set(g.pos, p); for (const i of g.idx) idx[q++] = p / 3 + i; p += g.pos.length }
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)).setIndex(new THREE.BufferAttribute(idx, 1)), m = first(new THREE.Mesh(geo, veil))
  m.matrixAutoUpdate = false
  return m
}
/** The same for copies of a prop. They share their places with the real ones. */
export const propsAhead = (geo: THREE.BufferGeometry) => first(new THREE.InstancedMesh(geo, veil, 0))
