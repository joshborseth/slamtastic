class_name SlamBrush
extends RefCounted
## A solid. core/types.blood `Brush`.
## Written by tools/gen_types.py: change the list there, not this file.

## Every field in the order of `put` and `take`, and which of them are whole numbers.
const FIELDS: PackedStringArray = ["x0", "y0", "z0", "x1", "y1", "z1", "kind", "flags", "yaw", "sin", "cos"]
const WHOLE: PackedStringArray = ["kind", "flags"]

var x0: float = 0.0
var y0: float = 0.0
var z0: float = 0.0
var x1: float = 0.0
var y1: float = 0.0
var z1: float = 0.0
var kind: int = 0
var flags: int = 0
var yaw: float = 0.0
var sin: float = 0.0
var cos: float = 0.0

func copy_from(o: SlamBrush) -> void:
	x0 = o.x0
	y0 = o.y0
	z0 = o.z0
	x1 = o.x1
	y1 = o.y1
	z1 = o.z1
	kind = o.kind
	flags = o.flags
	yaw = o.yaw
	sin = o.sin
	cos = o.cos

func clone() -> SlamBrush:
	var o := SlamBrush.new()
	o.copy_from(self)
	return o

func put(stream: StreamPeerBuffer) -> void:
	stream.put_float(x0)
	stream.put_float(y0)
	stream.put_float(z0)
	stream.put_float(x1)
	stream.put_float(y1)
	stream.put_float(z1)
	stream.put_u32(kind & 0xFFFFFFFF)
	stream.put_u32(flags & 0xFFFFFFFF)
	stream.put_float(yaw)
	stream.put_float(sin)
	stream.put_float(cos)

func take(stream: StreamPeerBuffer) -> void:
	x0 = stream.get_float()
	y0 = stream.get_float()
	z0 = stream.get_float()
	x1 = stream.get_float()
	y1 = stream.get_float()
	z1 = stream.get_float()
	kind = stream.get_u32()
	flags = stream.get_u32()
	yaw = stream.get_float()
	sin = stream.get_float()
	cos = stream.get_float()
