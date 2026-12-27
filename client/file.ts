import { FILES } from './files.ts'

/** Where the game lies on its server: '' at the root, or a path such as '/slamtastic' behind a proxy that shares one address with other things. The server writes it into the page. */
export const BASE = (typeof document === 'undefined' ? '' : document.querySelector<HTMLMetaElement>('meta[name="slam-base"]')?.content ?? '').replace(/\/$/, '')
/** A path of the server, such as '/api/me', where it really is. */
export const at = (path: string) => (path.startsWith('/') && !path.startsWith('//') && !(BASE && path.startsWith(`${BASE}/`)) ? BASE + path : path)
/** The address of a file as it is in this release. Browsers keep what they got from such an address for good, and a file that changes gets another. */
export const asset = (url: string) => { const f = FILES[url]; return at(f ? `${url}?v=${f[0]}` : url) }

/** What a picture or a sound waits for before it is asked for. client/ahead.ts says so: what comes there anyway comes in the order a place is built in, and is counted. */
export const turn = { of: (_: string): Promise<void> | void => {} }

/** Getting files. A line that drops costs a moment and not the match: what did not arrive is asked for again, a little later each time. */
export const line = { /** Told whenever something has to be asked for again. */ dropped: () => {} }

export async function again<T>(get: () => Promise<T>, tries = 7): Promise<T> {
  for (let n = 1; ; n++) {
    // Asking again brings no file that the server does not have.
    try { return await get() } catch (e) { if (n >= tries || (e as Error).cause === 404) throw e }
    line.dropped(); await new Promise(r => setTimeout(r, Math.min(5000, 300 * 2 ** n)))
  }
}
/** Something the whole page has only one of. What failed is not kept: whoever wants it next asks again, or one lost file would cost every match until the page is loaded anew. */
export const once = <T>(get: () => Promise<T>) => { let p: Promise<T> | null = null; return () => (p ??= get().catch(e => { p = null; throw e })) }
/** What the whole page stands on is asked for with `tries` without end. */
export const file = (url: string, tries?: number) => read(url, r => r.arrayBuffer(), tries)
export const read = <T>(url: string, body: (r: Response) => Promise<T>, tries?: number) => again(async () => {
  const r = await fetch(asset(url))
  if (!r.ok) throw new Error(`${url}: ${r.status}`, { cause: r.status })
  return body(r)
}, tries)
