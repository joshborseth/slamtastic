/** Work for the next match, done while the player is still in the menus: what every match shows and no menu does is put together, and the card builds its programs, one after the other. Then the same for what the next place is painted with. */
import * as THREE from 'three'
import * as L from '../../shared/layout.ts'
import { Effects } from '../gfx/fx.ts'
import { gun3D } from '../gfx/guns.ts'
import { Hands } from '../gfx/hands.ts'
import { fitKit } from '../gfx/kit3d.ts'
import { Bomb, core, equipment, Ground } from '../gfx/things.ts'
import type { Kind } from '../gfx/things/equipment.ts'
import { Soldier } from '../gfx/soldier.ts'
import { spread } from '../gfx/spread.ts'
import type { View } from '../gfx/view.ts'
import { samples, type Plan } from '../gfx/world.ts'
import { settings } from '../settings.ts'
import { round } from './shots.ts'

/** Held until the match has its own, so their pictures stay on the card. */
let hands: Hands | null = null, guns: { dispose(): void }[] = []
export function letGo() { hands?.dispose(); for (const g of guns) g.dispose(); hands = null; guns = []; made.clear() }

const nowhere = () => 99, gun = async (id: number, kit = 0) => { const g = await gun3D(id, { ...settings.look, camos: [...settings.camos] }, 1); await fitKit(g, kit, 1); guns.push(g); return g.root }
/** With its body: until that is here there is nothing to prepare. */
const gear = async (kind: Kind, layer = 0) => { const e = equipment(kind, layer); await e.ready; return e }
/** What needs no files comes first, so that nothing waits behind the hands. */
const KIT: ((view: View) => THREE.Object3D | Promise<THREE.Object3D>)[] = [
  v => new Effects(nowhere, v.camera).group, round, () => core(), () => core(1), () => new Bomb(), () => new Ground([0, 0, 0], [1, 1, 1], nowhere, 'hill').mesh, () => gear('frag'), () => gear('frag', 1), () => gear('smoke'), () => gear('smoke', 1),
  () => gun(settings.gun, settings.kit), () => gun(settings.load.second === L.NO_GUN ? L.SIDEARM : settings.load.second, settings.load.kit2),
  async () => { const h = (hands = new Hands(settings.look)); await h.carry([], settings.look); const man = new Soldier(settings.look); guns.push(man); await man.ready; h.legs(man.worn); for (let i = 0; i < 60 && !h.arms; i++) await new Promise(r => setTimeout(r, 50)); return h.root },
]
let done = 0, busy: Promise<void> | null = null
/** Pieces of the kit that have been begun and wait for their programs. */
const made = new Map<number, Promise<THREE.Object3D>>(), known = new Set<string>()
const piece = (i: number, view: View) => { let p = made.get(i); if (!p) { made.set(i, (p = Promise.resolve(KIT[i](view)))); p.catch(() => {}) } return p }
async function learn(view: View, place: string, off: AbortSignal, rest: () => Promise<unknown>, plan?: Plan) {
  const kit = async () => { while (done < KIT.length) { const o = await piece(done, view); off.throwIfAborted(); await view.learn(o, off, rest); made.delete(done++) } }
  const paint = async () => { if (place && !known.has(place)) { for await (const o of samples(plan)) await view.learn(o, off, rest); known.add(place) } }
  // Whoever is on the way there already needs the place first.
  try { for (const part of plan ? [paint, () => view.films(), kit] : [kit, paint]) await part() } catch (e) { if (!off.aborted) { console.warn('Not ready ahead:', e); done++; known.add(place) } }
}
/** `place` is the one whose files are all here, or nothing. `off` ends it, and the next call goes on from there. `rest` waits for a moment when nobody uses the menus. */
export function early(view: View, place: string, off: AbortSignal, rest: () => Promise<unknown>) { if (!busy && !view.lost) busy = learn(view, place, off, rest).finally(() => { busy = null }) }
/** For whoever did not stay in the menus that long: what is missing is done behind the loading screen, while the files of the place are on their way. `lit` begins with it, once the scene has its light. `end` stops it, when the place stands and the match builds the rest itself. */
export function hurry(view: View, off: AbortSignal) {
  const mine = new AbortController(), stop = () => mine.abort(); off.addEventListener('abort', stop); if (off.aborted) stop()
  // Begun before the place asks for its many pictures, or theirs would come last.
  for (let i = done; i < KIT.length; i++) void piece(i, view)
  // After each program the pictures have their turn, half as long as it took, or they would all wait until the last one is built.
  let since = 0, all = Promise.resolve()
  const turn = async () => { const now = performance.now(), took = now - since; while (since && took > 30 && spread.busy && performance.now() < now + Math.min(took / 2, 200)) await new Promise(r => setTimeout(r, 5)); since = performance.now() }
  return {
    lit(plan: Plan) { all = (async () => { await busy; if (!mine.signal.aborted && !view.lost) await (busy = learn(view, plan.map.id, mine.signal, turn, plan).finally(() => { busy = null })) })() },
    end() { stop(); off.removeEventListener('abort', stop); return all },
  }
}
