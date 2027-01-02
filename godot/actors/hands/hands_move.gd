class_name HandsMove
extends RefCounted
## A hand-made move for a gun, hands and fingers, in the gun's own space, 30 frames a second: client/gfx/hands/moves.ts. Reads one moment of it and mixes two moments.

## One moment. Hands: place, turn, and the wrist's bend against the forearm, all in the gun's space. `held` is what the left hand carries.
class Row:
	var gun := Vector3.ZERO
	var gun_turn := Quaternion.IDENTITY
	var right := Vector3.ZERO
	var right_turn := Quaternion.IDENTITY
	var right_bend := Quaternion.IDENTITY
	var left := Vector3.ZERO
	var left_turn := Quaternion.IDENTITY
	var left_bend := Quaternion.IDENTITY
	var held := Vector3.ZERO
	var held_turn := Quaternion.IDENTITY
	var bolt := 0.0
	var slide := 0.0
	var cover := 0.0
	var trigger := 0.0
	## 16 of the right hand, then 16 of the left.
	var digits: Array[Quaternion] = []

	func _init() -> void:
		digits.resize(32)

	## This becomes a mixed with b. It may be one of them. The fingers are left out.
	func mix_plain(a: Row, b: Row, k: float) -> void:
		gun = a.gun.lerp(b.gun, k)
		right = a.right.lerp(b.right, k)
		left = a.left.lerp(b.left, k)
		held = a.held.lerp(b.held, k)
		bolt = lerpf(a.bolt, b.bolt, k)
		slide = lerpf(a.slide, b.slide, k)
		cover = lerpf(a.cover, b.cover, k)
		trigger = lerpf(a.trigger, b.trigger, k)
		gun_turn = HandsMove.between(a.gun_turn, b.gun_turn, k)
		right_turn = HandsMove.between(a.right_turn, b.right_turn, k)
		right_bend = HandsMove.between(a.right_bend, b.right_bend, k)
		left_turn = HandsMove.between(a.left_turn, b.left_turn, k)
		left_bend = HandsMove.between(a.left_bend, b.left_bend, k)
		held_turn = HandsMove.between(a.held_turn, b.held_turn, k)

	func mix(a: Row, b: Row, k: float) -> void:
		mix_plain(a, b, k)
		for i in 32:
			digits[i] = HandsMove.between(a.digits[i], b.digits[i], k)

	func copy_from(a: Row) -> void:
		gun = a.gun
		gun_turn = a.gun_turn
		right = a.right
		right_turn = a.right_turn
		right_bend = a.right_bend
		left = a.left
		left_turn = a.left_turn
		left_bend = a.left_bend
		held = a.held
		held_turn = a.held_turn
		bolt = a.bolt
		slide = a.slide
		cover = a.cover
		trigger = a.trigger
		digits = a.digits.duplicate()

## The short way from one turn to another, straight and then made whole again.
static func between(a: Quaternion, b: Quaternion, k: float) -> Quaternion:
	return (a * (1.0 - k) + b * (-k if a.dot(b) < 0.0 else k)).normalized()

const WIDE := 40
## How many frames it has.
var n: int
var _rows: Array[Row] = []
var _fingers: Array[Array] = []

var seconds: float:
	get:
		return (n - 1) / 30.0

func _init(from: Dictionary) -> void:
	var r: PackedFloat32Array = (from.rows as PackedByteArray).to_float32_array()
	n = r.size() / WIDE
	for f in n:
		var o := f * WIDE
		var w := Row.new()
		w.gun = _place(r, o)
		w.gun_turn = turn_at(r, o + 3)
		w.right = _place(r, o + 7)
		w.right_turn = turn_at(r, o + 10)
		w.right_bend = turn_at(r, o + 14)
		w.left = _place(r, o + 18)
		w.left_turn = turn_at(r, o + 21)
		w.left_bend = turn_at(r, o + 25)
		w.held = _place(r, o + 29)
		w.held_turn = turn_at(r, o + 32)
		w.bolt = r[o + 36]
		w.slide = r[o + 37]
		w.cover = r[o + 38]
		w.trigger = r[o + 39]
		_rows.append(w)
	var d: PackedFloat32Array = (from.fingers as PackedByteArray).to_float32_array()
	for f in d.size() / 128:
		_fingers.append(turns(d.slice(f * 128, f * 128 + 128)))

static func _place(r: PackedFloat32Array, o: int) -> Vector3:
	return Vector3(r[o], r[o + 1], r[o + 2])

static func turn_at(r: PackedFloat32Array, o: int) -> Quaternion:
	return Quaternion(r[o], r[o + 1], r[o + 2], r[o + 3])

## Turns out of a row of numbers.
static func turns(r: PackedFloat32Array) -> Array[Quaternion]:
	var out: Array[Quaternion] = []
	for i in r.size() / 4:
		out.append(turn_at(r, i * 4))
	return out

## `f` counts frames, 30 a second, and may lie between two.
func read(f: float, out: Row) -> void:
	f = clampf(f, 0.0, n - 1)
	var i := mini(n - 2, floori(f))
	out.mix_plain(_rows[i], _rows[i + 1], f - i)
	var last := ceili((n - 1) / 2.0)
	var half := minf(f / 2.0, last)
	var j := mini(last - 1, floori(half))
	# The last pair of frames is one apart when their number is even.
	var m := minf(1.0, (f - j * 2) / maxf(1.0, n - 1 - j * 2)) if (j + 1) * 2 > n - 1 else half - j
	var a: Array[Quaternion] = _fingers[j]
	var b: Array[Quaternion] = _fingers[j + 1]
	for t in 32:
		out.digits[t] = between(a[t], b[t], m)
