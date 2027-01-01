class_name SoundSpace
extends RefCounted
## Feels out the space around the ears with rays: how big it is, whether it has a roof, and what stands between us and a sound. client/sound/space.ts.

const ROOM: int = 0
const HALL: int = 1
const YARD: int = 2
const OPEN: int = 3
const PLACES: PackedStringArray = ["room", "hall", "yard", "open"]
const FAR: float = 60.0

## How much the place is each of these. They add up to 1.
var is_: PackedFloat32Array = [0.0, 0.0, 0.0, 1.0]
## 1 under a roof, 0 under the sky.
var roof: float = 0.0
## The solid world, or null: then nothing is in the way and everything is open.
var world: SlamWorld
var _turn: float = 0.0
## By place: [how much is in the way, until when that holds].
var _walls: Dictionary = {}

## The place we are in most.
func most() -> int:
	var best := 0
	for i in 4:
		if is_[i] > is_[best]:
			best = i
	return best

func clear() -> void:
	is_ = [0.0, 0.0, 0.0, 1.0]
	roof = 0.0
	_walls.clear()

## How far a ray gets.
func _ray(from: Vector3, way: Vector3, most_: float) -> float:
	var h := SlamWorld.cast(world, from.x, from.y, from.z, way.x, way.y, way.z, most_, SlamK.THIN | SlamK.CLIP)
	return h.t if h.hit == 1 else 1e9

## A few rays a few times a second are enough: each round looks between the last ones. `k` is how much of it counts.
func feel(ear: Vector3, k: float = 0.4) -> void:
	if world == null:
		return
	_turn += 0.39
	var size := 0.0
	var over := 0.0
	for i in 8:
		var a := _turn + i * PI / 4.0
		size += minf(FAR, _ray(ear, Vector3(cos(a), 0.05, sin(a)), FAR)) / 8.0
	for i in 5:
		var a := _turn + i * PI / 2.0
		if _ray(ear, Vector3(cos(a) * 0.55, 0.83, sin(a) * 0.55) if i > 0 else Vector3.UP, 18.0) < 17.9:
			over += 0.2
	var r := SoundEars.ramp(over, 0.35, 0.85)
	var big := SoundEars.ramp(size, 5.0, 13.0)
	var wide := SoundEars.ramp(size, 14.0, 34.0)
	var want: PackedFloat32Array = [r * (1.0 - big), r * big, (1.0 - r) * (1.0 - wide), (1.0 - r) * wide]
	roof += (r - roof) * k
	for i in 4:
		is_[i] += (want[i] - is_[i]) * k

func _free(a: Vector3, up: float, side: float, b: Vector3, up2: float) -> bool:
	var dx := b.x - a.x
	var dz := b.z - a.z
	var flat := Vector2(dx, dz).length()
	if flat == 0.0:
		flat = 1.0
	var from := Vector3(a.x + dz / flat * side, a.y + up, a.z - dx / flat * side)
	var to := Vector3(b.x, b.y + up2, b.z) - from
	var l := to.length()
	return l < 0.6 or _ray(from, to / l, l) > l - 0.45

## 0 when a sound comes straight here, 1 when solid walls are in the way all round.
func behind(ear: Vector3, at: Vector3, now: float) -> float:
	if world == null:
		return 0.0
	var key := Vector3i(at.round())
	if _walls.has(key) and _walls[key][1] > now:
		return _walls[key][0]
	# Straight, over the top, and round both sides.
	var k := 0.0
	if not _free(ear, 0.0, 0.0, at, 0.1):
		k = 0.34
		k += 0.0 if _free(ear, 1.0, 0.0, at, 1.4) else 0.22
		k += 0.0 if _free(ear, 0.0, 1.3, at, 0.2) else 0.22
		k += 0.0 if _free(ear, 0.0, -1.3, at, 0.2) else 0.22
	if _walls.size() > 200:
		_walls.clear()
	_walls[key] = [k, now + 0.12]
	return k
