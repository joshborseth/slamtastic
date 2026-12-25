/** What the HUD is told every frame. */
import type * as THREE from 'three'
import type { Stake } from '../../shared/modes.ts'
import type { PadButton } from '../input.ts'
import type { Action } from '../settings.ts'
import type { Icon } from './icons.ts'

export type Tone = 'open' | 'ours' | 'theirs' | 'fight'
/** Something worth finding: a place, the core, the bomb. `part` fills the ring around it, `letter` stands instead of the sign. `borne`: a friend carries it, so it stands over the name and needs no words. */
export type Marker = { id: string; at: THREE.Vector3; icon: Icon; tone: Tone; label: string; far: number; part?: number; letter?: string; borne?: boolean; here?: boolean }
/** A spot or danger mark placed by a teammate. `age` and `life` are in seconds. */
export type Ping = { seat: number; at: THREE.Vector3; name: string; danger: boolean; far: number; age: number; life: number }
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
export type Row = { seat: number; name: string; team: number; ours: boolean; me: boolean; away: boolean; pad: boolean; kills: number; deaths: number; assists: number; score: number; objA: number; objB: number; alive: boolean }
/** What the match is about right now. `inside`: we stand in the zone. */
export type Status = { icon: Icon; text: string; time: string; tone: Tone; part: number; inside?: boolean }
export type Frame = {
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
  /** `carry`: the core is in our hands. `bag`: the bomb is on our back. */
  alive: boolean; spawn: number; count: number; hp: number; streak: number; ammo: number; mag: number; reload: number; gun: number; spare: number; nades: number; fuel: number; burning: boolean; carry: boolean; bag: boolean; prompt: Prompt | null
  spread: number; ads: number; scope: boolean; over: boolean; sprint: number; board: Row[] | null; pad: boolean
}
