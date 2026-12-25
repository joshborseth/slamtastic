// Made by tools/build.ts from core/*.blood. Do not edit.
export const DT = 0.016666668
export const SEATS = 8
export const PAST = 64
export const GRACE = 10.0
export const JUMP = 1
export const CROUCH = 2
export const SPRINT = 4
export const FIRE = 8
export const ADS = 16
export const RELOAD = 32
export const SWAP = 64
export const MELEE = 128
export const NADE = 256
export const USE = 512
export const WAIT = 2048
export const RUN = 5.9
export const SLIDE_AGAIN = 1.2
export const FUSE = 2.6
export const THROW = 0.55
export const OPEN = 0.467
export const SMOOTH = 1
export const THIN = 2
export const CLIP = 4
export const SHOT = 8
export const E_SHOT = 1
export const E_HIT = 2
export const E_KILL = 3
export const E_JUMP = 4
export const E_BOOST = 5
export const E_LAND = 6
export const E_SLIDE = 7
export const E_WALL = 8
export const E_RELOAD = 9
export const E_SWAP = 10
export const E_MELEE = 11
export const E_THROW = 12
export const E_BOUNCE = 13
export const E_BLAST = 14
export const E_SPAWN = 15
export const E_ZONE = 16
export const E_HOLD = 17
export const E_PLANT = 18
export const E_DEFUSE = 19
export const E_BOOM = 20
export const E_ROUND = 21
export const E_LIVE = 22
export const E_GRAB = 23
export const E_DROP = 24
export const E_TOSS = 25
export const E_SCORE = 26
export const E_OVER = 27
export const E_HOME = 28
export const E_DRY = 29
export const E_ZIP = 30
export const E_PELLET = 31
export const E_SAFE = 32
export const HARDY = 0.65
export const ON_BODY = 60000
export const M_ZONE = 0
export const M_FUSE = 1
export const M_DUNK = 2
export const M_RANGE = 3
export const M_TEAM = 4
export const GUNS = 7
export const SIDEARM = 4
export const WIDE = 0.34
export const FAR = 400.0
export const STEEP = 1.11
export const ON_GROUND = 65534
export const ON_NOTHING = 65535
/** Word of each field in a Brush. */
export const Brush = { x0: 0, y0: 1, z0: 2, x1: 3, y1: 4, z1: 5, kind: 6, flags: 7, yaw: 8, sin: 9, cos: 10 } as const
export const BrushWords = 11
export const BrushFloats: readonly number[] = [0, 1, 2, 3, 4, 5, 8, 9, 10]
/** Word of each field in a Cmd. */
export const Cmd = { seq: 0, keys: 1, mx: 2, my: 3, yaw: 4, pitch: 5, view: 6, guess: 7 } as const
export const CmdWords = 8
export const CmdFloats: readonly number[] = [2, 3, 4, 5, 6]
/** Word of each field in a Player. */
export const Player = { x: 0, y: 1, z: 2, vx: 3, vy: 4, vz: 5, yaw: 6, pitch: 7, height: 8, ground: 9, wall: 10, wall_nx: 11, wall_nz: 12, wall_t: 13, wall_lock: 14, slide_t: 15, slide_cd: 16, boost: 17, coyote: 18, held: 19, kick_p: 20, kick_y: 21, ads: 22, sprint: 23, slot: 24, main: 25, ammo_a: 26, ammo_b: 27, fire_cd: 28, reload_t: 29, swap_t: 30, streak: 31, melee_t: 32, nades: 33, nade_t: 34, hp: 35, regen_t: 36, alive: 37, team: 38, active: 39, spawn_t: 40, safe_t: 41, carry: 42, work: 43, seq: 44, hurt_by: 45, kills: 46, deaths: 47, assists: 48, score: 49, damage: 50, run: 51, dummy: 52, mantle_t: 53, jet: 54, want: 55, want_t: 56, wet: 57, deep_t: 58, hop_t: 59, zip: 60, zip_near: 61, zip_at: 62, zip_v: 63, zip_lock: 64, jam_t: 65, wall_y: 66, jolt_p: 67, jolt_y: 68, rest_t: 69, jump_t: 70, cook: 71, fell: 72, cut: 73, obj_a: 74, obj_b: 75, kit: 76 } as const
export const PlayerWords = 77
export const PlayerFloats: readonly number[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 11, 12, 13, 14, 15, 16, 17, 18, 20, 21, 22, 23, 28, 29, 30, 32, 34, 35, 36, 40, 41, 43, 53, 56, 57, 58, 59, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71]
/** Word of each field in a Pose. */
export const Pose = { x: 0, y: 1, z: 2, h: 3 } as const
export const PoseWords = 4
export const PoseFloats: readonly number[] = [0, 1, 2, 3]
/** Word of each field in a Event. */
export const Event = { kind: 0, a: 1, b: 2, v: 3, x: 4, y: 5, z: 6, nx: 7, ny: 8, nz: 9 } as const
export const EventWords = 10
export const EventFloats: readonly number[] = [4, 5, 6, 7, 8, 9]
/** Word of each field in a Proj. */
export const Proj = { on: 0, by: 1, t: 2, x: 3, y: 4, z: 5, vx: 6, vy: 7, vz: 8, ball: 9 } as const
export const ProjWords = 10
export const ProjFloats: readonly number[] = [2, 3, 4, 5, 6, 7, 8]
/** Word of each field in a Spot. */
export const Spot = { kind: 0, team: 1, x: 2, y: 3, z: 4, yaw: 5, sx: 6, sy: 7, sz: 8, pad: 9 } as const
export const SpotWords = 10
export const SpotFloats: readonly number[] = [2, 3, 4, 5, 6, 7, 8]
/** Word of each field in a Match. */
export const Match = { mode: 0, phase: 1, tick: 2, clock: 3, phase_t: 4, score_a: 5, score_b: 6, limit: 7, round: 8, attack: 9, zone: 10, zone_t: 11, zone_team: 12, zone_acc: 13, winner: 14, seed: 15, thing: 16, thing_by: 17, thing_x: 18, thing_y: 19, thing_z: 20, thing_vx: 21, thing_vy: 22, thing_vz: 23, thing_t: 24, site: 25, worker: 26, overtime: 27, zone_last: 28 } as const
export const MatchWords = 29
export const MatchFloats: readonly number[] = [3, 4, 11, 13, 18, 19, 20, 21, 22, 23, 24]
/** Word of each field in a Gun. */
export const Gun = { near: 0, far: 1, range_a: 2, range_b: 3, head: 4, legs: 5, gap: 6, mag: 7, reload: 8, ads: 9, hip: 10, aimed: 11, kick_p: 12, kick_y: 13, auto: 14, move_by: 15, out: 16, zoom: 17, raise: 18, each: 19, pellets: 20, calm: 21, drift: 22, aim_by: 23, seat: 24 } as const
export const GunWords = 25
export const GunFloats: readonly number[] = [0, 1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 15, 16, 17, 18, 21, 22, 23, 24]
/** Word of each field in a Hit. */
export const Hit = { t: 0, nx: 1, ny: 2, nz: 3, brush: 4, hit: 5 } as const
export const HitWords = 6
export const HitFloats: readonly number[] = [0, 1, 2, 3]
/** Word of each field in a Area. */
export const Area = { x0: 0, z0: 1, x1: 2, z1: 3, gx: 4, gz: 5, step: 6, gnx: 7, gnz: 8, water: 9 } as const
export const AreaWords = 10
export const AreaFloats: readonly number[] = [0, 1, 2, 3, 4, 5, 6, 9]
