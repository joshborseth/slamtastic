/** Files that come ahead of time, and the thread that brings them, on a page that stays open. */
import { afterEach, expect, jest, test } from 'bun:test'
import { FILES, NEEDS } from '../client/files.ts'

const old = globalThis.Worker
afterEach(() => { globalThis.Worker = old; jest.useRealTimers() })

test('a file the server no longer has is asked for once, and one that was lost on the way again', async () => {
  Object.assign(FILES, { '/gone.bin': ['a', 10], '/shaky.bin': ['b', 10] }); NEEDS.there = [Object.keys(FILES).indexOf('/gone.bin'), Object.keys(FILES).indexOf('/shaky.bin')]
  const asked: string[] = []
  globalThis.Worker = class {
    onmessage?: (e: unknown) => void
    postMessage([n, , url]: [number, string, string]) {
      asked.push(url.includes('gone') ? 'gone' : 'shaky'); const first = asked.filter(x => x === 'shaky').length < 2
      queueMicrotask(() => this.onmessage?.({ data: url.includes('gone') ? [n, 'failed', 'no', 404] : first ? [n, 'failed', 'no'] : [n, 'done', 10] }))
    }
  } as never
  const { ahead } = await import('../client/ahead.ts'); ahead.bring('there', 1)
  for (const end = Date.now() + 10000; ahead.far('there').have < 10 && Date.now() < end;) await Bun.sleep(20)
  await Bun.sleep(1200); expect(asked).toEqual(['gone', 'shaky', 'shaky'])
})

test('the carrier lets go of its spare memory once nothing comes any more', async () => {
  let hear = (_: unknown) => {}; const was = globalThis.addEventListener
  globalThis.addEventListener = ((_: string, f: typeof hear) => { hear = f }) as never
  const { spare } = await import('../client/helper/carry.ts'); globalThis.addEventListener = was
  jest.useFakeTimers(); const back = () => hear({ data: [0, 'back', new ArrayBuffer(8)] })
  for (let i = 0; i < 20; i++) back()
  expect(spare.length).toBe(12); jest.advanceTimersByTime(9000); back(); jest.advanceTimersByTime(9000); expect(spare.length).toBe(12)
  jest.advanceTimersByTime(1500); expect(spare.length).toBe(0)
})
