/** The camouflage of the soldiers' cloth. The picture holds each pattern's three outlines side by side, one pattern under the other; the shader wants them as one layer a pattern. */
export const FIELD = 512, PATTERNS = 8
export function patterns(im: ImageBitmap) {
  const c = new OffscreenCanvas(im.width, im.height).getContext('2d', { willReadFrequently: true })!
  c.drawImage(im, 0, 0)
  const px = c.getImageData(0, 0, im.width, im.height).data, out = new Uint8Array(FIELD * FIELD * PATTERNS * 4)
  for (let l = 0, o = 0; l < PATTERNS; l++) for (let y = 0; y < FIELD; y++) for (let x = 0; x < FIELD; x++, o += 4) for (let k = 0; k < 3; k++) out[o + k] = px[((l * FIELD + y) * im.width + k * FIELD + x) * 4]
  return out
}
