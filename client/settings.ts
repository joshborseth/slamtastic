/** What the player chose, kept in this browser. */
import type { Quality } from './gfx/view.ts'
import { plain, tidyCamos, tidyLook, type Look } from '../shared/look.ts'

export type Action = 'forward' | 'back' | 'left' | 'right' | 'jump' | 'crouch' | 'sprint' | 'fire' | 'ads' | 'reload' | 'swap' | 'melee' | 'nade' | 'use' | 'inspect' | 'scores'
export const ACTIONS: Record<Action, string> = { forward: 'Forward', back: 'Back', left: 'Left', right: 'Right', jump: 'Jump, hold for jetpack', crouch: 'Crouch, slide', sprint: 'Sprint', fire: 'Fire', ads: 'Aim', reload: 'Reload', swap: 'Switch gun', melee: 'Melee', nade: 'Grenade', use: 'Plant, defuse, ride a rope', inspect: 'Look at your gun', scores: 'Scoreboard' }
const KEYS: Record<Action, string> = { forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', jump: 'Space', crouch: 'KeyC', sprint: 'ShiftLeft', fire: 'Mouse0', ads: 'Mouse2', reload: 'KeyR', swap: 'KeyQ', melee: 'KeyV', nade: 'KeyG', use: 'KeyE', inspect: 'KeyT', scores: 'Tab' }
export const LAYOUTS = ['Default', 'Tactical', 'Bumper jumper', 'Bumper jumper tactical'] as const
export const CURVES = ['Linear', 'Standard', 'Dynamic'] as const

const camos = tidyCamos(null)
export const defaults = {
  name: '', look: { ...plain(), gunCamo: camos[0], sideCamo: camos[4] }, gun: 0, kit: 0, camos, seenIntro: false,
  sens: 4, sensAds: 1, invert: false, keys: KEYS, autoSprint: false,
  padX: 6, padY: 5, padAds: 0.85, dead: 0.08, curve: 2, layout: 0, flip: false, padInvert: false, assist: true, rumble: true, padAutoSprint: false,
  fov: 100, quality: 'balanced' as Quality, smooth: true, smear: 0.2, bob: 1, shake: 1, ping: true, fps: false, dot: true, full: true,
  volume: 0.8, effects: 1, music: 0.45, voice: 0.9, headphones: true,
}
export type Settings = typeof defaults
const SLOT = 'slamtastic'
function load(): Settings {
  try {
    const x = JSON.parse(localStorage.getItem(SLOT) ?? '{}'), out = { ...defaults, keys: { ...KEYS } } as Record<string, unknown>
    for (const [k, d] of Object.entries(defaults)) if (typeof x[k] === typeof d && !['keys', 'look', 'camos'].includes(k)) out[k] = x[k]
    for (const k of Object.keys(KEYS)) if (typeof x.keys?.[k] === 'string') (out.keys as Record<string, string>)[k] = x.keys[k]
    const camos = tidyCamos(x.camos)
    out.camos = camos; out.look = { ...(x.look ? tidyLook(x.look) : plain()), gunCamo: camos[out.gun as number] ?? 0, sideCamo: camos[4] }
    return out as Settings
  } catch { return { ...defaults, look: { ...defaults.look }, camos: [...camos], keys: { ...KEYS } } }
}
export const settings = load()
const ears = new Set<() => void>()
export const onSettings = (f: () => void) => { ears.add(f) }
export function save() { try { localStorage.setItem(SLOT, JSON.stringify(settings)) } catch { /* A private window may refuse. The game goes on. */ } for (const f of ears) f() }
/** How many milliseconds ago something was written down, also across a reload. */
export const ago = (what: string) => { try { return Date.now() - Number(sessionStorage.getItem(what) ?? 0) } catch { return NaN } }
/** Whether something happened within the last `ms` already, and writes down that it did now. Where nothing can be kept the answer is yes: better to stop than to reload for ever. */
export function lately(what: string, ms: number) { const was = ago(what); try { sessionStorage.setItem(what, `${Date.now()}`) } catch { return true } return was < ms }
export const resetKeys = () => { settings.keys = { ...KEYS }; save() }
export type { Look }
