/** The player's hands on their own: `/lab.html?hands`. Draws many moments of a move into one picture, from the eye or from beside it. */
import * as THREE from 'three'
import type { View } from '../../client/gfx/view.ts'
import { Hands, LENS, type HandsState } from '../../client/gfx/hands.ts'
import { HOLDS } from '../../client/gfx/hands/holds.ts'
import type { Item } from '../../client/gfx/hands/items.ts'
import { Soldier } from '../../client/gfx/soldier.ts'
import { core } from '../../client/gfx/things.ts'
import { FLAT_OUT, Gun, GunWords, NEEDLE, THROW } from '../../shared/layout.ts'
import { partOf, SCOPE, SIGHT } from '../../shared/kits.ts'
import { plain, type Look } from '../../shared/look.ts'

/** A recoil to look at where there are no rules. */
export const SWINGS = new Float32Array(GunWords); SWINGS[Gun.drift] = 1; SWINGS[Gun.wave] = 0.32
const calm: HandsState = { gun: 0, ads: 0, sprint: 0, speed: 0, ground: true, slide: false, carry: false, work: 0, reload: -1, empty: false, melee: -1, nade: -1, swap: -1, shot: 9, turnX: 0, turnY: 0, low: 0, up: 0 }
/** Where the camera stands: beside the gun, looking at it. */
const EYES: Record<string, [number[], number[]]> = { left: [[-0.75, -0.02, -0.42], [0.05, -0.14, -0.42]], right: [[0.95, -0.02, -0.4], [0.05, -0.14, -0.4]], top: [[0.1, 0.75, -0.3], [0.08, -0.14, -0.42]], front: [[-0.35, 0.05, -1.2], [0.08, -0.14, -0.35]], under: [[-0.25, -0.75, -0.55], [0.08, -0.14, -0.4]], near: [[-0.32, 0.02, -0.5], [0.06, -0.14, -0.36]], grip: [[0.42, -0.02, -0.32], [0.09, -0.16, -0.3]] }
/** Close to one place on the gun, from one side of it: `grip-left`, `fore-under`, `bolt-right`. */
const FROM: Record<string, number[]> = { left: [-0.4, 0.06, 0.05], right: [0.4, 0.06, 0.05], under: [-0.18, -0.36, 0.05], top: [-0.05, 0.4, 0.1], front: [-0.18, 0.05, -0.4], back: [-0.1, 0.16, 0.4] }
const time: Record<string, number> = { reload: 1.9, empty: 1.9, swap: 0.42, melee: 0.62, idle: 2, aim: 0.5, walk: 0.7, sprint: 0.8, flat: 1, dash: 1.4, stun: 2, fire: 0.7, single: 1.2, raise: 1.2, carry: 0.5, work: 1, slide: 0.7, mantle: 0.4, inspect: 4.4, spin: 2.3, land: 0.6 }
const RELOAD = [1.9, 1.6, 2.6, 2.1, 1.25, 0.5, 4.1, 1.75, 1.7], GAP = [0.083, 0.067, 1.15, 0.215, 0.14, 0.82, 0.09, 0.073, 0.074], ZOOM = [1.3, 1.2, 4.2, 1.9, 1.15, 1.12, 1.45, 1.25, 1.25]

export function handsLab(view: View) {
  const page = document.createElement('canvas'), pen = page.getContext('2d')!; page.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:9'; page.width = innerWidth; page.height = innerHeight
  let hands: Hands | null = null, look: Look = { ...plain(), cloth: '#5b6650', gear: '#3a3f42', vest: '#4a4a3c' }
  view.handsOn = true
  /** The state at `t` seconds into a move. */
  function state(what: string, t: number, gun: number, whole: number): HandsState {
    const s: HandsState = { ...calm, gun, readout: { ammo: 24, mag: 32, hp: 86, clock: 461 - t, yaw: 0.4 } }, k = t / whole, run = (t: number) => { s.speed = s.ahead = 8.5; s.flat = 1; s.sprint = Math.min(FLAT_OUT, t / 0.12) }
    if (what === 'reload' || what === 'empty') { s.reload = gun === 5 ? (t / 0.5) % 1 : k <= 1 ? k : -1; s.empty = what === 'empty' }
    else if (what === 'aim') s.ads = Math.min(1, t / 0.23)
    else if (what === 'walk') s.speed = 5.3
    else if (what === 'sprint') { s.speed = 7.3; s.sprint = Math.min(1, t / 0.12) }
    else if (what === 'flat') run(t)
    // Flat out, down, and up out of it, as somebody does it who knows how.
    else if (what === 'dash') { if (t < 0.6) run(t); else if (t < 0.76) { s.slide = true; s.low = 1; s.speed = 9.8; s.sprint = Math.max(0, FLAT_OUT - (t - 0.6) / 0.12) } else run(t - 0.76) }
    else if (what === 'stun') s.stun = Math.max(0, Math.min(1, (whole - t) * 2))
    else if (what === 'fire') s.shot = t % GAP[gun]
    else if (what === 'aimfire') { s.ads = 1; s.shot = t % GAP[gun] }
    else if (what === 'single') s.shot = t
    else if (what === 'carry') { s.carry = true; s.speed = 6 }
    else if (what === 'work') s.work = Math.min(0.99, 0.01 + k)
    else if (what === 'slide') { s.slide = k < 1; s.low = 1; s.speed = 11 }
    else if (what.startsWith('toss-')) { s.item = what.slice(5) as Item; const w = t / (s.item === 'stim' ? NEEDLE : THROW); s.nade = w <= 1 ? w : -1 }
    else if (what.startsWith('cook-')) { s.item = what.slice(5) as Item; if (t < 0.5) s.cook = t; else s.nade = t < 0.5 + THROW ? (t - 0.5) / THROW : -1 }
    else if (what === 'melee' || what === 'swap' || what === 'mantle') s[what] = k <= 1 ? k : -1
    return s
  }
  /** Plays `what` with a gun and shows `n` moments between `from` and `to` seconds. `before` seconds of rest come first. `at` is where the eye stands: x, y, z, yaw, pitch. */
  type Order = { what: string; gun?: number; from?: number; to?: number; n?: number; cols?: number; eye?: string; fov?: number; before?: number; look?: Partial<Look>; with?: Partial<HandsState>; zoom?: [number, number, number]; yaw?: number; whole?: number; cut?: number; hold?: object; label?: string; at?: [number, number, number, number, number]; kit?: number }
  /** Several strips on one page, one after the other. */
  async function sheet(list: Order[], cols: number) { let k = 0; for (const o of list) k = await strip({ ...o, cols }, k) }
  async function strip(o: Order, first = 0) {
    const gun = o.gun ?? 0, whole = o.whole ?? (o.what === 'reload' || o.what === 'empty' ? RELOAD[gun] : time[o.what] ?? 1), from = o.from ?? 0, to = o.to ?? (gun === 5 && whole === 0.5 ? 1.5 : whole), n = o.n ?? 9, cols = o.cols ?? Math.ceil(Math.sqrt(n))
    look = { ...look, ...o.look }
    if (hands) view.scene.remove(hands.root)
    const held = HOLDS[gun], before = { ...held }; Object.assign(held, o.hold)
    hands = new Hands(look); hands.ball.add(core(1)); view.scene.add(hands.root)
    await hands.carry([[gun, o.kit ?? 0], [4, 0]], look); while (!hands.arms) await new Promise(r => setTimeout(r, 30))
    await new Promise(r => setTimeout(r, 250))
    const man = new Soldier(look); await man.ready; hands.legs(man.worn)
    const eye = view.camera.clone(), step = 1 / 60, cw = Math.floor(page.width / cols), ch = Math.floor((cw * 9) / 16)
    if (o.at) { eye.position.set(o.at[0], o.at[1], o.at[2]); eye.rotation.set(o.at[4], o.at[3], 0, 'YXZ'); eye.updateMatrixWorld() }
    if (o.yaw !== undefined) { eye.rotation.set(0, o.yaw, 0, 'YXZ'); eye.updateMatrixWorld() }
    const keep = view.camera.clone(), aimed = ['aim', 'aimfire'].includes(o.what)
    if (!first) { pen.fillStyle = '#111'; pen.fillRect(0, 0, page.width, page.height); document.body.append(page) }
    for (let t = 0; t < (o.before ?? 0.6); t += step) hands.update(step, { ...calm, gun, kit: o.kit ?? 0, ...(o.what === 'aimfire' ? { ads: 1 } : {}), ...o.with, shot: 9 }, look, eye)
    if (o.what === 'raise') hands.begin()
    if (o.what === 'inspect' || o.what === 'spin') hands.inspect()
    if (o.what === 'spin') hands.inspect()
    hands.cuts = (o.cut ?? 0) - 1
    let t = 0, last = 9, down = o.what === 'slide'; if (down) hands.slid(1)
    for (let i = 0; i < n; i++) {
      const at = from + ((to - from) * i) / Math.max(1, n - 1)
      while (t <= at + 1e-6) {
        const s = { ...state(o.what, t, gun, whole), kit: o.kit ?? 0, ...o.with }; if (s.shot < last && s.shot < 1) hands.fired(s.ads, SWINGS); last = s.shot; if (s.slide && !down) hands.slid(1); if (!s.slide && down) hands.cancelled(1); down = s.slide
        view.look.aim = s.ads; eye.fov = view.camera.fov; hands.update(step, s, look, eye); t += step
      }
      const cam = view.camera, side = EYES[o.eye ?? ''], [spot, from2] = (o.eye ?? '').split('-'), close = FROM[from2]
      if (close) { const h = hands.hold, at = (hands.gun!.at as Record<string, THREE.Vector3>)[spot].clone().applyMatrix4(h.matrixWorld); cam.up.set(0, 1, 0); cam.position.set(...(close as [number, number, number])).applyQuaternion(h.getWorldQuaternion(new THREE.Quaternion())).add(at); cam.lookAt(at) } else
      if (side) { cam.position.set(...(side[0] as [number, number, number])).applyMatrix4(eye.matrixWorld); cam.up.set(0, 1, 0); cam.lookAt(new THREE.Vector3(...(side[1] as [number, number, number])).applyMatrix4(eye.matrixWorld)) } else { cam.position.copy(eye.position); cam.quaternion.copy(eye.quaternion) }
      view.near.fov = o.fov ?? (close ? 30 : side ? 40 : LENS[+aimed]); view.near.updateProjectionMatrix(); view.setFov(103, aimed ? (partOf(o.kit ?? 0, SIGHT) === SCOPE ? 2.5 : ZOOM[gun]) : 1); cam.updateMatrixWorld()
      view.draw(t); const c = view.renderer.domElement, j = i + first, x = (j % cols) * cw, y = Math.floor(j / cols) * ch
      const [zx, zy, zk] = o.zoom ?? [0.5, 0.5, 1], sw = c.width / zk, sh = c.height / zk
      pen.drawImage(c, Math.min(c.width - sw, Math.max(0, zx * c.width - sw / 2)), Math.min(c.height - sh, Math.max(0, zy * c.height - sh / 2)), sw, sh, x, y, cw, ch); pen.fillStyle = '#fff'; pen.font = '12px monospace'; pen.fillText(o.label ?? `${o.what} ${gun} ${at.toFixed(2)}`, x + 6, y + 14)
    }
    view.camera.position.copy(keep.position); view.camera.quaternion.copy(keep.quaternion); view.camera.updateMatrixWorld()
    Object.assign(held, before)
    return first + n
  }
  return { strip, sheet, page, state, get hands() { return hands } }
}
