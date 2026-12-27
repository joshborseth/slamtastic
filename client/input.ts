/** Mouse, keyboard and controller, turned into the same few keys the rules know. */
import * as K from '../shared/layout.ts'
import { Leaps, mouseTurn, padTurn, stick } from './input/aim.ts'
import { Caller } from './input/call.ts'
import { ALWAYS, Legs, type Press } from './input/legs.ts'
import { dropLock, grab, lockedElement } from './input/lock.ts'
import { EXTRA, ORDER, type PadButton } from './input/layouts.ts'
import { hands, menuButton, padBinds, pads, PadState } from './input/pads.ts'
import { ACTIONS, settings, ways, type Action } from './settings.ts'

export { bend, cmPerTurn, mouseTurn, padTurn, sensFor, stick } from './input/aim.ts'
export { dropLock, grab, lockedElement, rawOn } from './input/lock.ts'
export type { PadButton } from './input/layouts.ts'
export { buttonFor, hands, padBinds, pads, rebind } from './input/pads.ts'

const ALL = [...ORDER, ...EXTRA], CROSS = new Set<PadButton>(['up', 'down', 'left', 'right'])
/** What skips a film, and what cannot wait for the next step of the rules. */
const SKIP: Action[] = ['jump', 'use', 'fire'], AT_ONCE = new Set<Action>(['fire', 'jump', 'crouch', 'ads', 'melee', 'nade', 'tac', 'swap', 'first', 'second'])
const BLOCK = new Set(['Tab', 'Space', 'F1', 'F3', 'F5', 'F6', 'F7', 'Slash', 'Quote', 'Backspace', 'AltLeft', 'AltRight', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'])
export const keyName = (c: string) => ({ Mouse0: 'Left mouse', Mouse1: 'Middle mouse', Mouse2: 'Right mouse', Mouse3: 'Mouse 4', Mouse4: 'Mouse 5', Space: 'Space', ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift', ControlLeft: 'Left Ctrl', ControlRight: 'Right Ctrl', AltLeft: 'Left Alt', AltRight: 'Right Alt', WheelUp: 'Wheel up', WheelDown: 'Wheel down' })[c] ?? c.replace(/^(Key|Digit|Arrow)/, '')
/** How long the reload button is held until it means to use something, in steps, and how often a controller is looked at between two frames, in ms. */
const USES = 9, GLANCE = 4
/** What outlives loading the page again, but not the tab. A private window may refuse. */
const HAND = 'slam-hand', recall = (k: string) => { try { return sessionStorage.getItem(k) } catch { return null } }, keep = (k: string, x: string) => { try { sessionStorage.setItem(k, x) } catch { /* As above. */ } }

export type Help = (yaw: number, pitch: number, busy: number, dt: number) => readonly [number, number, number]
export class Input {
  yaw = 0; pitch = 0
  /** Which one was played with last. Ranked can hold it to one of them. A page that is loaded again goes on with what it had. */
  using: 'pad' | 'mouse' = recall(HAND) === 'pad' ? 'pad' : 'mouse'
  only: 'pad' | 'mouse' | null = null
  playing = false
  locked = false
  /** What our own body does, by the last step: how far aimed in and whether that is what the hands want, how much closer the sights bring things once they are up, what the legs do, which gun is out, whether the core is in the hands, and how much of a stun is left. */
  body = { ads: 0, aiming: false, zoom: 1, sliding: false, grounded: true, speed: 0, slot: 0, carry: false, daze: 0 }
  help: Help | null = null
  /** Something here wants the use button, so the reload button does that instead. */
  near = false
  /** The cross picks a class right now, and does nothing else. */
  picking = false
  /** A press that the next step of the rules should not have to wait for, and when the first of them came. */
  urgent = false; private since = 0; private heard = 0
  private held = new Set<string>(); private tapped = new Set<string>(); private state = new PadState(); private pad: PadState | null = null; private was: boolean[] = []; private legs = new Legs(); private caller = new Caller(); private leaps = new Leaps()
  /** The thumb pushes forward far enough to run. */
  private ahead = false
  private aimed = false; private holding = 0; private spun = -1e9
  /** How far the mouse went lately. A desk that trembles does not count as a hand on it. */
  private moved = 0; private get mousing() { return this.moved > 3 }
  private wake = new Set<(b: PadButton, repeat: boolean) => void>(); private repeat: Partial<Record<string, number>> = {}
  private caught: { what: string; f: (code: string) => void; pad: boolean } | null = null
  mx = 0; my = 0; private skip = false; private look = false; private asked = false; private watchStep = 0; private watchView = false
  onMenu = () => {}
  onChange = () => {}
  /** Somebody tries the one that is not for this match. */
  onBarred = () => {}

  constructor(private target: HTMLElement) {
    window.addEventListener('keydown', e => {
      if (this.caught) { if (this.caught.pad && e.code !== 'Escape') return; e.preventDefault(); this.uncatch()!(e.code === 'Escape' ? '' : e.code); return }
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement
      if (this.playing && !typing) {
        if (BLOCK.has(e.code) || (e.ctrlKey && !['KeyC', 'KeyV'].includes(e.code)) || e.altKey) e.preventDefault()
        if (e.code === 'Escape') { e.preventDefault(); if (this.locked) this.unlock(); else this.onMenu(); return }
        if (!e.repeat) { this.down(e.code, e.timeStamp); this.use('mouse') }
      }
    })
    window.addEventListener('keyup', e => { this.held.delete(e.code); if (this.playing && ['AltLeft', 'F10'].includes(e.code)) e.preventDefault() })
    window.addEventListener('mousedown', e => {
      if (this.caught) { const pad = this.caught.pad; if (!pad) e.preventDefault(); this.uncatch()!(pad ? '' : `Mouse${e.button}`); return }
      if (!this.playing) return
      if (e.button > 0) e.preventDefault()
      if (this.locked) { this.down(`Mouse${e.button}`, e.timeStamp); this.use('mouse') } else if (e.target === this.target) this.lock()
    })
    window.addEventListener('mouseup', e => { this.held.delete(`Mouse${e.button}`); if (this.playing && e.button > 2) e.preventDefault() })
    window.addEventListener('auxclick', e => { if (this.playing) e.preventDefault() })
    window.addEventListener('contextmenu', e => { if (this.playing || this.caught) e.preventDefault() })
    window.addEventListener('wheel', e => {
      if (this.caught && !this.caught.pad) { e.preventDefault(); this.uncatch()!(e.deltaY < 0 ? 'WheelUp' : 'WheelDown'); return }
      if (!this.playing) return
      e.preventDefault(); const now = performance.now(), code = e.deltaY < 0 ? 'WheelUp' : 'WheelDown'
      // One turn of a loose wheel is one press.
      if (now - this.spun > 160) { this.press(code, e.timeStamp); this.watchStep = e.deltaY > 0 ? 1 : -1 } this.spun = now
    }, { passive: false })
    window.addEventListener('mousemove', e => {
      if (!this.locked || !this.playing || this.only === 'pad') return
      if (this.leaps.absurd(e.movementX, e.movementY, performance.now())) return
      this.moved = Math.min(30, this.moved + Math.abs(e.movementX) + Math.abs(e.movementY)); if (this.mousing) this.use('mouse')
      if (this.caller.wheel) { this.caller.mouse(e.movementX, e.movementY); return }
      const [y, p] = mouseTurn(e.movementX, e.movementY, this.body.ads, this.body.zoom, this.body.aiming), k = this.steady; this.turn(y * k, p * k)
    })
    const onLock = () => { this.locked = lockedElement() === this.target; this.held.clear(); if (!this.locked && this.playing && this.using === 'mouse') this.onMenu() }
    document.addEventListener('pointerlockchange', onLock)
    document.addEventListener('webkitpointerlockchange', onLock)
    window.addEventListener('blur', () => this.held.clear())
    window.addEventListener('beforeunload', e => { if (this.playing) e.preventDefault() })
    // A quick press between two slow frames counts as well.
    setInterval(() => { if (this.playing && this.pad && !document.hidden) this.read() }, GLANCE)
  }
  private is = (a: Action, code: string) => !!code && (settings.keys[a] === code || settings.keys2[a] === code)
  private down(code: string, at: number) { this.held.add(code); this.press(code, at) }
  private press(code: string, at: number) {
    this.tapped.add(code)
    for (const a of Object.keys(ACTIONS) as Action[]) if (this.is(a, code)) this.now(a, at)
    if (this.is('fire', code) || code === 'ArrowRight' || code === 'KeyD') this.watchStep = 1
    else if (this.is('ads', code) || code === 'ArrowLeft' || code === 'KeyA') this.watchStep = -1
    if (this.is('jump', code) || this.is('crouch', code) || code === 'KeyV') this.watchView = true
  }
  /** Somebody asked for `a` just now. */
  private now(a: Action, at = performance.now()) { if (SKIP.includes(a)) this.skip = true; if (AT_ONCE.has(a) && !this.urgent) { this.urgent = true; this.since = at } }
  /** Once after a step that has heard such a press: when it was made, else 0. */
  answered() { const h = this.heard; this.heard = 0; return h }
  /** True once after a press of what skips a film: jump, use, fire. */
  took() { const s = this.skip; this.skip = false; return s }
  /** Spectating controls since the last check: step (-1 prev, +1 next) and view toggle (1st/3rd person). */
  watch() { const out = { step: this.watchStep, view: this.watchView }; this.watchStep = 0; this.watchView = false; return out }
  /** True once after a press of use. */
  used() { const a = this.asked; this.asked = false; return a }
  /** True once after a press to look the gun over. */
  peeked() { const p = this.look; this.look = false; return p }
  /** 0 none, 1 mark spot, 2 mark danger (two quick presses). */
  pinged() { return this.caller.pinged() }
  /** Where the wheel of calls points while it is open, and once where it pointed when it was let go. */
  get wheel() { return this.caller.wheel }
  called() { return this.caller.called() }
  private use(u: 'pad' | 'mouse') { if (this.only && this.only !== u) { if (this.playing) this.onBarred() } else this.take(u) }
  /** From now on they play with this. A mouse in the menus does not say so: many use one there and a controller in the match. */
  take(u: 'pad' | 'mouse') { if (this.using === u) return; this.using = u; keep(HAND, u); this.onChange() }
  /** A match that is played with one of them only. */
  hold(only: 'pad' | 'mouse' | null) { this.only = only; if (only) this.take(only) }
  turn(y: number, p: number) { this.yaw = ((this.yaw + y + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch + p)) }
  face(yaw: number, pitch = 0) { this.yaw = yaw; this.pitch = pitch }
  /** Takes the pointer, and in full screen also the keys a browser would act on. */
  lock() {
    if (this.only === 'pad') return this.use('mouse')
    if (lockedElement()) return
    grab(this.target)
    try { void (navigator as { keyboard?: { lock(k?: string[]): Promise<void> } }).keyboard?.lock?.(['Escape', 'Tab', 'KeyW', 'KeyT', 'KeyN', 'ControlLeft', 'AltLeft', 'MetaLeft']).catch(() => {}) } catch {}
  }
  unlock() { dropLock() }
  /** The next key or button of the mouse goes to `f` instead of the game, and is meant for `what`. Escape gives it nothing. */
  catch(what: string, f: (code: string) => void) { this.caught = { what, f, pad: false } }
  /** The same for the next button of the controller. The one that opens the menu is not to be had. */
  catchPad(what: string, f: (b: string) => void) { this.caught = { what, f, pad: true } }
  get wanted() { return this.caught?.what }
  /** Ends the waiting for a key. Returns who waited, if anybody did. */
  uncatch() { const f = this.caught?.f; this.caught = null; return f }
  onPad(f: (b: PadButton, repeat: boolean) => void) { this.wake.add(f) }
  get padName() { return this.pad?.id ?? '' }
  private on(a: Action) { return this.only !== 'pad' && (this.held.has(settings.keys[a]) || this.held.has(settings.keys2[a])) }
  /** Pressed since the last step, even if it is up again by now. */
  private hit(a: Action) { return (this.only !== 'pad' && (this.tapped.has(settings.keys[a]) || this.tapped.has(settings.keys2[a]))) || this.tapped.has(`pad:${a}`) }
  private padDown(a: Action) { if (!this.pad || this.only === 'mouse') return false; const l = padBinds(); return ALL.some((b, i) => l[b] === a && this.pad!.b[i]) }
  /** Down in any way. */
  private any(a: Action) { return this.on(a) || this.padDown(a) || this.hit(a) }
  private button(a: Action): Press { return { hit: this.hit(a), hold: this.on(a) || this.padDown(a) } }
  /** How much of a turn is left to somebody who is stunned. */
  private get steady() { return 1 - 0.55 * this.body.daze }
  get scores() { return this.playing && (this.on('scores') || this.padDown('scores')) }
  get map() { return this.playing && (this.on('map') || this.padDown('map')) }

  /** Reads the controller. What has been pressed since the last look waits for the next step. */
  private read() {
    const g = pads()[0]; this.was = this.pad?.b ?? []; this.pad = g ? this.state.read(g) : null
    if (!this.pad) return
    const p = this.pad, live = p.b.some((x, i) => x && !this.was[i]) || (!this.mousing && p.axes.slice(0, 4).some(x => Math.abs(x) > 0.35))
    if (live) this.use('pad')
    if (!this.playing || this.only === 'mouse') { this.fresh = p.b.map((x, i) => x && !this.was[i]); return }
    const l = padBinds()
    this.fresh = ALL.map((b, i) => {
      if (!p.b[i] || this.was[i]) return this.fresh[i] ?? false
      // While a class is being picked the cross belongs to that.
      if (this.picking && CROSS.has(b)) return true
      const a = l[b]; if (a) { this.tapped.add(`pad:${a}`); this.now(a) } if (b === 'a') this.skip = true
      if (b === 'rb' || b === 'a' || b === 'right') this.watchStep = 1
      else if (b === 'lb' || b === 'left') this.watchStep = -1
      else if (b === 'y' || b === 'r3') this.watchView = true
      return true
    })
  }
  /** Buttons that went down since the last frame. */
  private fresh: boolean[] = []
  /** Turns the view with keys: slowly at first, for a small correction, and slowly down the sights. */
  private keyed(dt: number) {
    const x = +this.on('lookRight') - +this.on('lookLeft'), y = +this.on('lookUp') - +this.on('lookDown'); if (!this.playing || (!x && !y)) { this.keyFor = 0; return }
    // The wheel of calls takes them as it takes a stick, and keeps what was chosen last.
    if (this.caller.wheel) return this.caller.stick(x, -y, performance.now())
    this.keyFor += dt; const k = (settings.keyLook * Math.PI / 180) * dt * (0.08 + 0.92 * Math.min(1, this.keyFor / 0.45) ** 1.5) * (this.body.aiming ? 0.45 : 1) * this.steady; this.turn(-x * k, y * k * 0.7 * (settings.invert ? -1 : 1))
  }
  private keyFor = 0
  /** Once a frame: reads the controller, and turns the view with it. */
  poll(dt: number) {
    this.moved *= Math.exp(-dt * 4); this.read(); this.keyed(dt)
    const p = this.pad, fresh = this.fresh; this.fresh = []
    if (!p) return
    if (this.caught?.pad) { const i = fresh.indexOf(true); if (i >= 0) { this.uncatch()!(ALL[i] === 'start' ? '' : ALL[i]); return } }
    // Menus: buttons, and the left stick as arrows, repeating while held.
    const now = performance.now(), menu = !this.playing, [ax, ay] = !menu ? [0, 0] : settings.oneStick ? hands(p.axes, true).slice(2) : p.axes
    const dirs: [string, boolean][] = [['left', p.b[14] || ax < -0.55], ['right', p.b[15] || ax > 0.55], ['up', p.b[12] || ay < -0.55], ['down', p.b[13] || ay > 0.55]]
    ORDER.forEach((b, i) => { if (i < 12 && fresh[i]) for (const f of this.wake) f(menu ? menuButton(b) : b, false) })
    for (const [d, down] of dirs) {
      if (!down) { delete this.repeat[d]; continue }
      const at = this.repeat[d]
      if (at === undefined || now > at) { this.repeat[d] = now + (at === undefined ? 380 : 95); for (const f of this.wake) f(d as PadButton, at !== undefined) }
    }
    // Deleting and moving along a line of text go on while held, too.
    if (!this.playing) for (const [b, i] of [['x', 2], ['lb', 4], ['rb', 5]] as const) {
      if (!p.b[i]) delete this.repeat[b]
      else if ((this.repeat[b] ??= now + 420) < now) { this.repeat[b] = now + 70; for (const f of this.wake) f(b, true) }
    }
    if (!this.playing || this.only === 'mouse') return
    const [mx, my, tx0, ty0] = hands(p.axes, this.body.aiming)
    // While the wheel of calls is open the stick turns that, and the view stands still.
    if (this.caller.wheel) { if (this.using === 'pad') this.caller.stick(tx0, ty0, now); return }
    const [rx, ry] = stick(tx0, ty0, true), [lx, ly] = stick(mx, my, false)
    let slow = 1, y = 0, x = 0
    // Help is for a thumb. Whoever looks with the mouse has none, whatever the other hand holds.
    if (settings.assist && this.help && this.using === 'pad' && !this.mousing) [slow, y, x] = this.help(this.yaw, this.pitch, Math.min(1, Math.hypot(rx, ry) * 1.4 + Math.hypot(lx, ly) * 0.8), dt)
    const [ty, tx] = padTurn(tx0, ty0, this.body.ads, this.body.zoom, dt, slow * this.steady, this.body.aiming)
    this.turn(ty + y, tx + x)
  }
  /** Once a step of the rules: which keys are down. */
  keys(alive: boolean): number {
    let k = 0
    const pad = this.pad && this.only !== 'mouse' ? this.pad : null, [handX, handY] = hands(pad?.axes ?? [], this.body.aiming), [lx, ly] = stick(handX, handY, false), kx = +this.on('right') - +this.on('left'), ky = +this.on('forward') - +this.on('back')
    this.mx = kx || lx; this.my = ky || -ly; if (this.urgent) this.heard = this.since; this.urgent = false
    if (!this.playing || !alive) { this.mx = this.my = 0; this.tapped.clear(); this.legs.still(); this.caller.still(); this.aimed = this.ahead = false; this.holding = 0; return 0 }
    this.watchStep = 0; this.watchView = false
    if (this.hit('inspect')) this.look = true
    this.caller.step(this.button('ping'))
    if (this.any('fire')) k |= K.FIRE
    if (this.any('melee')) k |= K.MELEE
    if (this.any('nade')) k |= K.NADE
    if (this.any('tac')) k |= K.TAC
    if (this.any('swap') || (!this.picking && (this.hit('first') && this.body.slot || this.hit('second') && !this.body.slot))) k |= K.SWAP
    k |= this.reload()

    // Aiming, held or switched. A run or another gun takes the sights down.
    if (this.body.carry) this.aimed = false
    else if (this.hit('ads') && (this.tapped.has('pad:ads') ? settings.padAimToggle : settings.aimToggle)) this.aimed = !this.aimed
    else if (this.hit('sprint') || k & K.SWAP) this.aimed = false
    // With the core in the hands there is nothing to aim: each press of the same key is a pass.
    if (this.aimed || (this.body.carry && this.any('ads')) || (!settings.aimToggle && this.on('ads')) || (!settings.padAimToggle && this.padDown('ads'))) k |= K.ADS

    const thumb = this.using === 'pad'
    const tilt = Math.hypot(this.mx, this.my), busy = (k & (K.ADS | K.FIRE)) !== 0
    // A thumb runs as far to the side as two keys do and a little further, and a run it is in it does not lose for a tremble.
    this.ahead = thumb ? tilt > (settings.padSprint === ALWAYS ? 0.8 : 0.6) - (this.ahead ? 0.08 : 0) && this.my > Math.max(0.42, tilt * (this.ahead ? 0.5 : 0.57)) : this.my > 0
    k |= this.legs.step(this.button('crouch'), this.button('jump'), this.button('sprint'), this.ahead, busy, ways(thumb), this.body)
    // Whoever runs runs, however far the thumb pushes.
    if (thumb && k & K.SPRINT && !busy && this.ahead) { this.mx /= tilt; this.my /= tilt }
    this.tapped.clear(); this.body.aiming = (k & K.ADS) !== 0
    return k
  }
  /** A press of use. Where one press is enough, it holds itself until the next one or a step. */
  private ask() { this.asked = true; this.working = settings.useToggle && !this.working }
  private working = false
  /** Reload and use. On a controller they share a button: where there is something to do a press reloads and a hold does it, or the other way round. */
  private reload() {
    const key = this.on('reload') || (this.only !== 'pad' && (this.tapped.has(settings.keys.reload) || this.tapped.has(settings.keys2.reload))), hold = this.padDown('reload'), hit = this.tapped.has('pad:reload'), was = this.holding
    if (!this.near || this.mx || this.my) this.working = false
    if (this.hit('use')) this.ask()
    let k = (key ? K.RELOAD : 0) | (this.any('use') || this.working ? K.USE : 0)
    if (!this.near) { this.holding = 0; return hold || hit ? k | K.RELOAD : k }
    this.holding = hold ? was + 1 : 0
    if (settings.useFirst ? hold || hit : this.holding > USES) { k |= K.USE; if (settings.useFirst ? hit : this.holding === USES + 1) this.ask() }
    else if (!settings.useFirst && !hold && (hit || (was > 0 && was <= USES))) k |= K.RELOAD
    return k
  }
  /** The controller trembles. Rank 0 is for what goes on and on and waits for its turn, and nothing weak cuts something strong short. */
  shake(strong: number, weak: number, ms: number, rank = 1) {
    if (this.numb || !settings.rumble || this.using !== 'pad') return
    strong *= settings.rumble; weak *= settings.rumble
    const now = performance.now(), force = strong + weak * 0.5
    if (now < this.trembles.until && (rank === 0 || force < this.trembles.force * 0.7)) return
    this.trembles = { until: now + ms * (rank ? 0.8 : 0.9), force }
    for (const g of pads().slice(0, 1)) {
      const ext = g as Gamepad & { vibrationActuator?: { playEffect?(t: string, o: object): Promise<unknown> }; hapticActuators?: readonly { pulse?(v: number, ms: number): Promise<unknown> | unknown }[] }
      try {
        if (typeof ext.vibrationActuator?.playEffect === 'function') void Promise.resolve(ext.vibrationActuator.playEffect('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, weak) })).catch(() => {})
        else if (typeof ext.hapticActuators?.[0]?.pulse === 'function') void Promise.resolve(ext.hapticActuators[0].pulse(Math.min(1, Math.max(strong, weak * 0.6)), ms)).catch(() => {})
      } catch {}
    }
  }
  /** Behind the loading screen nothing trembles. */
  numb = false
  private trembles = { until: 0, force: 0 }
}
