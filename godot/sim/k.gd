class_name SlamK
extends RefCounted
## The numbers and small helpers of the rules: core/types.blood, without records (those are in sim/types/).
## Every file of the rules extends this, so they read `DT`, `RUN` and `cap(...)` as the Blood files do.
##
## Left out on purpose, with everything that hangs on them: kits (attachments), perks, the stim, the semtex, Benny, the range and its dummies,
## and Overload with its core (so nobody has `carry`, and whatever the original does for `p.carry == 1` is gone).

const DT: float = 0.016666668
const SEATS: int = 8
const PAST: int = 64
## How many steps back a shot may look at somebody who has got out of its sight since.
const GRACE: float = 10.0
## So far below the crown are the eyes: one sees from there, and every bullet starts there.
const EYE: float = 0.14
## The most that can happen in one step, and the most things in the air at once.
const EVENTS: int = 128
const NADES: int = 24

const JUMP: int = 1
const CROUCH: int = 2
const SPRINT: int = 4
const FIRE: int = 8
const ADS: int = 16
const RELOAD: int = 32
const SWAP: int = 64
const MELEE: int = 128
const NADE: int = 256
const USE: int = 512
## The page has nothing to ask for: nobody is at the keys (shared/net.ts `IDLE`).
const IDLE: int = 1024
const WAIT: int = 2048
const TAC: int = 4096

## From this speed on crouching is a slide.
const RUN: float = 5.4
## How long a slide lasts, how much of it nobody can break off, and until when breaking it off is clean: only a clean one keeps its speed.
const SLIDE: float = 0.65
const COMMIT: float = 0.1
const CLEAN: float = 0.32
## How long after a slide is broken off a jump still finishes the cancel.
const FINISH: float = 0.22
## How long after the start of a slide the legs are good for the next real one.
const NEXT_SLIDE: float = 1.4
## How fast one goes as a slide begins.
const SLIDE_SPEED: float = 8.6
## How long the fuse of a grenade burns from the pull of the pin, how long the throw takes once the key is up, and how much of that is left when the hand opens.
const FUSE: float = 2.6
const THROW: float = 0.55
const OPEN: float = 0.467

## What one can throw, and what goes with it.
const NOTHING: int = 0
const FRAG: int = 1
const STUN: int = 1
const SMOKE: int = 2
## How long a stun burns once it has left the hand, how long a smoke at most, how long it stands and how wide.
const TAC_FUSE: float = 1.0
const SMOKE_FUSE: float = 2.8
const SMOKE_TIME: float = 9.0
const SMOKE_WIDE: float = 4.2
## The longest a stun holds anybody.
const DAZE: float = 2.6

## The guns there are, by the numbers the original game gave them. No gun at all, in the place of a second one.
const RIPSAW: int = 0
const HORNET: int = 1
const VERDICT: int = 2
const SIDEKICK: int = 4
const SIDEARM: int = 4
const NO_GUN: int = 99

## How long a hill lasts, how long it takes to plant and to defuse, how long the bomb burns, and how long a round of either round mode goes.
const HILL: float = 60.0
const PLANT: float = 5.0
const DEFUSE: float = 7.5
const BOMB: float = 45.0
const ROUND: float = 90.0
## Control: the lives of a side for one round, the seconds one attacker alone needs for a zone, the parts it falls in, and the time the first one adds.
const LIVES: int = 30
const CAPTURE: float = 24.0
const PARTS: float = 3.0
const MORE_TIME: float = 60.0

## Brush flags: bullets pass; bullets, eyes and what is thrown pass, and nobody climbs it; only bodies pass; made of something a bullet can get through where it is thin enough.
const THIN: int = 2
const CLIP: int = 4
const SHOT: int = 8
const SOFT: int = 16

## How far the hind leg trails for each metre a second, how far at most, and how far a slide has the feet ahead.
const STRIDE: float = 0.075
const STRIDE_MOST: float = 0.45
const SLIDE_LEGS: float = 0.6

const E_SHOT: int = 1
const E_HIT: int = 2
const E_KILL: int = 3
const E_JUMP: int = 4
const E_LAND: int = 6
const E_SLIDE: int = 7
## A slide broken off. `v` is 1 when that was clean and rested the legs.
const E_CANCEL: int = 8
const E_RELOAD: int = 9
const E_SWAP: int = 10
const E_MELEE: int = 11
const E_THROW: int = 12
const E_BOUNCE: int = 13
const E_BLAST: int = 14
const E_SPAWN: int = 15
const E_ZONE: int = 16
const E_HOLD: int = 17
const E_PLANT: int = 18
const E_DEFUSE: int = 19
const E_BOOM: int = 20
const E_ROUND: int = 21
const E_LIVE: int = 22
const E_GRAB: int = 23
const E_DROP: int = 24
const E_TOSS: int = 25
const E_SCORE: int = 26
const E_OVER: int = 27
const E_HOME: int = 28
const E_DRY: int = 29
## A stun or a smoke goes off: `b` is which.
const E_POP: int = 30
## The other pellets of a shot that has several. The first one is the E_SHOT.
const E_PELLET: int = 31
## A wound held off: `b` has only just come back.
const E_SAFE: int = 32
## `b` is dazed by the stun of `a`, for `v` hundredths of a second.
const E_DAZE: int = 33
## Control: the attackers `a` have finished part `v` of zone `b`. The third part is the whole of it.
const E_CAP: int = 35

## What brought somebody down, where that was no gun: a blow, a frag, the bomb, the way down.
const HOW_BLOW: int = 20
const HOW_FRAG: int = 21
const HOW_BOMB: int = 22
const HOW_FALL: int = 23
## Added to a seat in `v` of a shot that hit someone.
const ON_BODY: int = 60000

## What a thing in the air is. A cloud is smoke that stands.
const T_FRAG: int = 0
const T_STUN: int = 3
const T_SMOKE: int = 4
const T_CLOUD: int = 5
## `Proj.stuck` of something that lies on stone.
const STONE: int = 50

## `Spot.kind`: 1 spawn, 2 hill, 3 bomb site, 6 round spawn, 8 a spawn a little further on, 9 a zone of Control. (4 and 5 were Overload's goal and ball.)
const S_SPAWN: int = 1
const S_HILL: int = 2
const S_SITE: int = 3
const S_ROUND_SPAWN: int = 6
const S_FORWARD_SPAWN: int = 8
const S_CONTROL: int = 9

## `Match.mode`. The names are the original's: ZONE is Hardpoint, FUSE is Search and Destroy, TEAM is Team Deathmatch, CTRL is Control. (2 was Overload, 3 the range.)
const M_ZONE: int = 0
const M_FUSE: int = 1
const M_TEAM: int = 4
const M_CTRL: int = 5

static func lo(a: float, b: float) -> float:
	return a if a < b else b

static func hi(a: float, b: float) -> float:
	return a if a > b else b

static func least(a: int, b: int) -> int:
	return a if a < b else b

static func cap(x: float, a: float, b: float) -> float:
	return lo(hi(x, a), b)

static func down(t: float) -> float:
	return hi(t - DT, 0.0)

static func len2(x: float, z: float) -> float:
	return sqrt(x * x + z * z)

## Blood's `x.to_u32()`: cuts off what is behind the point, and nothing goes below 0.
static func whole(x: float) -> int:
	return int(x) if x > 0.0 else 0

static func scramble(a: int) -> int:
	a &= 0xFFFFFFFF
	var h: int = ((a ^ (a >> 16)) * 0x45d9f3b) & 0xFFFFFFFF
	var g: int = ((h ^ (h >> 16)) * 0x45d9f3b) & 0xFFFFFFFF
	return g ^ (g >> 16)

## A number from -1 to 1 that depends only on `a`.
static func dice(a: int) -> float:
	return float(scramble(a) % 20001) / 10000.0 - 1.0

static func say(log: SlamLog, e: SlamEvent) -> void:
	log.say(e)

static func at(kind: int, a: int, b: int, v: int, x: float, y: float, z: float) -> SlamEvent:
	var e := SlamEvent.new()
	e.kind = kind
	e.a = a
	e.b = b
	e.v = v
	e.x = x
	e.y = y
	e.z = z
	return e
