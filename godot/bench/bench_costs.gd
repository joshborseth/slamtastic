class_name BenchCosts
extends RefCounted
## Takes one thing after the other away from a still picture and says what that saves. Each is measured against the full picture right before and after it, because a card
## that gets warm gets slower.

const PLACES: PackedStringArray = ["east_spawn", "furnace"]
const LONG: float = 1.5

var _bench: Bench
var _eye: Camera3D
var _game: ClientGame

func _init(bench: Bench, eye: Camera3D, game: ClientGame) -> void:
	_bench = bench
	_eye = eye
	_game = game

func run() -> void:
	var vp := _bench.get_viewport()
	var map: Node3D = _game.map_scene
	var air: Environment = (map.get_node("Air") as WorldEnvironment).environment
	var sun: DirectionalLight3D = map.get_node("Sun")
	var was := { "msaa": vp.msaa_3d, "aa": vp.screen_space_aa, "scale": vp.scaling_3d_scale, "aniso": vp.anisotropic_filtering_level }
	# What, how it goes away, how it comes back.
	var all: Array = [
		["shadows", func() -> void: sun.shadow_enabled = false, func() -> void: sun.shadow_enabled = true],
		["smooth edges (MSAA)", func() -> void: vp.msaa_3d = Viewport.MSAA_DISABLED, func() -> void: vp.msaa_3d = was.msaa],
		["smooth edges (screen)", func() -> void: vp.screen_space_aa = Viewport.SCREEN_SPACE_AA_DISABLED, func() -> void: vp.screen_space_aa = was.aa],
		["dark corners (SSAO)", _env(air, "ssao_enabled", false), _env(air, "ssao_enabled", air.ssao_enabled)],
		["glow", _env(air, "glow_enabled", false), _env(air, "glow_enabled", air.glow_enabled)],
		["film", _env(air, "adjustment_enabled", false), _env(air, "adjustment_enabled", air.adjustment_enabled)],
		["fog", _env(air, "fog_enabled", false), _env(air, "fog_enabled", air.fog_enabled)],
		["slanted surfaces (anisotropy)", func() -> void: vp.anisotropic_filtering_level = Viewport.ANISOTROPY_DISABLED, func() -> void: vp.anisotropic_filtering_level = was.aniso],
		["half of the pixels (71% scale)", func() -> void: vp.scaling_3d_scale = 0.7071, func() -> void: vp.scaling_3d_scale = was.scale],
	]
	for part: String in ["Props", "Brushes", "Hall", "PlaceLight"]:
		var n := map.get_node_or_null(part) as Node3D
		if n != null:
			all.append([{ "Props": "props", "Brushes": "walls and floors", "Hall": "the mirror of the hall", "PlaceLight": "light for what moves" }[part], n.hide, n.show])
	for place in PLACES:
		var still := func(_t: float, _dt: float) -> void: _bench.look(place)
		await _bench.section(place, LONG, still, false)
		var full := await _bench.section(place, LONG, still, false)
		for what: Array in all:
			what[1].call()
			# What it changes may have to be made ready first.
			await _bench.section(place, LONG / 3.0, still, false)
			var less := await _bench.section(place, LONG, still, false)
			what[2].call()
			await _bench.section(place, LONG / 3.0, still, false)
			var again := await _bench.section(place, LONG, still, false)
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
