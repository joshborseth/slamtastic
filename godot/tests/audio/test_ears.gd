extends SlamTest
## What really comes out of the mixer: where a sound seems to be, and whether the steps of an enemy get through a fight.
## The clock is the sound that was mixed, so a slow machine only makes these slower.

const RIGHT := Vector3(1.0, 0.0, 0.0)
var _taps: Dictionary = {}
var _got: Dictionary = {}

func _ready_() -> bool:
	if not Sfx.bank.here:
		print("skip  no sounds here: run tools/godot/sounds.sh")
		return false
	Sfx.set_process(false)
	Sfx.clear()
	Sfx.space.world = null
	Sfx.listen(Vector3(0.0, 1.6, 0.0), Vector3.FORWARD)
	return true

## Listens in on a bus, before its effects or after them.
func _tap(what: String, bus: StringName, first: bool) -> void:
	var c := AudioEffectCapture.new()
	c.buffer_length = 5.0
	var i := AudioServer.get_bus_index(bus)
	AudioServer.add_bus_effect(i, c, 0 if first else -1)
	_taps[what] = [bus, c]
	_got[what] = PackedVector2Array()

func _untap() -> void:
	for what: String in _taps:
		var i := AudioServer.get_bus_index(_taps[what][0])
		for n in range(AudioServer.get_bus_effect_count(i) - 1, -1, -1):
			if AudioServer.get_bus_effect(i, n) == _taps[what][1]:
				AudioServer.remove_bus_effect(i, n)
	_taps.clear()

func _done() -> void:
	_untap()
	Sfx.clear()
	Sfx.set_process(true)

## Lets so many seconds of sound go by. `then` is called for every piece with the seconds gone.
func _run(secs: float, then: Callable = Callable()) -> void:
	var tree := Sfx.get_tree()
	var clock := AudioEffectCapture.new()
	AudioServer.add_bus_effect(0, clock)
	var gone := 0.0
	var began := Time.get_ticks_msec()
	while gone < secs:
		if Time.get_ticks_msec() - began > 30000:
			ok(false, "the mixer stands still")
			break
		await tree.process_frame
		var n := clock.get_frames_available()
		if n == 0:
			continue
		clock.clear_buffer()
		var dt := n / AudioServer.get_mix_rate()
		gone += dt
		if then.is_valid():
			then.call(gone)
		Sfx._process(dt)
		for what: String in _taps:
			var c: AudioEffectCapture = _taps[what][1]
			_got[what].append_array(c.get_buffer(c.get_frames_available()))
	for n in range(AudioServer.get_bus_effect_count(0) - 1, -1, -1):
		if AudioServer.get_bus_effect(0, n) == clock:
			AudioServer.remove_bus_effect(0, n)

## The loudest (or with `least` the quietest) twentieth of a second of each ear, in dB.
static func _loud(d: PackedVector2Array) -> Vector2:
	var n := int(AudioServer.get_mix_rate() * 0.05)
	var top := Vector2.ZERO
	for i in range(0, d.size() - n + 1, n):
		var sum := Vector2.ZERO
		for j in range(i, i + n):
			sum += d[j] * d[j]
		top = top.max(sum / n)
	return Vector2(10.0 * log(maxf(1e-12, top.x)), 10.0 * log(maxf(1e-12, top.y))) / 2.302585092994046

func _step_at(at: Vector3, side: int = SoundMix.FOE) -> Vector2:
	_tap("out", &"Effects", false)
	Sfx.play("step_stone", { "at": at, "side": side })
	await _run(0.45)
	var got := _loud(_got.out)
	_untap()
	return got

func test_sides_of_a_step() -> void:
	if not _ready_():
		return
	Sfx.phones = true
	var right := await _step_at(Vector3(5.0, 0.0, 0.0))
	var left := await _step_at(Vector3(-5.0, 0.0, 0.0))
	var ahead := await _step_at(Vector3(0.0, 0.0, -5.0))
	ok(right.y - right.x > 6.0, "a step to the right: left ear %.1f dB, right ear %.1f dB" % [right.x, right.y])
	ok(left.x - left.y > 6.0, "a step to the left: left ear %.1f dB, right ear %.1f dB" % [left.x, left.y])
	ok(absf(ahead.x - ahead.y) < 1.5, "a step ahead: left ear %.1f dB, right ear %.1f dB" % [ahead.x, ahead.y])
	# The same with our back to where we looked: it is the head that counts.
	Sfx.look = Vector3.BACK
	var turned := await _step_at(Vector3(5.0, 0.0, 0.0))
	ok(turned.x - turned.y > 6.0, "turned round: left ear %.1f dB, right ear %.1f dB" % [turned.x, turned.y])
	# A strip at rest must do nothing: it cost most of a processor once.
	await _run(0.3)
	var busy := 0
	for s in Sfx._strips:
		busy += int(not AudioServer.is_bus_bypassing_effects(s.bus))
	eq(busy, 0, "strips at work with nothing to hear")
	_done()

func test_steps_get_quieter() -> void:
	if not _ready_():
		return
	var was := 99.0
	for d: float in [3.0, 8.0, 15.0, 25.0]:
		var got := await _step_at(Vector3(0.0, 0.0, -d))
		ok(got.x < was - 1.0, "a step at %d m: %.1f dB, before %.1f dB" % [d, got.x, was])
		was = got.x
	var friend := await _step_at(Vector3(0.0, 0.0, -8.0), SoundMix.OURS)
	var foe := await _step_at(Vector3(0.0, 0.0, -8.0))
	ok(foe.x - friend.x > 8.0, "at 8 m an enemy %.1f dB, a friend %.1f dB" % [foe.x, friend.x])
	_done()

## The steps of an enemy 15 metres to the right, while our own rifle fires a whole second: how loud they are once everything that presses the mix down has done so.
## At our own rifle's loudest they are this far below full scale and no further, in the nearer ear.
const THROUGH: float = -36.0
func test_step_through_a_rifle() -> void:
	if not _ready_():
		return
	var gap := SlamGuns.gun(SlamK.RIPSAW).gap
	var sound := MatchSound.new()
	var next := [0.0]
	var when := [0.5]
	var ear := [&""]
	var heard := func(w: Dictionary) -> void:
		if w.name == "step_stone":
			ear[0] = StringName(w.bus)
	Sfx.started.connect(heard)
	_tap("before", &"Effects", true)
	_tap("after", &"Effects", false)
	for s in Sfx._strips:
		if s.round_:
			_tap(s.name, s.name, false)
	await _run(1.3, func(t: float) -> void:
		while next[0] <= t and next[0] < 1.0:
			next[0] += gap
			sound.shot_own(SlamK.RIPSAW)
		if t >= when[0]:
			when[0] = 99.0
			Sfx.play("step_stone", { "at": Vector3(15.0, 0.0, 0.0), "side": SoundMix.FOE }))
	Sfx.started.disconnect(heard)
	sound.free()
	ok(ear[0] != &"", "the step was given up for the rifle")
	if ear[0] != &"":
		# How much the glue takes at its worst.
		var a := _loud(_got.before)
		var b := _loud(_got.after)
		var step := _loud(_got[String(ear[0])])
		var left_of_it := step.y + minf(0.0, b.y - a.y)
		print("      step %.1f dB, the mix takes %.1f dB, rifle %.1f dB" % [step.y, b.y - a.y, b.y])
		ok(left_of_it > THROUGH, "a step at 15 m is at %.1f dB while a rifle fires" % left_of_it)
	_done()
