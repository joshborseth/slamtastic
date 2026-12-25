import { FILES } from './files.ts'

/** The address of a file as it is in this release. Browsers keep what they got from such an address for good, and a file that changes gets another. */
export const asset = (url: string) => { const f = FILES[url]; return f ? `${url}?v=${f[0]}` : url }

/** Getting files. A line that drops costs a moment and not the match: what did not arrive is asked for again, a little later each time. */
export const line = { /** Told whenever something has to be asked for again. */ dropped: () => {} }

export async function again<T>(get: () => Promise<T>, tries = 7): Promise<T> {
  for (let n = 1; ; n++) {
    // Asking again brings no file that the server does not have.
    try { return await get() } catch (e) { if (n >= tries || (e as Error).cause === 404) throw e }
    line.dropped(); await new Promise(r => setTimeout(r, Math.min(5000, 300 * 2 ** n)))
  }
}
/** What the whole page stands on is asked for with `tries` without end. */
export const file = (url: string, tries?: number) => read(url, r => r.arrayBuffer(), tries)
export const read = <T>(url: string, body: (r: Response) => Promise<T>, tries?: number) => again(async () => {
  const r = await fetch(asset(url))
  if (!r.ok) throw new Error(`${url}: ${r.status}`, { cause: r.status })
  return body(r)
}, tries)
