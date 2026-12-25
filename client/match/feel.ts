/** What a body does to the eye: steps, landings, leans, shakes, and a field of view that breathes with speed. Used for our own eyes and for anyone we look out of.
 *  None of it moves the aim: the crosshair stays where the shots go while the head nods, and with the sights up, which are part of the picture, the view no longer turns at all. */
import { Spring } from '../gfx/hands/sway.ts'
import { settings } from '../settings.ts'
import { clamp, mix, part } from './util.ts'

/** `beat` is where the legs are in their stride: a foot comes down at every whole half turn. `up` and `side` are metres a second as the body feels them, the rest is 0 to 1 or yes and no. `wall` is 1 left, 2 right. */
export type Body = { beat: number; speed: number; side: number; up: number; ground: boolean; wall: number; slide: boolean; jet: boolean; zip: boolean; ads: number; sprint: number }
/** Smooth noise that does not repeat soon, about -1 to 1. */
const noise = (t: number, k: number) => Math.sin(t * 61 + k) * 0.5 + Math.sin(t * 97 + k * 2.3) * 0.3 + Math.sin(t * 151 + k * 4.1) * 0.2

export class Feel {
  /** To add to the eye: metres, radians, and degrees of view. */
  y = 0; pitch = 0; yaw = 0; roll = 0; fov = 0
  private time = 0; private wide = 0; private lean = 0; private leave = 0
  private knee = new Spring(135, 14); private nod = new Spring(105, 13); private tilt = new Spring(95, 12); private lens = new Spring(170, 17)

  still() { for (const s of [this.knee, this.nod, this.tilt, this.lens]) s.x = s.v = 0; this.wide = this.lean = this.leave = 0 }
  /** Feet meet the floor, at so many metres a second. */
  landed(speed: number) { const h = clamp((speed - 2) / 9, 0, 1.6); this.knee.v -= h * 1.9; this.nod.v -= h * 0.42; this.tilt.v += (Math.random() < 0.5 ? -1 : 1) * h * 0.16; this.lens.v += h * 16 }
  hop() { this.knee.v += 0.28 }
  /** Something of ours went well: the view closes in for a blink. */
  punch(k = 1) { this.lens.v -= 52 * k; this.nod.v += 0.05 * k }
  /** A blow from one side, -1 left to 1 right. Only the head tips: what moves the aim comes from the rules. */
  struck(side: number, k: number) { this.tilt.v += side * k * 0.75 }

  /** `shake` is how hard the ground trembles, 0 to 1. */
  step(dt: number, b: Body, shake: number) {
    const feet = b.ground || b.wall > 0, much = settings.bob, calm = 1 - b.ads * 0.88
    this.time += dt
    for (const s of [this.knee, this.nod, this.tilt, this.lens]) s.step(dt)

    // The faster we go, the more we see. It opens quickly and closes slowly.
    const dive = clamp((-b.up - 7) / 12), want = (b.sprint * 4 + (b.slide ? 8 : 0) + (b.jet ? 5 : 0) + (b.zip ? 10 : 0) + (b.wall ? 3 : 0) + dive * 5) * calm
    this.wide += (want - this.wide) * part(dt, want > this.wide ? 9 : 4.5)
    this.fov = (this.wide + this.lens.x * mix(1, 0.6, b.ads)) * much

    const swing = b.zip ? Math.sin(this.time * 2.3) * 0.02 - clamp(b.side / 14, -1, 1) * 0.05 : 0
    this.lean += ((b.wall === 2 ? 0.14 : b.wall === 1 ? -0.14 : b.slide ? 0.055 : clamp(-b.side * 0.0024, -0.018, 0.018)) + swing - this.lean) * part(dt, b.wall ? 11 : 8)
    // Rising in the jets lifts the chin a little, dropping lowers it.
    this.leave += ((feet ? 0 : clamp(b.up / 12, -1, 1)) - this.leave) * part(dt, 6)

    const walk = much * calm * (feet && !b.slide ? clamp(b.speed / 7) : 0), beat = b.beat, step = Math.abs(Math.sin(beat)), k = settings.shake * (b.jet ? Math.max(shake, 0.09) : b.slide ? Math.max(shake, 0.12) : b.zip ? Math.max(shake, 0.14) : shake), quake = k * k * 0.05 * (1 - b.ads * 0.6) + k * 0.0016, free = 1 - b.ads, t = this.time
    this.y = (step * 0.027 - 0.014) * walk + this.knee.x * much + noise(t, 1) * quake * 0.25
    this.pitch = ((this.nod.x + this.leave * 0.012) * much + noise(t, 3) * quake) * free
    this.yaw = noise(t, 5) * quake * 0.8 * free
    this.roll = this.lean * mix(1, 0.45, b.ads) * mix(0.35, 1, much) + this.tilt.x * much + Math.sin(beat) * 0.0042 * walk + noise(t, 7) * quake * 0.9
  }
}
