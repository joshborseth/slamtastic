class_name SlamSight
extends SlamK
## `SlamWorld.sees`, for the rules that ask it again and again with nearly the same ray: the same answer with far fewer rays. The original has no such file.
##
## Whoever cannot see the head of somebody mostly cannot see the chest either, and for the same reason. So this says what was in the way, and the next question
## begins with that: one solid to look at instead of all that lie along the ray.

## What is in the way when nothing is.
const CLEAR: int = -1

## What is in the way between two points: the number of a solid, SlamWorld.ON_GROUND, or CLEAR. `first` and `second` are what was in the way of rays like this one, or CLEAR.
## If one of them still is, it is told, even if something else is nearer. Whether the answer is CLEAR is always what `SlamWorld.sees` says.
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
	if first >= 0 and _meets(w, first, ax, ay, az, dx, dy, dz, d):
		return first
	if second >= 0 and second != first and _meets(w, second, ax, ay, az, dx, dy, dz, d):
		return second
	var h := w._cast(ax, ay, az, dx, dy, dz, d, THIN | CLIP)
	return CLEAR if h.hit == 0 else h.brush

## Whether the ray meets solid `n` within `most`, as `SlamWorld._strike` has it: what a ray begins in it does not meet.
static func _meets(w: SlamWorld, n: int, ox: float, oy: float, oz: float, dx: float, dy: float, dz: float, most: float) -> bool:
	if n >= w.count:
		return false
	# `SlamWorld._over_one`.
	var ix := 1.0 / (0.000001 if absf(dx) < 0.000001 else dx)
	var iy := 1.0 / (0.000001 if absf(dy) < 0.000001 else dy)
	var iz := 1.0 / (0.000001 if absf(dz) < 0.000001 else dz)
	var b := w.solid(n)
	if b.kind == 0 and b.flags & (THIN | CLIP) == 0:
		var ax := (b.x0 - ox) * ix
		var bx := (b.x1 - ox) * ix
		var ay := (b.y0 - oy) * iy
		var by := (b.y1 - oy) * iy
		var az := (b.z0 - oz) * iz
		var bz := (b.z1 - oz) * iz
		var near := maxf(maxf(minf(ax, bx), minf(ay, by)), minf(az, bz))
		return near >= 0.0 and near <= most and near <= minf(minf(maxf(ax, bx), maxf(ay, by)), maxf(az, bz))
	var h := SlamHit.new()
	h.t = most
	w._strike(n, ox, oy, oz, dx, dy, dz, ix, iy, iz, THIN | CLIP, h)
	return h.hit == 1
