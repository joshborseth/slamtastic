/** Controllers: which are there, what each button does, and which stick is for which hand. */
import { defaults, settings, type Action } from '../settings.ts'
import { EXTRA, LAYOUTS, ORDER, OWN_LAYOUT, type Buttons, type PadButton } from './layouts.ts'

export type { PadButton }
export const layoutOf = (i: number): Buttons => (i === OWN_LAYOUT ? settings.buttons : (LAYOUTS[i] ?? LAYOUTS[0]).does)
/** What each button does right now. */
export function padBinds(): Buttons {
  const l = layoutOf(settings.layout)
  return settings.flip ? { ...l, lb: l.lt, rb: l.rt, lt: l.lb, rt: l.rb } : l
}
const FLIP: Partial<Record<PadButton, PadButton>> = { lb: 'lt', lt: 'lb', rb: 'rt', rt: 'rb' }
/** The button of the controller that does `a`. */
export function buttonFor(a: Action): PadButton { const b = padBinds(), of = a === 'use' ? 'reload' : a; return ORDER.find(k => b[k] === of) ?? EXTRA.find(k => b[k] === of) ?? 'a' }
/** Gives `b` something else to do, or nothing. From then on the layout is the player's own. A button that did it before takes what this one had, so nothing gets lost. */
export function rebind(b: PadButton, a: Action | null) {
  const l = { ...layoutOf(settings.layout) }, swapped = settings.flip ? FLIP[b] ?? b : b, had = l[swapped]
  const other = a && [...ORDER, ...EXTRA].find(k => k !== swapped && l[k] === a)
  if (other) { if (had) l[other] = had; else delete l[other] }
  if (a) l[swapped] = a; else delete l[swapped]
  settings.buttons = l; settings.layout = OWN_LAYOUT
}

/** Whether somebody has this one in their hands: a button down, or a stick well out of the middle. A pedal, a headset or a stick that only trembles is no hand. */
const lively = (p: Gamepad) => p.buttons.some(b => b.pressed) || p.axes.slice(0, 4).some(x => Math.abs(x) > 0.5)
let mine = -1
/** Connected controllers, the one in somebody's hands first. It stays that until another one is used while it rests. Uses Array.from so Safari/Firefox GamepadList never throws on .filter(). */
export function pads(): Gamepad[] {
  let all: Gamepad[]; try { all = Array.from(navigator.getGamepads?.() ?? []).filter((p): p is Gamepad => !!p?.connected) } catch { return [] }
  if (all.length < 2) { mine = all[0]?.index ?? -1; return all }
  const rank = (p: Gamepad) => (p.mapping === 'standard' ? 1 : 0), now = all.find(p => p.index === mine), next = !now || !lively(now) ? all.filter(p => p !== now && lively(p)).sort((a, b) => rank(b) - rank(a) || b.timestamp - a.timestamp)[0] : undefined
  const first = next ?? now ?? [...all].sort((a, b) => rank(b) - rank(a) || b.timestamp - a.timestamp)[0]; mine = first.index
  return [first, ...all.filter(p => p !== first)]
}
/** The whole game for one hand: 0 none, 1 the left, 2 the right. */
export const oneHand = () => (!settings.oneStick ? 0 : settings.southpaw ? 2 : 1)
export function useOneHand(i: number) {
  const on = i > 0; settings.oneStick = on; settings.southpaw = i === 2; settings.layout = on ? OWN_LAYOUT + i : 0; settings.flip = false
  settings.padAimToggle = settings.useToggle = on; settings.padSprint = on ? 2 : defaults.padSprint
}
/** In the menus the left hand alone selects with its stick and goes back with its trigger. */
export const menuButton = (b: PadButton): PadButton => (oneHand() !== 1 ? b : b === 'l3' ? 'a' : b === 'lt' ? 'b' : b)
/** Both sticks of a controller: the one that moves, then the one that looks. Southpaw changes hands. With one stick for all it walks and turns, and looks around while one aims. */
export function hands(axes: readonly number[], aiming = false): [number, number, number, number] {
  const [a = 0, b = 0, c = 0, d = 0] = axes, [mx, my, lx, ly] = settings.southpaw ? [c, d, a, b] : [a, b, c, d]
  return !settings.oneStick ? [mx, my, lx, ly] : aiming ? [0, 0, mx, my] : [0, my, mx, 0]
}
/** How far a trigger has to come back, or go down again, to count as a new pull. */
const BACK = 0.1
/** One trigger. Past its point it is down. With `quick` it is up again as soon as it comes back a little, and down again as soon as it goes on, wherever that is. */
export class Trigger {
  down = false; private far = 0
  read(value: number, point: number, quick: boolean) {
    if (value <= point) { this.down = false; this.far = value; return false }
    if (!quick) return (this.down = true)
    if (this.down) { this.far = Math.max(this.far, value); if (value < this.far - BACK) { this.down = false; this.far = value } }
    else { this.far = Math.min(this.far, value); if (value > this.far + BACK || this.far <= point) { this.down = true; this.far = value } }
    return this.down
  }
}
/** A controller as it is right now: every button down or not, and its axes. */
export class PadState {
  id = ''; axes: number[] = []; b: boolean[] = []; private left = new Trigger(); private right = new Trigger()
  read(g: Gamepad) {
    this.id = g.id; this.axes = [...g.axes]
    this.b = [...ORDER, ...EXTRA].map((_, i) => { const x = g.buttons[i < ORDER.length ? i : i + 1]; return !x ? false : i === 6 ? this.left.read(x.value, settings.triggerL, settings.quickTrigger) : i === 7 ? this.right.read(x.value, settings.triggerR, settings.quickTrigger) : x.pressed })
    return this
  }
}
