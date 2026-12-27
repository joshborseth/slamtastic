/** What the broadcast shows, gathered once for each picture. */
import type * as THREE from 'three'
import type { GameMap } from '../../../shared/map.ts'
import type { Series, Snapshot } from '../../../shared/net.ts'
import type { Icon } from '../../hud/icons.ts'
import type { Kind } from '../views.ts'

/** Something to throw: its sign, how many are left and how many there were. */
export type Pocket = { icon: Icon; n: number; of: number } | null
export type Player = {
  seat: number; /** The number key that brings one to them. */ key: number; name: string; team: number; patch: string
  up: boolean; hp: number; spawn: number; gun: number; ammo: number; mag: number; reload: number; second: number
  lethal: Pocket; tac: Pocket; perks: number; carry: boolean; work: boolean; stunned: boolean
  kills: number; deaths: number; assists: number; score: number; damage: number; objA: number; objB: number; streak: number
  x: number; y: number; z: number; yaw: number
  /** Where the top of the head is in the picture, in pixels, how far away, and whether it is in the picture at all. */
  px: number; py: number; far: number; seen: boolean
}
export type Shown = {
  players: Player[]; /** By seat. */ of: (seat: number) => Player | undefined
  at: Snapshot; tick: number; map: GameMap; mode: number; limit: number; round: number; series: Series | null; sides: readonly [string, string]; /** The side of the match that is shown first. Everything else here is turned that way already. */ front: number
  /** How many of either side stand, and who somebody is. That everybody knows, a coach too, who has only their own side in `players`. */
  up: readonly [number, number]; who: (seat: number) => { name: string; team: number } | undefined
  /** For a coach: where their side has just heard somebody of the other one, in metres, and how sure that still is. */
  coach: boolean; heard: readonly { x: number; y: number; z: number; loud: number }[]
  seat: number; kind: Kind; hidden: number; camera: THREE.PerspectiveCamera; place: string
  /** How far everybody's last steps are drawn, by seat: x, z, x, z in metres, the newest last. */
  trails: readonly number[][]
  /** Slow motion and jumps: how far a replay is, or -1. */
  replay: number; speed: number; running: boolean; auto: boolean; live: boolean; behind: number
  /** Whether names stand over the heads, and the line with the keys at the bottom. */
  tags: boolean; help: boolean
  /** So many pixels at the lower edge belong to something else. */
  low: number
}
