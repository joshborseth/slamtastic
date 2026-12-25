/** Talks to the server, and gets back in when the line drops. The range runs in the page itself. */
import { Heard } from '../shared/changes.ts'
import { Core } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import type { GameMap } from '../shared/map.ts'
import { packCommands, PROTOCOL, readSnapshot, type Command, type Snapshot, type ToClient, type ToServer } from '../shared/net.ts'
import { Sim } from '../shared/sim.ts'
import { settings } from './settings.ts'

export interface Link {
  /** False when they went nowhere. */
  commands(list: Command[]): boolean; gun(id: number, kit: number): void; mark(yaw: number, pitch: number, danger: boolean): void
  /** Nothing gets through: neither do we hear what happens, nor does anybody hear of us. */
  readonly stuck: boolean
}
/** How often the line is looked at, in ms, and after how many looks without a word in a match it counts as stuck, and as dead. */
const LOOK = 250, STUCK = 4, DEAD = 10

export class Net implements Link {
  private ws: WebSocket | null = null; private key: string | undefined; private tries = 0; private asked: ToServer[] = []
  /** How many looks in a row found nothing new. Looks, not time: a page that was busy itself has news waiting. */
  private quiet = 0
  /** In a match, where there is news in every step. */
  private busy = false
  state: 'closed' | 'opening' | 'open' = 'closed'
  ping = 0; online = 0
  /** How many play each mode right now. */
  modes: number[] = []
  /** Where we most likely play next. */
  soon = ''
  get playing() { return this.modes.reduce((a, b) => a + b, 0) }
  onMessage: (m: ToClient) => void = () => {}
  onSnapshot: (s: Snapshot, raw: ArrayBuffer) => void = () => {}
  onState: () => void = () => {}
  constructor() {
    let n = 0
    setInterval(() => {
      if (!this.ws) return
      // The line is dead, whatever the browser believes. A new one finds the same seat.
      if (++this.quiet >= (this.state === 'opening' ? DEAD * 2 + this.tries * 8 : this.busy ? DEAD : 32)) return this.lost(this.ws)
      if (this.quiet === STUCK) this.onState()
      if (this.state === 'open' && ++n % 4 === 0) this.say({ t: 'ping', at: performance.now() })
    }, LOOK)
    // From one network into another: the old line will never say another word.
    addEventListener('online', () => { if (this.state === 'opening') this.lost(this.ws); this.tries = 0; this.open() })
  }
  get stuck() { return this.state !== 'open' || (this.busy && this.quiet >= STUCK) }
  open() {
    if (this.ws) return
    this.quiet = 0; this.set('opening')
    const ws = (this.ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/play`))
    const heard = new Heard()
    ws.binaryType = 'arraybuffer'
    ws.onopen = () => {
      ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL, name: settings.name, look: settings.look, gun: settings.gun, kit: settings.kit, pad: false, key: this.key } satisfies ToServer))
      this.set('open')
      for (const m of this.asked.splice(0)) this.say(m)
    }
    ws.onmessage = e => {
      if (this.ws !== ws) return
      const late = this.stuck; this.quiet = 0; if (late) this.onState()
      if (typeof e.data !== 'string') { this.tries = 0; const raw = heard.read(new Uint8Array(e.data)); this.onSnapshot(readSnapshot(raw), raw); return }
      const m = JSON.parse(e.data) as ToClient
      if (m.t === 'pong') { this.tries = 0; const p = performance.now() - m.at; /* One stall does not make a slow line. */ this.ping = this.ping ? this.ping * 0.7 + Math.min(p, this.ping * 1.5 + 50) * 0.3 : p; this.online = m.online; this.modes = m.modes; this.soon = m.soon; this.onState(); return }
      if (m.t === 'match' || m.t === 'welcome') this.key = m.key
      this.busy = m.t === 'match' || (this.busy && m.t !== 'home' && m.t !== 'lobby' && m.t !== 'queue')
      this.onMessage(m)
    }
    ws.onclose = () => this.lost(ws)
  }
  /** The first try to get back is made at once. In a match they come quickly, because the seat is not kept for long. */
  private lost(ws: WebSocket | null) { if (this.ws !== ws) return; this.ws = null; ws?.close(); this.set('closed'); const n = this.tries++; setTimeout(() => this.open(), n ? Math.min(this.busy ? 1500 : 6000, 200 * 2 ** n) : 0) }
  /** Comes back in with the account the browser now has. */
  again() { const w = this.ws; this.ws = null; this.key = undefined; w?.close(); this.open() }
  private set(s: Net['state']) { this.state = s; this.onState() }
  say(m: ToServer) { if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m)); else if (m.t !== 'ping') { this.asked.push(m); this.open() } }
  commands(list: Command[]) { if (this.ws?.readyState !== WebSocket.OPEN) return false; this.ws.send(packCommands(list)); return true }
  gun(id: number, kit: number) { this.say({ t: 'gun', gun: id, kit }) }
  mark(yaw: number, pitch: number, danger: boolean) { this.say({ t: 'mark', yaw, pitch, danger }) }
}

/** The practice range: a match of one, stepped by the page whenever the player takes a step. */
export class Alone implements Link {
  readonly stuck = false
  private sim: Sim; private markLog = { times: [] as number[], lastDanger: false, lastAt: -1e9, upgraded: false }
  onSnapshot: (s: Snapshot, raw: ArrayBuffer) => void = () => {}
  onMark: (m: Extract<ToClient, { t: 'mark' }>) => void = () => {}
  constructor(core: Core, map: GameMap, gun: number, kit: number) {
    this.sim = new Sim(core, map)
    this.sim.sit(0, 0, gun, false, kit)
    this.sim.start(L.M_RANGE, 999999, 5999, 7)
  }
  commands(list: Command[]) {
    for (const c of list) { this.sim.input(0, [c]); this.sim.tick() }
    for (const [, d] of this.sim.news()) this.onSnapshot(readSnapshot(d.buffer as ArrayBuffer), d.buffer as ArrayBuffer)
    return true
  }
  gun(id: number, kit: number) { this.sim.gun(0, id, kit) }
  mark(yaw: number, pitch: number, danger: boolean) {
    const now = performance.now(), rec = this.markLog
    rec.times = rec.times.filter(t => now - t < 5000)
    const upgrade = danger && !rec.lastDanger && !rec.upgraded && now - rec.lastAt <= 450
    if (!upgrade && rec.times.length >= 3) return
    const hit = this.sim.castMark(0, yaw, pitch, danger)
    if (!hit) return
    if (upgrade) { rec.upgraded = true; rec.lastDanger = true; rec.lastAt = now }
    else { rec.times.push(now); rec.lastDanger = hit.danger; rec.lastAt = now; rec.upgraded = false }
    this.onMark({ t: 'mark', by: 0, ...hit })
  }
  /** Stands a target up or lays it down, somewhere else if told so. */
  target(seat: number, up: boolean, to?: { at: readonly number[]; size: readonly number[] }) { this.sim.target(seat, up, to) }
}
