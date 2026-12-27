/** What a page remembers of matches it has asked for: a series goes on, and the strip under each of its matches has to know that. */
import { afterAll, beforeAll, expect, test } from 'bun:test'
import { matchOf } from '../client/ui/api.ts'

const real = globalThis.fetch; let asked: number[] = [], played: number[] = []
beforeAll(() => { globalThis.fetch = (async (u: string) => { const id = +u.split('id=')[1]; asked.push(id); const series = played.length > 1 && played.includes(id) ? played.map(id => ({ id })) : []; return Response.json({ id, series }) }) as unknown as typeof fetch })
afterAll(() => { globalThis.fetch = real })
const chain = async (id: number) => (await matchOf(id)).series.map(c => c.id)

test('the first match of a series knows the later ones, although it was asked for before they were played', async () => {
  // The page after each match asks for it.
  for (const id of [1, 2, 3]) { played.push(id); await chain(id) }
  expect(await chain(1)).toEqual([1, 2, 3]); expect(await chain(2)).toEqual([1, 2, 3])
  // Going to and fro among them asks nothing more.
  asked = []; for (const id of [3, 1, 2, 3, 2, 1]) await chain(id); expect(asked).toEqual([])
  // Another match has nothing to do with it.
  played = [9]; expect(await chain(9)).toEqual([]); asked = []; await chain(1); expect(asked).toEqual([])
})
