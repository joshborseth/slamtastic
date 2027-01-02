class_name SlamPlayer
extends RefCounted
## One seat of a match: the body, the hands, the gun and the numbers of whoever sits there. core/types.blood `Player`, without kits, perks, stims and the core of an Overload.
## Written by tools/gen_types.py: change the list there, not this file.

## Every field in the order of `put` and `take`, and which of them are whole numbers.
const FIELDS: PackedStringArray = ["x", "y", "z", "vx", "vy", "vz", "yaw", "pitch", "height", "ground", "slide_t", "slide_cd", "slid", "snap_t", "tired", "knees", "coyote", "held", "kick_p", "kick_y", "loose", "ads", "sprint", "slot", "main", "second", "ammo_a", "ammo_b", "fire_cd", "bolt_t", "reload_t", "swap_t", "streak", "melee_t", "lethal", "nades_of", "nades", "nade_t", "cook", "tac", "tacs_of", "tacs", "tac_t", "stun_t", "hp", "regen_t", "alive", "team", "active", "spawn_t", "safe_t", "work", "seq", "hurt_by", "kills", "deaths", "assists", "score", "damage", "run", "mantle_t", "want", "want_t", "wet", "deep_t", "hop_t", "jam_t", "jolt_p", "jolt_y", "sore_p", "sore_y", "rest_t", "jump_t", "fell", "cut", "obj_a", "obj_b"]
const WHOLE: PackedStringArray = ["ground", "slid", "held", "slot", "main", "second", "ammo_a", "ammo_b", "streak", "lethal", "nades_of", "nades", "tac", "tacs_of", "tacs", "alive", "team", "active", "seq", "hurt_by", "kills", "deaths", "assists", "score", "damage", "run", "want", "fell", "cut", "obj_a", "obj_b"]

var x: float = 0.0
var y: float = 0.0
var z: float = 0.0
var vx: float = 0.0
var vy: float = 0.0
var vz: float = 0.0
var yaw: float = 0.0
var pitch: float = 0.0
var height: float = 0.0
var ground: int = 0
var slide_t: float = 0.0
var slide_cd: float = 0.0
var slid: int = 0
var snap_t: float = 0.0
var tired: float = 0.0
var knees: float = 0.0
var coyote: float = 0.0
var held: int = 0
var kick_p: float = 0.0
var kick_y: float = 0.0
var loose: float = 0.0
var ads: float = 0.0
var sprint: float = 0.0
var slot: int = 0
var main: int = 0
var second: int = 0
var ammo_a: int = 0
var ammo_b: int = 0
var fire_cd: float = 0.0
var bolt_t: float = 0.0
var reload_t: float = 0.0
var swap_t: float = 0.0
var streak: int = 0
var melee_t: float = 0.0
var lethal: int = 0
var nades_of: int = 0
var nades: int = 0
var nade_t: float = 0.0
var cook: float = 0.0
var tac: int = 0
var tacs_of: int = 0
var tacs: int = 0
var tac_t: float = 0.0
var stun_t: float = 0.0
var hp: float = 0.0
var regen_t: float = 0.0
var alive: int = 0
var team: int = 0
var active: int = 0
var spawn_t: float = 0.0
var safe_t: float = 0.0
var work: float = 0.0
var seq: int = 0
var hurt_by: int = 0
var kills: int = 0
var deaths: int = 0
var assists: int = 0
var score: int = 0
var damage: int = 0
var run: int = 0
var mantle_t: float = 0.0
var want: int = 0
var want_t: float = 0.0
var wet: float = 0.0
var deep_t: float = 0.0
var hop_t: float = 0.0
var jam_t: float = 0.0
var jolt_p: float = 0.0
var jolt_y: float = 0.0
var sore_p: float = 0.0
var sore_y: float = 0.0
var rest_t: float = 0.0
var jump_t: float = 0.0
var fell: int = 0
var cut: int = 0
var obj_a: int = 0
var obj_b: int = 0

func copy_from(o: SlamPlayer) -> void:
	x = o.x
	y = o.y
	z = o.z
	vx = o.vx
	vy = o.vy
	vz = o.vz
	yaw = o.yaw
	pitch = o.pitch
	height = o.height
	ground = o.ground
	slide_t = o.slide_t
	slide_cd = o.slide_cd
	slid = o.slid
	snap_t = o.snap_t
	tired = o.tired
	knees = o.knees
	coyote = o.coyote
	held = o.held
	kick_p = o.kick_p
	kick_y = o.kick_y
	loose = o.loose
	ads = o.ads
	sprint = o.sprint
	slot = o.slot
	main = o.main
	second = o.second
	ammo_a = o.ammo_a
	ammo_b = o.ammo_b
	fire_cd = o.fire_cd
	bolt_t = o.bolt_t
	reload_t = o.reload_t
	swap_t = o.swap_t
	streak = o.streak
	melee_t = o.melee_t
	lethal = o.lethal
	nades_of = o.nades_of
	nades = o.nades
	nade_t = o.nade_t
	cook = o.cook
	tac = o.tac
	tacs_of = o.tacs_of
	tacs = o.tacs
	tac_t = o.tac_t
	stun_t = o.stun_t
	hp = o.hp
	regen_t = o.regen_t
	alive = o.alive
	team = o.team
	active = o.active
	spawn_t = o.spawn_t
	safe_t = o.safe_t
	work = o.work
	seq = o.seq
	hurt_by = o.hurt_by
	kills = o.kills
	deaths = o.deaths
	assists = o.assists
	score = o.score
	damage = o.damage
	run = o.run
	mantle_t = o.mantle_t
	want = o.want
	want_t = o.want_t
	wet = o.wet
	deep_t = o.deep_t
	hop_t = o.hop_t
	jam_t = o.jam_t
	jolt_p = o.jolt_p
	jolt_y = o.jolt_y
	sore_p = o.sore_p
	sore_y = o.sore_y
	rest_t = o.rest_t
	jump_t = o.jump_t
	fell = o.fell
	cut = o.cut
	obj_a = o.obj_a
	obj_b = o.obj_b

func clone() -> SlamPlayer:
	var o := SlamPlayer.new()
	o.copy_from(self)
	return o

func put(stream: StreamPeerBuffer) -> void:
	stream.put_float(x)
	stream.put_float(y)
	stream.put_float(z)
	stream.put_float(vx)
	stream.put_float(vy)
	stream.put_float(vz)
	stream.put_float(yaw)
	stream.put_float(pitch)
	stream.put_float(height)
	stream.put_u32(ground & 0xFFFFFFFF)
	stream.put_float(slide_t)
	stream.put_float(slide_cd)
	stream.put_u32(slid & 0xFFFFFFFF)
	stream.put_float(snap_t)
	stream.put_float(tired)
	stream.put_float(knees)
	stream.put_float(coyote)
	stream.put_u32(held & 0xFFFFFFFF)
	stream.put_float(kick_p)
	stream.put_float(kick_y)
	stream.put_float(loose)
	stream.put_float(ads)
	stream.put_float(sprint)
	stream.put_u32(slot & 0xFFFFFFFF)
	stream.put_u32(main & 0xFFFFFFFF)
	stream.put_u32(second & 0xFFFFFFFF)
	stream.put_u32(ammo_a & 0xFFFFFFFF)
	stream.put_u32(ammo_b & 0xFFFFFFFF)
	stream.put_float(fire_cd)
	stream.put_float(bolt_t)
	stream.put_float(reload_t)
	stream.put_float(swap_t)
	stream.put_u32(streak & 0xFFFFFFFF)
	stream.put_float(melee_t)
	stream.put_u32(lethal & 0xFFFFFFFF)
	stream.put_u32(nades_of & 0xFFFFFFFF)
	stream.put_u32(nades & 0xFFFFFFFF)
	stream.put_float(nade_t)
	stream.put_float(cook)
	stream.put_u32(tac & 0xFFFFFFFF)
	stream.put_u32(tacs_of & 0xFFFFFFFF)
	stream.put_u32(tacs & 0xFFFFFFFF)
	stream.put_float(tac_t)
	stream.put_float(stun_t)
	stream.put_float(hp)
	stream.put_float(regen_t)
	stream.put_u32(alive & 0xFFFFFFFF)
	stream.put_u32(team & 0xFFFFFFFF)
	stream.put_u32(active & 0xFFFFFFFF)
	stream.put_float(spawn_t)
	stream.put_float(safe_t)
	stream.put_float(work)
	stream.put_u32(seq & 0xFFFFFFFF)
	stream.put_u32(hurt_by & 0xFFFFFFFF)
	stream.put_u32(kills & 0xFFFFFFFF)
	stream.put_u32(deaths & 0xFFFFFFFF)
	stream.put_u32(assists & 0xFFFFFFFF)
	stream.put_u32(score & 0xFFFFFFFF)
	stream.put_u32(damage & 0xFFFFFFFF)
	stream.put_u32(run & 0xFFFFFFFF)
	stream.put_float(mantle_t)
	stream.put_u32(want & 0xFFFFFFFF)
	stream.put_float(want_t)
	stream.put_float(wet)
	stream.put_float(deep_t)
	stream.put_float(hop_t)
	stream.put_float(jam_t)
	stream.put_float(jolt_p)
	stream.put_float(jolt_y)
	stream.put_float(sore_p)
	stream.put_float(sore_y)
	stream.put_float(rest_t)
	stream.put_float(jump_t)
	stream.put_u32(fell & 0xFFFFFFFF)
	stream.put_u32(cut & 0xFFFFFFFF)
	stream.put_u32(obj_a & 0xFFFFFFFF)
	stream.put_u32(obj_b & 0xFFFFFFFF)

func take(stream: StreamPeerBuffer) -> void:
	x = stream.get_float()
	y = stream.get_float()
	z = stream.get_float()
	vx = stream.get_float()
	vy = stream.get_float()
	vz = stream.get_float()
	yaw = stream.get_float()
	pitch = stream.get_float()
	height = stream.get_float()
	ground = stream.get_u32()
	slide_t = stream.get_float()
	slide_cd = stream.get_float()
	slid = stream.get_u32()
	snap_t = stream.get_float()
	tired = stream.get_float()
	knees = stream.get_float()
	coyote = stream.get_float()
	held = stream.get_u32()
	kick_p = stream.get_float()
	kick_y = stream.get_float()
	loose = stream.get_float()
	ads = stream.get_float()
	sprint = stream.get_float()
	slot = stream.get_u32()
	main = stream.get_u32()
	second = stream.get_u32()
	ammo_a = stream.get_u32()
	ammo_b = stream.get_u32()
	fire_cd = stream.get_float()
	bolt_t = stream.get_float()
	reload_t = stream.get_float()
	swap_t = stream.get_float()
	streak = stream.get_u32()
	melee_t = stream.get_float()
	lethal = stream.get_u32()
	nades_of = stream.get_u32()
	nades = stream.get_u32()
	nade_t = stream.get_float()
	cook = stream.get_float()
	tac = stream.get_u32()
	tacs_of = stream.get_u32()
	tacs = stream.get_u32()
	tac_t = stream.get_float()
	stun_t = stream.get_float()
	hp = stream.get_float()
	regen_t = stream.get_float()
	alive = stream.get_u32()
	team = stream.get_u32()
	active = stream.get_u32()
	spawn_t = stream.get_float()
	safe_t = stream.get_float()
	work = stream.get_float()
	seq = stream.get_u32()
	hurt_by = stream.get_u32()
	kills = stream.get_u32()
	deaths = stream.get_u32()
	assists = stream.get_u32()
	score = stream.get_u32()
	damage = stream.get_u32()
	run = stream.get_u32()
	mantle_t = stream.get_float()
	want = stream.get_u32()
	want_t = stream.get_float()
	wet = stream.get_float()
	deep_t = stream.get_float()
	hop_t = stream.get_float()
	jam_t = stream.get_float()
	jolt_p = stream.get_float()
	jolt_y = stream.get_float()
	sore_p = stream.get_float()
	sore_y = stream.get_float()
	rest_t = stream.get_float()
	jump_t = stream.get_float()
	fell = stream.get_u32()
	cut = stream.get_u32()
	obj_a = stream.get_u32()
	obj_b = stream.get_u32()

## The gun in the hands. core/guns.blood `Player.gun`.
func gun() -> SlamGun:
	return SlamGuns.gun(main if slot == 0 else second)

func gun_id() -> int:
	return main if slot == 0 else second

func ammo() -> int:
	return ammo_a if slot == 0 else ammo_b

func set_ammo(n: int) -> void:
	if slot == 0:
		ammo_a = n
	else:
		ammo_b = n

## Where the eyes are: one sees from there, and every bullet starts there.
func eye() -> Vector3:
	return Vector3(x, y + height - SlamK.EYE, z)

## The way the eyes look, without the kick of the gun.
func looks() -> Vector3:
	var c := cos(pitch)
	return Vector3(-sin(yaw) * c, sin(pitch), -cos(yaw) * c)
