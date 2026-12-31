/** Everything around a match: which page is up, the account, queues and lobbies, and getting in and out. The pages are in client/ui/pages. */
import type { Core } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import { tidyClasses, type Classes } from '../shared/classes.ts'
import { tidyLook } from '../shared/look.ts'
import { handOf, mixed, whyQueue } from '../shared/queues.ts'
import type { Draft, Input as InputKind, LobbyState, Pause, Queue, Result, Series, ToClient, Veto, Who } from '../shared/net.ts'
import { ahead } from './ahead.ts'
import { early, hurry } from './match/early.ts'
import { Sound } from './audio.ts'
import { BASE, line } from './file.ts'
import { Game, type GameInfo } from './game.ts'
import { breath, painted, picture, turn } from './gfx/breath.ts'
import { device } from './gfx/hands/kit.ts'
import { spread } from './gfx/spread.ts'
import { gather } from './gfx/soldier/wardrobe.ts'
import { QUALITY, View } from './gfx/view.ts'
import { loadWorld, placeAhead, type Plan, type World } from './gfx/world.ts'
import { Hud } from './hud.ts'
import { drawArms } from './hud/arms.ts'
import { dropLock, Input, lockedElement, type PadButton } from './input.ts'
import { Delay } from './input/delay.ts'
import { shelve } from './caster/shelf.ts'
import { told } from './caster/matchmap.ts'
import { Net, type Link } from './link.ts'
import { Alone } from './match/alone.ts'
import { Yard } from './match/yard.ts'
import { hold, lately, onSettings, save, settings, sides } from './settings.ts'
import { api, type Me, type Profile } from './ui/api.ts'
import { ByBit, make } from './ui/bybit.ts'
import { setPad } from './ui/glyphs.ts'
import { Tune } from './tune.ts'
import { begin, focusables, h, later, oncePressed, steer, sticks, tellChosen, write } from './ui/kit.ts'
import { crowd } from './ui/playbox.ts'
import { Loading } from './ui/loading.ts'
import { Mates } from './ui/mates.ts'
import { Searching } from './ui/queue.ts'
import { account, recovery } from './ui/pages/account.ts'
import { career } from './ui/pages/career.ts'
import { classes } from './ui/pages/classes.ts'
import { credits } from './ui/pages/credits.ts'
import { draft } from './ui/pages/draft.ts'
import { friends } from './ui/pages/friends.ts'
import { home } from './ui/pages/home.ts'
import { lobby } from './ui/pages/lobby.ts'
import { veto } from './ui/pages/veto.ts'
import { match } from './ui/pages/match.ts'
import { locker } from './ui/pages/locker.ts'
import { SECTIONS, type Page } from './ui/pages/page.ts'
import { pause } from './ui/pages/pause.ts'
import { practice } from './ui/pages/practice.ts'
import { play } from './ui/pages/play.ts'
import { ranked } from './ui/pages/ranked.ts'
import { results } from './ui/pages/results.ts'
import { settingsPage } from './ui/pages/settings.ts'
import { theater } from './ui/pages/theater.ts'
import { Stage } from './ui/stage.ts'
import { ClassStrip } from './ui/strip.ts'
import { Typer } from './ui/typer.ts'

/** What the Range is asked for when it is to teach. */
const FIRST = 'lesson'
/** Files at a time when somebody waits for them. A browser opens six lines to a server and lets the rest stand ready, what the page itself asks for before these: most files are so small that the way there and back takes longer than they do. */
const ALL = 8
/** Where the moves of somebody go who only looks at a film. */
const NOWHERE: Link = { commands: () => true, arm() {}, mark() {}, stuck: false }
const PAGES: Record<string, (app: App) => Page> = { home, play, ranked, draft, veto, lobby, classes, locker, settings: settingsPage, credits, career, friends, match, account, recovery, pause, practice, results, theater }
/** What the game counts of its own accord, for the page after the match. */
export type Story = { medals: Map<string, number>; streak: number; longest: number; shots: number; hits: number; heads: number }

export class App {
  readonly view: View; readonly tune: Tune; readonly input: Input; readonly sound = new Sound(); readonly hud: Hud; readonly net = new Net(); readonly settings = settings
  readonly stage: Stage; readonly mates = new Mates(this)
  me: Me = null; lobby: LobbyState | null = null; /** `since` is on our own clock. */ queue: (Extract<ToClient, { t: 'queue' }> & { since: number }) | null = null; game: Game | null = null
  /** The ranked match that was found, while its maps are banned. `until` is when that ends, on our own clock. */
  draft: (Draft & { until: number }) | null = null; veto: (Veto & { until: number }) | null = null; /** When a ready check in a private match runs out, on our own clock. */ checkEnds = 0
  /** How the match went, once it is over. */
  ended: { winner: number; result: Result; until: number; then: { map: string; mode: number } | null; series: Series | null; /** The number the match is kept under, or 0. */ game: number; ready: [number, number]; alone: boolean } | null = null
  /** Which tab each page was left on, and what the leaderboard shows. */
  readonly tab: Record<string, number> = {}; /** A new recovery code, for as long as its page is up. */ code = ''; readonly board: { queue: Queue | null; input: InputKind | null; /** Only our friends and ourselves. */ friends: boolean } = { queue: null, input: null, friends: false }
  /** True while the focus moves by buttons or arrow keys, not by the mouse. */
  steered = false
  private ui = h('div', { class: 'ui', role: 'main' }); private bits = new ByBit(this.ui); private toastBox = h('div', { class: 'toasts', role: 'status' }); private load = new Loading(); private strip = new ClassStrip(this); private searching = new Searching(this); private typer = new Typer(name => this.sound.play(name, { gain: 0.5 }))
  private world: World | null = null; private screen = ''; private stack: string[] = []; private page: Page = { body: [] }
  private entry: [GameInfo, InputKind | null, boolean] | null = null; private losses = [-1e9, -1e9]
  /** What is on its way behind the loading screen: the range, which is the page's own, or a match of the server's. */
  private coming: 'range' | 'match' | null = null
  /** How the match ended whose map is still being loaded, and when that was said. */
  private over: { m: Extract<ToClient, { t: 'result' }>; at: number } | null = null
  private loading: Promise<void> = Promise.resolve(); private task = new AbortController(); private paused = false; private drawing = false; private delay: Delay | null = null; private frames = 0; private fpsAt = 0; private fps = 0
  private activeUntil = 0

  constructor(readonly core: () => Promise<Core>, canvas: HTMLCanvasElement) {
    this.view = new View(canvas); this.tune = new Tune(this.view)
    this.view.onLost = () => this.lost(); this.view.onBack = () => this.mend(); this.input = new Input(canvas); this.stage = new Stage(this.view, canvas, name => this.sound.play(name))
    tellChosen(this.ui); oncePressed(this.ui); this.hud = new Hud(document.body); document.body.append(this.strip.root, this.ui, this.searching.root, this.typer.root, this.toastBox, this.load.root); line.dropped = () => this.load.waits()
    this.sound.onLine = (words, secs) => { if (settings.subtitles) this.hud.heard.line(words, secs) }; this.sound.onCue = (what, yaw, loud) => { if (settings.cues) this.hud.heard.cue(what, yaw, loud) }
    this.input.onMenu = () => { if (this.game && !this.paused) this.pause() }
    this.input.onChange = () => { document.body.dataset.using = this.input.using; this.tellMe(); if (this.screen) this.fresh() }
    this.input.onBarred = () => { const now = performance.now(); if (now < this.barred) return; this.barred = now + 8e3; this.toast(`You searched with a ${this.input.only === 'pad' ? 'controller' : 'mouse'}, so you play this match with it.`) }
    this.net.pad = this.input.using === 'pad'; document.body.dataset.using = this.input.using; onSettings(() => this.paint()); this.paint()
    this.input.onPad((b, repeat) => { this.activeUntil = performance.now() + 1400; this.pad(b, repeat) })
    this.net.onMessage = m => { this.told(m); this.titled() }; this.net.onSnapshot = (s, raw) => { if (this.game && this.game.link === this.net) this.game.onSnapshot(s, raw) }; this.net.onState = () => this.status()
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
  private paint() { const [ours, theirs] = sides(), s = document.documentElement.style; s.setProperty('--ours', ours); s.setProperty('--theirs', theirs); s.setProperty('--larger', `${settings.textSize}`) }
  get name() { return this.me?.name || settings.name }
  get inMatch() { return !!this.game }
  /** The page that is up. */
  get at() { return this.screen }
  /** Our own matches and numbers, asked for when we are known and again after each match. */
  career: Profile | null = null
  /** A match was counted: our numbers and our matches anew. */
  private counted() { void api<Me>('me').then(m => { this.me = m; this.recall() }).catch(() => {}) }
  private recall() { if (this.me) void api<Profile>('career').then(c => { this.career = c; if (['home', 'ranked', 'career'].includes(this.screen)) this.fresh() }).catch(() => {}) }
  /** Until when the seat in the ranked match we dropped out of is kept, and until when ranked is closed for whoever left one. */
  wayBack = 0; shutOut = 0
  /** Whose page the career shows, null for our own, and which match its page shows. */
  person: string | null = null; gameId = 0
  openPerson(name: string) { this.person = name === this.me?.name ? null : name; this.show('career') }
  openGame(id: number) { this.gameId = id; this.show('match') }
  /** Where we stand in a queue with what is in our hands. */
  rating(q: Queue) { const input = this.hand(q); return this.me?.ratings.find(r => r.queue === q && r.input === input) ?? null }
  /** Who would come along into ranked, each with what they hold, or nobody. */
  get along() { const l = this.lobby, all = l && !l.room ? l.people.filter(p => !p.away || p.id === l.you) : []; return all.length > 1 ? all.map(p => (p.id === l!.you ? { ...p, pad: this.input.using === 'pad' } : p)) : [] }
  /** In which queue we play ranked: that of the match we are in, that of the search, that of our party, or that of what we hold. */
  hand(q = settings.queue): InputKind { const { along } = this; return (this.game?.kind === 'ranked' && this.entry?.[0].input) || (this.queue?.queue === q && this.queue.input) || (q === 'squad' && along.length ? handOf(along) : this.input.using) }
  /** Why the party is in the queue it is in, as long as they do not all hold the same. */
  get why() { const { along } = this; return along.length && mixed(along) && handOf(along) === this.hand('squad') ? whyQueue(along, along.find(p => p.id === this.lobby!.you)!) : '' }
  /** What was said last of that. It is said again whenever it is something else. */
  private whyWas = ''; private barred = 0
  private sayWhy() { const { along, why } = this; if (why !== this.whyWas && along.length && !this.game) this.toast(`${why || whyQueue(along, along.find(p => p.id === this.lobby!.you)!)}.`); this.whyWas = why }
  /** What it takes to leave a ranked match. In the placements there is no SR to lose yet. */
  price(q: Queue) { return (this.rating(q)?.sr ?? null) === null ? 'counts as a loss' : 'costs 50 SR' }
  /** What is on the screen is nobody else's: the range, or a film. */
  private get apart() { return !!this.game && this.game.link !== this.net }
  /** Where whoever is logged in stands best. */
  best() { return [...(this.me?.ratings ?? [])].sort((a, b) => (b.sr ?? -1) - (a.sr ?? -1))[0] }

  // ---- Starting up ----
  async start() {
    ahead.bring('front', ALL); this.load.bar(0.3)
    void api<Me>('me').then(m => { if (m) { this.wearMine(m); this.recall() } this.net.open(); if (this.screen === 'home') this.fresh() }).catch(() => this.net.open())
    const asked = new URLSearchParams(location.search), code = asked.get('join'), film = asked.get('film')
    this.show('home')
    if (film) { history.replaceState(null, '', `${BASE}/`); void this.watch(film, +(asked.get('t') ?? 0) || 0, +(asked.get('seat') ?? -1)) }
    if (code) { history.replaceState(null, '', `${BASE}/`); this.net.say({ t: 'join', code: code.slice(0, 8) }) }
    let last = performance.now(), rawLast = last
    // A cap leaves out whole frames of the screen, on an even beat. A tiny grace prevents losing every other tick on a screen of that exact rate.
    let due = last
    const tick = (now: number) => {
      const rawDt = now - rawLast; rawLast = now
      if (document.hidden) {
        if (!this.game) { last = due = now; return }
      }
      if (!document.hidden) this.tune.beat(rawDt)
      const inPlay = !!this.game && !this.paused && !this.load.up && this.screen !== 'results'
      // Battery/heat throttling in menus applies to shared-memory laptops; discrete cards draw at full display rate.
      const menuCap = this.view.sharedMemory ? (this.stage.busy || now < this.activeUntil ? 60 : 30) : 0
      const cap = inPlay ? settings.cap : this.tune.measures ? 0 : menuCap ? (settings.cap ? Math.min(settings.cap, menuCap) : menuCap) : settings.cap
      if (!document.hidden && cap > 0 && (!this.tune.hz || cap < this.tune.hz - 3)) {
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
      await this.stage.open(this.world!, off); off.throwIfAborted(); this.stage.party(this.lobby)
      await this.view.warm(off); off.throwIfAborted(); await this.drawn()
      if (off.aborted) return
      document.body.classList.remove('still')
      this.tune.busy = true; if (!this.game) this.tune.ready()
      // The same guns from the side, in one colour, for the lists.
      void Promise.all([this.stage.rack(), drawArms(this.view.renderer)]).catch(() => {}).finally(() => { this.tune.busy = false })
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
  /** The first picture of a match has the most to build of all, the sides and everything that is written over them: it is on the screen before the loading screen begins to go. */
  private firstPicture() { this.lifting = true; return painted().then(() => { this.lifting = false }) }
  private lifting = false

  // ---- The graphics card gave up ----
  /** It has let go of everything. Mostly it comes back by itself within a second. If not, only a fresh page helps, but not again and again. */
  private lost() {
    const now = performance.now(), often = now - this.losses[0] < 180000; this.losses = [this.losses[1], now]
    // What was being loaded ends here: it would finish without a picture and take away the word that there is none.
    this.task.abort(); this.drawing = this.input.playing = false; this.input.unlock(); this.load.stopped(often)
    if (!often) setTimeout(() => {
      if (!this.view.lost) return
      if (lately('lost', 60_000)) this.load.stopped(true); else { /* Nobody is asked whether they want to leave a match they cannot see. */ this.input.playing = false; location.reload() }
    }, 6000)
  }
  /** The card is back, and empty. The place is built again, and whoever was in a match gets back into it. The second time in a while means it was too much for the card. */
  private mend() {
    this.view.pace.forget(); this.load.dead = false
    if (this.losses[1] - this.losses[0] < 180000) { const q = this.view.quality === 'cinematic' ? 'balanced' : 'competitive'; if (q !== this.view.quality) { this.view.setQuality(q); this.toast('Quality lowered: the graphics card could not keep up.') } }
    this.drawing = true; this.task.abort()
    this.loading = this.loading.then(() => { this.view.world(null); this.world?.dispose(); this.world = null })
    if ((this.game || this.coming) && this.entry) this.begin({ ...this.entry[0], who: this.game?.who ?? this.entry[0].who }, this.entry[1], this.entry[2]); else void this.home().then(() => { if (!this.game) void this.load.hide() })
  }

  // ---- In and out of matches ----
  private begin(info: GameInfo, only: InputKind | null, alone = false) {
    const off = this.turnTo(); this.entry = [info, only, alone]; this.coming = alone ? 'range' : 'match'; this.over = null
    ahead.bring(info.map, ALL); this.load.match(info); this.sound.music('load')
    this.loading = this.loading.then(async () => {
      if (off.aborted) return
      this.end(); this.show(''); this.pack(info.who); const sooner = hurry(this.view, off)
      const [core] = await Promise.all([this.core(), this.bring(info.map, off, n => this.load.step(n * 0.5), sooner.lit)])
      await sooner.end(); off.throwIfAborted()
      this.stage.close(); document.body.classList.remove('still')
      let link: Link = info.film ? NOWHERE : this.net
      if (alone && !info.film) link = new Alone(core, this.world!.map, settings.load)
      const game = new Game(this.view, this.world!, core, this.input, this.sound, this.hud, link, info)
      if (link instanceof Alone) { link.onSnapshot = (s, raw) => game.onSnapshot(s, raw); link.onMark = m => game.onMark(m) }
      if (game.booth) game.booth.onMenu = () => { if (!this.paused) this.pause() }
      game.booth?.open({ leave: () => this.quit(), toast: s => this.toast(s), link: () => void navigator.clipboard.writeText(`${location.origin}${BASE}/?film=${info.name}&t=${Math.floor((game.booth!.tick - game.booth!.reel.first) / 60)}&seat=${game.booth!.seat}`).then(() => this.toast('Link copied.'), () => this.toast('The link could not be copied.')) })
      this.input.hold(only); this.barred = 0; this.game = game; this.ended = null; this.paused = false
      // The numbers first. What they say about this machine is for a picture of its own.
      game.onOver = () => { if (this.game === game && this.ended) { void turn().then(() => this.tune.over()); this.input.playing = this.paused = false; this.input.unlock(); document.body.classList.remove('playing'); this.stack = []; this.sound.music('theme'); this.show('results') } }
      const tried = this.tryPages(off).catch(e => console.error(e))
      // Another match may have been found meanwhile, and its loading screen is up already.
      await game.prepare(n => this.load.step(0.5 + n * 0.5), off); await tried; off.throwIfAborted()
      this.strip.fill(); await this.drawn(); off.throwIfAborted()
      await this.load.hide(() => this.firstPicture()); off.throwIfAborted()
      this.sound.music(''); this.play(); this.halts(); const { over } = this; if (over) { this.over = null; this.told({ ...over.m, next: Math.max(0, over.m.next - (performance.now() - over.at) / 1000) }) }
      if (link instanceof Alone) link.commands([])
      const card = this.wants; this.wants = ''; if (card && game.trainer instanceof Yard) { if (card === FIRST) game.trainer.teach(); else game.trainer.begin(card) }
    })
    .catch(e => { if (off.aborted) return; console.error(e); this.toast('The match could not be loaded. Check your connection.'); this.net.say({ t: 'leave' }); this.leave() })
  }
  /** Back on a new line, and the match on the screen, or behind the loading screen, is still the same: it just goes on. */
  private goesOn(m: GameInfo) {
    const was = this.entry?.[0], g = this.game
    if (!was || !m.run || was.run !== m.run || was.seat !== m.seat || !(g ? g.link === this.net : this.coming === 'match')) return false
    was.who = m.who; g?.setWho(m.who); return true
  }
  /** People, their clothes and the letters of the HUD are the same on every map: they are made while the map still comes. */
  private pack(who: Who[]) { for (const w of who) gather(w.look).catch(() => {}); drawArms(this.view.renderer).then(() => this.hud.ahead(this.view, who)).catch(() => {}); void breath().then(device) }
  /** The last we heard of a pause, and when. */
  private halt: { pause: Pause | null; at: number } = { pause: null, at: 0 }
  /** The match stands still, or goes on. Whoever comes in hears of it before there is a match on the screen, so it is done once more when there is. */
  private halts() {
    const { game: g, halt: { pause: p, at } } = this, on = !!p?.on; if (!g || g.link !== this.net) return
    this.hud.pause(p && { ...p, left: Math.max(0, p.left - (performance.now() - at) / 1000) }); if (g.still !== on) { g.still = on; this.sound.say(on ? 'paused' : 'resumed', 4); if (this.screen === 'pause') this.fresh() }
  }
  /** Hands the controls to the match. */
  play() {
    const booth = this.game?.booth; this.coming = null; this.titled(); this.paused = false; this.input.playing = !booth; this.show(''); document.body.classList.add('playing'); document.body.classList.toggle('watching', !!booth)
    if (booth) { booth.keys.on = true; return }
    if (this.input.using === 'mouse') this.input.lock()
    if (this.game && this.game.kind !== 'range') this.tune.played()
  }
  private pause() { if (this.game?.booth) this.game.booth.keys.on = false; this.paused = true; this.input.playing = false; this.input.unlock(); document.body.classList.remove('playing'); this.stack = []; this.show('pause') }
  private end() { this.tune.over(); this.game?.dispose(); this.game = null; this.strip.frame(); this.hud.stop(); this.input.playing = false; this.input.only = null; this.input.unlock(); document.body.classList.remove('playing'); this.ended = null; this.paused = false }
  private leave() {
    // Also in the middle of loading, when somebody else has gone: nothing may stay over the page that comes now.
    if (this.coming) void this.load.hide()
    // Out of the Range or a film the search goes on: only the server ends it.
    const { apart } = this; this.coming = null; this.end(); if (!apart) this.queue = null; this.draft = this.veto = null; this.stack = []
    void this.home()
    this.sound.music('theme'); this.show(this.lobby?.room ? 'lobby' : 'home')
  }
  /** Out of the match, by choice. A party stays together. Whom the server has let go already says nothing more: that would mean leaving the party. A private match is left together with its lobby. */
  quit() {
    const kind = this.game?.kind, film = kind === 'film'; if (!this.apart && !this.ended?.alone) { this.net.say({ t: 'leave' }); if (kind === 'private') this.parted() }
    this.leave(); this.catchUp(); if (film) this.show('theater')
  }
  /** Shows the film of a match. */
  async watch(id: string, at = 0, seat = -1) {
    this.full()
    try {
      const { film } = await told(id), { head } = film, own = film.who(0).find(w => w.name === this.me?.name)
      this.begin({ map: head.map, mode: head.mode, limit: head.limit, kind: 'film', seat: -1, warm: false, who: film.who(0), teams: head.teams, film, name: id, front: own?.team ?? head.front, start: { at, seat: seat >= 0 ? seat : own?.seat ?? -1 } }, null, true)
    } catch (e) { this.toast((e as Error).message) }
  }
  /** From the page after a ranked match: the same thing once more, for the whole party. */
  again() { const q = this.ended?.result?.queue ?? 'squad'; this.leave(); this.catchUp(); this.queueUp(q) }
  /** Whether we are one of a party that somebody else leads: only that one looks for a match. */
  get led() { return !!this.lobby && !this.lobby.host && this.folk.length > 1 }
  /** The people in our lobby, without the bots. */
  get folk() { return this.lobby?.people.filter(p => !p.bot) ?? [] }
  private waits(other = false) {
    if (this.led) { this.toast('The party leader starts the match.'); return true }
    // Another match gives up the seat that is still kept in the last one. Whoever presses again means it.
    const now = performance.now(); if (!other || this.wayBack < now || now < this.warned) return false
    this.warned = now + 8000; this.toast(`Your last ranked match is still waiting for you. Press again to leave it for good: that ${this.price('squad')}, and you have to wait before the next one.`); return true
  }
  private warned = 0
  /** Something lies over the whole page and goes away with any press. */
  cover: (() => void) | null = null
  quick(mode: number) {
    if (this.waits(true)) return
    this.full(); this.catchUp(); this.load.find(mode); this.net.say({ t: 'quick', mode })
    setTimeout(() => { if (!this.game && !this.coming && this.net.state !== 'open') { this.load.hide(); this.toast('The server cannot be reached. Trying again.') } }, 5000)
  }
  pickQueue(q: Queue) { settings.queue = q; save(); this.fresh() }
  /** The big button. Whoever has no account yet makes one first, and is searching as soon as it is there. */
  playRanked() { if (this.me) return this.queueUp(settings.queue); this.wish = true; this.show('account') }
  private wish = false
  queueUp(queue: Queue) { if (this.waits(true)) return; this.full(); this.catchUp(); this.net.say({ t: 'ranked', queue }) }
  /** Out of the queue. */
  unqueue() { if (!this.queue) return; this.queue = null; this.net.say({ t: 'leave' }); this.fresh() }
  /** A place for friends, if there is none yet. */
  gather() { if (!this.lobby) { this.catchUp(); this.net.say({ t: 'host' }) } }
  /** A match of our own, for those who are here already and everybody else with the link. */
  host() { if (this.waits()) return; this.full(); this.gather(); this.net.say({ t: 'room', on: true }) }
  /** Copies the link that brings friends here. */
  invite() {
    const l = this.lobby; if (!l) { this.inviting = true; return this.gather() }
    const link = `${location.origin}${BASE}/?join=${l.code}`; navigator.clipboard ? void navigator.clipboard.writeText(link).then(() => this.toast('Link copied. Send it to your friends.'), () => this.toast(link)) : this.toast(link)
  }
  private inviting = false
  /** Into a friend's party or private match. */
  join(code: string) { this.catchUp(); this.net.say({ t: 'join', code }) }
  /** To where a friend is. */
  follow(name: string) { this.full(); this.catchUp(); this.net.say({ t: 'follow', name }) }
  /** Out of the party, or out of the private match one is a guest in. */
  part() { this.net.say({ t: 'leave', party: true }); this.parted(); this.queue = null; this.stage.party(null); this.stack = []; this.show('home') }
  /** We have said that we leave our lobby. What is still on its way from there is old, until the server answers. Without a line it never does, so not for long. */
  private parted() { this.lobby = null; this.deaf = performance.now() + 3000 }
  private deaf = 0
  range() { this.walk('range') }
  /** One drill in the Range. Whoever is there already begins at once. */
  practice(card: string) { const y = this.game?.trainer; if (y instanceof Yard && !this.load.up) { this.full(); this.play(); y.begin(card) } else this.walk('range', card) }
  /** A minute and a half that teaches how to move, shoot and throw. */
  lesson() { const y = this.game?.trainer; if (y instanceof Yard && !this.load.up) { this.full(); this.play(); y.teach() } else this.walk('range', FIRST) }
  private wants = ''
  /** Alone on a map, to learn it, or in the Range for one drill. */
  walk(map: string, card = '') { this.wants = card; this.full(); this.begin({ map, mode: L.M_RANGE, limit: 0, kind: 'range', seat: 0, warm: false, who: [{ seat: 0, team: 0, name: this.name || 'You', look: settings.look, gun: settings.gun, kit: settings.kit, pad: false, away: false, guest: true }] }, null, true) }
  full() {
    const doc = document as Document & { webkitFullscreenElement?: Element }, el = document.documentElement as HTMLElement & { webkitRequestFullscreen?(): void }
    if (!settings.full || doc.fullscreenElement || doc.webkitFullscreenElement) return
    try { Promise.resolve(el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : el.webkitRequestFullscreen?.()).catch(() => {}) } catch {}
  }
  /** Looking around with the settings as they are now. */
  tryOut() { this.range() }

  /** The name of the window says it too, for whoever waits in another one. */
  private titled() { const t = this.draft || this.coming === 'match' ? 'Match found' : this.veto ? 'Map veto' : this.lobby?.check ? 'Ready check' : this.queue ? 'Searching' : this.mates.called ? 'Invitation' : 'Slamtastic'; if (document.title !== t) document.title = t }
  private told(m: ToClient) {
    if (performance.now() < this.deaf && (m.t === 'lobby' || m.t === 'party' || m.t === 'veto')) return
    switch (m.t) {
      // On a new line all of it is said again: what has changed while there was none went nowhere.
      case 'welcome': this.lastMe = ''; this.tellMe(); this.mates.arrived(); if ((m.account ? m.name : '') !== (this.me?.name ?? '')) this.whoNow(); return
      // A newer server cannot talk to this page. One reload brings the new one, unless something in between keeps handing out the old.
      // Whoever is in the Range or looks at a film finishes that first: we hear it again every few seconds.
      case 'old': if (this.apart || this.coming === 'range') return; if (lately('old', 60_000)) this.toast('Slamtastic was updated. Reload the page.'); else location.reload(); return
      case 'home': {
        // Whoever hears this is in nothing any more, whatever is on their screen: no party, no search, no match.
        const { lobby } = this; this.lobby = this.queue = this.draft = this.veto = null; this.deaf = 0; this.shut(m.wait); if (m.why) this.toast(m.why)
        if (this.coming === 'range' && !m.why) return
        if (this.coming) return this.leave()
        if (this.ended && !m.why && this.game?.kind !== 'casual') { this.ended.alone = true; return }
        if (this.game && !this.apart) { if (!m.why && !this.ended) this.toast('The match went on without you.'); return this.leave() }
        if (!m.why && lobby && lobby.people.filter(p => !p.bot).length > 1) this.toast(`You were gone too long and lost your place. The code to join again is ${lobby.code}.`)
        if (!this.game) { void this.load.hide(); this.stage.party(null) }
        if (['draft', 'veto', 'lobby'].includes(this.screen)) { this.stack = []; this.show('home') } else if (this.screen) this.fresh()
        return
      }
      case 'mates': return this.mates.told(m)
      case 'friend': return this.mates.heard(m)
      case 'chat': return this.mates.said(m)
      case 'invited': return this.mates.invited(m)
      case 'say': this.load.none(); this.shut(m.wait); this.toast(m.why); if (m.mine) this.counted(); return
      case 'back': this.wayBack = performance.now() + m.left * 1000; if (this.screen === 'home' || this.screen === 'ranked') this.fresh(); return
      case 'queue': {
        const was = !!this.draft, q = { ...m, since: performance.now() - m.waited * 1000 }; this.queue = q; this.draft = null
        if (was) this.toast('Somebody left. Still searching.')
        if ((this.game && !this.apart) || this.coming === 'match') this.leave()
        else if (was && !this.stage.on) void this.home()
        this.queue = q; if (was || this.screen === 'lobby') { this.stack = []; this.show('home') } else if (this.screen) this.fresh()
        return
      }
      case 'draft': {
        const first = !this.draft; this.queue = null; this.draft = { ...m.draft, until: performance.now() + m.draft.left * 1000 }
        if (first) { this.sound.call(); this.sound.say('found', 4); this.sound.say('draft', 3); this.sound.play('found'); if (this.coming) void this.load.hide(); if (this.game || this.coming) { this.turnTo(); this.coming = null; this.end() } this.stack = []; this.show('draft', false) }
        if (m.draft.map) ahead.bring(m.draft.map, ALL)
        return
      }
      case 'lobby': {
        this.load.none()
        if (m.lobby.check && !this.lobby?.check) { this.sound.call(); this.sound.play('found') }
        this.mates.moved(this.lobby, m.lobby)
        const open = !!this.lobby?.room && this.lobby.code === m.lobby.code, l = this.lobby = m.lobby, was = this.screen === 'draft' || this.screen === 'veto'; this.queue = this.draft = this.veto = null; this.checkEnds = performance.now() + l.check * 1000; this.sayWhy(); if (!this.game && !this.coming) this.stage.party(l)
        if (this.inviting) { this.inviting = false; this.invite() }
        // The page after a match stays up until its reader has seen enough, and comes up even if the last scenes took longer than the server waits. The range is nobody else's.
        if (this.ended && !l.room) { this.ended.alone = true; if (this.screen === 'results') this.fresh(); return }
        if (this.apart || this.coming === 'range') return
        if (this.game || this.coming) return this.leave()
        if (was && !this.stage.on) void this.home()
        const to = l.room ? 'lobby' : 'home', begun = l.room && !open
        // Whoever opened it goes there from any page. The others finish what they are at first. Among friends one stays, to ask more of them along, until there is a new place to go to.
        if (this.screen === to || (this.screen === 'friends' && !begun)) this.fresh(); else if (was || (begun && l.host) || ['home', 'play', 'ranked', 'practice', 'friends', 'lobby'].includes(this.screen)) { this.stack = l.room ? ['home'] : []; this.show(to, false) } else if (begun) this.toast('The private match is open. Find it under Play.')
        return
      }
      case 'party': if (m.lobby) this.mates.moved(this.lobby, m.lobby); this.lobby = m.lobby; if (!this.game && !this.coming) this.stage.party(m.lobby); if (this.screen === 'home' || this.screen === 'friends') this.fresh(); this.whyWas = this.why; return
      case 'veto': {
        const first = !this.veto; this.veto = { ...m.veto, until: performance.now() + m.veto.left * 1000 }
        if (!first) return
        if (this.coming) void this.load.hide(); if (this.game || this.coming) { this.turnTo(); this.coming = null; this.end() }
        this.sound.call(); this.sound.play('found'); this.stack = []; return this.show('veto', false)
      }
      case 'match': { if (this.goesOn(m)) return; if (this.queue && document.hidden) { this.sound.call(); this.sound.play('found') } this.queue = this.draft = this.veto = null; this.begin(m, m.only); return }
      // Whoever comes in while the match is still loading is part of it too.
      case 'who': if (this.entry) this.entry[0].who = m.who; this.game?.setWho(m.who); return
      case 'pings': for (const w of this.game?.who ?? []) w.ping = m.ms[w.seat] || undefined; return
      case 'ready': if (this.ended) this.ended.ready = [m.ready, m.of]; return
      case 'mark': this.game?.onMark(m); return
      case 'pause': this.halt = { pause: m.pause, at: performance.now() }; this.halts(); return
      case 'result': {
        if (m.film) shelve(m.film)
        const g = this.game
        // It was over before the map had loaded here. There is no board to show, but what it cost has to be said.
        if (!g && this.coming === 'match' && m.result) {
          const r = m.result, mine = this.entry?.[0].who.find(w => w.seat === this.entry![0].seat)?.team, how = m.winner > 1 ? 'Draw' : m.winner === mine ? 'Win' : 'Loss'
          this.toast(`The match was over before it had loaded on your side. ${how}${r.sr === null ? '' : `, ${r.change > 0 ? '+' : ''}${r.change} SR`}.`)
          this.net.say({ t: 'leave' }); this.leave(); return this.counted()
        }
        // Whoever came in between two matches sees how the last one went as soon as there is something to see.
        if (!g && this.coming === 'match') { this.over = { m, at: performance.now() }; return }
        if (!g || (this.ended && g.winner >= 0)) return
        g.close(m.winner); this.ended = { winner: m.winner, result: m.result, until: performance.now() + m.next * 1000, then: m.then, series: m.series, game: m.game, ready: [0, 0], alone: false }; this.look()
        if (this.paused) this.play()
        if (m.result) this.counted()
      }
    }
  }
  /** Both sides' points. */
  tally(): [number, number] | null { const m = this.game?.last?.match; return this.game?.final ?? (m ? [m[L.Match.score_a], m[L.Match.score_b]] : null) }
  story(): Story | null { return this.game?.story ?? null }

  // ---- Who we are ----
  private shut(wait = 0) { if (wait) this.shutOut = performance.now() + wait * 1000 }
  private wearMine(m: NonNullable<Me>) { this.me = m; this.shut(m.wait); settings.name = m.name; if (m.look) settings.look = tidyLook(m.look); if (m.camos) settings.camos = m.camos; hold(m.classes ? tidyClasses(m.classes) : settings.classes); save(); this.stage.dress() }
  /** Whoever began a match before the answer came plays it to the end as the guest they were. */
  signedIn(m: NonNullable<Me>) { this.wearMine(m); this.recall(); this.late = true; if (!this.game && !this.coming) this.catchUp() }
  private late = false
  private catchUp() { if (this.late) { this.late = false; this.net.again() } }
  signOut(all = false) { void api('logout', { all }).then(() => { this.me = this.career = this.lobby = null; this.mates.forget(); this.net.again(); this.toast(all ? 'Logged out everywhere.' : 'Logged out.'); if (this.screen === 'account') this.back(); else this.fresh() }, (e: Error) => this.toast(e.message)) }
  /** The server takes us for somebody else than this page does: logged out from somewhere else, or another window of this browser changed who we are. */
  private whoNow() {
    if (this.late) return
    void api<Me>('me').then(m => { if (m?.name === this.me?.name) return; this.mates.forget(); if (m) { this.wearMine(m); this.recall(); this.toast(`You are logged in as ${m.name}.`) } else { this.me = this.career = null; this.toast('You were logged out. Log in again.') } if (this.screen) this.fresh() }).catch(() => {})
  }
  private lastMe = ''
  private tellMe() { this.net.pad = this.input.using === 'pad'; const s = JSON.stringify([this.name, settings.look, this.input.using]); if (s === this.lastMe || this.net.state !== 'open') return; this.lastMe = s; this.net.say({ t: 'me', name: settings.name, look: settings.look, pad: this.net.pad }) }
  /** Saves here, and with the account a moment later. */
  changed() { save(); later('keep', () => { this.tellMe(); if (this.me) void api('keep', { look: settings.look, camos: settings.camos, classes: settings.classes }).catch(() => {}) }, 700) }
  dress() { this.changed(); later('dress', () => this.stage.dress(), 60) }
  /** When another class is in our hands: in the middle of a life it waits for the next one. */
  get counts() { const g = this.game; return !g || g.kind === 'range' || (g.alive && g.last?.match[L.Match.phase] === 0) ? 'at once' : 'in your next life' }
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
    this.dress(); (this.game?.link ?? this.net).arm(settings.load)
  }

  // ---- Every frame ----
  private frame(now: number, dt: number, inPlay: boolean) {
    this.view.motion = settings.smear; this.view.bright = settings.bright; this.view.pace.on = settings.smooth; this.view.pace.goal = Math.min(QUALITY[this.view.quality].frames, settings.cap || 999)
    if (inPlay) this.view.pace.frame(dt); else if (!this.game) this.view.pace.part = 1
    this.frames++; if (now - this.fpsAt > 500) { this.fps = Math.round((this.frames * 1000) / (now - this.fpsAt)); this.frames = 0; this.fpsAt = now; this.hud.numbers([settings.fps && `${this.fps} fps`, settings.ping && this.game && this.game.link === this.net && `${Math.round(this.net.ping)} ms`, settings.delay && this.delay?.ms && `${this.delay.ms.toFixed(1)} ms input delay`].filter(Boolean).join('   ')) }
    spread.haste = this.load.up
    const g = this.game
    if (g) {
      if (!this.load.up || this.lifting) { g.frame(now, dt); this.strip.frame() } else { if (this.load.ask) this.input.poll(dt); g.behind(now, dt) }
    } else {
      this.input.poll(dt); this.view.handsOn = false
      const look = this.view.look; look.exposure = this.world?.map.exposure ?? 1; look.hurt = look.blur = look.dark = look.flash = 0
      // Behind the loading screen of a match nobody sees the squad move, and the page has enough to do.
      if (!this.coming) this.stage.frame(dt)
    }
    this.searching.frame()
    if (this.screen) { if (setPad(this.input.padName) && this.input.using === 'pad') this.fresh(); this.bits.next(); this.page.frame?.(dt); this.scroll(dt) }
    // A match behind a page loses about half its colours: the page stands out, and the place is still that place. They come back with the next step.
    if (g && !this.load.up) { const k = this.view.look, to = inPlay ? 0 : 0.55; k.room = 1e4; k.grey = k.bare = to ? k.bare + (to - k.bare) * Math.min(1, dt * 7) : k.bare < 0.01 ? 0 : k.bare * Math.max(0, 1 - dt * 14) }
    if (this.drawing && !document.hidden) this.view.draw(now / 1000)
    const pressed = this.input.answered(); if (pressed && settings.delay && inPlay) (this.delay ??= new Delay(this.view.renderer.getContext() as WebGL2RenderingContext)).drawn(pressed)
    if (this.tune.inMenu(now, dt, !g) && this.screen === 'settings') this.fresh()
    if (inPlay) this.tune.inMatch(dt)
  }
  /** The right stick scrolls whatever is long. */
  private scroll(dt: number) { const y = sticks()[3]; if (!y || this.page.stick || (this.stage.on && ['locker', 'classes'].includes(this.screen))) return; const s = this.ui.querySelector<HTMLElement>('.scroll,.shelf,.results-page'); if (s) s.scrollTop += y * dt * 1400 }

  // ---- Keys and buttons in menus ----
  private key(e: KeyboardEvent) {
    if (this.load.ask) return this.load.ask.focus()
    // A key that somebody has waited for does nothing else.
    if (this.input.playing || !this.screen || e.defaultPrevented) return
    this.activeUntil = performance.now() + 1400; this.marked()
    if (e.code === 'Escape') { e.preventDefault(); if (lockedElement()) dropLock(); else this.back(); return }
    const typing = e.target instanceof HTMLInputElement && e.target.type !== 'range'
    const d = ({ ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' } as Record<string, PadButton>)[e.code]
    if (d && !(typing && (d === 'left' || d === 'right'))) { e.preventDefault(); this.steered = true; steer(this.ui, d); return }
    if (typing || e.repeat) return
    if (this.press(e.code)) this.steered = true
  }
  /** What a key does on this page. True when it did something the page itself wants it for. */
  press(code: string) {
    if (code === 'Escape') this.back(); else if (code === 'KeyQ' || code === 'KeyE') this.turnTab(code === 'KeyE' ? 1 : -1); else return !!this.page.key?.(code)
    return false
  }
  private pad(b: PadButton, repeat: boolean) {
    if (this.cover) { if (!repeat) this.cover(); return }
    const { ask } = this.load; if (ask) { if (b === 'a') ask.click(); return }
    if (this.input.playing) { if (this.strip.pad(b)) return; if (b === 'start') this.pause(); return }
    this.activeUntil = performance.now() + 1400; this.marked()
    if (this.typer.up) return this.typer.pad(b)
    // No button here can be the key somebody waits for, so any of them calls that off.
    const waits = this.input.uncatch(); if (waits) { waits(''); if (b === 'a' || b === 'b') return }
    if (!this.screen || (repeat && (b === 'x' || b === 'lb' || b === 'rb')) || this.page.pad?.(b)) return
    this.steered = true
    if (b === 'start') { if (this.inMatch && this.paused) this.play(); return }
    if (b === 'up' || b === 'down' || b === 'left' || b === 'right') { steer(this.ui, b); return }
    if (b === 'a') { const a = document.activeElement as HTMLElement | null; if (a && this.fields().includes(a as HTMLInputElement)) this.typer.open(a as HTMLInputElement); else if (a && this.ui.contains(a)) a.click(); else begin(this.ui) }
    if (b === 'b') this.back()
    if (b === 'lb' || b === 'rb') { if (this.lined) this.turnPage(b === 'rb' ? 1 : -1); else this.turnTab(b === 'rb' ? 1 : -1) }
    if ((b === 'lt' || b === 'rt') && this.screen !== 'settings') this.turnTab(b === 'rt' ? 1 : -1)
  }
  /** The line at the top is there for the shoulders of a controller, and the triggers turn the tabs. The settings have so many that they keep the shoulders, and so do pages without that line. */
  private get lined() { return this.screen !== 'settings' && !!this.ui.querySelector('.sections') }
  /** Q and E do one or the other: with a mouse in hand both are a click away. */
  private turnTab(d: number) {
    const t = this.ui.querySelector<HTMLElement>('.tabs,.cats'); if (!t) return this.turnPage(d)
    const n = t.children.length; (t.children[(+(t.dataset.at ?? 0) + d + n) % n] as HTMLElement).click()
  }
  private turnPage(d: number) { const at = SECTIONS.findIndex(([p]) => p === this.screen), n = SECTIONS.length; if (at >= 0 && !this.inMatch) this.go(SECTIONS[(at + d + n) % n][0]) }
  /** To one of the pages of the line at the top. From each of them the way back is home. */
  go(name: string) { if (name === 'career') this.person = null; if (name === this.screen) return; this.stack = name === 'home' ? [] : ['home']; this.show(name, false) }
  back() {
    if (this.screen === 'home' || this.screen === 'results') return
    this.sound.play('back', { gain: 0.6 })
    if (this.page.back?.()) return
    if (this.screen === 'pause') return this.play()
    // A match that was found is left on purpose only.
    if (this.screen === 'draft') return
    if (this.screen === 'veto') { const host = !!this.veto?.host; if (this.unsure(host ? 'Press again to stop the veto.' : 'Press again to leave the lobby.')) return; return host ? this.net.say({ t: 'stop' }) : this.part() }
    if (this.screen === 'lobby') {
      const l = this.lobby; if (l && this.folk.length > 1 && this.unsure(l.host ? 'Press again to close the lobby for everybody.' : 'Press again to leave the lobby.')) return
      if (!l?.host) return this.part(); l.room = false; this.net.say({ t: 'room', on: false }); this.stack = []; return this.show('home')
    }
    this.show(this.stack.pop() ?? (this.game ? 'pause' : 'home'), false)
  }
  /** One press too many of the button for "back", and a team is one short. The first only says what the second one does. */
  unsure(text: string) { const now = performance.now(), again = now < this.parting; this.parting = again ? 0 : now + 5000; if (!again) this.toast(text); return !again }
  private parting = 0
  /** Stays for as long as somebody needs who reads slowly. */
  toast(text: string) { const t = h('div', {}, text), ms = Math.max(4200, 1800 + text.length * 75); this.toastBox.append(t); setTimeout(() => t.classList.add('old'), ms); setTimeout(() => t.remove(), ms + 500) }
  private status() {
    const s = this.ui.querySelector<HTMLElement>('.net'), up = this.net.state === 'open', c = this.ui.querySelector<HTMLElement>('.crowd')
    if (c) write(c, crowd(this))
    if (s) { s.textContent = up ? `${Math.round(this.net.ping)} ms` : 'Connecting'; s.classList.toggle('off', !up) }
    this.look()
    document.body.classList.toggle('offline', !!this.game?.link.stuck)
  }

  /** The next map comes while there is nothing else to do: never during a match, and not before the menus are whole. Once its files are here, its walls are worked out too, and the card learns what it is painted with. */
  private look() {
    const calm = this.ended ? this.screen === 'results' : !this.game && !this.coming && !document.body.classList.contains('still'), next = this.ended ? this.ended.then?.map : calm ? this.net.soon : ''; let here = ''
    if (next && !(navigator as { connection?: { saveData?: boolean } }).connection?.saveData) { ahead.bring(next, 3, true); const { have, all } = ahead.far(next); if (have === all) placeAhead(here = next) }
    if (calm) early(this.view, here, this.task.signal, () => this.rest())
  }
  /** Until the player has not touched anything for a moment, but not for ever, and no longer than anybody stays: the next place begins when this has ended. */
  private async rest() { const off = this.task.signal; for (let i = 0; i < 40 && !off.aborted && (this.tune.waits || performance.now() < this.activeUntil - 700); i++) await new Promise(r => setTimeout(r, 100)); await picture() }

  // ---- Pages ----
  show(name: string, push = true) {
    // While a private match is open, its lobby is the first page.
    if (name === 'home' && this.lobby?.room) name = 'lobby'
    const now = document.activeElement as HTMLElement | null; if (now && this.ui.contains(now)) this.left[this.screen] = now.dataset.key
    if (push && this.screen && name && this.screen !== name) this.stack.push(this.screen)
    const again = name === this.screen; if (!again && (name === 'pause' || name === 'results')) this.sound.play('open'); this.screen = name; if (!again) delete this.tab.slot; this.put(!again, push ? undefined : this.left[name]); if (!again) this.mates.ask()
    if (this.wish && name !== 'account' && name !== 'recovery') { this.wish = false; if (this.me) this.queueUp(settings.queue) }
  }
  /** What was marked on each page when it was left: going back finds it marked again. */
  private left: Record<string, string | undefined> = {}
  /** Puts the focus into a field and opens the keyboard on the screen for it. */
  typeIn(i: HTMLInputElement) { i.focus({ preventScroll: true }); this.typer.open(i) }
  /** Where something can be typed. */
  private fields() { return [...this.ui.querySelectorAll<HTMLInputElement>('input:not([type=range],[hidden])')] }
  /** Draws the page again where it stands: same focus, same scroll, and what was typed is still there. `anew` puts it at the beginning: what the page is about has only just come. */
  fresh(anew = false) { if (anew) (document.activeElement as HTMLElement | null)?.blur(); this.put(false) }
  /** A page has changed a large part of itself: over a match that comes in parts too. `held` is what will be marked. */
  inBits(late: HTMLElement[][], held?: string) { if (this.inMatch) this.bits.begin(late, held) }
  /** The pages one opens over a match, built and laid out once where nobody sees or hears them, behind the loading screen of the first match: the first time takes the browser twice as long. */
  private async tryPages(off: AbortSignal) {
    if (this.tried) return; this.tried = true
    // Of the settings the first tab and the one with the most to draw. All of it twice: only then does the browser know that it is worth its while to translate it.
    for (const [name, tab] of [0, 1].flatMap(() => [['pause'], ['settings'], ['settings', 3], ['classes']] as const)) {
      await breath(); if (off.aborted || !this.game) return
      const was = this.tab.settings; if (tab) this.tab.settings = tab
      const page = PAGES[name](this), box = h('div', { class: `ui ${name}`, style: 'visibility: hidden' }, ...page.body); box.inert = true; this.tab.settings = was
      document.body.append(box); void box.offsetHeight; page.gone?.(); box.remove()
    }
  }
  private tried = false
  /** Another tab of the same page: the focus stays, and what is new begins at its top. */
  turned() { this.put(false, undefined, true) }
  /** What will be marked as soon as the page has been laid out. */
  private due: { go(): void; key?: string } | null = null
  /** Moves the mark on a page that has just been built. That makes the browser lay it out on the spot, and once more after what the mark changes: over a match it waits until the page is on the screen, unless somebody has marked something themselves by then. */
  mark(go: () => void, key?: string) {
    if (!this.inMatch) return go()
    const due = (this.due = { go, key }); void painted().then(() => { if (this.due === due && !this.ui.contains(document.activeElement)) this.marked() })
  }
  /** Whoever presses something does not wait for that. */
  private marked() { const { due } = this; this.due = null; due?.go() }
  private put(enter: boolean, mark?: string, other = enter) {
    const now = document.activeElement, held = !enter && now instanceof HTMLElement && this.ui.contains(now) ? now.dataset.key : mark ?? (enter ? undefined : this.due?.key), scrolled = other ? [] : [...this.ui.querySelectorAll('.scroll,.shelf,.rail')].map(e => e.scrollTop), typed = enter ? [] : this.fields().filter(i => i.value !== i.defaultValue).map(i => [i.dataset.key, i.value])
    // A focus that is taken away along with its page makes the browser lay out the old page once more.
    if (now instanceof HTMLElement && this.ui.contains(now)) now.blur()
    if (enter) this.input.uncatch(); this.page.gone?.(); this.bits.end(); this.due = null; this.ui.hidden = !this.screen; this.ui.className = `ui ${this.screen} ${enter ? 'enter' : ''}`
    if (!this.screen) { this.typer.close(); this.page = { body: [] }; this.ui.replaceChildren(); return }
    const page = PAGES[this.screen](this); this.page = page
    if (this.inMatch && other && page.late) this.bits.begin(page.late, held); else for (const l of page.late ?? []) l.forEach(make)
    this.ui.replaceChildren(...page.body.filter(x => x !== null))
    if (page.shot && enter) this.stage.look(page.shot)
    this.status()
    // What the page has put into a field may be something else by now. Only what somebody has typed since is put back.
    for (const i of this.fields()) { i.defaultValue = i.value; const t = typed.find(([k]) => k === i.dataset.key); if (t && !i.disabled) i.value = t[1]! }
    this.typer.follow(enter ? [] : this.fields())
    if (!other) [...this.ui.querySelectorAll('.scroll,.shelf,.rail')].forEach((e, i) => { e.scrollTop = scrolled[i] ?? 0 })
    this.mark(() => { const f = held && focusables(this.ui).find(e => e.dataset.key === held); if (f) f.focus({ preventScroll: !enter }); else begin(this.ui) }, held)
  }
}
