class_name BotGround
extends RefCounted
## A map as the bots know it: where one can stand, the way from anywhere to anywhere, and what somebody who has played there a hundred times has in their head on top of that:
## what one sees from where, how open every place is, which ways lead across, and good places to hold something from.
##
## `server/bots/nav.ts` and `ground.ts` of the browser game. There it is found out when a match begins, and every way is looked for when somebody first wants to go there.
## Here all of it is read from `<map>.ways.tres`, which tools/godot/ways.ts makes with those same two files. So nobody looks for a way during a match: every step of every way is a look into a table.
##
## A *place* is a square of half a metre where a body can stand, floor above floor. A *stand* is one of them about every metre and a half, and the bots think in those.

const CELL: float = 0.5
const STEP: float = 0.5
const NEVER: float = 1.0e9
## At which parts of the way from one side's home to the other's the openings of the map are counted.
const CUTS: Array[float] = [0.3, 0.5, 0.7]
## How many stands of each are kept for `come` and `sit`.
const COME: int = 32
const SIT: int = 12
const SKIP: int = SlamK.THIN | SlamK.CLIP

## The next thing to do on a way: get to a place. `left` is what the whole way still costs, `eye` a place a few steps further on, to look at.
class Leg:
	extends RefCounted
	var at: Vector3
	var how: int = THERE
	## Where a climb starts.
	var from: Vector3
	var left: float = 0.0
	var eye: Vector3

const THERE: int = 0
const WALK: int = 1
const CLIMB: int = 2

var map: SlamMapData
var w: SlamWorld
## How many stands there are, and how many places.
var n: int = 0
var many: int = 0

var _nx: int = 0
var _nz: int = 0
var _x0: float = 0.0
var _z0: float = 0.0
## The places, three numbers each, and where the places of each square start.
var _spots: PackedFloat32Array = []
var _first: PackedInt32Array = []
## 3 for places one can get to and away from again, 2 for those one can only leave.
var _open: PackedByteArray = []
## The places one can go on to from each place, and for each stand and each place which of those is next on the way there, 255 for none.
var _go: PackedInt32Array = []
var _to: PackedInt32Array = []
var _next: PackedByteArray = []

## The place each stand is at, where that is, and the stand next to each place.
var _stands: PackedInt32Array = []
var at: PackedVector3Array = []
var _stand_of: PackedInt32Array = []
## For each stand a bit for every other whose body one sees from there, and for every other that could be in sight, give or take a step.
var row: int = 0
var views: PackedInt32Array = []
var _maybe: PackedInt32Array = []
## From how much of the map within fighting distance somebody at a stand is seen, 0 to 1.
var bare: PackedFloat32Array = []
## What the way from each stand to each other costs, about its metres and more in the open, and the stand to go to first.
var _tolls: PackedFloat32Array = []
var _hops: PackedByteArray = []
var _come: PackedByteArray = []
var _sit: PackedByteArray = []
## The stands on the line across the map at each of the cuts.
var lines: Array[PackedInt32Array] = []
## How far along the map from one home (0) to the other (1) each stand is.
var along: PackedFloat32Array = []

## The stands from west to east, where each of those is, and its x.
var _from_west: PackedInt32Array = []
var _sorted: PackedVector3Array = []
var _west: PackedFloat32Array = []
var _once: Dictionary[String, PackedInt32Array] = {}
var _axis_from: Vector2
var _axis: Vector2
var _inside: Dictionary[int, PackedInt32Array] = {}

static var _known: Dictionary[String, BotGround] = {}

## The ground of a map. The first time takes a tenth of a second, so a server asks for it before the match.
static func of(m: SlamMapData) -> BotGround:
	if not _known.has(m.id):
		var ways: BotWays = load("res://maps/%s/%s.ways.tres" % [m.id, m.id])
		if ways == null:
			push_error("No bot knows %s: run  bun tools/godot/ways.ts %s" % [m.id, m.id])
			return null
		_known[m.id] = BotGround.new(m, ways)
		BotSquad.warm(_known[m.id])
	return _known[m.id]

func _init(m: SlamMapData, ways: BotWays) -> void:
	map = m
	w = m.world
	_x0 = m.bounds.position.x
	_z0 = m.bounds.position.y
	_nx = ceili(m.bounds.size.x / CELL)
	_nz = ceili(m.bounds.size.y / CELL)
	var part := func(name: String) -> PackedByteArray:
		var p: Vector3i = ways.parts[name]
		return ways.packed.slice(p.x, p.x + p.y).decompress(p.z, FileAccess.COMPRESSION_ZSTD)
	_spots = part.call("spots").to_float32_array()
	_first = part.call("first").to_int32_array()
	_open = part.call("open")
	_go = part.call("go").to_int32_array()
	_to = part.call("to").to_int32_array()
	_next = part.call("next")
	_stands = part.call("stands").to_int32_array()
	_stand_of = part.call("stand_of").to_int32_array()
	views = part.call("views").to_int32_array()
	_maybe = part.call("maybe").to_int32_array()
	bare = part.call("bare").to_float32_array()
	_hops = part.call("hops")
	_come = part.call("come")
	_sit = part.call("sit")
	for l: String in ["line_a", "line_b", "line_c"]:
		lines.append(part.call(l).to_int32_array())
	n = _stands.size()
	many = _open.size()
	row = ceili(n / 32.0)
	# Each row holds the difference to the one before, the low bytes of all of them first.
	var diff: PackedByteArray = part.call("tolls")
	var total := n * n
	_tolls.resize(total)
	var was: PackedInt32Array = []
	was.resize(n)
	var i := 0
	for a in n:
		for b in n:
			var v := (was[b] + diff[i] + (diff[total + i] << 8)) & 0xFFFF
			was[b] = v
			_tolls[i] = NEVER if v == 0xFFFF else v / 16.0
			i += 1
	var axis: PackedFloat32Array = part.call("axis").to_float32_array()
	_axis_from = Vector2(axis[0], axis[1])
	_axis = Vector2(axis[2], axis[3]) - _axis_from
	for k in n:
		var o := _stands[k] * 3
		at.append(Vector3(_spots[o], _spots[o + 1], _spots[o + 2]))
		along.append(along_at(_spots[o], _spots[o + 2]))
	var order := range(n)
	order.sort_custom(func(a: int, b: int) -> bool: return at[a].x < at[b].x)
	for k: int in order:
		_from_west.append(k)
		_sorted.append(at[k])
		_west.append(at[k].x)
	for s in m.spots.size():
		if m.spots[s].kind in [SlamK.S_HILL, SlamK.S_SITE, SlamK.S_CONTROL]:
			_inside[s] = _within(m.spots[s])

func along_at(x: float, z: float) -> float:
	return (Vector2(x, z) - _axis_from).dot(_axis) / _axis.length_squared()

# ---- Places ----

## The square under (x, z), or the empty one after the last.
func _square(x: float, z: float) -> int:
	var i := floori((x - _x0) / CELL)
	var j := floori((z - _z0) / CELL)
	return _nx * _nz if i < 0 or j < 0 or i >= _nx or j >= _nz else j * _nx + i

func _place(k: int) -> Vector3:
	return Vector3(_spots[k * 3], _spots[k * 3 + 1], _spots[k * 3 + 2])

## The place nearest to a point, or -1. With `lost` also one that nobody can walk to, for whoever is up there already.
func near(p: Vector3, lost: bool = false) -> int:
	var best := -1
	var least := NEVER
	for r in 9:
		for j in range(-r, r + 1):
			# Only the rim of the square: the rest was there before.
			for i in range(-r, r + 1, 1 if absi(j) == r else maxi(1, 2 * r)):
				var c := _square(p.x + i * CELL, p.z + j * CELL)
				for k in range(_first[c], _first[c + 1]):
					if _open[k] != 3 and not (lost and _open[k] & 2 != 0):
						continue
					var dx := _spots[k * 3] - p.x
					var dz := _spots[k * 3 + 2] - p.z
					var up := _spots[k * 3 + 1] - p.y
					var d := sqrt(dx * dx + dz * dz) + absf(up) * (3.0 if up > 0.6 else 1.0)
					if d < least:
						least = d
						best = k
		if least < r * CELL:
			break
	return best

## The stand next to a point, also for somebody in the air above it.
func stand(p: Vector3) -> int:
	var best := -1
	var least := NEVER
	# The square under it, and where nothing is there those beside it: next to a wall or a crate that counts.
	for r in 2:
		for j in range(-r, r + 1):
			for i in range(-r, r + 1):
				var c := _square(p.x + i * CELL, p.z + j * CELL)
				for k in range(_first[c], _first[c + 1]):
					var up := p.y - _spots[k * 3 + 1]
					var d := -up * 4.0 if up < -0.6 else absf(up)
					if d < least:
						least = d
						best = k
		if least < 2.5:
			break
	if best >= 0 and _stand_of[best] >= 0:
		return _stand_of[best]
	best = 0
	least = NEVER
	for k in n:
		var q := at[k]
		var d := Vector2(q.x - p.x, q.z - p.z).length() + absf(q.y - p.y) * 2.0
		if d < least:
			least = d
			best = k
	return best

# ---- Stands ----

## Metres between two stands, a floor counting double.
func gap(a: int, b: int) -> float:
	var d := at[a] - at[b]
	return sqrt(d.x * d.x + d.z * d.z) + absf(d.y) * 2.0

## Whether somebody at `a` sees the body of somebody at `b`.
func sees(a: int, b: int) -> bool:
	return (views[a * row + (b >> 5)] >> (b & 31)) & 1 == 1

## Whether it is worth a look at all.
func could(a: int, b: int) -> bool:
	return a < 0 or b < 0 or a == b or (_maybe[a * row + (b >> 5)] >> (b & 31)) & 1 == 1

## What the way from one stand to another costs: about its metres, more in the open.
func toll(from: int, to: int) -> float:
	return NEVER if from < 0 or to < 0 else _tolls[from * n + to]

## Stands within `r` metres of a point, on its floor or one it can see from.
func around(p: Vector3, r: float, from: float = 0.0) -> PackedInt32Array:
	var out: PackedInt32Array = []
	var most := r * r
	var least := from * from
	for i in range(_west.bsearch(p.x - r), _west.bsearch(p.x + r)):
		var d := _sorted[i] - p
		var l := d.x * d.x + d.z * d.z
		if l < most and l >= least and absf(d.y) < 6.0:
			out.append(_from_west[i])
	return out

## A list that is the same in every match: `make` puts it together the first time somebody asks for it by this name.
func once(name: String, make: Callable) -> PackedInt32Array:
	if not _once.has(name):
		_once[name] = make.call()
	return _once[name]

## Stands inside of a hill, a site or a zone. `s` is its place among the spots of the map.
func inside(s: int) -> PackedInt32Array:
	return _inside[s]

func _within(q: SlamSpot) -> PackedInt32Array:
	var l: PackedInt32Array = []
	for k in n:
		var p := at[k]
		if absf(p.x - q.x) < q.sx - 0.25 and absf(p.z - q.z) < q.sz - 0.25 and p.y > q.y - 0.55 and p.y < q.y + q.sy:
			l.append(k)
	if l.is_empty():
		l.append(stand(Vector3(q.x, q.y, q.z)))
	return l

## The stands one comes by on the way from one to another.
func trail(from: int, to: int) -> PackedInt32Array:
	var l: PackedInt32Array = []
	var k := from
	while k >= 0 and l.size() < 400:
		l.append(k)
		if k == to:
			break
		k = _hops.decode_s16((k * n + to) * 2)
	return l

## Where somebody on their way from `from` to `me` first comes in sight of `me`, or where they are if that is now.
func peek(me: int, from: int) -> int:
	var k := from
	var last := from
	for _i in 400:
		if k < 0:
			break
		if sees(me, k):
			return k
		last = k
		if k == me:
			break
		k = _hops.decode_s16((k * n + me) * 2)
	return last

func _kept(l: PackedByteArray, each: int, to: int, end: int, rounds: bool) -> PackedInt32Array:
	var out: PackedInt32Array = []
	var o := (((2 if rounds else 0) + end) * n + to) * each
	for i in each:
		var k := l.decode_s16((o + i) * 2)
		if k < 0:
			break
		out.append(k)
	return out

## Where the others come by on their way to a stand, from eight to thirty metres off. `end` is the end of the map they come from, `rounds` whether from where a round of Search and Destroy begins.
func approach(to: int, end: int, rounds: bool) -> PackedInt32Array:
	return _kept(_come, COME, to, end, rounds)

## Where those who look after a stand like to sit: a dozen stands from which one sees it and the ways to it without being seen much.
func corners(to: int, end: int, rounds: bool) -> PackedInt32Array:
	return _kept(_sit, SIT, to, end, rounds)

# ---- Ways ----

## Whether one can simply run from here to a point without leaving the floor.
func straight(a: Vector3, b: Vector3) -> bool:
	var dx := b.x - a.x
	var dz := b.z - a.z
	var steps := ceili(sqrt(dx * dx + dz * dz) / 0.3)
	var y := a.y
	for k in range(1, steps + 1):
		var c := _square(a.x + dx * k / steps, a.z + dz * k / steps)
		var ok := false
		for m in range(_first[c], _first[c + 1]):
			if absf(_spots[m * 3 + 1] - y) < 0.55:
				y = _spots[m * 3 + 1]
				ok = true
				break
		if not ok:
			return false
	return absf(y - b.y) < 0.1 or steps == 0

func _after(k: int, goal: int) -> int:
	var i := _next[goal * many + k]
	return -1 if i == 255 else _to[_go[k] + i]

## What to do next on the way from `a` to `b`, whose stand is `goal`.
func next(a: Vector3, b: Vector3, goal: int) -> Leg:
	var leg := Leg.new()
	leg.at = b
	leg.eye = b
	var here := near(a, true)
	if here < 0:
		return leg
	var end := _stands[goal]
	# What is left: from the stand one is at, and how far the place is from it on the way.
	leg.left = toll(_stand_of[here], goal)
	if here == end or Vector2(a.x - b.x, a.z - b.z).length_squared() < 9.0 and absf(a.y - b.y) < 0.6 and straight(a, Vector3(b.x, _floor(b), b.z)):
		leg.left = 0.0
		return leg
	if _after(here, goal) < 0:
		return leg
	var far := here
	for _k in 12:
		if far == end or Vector2(_spots[far * 3] - a.x, _spots[far * 3 + 2] - a.z).length_squared() >= 12.25:
			break
		far = _after(far, goal)
	leg.eye = _place(far)
	var best := -1
	var k := here
	for i in 14:
		if k == end:
			break
		var to := _after(k, goal)
		var p := _place(k)
		var q := _place(to)
		var up := q.y - p.y
		var away := Vector2(p.x - a.x, p.z - a.z).length()
		if up > STEP and up > Vector2(q.x - p.x, q.z - p.z).length() * 1.12:
			# First get to where the climb starts.
			if best >= 0 and away > 0.45:
				leg.at = p
				leg.how = WALK
			else:
				leg.at = q
				leg.how = CLIMB
				leg.from = p
			return leg
		# Down from a ledge right where it goes down, not slantwise into the post of a door.
		if up < -STEP and best >= 0 and away > 0.45:
			break
		# Every second place will do: they are half a metre apart.
		if i == 0 or up < -STEP or i & 1 == 1 or straight(a, q):
			if i & 1 == 0 or up < -STEP:
				best = to
		else:
			break
		if up < -STEP:
			break
		k = to
	if best >= 0:
		leg.at = _place(best)
		leg.how = WALK
	return leg

func _floor(p: Vector3) -> float:
	var k := near(p)
	return p.y if k < 0 else _spots[k * 3 + 1]

# ---- Looks and throws ----

func see(a: Vector3, b: Vector3) -> bool:
	return SlamWorld.sees(w, a.x, a.y, a.z, b.x, b.y, b.z)

## How far one can look that way, up to 40 metres.
func look_far(eye: Vector3, yaw: float) -> float:
	return minf(40.0, SlamWorld.cast(w, eye.x, eye.y, eye.z, -sin(yaw), 0.0, -cos(yaw), 40.0, SKIP).t)

## How to throw something from the hand at `from` so that it comes down on the floor at `to`: up, over, and nothing in between. The numbers are those of SlamFight.lob.
## Returns (yaw, pitch, seconds in the air), or Vector3.INF when there is no way through. `vx` and `vz` are what the legs add, which has to be taken off again.
func lob(from: Vector3, to: Vector3, vx: float, vz: float) -> Vector3:
	var guess := Vector2(to.x - from.x, to.z - from.z).length() / 14.0
	var x := to.x - vx * 0.4 * guess
	var z := to.z - vz * 0.4 * guess
	var d := Vector2(x - from.x, z - from.z).length()
	var yaw := atan2(-(x - from.x), -(z - from.z))
	if d < 3.0 or d > 32.0:
		return Vector3.INF
	var was := 0.0
	for i in 62:
		var a := -0.6 + i * 0.03
		var v := 18.5 * cos(a)
		var secs := d / v
		var rise := 18.5 * sin(a) + 1.5
		var now := from.y + rise * secs - 8.0 * secs * secs - to.y - 0.1
		if i == 0 or (was < 0.0) == (now < 0.0):
			was = now
			continue
		was = now
		var last := from
		var open := true
		for k in range(1, 6):
			var t := secs * k * 0.94 / 5.0
			var p := Vector3(from.x - sin(yaw) * v * t, from.y + rise * t - 8.0 * t * t, from.z - cos(yaw) * v * t)
			if not see(last, p):
				open = false
				break
			last = p
		if open:
			return Vector3(yaw, a - 0.12, secs)
	return Vector3.INF
