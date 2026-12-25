/** What the player chose, kept in this browser. */
import type { SavedAuto } from './gfx/auto.ts'
import type { Quality } from './gfx/view.ts'
import { tidyClasses, type Classes } from '../shared/classes.ts'
import { plain, tidyCamos, tidyLook, type Look } from '../shared/look.ts'

export type Action = 'forward' | 'back' | 'left' | 'right' | 'jump' | 'crouch' | 'sprint' | 'fire' | 'ads' | 'reload' | 'swap' | 'melee' | 'nade' | 'use' | 'ping' | 'inspect' | 'scores'
export const ACTIONS: Record<Action, string> = { forward: 'Forward', back: 'Back', left: 'Left', right: 'Right', jump: 'Jump, hold for jetpack', crouch: 'Crouch, slide', sprint: 'Sprint', fire: 'Fire', ads: 'Aim', reload: 'Reload', swap: 'Switch gun', melee: 'Melee', nade: 'Grenade, hold to burn the fuse', use: 'Plant, defuse, ride a rope', ping: 'Ping, twice for danger', inspect: 'Look at your gun', scores: 'Scoreboard' }
const KEYS: Record<Action, string> = { forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', jump: 'Space', crouch: 'KeyC', sprint: 'ShiftLeft', fire: 'Mouse0', ads: 'Mouse2', reload: 'KeyR', swap: 'KeyQ', melee: 'KeyV', nade: 'KeyG', use: 'KeyE', ping: 'Mouse1', inspect: 'KeyT', scores: 'Tab' }
export const PAD_PING = ['left', 'right', 'down', 'up'] as const
export const LAYOUTS = ['Default', 'Tactical', 'Bumper jumper', 'Bumper jumper tactical'] as const
export const CURVES = ['Linear', 'Standard', 'Dynamic'] as const
/** What each side can be painted in: names a player reads, and the colour. Yellow and orange tell enemies from blue friends for eyes that take red for green, pink from green for eyes that take blue for green. */
export const FRIENDS = [['Blue', '#4db8ff'], ['Cyan', '#3df0ff'], ['Green', '#5ee87a'], ['White', '#f2f5f8']] as const
export const ENEMIES = [['Red', '#ff4a33'], ['Orange', '#ff9a1f'], ['Yellow', '#ffe11a'], ['Pink', '#ff5ec8']] as const
/** The most frames a second. 0 is as many as the screen shows. */
export const CAPS = [0, 30, 60, 72, 90, 120, 144, 165, 240] as const
/** From which zoom on a sight counts as a short scope, and as a long one. Each has its own speed. */
export const SCOPES = [1.7, 3] as const

const camos = tidyCamos(null)
const held = (c: Classes) => ({ classes: c, gun: c.list[c.at].gun, kit: c.list[c.at].kit })
export const defaults = {
  name: '', look: { ...plain(), gunCamo: camos[0], sideCamo: camos[4] }, camos, seenIntro: false,
  /** `gun` and `kit` are always those of the class in hand: see `hold`. */
  ...held(tidyClasses(null)),
  sens: 4, sensAds: 1, sensMid: 1, sensFar: 1, invert: false, keys: KEYS, autoSprint: false, aimToggle: false, crouchHold: false, sprintToggle: false,
  padX: 6, padY: 5, padAds: 0.85, padMid: 0.85, padFar: 0.85, dead: 0.08, deadMove: 0.08, edge: 0.98, trigger: 0.12, curve: 2, layout: 0, padPing: 0, flip: false, southpaw: false, padInvert: false, assist: true, rumble: true, padAutoSprint: false, padAimToggle: false, padCrouchHold: false,
  fov: 100, quality: 'balanced' as Quality, bright: 1, cap: 0, pickedQuality: false, pickedCap: false, auto: null as SavedAuto | null, friend: 0, enemy: 0, smooth: true, smear: 0.2, bob: 1, shake: 1, ping: true, fps: false, dot: true, full: true,
  volume: 0.8, effects: 1, marks: 1, ambient: 1, music: 0.45, voice: 0.9, headphones: true,
}
export type Settings = typeof defaults
const SLOT = 'slamtastic'
function load(): Settings {
  try {
    const x = JSON.parse(localStorage.getItem(SLOT) ?? '{}'), out = { ...defaults, keys: { ...KEYS } } as Record<string, unknown>
    for (const [k, d] of Object.entries(defaults)) if (typeof x[k] === typeof d && !['keys', 'look', 'camos', 'auto', 'classes', 'gun', 'kit'].includes(k)) out[k] = x[k]
    if (x.auto && typeof x.auto === 'object' && typeof x.auto.quality === 'string' && typeof x.auto.maxPixels === 'number' && typeof x.auto.maxDpr === 'number') out.auto = x.auto
    // Older browsers saved quality/cap before auto-detect existed: treat non-default values as the player's own choice.
    if (x.pickedQuality === undefined && typeof x.quality === 'string' && x.quality !== defaults.quality) out.pickedQuality = true
    if (x.pickedCap === undefined && typeof x.cap === 'number' && x.cap !== defaults.cap) out.pickedCap = true
    for (const k of Object.keys(KEYS)) if (typeof x.keys?.[k] === 'string') (out.keys as Record<string, string>)[k] = x.keys[k]
    // Older pages knew one speed for all sights, one dead zone for both sticks and one volume for all but voices and music.
    for (const [now, was] of [['sensMid', 'sensAds'], ['sensFar', 'sensAds'], ['padMid', 'padAds'], ['padFar', 'padAds'], ['deadMove', 'dead'], ['marks', 'effects'], ['ambient', 'effects']]) if (x[now] === undefined && typeof x[was] === 'number') out[now] = x[was]
    const camos = tidyCamos(x.camos)
    Object.assign(out, held(tidyClasses(x.classes, x.gun)))
    out.camos = camos; out.look = { ...(x.look ? tidyLook(x.look) : plain()), gunCamo: camos[out.gun as number] ?? 0, sideCamo: camos[4] }
    return out as Settings
  } catch { return { ...defaults, ...held(tidyClasses(null)), look: { ...defaults.look }, camos: [...camos], keys: { ...KEYS } } }
}
export const settings = load()
/** The colours of our side and of theirs, as the player chose them: `sides()[0]` is ours. `onSettings` says when they may have changed, until what it answers is called. */
export const sides = (): readonly [ours: string, theirs: string] => [(FRIENDS[settings.friend] ?? FRIENDS[0])[1], (ENEMIES[settings.enemy] ?? ENEMIES[0])[1]]
/** Takes these classes, and the gun of the one in hand with its camouflage. */
export function hold(c: Classes) { Object.assign(settings, held(c)); settings.look.gunCamo = settings.camos[settings.gun]; settings.look.sideCamo = settings.camos[4] }
/** What is on our own gun of this kind: the class in hand says it, else the first class that has one. */
export const kitFor = (gun: number) => (gun === settings.gun ? settings.kit : settings.classes.list.find(c => c.gun === gun)?.kit ?? 0)
const ears = new Set<() => void>()
export const onSettings = (f: () => void) => { ears.add(f); return () => { ears.delete(f) } }
export function save() { try { localStorage.setItem(SLOT, JSON.stringify(settings)) } catch { /* A private window may refuse. The game goes on. */ } for (const f of ears) f() }
/** How many milliseconds ago something was written down, also across a reload. */
export const ago = (what: string) => { try { return Date.now() - Number(sessionStorage.getItem(what) ?? 0) } catch { return NaN } }
/** Whether something happened within the last `ms` already, and writes down that it did now. Where nothing can be kept the answer is yes: better to stop than to reload for ever. */
export function lately(what: string, ms: number) { const was = ago(what); try { sessionStorage.setItem(what, `${Date.now()}`) } catch { return true } return was < ms }
export const resetKeys = () => { settings.keys = { ...KEYS }; save() }
export type { Look }
