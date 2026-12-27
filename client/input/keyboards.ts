/** Ready sets of keys, for hands that are not one on the keys and one on the mouse. */
import { KEYS, KEYS2, save, settings, type Action, type Keys } from '../settings.ts'

type Set_ = Partial<Keys>
export type Keyboard = { name: string; help: string; keys: Set_; keys2: Set_; /** With so few keys nothing can be held for long. */ easy?: boolean }
export const KEYBOARDS: readonly Keyboard[] = [
  { name: 'Standard', help: 'WASD for the left hand, the mouse in the right.', keys: KEYS, keys2: KEYS2 },
  {
    name: 'Left-handed', help: 'IJKL for the right hand, the mouse in the left. Standard in a mirror.',
    keys: { forward: 'KeyI', back: 'KeyK', left: 'KeyJ', right: 'KeyL', jump: 'Space', crouch: 'KeyM', sprint: 'ShiftRight', fire: 'Mouse0', ads: 'Mouse2', reload: 'KeyY', swap: 'KeyO', first: 'Digit0', second: 'Digit9', melee: 'KeyN', nade: 'KeyG', tac: 'KeyH', use: 'KeyU', ping: 'Mouse1', inspect: 'KeyT', scores: 'KeyP', map: 'BracketLeft' },
    keys2: { sprint: 'Semicolon', swap: 'WheelDown', first: 'WheelUp', melee: 'Mouse3', nade: 'Mouse4', ping: 'Slash' },
  },
  {
    name: 'Arrow keys', help: 'Arrow keys and the keys around them for the right hand, the mouse in the left.',
    keys: { forward: 'ArrowUp', back: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', jump: 'Numpad0', crouch: 'ControlRight', sprint: 'ShiftRight', fire: 'Mouse0', ads: 'Mouse2', reload: 'Slash', swap: 'PageDown', melee: 'End', nade: 'Delete', tac: 'Insert', use: 'Enter', ping: 'Mouse1', inspect: 'Home', scores: 'Backspace', map: 'PageUp' },
    keys2: { jump: 'Period', swap: 'WheelDown', first: 'WheelUp', melee: 'Mouse3', nade: 'Mouse4' },
  },
  {
    name: 'Keyboard only', help: 'WASD to move, arrow keys to look, no mouse. Aim, sprint and plant need no holding.', easy: true,
    keys: { forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', jump: 'Space', crouch: 'KeyC', sprint: 'ShiftLeft', fire: 'ControlRight', ads: 'ShiftRight', reload: 'KeyR', swap: 'KeyQ', first: 'Digit1', second: 'Digit2', melee: 'KeyV', nade: 'KeyG', tac: 'KeyF', use: 'KeyE', ping: 'KeyZ', inspect: 'KeyT', scores: 'Tab', map: 'KeyM', lookLeft: 'ArrowLeft', lookRight: 'ArrowRight', lookUp: 'ArrowUp', lookDown: 'ArrowDown' },
    keys2: { fire: 'Enter', ads: 'Slash' },
  },
  {
    name: 'Mouse only', help: 'For one hand and a mouse with two side buttons. Hold the right button to walk, turn the wheel up to jump and down to slide, press it to aim. Grenades and walking sideways stay on keys. Aim, sprint and plant need no holding.', easy: true,
    keys: { ...KEYS, forward: 'Mouse2', fire: 'Mouse0', ads: 'Mouse1', jump: 'WheelUp', crouch: 'WheelDown', reload: 'Mouse3', use: 'Mouse4', ping: 'KeyZ' },
    keys2: { forward: 'KeyW', jump: 'Space', crouch: 'KeyC', reload: 'KeyR', use: 'KeyE' },
  },
]
const same = (a: Keys, b: Set_) => (Object.keys(KEYS) as Action[]).every(k => a[k] === (b[k] ?? ''))
/** Which of them is in use, or -1 for keys of the player's own. */
export const keyboardNow = () => KEYBOARDS.findIndex(k => same(settings.keys, k.keys) && same(settings.keys2, k.keys2))
export function useKeyboard(i: number) {
  const x = KEYBOARDS[i]; if (!x) return
  const all = (s: Set_) => Object.fromEntries((Object.keys(KEYS) as Action[]).map(k => [k, s[k] ?? ''])) as Keys
  settings.keys = all(x.keys); settings.keys2 = all(x.keys2); if (x.easy) { settings.sprint = 2; settings.aimToggle = settings.useToggle = true } save()
}
