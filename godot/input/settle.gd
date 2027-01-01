class_name PilotSettle
extends RefCounted
## The kick of a gun goes back by itself once it rests. Whoever has pulled the sight down against it meanwhile would then look too low, by just as much as they pulled.
## So what the hand took off the kick is given back to it while the kick goes: a sight held on somebody stays there, and one that was let climb comes back to where it was.
## client/match/settle.ts, line for line.

var _pitch := 0.0
var _yaw := 0.0
var _p := 0.0
var _y := 0.0

## Whether the kick goes by itself after a step: always, but for an automatic gun that goes on firing. The same as `goes` in sim/fight.gd. `p` is after the step.
static func rests(p: SlamPlayer, keys: int) -> bool:
	return p.gun().auto == 0 or keys & SlamK.FIRE == 0 or p.ammo() == 0 or p.streak == 0 or p.reload_t > 0.0

## One way of turning: how far the hand is off to take the kick away. It never counts for more than the kick, unless that has shrunk under a hand that kept still.
static func _held(off: float, turned: float, kick: float) -> float:
	return minf(maxf(maxf(0.0, -kick), off), maxf(minf(minf(0.0, -kick), off), off + turned))

## After each step: where the hand looked in it, the kick before and after it as (yaw, pitch), and whether the gun is at rest. Returns how far to turn the hand, as (yaw, pitch).
func step(yaw: float, pitch: float, was: Vector2, now: Vector2, at_rest: bool) -> Vector2:
	_p = _held(_p, pitch - _pitch, was.y)
	_y = _held(_y, wrapf(yaw - _yaw, -PI, PI), was.x)
	var out := Vector2.ZERO
	if at_rest:
		out = Vector2(_back(_y, was.x, now.x), _back(_p, was.y, now.y))
		_y += out.x
		_p += out.y
	_yaw = yaw + out.x
	_pitch = pitch + out.y
	return out

static func _back(off: float, was: float, now: float) -> float:
	if was * now > 0.0:
		return 0.0 if absf(now) >= absf(was) else -off * (1.0 - now / was)
	return -off
