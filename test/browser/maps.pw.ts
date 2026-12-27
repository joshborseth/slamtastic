/** The game in a real browser: a match on every map at every hour has to load, with nothing in the console, and every shader it used has to compile and draw.
 *  On Windows that goes through Microsoft's shader compiler, which refuses things all others take: a white screen for everybody there, and nothing to see on any other machine. */
import { expect, test, type Page } from '@playwright/test'
import { PLAY_MAPS, hoursOf } from '../../shared/modes.ts'
import { build, card, keep, type Program } from './programs.ts'

type Hall = { app: { net: { say(m: object): void }; lobby: { code: string } | null; game: { ready: boolean } | null; load: { up: boolean }; view: { lost: boolean } } }
const WINDOWS = process.platform === 'win32'
/** Alone in a private match, once it is drawn. */
async function play(page: Page, map: string, hour: string, quality: string) {
  await page.addInitScript(keep); await page.goto(`/?quality=${quality}&cap=0`); await page.waitForFunction(() => 'ready' in window, null, { timeout: 120_000 })
  await page.evaluate(() => (window as unknown as Hall).app.net.say({ t: 'host' })); await page.waitForFunction(() => (window as unknown as Hall).app.lobby?.code)
  await page.evaluate(([map, hour]) => { const { net } = (window as unknown as Hall).app; net.say({ t: 'setup', setup: { map, hour, mode: 0, limit: 250, minutes: 5 } }); net.say({ t: 'start' }) }, [map, hour])
  await page.waitForFunction(() => { const { app } = window as unknown as Hall; return app.game?.ready && !app.load.up }, null, { polling: 300 }); await page.waitForTimeout(2000)
  return page.evaluate(() => (window as unknown as { programs(): Program[] }).programs())
}
/** What is wrong with each of them, on a page of its own: in the game's page `keep` has taken drawing away, and going somewhere else with it does not bring that back. */
async function check(page: Page, list: Program[]) {
  const out: string[] = [], clean = await page.context().newPage(); await page.close()
  for (let i = 0; i < list.length; i += 10) out.push(...await clean.evaluate(build, list.slice(i, i + 10)))
  await clean.close(); return out
}
const named = (p: Program) => /#define SHADER_NAME (\S+)/.exec(p.frag)?.[1] ?? p.frag.replace(/\s+/g, ' ').slice(-160)

const all = PLAY_MAPS.flatMap(map => hoursOf(map).map(hour => [map, hour, 'balanced'] as const))
for (const [map, hour, quality] of [...all, ['stormbreak', 'stormbreak', 'competitive'], ['stormbreak', 'stormbreak', 'cinematic']] as const) test(`${hour}, ${quality}`, async ({ page }) => {
  const said: string[] = []; page.on('pageerror', e => said.push(e.message)); page.on('console', m => { if (m.type() === 'error') said.push(m.text()) })
  const list = await play(page, map, hour, quality), lost = await page.evaluate(() => (window as unknown as Hall).app.view.lost)
  expect(said).toEqual([]); expect(lost).toBe(false); expect(list.length).toBeGreaterThan(80)
  const wrong = await check(page, list)
  expect(list.flatMap((p, i) => (wrong[i] ? [`${named(p)}: ${wrong[i]}`] : []))).toEqual([])
})

test('the smoke that took all 3D away on Windows is caught', async ({ page }) => {
  await page.goto('about:blank'); const on = await page.evaluate(card); console.log(on); if (WINDOWS) expect(on).toContain('Direct3D11')
  // The smoke as it is, and as it was on 26 December 2026: with a `discard` inside the loop.
  const now = (await play(page, 'stormbreak', 'stormbreak', 'balanced')).find(p => p.frag.includes('other = true; break;')); expect(now, 'the smoke is written differently now: this test has to break it in another way').toBeDefined()
  const [is, was] = await check(page, [now!, { ...now!, frag: now!.frag.replace('other = true; break;', 'discard;') }])
  expect(is).toBe(''); if (WINDOWS) expect(was).not.toBe(''); else expect(was).toBe('')
})
