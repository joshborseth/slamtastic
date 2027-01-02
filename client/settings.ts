/** What the player chose, kept in this browser. */
import type { SavedAuto } from './gfx/auto.ts'
import type { Quality } from './gfx/view.ts'
import { HELD, PRESSED, ALWAYS, type Ways } from './input/legs.ts'
import { LAYOUTS, OWN_LAYOUT, type Buttons } from './input/layouts.ts'
import { inHand, tidyClasses, tidyLoad, type Classes, type Load } from '../shared/classes.ts'
import { FIRST_WEAR, OPERATORS, plain, tidyCamos, tidyLook, type Look } from '../shared/look.ts'
import type { Queue } from '../shared/net.ts'

export type Action = 'forward' | 'back' | 'left' | 'right' | 'jump' | 'crouch' | 'sprint' | 'fire' | 'ads' | 'reload' | 'swap' | 'first' | 'second' | 'melee' | 'nade' | 'tac' | 'use' | 'ping' | 'inspect' | 'scores' | 'map' | 'lookLeft' | 'lookRight' | 'lookUp' | 'lookDown'
export const ACTIONS: Record<Action, string> = { forward: 'Forward', back: 'Back', left: 'Left', right: 'Right', jump: 'Jump, mantle', crouch: 'Crouch, slide', sprint: 'Sprint', fire: 'Fire', ads: 'Aim', reload: 'Reload', swap: 'Switch gun', first: 'Primary', second: 'Secondary', melee: 'Melee', nade: 'Lethal, hold a frag to cook it', tac: 'Tactical', use: 'Plant or defuse', ping: 'Ping, twice for danger, hold for the call wheel', inspect: 'Inspect gun', scores: 'Scoreboard', map: 'Full map', lookLeft: 'Look left', lookRight: 'Look right', lookUp: 'Look up', lookDown: 'Look down' }
export type Keys = Record<Action, string>
export const KEYS: Keys = { forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', jump: 'Space', crouch: 'KeyC', sprint: 'ShiftLeft', fire: 'Mouse0', ads: 'Mouse2', reload: 'KeyR', swap: 'KeyQ', first: 'Digit1', second: 'Digit2', melee: 'KeyV', nade: 'KeyG', tac: 'KeyF', use: 'KeyE', ping: 'Mouse1', inspect: 'KeyT', scores: 'Tab', map: 'KeyM', lookLeft: '', lookRight: '', lookUp: '', lookDown: '' }
/** The second key of an action. Most have none. */
export const KEYS2: Keys = { forward: '', back: '', left: '', right: '', jump: '', crouch: '', sprint: '', fire: '', ads: '', reload: '', swap: 'WheelDown', first: 'WheelUp', second: '', melee: 'Mouse3', nade: 'Mouse4', tac: '', use: '', ping: 'KeyZ', inspect: '', scores: '', map: '', lookLeft: '', lookRight: '', lookUp: '', lookDown: '' }
export const CURVES = ['Linear', 'Standard', 'Dynamic'] as const
/** What each side can be painted in: names a player reads, and the colour. Yellow and orange tell enemies from blue friends for eyes that take red for green, pink from green for eyes that take blue for green. */
export const FRIENDS = [['Blue', '#4f8dff'], ['Cyan', '#3df0ff'], ['Green', '#5ee87a'], ['White', '#f2f5f8']] as const
export const ENEMIES = [['Red', '#ff4d6d'], ['Orange', '#ff9a1f'], ['Yellow', '#ffe11a'], ['Pink', '#ff5ec8']] as const
/** The most frames a second. 0 is as many as the screen shows. */
export const CAPS = [0, 30, 60, 72, 90, 120, 144, 165, 240] as const
/** From which zoom on a sight counts as a short scope, and as a long one. Each has its own speed. */
export const SCOPES = [1.7, 3] as const

const camos = tidyCamos(null)
const held = (c: Classes): { classes: Classes; load: Load; gun: number; kit: number } => ({ classes: c, load: tidyLoad(c.list[c.at]), ...inHand(c.list[c.at]) })
export const defaults = {
  name: '', look: { ...plain(), gunCamo: camos[0], sideCamo: camos[4] }, camos, seenIntro: false, /** The soldier of an older page was changed for today's first operator, if nobody had dressed it. */ operators: false, /** First steps were taken, or left out. */ taught: false, /** Who runs beside us in the races of the Range: our own best, or the first of the leaderboard. */ against: 'best' as 'best' | 'first', /** The ranked queue home shows. */ queue: 'squad' as Queue,
  /** `load` is always the class in hand, and `gun` and `kit` the gun it begins with: see `hold`. */
  ...held(tidyClasses(null)),
  /** How the legs are told what to do: see input/legs.ts. */
  standFirst: true,
  /** 26 cm for a whole turn at 800 counts an inch: slow enough to hold a line, quick enough to turn around. */
  sens: 2.01, /** Which scale `sens` is shown on: 0 as it is, 1 the one that counts 0.0066 degrees, where it is 6.7. */ sensScale: 1, sensY: 1, sensAds: 1, sensMid: 1, sensFar: 1, relative: true, coef: 1.33, adsTiming: 0, dpi: 800, raw: true, invert: false, keys: KEYS, keys2: KEYS2, sprint: HELD, aimToggle: false, crouchHold: false, /** One press plants and defuses. */ useToggle: false, /** Degrees a second the view turns while a look key is held. */ keyLook: 160,
  padX: 6, padY: 5, padAds: 0.85, padMid: 0.85, padFar: 0.85, dead: 0.08, deadMove: 0.08, edge: 0.98, triggerL: 0.12, triggerR: 0.12, quickTrigger: false, curve: 2, layout: 0, buttons: {} as Buttons, flip: false, southpaw: false, /** One stick walks and turns, and only looks while one aims. */ oneStick: false, padInvert: false, assist: true, rumble: 1, padSprint: ALWAYS, padAimToggle: false, padCrouchHold: false, useFirst: false,
  fov: 100, quality: 'balanced' as Quality, bright: 1, cap: 0, pickedQuality: false, pickedCap: false, auto: null as SavedAuto | null, friend: 0, enemy: 0, smooth: true, killcam: true, smear: 0.2, bob: 1, shake: 1, /** Muzzle flashes, lightning and the white of a stun are kept low. */ dimFlashes: false, /** How large the words of the menus are. */ textSize: 1, ping: true, fps: false, delay: false, full: true,
  /** How large the HUD is, how strong, and how far it keeps from the edges, whether the small map turns with us, and the crosshair as its code (client/hud/cross.ts). */
  hudSize: 1, hudFade: 1, hudEdge: 0, mapTurns: true, cross: '',
  /** The mark in open sights, by its place in `DOTS` (client/gfx/gunglass.ts), and the colour of all marks. */
  dot: 0, dotColour: '#2fe6ff',
  volume: 0.8, effects: 1, marks: 1, ambient: 1, music: 0.45, voice: 0.9, headphones: true, /** Steps forward, scenery back. */ competitive: true, /** Both ears the same, the announcer in words, and marks for what can be heard. */ mono: false, subtitles: false, cues: false,
}
export type Settings = typeof defaults
const SLOT = 'slamtastic'
function load(): Settings {
  try {
    const x = JSON.parse(localStorage.getItem(SLOT) ?? '{}'), out = { ...defaults, keys: { ...KEYS }, keys2: { ...KEYS2 }, buttons: {} } as Record<string, unknown>
    for (const [k, d] of Object.entries(defaults)) if (typeof x[k] === typeof d && !['keys', 'keys2', 'buttons', 'look', 'camos', 'auto', 'classes', 'load', 'gun', 'kit'].includes(k)) out[k] = x[k]
    if (x.auto && typeof x.auto === 'object' && typeof x.auto.quality === 'string' && typeof x.auto.maxPixels === 'number' && typeof x.auto.maxDpr === 'number') out.auto = x.auto
    // Older browsers saved quality/cap before auto-detect existed: treat non-default values as the player's own choice.
    if (x.pickedQuality === undefined && typeof x.quality === 'string' && x.quality !== defaults.quality) out.pickedQuality = true
    if (x.pickedCap === undefined && typeof x.cap === 'number' && x.cap !== defaults.cap) out.pickedCap = true
    for (const set of ['keys', 'keys2'] as const) for (const k of Object.keys(KEYS)) if (typeof x[set]?.[k] === 'string') (out[set] as Record<string, string>)[k] = x[set][k]
    if (x.buttons && typeof x.buttons === 'object') for (const [b, a] of Object.entries(x.buttons)) if (typeof a === 'string' && a in ACTIONS) (out.buttons as Record<string, string>)[b] = a
    // Older pages had one scale, and whoever chose a number on it goes on reading that one.
    if (typeof x.sens === 'number' && x.sensScale === undefined) out.sensScale = 0
    // Older pages had their own words for running, one dead zone for both triggers and a rumble that was on or off, and only the ping could be moved.
    if (x.autoSprint === true) out.sprint = ALWAYS; else if (x.sprintToggle === true) out.sprint = PRESSED
    if (x.padAutoSprint === true) out.padSprint = ALWAYS
    if (typeof x.trigger === 'number' && x.triggerL === undefined) out.triggerL = out.triggerR = x.trigger
    if (x.rumble === false) out.rumble = 0
    // Whoever told the computer that moving pictures bother them does not have to tell us again.
    if (localStorage.getItem(SLOT) === null && globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) out.bob = out.shake = out.smear = 0
    if (x.padPing > 0 && x.padPing < 4) { const at = (['left', 'right', 'down', 'up'] as const)[x.padPing as 1 | 2 | 3], l = { ...LAYOUTS[x.layout]?.does ?? LAYOUTS[0].does }; if (at === 'up') l.left = l.up; else delete l.left; l[at] = 'ping'; out.buttons = l; out.layout = OWN_LAYOUT }
    // Older pages knew one speed for all sights, one dead zone for both sticks and one volume for all but voices and music.
    for (const [now, was] of [['sensMid', 'sensAds'], ['sensFar', 'sensAds'], ['padMid', 'padAds'], ['padFar', 'padAds'], ['deadMove', 'dead'], ['marks', 'effects'], ['ambient', 'effects']]) if (x[now] === undefined && typeof x[was] === 'number') out[now] = x[was]
    const camos = tidyCamos(x.camos)
    Object.assign(out, held(tidyClasses(x.classes, x.gun)))
    const worn = x.look ? tidyLook(x.look) : plain()
    // Whoever never dressed their soldier wore what everybody wore: they get today's first operator, once.
    if (!x.operators && Object.entries(FIRST_WEAR).every(([k, v]) => worn[k as keyof Look] === v)) Object.assign(worn, OPERATORS[0].wear)
    out.operators = true
    out.camos = camos; out.look = { ...worn, gunCamo: camos[out.gun as number] ?? 0, sideCamo: camos[4] }
    return out as Settings
  } catch { return { ...defaults, ...held(tidyClasses(null)), look: { ...defaults.look }, camos: [...camos], keys: { ...KEYS }, keys2: { ...KEYS2 }, buttons: {} } }
}
export const settings = load()
/** The colours of our side and of theirs, as the player chose them: `sides()[0]` is ours. `onSettings` says when they may have changed, until what it answers is called. */
export const sides = (): readonly [ours: string, theirs: string] => [(FRIENDS[settings.friend] ?? FRIENDS[0])[1], (ENEMIES[settings.enemy] ?? ENEMIES[0])[1]]
/** Takes these classes, and the gun of the one in hand with its camouflage. */
export function hold(c: Classes) { Object.assign(settings, held(c)); settings.look.gunCamo = settings.camos[settings.gun] ?? 0; settings.look.sideCamo = settings.camos[4] }
/** What is on our own gun of this kind: the class in hand says it, else the first class that has one. */
export const kitFor = (gun: number) => (gun === settings.gun ? settings.kit : settings.classes.list.find(c => c.gun === gun)?.kit ?? 0)
const ears = new Set<() => void>()
export const onSettings = (f: () => void) => { ears.add(f); return () => { ears.delete(f) } }
export function save() { try { localStorage.setItem(SLOT, JSON.stringify(settings)) } catch { /* A private window may refuse. The game goes on. */ } for (const f of ears) f() }
/** How many milliseconds ago something was written down, also across a reload. */
export const ago = (what: string) => { try { return Date.now() - Number(sessionStorage.getItem(what) ?? 0) } catch { return NaN } }
/** Whether something happened within the last `ms` already, and writes down that it did now. Where nothing can be kept the answer is yes: better to stop than to reload for ever. */
export function lately(what: string, ms: number) { const was = ago(what); try { sessionStorage.setItem(what, `${Date.now()}`) } catch { return true } return was < ms }
/** Every setting that is one plain value, and so can be put back on its own. */
export type Plain = { [K in keyof Settings]: Settings[K] extends number | boolean ? K : never }[keyof Settings]
/** Puts a setting back to what it was at first. */
export function reset(k: Plain) { (settings as Record<string, unknown>)[k] = defaults[k]; save() }
/** Whether each of an action's two keys is the one it had at first, and putting both back. */
export const keyChanged = (a: Action) => settings.keys[a] !== KEYS[a] || settings.keys2[a] !== KEYS2[a]
export const resetKey = (a: Action) => { settings.keys[a] = KEYS[a]; settings.keys2[a] = KEYS2[a]; save() }
export const resetKeys = () => { settings.keys = { ...KEYS }; settings.keys2 = { ...KEYS2 }; save() }
/** Everything somebody's legs are told by, on a controller or not. */
export const ways = (pad: boolean): Ways => ({ standFirst: settings.standFirst, crouchHold: pad ? settings.padCrouchHold : settings.crouchHold, sprint: pad ? settings.padSprint : settings.sprint, pad })
export type { Look }
