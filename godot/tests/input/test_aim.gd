extends SlamTest
## How far so much of a hand turns the view.

func _w() -> PilotWays:
	return PilotWays.new()

func test_counts_to_radians() -> void:
	var w := _w()
	w.sens = 2.0
	# 2 on the scale of 0.022 degrees: 8182 counts are a whole turn, to the right for a move to the right.
	near(PilotAim.mouse_turn(w, 360.0 / 0.044, 0, 0, 1, false).x, -TAU, 1e-6, "a whole turn")
	near(PilotAim.mouse_turn(w, 0, 100, 0, 1, false).y, -deg_to_rad(4.4), 1e-6, "down")
	w.invert = true
	w.sens_y = 0.5
	near(PilotAim.mouse_turn(w, 0, 100, 0, 1, false).y, deg_to_rad(2.2), 1e-6, "the other way, half as fast")
	for cm: float in [20.0, 34.5, 60.0]:
		near(PilotAim.cm_per_turn(PilotAim.sens_for(cm, 800), 800), cm, 1e-6)
	near(PilotAim.cm_per_turn(4, 800), 12.99, 0.01)

func test_each_sight_has_its_own_speed() -> void:
	var w := _w()
	w.sens_ads = 1.0; w.sens_mid = 0.5; w.sens_far = 0.25
	w.pad_ads = 1.0; w.pad_mid = 0.5; w.pad_far = 0.25
	w.coef = 0.0
	var hip := PilotAim.mouse_turn(w, 100, 0, 0, 1, false).x
	for x: Array in [[1.3, 1.0], [2.5, 0.5], [4.2, 0.25]]:
		near(PilotAim.mouse_turn(w, 100, 0, 1, x[0], true).x, hip * x[1] / x[0], 1e-6, "mouse")
		near(PilotAim.pad_turn(w, 0.6, 0, 1, x[0], 1, 1, true).x, PilotAim.pad_turn(w, 0.6, 0, 0, 1, 1, 1, false).x * x[1] / x[0], 1e-6, "stick")
	near(PilotAim.mouse_turn(w, 100, 0, 0.5, 4.2, true).x, hip * (1.0 + (0.25 / 4.2 - 1.0) * 0.5), 1e-6, "half way")
	w.ads_timing = 1
	near(PilotAim.mouse_turn(w, 100, 0, 0.1, 4.2, true).x, hip * 0.25 / 4.2, 1e-6, "at once")
	near(PilotAim.mouse_turn(w, 100, 0, 0.9, 4.2, false).x, hip, 1e-6, "and gone at once")
	w.ads_timing = 2
	near(PilotAim.mouse_turn(w, 100, 0, 0.9, 4.2, true).x, hip, 1e-6, "only at the end")
	w.relative = false
	near(PilotAim.mouse_turn(w, 100, 0, 1, 1.3, true).x, hip, 1e-6, "legacy")

func test_same_move_same_place_on_the_screen() -> void:
	for across: float in [80.0, 100.0, 120.0]:
		for zoom: float in [1.3, 4.2]:
			var edge := func(z: float) -> float: return atan(tan(deg_to_rad(across) / 2.0) / z)
			near(PilotAim.scale(zoom, 16.0 / 9.0, across), edge.call(zoom) / edge.call(1.0), 1e-6)
	near(PilotAim.scale(2, 0, 100), 0.5)
	near(PilotAim.scale(2, 0.01, 100), 0.5, 0.001)

func test_dead_zones_count_from_their_own_edge() -> void:
	var w := _w()
	w.dead = 0.2; w.dead_move = 0.1; w.edge = 0.8
	eq(PilotAim.stick(w, 0.2, 0, true), Vector2.ZERO)
	eq(PilotAim.stick(w, 0.1, 0, false), Vector2.ZERO)
	near(PilotAim.stick(w, 0.8, 0, false).x, 1.0, 1e-6)
	near(PilotAim.stick(w, 0.8, 0, true).x, 1.0, 1e-6)
	near(PilotAim.stick(w, 0.45, 0, false).x, 0.5, 1e-6)

func test_the_curve() -> void:
	var w := _w()
	for c in 3:
		w.curve = c
		near(PilotAim.bend(w, 0), 0)
		near(PilotAim.bend(w, 1), 1.0, 1e-6, "curve %d ends at all of it" % c)
		for ads: float in [0.0, 1.0]:
			var was := 0.0
			var step := 0.0
			for i in 101:
				var now := -PilotAim.pad_turn(w, i / 100.0, 0, ads, 1.0 + ads * 0.3, 1, 1, ads > 0.0).x
				ok(now >= was, "never less for more")
				step = maxf(step, now - was)
				was = now
			ok(step / was < 0.065, "no step in curve %d" % c)
	w.curve = 2
	near(PilotAim.bend(w, 0.25), 0.62 * pow(0.25, 1.25) + 0.0125, 1e-6)
	# All the way out from the hip: 6 * 40 degrees a second, and a third more at the very edge.
	near(-PilotAim.pad_turn(w, 1, 0, 0, 1, 1, 1, false).x, deg_to_rad(6 * 40 * 1.35), 1e-6)
	near(-PilotAim.pad_turn(w, 0, 1, 0, 1, 1, 1, false).y, deg_to_rad(5 * 40 * 0.82), 1e-6)

func test_triggers() -> void:
	var t := PilotPads.Trigger.new()
	for x: Array in [[0.1, false], [0.3, true], [0.25, true], [0.1, false]]:
		eq(t.read(x[0], 0.2, false), x[1])
	t = PilotPads.Trigger.new()
	for x: Array in [[0.0, false], [0.3, true], [0.9, true], [0.95, true], [0.8, false], [0.75, false], [0.9, true], [1.0, true], [0.1, false]]:
		eq(t.read(x[0], 0.2, true), x[1], "quick at %s" % x[0])

func test_recoil_goes_back_to_the_hand() -> void:
	# Held down against a kick of 0.05: as the kick goes, the hand is turned up by what it had pulled, and the sight stays.
	var s := PilotSettle.new()
	var pitch := 0.0
	s.step(0, pitch, Vector2.ZERO, Vector2(0, 0.05), false)
	pitch -= 0.05
	s.step(0, pitch, Vector2(0, 0.05), Vector2(0, 0.05), false)
	var kick := 0.05
	for i in 60:
		var was := kick
		kick *= 0.8
		pitch += s.step(0, pitch, Vector2(0, was), Vector2(0, kick), true).y
		near(pitch + kick, 0.0, 1e-6, "held")
	# Left to climb, nothing is given back.
	s = PilotSettle.new()
	s.step(0, 0, Vector2.ZERO, Vector2(0, 0.05), false)
	eq(s.step(0, 0, Vector2(0, 0.05), Vector2(0, 0.02), true), Vector2.ZERO)
