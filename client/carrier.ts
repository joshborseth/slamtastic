/** Talks to the carrier, the thread that fetches files and unpacks pictures (client/helper/carry.ts). */
import { again, asset, turn } from './file.ts'
import type { Order, Word } from './helper/carry.ts'

/** So many pixels go to the card in one step. */
const BITE = 1 << 19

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
/** A picture off the net, as it is. */
export const picture = async (url: string, flip = false) => { await turn.of(url); return again(() => send<ImageBitmap>(n => [n, 'picture', asset(url), flip])) }
type Pixels = { width: number; height: number; bytes: Uint8Array<ArrayBuffer> }
type Bitmap = { im: ImageBitmap; flip: boolean }
type Strips = { width: number; height: number; tall: number; cut: ImageBitmap[] }
/** The same in the form that is quickest to hand to the card. `put` does so, to the texture that is bound, some rows at a time if one likes, and `close` lets go of it. */
export async function pixels(url: string, flip = false) {
  await turn.of(url); return hand(await again(() => send<Bitmap | Pixels | Strips>(n => [n, 'pixels', asset(url), flip])), true)
}
/** Pixels the page has made itself, in the same form. */
export const loose = (width: number, height: number, bytes: Uint8Array<ArrayBuffer>) => hand({ width, height, bytes }, false)
function hand(x: Bitmap | Pixels | Strips, back: boolean) {
  const [width, height] = 'im' in x ? [x.im.width, x.im.height] : [x.width, x.height], tall = 'cut' in x ? x.tall : 'bytes' in x ? Math.max(16, Math.floor(BITE / width)) : height
  return {
    width, height, /** Rows in one piece. */ tall,
    /** The piece that begins in row `y`. */
    put(gl: WebGL2RenderingContext, y = 0) {
      const flip = 'im' in x && x.flip, rows = Math.min(tall, height - y)
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flip); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); for (const k of [gl.UNPACK_ROW_LENGTH, gl.UNPACK_SKIP_PIXELS, gl.UNPACK_SKIP_ROWS]) gl.pixelStorei(k, 0)
      // Safari and older Firefox cannot take a few rows out of a picture, so whoever cuts one up does so before.
      if ('bytes' in x) { gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, width, rows, gl.RGBA, gl.UNSIGNED_BYTE, x.bytes); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0) }
      else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, width, rows, gl.RGBA, gl.UNSIGNED_BYTE, 'cut' in x ? x.cut[y / tall] : x.im)
      if (flip) gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
    },
    close() { if ('im' in x) x.im.close(); else if ('cut' in x) for (const c of x.cut) c.close(); else if (back && x.bytes.byteLength) thread?.postMessage([0, 'back', x.bytes.buffer], [x.bytes.buffer]) },
  }
}
export type Loose = ReturnType<typeof hand>
/** Fetches a file so that the browser has it. Tried once. */
export const fetched = (url: string, far: (bytes: number) => void, off: AbortSignal) => send<number>(n => [n, 'bring', asset(url)], far, off)
