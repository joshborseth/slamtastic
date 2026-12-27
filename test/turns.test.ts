/** Work that comes up in the middle of a match: each piece of it has a picture of its own, whoever asked for it. */
import { expect, test } from 'bun:test'
import { join } from 'node:path'

const real = globalThis.fetch, page = { hidden: false }
globalThis.fetch = (async (u: string) => new Response(Bun.file(join(import.meta.dir, '../public', u.split('?')[0])))) as unknown as typeof fetch
Object.assign(globalThis, { document: Object.assign(page, { querySelector: () => null }), Worker: class { postMessage() {} } })
let picture = 0; globalThis.requestAnimationFrame = f => { waiting.push(f); return 0 }; const waiting: FrameRequestCallback[] = []
const clock = setInterval(() => { picture++; for (const f of waiting.splice(0)) f(0) }, 1)
const { spread } = await import('../client/gfx/spread.ts'), { dressed } = await import('../client/gfx/soldier/wardrobe.ts'), { parts } = await import('../client/gfx/soldier/parts.ts'), { plain } = await import('../shared/look.ts')
await parts; globalThis.fetch = real

test('two who work at the same time during a match never do so in the same picture, and take turns', async () => {
  const steps: [string, number][] = [], job = function* (who: string): Generator<void, string> { for (let i = 0; i < 6; i++) { yield; steps.push([who, picture]) } return who }
  spread.gentle = true
  try { expect(await Promise.all([spread.made(job('a')), spread.made(job('b')), spread.made(job('c'))])).toEqual(['a', 'b', 'c']) } finally { spread.gentle = false }
  expect(steps.length).toBe(18); expect(new Set(steps.map(s => s[1])).size).toBe(18); expect(steps.slice(0, 6).map(s => s[0]).join('')).toBe('abcabc')
})
test('nobody waits for a picture where none is drawn, and nobody at all while no match is on', async () => {
  const job = function* (): Generator<void, number> { for (let i = 0; i < 40; i++) yield; return 1 }, was = picture
  await spread.made(job()); expect(picture).toBe(was)
  spread.gentle = page.hidden = true; const from = performance.now(); try { await Promise.all([spread.made(job()), spread.made(job()), spread.made(job())]) } finally { spread.gentle = page.hidden = false }
  expect(performance.now() - from).toBeLessThan(1500)
})
test('whoever joins in the middle of a match is sewn their clothes a step a picture, and wears the same as if they had come before it', async () => {
  const look = { ...plain(), head: 5, mask: 6, pack: 2 }, all = await dressed(look), was = picture; spread.gentle = true
  try {
    const bit = await dressed(look); expect(picture - was).toBeGreaterThan(6); expect(picture - was).toBeLessThan(40)
    expect(bit.ranges).toEqual(all.ranges); expect(bit.skin).toEqual(all.skin); expect(Buffer.from(bit.shape.index!.array.buffer).equals(Buffer.from(all.shape.index!.array.buffer))).toBe(true)
    for (const [name, a] of Object.entries(all.shape.attributes)) expect(Buffer.from(bit.shape.attributes[name].array.buffer).equals(Buffer.from(a.array.buffer))).toBe(true)
  } finally { spread.gentle = false; clearInterval(clock) }
})
