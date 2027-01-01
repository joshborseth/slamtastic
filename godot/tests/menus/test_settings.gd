extends SlamTest
## Settings are kept, come back, and say once that they have changed.

const AT := "user://test_settings.cfg"

func _fresh() -> Node:
	var s: Node = load("res://app/settings.gd").new()
	s.path = AT
	s.read()
	return s

func _gone() -> void:
	if FileAccess.file_exists(AT):
		DirAccess.remove_absolute(ProjectSettings.globalize_path(AT))

func test_kept_and_back() -> void:
	_gone()
	var s := _fresh()
	eq(s.value("mouse/sens"), 2.01, "as it is at first")
	eq(s.value("nobody/knows", 7), 7, "the fallback")
	var jump := InputEventKey.new()
	jump.physical_keycode = KEY_J
	var shoot := InputEventMouseButton.new()
	shoot.button_index = MOUSE_BUTTON_XBUTTON1
	s.put("mouse/sens", 3.3)
	s.put("video/mode", "window")
	s.put("look/ours", Color("5ee87a"))
	s.put("name", "Halloran")
	s.put("nobody/knows", [1, 2])
	s.put("input/binds", { "jump": [jump, shoot] })
	s.write()
	s.free()
	var t := _fresh()
	near(t.value("mouse/sens"), 3.3, 1e-6, "a number")
	eq(t.value("video/mode"), "window", "a choice")
	eq(t.value("look/ours"), Color("5ee87a"), "a colour")
	eq(t.value("name"), "Halloran", "the name")
	eq(t.value("nobody/knows"), [1, 2], "one that is not in the list")
	var b: Array = t.value("input/binds").get("jump", [])
	eq(b.size(), 2, "both keys of an action")
	if b.size() == 2:
		ok(b[0] is InputEventKey and b[0].physical_keycode == KEY_J, "the key")
		ok(b[1] is InputEventMouseButton and b[1].button_index == MOUSE_BUTTON_XBUTTON1, "the button")
	t.free()
	_gone()

func test_says_so_once() -> void:
	_gone()
	var s := _fresh()
	var heard: Array[String] = []
	s.changed.connect(func(k: String) -> void: heard.append(k))
	s.put("video/fov", 110.0)
	eq(heard, ["video/fov"] as Array[String], "a change")
	s.put("video/fov", 110.0)
	eq(heard.size(), 1, "the same again")
	s.put("video/fov", 500.0)
	eq(s.value("video/fov"), 120.0, "no further than the list allows")
	s.reset("video/fov")
	eq(s.value("video/fov"), 100.0, "put back")
	eq(heard.size(), 3, "one for each")
	s.free()

func test_a_broken_file() -> void:
	var f := FileAccess.open(AT, FileAccess.WRITE)
	f.store_string("[mouse]\nsens=\"fast\"\n[video]\nquality=9\nfov=-4\n[pad]\naim_assist=3\n")
	f.close()
	var s := _fresh()
	eq(s.value("mouse/sens"), 2.01, "words for a number")
	eq(s.value("video/quality"), 2, "a choice there is not")
	eq(s.value("video/fov"), 65.0, "too little")
	eq(s.value("pad/aim_assist"), true, "a number for a switch")
	s.free()
	_gone()

func test_the_list() -> void:
	for key: String in ["mouse/sens", "mouse/ads_mult", "mouse/invert_y", "pad/sens_x", "pad/sens_y", "pad/deadzone", "pad/curve", "pad/aim_assist", "pad/rumble", "input/ads_toggle", "input/crouch_toggle", "input/sprint_toggle", "input/binds",
			"video/fov", "video/quality", "video/mode", "video/vsync", "video/max_fps", "video/scale", "audio/master", "audio/music", "audio/effects", "audio/voice", "audio/interface", "hud/stats", "look/ours", "look/theirs", "name"]:
		ok(not SettingsList.of(key).is_empty(), key + " is in the list")
	for d in SettingsList.all():
		eq(typeof(SettingsList.tidy(d.key, d.default)), typeof(d.default), d.key + " keeps what it is at first")
		eq(SettingsList.tidy(d.key, d.default), d.default, d.key + " keeps what it is at first")
		ok(d.kind == "hidden" or d.section in SettingsList.SECTIONS, d.key + " has a tab")
	eq(SettingsList.words("sens", 2.01), "6.70", "the speed of the mouse as players know it")
