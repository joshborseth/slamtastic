class_name FxBodies
extends RefCounted
## Hits on people: what flies, what sprays, and what it leaves on the walls. And what boots stir up. client/gfx/fx/bodies.ts, moves.ts.

const RED := Vector3(0.2, 0.004, 0.005)
const DEEP := Vector3(0.15, 0.003, 0.004)
const MIST := Vector3(0.2, 0.008, 0.008)
const CLOTH := Vector3(0.46, 0.41, 0.34)
## Blood that has been there for a moment. In linear light; `dried` turns it into what a decal wants.
const DRY := Color(0.5, 0.3, 0.3)

static var _burst := FxBit.make({"life": 0.2, "pic": FxKit.BURST + 3, "many": 13, "c": RED, "heat": 0.7, "k": 0.85, "fade": 0.3, "soft": 0.05})
static var _spray := FxBit.make({"life": 0.32, "how": FxBit.JET, "long": 2.2, "pic": FxKit.SPRAY + 1, "many": 15, "c": RED, "heat": 0.7, "k": 0.95, "fade": 0.4, "soft": 0.05})
static var _mist := FxBit.make({"many": 23, "c": MIST, "k": 0.26, "drag": 4.5})
static var _drop := FxBit.make({"b": 0.012, "long": 0.03, "c": DEEP, "heat": 1.0, "fall": 12.0, "drag": 0.5, "soft": 0.02})
static var _hang := FxBit.make({"life": 0.5, "pic": FxKit.PUFF[0] + 9, "many": 23, "c": MIST, "k": 0.2, "drag": 3.0, "soft": 0.1})
static var _lint := FxBit.make({"many": 21, "c": CLOTH, "k": 0.26, "drag": 4.0, "soft": 0.05})
static var _grit := FxBit.make({"b": 0.02, "how": FxBit.STREAK, "pic": FxKit.PUFF[1] + 20, "c": CLOTH, "k": 0.7, "drag": 5.0, "soft": 0.02})
static var _dust := FxBit.make({"a": 0.34, "drag": 4.0, "windy": 0.5, "soft": 0.25})
static var _dried := DRY.linear_to_srgb()

## `way` is how the round flew, `much` the damage, `head` a hit to the head, `last` the one that did it.
static func blood(k: FxKit, at: Vector3, way: Vector3, much: float, head: bool, last: bool) -> void:
	var big := (0.7 + minf(1.0, much / 70.0) * 0.5) * (1.35 if head else 1.0) * (1.25 if last else 1.0)
	var sun := k.sun(at)
	var ground := k.floor_at(at)
	# The worse the hit, the more flies and lies about. What hangs in the air stays as wide as a head and thin, for somebody may stand right behind.
	var mist := minf(big, 1.05)
	var flat := Vector3(way.x, 0, way.z)
	# The side the round came in on, and the way out.
	var p := at - way * 0.2
	_burst.a = 0.26 * mist
	_burst.b = 0.56 * mist
	_burst.sun = sun
	k.smoke.add(p, flat * -0.5 + Vector3(0, 0.2, 0), _burst)
	_spray.a = 0.3 * big
	_spray.b = 0.48 * big
	_spray.sun = sun
	_spray.rot = 0.0 if randf() < 0.5 else 3.0
	k.smoke.add(at, way * Vector3(2.4, 2.0, 2.4) + Vector3(0, 0.3, 0), _spray)
	_mist.a = 0.2 * mist
	_mist.sun = sun
	for i in 3 if head or last else 1:
		_mist.life = randf_range(0.3, 0.6)
		_mist.b = randf_range(0.36, 0.58) * mist
		_mist.pic = FxKit.PUFF[i & 1] + 9
		_mist.spin = FxKit.any(1.4)
		k.smoke.add(at, flat * randf_range(0.6, 2.6) + Vector3(FxKit.any(0.5), randf_range(0.0, 0.7), FxKit.any(0.5)), _mist)
	_drop.sun = sun
	_drop.ground = ground + 0.01
	for i in k.some(at, (16.0 if head else 8.0) * (1.7 if last else 1.0)):
		var long := randf() < 0.55
		_drop.life = randf_range(0.35, 0.95)
		_drop.a = randf_range(0.014, 0.03) if long else randf_range(0.016, 0.042)
		_drop.how = FxBit.STREAK if long else FxBit.FACE
		_drop.pic = (FxKit.THREAD if long else FxKit.DROP) + randi() % 6
		k.smoke.add(at, way * randf_range(1.0, 7.0) + Vector3(FxKit.any(1.5), randf_range(-0.5, 2.6), FxKit.any(1.5)), _drop)
	# The last one hangs in the air for as long as it takes them to fall.
	if last:
		_hang.a = 0.3 * mist
		_hang.b = 0.8 * mist
		_hang.sun = sun
		_hang.spin = FxKit.any(0.8)
		k.smoke.add(p, flat * 0.7 + Vector3(0, 0.35, 0), _hang)
	# What goes through lands on whatever stands behind, a moment later.
	var shots := 4 if last else 2 if much > 45.0 or head else 1 if randf() < 0.7 else 0
	for i in shots:
		var d := (way + Vector3(FxKit.any(0.12 + i * 0.12), FxKit.any(0.12) - 0.05 - i * 0.12, FxKit.any(0.12 + i * 0.12))).normalized()
		var t := k.cast(at, d, 4.5)
		if t > 4.5:
			continue
		var n := k.n
		var to := at + d * t
		var size := randf_range(0.5, 0.8) * (0.55 if i > 0 else 1.0) * big * (0.65 + t * 0.12)
		k.later(t / 11.0, k.stains.put.bind(to, n, size, "splat", 50.0, _dried, d))
		if absf(n.y) < 0.4 and i == 0 and last:
			k.later(t / 11.0 + 0.15, k.stains.put.bind(to - Vector3(0, size * 0.45, 0), n, size * 0.8, "drips", 50.0, _dried, Vector3.UP, 1.6))
	if ground > FxKit.NO_FLOOR:
		for i in 3 if last else 1:
			var to := Vector3(at.x + way.x * randf_range(0.2, 1.8) + FxKit.any(0.5), ground, at.z + way.z * randf_range(0.2, 1.8) + FxKit.any(0.5))
			if k.cast(to + Vector3(0, 0.3, 0), Vector3.DOWN, 0.5) < 0.5:
				k.later(randf_range(0.3, 0.5), k.stains.put.bind(to, Vector3.UP, randf_range(0.25, 0.55) * big, "drops", 45.0, _dried))

## The vest takes the round: dust out of the cloth and grit, thrown back toward whoever fired, and now and then a spark off the plate. `last` is the one that did it.
static func vest(k: FxKit, at: Vector3, way: Vector3, much: float, last: bool) -> void:
	var m := 0.75 + minf(1.0, much / 60.0) * 0.5
	var sun := k.sun(at)
	var p := at - way * 0.22
	_lint.life = randf_range(0.3, 0.42)
	_lint.a = 0.13 * m
	_lint.b = 0.42 * m
	_lint.pic = FxKit.PUFF[randi() % 2] + 11
	_lint.spin = FxKit.any(1.2)
	_lint.sun = sun
	k.smoke.add(p, Vector3(-way.x * randf_range(0.5, 1.2) + FxKit.any(0.3), randf_range(0.1, 0.5), -way.z * randf_range(0.5, 1.2) + FxKit.any(0.3)), _lint)
	_grit.sun = sun
	for i in k.some(at, 9.0 if last else 5.0):
		_grit.life = randf_range(0.09, 0.24)
		_grit.a = randf_range(0.012, 0.024)
		_grit.long = randf_range(0.03, 0.05)
		k.smoke.add(p, way * -randf_range(2.0, 6.5) + Vector3(FxKit.any(3.0), randf_range(-1.0, 3.0), FxKit.any(3.0)), _grit)
	if last or randf() < 0.4:
		FxImpacts.sparks(k, p, -way, 5 if last else 3, 4.0, 1.8, k.floor_at(at), Vector3(9.0, 5.0, 1.8), 0.016)

## What spreads under a body that has come to rest.
static func pool(k: FxKit, at: Vector3) -> void:
	var t := k.cast(at + Vector3(0, 0.6, 0), Vector3.DOWN, 3.0)
	if t < 3.0:
		k.stains.put(at + Vector3(0, 0.6 - t, 0), k.n, randf_range(1.2, 1.8), "pool", 60.0, _dried, Vector3.ZERO, 5.0)

## How much dust comes off a floor under a boot.
const LOOSE := {"dirt": 0.9, "stone": 0.38, "brick": 0.4, "plaster": 0.5, "wood": 0.24, "cloth": 0.2}

## Coming down after a jump. `hard` from 0 to 1.
static func land(k: FxKit, at: Vector3, mat: String, hard: float) -> void:
	var l: float = LOOSE.get(FxSurface.of(mat), 0.1)
	if l * hard <= 0.03:
		return
	_dust.c = FxSurface.dust(mat)
	_dust.sun = NAN
	_dust.ground = at.y
	_dust.drag = 4.0
	var many := 4 + roundi(hard * 6.0)
	var thick := minf(0.5, l * (0.25 + hard * 0.7))
	for i in many:
		var a := TAU * i / many + FxKit.any(0.4)
		_puff(i % 3 != 0)
		_dust.life = randf_range(0.6, 1.4)
		_dust.b = randf_range(0.8, 1.4)
		_dust.k = thick * randf_range(0.5, 0.85)
		var s := (1.4 + hard * 2.2) * randf_range(0.6, 1.1)
		k.smoke.add(at + Vector3(cos(a) * 0.15, 0.1, sin(a) * 0.15), Vector3(cos(a) * s, randf_range(0.1, 0.5), sin(a) * s), _dust)

## Somebody drops into a slide: what lies loose is pushed out ahead and to both sides. `go` is how they move.
static func slid(k: FxKit, at: Vector3, go: Vector3, mat: String) -> void:
	var kind := FxSurface.of(mat)
	var ahead := Vector3(go.x, 0, go.z)
	ahead = ahead.normalized() if ahead.length_squared() > 0.01 else Vector3.FORWARD
	_dust.c = FxSurface.dust(mat)
	_dust.sun = k.sun(at + Vector3(0, 0.4, 0))
	_dust.drag = 4.5
	_dust.ground = at.y
	_dust.k = 0.12 + 0.26 * float(LOOSE.get(kind, 0.1))
	for i in 7:
		_puff(i & 1 == 1)
		_dust.life = randf_range(0.5, 0.9)
		_dust.b = randf_range(0.8, 1.2)
		k.smoke.add(at + ahead * 0.3 + Vector3(0, 0.1, 0), ahead.rotated(Vector3.UP, (i - 3) * 0.42 + FxKit.any(0.15)) * randf_range(2.4, 4.4) + Vector3(0, randf_range(0.2, 0.7), 0), _dust)
	if kind == "metal":
		FxImpacts.sparks(k, at + Vector3(0, 0.04, 0), ahead + Vector3(0, 0.25, 0), 9, 6.0, 1.6, at.y)
		k.flares.add(at + Vector3(0, 0.3, 0), Vector3(5.0, 2.6, 0.8), 2.0, 0.08)

static func _puff(low: bool) -> void:
	_dust.pic = FxKit.KICK + 9 if low else FxKit.PUFF[0] + 12
	_dust.many = 23 if low else 20
	_dust.rot = FxKit.any(0.15) if low else NAN
