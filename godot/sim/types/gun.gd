class_name SlamGun
extends RefCounted
## What a gun does. core/guns.blood `Gun`. Nobody changes one of these: `SlamGuns.gun` hands out the same record every time.
## Written by tools/gen_types.py: change the list there, not this file.

## Every field in the order of `put` and `take`, and which of them are whole numbers.
const FIELDS: PackedStringArray = ["near", "far", "range_a", "range_b", "head", "legs", "gap", "mag", "reload", "ads", "hip", "aimed", "kick_p", "kick_y", "auto", "move_by", "out", "zoom", "raise", "each", "pellets", "calm", "drift", "lean", "wave", "aim_by", "seat", "pierce"]
const WHOLE: PackedStringArray = ["mag", "auto", "each", "pellets"]

var near: float = 0.0
var far: float = 0.0
var range_a: float = 0.0
var range_b: float = 0.0
var head: float = 0.0
var legs: float = 0.0
var gap: float = 0.0
var mag: int = 0
var reload: float = 0.0
var ads: float = 0.0
var hip: float = 0.0
var aimed: float = 0.0
var kick_p: float = 0.0
var kick_y: float = 0.0
var auto: int = 0
var move_by: float = 0.0
var out: float = 0.0
var zoom: float = 0.0
var raise: float = 0.0
var each: int = 0
var pellets: int = 0
var calm: float = 0.0
var drift: float = 0.0
var lean: float = 0.0
var wave: float = 0.0
var aim_by: float = 0.0
var seat: float = 0.0
var pierce: float = 0.0

func copy_from(o: SlamGun) -> void:
	near = o.near
	far = o.far
	range_a = o.range_a
	range_b = o.range_b
	head = o.head
	legs = o.legs
	gap = o.gap
	mag = o.mag
	reload = o.reload
	ads = o.ads
	hip = o.hip
	aimed = o.aimed
	kick_p = o.kick_p
	kick_y = o.kick_y
	auto = o.auto
	move_by = o.move_by
	out = o.out
	zoom = o.zoom
	raise = o.raise
	each = o.each
	pellets = o.pellets
	calm = o.calm
	drift = o.drift
	lean = o.lean
	wave = o.wave
	aim_by = o.aim_by
	seat = o.seat
	pierce = o.pierce

func clone() -> SlamGun:
	var o := SlamGun.new()
	o.copy_from(self)
	return o

func put(stream: StreamPeerBuffer) -> void:
	stream.put_float(near)
	stream.put_float(far)
	stream.put_float(range_a)
	stream.put_float(range_b)
	stream.put_float(head)
	stream.put_float(legs)
	stream.put_float(gap)
	stream.put_u32(mag & 0xFFFFFFFF)
	stream.put_float(reload)
	stream.put_float(ads)
	stream.put_float(hip)
	stream.put_float(aimed)
	stream.put_float(kick_p)
	stream.put_float(kick_y)
	stream.put_u32(auto & 0xFFFFFFFF)
	stream.put_float(move_by)
	stream.put_float(out)
	stream.put_float(zoom)
	stream.put_float(raise)
	stream.put_u32(each & 0xFFFFFFFF)
	stream.put_u32(pellets & 0xFFFFFFFF)
	stream.put_float(calm)
	stream.put_float(drift)
	stream.put_float(lean)
	stream.put_float(wave)
	stream.put_float(aim_by)
	stream.put_float(seat)
	stream.put_float(pierce)

func take(stream: StreamPeerBuffer) -> void:
	near = stream.get_float()
	far = stream.get_float()
	range_a = stream.get_float()
	range_b = stream.get_float()
	head = stream.get_float()
	legs = stream.get_float()
	gap = stream.get_float()
	mag = stream.get_u32()
	reload = stream.get_float()
	ads = stream.get_float()
	hip = stream.get_float()
	aimed = stream.get_float()
	kick_p = stream.get_float()
	kick_y = stream.get_float()
	auto = stream.get_u32()
	move_by = stream.get_float()
	out = stream.get_float()
	zoom = stream.get_float()
	raise = stream.get_float()
	each = stream.get_u32()
	pellets = stream.get_u32()
	calm = stream.get_float()
	drift = stream.get_float()
	lean = stream.get_float()
	wave = stream.get_float()
	aim_by = stream.get_float()
	seat = stream.get_float()
	pierce = stream.get_float()
