class_name SlamFlight
extends RefCounted
## Where something in the air is and how it moves: what `SlamWorld.bounce` works on in place of Blood's six `mut` numbers.
## Written by tools/gen_types.py: change the list there, not this file.

## Every field in the order of `put` and `take`, and which of them are whole numbers.
const FIELDS: PackedStringArray = ["x", "y", "z", "vx", "vy", "vz"]
const WHOLE: PackedStringArray = []

var x: float = 0.0
var y: float = 0.0
var z: float = 0.0
var vx: float = 0.0
var vy: float = 0.0
var vz: float = 0.0

func copy_from(o: SlamFlight) -> void:
	x = o.x
	y = o.y
	z = o.z
	vx = o.vx
	vy = o.vy
	vz = o.vz

func clone() -> SlamFlight:
	var o := SlamFlight.new()
	o.copy_from(self)
	return o

func put(stream: StreamPeerBuffer) -> void:
	stream.put_float(x)
	stream.put_float(y)
	stream.put_float(z)
	stream.put_float(vx)
	stream.put_float(vy)
	stream.put_float(vz)

func take(stream: StreamPeerBuffer) -> void:
	x = stream.get_float()
	y = stream.get_float()
	z = stream.get_float()
	vx = stream.get_float()
	vy = stream.get_float()
	vz = stream.get_float()
