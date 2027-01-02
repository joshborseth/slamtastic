class_name BenchCosts
extends RefCounted
## Takes one thing after the other away from a still picture and says what that saves. Each is measured against the full picture right before and after it, because a card
## that gets warm gets slower.

const PLACES: PackedStringArray = ["east_spawn", "furnace"]
## How long each is looked at, in seconds. Less if the whole benchmark is shorter than usual.
const LONG: float = 1.5

var _bench: Bench
var _eye: Camera3D
var _game: ClientGame

func _init(bench: Bench, eye: Camera3D, game: ClientGame) -> void:
	_bench = bench
	_eye = eye
	_game = game

## What belongs to the map and the whole picture, from two places without anybody in it.
func run() -> void:
	var all := _picture()
	var map: Node3D = _game.map_scene
	var hall := map.get_node_or_null("Props/Glow") as Node3D
	if hall != null:
		all.append(["light in the air of the hall", hall.hide, hall.show])
	for part: String in ["Props", "Brushes", "Hall", "PlaceLight"]:
		var n := map.get_node_or_null(part) as Node3D
		if n != null:
			all.append([{ "Props": "props", "Brushes": "walls and floors", "Hall": "the mirror of the hall", "PlaceLight": "light for what moves" }[part], n.hide, n.show])
	for place in PLACES:
		await _each(place, all, func(_t: float, _dt: float) -> void: _bench.look(place))

## The same out of a player's eyes, in the moment in which the fight broke off: what soldiers, hands, effects and the HUD cost.
func run_fight(of: String = "fight") -> void:
	var all: Array = []
	for part: Array in [["soldiers", _game.soldiers], ["hands and gun", _game.hands], ["effects", _game.fx], ["HUD", _game.hud], ["the map", _game.map_scene]]:
		if part[1] != null:
			all.append([part[0], part[1].hide, part[1].show])
	all.append_array(_picture())
	await _each(of, all, func(_t: float, _dt: float) -> void: pass)

## What can be switched off in every picture: what it is, how it goes away, how it comes back.
func _picture() -> Array:
	var vp := _bench.get_viewport()
	var map: Node3D = _game.map_scene
	var air: Environment = (map.get_node("Air") as WorldEnvironment).environment
	var sun: DirectionalLight3D = map.get_node("Sun")
	var was := { "msaa": vp.msaa_3d, "aa": vp.screen_space_aa, "scale": vp.scaling_3d_scale, "aniso": vp.anisotropic_filtering_level }
	var all: Array = [["shadows", func() -> void: sun.shadow_enabled = false, func() -> void: sun.shadow_enabled = true]]
	if vp.msaa_3d != Viewport.MSAA_DISABLED:
		all.append(["smooth edges (MSAA)", func() -> void: vp.msaa_3d = Viewport.MSAA_DISABLED, func() -> void: vp.msaa_3d = was.msaa])
	if vp.screen_space_aa != Viewport.SCREEN_SPACE_AA_DISABLED:
		all.append(["smooth edges (on the screen)", func() -> void: vp.screen_space_aa = Viewport.SCREEN_SPACE_AA_DISABLED, func() -> void: vp.screen_space_aa = was.aa])
	for e: Array in [["dark corners (SSAO)", "ssao_enabled"], ["glow", "glow_enabled"], ["film", "adjustment_enabled"], ["fog", "fog_enabled"]]:
		if air.get(e[1]):
			all.append([e[0], _env(air, e[1], false), _env(air, e[1], true)])
	# These are not taken away but made cheaper or dearer, to know what another choice for a level would give.
	var q := _bench.quality
	if q > 0:
		all.append(["the soft edge of shadows", func() -> void: RenderingServer.directional_soft_shadow_filter_set_quality(RenderingServer.SHADOW_QUALITY_HARD), func() -> void: Settings._quality(q)])
	var hall := map.get_node_or_null("Hall") as ReflectionProbe
	if hall != null:
		var mask := hall.reflection_mask
		all.append(["the mirror of the hall, but for people" if mask == map.ALL else "without the mirror on what stands still", func() -> void: hall.reflection_mask = map.MOVES if mask == map.ALL else map.ALL, func() -> void: hall.reflection_mask = mask])
	var props := map.get_node_or_null("Props") as MapProps
	if props != null:
		var bias := props._shapes.map(func(o: MeshInstance3D) -> float: return o.lod_bias)
		all.append(["props in half as many triangles", func() -> void:
			for o in props._shapes:
				o.lod_bias *= 0.4, func() -> void:
			for i in props._shapes.size():
				props._shapes[i].lod_bias = bias[i]])
	var worn: Array[ShaderMaterial] = []
	for m: String in ["res://props/m/worn_prop.tres", "res://props/m/worn_both.tres", "res://surfaces/worn.tres"]:
		if ResourceLoader.exists(m):
			worn.append(load(m))
	var wear := worn.map(func(m: ShaderMaterial) -> Shader: return m.shader)
	all.append(["the wear of painted steel", func() -> void:
		for m in worn:
			m.shader = load(m.shader.resource_path.replace("worn", "surface")), func() -> void:
		for i in worn.size():
			worn[i].shader = wear[i]])
	all.append(["sky", _env(air, "background_mode", Environment.BG_COLOR), _env(air, "background_mode", Environment.BG_SKY)])
	all.append(["slanted surfaces (anisotropy)", func() -> void: vp.anisotropic_filtering_level = Viewport.ANISOTROPY_DISABLED, func() -> void: vp.anisotropic_filtering_level = was.aniso])
	all.append(["half of the pixels (71% scale)", func() -> void: vp.scaling_3d_scale = 0.7071, func() -> void: vp.scaling_3d_scale = was.scale])
	return all

func _each(place: String, all: Array, still: Callable) -> void:
	var long := LONG * clampf(_bench.seconds / 60.0, 0.05, 1.0)
	await _bench.section(place, long, still, false)
	var full := await _bench.section(place, long, still, false)
	for what: Array in all:
		what[1].call()
		# What it changes may have to be made ready first.
		await _bench.section(place, long / 3.0, still, false)
		var less := await _bench.section(place, long, still, false)
		what[2].call()
		await _bench.section(place, long / 3.0, still, false)
		var again := await _bench.section(place, long, still, false)
		_bench.report.costs.append({ "view": place, "what": what[0], "gpu": snappedf((_gpu(full) + _gpu(again)) / 2.0 - _gpu(less), 0.01), "frame": snappedf((_frame(full) + _frame(again)) / 2.0 - _frame(less), 0.01),
			"draws": roundi(again.mean(again.sum[0]) - less.mean(less.sum[0])), "shadow_draws": roundi(again.mean(again.sum[3]) - less.mean(less.sum[3])) })
		full = again

static func _env(air: Environment, what: String, to: Variant) -> Callable:
	return func() -> void: air.set(what, to)

static func _middle(l: PackedFloat32Array) -> float:
	var s := l.duplicate()
	s.sort()
	return s[s.size() / 2] if not s.is_empty() else 0.0

static func _gpu(s: BenchReport.Section) -> float:
	return _middle(s.gpu_all)

static func _frame(s: BenchReport.Section) -> float:
	return _middle(s.frames)
