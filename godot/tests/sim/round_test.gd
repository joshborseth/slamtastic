class_name SlamRoundTest
extends SlamTest
## What the tests of the modes stand on: the helpers of core/slam_tests.blood and core/mode_tests.blood.

const K := preload("res://sim/k.gd")

var _floor: SlamWorld

static func box_of(x0: float, y0: float, z0: float, x1: float, y1: float, z1: float) -> SlamBrush:
	var b := SlamBrush.new()
	b.x0 = x0
	b.y0 = y0
	b.z0 = z0
	b.x1 = x1
	b.y1 = y1
	b.z1 = z1
	b.cos = 1.0
	return b

static func packed(solids: Array[SlamBrush]) -> SlamWorld:
	return SlamWorld.pack(solids, PackedFloat32Array(), { x0 = -30.0, z0 = -30.0, x1 = 30.0, z1 = 30.0, water = -100.0 })

func flat_floor() -> SlamWorld:
	if _floor == null:
		_floor = packed([box_of(-50.0, -1.0, -50.0, 50.0, 0.0, 50.0)])
	return _floor

static func nobody() -> SlamPlayer:
	var p := SlamPlayer.new()
	p.height = 1.8
	p.ground = 1
	p.main = K.RIPSAW
	p.second = K.SIDEARM
	p.ammo_a = 32
	p.ammo_b = 12
	p.lethal = K.FRAG
	p.nades_of = 1
	p.nades = 1
	p.tac = K.STUN
	p.tacs_of = 1
	p.tacs = 1
	p.hp = 100.0
	p.alive = 1
	return p

static func eight() -> Array[SlamPlayer]:
	var ps: Array[SlamPlayer] = []
	for _n in K.SEATS:
		ps.append(nobody())
	return ps

static func air(n: int = 1) -> Array[SlamProj]:
	var pr: Array[SlamProj] = []
	for _n in n:
		pr.append(SlamProj.new())
	return pr

static func poses(n: int) -> Array[SlamPose]:
	var out: Array[SlamPose] = []
	for _n in n:
		out.append(SlamPose.new())
	return out

static func cmd(keys: int, my: float = 0.0) -> SlamCmd:
	var c := SlamCmd.new()
	c.seq = 1
	c.keys = keys
	c.my = my
	return c

static func spot_of(kind: int, team: int, x: float, y: float, z: float, yaw: float, sx: float, sy: float, sz: float) -> SlamSpot:
	var q := SlamSpot.new()
	q.kind = kind
	q.team = team
	q.x = x
	q.y = y
	q.z = z
	q.yaw = yaw
	q.sx = sx
	q.sy = sy
	q.sz = sz
	return q

static func match_of(mode: int) -> SlamMatch:
	var m := SlamMatch.new()
	m.mode = mode
	m.phase = 1
	m.tick = 1
	m.clock = 100.0
	m.limit = 200
	m.zone_t = 60.0
	m.zone_team = 3
	m.seed = 1
	m.thing_by = 99
	m.worker = 99
	m.zone_last = 3
	m.at_a = 3
	m.at_b = 3
	m.lives_a = K.LIVES
	m.lives_b = K.LIVES
	return m

static func no_keys() -> PackedInt32Array:
	return PackedInt32Array([0, 0, 0, 0, 0, 0, 0, 0])

## A match, its players and what is in the air.
class Scene:
	var m: SlamMatch
	var ps: Array[SlamPlayer]
	var pr: Array[SlamProj]
	var keys: PackedInt32Array = PackedInt32Array([0, 0, 0, 0, 0, 0, 0, 0])
	var log: SlamLog = SlamLog.new()

static func scene(mode: int) -> Scene:
	var s := Scene.new()
	s.m = match_of(mode)
	s.ps = eight()
	s.pr = air()
	return s

## One of each side, both out of the way.
static func one_each(mode: int) -> Scene:
	var s := scene(mode)
	for i in 2:
		s.ps[i].active = 1
		s.ps[i].team = i
		s.ps[i].x = 30.0
	s.m.clock = 300.0
	return s

## Plays `n` steps of the rules, with the keys the scene holds, and says how often an event of this kind came.
func go_on(s: Scene, spots: Array[SlamSpot], n: int, kind: int = 0, w: SlamWorld = null) -> int:
	if w == null:
		w = flat_floor()
	var many := 0
	for _n in n:
		s.log.clear()
		SlamModes.rules(s.m, s.ps, s.pr, s.keys, spots, w, s.log)
		for e in s.log.list:
			if e.kind == kind:
				many += 1
	return many

## Player `i` keeps the button down for `n` steps.
func use_for(s: Scene, spots: Array[SlamSpot], i: int, n: int) -> void:
	s.keys = no_keys()
	s.keys[i] = K.USE
	go_on(s, spots, n)
	s.keys = no_keys()

static func hills() -> Array[SlamSpot]:
	return [
		spot_of(1, 0, -40.0, 0.0, 0.0, 0.0, 1.0, 1.0, 1.0), spot_of(1, 1, 40.0, 0.0, 0.0, 0.0, 1.0, 1.0, 1.0),
		spot_of(2, 0, 0.0, 0.0, 0.0, 0.0, 4.0, 3.0, 4.0), spot_of(2, 0, 0.0, 0.0, 20.0, 0.0, 4.0, 3.0, 4.0), spot_of(2, 0, 0.0, 0.0, -20.0, 0.0, 4.0, 3.0, 4.0)]

static func bomb_spots() -> Array[SlamSpot]:
	return [
		spot_of(6, 0, -30.0, 0.0, 0.0, 0.0, 1.0, 1.0, 1.0), spot_of(6, 1, 30.0, 0.0, 0.0, 0.0, 1.0, 1.0, 1.0),
		spot_of(3, 0, 0.0, 0.0, 0.0, 0.0, 4.0, 3.0, 4.0), spot_of(3, 1, 0.0, 0.0, 20.0, 0.0, 4.0, 3.0, 4.0)]

static func control_spots() -> Array[SlamSpot]:
	return [
		spot_of(1, 0, -30.0, 0.0, 0.0, 0.0, 1.0, 1.0, 1.0), spot_of(1, 1, 30.0, 0.0, 0.0, 0.0, 1.0, 1.0, 1.0),
		spot_of(9, 0, 0.0, 0.0, -10.0, 0.0, 3.0, 3.0, 3.0), spot_of(9, 0, 0.0, 0.0, 10.0, 0.0, 3.0, 3.0, 3.0)]

## The two ends of a Team Deathmatch.
static func ends() -> Array[SlamSpot]:
	return [spot_of(1, 0, -45.0, 0.0, 30.0, 0.0, 1.0, 1.0, 1.0), spot_of(1, 1, 45.0, 0.0, 30.0, 0.0, 1.0, 1.0, 1.0)]

## Player 0 stands on the first site with the bomb, player 1 waits.
static func round_on() -> Scene:
	var s := one_each(K.M_FUSE)
	s.m.limit = 6
	s.m.clock = K.ROUND
	s.m.thing = 1
	s.m.thing_by = 0
	s.ps[0].x = 0.0
	return s

## Two against two. The first two attack and stand in the first zone, the others stay away.
static func control() -> Scene:
	var s := scene(K.M_CTRL)
	s.m.limit = 3
	s.m.clock = K.ROUND
	for i in 4:
		s.ps[i].active = 1
		s.ps[i].team = 0 if i < 2 else 1
		s.ps[i].z = -10.0 if i < 2 else 30.0
	return s
