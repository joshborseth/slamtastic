/** The films' own light. By day there is none; the darker a place, the more of it falls on whoever the picture is about. */
import type { Game } from '../game.ts'
import { clamp, type V } from './util.ts'

const WARM = [1, 0.9, 0.76], COLD = [0.55, 0.78, 1]
export const darkness = (g: Game) => { const [r, gr, b] = g.map.sunColor; return clamp(1.5 - (r + gr + b) / 6) }
/** Shines for one picture. */
export function lamp(g: Game, at: V, power: number, reach = 10, cold = false) {
  const k = power * darkness(g), c = cold ? COLD : WARM
  if (k > 0) g.fx.flares.add(at, c[0] * k, c[1] * k, c[2] * k, reach)
}
