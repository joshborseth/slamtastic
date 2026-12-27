/** What a page says when something breaks in it, and what the server keeps of that. */
import { Database } from 'bun:sqlite'
import { expect, test } from 'bun:test'
import { told } from '../client/oops.ts'
import { Oops } from '../server/oops.ts'

const report = (what: string, more: object = {}) => ({ kind: 'error', what, stack: 'Error: x\n    at a (/main.js:1:2)', build: 'abcd1234', place: 'medina', gpu: 'GTX 1060', agent: 'Chrome', ...more })

test('an error says what it was and where, without the address of the server', () => {
  const e = new TypeError('no such thing'); e.stack = 'TypeError: no such thing\n    at go (https://some.host/slamtastic/main.js:1:2)'
  expect(told(['Left out:', e], 'https://some.host')).toEqual({ what: 'Left out: TypeError: no such thing', stack: 'TypeError: no such thing\n    at go (/slamtastic/main.js:1:2)' })
  expect(told(['x'.repeat(5000)])!.what.length).toBe(600)
})
test('what is no fault of ours is not told', () => {
  const theirs = new Error('boom'); theirs.stack = 'Error: boom\n at chrome-extension://abc/x.js:1:1'
  expect(told([new DOMException('The user aborted a request.', 'AbortError')])).toBeNull(); expect(told([theirs])).toBeNull(); expect(told(['Script error.'])).toBeNull(); expect(told([])).toBeNull()
})
test('the same thing is one row that counts, whatever numbers are in it', () => {
  const o = new Oops(new Database(':memory:', { strict: true }))
  expect(o.take(report('no picture 12'), 1000)).toBe(true); expect(o.take(report('no picture 77', { place: 'halden' }), 2000)).toBe(false)
  expect(o.list()).toMatchObject([{ what: 'no picture 12', place: 'halden', first: 1000, last: 2000, times: 2 }])
  // On another card or in another release it is news.
  expect(o.take(report('no picture 12', { gpu: 'RTX 4070' }), 3000)).toBe(true); expect(o.take(report('no picture 12', { build: 'ffff0000' }), 4000)).toBe(true); expect(o.list().map(x => x.last)).toEqual([4000, 3000, 2000])
})
test('a page can say anything: nothing breaks, nothing grows without end, nothing moves the cursor of whoever reads it', () => {
  const o = new Oops(new Database(':memory:', { strict: true }), 5)
  for (const b of [{}, { what: 5, kind: 'error' }, { what: ' ', kind: 'error' }, { what: 'x', kind: 'made up' }, { what: 'x' }]) expect(o.take(b, 1)).toBe(false)
  expect(o.list()).toEqual([])
  o.take(report('\u001b[31mred\u0007', { stack: 'a\nb', gpu: 7, agent: 'y'.repeat(9999) }), 1); const [x] = o.list(); expect(x.what).not.toMatch(/[\u0000-\u001f]/); expect(x.stack).toBe('a\nb'); expect(x.gpu).toBe(''); expect(x.agent.length).toBe(300)
  for (const w of 'abcdefgh') o.take(report(`broke ${w}`), 10); expect(o.list().map(x => x.what)).toEqual(['h', 'g', 'f', 'e', 'd'].map(w => `broke ${w}`))
})
