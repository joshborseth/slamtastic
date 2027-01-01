class_name HandsReach
extends RefCounted
## One hand's way to a place that is not on a gun: a ledge, a device, a frag to throw. client/gfx/hands/places.ts and items.ts, without what these rules have no use for.
## Told in front of the eye, x to the right, y up, z behind. `k` is how much it is there, `f` and `u` are where the fingers and the back of the hand point.

var side: int
var k := 0.0
var wrist := Vector3.ZERO
var f := Vector3(0, 0, -1)
var u := Vector3.UP
## How the forearm comes in, from the elbow to the wrist; the shoulder it hangs on; where its sleeve leaves the picture.
var fore := Vector3(0, 0, -1)
var from := Vector3.ZERO
var body := Vector3.ZERO
var pose := "open"
var then := "open"
var mixed := 0.0

func _init(s: int) -> void:
	side = s

## Nowhere.
func rest() -> void:
	k = 0.0
	body = HandsArms.BODY[side]
	from = Vector3(0.24 if side == HandsArms.RIGHT else -0.24, -0.34, 0.06)

func go(much: float, at: Vector3, fingers: Vector3, back: Vector3, forearm: Vector3, as_: String, later := "", mixed_ := 0.0) -> void:
	k = much
	wrist = at
	f = fingers.normalized()
	u = back.normalized()
	fore = forearm.normalized()
	pose = as_
	then = later if later != "" else as_
	mixed = mixed_

## Up onto a ledge: the hand slaps down on it, and it goes by as we rise.
func climbing(t: float) -> void:
	var slap := HandsSwing.ramp(t, 0.0, 0.16)
	var up := HandsSwing.ramp(t, 0.14, 0.95)
	go(HandsSwing.ramp(t, 0.0, 0.1) * (1.0 - HandsSwing.ramp(t, 0.82, 1.0)), Vector3(-0.13 - up * 0.04, lerpf(lerpf(0.12, 0.02, slap), -0.32, up), lerpf(lerpf(-0.42, -0.48, slap), -0.3, up)),
		Vector3(0.24, 0.1, -1.0), Vector3(0.05, 1.0, 0.1), Vector3(0.2, lerpf(0.9, -0.5, up), -0.8), "ledge")

## The moment `t` of a list of keys, smooth from one to the next: the wrist, the fingers, the back of the hand, the forearm.
static func _key(list: Array, t: float) -> Array[Vector3]:
	var i := 0
	for n in list.size():
		if list[n][0] <= t:
			i = n
	var a: Array = list[i]
	var b: Array = list[mini(i + 1, list.size() - 1)]
	return _between(_bare(a), _bare(b), 0.0 if i == list.size() - 1 else HandsSwing.ramp(t, a[0], b[0]))

static func _bare(key: Array) -> Array[Vector3]:
	return [key[1], key[2], key[3], key[4]]

static func _between(a: Array[Vector3], b: Array[Vector3], much: float) -> Array[Vector3]:
	return [a[0].lerp(b[0], much), a[1].lerp(b[1], much), a[2].lerp(b[2], much), a[3].lerp(b[3], much)]

## Throwing. `t` is how far through the move, below 0 before it. `held` is how much it is only held yet, for `secs` seconds: the longer a frag burns, the more the fist shakes.
## Says whether the thing is still in the hand.
func using(way: Dictionary, leaves: float, burns: bool, t: float, held: float, secs: float) -> bool:
	var now := _key(way.way, maxf(0.0, t))
	if way.has("hold") and held > 0.0:
		var wait := _key(way.pull, secs) if way.has("pull") and secs < 0.24 else _bare(way.hold)
		now = _between(now, wait, 1.0 if t < 0.0 else held)
	var burn := held * clampf(secs / 2.5, 0.0, 1.0) * 0.0016 if burns else 0.0
	go(maxf(held, 0.0 if t < 0.0 else HandsSwing.ramp(t, -0.12, 0.04) * (1.0 - HandsSwing.ramp(t, 0.56, 0.86))), now[0] + Vector3(sin(secs * 71.0), sin(secs * 83.0), 0.0) * burn, now[1], now[2], now[3],
		way.lies.shut, "open", HandsSwing.ramp(t, leaves - 0.05, leaves + 0.03))
	from = Vector3(-0.2, -0.5, 0.02)
	body = Vector3(-0.2, -0.5, 0.1)
	return held > 0.05 if t < 0.0 else t < leaves
