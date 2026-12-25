/** How light becomes colour. The film of each place is a small box of colours that the helper works out once, so it costs one look-up a pixel. */
import * as THREE from 'three'
import type { GameMap } from '../../shared/map.ts'
import { HIGH, LOW, N } from '../helper/film.ts'
import { ask } from '../helper.ts'

/** Turns light into a place in the box. */
export const FILM = /* glsl */ `uniform highp sampler3D uFilm;
  vec3 film( vec3 c ) { return textureLod( uFilm, clamp( ( log2( c + ${2 ** LOW} ) - ${LOW}.0 ) / ${HIGH - LOW}.0, 0.0, 1.0 ) * ${((N - 1) / N).toFixed(6)} + ${(0.5 / N).toFixed(6)}, 0.0 ).rgb; }`

const box = (d: Uint16Array<ArrayBuffer>, n: number) => {
  const t = new THREE.Data3DTexture(d, n, n, n)
  t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true
  return t
}
/** Black, for as long as there is no place to look at. */
export const noFilm = box(new Uint16Array(4), 1)
/** Eyes and cameras get used to the colour of the sun, nearly half of the way: white paint in it is white, and what lies in the shade turns cool. A blue moon stays blue. */
export async function filmOf(m: GameMap) {
  const s = m.sunColor, l = s[0] * 0.25 + s[1] * 0.65 + s[2] * 0.1, k = s[0] > s[2] ? 0.42 : 0.12, own = m.grade?.gain ?? [1, 1, 1]
  return box(await ask('film', { ...m.grade, gain: s.map((v, i) => (l / v) ** k * own[i]) as [number, number, number] }), N)
}
