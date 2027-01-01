class_name HandsSwing
extends RefCounted
## Small sums, and things that swing, are thrown, and come home: client/sums.ts and client/gfx/hands/springs.ts.

static func ease_(t: float) -> float:
	var c := clampf(t, 0.0, 1.0)
	return c * c * (3.0 - 2.0 * c)

## 0 before a, 1 after b.
static func ramp(x: float, a: float, b: float) -> float:
	return ease_((x - a) / (b - a))

## Up between a and b, down again between c and d.
static func hump(x: float, a: float, b: float, c: float, d: float) -> float:
	return ramp(x, a, b) * (1.0 - ramp(x, c, d))

## How much of the way is gone after `dt`, at so many parts a second.
static func part(dt: float, rate: float) -> float:
	return 1.0 - exp(-dt * rate)

static func tilt(x: float, y: float, z: float) -> Quaternion:
	return Quaternion.from_euler(Vector3(x, y, z))

## Swings to `to` like something hung on a spring.
class Spring:
	var x := 0.0
	var v := 0.0
	var to := 0.0
	var k: float
	var d: float

	func _init(k_: float, d_: float) -> void:
		k = k_
		d = d_

	func step(dt: float) -> float:
		var left := minf(dt, 0.1)
		while left > 0.0:
			var h := minf(left, 0.006)
			v += (k * (to - x) - d * v) * h
			x += v * h
			left -= 0.006
		return x

	func still() -> void:
		x = to
		v = 0.0

## Thrown and coming home: up within a few thousandths of a second, back within `home` seconds, never past its place. Exact at any frame rate.
class Snap:
	var _far := 0.0
	var _near := 0.0
	var _rise: float

	func _init(rise := 150.0) -> void:
		_rise = rise

	func hit(k: float) -> void:
		_far += k
		_near += k

	func step(dt: float, home: float) -> float:
		var a := 3.7 / home
		_far *= exp(-dt * a)
		_near *= exp(-dt * _rise)
		var top := log(_rise / a) / (_rise - a)
		return (_far - _near) / (exp(-a * top) - exp(-_rise * top))

## Goes from 0 to 1 and back in its own times, quick out of the gate and soft where it arrives, whichever way it goes.
class Glide:
	## Where it is, as it shows, and as time counts it.
	var k := 0.0
	var t := 0.0
	var _back := 0.0

	## `most` is as far as it may be now, whatever its own time says.
	func step(dt: float, on: bool, up: float, down: float, most := 1.0) -> float:
		var was := t
		t = minf(most, t + dt / up if on else maxf(0.0, t - dt / down))
		_back += ((1.0 if t < was else 0.0) - _back) * (1.0 - exp(-dt * 45.0))
		var out := 1.0 - pow(1.0 - t, 2.4)
		var home := pow(t, 1.7)
		k = out + (home - out) * _back
		return k

	func still() -> void:
		k = 0.0
		t = 0.0
		_back = 0.0
