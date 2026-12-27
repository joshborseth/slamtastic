/** A page that opens over a match comes in parts, so that no picture of the match waits for all of it. */
import { expect, test } from 'bun:test'
import { ByBit, dueLater, make, pieces } from '../client/ui/bybit.ts'

type Fake = { hidden: boolean; dataset: { key?: string }; children: Fake[]; querySelectorAll(): Fake[] }
const el = (key?: string, ...children: Fake[]): Fake => ({ hidden: false, dataset: { key }, children, querySelectorAll: () => children.flatMap(c => [c, ...c.querySelectorAll()]) })
const box = () => { const on = new Set<string>(); return { on, ui: { classList: { add: (s: string) => on.add(s), remove: (s: string) => on.delete(s) } } as unknown as HTMLElement } }
const list = (n: number) => el('list', ...Array.from({ length: n }, (_, i) => el(undefined, el(`row${i}`))))
const seen = (l: Fake) => l.children.filter(c => !c.hidden).length

test('one part comes with every picture, after a picture for the page itself', () => {
  const { on, ui } = box(), p = new ByBit(ui), rows = list(20), about = el('about')
  p.begin([...pieces(rows as unknown as HTMLElement, 6, 5), [about as unknown as HTMLElement]])
  const told = [[seen(rows), about.hidden, on.has('part')]]; for (let i = 0; i < 6; i++) { p.next(); told.push([seen(rows), about.hidden, on.has('part')]) }
  expect(told).toEqual([[6, true, true], [6, true, true], [11, true, true], [16, true, true], [20, true, true], [20, false, false], [20, false, false]])
})
test('what is marked is there at once, with all that stands before it', () => {
  const { on, ui } = box(), p = new ByBit(ui), rows = list(20), late = () => pieces(rows as unknown as HTMLElement, 6, 5)
  p.begin(late(), 'row12'); expect(seen(rows)).toBe(16); p.next(); p.next(); expect(seen(rows)).toBe(20); expect(on.has('part')).toBe(false)
  // In the last part, or nowhere on this page.
  p.begin(late(), 'row19'); expect(seen(rows)).toBe(20); expect(on.has('part')).toBe(false)
  p.begin(late(), 'gone'); expect(seen(rows)).toBe(6)
})
test('a page that changes before it was whole loses nothing', () => {
  const { on, ui } = box(), p = new ByBit(ui), old = list(20), now = list(20)
  p.begin(pieces(old as unknown as HTMLElement, 6, 5)); p.next(); p.begin(pieces(now as unknown as HTMLElement, 10, 10)); expect([seen(old), seen(now)]).toEqual([20, 10]); p.next(); p.next(); expect(seen(now)).toBe(20)
  p.begin(pieces(now as unknown as HTMLElement, 10, 10)); p.end(); expect(on.size).toBe(0); expect(seen(now)).toBe(20)
  p.begin([]); expect(on.size).toBe(0)
})
test('a part that takes long is not even made before its turn, and never twice', () => {
  const { ui } = box(), p = new ByBit(ui), made: string[] = [], slow = (name: string) => dueLater(el(name) as unknown as HTMLElement, () => { made.push(name) }), parts = () => [[slow('yours')], [slow('all')]]
  const one = parts(); p.begin(one); const told = [made.length]; for (let i = 0; i < 4; i++) { p.next(); told.push(made.length) }
  expect(told).toEqual([0, 0, 1, 2, 2]); expect(one.flat().some(e => e.hidden)).toBe(false)
  // Drawn anew while a half of it is missing, and on a page over nothing, where all of it comes at once.
  made.length = 0; p.begin(parts()); p.next(); p.next(); p.end(); expect(made).toEqual(['yours', 'all'])
  made.length = 0; const menu = parts().flat(); menu.forEach(make); menu.forEach(make); expect(made).toEqual(['yours', 'all'])
})
