/** The help for a stick, tried with a made-up thumb: it follows whoever goes by, never pulls, and knows nothing the eyes do not see. */
import { expect, test } from 'bun:test'
import { Core } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import { Builder } from '../shared/map.ts'
import { floor } from '../tools/feel.ts'
import { Thumb } from '../tools/stick.ts'
import { Input, padTurn, stick } from '../client/input.ts'
import { defaults, settings } from '../client/settings.ts'
import { V } from '../client/match/util.ts'

const rules = await WebAssembly.compile(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer()), thumb = new Thumb(Core.now(rules)), DT = 1 / 60, EYE = new V(0, 1.66, 0)
/** What the help says about one enemy `far` metres ahead who has moved by (x, y, z) since the last frame, with the sight `off` radians beside them. */
const ask = (far: number, move: [number, number, number] = [0, 0, 0], o: { off?: number; ads?: number; zoom?: number; busy?: number; hidden?: boolean; on?: Thumb } = {}) => { const r = (o.on ?? thumb).rules; r.foe(0, 0, 0, -far, 1.8, ...move, o.hidden); return [...r.aim(1, EYE, o.off ?? 0, -0.03, o.ads ?? 0, o.zoom ?? 1, o.busy ?? 1, DT)] as [number, number, number] }

test('a thumb keeps the sight on somebody much better with the help than without, from near to far', () => {
  Object.assign(settings, defaults)
  for (const ads of [0, 1]) for (const far of [3, 8, 15, 25]) { const a = thumb.many({ far, ads, help: false }, 40), b = thumb.many({ far, ads }, 40); expect(b.on).toBeGreaterThan(a.on * (far < 5 ? 1.05 : 1.35)); expect(b.first).toBeLessThan(a.first + 0.1) }
})
test('it turns with whoever goes by, their way, and never does all of it', () => {
  for (const [x, y, z] of [[0.08, 0, 0], [-0.08, 0, 0], [0.05, 0, 0.05]] as const) {
    const [, turned] = ask(12, [x, y, z]), whole = Math.atan2(-x, 12 - z); expect(Math.sign(turned)).toBe(Math.sign(whole)); expect(turned / whole).toBeWithin(0.4, 0.62)
  }
  expect(ask(12, [0, 0.05, 0])[2]).toBeGreaterThan(0)
  // However fast somebody comes past, the view does not whip round.
  expect(Math.abs(ask(2.5, [0.9, 0, 0])[1])).toBeLessThan(2.41 * DT)
})
test('it never pulls: whoever stands still, or a thumb that rests, is left alone', () => {
  for (const off of [0, 0.01, 0.03, -0.05]) { const [slow, turned, up] = ask(12, [0, 0, 0], { off }); expect(turned).toBeCloseTo(0, 9); expect(up).toBeCloseTo(0, 9); expect(slow).toBeLessThan(0.75) }
  expect(ask(12, [0.08, 0, 0], { busy: 0 })[1]).toBeCloseTo(0, 9); expect(thumb.many({ far: 10, idle: true }, 10).pulled).toBe(0)
  // Well beside somebody there is no help at all.
  expect(ask(12, [0.08, 0, 0], { off: 0.12 })).toEqual([1, 0, 0])
})
test('it is strongest where most fights are, weak at arm\'s length, and ends at 46 metres', () => {
  const much = (far: number) => 1 - ask(far)[0], top = much(15)
  expect(much(8)).toBeCloseTo(top, 1); expect(much(24)).toBeCloseTo(top, 5); expect(much(2)).toBeLessThan(top * 0.4); expect(much(36)).toBeWithin(top * 0.4, top * 0.6); expect(much(46.5)).toBe(0)
})
test('it fades as a strong scope comes up', () => { expect(ask(15, [0.08, 0, 0], { ads: 1, zoom: 4.2 })[1]).toBeCloseTo(0, 9); expect(1 - ask(15, [0, 0, 0], { ads: 1, zoom: 4.2 })[0]).toBeLessThan(0.2); expect(1 - ask(15, [0, 0, 0], { ads: 1, zoom: 1.3 })[0]).toBeGreaterThan(0.45) })
test('walls and smoke hide, a low wall only hides what is behind it', () => {
  const behind = (high: number) => new Thumb(Core.now(rules), { ...floor, solids: new Builder().box('concrete', -80, -1, -80, 80, 0, 80).box('concrete', -2, 0, -6, 2, high, -5).solids })
  expect(ask(12, [0.08, 0, 0], { on: behind(3) })).toEqual([1, 0, 0]); expect(ask(12, [0.08, 0, 0], { hidden: true })).toEqual([1, 0, 0]); expect(ask(12, [0.08, 0, 0], { on: behind(1.3) })[0]).toBeLessThan(0.7)
})
test('a mouse gets none of it, also with a controller on the desk', () => {
  const ear = { addEventListener() {} }; let asked = 0, pads: object[] = []
  Object.assign(globalThis, { window: ear, document: ear }); Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => pads }, configurable: true })
  const input = new Input({} as HTMLElement), pad = (x: number) => { pads = [{ connected: true, timestamp: 1, id: 'pad', axes: [0, 0, x, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }]; input.poll(DT) }
  input.playing = true; input.help = () => { asked++; return [0.5, 0.01, 0] }
  pad(0); pad(0.05); expect(asked).toBe(0); expect(input.yaw).toBe(0)
  pad(0.6); expect(asked).toBe(1); expect(input.yaw).not.toBe(0); settings.assist = false; pad(0.6); expect(asked).toBe(1); settings.assist = true
})
test('the turn grows without a step from the middle of the stick to its edge', () => {
  for (const c of [0, 1, 2]) for (const ads of [0, 1]) { settings.curve = c; let was = 0, step = 0; for (let k = 0; k <= 1.0001; k += 0.01) { const now = -padTurn(k, 0, ads, 1 + ads * 0.3, 1)[0]; expect(now).toBeGreaterThanOrEqual(was); step = Math.max(step, now - was); was = now } expect(step / was).toBeLessThan(0.065) }
  settings.curve = defaults.curve; expect(stick(0.5, 0.5, true)[0]).toBeCloseTo(stick(0.5, 0.5, true)[1], 9)
})
test('a hand on the mouse gets no help either, while the other holds a stick', () => {
  const heard: Record<string, ((e: object) => void)[]> = {}, ear = { addEventListener: (t: string, f: (e: object) => void) => { (heard[t] ??= []).push(f) } }; let asked = 0
  Object.assign(globalThis, { window: ear, document: ear }); Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => [{ connected: true, timestamp: 1, id: 'pad', axes: [0, -1, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }] }, configurable: true })
  const input = new Input({} as HTMLElement); input.playing = input.locked = true; input.help = () => { asked++; return [0.5, 0.01, 0] }
  for (let n = 0; n < 6; n++) { heard.mousemove.forEach(f => f({ movementX: 2, movementY: 0 })); input.poll(DT) }
  asked = 0; for (let n = 0; n < 60; n++) { heard.mousemove.forEach(f => f({ movementX: 2, movementY: 0 })); input.poll(DT) }
  expect(asked).toBe(0); expect(input.using).toBe('mouse'); input.keys(true); expect(input.my).toBe(1)
  // The mouse is let go of: now it is the stick that aims.
  for (let n = 0; n < 120; n++) input.poll(DT); expect(asked).toBeGreaterThan(0)
})
