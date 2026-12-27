/** The light of a sky as the graphics card takes it: four numbers of two bytes to a colour, line by line from the top. Runs in the helper. */
import { radiance, strength } from '../../shared/radiance.ts'
import { half } from './film.ts'

/** Nothing in it is brighter: the sun is its own light, with shadows. Left in here, walls in the shade would mirror it. */
const MOST = 6
/** `turn` is how far around the sky is turned, from 0 to 1. */
export function skyLight(file: Uint8Array, turn: number) {
  let width = 0, height = 0, shift = 0, data = new Uint16Array(0)
  const one = half(1)
  radiance(file, (w, h) => { width = w; height = h; shift = Math.round(turn * w) % w; data = new Uint16Array(w * h * 4).fill(one) }, (y, line) => {
    for (let x = 0, at = y * width * 4; x < width; x++, at += 4) {
      const from = (x + shift) % width, k = strength(line[3 * width + from])
      for (let c = 0; c < 3; c++) data[at + c] = half(Math.min(line[c * width + from] * k, MOST))
    }
  })
  return { width, height, data }
}
