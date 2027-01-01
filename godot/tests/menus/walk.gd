extends Node
## Goes the whole way through the real program with keys, mouse and controller as the system sends them, and says at each step where it is and what the mouse does.
## Without a screen it takes a minute; with `--shots` it takes a picture of every step.
##
##   godot --headless --path godot res://tests/menus/walk.tscn -- --robot --part practice --mode hp
##   godot/tools/shot.sh res://tests/menus/walk.tscn /abs/unused.png 1 1280 720 --robot --part series --shots /abs/dir
##
##   --part practice    menu, practice in one mode (--mode hp|snd|ctrl|tdm), pause, settings, focus lost and back, the end, home, quit
##   --part series      a best of five from the lobby to its end, and home
##   --part host        hosts on port 5290, as the button does, and waits for one guest, plays, and is left
##   --part join        joins 127.0.0.1 (--port for another than 5290), changes team, gets ready, plays, and leaves
##   --part video       every row that changes the window or the picture, and what the system says of it afterwards
##   --part screens     every page with a made-up lobby (--only a,b,c)
##   --pics a,b,c       only of the steps with one of these in their name is a picture taken: each costs a minute
## Settings are kept in a file of its own, so nobody's are touched. Leaves with 1 when something was not as it should be.

const MODES := { "hp": 0, "snd": 1, "ctrl": 5, "tdm": 4 }

var _args: Dictionary[String, String] = {}
var _bad: int = 0
var _done: bool = false
var _n: int = 0
var _shots: String = ""
var _began: int = 0

func shot_ready() -> bool:
	return _done

func _ready() -> void:
	var all := OS.get_cmdline_user_args()
	for i in all.size():
		if all[i].begins_with("--"):
			_args[all[i].trim_prefix("--")] = all[i + 1] if i + 1 < all.size() and not all[i + 1].begins_with("--") else ""
	_shots = _args.get("shots", "")
	_began = Time.get_ticks_msec()
	Settings.path = "user://walk_%d.cfg" % OS.get_process_id()
	Settings._kept = { "name": _args.get("name", "Halloran") }
	if _shots != "":
		DirAccess.make_dir_recursive_absolute(_shots)
		_draw(false)
	elif DisplayServer.get_name() == "headless":
		Engine.max_fps = 60
	_go.call_deferred()

func _go() -> void:
	match _args.get("part", "practice"):
		"practice": await _practice()
		"series": await _series()
		"host": await _host()
		"join": await _join()
		"video": await _video()
		"screens": await _screens()
	App.stop()
	Net.leave()
	for i in 5:
		await get_tree().process_frame
	print("WALK %s: %d steps, %d wrong, %d s" % [_args.get("part", "practice"), _n, _bad, (Time.get_ticks_msec() - _began) / 1000])
	if FileAccess.file_exists(Settings.path):
		DirAccess.remove_absolute(ProjectSettings.globalize_path(Settings.path))
	Settings._dirty = -1.0
	_draw(true)
	_done = true
	if get_tree().current_scene == self:
		get_tree().quit(1 if _bad > 0 else 0)

# ---- Tools ----

func _process(_dt: float) -> void:
	# The flow sets a limit of its own wherever it goes. Nobody looks between the pictures, and tools/shot.gd waits only for so many frames.
	if _shots != "" and not _done:
		Engine.max_fps = 12

func _draw(on: bool) -> void:
	RenderingServer.render_loop_enabled = on
	get_viewport().disable_3d = not on or App.at in ["home", "lobby", "off", "joining"]

func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame

func _until(what: Callable, name: String, seconds: float = 90.0) -> bool:
	var end := Time.get_ticks_msec() + int(seconds * 1000.0)
	while not what.call():
		if Time.get_ticks_msec() > end:
			_wrong("never came: " + name)
			return false
		await get_tree().process_frame
	return true

func _wrong(what: String) -> void:
	_bad += 1
	print("WRONG ", what)

func _is(got: Variant, want: Variant, what: String) -> void:
	if got != want:
		_wrong("%s: %s, not %s" % [what, got, want])

func _page() -> String:
	return str(App.page().name) if App.page() != null else ""

func _mouse() -> String:
	return ["visible", "hidden", "captured", "confined", "confined hidden"][Input.mouse_mode]

## Only a real screen has a mouse to hold.
func _mouse_is(want: String, what: String) -> void:
	if DisplayServer.get_name() != "headless":
		_is(_mouse(), want, "mouse " + what)

## What is there now, and a picture of it.
func _step(name: String, frames: int = 3) -> void:
	_n += 1
	var f := get_viewport().gui_get_focus_owner()
	print("%3d s  %02d %-22s at %-8s page %-9s mouse %-8s focus %s" % [(Time.get_ticks_msec() - _began) / 1000, _n, name, App.at, _page(), _mouse(), f.name if f != null else &"-"])
	if _shots == "" or not (_args.get("pics", "") == "" or Array(_args.pics.split(",")).any(func(w: String) -> bool: return w in name)):
		return
	var g := App._game
	# Until it is drawn, seconds later, the match stands still.
	if is_instance_valid(g):
		g.process_mode = Node.PROCESS_MODE_DISABLED
	_draw(true)
	for i in frames:
		await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png("%s/%02d_%s.png" % [_shots, _n, name])
	_draw(false)
	if is_instance_valid(g):
		g.process_mode = Node.PROCESS_MODE_INHERIT

func _key(k: Key) -> void:
	for down: bool in [true, false]:
		var e := InputEventKey.new()
		e.keycode = k
		e.physical_keycode = k
		e.pressed = down
		Input.parse_input_event(e)
		await _frames(2)

func _keys(all: Array) -> void:
	for k: Key in all:
		await _key(k)

func _type(text: String) -> void:
	for c in text:
		var e := InputEventKey.new()
		e.unicode = c.unicode_at(0)
		e.keycode = e.unicode as Key
		e.pressed = true
		Input.parse_input_event(e)
		await _frames(1)

func _button(b: JoyButton) -> void:
	for down: bool in [true, false]:
		var e := InputEventJoypadButton.new()
		e.button_index = b
		e.pressed = down
		e.pressure = 1.0 if down else 0.0
		Input.parse_input_event(e)
		await _frames(2)

func _click(at: Vector2) -> void:
	at = get_viewport().get_screen_transform() * at
	var m := InputEventMouseMotion.new()
	m.position = at
	m.global_position = at
	m.relative = Vector2(9, 9)
	Input.parse_input_event(m)
	await _frames(1)
	for down: bool in [true, false]:
		var e := InputEventMouseButton.new()
		e.button_index = MOUSE_BUTTON_LEFT
		e.pressed = down
		e.position = at
		e.global_position = at
		Input.parse_input_event(e)
		await _frames(2)

## Another window comes to the front, or this one does again.
func _focus(on: bool) -> void:
	get_tree().root.propagate_notification(NOTIFICATION_APPLICATION_FOCUS_IN if on else NOTIFICATION_APPLICATION_FOCUS_OUT)
	await _frames(2)

func _chosen(name: String) -> void:
	var f := get_viewport().gui_get_focus_owner()
	_is(str(f.name) if f != null else "", name, "what has the focus")

## The match that is on is over in a moment, with this score.
func _run_out(a: int, b: int) -> void:
	await _until(func() -> bool: return Net._server.match_host != null and Net._server.match_host.m.phase == 1, "play")
	Net._server.match_host.carry(a, b, 0.0)
	Net._server.match_host.m.clock = 0.05
	await _until(func() -> bool: return App.at == "results", "the end of the match")
	await _frames(3)

func _into_match(name: String) -> bool:
	if not await _until(func() -> bool: return App.at == "loading", "loading"):
		return false
	await _until(func() -> bool: return App.progress > 0.2, "some of it")
	await _step(name + "_loading", 2)
	_mouse_is("visible", "while it loads")
	if not await _until(func() -> bool: return App.at == "match", "the match", 240.0):
		return false
	_is(App._game.view.time > 0.0, true, "the picture is what the server said")
	return true

func _live() -> bool:
	var g := App._game as ClientGame
	return g != null and g.view.m.phase == 1 and g.client != null and g.client.steps > 20

func _home() -> void:
	App.start(self)
	await _frames(5)

# ---- The ways ----

func _practice() -> void:
	var mode: String = _args.get("mode", "hp")
	await _home()
	_is(_page(), "Home", "the first page")
	await _step("home")
	await _keys([KEY_DOWN, KEY_DOWN])
	_chosen("Practice")
	await _key(KEY_ENTER)
	await _until(func() -> bool: return App.at == "lobby", "the lobby")
	await _frames(3)
	App.page()._rows.mode.grab_focus()
	while int(Net.lobby.setup.mode) != MODES[mode]:
		await _key(KEY_RIGHT)
		await _frames(4)
	await _step("lobby_" + mode)
	await _key(KEY_F5)
	if not await _into_match(mode):
		return
	_mouse_is("captured" if not ClientRobot.wanted() else "visible", "in play")
	await _step(mode + "_counting", 4)
	await _until(_live, "play")
	var g := App._game as ClientGame
	var t := g.view.time
	await _until(func() -> bool: return g.view.time > t + 6.0 and g.view.mine().alive == 1, "six seconds")
	await _step(mode + "_playing", 4)
	await _key(KEY_ENTER)
	_is(_page(), "Chat", "enter opens the chat")
	await _type("rotate to the next one")
	await _key(KEY_ENTER)
	_is(_page(), "", "enter sends it")
	await _until(func() -> bool: return App._lines.get_child_count() > 0, "the line", 5.0)
	await _key(KEY_ENTER)
	await _type("two on B")
	await _step(mode + "_writing", 2)
	await _key(KEY_ESCAPE)
	_is(_page(), "", "escape only ends the writing")
	# A controller opens the menu, and the pointer stays away.
	await _button(JOY_BUTTON_START)
	_is(_page(), "Pause", "start pauses")
	_mouse_is("hidden", "in the menu with a controller")
	await _button(JOY_BUTTON_B)
	_is(_page(), "", "B goes on")
	await _button(JOY_BUTTON_START)
	await _button(JOY_BUTTON_START)
	_is(_page(), "", "so does start")
	await _key(KEY_ESCAPE)
	_is(_page(), "Pause", "escape pauses")
	_mouse_is("visible", "in the menu")
	await _step(mode + "_pause", 2)
	await _keys([KEY_DOWN, KEY_DOWN, KEY_ENTER])
	_is(_page(), "Settings", "settings over the match")
	await _step(mode + "_settings", 2)
	await _keys([KEY_E, KEY_E, KEY_E])
	Settings.put("hud/net", true)
	Settings.put("hud/stats", true)
	Settings.put("video/fov", 105.0)
	Settings.put("hud/cross", "X26200111A1")
	await _step(mode + "_settings_video", 2)
	await _key(KEY_ESCAPE)
	_is(_page(), "Pause", "back to the pause")
	await _keys([KEY_UP, KEY_ENTER])
	_is(_page(), "Classes", "the classes")
	await _step(mode + "_classes", 2)
	await _key(KEY_ESCAPE)
	await _key(KEY_ESCAPE)
	_is(_page(), "", "and into the match")
	_mouse_is("captured" if not ClientRobot.wanted() else "visible", "after the pause")
	await _step(mode + "_after_settings", 4)
	await _focus(false)
	_is(_page(), "Pause", "another window pauses")
	_mouse_is("visible", "without the window")
	await _focus(true)
	await _click(Vector2(get_viewport().get_visible_rect().size) * Vector2(0.75, 0.5))
	_is(_page(), "", "a click into the picture goes on")
	_mouse_is("captured" if not ClientRobot.wanted() else "visible", "after the click")
	var last: int = int(App.info.limit) - 1
	await _run_out(last, last) if MODES[mode] in [1, 5] else await _run_out(120, 80)
	_mouse_is("visible", "at the results")
	await _step(mode + "_results", 3)
	await _key(KEY_ENTER)
	await _until(func() -> bool: return App.at == "lobby", "the lobby again")
	await _frames(4)
	await _step("lobby_again")
	await _key(KEY_ESCAPE)
	await _frames(4)
	_is(_page(), "Home", "home")
	await _key(KEY_ESCAPE)
	_is(_page(), "Ask", "quit?")
	await _step("quit")

func _series() -> void:
	await _home()
	await _keys([KEY_DOWN, KEY_DOWN, KEY_ENTER])
	await _until(func() -> bool: return App.at == "lobby", "the lobby")
	await _frames(3)
	App.page()._rows.best.grab_focus()
	await _keys([KEY_RIGHT, KEY_RIGHT])
	await _until(func() -> bool: return Net.lobby.setup.best == 5, "best of five")
	await _step("series_lobby")
	await _key(KEY_F5)
	var game := 0
	while true:
		if not await _into_match("game%d" % (game + 1)):
			return
		await _until(_live, "play")
		_is(App.info.mode, MenuText.SERIES[game], "what is played")
		await _step("game%d_playing" % (game + 1), 3)
		# Whoever is behind wins Hardpoint, so it goes on for long. Rounds are decided by the last one.
		var mine: int = App.info.team
		var wins: Array = Net.lobby.series.wins
		var first := mine if wins[mine] <= wins[1 - mine] else 1 - mine
		var last: int = int(App.info.limit) - 1
		if App.info.mode == 0:
			await _run_out(200 if first == 0 else 90, 200 if first == 1 else 90)
		else:
			await _run_out(last, last)
		await _step("game%d_results" % (game + 1), 2)
		game += 1
		if int(App.result.series.next) < 0:
			break
		await _key(KEY_ENTER)
	print("the series: ", App.result.series, " after ", game)
	await _key(KEY_ENTER)
	await _until(func() -> bool: return App.at == "lobby", "the lobby again")
	await _frames(4)
	await _step("series_lobby_again")
	await _key(KEY_ESCAPE)
	await _frames(4)
	_is(_page(), "Home", "home")

func _host() -> void:
	App.start(self)
	await _frames(5)
	_chosen("HostAMatch")
	await _key(KEY_ENTER)
	await _until(func() -> bool: return App.at == "lobby", "the lobby")
	await _frames(3)
	await _step("host_lobby")
	await _until(func() -> bool: return Net.lobby.people.size() > 1, "a guest", 300.0)
	await _until(func() -> bool: return Net.lobby.people.any(func(p: Dictionary) -> bool: return not p.host and p.ready), "a ready guest", 300.0)
	await _frames(3)
	await _step("host_guest_is_ready")
	Net.set_setup({ "best": 1 })
	await _key(KEY_F5)
	if not await _into_match("host"):
		return
	await _until(_live, "play")
	await _step("host_playing", 3)
	await _until(func() -> bool: return Net.lobby.people.filter(func(p: Dictionary) -> bool: return not p.bot).size() == 1, "the guest goes", 300.0)
	await _frames(20)
	_is(App.at, "match", "the match goes on without them")
	await _step("host_alone", 3)
	await _key(KEY_ESCAPE)
	await _keys([KEY_DOWN, KEY_DOWN, KEY_DOWN, KEY_ENTER])
	_is(_page(), "Ask", "end this match?")
	await _step("host_ends", 2)
	await _key(KEY_ENTER)
	await _until(func() -> bool: return App.at == "lobby", "the lobby")
	await _frames(3)
	await _key(KEY_ESCAPE)
	await _frames(4)
	_is(_page(), "Home", "home")

func _join() -> void:
	App.start(self)
	await _frames(5)
	await _keys([KEY_DOWN, KEY_ENTER])
	_is(_page(), "Join", "where to?")
	var at := "127.0.0.1:%s" % _args.get("port", str(App.PORT))
	await _type(at)
	await _step("join_address")
	await _key(KEY_ENTER)
	if not await _until(func() -> bool: return App.at == "lobby", "the lobby", 30.0):
		await _step("join_failed")
		return
	await _frames(3)
	await _step("join_lobby")
	var team: int = App.me().team
	App.page()._joins[1 - team].grab_focus()
	await _key(KEY_ENTER)
	await _until(func() -> bool: return int(App.me().team) == 1 - team, "the other team")
	await _key(KEY_F5)
	await _until(func() -> bool: return App.me().ready, "ready")
	await _frames(3)
	await _step("join_ready")
	if not await _until(func() -> bool: return App.at == "loading", "loading", 300.0):
		return
	if not await _into_match("join"):
		return
	await _until(_live, "play")
	var g := App._game as ClientGame
	var t := g.view.time
	Settings.put("hud/net", true)
	await _until(func() -> bool: return g.view.time > t + 8.0, "a little play")
	await _key(KEY_ENTER)
	_is(_page(), "Chat", "enter opens the chat")
	await _type("rotate to the next one")
	await _step("join_writes", 2)
	await _key(KEY_ENTER)
	_is(_page(), "", "enter sends it, and play goes on")
	await _until(func() -> bool: return App._lines.get_child_count() > 0, "the line", 5.0)
	await _step("join_playing", 3)
	await _key(KEY_ESCAPE)
	await _keys([KEY_DOWN, KEY_DOWN, KEY_DOWN, KEY_ENTER])
	_is(_page(), "Ask", "leave?")
	await _step("join_leaves", 2)
	await _key(KEY_ENTER)
	await _frames(4)
	_is(_page(), "Home", "home")
	await _step("join_home")

func _screens() -> void:
	var only := (_args.get("only", "") as String).split(",", false)
	for s in MenuScreens.ALL:
		if not only.is_empty() and not s in only:
			continue
		var host := Node.new()
		add_child(host)
		MenuScreens.open(host, s)
		await _frames(12)
		# The focus is what one looks at, so pictures are also of pages further down.
		await _step(s, 2)
		if s.begins_with("settings") and App.page().get("_scroll") != null:
			var list: ScrollContainer = App.page()._scroll
			var far := list.get_v_scroll_bar()
			if far.max_value > far.page + 4.0:
				list.scroll_vertical = int(far.max_value)
				await _frames(2)
				await _step(s + "_end", 2)
		App.stop()
		host.queue_free()
		App.game_path = App.GAME
		App.shortest = 1.2
		App.alone = false
		await _frames(3)

## Without a window manager, as under Xvfb, a full screen cannot be had, so that is only said and not held against it.
func _video() -> void:
	var v := get_tree().root
	Settings.take_window()
	for d in SettingsList.in_section("Video"):
		var all: Array = d.options.map(func(o: Array) -> Variant: return o[1]) if d.kind == "pick" else ([true, false] if d.kind == "flag" else [d.from, d.default])
		for to: Variant in all:
			if d.key == "video/size":
				Settings.put("video/mode", "window")
			Settings.put(d.key, to)
			await _frames(3)
			print("%-15s %-12s window %d %s, vsync %d, limit %d, world %.2f, msaa %d, shadows %d, lines %d" % [d.key, to, DisplayServer.window_get_mode(), DisplayServer.window_get_size(), DisplayServer.window_get_vsync_mode(), Engine.max_fps, v.scaling_3d_scale, v.msaa_3d, v.positional_shadow_atlas_size, v.screen_space_aa])
		Settings.reset(d.key)
