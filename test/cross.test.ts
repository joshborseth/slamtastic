/** The crosshair's code: short, the same on both ends, and harmless whatever somebody pastes. */
import { expect, test } from 'bun:test'
import { codeOf, CROSS, crossOf, isCross, spelled, USUAL, type Cross } from '../client/hud/cross.ts'

test('every crosshair comes back out of its code', () => {
  for (let n = 0; n < 2000; n++) {
    const c = Object.fromEntries(CROSS.map(o => { const [a, b] = typeof o.picks[0] === 'number' ? (o.picks as [number, number]) : [0, o.picks.length - 1]; return [o.key, a + Math.floor(Math.random() * (b - a + 1))] })) as Cross, code = codeOf(c)
    expect(crossOf(code)).toEqual(c); expect(code.length).toBeLessThanOrEqual(CROSS.length + 1); expect(crossOf(` ${code.toLowerCase()} `)).toEqual(c)
  }
})
test('the usual one needs no code, and nonsense is the usual one', () => {
  expect(codeOf(USUAL)).toBe(''); for (const s of ['', 'x', 'hello', 'XZZZZZZZZZZ', '<script>', 'X000']) expect(codeOf(crossOf(s))).toBe('')
  expect(isCross('')).toBe(true); expect(isCross('hello')).toBe(false); expect(isCross(codeOf({ ...USUAL, shape: 3 }))).toBe(true)
  // A friend who wants the usual one gets something to paste, and it is taken for what it is.
  expect(spelled(USUAL)).toHaveLength(CROSS.length + 1); expect(isCross(spelled(USUAL))).toBe(true); expect(crossOf(spelled(USUAL))).toEqual(USUAL)
})
