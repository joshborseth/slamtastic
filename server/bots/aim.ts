/** A pair of eyes and the hand that follows them. The hand trembles, needs a moment to settle on somebody, sees them where they were a moment ago, and turns no faster than a hand can. */
import * as L from '../../shared/layout.ts'
import type { Seen } from '../../shared/net.ts'

const P = L.Player, TAU = 2 * Math.PI, DT = 1 / 60
export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x)), turn = (a: number) => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI, mix = (a: number, b: number, k: number) => a + (b - a) * k
const bell = () => (Math.random() + Math.random() + Math.random() + Math.random() - 2) * 1.73

export class Aim {
  yaw = 0; pitch = 0
  /** How far the eyes are from what they look for, sideways and up. */
  off = 9; high = 9
  private turnV = 0; private tiltV = 0; private side = 0; private up = 0; private film: { seat: number; at: number[] }[] = []; private neck = 0.7
  constructor(readonly skill: number) {}
  /** They have come back and look somewhere else. */
  face(yaw: number) { this.yaw = yaw; this.pitch = this.turnV = this.tiltV = 0 }
  /** Somebody new to shoot at. */
  fresh() { this.film = []; this.neck = Math.random() < this.skill * 0.75 ? 0.84 : 0.66 }
  /** Follows somebody. `long` is for how many steps already. */
  on(o: Seen, eye: readonly number[], f: Float32Array, long: number) {
    const { skill, film } = this, late = Math.round(mix(9, 3.5, skill)); film.push({ seat: o.seat, at: [o.x, o.y + o.h * this.neck, o.z, o.vx, o.vz] }); if (film.length > late + 1) film.shift()
    // One knows which way they were going a moment ago, not that they have just turned.
    const [x, y, z, vx, vz] = film[0].at, t = ((film.length - 1) / 60) * mix(0.8, 1, skill), dx = x + vx * t - eye[0], dz = z + vz * t - eye[2], near = Math.hypot(dx, dz)
    const far = (mix(0.034, 0.011, skill) + mix(0.36, 0.13, skill) / Math.max(4, near)) * (1 + 1.7 * Math.exp(-long / mix(34, 15, skill))) * (f[P.ads] > 0.5 ? 0.85 : 1.15) * (f[P.stun_t] > 0 ? 2.2 : 1), k = 0.07
    this.side += -this.side * k + bell() * far * Math.sqrt(2 * k); this.up += -this.up * k + bell() * far * 0.62 * Math.sqrt(2 * k)
    const tame = mix(0.5, 0.97, skill)
    this.to(Math.atan2(-dx, -dz) + this.side - f[P.kick_y] * tame, Math.atan2(y - eye[1], Math.max(near, 0.3)) + this.up - f[P.kick_p] * tame, mix(10, 18, skill), f[P.ads] > 0.5 ? mix(3.6, 6.5, skill) : mix(5.5, 10, skill))
    this.off = Math.abs(turn(Math.atan2(-(o.x - eye[0]), -(o.z - eye[2])) - this.yaw - f[P.kick_y])); this.high = Math.abs(Math.atan2(o.y + o.h * 0.62 - eye[1], Math.max(near, 0.3)) - this.pitch - f[P.kick_p])
  }
  /** Looks that way: quick to start, slow to arrive, never past it. */
  to(yaw: number, pitch: number, quick = 8, most = 5) {
    this.turnV = clamp(this.turnV + (turn(yaw - this.yaw) * quick * quick - 2 * quick * this.turnV) * DT, -most, most); this.yaw += this.turnV * DT
    this.tiltV = clamp(this.tiltV + ((pitch - this.pitch) * quick * quick - 2 * quick * this.tiltV) * DT, -6, 6); this.pitch = clamp(this.pitch + this.tiltV * DT, -1.4, 1.4)
    this.off = Math.abs(turn(yaw - this.yaw)); this.high = Math.abs(pitch - this.pitch)
  }
}
