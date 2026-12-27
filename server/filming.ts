/** Writes films on a thread of its own, so that the thread of the matches only hands over what they looked like. */
import { promisify } from 'node:util'
import { brotliCompress, constants } from 'node:zlib'
import { FilmWriter, type FilmHead } from '../shared/film.ts'
import { readSnapshot, type Who } from '../shared/net.ts'

/** About one film: who is there from now on, the next steps, and what stands in its head once it is over, or null if nobody keeps it. */
export type Reel = { id: string; cast?: Who[]; steps?: Uint8Array[]; end?: Omit<FilmHead, 'v' | 'steps' | 'first' | 'who'> | null }
export type Packed = { id: string; bytes?: Uint8Array; error?: string }

declare const self: Worker
const small = promisify<Uint8Array, object, Buffer>(brotliCompress), films = new Map<string, FilmWriter>()
self.onmessage = async ({ data: { id, cast, steps, end } }: MessageEvent<Reel>) => {
  let film = films.get(id); if (!film) films.set(id, (film = new FilmWriter()))
  for (const s of steps ?? []) film.add(readSnapshot(s.buffer as ArrayBuffer))
  if (cast) film.cast(cast)
  if (end === undefined) return
  films.delete(id); if (!end) return
  try { const b = film.end(end); self.postMessage({ id, bytes: new Uint8Array(await small(b, { params: { [constants.BROTLI_PARAM_QUALITY]: 9, [constants.BROTLI_PARAM_SIZE_HINT]: b.length } })) } satisfies Packed) }
  catch (e) { self.postMessage({ id, error: String(e) } satisfies Packed) }
}
