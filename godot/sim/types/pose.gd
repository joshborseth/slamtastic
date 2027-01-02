class_name SlamPose
extends RefCounted
## Where a body stands and how tall it is. core/types.blood `Pose`.
## Written by tools/gen_types.py: change the list there, not this file.

## Every field in the order of `put` and `take`, and which of them are whole numbers.
const FIELDS: PackedStringArray = ["x", "y", "z", "h", "lx", "lz"]
const WHOLE: PackedStringArray = []

var x: float = 0.0
var y: float = 0.0
var z: float = 0.0
var h: float = 0.0
var lx: float = 0.0
var lz: float = 0.0

func copy_from(o: SlamPose) -> void:
	x = o.x
	y = o.y
	z = o.z
	h = o.h
	lx = o.lx
	lz = o.lz

func clone() -> SlamPose:
	var o := SlamPose.new()
	o.copy_from(self)
	return o

func put(stream: StreamPeerBuffer) -> void:
	stream.put_float(x)
	stream.put_float(y)
	stream.put_float(z)
	stream.put_float(h)
	stream.put_float(lx)
	stream.put_float(lz)

func take(stream: StreamPeerBuffer) -> void:
	x = stream.get_float()
	y = stream.get_float()
	z = stream.get_float()
	h = stream.get_float()
	lx = stream.get_float()
	lz = stream.get_float()
