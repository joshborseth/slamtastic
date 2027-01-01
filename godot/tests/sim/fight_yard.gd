class_name FightYard
extends RefCounted
## The small worlds, players and matches that core/slam_tests.blood builds for its tests, for the tests of what the hands do and where people come back.

const SIDE := 8

static func box_of(x0: float, y0: float, z0: float, x1: float, y1: float, z1: float, flags: int = 0) -> SlamBrush:
	var b := SlamBrush.new()
	b.x0 = x0; b.y0 = y0; b.z0 = z0
	b.x1 = x1; b.y1 = y1; b.z1 = z1
	b.flags = flags
	b.cos = 1.0
	return b

## A world of these solids and no ground.
static func packed(solids: Array[SlamBrush]) -> SlamWorld:
	return SlamWorld.pack(solids, PackedFloat32Array(), {x0 = -30.0, z0 = -30.0, x1 = 30.0, z1 = 30.0, water = -100.0})

static func floor_of() -> SlamBrush:
	return box_of(-50.0, -1.0, -50.0, 50.0, 0.0, 50.0)

static func flat_floor() -> SlamWorld:
	return packed([floor_of()])

## A floor, a long tall wall at x = 3, a crate in front and a ramp to the left.
static func yard() -> SlamWorld:
	var ramp := box_of(-12.0, 0.0, -4.0, -6.0, 2.0, 4.0)
	ramp.kind = 2
	return packed([floor_of(), box_of(3.0, 0.0, -40.0, 4.0, 8.0, 40.0), box_of(-1.0, 0.0, -8.0, 1.0, 1.2, -6.0), ramp])

static func nobody() -> SlamPlayer:
	var p := SlamPlayer.new()
	p.height = 1.8
	p.ground = 1
	p.second = SlamK.SIDEARM
	p.ammo_a = 32
	p.ammo_b = 12
	p.lethal = SlamK.FRAG
	p.nades_of = 1
	p.nades = 1
	p.tac = SlamK.STUN
	p.tacs_of = 1
	p.tacs = 1
	p.hp = 100.0
	p.alive = 1
	return p

## Eight of them. The first `on` are in the match, and every other one is of the other side.
static func crowd(on: int) -> Array[SlamPlayer]:
	var ps: Array[SlamPlayer] = []
	for i in SIDE:
		var p := nobody()
		p.active = 1 if i < on else 0
		p.team = i % 2
		ps.append(p)
	return ps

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
	m.lives_a = SlamK.LIVES
	m.lives_b = SlamK.LIVES
	return m

static func spot_of(kind: int, team: int, x: float, z: float, yaw: float = 0.0, sx: float = 1.0, sy: float = 1.0, sz: float = 1.0) -> SlamSpot:
	var q := SlamSpot.new()
	q.kind = kind
	q.team = team
	q.x = x
	q.z = z
	q.yaw = yaw
	q.sx = sx
	q.sy = sy
	q.sz = sz
	return q

static func cmd(keys: int, my: float = 0.0) -> SlamCmd:
	var c := SlamCmd.new()
	c.seq = 1
	c.keys = keys
	c.my = my
	return c

static func things(n: int) -> Array[SlamProj]:
	var pr: Array[SlamProj] = []
	for k in n:
		pr.append(SlamProj.new())
	return pr

static func told(log: SlamLog, kind: int) -> int:
	var n := 0
	for e in log.list:
		if e.kind == kind:
			n += 1
	return n
