/** Reads a Radiance file, the light of a sky, line by line from the top. Every line has all its reds first, then the greens, the blues and the powers of two (`strength`), each of them packed: a run of the same byte, or some bytes as they are. The line it hands out is used again for the next one. */
export function radiance(file: Uint8Array, size: (wide: number, high: number) => void, each: (y: number, line: Uint8Array) => void) {
  let i = 0
  const word = () => { let s = ''; while (file[i] !== 10) { if (i >= file.length) throw new Error('No sky'); s += String.fromCharCode(file[i++]) } i++; return s }
  while (word() !== '');
  const [, high, , wide] = word().split(' ').map(Number), line = new Uint8Array(wide * 4)
  size(wide, high)
  for (let y = 0; y < high; y++) {
    i += 4
    for (let c = 0; c < 4; c++) for (let x = c * wide, to = x + wide; x < to;) {
      if (i >= file.length) throw new Error('Half a sky')
      let k = file[i++]
      if (k > 128) { k -= 128; line.fill(file[i++], x, x + k); x += k } else while (k--) line[x++] = file[i++]
    }
    each(y, line)
  }
}
/** How much a byte is worth beside this power. The brightest byte of one with 128 is 1. */
export const strength = (power: number) => 2 ** (power - 128) / 255
