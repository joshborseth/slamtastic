/** Settings of the mouse and the keys. */
import type { App } from '../../app.ts'
import { cmPerTurn, rawOn, sensFor } from '../../input.ts'
import { ACTIONS, defaults, save, settings as s, type Action } from '../../settings.ts'
import { slider } from '../kit.ts'
import { bind, flag, keyLayout, num, pct, pick, some, timing, type Group } from './rows.ts'

const DPI = [400, 600, 800, 1000, 1200, 1600, 2000, 2400, 3200, 6400], WAY = 'How far the mouse travels for one full turn. It means the same in every game, so set it to what you are used to.'
/** How often the number of each scale goes into ours, and the speed one begins with there: the same for the hand, and a number to remember, 2 on the one and 6.7 on the other. */
const SCALES = [1, 0.022 / 0.0066], FIRST = [2, defaults.sens], first = () => FIRST[s.sensScale] ?? defaults.sens
/** Whole turns are what counts, so speeds go to three places. */
const round = (v: number) => Math.round(v * 1000) / 1000
export const mouse = (app: App): Group[] => [
  { group: 'Mouse', rows: [
    pick('sensScale', 'Sensitivity scale', ['0.022', '0.0066'], 'Which game your number comes from. The newest ranked military shooters turn 0.0066 degrees for each count of the mouse, and people play around 6. Older ones turn 0.022, and people play around 2.\nThis changes the number below, not how fast you turn.', { also: 'convert converter yaw import other game', test: 'aim' }),
    { name: 'Sensitivity', help: 'How fast the view turns, on the scale above.', also: 'speed', test: 'aim', now: () => `${s.sens} ${s.sensScale}`, changed: () => !FIRST.includes(s.sens), reset: () => { s.sens = first(); save() }, build: () => { const k = SCALES[s.sensScale] ?? 1; return slider('Sensitivity', Math.round(s.sens * k * 100) / 100, { min: 0.2, max: 20, step: 0.05 }, v => { s.sens = round(v / k); save() }) } },
    { name: 'cm per 360', help: WAY, also: 'centimetres full turn sensitivity distance', test: 'aim', now: () => cmPerTurn().toFixed(1), build: () => slider('cm per 360', Math.round(cmPerTurn() * 2) / 2, { min: 5, max: 120, step: 0.5, show: v => `${v.toFixed(1)} cm` }, v => { s.sens = Math.max(0.05, round(sensFor(v))); save() }, WAY) },
    some('Mouse DPI', DPI.map(n => `${n}`), () => Math.max(0, DPI.indexOf(s.dpi)), i => { s.dpi = DPI[i]; save() }, 'What your mouse is set to. It only changes the cm per 360 above.', { also: 'dpi cpi', test: 'aim', changed: () => s.dpi !== defaults.dpi, reset: () => { s.dpi = defaults.dpi; save() } }),
    num('sensY', 'Vertical sensitivity', 0.5, 1.5, 0.05, 'How fast you look up and down, compared with left and right.', pct, { also: 'up down', test: 'aim' }),
    flag('invert', 'Invert look', 'Push forward to look down.', { also: 'inverted upside down', test: 'aim' }),
    flag('raw', 'Raw input', rawOn() || !s.raw ? 'Reads the mouse without the acceleration of your system. Counts from the next time you go into the game.' : 'This browser does not offer raw input. Turn off mouse acceleration in your system instead.', { also: 'acceleration' }),
  ] },
  { group: 'ADS sensitivity', rows: [
    num('sensAds', 'Low zoom', 0.3, 2, 0.05, 'For iron sights, Reflex and Holo.', pct, { also: 'aiming aim multiplier', test: 'aim', zoom: 1.35 }),
    num('sensMid', 'Medium zoom', 0.3, 2, 0.05, 'For scopes around 2x.', pct, { also: 'aiming aim multiplier', test: 'aim', zoom: 1.9 }),
    num('sensFar', 'High zoom', 0.3, 2, 0.05, 'For the sniper scope.', pct, { also: 'aiming aim multiplier', test: 'aim', zoom: 4.2 }),
    pick('relative', 'ADS sensitivity type', ['Legacy', 'Relative'], 'Relative: the more a sight zooms, the slower it turns, so your aim feels the same with every sight.\nLegacy: aiming turns as fast as from the hip.', { also: 'slower with zoom', test: 'aim' }),
    num('coef', 'Monitor distance coefficient', 0, 1.8, 0.01, 'Only for Relative. The same move of the hand reaches the same place on the screen from the hip and while aiming. This says which place: 0 is the crosshair, 1.33 three quarters of the way out, 1.78 the edge.', v => v.toFixed(2), { also: 'relative', test: 'aim' }),
    timing('controller'),
  ] },
  { group: 'Keyboard', rows: [keyLayout, ...(Object.keys(ACTIONS) as Action[]).map(a => bind(app, a)), num('keyLook', 'Look key speed', 40, 360, 10, 'How fast the four look keys turn you, in degrees a second. Aiming makes them slower.', v => `${v}`, { also: 'turn arrow keyboard only sensitivity' })] },
]
