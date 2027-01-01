class_name FxImpacts
extends RefCounted
## A bullet meets something solid. Every kind of surface answers in its own way. client/gfx/fx/impacts.ts.

## How much each surface gives: dust in the air, a jet of it, solid bits, sparks, and the hole that stays.
const WAYS := {
	"stone": {"dust": 1.0, "jet": 1.0, "chips": 7, "sparks": 4, "mark": "stone", "small": 0.25, "large": 0.37, "chip": FxChips.LUMP},
	"brick": {"dust": 1.1, "jet": 1.05, "chips": 8, "sparks": 2, "mark": "stone", "small": 0.25, "large": 0.37, "chip": FxChips.LUMP},
	"plaster": {"dust": 1.5, "jet": 1.15, "chips": 8, "sparks": 0, "mark": "plaster", "small": 0.28, "large": 0.42, "chip": FxChips.FLAKE},
	"metal": {"dust": 0.28, "jet": 0.0, "chips": 0, "sparks": 14, "mark": "metal", "small": 0.24, "large": 0.32, "chip": FxChips.LUMP},
	"wood": {"dust": 0.55, "jet": 0.65, "chips": 9, "sparks": 0, "mark": "wood", "small": 0.3, "large": 0.42, "chip": FxChips.SPLINTER},
	"dirt": {"dust": 0.9, "jet": 1.35, "chips": 11, "sparks": 0, "mark": "dirt", "small": 0.28, "large": 0.4, "chip": FxChips.GRAIN},
	"glass": {"dust": 0.35, "jet": 0.35, "chips": 14, "sparks": 0, "mark": "glass", "small": 0.26, "large": 0.4, "chip": FxChips.SHARD},
	"cloth": {"dust": 0.6, "jet": 0.4, "chips": 5, "sparks": 0, "mark": "cloth", "small": 0.13, "large": 0.18, "chip": FxChips.FLAKE},
}
## How hard each gun hits a wall, next to a rifle.
const POWER := {SlamK.RIPSAW: 1.0, SlamK.HORNET: 0.75, SlamK.VERDICT: 1.9, SlamK.SIDEKICK: 0.8}
## Seconds a hole stays.
const STAYS := 45.0
const STREAK_LONG := 0.022

static var _sparks := FxBit.make({"b": 0.004, "how": FxBit.STREAK, "pic": FxKit.SPARK, "heat": 0.7, "glow": 0.4, "fall": 11.0, "drag": 1.1, "bounce": 0.45, "fade": 0.5, "soft": 0.02})
static var _white := FxBit.make({"life": 0.06, "a": 0.22, "b": 0.36, "c": Vector3(11.0, 6.2, 2.2), "k": 0.9, "soft": 0.02})
static var _halo := FxBit.make({"life": 0.1, "a": 0.5, "b": 0.7, "pic": FxKit.SOFT, "c": Vector3(3.0, 1.3, 0.35), "k": 0.6, "soft": 0.15})
static var _ember := FxBit.make({"a": 0.016, "b": 0.007, "pic": FxKit.EMBER, "c": Vector3(10.0, 4.0, 0.9), "heat": 1.0, "fall": 9.0, "drag": 1.0, "bounce": 0.4, "fade": 0.4, "soft": 0.02})
static var _hot := FxBit.make({"life": 0.45, "a": 0.1, "b": 0.05, "pic": FxKit.SOFT, "c": Vector3(5.0, 1.8, 0.35), "k": 0.7, "heat": 0.8, "soft": 0.02})
static var _glint := FxBit.make({"life": 0.045, "a": 0.13, "b": 0.2, "pic": FxKit.GLINT, "c": Vector3(7.0, 4.2, 1.8), "k": 0.8, "soft": 0.02})
static var _spikes := FxBit.make({"many": 14, "drag": 4.0, "soft": 0.04})
static var _jet := FxBit.make({"how": FxBit.JET, "many": 29, "drag": 3.0, "soft": 0.05})
static var _kick := FxBit.make({"pic": FxKit.KICK, "many": 32, "rot": 0.0, "soft": 0.1})
static var _dust := FxBit.make({"many": 21, "drag": 4.0, "windy": 0.8, "soft": 0.25})
static var _grit := FxBit.make({"b": 0.03, "how": FxBit.STREAK, "pic": FxKit.PUFF[1] + 20, "k": 0.55, "drag": 6.0, "soft": 0.02})
static var _shine := FxBit.make({"a": 0.03, "b": 0.06, "c": Vector3(2.2, 2.8, 3.0), "fall": 9.0})

## Places that were hit just now, and how many rounds still hang there as dust.
static var _hung_at: PackedVector3Array = [Vector3.ZERO, Vector3.ZERO, Vector3.ZERO, Vector3.ZERO, Vector3.ZERO, Vector3.ZERO, Vector3.ZERO, Vector3.ZERO]
static var _hung: PackedFloat32Array = [0, 0, 0, 0, 0, 0, 0, 0]
static var _hung_when: float = 0.0

## How thick the dust of one more round may be: it adds to what hangs there already, or a burst into one spot would hide what we shoot at.
static func _thin(now: float, at: Vector3) -> float:
	var fade := exp(minf(0.0, _hung_when - now) / 0.9)
	_hung_when = now
	var here := -1
	var least := 0
	for i in _hung.size():
		_hung[i] *= fade
		if _hung[i] < _hung[least]:
			least = i
		if here < 0 and _hung[i] > 0.05 and _hung_at[i].distance_squared_to(at) < 0.5:
			here = i
	if here < 0:
		here = least
	var k := 1.0 / (1.0 + 0.45 * _hung[here])
	_hung_at[here] = at
	_hung[here] += 1.0
	return k

## Sparks that fly off, fall, bounce and die.
static func sparks(k: FxKit, at: Vector3, way: Vector3, many: int, speed: float, wide: float, ground: float, c: Vector3 = Vector3(11.0, 5.4, 1.5), long: float = STREAK_LONG) -> void:
	_sparks.c = c
	_sparks.long = long
	_sparks.ground = ground + 0.01
	for i in many:
		var s := pow(randf_range(0.25, 1.0), 1.3) * speed
		_sparks.life = randf_range(0.14, 0.75)
		_sparks.a = randf_range(0.008, 0.016)
		k.glow.add(at, way * s + FxKit.any3(wide) + Vector3(0, 0.4, 0), _sparks)

## `way` is how the bullet flew, `tint` the paint on what it hit, `gun` what fired it.
static func impact(k: FxKit, at: Vector3, n: Vector3, mat: String, way: Vector3, tint: Color, gun: int) -> void:
	var kind := FxSurface.of(mat)
	var w: Dictionary = WAYS[kind]
	var c := FxSurface.dust(mat, tint)
	var far := k.eye.distance_to(at)
	var power: float = POWER.get(gun, 1.0)
	var p := at + n * 0.02
	var sun := k.sun(at + n * 0.15)
	var ground := k.floor_at(p)
	var wall := absf(n.y) < 0.6
	var metal := kind == "metal"
	# Most of it comes back along the wall's normal, some goes on the way a ball would bounce.
	var out := (n * 1.4 + way - n * 2.0 * way.dot(n)).normalized()
	var less := _thin(k.now, at)
	if far < 70.0:
		var paint := Color.WHITE if metal or kind == "glass" or kind == "cloth" else Color(0.42 + c.x, 0.42 + c.y, 0.42 + c.z).linear_to_srgb()
		k.holes.put(at, n, randf_range(w.small, w.large) * (0.75 + power * 0.25), "dent" if metal and power > 1.4 else String(w.mark), STAYS, paint, Vector3.UP if kind == "wood" and wall else Vector3.ZERO)
	# One bright instant, so the eye goes there.
	if metal:
		_white.pic = FxKit.FRONT + randi() % 4
		k.glow.add(p, Vector3.ZERO, _white)
		k.glow.add(p, Vector3.ZERO, _halo)
		k.glow.add(at + n * 0.01, Vector3.ZERO, _hot)
		k.flares.add(at + n * 0.35, Vector3(5.0, 2.8, 1.0), 3.5, 0.09)
	elif w.sparks > 0:
		k.glow.add(p, Vector3.ZERO, _glint)
	sparks(k, p, out, k.some(p, w.sparks * power) if w.sparks > 0 else 0, 8.5 if metal else 5.0, 2.6 if metal else 1.6, ground)
	if metal:
		_ember.ground = ground + 0.01
		for i in 3:
			_ember.life = randf_range(0.6, 1.2)
			k.glow.add(p, Vector3(out.x * randf_range(1.0, 3.0) + FxKit.any(1.4), randf_range(1.0, 3.4), out.z * randf_range(1.0, 3.0) + FxKit.any(1.4)), _ember)
	var jet: float = w.jet
	if jet > 0.0:
		# Streams of dust to every side at once, then a thin cloud that is soon gone: whoever is shot at must not vanish in it.
		var big := jet * (0.7 + power * 0.3)
		_spikes.c = c
		_spikes.sun = sun
		for i in 2 if wall else 1:
			_spikes.life = randf_range(0.4, 0.55) + i * 0.14
			_spikes.a = (0.54 - i * 0.15) * big
			_spikes.b = randf_range(0.68, 0.84) * (1.0 - i * 0.2) * big
			_spikes.pic = FxKit.SPIKES[i] + 2
			_spikes.k = (0.74 - i * 0.24) * less
			_spikes.fall = i
			k.smoke.add(p + n * (0.05 + i * 0.12), n * i * 1.4, _spikes)
		_jet.life = randf_range(0.34, 0.5)
		_jet.a = 0.27 * big
		_jet.b = randf_range(0.36, 0.5) * big
		_jet.long = randf_range(2.2, 3.0)
		_jet.pic = FxKit.JETS[randi() % 2] + 3
		_jet.c = c
		_jet.sun = sun
		_jet.k = 0.5 * less
		_jet.rot = 0.0 if randf() < 0.5 else 3.0
		k.smoke.add(p, out * 0.4, _jet)
		if not wall:
			_kick.life = randf_range(0.7, 1.0)
			_kick.a = 0.35 * jet
			_kick.b = 0.62 * jet
			_kick.c = c
			_kick.sun = sun
			_kick.ground = at.y if n.y > 0.6 else FxKit.NO_FLOOR
			_kick.k = 0.34 * less
			k.smoke.add(p + n * 0.1 * jet, Vector3.ZERO, _kick)
	var dust: float = w.dust
	if dust > 0.1:
		_dust.c = c
		_dust.sun = sun
		_dust.a = 0.4 * sqrt(dust)
		_dust.k = 0.2 * minf(1.25, dust) * less
		_dust.fall = 0.3 if kind == "dirt" else 0.0
		for i in k.some(p, 2):
			_dust.life = randf_range(0.6, 1.3)
			_dust.b = randf_range(0.6, 1.0) * sqrt(dust)
			_dust.pic = FxKit.PUFF[i & 1] + 11
			_dust.spin = FxKit.any(0.7)
			k.smoke.add(p, out * randf_range(0.8, 2.6) + FxKit.any3(0.4), _dust)
	# Grit that shoots out in straight lines.
	if dust > 0.3:
		_grit.c = c
		_grit.sun = sun
		for i in k.some(p, 9):
			_grit.life = randf_range(0.08, 0.22)
			_grit.a = randf_range(0.014, 0.03)
			_grit.long = randf_range(0.035, 0.06)
			k.smoke.add(p, out * randf_range(4.0, 11.0) + FxKit.any3(6.0), _grit)
	if far < 50.0 and w.chips > 0:
		for i in k.some(p, w.chips * (0.6 + power * 0.4)):
			k.chips.chip(w.chip, p, out * randf_range(0.8, 6.0) + FxKit.any3(1.4) + Vector3(0, 0.9, 0), c, ground)
	if kind == "glass":
		for i in 5:
			_shine.life = randf_range(0.12, 0.4)
			_shine.pic = FxKit.GLINT if i & 1 else FxKit.SHARD
			_shine.k = 0.4 + sun * 0.6
			_shine.spin = FxKit.any(9.0)
			k.glow.add(p, Vector3(out.x * randf_range(0.5, 3.0) + FxKit.any(1.2), randf_range(0.0, 2.0), out.z * randf_range(0.5, 3.0) + FxKit.any(1.2)), _shine)
