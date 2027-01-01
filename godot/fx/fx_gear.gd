class_name FxGear
extends RefCounted
## Equipment: how each kind flies, so that everybody can tell what is coming, and what the stun does when it goes off. client/gfx/fx/gear.ts.

const COLD := Vector3(6.0, 9.0, 15.0)

static var _tail := FxBit.make({"a": 0.09, "many": 23, "c": Vector3(0.1, 0.095, 0.09), "k": 0.62, "windy": 0.6, "rise": 0.1})
static var _white := FxBit.make({"a": 0.12, "many": 24, "c": Vector3(0.78, 0.79, 0.8), "k": 0.55, "windy": 0.6, "drag": 2.0, "rise": 0.06})
static var _cold := FxBit.make({"b": 0.02, "c": COLD, "glow": 0.5, "drag": 2.0, "fall": 1.5})
## Light that is there for one picture only. Its life is a little longer than the clock can be off.
static var _lamp := FxBit.make({"life": 0.002, "pic": FxKit.SOFT, "fade": 0.0, "soft": 0.05})
static var _star := FxBit.make({"life": 0.09, "a": 2.6, "b": 3.6, "pic": FxKit.STAR, "c": Vector3(12.0, 14.0, 17.0), "soft": 0.3})
static var _rays := FxBit.make({"life": 0.16, "a": 2.2, "b": 4.4, "pic": FxKit.RAYS, "c": COLD, "k": 0.8, "soft": 0.3})
static var _halo := FxBit.make({"life": 0.12, "a": 3.0, "b": 4.0, "pic": FxKit.SOFT, "c": COLD, "k": 0.7, "soft": 0.6})
static var _over := FxBit.make({"how": FxBit.FLAT, "a": 1.0, "c": Vector3(2.6, 4.0, 7.0), "k": 0.75, "fade": 0.8, "soft": 0.01})
static var _ring := FxBit.make({"life": 0.3, "a": 0.8, "b": 6.5, "pic": FxKit.RING, "c": Vector3(1.8, 2.8, 5.0), "k": 0.5, "fade": 0.9, "soft": 0.2})
static var _sparks := FxBit.make({"b": 0.006, "how": FxBit.STREAK, "long": 0.024, "pic": FxKit.SPARK, "c": COLD, "fall": 10.0, "drag": 2.4, "bounce": 0.4, "fade": 0.5, "soft": 0.03})
static var _arc := FxBit.make({"pic": FxKit.ARC, "c": COLD, "soft": 0.1})
static var _puff := FxBit.make({"a": 0.5, "many": 24, "c": Vector3(0.74, 0.77, 0.82), "k": 0.2, "drag": 4.0, "windy": 0.6, "soft": 0.3})
static var _run := FxBit.make({"pic": FxKit.ARC, "c": COLD, "glow": 0.35, "soft": 0.02})
static var _blue := FxBit.make({"life": 0.1, "a": 0.9, "b": 1.1, "pic": FxKit.SOFT, "c": Vector3(1.1, 2.1, 4.6), "k": 0.5, "glow": 0.7, "soft": 0.4})
static var _jets := FxBit.make({"a": 0.4, "many": 26, "c": Vector3(0.74, 0.75, 0.76), "k": 0.5, "drag": 4.0, "soft": 0.3})
static var _cloud := FxBit.make({"many": 28, "c": Vector3(0.7, 0.71, 0.72), "k": 0.9, "drag": 1.5, "rise": 0.25, "fade": 0.4, "soft": 0.6})

## Whether the light on a frag is on, `age` seconds after it was thrown. It blinks faster and faster as its time runs out.
static func lit(age: float) -> bool:
	return sin(age * age * 9.0 + age * 6.0) > 0.4

## Something in the air, or lying there, told in every frame. A frag draws a thin line of dark smoke and blinks orange, a stun leaves cold sparks, a smoke a thick white tail.
static func trail(k: FxKit, kind: int, from: Vector3, to: Vector3, age: float) -> void:
	# What we have just let go of is right before our eye: there its light would fill the picture. What lies at our feet later on still warns us.
	var off := to.distance_to(k.eye)
	var far := maxf(clampf((off - 1.0) / 6.0, 0.0, 1.0), clampf((age - 0.4) / 0.2, 0.0, 1.0))
	var l := from.distance_to(to)
	var moves := l > 0.0001 and l < 3.0 and off > 1.4
	if kind == SlamK.T_SMOKE:
		if moves:
			for i in _every(l, 0.12):
				_white.life = randf_range(0.5, 0.8)
				_white.b = randf_range(0.34, 0.5)
				_white.pic = FxKit.PUFF[randi() % 2] + 8
				_white.spin = FxKit.any(1.2)
				k.smoke.add(from.lerp(to, randf()), Vector3(FxKit.any(0.25), randf_range(0.0, 0.3), FxKit.any(0.25)), _white)
		return
	if kind == SlamK.T_STUN:
		if moves:
			for i in _every(l, 0.16):
				_cold.life = randf_range(0.2, 0.45)
				_cold.a = randf_range(0.05, 0.1)
				_cold.pic = FxKit.GLINT if randf() < 0.5 else FxKit.SPECK
				k.glow.add(from.lerp(to, randf()), FxKit.any3(0.6), _cold)
			# A line of light behind it. Its pieces overlap, so it burns evenly.
			if randf() < l / 0.35:
				k.beams.add(to + (from - to) * 1.3 / l, to, Vector3(2.4, 4.6, 9.0), 0.05, 0.26)
		_lamp.a = 0.3
		_lamp.b = 0.3
		_lamp.c = Vector3(3.0, 5.4, 10.0)
		_lamp.k = 0.8 * far
		_lamp.glow = 0.4
		k.glow.add(to, Vector3.ZERO, _lamp)
		return
	var on := lit(age)
	if moves:
		for i in _every(l, 0.1):
			_tail.life = randf_range(0.5, 0.8)
			_tail.b = randf_range(0.24, 0.34)
			_tail.pic = FxKit.PUFF[randi() % 2] + 9
			_tail.spin = FxKit.any(1.0)
			k.smoke.add(from.lerp(to, randf()), Vector3(FxKit.any(0.06), 0.1, FxKit.any(0.06)), _tail)
	_lamp.a = 0.5 if on else 0.2
	_lamp.b = _lamp.a
	_lamp.c = Vector3(11.0, 3.6, 0.5)
	_lamp.k = (1.0 if on else 0.6) * far
	_lamp.glow = 0.4
	k.glow.add(to, Vector3.ZERO, _lamp)
	if on:
		k.flares.add(to + Vector3(0, 0.3, 0), Vector3(4.0, 1.1, 0.15) * far, 2.5)

## How many bits fall on a way of `l` metres with one every `gap`: right on average, however short the way of one frame is.
static func _every(l: float, gap: float) -> int:
	return int(l / gap + randf())

## The stun goes off: hard, white and over at once, so it is seen by everybody and blinds nobody.
static func stun(k: FxKit, at: Vector3) -> void:
	var ground := k.floor_at(at)
	var mid := Vector3(at.x, maxf(at.y, ground + 0.35), at.z)
	k.flares.add(mid + Vector3(0, 0.3, 0), Vector3(190.0, 250.0, 380.0), 15.0, 0.16)
	k.flares.add(mid + Vector3(0, 0.3, 0), Vector3(14.0, 20.0, 34.0), 9.0, 0.5)
	k.glow.add(mid, Vector3.ZERO, _star)
	k.glow.add(mid, Vector3.ZERO, _rays)
	k.glow.add(mid, Vector3.ZERO, _halo)
	# Two rings: one runs over the ground as far as it reaches, the other stands in the air.
	if at.y - ground < 1.4:
		for i in 2:
			_over.life = 0.42 - i * 0.1
			_over.b = 14.0 - i * 5.0
			_over.pic = FxKit.SHOCK if i else FxKit.RING
			_over.wait = i * 0.05
			k.glow.add(Vector3(at.x, ground + 0.05, at.z), Vector3.UP, _over)
	k.glow.add(mid, Vector3.ZERO, _ring)
	_sparks.ground = ground + 0.02
	for i in k.some(at, 44):
		var y := randf_range(-0.4, 1.0)
		var a := randf() * TAU
		var q := sqrt(1.0 - minf(1.0, y * y))
		_sparks.life = randf_range(0.15, 0.55)
		_sparks.a = randf_range(0.014, 0.03)
		k.glow.add(mid, Vector3(cos(a) * q, y, sin(a) * q) * randf_range(4.0, 15.0), _sparks)
	for i in 7:
		_arc.life = randf_range(0.07, 0.16)
		_arc.a = randf_range(0.5, 1.1)
		_arc.b = randf_range(0.6, 1.3)
		_arc.wait = randf_range(0.0, 0.22)
		k.glow.add(mid + FxKit.any3(1.1) * Vector3(1.0, 0.7, 1.0), Vector3.ZERO, _arc)
	for i in 5:
		var a := i * 1.256 + FxKit.any(0.4)
		_puff.life = randf_range(0.45, 0.75)
		_puff.b = randf_range(1.0, 1.5)
		_puff.pic = FxKit.PUFF[i & 1] + 8
		_puff.spin = FxKit.any(0.7)
		k.smoke.add(mid, Vector3(cos(a) * 2.6, randf_range(0.2, 0.9), sin(a) * 2.6), _puff)

## Somebody whom a stun has caught, in every frame that it lasts: small arcs run over them, front and back, so both sides see who cannot run. `at` is between the feet, `h` how tall they stand.
static func dazed(k: FxKit, at: Vector3, h: float, dt: float) -> void:
	if randf() < dt * 60.0:
		var a := randf() * TAU
		_run.life = randf_range(0.06, 0.13)
		_run.a = randf_range(0.32, 0.6)
		_run.b = randf_range(0.36, 0.66)
		k.glow.add(at + Vector3(cos(a) * 0.3, randf_range(0.35, 0.95) * h, sin(a) * 0.3), Vector3.ZERO, _run)
	if randf() < dt * 30.0:
		k.glow.add(at + Vector3(0, h * randf_range(0.55, 0.8), 0), Vector3.ZERO, _blue)
	k.flares.add(at + Vector3(0, h * 0.7, 0), Vector3(0.7, 1.2, 2.4), 1.8)

## The can of smoke bursts: jets of white to every side, and the cloud is behind them.
static func hiss(k: FxKit, at: Vector3) -> void:
	k.flares.add(at + Vector3(0, 0.3, 0), Vector3(14.0, 13.0, 12.0), 5.0, 0.12)
	var ground := k.floor_at(at)
	_jets.sun = maxf(0.2, k.sun(at + Vector3(0, 0.6, 0)))
	for i in 14:
		var a := i / 14.0 * TAU + FxKit.any(0.2)
		var s := randf_range(4.0, 8.0)
		_jets.life = randf_range(0.6, 1.0)
		_jets.b = randf_range(1.1, 1.7)
		_jets.pic = FxKit.PUFF[i & 1] + 6
		_jets.spin = FxKit.any(0.6)
		k.smoke.add(Vector3(at.x + cos(a) * 0.2, maxf(at.y, ground + 0.25), at.z + sin(a) * 0.2), Vector3(cos(a) * s, randf_range(0.2, 1.8), sin(a) * s), _jets)

## Smoke that stands, told twenty times a second. Nobody is handed a smoke yet: a grey puff as wide as the rules say, and not the original's cloud that fills a room round its corners.
static func cloud(k: FxKit, at: Vector3, left: float) -> void:
	var grown := clampf((SlamK.SMOKE_TIME - left) / 1.2, 0.25, 1.0)
	var r := SlamK.SMOKE_WIDE * grown
	_cloud.life = minf(2.0, maxf(0.5, left))
	_cloud.sun = maxf(0.3, k.sun(at + Vector3(0, 1.5, 0)))
	var a := randf() * TAU
	var o := sqrt(randf()) * r * 0.7
	_cloud.a = 1.6 * grown
	_cloud.b = randf_range(2.6, 3.4) * grown
	_cloud.pic = FxKit.PUFF[randi() % 2]
	_cloud.spin = FxKit.any(0.3)
	k.smoke.add(at + Vector3(cos(a) * o, randf_range(0.3, 2.2) * grown, sin(a) * o), Vector3(FxKit.any(0.3), 0.1, FxKit.any(0.3)), _cloud)
