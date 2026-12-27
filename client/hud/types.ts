/** What the HUD is told every frame. */
import type * as THREE from 'three'
import type { Load } from '../../shared/classes.ts'
import type { Stake } from '../../shared/modes.ts'
import type { PadButton } from '../input.ts'
import type { Action } from '../settings.ts'
import type { Icon } from './icons.ts'

export type Tone = 'open' | 'ours' | 'theirs' | 'fight'
/** Something worth finding: a place, the core, the bomb. `part` fills the ring around it, `letter` stands instead of the sign. `borne`: a friend carries it, so it stands over the name and needs no words. */
export type Marker = { id: string; at: THREE.Vector3; icon: Icon; tone: Tone; label: string; far: number; part?: number; /** Into how many pieces the ring falls. */ pieces?: number; letter?: string; borne?: boolean; here?: boolean; /** The maps show the place itself. */ area?: boolean }
/** A place the match is about, as the maps show it: its middle, half its size, its number or letter. `on`: 2 it counts now, 1 it is the next one. */
export type Place = { x: number; z: number; w: number; d: number; label: string; name: string; tone: Tone; on: 0 | 1 | 2 }
/** A spot or danger mark placed by a teammate. `age` and `life` are in seconds. */
export type Ping = { seat: number; at: THREE.Vector3; name: string; danger: boolean; far: number; age: number; life: number; /** What was called, by its number in hud/wheel.ts, and its words. */ call: number; text: string }
/** Where a teammate just fell, kept pulsing for three seconds even if they come back sooner. */
export type Fall = { x: number; z: number; age: number }
/** A name over somebody. `work`: they plant or defuse. */
export type Tag = { seat: number; at: THREE.Vector3; name: string; hp: number; far: number; work: boolean }
/** Somebody on the map. `shot`, `hurt` and `fell` are seconds since then. */
export type Dot = { x: number; z: number; yaw: number; ours: boolean; loud: number; dead: boolean; carry: boolean; up: number; shot: number; hurt: number; fell: number }
export type Mate = { seat: number; up: boolean; hp: number; me: boolean; carry: boolean }
/** Something the player can do here. `hold` is how far it is done, or -1 for a press. */
export type Prompt = { action: Action; text: string; hold: number }
/** What a few keys do, or buttons that stay what they are whatever the controller is set to. */
export type Way = { keys: Action[]; buttons: PadButton[]; text: string }
export type Row = { seat: number; name: string; team: number; ours: boolean; me: boolean; away: boolean; pad: boolean; kills: number; deaths: number; assists: number; score: number; objA: number; objB: number; alive: boolean; /** Their division, as a piece of the sheet, the way to the server and back in ms, and their class if they are ours. */ badge?: string; ping?: number; load?: Load }
/** Hardpoint: the hill we play for and the one after it, by number from 1 and by name, and the seconds left. */
export type Hill = { at: number; name: string; next: number; then: string; left: number; many: number }
/** What the match is about right now. `inside`: we stand in the zone. */
export type Status = { icon: Icon; text: string; time: string; tone: Tone; part: number; inside?: boolean }
/** One zone of Control: how much of it is taken, 0 to 1, and who stands in it. */
export type Zone = { letter: string; done: number; tone: Tone; here: boolean }
/** Something to throw: what it is, how many are left and how many there were. */
export type Pouch = { icon: Icon; n: number; of: number }
export type Frame = {
  /** Which side is ours, 0 or 1. */
  side: number; /** What both are called. */ sides: readonly [string, string]
  /** Playing, with no menu in front. `calm` is that nobody shoots, aims, bleeds or is in sight. `spread` is a part of half the height of the picture. */
  on: boolean; calm: boolean
  camera: THREE.PerspectiveCamera
  /** Where in the picture the shots go: 0 is the middle, 1 the right or the upper edge. */
  aim: { x: number; y: number }; marks: Marker[]; pings: Ping[]; tags: Tag[]; dots: Dot[]; falls: Fall[]; me: { x: number; z: number; yaw: number }
  /** Whoever is in the sights, and where the top of their head is. */
  target: string; targetAt: THREE.Vector3 | null
  /** Grenades that can hurt us: which way they lie, and how far away. */
  frags: { yaw: number; far: number }[]
  us: number; them: number; limit: number; clock: number; urgent: boolean; bomb: boolean; stake: Stake; status: Status | null; ours: Mate[]; theirs: Mate[]
  /** Which round it is, from 1, and 0 where there are none. `attack` is our side in it. `alone`: how many we face as the last of ours, or 0. */
  round: number; attack: boolean; alone: number
  hill: Hill | null
  /** Overload: how far the core is on the way from our goal, 0, to theirs, 1. */
  field: { k: number; tone: Tone; held: boolean; /** In overtime: how far each side has carried it, ours first. The farther run wins if nobody scores. */ far?: [number, number] } | null
  /** The maps each side has won, how many it takes, and which map this is. */
  series: { us: number; them: number; need: number; map: number; plan: { map: string; mode: number; won: 'ours' | 'theirs' | '' }[] } | null
  /** `carry`: the core is in our hands. `bag`: the bomb is on our back. */
  alive: boolean; spawn: number; count: number; hp: number; streak: number; ammo: number; mag: number; reload: number; gun: number; spare: number; carry: boolean; bag: boolean; prompt: Prompt | null
  /** What is in the pouches, or null for nothing. `back` is how far Restock has brought it back, 0 to 1. `cook` is what is left of the fuse in our hand, or -1. */
  lethal: Pouch | null; tac: Pouch | null; back: number; cook: number; /** A bit for each. */ perks: number
  /** What is left in the legs for a tactical sprint, 0 to 1, and whether one goes on. */
  legs: number; flat: boolean
  /** Control: both zones, and how often each side may still come back. */
  zones: Zone[]; lives: [number, number] | null
  spread: number; ads: number; scope: boolean; over: boolean; sprint: number; board: Row[] | null; pad: boolean
  /** For the maps: what counts, where ours came back last, smoke, and the name of where we stand. `chart` is the whole map, alone. */
  places: Place[]; home: { x: number; z: number } | null; clouds: { x: number; z: number; left: number }[]; place: string; chart: boolean
  /** Where one points on the open wheel of calls. */
  wheel: { x: number; y: number } | null
}
