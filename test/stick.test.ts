/** The help for a stick, tried with a made-up thumb: it follows whoever goes by, never pulls, and knows nothing the eyes do not see. */
import { expect, test } from 'bun:test'
import { Core } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import { Builder } from '../shared/map.ts'
import { floor } from '../tools/feel.ts'
import { Thumb } from '../tools/stick.ts'
import { Keys } from '../client/caster/keys.ts'
import { Input, padTurn, stick } from '../client/input.ts'
import { defaults, settings } from '../client/settings.ts'
import { V } from '../client/match/util.ts'

const rules = await WebAssembly.compile(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer()), thumb = new Thumb(Core.now(rules)), DT = 1 / 60, EYE = new V(0, 1.66, 0)
/** What the help says about one enemy `far` metres ahead who has moved by (x, y, z) since the last frame, with the sight `off` radians beside them. */
const ask = (far: number, move: [number, number, number] = [0, 0, 0], o: { off?: number; ads?: number; zoom?: number; busy?: number; slides?: number; loose?: number; stunned?: boolean; on?: Thumb } = {}) => { const t = o.on ?? thumb, r = t.rules; t.own(o.ads, o.loose, o.stunned); r.foe(0, 0, 0, -far, 1.8, ...move, o.slides); return [...r.aim(1, EYE, o.off ?? 0, -0.03, o.zoom ?? 1, o.busy ?? 1, DT)] as [number, number, number] }

test('a thumb keeps the sight on somebody better with the help than without, from near to far', () => {
  Object.assign(settings, defaults)
  for (const ads of [0, 1]) for (const far of [3, 8, 15, 25]) { const a = thumb.many({ far, ads, help: false }, 40), b = thumb.many({ far, ads }, 40); expect(b.on).toBeGreaterThan(a.on * (far < 10 ? 1 : 1.15)); expect(b.first).toBeLessThan(a.first + 0.1) }
  // Thousands of tries take a while on a busy machine.
}, 60_000)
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
test('it is strongest where most fights are, about half as strong at arm\'s length, and ends at 46 metres', () => {
  const much = (far: number) => 1 - ask(far)[0], top = much(15)
  expect(much(5.5)).toBeCloseTo(top, 5); expect(much(24)).toBeCloseTo(top, 5); expect(much(2)).toBeWithin(top * 0.5, top * 0.7); expect(much(36)).toBeWithin(top * 0.4, top * 0.6); expect(much(46.5)).toBe(0)
})
test('it fades as a strong scope comes up', () => { expect(ask(15, [0.08, 0, 0], { ads: 1, zoom: 4.2 })[1]).toBeCloseTo(0, 9); expect(1 - ask(15, [0, 0, 0], { ads: 1, zoom: 4.2 })[0]).toBeLessThan(0.2); expect(1 - ask(15, [0, 0, 0], { ads: 1, zoom: 1.3 })[0]).toBeGreaterThan(0.45) })
test('walls and smoke hide, a low wall only hides what is behind it', () => {
  const behind = (high: number) => new Thumb(Core.now(rules), { ...floor, solids: new Builder().box('concrete', -80, -1, -80, 80, 0, 80).box('concrete', -2, 0, -6, 2, high, -5).solids })
  expect(ask(12, [0.08, 0, 0], { on: behind(3) })).toEqual([1, 0, 0]); expect(ask(12, [0.08, 0, 0], { slides: -1 })).toEqual([1, 0, 0]); expect(ask(12, [0.08, 0, 0], { on: behind(1.3) })[0]).toBeLessThan(0.7)
})
test('a stun takes all of it, a slide or a jump of one\'s own half, and whoever starts to slide gets away from most of it', () => {
  const whole = ask(12, [0.08, 0, 0]), part = (o: object) => { const [slow, turned] = ask(12, [0.08, 0, 0], o); return [(1 - slow) / (1 - whole[0]), turned / whole[1]] }
  expect(ask(12, [0.08, 0, 0], { stunned: true })).toEqual([1, 0, 0])
  for (const x of part({ loose: 1 })) expect(x).toBeWithin(0.5, 0.75)
  for (const x of part({ slides: L.SLIDE_SPEED })) expect(x).toBeWithin(0.35, 0.45)
  // As the slide slows down the help comes back, and at a run it is whole.
  for (const x of part({ slides: L.RUN })) expect(x).toBeCloseTo(1, 5)
  for (const x of part({ slides: (L.RUN + L.SLIDE_SPEED) / 2 })) expect(x).toBeWithin(0.65, 0.75)
})
test('a mouse gets none of it, also with a controller on the desk', () => {
  const ear = { addEventListener() {} }; let asked = 0, pads: object[] = []
  Object.assign(globalThis, { window: ear, document: ear }); Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => pads }, configurable: true })
  const input = new Input({} as HTMLElement), pad = (x: number) => { pads = [{ connected: true, timestamp: 1, id: 'pad', axes: [0, 0, x, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }]; input.poll(DT) }
  input.playing = true; input.help = () => { asked++; return [0.5, 0.01, 0] }
  pad(0); pad(0.05); expect(asked).toBe(0); expect(input.yaw).toBe(0)
  pad(0.6); expect(asked).toBe(1); expect(input.yaw).not.toBe(0); settings.assist = false; pad(0.6); expect(asked).toBe(1); settings.assist = true
})
test('a ranked match holds everybody to what they were found with, and says so when they try the other one', () => {
  const heard: Record<string, ((e: object) => void)[]> = {}, ear = { addEventListener: (t: string, f: (e: object) => void) => { (heard[t] ??= []).push(f) } }, shelf = new Map<string, string>(); let live = false
  Object.assign(globalThis, { window: ear, document: ear, HTMLInputElement: class {}, HTMLTextAreaElement: class {}, sessionStorage: { getItem: (k: string) => shelf.get(k) ?? null, setItem: (k: string, x: string) => shelf.set(k, x) } }); Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => [{ connected: true, timestamp: 1, id: 'pad', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: live, value: +live })) }] }, configurable: true })
  const input = new Input({} as HTMLElement); let told = 0, barred = 0; input.onChange = () => { told++ }; input.onBarred = () => { barred++ }
  const press = () => { live = true; input.poll(DT); live = false; input.poll(DT) }, key = () => heard.keydown.forEach(f => f({ code: 'KeyG', timeStamp: 0, preventDefault() {} }))
  // In the menus a controller is taken in hand, and a mouse there says nothing about the match.
  press(); expect(input.using).toBe('pad'); key(); expect(input.using).toBe('pad'); input.take('mouse'); expect([input.using, told]).toEqual(['mouse', 2])
  input.playing = true; input.hold('mouse'); press(); expect([input.using, told, barred]).toEqual(['mouse', 2, 1]); input.hold('pad'); expect(input.using).toBe('pad'); key(); expect([input.using, barred]).toEqual(['pad', 2])
  // Whoever came with a controller into a match among mice has both.
  input.hold(null); key(); expect(input.using).toBe('mouse'); press(); expect([input.using, barred]).toEqual(['pad', 2])
  // The page is loaded again, and the controller is still in their hands.
  expect(new Input({} as HTMLElement).using).toBe('pad'); shelf.clear(); expect(new Input({} as HTMLElement).using).toBe('mouse')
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
test('the key or button that closes the menu of a caster or coach does not open it again', () => {
  const heard: Record<string, (e: object) => void> = {}, got: string[] = []; let down = -1
  Object.assign(globalThis, { addEventListener: (t: string, f: (e: object) => void) => { heard[t] = f }, HTMLInputElement: class {}, HTMLTextAreaElement: class {} }); Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => [{ connected: true, timestamp: 1, id: 'pad', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === down, value: +(i === down) })) }] }, configurable: true })
  const keys = new Keys({} as HTMLElement), escape = (used: boolean) => heard.keydown({ code: 'Escape', target: null, defaultPrevented: used, preventDefault() {} }), poll = (button: number) => { down = button; keys.poll(DT, 1) }; keys.onKey = c => { got.push(c) }; keys.onPad = b => { got.push(b) }
  // The page hears the key first, closes, and hands the match over at once.
  keys.on = true; poll(-1); escape(true); expect(got).toEqual([]); escape(false); expect(got).toEqual(['Escape'])
  keys.on = false; poll(-1); keys.on = true; poll(9); poll(9); expect(got.length).toBe(1); poll(-1); poll(9); expect(got).toEqual(['Escape', 'start'])
})
