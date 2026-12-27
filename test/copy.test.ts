/** "Copy stats": what the player hears when it worked, when the browser forbids it, and when the numbers did not come. */
import { afterAll, expect, test } from 'bun:test'
import { copy } from '../client/ui/sheet.ts'

const g = globalThis as unknown as Record<string, unknown>, real = Object.fromEntries(['window', 'navigator', 'ClipboardItem'].map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]))
const put = (k: string, value: unknown) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true })
afterAll(() => { for (const k in real) if (real[k]) Object.defineProperty(globalThis, k, real[k]!); else delete g[k] })
class Item { constructor(readonly parts: Record<string, Promise<Blob>>) {} }
const hears = (clipboard: unknown, text: Promise<string>, promised = true) => { put('ClipboardItem', Item); put('window', promised ? { ClipboardItem: Item } : {}); put('navigator', { clipboard }); return new Promise<string>(toast => copy({ toast } as never, text, 'Copied.')) }

test('copying says what happened in our own words', async () => {
  let got = ''; const write = async ([i]: Item[]) => { got = await (await i.parts['text/plain']).text() }, no = async () => { throw new Error("Failed to execute 'write' on 'Clipboard': Write permission denied.") }, gone = () => Promise.reject(new Error('That match was not found.'))
  expect(await hears({ write }, Promise.resolve('1 2'))).toBe('Copied.'); expect(got).toBe('1 2')
  expect(await hears({ writeText: async (t: string) => { got = t } }, Promise.resolve('3'), false)).toBe('Copied.'); expect(got).toBe('3')
  for (const clipboard of [undefined, { write: no }]) expect(await hears(clipboard, Promise.resolve('4'))).toBe('Your browser does not allow copying.')
  expect(await hears({ write }, gone())).toBe('That match was not found.'); expect(await hears({ writeText: no }, gone(), false)).toBe('That match was not found.')
})
