/** Time that only goes on when a test says so, for pages and hall alike: a minute of theirs takes as long as the work in it. Must be read in before anything that asks for the time. */
type Job = { at: number; turn: number; every: number; run: () => void }
const jobs = new Map<number, Job>(), FROM = Date.UTC(2026, 0, 14, 18), g = globalThis as unknown as Record<string, unknown>, { setImmediate: soon } = globalThis
let now = 1000, last = 0

const later = (run: (...a: unknown[]) => void, ms = 0, ...a: unknown[]) => { const id = ++last; jobs.set(id, { at: now + Math.max(1, ms), turn: id, every: 0, run: () => run(...a) }); return id }
const often = (run: () => void, ms: number) => { const id = later(run, ms); jobs.get(id)!.every = ms; return id }
const never = (id: number) => { jobs.delete(id) }
Object.defineProperty(performance, 'now', { value: () => now, configurable: true }); Date.now = () => FROM + now
Object.assign(g, { setTimeout: later, setInterval: often, clearTimeout: never, clearInterval: never, requestAnimationFrame: (f: (t: number) => void) => later(() => f(now), 16), cancelAnimationFrame: never })

export const time = () => now
export const wait = (ms: number) => new Promise<void>(r => { later(() => r(), ms) })
/** Lets go on whatever waits for a promise. */
const settle = async (turns: number) => { for (let i = 0; i < turns; i++) await new Promise<void>(r => { soon(r) }) }
/** What a timer throws goes here. */
let failed = (e: unknown): void => { throw e }
export const onFail = (f: typeof failed) => { failed = f }
/** Forgets whatever was still to come. */
export const clear = () => jobs.clear()

let done = 0
/** Goes on by so many ms. */
export async function pass(ms: number) {
  const end = now + ms
  for (;;) {
    let id = 0, next: Job | null = null
    for (const [i, j] of jobs) if (j.at <= end && (!next || j.at < next.at || (j.at === next.at && j.turn < next.turn))) { id = i; next = j }
    if (!next) break
    now = Math.max(now, next.at); if (next.every) { next.at = now + next.every; next.turn = ++last } else jobs.delete(id)
    try { next.run() } catch (e) { failed(e) }
    if (++done % 4 === 0) await settle(1); else await null
  }
  now = end; await settle(6)
}
