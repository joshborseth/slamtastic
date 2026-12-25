/** Patterns for cloth, `CAMOS` in shared/look.ts: small pictures drawn by tools/camo.py that only say where which tone goes. The cloth's own colour does the rest. */
import * as THREE from 'three'
import { CAMOS } from '../../shared/look.ts'
import { texture } from './materials.ts'

const none = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); none.needsUpdate = true
/** The picture for a pattern by its number in `CAMOS`. It repeats; a repeat is about 40 cm of cloth. */
export const camo = (i: number): THREE.Texture => (i > 0 && i < CAMOS.length ? texture(`/tex/camo/${CAMOS[i].toLowerCase()}.webp`) : none)
/** GLSL: `camouflage( colour, texture2D( pattern, uv ).rgb )`. */
export const CAMO = /* glsl */ `
  vec3 camouflage( vec3 c, vec3 tones ) {
    vec3 dark = c * 0.22 + 0.003, second = c * vec3( 0.5, 0.56, 0.48 ), pale = c * 1.7 + vec3( 0.035, 0.03, 0.02 );
    return c * max( 0.0, 1.0 - tones.r - tones.g - tones.b ) + dark * tones.r + second * tones.g + pale * tones.b;
  }`
