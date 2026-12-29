/** Everything one hears. Sounds are asked for by name; how loud they are, how far they carry and what the room makes of them is decided here and in `sound/`. */
import type { GameMap } from '../shared/map.ts'
import type { Cast } from './gfx/soldier.ts'
import { onSettings, settings } from './settings.ts'
import { bend } from './sound/ears.ts'
import said from './sound/lines.json'
import { voiceOf, type Cry } from './sound/moves.ts'
import { BEDS, GUN_SOUND, KEEN, level, lost, mix, times, type Level, type Side } from './sound/mix.ts'
import { Bank, MATCH, RATE, type Take } from './sound/pack.ts'
import { Places } from './sound/places.ts'
import { Score } from './sound/score.ts'
import { PLACES, Space, type At, type Place } from './sound/space.ts'
import { ramp } from './sums.ts'

type Opts = { at?: At; /** An enemy does it, or a friend; nothing where that does not matter. */ foe?: boolean; gain?: number; rate?: number; delay?: number; /** Whose line of the mix it follows, if not its own. */ as?: string; /** Goes along with this for as long as it lasts. */ with?: At; /** A second sound from the same place, and how much of it in dB beside the first. */ and?: readonly [name: string, dB: number]; /** Holds back for a tenth of a second. */ swell?: boolean; /** Goes round and round for so many seconds. */ loop?: number; /** One that had to be unpacked first. */ take?: Take }
/** A sound on its way. */
type Live = { group: string; src: AudioBufferSourceNode; gain: GainNode; rank: number; loud: number; ends: number; goes?: { with: At; put(at: At): void } }
/** The way of a sound through the mix: `round` is placed for headphones, `flat` between two speakers, `here` nowhere. Making one takes time, so they are used again and again. */
type Kind = 'round' | 'flat' | 'here'
type Strip = { gain: GainNode; dull: BiquadFilterNode; body: BiquadFilterNode | null; air: BiquadFilterNode | null; pan: PannerNode | null; wet: GainNode; to: Bus }
/** `back` is the part of the world that steps back when an enemy is heard. */
type Bus = 'world' | 'back' | 'told' | 'bed' | 'voice' | 'music' | 'wet'
/** How much air each gun moves, by id, and how much louder it is than the first. */
const SIZE = ['mid', 'small', 'big', 'mid', 'small', 'big', 'mid', 'mid', 'small', 'big'], OWN = [0, -1, 3.5, 1, 0, 4, 0.5, -0.4, -0.6, 1.5]
export type Surface = 'stone' | 'tile' | 'wood' | 'metal' | 'grate' | 'sand' | 'snow' | 'grass' | 'gravel' | 'water'
/** What a material sounds like underfoot. */
export const surfaceOf = (mat: string): Surface => /snow|frost|trodden/.test(mat) ? 'snow' : /^floor|(?<!roof)tile|marble|mosaic|terrazzo|lino|checker|zellij/.test(mat) ? 'tile' : /grate|tread|catwalk|mesh/.test(mat) ? 'grate' : /container|corrugated|plate|metal|steel|painted|rust|shutter|iron/.test(mat) ? 'metal' : /plank|wood|crate|timber|deck|plastic|larch|parquet|^logs$/.test(mat) ? 'wood' : /sand(?!stone)|dune|beach|canvas|cloth|bag|^ash$/.test(mat) ? 'sand' : /grass|turf|leaves|moss|forest|thatch/.test(mat) ? 'grass' : /gravel|dirt|path|pebble|^ore$|mud|soil/.test(mat) ? 'gravel' : /water/.test(mat) ? 'water' : 'stone'
/** The same floors, as far as sliding, then falling, and then brass, tell them apart. */
const SLIDES: Record<Surface, string> = { stone: 'stone', tile: 'stone', gravel: 'gravel', metal: 'metal', grate: 'grate', wood: 'wood', sand: 'soft', snow: 'soft', grass: 'soft', water: 'water' }
const FALLS: Record<Surface, string> = { stone: 'stone', tile: 'stone', gravel: 'stone', metal: 'metal', grate: 'metal', wood: 'wood', sand: 'soft', snow: 'soft', grass: 'soft', water: 'soft' }
const BRASS: Record<Surface, string> = { stone: 'hard', tile: 'hard', gravel: 'hard', metal: 'metal', grate: 'metal', wood: 'wood', sand: 'soft', snow: 'soft', grass: 'soft', water: 'soft' }
/** How somebody moves over a floor. */
export type Gait = { at?: At; foe?: boolean; /** Metres a second. */ speed?: number; /** Tactical sprint. */ flat?: boolean; /** Dead Silence. */ hush?: boolean }
/** Slower than the first is careful, faster than the second a sprint: only that makes the kit rattle. */
const CAREFUL = 3.9, SPRINT = 5.5
/** What Dead Silence leaves of a slide, a jump or a landing: they can still be heard, from close by. */
const HUSHED = 0.2
/** An enemy's feet, their shots, and whatever else their hands do. */
export type Cue = 'step' | 'shot' | 'move'
/** What is quieter than this at our ears is lost in a match. And the shots of an enemy, as `shot` asks for them. */
const HEARD = -44, SHOTS = /^(gun|hush)_(near|far)$/
/** What the announcer says, by name and take: the same file his voice was made from. */
const LINES: Record<string, string[]> = { ...said.match, ...said.menu }
/** A line that waits to be said. A team mate's has the voice it is said in. */
type Word = { name: string; about: string; rank: number; from: number; until: number; mate?: { voice: string; rate: number } }
/** The packs of the two sides' announcers, and how long a line is worth saying, in thousandths of a second, by how pressing it is. */
const SPEAKERS = ['van', 'red'], LASTS = [600, 1400, 2200, 3000, 4500, 6000]
/** No more than this many sounds at once, and how many of them get the full treatment for headphones. */
const MOST = 40, ROUND = 14, AIR = 343
/** What a match can do without for the few thousandths of a second it takes to unpack it: nobody aims by it. */
const LATER = /^(space_|cheer_|laugh_|stage|final|found|slow|replay|drill|score|plant|defuse|grab|objective|streak|medal|zone|enemypoint|contest|spawn|go$|count|inspect|knifespin|hint|flap|goal|boom)/
/** What the locker and the settings play. */
const LOCKER = /^(cheer_|laugh_|clap|effort_|inspect|knifeout|knifespin|bolt|mag|pump|shell$|cover|box|belt|raise|swap|step_stone)/

export class Sound {
  private ctx: AudioContext | null = null; private bank = new Bank(); private space = new Space(); private readonly score = new Score(this.bank); private places = new Places(this.bank, this.space, this)
  private out!: GainNode; private bus = {} as Record<Bus, GainNode>; private dips = {} as Record<Exclude<Bus, 'wet'>, { node: GainNode; dB: number; until: number }>; private halls = {} as Record<Place, GainNode>
  /** Muffles the world after a blast, and while time runs slowly. */
  private low!: BiquadFilterNode; private slow!: BiquadFilterNode
  private live: Live[] = []; private strips: Record<Kind, Strip[]> = { round: [], flat: [], here: [] }; private made = 0; private last = new Map<string, number>(); private ringing: Live | null = null
  private ear: At = { x: 0, y: 0, z: 0 }; private look: At = { x: 0, y: 0, z: -1 }; private felt = 0; private paced = 1
  /** The loudest thing of late, in LUFS: what is far below it cannot be heard and is not played. */
  private top = -60; private topAt = 0
  private saying = 0; private words: Word[] = []
  /** Whose announcer speaks, by the name of the pack, and when an enemy's feet were last heard: he waits for those. */
  private whose = ''; private steps = -1e4; private wait = 0
  /** The announcer has begun a line: its words, and for how many seconds he speaks. */
  onLine: (words: string, secs: number) => void = () => {}
  /** Something of an enemy can be heard: what it is, the way to it, and how loud it is here, 0 to 1. */
  onCue: (what: Cue, yaw: number, loud: number) => void = () => {}
  /** How fast time goes: 1 as usual, less in slow motion. */
  pace = 1
  /** The match is only tried behind the loading screen: nothing of it is heard. */
  quiet = false
  /** Awareness: we hear enemy feet from further away. */
  keen = false

  constructor() {
    void this.bank.load('menu')
    onSettings(() => this.levels())
    // Browsers stay silent until the first press.
    for (const e of ['pointerdown', 'pointerup', 'keydown', 'click']) addEventListener(e, () => this.wake(), { capture: true })
    document.addEventListener('visibilitychange', () => this.levels())
  }
  /** Wakes WebAudio after a user gesture, or after Safari suspends/interrupts it across sleep or route changes. */
  wake() { this.start(); if (this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch(() => {}) }
  private taped: MediaStreamAudioDestinationNode | null = null
  /** All that can be heard, for a clip of it. */
  tap() { if (this.ctx && this.out && !this.taped) this.out.connect((this.taped = this.ctx.createMediaStreamDestination())); return this.taped?.stream ?? null }
  /** Suspends the audio thread while hidden in menus to save battery, and resumes on return. */
  hidden(off: boolean, inMatch: boolean) {
    this.levels(); const c = this.ctx; if (!c) return
    if (off && !inMatch) { if (c.state === 'running') { this.parked = true; c.suspend().catch(() => {}) } }
    else if (!off && (this.parked || c.state !== 'running')) { this.parked = false; c.resume().catch(() => {}) }
  }
  private parked = false; private called = 0
  /** Something that cannot wait, like a match that was found: it is heard for a moment although the player looks at another window. */
  call() { if (!document.hidden) return; this.called = performance.now() + 7000; this.wake(); this.levels(); setTimeout(() => this.levels(), 7100) }
  start() {
    if (this.ctx || this.refused) return
    // No sound card, or a browser that allows none: the game goes on in silence.
    const Ctor = globalThis.AudioContext ?? (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) { this.refused = true; return }
    try { this.ctx = new Ctor({ latencyHint: 'interactive', sampleRate: RATE }) } catch {
      try { this.ctx = new Ctor() } catch (e) { this.refused = true; console.warn('No sound:', e); return }
    }
    const c = this.ctx, gain = (g: number) => { const n = c.createGain(); n.gain.value = g; return n }
    const filter = () => { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 20000; f.Q.value = 0.4; return f }
    // The world is held together gently; then everything meets a ceiling. The browser's compressors add gain of their own, which is taken away again.
    const press = (threshold: number, ratio: number, knee: number, attack: number, release: number) => { const p = c.createDynamicsCompressor(); p.threshold.value = threshold; p.ratio.value = ratio; p.knee.value = knee; p.attack.value = attack; p.release.value = release; return p }
    const glue = press(-15, 2.2, 10, 0.006, 0.14), top = press(-4, 20, 4, 0.001, 0.08), sum = gain(times(3.5))
    const edge = c.createWaveShaper(), n = 4097; edge.curve = Float32Array.from({ length: n }, (_, i) => { const x = (i / (n - 1)) * 4 - 2, a = Math.abs(x); return Math.sign(x) * (a < 0.8 ? a : 0.8 + 0.18 * Math.tanh((a - 0.8) / 0.18)) })
    const half = gain(0.5); this.out = gain(0); this.low = filter(); this.slow = filter()
    for (const b of ['world', 'back', 'told', 'bed', 'voice', 'music', 'wet'] as const) this.bus[b] = gain(1)
    for (const b of ['world', 'back', 'told', 'bed', 'voice', 'music'] as const) { const node = gain(1); this.bus[b].connect(node); this.dips[b] = { node, dB: 0, until: 0 } }
    for (const b of ['world', 'back', 'bed'] as const) this.dips[b].node.connect(this.low); this.low.connect(this.slow); this.slow.connect(glue); const back = gain(times(-GLUE)); glue.connect(back); back.connect(sum)
    for (const b of ['voice', 'music'] as const) this.dips[b].node.connect(sum)
    sum.connect(top); const down = gain(times(-CEILING)), aside = gain(times(3.5)); top.connect(down); down.connect(half); half.connect(edge)
    // What a hit sounds like goes round the ceiling: that would push it down together with the shot it belongs to, and hold it back for 6 ms.
    this.dips.told.node.connect(aside); aside.connect(half); edge.connect(this.out); this.out.connect(c.destination)
    for (const p of PLACES) { this.halls[p] = gain(0); this.bus.wet.connect(this.halls[p]) }
    for (let i = 0; i < 26; i++) { if (i < ROUND) this.strips.round.push(this.strip('round')); if (i < 10) this.strips.here.push(this.strip('here')); this.strips.flat.push(this.strip('flat')) }
    this.levels(); this.score.start(c, this.bus.music); void this.rooms()
    // Those come once the menu stands.
    setTimeout(() => { this.locker(); void this.bank.load('voice') }, 1200)
  }
  /** The rooms arrive with the game's sounds. */
  private async rooms() {
    const c = this.ctx; if (!c || this.roomy || !this.bank.has('space_room')) return
    this.roomy = true
    for (const p of PLACES) { const v = c.createConvolver(); v.normalize = true; v.buffer = (await this.bank.next(`space_${p}`))!.buffer; this.halls[p].connect(v); v.connect(this.bus.world) }
  }
  private roomy = false; private refused = false
  /** Fetches what a match needs, and unpacks what must not wait. */
  async ready() { clearTimeout(this.leaving); await Promise.all([...MATCH.map(p => this.bank.warm(p, n => !LATER.test(n))), this.bank.load('voice'), this.bank.load('crew')]); await this.rooms() }
  private leaving = 0
  private locker() { for (const p of MATCH) if (p !== 'hush') void this.bank.warm(p, n => LOCKER.test(n)) }
  private levels() {
    mix.competitive = settings.competitive
    const c = this.ctx; if (!c) return
    const t = c.currentTime, set = (g: AudioParam, v: number) => g.setTargetAtTime(v, t, 0.03); this.out.channelCount = settings.mono ? 1 : 2; this.out.channelCountMode = settings.mono ? 'explicit' : 'max'
    set(this.out.gain, document.hidden && performance.now() > this.called ? 0 : settings.volume); for (const b of ['world', 'back'] as const) set(this.bus[b].gain, settings.effects); set(this.bus.told.gain, settings.marks); set(this.bus.bed.gain, settings.ambient * (mix.competitive ? times(BEDS) : 1)); set(this.bus.voice.gain, settings.voice); set(this.bus.music.gain, settings.music)
  }
  /** Steps a part of the mix back by some dB for a moment. */
  private dip(b: Exclude<Bus, 'wet'>, dB: number, hold: number, back = 0.25) {
    if (this.quiet) return
    const c = this.ctx!, t = c.currentTime, d = this.dips[b]
    if (t < d.until && dB < d.dB) return
    d.dB = dB; d.until = t + hold; d.node.gain.cancelScheduledValues(t); d.node.gain.setTargetAtTime(times(-dB), t, 0.012); d.node.gain.setTargetAtTime(1, t + hold, back)
  }

  listen(p: At, f: At) {
    const c = this.ctx; if (!c) return
    this.ear = { x: p.x, y: p.y, z: p.z }; this.look = { x: f.x, y: f.y, z: f.z }
    for (const x of this.live) if (x.goes) x.goes.put(x.goes.with)
    const l = c.listener, t = c.currentTime
    if (l.positionX) for (const [k, v] of [[l.positionX, p.x], [l.positionY, p.y], [l.positionZ, p.z], [l.forwardX, f.x], [l.forwardY, f.y], [l.forwardZ, f.z]] as const) k.setValueAtTime(v, t)
    else { l.setPosition(p.x, p.y, p.z); l.setOrientation(f.x, f.y, f.z, 0, 1, 0) }
    if (this.pace !== this.paced) { this.paced = this.pace; this.slow.frequency.setTargetAtTime(Math.max(700, 20000 * this.pace ** 1.6), t, 0.05) }
    this.places.frame(c, this.bus.bed, this.ear); if (t - this.felt > 0.2) { this.felt = t; this.space.feel(this.ear); for (const p of PLACES) this.halls[p].gain.setTargetAtTime(this.space.is[p] ** 0.7, t, 0.2) }
  }
  /** A blast next to the ears: everything goes dull, and they ring. Never undoes a stun that is still going on. */
  daze(k: number) {
    const c = this.ctx; if (!c || this.quiet) return
    k = Math.min(1, k); const t = c.currentTime, f = this.low.frequency
    if (t >= this.stunUntil) { f.cancelScheduledValues(t); f.setValueAtTime(20000 - 19300 * k, t + 0.05); f.exponentialRampToValueAtTime(20000, t + 0.5 + k * 2) }
    if (k > 0.25 && t >= this.stunUntil) this.put('ears', { gain: k })
  }

  private ring: Live | null = null; private stunUntil = 0
  /** A stun went off next to us: for `secs` the world is dull and far, and two tones stand in the ears. It comes back slowly at first. 0 ends it. */
  stun(secs: number) {
    const c = this.ctx; if (!c || this.quiet) return
    const t = c.currentTime, f = this.low.frequency, g = this.dips.world.node.gain, over = t + secs
    if (this.ring) { this.hushed(this.ring, 0.1); this.ring = null }
    if (!secs && t >= this.stunUntil) return
    this.stunUntil = secs ? over : 0
    f.cancelScheduledValues(t); g.cancelScheduledValues(t); if (!secs) { f.setTargetAtTime(20000, t, 0.08); g.setTargetAtTime(1, t, 0.08); return }
    f.setTargetAtTime(480, t, 0.015); f.setValueAtTime(480, t + secs * 0.45); f.exponentialRampToValueAtTime(20000, over); g.setTargetAtTime(times(-7), t, 0.015); g.setTargetAtTime(1, t + secs * 0.5, secs * 0.16)
    if ((this.ring = this.put('ringing', { loop: secs }))) { const r = this.ring.gain.gain, much = r.value; r.setValueAtTime(much, t); r.setValueAtTime(much, t + secs * 0.35); r.exponentialRampToValueAtTime(much * 0.02, over) }
  }

  /** Shots fall close by: what only fills the silence makes way. */
  private fight(hold = 0.5) { this.dip('bed', 9, hold, 0.9); this.dip('music', 8, hold, 0.9); this.dip('voice', 3, hold, 0.4) }

  play(name: string, o: Opts = {}) { this.put(name, o) }
  /** Starts a sound now, unless nobody would hear it or something more important needs the room. */
  private put(name: string, o: Opts): Live | null {
    if (this.quiet) return null
    const c = this.ctx
    if (!c || c.state !== 'running' || !this.bank.has(name)) return null
    const at = o.with ?? o.at, side: Side | undefined = o.foe === undefined ? (at ? undefined : 'mine') : o.foe ? 'foe' : 'ours', heard = level(o.as ?? name, side), l = this.keen && side === 'foe' && heard.feet ? { ...heard, near: heard.near * KEEN, far: heard.far * KEEN } : heard, d = at ? Math.hypot(at.x - this.ear.x, at.y - this.ear.y, at.z - this.ear.z) : 0, now = c.currentTime
    let loud = l.loud + 20 * Math.log10(Math.max(1e-4, o.gain ?? 1)) + (at ? lost(l, d) : 0)
    if (loud < -58) return null
    const key = at ? `${name}${Math.round(at.x)},${Math.round(at.z)}` : name; if (now - (this.last.get(key) ?? -1) < 0.018) return null
    const wall = at && d > 1.5 && !l.told ? this.space.behind(this.ear, at, now) : 0; loud -= wall * l.wall
    this.top = Math.max(-60, this.top - (now - this.topAt) * 28); this.topAt = now
    if (l.rank < 4 && at && loud < this.top - 38) return null
    const take = o.take ?? this.bank.next(name); if (!take) return null
    if (take instanceof Promise) { void take.then(t => { const late = c.currentTime - now; if (late < 0.3) this.put(name, { ...o, take: t, delay: Math.max(0, (o.delay ?? 0) - late) }) }, () => {}); return null }
    const group = (o.as ?? (l.rank < 2 ? name.split('_')[0] : name)) + (side ?? ''); if (!this.room(group, l, loud, now)) return null
    this.last.set(key, now); if (this.last.size > 400) this.last.clear()
    if (at && loud > HEARD) { const cue: Cue | '' = SHOTS.test(o.as ?? '') ? 'shot' : side !== 'foe' ? '' : l.feet ? 'step' : 'move'; if (cue) this.onCue(cue, Math.atan2(this.ear.x - at.x, this.ear.z - at.z), Math.min(1, (loud - HEARD) / 26)) }
    if (!o.delay) this.top = Math.max(this.top, loud)
    const src = c.createBufferSource(), rate = (o.rate ?? 1) * (1 + (Math.random() * 2 - 1) * l.vary) * (l.told ? 1 : Math.max(0.45, this.pace)); src.buffer = take.buffer; src.playbackRate.value = rate
    // Sound takes its time to get here.
    const start = now + (o.delay ?? 0) + (d > 6 ? Math.min(0.35, d / AIR) : 0), much = times(loud - take.loud); let gain: GainNode, goes: Live['goes']
    if (l.told) { gain = c.createGain(); gain.gain.value = much; src.connect(gain); gain.connect(this.bus.told); src.onended = () => { src.disconnect(); gain.disconnect() } }
    else {
      // The last few places for headphones are kept for those one listens for.
      const free = this.strips.round.length + ROUND - this.made, kind: Kind = !at ? 'here' : settings.headphones && l.rank > 1 && free > (l.cue ? 0 : 5) ? 'round' : 'flat', x = this.strips[kind].pop() ?? this.strip(kind), to = l.back ? 'back' : 'world'; gain = x.gain
      if (x.to !== to) { const last = x.pan ?? x.dull; last.disconnect(this.bus[x.to]); last.connect(this.bus[to]); x.to = to }
      // Air takes the edge off far things, walls take much more.
      x.dull.frequency.value = Math.max(500, Math.min(20000, 24000 * l.bright * Math.exp(-d / 85)) * (1 - 0.95 * wall ** 0.6)); x.gain.gain.cancelScheduledValues(0); x.gain.gain.setValueAtTime(o.swell ? much * 0.35 : much, now)
      if (o.swell) x.gain.gain.setTargetAtTime(much, now + 0.09, 0.03)
      x.wet.gain.value = l.wet < -60 ? 0 : times(l.wet + Math.min(8, Math.max(0, 8 * Math.log10(Math.max(1, d / l.near)))) + wall * 5)
      if (at) this.point(x, at, l.feet)
      if (o.with) goes = { with: o.with, put: p => { this.point(x, p, l.feet); gain.gain.setTargetAtTime(times(loud - take.loud - lost(l, d) + lost(l, this.away(p))), c.currentTime, 0.03) } }
      src.connect(x.gain); const two = o.and && this.beside(o.and, loud, much, x.gain, start, rate); src.onended = () => { src.disconnect(); two?.disconnect(); this.strips[kind].push(x) }
    }
    if (o.loop) { src.loop = true; src.loopStart = take.lead; src.loopEnd = take.lead + take.secs; src.start(start, take.lead); src.stop(start + o.loop) } else src.start(start)
    if (l.cue && loud > HEARD) { this.dip('back', 6, 0.16 + start - now, 0.2); if (l.feet) { this.dip('voice', 7, 0.12 + start - now, 0.15); this.dip('music', 9, 0.3 + start - now, 0.5); this.steps = performance.now() } }
    const x: Live = { group, src, gain, rank: l.rank, loud, ends: start + (o.loop ?? take.buffer.duration / rate), goes }; this.live.push(x); return x
  }
  private away(p: At) { return Math.hypot(p.x - this.ear.x, p.y - this.ear.y, p.z - this.ear.z) }
  /** Puts a sound where it comes from, and bends its colour the way that place does. */
  private point(x: Strip, at: At, feet: boolean) {
    const { pan, body, air } = x; if (!pan) return
    const b = bend(this.ear, this.look, at, feet); body!.gain.value = b.body; air!.gain.value = b.air
    if (pan.positionX) { pan.positionX.value = at.x; pan.positionY.value = b.y; pan.positionZ.value = at.z } else pan.setPosition(at.x, b.y, at.z)
  }
  /** A second sound through the same strip as the first, such as the kit that rattles with a step. It must be over before that one is. */
  private beside([name, dB]: readonly [string, number], loud: number, much: number, to: GainNode, start: number, rate: number) {
    const c = this.ctx!, take = this.bank.next(name); if (!take || take instanceof Promise) return null
    // The strip turns both by `much`, which was meant for the first.
    const src = c.createBufferSource(), g = c.createGain(); src.buffer = take.buffer; src.playbackRate.value = rate; g.gain.value = times(loud - take.loud + dB) / much; src.connect(g); g.connect(to); src.start(start); return g
  }
  private strip(kind: Kind): Strip {
    const c = this.ctx!, gain = c.createGain(), dull = c.createBiquadFilter(), wet = c.createGain(), pan = kind === 'here' ? null : c.createPanner()
    dull.type = 'lowpass'; dull.Q.value = 0.3; gain.connect(dull); dull.connect(wet); wet.connect(this.bus.wet)
    if (!pan) { dull.connect(this.bus.world); return { gain, dull, body: null, air: null, pan, wet, to: 'world' } }
    const body = c.createBiquadFilter(), air = c.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 230; body.Q.value = 0.7; air.type = 'highshelf'; air.frequency.value = 3200
    pan.panningModel = kind === 'round' ? 'HRTF' : 'equalpower'; pan.rolloffFactor = 0; dull.connect(body); body.connect(air); air.connect(pan); pan.connect(this.bus.world); if (kind === 'round') this.made++
    return { gain, dull, body, air, pan, wet, to: 'world' }
  }
  /** Makes room for one more, or says there is none. */
  private room(group: string, l: Level, loud: number, now: number) {
    this.live = this.live.filter(x => x.ends > now)
    const same = this.live.filter(x => x.group === group)
    const worst = (xs: Live[]) => xs.reduce((a, b) => (b.rank * 8 + b.loud < a.rank * 8 + a.loud ? b : a))
    if (same.length >= l.most) { const w = same[0]; if (w.loud > loud + 6) return false; this.hushed(w, 0.04) }
    if (this.live.length >= MOST) { const w = worst(this.live); if (w.rank * 8 + w.loud >= l.rank * 8 + loud) return false; this.hushed(w) }
    return true
  }
  /** Fades one out. Of one that is over nothing is touched: what it was played through may carry another by now. */
  private hushed(x: Live, time = 0.012) { const t = this.ctx!.currentTime; if (x.ends <= t) return; x.gain.gain.setTargetAtTime(0, t, time); x.src.stop(t + time * 6); x.ends = Math.min(x.ends, t + time * 6); this.live = this.live.filter(y => y !== x) }

  /** A gun going off. Without a place it is the one in our own hands. `left` is how much of its magazine is still there, 0 to 1. */
  shot(gun: number, o: { at?: At; foe?: boolean; left?: number; hush?: boolean } = {}) {
    // Through a suppressor it is a cough and the gun's own works: plain from near by, lost across a yard, and nothing rings.
    if (o.hush) { this.put(`${GUN_SOUND[gun]}_hush`, o.at ? { as: o.foe === false ? 'hush_mate' : 'hush_near', at: o.at } : { as: 'hush' }); if (!o.at && (o.left ?? 1) < 0.25) this.put('dry', { gain: 0.35 + (0.25 - o.left!) * 2.4 }); return }
    const name = GUN_SOUND[gun], size = SIZE[gun], at = o.at, more = times(OWN[gun]), is = this.space.is, place = PLACES.reduce((a, b) => (is[b] > is[a] ? b : a)); if (!this.ctx) return
    if (!at) {
      this.put(name, { as: 'gun', gain: more })
      // Only the last shot rings out: the one before it is cut short by the next bang, as ears do.
      if (this.ringing) this.hushed(this.ringing, 0.05)
      // It swells when no other follows: in the middle of a burst it would only hide who comes.
      this.ringing = this.put(`tail_${size}_${place}`, { gain: more, swell: true })
      if (o.left !== undefined && o.left < 0.25) this.put('dry', { gain: 0.35 + (0.25 - o.left) * 2.4 })
      this.fight(); return
    }
    const d = Math.hypot(at.x - this.ear.x, at.y - this.ear.y, at.z - this.ear.z), close = 1 - ramp(d, 12, 62), who = o.foe === false ? 'mate' : 'gun'
    if (close > 0.04) this.put(`${name}_near`, { as: `${who}_near`, at, gain: more * Math.sqrt(close) })
    if (close < 0.96) this.put(`${name}_far`, { as: `${who}_far`, at, gain: more * Math.sqrt(1 - close) })
    if (d > 8 && o.foe !== false) this.put(`tail_${size}_${place}`, { as: 'tail_far', at, gain: more })
    if (d < 25) this.fight(0.3)
  }
  /** Benny has come: his voice is fetched. */
  cat() { return this.bank.warm('benny', () => true) }
  /** What he says arrives somewhere. The big one he shouts as well, `from` somewhere, or out of our own hands. */
  meow(at: At, big: boolean, from?: At, foe?: boolean) {
    if (!this.ctx) return
    this.put('cat_zap', { at, gain: big ? 1.4 : 1, rate: big ? 0.7 : 1 }); if (this.away(at) < 30) this.fight(big ? 0.9 : 0.4)
    if (big) { this.put('cat_roar', from ? { at: from, foe } : {}); this.blast(at, true) } else this.put('blast', { as: 'cat_zap', at, gain: 0.45, rate: 1.35 })
  }
  /** A foot coming down. The floor says which sound it is, the speed how loud, how far it carries and how much kit rattles along. Without a place it is our own. */
  step(on: Surface, o: Gait = {}) {
    const v = o.speed ?? 5, how = o.hush ? 'silent' : v < CAREFUL ? 'soft' : v < SPRINT ? 'walk' : o.flat ? 'flat' : 'run'
    this.put(`step_${on}`, { at: o.at, foe: o.foe, as: how, and: how === 'flat' ? ['rattle', -1] : how === 'run' ? ['rattle', -7] : undefined })
  }
  /** Coming down with both feet. `hard` is 0 to 1. */
  land(on: Surface, o: { at?: At; foe?: boolean; hard?: number; hush?: boolean } = {}) { this.put(`land_${on}`, { at: o.at, foe: o.foe, gain: (0.3 + 0.7 * Math.min(1, o.hard ?? 1)) * (o.hush ? HUSHED : 1) }) }
  jump(o: { at?: At; foe?: boolean; hush?: boolean } = {}) { this.put('jump', { at: o.at, foe: o.foe, gain: o.hush ? HUSHED : 1 }) }
  /** Somebody pulls up onto a ledge. */
  mantle(o: { at?: At; foe?: boolean; hush?: boolean } = {}) { this.put('mantle', { at: o.at, foe: o.foe, gain: o.hush ? HUSHED : 1 }) }
  private slides = new Map<number, Live>()
  /** A slide begins. `with` is somebody's own place, which it goes along with, and `who` their seat: nothing for our own. It lasts until `slid`. */
  slide(on: Surface, o: { with?: At; foe?: boolean; hush?: boolean; who?: number } = {}) {
    const who = o.who ?? -1; this.slid(who); const x = this.put(`slide_${SLIDES[on]}`, { with: o.with, foe: o.foe, gain: o.hush ? HUSHED : 1 }); if (x) this.slides.set(who, x)
  }
  /** It is over, whichever way. */
  slid(who = -1) { const x = this.slides.get(who); if (!x) return; this.slides.delete(who); if (this.live.includes(x)) this.hushed(x, 0.035) }
  /** Up again before the slide has run out: a short snap of cloth, sling and gun. `rested` is whether it was the jump that finished a clean one. */
  cancel(o: { at?: At; foe?: boolean; hush?: boolean; who?: number; rested?: boolean } = {}) {
    this.slid(o.who); this.put('cancel', { at: o.at, foe: o.foe, gain: (o.hush ? HUSHED : 1) * (o.rested === false ? (o.at ? 0.6 : 0.3) : 1) })
  }
  /** Somebody hits the ground for good. */
  fall(on: Surface, at?: At) { this.put(`bodyfall_${FALLS[on]}`, { at }); if (on === 'water') this.put('splash', { at, gain: 0.6 }) }
  /** A grenade, or the heavy core, hits something on its way. `hard` is 0 to 1. */
  bounce(on: Surface, at: At, hard: number, foe?: boolean, core = false, can = false) {
    const soft = FALLS[on] === 'soft', rate = core ? 0.55 : on === 'wood' ? 0.8 : 1
    if (soft) this.put(`land_${on}`, { as: 'clink', at, foe, gain: hard * 0.5, rate: 1.25 }); else this.put(can ? 'can' : 'clink', { at, foe, gain: hard, rate })
    if (on === 'metal' || on === 'grate') this.put('steel', { at, gain: hard * 0.35, rate: 0.8 }); else if (on === 'wood') this.put('land_wood', { as: 'clink', at, foe, gain: hard * 0.6, rate: 1.3 })
  }
  private throats = new Map<number, { at: number; now: Live | null }>()
  /** A soldier's own voice. The face says whose it is, the seat how deep: the same one always sounds the same. A new cry cuts the last one short, and nobody cries out at every scratch. */
  cry(what: Cry, who: { face: number; seat: number }, o: { at?: At; gain?: number } = {}) {
    const c = this.ctx; if (!c) return
    const had = this.throats.get(who.seat), t = c.currentTime; if (what !== 'die' && had && t - had.at < 1.1) return
    if (had?.now && had.now.ends > t) this.hushed(had.now, 0.02)
    this.throats.set(who.seat, { at: t, now: this.put(`${what}_${voiceOf(who.face)}`, { ...o, as: `cry_${what}`, rate: 0.93 + ((who.seat * 5 + who.face * 3) % 8) * 0.02 }) })
  }
  /** An empty case, the hull of a shell or a spent magazine meets the floor, `hard` metres a second fast. */
  litter(what: 'shell' | 'hull' | 'mag', on: Surface, at: At, hard: number) {
    const gain = Math.min(1, 0.25 + hard / 4); if (on === 'water') { if (what === 'mag') this.put('pool', { at, gain: 0.5 }); return }
    this.put(what === 'hull' ? 'hull' : what === 'mag' ? (FALLS[on] === 'soft' ? 'mag_soft' : 'mag_hard') : `brass_${BRASS[on]}`, { at, gain, rate: what === 'mag' && on === 'wood' ? 0.85 : 1 })
  }
  /** A bullet meets a wall, a floor or the water. */
  wall(mat: string, at: At) {
    const on = surfaceOf(mat), hard = on === 'metal' || on === 'grate' || on === 'stone' || on === 'tile'
    this.put(mat === 'glass' ? 'glass' : on === 'water' ? 'pool' : on === 'metal' || on === 'grate' ? 'steel' : on === 'wood' ? 'plank' : on === 'stone' || on === 'tile' ? 'stone' : 'dirt', { at }); if (hard && Math.random() < 0.12) this.put('rico', { at })
  }
  /** A blast: the crack of it near by, only the thud from afar. `big` is the bomb. */
  blast(at: At, big = false) {
    const d = Math.hypot(at.x - this.ear.x, at.y - this.ear.y, at.z - this.ear.z), close = 1 - ramp(d, 25, 70); if (!this.ctx) return
    if (big) this.put('boom', { at }); else { if (close > 0.04) this.put('blast', { at, gain: Math.sqrt(close) }); if (close < 0.96) this.put('blastfar', { at, gain: Math.sqrt(1 - close) }) }
    if (d < 30 || big) { this.fight(0.9); this.dip('back', 9, 0.35, 0.5) }
  }
  /** A stun goes off: sharp from near by, a slap from afar. */
  pop(at: At) { const d = this.away(at), close = 1 - ramp(d, 18, 45); if (!this.ctx) return; if (close > 0.04) this.put('stunpop', { at, gain: Math.sqrt(close) }); if (close < 0.96) this.put('stunfar', { at, gain: Math.sqrt(1 - close) }); if (d < 14) { this.fight(0.7); this.dip('back', 7, 0.2, 0.4) } }
  /** A bullet goes by: a crack when it is close, a hiss when it is not. `d` is how far it stayed away. */
  bullet(at: At, d: number) { if (d < 1.3) this.put('crack', { at }); else if (d < 3.2) this.put('whiz', { at, gain: 1.3 - d * 0.25 }) }
  /** Lightning struck `far` metres away. */
  thunder(far: number, dir?: At) { this.places.thunder(far, this.ear, dir) }
  /** How hot the match is, 0 to 1: the music follows. */
  heat(k: number) { this.score.heat(k) }

  /** A sound that goes on until told otherwise. Returns a way to steer it. */
  hum(name: string) {
    let x: { src: AudioBufferSourceNode; gain: GainNode; dull: BiquadFilterNode; pan: PannerNode; wet: GainNode; loud: number } | null = null, quiet = 0, wall = 0, looked = 0
    let l = level(name), whose: boolean | null | undefined = null
    const stop = () => {
      if (!x) return
      const cur = x, t = this.ctx!.currentTime; x = null
      cur.gain.gain.setTargetAtTime(0, t, 0.04)
      cur.src.onended = () => { cur.src.disconnect(); cur.gain.disconnect(); cur.dull.disconnect(); cur.pan.disconnect(); cur.wet.disconnect() }
      cur.src.stop(t + 0.3)
    }
    return {
      set: (gain: number, at?: At, rate = 1, foe?: boolean) => {
        const c = this.ctx; if (!c || this.quiet || c.state !== 'running') return
        if (gain > 0 && whose !== foe) { whose = foe; l = level(name, foe === undefined ? (at ? undefined : 'mine') : foe ? 'foe' : 'ours') }
        const now = c.currentTime, d = at ? Math.hypot(at.x - this.ear.x, at.y - this.ear.y, at.z - this.ear.z) : 0, on = gain > 0.001 && d < l.far
        if (!on) { if (x && now - quiet > 0.4) stop(); if (x) x.gain.gain.setTargetAtTime(0, now, 0.05); return }
        quiet = now
        if (!x) {
          const take = this.bank.next(name); if (!take || take instanceof Promise) return
          const src = c.createBufferSource(), g = c.createGain(), dull = c.createBiquadFilter(), pan = c.createPanner(), wet = c.createGain(); src.buffer = take.buffer; src.loop = true; src.loopStart = take.lead; src.loopEnd = take.lead + take.secs
          g.gain.value = 0; dull.type = 'lowpass'; dull.Q.value = 0.3; pan.panningModel = 'equalpower'; pan.rolloffFactor = 0; wet.gain.value = times(l.wet); src.connect(g); g.connect(dull); dull.connect(pan); pan.connect(this.bus[l.back ? 'back' : 'world']); dull.connect(wet); wet.connect(this.bus.wet)
          src.start(now, take.lead + Math.random() * take.secs); x = { src, gain: g, dull, pan, wet, loud: take.loud }
        }
        if (at && now - looked > 0.15) { looked = now; wall = this.space.behind(this.ear, at, now) }
        const a = at ?? this.ear; x.gain.gain.setTargetAtTime(times(l.loud - x.loud + (at ? lost(l, d) : 0) - wall * l.wall) * gain, now, 0.05); x.src.playbackRate.setTargetAtTime(rate * Math.max(0.45, this.pace), now, 0.08)
        x.dull.frequency.setTargetAtTime(Math.max(500, 20000 * l.bright * Math.exp(-d / 85) * (1 - 0.95 * wall ** 0.6)), now, 0.08); if (x.pan.positionX) { x.pan.positionX.value = a.x; x.pan.positionY.value = a.y; x.pan.positionZ.value = a.z } else x.pan.setPosition(a.x, a.y, a.z)
      }, stop,
    }
  }

  /** Which side's announcer speaks: 0 Vanguard's, 1 Redline's. Watchers hear Vanguard's. */
  side(team: number) { this.whose = SPEAKERS[team] ?? SPEAKERS[0]; void this.bank.load(this.whose).then(() => this.speak()) }
  /** The announcer says a line. More pressing news goes first, news takes the place of older news about the same thing, and what is stale is dropped. `rank` goes from 0, nice to know, to 5. */
  say(name: string, rank = 1) { this.queue({ name, about: name.split('_')[0], rank }) }
  /** A team mate calls something, by the words on the call wheel. Always the same voice for the same soldier. */
  mate(words: string, who: { face: number; seat: number }) { this.queue({ name: words.toLowerCase().replaceAll(' ', '_'), about: `seat ${who.seat}`, rank: 1, mate: { voice: voiceOf(who.face), rate: 0.94 + ((who.seat * 5 + who.face * 3) % 8) * 0.017 } }) }
  private queue(w: Omit<Word, 'from' | 'until'>) {
    const now = performance.now(); if (!this.ctx) return
    this.words = [...this.words.filter(x => x.about !== w.about && x.until > now), { ...w, from: now, until: now + LASTS[Math.min(w.rank, LASTS.length - 1)] }].sort((a, b) => b.rank - a.rank); this.speak()
  }
  private line({ name, mate }: Word) { return (mate ? [`${mate.voice}_${name}`] : [`${this.whose}_${name}`, `v_${name}`]).find(n => this.bank.has(n)) }
  private speak() {
    const c = this.ctx, now = performance.now(); if (!c || this.saying > now) return
    this.words = this.words.filter(w => w.until > now); const w = this.words.find(w => this.line(w)); if (!w) return
    // Never over the steps of an enemy, unless it cannot wait any longer. What decides a round waits for nobody: a bomb has been planted, or there is nothing left to listen for.
    if (w.rank < 4 && now - this.steps < 450 && now - w.from < (w.until - w.from) * (w.rank > 2 ? 0.3 : 0.9)) { clearTimeout(this.wait); this.wait = window.setTimeout(() => this.speak(), 120); return }
    this.words = this.words.filter(x => x !== w); const packed = this.bank.next(this.line(w)!); if (!packed) return
    this.saying = now + 200; void Promise.resolve(packed).then(take => { this.utter(take, w.mate); if (!w.mate) this.onLine(LINES[w.name]?.[take.n] ?? '', take.secs) }, () => {})
  }
  private utter(take: Take, mate: Word['mate']) {
    const c = this.ctx!, now = performance.now(), s = c.createBufferSource(), g = c.createGain(), l = level(mate ? 'mate' : 'v'), secs = take.secs / (mate?.rate ?? 1); s.buffer = take.buffer; s.playbackRate.value = mate?.rate ?? 1; g.gain.value = times(l.loud - take.loud); s.connect(g); g.connect(this.bus.voice); s.onended = () => { s.disconnect(); g.disconnect() }; s.start()
    this.saying = now + secs * 1000 + 40; this.dip('back', 4, secs, 0.25); this.dip('bed', 5, secs, 0.4); this.dip('music', 5, secs, 0.4)
    setTimeout(() => this.speak(), secs * 1000 + 60)
  }
  /** What goes on all the time: `theme`, `load` or nothing. With `once` a piece that plays to its end over it: `win`, `lose`, `round_won`, `round_lost`, `last_kill`, `heroes`, `fallen`. */
  music(name: string, once = false) { this.score.play(name, once) }
  /** What the place sounds like. `cast` sends a ray through the solid world, so walls muffle and halls ring. */
  scene(map: GameMap | null, cast?: Cast) { if (!map) { this.stun(0); for (const k of [...this.slides.keys()]) this.slid(k); this.score.heat(0); this.throats.clear(); this.last.clear(); this.ringing = null } this.space.cast = map ? cast ?? null : null; clearTimeout(this.leaving); if (map) void this.ready(); else this.leaving = window.setTimeout(() => { this.bank.cool(); this.locker() }, 20000); void this.places.enter(map) }
}
/** What the two compressors add of their own, in dB. */
const GLUE = 3.3, CEILING = 1.5
