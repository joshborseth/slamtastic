/** Settings of the controller. */
import type { App } from '../../app.ts'
import { LAYOUTS } from '../../input/layouts.ts'
import { ACTIONS, CURVES, defaults, save, settings as s, type Action } from '../../settings.ts'
import { button as btn } from '../kit.ts'
import { button, flag, num, handOnly, pct, pick, some, timing, type Group } from './rows.ts'

const NOT = new Set<Action>(['forward', 'back', 'left', 'right', 'use', 'lookLeft', 'lookRight', 'lookUp', 'lookDown'])
export const pad = (app: App, measure: () => void): Group[] => [
  { group: 'Buttons', rows: [
    some('Button layout', LAYOUTS.map(l => l.name), () => s.layout, i => { s.layout = i; save() }, LAYOUTS.map(l => `${l.name}: ${l.help}`).join('\n'), { also: 'preset bumper jumper tactical claw buttons', test: 'pad', changed: () => s.layout !== defaults.layout, reset: () => { s.layout = defaults.layout; save() } }),
    flag('flip', 'Flip bumpers and triggers', 'Aim and fire with the bumpers, throw with the triggers.', { also: 'flipped swap', test: 'pad' }),
    flag('southpaw', 'Swap sticks (southpaw)', 'Look with the left stick and move with the right one.', { also: 'left handed', test: 'pad' }),
    handOnly,
    ...(Object.keys(ACTIONS) as Action[]).filter(a => !NOT.has(a)).map(a => button(app, a)),
  ] },
  { group: 'Look', rows: [
    num('padX', 'Horizontal sensitivity', 1, 20, 0.5, 'How fast you turn left and right with the stick pushed all the way.', undefined, { also: 'side', test: 'aim' }),
    num('padY', 'Vertical sensitivity', 1, 20, 0.5, 'How fast you look up and down. Most players set it a little lower than horizontal.', undefined, { also: 'up down', test: 'aim' }),
    pick('curve', 'Aim response curve', CURVES, 'Linear: the view turns exactly as far as the stick goes.\nStandard: slower near the middle, for small corrections.\nDynamic: slower in the middle, faster at the edge.\nThe dot on the curve follows your look stick.', { also: 'stick response type', test: 'aim' }),
    flag('padInvert', 'Invert look', 'Push up to look down.', { also: 'inverted upside down', test: 'aim' }),
    flag('assist', 'Aim assist', 'Slows the view a little over an enemy and follows them a little. Everyone with a controller can use it.'),
  ] },
  { group: 'ADS sensitivity', rows: [
    num('padAds', 'Low zoom', 0.3, 2, 0.05, 'For iron sights, Reflex and Holo. Hold aim to feel it here.', pct, { also: 'aiming aim multiplier', test: 'aim', zoom: 1.35 }),
    num('padMid', 'Medium zoom', 0.3, 2, 0.05, 'For scopes around 2x. Hold aim to feel it here.', pct, { also: 'aiming aim multiplier', test: 'aim', zoom: 1.9 }),
    num('padFar', 'High zoom', 0.3, 2, 0.05, 'For the sniper scope. Hold aim to feel it here.', pct, { also: 'aiming aim multiplier', test: 'aim', zoom: 4.2 }),
    timing('mouse'),
  ] },
  { group: 'Sticks and triggers', rows: [
    { name: 'Measure stick drift', also: 'deadzone', test: 'sticks', now: () => '', help: 'Take your thumbs off the sticks and select this. It watches them for two seconds and sets both dead zones just past their drift.', build: () => { const b = btn('Measure stick drift', measure); b.classList.add('wide'); return b } },
    num('dead', 'Look stick dead zone', 0, 0.3, 0.01, 'How far the stick has to move before it counts. Raise it if the view drifts by itself.', pct, { also: 'deadzone drift', test: 'sticks' }),
    num('deadMove', 'Move stick dead zone', 0, 0.3, 0.01, 'Raise it if you walk without touching the stick.', pct, { also: 'deadzone drift', test: 'sticks' }),
    num('edge', 'Stick maximum', 0.7, 1, 0.01, 'How far out a stick counts as pushed all the way. Lower it if a worn stick no longer reaches full speed.', pct, { also: 'maximum outer dead zone', test: 'sticks' }),
    num('triggerL', 'Left trigger dead zone', 0.02, 0.9, 0.02, 'How far it has to be pulled. Low answers sooner.', pct, { also: 'deadzone l2 lt', test: 'sticks' }),
    num('triggerR', 'Right trigger dead zone', 0.02, 0.9, 0.02, 'How far it has to be pulled. Low fires sooner.', pct, { also: 'deadzone r2 rt', test: 'sticks' }),
    flag('quickTrigger', 'Rapid triggers', 'A trigger counts as let go as soon as it moves back a little, and as pulled as soon as it goes down again. Faster taps with guns that fire single shots.', { also: 'hair quick', test: 'sticks' }),
    num('rumble', 'Vibration', 0, 1, 0.1, 'Shots, landings and hits, felt in your hands.', v => (v ? pct(v) : 'Off'), { also: 'rumble', test: 'sticks', after: () => app.input.shake(0.6, 0.8, 220) }),
  ] },
]
