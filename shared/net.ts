/** What goes over the wire. Play is packed numbers, everything around it is JSON. */
import * as L from './layout.ts'
import type { Arsenal } from './arsenal.ts'
import type { Load } from './classes.ts'
import type { Look } from './look.ts'
import type { Team } from './modes.ts'
import type { Note, Part } from './ranks.ts'

/** Goes up when an old page can no longer talk to the server. What else both have to have in common, the rules, the maps and all the rest of shared/, is in `made` of `hello` (server/made.ts). */
export const PROTOCOL = 25
export const TICK = 1 / 60

export type Input = 'pad' | 'mouse'
export type Queue = 'duel' | 'squad'
/** `gun` and `kit` are the gun they chose for their next life. What they hold right now is in `Seen`. */
export type Who = { seat: number; team: number; name: string; look: Look; gun: number; kit: number; pad: boolean; away: boolean; guest: boolean; /** Played by the server. */ bot?: true; /** Where they stand in this queue, in ranked. */ sr?: number | null; /** The class they have now: only of the own side, and of everybody for those who watch. */ load?: Load; /** How long their line takes there and back, in ms, once it is known. */ ping?: number }
/** A private match as its host wants it. `hour` is the map as it looks at one hour, or '' for whichever chance picks. `pro` leaves out of every class what ranked leaves out, `ff` is friendly fire. Taking `pro` takes `ff` along unless it is said otherwise.
 *  `best` is how many maps a series can go, and with `veto` its captains ban and pick them in turn. With `check` everybody on a side has to say they are ready first.
 *  `watch` is how many seconds behind the match those are who watch it, 0 for not at all, and -1 if nobody may.
 *  `from` begins a series, or one match, where another one broke off: maps won, points in that match, and the seconds left on its clock (0 for the whole clock). */
export type Setup = { map: string; hour: string; mode: number; limit: number; minutes: number; pro: boolean; ff: boolean; best: number; check: boolean; veto: boolean; watch: number; from: From | null; /** What the sides are called, '' for the names they always have. */ names: [string, string]; out: Out; /** How good its bots are, a place in `BOTS`. */ bots: number }
/** What two teams have agreed to play without, one bit for each gun, lethal and tactical by its number. */
export type Out = { guns: number; lethals: number; tacs: number }
export type From = { wins: [number, number]; score: [number, number]; clock: number }
/** One match of a series. `first` is the side that has the choice of ends made for it: it attacks first, or stands on the first end of the map (Vanguard's). -1 is for chance. */
export type Game = { map: string; mode: number; first: number }
/** What is played, one after the other, how many each side has won, which one is next or on, and who won each of those before it: null when the series was set up at a score and nobody can say.
 *  In `match` and `result` the sides are the teams of that match, everywhere else those of the lobby. */
export type Series = { plan: Game[]; wins: [number, number]; at: number; won: (0 | 1 | null)[]; /** The numbers those are kept under, 0 where there is none. */ games: number[] }
/** Friends in one place. While `room` is false they are a party in the menus, and go into a match together. Its host opens it for a private match, and then everybody sees both sides.
 *  `team` 2 is for casters, who see everything, `WATCHERS` at most. 3 and 4 are the coaches of the two sides, one each: a coach sees what their side knows. `check` is how many seconds a ready check still runs, or 0. `ready` counts in a check, and can be said before there is one. */
export type LobbyState = { code: string; room: boolean; /** Friends of those in it can come in without being asked. */ doors: boolean; host: boolean; you: number; setup: Setup; series: Series | null; /** The number the last match of this lobby is kept under, or 0. */ last: number; check: number; people: { id: number; name: string; team: number; /** Played by the server, and always ready. */ bot: boolean; pad: boolean; host: boolean; /** Bans and picks the maps for their side. */ captain: boolean; look: Look; gun: number; kit: number; ready: boolean; away: boolean; /** Where they stand in ranked 4v4 with what is in their hands: null while they are being placed, or for a guest. */ sr: number | null }[] }
export const WATCHERS = 4
/** How long one line of the chat can be. */
export const LINE = 160
/** The first side somebody belongs to, whether they play for it or coach it: -1 for casters. Then where they are once the sides have changed places, and how many there is room for. */
export const sideOf = (team: number) => (team < 2 ? team : team - 3), across = (team: number) => (team < 2 ? 1 - team : team === 2 ? 2 : 7 - team), roomOn = (team: number, watch: number) => (team < 2 ? 4 : team > 2 ? 1 : watch < 0 ? 0 : WATCHERS)
/** How many letters the code of a lobby has. */
export const CODE = 5
/** `sr` is where somebody stands after the match, or null while they are being placed, and `played` how many ranked matches they have played in this queue this season. `parts` say what `change` is made of, and `note` is the most telling of them. */
export type Result = { sr: number | null; change: number; note: Note; parts: Part[]; streak: number; /** Losses that are still free in a new division. */ shield: number; played: number; queue: Queue; input: Input } | null

/** A ranked match is found. `maps` are three out of the pool, each side bans one by votes, and `votes` are those of the own side. */
export type Draft = { queue: Queue; input: Input; mode: number; maps: string[]; team: number; you: number; left: number; votes: number[]; mine: number; /** What each team banned, as a place in `maps`, or -1. */ bans: [number, number]; map: string; people: { id: number; name: string; look: Look; team: number; pad: boolean; gun: number; sr: number | null; away: boolean }[] }
/** One turn of the captains before a series: `team` bans a map for a mode, picks the one for match `game`, or picks an end of it. `map` is there once it is settled (also for an end), `end` 0 is the first end or attacking first. `team` 2 is for what was left over and nobody had to pick. */
export type Turn = { what: 'ban' | 'pick' | 'end'; team: number; mode: number; game: number; map: string; end: number }
/** The captains' draft of a series. `turns` is all of it, `at` the one that is on, `maps` what can still be taken in it (empty for an end). `captains` are ids of people in the lobby, `left` seconds for this turn: when they are over chance picks. `plan` has an empty map where nothing is settled yet. */
export type Veto = { turns: Turn[]; at: number; maps: string[]; left: number; captains: [number, number]; you: number; /** Whether you can stop it. */ host: boolean; plan: Game[]; people: LobbyState['people']; teams: [Team, Team] }
/** The match stands still, or will: `on` is false while it was called but waits for a calm moment. `team` called it, by the teams of this match, 2 is the host who watches, or the server with an empty `by`: it was started again and waits for everybody. `left` is in seconds. `used` tells which side has had its pause of this series. */
export type Pause = { team: number; by: string; on: boolean; left: number; used: [boolean, boolean] }

/** Somebody we have been in a lobby with who is here now, and what they are in the middle of. */
export type Mate = { name: string; at: 'free' | 'party' | 'queue' | 'match' }
/** An account as it stands in a list: `sr` is the best it has this season, in whichever queue. */
export type Face = { name: string; patch: number; tag: string; sr: number | null }
/** A friend. `at` is 'away' when they are not here, and `seen` is when they last were, if anybody has written it down. `many` are in their party or lobby with them, which is a private match when `room` is set.
 *  In a match `mode`, `map` and `kind` say which one, and are missing while its maps are still banned. `open` is there when one can go to them as things stand. */
export type Friend = Face & { at: Mate['at'] | 'away'; seen: number | null; many?: number; room?: boolean; queue?: Queue; mode?: number; map?: string; kind?: 'casual' | 'ranked' | 'private'; open?: boolean }
/** Everybody an account has to do with: its friends, who asks to be one, whom it has asked, and whom it has blocked. */
export type Circle = { friends: Friend[]; asks: Face[]; asked: Face[]; blocked: Face[] }
/** Somebody we have played with lately. `kind` is how: 'lobby' is for a lobby shared without a match that was played to its end, and then there is no mode or map. `times` is in how many of the last matches, and `ours` whether they were on our side in the last one. */
export type Recent = Face & { at: number; kind: 'casual' | 'ranked' | 'private' | 'lobby'; mode?: number; map?: string; ours?: boolean; times: number }
/** One line of what a party says to each other. */
export type Said = { by: string; text: string }

export type ToServer =
  | { t: 'hello'; v: number; name: string; look: Look; load: Load; pad: boolean; key?: string; /** What the page was made from. Test players leave it out. */ made?: string }
  | { t: 'quick'; mode: number } | { t: 'ranked'; queue: Queue } | { t: 'leave'; /** Out of the party as well, not just out of what it is waiting for or playing. */ party?: boolean }
  /** Back into the ranked match that was just left, for as long as the server's `back` said. */
  | { t: 'back' }
  /** Who is here of those we have been in a party or a private match with, asking one of them along, and never hearing of one again. */
  | { t: 'mates' } | { t: 'invite'; name: string } | { t: 'part'; name: string }
  /** `add` asks somebody to be a friend, or says yes to whoever has asked. `drop` ends a friendship, says no, or takes one's own question back. Whoever is blocked can neither ask, invite, join nor be heard. */
  | { t: 'friend'; name: string; what: 'add' | 'drop' | 'block' | 'unblock' }
  /** To where a friend is: into their party, private match or open match. Not now, to whoever has invited us. */
  | { t: 'follow'; name: string } | { t: 'decline'; name: string }
  /** The host says whether friends of those in the lobby can come in without being asked. */
  | { t: 'doors'; open: boolean }
  /** To everybody in the same party or lobby. */
  | { t: 'chat'; text: string }
  | { t: 'host' } | { t: 'room'; on: boolean } | { t: 'join'; code: string } | { t: 'setup'; setup: Partial<Setup> } | { t: 'side'; team: number }
  /** For the host: `now` does not wait for a ready check, `stop` breaks a match off and brings everybody back into the lobby, `swap` changes the sides over, `move` puts somebody on a side and `kick` sends them away. */
  | { t: 'start'; now?: boolean } | { t: 'stop' } | { t: 'swap' } | { t: 'move'; id: number; team: number } | { t: 'kick'; id: number } | { t: 'captain'; id: number }
  /** For the host of a private match: `bot` puts one on a side, `bots` fills every open seat with them or sends all of them away. One alone is moved and sent away like anybody else. */
  | { t: 'bot'; team: number } | { t: 'bots'; on: boolean }
  | { t: 'ban'; map: number }
  /** A captain's choice for turn `at`: the place in `veto.maps`, or 0 or 1 for an end. */
  | { t: 'veto'; at: number; pick: number }
  /** In a private match: a side has one pause of a minute in a series, a host who watches as many as they need. `on` false ends one's own. */
  | { t: 'pause'; on: boolean }
  /** In a lobby: ready to begin, or not any more. After a match: seen enough of how it went. */
  | { t: 'ready'; on?: boolean }
  | { t: 'class'; load: Load } | { t: 'me'; name: string; look: Look; pad: boolean } | { t: 'ping'; at: number } | { t: 'mark'; yaw: number; pitch: number; danger?: boolean; /** What is called, by its number in client/hud/wheel.ts, 0 for a plain mark. */ call?: number }
export type ToClient =
  | { t: 'welcome'; key: string; name: string; account: boolean } | { t: 'old' }
  /** `wait` is for how many seconds this account cannot play ranked. */
  | { t: 'home'; why?: string; wait?: number } | { t: 'say'; why: string; wait?: number; /** Our own numbers have changed. */ mine?: true }
  /** For how many seconds the seat in the ranked match just left is still kept, or 0 once it is not. */
  | { t: 'back'; left: number }
  /** `waiting` of `size` are here, `waited` is how long we have been, and `guess` how many seconds it will still take, or null when nobody can say. */
  | { t: 'queue'; queue: Queue; input: Input; waiting: number; size: number; waited: number; guess: number | null }
  | { t: 'lobby'; lobby: LobbyState }
  /** With whom we search, ban maps or play, for whoever comes back, comes later or leads from now on. Unlike `lobby` it does not mean that we are in nothing else. */
  | { t: 'party'; lobby: LobbyState | null }
  | { t: 'mates'; mates: Mate[]; circle: Circle }
  /** Somebody asks to be our friend, has said yes, or is one and has just come in. */
  | { t: 'friend'; name: string; what: 'asks' | 'yes' | 'here' }
  | ({ t: 'chat' } & Said)
  /** Somebody we know wants us in their party, or in their private match when `room` is set. */
  | { t: 'invited'; by: string; code: string; room: boolean }
  | { t: 'draft'; draft: Draft }
  | { t: 'veto'; veto: Veto }
  /** `run` tells one match from the next, so a page that comes back knows whether it is still in the same one. `seat` is -1 for those who watch, whose snapshots have `everyone` in them. `watch` are the names of all who do. */
  | { t: 'match'; run: number; key: string; seat: number; map: string; mode: number; limit: number; kind: 'casual' | 'ranked' | 'private' | 'range'; /** The queue it was found in. */ input: Input | null; queue: Queue | null; /** What one has to play it with. */ only: Input | null; warm: boolean; who: Who[]; watch: string[]; series: Series | null; teams: readonly [Team, Team]; /** The side whoever watches sees first: in a series always the same people, and for a coach their own. */ front: number; /** They coach that side, and see what it knows. */ coach?: true }
  | { t: 'who'; who: Who[]; watch: string[] }
  /** `Who.ping` of everybody, by seat, every few seconds. 0 is for an empty seat or a line we know nothing of. */
  | { t: 'pings'; ms: number[] }
  /** `next` is in how many seconds everybody moves on, `then` what is played there, at which hour. `game` is the number under which the match is kept, or 0, and `film` what its film is called, if there is one. */
  | { t: 'result'; winner: number; result: Result; next: number; then: { map: string; mode: number } | null; series: Series | null; game: number; film: string | null }
  /** Null when it is over, or was called off. */
  | { t: 'pause'; pause: Pause | null }
  | { t: 'ready'; ready: number; of: number } | { t: 'pong'; at: number; online: number; modes: number[]; /** How many wait for or play ranked. */ queues: Record<Queue, Record<Input, number>>; /** Where whoever asks most likely plays next. */ soon: string }
  | { t: 'mark'; by: number; x: number; y: number; z: number; danger: boolean; call?: number }

/** A key nobody has: this move was made while its player was down. It does nothing, not even turn the body, should they be back in play when the server gets to it. */
export const IDLE = 1024
/** Puts a move where the rules read it. `f` and `o` are the record of whoever makes it. */
export function handOver(to: { u: Uint32Array; f: Float32Array }, c: Command, f: Float32Array, o = 0) {
  const { u, f: w } = to, idle = c.keys & IDLE
  u[0] = c.seq; u[1] = idle ? 0 : c.keys; w[2] = idle ? 0 : c.mx; w[3] = idle ? 0 : c.my; w[4] = idle ? f[o + P.yaw] : c.yaw; w[5] = idle ? f[o + P.pitch] : c.pitch; w[6] = c.view
}
/** Commands: kind 1, how many, then 20 bytes each. */
export type Command = { seq: number; keys: number; mx: number; my: number; yaw: number; pitch: number; view: number }
export function packCommands(list: readonly Command[]) {
  const d = new DataView(new ArrayBuffer(2 + list.length * 20))
  d.setUint8(0, 1); d.setUint8(1, list.length)
  list.forEach((c, i) => {
    const o = 2 + i * 20
    d.setUint32(o, c.seq, true); d.setUint16(o + 4, c.keys, true); d.setInt8(o + 6, Math.round(c.mx * 127)); d.setInt8(o + 7, Math.round(c.my * 127))
    d.setFloat32(o + 8, c.yaw, true); d.setFloat32(o + 12, c.pitch, true); d.setFloat32(o + 16, c.view, true)
  })
  return d.buffer
}
export function readCommands(b: ArrayBuffer | Uint8Array): Command[] | null {
  const d = b instanceof Uint8Array ? new DataView(b.buffer, b.byteOffset, b.byteLength) : new DataView(b)
  if (d.byteLength < 2 || d.getUint8(0) !== 1 || d.byteLength !== 2 + d.getUint8(1) * 20) return null
  const out: Command[] = []
  for (let o = 2; o < d.byteLength; o += 20) {
    const c = { seq: d.getUint32(o, true), keys: d.getUint16(o + 4, true) & 16383, mx: d.getInt8(o + 6) / 127, my: d.getInt8(o + 7) / 127, yaw: d.getFloat32(o + 8, true), pitch: d.getFloat32(o + 12, true), view: d.getFloat32(o + 16, true) }
    if (!Number.isFinite(c.yaw) || !Number.isFinite(c.pitch) || !Number.isFinite(c.view) || Math.abs(c.yaw) > 1e5) return null
    c.view = Math.max(0, c.view)
    out.push(c)
  }
  return out
}
/** The page rounds its sticks the same way before it plays ahead, so both sides walk the same way. */
export const roundStick = (x: number) => Math.round(Math.max(-1, Math.min(1, x)) * 127) / 127

/** Another player as others see them. */
export type Seen = {
  seat: number; alive: boolean; ground: boolean; slide: boolean; stunned: boolean; carry: boolean; work: boolean; safe: boolean; dummy: boolean
  /** Hardly heard on their feet, at a run at full tilt, and with a tactical on its way out of the hand instead of a lethal. */
  hush: boolean; flat: boolean; tac: boolean
  /** That tactical is a needle for themselves, they pull themselves up onto a ledge, or a grenade burns in the hand. */
  stim: boolean; climb: boolean; cook: boolean
  /** What they throw or hold is the other one of its kind: smoke instead of a stun, a semtex instead of a frag. */
  other: boolean
  x: number; y: number; z: number; vx: number; vy: number; vz: number; yaw: number; pitch: number; h: number
  ads: number; sprint: number; reload: number; melee: number; nade: number; swap: number; gun: number; hp: number
  /** What is on the gun they hold. */
  kit: number
  kills: number; deaths: number; assists: number; score: number; team: number; spawn: number; objA: number; objB: number
}
export type Happening = { kind: number; a: number; b: number; v: number; x: number; y: number; z: number; nx: number; ny: number; nz: number; /** The page has shown this hit, or this semtex on somebody, already. */ told?: boolean }
/** Something thrown. `kind` is one of `T_FRAG` and so on, and `left` how long a cloud still stands or a fire still burns. */
export type Thrown = { k: number; kind: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; left: number }
export type Snapshot = {
  /** `ack` is the last of our moves the server has made, `queued` how many wait there, and `owed` how many it still waits for: the others see us as many steps further on. */
  tick: number; ack: number; queued: number; owed: number
  /** The player's own record and the match, word for word. */
  own: Uint32Array; match: Uint32Array; seen: Seen[]; events: Happening[]; nades: Thrown[]
  /** Only for those who watch: the own records by seat, word for word, as `own` is one. A caster has those of everybody, a coach those of their side. Their `own` is empty. */
  everyone?: (Uint32Array | null)[]
}
/** So many thrown things can be about at once. */
export const NADES = 24
const SEEN = 37, HAPPENING = 17, NADE = 10
const P = L.Player, q = (x: number) => Math.max(-32767, Math.min(32767, Math.round(x * 256))), b1 = (x: number) => Math.max(0, Math.min(255, Math.round(x * 255)))
const gunTime = (n: number, whole: number) => (n > 0 ? Math.max(1, b1(1 - n / whole)) : 0)

/** Writes a whole number of two bytes. */
const two = (to: Uint8Array, o: number, v: number) => { to[o] = v; to[o + 1] = v >> 8 }
/** Writes one player to `o`. Byte by byte: it is done for everybody in every step, and a view of these bytes takes several times as long. */
function packSeen(d: Uint8Array, o: number, f: Float32Array, u: Uint32Array, seat: number, arsenal: Arsenal) {
  const p = seat * L.PlayerWords, main = u[p + P.slot] === 0, gun = u[p + (main ? P.main : P.second)], kit = u[p + (main ? P.kit : P.kit_b)], perks = u[p + P.perks], g = arsenal.of(gun, kit, perks), tac = f[p + P.tac_t]
  d[o] = seat
  two(d, o + 1, u[p + P.alive] | (u[p + P.ground] << 1) | (f[p + P.slide_t] > 0 ? 4 : 0) | (f[p + P.stun_t] > 0 ? 8 : 0) | (u[p + P.carry] << 4) | (f[p + P.work] > 0 ? 32 : 0) | (f[p + P.safe_t] > 0 ? 64 : 0) | (u[p + P.dummy] << 7) | (u[p + P.team] << 8) | (perks & L.PK_SILENT ? 512 : 0) | (f[p + P.sprint] > 1 ? 1024 : 0) | (tac > 0 ? 2048 : 0) | (tac > 0 && u[p + P.tac] === L.STIM ? 4096 : 0) | (f[p + P.mantle_t] > 0 ? 8192 : 0) | (f[p + P.cook] > 0 && f[p + P.nade_t] <= 0 ? 16384 : 0) | ((tac > 0 ? u[p + P.tac] === L.SMOKE : u[p + P.lethal] === L.SEMTEX) ? 32768 : 0))
  for (let i = 0; i < 3; i++) { two(d, o + 3 + i * 2, q(f[p + P.x + i])); d[o + 9 + i] = Math.max(-127, Math.min(127, Math.round(f[p + P.vx + i] * 4))) }
  const turn = (f[p + P.yaw] + f[p + P.kick_y]) / (2 * Math.PI)
  two(d, o + 12, Math.round((turn - Math.floor(turn)) * 65535)); two(d, o + 14, Math.round((f[p + P.pitch] + f[p + P.kick_p]) * 10000)); d[o + 16] = Math.round(f[p + P.height] * 100)
  d[o + 17] = b1(f[p + P.ads]); d[o + 18] = b1(f[p + P.sprint]); d[o + 19] = gunTime(f[p + P.reload_t], g[L.Gun.reload]); d[o + 20] = gunTime(f[p + P.melee_t], 0.62); d[o + 21] = tac > 0 ? gunTime(tac, u[p + P.tac] === L.STIM ? L.NEEDLE : L.THROW) : gunTime(f[p + P.nade_t], L.THROW); d[o + 22] = gunTime(f[p + P.swap_t], g[L.Gun.raise])
  d[o + 23] = gun; d[o + 24] = Math.ceil(Math.max(0, f[p + P.hp])); d[o + 25] = Math.min(255, u[p + P.kills]); d[o + 26] = Math.min(255, u[p + P.deaths]); d[o + 27] = Math.min(255, u[p + P.assists])
  two(d, o + 28, Math.min(65535, u[p + P.score])); d[o + 30] = Math.min(255, Math.round(Math.max(0, f[p + P.spawn_t]) * 20))
  two(d, o + 31, Math.min(65535, u[p + P.obj_a])); two(d, o + 33, Math.min(65535, u[p + P.obj_b])); two(d, o + 35, kit)
}
/** What everybody hears alike: the match, copied as it is, and all who are in it. */
export function packAll(match: Uint8Array, f: Float32Array, u: Uint32Array, arsenal: Arsenal) {
  let n = 0; for (let i = 0; i < 8; i++) if (u[i * L.PlayerWords + P.active]) n++
  const all = new Uint8Array(match.length + n * SEEN)
  all.set(match)
  for (let i = 0, o = match.length; i < 8; i++) if (u[i * L.PlayerWords + P.active]) { packSeen(all, o, f, u, i, arsenal); o += SEEN }
  return { all, n }
}
export function packHappening(f: Float32Array, u: Uint32Array, o: number) {
  const d = new DataView(new ArrayBuffer(HAPPENING))
  d.setUint8(0, u[o]); d.setUint8(1, u[o + 1]); d.setUint8(2, u[o + 2]); d.setUint16(3, u[o + 3], true)
  for (let i = 0; i < 6; i++) d.setInt16(5 + i * 2, q(f[o + 4 + i]), true)
  return new Uint8Array(d.buffer)
}
/** A cloud and a fire go nowhere, so where their speed would be stands how long they are still there. */
export function packNade(f: Float32Array, u: Uint32Array, o: number, k: number) {
  const d = new DataView(new ArrayBuffer(NADE)), kind = u[o + L.Proj.kind]
  d.setUint8(0, k | (kind << 5))
  for (let i = 0; i < 3; i++) { d.setInt16(1 + i * 2, q(f[o + L.Proj.x + i]), true); d.setInt8(7 + i, Math.max(-127, Math.min(127, Math.round(f[o + L.Proj.vx + i] * 4)))) }
  if (kind === L.T_CLOUD || kind === L.T_FIRE) d.setInt8(7, Math.round(f[o + L.Proj.t] * 4))
  return new Uint8Array(d.buffer)
}
/** Writes a whole number of four bytes. A view for these few would cost more than the rest of a snapshot. */
const four = (to: Uint8Array, o: number, v: number) => { to[o] = v; to[o + 1] = v >>> 8; to[o + 2] = v >>> 16; to[o + 3] = v >>> 24 }
/** The step in which the server makes our move `seq`, as far as `s` tells: there is one move for each step. */
export const due = (s: Snapshot, seq: number) => s.tick - s.owed + seq - s.ack
/** `own` is copied as it is. */
export function packSnapshot(tick: number, ack: number, queued: number, owed: number, own: Uint8Array, { all, n }: ReturnType<typeof packAll>, events: Uint8Array[], nades: Uint8Array[]) {
  const head = 16, out = new Uint8Array(head + own.length + all.length + events.length * HAPPENING + nades.length * NADE)
  out[0] = 2; out[1] = n; out[2] = events.length; out[3] = nades.length; four(out, 4, tick); four(out, 8, ack); out[12] = Math.min(255, queued); out[13] = owed
  out.set(own, head); out.set(all, head + own.length)
  let o = head + own.length + all.length
  for (const p of events) { out.set(p, o); o += HAPPENING }
  for (const p of nades) { out.set(p, o); o += NADE }
  return out
}
/** The same for those who watch: instead of one record of their own they get those of the seats in `whose`, a bit for each, in the order of `seen`. */
export function packWatched(tick: number, ps: Uint8Array, { all, n }: ReturnType<typeof packAll>, events: Uint8Array[], nades: Uint8Array[], whose = 255) {
  const head = 16, whole = L.PlayerWords * 4, seats = Array.from({ length: n }, (_, k) => all[L.MatchWords * 4 + k * SEEN]).filter(s => (whose >> s) & 1), out = new Uint8Array(head + all.length + seats.length * whole + events.length * HAPPENING + nades.length * NADE)
  out[0] = 3; out[1] = n; out[2] = events.length; out[3] = nades.length; four(out, 4, tick); out[14] = whose
  out.set(all, head); let o = head + all.length
  for (const seat of seats) { out.set(ps.subarray(seat * whole, (seat + 1) * whole), o); o += whole }
  for (const p of events) { out.set(p, o); o += HAPPENING }
  for (const p of nades) { out.set(p, o); o += NADE }
  return out
}
/** What somebody can be in the middle of: which signs are set (as `packAll` writes them), and how far it is, as bytes from where a figure begins. Speeds first, then height, sights, sprint, reload, knife, throw and swap. */
const STIRS: readonly (readonly [signs: number, vx: number, vy: number, vz: number, h: number, ads: number, sprint: number, reload: number, melee: number, nade: number, swap: number])[] = [
  [2, 21, 0, -9, 171, 0, 120, 0, 0, 0, 0], [2 | 1024, 27, 0, -13, 171, 0, 201, 0, 0, 0, 0], [2 | 4, 29, 0, -15, 97, 0, 90, 0, 0, 0, 0], [0, 17, 13, -9, 173, 40, 30, 0, 0, 0, 0], [2, 5, 0, 3, 171, 97, 0, 0, 0, 0, 0], [2, 5, 0, 3, 171, 203, 0, 30, 0, 0, 0], [2, 5, 0, 3, 171, 0, 0, 90, 0, 0, 0], [2, 9, 0, 3, 171, 0, 0, 190, 0, 0, 0],
  [2, 9, 0, 3, 171, 0, 0, 0, 70, 0, 0], [2 | 16384, 9, 0, 3, 171, 0, 0, 0, 0, 0, 0], [2, 9, 0, 3, 171, 0, 0, 0, 0, 80, 0], [2 | 2048 | 4096, 9, 0, 3, 171, 0, 0, 0, 0, 110, 0], [2, 9, 0, 3, 171, 0, 0, 0, 0, 0, 120], [8192, 9, 7, 3, 131, 0, 0, 0, 0, 0, 0], [2 | 8, 3, 0, 1, 171, 0, 0, 0, 0, 0, 0], [2 | 32, 1, 0, 1, 121, 0, 0, 0, 0, 0, 0], [2 | 16, 21, 0, -9, 171, 0, 0, 0, 0, 0, 0],
]
/** The same news once for each of these, with the first `many` of those seen in the middle of it, two steps apart. In the last something has happened as well, and something is in the air. For what is gone through before a match: standing still everything is a whole number, and as soon as somebody moves it has a fraction, which is another thing for the browser. */
export function stirred(raw: ArrayBuffer, many: number): ArrayBuffer[] {
  const { tick, own } = readSnapshot(raw), from = 16 + own.byteLength + L.MatchWords * 4
  return STIRS.map(([signs, ...now], n) => {
    const last = n === STIRS.length - 1, b = new Uint8Array(from + SEEN * new Uint8Array(raw)[1] + (last ? HAPPENING + 2 * NADE : 0)), d = new DataView(b.buffer); b.set(new Uint8Array(raw, 0, Math.min(b.length, raw.byteLength)))
    d.setUint32(4, tick + n * 2, true); b[2] = last ? 1 : 0; b[3] = last ? 2 : 0
    for (let i = 0, o = from; i < Math.min(many, b[1]); i++, o += SEEN) { d.setUint16(o + 1, 1 | signs | (d.getUint16(o + 1, true) & (128 | 256 | 512)), true); for (let k = 0; k < 3; k++) d.setInt8(o + 9 + k, now[k]); for (let k = 3; k < now.length; k++) b[o + 13 + k] = now[k]; d.setInt16(o + 14, 1234, true); b[o + 30] = 0 }
    if (last) { const o = from + SEEN * b[1]; b.fill(0x35, o); b[o + HAPPENING] = (L.T_FRAG << 5) | 1; b[o + HAPPENING + NADE] = (L.T_CLOUD << 5) | 2 }
    return b.buffer
  })
}
export function readSnapshot(buf: ArrayBuffer): Snapshot {
  const d = new DataView(buf), ns = d.getUint8(1), ne = d.getUint8(2), nn = d.getUint8(3), watched = d.getUint8(0) === 3, record = () => new Uint32Array(buf.slice(o, (o += L.PlayerWords * 4)))
  let o = 16
  const own = watched ? new Uint32Array(L.PlayerWords) : record(), match = new Uint32Array(buf.slice(o, (o += L.MatchWords * 4))), seen: Seen[] = [], events: Happening[] = [], nades: Snapshot['nades'] = []
  for (let i = 0; i < ns; i++, o += SEEN) {
    const f = d.getUint16(o + 1, true), at = (k: number) => d.getInt16(o + k, true) / 256, part = (k: number) => { const v = d.getUint8(o + k); return v ? v / 255 : -1 }
    seen.push({
      seat: d.getUint8(o), alive: !!(f & 1), ground: !!(f & 2), slide: !!(f & 4), stunned: !!(f & 8), carry: !!(f & 16), work: !!(f & 32), safe: !!(f & 64), dummy: !!(f & 128), team: (f >> 8) & 1, hush: !!(f & 512), flat: !!(f & 1024), tac: !!(f & 2048), stim: !!(f & 4096), climb: !!(f & 8192), cook: !!(f & 16384), other: !!(f & 32768),
      x: at(3), y: at(5), z: at(7), vx: d.getInt8(o + 9) / 4, vy: d.getInt8(o + 10) / 4, vz: d.getInt8(o + 11) / 4, yaw: (d.getUint16(o + 12, true) / 65535) * 2 * Math.PI, pitch: d.getInt16(o + 14, true) / 10000, h: d.getUint8(o + 16) / 100,
      ads: d.getUint8(o + 17) / 255, sprint: d.getUint8(o + 18) / 255, reload: part(19), melee: part(20), nade: part(21), swap: part(22), gun: d.getUint8(o + 23), hp: d.getUint8(o + 24),
      kills: d.getUint8(o + 25), deaths: d.getUint8(o + 26), assists: d.getUint8(o + 27), score: d.getUint16(o + 28, true), spawn: d.getUint8(o + 30) / 20, objA: d.getUint16(o + 31, true), objB: d.getUint16(o + 33, true), kit: d.getUint16(o + 35, true),
    })
  }
  const everyone: Snapshot['everyone'] = watched ? Array(8).fill(null) : undefined
  if (everyone) for (const s of seen) if ((d.getUint8(14) >> s.seat) & 1) everyone[s.seat] = record()
  for (let i = 0; i < ne; i++, o += HAPPENING) {
    const n = (k: number) => d.getInt16(o + 5 + k * 2, true) / 256
    events.push({ kind: d.getUint8(o), a: d.getUint8(o + 1), b: d.getUint8(o + 2), v: d.getUint16(o + 3, true), x: n(0), y: n(1), z: n(2), nx: n(3), ny: n(4), nz: n(5) })
  }
  for (let i = 0; i < nn; i++, o += NADE) {
    const b = d.getUint8(o), kind = b >> 5, v = (k: number) => d.getInt8(o + 7 + k) / 4, cloud = kind === L.T_CLOUD || kind === L.T_FIRE
    nades.push({ k: b & 31, kind, x: d.getInt16(o + 1, true) / 256, y: d.getInt16(o + 3, true) / 256, z: d.getInt16(o + 5, true) / 256, vx: cloud ? 0 : v(0), vy: v(1), vz: v(2), left: cloud ? v(0) : 0 })
  }
  return { tick: d.getUint32(4, true), ack: d.getUint32(8, true), queued: d.getUint8(12), owed: d.getUint8(13), own, match, seen, events, nades, ...(everyone && { everyone }) }
}
