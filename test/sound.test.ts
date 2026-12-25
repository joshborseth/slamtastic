/** Sounds: which copy a browser asks for, and that what it plays begins and ends to the sample, whatever its decoder leaves in front. */
import { afterAll, expect, test } from 'bun:test'
import { readdirSync } from 'node:fs'
import { Bank } from '../client/sound/pack.ts'

type Row = [number, number, number, number, number?]
const dir = new URL('../public/sound/', import.meta.url).pathname, OGG = 0x4f676753
async function open(name: string) { const b = await Bun.file(dir + name).arrayBuffer(), n = new DataView(b).getUint32(0, true); return { b, from: 4 + n, index: JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))) as Record<string, Row[]> } }
const packs = readdirSync(dir).filter(f => f.endsWith('.pack'))

test('every pack is there twice, with the same sounds in it', async () => {
  for (const p of packs) {
    const opus = await open(p), aac = await open(`aac/${p}`), { '': tick, ...rest } = aac.index
    expect(tick.length).toBe(1); expect(Object.keys(rest)).toEqual(Object.keys(opus.index))
    for (const [name, rows] of Object.entries(opus.index)) {
      expect(rest[name].map(r => r.slice(2))).toEqual(rows.map(r => r.slice(2)))
      // The page cuts the start off itself. A file that says so as well would lose it twice in Chromium.
      for (const r of rows) expect([name, new DataView(opus.b, opus.from + r[0]).getUint32(0), new DataView(opus.b, opus.from + r[0] + 38).getUint16(0, true)]).toEqual([name, OGG, 0])
      for (const r of rest[name]) expect(new TextDecoder().decode(new Uint8Array(aac.b, aac.from + r[0] + 4, 4))).toBe('ftyp')
    }
  }
})

const was = { fetch: globalThis.fetch, Off: globalThis.OfflineAudioContext }
afterAll(() => { globalThis.fetch = was.fetch; globalThis.OfflineAudioContext = was.Off })
/** A browser whose decoder leaves `front` samples before a sound (or eats some of it), and a server with one pack: a shot, and a loop that counts up. */
function browser(opus: boolean, front: number) {
  const asked: string[] = [], shot = [1, 0.5, 0.25, ...Array(4797).fill(0.1)], loop = Array.from({ length: 480 * 3 }, (_, i) => (i % 480) / 480), tick = Array.from({ length: 8192 }, (_, i) => (i === 4096 ? 1 : 0))
  const buffer = (x: Float32Array) => ({ length: x.length, numberOfChannels: 1, getChannelData: () => x, copyToChannel: (y: Float32Array, _: number, at = 0) => x.set(y.subarray(0, x.length - at), at) })
  globalThis.fetch = (async (url: string) => {
    asked.push(url)
    const all = { ...(url.includes('aac') ? { '': tick } : {}), shot, loop }, index: Record<string, unknown> = {}; let at = 0
    const body = Object.entries(all).map(([k, x]) => { index[k] = [k === '' ? [at, x.length * 4, 4096] : k === 'loop' ? [at, x.length * 4, -20, 0.01, 0.01] : [at, x.length * 4, -20, 0.1]]; at += x.length * 4; return Float32Array.from(x) })
    const head = new TextEncoder().encode(JSON.stringify(index)), n = new Uint8Array(4); new DataView(n.buffer).setUint32(0, head.length, true)
    return new Response(new Blob([n, head, ...body]))
  }) as unknown as typeof fetch
  globalThis.OfflineAudioContext = class {
    createBuffer(_: number, length: number) { return buffer(new Float32Array(length)) }
    async decodeAudioData(b: ArrayBuffer) {
      if (b.byteLength < 400) { asked.push('try'); if (!opus) throw new Error('EncodingError'); return buffer(new Float32Array(960)) }
      const x = new Float32Array(b); return buffer(front < 0 ? x.slice(-front) : Float32Array.from([...Array(front).fill(0), ...x, ...Array(700).fill(0)]))
    }
  } as unknown as typeof OfflineAudioContext
  return asked
}
test('a browser that knows Opus never asks for the other copy', async () => {
  const asked = browser(true, 312), b = new Bank(); await Promise.all([b.load('menu'), b.load('game')])
  expect(asked.sort()).toEqual(['/sound/game.pack', '/sound/menu.pack', 'try']); expect([...b.next('shot')!.buffer.getChannelData(0).slice(0, 3)]).toEqual([1, 0.5, 0.25]); expect(b.next('shot')!.buffer.length).toBe(4800)
})
test('one that does not gets AAC, cut to the sample, and its loops close', async () => {
  for (const front of [0, 1024, 2112, -40]) {
    const asked = browser(false, front), b = new Bank(); await b.load('game'); expect(asked).toEqual(['try', '/sound/aac/game.pack']); expect(b.has('')).toBe(false)
    if (front >= 0) expect([...b.next('shot')!.buffer.getChannelData(0).slice(0, 3)]).toEqual([1, 0.5, 0.25])
    const l = b.next('loop')!, x = l.buffer.getChannelData(0), at = l.lead * 48000; expect(l.buffer.length).toBe(1440)
    for (let i = 0; i < 480; i++) expect(x[at + i]).toBeCloseTo(i / 480, 5)
    expect(x[at + 480]).toBe(x[at])
  }
})
