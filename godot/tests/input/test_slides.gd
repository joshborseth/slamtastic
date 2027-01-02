extends HandsTest
## Slides, cancels and jumps out of made-up hands, on the real floor with the real legs (sim/move.gd).

var world: SlamWorld
var said: PackedStringArray = []
var long := 0

func run_up() -> void:
	begin()
	var s := SlamBrush.new()
	s.x0 = -300; s.x1 = 300; s.z0 = -300; s.z1 = 300; s.y0 = -1; s.y1 = 0
	world = SlamWorld.pack([s] as Array[SlamBrush], PackedFloat32Array(), {"x0": -310.0, "z0": -310.0, "x1": 310.0, "z1": 310.0})
	body.x = 0; body.y = 0; body.z = 0; body.yaw = 0
	pilot.face(0)
	key("W", true); key("Left Shift", true)
	go(60)
	ok(SlamK.len2(body.vx, body.vz) > SlamK.RUN, "runs")
	said = []
	long = 0

func go(n: int) -> void:
	for i in n:
		var log := SlamLog.new()
		var c := pilot.sample(view)
		SlamMove.move_body(body, c, world, 0, log)
		# What sim/slam.gd does after everything else.
		body.held = c.keys
		for k in log.n():
			match log.list[k].kind:
				SlamK.E_SLIDE: said.append("slide")
				SlamK.E_CANCEL: said.append("cancel%d" % log.list[k].v)
				SlamK.E_JUMP: said.append("jump")
		if body.slide_t > 0.0: long += 1

func test_a_tap_slides_all_the_way() -> void:
	run_up()
	key("C", true); go(3); key("C", false); go(60)
	eq(said, PackedStringArray(["slide"]))
	ok(long >= 37, "the whole of it: %d steps" % long)
	ok(SlamK.len2(body.vx, body.vz) > SlamK.RUN and body.height > 1.7, "and runs on")
	end()

func test_held_all_the_way_stays_down() -> void:
	run_up()
	key("C", true); go(60); key("C", false); go(20)
	ok(body.height < 1.5, "still down")
	tap("C"); go(40)
	ok(body.height > 1.7, "and up")
	end()

func test_slide_crouch_jump_is_a_cancel() -> void:
	# The jump comes in the steps after the second press, and keeps the feet on the floor.
	for gap: int in [1, 3, 6]:
		run_up()
		key("C", true); go(3); key("C", false); go(7)
		key("C", true); go(gap); key("C", false)
		key("Space", true); go(3); key("Space", false); go(30)
		ok(said.has("slide") and said.has("cancel2"), "gap %d: %s" % [gap, said])
		ok(not said.has("jump"), "no leap: %s" % said)
		end()

func test_as_quick_as_a_hand_goes() -> void:
	run_up()
	for c: String in ["C", "C", "Space"]:
		key(c, true); go(1); key(c, false); go(1)
	go(30)
	ok(said.has("cancel2") and not said.has("jump"), "%s" % said)
	end()

func test_a_jump_in_a_slide_leaps() -> void:
	run_up()
	key("C", true); go(3); key("C", false); go(6); key("Space", true); go(3); key("Space", false); go(5)
	ok(said.has("jump"), "%s" % said)
	end()

func test_a_press_in_the_air_waits_for_the_floor() -> void:
	run_up()
	key("Space", true); go(3); key("Space", false); go(8)
	key("C", true); go(2); key("C", false); go(60)
	ok(said.has("jump") and said.has("slide"), "%s" % said)
	end()

func test_below_a_run_crouch_sits_and_a_jump_gets_up() -> void:
	run_up()
	key("Left Shift", false); key("W", false); go(40)
	tap("C"); go(20)
	ok(body.height < 1.5)
	key("Space", true); go(6); key("Space", false); go(20)
	ok(body.height > 1.7)
	ok(not said.has("jump"), "only up")
	end()
