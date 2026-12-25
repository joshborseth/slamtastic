/** Everything that flashes, flies, burns, sprays and stays. The recipes are in gfx/fx. This is how the rest of the game asks for them. */
import * as THREE from 'three'
import { armour, blood, failing, kill, pool } from './fx/bodies.ts'
import { boom, explosion, trail } from './fx/blasts.ts'
import { impact } from './fx/impacts.ts'
import { any, GLINT, Kit, RAYS, RING, rnd, SHARD, SOFT, STAR, type V } from './fx/kit.ts'
import { boost, land, rush, scrape, slide, step, thrust, wade, zip } from './fx/moves.ts'
import { Barrel, eject, flash, near, tracer } from './fx/shots.ts'
import type { Cast } from './soldier.ts'

/** How hard each gun hits a wall, next to a rifle. */
const POWER = [1, 0.75, 1.9, 1.35, 0.8, 0.45, 1.2], STILL = new THREE.Vector3()
type RGB = { r: number; g: number; b: number }

export class Effects {
  readonly kit: Kit; readonly group; private barrel = new Barrel()
  /** Tells the water that something broke its surface: a body is 1, a bullet 0.2. */
  onWater: ((at: V, power: number) => void) | null = null
  constructor(cast: Cast, eye: THREE.Camera) { this.kit = new Kit(cast, eye); this.group = this.kit.group }
  get flares() { return this.kit.flares }
  /** What the lens needs to know about hot air. */
  get warps() { return this.kit.warps }
  /** How hard the camera shakes, from 0 to 1. */
  get shake() { return this.kit.shake }
  set shake(k: number) { this.kit.shake = k }
  /** The gun in our hands, or nothing when it cannot be seen. Its flash and smoke follow its muzzle. */
  hold(gun: { root: THREE.Object3D; at: { muzzle: V } } | null) { this.kit.gun = gun && { root: gun.root, muzzle: gun.at.muzzle } }

  // ---- Shooting ----
  /** A gun goes off. `held` is ours, seen from behind. `aim` is how far we look down the sights. `hush` is one with a suppressor. */
  shot(at: V, dir: V, gun: number, held = false, aim = 0, hush = false) { flash(this.kit, at, dir, gun, held, aim, hush); if (held) this.barrel.shot(this.kit, at, aim) }
  tracer(from: V, to: V, gun: number, foe = false, mine = false) { tracer(this.kit, from, to, gun, foe, mine) }
  /** A round that goes past our head. */
  whip(at: V, dir: V) { near(this.kit, at, dir) }
  /** Throws a spent cartridge out of the port, `out` being the way it faces and `go` how fast the shooter moves. */
  shell(at: V, out: V, gun: number, go: V = STILL) { eject(this.kit, at, out, gun, go) }
  /** Lets go of something solid, such as an empty magazine. It falls, lies there for a while and is gone. Its place is in the world. */
  litter(thing: THREE.Object3D, speed: V) { this.kit.brass.drop(thing, speed) }
  /** `way` is how the round flew. `mat` is what it hit, and `tint` its paint. */
  impact(at: V, n: V, mat: string, way: V, gun = 0, tint = 0xffffff) { impact(this.kit, at, n, mat, way, tint, POWER[gun] ?? 1); if (mat === 'water') this.onWater?.(at, 0.22) }

  // ---- People ----
  blood(at: V, way: V, much: number, head = false, last = false) { blood(this.kit, at, way, much, head, last) }
  armour(at: V, way: V, team: RGB, much: number, broke = false) { armour(this.kit, at, way, team, much, broke) }
  kill(at: V, way: V, team: RGB, mine: boolean) { kill(this.kit, at, way, team, mine) }
  /** The pack of somebody who fell `age` seconds ago, for this frame. */
  failing(at: V, back: V, age: number, dt: number) { failing(this.kit, at, back, age, dt) }
  pool(at: V) { pool(this.kit, at) }

  // ---- Blasts ----
  explosion(at: V, big = 1, mat = 'concrete') { explosion(this.kit, at, big, mat) }
  boom(at: V, mat = 'concrete') { boom(this.kit, at, mat) }
  trail(from: V, to: V, age: number) { trail(this.kit, from, to, age) }
  /** A goal: light in the colours of a side. */
  burst(at: V, c: RGB, big = 1) {
    const k = this.kit, hue = { r: 0.4 + c.r * 8, g: 0.4 + c.g * 8, bl: 0.4 + c.b * 8 }; k.flares.add(at, c.r * 160 + 8, c.g * 160 + 8, c.b * 160 + 8, 18, 0.7); k.bend(at, true, big, 11 * big, 0.6, 1.6)
    for (let i = 0; i < 3; i++) k.glow.add(at, 0, 0, 0, { life: 0.55, a: 0.5 * big, b: (7 - i * 1.6) * big, pic: RING, ...hue, k: 0.8, fade: 0.8, wait: i * 0.09 })
    k.glow.add(at, 0, 0, 0, { life: 0.25, a: 2 * big, b: 5 * big, pic: STAR, ...hue }); k.glow.add(at, 0, 0, 0, { life: 0.4, a: 4 * big, b: 7 * big, pic: RAYS, ...hue, k: 0.6, spin: 1 }); k.glow.add(at, 0, 0, 0, { life: 0.5, a: 5 * big, b: 8 * big, pic: SOFT, r: c.r * 3, g: c.g * 3, bl: c.b * 3, k: 0.6, soft: 1 })
    for (let i = 0; i < 120 * big; i++) { const y = any(1), a = Math.random() * 6.283, q = Math.sqrt(1 - y * y), s = rnd(3, 13); k.glow.add(at, Math.cos(a) * q * s, y * s + 1, Math.sin(a) * q * s, { life: rnd(0.5, 1.5), a: rnd(0.05, 0.13), b: 0.02, pic: i % 3 ? SHARD : GLINT, ...hue, fall: 5, drag: 1.8, spin: any(12), fade: 0.5 }) }
  }

  // ---- Moving ----
  thrust(at: V, back: V, team: RGB, dt: number, own = false) { thrust(this.kit, at, back, team, dt, own) }
  boost(at: V, team: RGB) { boost(this.kit, at, team) }
  land(at: V, mat: string, hard: number) { land(this.kit, at, mat, hard) }
  step(at: V, mat: string, speed: number, wet = 0) { step(this.kit, at, mat, speed, wet); if (wet > 0.03) this.onWater?.(at, 0.16 + speed * 0.02) }
  slide(at: V, go: V, mat: string, dt: number) { slide(this.kit, at, go, mat, dt) }
  scrape(at: V, out: V, go: V, mat: string, dt: number) { scrape(this.kit, at, out, go, mat, dt) }
  zip(at: V, go: V, dt: number) { zip(this.kit, at, go, dt) }
  /** Something meets the water: a foot is 0.3, a body 1. */
  wade(at: V, big: number) { wade(this.kit, at, big); this.onWater?.(at, big) }
  /** Air that rushes by, `much` from 0 to 1. */
  rush(go: V, much: number, dt: number) { rush(this.kit, go, much, dt) }

  /** Puts something of every kind before the eye, to be drawn once where nobody sees it. */
  rehearse(eye: V) {
    const at = eye.clone().setY(eye.y - 0.5), up = new THREE.Vector3(0, 1, 0)
    this.shot(at, up, 0); this.tracer(at, eye.clone().setY(eye.y + 9), 2); this.explosion(at); this.impact(at, up, 'glass', up); this.blood(at, up, 60, true, true); this.wade(at, 1)
    for (const gun of [0, 1, 5]) this.shell(at, up, gun)
    this.update(0.03); this.update(0.03)
  }
  /** After a jump in time nothing hangs in the air any more. What lies on walls and floors stays. */
  cut() { this.kit.cut() }
  clear() { this.kit.clear(); this.barrel = new Barrel() }
  update(dt: number) { this.barrel.update(this.kit, dt); this.kit.update(dt) }
  dispose() { this.kit.dispose() }
}
