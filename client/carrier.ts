/** Talks to the carrier, the thread that fetches files and unpacks pictures (client/helper/carry.ts). */
import { again, asset } from './file.ts'
import type { Order, Word } from './helper/carry.ts'

type Wait = { done: (x: never) => void; failed: (e: Error) => void; far?: (bytes: number) => void }
let thread: Worker | null = null, count = 0
const waiting = new Map<number, Wait>()
function start() {
  const w = new Worker(asset('/carry.js'), { type: 'module' })
  w.onmessage = e => {
    const [n, what, x, status] = e.data as Word, a = waiting.get(n)
    if (what === 'far') { a?.far?.(x); return }
    waiting.delete(n); if (what === 'done') a?.done(x); else a?.failed(new Error(x, { cause: status }))
  }
  // It could not be fetched. The next order starts another.
  w.onerror = e => { e.preventDefault(); thread = null; const all = [...waiting.values()]; waiting.clear(); for (const a of all) a.failed(new Error('The carrier did not start')) }
  return w
}
const send = <T,>(order: (n: number) => Order, far?: (bytes: number) => void, off?: AbortSignal) => new Promise<T>((done, failed) => {
  const n = ++count, say = (o: Order) => (thread ??= start()).postMessage(o)
  waiting.set(n, { done, failed, far }); say(order(n)); off?.addEventListener('abort', () => say([n, 'stop']), { once: true })
})
/** What a picture waits for before it is asked for. client/ahead.ts says so: what comes there anyway comes in the order a place is built in, and is counted. */
export const turn = { of: (_: string): Promise<void> | void => {} }
/** A picture off the net, as it is. */
export const picture = async (url: string, flip = false) => { await turn.of(url); return again(() => send<ImageBitmap>(n => [n, 'picture', asset(url), flip])) }
type Pixels = { width: number; height: number; bytes: Uint8Array<ArrayBuffer> }
type Bitmap = { im: ImageBitmap; flip: boolean }
/** The same in the form that is quickest to hand to the card. `put` does so, to the texture that is bound, some rows at a time if one likes, and `close` lets go of it. */
export async function pixels(url: string, flip = false) {
  await turn.of(url); const x = await again(() => send<Bitmap | Pixels>(n => [n, 'pixels', asset(url), flip]))
  const sliced = 'bytes' in x, width = sliced ? x.width : x.im.width, height = sliced ? x.height : x.im.height
  return {
    width, height, sliced,
    put(gl: WebGL2RenderingContext, y = 0, rows = height) {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, !sliced && x.flip)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); for (const k of [gl.UNPACK_ROW_LENGTH, gl.UNPACK_SKIP_PIXELS]) gl.pixelStorei(k, 0)
      // ImageBitmap uploads go whole: Safari/WebKit and older Firefox can ignore UNPACK_SKIP_ROWS on TexImageSource.
      if (sliced) { gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, width, rows, gl.RGBA, gl.UNSIGNED_BYTE, x.bytes); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0) }
      else { gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, x.im); if (x.flip) gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false) }
    },
    close() { if (sliced) { if (x.bytes.byteLength) thread?.postMessage([0, 'back', x.bytes.buffer], [x.bytes.buffer]) } else x.im.close() },
  }
}
export type Loose = Awaited<ReturnType<typeof pixels>>
/** Fetches a file so that the browser has it. Tried once. */
export const fetched = (url: string, far: (bytes: number) => void, off: AbortSignal) => send<number>(n => [n, 'bring', asset(url)], far, off)
