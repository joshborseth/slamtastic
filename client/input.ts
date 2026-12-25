/** Mouse, keyboard and controller, turned into the same few keys the rules know. */
import * as K from '../shared/layout.ts'
import { PAD_PING, SCOPES, settings, type Action } from './settings.ts'

export type PadButton = 'a' | 'b' | 'x' | 'y' | 'lb' | 'rb' | 'lt' | 'rt' | 'back' | 'start' | 'l3' | 'r3' | 'up' | 'down' | 'left' | 'right'
const ORDER: PadButton[] = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'back', 'start', 'l3', 'r3', 'up', 'down', 'left', 'right']
/** What each button does in play, for each layout. */
const LAYOUT: Partial<Record<PadButton, Action>>[] = [
  { a: 'jump', b: 'crouch', x: 'reload', y: 'swap', lb: 'nade', rb: 'use', lt: 'ads', rt: 'fire', l3: 'sprint', r3: 'melee', back: 'scores', up: 'inspect' },
  { a: 'jump', b: 'melee', x: 'reload', y: 'swap', lb: 'nade', rb: 'use', lt: 'ads', rt: 'fire', l3: 'sprint', r3: 'crouch', back: 'scores', up: 'inspect' },
  { a: 'use', b: 'crouch', x: 'reload', y: 'swap', lb: 'jump', rb: 'nade', lt: 'ads', rt: 'fire', l3: 'sprint', r3: 'melee', back: 'scores', up: 'inspect' },
  { a: 'use', b: 'melee', x: 'reload', y: 'swap', lb: 'jump', rb: 'nade', lt: 'ads', rt: 'fire', l3: 'sprint', r3: 'crouch', back: 'scores', up: 'inspect' },
]
export function padBinds() {
  const l = { ...LAYOUT[settings.layout] }, p = PAD_PING[settings.padPing] ?? 'left'
  if (l[p]) l[p === 'up' ? 'left' : 'up'] = l[p]
  l[p] = 'ping'
  return settings.flip ? { ...l, lb: l.lt, rb: l.rt, lt: l.lb, rt: l.rb } : l
}
const SKIP: Action[] = ['jump', 'use', 'fire']
const BLOCK = new Set(['Tab', 'Space', 'F1', 'F3', 'F5', 'F6', 'F7', 'Slash', 'Quote', 'Backspace', 'AltLeft', 'AltRight', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'])
export const keyName = (c: string) => ({ Mouse0: 'Left mouse', Mouse1: 'Middle mouse', Mouse2: 'Right mouse', Mouse3: 'Mouse 4', Mouse4: 'Mouse 5', Space: 'Space', ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift', ControlLeft: 'Left Ctrl', AltLeft: 'Left Alt', WheelUp: 'Wheel up', WheelDown: 'Wheel down' })[c] ?? c.replace(/^(Key|Digit|Arrow)/, '')

let rawMouse = true
/** Connected controllers, newest first. Uses Array.from so Safari/Firefox GamepadList never throws on .filter(). */
export function pads(): Gamepad[] {
  try { return Array.from(navigator.getGamepads?.() ?? []).filter((p): p is Gamepad => !!p?.connected).sort((a, b) => b.timestamp - a.timestamp) } catch { return [] }
}
/** Currently locked pointer element across standard and prefixed Safari implementations. */
export function lockedElement(): Element | null {
  const d = document as Document & { webkitPointerLockElement?: Element | null }
  return d.pointerLockElement ?? d.webkitPointerLockElement ?? null
}
/** Releases pointer lock and any held keyboard lock safely. */
export function dropLock() {
  const d = document as Document & { webkitExitPointerLock?(): void }
  try { if (lockedElement()) (d.exitPointerLock ?? d.webkitExitPointerLock)?.call(d) } catch {}
  try { (navigator as { keyboard?: { unlock?(): void } }).keyboard?.unlock?.() } catch {}
}
/** Takes the pointer. Without desktop acceleration where supported, falling back cleanly on Safari/Firefox when unadjustedMovement is rejected. */
export function grab(el: HTMLElement) {
  const t = el as HTMLElement & { requestPointerLock?(o?: object): Promise<void> | void; webkitRequestPointerLock?(): void }
  const plain = () => {
    try {
      const r = t.requestPointerLock ? t.requestPointerLock() : t.webkitRequestPointerLock?.()
      if (r && typeof (r as Promise<void>).catch === 'function') (r as Promise<void>).catch(() => {})
    } catch {}
  }
  if (!rawMouse || !t.requestPointerLock) { plain(); return }
  let retried = false
  const retry = () => { if (retried) return; retried = true; rawMouse = false; plain() }
  const onErr = () => { cleanup(); if (lockedElement() !== el) retry() }
  const onOk = () => cleanup()
  const cleanup = () => { document.removeEventListener('pointerlockerror', onErr); document.removeEventListener('pointerlockchange', onOk) }
  document.addEventListener('pointerlockerror', onErr, { once: true })
  document.addEventListener('pointerlockchange', onOk, { once: true })
  setTimeout(cleanup, 500)
  try {
    const r = t.requestPointerLock({ unadjustedMovement: true })
    if (r && typeof (r as Promise<void>).catch === 'function') (r as Promise<void>).catch(() => { cleanup(); retry() })
  } catch { cleanup(); retry() }
}
/** The speed set for a sight, by how much closer it brings things. `zoom` is what it does right now, on the way up too. */
const sight = (ads: number, zoom: number, low: number, mid: number, far: number) => { const full = 1 + (zoom - 1) / Math.max(ads, 0.01); return full < SCOPES[0] ? low : full < SCOPES[1] ? mid : far }
/** How far the view turns for a move of the mouse. `ads` is how far aimed in, `zoom` how much closer that gets. */
export function mouseTurn(x: number, y: number, ads: number, zoom: number): [number, number] {
  const near = ads > 0 ? 1 + (sight(ads, zoom, settings.sensAds, settings.sensMid, settings.sensFar) / zoom - 1) * ads : 1, k = ((0.022 * Math.PI) / 180) * settings.sens * near
  return [-x * k, -y * k * (settings.invert ? -1 : 1)]
}
/** How far it turns with the stick, for how far the stick is past its dead zone. */
export const bend = (k: number) => (settings.curve === 0 ? k : settings.curve === 1 ? k ** 2 : k < 0.5 ? 0.62 * k ** 1.25 + 0.05 * k : 0.62 * k ** 1.25 + 0.05 * k + 0.33 * ((k - 0.5) / 0.5) ** 1.6)
/** A stick as the game takes it, both ways from -1 to 1. */
export function stick(x: number, y: number, look: boolean): [number, number] {
  const l = Math.hypot(x, y), d = look ? settings.dead : settings.deadMove
  if (l <= d) return [0, 0]
  const k = Math.min(1, (l - d) / (settings.edge - d)), b = look ? bend(k) : k
  return [(x / l) * b, (y / l) * b]
}
/** How far the view turns with the stick in `dt` seconds. `slow` is what aim assist makes of it. */
export function padTurn(x: number, y: number, ads: number, zoom: number, dt: number, slow = 1): [number, number] {
  const [rx, ry] = stick(x, y, true), near = 1 + (sight(ads, zoom, settings.padAds, settings.padMid, settings.padFar) / Math.max(1, zoom) - 1) * ads
  // Toward the very edge of the stick the turn speeds up, but not while aiming.
  const edge = 1 + 0.35 * (1 - ads) * Math.max(0, (Math.hypot(rx, ry) - 0.85) / 0.15), k = (Math.PI / 180) * 40 * near * dt * slow
  return [-rx * settings.padX * k * edge, -ry * settings.padY * 0.82 * k * (settings.padInvert ? -1 : 1)]
}

/** Both sticks of a controller: the one that moves, then the one that looks. Southpaw changes hands. */
export function hands(axes: readonly number[]): [number, number, number, number] {
  const [a = 0, b = 0, c = 0, d = 0] = axes
  return settings.southpaw ? [c, d, a, b] : [a, b, c, d]
}

export type Help = (yaw: number, pitch: number, busy: number, dt: number) => readonly [number, number, number]
export class Input {
  yaw = 0; pitch = 0
  /** Which one was touched last. Ranked holds it to one of them. */
  using: 'pad' | 'mouse' = 'mouse'
  only: 'pad' | 'mouse' | null = null
  playing = false
  locked = false
  /** Set by the game each frame: how far aimed in, how strongly the gun zooms, whether the body slides or runs, whether the legs are rested enough to slide, and whether the core is in the hands. */
  body = { ads: 0, zoom: 1, sliding: false, grounded: true, speed: 0, slides: true, carry: false }
  help: Help | null = null
  /** Something here wants the use button, so the reload button does that instead. */
  near = false
  /** The cross picks a class right now, and does nothing else. */
  picking = false
  private held = new Set<string>(); private tapped = new Set<string>(); private pad: { b: boolean[]; axes: number[]; id: string } | null = null; private was: boolean[] = []
  private low = false; private slideTap = 0; private up = false; private sprinting = false; private aimed = false; private wheel = 0
  /** How far the mouse went lately. A desk that trembles does not count as a hand on it. */
  private moved = 0; private get mousing() { return this.moved > 3 }
  private wake = new Set<(b: PadButton, repeat: boolean) => void>(); private repeat: Partial<Record<string, number>> = {}
  private caught: { what: Action; f: (code: string) => void } | null = null
  mx = 0; my = 0; private skip = false; private look = false; private asked = false; private watchStep = 0; private watchView = false; private pingAt = -1e9; private pingMode: 0 | 1 | 2 = 0
  onMenu = () => {}
  onChange = () => {}

  constructor(private target: HTMLElement) {
    window.addEventListener('keydown', e => {
      if (this.caught) { e.preventDefault(); this.uncatch()!(e.code === 'Escape' ? '' : e.code); return }
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement
      if (this.playing && !typing) {
        if (BLOCK.has(e.code) || (e.ctrlKey && !['KeyC', 'KeyV'].includes(e.code)) || e.altKey) e.preventDefault()
        if (e.code === 'Escape') { e.preventDefault(); if (this.locked) this.unlock(); else this.onMenu(); return }
        if (!e.repeat) { this.down(e.code); this.use('mouse') }
      }
    })
    window.addEventListener('keyup', e => { this.held.delete(e.code); if (this.playing && ['AltLeft', 'F10'].includes(e.code)) e.preventDefault() })
    window.addEventListener('mousedown', e => {
      if (this.caught) { e.preventDefault(); this.uncatch()!(`Mouse${e.button}`); return }
      if (!this.playing) return
      if (e.button > 0) e.preventDefault()
      if (this.locked) { this.down(`Mouse${e.button}`); this.use('mouse') } else if (e.target === this.target) this.lock()
    })
    window.addEventListener('mouseup', e => { this.held.delete(`Mouse${e.button}`); if (this.playing && e.button > 2) e.preventDefault() })
    window.addEventListener('auxclick', e => { if (this.playing) e.preventDefault() })
    window.addEventListener('contextmenu', e => { if (this.playing || this.caught) e.preventDefault() })
    window.addEventListener('wheel', e => { if (!this.playing) return; e.preventDefault(); const now = performance.now(); if (now - this.wheel > 160) { this.wheel = now; this.tapped.add(e.deltaY < 0 ? 'WheelUp' : 'WheelDown'); this.tapped.add('Wheel'); this.watchStep = e.deltaY > 0 ? 1 : -1 } }, { passive: false })
    window.addEventListener('mousemove', e => {
      if (!this.locked || !this.playing || this.only === 'pad') return
      // A few browsers now and then report one absurd jump.
      if (Math.abs(e.movementX) > 700 || Math.abs(e.movementY) > 700) return
      this.moved = Math.min(30, this.moved + Math.abs(e.movementX) + Math.abs(e.movementY)); if (this.mousing) this.use('mouse')
      this.turn(...mouseTurn(e.movementX, e.movementY, this.body.ads, this.body.zoom))
    })
    const onLock = () => { this.locked = lockedElement() === this.target; this.held.clear(); if (!this.locked && this.playing && this.using === 'mouse') this.onMenu() }
    document.addEventListener('pointerlockchange', onLock)
    document.addEventListener('webkitpointerlockchange', onLock)
    window.addEventListener('blur', () => this.held.clear())
    window.addEventListener('beforeunload', e => { if (this.playing) e.preventDefault() })
  }
  private down(code: string) {
    this.held.add(code); this.tapped.add(code)
    if (SKIP.some(a => settings.keys[a] === code)) this.skip = true
    if (code === settings.keys.fire || code === 'ArrowRight' || code === 'KeyD') this.watchStep = 1
    else if (code === settings.keys.ads || code === 'ArrowLeft' || code === 'KeyA') this.watchStep = -1
    if (code === settings.keys.jump || code === settings.keys.crouch || code === 'KeyV') this.watchView = true
  }
  /** True once after a press of what skips a film: jump, use, fire. */
  took() { const s = this.skip; this.skip = false; return s }
  /** Spectating controls since the last check: step (-1 prev, +1 next) and view toggle (1st/3rd person). */
  watch() { const out = { step: this.watchStep, view: this.watchView }; this.watchStep = 0; this.watchView = false; return out }
  /** True once after a press of use. */
  used() { const a = this.asked; this.asked = false; return a }
  /** True once after a press to look the gun over. */
  peeked() { const p = this.look; this.look = false; return p }
  /** 0 none, 1 mark spot, 2 mark danger (two quick presses). */
  pinged() { const m = this.pingMode; this.pingMode = 0; return m }
  private use(u: 'pad' | 'mouse') { if (this.using !== u && this.only !== (u === 'pad' ? 'mouse' : 'pad')) { this.using = u; this.onChange() } }
  turn(y: number, p: number) { this.yaw = ((this.yaw + y + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch + p)) }
  face(yaw: number, pitch = 0) { this.yaw = yaw; this.pitch = pitch }
  /** Takes the pointer, and in full screen also the keys a browser would act on. */
  lock() {
    if (this.only === 'pad' || lockedElement()) return
    grab(this.target)
    try { void (navigator as { keyboard?: { lock(k?: string[]): Promise<void> } }).keyboard?.lock?.(['Escape', 'Tab', 'KeyW', 'KeyT', 'KeyN', 'ControlLeft', 'AltLeft', 'MetaLeft']).catch(() => {}) } catch {}
  }
  unlock() { dropLock() }
  /** The next key or button pressed goes to `f` instead of the game, and is meant for `what`. Escape gives it nothing. */
  catch(what: Action, f: (code: string) => void) { this.caught = { what, f } }
  get wanted() { return this.caught?.what }
  /** Ends the waiting for a key. Returns who waited, if anybody did. */
  uncatch() { const f = this.caught?.f; this.caught = null; return f }
  onPad(f: (b: PadButton, repeat: boolean) => void) { this.wake.add(f) }
  get padName() { return this.pad?.id ?? '' }
  private on(a: Action) { return this.only !== 'pad' && this.held.has(settings.keys[a]) }
  /** Pressed since the last step, even if it is up again by now. */
  private hit(a: Action) { return (this.only !== 'pad' && this.tapped.has(settings.keys[a])) || this.tapped.has(`pad:${a}`) }
  private padDown(a: Action) { if (!this.pad || this.only === 'mouse') return false; const l = padBinds(); return ORDER.some((b, i) => l[b] === a && this.pad!.b[i]) }
  get scores() { return this.playing && (this.on('scores') || this.padDown('scores')) }

  /** Once a frame: reads the controller, and turns the view with it. */
  poll(dt: number) {
    const g = pads()[0]; this.moved *= Math.exp(-dt * 4)
    this.was = this.pad?.b ?? []
    this.pad = g ? { b: g.buttons.map((x, i) => (i === 6 || i === 7 ? x.value > settings.trigger : x.pressed)), axes: [...g.axes], id: g.id } : null
    if (!this.pad) return
    const p = this.pad, live = p.b.some((x, i) => x && !this.was[i]) || (!this.mousing && p.axes.slice(0, 4).some(x => Math.abs(x) > 0.35))
    if (live) this.use('pad')
    if (this.playing && this.only !== 'mouse') {
      const l = padBinds()
      ORDER.forEach((b, i) => {
        // While a class is being picked the cross belongs to that.
        if (!p.b[i] || this.was[i] || (this.picking && i > 11)) return
        if (l[b]) { this.tapped.add(`pad:${l[b]}`); if (b === 'a' || SKIP.includes(l[b]!)) this.skip = true }
        if (b === 'rb' || b === 'a' || b === 'right') this.watchStep = 1
        else if (b === 'lb' || b === 'left') this.watchStep = -1
        else if (b === 'y' || b === 'r3') this.watchView = true
      })
    }
    // Menus: buttons, and the left stick as arrows, repeating while held.
    const now = performance.now(), dirs: [string, boolean][] = [['left', p.b[14] || (!this.playing && p.axes[0] < -0.55)], ['right', p.b[15] || (!this.playing && p.axes[0] > 0.55)], ['up', p.b[12] || (!this.playing && p.axes[1] < -0.55)], ['down', p.b[13] || (!this.playing && p.axes[1] > 0.55)]]
    ORDER.forEach((b, i) => { if (i < 12 && p.b[i] && !this.was[i]) for (const f of this.wake) f(b, false) })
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
    const [mx, my, tx0, ty0] = hands(p.axes), [rx, ry] = stick(tx0, ty0, true), [lx, ly] = stick(mx, my, false)
    let slow = 1, y = 0, x = 0
    // Help is for a thumb. Whoever looks with the mouse has none, whatever the other hand holds.
    if (settings.assist && this.help && this.using === 'pad' && !this.mousing) [slow, y, x] = this.help(this.yaw, this.pitch, Math.min(1, Math.hypot(rx, ry) * 1.4 + Math.hypot(lx, ly) * 0.8), dt)
    const [ty, tx] = padTurn(tx0, ty0, this.body.ads, this.body.zoom, dt, slow)
    this.turn(ty + y, tx + x)
  }
  /** Once a step of the rules: which keys are down. */
  keys(alive: boolean): number {
    let k = 0
    const pad = this.pad && this.only !== 'mouse' ? this.pad : null, [handX, handY] = hands(pad?.axes ?? []), [lx, ly] = stick(handX, handY, false), kx = +this.on('right') - +this.on('left'), ky = +this.on('forward') - +this.on('back')
    this.mx = kx || lx; this.my = ky || -ly
    if (!this.playing || !alive) { this.mx = this.my = 0; this.tapped.clear(); this.low = this.sprinting = this.aimed = false; this.pingAt = -1e9; this.pingMode = 0; return 0 }
    this.watchStep = 0; this.watchView = false
    if (this.hit('inspect')) this.look = true
    if (this.hit('ping')) { const now = performance.now(), twice = now - this.pingAt < 360; this.pingAt = twice ? -1e9 : now; this.pingMode = twice ? 2 : 1 }
    if (this.hit('use') || (this.near && this.tapped.has('pad:reload'))) this.asked = true
    const jump = this.on('jump') || this.padDown('jump') || this.hit('jump')
    if (jump) k |= K.JUMP
    if (this.on('fire') || this.padDown('fire') || this.hit('fire')) k |= K.FIRE
    if (this.on('reload') || (!this.near && (this.padDown('reload') || this.tapped.has('pad:reload'))) || (this.only !== 'pad' && this.tapped.has(settings.keys.reload))) k |= K.RELOAD
    if (this.on('use') || this.padDown('use') || this.padDown('reload')) k |= K.USE
    if (this.on('swap') || this.padDown('swap') || this.hit('swap') || (this.only !== 'pad' && this.tapped.has('Wheel'))) k |= K.SWAP
    if (this.on('melee') || this.padDown('melee') || this.hit('melee')) k |= K.MELEE
    if (this.on('nade') || this.padDown('nade') || this.hit('nade')) k |= K.NADE

    // Aiming, held or switched. A run or another gun takes the sights down.
    if (this.body.carry) this.aimed = false
    else if ((settings.aimToggle && this.only !== 'pad' && this.tapped.has(settings.keys.ads)) || (settings.padAimToggle && this.tapped.has('pad:ads'))) this.aimed = !this.aimed
    else if (this.hit('sprint') || k & K.SWAP) this.aimed = false
    // With the core in the hands there is nothing to aim: each press of the same key is a pass.
    if (this.aimed || (this.body.carry && (this.hit('ads') || this.on('ads') || this.padDown('ads'))) || (!settings.aimToggle && this.on('ads')) || (!settings.padAimToggle && this.padDown('ads'))) k |= K.ADS

    // Crouch: a tap while running slides and stands up again, a second one ends the slide. Held, it stays low. Standing still, it switches, unless it is set to be held.
    const press = this.hit('crouch'), hold = this.on('crouch') || this.padDown('crouch'), held = this.using === 'pad' ? settings.padCrouchHold : settings.crouchHold
    if (!this.body.sliding) this.up = false
    if (this.hit('sprint')) this.low = false
    if (press) { if (this.body.sliding) { this.up = true; this.slideTap = 0 } else if (!this.body.grounded || (this.body.speed > K.RUN && this.body.slides)) this.slideTap = 14; else this.low = held || !this.low }
    if (this.slideTap > 0) { this.slideTap--; if (this.slideTap === 0 && !this.body.sliding && hold) this.low = true }
    if ((jump && this.low) || (held && !hold)) this.low = false
    if (this.low || this.slideTap > 0 || (this.body.sliding && !this.up) || (hold && !this.body.grounded)) k |= K.CROUCH

    const push = this.using === 'pad' ? this.my > 0.55 : this.my > 0
    // On a controller one click is a whole run, until one stops, aims or shoots.
    if (this.using === 'pad') { if (this.hit('sprint')) this.sprinting = true; else if (settings.padAutoSprint && !this.low) this.sprinting = true; if (!push || (!settings.padAutoSprint && k & (K.ADS | K.FIRE))) this.sprinting = false }
    else if (settings.sprintToggle && !settings.autoSprint) { if (this.hit('sprint')) this.sprinting = !this.sprinting; if (!push) this.sprinting = false }
    else this.sprinting = this.on('sprint') || settings.autoSprint
    if (this.sprinting && push && !(k & K.CROUCH && !this.body.sliding)) k |= K.SPRINT
    this.tapped.clear()
    return k
  }
  /** The controller trembles. Rank 0 is for what goes on and on (jets, ropes) and waits for its turn, and nothing weak cuts something strong short. */
  shake(strong: number, weak: number, ms: number, rank = 1) {
    if (!settings.rumble || this.using !== 'pad') return
    const now = performance.now(), force = strong + weak * 0.5
    if (now < this.trembles.until && (rank === 0 || force < this.trembles.force * 0.7)) return
    this.trembles = { until: now + ms * (rank ? 0.8 : 0.9), force }
    for (const g of pads()) {
      const ext = g as Gamepad & { vibrationActuator?: { playEffect?(t: string, o: object): Promise<unknown> }; hapticActuators?: readonly { pulse?(v: number, ms: number): Promise<unknown> | unknown }[] }
      try {
        if (typeof ext.vibrationActuator?.playEffect === 'function') void Promise.resolve(ext.vibrationActuator.playEffect('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, weak) })).catch(() => {})
        else if (typeof ext.hapticActuators?.[0]?.pulse === 'function') void Promise.resolve(ext.hapticActuators[0].pulse(Math.min(1, Math.max(strong, weak * 0.6)), ms)).catch(() => {})
      } catch {}
    }
  }
  private trembles = { until: 0, force: 0 }
}
