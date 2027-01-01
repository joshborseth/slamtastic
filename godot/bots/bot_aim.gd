class_name BotAim
extends RefCounted
## A pair of eyes and the hand that follows them: `server/bots/aim.ts`. The hand trembles, needs a moment to settle on somebody, sees them where they were a moment ago,
## and turns no faster than a hand can.

const DT: float = SlamK.DT

var skill: float
var dice: RandomNumberGenerator
var yaw: float = 0.0
var pitch: float = 0.0
## How far the eyes are from what they look for, sideways and up.
var off: float = 9.0
var high: float = 9.0

var _turn_v: float = 0.0
var _tilt_v: float = 0.0
var _side: float = 0.0
var _up: float = 0.0
## Where they were in the last steps: x, y, z of what is aimed at, and the speed over the ground.
var _film: Array[Vector3] = []
var _went: Array[Vector2] = []
var _neck: float = 0.7

func _init(how_good: float, rng: RandomNumberGenerator) -> void:
	skill = how_good
	dice = rng

static func turn(a: float) -> float:
	return fposmod(a + PI, TAU) - PI

func _bell() -> float:
	return (dice.randf() + dice.randf() + dice.randf() + dice.randf() - 2.0) * 1.73

## They have come back and look somewhere else.
func face(to: float) -> void:
	yaw = to
	pitch = 0.0
	_turn_v = 0.0
	_tilt_v = 0.0

## Somebody new to shoot at.
func fresh() -> void:
	_film.clear()
	_went.clear()
	_neck = 0.84 if dice.randf() < skill * 0.75 else 0.66

## Follows somebody `o` with the eyes of `p`. `long` is for how many steps already.
func on(o: SlamPlayer, p: SlamPlayer, long: int) -> void:
	var late := roundi(lerpf(9.0, 3.5, skill))
	_film.append(Vector3(o.x, o.y + o.height * _neck, o.z))
	_went.append(Vector2(o.vx, o.vz))
	if _film.size() > late + 1:
		_film.pop_front()
		_went.pop_front()
	# One knows which way they were going a moment ago, not that they have just turned.
	var then := _film[0]
	var t := (_film.size() - 1) / 60.0 * lerpf(0.8, 1.0, skill)
	var eye_y := p.y + p.height - SlamK.EYE
	var dx := then.x + _went[0].x * t - p.x
	var dz := then.z + _went[0].y * t - p.z
	var near := sqrt(dx * dx + dz * dz)
	var aimed := p.ads > 0.5
	var far := (lerpf(0.034, 0.011, skill) + lerpf(0.36, 0.13, skill) / maxf(4.0, near)) * (1.0 + 1.7 * exp(-long / lerpf(34.0, 15.0, skill))) * (0.85 if aimed else 1.15) * (2.2 if p.stun_t > 0.0 else 1.0)
	# 0.374 is the root of twice the part by which the hand comes back in each step.
	_side += -_side * 0.07 + _bell() * far * 0.37417
	_up += -_up * 0.07 + _bell() * far * 0.62 * 0.37417
	var tame := lerpf(0.5, 0.97, skill)
	to(atan2(-dx, -dz) + _side - p.kick_y * tame, atan2(then.y - eye_y, maxf(near, 0.3)) + _up - p.kick_p * tame, lerpf(10.0, 18.0, skill), lerpf(3.6, 6.5, skill) if aimed else lerpf(5.5, 10.0, skill))
	dx = o.x - p.x
	dz = o.z - p.z
	off = absf(turn(atan2(-dx, -dz) - yaw - p.kick_y))
	high = absf(atan2(o.y + o.height * 0.62 - eye_y, maxf(near, 0.3)) - pitch - p.kick_p)

## Looks that way: quick to start, slow to arrive, never past it.
func to(there: float, up: float, quick: float = 8.0, most: float = 5.0) -> void:
	_turn_v = clampf(_turn_v + (turn(there - yaw) * quick * quick - 2.0 * quick * _turn_v) * DT, -most, most)
	yaw += _turn_v * DT
	_tilt_v = clampf(_tilt_v + ((up - pitch) * quick * quick - 2.0 * quick * _tilt_v) * DT, -6.0, 6.0)
	pitch = clampf(pitch + _tilt_v * DT, -1.4, 1.4)
	off = absf(turn(there - yaw))
	high = absf(up - pitch)
