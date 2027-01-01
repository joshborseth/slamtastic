/** Test clients that play over the wire, to load the server and to look at full matches. They are never part of the game.
 *  bun tools/crowd.ts [how many] [mode, -1 for any] [seconds] [lobby code] */
import { Heard } from '../shared/changes.ts'
import * as L from '../shared/layout.ts'
import { anyLook } from '../shared/look.ts'
import { packCommands, PROTOCOL, readSnapshot, type Snapshot, type ToClient, type ToServer, type Who } from '../shared/net.ts'
import { Brain } from '../server/bots/brain.ts'
import { groundOf, rulesNow } from '../server/bots/grounds.ts'
import { bring } from './match.ts'
import { Sights } from '../server/bots/sights.ts'
import { Squad } from '../server/bots/squad.ts'

const [count = 7, mode = -1, seconds = 120] = process.argv.slice(2, 5).map(Number), code = process.argv[5], url = process.env.URL ?? 'ws://127.0.0.1:5190/play'
const NAMES = ['Marrow', 'Teller', 'Bishop', 'Okafor', 'Lind', 'Vasquez', 'Pike', 'Sable', 'Rook', 'Tamsin', 'Halloran', 'Quill']
const rules = rulesNow(), M = L.Match, SKILL = 0.6

/** Those of a side share what they know, as a side of friends would who talk. */
const squads = new Map<string, Squad>()
function squad(run: number, map: string, team: number) { const key = `${run} ${team}`; let s = squads.get(key); if (!s) { const g = groundOf(rules, map); if (squads.size > 40) squads.clear(); squads.set(key, (s = new Squad(g, new Sights(g), SKILL))) } return s }

export class Client {
  ws: WebSocket; info: Extract<ToClient, { t: 'match' }> | null = null; last: Snapshot | null = null; snaps = 0; bytes = 0; results = 0; matches = 0; kills = 0; who: Who[] = []
  private brain: Brain | null = null; private heard = new Heard()
  constructor(readonly name: string, readonly say: (c: Client) => void) {
    this.ws = new WebSocket(url); this.ws.binaryType = 'arraybuffer'
    this.ws.onopen = () => { this.ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL, name, look: anyLook(), load: bring(Math.floor(Math.random() * 4), Math.floor(Math.random() * 4)), pad: Math.random() < 0.5 } satisfies ToServer)); say(this) }
    this.ws.onmessage = e => {
      if (typeof e.data !== 'string') { this.last = readSnapshot(this.heard.read(new Uint8Array(e.data as unknown as ArrayBuffer))); this.snaps++; this.bytes += (e.data as unknown as ArrayBuffer).byteLength; for (const x of this.last.events) if (x.kind === L.E_KILL && x.a === this.info?.seat) this.kills++; return }
      const m = JSON.parse(e.data) as ToClient
      if (m.t === 'match') { this.info = m; this.who = m.who; this.matches++; this.brain = null; this.last = null }
      if (m.t === 'who') this.who = m.who
      if (m.t === 'result') this.results++
      if (m.t === 'home' && m.why) console.log(this.name, m.why)
    }
  }
  step() {
    if (!this.last || !this.info || this.info.seat < 0 || this.ws.readyState !== 1) return
    if (!this.brain) { const { run, map } = this.info, team = this.last.own[L.Player.team], s = squad(run, map, team); this.brain = new Brain(this.name, s.g, SKILL, s) }
    this.ws.send(packCommands([this.brain.think(this.last, this.info)]))
  }
}

if (import.meta.main) {
  const crowd = Array.from({ length: count }, (_, i) => new Client(NAMES[i % NAMES.length], c => c.ws.send(JSON.stringify(code ? { t: 'join', code } : { t: 'quick', mode }))))
  let due = performance.now()
  const end = due + seconds * 1000, timer = setInterval(() => { const now = performance.now(); while (now >= due) { due += 1000 / 60; for (const c of crowd) c.step() } if (now > end) { clearInterval(timer); const a = crowd[0]; console.log(`${count} clients, ${seconds} s: ${(crowd.reduce((n, c) => n + c.snaps, 0) / count / seconds).toFixed(1)} snapshots/s each, ${(crowd.reduce((n, c) => n + c.bytes, 0) / count / seconds / 1024).toFixed(1)} KB/s each, ${crowd.reduce((n, c) => n + c.kills, 0)} kills, matches ${a.matches}, results ${a.results}, score ${a.last ? [a.last.match[M.score_a], a.last.match[M.score_b]] : ''}`); process.exit(0) } }, 4)
}
