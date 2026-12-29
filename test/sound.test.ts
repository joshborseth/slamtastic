/** Sounds: which copy a browser asks for, and that what it plays begins and ends to the sample, whatever its decoder leaves in front. */
import { afterAll, expect, test } from 'bun:test'
import { readdirSync } from 'node:fs'
import { Player } from '../client/sound/long.ts'
import { GUN_SOUND } from '../client/sound/mix.ts'
import { Bank, type Take } from '../client/sound/pack.ts'
import { BENNY, GUNS } from '../shared/layout.ts'

type Row = [number, number, number, number, number?]
type Cut = { loud: number; secs: number; pieces: [number, number][] }
const dir = new URL('../public/sound/', import.meta.url).pathname, OGG = 0x4f676753
async function open(name: string) { const b = await Bun.file(dir + name).arrayBuffer(), n = new DataView(b).getUint32(0, true); return { b, from: 4 + n, index: JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))) as Record<string, Row[] | Cut> } }
const rowsOf = (x: Row[] | Cut) => (Array.isArray(x) ? x : x.pieces) as (Row | [number, number])[]
const packs = readdirSync(dir).filter(f => f.endsWith('.pack'))

test('every pack is there twice, with the same sounds in it', async () => {
  for (const p of packs) {
    const opus = await open(p), aac = await open(`aac/${p}`), { '': tick, ...rest } = aac.index
    expect((tick as Row[]).length).toBe(1); expect(Object.keys(rest)).toEqual(Object.keys(opus.index))
    for (const [name, what] of Object.entries(opus.index)) {
      const rows = rowsOf(what), others = rowsOf(rest[name])
      expect(others.map(r => r.slice(2))).toEqual(rows.map(r => r.slice(2))); expect(Array.isArray(rest[name])).toBe(Array.isArray(what))
      // Whatever lasts long comes in pieces, or it would fill the memory as soon as it is played.
      if (Array.isArray(what)) for (const r of what) expect([name, r[3] < 13]).toEqual([name, true]); else { expect((rest[name] as Cut).secs).toBe(what.secs); expect(what.secs / rows.length).toBeWithin(1, 6.1) }
      // The page cuts the start off itself. A file that says so as well would lose it twice in Chromium.
      for (const r of rows) expect([name, new DataView(opus.b, opus.from + r[0]).getUint32(0), new DataView(opus.b, opus.from + r[0] + 38).getUint16(0, true)]).toEqual([name, OGG, 0])
      for (const r of others) expect(new TextDecoder().decode(new Uint8Array(aac.b, aac.from + r[0] + 4, 4))).toBe('ftyp')
    }
  }
})

test('every gun is heard in the hand, near by, from afar and through a suppressor', async () => {
  const guns = (await open('guns.pack')).index, hush = (await open('hush.pack')).index; expect(GUN_SOUND.length).toBe(GUNS + 1)
  expect(GUN_SOUND.slice(0, GUNS).flatMap(n => [n, `${n}_near`, `${n}_far`].filter(k => !guns[k]).concat(hush[`${n}_hush`] ? [] : `${n}_hush`))).toEqual([])
})

test('Benny has a voice for everything he does', async () => {
  const has = (await open('benny.pack')).index; expect(GUN_SOUND[BENNY]).toBe('benny')
  for (const n of ['benny', 'benny_near', 'benny_far', 'cat_meow', 'cat_mrrp', 'cat_purr', 'cat_hiss', 'cat_charge', 'cat_zap', 'cat_roar']) expect([n, !!has[n]]).toEqual([n, true])
})

const was = { fetch: globalThis.fetch, Off: globalThis.OfflineAudioContext }
afterAll(() => { globalThis.fetch = was.fetch; globalThis.OfflineAudioContext = was.Off })
/** A browser whose decoder leaves `front` samples before a sound (or eats some of it), and a server with one pack: a shot, and a loop that counts up. */
function browser(opus: boolean, front: number) {
  const asked: string[] = [], shot = [1, 0.5, 0.25, ...Array(4797).fill(0.1)], loop = Array.from({ length: 480 * 3 }, (_, i) => (i % 480) / 480), tick = Array.from({ length: 8192 }, (_, i) => (i === 4096 ? 1 : 0)), sea = Array.from({ length: 5760 + 960 }, (_, i) => i / 6720)
  const buffer = (x: Float32Array) => ({ length: x.length, numberOfChannels: 1, getChannelData: () => x, copyToChannel: (y: Float32Array, _: number, at = 0) => x.set(y.subarray(0, x.length - at), at) })
  globalThis.fetch = (async (url: string) => {
    // What else the page brings may come late, on a busy machine right into this test: it gets no sound for an answer.
    if (!url.startsWith('/sound/')) return was.fetch(url)
    asked.push(url)
    const all = { ...(url.includes('aac') ? { '': tick } : {}), shot, loop, sea }, index: Record<string, unknown> = {}; let at = 0
    const body = Object.entries(all).map(([k, x]) => { index[k] = k === 'sea' ? { loud: -20, secs: 0.02, pieces: [[at, x.length * 4]] } : [k === '' ? [at, x.length * 4, 4096] : k === 'loop' ? [at, x.length * 4, -20, 0.01, 0.01] : [at, x.length * 4, -20, 0.1]]; at += x.length * 4; return Float32Array.from(x) })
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
  expect(asked.sort()).toEqual(['/sound/game.pack', '/sound/menu.pack', 'try']); const shot = await b.next('shot')!; expect([...shot.buffer.getChannelData(0).slice(0, 3)]).toEqual([1, 0.5, 0.25]); expect(shot.buffer.length).toBe(4800)
})
test('one that does not gets AAC, cut to the sample, and its loops close', async () => {
  for (const front of [0, 1024, 2112, -40]) {
    const asked = browser(false, front), b = new Bank(); await b.load('game'); expect(asked).toEqual(['try', '/sound/aac/game.pack']); expect(b.has('')).toBe(false)
    if (front >= 0) expect([...(await b.next('shot')!).buffer.getChannelData(0).slice(0, 3)]).toEqual([1, 0.5, 0.25])
    const l = await b.next('loop')!, x = l.buffer.getChannelData(0), at = l.lead * 48000; expect(l.buffer.length).toBe(1440)
    for (let i = 0; i < 480; i++) expect(x[at + i]).toBeCloseTo(i / 480, 5)
    expect(x[at + 480]).toBe(x[at])
  }
})
test('a long piece is played as it comes out of the file, from its first own sample on, and never copied', async () => {
  for (const [opus, front] of [[true, 312], [false, 1024], [false, -40]] as const) {
    browser(opus, front); let copied = 0; const b = new Bank(), make = OfflineAudioContext.prototype.createBuffer; OfflineAudioContext.prototype.createBuffer = function (...a) { copied++; return make.apply(this, a) }
    await b.load('game'); const sea = b.piecewise('sea')!, x = (await sea.piece(0)).getChannelData(0), at = Math.round(sea.lead * 48000)
    // An eighth of a second before its time, for the decoder: 5760 samples.
    expect(sea.lead * 48000).toBeCloseTo(at, 6); for (let i = 0; i < 900; i += 100) expect(x[at + i]).toBeCloseTo((5760 + i) / 6720, 5); expect(copied).toBe(front < 0 ? 1 : 0)
  }
})
test('what a match cannot wait for is unpacked before it, and let go of after', async () => {
  browser(true, 312); const b = new Bank(); await b.load('game'); expect(b.next('shot')).toBeInstanceOf(Promise)
  await b.warm('game', n => n === 'shot'); const t = b.next('shot') as Take; expect(t.buffer.length).toBe(4800); expect(b.next('loop')).toBeInstanceOf(Promise)
  b.cool(); expect(b.next('shot')).toBeInstanceOf(Promise)
})

/** A sound card that only writes down what it is told, and a loop of 9 seconds in three pieces that holds its own time. */
function stage() {
  const parts: { t: number; from: number; secs: number; i: number; gain: [number, number][]; src: { onended?: () => void } }[] = [], c = { currentTime: 0 } as any
  const node = () => ({ connect() {}, disconnect() {} })
  c.createGain = () => { const l: [number, number][] = [], g = { ...node(), l, gain: { value: 1, setValueAtTime: (v: number, t: number) => l.push([t, v]), linearRampToValueAtTime: (v: number, t: number) => l.push([t, v]), cancelScheduledValues() {}, setTargetAtTime() {} } }; return g }
  c.createBufferSource = () => { let gain: any; const s: any = { connect: (g: any) => { gain = g }, start: (t: number, from: number, secs: number) => parts.push({ t, from, secs, i: s.buffer.i, gain: gain.l, src: s }), stop() {} }; return s }
  let open = 0; const what = { loud: -20, secs: 9, many: 3, lead: 0.12, at: (i: number) => i * 3, piece: async (i: number) => { open++; return { i } as any } }
  return { c, parts, what, opened: () => open, to: node() as any }
}
const level = (l: [number, number][], t: number) => { if (!l.length || t >= l[l.length - 1][0]) return l.length ? l[l.length - 1][1] : 1; if (t < l[0][0]) return 1; const k = l.findIndex(p => p[0] > t), [a, x] = l[k - 1], [b, y] = l[k]; return x + ((y - x) * (t - a)) / (b - a) }
test('a long piece goes on without a gap or a jump, and never more than the next one is ready', async () => {
  const { c, parts, what, opened, to } = stage(); new Player(c, what, to, true, 0); await Bun.sleep(1)
  for (let n = 0; n < 8; n++) { expect(opened()).toBe(n + 2); const p = parts[n]; c.currentTime = p.t + p.secs; p.src.onended!(); await Bun.sleep(1) }
  for (let t = 0.05; t < 24; t += 0.0031) {
    const on = parts.filter(p => t >= p.t && t < p.t + p.secs), sum = on.reduce((n, p) => n + level(p.gain, t), 0); expect(sum).toBeCloseTo(1, 5)
    // Which moment of the loop each of them plays: all the same one, and the one that is due.
    for (const p of on) { const at = p.i * 3 + p.from - what.lead + t - p.t, off = Math.abs(((at - t) % 9 + 9) % 9); expect(Math.min(off, 9 - off)).toBeLessThan(1e-4) }
  }
})
test('it comes in where it would be by now, and stops when told', async () => {
  const { c, parts, what, opened, to } = stage(); c.currentTime = 100; const p = new Player(c, what, to, true, 95.5); await Bun.sleep(1)
  expect(parts[0].i).toBe(1); expect(parts[0].from - what.lead).toBeCloseTo(1.505, 3); expect(parts[1].i).toBe(2)
  p.stop(1); c.currentTime = 101.6; parts[0].src.onended!(); await Bun.sleep(1); expect(opened()).toBe(2)
})
