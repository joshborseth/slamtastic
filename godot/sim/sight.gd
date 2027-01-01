class_name SlamSight
extends SlamK
## `SlamWorld.sees`, for the rules that ask it many times in one step: the same answer for a fraction of the time. The original has no such file.
##
## `SlamWorld.cast` walks over its grid and looks for the nearest thing. Whether anything is in the way at all is known with the first thing that is,
## and a tree of boxes finds that sooner: a ray that misses a box misses everything in it. Godot itself tests the boxes, in 32 bits, so each is a little larger
## than what is in it, and can only ever say "perhaps". Whether a ray meets a solid is decided as in the original, by the numbers of SlamWorld.
## Whoever asks again with nearly the same ray passes on what was in the way the last time, and mostly that is the whole answer.
##
## The tree is made once for each world, by `prepare` (`Slam.start` does it; a client does it while it loads). Without it, and where the ground is uneven, `SlamWorld.sees` answers.

## What is in the way when nothing is.
const CLEAR: int = -1
## How much larger than its solids a box is, in metres. The numbers of 32 bits are good to a hundredth of that on any map.
const SLACK: float = 0.002
const BINS: int = 8

## The boxes in the order in which they are asked. After one that is hit comes what is in it; `past` says where to go on after one that is missed.
var boxes: Array[AABB] = []
var past: PackedInt32Array = []
## The solid in a box, or -1 when it holds other boxes.
var holds: PackedInt32Array = []

# ---- Making it ----

static var _making: Mutex = Mutex.new()

## Makes the tree of a world, when it has none yet. Takes about a tenth of a second.
static func prepare(w: SlamWorld) -> void:
	_making.lock()
	if not w.has_meta(&"sight"):
		w.set_meta(&"sight", _make(w))
	_making.unlock()

static func _make(w: SlamWorld) -> SlamSight:
	var s := SlamSight.new()
	var round_: Array[AABB] = []
	var walls: PackedInt32Array = []
	var pieces: PackedInt32Array = []
	for n in w.count:
		var hx := w._half_x[n]
		var hz := w._half_x[n] if w._kind[n] == 6 else w._half_z[n]
		if w._kind[n] == 5:
			var x := hx * absf(w._cos[n]) + hz * absf(w._sin[n])
			hz = hx * absf(w._sin[n]) + hz * absf(w._cos[n])
			hx = x
		round_.append(AABB(Vector3(w._mid_x[n] - hx, w._y0[n], w._mid_z[n] - hz), Vector3(hx * 2.0, w._y1[n] - w._y0[n], hz * 2.0)).grow(SLACK))
		if w._flags[n] & (THIN | CLIP) != 0:
			continue
		if w._flags[n] & SHOT != 0:
			pieces.append(n)
		else:
			walls.append(n)
	# Walls and floors first: they are large, and mostly it is one of them.
	for some: PackedInt32Array in [walls, pieces]:
		if not some.is_empty():
			s._add(some, round_)
	return s

func _add(some: PackedInt32Array, round_: Array[AABB]) -> void:
	var here := boxes.size()
	var all := round_[some[0]]
	var least := all.get_center()
	var most := least
	for n in some:
		all = all.merge(round_[n])
		var c := round_[n].get_center()
		least = least.min(c)
		most = most.max(c)
	boxes.append(all)
	past.append(0)
	holds.append(some[0] if some.size() == 1 else -1)
	if some.size() > 1:
		var two := _split(some, round_, least, most)
		_add(two[0], round_)
		_add(two[1], round_)
	past[here] = boxes.size()

## Cuts a lot in two where the two halves come out smallest. The larger one is first.
static func _split(some: PackedInt32Array, round_: Array[AABB], least: Vector3, most: Vector3) -> Array[PackedInt32Array]:
	var long := most - least
	if some.size() == 2 or long[long.max_axis_index()] < 0.0001:
		return [some.slice(0, some.size() / 2), some.slice(some.size() / 2)]
	var best := INF
	var cut := 0
	var of: PackedInt32Array = []
	var bins: Array[AABB] = []
	var many: PackedInt32Array = []
	for axis in 3:
		if long[axis] < 0.2 * long[long.max_axis_index()]:
			continue
		var k := BINS * 0.9999 / long[axis]
		var bins_: Array[AABB] = []
		bins_.resize(BINS)
		var many_: PackedInt32Array = []
		many_.resize(BINS)
		var of_: PackedInt32Array = []
		for n in some:
			var b := int((round_[n].get_center()[axis] - least[axis]) * k)
			of_.append(b)
			bins_[b] = round_[n] if many_[b] == 0 else bins_[b].merge(round_[n])
			many_[b] += 1
		for c in range(1, BINS):
			var cost := _cost(bins_, many_, 0, c) + _cost(bins_, many_, c, BINS)
			if cost < best:
				best = cost
				cut = c
				of = of_
				bins = bins_
				many = many_
	var a: PackedInt32Array = []
	var b: PackedInt32Array = []
	for i in some.size():
		if of[i] < cut:
			a.append(some[i])
		else:
			b.append(some[i])
	if _cost(bins, many, 0, cut) < _cost(bins, many, cut, BINS):
		return [b, a]
	return [a, b]

## How many rays meet these, times how many solids they then have to be asked about.
static func _cost(bins: Array[AABB], many: PackedInt32Array, from: int, to: int) -> float:
	var n := 0
	var all: AABB
	for b in range(from, to):
		if many[b] > 0:
			all = bins[b] if n == 0 else all.merge(bins[b])
			n += many[b]
	if n == 0:
		return 1e9
	return n * (all.size.x * all.size.y + all.size.y * all.size.z + all.size.z * all.size.x)

# ---- Asking it ----

## Whether nothing blocks the way between two points.
static func sees(w: SlamWorld, ax: float, ay: float, az: float, bx: float, by: float, bz: float) -> bool:
	return blocker(w, ax, ay, az, bx, by, bz, CLEAR, CLEAR) == CLEAR

## What is in the way between two points: the number of a solid, or CLEAR. Of several any one may be told. `first` and `second` are solids to try before all others, or CLEAR.
static func blocker(w: SlamWorld, ax: float, ay: float, az: float, bx: float, by: float, bz: float, first: int, second: int) -> int:
	var dx := bx - ax
	var dy := by - ay
	var dz := bz - az
	var d := sqrt(dx * dx + dy * dy + dz * dz)
	if d < 0.01:
		return CLEAR
	dx /= d
	dy /= d
	dz /= d
	# `SlamWorld._over_one`.
	var ix := 1.0 / (0.000001 if absf(dx) < 0.000001 else dx)
	var iy := 1.0 / (0.000001 if absf(dy) < 0.000001 else dy)
	var iz := 1.0 / (0.000001 if absf(dz) < 0.000001 else dz)
	if first >= 0 and _meets(w, first, ax, ay, az, dx, dy, dz, ix, iy, iz, d):
		return first
	if second >= 0 and second != first and _meets(w, second, ax, ay, az, dx, dy, dz, ix, iy, iz, d):
		return second
	if w.gnx != 0 or not w.has_meta(&"sight"):
		var h := w._cast(ax, ay, az, dx, dy, dz, d, THIN | CLIP)
		# The ground has a number that is no solid's.
		return CLEAR if h.hit == 0 else (h.brush if h.brush < w.count else w.count)
	var s: SlamSight = w.get_meta(&"sight")
	var boxes_ := s.boxes
	var past_ := s.past
	var holds_ := s.holds
	var from := Vector3(ax, ay, az)
	var to := Vector3(bx, by, bz)
	var i := 0
	var n := boxes_.size()
	while i < n:
		if boxes_[i].intersects_segment(from, to) == null:
			i = past_[i]
			continue
		var k := holds_[i]
		if k >= 0 and _meets(w, k, ax, ay, az, dx, dy, dz, ix, iy, iz, d):
			return k
		i += 1
	return CLEAR

## Whether the ray meets solid `n` within `most`, as `SlamWorld._strike` has it. What a ray begins in it does not meet.
static func _meets(w: SlamWorld, n: int, ox: float, oy: float, oz: float, dx: float, dy: float, dz: float, ix: float, iy: float, iz: float, most: float) -> bool:
	if n >= w.count:
		return false
	var b := w._solids[n]
	if b.kind == 0:
		var ax := (b.x0 - ox) * ix
		var bx := (b.x1 - ox) * ix
		if ax > bx:
			var t := ax
			ax = bx
			bx = t
		var ay := (b.y0 - oy) * iy
		var by := (b.y1 - oy) * iy
		if ay > by:
			var t := ay
			ay = by
			by = t
		if ay > ax:
			ax = ay
		if by < bx:
			bx = by
		var az := (b.z0 - oz) * iz
		var bz := (b.z1 - oz) * iz
		if az > bz:
			var t := az
			az = bz
			bz = t
		if az > ax:
			ax = az
		if bz < bx:
			bx = bz
		return ax >= 0.0 and ax <= most and ax <= bx
	var h := SlamHit.new()
	h.t = most
	w._strike(n, ox, oy, oz, dx, dy, dz, ix, iy, iz, THIN | CLIP, h)
	return h.hit == 1
