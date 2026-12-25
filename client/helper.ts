/** Asks the helper, a second thread that does whatever would hold the page up. What it can do is in helper/work.ts. */
import { again, asset } from './file.ts'
import type { Jobs } from './helper/work.ts'

type Answer = [done: (v: never) => void, failed: (e: Error) => void]
let thread: Worker | null = null, count = 0
const waiting = new Map<number, Answer>()
function start() {
  const w = new Worker(asset('/work.js'), { type: 'module' })
  w.onmessage = e => { const [n, result, error] = e.data as [number, never, string?], a = waiting.get(n); waiting.delete(n); if (error) a?.[1](new Error(error)); else a?.[0](result) }
  // It could not be fetched. The next question starts another.
  w.onerror = e => { e.preventDefault(); thread = null; const all = [...waiting.values()]; waiting.clear(); for (const [, failed] of all) failed(new Error('The helper did not start')) }
  return w
}
export const ask = <K extends keyof Jobs>(job: K, ...args: Parameters<Jobs[K]>) => again(() => new Promise<Awaited<ReturnType<Jobs[K]>>>((done, failed) => {
  waiting.set(++count, [done, failed]); (thread ??= start()).postMessage([count, job, args])
}))
