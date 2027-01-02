class_name SlamCmd
extends RefCounted
## What one player asks for in one step. core/types.blood `Cmd`.
## Written by tools/gen_types.py: change the list there, not this file.

## Every field in the order of `put` and `take`, and which of them are whole numbers.
const FIELDS: PackedStringArray = ["seq", "keys", "mx", "my", "yaw", "pitch", "view", "guess", "late"]
const WHOLE: PackedStringArray = ["seq", "keys", "guess", "late"]

var seq: int = 0
var keys: int = 0
var mx: float = 0.0
var my: float = 0.0
var yaw: float = 0.0
var pitch: float = 0.0
var view: float = 0.0
var guess: int = 0
var late: int = 0

func copy_from(o: SlamCmd) -> void:
	seq = o.seq
	keys = o.keys
	mx = o.mx
	my = o.my
	yaw = o.yaw
	pitch = o.pitch
	view = o.view
	guess = o.guess
	late = o.late

func clone() -> SlamCmd:
	var o := SlamCmd.new()
	o.copy_from(self)
	return o

func put(stream: StreamPeerBuffer) -> void:
	stream.put_u32(seq & 0xFFFFFFFF)
	stream.put_u32(keys & 0xFFFFFFFF)
	stream.put_float(mx)
	stream.put_float(my)
	stream.put_float(yaw)
	stream.put_float(pitch)
	stream.put_float(view)
	stream.put_u32(guess & 0xFFFFFFFF)
	stream.put_u32(late & 0xFFFFFFFF)

func take(stream: StreamPeerBuffer) -> void:
	seq = stream.get_u32()
	keys = stream.get_u32()
	mx = stream.get_float()
	my = stream.get_float()
	yaw = stream.get_float()
	pitch = stream.get_float()
	view = stream.get_float()
	guess = stream.get_u32()
	late = stream.get_u32()
