/** The buttons of a controller, and what each layout has them do. */
import type { Action } from '../settings.ts'

export type PadButton = 'a' | 'b' | 'x' | 'y' | 'lb' | 'rb' | 'lt' | 'rt' | 'back' | 'start' | 'l3' | 'r3' | 'up' | 'down' | 'left' | 'right' | 'e1' | 'e2' | 'e3' | 'e4' | 'e5'
/** In the order in which a browser tells them. What comes after the sixteen (17 is the home button) differs: a touch pad, a share button, paddles that send something of their own. */
export const ORDER: PadButton[] = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'back', 'start', 'l3', 'r3', 'up', 'down', 'left', 'right']
export const EXTRA: PadButton[] = ['e1', 'e2', 'e3', 'e4', 'e5']
export type Buttons = Partial<Record<PadButton, Action>>
const BASE: Buttons = { a: 'jump', b: 'crouch', x: 'reload', y: 'swap', lb: 'tac', rb: 'nade', lt: 'ads', rt: 'fire', l3: 'sprint', r3: 'melee', back: 'scores', up: 'inspect', left: 'ping', e1: 'scores' }
/** What each button does in play, for each layout. Plant, defuse and pick up are on the reload button, where there is something to do. Saved by number, so new ones come last. */
export const LAYOUTS: readonly { name: string; help: string; does: Buttons }[] = [
  { name: 'Default', help: 'Crouch and slide on B, melee on the right stick.', does: BASE },
  { name: 'Tactical', help: 'Slide with the right stick, so the thumb never leaves it. Melee on B.', does: { ...BASE, b: 'melee', r3: 'crouch' } },
  { name: 'Bumper jumper', help: 'Jump on the left bumper, the tactical on A. The thumb stays on the right stick in the air.', does: { ...BASE, a: 'tac', lb: 'jump' } },
  { name: 'Bumper jumper tactical', help: 'Jump on the left bumper and slide with the right stick.', does: { ...BASE, a: 'tac', b: 'melee', lb: 'jump', r3: 'crouch' } },
  { name: 'Claw', help: 'For a finger on the face buttons: jump on Y and slide on B, the two it reaches best. Switch guns with A.', does: { ...BASE, y: 'jump', a: 'swap' } },
  { name: 'Custom', help: 'Every button as you set it below.', does: BASE },
  { name: 'Left hand only', help: 'Fire on the trigger, aim on the bumper, the rest on the D-pad. Grenades stay on the right.', does: { lt: 'fire', lb: 'ads', down: 'jump', right: 'crouch', left: 'reload', up: 'swap', l3: 'melee', back: 'scores', rt: 'nade', rb: 'tac', a: 'ping', r3: 'sprint', y: 'inspect' } },
  { name: 'Right hand only', help: 'Fire on the trigger, aim on the bumper, the rest on the face buttons. Grenades stay on the left.', does: { rt: 'fire', rb: 'ads', a: 'jump', b: 'crouch', x: 'reload', y: 'swap', r3: 'melee', back: 'scores', lt: 'nade', lb: 'tac', left: 'ping', l3: 'sprint', up: 'inspect' } },
]
/** Every button as the player set it. */
export const OWN_LAYOUT = 5
