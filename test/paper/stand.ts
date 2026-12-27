/** What stands in for picture, sound and network under the real pages: each takes about as long as the real thing, and does nothing. */
import { mock } from 'bun:test'
import { random, some } from './chance.ts'
import { anything, El } from './document.ts'
import { wait } from './time.ts'

/** Something of which every method can be called. */
const mute = (more: object = {}): any => new Proxy({ ...more } as Record<PropertyKey, unknown>, { get: (t, k) => k in t ? t[k] : k === 'then' ? undefined : () => {} })
const silent = (more?: object) => class { constructor() { return mute(more) } }
/** The file under `client` keeps all it has, but for these. */
const instead = async (file: string, more: object) => { const path = new URL(`../../client/${file}`, import.meta.url).pathname, was = await import(path); mock.module(path, () => ({ ...was, ...more })) }
/** How long a part of a map takes at most, in ms. */
export const slow = { map: 1600 }
/** Four parts of a load, which can be broken off after each. */
const parts = async (most: number, off: AbortSignal, step?: (n: number) => void) => { for (let i = 0; i < 4; i++) { await wait(100 + some(most)); off.throwIfAborted(); step?.(i / 4) } }

/** What is asked of the server without a line gets no answer, unless a test gives one. */
export const asked = { answer: (_: string): Promise<unknown> => new Promise(() => {}) }

/** A match on the screen, as far as the pages know of it. */
export class Game {
  booth = null; trainer = null; story = null; stats = null; last = null; ready = false; still = false; gone = false; winner = -1; final: [number, number] | null = null; onOver: (() => void) | null = null
  me: number; mode: number; meant: number; limit: number; kind: string; who: any[]; team: number; map: unknown; teams: unknown
  constructor(_view: unknown, world: any, _core: unknown, _input: unknown, _sound: unknown, _hud: unknown, public link: unknown, info: any) {
    this.me = info.seat; this.mode = this.meant = info.mode; this.limit = info.limit; this.kind = info.kind; this.who = info.who; this.map = world.map
    this.team = info.who.find((w: any) => w.seat === info.seat)?.team ?? 0; this.teams = info.teams ?? [{ name: 'A', crest: 0 }, { name: 'B', crest: 1 }]
  }
  get over() { return this.winner >= 0 }
  async prepare(step: (n: number) => void, off: AbortSignal) { await parts(900, off, step); this.ready = true }
  close(winner: number) { this.final = [0, 0]; this.winner = winner; void wait(3000 + some(7000)).then(() => { if (!this.gone) this.onOver?.() }) }
  setWho(who: any[]) { this.who = who } table() { return [] } dispose() { this.gone = true } frame() {} onMark() {} onSnapshot() {}
}
/** The front end's place behind the pages. */
class Stage { constructor() { const s = mute({ on: false, busy: false, open: async (_: unknown, off: AbortSignal) => { await wait(300); off.throwIfAborted(); s.on = true }, close: () => { s.on = false }, rack: async () => {} }); return s } }

await instead('gfx/breath.ts', { breath: async () => {}, picture: () => wait(16) })
await instead('gfx/world.ts', { placeAhead() {}, loadWorld: async (id: string, _: unknown, off: AbortSignal, step?: (n: number) => void) => { await parts(slow.map, off, step); return { map: { id, name: id, exposure: 1 }, sky: {}, dispose() {} } } })
await instead('gfx/view.ts', { View: silent({ lost: false, quality: 'balanced', sharedMemory: false, look: {}, pace: mute(), camera: anything, renderer: anything, warm: () => wait(100) }) })
await instead('gfx/soldier/wardrobe.ts', { gather: async () => {} })
await instead('gfx/hands/kit.ts', { device() {} })
await instead('hud/arms.ts', { drawArms: async () => {} })
await instead('hud.ts', { Hud: silent({ ahead: async () => {}, heard: mute() }) })
await instead('match/early.ts', { early() {}, hurry: () => ({ lit() {}, end: async () => {} }) })
await instead('match/alone.ts', { Alone: silent({ commands: () => true }) })
await instead('game.ts', { Game })
/** Hands that hold what they are told to hold. */
class Hands { constructor() { const me: any = mute({ using: 'mouse', playing: false, only: null, padName: '', take(u: string) { if (me.using === u) return; me.using = u; me.onChange() }, hold(only: string | null) { me.only = only; if (only) me.take(only) } }); return me } }
await instead('input.ts', { Input: Hands, dropLock() {}, lockedElement: () => null, pads: () => [] })
await instead('audio.ts', { Sound: silent() })
await instead('tune.ts', { Tune: silent({ busy: false, waits: false, hz: 0, measures: false }) })
await instead('ahead.ts', { ahead: { bring() {}, far: () => ({ have: 1, all: 1, speed: 1 }), at: () => null } })
await instead('caster/shelf.ts', { shelve() {}, shelf: () => [] })
await instead('ui/stage.ts', { Stage })
await instead('ui/strip.ts', { ClassStrip: silent({ root: new El(), pad: () => false }) })
await instead('ui/typer.ts', { Typer: silent({ root: new El(), up: false }) })
await instead('ui/api.ts', { api: (path: string) => asked.answer(path), matchOf: () => new Promise(() => {}) })
// Codes, crests and drafts are drawn by the hall itself: the same ones every time.
Math.random = random
