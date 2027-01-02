class_name SlamWorld
extends SlamK
## A map as the rules know it: solids and uneven ground, and a grid that says what is near. core/world.blood.
##
## It is built once, by `pack`, and nobody changes it afterwards: several matches, and several threads, can share one.
## The grid and the order of what is in it are the original's, word for word, because the first of two solids at the same place wins.
## Every solid is there twice: as a `SlamBrush` for `solid(i)`, and field by field in flat arrays, which GDScript reads several times faster.
## The functions that run thousands of times a second work on those, and have their `lo`, `hi` and `over` written out.

const WIDE: float = 0.34
const FAR: float = 400.0
## The steepest ground one can walk up, as rise over run. About 48 degrees.
const STEEP: float = 1.11
## What a ray says it hit when that was the ground, and when it was nothing.
const ON_GROUND: int = 65534
const ON_NOTHING: int = 65535
## No ground here.
const PIT: float = -1000.0
## The list of a square starts with what only rays meet, then comes everything else in it, and then what is this near to it,
## so a body only asks the square under its middle.
const NEAR: float = 0.85
## Not in the original: each square also has a list for every metre of height, up to this many. A ray that stays within one metre while it crosses a square, as most do,
## only looks at what reaches into that. The order is the same, so the answer is too.
const BANDS: int = 8

var count: int = 0
var water: float = -10000.0
## Whoever gets below this has left the map.
var bottom: float = -5.5

var x0: float = 0.0
var z0: float = 0.0
var size: float = 1.0
var nx: int = 0
var nz: int = 0
## The squares of the ground: its first corner, how wide one is, and how many corners there are. 0 where a map has none.
var gx: float = 0.0
var gz: float = 0.0
var step: float = 1.0
var gnx: int = 0
var gnz: int = 0

var _solids: Array[SlamBrush] = []
var _land: PackedFloat32Array = []
## For each square of the grid, and one more for what is outside: where its list starts, where what is in it ends and what is near begins, where it ends, and where what stops bodies begins.
var _from: PackedInt32Array = []
var _inside: PackedInt32Array = []
var _end: PackedInt32Array = []
var _bodies: PackedInt32Array = []
var _items: PackedInt32Array = []
## How high the ground gets in each square.
var _top: PackedFloat64Array = []
## What `near` answers for each square, cut out once.
var _near: Array[PackedInt32Array] = []
## Of those the turned and round ones, and the ramps: few squares have any, and `SlamMove` asks for them alone.
var _near_turned: Array[PackedInt32Array] = []
var _near_ramps: Array[PackedInt32Array] = []

## What of `_items` rays can meet, metre by metre: band `k` of square `c` goes from `_band[c * BANDS + k]` to the next number.
var _band: PackedInt32Array = []
var _band_items: PackedInt32Array = []

# The solids again, field by field. `mid` and `half` are of their plan; for a cylinder `half_x` is its radius.
var _x0: PackedFloat64Array = []
var _y0: PackedFloat64Array = []
var _z0: PackedFloat64Array = []
var _x1: PackedFloat64Array = []
var _y1: PackedFloat64Array = []
var _z1: PackedFloat64Array = []
var _kind: PackedInt32Array = []
var _flags: PackedInt32Array = []
var _sin: PackedFloat64Array = []
var _cos: PackedFloat64Array = []
var _mid_x: PackedFloat64Array = []
var _mid_z: PackedFloat64Array = []
var _half_x: PackedFloat64Array = []
var _half_z: PackedFloat64Array = []

func solid(i: int) -> SlamBrush:
	return _solids[i]

## Numbers of the solids a body with its middle at (x, z) could touch. Everybody gets the same list: only read it.
func near(x: float, z: float) -> PackedInt32Array:
	return _near[square(x, z)]

## The square of the grid (x, z) lies in. The last one is everything outside.
func square(x: float, z: float) -> int:
	var i := (x - x0) / size
	var j := (z - z0) / size
	if i >= 0.0 and j >= 0.0 and i < nx and j < nz:
		return int(j) * nx + int(i)
	return nx * nz

## The turned and round ones among `near(x, z)`, in the same order, and the ramps.
func near_turned(x: float, z: float) -> PackedInt32Array:
	return _near_turned[square(x, z)]

func near_ramps(x: float, z: float) -> PackedInt32Array:
	return _near_ramps[square(x, z)]

# ---- Packing ----

## Cuts a number to the 32 bits it has in the original.
static func _f32(x: float) -> float:
	return PackedFloat32Array([x])[0]

# Where a solid ends exactly at the reach of a square, the last bit of a 32-bit number decides whether it is in its list. So the next two work
# with vectors: their parts are numbers of 32 bits, as in the original, and x and z go side by side.

## Whether a solid comes within `far` of a rectangle on the plan.
static func _touches(b: SlamBrush, x0: float, z0: float, x1: float, z1: float, far: float) -> bool:
	var from := Vector2(b.x0, b.z0)
	var to := Vector2(b.x1, b.z1)
	var h := (to - from) * 0.5
	var c := (Vector2(x0, z0) + Vector2(x1, z1)) * 0.5 - (from + to) * 0.5
	var r := (Vector2(x1, z1) - Vector2(x0, z0)) * 0.5 + Vector2(far, far)
	if b.kind == 6:
		var q := c.abs() - r
		q = Vector2(hi(q.x, 0.0), hi(q.y, 0.0))
		q *= q
		return _f32(q.x + q.y) < _f32(h.x * h.x)
	var off := c.abs()
	if b.kind != 5:
		var most := r + h
		return off.x < most.x and off.y < most.y
	var sc := Vector2(b.sin, b.cos).abs()
	var cs := Vector2(sc.y, sc.x)
	var wide := r + Vector2(h.x, h.x) * cs + Vector2(h.y, h.y) * sc
	var long := h + Vector2(r.x, r.x) * cs + Vector2(r.y, r.y) * sc
	var turned := (Vector2(c.x, c.x) * Vector2(b.cos, b.sin) + Vector2(c.y, c.y) * Vector2(0.0 - b.sin, b.cos)).abs()
	return off.x < wide.x and off.y < wide.y and turned.x < long.x and turned.y < long.y

## The squares of the grid a solid could be near to: first and last along x, then along z. None when it is all outside.
static func _span(b: SlamBrush, x0: float, z0: float, size: float, nx: int, nz: int) -> Array[int]:
	var from := Vector2(b.x0, b.z0)
	var to := Vector2(b.x1, b.z1)
	var m := (from + to) * 0.5
	var h := (to - from) * 0.5
	var e := h
	if b.kind == 5:
		e = Vector2(h.x, h.x) * Vector2(b.cos, b.sin).abs() + Vector2(h.y, h.y) * Vector2(b.sin, b.cos).abs()
	elif b.kind == 6:
		e = Vector2(h.x, h.x)
	e += Vector2(NEAR, NEAR)
	var start := Vector2(x0, z0)
	var end := start + Vector2(nx, nz) * size
	var least := m - e
	var most := m + e
	if most.x < x0 or most.y < z0 or least.x > end.x or least.y > end.y:
		return [0, -1, 0, -1]
	least = (least - start) / size
	most = (most - start) / size
	return [int(cap(least.x, 0.0, nx - 1.0)), int(cap(most.x, 0.0, nx - 1.0)), int(cap(least.y, 0.0, nz - 1.0)), int(cap(most.y, 0.0, nz - 1.0))]

## Builds the world of a map. `area` holds the fields of the original's `Area`: where play goes on (`x0`, `z0`, `x1`, `z1`),
## the squares of its ground (`gx`, `gz`, `step`, and `gnx` by `gnz` corners; leave them out where there is none), and how high the `water` stands.
static func pack(solids: Array[SlamBrush], heights: PackedFloat32Array, area: Dictionary) -> SlamWorld:
	var w := SlamWorld.new()
	var has_land := heights.size() > 0
	w.gx = _f32(area.get("gx", 0.0))
	w.gz = _f32(area.get("gz", 0.0))
	w.step = _f32(area.get("step", 1.0))
	w.water = _f32(area.get("water", -10000.0))
	var gnx: int = area.get("gnx", 0)
	var gnz: int = area.get("gnz", 0)
	var x0 := _f32(area.x0) - 4.0
	var z0 := _f32(area.z0) - 4.0
	var x1 := _f32(area.x1) + 4.0
	var z1 := _f32(area.z1) + 4.0
	if has_land:
		x0 = lo(x0, w.gx)
		z0 = lo(z0, w.gz)
		x1 = hi(x1, w.gx + w.step * (gnx - 1))
		z1 = hi(z1, w.gz + w.step * (gnz - 1))
	x0 = _f32(x0)
	z0 = _f32(z0)
	var size := _f32(hi(2.0, _f32(hi(_f32(x1 - x0), _f32(z1 - z0)) / 120.0)))
	var nx := ceili(_f32(_f32(x1 - x0) / size))
	var nz := ceili(_f32(_f32(z1 - z0) / size))
	var end_x := x0 + size * nx
	var end_z := z0 + size * nz
	var outer := nx * nz
	w.count = solids.size()
	w.x0 = x0
	w.z0 = z0
	w.size = size
	w.nx = nx
	w.nz = nz
	w.gnx = gnx if has_land else 0
	w.gnz = gnz if has_land else 0
	w._land = heights
	for h in heights:
		if h - 3.0 < w.bottom:
			w.bottom = h - 3.0

	for s in solids:
		w._add(_turned(s))

	# A square's list starts with what lies in it, for rays. What is only near to it follows, for bodies.
	# Three lists for each square: what only rays meet, what is in it, and what is beside it.
	var shots: Array[PackedInt32Array] = []
	var inside: Array[PackedInt32Array] = []
	var beside: Array[PackedInt32Array] = []
	shots.resize(outer + 1)
	inside.resize(outer + 1)
	beside.resize(outer + 1)
	for n in w.count:
		var b := w._solids[n]
		var shot := b.flags & SHOT != 0
		# How far from a square a solid still matters to it.
		var reach := 0.01 if shot else NEAR
		var at := _span(b, x0, z0, size, nx, nz)
		for j in range(at[2], at[3] + 1):
			for i in range(at[0], at[1] + 1):
				var x := x0 + i * size
				var z := z0 + j * size
				if not _touches(b, x, z, x + size, z + size, reach):
					continue
				var c := j * nx + i
				if shot:
					shots[c].append(n)
				elif _touches(b, x, z, x + size, z + size, 0.01):
					inside[c].append(n)
				else:
					beside[c].append(n)
		if _beyond(b, x0, z0, end_x, end_z):
			if shot:
				shots[outer].append(n)
			else:
				inside[outer].append(n)
	for c in outer + 1:
		w._from.append(w._items.size())
		w._items.append_array(shots[c])
		w._bodies.append(w._items.size())
		w._items.append_array(inside[c])
		w._inside.append(w._items.size())
		w._items.append_array(beside[c])
		w._end.append(w._items.size())
		w._near.append(w._items.slice(w._bodies[c], w._end[c]))
		var turned: PackedInt32Array = []
		var ramps: PackedInt32Array = []
		for n in w._near[c]:
			if w._kind[n] >= 5:
				turned.append(n)
			elif w._kind[n] > 0:
				ramps.append(n)
		w._near_turned.append(turned)
		w._near_ramps.append(ramps)

	for c in outer:
		for k in BANDS:
			w._band.append(w._band_items.size())
			for q in range(w._from[c], w._inside[c]):
				var n := w._items[q]
				if w._y0[n] < k + 1.0 and w._y1[n] > k:
					w._band_items.append(n)
	w._band.append(w._band_items.size())

	# How high the ground gets in each square, so a ray above it can pass on.
	for j in nz:
		for i in nx:
			var top := PIT
			if has_land:
				var u0 := int(cap(floorf((x0 + i * size - w.gx) / w.step), 0.0, gnx - 1))
				var u1 := int(cap(ceilf((x0 + (i + 1) * size - w.gx) / w.step), 0.0, gnx - 1))
				var v0 := int(cap(floorf((z0 + j * size - w.gz) / w.step), 0.0, gnz - 1))
				var v1 := int(cap(ceilf((z0 + (j + 1) * size - w.gz) / w.step), 0.0, gnz - 1))
				for v in range(v0, v1 + 1):
					for u in range(u0, u1 + 1):
						if heights[v * gnx + u] > top:
							top = heights[v * gnx + u]
			w._top.append(top)
	return w

## Takes in one more solid, as an object and field by field.
func _add(b: SlamBrush) -> void:
	_solids.append(b)
	_x0.append(b.x0)
	_y0.append(b.y0)
	_z0.append(b.z0)
	_x1.append(b.x1)
	_y1.append(b.y1)
	_z1.append(b.z1)
	_kind.append(b.kind)
	_flags.append(b.flags)
	_sin.append(b.sin)
	_cos.append(b.cos)
	_mid_x.append((b.x0 + b.x1) * 0.5)
	_mid_z.append((b.z0 + b.z1) * 0.5)
	_half_x.append((b.x1 - b.x0) * 0.5)
	_half_z.append((b.z1 - b.z0) * 0.5)

## The same solid with the sine and cosine of its turn filled in.
static func _turned(b: SlamBrush) -> SlamBrush:
	var r := b.clone()
	r.x0 = _f32(b.x0)
	r.y0 = _f32(b.y0)
	r.z0 = _f32(b.z0)
	r.x1 = _f32(b.x1)
	r.y1 = _f32(b.y1)
	r.z1 = _f32(b.z1)
	r.yaw = _f32(b.yaw)
	r.sin = _f32(sin(r.yaw)) if b.kind == 5 else 0.0
	r.cos = _f32(cos(r.yaw)) if b.kind == 5 else 1.0
	return r

## Whether a solid sticks out of the grid, or comes near to its edge.
static func _beyond(b: SlamBrush, x0: float, z0: float, x1: float, z1: float) -> bool:
	var mx := (b.x0 + b.x1) * 0.5
	var mz := (b.z0 + b.z1) * 0.5
	var r := NEAR + (len2(b.x1 - b.x0, b.z1 - b.z0) * 0.5 if b.kind == 5 else 0.0)
	var ex := r + (0.0 if b.kind == 5 else (b.x1 - b.x0) * 0.5)
	var ez := r + (0.0 if b.kind == 5 else ((b.x1 - b.x0) * 0.5 if b.kind == 6 else (b.z1 - b.z0) * 0.5))
	return mx - ex < x0 or mz - ez < z0 or mx + ex > x1 or mz + ez > z1

# ---- Ground ----

## How high the ground is at (x, z), or -1000 where there is none. Every square is two triangles that meet
## on the line from its corner at high x to its corner at high z.
func land_at(x: float, z: float) -> float:
	if gnx == 0:
		return PIT
	var fx := (x - gx) / step
	var fz := (z - gz) / step
	if not (fx >= 0.0 and fz >= 0.0 and fx < gnx - 1 and fz < gnz - 1):
		return PIT
	var i := int(fx)
	var j := int(fz)
	var u := fx - i
	var v := fz - j
	var o := j * gnx + i
	var b := _land[o + 1]
	var c := _land[o + gnx]
	var y: float
	if u + v < 1.0:
		var a := _land[o]
		y = a + (b - a) * u + (c - a) * v
	else:
		var d := _land[o + gnx + 1]
		y = d + (c - d) * (1.0 - u) + (b - d) * (1.0 - v)
	return y if y == y else PIT

## How the ground rises toward +x and +z at (x, z).
func lean_at(x: float, z: float) -> Vector2:
	if gnx == 0:
		return Vector2.ZERO
	var fx := (x - gx) / step
	var fz := (z - gz) / step
	if not (fx >= 0.0 and fz >= 0.0 and fx < gnx - 1 and fz < gnz - 1):
		return Vector2.ZERO
	var i := int(fx)
	var j := int(fz)
	var o := j * gnx + i
	var b := _land[o + 1]
	var c := _land[o + gnx]
	var lx: float
	var lz: float
	if fx - i + fz - j < 1.0:
		var a := _land[o]
		lx = (b - a) / step
		lz = (c - a) / step
	else:
		var d := _land[o + gnx + 1]
		lx = (d - c) / step
		lz = (d - b) / step
	return Vector2(lx, lz) if lx == lx and lz == lz else Vector2.ZERO

## Follows a ray over the ground from `from` to `to`, square by square, and returns where it goes in, or FAR times two.
## The ray is Blood's `r: Ray`, number by number.
func strike_land(ox: float, oy: float, oz: float, dx: float, dy: float, dz: float, from: float, to: float) -> float:
	var none := FAR * 2.0
	var ix := _over_one(dx)
	var iz := _over_one(dz)
	var last := oy + dy * from - land_at(ox + dx * from, oz + dz * from)
	# A ray that starts right on the ground is above it.
	if last < 0.0 and last > -0.02:
		last = 0.0
	var t := from
	var sx := 1.0 if dx > 0.0 else 0.0
	var sz := 1.0 if dz > 0.0 else 0.0
	var sum := dx + dz
	for n in 400:
		# The next line between two triangles: along x, along z, or across a square.
		var m := t + 0.0005
		var fx := (ox + dx * m - gx) / step
		var fz := (oz + dz * m - gz) / step
		var next := to
		if absf(dx) > 0.00001:
			next = minf(next, (gx + (floorf(fx) + sx) * step - ox) * ix)
		if absf(dz) > 0.00001:
			next = minf(next, (gz + (floorf(fz) + sz) * step - oz) * iz)
		if absf(sum) > 0.00001:
			var across := floorf(fx + fz) + (1.0 if sum > 0.0 else 0.0)
			next = minf(next, (across * step + gx + gz - ox - oz) / sum)
		if next < m:
			next = minf(m, to)
		var now := oy + dy * next - land_at(ox + dx * next, oz + dz * next)
		if last >= 0.0 and now < 0.0 and now > -400.0 and last < 400.0:
			return t + (next - t) * last / (last - now)
		if next >= to:
			return none
		last = now
		t = next
	return none

# ---- Bodies ----

## Where (x, z) is for a turned box, seen from its middle along its own sides.
static func within_turn(b: SlamBrush, x: float, z: float) -> Vector2:
	var dx := x - (b.x0 + b.x1) * 0.5
	var dz := z - (b.z0 + b.z1) * 0.5
	return Vector2(dx * b.cos - dz * b.sin, dx * b.sin + dz * b.cos)

## How high the solid is above (x, z).
static func top_at(b: SlamBrush, x: float, z: float) -> float:
	var rise := b.y1 - b.y0
	match b.kind:
		1: return b.y0 + rise * clampf((x - b.x0) / (b.x1 - b.x0), 0.0, 1.0)
		2: return b.y0 + rise * clampf((b.x1 - x) / (b.x1 - b.x0), 0.0, 1.0)
		3: return b.y0 + rise * clampf((z - b.z0) / (b.z1 - b.z0), 0.0, 1.0)
		4: return b.y0 + rise * clampf((b.z1 - z) / (b.z1 - b.z0), 0.0, 1.0)
	return b.y1

## Whether a body with its middle at (x, z) is over, in or under the solid.
static func over(b: SlamBrush, x: float, z: float) -> bool:
	if b.kind < 5:
		return x + WIDE > b.x0 and x - WIDE < b.x1 and z + WIDE > b.z0 and z - WIDE < b.z1
	var half := (b.x1 - b.x0) * 0.5
	var dx := x - (b.x0 + b.x1) * 0.5
	var dz := z - (b.z0 + b.z1) * 0.5
	if b.kind == 6:
		return dx * dx + dz * dz < (half + WIDE) * (half + WIDE)
	return absf(dx * b.cos - dz * b.sin) < half + WIDE and absf(dx * b.sin + dz * b.cos) < (b.z1 - b.z0) * 0.5 + WIDE

## Which side of a solid a body at (x, z) is on: how far off that side it is, less than nothing when inside, and the way the side faces.
static func side_of(b: SlamBrush, x: float, z: float) -> Vector3:
	var half := (b.x1 - b.x0) * 0.5
	var dx := x - (b.x0 + b.x1) * 0.5
	var dz := z - (b.z0 + b.z1) * 0.5
	var lx := dx * b.cos - dz * b.sin
	var lz := dx * b.sin + dz * b.cos
	if b.kind == 6:
		var d := len2(lx, lz)
		if d < 0.001:
			return Vector3(0.0 - half - WIDE, 1.0, 0.0)
		return Vector3(d - half - WIDE, lx / d, lz / d)
	var off_x := absf(lx) - half - WIDE
	var off_z := absf(lz) - (b.z1 - b.z0) * 0.5 - WIDE
	if off_x > off_z:
		var s := -1.0 if lx < 0.0 else 1.0
		return Vector3(off_x, s * b.cos, 0.0 - s * b.sin)
	var s := -1.0 if lz < 0.0 else 1.0
	return Vector3(off_z, s * b.sin, s * b.cos)

## `over` and `top_at` of solid `i` in one, for the loops that ask for both: the top above (x, z), or PIT - 1 where the body is not over it.
func lid(i: int, x: float, z: float) -> float:
	var kind := _kind[i]
	if kind < 5:
		if x + WIDE > _x0[i] and x - WIDE < _x1[i] and z + WIDE > _z0[i] and z - WIDE < _z1[i]:
			if kind == 0:
				return _y1[i]
			return top_at(_solids[i], x, z)
		return PIT - 1.0
	var dx := x - _mid_x[i]
	var dz := z - _mid_z[i]
	var half := _half_x[i] + WIDE
	if kind == 6:
		return _y1[i] if dx * dx + dz * dz < half * half else PIT - 1.0
	if absf(dx * _cos[i] - dz * _sin[i]) < half and absf(dx * _sin[i] + dz * _cos[i]) < _half_z[i] + WIDE:
		return _y1[i]
	return PIT - 1.0

## Whether a body of height `h` fits with its feet at (x, y, z).
static func fits(w: SlamWorld, x: float, y: float, z: float, h: float) -> bool:
	return w._fits(x, y, z, h)

func _fits(x: float, y: float, z: float, h: float) -> bool:
	if gnx != 0 and y < land_at(x, z) - 0.03:
		return false
	# Crates of 1.2 m under ceilings at 3 m leave just the 1.8 m one needs. In 32 bits the sum comes out even, in 64 it is a hair too much: so a hair is let go.
	var crown := y + h - 0.000001
	for i in near(x, z):
		if crown > _y0[i] and y < _y1[i] - 0.002 and y < lid(i, x, z) - 0.002:
			return false
	return true

# ---- Rays ----

static func _over_one(d: float) -> float:
	return 1.0 / (0.000001 if absf(d) < 0.000001 else d)

## Shortens `best` if the ray meets solid `i` before that. The ray is Blood's `r: Ray`, number by number.
func _strike(i: int, ox: float, oy: float, oz: float, dx: float, dy: float, dz: float, ix: float, iy: float, iz: float, skip: int, best: SlamHit) -> void:
	var kind := _kind[i]
	if kind == 6:
		_strike_round(i, ox, oy, oz, dx, dy, dz, iy, skip, best)
		return
	var x0 := _x0[i]
	var x1 := _x1[i]
	var z0 := _z0[i]
	var z1 := _z1[i]
	var qox := ox
	var qoz := oz
	var qix := ix
	var qiz := iz
	if kind == 5:
		# For a turned box the ray turns the other way.
		var c := _cos[i]
		var s := _sin[i]
		var mx := ox - _mid_x[i]
		var mz := oz - _mid_z[i]
		qox = mx * c - mz * s
		qoz = mx * s + mz * c
		qix = _over_one(dx * c - dz * s)
		qiz = _over_one(dx * s + dz * c)
		x1 = _half_x[i]
		z1 = _half_z[i]
		x0 = 0.0 - x1
		z0 = 0.0 - z1
	var ax := (x0 - qox) * qix
	var bx := (x1 - qox) * qix
	var ay := (_y0[i] - oy) * iy
	var by := (_y1[i] - oy) * iy
	var az := (z0 - qoz) * qiz
	var bz := (z1 - qoz) * qiz
	var tx := minf(ax, bx)
	var ty := minf(ay, by)
	var tz := minf(az, bz)
	var near := maxf(maxf(tx, ty), tz)
	var far := minf(minf(maxf(ax, bx), maxf(ay, by)), maxf(az, bz))
	if near > far or far < 0.0 or near > best.t or _flags[i] & skip != 0:
		return
	if kind != 0 and kind != 5:
		# A ramp is its box, cut by the slope. Height above the slope is linear along the ray.
		var run_x := x1 - x0
		var run_z := z1 - z0
		var rise := _y1[i] - _y0[i]
		var sx := rise / run_x if kind == 1 else (0.0 - rise / run_x if kind == 2 else 0.0)
		var sz := rise / run_z if kind == 3 else (0.0 - rise / run_z if kind == 4 else 0.0)
		var bx0 := x1 if kind == 2 else x0
		var bz0 := z1 if kind == 4 else z0
		var above := oy - _y0[i] - (ox - bx0) * sx - (oz - bz0) * sz
		var rate := dy - dx * sx - dz * sz
		var enter := maxf(near, 0.0)
		if above + rate * enter > 0.0:
			if rate >= 0.0:
				return
			var t := above / (0.0 - rate)
			if t > far or t > best.t:
				return
			var l := sqrt(1.0 + sx * sx + sz * sz)
			best.t = t
			best.nx = 0.0 - sx / l
			best.ny = 1.0 / l
			best.nz = 0.0 - sz / l
			best.brush = i
			best.hit = 1
			return
	if near < 0.0:
		return
	var nx := 0.0
	var ny := 0.0
	var nz := 0.0
	if near == tx:
		nx = -1.0 if qix > 0.0 else 1.0
	elif near == ty:
		ny = -1.0 if iy > 0.0 else 1.0
	else:
		nz = -1.0 if qiz > 0.0 else 1.0
	best.t = near
	best.nx = nx * _cos[i] + nz * _sin[i]
	best.ny = ny
	best.nz = nz * _cos[i] - nx * _sin[i]
	best.brush = i
	best.hit = 1

func _strike_round(i: int, ox: float, oy: float, oz: float, dx: float, dy: float, dz: float, iy: float, skip: int, best: SlamHit) -> void:
	var rad := _half_x[i]
	var fx := ox - _mid_x[i]
	var fz := oz - _mid_z[i]
	var a := dx * dx + dz * dz
	var c := fx * fx + fz * fz - rad * rad
	var ay := (_y0[i] - oy) * iy
	var by := (_y1[i] - oy) * iy
	var ty := minf(ay, by)
	var in_r := 0.0 - FAR
	var out_r := FAR * 2.0
	if a < 0.0000001:
		if c > 0.0:
			return
	else:
		var k := fx * dx + fz * dz
		var d := k * k - a * c
		if d < 0.0:
			return
		var s := sqrt(d)
		in_r = (0.0 - k - s) / a
		out_r = (0.0 - k + s) / a
	var near := maxf(in_r, ty)
	if near > minf(out_r, maxf(ay, by)) or near < 0.0 or near > best.t or _flags[i] & skip != 0:
		return
	best.t = near
	best.brush = i
	best.hit = 1
	if near == in_r:
		best.nx = (fx + dx * near) / rad
		best.ny = 0.0
		best.nz = (fz + dz * near) / rad
	else:
		best.nx = 0.0
		best.ny = -1.0 if iy > 0.0 else 1.0
		best.nz = 0.0

## The nearest thing along a ray. `skip` holds the flags of solids to ignore. The answer is a new record every time, yours to keep.
static func cast(w: SlamWorld, ox: float, oy: float, oz: float, dx: float, dy: float, dz: float, most: float, skip: int) -> SlamHit:
	return w._cast(ox, oy, oz, dx, dy, dz, most, skip)

func _cast(ox: float, oy: float, oz: float, dx: float, dy: float, dz: float, most: float, skip: int) -> SlamHit:
	var best := SlamHit.new()
	best.t = most
	best.brush = ON_NOTHING
	# `best.t`, kept at hand.
	var best_t := most
	var ix := _over_one(dx)
	var iy := _over_one(dy)
	var iz := _over_one(dz)
	var ax := (x0 - ox) * ix
	var bx := (x0 + size * nx - ox) * ix
	var az := (z0 - oz) * iz
	var bz := (z0 + size * nz - oz) * iz
	var enter := maxf(maxf(minf(ax, bx), minf(az, bz)), 0.0)
	var leave := minf(minf(maxf(ax, bx), maxf(az, bz)), most)
	if enter < leave:
		var i := int(clampf((ox + dx * enter - x0) / size, 0.0, nx - 1.0))
		var j := int(clampf((oz + dz * enter - z0) / size, 0.0, nz - 1.0))
		var si := 1 if dx > 0.0 else -1
		var sj := 1 if dz > 0.0 else -1
		var tx := (x0 + (i + 1 if dx > 0.0 else i) * size - ox) * ix
		var tz := (z0 + (j + 1 if dz > 0.0 else j) * size - oz) * iz
		if absf(dx) < 0.000001:
			tx = FAR * 9.0
		if absf(dz) < 0.000001:
			tz = FAR * 9.0
		var t := enter
		while true:
			var c := j * nx + i
			# Most of what stands in a square is above or below the ray while it crosses.
			var out := minf(minf(tx, tz), leave)
			var ya := oy + dy * t
			var yb := oy + dy * out
			var low := minf(ya, yb) - 0.01
			var high := maxf(ya, yb) + 0.01
			var list := _items
			var q0 := _from[c]
			var q1 := _inside[c]
			var band := floori(low)
			if band >= 0 and band < BANDS and high < band + 1:
				list = _band_items
				q0 = _band[c * BANDS + band]
				q1 = _band[c * BANDS + band + 1]
			for q in range(q0, q1):
				var n := list[q]
				if _y0[n] >= high or _y1[n] <= low or _flags[n] & skip != 0:
					continue
				var kind := _kind[n]
				if kind < 5:
					# What `_strike` begins with, written out: most are missed.
					var ex := (_x0[n] - ox) * ix
					var fx := (_x1[n] - ox) * ix
					var ey := (_y0[n] - oy) * iy
					var fy := (_y1[n] - oy) * iy
					var ez := (_z0[n] - oz) * iz
					var fz := (_z1[n] - oz) * iz
					var in_x := minf(ex, fx)
					var in_y := minf(ey, fy)
					var first := maxf(maxf(in_x, in_y), minf(ez, fz))
					if first > best_t or first > minf(minf(maxf(ex, fx), maxf(ey, fy)), maxf(ez, fz)):
						continue
					if kind == 0:
						# And for a plain box what it ends with. One that has the eye inside, or is behind it, stops nothing.
						if first < 0.0:
							continue
						best_t = first
						best.t = first
						best.nx = 0.0
						best.ny = 0.0
						best.nz = 0.0
						if first == in_x:
							best.nx = -1.0 if ix > 0.0 else 1.0
						elif first == in_y:
							best.ny = -1.0 if iy > 0.0 else 1.0
						else:
							best.nz = -1.0 if iz > 0.0 else 1.0
						best.brush = n
						best.hit = 1
						continue
				_strike(n, ox, oy, oz, dx, dy, dz, ix, iy, iz, skip, best)
				best_t = best.t
			out = minf(out, best_t)
			if out > t and minf(ya, oy + dy * out) < _top[c]:
				var g := strike_land(ox, oy, oz, dx, dy, dz, t, out)
				if g <= best_t:
					var lean := lean_at(ox + dx * g, oz + dz * g)
					var l := sqrt(1.0 + lean.x * lean.x + lean.y * lean.y)
					best.t = g
					best.nx = 0.0 - lean.x / l
					best.ny = 1.0 / l
					best.nz = 0.0 - lean.y / l
					best.brush = ON_GROUND
					best.hit = 1
					best_t = g
			if best_t <= out or out >= leave:
				break
			t = out
			if tx < tz:
				i += si
				tx += size * absf(ix)
			else:
				j += sj
				tz += size * absf(iz)
			if i < 0 or j < 0 or i >= nx or j >= nz:
				break
	if enter > 0.0 or leave < most and best_t > leave:
		var o := nx * nz
		for q in range(_from[o], _inside[o]):
			_strike(_items[q], ox, oy, oz, dx, dy, dz, ix, iy, iz, skip, best)
	return best

## Whether nothing blocks the way between two points.
static func sees(w: SlamWorld, ax: float, ay: float, az: float, bx: float, by: float, bz: float) -> bool:
	var dx := bx - ax
	var dy := by - ay
	var dz := bz - az
	var d := sqrt(dx * dx + dy * dy + dz * dz)
	if d < 0.01:
		return true
	return w._cast(ax, ay, az, dx / d, dy / d, dz / d, d, THIN | CLIP).hit == 0

## Moves something round and small that bounces and rolls, one step. `f` is where it is and how it moves. Returns how hard it hit, or 0.
static func bounce(w: SlamWorld, f: SlamFlight, r: float, keep: float) -> float:
	var hard := _flight(w, f, r, keep)
	# What rolls lies on the floor with its underside, not with its middle.
	var under := w._cast(f.x, f.y, f.z, 0.0, -1.0, 0.0, r, CLIP)
	if under.hit == 1:
		f.y += r - under.t
	return hard

static func _flight(w: SlamWorld, f: SlamFlight, r: float, keep: float) -> float:
	f.vy -= 16.0 * DT
	var left := DT
	var hard := 0.0
	for i in 3:
		var speed := sqrt(f.vx * f.vx + f.vy * f.vy + f.vz * f.vz)
		if speed < 0.05:
			return hard
		var dx := f.vx / speed
		var dy := f.vy / speed
		var dz := f.vz / speed
		var h := w._cast(f.x, f.y, f.z, dx, dy, dz, speed * left + r, CLIP)
		if h.hit == 0:
			f.x += f.vx * left
			f.y += f.vy * left
			f.z += f.vz * left
			return hard
		var go := hi(h.t - r, 0.0)
		f.x += dx * go + h.nx * 0.002
		f.y += dy * go + h.ny * 0.002
		f.z += dz * go + h.nz * 0.002
		left = hi(left - go / speed, 0.0)
		var into := f.vx * h.nx + f.vy * h.ny + f.vz * h.nz
		hard = hi(hard, 0.0 - into)
		f.vx = (f.vx - (1.0 + keep) * into * h.nx) * 0.86
		f.vy = (f.vy - (1.0 + keep) * into * h.ny) * 0.86
		f.vz = (f.vz - (1.0 + keep) * into * h.nz) * 0.86
		if h.ny > 0.5 and absf(f.vy) < 0.7:
			f.vy = 0.0
	return hard
