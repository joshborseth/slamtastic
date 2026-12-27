/** Something breaks in the page: the server has to hear of it, once, with what is needed to find it. */
import { expect, test } from '@playwright/test'
import { keep } from './programs.ts'

test('a page that breaks says so', async ({ page }) => {
  const told: Record<string, string>[] = []; page.on('request', r => { if (r.url().endsWith('/api/oops')) told.push(r.postDataJSON()) })
  await page.addInitScript(keep); await page.goto('/?quality=balanced&cap=0'); await page.waitForFunction(() => 'ready' in window); expect(told).toEqual([])
  const answer = page.waitForResponse(r => r.url().endsWith('/api/oops'))
  await page.evaluate(() => { for (let i = 0; i < 3; i++) setTimeout(() => { throw new Error('made to break') }) }); expect((await answer).status()).toBe(200)
  await page.evaluate(() => { void Promise.reject(new Error('made to fail')); console.error('Left out before the match: sky.', new Error('no sky')) }); await page.waitForTimeout(500)
  await page.evaluate(() => document.getElementById('view')!.dispatchEvent(new Event('webglcontextlost'))); await expect.poll(() => told.length).toBe(4)
  expect(told.map(t => `${t.kind} ${t.what}`).sort()).toEqual(['error Error: made to break', 'error Error: made to fail', 'lost The graphics card gave up', 'said Left out before the match: sky. Error: no sky'])
  for (const t of told) { expect(t.place).toBe('menu'); expect(t.build).toMatch(/^[0-9a-f]{8}$/); expect(t.agent).toContain('Mozilla'); expect(Object.keys(t).sort()).toEqual(['agent', 'build', 'gpu', 'kind', 'place', 'stack', 'what']) }
})
