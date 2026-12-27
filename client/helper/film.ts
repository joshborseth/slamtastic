/** The film of a place, worked out colour by colour: a film curve that keeps reds red and skies blue, and the grade of the map. Runs in the helper. */
import type { Grade } from '../../shared/map.ts'
import { linear } from '../../shared/mesh.ts'

/** How many colours along each side of the box, and the darkest and brightest light in it, in powers of two. */
export const N = 40, LOW = -10, HIGH = 6
type C3 = [number, number, number]
const toLab = ([r, g, b]: C3): C3 => {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]
}
const fromLab = ([L, a, b]: C3): C3 => {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
}
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
/** A soft toe that still tells dark things apart, a straight middle and a long shoulder. */
const curve = (x: number) => { const v = x * 1.45; return Math.min(1, Math.max(0, (v * (v + 0.1)) / (v * (0.985 * v + 0.42) + 0.25))) }

/** A number as the graphics card keeps it in two bytes. */
const bits = new DataView(new ArrayBuffer(4))
export const half = (v: number) => { bits.setFloat32(0, v); const b = bits.getUint32(0), e = ((b >> 23) & 255) - 127, m = b & 0x7fffff; return e < -27 ? 0 : e < -14 ? (1024 >> (-e - 14)) + (m >> (-e - 1)) : ((e + 15) << 10) + (m >> 13) }

/** The box for one grade, four numbers to a colour. */
export function filmBox(g: Grade) {
  const d = new Uint16Array(N * N * N * 4), one = half(1)
  const gain = g.gain ?? [1, 1, 1], gamma = g.gamma ?? [1, 1, 1], lift = g.lift ?? [0, 0, 0], sat = (g.saturation ?? 1) * 1.2, con = g.contrast ?? 1
  const lean = (hex: number | undefined): C3 => (hex === undefined ? [0, 0, 0] : toLab(linear(hex))), shade = lean(g.shade ?? 0x1c4a62), light = lean(g.light ?? 0xffe2b8)
  const light1 = Array.from({ length: N }, (_, i) => 2 ** (LOW + ((HIGH - LOW) * i) / (N - 1)) - 2 ** LOW)
  let k = 0
  for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let c: C3 = [light1[x], light1[y], light1[z]]
    // More contrast in the shade than in the light: black is black, and bright walls and fire keep their drawing.
    c = c.map((v, i) => { const stops = Math.log2(Math.max(v * gain[i], 1e-6) / 0.18); return 0.18 * 2 ** (stops * con * (1.42 - 0.2 * smooth(-1.5, 2, stops))) }) as C3
    // Half of it bends each colour on its own, as film does, half bends only the brightest and keeps the hue. Very bright light goes white.
    const top = Math.max(...c, 1e-6), bent = curve(top), white = smooth(1.5, 14, top) * 0.75
    c = c.map(v => { const own = curve(v), kept = (v / top) * bent; return (own * 0.55 + kept * 0.45) * (1 - white) + bent * white }) as C3
    c = c.map((v, i) => Math.max(0, v + lift[i] * (1 - v)) ** (1 / gamma[i])) as C3
    const lab = toLab(c), L = lab[0], full = Math.hypot(lab[1], lab[2])
    // Pale colours gain more than strong ones, so nothing turns neon. But not yellow ones: sunlit stone and sand have enough of it. Shade leans one way, light the other.
    const yellow = smooth(0.25, 0.95, lab[2] / Math.max(full, 1e-4)), more = sat * (1 + 0.2 * Math.exp(-full * 11) * (1 - yellow)) * (1 - 0.2 * smooth(0.12, 0.28, full)) * (1 - 0.15 * yellow), dark = 1 - smooth(0.15, 0.68, L), bright = smooth(0.5, 0.95, L)
    // Blue leans to violet as it brightens on a screen. Real skies do not.
    const blue = smooth(0.01, 0.14, -lab[2]) * smooth(-0.12, 0.02, lab[1] + 0.06)
    lab[1] = lab[1] * more - blue * full * 0.16 + shade[1] * 0.26 * dark * Math.min(1, L * 5) + light[1] * 0.12 * bright * (1 - blue)
    lab[2] = lab[2] * more + shade[2] * 0.26 * dark * Math.min(1, L * 5) + light[2] * 0.12 * bright * (1 - blue)
    // What a screen cannot show loses colour, not light.
    let out = fromLab(lab)
    for (let t = 0; t < 12 && (Math.max(...out) > 1.002 || Math.min(...out) < -0.002); t++) { lab[1] *= 0.93; lab[2] *= 0.93; out = fromLab(lab) }
    for (const v of out) { const w = Math.min(1, Math.max(0, v)); d[k++] = half(w <= 0.0031308 ? w * 12.92 : 1.055 * w ** (1 / 2.4) - 0.055) }
    d[k++] = one
  }
  return d
}
