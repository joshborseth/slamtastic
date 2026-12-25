/** Work for the next match, done while the player is still in the menus: what every match shows and no menu does is put together, and the card builds its programs, one after the other. Then the same for what the next place is painted with. */
import * as THREE from 'three'
import * as L from '../../shared/layout.ts'
import { Effects } from '../gfx/fx.ts'
import { gun3D } from '../gfx/guns.ts'
import { Hands } from '../gfx/hands.ts'
import { fitKit } from '../gfx/kit3d.ts'
import { Bomb, core, grenade, OURS, Ring, Zone } from '../gfx/things.ts'
import type { View } from '../gfx/view.ts'
import { samples } from '../gfx/world.ts'
import { settings } from '../settings.ts'
import { round } from './shots.ts'

/** Held until the match has its own, so their pictures stay on the card. */
let hands: Hands | null = null, guns: { dispose(): void }[] = []
export function letGo() { hands?.dispose(); for (const g of guns) g.dispose(); hands = null; guns = [] }

const nowhere = () => 99, gun = async (id: number, kit = 0) => { const g = await gun3D(id, { ...settings.look, camos: [...settings.camos] }, 1); await fitKit(g, kit, 1); guns.push(g); return g.root }
const KIT: ((view: View) => THREE.Object3D | Promise<THREE.Object3D>)[] = [
  async () => { hands?.dispose(); const h = (hands = new Hands(settings.look)); await h.carry([], settings.look); for (let i = 0; i < 60 && !h.arms; i++) await new Promise(r => setTimeout(r, 50)); return h.root },
  () => gun(settings.gun, settings.kit), () => gun(L.SIDEARM), v => new Effects(nowhere, v.camera).group, round, () => core(), () => core(1), () => grenade(), () => grenade(1), () => new Bomb(),
  () => new Zone([0, 0, 0], [1, 1, 1], nowhere).mesh, () => new Ring(1.4, OURS).group,
]
let done = 0, busy = false
const known = new Set<string>()
/** `place` is the one whose files are all here, or nothing. `off` ends it, and the next call goes on from there. `rest` waits for a moment when nobody uses the menus. */
export async function early(view: View, place: string, off: AbortSignal, rest: () => Promise<unknown>) {
  if (busy || view.lost) return
  busy = true
  try {
    while (done < KIT.length) { const o = await KIT[done](view); off.throwIfAborted(); await view.learn(o, off, rest); done++ }
    if (place && !known.has(place)) { for await (const o of samples()) await view.learn(o, off, rest); known.add(place) }
  } catch (e) { if (!off.aborted) { console.warn('Not ready ahead:', e); done++; known.add(place) } } finally { busy = false }
}
