/** Talks to the server, and gets back in when the line drops. The range runs in the page itself. */
import { Heard } from '../shared/changes.ts'
import { Core } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import { MAPS } from '../shared/maps/index.ts'
import { packCommands, PROTOCOL, readSnapshot, type Command, type Snapshot, type ToClient, type ToServer } from '../shared/net.ts'
import { Sim } from '../shared/sim.ts'
import { settings } from './settings.ts'

export interface Link { commands(list: Command[]): void; gun(id: number, kit: number): void }

export class Net implements Link {
  private ws: WebSocket | null = null; private key: string | undefined; private tries = 0; private asked: ToServer[] = []
  /** Since when a ping waits for its answer, or 0. */
  private due = 0
  state: 'closed' | 'opening' | 'open' = 'closed'
  ping = 0; online = 0
  /** How many play each mode right now. */
  modes: number[] = []
  get playing() { return this.modes.reduce((a, b) => a + b, 0) }
  onMessage: (m: ToClient) => void = () => {}
  onSnapshot: (s: Snapshot, raw: ArrayBuffer) => void = () => {}
  onState: () => void = () => {}
  constructor() {
    setInterval(() => {
      if (this.state !== 'open') return
      const now = performance.now()
      // Nothing for eight seconds: the line is dead, whatever the browser believes. A new one finds the same seat.
      if (this.due && now - this.due > 8000) return this.lost(this.ws)
      this.due ||= now; this.say({ t: 'ping', at: now })
    }, 1000)
  }
  open() {
    if (this.ws) return
    this.set('opening')
    const ws = (this.ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/play`))
    const heard = new Heard()
    ws.binaryType = 'arraybuffer'
    ws.onopen = () => {
      this.tries = this.due = 0
      ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL, name: settings.name, look: settings.look, gun: settings.gun, kit: settings.kit, pad: false, key: this.key } satisfies ToServer))
      this.set('open')
      for (const m of this.asked.splice(0)) this.say(m)
    }
    ws.onmessage = e => {
      if (this.ws !== ws) return
      this.due = 0
      if (typeof e.data !== 'string') { const raw = heard.read(new Uint8Array(e.data)); this.onSnapshot(readSnapshot(raw), raw); return }
      const m = JSON.parse(e.data) as ToClient
      if (m.t === 'pong') { const p = performance.now() - m.at; this.ping = this.ping ? this.ping * 0.7 + p * 0.3 : p; this.online = m.online; this.modes = m.modes; this.onState(); return }
      if (m.t === 'match' || m.t === 'welcome') this.key = m.key
      this.onMessage(m)
    }
    ws.onclose = () => this.lost(ws)
  }
  private lost(ws: WebSocket | null) { if (this.ws !== ws) return; this.ws = null; ws?.close(); this.set('closed'); setTimeout(() => this.open(), Math.min(6000, 400 * 2 ** this.tries++)) }
  /** Comes back in with the account the browser now has. */
  again() { const w = this.ws; this.ws = null; this.key = undefined; w?.close(); this.open() }
  private set(s: Net['state']) { this.state = s; this.onState() }
  say(m: ToServer) { if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m)); else if (m.t !== 'ping') { this.asked.push(m); this.open() } }
  commands(list: Command[]) { if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(packCommands(list)) }
  gun(id: number, kit: number) { this.say({ t: 'gun', gun: id, kit }) }
}

/** The practice range: a match of one, stepped by the page whenever the player takes a step. */
export class Alone implements Link {
  private sim: Sim
  onSnapshot: (s: Snapshot, raw: ArrayBuffer) => void = () => {}
  constructor(core: Core, gun: number, kit: number, map: keyof typeof MAPS = 'range') {
    this.sim = new Sim(core, MAPS[map])
    this.sim.sit(0, 0, gun, false, kit)
    this.sim.start(L.M_RANGE, 999999, 5999, 7)
  }
  commands(list: Command[]) {
    for (const c of list) { this.sim.input(0, [c]); this.sim.tick() }
    for (const [, d] of this.sim.news()) this.onSnapshot(readSnapshot(d.buffer as ArrayBuffer), d.buffer as ArrayBuffer)
  }
  gun(id: number, kit: number) { this.sim.gun(0, id, kit) }
  /** Stands a target up or lays it down, somewhere else if told so. */
  target(seat: number, up: boolean, to?: { at: readonly number[]; size: readonly number[] }) { this.sim.target(seat, up, to) }
}
