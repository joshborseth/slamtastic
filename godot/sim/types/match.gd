class_name SlamMatch
extends RefCounted
## The match itself. core/types.blood `Match`.
## Written by tools/gen_types.py: change the list there, not this file.

## Every field in the order of `put` and `take`, and which of them are whole numbers.
const FIELDS: PackedStringArray = ["mode", "phase", "tick", "clock", "phase_t", "score_a", "score_b", "limit", "round", "attack", "zone", "zone_t", "zone_team", "zone_acc", "winner", "seed", "thing", "thing_by", "thing_x", "thing_y", "thing_z", "thing_vx", "thing_vy", "thing_vz", "thing_t", "site", "worker", "overtime", "zone_last", "ff", "cap_a", "cap_b", "at_a", "at_b", "lives_a", "lives_b", "took_a", "took_b"]
const WHOLE: PackedStringArray = ["mode", "phase", "tick", "score_a", "score_b", "limit", "round", "attack", "zone", "zone_team", "winner", "seed", "thing", "thing_by", "site", "worker", "overtime", "zone_last", "ff", "at_a", "at_b", "lives_a", "lives_b", "took_a", "took_b"]

var mode: int = 0
var phase: int = 0
var tick: int = 0
var clock: float = 0.0
var phase_t: float = 0.0
var score_a: int = 0
var score_b: int = 0
var limit: int = 0
var round: int = 0
var attack: int = 0
var zone: int = 0
var zone_t: float = 0.0
var zone_team: int = 0
var zone_acc: float = 0.0
var winner: int = 0
var seed: int = 0
var thing: int = 0
var thing_by: int = 0
var thing_x: float = 0.0
var thing_y: float = 0.0
var thing_z: float = 0.0
var thing_vx: float = 0.0
var thing_vy: float = 0.0
var thing_vz: float = 0.0
var thing_t: float = 0.0
var site: int = 0
var worker: int = 0
var overtime: int = 0
var zone_last: int = 0
var ff: int = 0
var cap_a: float = 0.0
var cap_b: float = 0.0
var at_a: int = 0
var at_b: int = 0
var lives_a: int = 0
var lives_b: int = 0
var took_a: int = 0
var took_b: int = 0

func copy_from(o: SlamMatch) -> void:
	mode = o.mode
	phase = o.phase
	tick = o.tick
	clock = o.clock
	phase_t = o.phase_t
	score_a = o.score_a
	score_b = o.score_b
	limit = o.limit
	round = o.round
	attack = o.attack
	zone = o.zone
	zone_t = o.zone_t
	zone_team = o.zone_team
	zone_acc = o.zone_acc
	winner = o.winner
	seed = o.seed
	thing = o.thing
	thing_by = o.thing_by
	thing_x = o.thing_x
	thing_y = o.thing_y
	thing_z = o.thing_z
	thing_vx = o.thing_vx
	thing_vy = o.thing_vy
	thing_vz = o.thing_vz
	thing_t = o.thing_t
	site = o.site
	worker = o.worker
	overtime = o.overtime
	zone_last = o.zone_last
	ff = o.ff
	cap_a = o.cap_a
	cap_b = o.cap_b
	at_a = o.at_a
	at_b = o.at_b
	lives_a = o.lives_a
	lives_b = o.lives_b
	took_a = o.took_a
	took_b = o.took_b

func clone() -> SlamMatch:
	var o := SlamMatch.new()
	o.copy_from(self)
	return o

func put(stream: StreamPeerBuffer) -> void:
	stream.put_u32(mode & 0xFFFFFFFF)
	stream.put_u32(phase & 0xFFFFFFFF)
	stream.put_u32(tick & 0xFFFFFFFF)
	stream.put_float(clock)
	stream.put_float(phase_t)
	stream.put_u32(score_a & 0xFFFFFFFF)
	stream.put_u32(score_b & 0xFFFFFFFF)
	stream.put_u32(limit & 0xFFFFFFFF)
	stream.put_u32(round & 0xFFFFFFFF)
	stream.put_u32(attack & 0xFFFFFFFF)
	stream.put_u32(zone & 0xFFFFFFFF)
	stream.put_float(zone_t)
	stream.put_u32(zone_team & 0xFFFFFFFF)
	stream.put_float(zone_acc)
	stream.put_u32(winner & 0xFFFFFFFF)
	stream.put_u32(seed & 0xFFFFFFFF)
	stream.put_u32(thing & 0xFFFFFFFF)
	stream.put_u32(thing_by & 0xFFFFFFFF)
	stream.put_float(thing_x)
	stream.put_float(thing_y)
	stream.put_float(thing_z)
	stream.put_float(thing_vx)
	stream.put_float(thing_vy)
	stream.put_float(thing_vz)
	stream.put_float(thing_t)
	stream.put_u32(site & 0xFFFFFFFF)
	stream.put_u32(worker & 0xFFFFFFFF)
	stream.put_u32(overtime & 0xFFFFFFFF)
	stream.put_u32(zone_last & 0xFFFFFFFF)
	stream.put_u32(ff & 0xFFFFFFFF)
	stream.put_float(cap_a)
	stream.put_float(cap_b)
	stream.put_u32(at_a & 0xFFFFFFFF)
	stream.put_u32(at_b & 0xFFFFFFFF)
	stream.put_u32(lives_a & 0xFFFFFFFF)
	stream.put_u32(lives_b & 0xFFFFFFFF)
	stream.put_u32(took_a & 0xFFFFFFFF)
	stream.put_u32(took_b & 0xFFFFFFFF)

func take(stream: StreamPeerBuffer) -> void:
	mode = stream.get_u32()
	phase = stream.get_u32()
	tick = stream.get_u32()
	clock = stream.get_float()
	phase_t = stream.get_float()
	score_a = stream.get_u32()
	score_b = stream.get_u32()
	limit = stream.get_u32()
	round = stream.get_u32()
	attack = stream.get_u32()
	zone = stream.get_u32()
	zone_t = stream.get_float()
	zone_team = stream.get_u32()
	zone_acc = stream.get_float()
	winner = stream.get_u32()
	seed = stream.get_u32()
	thing = stream.get_u32()
	thing_by = stream.get_u32()
	thing_x = stream.get_float()
	thing_y = stream.get_float()
	thing_z = stream.get_float()
	thing_vx = stream.get_float()
	thing_vy = stream.get_float()
	thing_vz = stream.get_float()
	thing_t = stream.get_float()
	site = stream.get_u32()
	worker = stream.get_u32()
	overtime = stream.get_u32()
	zone_last = stream.get_u32()
	ff = stream.get_u32()
	cap_a = stream.get_float()
	cap_b = stream.get_float()
	at_a = stream.get_u32()
	at_b = stream.get_u32()
	lives_a = stream.get_u32()
	lives_b = stream.get_u32()
	took_a = stream.get_u32()
	took_b = stream.get_u32()
