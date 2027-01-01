class_name FxBlasts
extends RefCounted
## Things that go off: the frag, and the bomb. client/gfx/fx/blasts.ts.

const SOOT := Vector3(0.095, 0.086, 0.08)
## Smoke of burning fuel. Unlike soot it stays black when it gets old.
const BLACK := Vector3(0.05, 0.046, 0.043)
## Smoke rolls out of the shade, and its upper parts pass light down.
const SHADE := 0.24
## How wide a frag is drawn: metres for a `big` of 1.
const ACROSS := 5.4

static var _white := FxBit.make({"life": 0.08, "pic": FxKit.SOFT, "c": Vector3(15.0, 10.0, 5.0), "soft": 1.0})
static var _star := FxBit.make({"life": 0.1, "pic": FxKit.STAR, "c": Vector3(14.0, 8.5, 3.6), "soft": 0.4})
static var _rays := FxBit.make({"life": 0.13, "pic": FxKit.RAYS, "c": Vector3(7.0, 3.4, 1.1), "k": 0.7, "soft": 0.4})
static var _fire := FxBit.make({"heat": 7.5, "many": 64, "pic": FxKit.BLAST, "soft": 0.7})
static var _flame := FxBit.make({"pic": FxKit.FLAME, "many": 32, "k": 0.9, "heat": 5.5, "drag": 4.0, "soft": 0.5})
static var _shock := FxBit.make({"life": 0.26, "how": FxBit.FLAT, "pic": FxKit.SHOCK, "c": Vector3(2.6, 1.9, 1.3), "k": 0.5, "soft": 0.01})
static var _run := FxBit.make({"many": 22, "k": 0.27, "drag": 3.6, "windy": 0.5, "soft": 0.45})
static var _earth := FxBit.make({"how": FxBit.JET, "many": 32, "k": 0.5, "wait": 0.05, "rise": 0.12, "drag": 1.5, "soft": 0.3})
static var _stays := FxBit.make({"many": 28, "drag": 0.7, "windy": 1.5, "rise": 0.12, "fade": 1.0, "soft": 0.8})
static var _sparks := FxBit.make({"b": 0.008, "how": FxBit.STREAK, "long": 0.026, "pic": FxKit.SPARK, "c": Vector3(12.0, 5.6, 1.5), "heat": 0.8, "fall": 11.0, "drag": 1.3, "bounce": 0.4, "fade": 0.4, "soft": 0.05})
static var _ember := FxBit.make({"pic": FxKit.EMBER, "c": Vector3(10.0, 3.6, 0.7), "heat": 0.8, "drag": 1.0, "wobble": 0.5, "windy": 1.0, "rise": 0.1})
static var _tail := FxBit.make({"many": 24, "c": Vector3(0.17, 0.155, 0.145), "windy": 0.7, "soft": 0.2})
static var _comet := FxBit.make({"how": FxBit.STREAK, "long": 0.035, "pic": FxKit.EMBER, "c": Vector3(12.0, 5.0, 1.2), "fall": 11.0, "fade": 0.5, "heat": 0.8})

static func _round(i: float, many: float, off: float) -> Vector3:
	var a := i / many * TAU + FxKit.any(off)
	return Vector3(cos(a), 0, sin(a))

## A fragment that draws a tail of smoke behind it. The whole way is known when it starts, so each puff is born where it will pass.
static func _fragment(k: FxKit, at: Vector3, v: Vector3, life: float, size: float, sun: float) -> void:
	var steps := roundi(life * 26.0 * maxf(1.0, size * 2.4))
	_tail.sun = sun
	for i in range(1, steps):
		var t := life * i / steps
		var e := 1.0 - float(i) / steps
		_tail.life = randf_range(0.5, 1.1)
		_tail.a = size * 0.8 * e + 0.1
		_tail.b = size * (0.9 + 1.4 * e)
		_tail.pic = FxKit.PUFF[i & 1] + 8
		_tail.k = 0.42 * e + 0.1
		_tail.spin = FxKit.any(1.0)
		_tail.wait = t
		k.smoke.add(at + v * t - Vector3(0, 5.5 * t * t, 0), Vector3(v.x * 0.05 + FxKit.any(0.15), FxKit.any(0.2), v.z * 0.05 + FxKit.any(0.15)), _tail)
	_comet.life = life
	_comet.a = size * 0.5
	_comet.b = size * 0.12
	k.glow.add(at, v, _comet)

## `big` is 1 for a frag. `mat` is the ground it goes off on. `oily` is a blast with black smoke that stays: that of a frag is gone in a second, or it would be a smoke that nobody paid for.
static func explosion(k: FxKit, at: Vector3, big: float, mat: String, comets: int = 5, oily: bool = false) -> void:
	var t := k.cast(at + Vector3(0, 0.3, 0), Vector3.DOWN, 2.5)
	var low := t < 2.5
	var n := k.n if low else Vector3.UP
	var ground := at.y + 0.3 - t if low else at.y
	var floor_ := ground if low else k.floor_at(at)
	var c := FxSurface.dust(mat)
	var kind := FxSurface.of(mat)
	var sun := maxf(SHADE, k.sun(at + Vector3(0, 1.2, 0)))
	var mid := Vector3(at.x, maxf(at.y, ground + 0.6 * big), at.z)
	var s := ACROSS * big
	var soil := c * Vector3(0.42, 0.4, 0.38)
	k.flares.add(mid, Vector3(380.0, 210.0, 80.0) * big, 20.0 + 10.0 * big, 0.3)
	k.flares.add(mid, Vector3(42.0, 16.0, 3.6) * big, 13.0 * big, 1.1)
	# An instant of white, then the ball of fire that turns into smoke.
	_white.a = s * 1.3
	_white.b = s * 2.0
	k.glow.add(mid, Vector3.ZERO, _white)
	_star.a = s * 0.7
	_star.b = s * 1.35
	k.glow.add(mid, Vector3.ZERO, _star)
	_rays.a = s * 0.8
	_rays.b = s * 1.8
	k.glow.add(mid, Vector3.ZERO, _rays)
	var soot := BLACK if oily else SOOT
	_fire.c = soot
	_fire.sun = sun
	_fire.ground = ground
	_fire.life = 2.3 if oily else 0.8
	_fire.a = s * 0.85
	_fire.b = s * 1.2
	_fire.rot = FxKit.any(0.25)
	_fire.windy = 0.8
	_fire.drag = 0.0
	_fire.wait = 0.0
	k.smoke.add(mid, Vector3(0, 1.1, 0), _fire)
	_fire.windy = 0.6
	_fire.drag = 2.4
	for i in 3:
		var a := _round(i, 3.0, 0.6)
		_fire.life = 1.5 + i * 0.6 if oily else 0.7 + i * 0.15
		_fire.a = s * 0.45
		_fire.b = s * randf_range(0.6, 0.85)
		_fire.rot = FxKit.any(3.0)
		_fire.wait = i * 0.02
		k.smoke.add(mid + (a * 0.55 + Vector3(0, FxKit.any(0.3), 0)) * big, (a * 3.4 + Vector3(0, randf_range(0.8, 3.0), 0)) * big, _fire)
	_flame.c = soot
	_flame.sun = sun
	_flame.a = s * 0.22
	_flame.b = s * 0.46
	_flame.heat = 5.5
	_flame.k = 0.9
	_flame.drag = 4.0
	_flame.windy = 0.0
	_flame.soft = 0.5
	_flame.wait = 0.0
	for i in 5:
		_flame.life = randf_range(0.55, 0.95)
		_flame.spin = FxKit.any(1.0)
		k.smoke.add(mid, Vector3(FxKit.any(1.0), randf(), FxKit.any(1.0)).normalized() * 4.0 * big, _flame)
	if low:
		# The pressure runs out over the ground and takes the dust with it.
		_shock.a = s * 0.4
		_shock.b = s * 2.9
		_shock.life = 0.26
		_shock.c = Vector3(2.6, 1.9, 1.3)
		_shock.k = 0.5
		k.glow.add(Vector3(at.x, ground + 0.05, at.z), n, _shock)
		_run.c = c * 0.8
		_run.sun = sun
		_run.a = 0.9 * big
		_run.k = 0.27
		_run.drag = 3.6
		_run.soft = 0.45
		_run.wait = 0.0
		_run.many = 22
		for i in 16:
			var a := _round(i, 16.0, 0.2)
			_run.life = randf_range(0.7, 1.3)
			_run.b = randf_range(1.9, 3.0) * big
			_run.ground = ground
			_run.pic = FxKit.PUFF[i & 1] + 10 if i % 3 else FxKit.KICK + 6
			_run.rot = NAN if i % 3 else 0.0
			k.smoke.add(Vector3(at.x, ground + 0.28 * big, at.z) + a * 0.4, a * randf_range(7.0, 11.0) * big + Vector3(0, 0.1, 0), _run)
		# Earth thrown up in tongues.
		var earth := 4 if kind == "metal" or kind == "wood" else 8
		_earth.c = soil
		_earth.sun = sun
		_earth.a = 0.5 * big
		for i in earth:
			var a := _round(i, earth, 0.3)
			_earth.life = randf_range(0.7, 1.25)
			_earth.b = randf_range(0.8, 1.2) * big
			_earth.long = randf_range(2.2, 3.4)
			_earth.pic = FxKit.JETS[i & 1]
			_earth.rot = 0.0 if i & 2 else 3.0
			k.smoke.add(Vector3(at.x, ground, at.z) + a * 0.7 * big, (a * randf_range(0.55, 1.5) + Vector3.UP).normalized() * 1.2, _earth)
		k.stains.put(Vector3(at.x, ground, at.z), n, 3.6 * big, "scorch", 70.0, Color.WHITE)
	# Smoke that stays, rolls and drifts off. It is thickest while the fire still burns and thins from then on, so the cloud never goes all at once.
	_stays.c = Vector3(0.075, 0.069, 0.064) if oily else Vector3(0.27, 0.255, 0.24)
	_stays.sun = sun
	_stays.ground = ground
	_stays.a = s * 0.4
	_stays.drag = 0.7
	_stays.rise = 0.12
	_stays.fade = 1.0
	_stays.soft = 0.8
	for i in 7:
		var up := i / 7.0
		_stays.life = 2.6 + i * 0.36 if oily else 0.7 + i * 0.13
		_stays.b = s * randf_range(0.6, 1.0)
		_stays.pic = FxKit.PUFF[i & 1] + 4
		_stays.k = (0.62 - 0.1 * up) * (1.0 if oily else 0.48)
		_stays.spin = FxKit.any(0.45)
		_stays.wait = 0.2 + i * 0.05
		k.smoke.add(mid + Vector3(FxKit.any(1.5), up * 1.7, FxKit.any(1.5)) * big, Vector3(FxKit.any(0.9), randf_range(0.5, 1.0) + up * 1.6 + (0.0 if oily else 1.1), FxKit.any(0.9)), _stays)
	_sparks.ground = floor_ + 0.02
	for i in k.some(at, 54):
		_sparks.life = randf_range(0.3, 1.2)
		_sparks.a = randf_range(0.02, 0.04)
		k.glow.add(mid, Vector3(FxKit.any(1.0), randf_range(-0.1, 1.0), FxKit.any(1.0)).normalized() * randf_range(5.0, 19.0) * sqrt(big), _sparks)
	_ember.b = 0.01
	_ember.wobble = 0.5
	_ember.windy = 1.0
	_ember.fade = 1.0
	for i in 16:
		_ember.life = randf_range(1.4, 3.2)
		_ember.a = randf_range(0.02, 0.045)
		_ember.wait = randf_range(0.1, 0.4)
		k.glow.add(mid + Vector3(FxKit.any(1.0), randf_range(0.0, 1.2), FxKit.any(1.0)), Vector3(FxKit.any(1.6), randf_range(0.6, 2.4), FxKit.any(1.6)), _ember)
	for i in k.some(at, 26):
		k.chips.chip(FxChips.SPLINTER if kind == "wood" else FxChips.LUMP, mid, Vector3(FxKit.any(1.0), randf_range(0.35, 1.3), FxKit.any(1.0)).normalized() * randf_range(4.0, 12.0) * sqrt(big), c * 0.8, floor_, randf_range(1.4, 3.6))
	for i in comets:
		_fragment(k, mid, (_round(i, 5.0, 0.4) * randf_range(4.0, 7.5) + Vector3(0, randf_range(4.0, 8.0), 0)) * sqrt(big), randf_range(0.6, 1.0), 0.32 * big, sun)

## The bomb takes the whole site with it: a flash that empties the sky, one blast after another, a ball of fire that climbs into the head of a black pillar, and a foot that goes on burning.
## The original's, told in parts so that no frame has to make all of it, and with a third less in the air: here a round ends with it, and nobody waits for the picture.
static func boom(k: FxKit, at: Vector3, mat: String) -> void:
	var ground := maxf(k.floor_at(at), at.y - 1.0)
	var sun := maxf(SHADE, k.sun(at + Vector3(0, 3, 0)))
	var c := FxSurface.dust(mat)
	var foot := Vector3(at.x, ground, at.z)
	explosion(k, at, 2.5, mat, 0, true)
	_white.life = 0.22
	_white.a = 22.0
	_white.b = 40.0
	_white.c = Vector3(16.0, 12.0, 8.0)
	_white.k = 0.9
	_white.soft = 3.0
	k.glow.add(at + Vector3(0, 2, 0), Vector3.ZERO, _white)
	_white.life = 0.08
	_white.c = Vector3(15.0, 10.0, 5.0)
	_white.k = 1.0
	_white.soft = 1.0
	_shock.life = 0.7
	_shock.a = 4.0
	_shock.b = 58.0
	_shock.c = Vector3(3.0, 2.2, 1.6)
	_shock.k = 0.6
	k.glow.add(foot + Vector3(0, 0.1, 0), Vector3.UP, _shock)
	k.flares.add(at + Vector3(0, 3, 0), Vector3(5200.0, 3000.0, 1300.0), 60.0, 0.7)
	for i in 3:
		var a := i * 1.7 + FxKit.any(0.4)
		var r := randf_range(2.0, 4.6)
		k.later(0.1 + i * 0.2 + FxKit.any(0.04), explosion.bind(k, at + Vector3(cos(a) * r, randf_range(0.0, 2.2), sin(a) * r), randf_range(1.1, 1.7), mat, 0, true))
	k.later(0.02, _boom_ring.bind(k, foot, c, sun))
	k.later(0.05, _boom_ball.bind(k, at, foot, sun))
	for part in 8:
		k.later(0.3 + part * 0.65, _boom_pillar.bind(k, foot, sun, part / 8.0))
	for i in 5:
		k.later(0.7 + i * 0.75, k.flares.add.bind(foot + Vector3(0, 1.6, 0), Vector3(130.0 - i * 18.0, 52.0 - i * 7.0, 11.0), 15.0, 1.5))
	k.later(0.035, _boom_pieces.bind(k, at, ground, c, sun))

## A low ring of pale dust runs out over the ground and leaves the pillar standing alone.
static func _boom_ring(k: FxKit, foot: Vector3, c: Vector3, sun: float) -> void:
	_run.c = c
	_run.sun = sun
	_run.ground = foot.y
	_run.a = 1.5
	# Closer in, closer together and thinner than the original's: with fewer of them they came apart into balls.
	_run.k = 0.4
	_run.drag = 2.3
	_run.soft = 1.0
	_run.many = 32
	for i in 36:
		var a := _round(i, 36.0, 0.07)
		_run.life = randf_range(1.8, 3.0)
		_run.b = randf_range(3.8, 5.4)
		_run.pic = FxKit.PUFF[i & 1] if i % 3 else FxKit.KICK
		_run.rot = NAN if i % 3 else 0.0
		_run.wait = randf_range(0.0, 0.08)
		k.smoke.add(foot + a * 2.0 + Vector3(0, 0.7, 0), a * randf_range(17.0, 25.0) + Vector3(0, 0.25, 0), _run)

## The ball of fire that climbs, rolls over and becomes the head of the pillar.
static func _boom_ball(k: FxKit, at: Vector3, foot: Vector3, sun: float) -> void:
	_fire.c = BLACK
	_fire.sun = sun
	_fire.ground = foot.y
	_fire.drag = 0.85
	_fire.windy = 1.2
	_fire.a = 3.6
	for i in 7:
		var a := Vector3(cos(i * 2.4), 0, sin(i * 2.4))
		var o := randf_range(1.4, 2.6) if i > 0 else 0.0
		_fire.life = randf_range(3.2, 4.4)
		_fire.b = randf_range(6.5, 8.5)
		_fire.rot = FxKit.any(3.0)
		_fire.wait = 0.07 + i * 0.05
		k.smoke.add(at + a * o * 0.4 + Vector3(0, 2, 0), a * o * 1.5 + Vector3(0, randf_range(11.0, 14.0) - o, 0), _fire)

## Black smoke that the foot feeds as long as it burns, and its fire. The later it leaves, the thinner it is.
static func _boom_pillar(k: FxKit, foot: Vector3, sun: float, h: float) -> void:
	_stays.sun = sun
	_stays.ground = foot.y
	_stays.drag = 0.55
	_stays.rise = 0.06
	_stays.fade = 0.65
	_stays.soft = 0.9
	for i in 4:
		var black := randf_range(0.035, 0.065) + h * 0.03
		_stays.c = Vector3(black * 1.08, black, black * 0.95)
		_stays.life = randf_range(3.8, 5.0)
		_stays.a = randf_range(2.0, 3.0) + h * 0.8
		_stays.b = randf_range(5.0, 7.5) - h * 1.5
		_stays.pic = FxKit.PUFF[i & 1] + 4
		_stays.k = 0.85 - h * 0.35
		_stays.spin = FxKit.any(0.25)
		_stays.wait = i * 0.16
		k.smoke.add(foot + Vector3(FxKit.any(1.5), randf_range(0.6, 1.8), FxKit.any(1.5)), Vector3(FxKit.any(0.9), randf_range(6.5, 9.0) - h * 5.0, FxKit.any(0.9)), _stays)
	_flame.c = BLACK
	_flame.sun = sun
	_flame.heat = 6.0
	_flame.drag = 0.8
	_flame.windy = 0.8
	_flame.soft = 0.6
	for i in 4:
		var beside := i == 0
		var a := randf() * TAU
		var r := randf_range(2.8, 5.0) if beside else randf_range(0.0, 1.7)
		var much := (0.8 if beside else 1.4) * (1.0 - h * 0.35)
		_flame.life = randf_range(1.0, 1.6)
		_flame.a = 1.8 * much
		_flame.b = randf_range(2.8, 4.0) * much
		_flame.spin = FxKit.any(0.4)
		_flame.wait = i * 0.16
		k.smoke.add(foot + Vector3(cos(a) * r, 0.5 * much, sin(a) * r), Vector3(FxKit.any(0.4), randf_range(2.2, 4.0) * much, FxKit.any(0.4)), _flame)

## What is thrown up: pieces with tails of smoke, lumps that bounce, and embers that sail off with the wind.
static func _boom_pieces(k: FxKit, at: Vector3, ground: float, c: Vector3, sun: float) -> void:
	for i in 6:
		_fragment(k, at, _round(i, 6.0, 0.25) * randf_range(7.0, 14.0) + Vector3(0, randf_range(9.0, 16.0), 0), randf_range(1.2, 1.9), 0.75, sun)
	for i in k.some(at, 24):
		k.chips.chip(FxChips.LUMP if i % 4 else FxChips.SPLINTER, at + Vector3(0, 0.6, 0), _round(i, 24.0, 3.0) * randf_range(3.0, 13.0) + Vector3(0, randf_range(8.0, 18.0), 0), c * 0.5, ground, randf_range(5.0, 11.0))
	_ember.b = 0.03
	_ember.wobble = 1.2
	_ember.windy = 1.6
	_ember.fade = 0.5
	for i in 48:
		_ember.life = randf_range(2.2, 5.0)
		_ember.a = randf_range(0.06, 0.13)
		_ember.wait = randf_range(0.2, 3.0)
		k.glow.add(at + Vector3(FxKit.any(1.5), randf_range(0.5, 2.5), FxKit.any(1.5)), _round(i, 48.0, 3.0) * randf_range(0.5, 6.0) + Vector3(0, randf_range(3.0, 13.0), 0), _ember)
