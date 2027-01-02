class_name SlamSpot
extends RefCounted
## A place that matters. core/types.blood `Spot`.
## Written by tools/gen_types.py: change the list there, not this file.

## Every field in the order of `put` and `take`, and which of them are whole numbers.
const FIELDS: PackedStringArray = ["kind", "team", "x", "y", "z", "yaw", "sx", "sy", "sz"]
const WHOLE: PackedStringArray = ["kind", "team"]

var kind: int = 0
var team: int = 0
var x: float = 0.0
var y: float = 0.0
var z: float = 0.0
var yaw: float = 0.0
var sx: float = 0.0
var sy: float = 0.0
var sz: float = 0.0

func copy_from(o: SlamSpot) -> void:
	kind = o.kind
	team = o.team
	x = o.x
	y = o.y
	z = o.z
	yaw = o.yaw
	sx = o.sx
	sy = o.sy
	sz = o.sz

func clone() -> SlamSpot:
	var o := SlamSpot.new()
	o.copy_from(self)
	return o

func put(stream: StreamPeerBuffer) -> void:
	stream.put_u32(kind & 0xFFFFFFFF)
	stream.put_u32(team & 0xFFFFFFFF)
	stream.put_float(x)
	stream.put_float(y)
	stream.put_float(z)
	stream.put_float(yaw)
	stream.put_float(sx)
	stream.put_float(sy)
	stream.put_float(sz)

func take(stream: StreamPeerBuffer) -> void:
	kind = stream.get_u32()
	team = stream.get_u32()
	x = stream.get_float()
	y = stream.get_float()
	z = stream.get_float()
	yaw = stream.get_float()
	sx = stream.get_float()
	sy = stream.get_float()
	sz = stream.get_float()
