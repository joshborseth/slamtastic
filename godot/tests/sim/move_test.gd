class_name MoveTest
extends SlamTest
## What the tests of the world and of movement share: the helpers at the top of core/slam_tests.blood and core/world_tests.blood.
## It is no test itself: its name does not begin with `test_`.

const QUARTER: float = 1.5707964

static func box_of(x0: float, y0: float, z0: float, x1: float, y1: float, z1: float) -> SlamBrush:
	return solid_of(x0, y0, z0, x1, y1, z1, 0, 0.0)

static func solid_of(x0: float, y0: float, z0: float, x1: float, y1: float, z1: float, kind: int, yaw: float) -> SlamBrush:
	var b := SlamBrush.new()
	b.x0 = x0
	b.y0 = y0
	b.z0 = z0
	b.x1 = x1
	b.y1 = y1
	b.z1 = z1
	b.kind = kind
	b.yaw = yaw
	return b

## A world of these solids and this ground, `side` by `side` squares of 1 m around the middle.
static func packed(solids: Array[SlamBrush], heights: PackedFloat32Array = [], side: int = 0, water: float = -100.0) -> SlamWorld:
	var half := side * 0.5
	return SlamWorld.pack(solids, heights, { "x0": -30.0, "z0": -30.0, "x1": 30.0, "z1": 30.0, "gx": -half, "gz": -half, "step": 1.0, "gnx": side + 1, "gnz": side + 1, "water": water })

## A floor, a long tall wall at x = 3, a crate in front and a ramp to the left.
static func yard() -> SlamWorld:
	return packed([
		box_of(-50.0, -1.0, -50.0, 50.0, 0.0, 50.0),
		box_of(3.0, 0.0, -40.0, 4.0, 8.0, 40.0),
		box_of(-1.0, 0.0, -8.0, 1.0, 1.2, -6.0),
		solid_of(-12.0, 0.0, -4.0, -6.0, 2.0, 4.0, 2, 0.0),
	])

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

static func at_place(x: float, y: float, z: float) -> SlamPlayer:
	var p := nobody()
	p.x = x
	p.y = y
	p.z = z
	return p

static func cmd(keys: int, my: float, yaw: float = 0.0) -> SlamCmd:
	var c := SlamCmd.new()
	c.seq = 1
	c.keys = keys
	c.my = my
	c.yaw = yaw
	return c

## Faces +x.
static func east(keys: int, my: float) -> SlamCmd:
	return cmd(keys, my, -QUARTER)

static func west(keys: int, my: float) -> SlamCmd:
	return cmd(keys, my, QUARTER)

## Holds the same keys for `n` steps and returns the highest the feet got.
static func hold(p: SlamPlayer, w: SlamWorld, c: SlamCmd, n: int) -> float:
	var log := SlamLog.new()
	var top := p.y
	for i in n:
		log.clear()
		p.yaw = c.yaw
		SlamMove.move_body(p, c, w, 0, log)
		p.held = c.keys
		top = maxf(top, p.y)
	return top

static func pace(p: SlamPlayer) -> float:
	return SlamK.len2(p.vx, p.vz)
