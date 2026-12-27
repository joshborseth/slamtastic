/** What a body does to the eye: steps, landings, slides, leans, shakes, and a field of view that breathes with speed. Used for our own eyes and for anyone we look out of.
 *  None of it moves the aim: the crosshair stays where the shots go while the head nods, and with the sights up, which are part of the picture, the view no longer turns at all
 *  and hardly sinks: the eye is where the bullets come from.
 *  All of it is as much as the player wants: `settings.bob` for what swings, `settings.shake` for what trembles. */
import type * as THREE from 'three'
import { Spring } from '../gfx/hands/springs.ts'
import type { Sway } from '../gfx/hands/sway.ts'
import { EYE } from '../../shared/layout.ts'
import { settings } from '../settings.ts'
import { clamp, mix, part } from './util.ts'

/** `beat` is where the legs are in their stride: a foot comes down at every whole half turn. `h` is how tall the body stands, `up` and `side` are metres a second as it feels them, the rest is 0 to 1 or yes and no. */
export type Body = { h: number; beat: number; speed: number; side: number; up: number; ground: boolean; slide: boolean; ads: number; sprint: number; flat: number; stun: number }
/** Smooth noise that does not repeat soon, about -1 to 1. */
const noise = (t: number, k: number) => Math.sin(t * 61 + k) * 0.5 + Math.sin(t * 97 + k * 2.3) * 0.3 + Math.sin(t * 151 + k * 4.1) * 0.2

export class Feel {
  /** To add to the eye: metres, radians, and degrees of view. */
  y = 0; pitch = 0; yaw = 0; roll = 0; fov = 0
  private time = 0; private wide = 0; private hang = 0; private leave = 0; private way = 1; private dazed = 0
  /** How high the eyes are, and what is left of a step or curb that was climbed at once. */
  private tall = 0; private stairs = 0; private floor = NaN
  private knee = new Spring(135, 14); private nod = new Spring(105, 13); private tilt = new Spring(95, 12); private lens = new Spring(170, 17); private lean = new Spring(210, 25)

  still() { for (const s of [this.knee, this.nod, this.tilt, this.lens, this.lean]) { s.to = 0; s.still() } this.wide = this.hang = this.leave = this.stairs = this.tall = this.dazed = 0; this.floor = NaN }
  /** Feet meet the floor, at so many metres a second. */
  landed(speed: number) { const h = clamp((speed - 2) / 9, 0, 1.6); this.knee.v -= h * 1.9; this.nod.v -= h * 0.42; this.tilt.v += (Math.random() < 0.5 ? -1 : 1) * h * 0.16; this.lens.v += h * 16 }
  hop() { this.knee.v += 0.28 }
  /** Down on one hip: the head leans to the side we drift to. */
  slid(side: number) { this.way = side > 1.2 ? -1 : 1; this.knee.v -= 0.5; this.nod.v -= 0.1 }
  /** And up out of it: a hair too far, and there. The view stays wide for a moment, so a chain of slides does not pump it. */
  cancelled() { this.knee.v += 0.42; this.nod.v += 0.13; this.lean.v -= this.way * 0.34; this.hang = 0.22 }
  /** Something of ours went well: the view closes in for a blink. */
  punch(k = 1) { this.lens.v -= 52 * k; this.nod.v += 0.05 * k }
  /** A blow from one side, -1 left to 1 right. Only the head tips: what moves the aim comes from the rules. */
  struck(side: number, k: number) { this.tilt.v += side * k * 0.75 }

  /** `shake` is how hard the ground trembles, 0 to 1. */
  step(dt: number, b: Body, shake: number) {
    const much = settings.bob, calm = 1 - b.ads * 0.88, free = 1 - b.ads, t = (this.time += dt)
    this.tall = this.tall && Math.abs(b.h - this.tall) < 0.7 ? mix(this.tall, b.h, part(dt, mix(55, 170, b.ads))) : b.h
    this.dazed += (b.stun - this.dazed) * part(dt, b.stun > this.dazed ? 14 : 5); this.hang = Math.max(0, this.hang - dt)
    this.lean.to = b.slide ? this.way * 0.055 : clamp(-b.side * 0.0024, -0.018, 0.018)
    for (const s of [this.knee, this.nod, this.tilt, this.lens, this.lean]) s.step(dt)

    // The faster we go, the more we see. It opens quickly and closes slowly.
    const dive = clamp((-b.up - 7) / 12), want = (b.sprint * 3 + b.flat * 3 + (b.slide ? 8 : 0) + dive * 5)
    if (want > this.wide || this.hang <= 0) this.wide += (want - this.wide) * part(dt, want > this.wide ? 9 : 4.5)
    // The sights close all of it as they come up, so the view stands still once one looks through them.
    this.fov = (this.wide * calm + this.lens.x * mix(1, 0.6, b.ads) + this.dazed * Math.sin(t * 2.1) * 1.5) * much

    // Going up lifts the chin a little, dropping lowers it.
    this.leave += ((b.ground ? 0 : clamp(b.up / 12, -1, 1)) - this.leave) * part(dt, 6)
    const walk = much * calm * (b.ground && !b.slide ? clamp(b.speed / 7) * (1 + b.flat * 0.25) : 0), step = Math.abs(Math.sin(b.beat)), k = settings.shake * (b.slide ? Math.max(shake, 0.13 * clamp(b.speed / 9)) : shake), quake = k * k * 0.05 * (1 - b.ads * 0.6) + k * 0.0016, daze = this.dazed * much
    this.y = (step * 0.027 - 0.014) * walk + this.knee.x * much * calm + noise(t, 1) * quake * 0.25
    this.pitch = ((this.nod.x + this.leave * 0.012) * much + Math.sin(t * 1.9) * 0.011 * daze + noise(t, 3) * quake) * free
    this.yaw = (Math.sin(t * 1.3) * 0.012 * daze + noise(t, 5) * quake * 0.8) * free
    this.roll = (this.lean.x * mix(1, 0.45, b.ads) + this.tilt.x) * much + Math.sin(b.beat) * 0.0042 * walk + Math.sin(t * 1.55) * 0.045 * daze * mix(1, 0.3, b.ads) + noise(t, 7) * quake * 0.9
  }
  /** Steps and curbs are climbed at once by the rules, and smoothly by the eye. `up` is how fast the body rises by itself. */
  climb(dt: number, y: number, ground: boolean, up: number) {
    const was = this.floor, rise = y - was; this.floor = y
    if (ground && Math.abs(rise) > 0.05 && Math.abs(rise) < 0.6 && Math.abs(rise) > Math.abs(up) * dt * 2) this.stairs -= rise
    this.stairs *= Math.exp(-dt * 14)
  }
  /** Puts the camera where these eyes are: the feet at x, y, z, looking along `yaw` and `pitch`. `head` is what the hands do to it. */
  see(cam: THREE.Camera, x: number, y: number, z: number, yaw: number, pitch: number, ads: number, head: Sway['head']) {
    const much = settings.bob
    cam.position.set(x, y + this.tall - EYE + this.stairs + this.y + head.y * much * (1 - ads * 0.88), z)
    cam.rotation.set(pitch + this.pitch + head.pitch * much * (1 - ads), yaw + this.yaw, this.roll + head.roll * much * (1 - ads * 0.7), 'YXZ')
  }
}
