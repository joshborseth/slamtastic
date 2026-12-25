/** A page to look at effects, moment by moment. Built by `bun tools/build.ts lab`, served at /fx.html?map=range.
 *  `lab.strip({ cam, run, times })` plays something on a clock of its own and gives back one picture with all the moments side by side. */
import * as THREE from 'three'
import { Effects } from '../../client/gfx/fx.ts'
import { picturesReady } from '../../client/gfx/fx/pictures.ts'
import { gun3D } from '../../client/gfx/guns.ts'
import { shared } from '../../client/gfx/materials.ts'
import * as things from '../../client/gfx/things.ts'
import { Hands, type HandsState } from '../../client/gfx/hands.ts'
import { Soldier } from '../../client/gfx/soldier.ts'
import { View } from '../../client/gfx/view.ts'
import { loadWorld } from '../../client/gfx/world.ts'
import { Rules } from '../../client/match/rules.ts'
import { Core } from '../../shared/core.ts'
import { plain } from '../../shared/look.ts'
import { mapOf } from '../../shared/modes.ts'

type Strip = {
  /** Eye and what it looks at. */
  cam: [number, number, number, number, number, number]; fov?: number
  run?: () => void; each?: (t: number, dt: number) => void; times: number[]; cols?: number; wide?: number; high?: number
  /** Part of the picture to keep: left, top, width, height, from 0 to 1. */
  crop?: [number, number, number, number]
}
const q = new URLSearchParams(location.search), view = new View(document.getElementById('view') as HTMLCanvasElement), w = window as any, V = THREE.Vector3
const map = mapOf(q.get('map') ?? 'range'), world = await loadWorld(map, view.renderer, view.scene, 4096, () => {})
view.world(world); view.look.exposure = map.exposure; view.handsOn = false; view.setFov(80)
const rules = new Rules(await Core.load(await (await fetch('/slam.wasm')).arrayBuffer()), map), fx = new Effects(rules.cast, view.camera)
view.warps = fx.warps; const shown = new THREE.Group(); view.scene.add(fx.group, shown); await picturesReady()
const n = new V(), v3 = (a: number[]) => new V(a[0], a[1], a[2])
let time = 0, hands: Hands | null = null, since = 9, bolt = -1, held = 0, aim = 0
const CALM: HandsState = { gun: 0, ads: 0, sprint: 0, speed: 0, ground: true, slide: false, wall: 0, jet: false, carry: false, work: 0, reload: -1, empty: false, melee: -1, nade: -1, swap: -1, shot: 9, bolt: -1, turnX: 0, turnY: 0, low: 0, up: 0 }
const arms = (dt: number) => { if (!hands) return; since += dt; if (bolt >= 0) { bolt += dt / 1.05; if (bolt > 1) bolt = -1 } hands.update(dt, { ...CALM, gun: held, ads: aim, shot: since, bolt }, plain(), view.camera); fx.hold(hands.gun) }
const tick = (dt: number) => { time += dt; shared.time.value = time; arms(dt); (world as any).update?.(dt, time, view.camera); fx.update(dt); view.pace.reset(); view.draw(time) }
w.lab = {
  THREE, view, fx, world, rules, things, gun3D, plain, Soldier, V, v3,
  /** Where a ray from the eye meets the world. */
  hit(from: number[], to: number[]) { const o = v3(from), d = v3(to).sub(o).normalize(), t = rules.cast(o, d, 200, n); return { at: o.clone().addScaledVector(d, t), n: n.clone(), way: d, mat: rules.met } },
  look(c: number[], fov = 80) { view.setFov(fov); view.camera.position.set(c[0], c[1], c[2]); view.camera.lookAt(c[3], c[4], c[5]); view.camera.updateMatrixWorld() },
  tick,
  /** Puts a gun in our hands, for what follows. Nothing takes it away. */
  async arm(gun = -1, ads = 0) {
    if (hands) { view.scene.remove(hands.root); hands = null } view.handsOn = false; held = gun; aim = ads; if (gun < 0) return
    hands = new Hands(plain()); view.scene.add(hands.root); await hands.carry([gun], plain()); while (!hands.arms) await new Promise(r => setTimeout(r, 30))
    view.handsOn = true; view.near.fov = 60 - ads * 16; view.near.updateProjectionMatrix(); for (let i = 0; i < 90; i++) arms(1 / 60)
  },
  /** Fires it at a place. */
  fire(to: THREE.Vector3) {
    if (!hands) return; const from = hands.muzzle(new V(), view.camera, view.near), dir = to.clone().sub(from).normalize(), cam = view.camera; since = 0; if (held === 2) bolt = 0; hands.fired(aim); fx.shot(from, dir, held, true, aim)
    const h = w.lab.hit(cam.position.toArray(), to.toArray()); fx.tracer(from, h.at, held, false, true); fx.impact(h.at, h.n, h.mat, dir, held)
    if (held !== 2) { const k = Math.tan((cam.fov * Math.PI) / 360) / Math.tan((view.near.fov * Math.PI) / 360), at = hands.spot('eject', new V()).sub(cam.position).applyQuaternion(cam.quaternion.clone().invert()); at.x *= k; at.y *= k; fx.shell(at.applyQuaternion(cam.quaternion).add(cam.position), new V(1, 0.35, 0.1).applyQuaternion(cam.quaternion), held) }
  },
  /** What stands or lies there to be looked at. Replaces what was there before. */
  put(...o: THREE.Object3D[]) { shown.clear(); if (o.length) shown.add(...o) },
  strip(s: Strip) {
    w.lab.look(s.cam, s.fov); fx.clear(); for (let i = 0; i < 4; i++) tick(1 / 60)
    const cols = s.cols ?? 4, W = s.wide ?? 480, H = s.high ?? 270, c = document.createElement('canvas'), g = c.getContext('2d')!, [x, y, kw, kh] = s.crop ?? [0, 0, 1, 1], src = view.renderer.domElement
    c.width = cols * W; c.height = Math.ceil(s.times.length / cols) * H; s.run?.(); let t = 0
    s.times.forEach((to, i) => { while (t < to - 1e-6) { const dt = Math.min(1 / 120, to - t); s.each?.(t, dt); t += dt; tick(dt) } g.drawImage(src, x * src.width, y * src.height, kw * src.width, kh * src.height, (i % cols) * W, Math.floor(i / cols) * H, W, H); g.fillStyle = '#fff'; g.font = '14px monospace'; g.fillText(to.toFixed(2), (i % cols) * W + 6, Math.floor(i / cols) * H + 16) })
    return c.toDataURL('image/jpeg', 0.9)
  },
}
await view.warm(); tick(1 / 60); w.ready = true
