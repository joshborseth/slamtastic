extends HandsTest
## What keys, sticks and buttons become, with every way of holding and switching a player can choose.

func test_keys_to_bits() -> void:
	begin()
	for x: Array in [["Space", SlamK.JUMP], ["C", SlamK.CROUCH], ["Mouse Left", SlamK.FIRE], ["Mouse Right", SlamK.ADS], ["R", SlamK.RELOAD], ["Q", SlamK.SWAP], ["V", SlamK.MELEE],
			["Mouse 4", SlamK.MELEE], ["G", SlamK.NADE], ["F", SlamK.TAC], ["E", SlamK.USE], ["2", SlamK.SWAP], ["1", 0], ["Tab", 0], ["P", 0]]:
		pilot._legs.still()
		eq(tap(x[0]), x[1], x[0])
		pilot._legs.still()
		keys()
		eq(keys(), 0, "nothing stays of " + x[0])
	body.slot = 1
	eq(tap("1"), SlamK.SWAP)
	eq(tap("2"), 0)
	key("W", true); key("D", true)
	var c := pilot.sample(view)
	eq([c.mx, c.my], [1.0, 1.0])
	key("A", true); key("W", false); key("S", true)
	c = pilot.sample(view)
	eq([c.mx, c.my], [0.0, -1.0])
	end()

func test_events_arrive_through_the_engine() -> void:
	begin()
	var e := Pilot.event_of("G")
	e.pressed = true
	Input.parse_input_event(e)
	Input.flush_buffered_events()
	eq(keys() & SlamK.NADE, SlamK.NADE)
	ok(Input.is_action_pressed("lethal"), "the action of Godot")
	e = Pilot.event_of("G")
	e.pressed = false
	Input.parse_input_event(e)
	Input.flush_buffered_events()
	eq(keys(), 0)
	eq(Input.use_accumulated_input, false)
	end()

func test_a_press_between_two_steps_counts() -> void:
	begin()
	key("Mouse Left", true); key("Mouse Left", false)
	ok(pilot.urgent, "does not wait")
	eq(keys(), SlamK.FIRE)
	ok(not pilot.urgent)
	eq(keys(), 0)
	key("W", true)
	ok(not pilot.urgent, "walking waits")
	end()

func test_left_and_right_are_two_keys() -> void:
	begin()
	key("W", true)
	key("Right Shift", true)
	eq(keys() & SlamK.SPRINT, 0)
	key("Left Shift", true)
	eq(keys() & SlamK.SPRINT, SlamK.SPRINT)
	for a: String in Pilot.ACTIONS:
		for code: String in Pilot.ACTIONS[a]:
			eq(Pilot.code_of(Pilot.event_of(code)), code, "there and back")
	for code: String in PilotPads.BUTTONS.keys() + PilotPads.TRIGGERS.keys():
		eq(Pilot.code_of(Pilot.event_of(code)), code, "there and back")
	end()

func test_mouse_turns_the_view_at_once() -> void:
	begin()
	var y := pilot.yaw
	move(100, 0); move(50, 0)
	near(wrapf(pilot.yaw - y, -PI, PI), -deg_to_rad(0.022 * 2.01 * 150), 1e-6, "every event counts, and the window's stretch does not")
	pilot.playing = false
	y = pilot.yaw
	move(100, 0)
	eq(pilot.yaw, y, "free in a menu")
	pilot.playing = true
	move(0, -100000)
	near(pilot.pitch, 1.5)
	end()

func test_a_stun_slows_the_hand() -> void:
	begin()
	pilot.face(0); move(40, 0)
	var free := pilot.yaw
	body.stun_t = 1.0
	keys()
	pilot.face(0); move(40, 0)
	near(pilot.yaw / free, 0.45, 1e-6)
	end()

func test_sights_slow_the_hand() -> void:
	begin()
	pilot.face(0); move(40, 0)
	var hip := pilot.yaw
	body.ads = 1.0
	key("Mouse Right", true)
	keys()
	pilot.face(0); move(40, 0)
	near(pilot.yaw / hip, PilotAim.scale(1.3, 1.33, 100), 1e-6)
	end()

func test_aim_held_or_switched() -> void:
	begin()
	key("Mouse Right", true); ok(keys() & SlamK.ADS != 0); key("Mouse Right", false); eq(keys() & SlamK.ADS, 0)
	pilot.ways.aim_toggle = true
	tap("Mouse Right"); ok(keys() & SlamK.ADS != 0, "stays"); eq(tap("Mouse Right") & SlamK.ADS, 0)
	tap("Mouse Right"); eq(tap("Q") & SlamK.ADS, 0, "another gun takes them down"); eq(keys() & SlamK.ADS, 0)
	tap("Mouse Right"); body.alive = 0; keys(); body.alive = 1; eq(keys() & SlamK.ADS, 0, "nobody comes back with them up")
	pilot.ways.pad_aim_toggle = true
	axis(JOY_AXIS_TRIGGER_LEFT, 1); ok(keys() & SlamK.ADS != 0); axis(JOY_AXIS_TRIGGER_LEFT, 0); ok(keys() & SlamK.ADS != 0)
	axis(JOY_AXIS_TRIGGER_LEFT, 1); eq(keys() & SlamK.ADS, 0)
	end()

func test_crouch_switches_or_is_held() -> void:
	begin()
	ok(tap("C") & SlamK.CROUCH != 0); ok(keys() & SlamK.CROUCH != 0); eq(tap("C") & SlamK.CROUCH, 0)
	pilot.ways.crouch_hold = true
	key("C", true); ok(keys() & SlamK.CROUCH != 0); ok(keys() & SlamK.CROUCH != 0); key("C", false); eq(keys() & SlamK.CROUCH, 0)
	end()

func test_sprint_held_switched_or_always() -> void:
	begin()
	key("W", true); eq(keys() & SlamK.SPRINT, 0)
	key("Left Shift", true); ok(keys() & SlamK.SPRINT != 0); key("Left Shift", false); eq(keys() & SlamK.SPRINT, 0)
	pilot.ways.sprint = PilotWays.PRESSED
	ok(tap("Left Shift") & SlamK.SPRINT != 0); ok(keys() & SlamK.SPRINT != 0)
	key("W", false); keys(); key("W", true); eq(keys() & SlamK.SPRINT, 0)
	pilot.ways.sprint = PilotWays.ALWAYS
	ok(keys() & SlamK.SPRINT != 0)
	key("W", false); eq(keys() & SlamK.SPRINT, 0)
	end()

func test_a_thumb_runs() -> void:
	begin()
	pilot.ways.pad_sprint = PilotWays.ALWAYS
	for x: Array in [[0, true], [30, true], [45, true], [52, true], [62, false], [80, false], [120, false]]:
		push(0, 0); push(0, 0)
		var a := deg_to_rad(x[0])
		var k := push(sin(a) * 0.93, -cos(a) * 0.93)
		eq(k & SlamK.SPRINT != 0, x[1], "at %d degrees" % x[0])
		if x[1]:
			near(pilot._push.length(), 1.0, 1e-6, "at full pace")
	push(0, 0)
	eq(push(0, -0.6) & SlamK.SPRINT, 0, "a walk")
	near(pilot._push.length(), (0.6 - 0.08) / 0.9, 1e-5)
	ok(Pilot.on_pad)
	var c := pilot.sample(view)
	near(c.my * 127.0, roundf(c.my * 127.0), 1e-6, "as the wire rounds it")
	end()

func test_a_controllers_run_ends_with_a_shot() -> void:
	begin()
	button(JOY_BUTTON_LEFT_STICK, true); ok(push(0, -1) & SlamK.SPRINT != 0); button(JOY_BUTTON_LEFT_STICK, false); ok(push(0, -1) & SlamK.SPRINT != 0)
	axis(JOY_AXIS_TRIGGER_RIGHT, 1); ok(push(0, -1) & SlamK.FIRE != 0); axis(JOY_AXIS_TRIGGER_RIGHT, 0); eq(push(0, -1) & SlamK.SPRINT, 0)
	end()

func test_buttons_and_layouts() -> void:
	begin()
	for x: Array in [[JOY_BUTTON_A, SlamK.JUMP], [JOY_BUTTON_X, SlamK.RELOAD], [JOY_BUTTON_Y, SlamK.SWAP], [JOY_BUTTON_LEFT_SHOULDER, SlamK.TAC], [JOY_BUTTON_RIGHT_SHOULDER, SlamK.NADE], [JOY_BUTTON_RIGHT_STICK, SlamK.MELEE]]:
		button(x[0], true); eq(keys(), x[1]); button(x[0], false); eq(keys(), 0)
	pilot.ways.layout = 2
	pilot.rewire()
	button(JOY_BUTTON_LEFT_SHOULDER, true); eq(keys(), SlamK.JUMP); button(JOY_BUTTON_LEFT_SHOULDER, false)
	pilot.ways.layout = 0
	pilot.ways.flip = true
	pilot.rewire()
	button(JOY_BUTTON_RIGHT_SHOULDER, true); eq(keys(), SlamK.FIRE); button(JOY_BUTTON_RIGHT_SHOULDER, false)
	end()

func test_any_controller_counts_for_the_actions() -> void:
	Pilot.define_actions()
	for code: String in ["Pad A", "Space"]:
		for device: int in [0, 1, 16]:
			var e := Pilot.event_of(code)
			e.device = device
			e.pressed = true
			ok(InputMap.event_is_action(e, "jump"), "%s of device %d" % [code, device])

func test_the_players_own_keys() -> void:
	var was: Variant = PilotWays.value("input/binds", {})
	Settings._kept["input/binds"] = {"jump": [Pilot.event_of("Mouse 4"), Pilot.event_of("Pad LB")], "melee": []}
	begin()
	eq(tap("Mouse 4"), SlamK.JUMP); eq(tap("Space"), 0); eq(tap("V"), 0); eq(tap("G"), SlamK.NADE)
	button(JOY_BUTTON_LEFT_SHOULDER, true); eq(keys() & SlamK.JUMP, SlamK.JUMP); button(JOY_BUTTON_LEFT_SHOULDER, false)
	button(JOY_BUTTON_RIGHT_STICK, true); eq(keys() & SlamK.MELEE, 0); button(JOY_BUTTON_RIGHT_STICK, false)
	# What the keys screen of the menus keeps is heard of while one plays.
	Settings._kept["input/binds"] = {}
	Settings._kept["mouse/sens"] = 4.0
	Settings.changed.emit("mouse/sens")
	eq(tap("Space"), SlamK.JUMP)
	eq(pilot.ways.sens, 4.0)
	Settings._kept.erase("mouse/sens")
	Settings._kept["input/binds"] = was
	end()

func test_the_reload_button_does_what_there_is_to_do() -> void:
	begin()
	view.m.mode = SlamK.M_FUSE
	view.m.thing = 3
	view.m.attack = 1
	view.m.thing_x = body.x
	view.m.thing_z = body.z
	button(JOY_BUTTON_X, true); eq(keys(), 0); button(JOY_BUTTON_X, false); eq(keys(), SlamK.RELOAD, "a press reloads")
	button(JOY_BUTTON_X, true)
	for i in 9: eq(keys(), 0)
	eq(keys(), SlamK.USE, "a hold defuses"); eq(keys(), SlamK.USE)
	button(JOY_BUTTON_X, false); eq(keys(), 0)
	pilot.ways.use_first = true
	button(JOY_BUTTON_X, true); eq(keys(), SlamK.USE); button(JOY_BUTTON_X, false); eq(keys(), 0)
	pilot.ways.use_toggle = true
	tap("E"); eq(keys(), SlamK.USE, "one press is enough"); eq(tap("E") & SlamK.USE, SlamK.USE); eq(keys(), 0)
	end()

func test_menus_and_a_lost_window_let_go() -> void:
	begin()
	var said: Array[String] = []
	pilot.pressed.connect(func(a: String) -> void: said.append(a))
	key("W", true); key("Mouse Left", true)
	ok(keys() & SlamK.FIRE != 0)
	pilot._notification(Node.NOTIFICATION_WM_WINDOW_FOCUS_OUT)
	pilot._notification(Node.NOTIFICATION_APPLICATION_FOCUS_OUT)
	eq(said.count("pause"), 1, "asks for the menu once")
	var c := pilot.sample(view)
	eq([c.keys, c.my], [0, 0.0])
	key("Mouse Left", true); eq(keys(), 0, "the click that comes back is no shot"); key("Mouse Left", false)
	pilot.playing = false
	key("W", true); eq(pilot.sample(view).my, 0.0)
	body.alive = 0
	eq(keys(), SlamK.IDLE | SlamK.WAIT, "down and in a menu: wait for me")
	pilot.playing = true
	eq(keys(), SlamK.IDLE)
	key("Escape", true); eq(said.count("pause"), 2); key("Escape", false)
	button(JOY_BUTTON_START, true); eq(said.count("pause"), 3); button(JOY_BUTTON_START, false)
	end()

func test_looks_ahead_on_coming_back() -> void:
	begin()
	pilot.face(1.0, 0.4)
	body.alive = 0
	keys()
	body.alive = 1
	body.yaw = -2.0
	var c := pilot.sample(view)
	near(c.yaw, -2.0, 1e-6); near(c.pitch, 0.0)
	end()

func test_the_wheel_is_one_press() -> void:
	begin()
	var e := Pilot.event_of("Wheel Down")
	e.pressed = true
	pilot._input(e); pilot._input(e)
	eq(keys(), SlamK.SWAP); eq(keys(), 0)
	pilot._input(e); eq(keys(), 0, "a loose wheel")
	end()

func test_whichever_was_touched_last() -> void:
	begin()
	axis(JOY_AXIS_RIGHT_X, 0.2); pilot.poll(0.016); ok(not Pilot.on_pad, "a tremble is no hand")
	axis(JOY_AXIS_RIGHT_X, 0.6); pilot.poll(0.016); ok(Pilot.on_pad)
	move(1, 0); ok(Pilot.on_pad, "nor is a desk that shakes")
	move(5, 0); ok(not Pilot.on_pad)
	end()

func test_rumble() -> void:
	begin()
	button(JOY_BUTTON_DPAD_UP, true); button(JOY_BUTTON_DPAD_UP, false)
	pilot.numb = true
	pilot.tremble(1, 1, 200)
	eq(Input.get_joy_vibration_strength(0), Vector2.ZERO)
	pilot.numb = false
	view.tell(SlamK.at(SlamK.E_SHOT, 0, SlamK.VERDICT, 0, 0, 0, 0))
	near(Input.get_joy_vibration_strength(0).y, 0.95, 1e-5, "strong")
	near(Input.get_joy_vibration_strength(0).x, 0.45, 1e-5, "weak")
	view.tell(SlamK.at(SlamK.E_DRY, 0, 0, 0, 0, 0, 0))
	near(Input.get_joy_vibration_strength(0).y, 0.95, 1e-5, "nothing weak cuts it short")
	Input.stop_joy_vibration(0)
	end()
