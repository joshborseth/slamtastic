/** A double click on what turns the page: its second press lands on whatever has come up there. */
import { expect, test } from 'bun:test'
import { oncePressed } from '../client/ui/kit.ts'

const button = (key: string | undefined, textContent: string) => { const b = { dataset: { key }, textContent, closest: () => b }; return b }

test('the second press of a double click counts only where the first one would do the same', () => {
  let hear!: (e: MouseEvent) => void; oncePressed({ addEventListener: (_, then) => { hear = then } })
  const press = (on: ReturnType<typeof button>, detail: number) => { let took = true; hear({ target: on, detail, stopImmediatePropagation: () => { took = false }, preventDefault() {} } as unknown as MouseEvent); return took }
  // A gun's row opens the list of all guns, and one of them lies under the pointer now.
  const row = button('gun', 'Primary: Verdict'), other = button('gun7', 'Kestrel'); expect(press(row, 1)).toBe(true); expect(press(other, 2)).toBe(false); expect(press(other, 3)).toBe(false); expect(press(other, 1)).toBe(true)
  // Quick presses on one and the same count, also when the page was built anew or its words have changed.
  const more = button(undefined, '›'); for (let n = 1; n < 6; n++) expect(press(n % 2 ? more : button(undefined, '›'), n)).toBe(true)
  const speed = button(undefined, '1x'); expect(press(speed, 1)).toBe(true); speed.textContent = '2x'; expect(press(speed, 2)).toBe(true)
  // Keys and controllers press without a count.
  expect(press(row, 0)).toBe(true); expect(press(other, 0)).toBe(true)
})
