/** The carrier: a small thread that fetches files and unpacks pictures. A stream of them on the page's own thread would take a third of its time. client/carrier.ts talks to it. */
/** So many pixels go to the card in one step. */
const BITE = 1 << 19
const under = new Map<number, AbortController>()
async function get(url: string, how?: RequestInit) { const r = await fetch(url, how); if (!r.ok) throw new Error(`${url}: ${r.status}`, { cause: r.status }); return r }
/** Reads a file to its end and says now and then how far it is. It stays in the browser's own store. */
async function bring(n: number, url: string) {
  const off = new AbortController(); under.set(n, off)
  try {
    const from = (await get(url, { priority: 'low', signal: off.signal })).body!.getReader(); let have = 0, told = performance.now()
    for (;;) { const { done, value } = await from.read(); if (done) return have; have += value.length; if (performance.now() - told > 100) { told = performance.now(); postMessage([n, 'far', have]) } }
  } finally { under.delete(n) }
}
/** Decodes a blob into an ImageBitmap with safe option fallbacks for Safari versions that reject imageOrientation: 'none'. */
async function opened(b: Blob, flip: boolean): Promise<{ im: ImageBitmap; flip: boolean }> {
  try { return { im: await createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none', imageOrientation: flip ? 'flipY' : 'none' }), flip: false } } catch {}
  try { return { im: await createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none', imageOrientation: flip ? 'flipY' : 'from-image' }), flip: false } } catch {}
  return { im: await createImageBitmap(b), flip }
}
const picture = async (url: string, flip: boolean) => (await opened(await (await get(url)).blob(), flip)).im
/** Whether a picture may have clear spots, told from the first bytes of its file. A WebP has a mark for it, an AVIF names a second picture that holds them. */
async function clear(b: Blob) {
  const h = new Uint8Array(await b.slice(0, 1024).arrayBuffer()), text = String.fromCharCode(...h), kind = text.slice(8, 16)
  return kind.startsWith('avif') ? text.includes('auxiliary:alpha') : kind === 'WEBPVP8X' ? (h[20] & 16) > 0 : kind === 'WEBPVP8L' ? (h[24] & 16) > 0 : kind !== 'WEBPVP8 '
}
/** The bytes of a picture, red first. The page hands bytes to the card six times as fast as a picture, whose colours lie the other way round. A picture with clear spots goes as it is, as unpacking would darken it there, and so does every picture in a browser that cannot do this. */
async function pixels(url: string, flip: boolean) {
  const file = await (await get(url)).blob(), got = await opened(file, flip); if (got.flip) return got
  if (await able && !(await clear(file))) { const { width, height } = got.im, bytes = await unpacked(got.im); got.im.close(); return { width, height, bytes } }
  return strips(got.im)
}
/** Sixteen megabytes in one go hold a frame up. Cut into strips, a picture that stays a picture can go to the card a piece at a time as well. */
async function strips(im: ImageBitmap) {
  const { width, height } = im, tall = Math.max(16, Math.floor(BITE / width / 4) * 4), cut: ImageBitmap[] = []; if (tall >= height) return { im, flip: false }
  try { for (let y = 0; y < height; y += tall) cut.push(await createImageBitmap(im, 0, y, width, Math.min(tall, height - y), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })) } catch { for (const c of cut) c.close(); return { im, flip: false } }
  im.close(); return { width, height, tall, cut }
}
async function unpacked(im: ImageBitmap) {
  const f = new VideoFrame(im, { timestamp: 0 }), size = im.width * im.height * 4, i = spare.findIndex(b => b.byteLength === size), to = i < 0 ? new Uint8Array(size) : new Uint8Array(spare.splice(i, 1)[0])
  try { await f.copyTo(to, { format: 'RGBA' } as VideoFrameCopyToOptions) } finally { f.close() }
  return to
}
/** Used once by the page and sent back: fresh memory costs more than filling it. Once nothing has come for ten seconds they are let go: a dozen of them weigh as much as a map. */
export const spare: ArrayBuffer[] = []
let idle: ReturnType<typeof setTimeout>
const keep = (b: ArrayBuffer) => { if (spare.length < 12) spare.push(b); clearTimeout(idle); idle = setTimeout(() => { spare.length = 0 }, 10000) }
/** Some browsers do not know the wish for red first and say nothing about it. One pixel tells. */
const able = (async () => {
  if (typeof VideoFrame === 'undefined') return false
  const c = new OffscreenCanvas(2, 2), g = c.getContext('2d')!; g.fillStyle = '#f00'; g.fillRect(0, 0, 2, 2)
  const im = await createImageBitmap(c), b = await unpacked(im); im.close(); return b[0] === 255 && b[2] === 0
})().catch(() => false)

export type Order = [n: number, job: 'bring', url: string] | [n: number, job: 'picture' | 'pixels', url: string, flip: boolean] | [n: number, job: 'stop'] | [n: number, job: 'back', bytes: ArrayBuffer]
export type Word = [n: number, what: 'far' | 'done', x: never] | [n: number, what: 'failed', why: string, status?: number]
addEventListener('message', async e => {
  const [n, job, url, flip] = e.data as [number, Order[1], string, boolean]
  if (job === 'stop') { under.get(n)?.abort(); return }
  if (job === 'back') { keep(e.data[2] as ArrayBuffer); return }
  try {
    const x = job === 'bring' ? await bring(n, url) : await (job === 'pixels' ? pixels : picture)(url, flip)
    const transfer = typeof x === 'number' ? [] : x instanceof ImageBitmap ? [x] : 'bytes' in x ? [x.bytes.buffer] : 'cut' in x ? x.cut : [x.im]
    postMessage([n, 'done', x], { transfer })
  } catch (x) { postMessage([n, 'failed', (x as Error).message, (x as Error).cause]) }
})
