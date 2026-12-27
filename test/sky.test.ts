import { expect, test } from 'bun:test'
import { readdirSync } from 'node:fs'
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js'
import { skyLight } from '../client/helper/sky.ts'

const at = `${import.meta.dir}/../public/sky/`, skies = readdirSync(at).filter(f => f.endsWith('.hdr')), read = async (f: string) => new Uint8Array(await Bun.file(at + f).arrayBuffer())

/** How the page did it itself, a tenth of a second at a time: three.js reads the file, then every line is turned, then the sun is cut off. */
function before(file: Uint8Array, turn: number) {
  const { width, height, data } = new HDRLoader().parse(file.slice().buffer) as unknown as { width: number; height: number; data: Uint16Array }, row = width * 4, shift = Math.round(turn * width) % width * 4, turned = new Uint16Array(data.length)
  for (let i = 0; i < data.length; i += row) { turned.set(data.subarray(i + shift, i + row), i); turned.set(data.subarray(i, i + shift), i + row - shift) }
  return { width, height, data: turned.map(v => Math.min(v, 0x4600)) }
}
test('the helper reads the light of every sky to the bit as three.js does, however it is turned', async () => {
  expect(skies.length).toBeGreaterThan(5)
  for (const f of skies) { const file = await read(f); for (const turn of [0, 0.3137, 0.75, 0.9999]) { const a = skyLight(file, turn), b = before(file, turn); expect([a.width, a.height]).toEqual([b.width, b.height]); expect(Buffer.from(a.data.buffer).equals(Buffer.from(b.data.buffer))).toBe(true) } }
})
test('half a sky, or no sky, is told and not drawn', async () => {
  const file = await read(skies[0])
  expect(() => skyLight(file.slice(0, file.length / 2), 0)).toThrow('Half a sky')
  expect(() => skyLight(new Uint8Array(100), 0)).toThrow('No sky')
})
