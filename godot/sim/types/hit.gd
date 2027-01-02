class_name SlamHit
extends RefCounted
## What a ray met. core/world.blood `Hit`.
## Written by tools/gen_types.py: change the list there, not this file.

## Every field in the order of `put` and `take`, and which of them are whole numbers.
const FIELDS: PackedStringArray = ["t", "nx", "ny", "nz", "brush", "hit"]
const WHOLE: PackedStringArray = ["brush", "hit"]

var t: float = 0.0
var nx: float = 0.0
var ny: float = 0.0
var nz: float = 0.0
var brush: int = 0
var hit: int = 0

func copy_from(o: SlamHit) -> void:
	t = o.t
	nx = o.nx
	ny = o.ny
	nz = o.nz
	brush = o.brush
	hit = o.hit

func clone() -> SlamHit:
	var o := SlamHit.new()
	o.copy_from(self)
	return o

func put(stream: StreamPeerBuffer) -> void:
	stream.put_float(t)
	stream.put_float(nx)
	stream.put_float(ny)
	stream.put_float(nz)
	stream.put_u32(brush & 0xFFFFFFFF)
	stream.put_u32(hit & 0xFFFFFFFF)

func take(stream: StreamPeerBuffer) -> void:
	t = stream.get_float()
	nx = stream.get_float()
	ny = stream.get_float()
	nz = stream.get_float()
	brush = stream.get_u32()
	hit = stream.get_u32()
