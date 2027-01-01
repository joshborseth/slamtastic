extends Node
## What the player has set: sensitivity, field of view, keys, sound, picture. Kept in user://settings.cfg.
## What there is, and what it is at first, stands in app/settings_list.gd.
##
##   Settings.value("mouse/sens")                the setting, or what it is at first
##   Settings.value("something/else", 3)         3, as long as nobody has put anything there
##   Settings.put("mouse/sens", 2.5)             keeps it, and says so once
##   Settings.changed.connect(func(key): ...)
##
## `input/binds` is a dictionary from the name of an action to the list of its InputEvents, and has only the actions the player has changed.

signal changed(key: String)

const FILE := "user://settings.cfg"
## Frames a second in the menus: nobody aims there, and a card that draws two thousand of them howls.
const MENU_FPS: int = 120
## Long enough that dragging a slider writes the file once.
const WAIT: float = 0.4

## Tests keep theirs elsewhere.
var path: String = FILE
## Whether a menu covers everything. The flow (app.gd) says so.
var in_menu: bool = false:
	set(on):
		in_menu = on
		_cap()

var _kept: Dictionary = {}
var _dirty: float = -1.0
var _owns_window: bool = false

func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--settings="):
			path = a.trim_prefix("--settings=")
	read()
	if str(value("name")) == "" and DisplayServer.get_name() != "headless":
		_kept["name"] = "Player %d" % randi_range(100, 999)
		_dirty = WAIT
	_video("")

func _process(dt: float) -> void:
	if _dirty >= 0.0:
		_dirty -= dt
		if _dirty < 0.0:
			write()

func _exit_tree() -> void:
	if _dirty >= 0.0:
		write()

func value(key: String, fallback: Variant = null) -> Variant:
	if _kept.has(key):
		return _kept[key]
	var d := SettingsList.of(key)
	return d.default if not d.is_empty() else fallback

func put(key: String, to: Variant) -> void:
	to = SettingsList.tidy(key, to)
	var was: Variant = value(key)
	if typeof(was) == typeof(to) and was == to:
		return
	_kept[key] = to
	_dirty = WAIT
	_video(key)
	changed.emit(key)

## Back to what it was at first.
func reset(key: String) -> void:
	put(key, SettingsList.of(key).get("default"))

func read() -> void:
	_kept.clear()
	var f := ConfigFile.new()
	if f.load(path) != OK:
		return
	for section in f.get_sections():
		for k in f.get_section_keys(section):
			var key := k if section == "player" else section + "/" + k
			_kept[key] = SettingsList.tidy(key, f.get_value(section, k))

func write() -> void:
	_dirty = -1.0
	var f := ConfigFile.new()
	for key: String in _kept:
		var at := key.find("/")
		f.set_value(key.left(at) if at > 0 else "player", key.substr(at + 1), _kept[key])
	var err := f.save(path)
	if err != OK:
		push_warning("settings: cannot write %s (%s)" % [path, error_string(err)])

# ---- The picture ----

## The game has the window to itself now, so it may change it. Tests and scenes that are looked at alone never call this.
func take_window() -> void:
	_owns_window = DisplayServer.get_name() != "headless"
	_window()

## Does what the setting `key` asks for, or all of them for "".
func _video(key: String) -> void:
	if DisplayServer.get_name() == "headless" or not is_inside_tree():
		return
	if key in ["", "video/mode", "video/size"]:
		_window()
	if key in ["", "video/max_fps"]:
		_cap()
	if key in ["", "video/vsync"]:
		DisplayServer.window_set_vsync_mode(DisplayServer.VSYNC_ENABLED if value("video/vsync") else DisplayServer.VSYNC_DISABLED)
	if key in ["", "video/scale"]:
		var v := get_tree().root
		var s: float = value("video/scale")
		v.scaling_3d_mode = Viewport.SCALING_3D_MODE_FSR if s < 1.0 else Viewport.SCALING_3D_MODE_BILINEAR
		v.scaling_3d_scale = s
	if key in ["", "video/quality"]:
		_quality(int(value("video/quality")))

func _window() -> void:
	if not _owns_window:
		return
	var want: int = { "window": DisplayServer.WINDOW_MODE_WINDOWED, "borderless": DisplayServer.WINDOW_MODE_FULLSCREEN, "fullscreen": DisplayServer.WINDOW_MODE_EXCLUSIVE_FULLSCREEN }[value("video/mode")]
	var now := DisplayServer.window_get_mode()
	if now != want:
		DisplayServer.window_set_mode(want)
	if want == DisplayServer.WINDOW_MODE_WINDOWED:
		var room := DisplayServer.screen_get_usable_rect(DisplayServer.window_get_current_screen())
		var size := size_in(str(value("video/size")), room.size)
		DisplayServer.window_set_size(size)
		DisplayServer.window_set_position(room.position + (room.size - size) / 2)

## The size of the window as it was set, or as much of it as this screen has room for, in the same shape.
static func size_in(set_: String, room: Vector2i) -> Vector2i:
	var size := Vector2(float(set_.get_slice("x", 0)), float(set_.get_slice("x", 1)))
	var k := minf(1.0, minf(room.x / size.x, room.y / size.y))
	return Vector2i(size * k)

func _cap() -> void:
	var most := int(value("video/max_fps"))
	Engine.max_fps = (mini(most, MENU_FPS) if most > 0 else MENU_FPS) if in_menu else most

## The switches that are the same for every scene. The map reads `video/quality` itself for its light and its props. What each level does, and what none of them may
## change, stands at `set_quality` in maps/foundry/foundry.gd.
func _quality(q: int) -> void:
	var v := get_tree().root
	v.msaa_3d = [Viewport.MSAA_DISABLED, Viewport.MSAA_2X, Viewport.MSAA_4X, Viewport.MSAA_4X][q]
	# Without the other one edges crawl, and a crawling edge looks like somebody moving.
	v.screen_space_aa = Viewport.SCREEN_SPACE_AA_FXAA if q == 0 else Viewport.SCREEN_SPACE_AA_DISABLED
	v.anisotropic_filtering_level = [Viewport.ANISOTROPY_2X, Viewport.ANISOTROPY_4X, Viewport.ANISOTROPY_8X, Viewport.ANISOTROPY_16X][q]
	# The glow is soft enough by itself: the smoother way of making it large again takes the card four times the looks at it.
	RenderingServer.environment_glow_set_use_bicubic_upscale(q > 1)
	# No lamp in the game throws a shadow: only the sun does.
	v.positional_shadow_atlas_size = 0
	RenderingServer.directional_shadow_atlas_set_size([2048, 2048, 4096, 8192][q], q < 3)
	var soft: int = [RenderingServer.SHADOW_QUALITY_HARD, RenderingServer.SHADOW_QUALITY_SOFT_LOW, RenderingServer.SHADOW_QUALITY_SOFT_MEDIUM, RenderingServer.SHADOW_QUALITY_SOFT_HIGH][q]
	RenderingServer.directional_soft_shadow_filter_set_quality(soft)
	RenderingServer.environment_set_ssao_quality([RenderingServer.ENV_SSAO_QUALITY_VERY_LOW, RenderingServer.ENV_SSAO_QUALITY_LOW, RenderingServer.ENV_SSAO_QUALITY_MEDIUM, RenderingServer.ENV_SSAO_QUALITY_HIGH][q], q < 3, 0.5, 2, 50.0, 300.0)
