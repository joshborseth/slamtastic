/** What keys, sticks and buttons become, with every way of holding and switching a player can choose. */
import { beforeEach, expect, test } from 'bun:test'
import * as K from '../shared/layout.ts'

type Heard = Record<string, ((e: object) => void)[]>
const heard: Heard = {}, ear = { addEventListener: (t: string, f: (e: object) => void) => { (heard[t] ??= []).push(f) } }
let pads: object[] = []
class Field {}
Object.assign(globalThis, { window: ear, document: { ...ear, pointerLockElement: null }, HTMLInputElement: Field, HTMLTextAreaElement: Field })
Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => pads }, configurable: true })
const { Input, mouseTurn, padBinds, padTurn, stick } = await import('../client/input.ts'), { defaults, settings, sides } = await import('../client/settings.ts')

const input = new Input({} as HTMLElement); input.playing = input.locked = true
const key = (type: 'keydown' | 'keyup', code: string) => heard[type].forEach(f => f({ code, preventDefault() {} })), down = (c: string) => key('keydown', c), up = (c: string) => key('keyup', c), tap = (c: string) => { down(c); const k = input.keys(true); up(c); return k }
const mouse = (type: 'mousedown' | 'mouseup', button = 2) => heard[type].forEach(f => f({ button, preventDefault() {} }))
/** A controller with these buttons down and its sticks here. */
const pad = (on: number[] = [], axes = [0, 0, 0, 0]) => { pads = [{ connected: true, timestamp: 1, id: 'pad', axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: on.includes(i), value: +on.includes(i) })) }]; input.poll(1 / 60); return input.keys(true) }
const A_LT = 6, A_RT = 7, A_B = 1, A_L3 = 10, FORWARD = [0, -1, 0, 0]
beforeEach(() => { Object.assign(settings, defaults, { keys: { ...defaults.keys } }); input.body = { ads: 0, zoom: 1, sliding: false, grounded: true, speed: 0, slides: true, carry: false }; input.picking = false; pads = []; input.poll(0); input.keys(false); for (const c of ['KeyW', 'KeyC', 'ShiftLeft', 'KeyQ', 'KeyZ']) up(c); mouse('mouseup', 1); mouse('mouseup', 2); input.using = 'mouse' })

test('aiming is held, or switched on and off, by mouse and by trigger', () => {
  mouse('mousedown'); expect(input.keys(true) & K.ADS).toBeTruthy(); mouse('mouseup'); expect(input.keys(true) & K.ADS).toBe(0)
  settings.aimToggle = true
  mouse('mousedown'); mouse('mouseup'); expect(input.keys(true) & K.ADS).toBeTruthy(); expect(input.keys(true) & K.ADS).toBeTruthy()
  mouse('mousedown'); expect(input.keys(true) & K.ADS).toBe(0); mouse('mouseup')
  mouse('mousedown'); mouse('mouseup'); input.keys(true); expect(tap('KeyQ') & K.ADS).toBe(0); expect(input.keys(true) & K.ADS).toBe(0)
  settings.padAimToggle = true
  expect(pad([A_LT]) & K.ADS).toBeTruthy(); expect(pad() & K.ADS).toBeTruthy(); expect(pad([A_LT]) & K.ADS).toBe(0); expect(pad() & K.ADS).toBe(0)
})
test('with the core in the hands each press of aim passes, also where aiming is switched, and the sights stay down', () => {
  settings.aimToggle = settings.padAimToggle = true
  for (let n = 0; n < 3; n++) {
    input.body.carry = true; mouse('mousedown'); expect(input.keys(true) & K.ADS).toBeTruthy()
    input.body.carry = false; expect(input.keys(true) & K.ADS).toBe(0); mouse('mouseup'); expect(input.keys(true) & K.ADS).toBe(0)
    input.body.carry = true; expect(pad([A_LT]) & K.ADS).toBeTruthy(); input.body.carry = false; expect(pad() & K.ADS).toBe(0)
  }
})
test('nobody comes back from death or a menu with the sights still up', () => {
  settings.aimToggle = true; mouse('mousedown'); mouse('mouseup'); expect(input.keys(true) & K.ADS).toBeTruthy()
  input.keys(false); expect(input.keys(true) & K.ADS).toBe(0)
})
test('crouch switches, or lasts as long as it is held', () => {
  expect(tap('KeyC') & K.CROUCH).toBeTruthy(); expect(input.keys(true) & K.CROUCH).toBeTruthy(); expect(tap('KeyC') & K.CROUCH).toBe(0)
  settings.crouchHold = true
  down('KeyC'); expect(input.keys(true) & K.CROUCH).toBeTruthy(); expect(input.keys(true) & K.CROUCH).toBeTruthy(); up('KeyC'); expect(input.keys(true) & K.CROUCH).toBe(0)
  settings.padCrouchHold = true
  expect(pad([A_B]) & K.CROUCH).toBeTruthy(); expect(pad([A_B]) & K.CROUCH).toBeTruthy(); expect(pad() & K.CROUCH).toBe(0)
})
test('sprint is held, switched, or always on, and never keeps anybody from crouching', () => {
  down('KeyW'); expect(input.keys(true) & K.SPRINT).toBe(0); down('ShiftLeft'); expect(input.keys(true) & K.SPRINT).toBeTruthy(); up('ShiftLeft'); expect(input.keys(true) & K.SPRINT).toBe(0)
  settings.sprintToggle = true; expect(tap('ShiftLeft') & K.SPRINT).toBeTruthy(); expect(input.keys(true) & K.SPRINT).toBeTruthy(); up('KeyW'); input.keys(true); down('KeyW'); expect(input.keys(true) & K.SPRINT).toBe(0)
  up('KeyW'); expect(pad([A_L3], FORWARD) & K.SPRINT).toBeTruthy(); expect(pad([], FORWARD) & K.SPRINT).toBeTruthy(); expect(pad() & K.SPRINT).toBe(0)
  settings.padAutoSprint = true; expect(pad([], FORWARD) & K.SPRINT).toBeTruthy(); pad()
  expect(pad([A_B]) & K.CROUCH).toBeTruthy(); expect(pad() & K.CROUCH).toBeTruthy(); expect(pad([], FORWARD) & K.SPRINT).toBe(0)
})
test('a run on a controller ends with aiming, a shot or standing still, and sprint gets one up', () => {
  pad([A_L3], FORWARD); expect(pad([], FORWARD) & K.SPRINT).toBeTruthy(); pad([A_LT], FORWARD); expect(pad([], FORWARD) & K.SPRINT).toBe(0)
  pad([A_L3], FORWARD); expect(pad([], FORWARD) & K.SPRINT).toBeTruthy(); pad([A_RT], FORWARD); expect(pad([], FORWARD) & K.SPRINT).toBe(0); pad()
  expect(tap('KeyC') & K.CROUCH).toBeTruthy(); down('KeyW'); down('ShiftLeft'); const k = input.keys(true); expect(k & K.CROUCH).toBe(0); expect(k & K.SPRINT).toBeTruthy(); up('KeyW'); up('ShiftLeft')
})
test('a tap of crouch in a run slides, a second one ends the slide, and below a run it crouches', () => {
  Object.assign(input.body, { speed: 7.6 }); expect(tap('KeyC') & K.CROUCH).toBeTruthy(); expect(input.keys(true) & K.CROUCH).toBeTruthy()
  Object.assign(input.body, { sliding: true, speed: 10 }); for (let n = 0; n < 30; n++) expect(input.keys(true) & K.CROUCH).toBeTruthy()
  expect(tap('KeyC') & K.CROUCH).toBe(0); expect(input.keys(true) & K.CROUCH).toBe(0)
  Object.assign(input.body, { sliding: false }); expect(input.keys(true) & K.CROUCH).toBe(0)
  // As fast as the quickest gun walks, and in a run on legs that have just slid: down, and staying there.
  for (const body of [{ speed: 5.75, slides: true }, { speed: 7.6, slides: false }]) { Object.assign(input.body, body); tap('KeyC'); for (let n = 0; n < 30; n++) expect(input.keys(true) & K.CROUCH).toBeTruthy(); expect(tap('KeyC') & K.CROUCH).toBe(0) }
})
test('a key is only waited for until somebody calls it off', () => {
  const got: string[] = []; input.catch('nade', c => got.push(c)); down('KeyG'); down('KeyH'); expect(got).toEqual(['KeyG'])
  input.catch('nade', c => got.push(c)); down('Escape'); input.catch('nade', c => got.push(c)); mouse('mousedown'); mouse('mouseup'); expect(got.splice(0)).toEqual(['KeyG', '', 'Mouse2'])
  input.catch('nade', c => got.push(c)); expect(input.uncatch()).toBeFunction(); expect(input.uncatch()).toBeUndefined(); mouse('mousedown'); mouse('mouseup'); down('KeyG'); expect(got).toEqual([]); up('KeyG'); up('KeyH'); input.keys(false)
})
test('each kind of sight has its own speed', () => {
  Object.assign(settings, { sensAds: 1, sensMid: 0.5, sensFar: 0.25, padAds: 1, padMid: 0.5, padFar: 0.25 })
  const hip = mouseTurn(100, 0, 0, 1)[0]
  for (const [zoom, k] of [[1.3, 1], [2.5, 0.5], [4.2, 0.25]] as const) { expect(mouseTurn(100, 0, 1, zoom)[0]).toBeCloseTo((hip * k) / zoom, 6); expect(padTurn(0.6, 0, 1, zoom, 1)[0]).toBeCloseTo((padTurn(0.6, 0, 0, 1, 1)[0] * k) / zoom, 6) }
  // Half way up it is already the speed of that sight, so nothing jumps on the way.
  expect(mouseTurn(100, 0, 0.5, 1 + 3.2 / 2)[0]).toBeCloseTo(hip * (1 + (0.25 / 2.6 - 1) * 0.5), 6)
})
test('dead zones count from their own edge, and southpaw changes hands', () => {
  Object.assign(settings, { dead: 0.2, deadMove: 0.1, edge: 0.8 })
  expect(stick(0.2, 0, true)).toEqual([0, 0]); expect(stick(0.1, 0, false)).toEqual([0, 0]); expect(stick(0.8, 0, false)[0]).toBeCloseTo(1, 6); expect(stick(0.8, 0, true)[0]).toBeCloseTo(1, 1); expect(stick(0.45, 0, false)[0]).toBeCloseTo(0.5, 6)
  pad([], [0, 0, 1, 0]); expect(input.mx).toBe(0); settings.southpaw = true; pad([], [0, 0, 1, 0]); expect(input.mx).toBeCloseTo(1, 6)
})
test('friends and enemies never get the same colour', () => {
  expect(sides()).toEqual(['#4db8ff', '#ff4a33']); settings.enemy = 2; expect(sides()[1]).toBe('#ffe11a'); settings.enemy = 99; expect(sides()[1]).toBe('#ff4a33')
})
test('ping: middle mouse and controller cross, two quick presses mark danger, and both can be changed', () => {
  // Default middle mouse: single press = spot (1), quick second press = danger (2).
  mouse('mousedown', 1); input.keys(true); mouse('mouseup', 1); expect(input.pinged()).toBe(1)
  mouse('mousedown', 1); input.keys(true); mouse('mouseup', 1); expect(input.pinged()).toBe(2)
  // Dead player gets nothing.
  mouse('mousedown', 1); input.keys(false); mouse('mouseup', 1); expect(input.pinged()).toBe(0)
  // Rebinding mouse/key works.
  settings.keys.ping = 'KeyZ'; tap('KeyZ'); expect(input.pinged()).toBe(1)
  // Controller cross: default D-pad left (14), changeable to right (15), down (13) or up (12, moving inspect to left).
  expect(padBinds().left).toBe('ping'); expect(padBinds().up).toBe('inspect')
  input.keys(false); pad([14]); expect(input.pinged()).toBe(1); pad([]); pad([14]); expect(input.pinged()).toBe(2); pad([])
  settings.padPing = 1; expect(padBinds().right).toBe('ping'); input.keys(false); pad([15]); expect(input.pinged()).toBe(1); pad([])
  settings.padPing = 2; expect(padBinds().down).toBe('ping'); input.keys(false); pad([13]); expect(input.pinged()).toBe(1); pad([])
  settings.padPing = 3; expect(padBinds().up).toBe('ping'); expect(padBinds().left).toBe('inspect'); input.keys(false); pad([12]); expect(input.pinged()).toBe(1); pad([])
  // While picking a class, the cross belongs to the class strip.
  input.picking = true; pad([12]); expect(input.pinged()).toBe(0); pad([])
})
