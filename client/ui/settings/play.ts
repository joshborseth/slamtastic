/** Settings of how one moves, on every device. */
import type { App } from '../../app.ts'
import { AGAIN, EITHER, HOP, LEAP, LET_GO, STAND } from '../../input/legs.ts'
import { defaults, save, settings as s } from '../../settings.ts'
import { button as btn } from '../kit.ts'
import { flag, pick, some, type Group } from './rows.ts'

/** Ways of cancelling a slide that hands may have learnt somewhere else. Each sets the rows below it. */
const HABITS = [
  { name: 'Recommended', slideEnd: EITHER, slideJump: LEAP, help: 'Tap crouch on the run to slide. Tap it again to cancel, or hold it and let go. A jump carries the speed of the slide into the air.' },
  { name: 'Crouch, crouch, jump', slideEnd: HOP, slideJump: LEAP, help: 'Slide, tap crouch, tap jump, all in one go. The jump only gets you up, so you keep your feet on the ground.' },
  { name: 'Crouch, jump', slideEnd: AGAIN, slideJump: STAND, help: 'Slide, then tap jump. The jump ends the slide and you run on.' },
  { name: 'Hold and let go', slideEnd: LET_GO, slideJump: LEAP, help: 'You slide while crouch is held. Let go and you are up again, so one short tap is a whole slide cancel.' },
] as const
const habit = () => HABITS.findIndex(x => x.slideEnd === s.slideEnd && x.slideJump === s.slideJump), HOLD = ['Hold', 'Toggle'] as const
const LANE = { test: 'lane' as const }
export const play = (_app: App, tryIt: () => void): Group[] => [
  { group: 'Slide cancel', rows: [
    some('Preset', [...HABITS.map(x => x.name), 'Custom'], () => (habit() + HABITS.length + 1) % (HABITS.length + 1), i => { const x = HABITS[i]; if (x) { s.slideEnd = x.slideEnd; s.slideJump = x.slideJump; save() } },
      HABITS.map(x => `${x.name}: ${x.help}`).join('\n'), { also: 'preset slide cancel movement', ...LANE, changed: () => habit() !== 0, reset: () => { s.slideEnd = defaults.slideEnd; s.slideJump = defaults.slideJump; save() } }),
    pick('slideEnd', 'Cancel with crouch', ['Tap again, or let go', 'Tap again', 'Let go', 'Tap again, then jump'], 'A slide cancel readies your gun at once and refills your tactical sprint. It works from a tenth of a second into the slide.', { also: 'slide cancel', ...LANE }),
    pick('slideJump', 'Jump during a slide', ['Jumps', 'Only cancels'], 'Jumps: the speed of the slide goes with you into the air.\nOnly cancels: the slide ends and your feet stay on the ground.', { also: 'slide cancel', ...LANE }),
    flag('standFirst', 'Jump stands you up first', 'On: from a crouch, the first jump only stands you up.\nOff: you jump straight out of the crouch.', LANE),
    { name: 'Try your slide', also: 'slide cancel timing practice test', ...LANE, now: () => '', help: 'You run, and your own crouch and jump do the rest, by the rules of a match. Cancel while the strip is green: that is clean, and gives you a fresh tactical sprint.', build: () => { const b = btn('Try your slide', tryIt); b.classList.add('wide'); return b } },
  ] },
  { group: 'Sprint', rows: [
    pick('tacSprint', 'Tactical sprint', ['Automatic', 'Second press', 'While held'], 'The fastest you can go, for a few seconds.\nAutomatic: every sprint starts with it.\nSecond press: press sprint again while you sprint.\nWhile held: a normal sprint, and holding sprint makes it a tactical one.', { also: 'double tap automatic' }),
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
