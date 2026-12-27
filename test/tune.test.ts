/** The picture is measured once in the menu and once over the first match, and what a player has chosen stays. */
import { afterAll, beforeEach, expect, test } from 'bun:test'
import type { View } from '../client/gfx/view.ts'
import { settings } from '../client/settings.ts'
import { Tune } from '../client/tune.ts'

const g = globalThis as unknown as Record<string, unknown>, before = { ...settings }, had = Object.fromEntries(['window', 'document', 'location', 'innerWidth', 'innerHeight', 'devicePixelRatio'].map(k => [k, g[k]]))
let now = 0
const page = (search = '') => Object.assign(g, { window: {}, document: { hidden: false }, location: { search }, innerWidth: 1920, innerHeight: 1080, devicePixelRatio: 1 })
const card = 'NVIDIA GeForce GTX 1060', pace = { part: 1, forget() {}, medianMs: () => null }
const gl = { RENDERER: 1, VENDOR: 2, getExtension: () => null, getParameter: (n: number) => (n === 1 ? card : 'NVIDIA') }
const view = () => ({ pace, renderer: { getContext: () => gl, domElement: { width: 1920, height: 1080 } }, renderSize: { width: 1920, height: 1080 }, configure() {}, setQuality() {} }) as unknown as View
/** So many seconds in the menu, with a picture every `ms`. */
const menu = (t: Tune, seconds: number, ms: number, here = true) => { let told = 0; for (const end = now + seconds * 1000; now < end;) { now += ms; told += +t.inMenu(now, ms / 1000, here) } return told }
const match = (t: Tune, seconds: number, ms: number) => { t.played(); for (let s = 0; s < seconds; s += ms / 1000) t.inMatch(ms / 1000); t.over() }

beforeEach(() => { page(); Object.assign(settings, before, { auto: null, quality: 'balanced', cap: 0, pickedQuality: false, pickedCap: false }); pace.part = 1; now = 1000 })
afterAll(() => { Object.assign(settings, before); for (const k in had) if (had[k] === undefined) delete g[k]; else g[k] = had[k] })

test('the menu is measured once, when everything has come and it is calm', () => {
  const t = new Tune(view()); t.busy = true; t.ready()
  expect(menu(t, 5, 16.7)).toBe(0); expect(t.waits).toBe(true); expect(t.measures).toBe(false)
  t.busy = false; expect(t.measures).toBe(true); expect(menu(t, 3, 16.7)).toBe(1); expect(t.waits).toBe(false)
  expect(settings.auto?.probed).toBe(true); expect(settings.quality).toBe('balanced'); expect(t.hz).toBe(60)
  // The next visit to the menu asks nothing again, nor does the next start.
  t.ready(); expect(t.waits).toBe(false); const again = new Tune(view()); again.ready(); expect(again.waits).toBe(false)
})
test('a slow menu takes the picture down, unless the player has chosen it', () => {
  const t = new Tune(view()); t.ready(); menu(t, 8, 45); expect(settings.quality).toBe('competitive')
  Object.assign(settings, { auto: null, quality: 'cinematic', pickedQuality: true }); const u = new Tune(view()); u.ready(); menu(u, 8, 45); expect(settings.auto!.probed).toBe(true); expect(settings.quality).toBe('cinematic')
})
test('what comes in the middle of it does not make a fast machine slow', () => {
  const t = new Tune(view()); t.ready(); menu(t, 1.2, 16.7); t.busy = true; menu(t, 2, 110); expect(t.waits).toBe(true)
  t.busy = false; menu(t, 3, 16.7); expect(settings.auto?.probed).toBe(true); expect(settings.quality).toBe('balanced')
})
test('whoever goes into a match first is measured in the menu later', () => {
  const t = new Tune(view()); t.ready(); menu(t, 0.1, 16.7, false); expect(t.waits).toBe(false); expect(settings.auto?.probed).toBe(false); t.ready(); expect(t.waits).toBe(true)
})
test('the first match that is long enough sets the picture right once', () => {
  const t = new Tune(view()); pace.part = 0.6
  match(t, 10, 40); expect(settings.auto?.corrected).toBe(false); expect(settings.quality).toBe('balanced')
  match(t, 40, 40); expect(settings.auto?.corrected).toBe(true); expect(settings.quality).toBe('competitive')
  const { auto } = settings; match(t, 40, 40); expect(settings.auto).toBe(auto)
})
test('a pinned picture stays what it is', () => {
  page('?quality=cinematic&cap=60'); const t = new Tune(view()); expect([settings.quality, settings.cap]).toEqual(['cinematic', 60])
  t.ready(); expect(t.waits).toBe(false); match(t, 40, 40); expect(settings.quality).toBe('cinematic'); expect(t.note).toContain('Pinned')
})
