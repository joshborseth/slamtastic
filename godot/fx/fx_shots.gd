class_name FxShots
extends RefCounted
## What leaves a gun: the flash, its light and smoke, and the tracer. client/gfx/fx/shots.ts.

## How each gun burns: pictures of the flash from the side, its length and width in metres, the star seen from the front, smoke, sparks, how brightly it lights the place, and how thick its tracer is.
const FIRE := {
	SlamK.RIPSAW: {"side": FxKit.SIDE, "sides": 4, "long": 0.52, "wide": 0.19, "star": 0.26, "smoke": 1.0, "sparks": 3, "light": 1.0, "line": 1.0},
	SlamK.HORNET: {"side": FxKit.SIDE, "sides": 4, "long": 0.32, "wide": 0.13, "star": 0.19, "smoke": 0.7, "sparks": 2, "light": 0.75, "line": 0.8},
	SlamK.VERDICT: {"side": FxKit.BIG, "sides": 2, "long": 0.95, "wide": 0.52, "star": 0.42, "smoke": 3.0, "sparks": 9, "light": 2.2, "line": 2.0},
	SlamK.SIDEKICK: {"side": FxKit.SIDE, "sides": 4, "long": 0.28, "wide": 0.13, "star": 0.18, "smoke": 0.7, "sparks": 2, "light": 0.7, "line": 0.8},
}
const GREY := Vector3(0.62, 0.61, 0.6)
const HOT := Vector3(11.0, 5.6, 1.7)
const SPEED := 260.0
const OWN_SPEED := 420.0
const TRAIL := 1.3

static var _tongue := FxBit.make({"life": 0.055, "how": FxBit.JET, "c": HOT, "fade": 0.45, "soft": 0.05})
static var _star := FxBit.make({"life": 0.033, "c": HOT, "fade": 0.6, "soft": 0.05})
static var _halo := FxBit.make({"life": 0.07, "pic": FxKit.SOFT, "c": Vector3(3.4, 1.5, 0.45), "soft": 0.3})
static var _vent := FxBit.make({"life": 0.05, "how": FxBit.JET, "c": HOT, "fade": 0.5})
static var _spark := FxBit.make({"how": FxBit.STREAK, "long": 0.018, "pic": FxKit.SPARK, "c": HOT, "drag": 5.0})
static var _puff := FxBit.make({"many": 32, "c": GREY, "drag": 5.0, "rise": 0.08})
static var _hang := FxBit.make({"many": 32, "c": GREY, "drag": 3.4, "windy": 1.0, "rise": 0.08, "soft": 0.3, "a": 0.09})
static var _wisp := FxBit.make({"pic": FxKit.WISP + 4, "many": 26, "how": FxBit.JET, "long": 2.6, "c": GREY, "a": 0.035, "rise": 0.15, "fade": 0.6, "drag": 0.6})
static var _whip := FxBit.make({"life": 0.07, "a": 0.02, "b": 0.01, "how": FxBit.STREAK, "long": 0.035, "pic": FxKit.SPARK, "c": Vector3(10.0, 3.4, 1.0), "k": 0.8})

static func _mirrored() -> float:
	return 0.0 if randf() < 0.5 else 3.0

## Fire at a muzzle. `held` is our own gun, seen from behind it: what burns there is counted from the muzzle. `seen` is false when the gun is out of the picture, behind the lens of a scope.
## `aim` is how far whoever fires looks down the sights.
static func flash(k: FxKit, p: Vector3, dir: Vector3, gun: int, held: bool, aim: float, seen: bool = true) -> void:
	var fire: Dictionary = FIRE.get(gun, FIRE[SlamK.RIPSAW])
	var long: float = fire.long
	var wide: float = fire.wide
	var star: float = fire.star
	var smokes: float = fire.smoke
	var shines: float = fire.light
	var far := k.eye.distance_to(p)
	var burst := randf_range(0.82, 1.18)
	# Our own flash shines from some way ahead, or it would bleach the gloves and the rail. That of others is dimmer: a street that flickers gold at every burst of a friend tires the eye.
	var l := 20.0 * (1.0 - aim * 0.6) if held else 11.0 * (1.0 - aim * 0.7)
	var ahead := clampf(k.cast(p, dir, 2.1) - 0.6, 0.1, 1.5) if held else 0.25
	var at := p + dir * ahead
	k.flares.add(at, Vector3(l, l * 0.6, l * 0.28) * shines * burst, (7.0 if held else 5.0) + 4.0 * shines, 0.075)
	if held:
		if not seen:
			_hang.life = 0.7
			_hang.b = 0.7
			_hang.pic = FxKit.PUFF[0]
			_hang.k = 0.12
			_hang.spin = 0.0
			k.smoke.add(at, dir * 2.0 + Vector3(0, 0.2, 0), _hang)
			return
		# Down the sights only a lick of fire low at the muzzle, and no smoke: nothing may hide what we shoot at.
		# From the hip the muzzle is right beside the crosshair, so it is kept small there too, and the star is gone after two pictures: whoever stands behind it is seen between any two rounds.
		var s := burst * (0.56 - aim * 0.16)
		var low := -0.055 * aim
		_tongue.a = wide * s
		_tongue.b = wide * s * 1.15
		_tongue.long = long / wide
		_tongue.pic = fire.side + randi() % int(fire.sides)
		_tongue.k = 1.05 * (1.0 - aim * 0.3)
		_tongue.rot = _mirrored()
		k.near_glow.add(Vector3(0, low, -0.015), Vector3(0, 0, -1), _tongue)
		var tip := Vector3(0, low, -0.04 - long * 0.12)
		if aim < 0.6:
			_star.life = 0.033
			_star.a = star * s
			_star.b = star * s * 1.2
			_star.pic = FxKit.FRONT + randi() % 4
			_star.k = 0.75 * (1.0 - aim)
			k.near_glow.add(tip, Vector3(0, 0, -0.5), _star)
			_halo.life = 0.07
			_halo.a = star * 1.7 * s
			_halo.b = star * 2.1 * s
			_halo.k = 0.4 * (1.0 - aim)
			k.near_glow.add(tip, Vector3.ZERO, _halo)
		# The brake vents to both sides, which shows beside the gun when the sight hides the muzzle.
		if aim > 0.3:
			for side: float in [-1.0, 1.0]:
				var w := minf(0.15, wide) * randf_range(0.3, 0.6)
				_vent.a = w
				_vent.b = w * 1.3
				_vent.long = randf_range(1.3, 1.9)
				_vent.pic = fire.side + randi() % int(fire.sides)
				_vent.k = 0.7 * aim
				_vent.rot = 0.0 if side < 0.0 else 3.0
				k.near_glow.add(Vector3(side * 0.012, -0.03, -0.01), Vector3(side, FxKit.any(0.18), 0), _vent)
		_spark.a = 0.007
		_spark.b = 0.003
		_spark.long = 0.018
		for i: int in fire.sparks:
			_spark.life = randf_range(0.05, 0.13)
			k.near_glow.add(tip, Vector3(FxKit.any(1.6), FxKit.any(1.6) * (1.0 - aim) - randf_range(0.6, 1.6) * aim, -randf_range(2.0, 7.0)), _spark)
		# One small puff from the hip, gone before the next but one.
		if aim < 0.6:
			_puff.life = randf_range(0.18, 0.3) * (1.0 + smokes * 0.12)
			_puff.a = star * 0.45
			_puff.b = star * (0.8 + smokes * 0.2)
			_puff.pic = FxKit.PUFF[randi() % 2]
			_puff.k = (0.07 + smokes * 0.035) * (1.0 - aim)
			_puff.spin = FxKit.any(1.5)
			k.near_smoke.add(Vector3(0, 0, -0.08), Vector3(FxKit.any(0.12), 0.1 + FxKit.any(0.06), -randf_range(0.6, 1.4)), _puff)
		at = p + dir * 0.7
	else:
		# From afar it is drawn larger to be seen at all, but never so large that it hides who fires.
		var s := burst * (1.05 + minf(0.7, far / 45.0)) * (1.0 - aim * 0.6)
		var dim := 1.0 - aim * 0.5
		_tongue.a = wide * s
		_tongue.b = wide * s * 1.2
		_tongue.long = long / wide
		_tongue.pic = fire.side + randi() % int(fire.sides)
		_tongue.k = 1.2 * dim
		_tongue.rot = _mirrored()
		k.glow.add(p, dir, _tongue)
		at = p + dir * long * 0.25
		_star.life = 0.05
		_star.a = star * s
		_star.b = star * s * 1.25
		_star.pic = FxKit.FRONT + randi() % 4
		_star.k = dim
		k.glow.add(at, Vector3.ZERO, _star)
		_halo.life = 0.075
		_halo.a = star * 2.2 * s
		_halo.b = star * 2.8 * s
		_halo.k = 0.4 * dim * dim
		k.glow.add(at, Vector3.ZERO, _halo)
		if far < 35.0:
			_spark.a = 0.012
			_spark.b = 0.004
			_spark.long = 0.02
			for i: int in fire.sparks:
				_spark.life = randf_range(0.06, 0.16)
				k.glow.add(at, Vector3(dir.x * randf_range(3.0, 9.0), dir.y * 6.0, dir.z * randf_range(3.0, 9.0)) + FxKit.any3(2.0), _spark)
	# The smoke that stays where it was fired.
	if far < 45.0 and aim < 0.5:
		for i in ceili(smokes / 2.0):
			_hang.life = randf_range(0.5, 1.0)
			_hang.b = randf_range(0.4, 0.65) * (0.7 + smokes * 0.2)
			_hang.pic = FxKit.PUFF[i & 1]
			# Thinner than the original's for our own: after half a second of fire it hung right beside the crosshair.
			_hang.k = 0.055 * (1.0 - aim) if held else 0.11
			_hang.spin = FxKit.any(0.6)
			k.smoke.add(at, Vector3(dir.x * randf_range(1.0, 3.0) + FxKit.any(0.25), dir.y * 2.0 + randf_range(0.05, 0.4), dir.z * randf_range(1.0, 3.0) + FxKit.any(0.25)), _hang)

## The way a round took. Those of enemies burn red. Only the one of the heavy rifle leaves a trail.
static func tracer(k: FxKit, from: Vector3, to: Vector3, gun: int, foe: bool, mine: bool) -> void:
	var l := from.distance_to(to)
	if l < 2.5:
		return
	var c := Vector3(12.0, 2.6, 0.4) if foe else Vector3(10.0, 5.4, 1.7)
	if gun == SlamK.VERDICT:
		k.beams.add(from, to, c * 1.3, 0.09, 0.13)
		k.beams.add(from, to, Vector3(0.85, 0.85, 0.87), 0.045, TRAIL, 0.0, 0.0, 0.42 if mine else 0.55, true)
		return
	var thick: float = 0.1 * float(FIRE.get(gun, FIRE[SlamK.RIPSAW]).line)
	if mine:
		# Seen along its way it would be a bar across the picture: ours starts some way out, thin and quick.
		if l > 7.0:
			k.beams.add(from.lerp(to, 3.5 / l), to, c, thick * 0.45, l / OWN_SPEED + 0.03, OWN_SPEED, minf(l * 0.35, 6.0))
		return
	k.beams.add(from, to, c, thick, l / SPEED + 0.02, SPEED, minf(l * 0.5, 7.0))
	k.beams.add(from, to, c * Vector3(0.5, 0.45, 0.4), thick * 0.5, 0.12, 0.0, 0.0, 0.3)

## A round that flies past our head: a hot line close by.
static func whip(k: FxKit, p: Vector3, dir: Vector3) -> void:
	k.glow.add(p, dir * 90.0, _whip)

## Our own gun gets hot. It cools when it rests, and then it smokes: one thin thread, never on the sights.
class Barrel:
	var heat: float = 0.0
	var last: float = -9.0
	var _next: float = 0.0

	func shot(now: float) -> void:
		heat = minf(26.0, heat + (1.0 if now - last < 0.4 else 0.4))
		last = now

	## `up` is which way is up for the gun.
	func update(k: FxKit, dt: float, up: Vector3, aim: float, seen: bool) -> void:
		var rest := k.now - last
		if rest < 0.0 or rest > 6.0:
			heat = 0.0
		heat = maxf(0.0, heat - dt * (4.5 if rest > 0.2 else 1.0))
		if not seen or heat < 5.0 or aim > 0.5 or rest < 0.12 or k.now < _next:
			return
		_next = k.now + 0.13
		FxShots._wisp.life = randf_range(0.9, 1.4)
		FxShots._wisp.b = randf_range(0.12, 0.17)
		FxShots._wisp.k = minf(0.3, heat * 0.022) * (1.0 - aim)
		k.near_smoke.add(Vector3(FxKit.any(0.004), 0, 0), up * 0.16 + Vector3(FxKit.any(0.02), 0, FxKit.any(0.02)), FxShots._wisp)
