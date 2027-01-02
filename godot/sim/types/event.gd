class_name SlamEvent
extends RefCounted
## Something that happened. What `a`, `b` and `v` mean depends on `kind`. core/types.blood `Event`.
## Written by tools/gen_types.py: change the list there, not this file.

## Every field in the order of `put` and `take`, and which of them are whole numbers.
const FIELDS: PackedStringArray = ["kind", "a", "b", "v", "x", "y", "z", "nx", "ny", "nz"]
const WHOLE: PackedStringArray = ["kind", "a", "b", "v"]

var kind: int = 0
var a: int = 0
var b: int = 0
var v: int = 0
var x: float = 0.0
var y: float = 0.0
var z: float = 0.0
var nx: float = 0.0
var ny: float = 0.0
var nz: float = 0.0

func copy_from(o: SlamEvent) -> void:
	kind = o.kind
	a = o.a
	b = o.b
	v = o.v
	x = o.x
	y = o.y
	z = o.z
	nx = o.nx
	ny = o.ny
	nz = o.nz

func clone() -> SlamEvent:
	var o := SlamEvent.new()
	o.copy_from(self)
	return o

func put(stream: StreamPeerBuffer) -> void:
	stream.put_u32(kind & 0xFFFFFFFF)
	stream.put_u32(a & 0xFFFFFFFF)
	stream.put_u32(b & 0xFFFFFFFF)
	stream.put_u32(v & 0xFFFFFFFF)
	stream.put_float(x)
	stream.put_float(y)
	stream.put_float(z)
	stream.put_float(nx)
	stream.put_float(ny)
	stream.put_float(nz)

func take(stream: StreamPeerBuffer) -> void:
	kind = stream.get_u32()
	a = stream.get_u32()
	b = stream.get_u32()
	v = stream.get_u32()
	x = stream.get_float()
	y = stream.get_float()
	z = stream.get_float()
	nx = stream.get_float()
	ny = stream.get_float()
	nz = stream.get_float()
