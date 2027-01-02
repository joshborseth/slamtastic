extends SlamTest
## No row of the settings may be there for nothing: each one is set to something else, and then somebody who reads settings has to have changed.
## What only a window can show (mode, size, V-Sync, resolution, quality, frame limit) is looked at by `walk.tscn -- --part video`, on a screen.

const AT := "user://test_every_row.cfg"
const BY_SCREEN: PackedStringArray = ["video/mode", "video/size", "video/vsync", "video/max_fps", "video/scale", "video/quality"]

## Something else than it is at first.
static func other(d: Dictionary) -> Variant:
	match d.kind:
		"number": return d.to if not is_equal_approx(d.to, d.default) else d.from
		"flag": return not d.default
		"pick": return d.options[0][1] if d.options[0][1] != d.default else d.options[1][1]
	return "Somebody"

## Everything that is made of settings, in words.
func _seen(hud: Hud) -> Dictionary:
	var out := {}
	var w := PilotWays.new()
	w.read()
	for p in w.get_property_list():
		if p.usage & PROPERTY_USAGE_SCRIPT_VARIABLE:
			out["ways." + p.name] = w.get(p.name)
	out.hud = [hud._wish, hud._edge, hud._fade, hud._dim, hud._stats_on, hud._net_on, hud.radar.turns, hud.sights.cross.code(), HudInk.ours, HudInk.theirs]
	Sfx._settle()
	Sfx._buses_frame(0.0)
	out.sound = [Sfx._volume.duplicate(), Sfx.phones, SoundMix.competitive, AudioServer.is_bus_effect_enabled(0, 0), AudioServer.get_bus_volume_db(0)]
	out.name = App._name()
	return out

func test_every_row_changes_something() -> void:
	await (Engine.get_main_loop() as SceneTree).process_frame
	var was: Dictionary = Settings._kept.duplicate(true)
	var path: String = Settings.path
	Settings.path = AT
	Settings._kept = { "name": "Tester" }
	var hud: Hud = load("res://ui/hud/hud.tscn").instantiate()
	(Engine.get_main_loop() as SceneTree).root.add_child(hud)
	hud.set_process(false)
	for d in SettingsList.all():
		if d.kind == "hidden" or d.key in BY_SCREEN:
			continue
		var before := _seen(hud)
		var now: Variant = Settings.value(d.key)
		Settings.put(d.key, other(d))
		ok(_seen(hud) != before, d.key + " does something")
		Settings.put(d.key, now)
		ok(_seen(hud) == before, d.key + " goes back")
	hud.queue_free()
	Settings._kept = was
	Settings.path = path
	Settings._dirty = -1.0
	Sfx._settle()

func test_every_row_outlives_a_restart() -> void:
	var s: Node = load("res://app/settings.gd").new()
	s.path = AT
	for d in SettingsList.all():
		if d.kind != "hidden":
			s.put(d.key, other(d))
	s.write()
	s.free()
	var t: Node = load("res://app/settings.gd").new()
	t.path = AT
	t.read()
	for d in SettingsList.all():
		if d.kind != "hidden":
			eq(t.value(d.key), other(d), d.key)
			ok(d.help.length() > 10 and d.help.ends_with("."), d.key + " says what it does")
	t.free()
	DirAccess.remove_absolute(ProjectSettings.globalize_path(AT))

func test_the_size_of_the_window() -> void:
	var S: GDScript = load("res://app/settings.gd")
	eq(S.size_in("1600x900", Vector2i(2560, 1400)), Vector2i(1600, 900), "as it was set")
	eq(S.size_in("2560x1440", Vector2i(1920, 1080)), Vector2i(1920, 1080), "no larger than the screen")
	eq(S.size_in("1920x1080", Vector2i(1920, 1040)), Vector2i(1848, 1040), "in the same shape above the task bar")

## How good the line is, for its colour.
func test_the_line() -> void:
	eq([Hud.line_is(30, false, 0.0), Hud.line_is(90, false, 0.0), Hud.line_is(160, false, 0.0)], [0, 1, 2], "by the ping")
	eq([Hud.line_is(30, true, 0.2), Hud.line_is(30, true, 2.0), Hud.line_is(30, false, 2.0)], [1, 2, 0], "by being put right a moment ago")
