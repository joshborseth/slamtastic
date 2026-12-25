/** The colours that tell friend from foe in the world, made from the two the player chose. They change in place, so whatever holds one follows. */
import * as THREE from 'three'
import { onSettings, sides } from '../settings.ts'

/** Lamps, zones, flames: ours and theirs. */
export const OURS = new THREE.Color(), THEIRS = new THREE.Color()
/** The light on people. Whatever the colour, both sides are equally bright. */
export const FRIEND = new THREE.Color(), FOE = new THREE.Color()
/** How much of that light is on: 1 in the fight, 0 in films. */
export const LIGHT = { value: 1 }
/** What cloth and gear take on, light and dark as they are: ours, theirs. */
export const DYES = [new THREE.Color(), new THREE.Color()] as const
/** How bright a colour is on cloth. */
export const lum = (c: THREE.Color) => c.r * 0.25 + c.g * 0.65 + c.b * 0.1
const WHITE = new THREE.Color(1, 1, 1)
function choose() {
  for (const [i, at] of [OURS, THEIRS].entries()) {
    at.set(sides()[i]); const dye = DYES[i].copy(at)
    ;[FRIEND, FOE][i].copy(at).multiplyScalar(1.45 / (at.r * 0.2126 + at.g * 0.7152 + at.b * 0.0722))
    dye.multiplyScalar(1 / lum(dye)).lerp(WHITE, 0.45)
  }
}
choose(); onSettings(choose)
