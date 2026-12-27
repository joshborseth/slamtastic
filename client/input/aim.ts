/** How far the view turns: for a move of the mouse, and for a stick held somewhere. */
import { SCOPES, settings } from '../settings.ts'

/** Degrees for each count of a mouse at speed 1, the scale many shooters share. */
const COUNT = 0.022, RAD = Math.PI / 180
/** The speed set for a sight, by how much closer it brings things. */
const sight = (full: number, low: number, mid: number, far: number) => (full < SCOPES[0] ? low : full < SCOPES[1] ? mid : far)
/** What a sight does to the speed of the hand, so a move means the same with it as without. At `coef` 0 that is so right at the crosshair, further out the larger it is: 1.78 is the edge of a wide screen. */
export function scale(zoom: number, coef: number, across: number) {
  if (coef <= 0) return 1 / zoom
  const up = Math.tan((across * RAD) / 2) * (9 / 16) * coef
  return Math.atan(up / zoom) / Math.atan(up)
}
/** How much of the speed of a sight counts already. `aiming` is whether the hand asks for the sights right now. */
const timed = (ads: number, aiming: boolean) => (settings.adsTiming === 1 ? +(aiming && ads > 0) : settings.adsTiming === 2 ? +(ads > 0.995) : ads)
/** How far the view turns for a move of the mouse. `ads` is how far aimed in, `zoom` how much closer that gets once it is all the way. */
export function mouseTurn(x: number, y: number, ads: number, zoom: number, aiming = ads > 0): [number, number] {
  const t = timed(ads, aiming), speed = sight(zoom, settings.sensAds, settings.sensMid, settings.sensFar) * (settings.relative ? scale(zoom, settings.coef, settings.fov) : 1)
  const k = COUNT * RAD * settings.sens * (1 + (speed - 1) * t)
  return [-x * k, -y * k * settings.sensY * (settings.invert ? -1 : 1)]
}
/** A few browsers report one absurd leap when they put the hidden pointer back into the middle. A hand cannot do that: however fast a flick gets, it speeds up from one event to the next. So only a leap out of near stillness is left out, and never two in a row. */
export class Leaps {
  private last = 0; private at = -1e9
  absurd(x: number, y: number, now: number) {
    const far = Math.hypot(x, y), was = now - this.at < 60 ? this.last : 0; this.last = far; this.at = now
    return far > 1000 * Math.max(1, settings.dpi / 800) && far > was * 12
  }
}

/** The way a mouse goes for one whole turn, in centimetres, and the speed that makes it so. */
export const cmPerTurn = (sens = settings.sens, dpi = settings.dpi) => (360 / (COUNT * sens) / dpi) * 2.54
export const sensFor = (cm: number, dpi = settings.dpi) => (360 / (COUNT * cm) / dpi) * 2.54

/** How far it turns with the stick, for how far the stick is past its dead zone. */
export const bend = (k: number) => (settings.curve === 0 ? k : settings.curve === 1 ? k ** 2 : k < 0.5 ? 0.62 * k ** 1.25 + 0.05 * k : 0.62 * k ** 1.25 + 0.05 * k + 0.33 * ((k - 0.5) / 0.5) ** 1.6)
/** A stick as the game takes it, both ways from -1 to 1. */
export function stick(x: number, y: number, look: boolean): [number, number] {
  const l = Math.hypot(x, y), d = look ? settings.dead : settings.deadMove
  if (l <= d) return [0, 0]
  const k = Math.min(1, (l - d) / Math.max(0.05, settings.edge - d)), b = look ? bend(k) : k
  return [(x / l) * b, (y / l) * b]
}
/** How far the view turns with the stick in `dt` seconds. `slow` is what aim assist makes of it. */
export function padTurn(x: number, y: number, ads: number, zoom: number, dt: number, slow = 1, aiming = ads > 0): [number, number] {
  const [rx, ry] = stick(x, y, true), t = timed(ads, aiming), near = 1 + (sight(zoom, settings.padAds, settings.padMid, settings.padFar) / Math.max(1, zoom) - 1) * t
  // Toward the very edge of the stick the turn speeds up, but not while aiming.
  const edge = 1 + 0.35 * (1 - t) * Math.max(0, (Math.hypot(rx, ry) - 0.85) / 0.15), k = RAD * 40 * near * dt * slow
  return [-rx * settings.padX * k * edge, -ry * settings.padY * 0.82 * k * (settings.padInvert ? -1 : 1)]
}
