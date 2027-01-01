class_name SlamProj
extends RefCounted
## Something thrown. core/types.blood `Proj`.
## Written by tools/gen_types.py: change the list there, not this file.

## Every field in the order of `put` and `take`, and which of them are whole numbers.
const FIELDS: PackedStringArray = ["on", "by", "t", "x", "y", "z", "vx", "vy", "vz", "kind", "stuck"]
const WHOLE: PackedStringArray = ["on", "by", "kind", "stuck"]

var on: int = 0
var by: int = 0
var t: float = 0.0
var x: float = 0.0
var y: float = 0.0
var z: float = 0.0
var vx: float = 0.0
var vy: float = 0.0
var vz: float = 0.0
var kind: int = 0
var stuck: int = 0

func copy_from(o: SlamProj) -> void:
	on = o.on
	by = o.by
	t = o.t
	x = o.x
	y = o.y
	z = o.z
	vx = o.vx
	vy = o.vy
	vz = o.vz
	kind = o.kind
	stuck = o.stuck

func clone() -> SlamProj:
	var o := SlamProj.new()
	o.copy_from(self)
	return o

func put(stream: StreamPeerBuffer) -> void:
	stream.put_u32(on & 0xFFFFFFFF)
	stream.put_u32(by & 0xFFFFFFFF)
	stream.put_float(t)
	stream.put_float(x)
	stream.put_float(y)
	stream.put_float(z)
	stream.put_float(vx)
	stream.put_float(vy)
	stream.put_float(vz)
	stream.put_u32(kind & 0xFFFFFFFF)
	stream.put_u32(stuck & 0xFFFFFFFF)

func take(stream: StreamPeerBuffer) -> void:
	on = stream.get_u32()
	by = stream.get_u32()
	t = stream.get_float()
	x = stream.get_float()
	y = stream.get_float()
	z = stream.get_float()
	vx = stream.get_float()
	vy = stream.get_float()
	vz = stream.get_float()
	kind = stream.get_u32()
	stuck = stream.get_u32()
