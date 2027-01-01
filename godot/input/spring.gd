class_name EyesSpring
extends RefCounted
## Swings to `to` like something hung on a spring. client/gfx/hands/springs.ts.

var x: float = 0.0
var v: float = 0.0
var to: float = 0.0
var _k: float
var _d: float

func _init(k: float, d: float) -> void:
	_k = k
	_d = d

func step(dt: float) -> float:
	var left := minf(dt, 0.1)
	while left > 0.0:
		var h := minf(left, 0.006)
		v += (_k * (to - x) - _d * v) * h
		x += v * h
		left -= 0.006
	return x

func still() -> void:
	to = 0.0
	x = 0.0
	v = 0.0
