import { expect, test } from 'bun:test'
import { Pace } from '../client/gfx/pace.ts'

/** A card that needs `cost` milliseconds for a frame at full size and answers a frame later, and a page that needs `page` for its own part. Says how large the picture was over so many seconds. */
function play(pace: Pace, seconds: number, cost: (t: number) => number, page: (n: number) => number, clock = true) {
  let now = 0, free = 0, n = 0, busy = 0; const syncs: { at: number }[] = [], parts: number[] = [], asked: { ms: number; at: number }[] = [], need = () => cost(now / 1000) * (0.3 + 0.7 * pace.part ** 2)
  const gl = {
    SIGNALED: 1, SYNC_STATUS: 2, QUERY_RESULT_AVAILABLE: 3, QUERY_RESULT: 4, isContextLost: () => false, getExtension: () => clock ? { TIME_ELAPSED_EXT: 5, GPU_DISJOINT_EXT: 6 } : null, getParameter: () => false,
    fenceSync: () => { const s = { at: free }; syncs.push(s); return s }, getSyncParameter: (s: { at: number }) => +(s.at <= now), deleteSync() {}, flush() {},
    createQuery: () => ({ ms: 0, at: 0 }), beginQuery: (_: number, q: { ms: number; at: number }) => asked.push(q), endQuery: () => { const q = asked.at(-1)!; q.ms = Math.max(need(), busy); q.at = free }, deleteQuery() {},
    getQueryParameter: (q: { ms: number; at: number }, what: number) => what === 3 ? q.at <= now : q.ms * 1e6,
  } as unknown as WebGL2RenderingContext
  pace.start(gl); let last = 0
  while (now < seconds * 1000) {
    // A browser asks for no more pictures while three wait for the card.
    while (syncs.filter(s => s.at > now).length > 2) now += 0.5
    pace.frame((now - last) / 1000); last = now
    pace.begin(now); now += busy = page(n++); free = Math.max(free, now) + need(); pace.end(now); parts.push(pace.part)
  }
  return parts
}
const span = (parts: number[]) => { const s = parts.slice(parts.length >> 1); return Math.max(...s) - Math.min(...s) }

test('a card with time to spare draws every pixel, also when the page itself is slow', () => {
  expect(Math.min(...play(new Pace(), 20, () => 7, () => 5))).toBe(1)
  // Its clock then runs on while it waits for the page, and that must not cost pixels.
  expect(Math.min(...play(new Pace(), 20, () => 7, () => 13))).toBe(1)
  // Every tenth frame of the page takes 40 ms: fewer pixels would not help with that.
  expect(Math.min(...play(new Pace(), 20, () => 7, n => n % 10 ? 6 : 40))).toBe(1)
})
test('a card that is too slow gets fewer pixels at once, and the size then stays where it is', () => {
  const parts = play(new Pace(), 30, () => 14, () => 4)
  expect(parts.at(-1)!).toBeLessThan(0.85); expect(parts.at(-1)!).toBeGreaterThanOrEqual(0.5)
  expect(parts.findIndex(p => p < 0.85)).toBeLessThan(80); expect(span(parts)).toBeLessThan(0.04)
})
test('when the hard part of a fight is over the picture grows again', () => {
  const parts = play(new Pace(), 30, t => t < 6 ? 14 : 6, () => 4)
  expect(Math.min(...parts)).toBeLessThan(0.85); expect(parts.at(-1)).toBe(1)
})
test('a browser without a clock for the card ends up steady too', () => {
  const parts = play(new Pace(), 60, () => 14, () => 4, false)
  expect(parts.at(-1)!).toBeLessThan(0.9); expect(parts.at(-1)!).toBeGreaterThanOrEqual(0.5); expect(span(parts)).toBeLessThan(0.12)
})
