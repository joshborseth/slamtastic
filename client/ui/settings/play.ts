/** Settings of how one moves, on every device. */
import type { App } from '../../app.ts'
import { button as btn } from '../kit.ts'
import { flag, pick, type Group } from './rows.ts'

const HOLD = ['Hold', 'Toggle'] as const
const LANE = { test: 'lane' as const }
export const play = (_app: App, tryIt: () => void): Group[] => [
  { group: 'Slide cancel', rows: [
    flag('standFirst', 'Jump stands you up first', 'On: from a crouch, the first jump only stands you up.\nOff: you jump straight out of the crouch.', LANE),
    { name: 'Try your slide', also: 'slide cancel timing practice test', ...LANE, now: () => '', help: 'Crouch on the run to slide. Crouch again to stand up: your gun is ready at once. Jump right after, and you keep the speed of the slide with your feet on the ground. Leave out the jump, or come late with it, and you only run on. A jump while you still slide carries you into the air instead.\nHere you run, and your own crouch and jump do the rest, by the rules of a match. Cancel while the strip is light, then jump at once.', build: () => { const b = btn('Try your slide', tryIt); b.classList.add('wide'); return b } },
  ] },
  { group: 'Keyboard and mouse', rows: [
    pick('sprint', 'Sprint', ['Hold', 'Toggle', 'Automatic'], 'Automatic: you sprint whenever you go forward. Aim, crouch or shoot to slow down.', { also: 'always auto' }),
    pick('aimToggle', 'Aim', HOLD, 'Toggle: press once to aim, again to lower the gun. Sprinting lowers it too.', { also: 'ads aim down sights' }),
    pick('crouchHold', 'Crouch', ['Toggle', 'Hold'], 'Hold: you stand up when you let go. While you sprint, crouch is always a slide.', {}),
  ] },
  { group: 'Controller', rows: [
    pick('padSprint', 'Sprint', ['Hold', 'Toggle', 'Automatic'], 'Toggle: click once, and you sprint until you stop, aim or shoot.\nAutomatic: push the stick all the way forward and you sprint.', { also: 'always auto' }),
    pick('padAimToggle', 'Aim', HOLD, 'Toggle: pull once to aim, again to lower the gun. Sprinting lowers it too.', { also: 'ads aim down sights' }),
    pick('padCrouchHold', 'Crouch', ['Toggle', 'Hold'], 'Hold: you stand up when you let go. While you sprint, crouch is always a slide.', {}),
    pick('useFirst', 'Reload and interact', ['Tap to reload', 'Tap to interact'], 'Reload shares its button with planting, defusing and picking up.\nTap to reload: hold the button to plant.\nTap to interact: near a site the button plants at once and does not reload.', { also: 'interact prioritise plant defuse contextual' }),
  ] },
]
