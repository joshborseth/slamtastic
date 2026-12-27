/** What keys, sticks and buttons become, with every way of holding and switching a player can choose. */
import { beforeEach, expect, test } from 'bun:test'
import * as K from '../shared/layout.ts'

type Heard = Record<string, ((e: object) => void)[]>
const heard: Heard = {}, ear = { addEventListener: (t: string, f: (e: object) => void) => { (heard[t] ??= []).push(f) } }
let pads: object[] = [], all: object[] = []
class Field {}
Object.assign(globalThis, { window: ear, document: { ...ear, pointerLockElement: null }, HTMLInputElement: Field, HTMLTextAreaElement: Field })
Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => (all.length ? all : pads) }, configurable: true })
const { buttonFor, cmPerTurn, Input, mouseTurn, padBinds, padTurn, pads: listed, rebind, sensFor, stick } = await import('../client/input.ts'), { Leaps, scale } = await import('../client/input/aim.ts'), { Trigger } = await import('../client/input/pads.ts'), { OWN_LAYOUT } = await import('../client/input/layouts.ts'), { AGAIN, ALWAYS, EITHER, HOP, LEAP, LET_GO, PRESSED, PUSHED, STAND, TWICE } = await import('../client/input/legs.ts'), { callOf } = await import('../client/hud/wheel.ts'), { defaults, settings, sides } = await import('../client/settings.ts')

const input = new Input({} as HTMLElement); input.playing = input.locked = true
const key = (type: 'keydown' | 'keyup', code: string) => heard[type].forEach(f => f({ code, preventDefault() {} })), down = (c: string) => key('keydown', c), up = (c: string) => key('keyup', c), tap = (c: string) => { down(c); const k = input.keys(true); up(c); return k }
const mouse = (type: 'mousedown' | 'mouseup', button = 2) => heard[type].forEach(f => f({ button, preventDefault() {} }))
/** A controller with these buttons down and its sticks here. */
const pad = (on: number[] = [], axes = [0, 0, 0, 0]) => { pads = [{ connected: true, timestamp: 1, id: 'pad', axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: on.includes(i), value: +on.includes(i) })) }]; input.poll(1 / 60); return input.keys(true) }
const A_LT = 6, A_RT = 7, A_B = 1, A_L3 = 10, FORWARD = [0, -1, 0, 0]
beforeEach(() => { Object.assign(settings, defaults, { keys: { ...defaults.keys }, keys2: { ...defaults.keys2 }, buttons: {}, padSprint: PRESSED }); input.body = { ads: 0, aiming: false, zoom: 1, sliding: false, grounded: true, speed: 0, slot: 0, carry: false, daze: 0 }; input.near = false; input.picking = false; pads = []; input.poll(2); input.keys(false); for (const c of ['KeyW', 'KeyC', 'ShiftLeft', 'KeyQ', 'KeyZ', 'Space']) up(c); mouse('mouseup', 0); mouse('mouseup', 1); mouse('mouseup', 2); input.using = 'mouse' })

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
  settings.sprint = PRESSED; expect(tap('ShiftLeft') & K.SPRINT).toBeTruthy(); expect(input.keys(true) & K.SPRINT).toBeTruthy(); up('KeyW'); input.keys(true); down('KeyW'); expect(input.keys(true) & K.SPRINT).toBe(0)
  up('KeyW'); expect(pad([A_L3], FORWARD) & K.SPRINT).toBeTruthy(); expect(pad([], FORWARD) & K.SPRINT).toBeTruthy(); expect(pad() & K.SPRINT).toBe(0)
  settings.padSprint = ALWAYS; expect(pad([], FORWARD) & K.SPRINT).toBeTruthy(); pad()
  expect(pad([A_B]) & K.CROUCH).toBeTruthy(); expect(pad() & K.CROUCH).toBeTruthy(); expect(pad([], FORWARD) & K.SPRINT).toBe(0)
})
test('a thumb runs as far to the side as two keys do, at full pace, and does not drop out of a run for a tremble', () => {
  settings.padSprint = ALWAYS; const at = (deg: number, tilt = 1) => { const a = (deg * Math.PI) / 180, k = pad([], [Math.sin(a) * tilt, -Math.cos(a) * tilt, 0, 0]); return { runs: !!(k & K.SPRINT), pace: Math.hypot(input.mx, input.my) } }, rest = () => { pad(); pad() }
  for (const deg of [0, 30, 45, 52]) { rest(); expect(at(deg).runs).toBe(true); rest(); expect(at(deg, 0.93)).toEqual({ runs: true, pace: expect.closeTo(1, 2) }) }
  for (const deg of [62, 80, 120]) { rest(); expect(at(deg).runs).toBe(false) } rest(); expect(at(0, 0.6)).toEqual({ runs: false, pace: expect.closeTo(0.58, 1) })
  rest(); at(50); expect(at(57).runs).toBe(true); expect(at(66).runs).toBe(false); expect(at(57).runs).toBe(false)
  // Aiming, a thumb that pushes half way still goes half as fast.
  pads = []; rest(); pad([A_LT], [0, -0.9, 0, 0]); expect(Math.hypot(input.mx, input.my)).toBeLessThan(0.95)
})
test('a run on a controller ends with aiming, a shot or standing still, and sprint gets one up', () => {
  pad([A_L3], FORWARD); expect(pad([], FORWARD) & K.SPRINT).toBeTruthy(); pad([A_LT], FORWARD); expect(pad([], FORWARD) & K.SPRINT).toBe(0)
  pad([A_L3], FORWARD); expect(pad([], FORWARD) & K.SPRINT).toBeTruthy(); pad([A_RT], FORWARD); expect(pad([], FORWARD) & K.SPRINT).toBe(0); pad()
  expect(tap('KeyC') & K.CROUCH).toBeTruthy(); down('KeyW'); down('ShiftLeft'); const k = input.keys(true); expect(k & K.CROUCH).toBe(0); expect(k & K.SPRINT).toBeTruthy(); up('KeyW'); up('ShiftLeft')
})
/** A body that slides by the rules the page knows: from a press of crouch in a run or a landing with it held, until crouch is let go after a tenth of a second or it has run its course. */
class Runner {
  keys: number[] = []; private t = 0; private was = 0; private air = false
  constructor(public speed = 8.5, public grounded = true) { this.set() }
  private set() { Object.assign(input.body, { sliding: this.t > 0, grounded: this.grounded, speed: this.speed }) }
  /** One step with what the hands do. Returns whether it is still sliding after it. */
  step() {
    const k = input.keys(true), press = k & ~this.was; this.keys.push(k); this.was = k
    if ((press & K.CROUCH || (k & K.CROUCH && this.air)) && this.grounded && this.t <= 0 && this.speed > K.RUN) this.t = K.SLIDE
    this.air = !this.grounded
    if (this.t > 0) { this.t = Math.max(0, this.t - K.DT); if (!(k & K.CROUCH) && K.SLIDE - this.t >= K.COMMIT) this.t = 0; if (k & K.JUMP) this.t = 0 }
    if (this.t <= 0 && this.grounded) this.speed = k & K.CROUCH ? 2.9 : 8.5
    this.set(); return this.t > 0
  }
  go(n: number) { let long = 0; for (let i = 0; i < n; i++) long += +this.step(); return long }
  get last() { return this.keys.at(-1)! }
}
/** Steps in a slide for hands that press crouch for so many steps, and again after so many more. */
const slide = (held: number, again = 0) => { const r = new Runner(); down('KeyW'); down('ShiftLeft'); r.go(3); down('KeyC'); let n = r.go(held); up('KeyC'); if (again) { n += r.go(again); down('KeyC'); n += r.go(2); up('KeyC') } n += r.go(50); return { n, r } }
const WHOLE = Math.round(K.SLIDE / K.DT)
test('a tap slides all the way, a second tap or letting go of a hold cancels, and one runs on', () => {
  expect(slide(3).n).toBeGreaterThanOrEqual(WHOLE - 1); expect(slide(3, 9).n).toBeWithin(10, 15); expect(slide(14).n).toBeWithin(13, 17)
  for (const { r } of [slide(3), slide(3, 9), slide(14)]) expect(r.last & (K.SPRINT | K.CROUCH)).toBe(K.SPRINT)
  // Held all the way through it one stays down, for as long as crouch is held or until it is pressed again.
  const { r } = slide(48); expect(r.last & K.CROUCH).toBeTruthy(); expect(tap('KeyC') & K.CROUCH).toBe(0)
})
test('every other way a hand may have learnt to cancel works too', () => {
  settings.slideEnd = LET_GO; expect(slide(2).n).toBeWithin(5, 9); expect(slide(20).n).toBeWithin(19, 23); expect(slide(1).n).toBeWithin(5, 9)
  settings.slideEnd = AGAIN; expect(slide(20).n).toBeGreaterThanOrEqual(WHOLE - 1); expect(slide(3, 9).n).toBeWithin(10, 15)
  // Crouch, crouch, jump: the jump is part of the cancel and does not leave the floor. Later it does.
  settings.slideEnd = HOP; let { r } = slide(3, 6); input.keys(false); r = new Runner(); down('KeyW'); down('ShiftLeft'); r.go(2)
  for (const c of ['KeyC', 'KeyC', 'Space']) { down(c); r.go(3); up(c); r.go(3) } expect(r.keys.some(k => k & K.JUMP)).toBe(false); expect(input.body.sliding).toBe(false); r.go(20); expect(r.last & K.SPRINT).toBeTruthy(); down('Space'); r.go(1); up('Space'); expect(r.last & K.JUMP).toBeTruthy()
  // Crouch, jump: the jump ends the slide on the ground, or carries it into the air.
  for (const [how, flies] of [[STAND, false], [LEAP, true]] as const) { input.keys(false); Object.assign(settings, { slideEnd: EITHER, slideJump: how }); r = new Runner(); down('KeyW'); down('ShiftLeft'); r.go(2); down('KeyC'); r.go(3); up('KeyC'); r.go(6); down('Space'); r.go(3); up('Space'); r.go(6); expect(r.keys.some(k => k & K.JUMP)).toBe(flies); expect(input.body.sliding).toBe(false) }
})
test('a press just before the floor still slides, two of them are a slide and its cancel, and right after a cancel the next one slides again', () => {
  const r = new Runner(8.5, false); down('KeyW'); down('ShiftLeft'); r.go(2); tapped('KeyC', r); r.go(6); expect(input.body.sliding).toBe(false); r.grounded = true; expect(r.go(45)).toBeGreaterThan(WHOLE - 3)
  input.keys(false); const q = new Runner(8.5, false); down('KeyW'); down('ShiftLeft'); q.go(2); tapped('KeyC', q); tapped('KeyC', q); q.grounded = true; expect(q.go(45)).toBeWithin(5, 9)
  settings.slideEnd = LET_GO; input.keys(false); const p = new Runner(); down('KeyW'); down('ShiftLeft'); p.go(2); down('KeyC'); p.go(8); up('KeyC'); p.go(12); settings.slideEnd = EITHER; tapped('KeyC', p); expect(input.body.sliding).toBe(true); expect(p.go(60)).toBeGreaterThan(WHOLE - 6)
})
const tapped = (c: string, r: Runner) => { down(c); r.go(2); up(c); r.go(2) }
test('a press of crouch as a run begins, or high up in a jump, becomes the slide it was meant to be', () => {
  // In the first steps of a run it waits until one is fast enough. Whoever aims, or does not get faster, sits down.
  const from = (aims: boolean, faster: number) => { Object.assign(input.body, { speed: 3, grounded: true, sliding: false }); input.keys(false); down('KeyW'); down('ShiftLeft'); if (aims) mouse('mousedown'); input.keys(true); down('KeyC'); let at = -1, speed = 0; for (let i = 0; i < 20; i++) { if (i === 3) up('KeyC'); input.body.speed = Math.min(8.5, 3 + i * faster); if (input.keys(true) & K.CROUCH && at < 0) { at = i; speed = input.body.speed } } if (aims) mouse('mouseup'); up('KeyW'); up('ShiftLeft'); return { at, speed } }
  const run = from(false, 0.6); expect(run.at).toBeWithin(4, 8); expect(run.speed).toBeGreaterThan(K.RUN); expect(from(true, 0.6).at).toBe(0); expect(from(false, 0).at).toBeWithin(8, 16)
  input.keys(false); const q = new Runner(8.5, false); down('KeyW'); down('ShiftLeft'); q.go(2); tapped('KeyC', q); q.go(35); q.grounded = true; expect(q.go(3)).toBeGreaterThan(0)
})
test('crouch and jump pressed together are a jump, whichever a finger finds first', () => {
  Object.assign(input.body, { speed: 0 }); for (const gap of [0, 1, 3]) { input.keys(false); down('KeyC'); for (let n = 0; n < gap; n++) input.keys(true); down('Space'); expect(input.keys(true) & K.JUMP).toBeTruthy(); up('Space'); up('KeyC') }
})
test('below a run crouch crouches, a jump gets one up first, and landing with it held sits down', () => {
  Object.assign(input.body, { speed: 5.2 }); expect(tap('KeyC') & K.CROUCH).toBeTruthy(); for (let n = 0; n < 5; n++) input.keys(true); down('Space'); const k = input.keys(true); expect(k & (K.JUMP | K.CROUCH)).toBe(0); expect(input.keys(true) & K.JUMP).toBe(0); up('Space'); input.keys(true); expect(tap('Space') & K.JUMP).toBeTruthy()
  settings.standFirst = false; tap('KeyC'); expect(tap('Space') & K.JUMP).toBeTruthy(); expect(input.keys(true) & K.CROUCH).toBe(0)
  Object.assign(input.body, { grounded: false, speed: 3 }); down('KeyC'); for (let n = 0; n < 30; n++) expect(input.keys(true) & K.CROUCH).toBeTruthy(); input.body.grounded = true; expect(input.keys(true) & K.CROUCH).toBeTruthy(); expect(input.keys(true) & K.CROUCH).toBeTruthy(); up('KeyC')
})
test('a tactical sprint comes by itself, with a second press, or while sprint is held', () => {
  const easy = () => (input.keys(true) & K.EASY) !== 0, run = () => { const k = input.keys(true); return !!(k & K.SPRINT) && !(k & K.EASY) }
  down('KeyW'); down('ShiftLeft'); expect(run()).toBe(true); up('ShiftLeft')
  settings.tacSprint = TWICE; input.keys(false); down('ShiftLeft'); expect(easy()).toBe(true); up('ShiftLeft'); input.keys(true); down('ShiftLeft'); expect(run()).toBe(true); expect(run()).toBe(true); mouse('mousedown'); input.keys(true); mouse('mouseup'); expect(easy()).toBe(true); up('ShiftLeft')
  settings.sprint = ALWAYS; input.keys(false); expect(easy()).toBe(true); tap('ShiftLeft'); expect(run()).toBe(true); up('KeyW'); input.keys(true); down('KeyW'); expect(easy()).toBe(true)
  settings.tacSprint = PUSHED; input.keys(false); expect(easy()).toBe(true); down('ShiftLeft'); expect(run()).toBe(true); up('ShiftLeft'); expect(easy()).toBe(true); up('KeyW')
})
test('two keys do the same, a wheel is a key, and each gun has one of its own', () => {
  settings.keys2.melee = 'KeyX'; expect(tap('KeyX') & K.MELEE).toBeTruthy(); expect(tap('KeyV') & K.MELEE).toBeTruthy()
  expect(tap('Digit1') & K.SWAP).toBe(0); expect(tap('Digit2') & K.SWAP).toBeTruthy(); input.body.slot = 1; expect(tap('Digit1') & K.SWAP).toBeTruthy(); expect(tap('Digit2') & K.SWAP).toBe(0)
  const wheel = (y: number) => heard.wheel.forEach(f => f({ deltaY: y, preventDefault() {} })); wheel(1); expect(input.keys(true) & K.SWAP).toBeTruthy(); wheel(1); expect(input.keys(true) & K.SWAP).toBe(0); expect(input.keys(true)).toBe(0)
})
test('a short press marks, two mark danger, and a hold opens the wheel of calls, which the hand turns instead of the view', () => {
  tap('KeyZ'); input.keys(true); expect(input.pinged()).toBe(1); expect(input.pinged()).toBe(0); tap('KeyZ'); expect(input.pinged()).toBe(2)
  for (let n = 0; n < 30; n++) input.keys(true); const move = (movementX: number, movementY: number) => heard.mousemove.forEach(f => f({ movementX, movementY })), hold = () => { for (let n = 0; n < 14; n++) input.keys(true) }
  down('KeyZ'); input.keys(true); expect(input.wheel).toBeNull(); hold(); const y = input.yaw; move(200, 0); expect(input.wheel!.x).toBeCloseTo(1, 5); expect(input.yaw).toBe(y); up('KeyZ'); input.keys(true); expect(input.wheel).toBeNull(); expect(input.called()!.x).toBeCloseTo(1, 5); expect(input.called()).toBeNull(); expect(input.pinged()).toBe(0); move(20, 0); expect(input.yaw).not.toBe(y)
  for (let n = 0; n < 30; n++) pad([14]); pad([14], [0, 0, 0, -1]); expect(input.wheel!.y).toBe(1); pad(); expect(callOf(0, input.called()!.y)).toBe(1)
})
test('a press asks for a step at once, walking does not', () => {
  down('KeyW'); expect(input.urgent).toBe(false); mouse('mousedown', 0); expect(input.urgent).toBe(true); input.keys(true); expect(input.urgent).toBe(false); mouse('mouseup', 0); up('KeyW')
  pad([]); pads = [{ ...pads[0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === 7, value: +(i === 7) })) }]; input.poll(1 / 60); expect(input.urgent).toBe(true); expect(input.keys(true) & K.FIRE).toBeTruthy(); pad()
})
test('triggers count from their own point, and quick ones let go early', () => {
  const t = new Trigger(); expect([0.1, 0.3, 0.25, 0.1].map(v => t.read(v, 0.2, false))).toEqual([false, true, true, false])
  expect([0, 0.3, 0.9, 0.95, 0.8, 0.75, 0.9, 1, 0.1].map(v => t.read(v, 0.2, true))).toEqual([false, true, true, true, false, false, true, true, false])
})
test('every button can do something else, and nothing gets lost on the way', () => {
  rebind('b', 'melee'); expect(settings.layout).toBe(OWN_LAYOUT); expect(padBinds()).toMatchObject({ b: 'melee', r3: 'crouch', a: 'jump' }); rebind('r3', null); expect(padBinds().r3).toBeUndefined()
  settings.flip = true; expect(padBinds().rb).toBe('fire'); rebind('rb', 'ping'); expect(padBinds().rb).toBe('ping'); expect(padBinds().left).toBe('fire')
  // A paddle that sends something of its own stands behind the home button.
  settings.flip = false; rebind('e2', 'jump'); const on = [18]; pads = [{ connected: true, timestamp: 1, id: 'pad', axes: [0, 0, 0, 0], buttons: Array.from({ length: 22 }, (_, i) => ({ pressed: on.includes(i), value: +on.includes(i) })) }]; input.poll(1 / 60); expect(input.keys(true) & K.JUMP).toBeTruthy(); pad()
})
test('no flick is ever swallowed, however fast it gets, but a leap out of stillness is', () => {
  const l = new Leaps(), at = (n: number) => n * 8.3; expect([40, 300, 900, 2100, 3400, 2600, 700].map((x, n) => l.absurd(x, 0, at(n)))).toEqual(Array(7).fill(false))
  expect(l.absurd(2, 0, at(20))).toBe(false); expect(l.absurd(-1900, 0, at(21))).toBe(true); expect(l.absurd(3, 0, at(22))).toBe(false)
})
test('the controller in the hands stays the one that counts, whatever trembles beside it', () => {
  const one = (index: number, timestamp: number, pressed: number[] = [], axes = [0, 0, 0, 0]) => ({ connected: true, index, timestamp, mapping: 'standard', id: `${index}`, axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: +pressed.includes(i) })) }), first = (...l: object[]) => { all = l; return listed()[0]?.id }
  expect(first(one(0, 1), one(1, 2, [0]))).toBe('1'); for (let n = 3; n < 9; n++) expect(first(one(0, n, [], [0.1, 0, 0, 0]), one(1, 2))).toBe('1')
  expect(first(one(0, 9, [3]), one(1, 2, [0]))).toBe('1'); expect(first(one(0, 9, [3]), one(1, 2))).toBe('0'); expect(first(one(1, 2))).toBe('1'); all = []
})
test('a stun slows the hand down', () => {
  const move = () => { const y = input.yaw; heard.mousemove.forEach(f => f({ movementX: 40, movementY: 0 })); return Math.abs(input.yaw - y) }; const free = move(); input.body.daze = 1; expect(move() / free).toBeCloseTo(0.45, 5)
})
test('the bumpers throw, and the reload button does what there is to do here', () => {
  expect(tap('KeyF')).toBe(K.TAC); expect(tap('KeyG')).toBe(K.NADE)
  expect(pad([4])).toBe(K.TAC); expect(pad([5])).toBe(K.NADE); pad(); settings.layout = 2; expect(pad([0])).toBe(K.TAC); expect(pad([4])).toBe(K.JUMP); pad()
  expect(buttonFor('use')).toBe('x'); expect(pad([2]) & K.RELOAD).toBeTruthy(); pad(); input.near = true; expect(pad([2]) & (K.USE | K.RELOAD)).toBe(0); expect(pad() & K.RELOAD).toBeTruthy(); for (let n = 0; n < 9; n++) expect(pad([2])).toBe(0); expect(pad([2])).toBe(K.USE); expect(input.used()).toBe(true); expect(pad([2])).toBe(K.USE); expect(input.used()).toBe(false); expect(pad()).toBe(0); settings.useFirst = true; expect(pad([2])).toBe(K.USE); expect(input.used()).toBe(true); expect(pad()).toBe(0)
})
test('a key is only waited for until somebody calls it off', () => {
  const got: string[] = []; input.catch('nade', c => got.push(c)); down('KeyG'); down('KeyH'); expect(got).toEqual(['KeyG'])
  input.catch('nade', c => got.push(c)); down('Escape'); input.catch('nade', c => got.push(c)); mouse('mousedown'); mouse('mouseup'); expect(got.splice(0)).toEqual(['KeyG', '', 'Mouse2'])
  input.catch('nade', c => got.push(c)); expect(input.uncatch()).toBeFunction(); expect(input.uncatch()).toBeUndefined(); mouse('mousedown'); mouse('mouseup'); down('KeyG'); expect(got).toEqual([]); up('KeyG'); up('KeyH'); input.keys(false)
})
test('each kind of sight has its own speed', () => {
  Object.assign(settings, { sensAds: 1, sensMid: 0.5, sensFar: 0.25, padAds: 1, padMid: 0.5, padFar: 0.25, coef: 0 })
  const hip = mouseTurn(100, 0, 0, 1)[0]
  for (const [zoom, k] of [[1.3, 1], [2.5, 0.5], [4.2, 0.25]] as const) { expect(mouseTurn(100, 0, 1, zoom)[0]).toBeCloseTo((hip * k) / zoom, 6); expect(padTurn(0.6, 0, 1, zoom, 1)[0]).toBeCloseTo((padTurn(0.6, 0, 0, 1, 1)[0] * k) / zoom, 6) }
  // Half way up it is half way there, at once it is all of it from the first moment, and later none of it until the end.
  expect(mouseTurn(100, 0, 0.5, 4.2)[0]).toBeCloseTo(hip * (1 + (0.25 / 4.2 - 1) * 0.5), 6)
  settings.adsTiming = 1; expect(mouseTurn(100, 0, 0.1, 4.2)[0]).toBeCloseTo((hip * 0.25) / 4.2, 6); expect(mouseTurn(100, 0, 0.9, 4.2, false)[0]).toBeCloseTo(hip, 9); settings.adsTiming = 2; expect(mouseTurn(100, 0, 0.9, 4.2)[0]).toBeCloseTo(hip, 9)
  settings.relative = false; expect(mouseTurn(100, 0, 1, 1.3)[0]).toBeCloseTo(hip, 9)
})
test('a move of the mouse reaches the same place on the screen with and without a sight', () => {
  // Where the speed is made the same at the edge of a wide screen, the turn to that edge takes the same move.
  const W = 16 / 9, RAD = Math.PI / 180, edge = (across: number, zoom: number) => Math.atan(Math.tan((across * RAD) / 2) / zoom)
  for (const across of [80, 100, 120]) for (const zoom of [1.3, 4.2]) expect(scale(zoom, W, across)).toBeCloseTo(edge(across, zoom) / edge(across, 1), 9)
  expect(scale(2, 0, 100)).toBe(0.5); expect(scale(2, 0.01, 100)).toBeCloseTo(0.5, 3)
  settings.dpi = 800; for (const cm of [20, 34.5, 60]) expect(cmPerTurn(sensFor(cm))).toBeCloseTo(cm, 9); expect(cmPerTurn(4, 800)).toBeCloseTo(12.99, 2)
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
  mouse('mousedown', 1); input.keys(true); mouse('mouseup', 1); input.keys(true); expect(input.pinged()).toBe(1)
  mouse('mousedown', 1); input.keys(true); mouse('mouseup', 1); expect(input.pinged()).toBe(2)
  // Dead player gets nothing.
  mouse('mousedown', 1); input.keys(false); mouse('mouseup', 1); expect(input.pinged()).toBe(0)
  // Rebinding mouse/key works.
  settings.keys.ping = 'KeyX'; tap('KeyX'); input.keys(true); expect(input.pinged()).toBe(1)
  // The controller has it on the cross.
  input.keys(false); pad([14]); pad([]); expect(input.pinged()).toBe(1); pad([14]); expect(input.pinged()).toBe(2); pad([]); rebind('down', 'ping'); input.keys(false); pad([13]); pad([]); expect(input.pinged()).toBe(1)
  // While picking a class, the cross belongs to the class strip.
  input.picking = true; pad([12]); expect(input.pinged()).toBe(0); pad([])
})
test('behind the loading screen no controller trembles', () => {
  const felt: object[] = []; settings.rumble = 1; pad([12]); Object.assign(pads[0], { vibrationActuator: { playEffect: (_: string, o: object) => { felt.push(o); return Promise.resolve() } } }); expect(input.using).toBe('pad')
  input.numb = true; input.shake(1, 1, 200, 2); expect(felt.length).toBe(0)
  input.numb = false; input.shake(1, 1, 200, 2); expect(felt.length).toBe(1); pad([])
})
