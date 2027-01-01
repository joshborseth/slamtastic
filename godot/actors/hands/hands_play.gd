class_name HandsPlay
extends RefCounted
## Plays the hands' moves: reads the frame that is due and hides every change from one move to another. client/gfx/hands/play.ts.

## What the hands do now, and how far each has to be moved to meet the gun we really hold.
var now := HandsMove.Row.new()
var right := Vector3.ZERO
var left := Vector3.ZERO
## How much the left hand is at the fore end.
var home := 0.0
## The move that plays and where in it we are.
var move := ""
var frame := 0.0

var _last := HandsMove.Row.new()
var _last_right := Vector3.ZERO
var _last_left := Vector3.ZERO
var _last_home := 0.0
var _key := ""
var _k := 0.0
var _time := 0.12

## Starts anew without a blend, for hands that were out of sight.
func cut() -> void:
	_key = ""

## `key` names what is played: when it changes, the hands glide over in `over` seconds.
func show(dt: float, gun: HandsGun, key: String, what: String, f: float, over := 0.12) -> void:
	if key != _key:
		if _key != "":
			_last.copy_from(now)
			_last_right = right
			_last_left = left
			_last_home = home
			_k = 1.0
			_time = over
		else:
			_k = 0.0
		_key = key
	move = what
	frame = f
	var r := now
	var p: Dictionary = gun.paths.get(what, {})
	(gun.moves[what] as HandsMove).read(f, r)
	_along(p.get("R", []), f, gun.by, "grip")
	right = _at
	home = _along(p.get("L", []), f, gun.by, "fore")
	left = _at
	var here := home
	if gun.cupped and home > 0.0:
		left += gun.cup_wrist * home
		r.left_turn = r.left_turn.slerp(gun.cup_turn * r.left_turn, home)
		for i in 16:
			r.digits[16 + i] = r.digits[16 + i].slerp(gun.cup_fingers[i], home)
	for i in gun.thumb.size():
		r.digits[i] = r.digits[i] * gun.thumb[i]
	if _k > 0.0:
		_k = maxf(0.0, _k - dt / _time)
		var b := HandsSwing.ease_(_k)
		r.mix(r, _last, b)
		right = right.lerp(_last_right, b)
		left = left.lerp(_last_left, b)
		home = lerpf(here, _last_home, b)

var _at := Vector3.ZERO
## Leaves the place in `_at`, and answers how much the hand is at `own`.
func _along(path: Array, f: float, fit: Dictionary, own: String) -> float:
	if path.is_empty():
		_at = fit[own]
		return 1.0
	var i := 0
	while i < path.size() and path[i][0] <= f:
		i += 1
	if i == 0 or i == path.size():
		var s: String = path[maxi(0, i - 1)][1]
		_at = fit[s]
		return 1.0 if s == own else 0.0
	var a: Array = path[i - 1]
	var b: Array = path[i]
	var k := HandsSwing.ease_((f - a[0]) / (b[0] - a[0]))
	_at = (fit[a[1]] as Vector3).lerp(fit[b[1]], k)
	return (1.0 - k if a[1] == own else 0.0) + (k if b[1] == own else 0.0)

## The move and frame that are due at part `t` of an act.
static func due(cuts: Array, t: float) -> Array:
	t = clampf(t, 0.0, 1.0)
	var i := 1
	while i < cuts.size() - 1 and (t > cuts[i][0] or cuts[i][0] == cuts[i - 1][0]):
		i += 1
	var a: Array = cuts[i - 1]
	var b: Array = cuts[i]
	if a[1] != b[1]:
		return [b[1], b[2]]
	var long: float = b[0] - a[0]
	return [a[1], a[2] + (b[2] - a[2]) * clampf((t - a[0]) / (long if long != 0.0 else 1.0), 0.0, 1.0)]
