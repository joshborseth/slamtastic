/** What is thrown, and the needle: frag, semtex, stun, smoke, stim. In the hand, in the air, on the ground and on the bench it is the same thing.
 *  Each stands upright about the middle of the fist: fuse, lamp or needle are on top (+y), levers hang at -z. */
import * as THREE from 'three'
import * as L from '../../../shared/layout.ts'
import { free } from '../free.ts'
import { gear3D } from '../guns.ts'
import { machine, type Machine } from './kit.ts'

export type Kind = 'frag' | 'semtex' | 'stun' | 'smoke' | 'stim'
/** By what the rules call it while it flies. */
export const FLYING: Readonly<Record<number, Kind>> = { [L.T_FRAG]: 'frag', [L.T_SEMTEX]: 'semtex', [L.T_STUN]: 'stun', [L.T_SMOKE]: 'smoke' }
export type Equipment = THREE.Group & { ready: Promise<void>; dispose(): void }
const LIVE = new THREE.Color(1, 0.16, 0.03)
/** What burns on it: the groove near the foot of a frag, the lamp of a semtex. */
const lamp = (kind: Kind, at: Record<string, THREE.Vector3>): ((m: Machine) => void) | null => kind === 'frag' ? m => m.hoop(0.0186, 0.0016, 0x220500, { at: [0, at.band.y, 0], turn: [Math.PI / 2, 0, 0], glow: 9 }, 6.2832, 24)
  : kind === 'semtex' ? m => m.add(new THREE.SphereGeometry(0.0036, 12, 8), 0x220500, { at: [at.semtex.x, at.semtex.y, at.semtex.z], glow: 9 }) : null
/** Stands there at once and gets its body when that is loaded (`ready`). `layer` 1 is the player's own hands. */
export function equipment(kind: Kind, layer = 0): Equipment {
  let gone = false; const mine: THREE.Material[] = []
  const g = Object.assign(new THREE.Group(), { ready: Promise.resolve(), dispose() { gone = true; for (const m of mine.splice(0)) m.dispose(); free(g) } })
  g.ready = gear3D(kind, layer).then(({ root, at, skin }) => {
    if (gone) { skin.dispose(); return }
    mine.push(skin); const burns = lamp(kind, at); if (burns) { const light = machine(`lamp-${kind}`, { value: LIVE }, layer, burns); mine.push(light.material as THREE.Material); root.add(light) }
    g.add(root)
  })
  return g
}
