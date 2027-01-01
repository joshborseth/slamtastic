class_name Slam
extends SlamK
## What the host of a match calls: core/slam.blood. A shell with the final signatures until the rules are ported.
##
## `ps` always has SEATS players, `past` has PAST * SEATS poses (row `tick % PAST`, then the seat), `pr` has NADES things, `keys` has SEATS words.

## Sets up a match. The host has filled in `mode`, `limit`, `clock` and `seed`, and who sits where.
static func start(_m: SlamMatch, _ps: Array[SlamPlayer], _pr: Array[SlamProj], _spots: Array[SlamSpot], _w: SlamWorld, _log: SlamLog) -> void:
	push_error("Slam.start is not written yet")

## Someone who comes in while the match is on.
static func join(_m: SlamMatch, _ps: Array[SlamPlayer], _spots: Array[SlamSpot], _w: SlamWorld, _who: int, _log: SlamLog) -> void:
	push_error("Slam.join is not written yet")

## One command of one player, with everything that follows from it. Only the server calls this.
static func drive(_m: SlamMatch, _ps: Array[SlamPlayer], _past: Array[SlamPose], _pr: Array[SlamProj], _w: SlamWorld, _c: SlamCmd, _who: int, _log: SlamLog) -> void:
	push_error("Slam.drive is not written yet")

## The same command, played ahead by a client for its own player `p`, who sits in seat `who`. `them` holds the bodies one could hit, one for each seat,
## with `h` 0 for nobody. Whom a shot would hit is told in `log`, but nobody is hurt. `still` is 1 for whoever has to stand and 2 between two rounds.
static func predict(_p: SlamPlayer, _w: SlamWorld, _c: SlamCmd, _who: int, _still: int, _them: Array[SlamPose], _log: SlamLog) -> void:
	push_error("Slam.predict is not written yet")

## A client's own throw, which leaves the hand in its own step. `did` is 3 for the lethal and 6 for the tactical, `cook` what the fuse had left before that step.
static func throw_out(_p: SlamPlayer, _did: int, _cook: float, _pr: Array[SlamProj], _log: SlamLog) -> void:
	push_error("Slam.throw_out is not written yet")

## What a client's own throw does to its own player where it goes off. Returns for how many seconds it stuns, 0 for a push, or below 0 when it does not reach.
static func burst(_p: SlamPlayer, _w: SlamWorld, _kind: int, _x: float, _y: float, _z: float) -> float:
	push_error("Slam.burst is not written yet")
	return -1.0

## One step for everything in the air, as a client plays it ahead.
static func roll_out(_pr: Array[SlamProj], _w: SlamWorld, _log: SlamLog) -> void:
	push_error("Slam.roll_out is not written yet")

## One step of the match itself, after everybody's commands of that step.
static func tick(_m: SlamMatch, _ps: Array[SlamPlayer], _past: Array[SlamPose], _pr: Array[SlamProj], _keys: PackedInt32Array, _spots: Array[SlamSpot], _w: SlamWorld, _log: SlamLog) -> void:
	push_error("Slam.tick is not written yet")

## Help for a stick: see core/slam.blood `assist`. `them` holds eight numbers for each body, as there. Returns (how much of the turn is left, turn along yaw, turn along pitch).
static func assist(_w: SlamWorld, _me: SlamPlayer, _x: float, _y: float, _z: float, _yaw: float, _pitch: float, _zoom: float, _busy: float, _dt: float, _them: PackedFloat32Array) -> Vector3:
	return Vector3(1.0, 0.0, 0.0)
