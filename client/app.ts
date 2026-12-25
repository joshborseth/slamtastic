/** Everything around a match: which page is up, the account, queues and lobbies, and getting in and out. The pages are in client/ui/pages. */
import type { Core } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import { tidyClasses, type Classes } from '../shared/classes.ts'
import { tidyLook } from '../shared/look.ts'
import type { Input as InputKind, LobbyState, Queue, Result, ToClient, Who } from '../shared/net.ts'
import { ahead } from './ahead.ts'
import { early, hurry } from './match/early.ts'
import { Sound } from './audio.ts'
import { line } from './file.ts'
import { Game, type GameInfo } from './game.ts'
import { DEFAULT_FIT, describeChoice, initialChoice, manualFit, probeMachine, quantile, refineAfterMatch, refineFromProbe, stableHz } from './gfx/auto.ts'
import { isCompiling } from './gfx/passes.ts'
import { breath } from './gfx/breath.ts'
import { device, trolley } from './gfx/hands/kit.ts'
import { spread } from './gfx/spread.ts'
import { press } from './gfx/squeeze.ts'
import { gather } from './gfx/soldier/wardrobe.ts'
import { QUALITY, View, type Quality } from './gfx/view.ts'
import { loadWorld, placeAhead, type Plan, type World } from './gfx/world.ts'
import { Hud } from './hud.ts'
import { drawArms } from './hud/arms.ts'
import { dropLock, Input, lockedElement, type PadButton } from './input.ts'
import { Alone, Net } from './link.ts'
import { hold, lately, onSettings, save, settings, sides } from './settings.ts'
import { api, type Me } from './ui/api.ts'
import { setPad } from './ui/glyphs.ts'
import { begin, focusables, h, later, steer, sticks } from './ui/kit.ts'
import { Loading } from './ui/loading.ts'
import { account, recovery } from './ui/pages/account.ts'
import { career } from './ui/pages/career.ts'
import { credits } from './ui/pages/credits.ts'
import { home } from './ui/pages/home.ts'
import { lobby } from './ui/pages/lobby.ts'
import { locker } from './ui/pages/locker.ts'
import type { Page } from './ui/pages/page.ts'
import { pause } from './ui/pages/pause.ts'
import { play } from './ui/pages/play.ts'
import { queued, ranked } from './ui/pages/ranked.ts'
import { results } from './ui/pages/results.ts'
import { settingsPage } from './ui/pages/settings.ts'
import { Stage } from './ui/stage.ts'
import { ClassStrip } from './ui/strip.ts'
import { Typer } from './ui/typer.ts'

const PAGES: Record<string, (app: App) => Page> = { home, play, ranked, queue: queued, lobby, locker, settings: settingsPage, credits, career, account, recovery, pause, results }
/** What the game counts of its own accord, for the page after the match. */
export type Story = { medals: Map<string, number>; streak: number; longest: number; shots: number; hits: number; heads: number }

export class App {
  readonly view: View; readonly input: Input; readonly sound = new Sound(); readonly hud: Hud; readonly net = new Net(); readonly settings = settings
  readonly stage: Stage
  me: Me = null; lobby: LobbyState | null = null; queue: Extract<ToClient, { t: 'queue' }> | null = null; game: Game | null = null
  /** How the match went, once it is over. */
  ended: { winner: number; result: Result; until: number; then: { map: string; mode: number } | null; ready: [number, number]; alone: boolean } | null = null
  /** Which tab each page was left on, and what the leaderboard shows. */
  readonly tab: Record<string, number> = {}; /** A new recovery code, for as long as its page is up. */ code = ''; readonly board = { queue: 'duel' as Queue, input: 'pad' as InputKind }
  /** True while the focus moves by buttons or arrow keys, not by the mouse. */
  steered = false
  private ui = h('div', { class: 'ui' }); private toastBox = h('div', { class: 'toasts' }); private load = new Loading(); private strip = new ClassStrip(this); private typer = new Typer(name => this.sound.play(name, { gain: 0.5 }))
  private world: World | null = null; private screen = ''; private stack: string[] = []; private page: Page = { body: [] }
  private entry: [GameInfo, InputKind | null, boolean] | null = null; private losses = [-1e9, -1e9]
  /** What is on its way behind the loading screen: the range, which is the page's own, or a match of the server's. */
  private coming: 'range' | 'match' | null = null
  private loading: Promise<void> = Promise.resolve(); private task = new AbortController(); private paused = false; private drawing = false; private frames = 0; private fpsAt = 0; private fps = 0
  private hz = 0; private rawDts: number[] = []; private activeUntil = 0; private menuBusy = false; private pinned = false
  private probe: { dts: number[]; quietMs: number; quietSince: number; collecting: boolean; since: number } | null = null
  private matchRun: { dts: number[]; partSum: number; partN: number; seconds: number; frames: number; warmup: number } | null = null

  constructor(readonly core: () => Promise<Core>, canvas: HTMLCanvasElement) {
    this.view = new View(canvas)
    const gl = this.view.renderer.getContext() as WebGL2RenderingContext
    const machine = probeMachine(gl, press.compressed)
    const pinned = this.readPin()
    if (pinned) {
      this.pin(pinned.quality, pinned.cap)
    } else {
      if (!settings.auto || settings.auto.renderer !== machine.renderer) {
        const c = initialChoice(machine)
        settings.auto = { ...c, renderer: machine.renderer, probed: false, corrected: false }
        if (!settings.pickedQuality) settings.quality = c.quality
        if (!settings.pickedCap) settings.cap = c.cap
        save()
      }
      this.applyQuality()
    }
    this.view.onLost = () => this.lost(); this.view.onBack = () => this.mend(); this.input = new Input(canvas); this.stage = new Stage(this.view, canvas, name => this.sound.play(name))
    this.hud = new Hud(document.body); document.body.append(this.strip.root, this.ui, this.typer.root, this.toastBox, this.load.root); line.dropped = () => this.load.waits()
    this.input.onMenu = () => { if (this.game && !this.paused) this.pause() }
    this.input.onChange = () => { document.body.dataset.using = this.input.using; this.tellMe(); if (this.screen) this.fresh() }
    document.body.dataset.using = this.input.using; onSettings(() => this.paint()); this.paint()
    this.input.onPad((b, repeat) => { this.activeUntil = performance.now() + 1400; this.pad(b, repeat) })
    this.net.onMessage = m => this.told(m); this.net.onSnapshot = (s, raw) => { if (this.game && this.game.link === this.net) this.game.onSnapshot(s, raw) }; this.net.onState = () => this.status()
    window.addEventListener('keydown', e => this.key(e))
    // The mouse carries the focus with it, so there is only ever one thing that is lit.
    this.ui.addEventListener('pointermove', e => { this.activeUntil = performance.now() + 1400; this.steered = false; const t = (e.target as HTMLElement).closest<HTMLElement>('button,input,.row'), f = t?.matches('label') ? t.querySelector('input') : t; if (f && !e.buttons && document.activeElement !== f && !(f instanceof HTMLInputElement && f.type !== 'range')) { const typing = document.activeElement instanceof HTMLInputElement && document.activeElement.type !== 'range'; if (!typing) f.focus({ preventScroll: true }) } })
    this.ui.addEventListener('focusin', () => this.sound.play('hover', { gain: 0.5 }))
    this.ui.addEventListener('click', e => { this.activeUntil = performance.now() + 1400; const b = (e.target as HTMLElement).closest('button:not(.back)'); if (b) this.sound.play(b.classList.contains('toggle') ? 'toggle' : 'select', { gain: 0.6 }) })
    this.ui.addEventListener('input', e => { this.activeUntil = performance.now() + 1400; if ((e.target as HTMLInputElement).type === 'range') this.sound.play('toggle', { gain: 0.35 }) })
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.input.playing && !this.input.locked) this.pause()
      if (!document.hidden) this.view.cut = true
      this.sound.hidden(document.hidden, !!this.game)
    })
    for (const ev of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(ev, () => { if (this.screen) this.fresh() })
  }
  /** Both sides in the colours the player chose, for everything the page draws. */
  private paint() { const [ours, theirs] = sides(), s = document.documentElement.style; s.setProperty('--ours', ours); s.setProperty('--theirs', theirs) }
  get name() { return this.me?.name || settings.name }
  get inMatch() { return !!this.game }
  /** The page that is up. */
  get at() { return this.screen }
  /** The best rating of whoever is logged in. */
  best() { return [...(this.me?.ratings ?? [])].sort((a, b) => b.rating - a.rating)[0] }

  // ---- Starting up ----
  async start() {
    ahead.bring('front', 4); this.load.bar(0.3)
    void api<Me>('me').then(m => { if (m) this.wearMine(m); this.net.open(); if (this.screen === 'home') this.fresh() }).catch(() => this.net.open())
    const code = new URLSearchParams(location.search).get('join')
    this.show('home')
    if (code) { history.replaceState(null, '', '/'); this.net.say({ t: 'join', code }) }
    let last = performance.now(), rawLast = last
    // A cap leaves out whole frames of the screen, on an even beat. A tiny grace prevents losing every other tick on a screen of that exact rate.
    let due = last
    const tick = (now: number) => {
      const rawDt = now - rawLast; rawLast = now
      if (document.hidden) {
        if (!this.game) { last = due = now; return }
      }
      // Track the screen's native refresh rate passively from a consistent window of uncapped frames (ignores jitter and uncapped benchmarks).
      if (!document.hidden && rawDt > 3.6 && rawDt < 19.5) {
        this.rawDts.push(rawDt); if (this.rawDts.length > 30) this.rawDts.shift()
        if (this.rawDts.length >= 20) { const seen = stableHz(this.rawDts); if (seen > 0) this.hz = seen }
      }
      const inPlay = !!this.game && !this.paused && !this.load.up && this.screen !== 'results'
      // Battery/heat throttling in menus applies to shared-memory laptops; discrete cards draw at full display rate.
      const menuCap = this.view.sharedMemory ? (this.stage.busy || now < this.activeUntil ? 60 : 30) : 0
      const probing = !!this.probe && !this.menuBusy && !press.busy && !isCompiling()
      const cap = inPlay ? settings.cap : probing ? 0 : menuCap ? (settings.cap ? Math.min(settings.cap, menuCap) : menuCap) : settings.cap
      if (!document.hidden && cap > 0 && (!this.hz || cap < this.hz - 3)) {
        // Buttons are read all the same: a menu answers with the next frame of the screen.
        if (now < due - 1.5) { if (!inPlay) this.input.poll(0); return }
        due = Math.max(due + 1000 / cap, now)
      } else due = now
      const dt = Math.min(0.1, Math.max(0.0005, (now - last) / 1000)); last = now; this.frame(now, dt, inPlay)
    }
    // The next frame is asked for before anything else, always. Whoever leaves out one request, say to wait for the card, waits 16 ms for the answer to the next one: 4, 4, 22, 4, 4, 22.
    const loop = (now: number) => { requestAnimationFrame(loop); tick(now) }
    requestAnimationFrame(loop)
    void this.load.hide()
    await this.home(); if (!this.game && !this.coming) this.sound.music('theme')
  }
  /** One place is set up at a time. Whoever wants another one says so here, and the work on the last one ends at its next stop. */
  private turnTo() { this.task.abort(); return (this.task = new AbortController()).signal }
  /** Back to the gun room. The menus work at once, over a still picture of it, until the real thing is ready. */
  private home() {
    const off = this.turnTo()
    document.body.classList.add('still')
    return this.loading = this.loading.then(async () => {
      if (off.aborted || this.game) return
      await this.bring('front', off)
      await this.stage.open(this.world!, off); off.throwIfAborted()
      await this.view.warm(off); off.throwIfAborted(); await this.drawn()
      if (off.aborted) return
      document.body.classList.remove('still')
      this.menuBusy = true
      if (!this.pinned && settings.auto && !settings.auto.probed && !this.game) { this.view.pace.forget(); this.probe = { dts: [], quietMs: 0, quietSince: 0, collecting: false, since: performance.now() } }
      void this.stage.rack().then(() => drawArms(this.view.renderer)).catch(() => {}).finally(() => { this.menuBusy = false })
    }).catch(e => { if (off.aborted) return; console.error(e); setTimeout(() => { if (!off.aborted) void this.home() }, 8000) })
  }
  private async bring(id: string, off: AbortSignal, step?: (n: number) => void, lit?: (p: Plan) => void) {
    if (this.world?.map.id === id) return
    // Nothing is drawn until the new place is whole: a first frame of half of it would stop the page to compile.
    this.drawing = false
    this.view.world(null); this.world?.dispose(); this.world = null
    this.world = await loadWorld(id, this.view, off, step, lit)
    this.view.world(this.world); this.world.sky.onBolt = (far, dir) => this.sound.thunder(far, dir)
  }

  /** Draws from now on, and waits until the first frames, which are slow, are over. */
  private async drawn() { this.drawing = true; for (let i = 0; i < 3; i++) await new Promise(r => setTimeout(r, 20)).then(() => new Promise(requestAnimationFrame)) }

  // ---- The graphics card gave up ----
  /** It has let go of everything. Mostly it comes back by itself within a second. If not, only a fresh page helps, but not again and again. */
  private lost() {
    const now = performance.now(), often = now - this.losses[0] < 180000; this.losses = [this.losses[1], now]
    this.drawing = this.input.playing = false; this.input.unlock(); this.load.stopped(often)
    if (!often) setTimeout(() => {
      if (!this.view.lost) return
      if (lately('lost', 60_000)) this.load.stopped(true); else location.reload()
    }, 6000)
  }
  /** The card is back, and empty. The place is built again, and whoever was in a match gets back into it. The second time in a while means it was too much for the card. */
  private mend() {
    this.view.pace.forget()
    if (this.losses[1] - this.losses[0] < 180000) { const q = this.view.quality === 'cinematic' ? 'balanced' : 'competitive'; if (q !== this.view.quality) { this.view.setQuality(q); this.toast('Quality lowered: the graphics card could not keep up.') } }
    this.drawing = true; this.task.abort()
    this.loading = this.loading.then(() => { this.view.world(null); this.world?.dispose(); this.world = null })
    if ((this.game || this.coming) && this.entry) this.begin({ ...this.entry[0], who: this.game?.who ?? this.entry[0].who }, this.entry[1], this.entry[2]); else void this.home().then(() => { if (!this.game) void this.load.hide() })
  }

  // ---- In and out of matches ----
  private begin(info: GameInfo, only: InputKind | null, alone = false) {
    const off = this.turnTo(); this.entry = [info, only, alone]; this.coming = alone ? 'range' : 'match'
    ahead.bring(info.map, 4); this.load.match(info); this.sound.music('load')
    this.loading = this.loading.then(async () => {
      if (off.aborted) return
      this.end(); this.show(''); this.pack(info.who); const sooner = hurry(this.view, off)
      const [core] = await Promise.all([this.core(), this.bring(info.map, off, n => this.load.step(n * 0.5), sooner.lit)])
      await sooner.end(); off.throwIfAborted()
      this.stage.close(); document.body.classList.remove('still')
      let link: Net | Alone = this.net
      if (alone) link = new Alone(core, this.world!.map, settings.gun, settings.kit)
      const game = new Game(this.view, this.world!, core, this.input, this.sound, this.hud, link, info)
      if (link instanceof Alone) { link.onSnapshot = (s, raw) => game.onSnapshot(s, raw); link.onMark = m => game.onMark(m) }
      this.input.only = only; this.game = game; this.ended = null; this.paused = false
      game.onOver = () => { if (this.game === game && this.ended) { this.finishMatchCheck(); this.input.playing = this.paused = false; this.input.unlock(); document.body.classList.remove('playing'); this.stack = []; this.sound.music('theme'); this.show('results') } }
      await game.prepare(n => this.load.step(0.5 + n * 0.5))
      if (this.game !== game) return
      await this.drawn()
      if (this.game !== game) return
      await this.load.hide()
      if (this.game !== game) return
      this.sound.music(''); this.play()
      if (link instanceof Alone) link.commands([])
    })
    .catch(e => { if (off.aborted) return; console.error(e); void this.load.hide(); this.toast('That match could not be loaded. Check your connection.'); this.net.say({ t: 'leave' }); this.leave() })
  }
  /** Back on a new line, and the match on the screen, or behind the loading screen, is still the same: it just goes on. */
  private goesOn(m: GameInfo) {
    const was = this.entry?.[0], g = this.game
    if (!was || !m.run || was.run !== m.run || was.seat !== m.seat || !(g ? g.link === this.net : this.coming === 'match')) return false
    was.who = m.who; g?.setWho(m.who); return true
  }
  /** People, their clothes and the letters of the HUD are the same on every map: they are made while the map still comes. */
  private pack(who: Who[]) { for (const w of who) gather(w.look).catch(() => {}); drawArms(this.view.renderer).then(() => this.hud.ahead(this.view, who)).catch(() => {}); void breath().then(trolley).then(breath).then(device) }
  /** Hands the controls to the match. */
  play() {
    this.coming = null; this.paused = false; this.input.playing = true; this.show(''); document.body.classList.add('playing'); if (this.input.using === 'mouse') this.input.lock()
    if (!this.pinned && settings.auto && !settings.auto.corrected && !this.matchRun && this.game && this.game.kind !== 'range') { this.view.pace.forget(); this.matchRun = { dts: [], partSum: 0, partN: 0, seconds: 0, frames: 0, warmup: 3 } }
  }
  private pause() { this.paused = true; this.input.playing = false; this.input.unlock(); document.body.classList.remove('playing'); this.stack = []; this.show('pause') }
  private end() { this.finishMatchCheck(); this.matchRun = null; this.game?.dispose(); this.game = null; this.strip.frame(); this.hud.stop(); this.input.playing = false; this.input.only = null; this.input.unlock(); document.body.classList.remove('playing'); this.ended = null; this.paused = false }
  private leave() {
    this.coming = null; this.end(); this.lobby = null; this.queue = null; this.stack = []
    void this.home()
    this.sound.music('theme'); this.show('home')
  }
  /** Out of the match, or out of the queue, by choice. */
  quit() { if (this.game?.kind !== 'range') this.net.say({ t: 'leave' }); this.leave(); this.catchUp() }
  /** From the page after a ranked match: the same thing once more. */
  again() { const q = this.ended?.result?.queue ?? 'duel'; this.quit(); this.queueUp(q) }
  quick(mode: number) {
    this.full(); this.catchUp(); this.load.find(mode); this.net.say({ t: 'quick', mode })
    setTimeout(() => { if (!this.game && this.net.state !== 'open') { this.load.hide(); this.toast('The server cannot be reached. Trying again.') } }, 5000)
  }
  queueUp(queue: Queue) { this.full(); this.catchUp(); this.net.say({ t: 'ranked', queue, input: this.input.using }) }
  host() { this.full(); this.catchUp(); this.net.say({ t: 'host' }) }
  range() { this.full(); this.net.say({ t: 'leave' }); this.begin({ map: 'range', mode: L.M_RANGE, limit: 0, kind: 'range', seat: 0, warm: false, who: [{ seat: 0, team: 0, name: this.name || 'You', look: settings.look, gun: settings.gun, kit: settings.kit, pad: false, away: false, guest: true }] }, null, true) }
  full() {
    const doc = document as Document & { webkitFullscreenElement?: Element }, el = document.documentElement as HTMLElement & { webkitRequestFullscreen?(): void }
    if (!settings.full || doc.fullscreenElement || doc.webkitFullscreenElement) return
    try { Promise.resolve(el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : el.webkitRequestFullscreen?.()).catch(() => {}) } catch {}
  }
  /** Reads an optional test pin from `?quality=...` or `window.pin` so benchmarks always measure the exact quality requested. */
  private readPin(): { quality: Quality; cap: number } | null {
    const valid = (v: unknown): v is Quality => v === 'competitive' || v === 'balanced' || v === 'cinematic'
    const params = new URLSearchParams(location.search), qParam = params.get('quality'), capParam = params.get('cap')
    if (valid(qParam)) return { quality: qParam, cap: capParam !== null && Number.isFinite(+capParam) ? Math.max(0, +capParam) : 0 }
    const w = (window as { pin?: Quality | { quality?: Quality; cap?: number } }).pin
    if (valid(w)) return { quality: w, cap: 0 }
    if (w && typeof w === 'object' && valid(w.quality)) return { quality: w.quality, cap: typeof w.cap === 'number' && Number.isFinite(w.cap) ? Math.max(0, w.cap) : 0 }
    return null
  }
  /** Pins quality, cap and desktop-standard render ceiling for repeatable tests, disabling auto-probes and post-match adjustments. */
  pin(q: Quality, cap = 0) {
    this.pinned = true; this.probe = null; this.matchRun = null
    settings.quality = q; settings.pickedQuality = true; settings.cap = cap; settings.pickedCap = true
    if (settings.auto) settings.auto = { ...settings.auto, probed: true, corrected: true }
    this.view.configure(q, manualFit(q, { ...DEFAULT_FIT, quality: q, cap, tier: 'mid', why: 'Pinned for test' }))
  }
  /** Applies the current quality and picture-size fit to the renderer. */
  applyQuality() {
    if (this.pinned) return
    const a = settings.auto
    if (a) this.view.configure(settings.quality, settings.pickedQuality ? manualFit(settings.quality, a) : a)
    else this.view.setQuality(settings.quality)
  }
  /** Plain-English summary of what was chosen for this machine and why, shown in Settings. */
  pictureNote() {
    const a = settings.auto, c = this.view.renderer.domElement, r = this.view.renderSize
    if (this.pinned) return `Pinned for testing: ${settings.quality} at ${r.width}×${r.height}.`
    if (!a) return ''
    return describeChoice(a, settings.quality, settings.cap, r.width, r.height, c.width, c.height, { quality: settings.pickedQuality, cap: settings.pickedCap })
  }
  /** Finishes the short first-start menu measurement only after loading and shader compilation are completely quiet for 1 s without a long frame. */
  private stepProbe(now: number, dt: number) {
    const p = this.probe; if (!p || this.pinned || document.hidden || this.game) { this.probe = null; return }
    const ms = dt * 1000, busy = this.menuBusy || press.busy || isCompiling()
    if (!p.collecting) {
      if (busy) { p.quietMs = 0; p.quietSince = 0; return }
      if (!p.quietSince) p.quietSince = now
      // A single dropped 60 Hz vblank (33 ms) is not a loading stall; wait for 1 s without a >55 ms stall, or 3.5 s of quiet loading on genuinely slow laptops.
      if (ms > 55) p.quietMs = 0; else p.quietMs += ms
      if (p.quietMs >= 1000 || now - p.quietSince >= 3500) { p.collecting = true; p.since = now; p.dts = []; this.view.pace.forget() }
      return
    }
    // If background loading or compilation starts mid-probe, reset rather than letting a stall brand a fast laptop slow.
    if (busy) { p.collecting = false; p.quietMs = 0; p.quietSince = 0; p.dts = []; this.view.pace.forget(); return }
    if (ms > 2 && ms < 120) p.dts.push(ms)
    if (p.dts.length < 28 && now - p.since < 2000) return
    this.probe = null
    const a = settings.auto; if (!a || a.probed) { this.view.pace.forget(); return }
    const hz = stableHz(p.dts) || this.hz
    if (hz > 0) this.hz = hz
    const next = refineFromProbe(a, { medianMs: quantile(p.dts, 0.5), gpuMs: this.view.pace.medianMs(), hz, frames: p.dts.length }, { quality: settings.pickedQuality, cap: settings.pickedCap })
    this.view.pace.forget()
    settings.auto = { ...next, renderer: a.renderer, probed: true, corrected: a.corrected }
    if (!settings.pickedQuality) settings.quality = next.quality
    if (!settings.pickedCap) settings.cap = next.cap
    save(); this.applyQuality()
    if (this.screen === 'settings') this.fresh()
  }
  /** Quiet one-time adjustment after the first real match using frame times and Pace alone. */
  private finishMatchCheck() {
    const run = this.matchRun, a = settings.auto; this.matchRun = null
    if (!run || this.pinned || !a || a.corrected) return
    if (run.seconds < 15 || run.frames < 240) return
    const next = refineAfterMatch(a, { medianMs: quantile(run.dts, 0.5), p95Ms: quantile(run.dts, 0.95), gpuMs: null, avgPart: run.partN ? run.partSum / run.partN : 1, paceOn: settings.smooth, hz: this.hz, seconds: run.seconds, frames: run.frames }, { quality: settings.pickedQuality, cap: settings.pickedCap })
    settings.auto = { ...next, renderer: a.renderer, probed: true, corrected: true }
    if (!settings.pickedQuality) settings.quality = next.quality
    if (!settings.pickedCap) settings.cap = next.cap
    save(); this.applyQuality()
  }
  /** Looking around with the settings as they are now. */
  tryOut() { this.range() }

  private told(m: ToClient) {
    switch (m.t) {
      case 'welcome': if ((m.account ? m.name : '') !== (this.me?.name ?? '')) this.whoNow(); return
      // A newer server cannot talk to this page. One reload brings the new one, unless something in between keeps handing out the old.
      case 'old': if (lately('old', 60_000)) this.toast('Slamtastic was updated. Reload the page.'); else location.reload(); return
      case 'home': if (m.why) this.toast(m.why); if (this.coming === 'range' && !m.why) return; if (this.coming) { this.load.hide(); this.leave(); return } if (this.ended && this.screen === 'results' && !m.why) { this.ended.alone = true; return } if (!this.game) this.load.hide(); if (this.game?.kind === 'range' && !m.why) return; if (this.game && this.game.kind !== 'range') { if (!m.why && !this.ended) this.toast('That match went on without you.'); this.leave(); return } this.queue = null; this.lobby = null; this.stage.lobby(null); if (['queue', 'lobby'].includes(this.screen)) { this.stack = []; this.show('home') } return
      case 'queue': this.queue = m; if (this.screen !== 'queue') this.show('queue'); else this.fresh(); return
      case 'lobby': {
        const was = this.game && this.game.kind !== 'range'
        if (was || this.coming) { this.load.hide(); this.leave() } else if (this.game) this.end()
        this.lobby = m.lobby; this.stage.lobby(m.lobby)
        if (this.screen === 'locker') return
        if (this.screen !== 'lobby') { this.stack = ['home']; this.show('lobby', false) } else this.fresh()
        return
      }
      case 'match': { if (this.goesOn(m)) return; if (this.queue) { this.sound.say('found', 4); this.sound.play('found') } this.queue = null; this.lobby = null; this.stage.lobby(null); this.begin(m, m.input); return }
      // Whoever comes in while the match is still loading is part of it too.
      case 'who': if (this.entry) this.entry[0].who = m.who; this.game?.setWho(m.who); return
      case 'ready': if (this.ended) this.ended.ready = [m.ready, m.of]; return
      case 'mark': this.game?.onMark(m); return
      case 'result': {
        const g = this.game; if (!g || (this.ended && g.winner >= 0)) return
        g.winner = m.winner; this.ended = { winner: m.winner, result: m.result, until: performance.now() + m.next * 1000, then: m.then, ready: [0, 0], alone: false }; this.look()
        if (this.paused) this.play()
        if (m.result) void api<Me>('me').then(x => { this.me = x }).catch(() => {})
      }
    }
  }
  /** Both sides' points. */
  tally(): [number, number] | null { const m = this.game?.last?.match; return m ? [m[L.Match.score_a], m[L.Match.score_b]] : null }
  story(): Story | null { return this.game?.story ?? null }

  // ---- Who we are ----
  private wearMine(m: NonNullable<Me>) { this.me = m; settings.name = m.name; if (m.look) settings.look = tidyLook(m.look); if (m.camos) settings.camos = m.camos; hold(m.classes ? tidyClasses(m.classes) : settings.classes); save(); this.stage.dress() }
  /** Whoever began a match before the answer came plays it to the end as the guest they were. */
  signedIn(m: NonNullable<Me>) { this.wearMine(m); this.late = true; if (!this.game && !this.coming) this.catchUp() }
  private late = false
  private catchUp() { if (this.late) { this.late = false; this.net.again() } }
  signOut(all = false) { void api('logout', { all }).then(() => { this.me = null; this.net.again(); this.toast(all ? 'Logged out everywhere.' : 'Logged out.'); if (this.screen === 'account') this.back(); else this.fresh() }, (e: Error) => this.toast(e.message)) }
  /** The server takes us for somebody else than this page does: logged out from somewhere else, or another window of this browser changed who we are. */
  private whoNow() {
    if (this.late) return
    void api<Me>('me').then(m => { if (m?.name === this.me?.name) return; if (m) { this.wearMine(m); this.toast(`You are logged in as ${m.name}.`) } else { this.me = null; this.toast('You were logged out. Log in again.') } if (this.screen) this.fresh() }).catch(() => {})
  }
  private lastMe = ''
  private tellMe() { const s = JSON.stringify([this.name, settings.look, this.input.using]); if (s === this.lastMe || this.net.state !== 'open') return; this.lastMe = s; this.net.say({ t: 'me', name: settings.name, look: settings.look, pad: this.input.using === 'pad' }) }
  /** Saves here, and with the account a moment later. */
  changed() { save(); later('keep', () => { this.tellMe(); if (this.me) void api('keep', { look: settings.look, gun: settings.gun, camos: settings.camos, classes: settings.classes }).catch(() => {}) }, 700) }
  dress() { this.changed(); later('dress', () => this.stage.dress(), 60) }
  /** When another class is in our hands: in the middle of a life it waits for the next one. */
  get counts() { const g = this.game; return !g || g.kind === 'range' || (g.alive && g.last?.match[L.Match.phase] === 0) ? 'at once' : 'from your next life' }
  /** Takes one of the five classes. */
  takeClass(i: number) {
    const c = settings.classes, g = this.game
    if (!c.list[i] || (i === c.at && !g)) return
    // On the range a gun from the table may be in our hands instead, so the one we have counts as another.
    this.setClasses({ ...c, at: i }, true)
  }
  /** These are the five from now on. Everybody who has to know hears what is in our hands, if that is another gun now. */
  setClasses(c: Classes, again = false) {
    const { gun, kit } = settings; hold(c)
    if (gun === settings.gun && kit === settings.kit && !again) return this.changed()
    this.dress(); (this.game?.link ?? this.net).gun(settings.gun, settings.kit)
  }

  // ---- Every frame ----
  private frame(now: number, dt: number, inPlay: boolean) {
    this.view.motion = settings.smear; this.view.bright = settings.bright; this.view.pace.on = settings.smooth; this.view.pace.goal = Math.min(QUALITY[this.view.quality].frames, settings.cap || 999)
    if (inPlay) this.view.pace.frame(dt); else if (!this.game) this.view.pace.part = 1
    this.frames++; if (now - this.fpsAt > 500) { this.fps = Math.round((this.frames * 1000) / (now - this.fpsAt)); this.frames = 0; this.fpsAt = now; this.hud.numbers([settings.fps && `${this.fps} fps`, settings.ping && this.game && this.game.link === this.net && `${Math.round(this.net.ping)} ms`].filter(Boolean).join('   ')) }
    spread.haste = this.load.up
    const g = this.game
    if (g) {
      if (!this.load.up) { g.frame(now, dt); this.strip.frame() } else if (this.load.ask) this.input.poll(dt)
    } else {
      this.input.poll(dt); this.view.handsOn = false
      const look = this.view.look; look.exposure = this.world?.map.exposure ?? 1; look.hurt = look.blur = look.dark = look.flash = 0
      this.stage.frame(dt)
    }
    if (this.screen) { if (setPad(this.input.padName) && this.input.using === 'pad') this.fresh(); this.page.frame?.(dt); this.scroll(dt) }
    if (this.drawing && !document.hidden) this.view.draw(now / 1000)
    if (this.probe) this.stepProbe(now, dt)
    if (inPlay && this.matchRun && !document.hidden) {
      const r = this.matchRun
      if (r.warmup > 0) r.warmup -= dt
      else {
        r.seconds += dt; r.frames++; r.partSum += this.view.pace.part; r.partN++
        const ms = dt * 1000; if (ms > 2 && ms < 120) { if (r.dts.length < 1800) r.dts.push(ms); else r.dts[r.frames % 1800] = ms }
      }
    }
  }
  /** The right stick scrolls whatever is long. */
  private scroll(dt: number) { const y = sticks()[3]; if (!y || this.page.stick || (this.stage.on && this.screen === 'locker')) return; const s = this.ui.querySelector<HTMLElement>('.scroll,.shelf'); if (s) s.scrollTop += y * dt * 1400 }

  // ---- Keys and buttons in menus ----
  private key(e: KeyboardEvent) {
    if (this.load.ask) return this.load.ask.focus()
    // A key that somebody has waited for does nothing else.
    if (this.input.playing || !this.screen || e.defaultPrevented) return
    this.activeUntil = performance.now() + 1400
    if (e.code === 'Escape') { e.preventDefault(); if (lockedElement()) dropLock(); else this.back(); return }
    const typing = e.target instanceof HTMLInputElement && e.target.type !== 'range'
    const d = ({ ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' } as Record<string, PadButton>)[e.code]
    if (d && !(typing && (d === 'left' || d === 'right'))) { e.preventDefault(); this.steered = true; steer(this.ui, d); return }
    if (typing || e.repeat) return
    if (e.code === 'KeyQ' || e.code === 'KeyE') this.turnTab(e.code === 'KeyE' ? 1 : -1); else if (this.page.key?.(e.code)) this.steered = true
  }
  private pad(b: PadButton, repeat: boolean) {
    const { ask } = this.load; if (ask) { if (b === 'a') ask.click(); return }
    if (this.input.playing) { if (this.strip.pad(b)) return; if (b === 'start') this.pause(); return }
    this.activeUntil = performance.now() + 1400
    if (this.typer.up) return this.typer.pad(b)
    // No button here can be the key somebody waits for, so any of them calls that off.
    const waits = this.input.uncatch(); if (waits) { waits(''); if (b === 'a' || b === 'b') return }
    if (!this.screen || (repeat && (b === 'x' || b === 'lb' || b === 'rb')) || this.page.pad?.(b)) return
    this.steered = true
    if (b === 'start') { if (this.inMatch && this.paused) this.play(); return }
    if (b === 'up' || b === 'down' || b === 'left' || b === 'right') { steer(this.ui, b); return }
    if (b === 'a') { const a = document.activeElement as HTMLElement | null; if (a && this.fields().includes(a as HTMLInputElement)) this.typer.open(a as HTMLInputElement); else if (a && this.ui.contains(a)) a.click(); else begin(this.ui) }
    if (b === 'b') this.back()
    if (b === 'lb' || b === 'rb') this.turnTab(b === 'rb' ? 1 : -1)
  }
  private turnTab(d: number) { const t = this.ui.querySelector<HTMLElement>('.tabs'); if (!t) return; const n = t.children.length; (t.children[(+(t.dataset.at ?? 0) + d + n) % n] as HTMLElement).click() }
  back() {
    if (this.screen === 'home' || this.screen === 'results') return
    this.sound.play('back', { gain: 0.6 })
    if (this.screen === 'pause') return this.play()
    if (this.screen === 'queue' || this.screen === 'lobby') { this.net.say({ t: 'leave' }); this.queue = null; this.lobby = null; this.stage.lobby(null); this.stack = []; return this.show('home') }
    this.show(this.stack.pop() ?? (this.game ? 'pause' : 'home'), false)
  }
  toast(text: string) { const t = h('div', { role: 'status' }, text); this.toastBox.append(t); setTimeout(() => t.classList.add('old'), 4200); setTimeout(() => t.remove(), 4700) }
  private status() {
    const s = this.ui.querySelector<HTMLElement>('.net'), up = this.net.state === 'open'
    if (s) { s.textContent = up ? `${Math.round(this.net.ping)} ms` : 'Connecting'; s.classList.toggle('off', !up) }
    this.look()
    document.body.classList.toggle('offline', !!this.game?.link.stuck)
  }

  /** The next map comes while there is nothing else to do: never during a match, and not before the menus are whole. Once its files are here, its walls are worked out too, and the card learns what it is painted with. */
  private look() {
    const calm = this.ended ? this.screen === 'results' : !this.game && !this.coming && !document.body.classList.contains('still'), next = this.ended ? this.ended.then?.map : calm ? this.net.soon : ''; let here = ''
    if (next && !(navigator as { connection?: { saveData?: boolean } }).connection?.saveData) { ahead.bring(next, 3); const { have, all } = ahead.far(next); if (have === all) placeAhead(here = next) }
    if (calm) early(this.view, here, this.task.signal, () => this.rest())
  }
  /** Until the player has not touched anything for a moment, but not for ever. */
  private async rest() { for (let i = 0; i < 40 && (this.probe || performance.now() < this.activeUntil - 700); i++) await new Promise(r => setTimeout(r, 100)); await new Promise(requestAnimationFrame) }

  // ---- Pages ----
  show(name: string, push = true) {
    const now = document.activeElement as HTMLElement | null; if (now && this.ui.contains(now)) this.left[this.screen] = now.dataset.key
    if (push && this.screen && name && this.screen !== name && !['queue', ''].includes(this.screen)) this.stack.push(this.screen)
    const again = name === this.screen; if (!again && (name === 'pause' || name === 'results')) this.sound.play('open'); this.screen = name; if (!again) delete this.tab.class; this.put(!again, push ? undefined : this.left[name])
  }
  /** What was marked on each page when it was left: going back finds it marked again. */
  private left: Record<string, string | undefined> = {}
  /** Where something can be typed. */
  private fields() { return [...this.ui.querySelectorAll<HTMLInputElement>('input:not([type=range],[hidden])')] }
  /** Draws the page again where it stands: same focus, same scroll, and what was typed is still there. */
  fresh() { this.put(false) }
  private put(enter: boolean, mark?: string) {
    const now = document.activeElement, held = !enter && now instanceof HTMLElement && this.ui.contains(now) ? now.dataset.key : mark, scrolled = enter ? [] : [...this.ui.querySelectorAll('.scroll,.shelf,.rail')].map(e => e.scrollTop), typed = enter ? [] : this.fields().map(i => [i.dataset.key, i.value])
    if (enter) this.input.uncatch(); this.page.gone?.(); this.ui.hidden = !this.screen; this.ui.className = `ui ${this.screen} ${enter ? 'enter' : ''}`
    if (!this.screen) { this.typer.close(); this.page = { body: [] }; this.ui.replaceChildren(); return }
    const page = PAGES[this.screen](this); this.page = page; this.ui.replaceChildren(...page.body.filter(x => x !== null))
    if (page.shot && enter) this.stage.look(page.shot)
    this.status()
    for (const i of this.fields()) { const t = typed.find(([k]) => k === i.dataset.key); if (t && !i.disabled) i.value = t[1]! }
    this.typer.follow(enter ? [] : this.fields())
    if (!enter) [...this.ui.querySelectorAll('.scroll,.shelf,.rail')].forEach((e, i) => { e.scrollTop = scrolled[i] ?? 0 })
    const f = held && focusables(this.ui).find(e => e.dataset.key === held)
    if (f) f.focus({ preventScroll: !enter }); else begin(this.ui)
  }
}
