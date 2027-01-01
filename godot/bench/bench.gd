class_name Bench
extends Node
## Measures how fast the game draws, without a network and without a person:
##
##   godot --path godot -- --bench [--bench-quality 0..3] [--bench-size 1920x1080] [--bench-seconds 60] [--bench-costs] [--bench-into folder]
##   Slamtastic.exe -- --bench --bench-quality 1                 the exported game, the same
##   ... --bench-only fight,bomb                                only these parts: views, walk, fight, bomb
##   ... --bench-no-window                                      draws everything but never hands a picture to the screen: for a machine without one, where that alone can take longer
##                                                               than the game (Xvfb gets every picture over the processor)
##   ... --bench-strict                                         leaves with 3 if anything was made for the card or any pipeline compiled in the fight or the bomb (bench/strict.sh)
##   godot --render-thread separate --path godot -- --bench      draws on a thread of its own. Then nothing is asked of the card, because every question would wait for that thread:
##                                                               only the frames and the scripts are measured
##   godot --gpu-profile --path godot -- --bench                 also says how long each pass takes on the card (the switch goes before the --)
##
## It plays the same minute every time, with vsync off and no limit: six views of the map that are heavy to draw, a walk through the hall, a fight seen through a player's
## eyes with eight soldiers, hands, HUD, gunfire, two frags and a stun, and the bomb. Then it writes bench.txt and bench.json next to the player's settings (or into the folder),
## says where on standard output, and leaves with 0. The player's own settings are neither read nor changed: everything stands as it is at first, but for the quality.
##
## `--bench-costs` afterwards takes one thing after the other away from a still picture of two places and says how many ms a frame that saves: what to cut, and what not to bother with.
## It takes about three minutes more.
##
## How to read the report: see `BenchReport`. What a frame is made of on the processor: the scripts (by part), what Godot does between them and the drawing (the HUD is drawn
## there), and the drawing. On the card: one number, and the passes with --gpu-profile.

## Shares of the whole time.
const VIEWS_PART: float = 0.4
const WALK_PART: float = 0.13
const FIGHT_PART: float = 0.35
const BOMB_PART: float = 0.12
## The heaviest views, as the first wave named them: eye, what it looks at, and the field of view from top to bottom.
const VIEWS: Dictionary[String, Array] = {
	"poster": [Vector3(31, 12, 18), Vector3(0, 5, -2), 46.0],
	"east_spawn": [Vector3(31, 1.65, -6), Vector3(18, 1.8, -4), 58.7],
	"west_yard": [Vector3(-30, 1.7, 8), Vector3(-14, 2.5, -2), 60.0],
	"pipes": [Vector3(20, 1.7, -3), Vector3(8, 2, -12), 65.0],
	"furnace": [Vector3(-11.5, 1.69, 6.8), Vector3(1, 1.7, 2.5), 58.7],
	"hill_dock": [Vector3(7.5, 2.95, 16.2), Vector3(-1, 1.9, 17.6), 58.7],
}
## How far each view swings to both sides, in radians.
const SWING: float = 0.2
const WALK: Array[Vector3] = [Vector3(-31, 1.7, -6), Vector3(-20, 1.7, -4), Vector3(-15, 1.7, 2), Vector3(-9, 1.7, 6.5), Vector3(0, 1.7, 7.2), Vector3(8, 1.7, 6), Vector3(14, 1.7, 0), Vector3(20, 1.7, -4), Vector3(30, 1.7, -6)]
## No step of the clock is longer than this: on a slow machine the fight is then seen slowly, and not in leaps.
const LONGEST: float = 0.1
## The news comes so much later than the fight went on.
const LINE: float = 0.05
## How long is "the beginning", in seconds.
const FIRST: float = 5.0

static var _args: Dictionary[String, String] = {}

var report := BenchReport.new()
var quality: int = 1
var size := Vector2i(1920, 1080)
var seconds: float = 60.0

var _game: ClientGame
var _eye: Camera3D
var _s: BenchReport.Section
var _prev: int = 0
var _marks: Dictionary[String, int] = {}
var _client_us: int = 0
var _pre: int = 0
var _post: int = 0
## Whether there is a picture of the last frame.
var _has: bool = false
var _began: int = 0
var _vp: RID
var _blind: bool = false
## Drawing goes on beside the scripts, and asking how far it is would stop both.
var _apart: bool = false
## Memory on the card for pictures, shapes and the like, as it was most so far in this section.
var _mem: float = 0.0
var _stood: float = 0.0

static func wanted() -> bool:
	_args.clear()
	var all := OS.get_cmdline_user_args()
	for i in all.size():
		if all[i].begins_with("--bench"):
			_args[all[i].trim_prefix("--bench").trim_prefix("-")] = all[i + 1] if i + 1 < all.size() and not all[i + 1].begins_with("--") else ""
	return _args.has("")

## Says when its turn in the frame comes: one behind each part, so the time between two is what that part took.
class Mark:
	extends Node
	var bench: Bench
	var part: String
	var last: bool = false
	func _process(_dt: float) -> void:
		bench._marks[part] = Time.get_ticks_usec()
		if last:
			_drawn.call_deferred()
	func _drawn() -> void:
		bench._marks["drawing the HUD's words and lines"] = Time.get_ticks_usec()

func _ready() -> void:
	_began = Time.get_ticks_usec()
	process_mode = Node.PROCESS_MODE_ALWAYS
	quality = clampi(int(_args.get("quality", "1")), 0, 3)
	seconds = clampf(float(_args.get("seconds", "60")), 1.0, 3600.0)
	var wh := String(_args.get("size", "1920x1080")).split("x")
	if wh.size() == 2 and int(wh[0]) >= 64 and int(wh[1]) >= 64:
		size = Vector2i(int(wh[0]), int(wh[1]))
	_run.call_deferred()

func _run() -> void:
	# Settings of its own, as they are at first. What it changes is never written over the player's.
	Settings.path = "user://bench_settings.cfg"
	DirAccess.remove_absolute(Settings.path)
	Settings.read()
	Settings.put("name", "Bench")
	Settings.put("video/quality", quality)
	Settings._video("")
	Settings.in_menu = false
	_window()
	seed(1)
	_vp = get_viewport().get_viewport_rid()
	var engine := OS.get_cmdline_args()
	_apart = engine.find("--render-thread") >= 0 and engine.find("separate") == engine.find("--render-thread") + 1
	report.apart = _apart
	RenderingServer.viewport_set_measure_render_time(_vp, not _apart)
	RenderingServer.frame_pre_draw.connect(func() -> void: _pre = Time.get_ticks_usec())
	RenderingServer.frame_post_draw.connect(func() -> void:
		_post = Time.get_ticks_usec()
		_has = true
		if _s != null:
			_s.pictures += 1)
	await get_tree().process_frame
	report.about(quality, size, get_viewport().get_visible_rect().size, seconds)
	print("bench: %s, quality %d, %s" % [report.card, quality, size])

	var map := SlamMapData.load_map("foundry")
	var fight := BenchFight.new(map, SlamK.M_ZONE, maxf(seconds, 2.0) * FIGHT_PART)
	var bomb := BenchFight.new(map, SlamK.M_FUSE, maxf(seconds, 2.0) * BOMB_PART)
	report.fights = [fight, bomb]
	print("bench: the fight is ready after %.1f s" % _since())

	var t := Time.get_ticks_usec()
	_game = ClientGame.new()
	add_child(_game)
	await _play(fight)
	report.load_s = (Time.get_ticks_usec() - t) / 1000000.0
	report.at_load = BenchReport.pipelines()
	report.kinds_load = BenchReport.by_kind()
	report.video_load = Performance.get_monitor(Performance.RENDER_VIDEO_MEM_USED)
	_put_marks()
	if _args.has("no-window") and DisplayServer.get_name() != "headless":
		_blind = true
		report.blind = true
		RenderingServer.render_loop_enabled = false
	print("bench: the match is loaded after %.1f s" % _since())

	_eye = Camera3D.new()
	_eye.near = 0.06
	_eye.far = 900.0
	add_child(_eye)
	var only := String(_args.get("only", "views,walk,fight,bomb")).split(",", false)
	_show(false)
	if only.has("views"):
		await _views()
	if only.has("walk"):
		await _walk()
	if _args.has("costs"):
		await BenchCosts.new(self, _eye, _game).run()
	if only.has("fight"):
		await _fight("fight", fight, seconds * FIGHT_PART)
		if _args.has("costs"):
			await BenchCosts.new(self, _eye, _game).run_fight()
	if only.has("bomb"):
		RenderingServer.render_loop_enabled = true
		await _play(bomb)
		RenderingServer.render_loop_enabled = not _blind
		await _fight("bomb", bomb, seconds * BOMB_PART)
		if _args.has("costs"):
			await BenchCosts.new(self, _eye, _game).run_fight("bomb")
	_end()

func _since() -> float:
	return (Time.get_ticks_usec() - _began) / 1000000.0

func _window() -> void:
	if DisplayServer.get_name() == "headless":
		return
	DisplayServer.window_set_vsync_mode(DisplayServer.VSYNC_DISABLED)
	Engine.max_fps = 0
	var w := get_window()
	if size == DisplayServer.screen_get_size():
		w.mode = Window.MODE_FULLSCREEN
	else:
		w.mode = Window.MODE_WINDOWED
		w.borderless = true
		w.size = size
		w.position = DisplayServer.screen_get_position()
	Input.mouse_mode = Input.MOUSE_MODE_HIDDEN

## The game with the map and everybody who plays in it, and nobody at the keys but the one who knows what was done.
func _play(f: BenchFight) -> void:
	Net.lobby = f.lobby()
	# Also where nothing is drawn: the sounds are waited for in there.
	MatchWarm.always = true
	await _game.begin(f.info)
	if _game.pilot != null:
		_game.pilot.free()
		_game.pilot = null
	_game.client.hold(BenchFight.Replay.new(f.moves))
	# It asks the clock on the wall. Here the clock of the bench counts.
	_game.set_process(false)

func _put_marks() -> void:
	var parts: Array = [["map", _game.map_scene], ["hands and camera", _game.eyes], ["soldiers", _game.soldiers], ["effects", _game.fx], ["sound", _game.sound], ["HUD", _game.hud]]
	_mark("", 0)
	for p: Array in parts:
		if p[1] != null:
			_mark(p[0], (p[1] as Node).get_index() + 1)

	# Last of all: what was asked to draw itself anew does so right after the scripts, before anything else that waits for that moment.
	var end := Mark.new()
	end.bench = self
	end.part = "the rest"
	end.last = true
	end.process_priority = 1000
	_game.add_child(end)

func _mark(part: String, at: int) -> void:
	var m := Mark.new()
	m.bench = self
	m.part = part
	# Some parts take their turn after all the others, and their mark with them.
	if at > 0:
		m.process_priority = _game.get_child(at - 1).process_priority
	_game.add_child(m)
	_game.move_child(m, at)

# ---- What is played ----

func _show(people: bool) -> void:
	for n: Node in [_game.soldiers, _game.hands, _game.fx, _game.hud]:
		if n != null:
			n.set("visible", people)
			n.process_mode = Node.PROCESS_MODE_INHERIT if people else Node.PROCESS_MODE_DISABLED
	if people:
		_game.eyes.make_current()
	else:
		_eye.make_current()

func look(name: String, turn: float = 0.0) -> void:
	var p: Array = VIEWS[name]
	_eye.look_at_from_position(p[0], p[1])
	_eye.rotate_y(turn)
	_eye.fov = p[2]

func _views() -> void:
	var each := seconds * VIEWS_PART / VIEWS.size()
	for name in VIEWS:
		await section(name, each, func(t: float, _dt: float) -> void: look(name, sin(t / each * TAU) * SWING))

func _walk() -> void:
	_eye.fov = Eyes.upright(100.0)
	var way := Curve3D.new()
	for i in WALK.size():
		var along := (WALK[mini(i + 1, WALK.size() - 1)] - WALK[maxi(i - 1, 0)]) / 6.0
		way.add_point(WALK[i], -along, along)
	var long := seconds * WALK_PART
	await section("walk", long, func(t: float, _dt: float) -> void:
		var at := way.get_baked_length() * minf(t / long, 0.999)
		var here := way.sample_baked(at, true)
		_eye.look_at_from_position(here, way.sample_baked(minf(at + 1.5, way.get_baked_length()), true) + Vector3(0, 0.001, 0.001)))

func _fight(name: String, f: BenchFight, long: float) -> void:
	_show(true)
	seed(2)
	var next := [0]
	await section(name, long, func(t: float, dt: float) -> void:
		var t0 := Time.get_ticks_usec()
		var c := _game.client
		while next[0] < f.news.size() and t >= next[0] * SlamK.DT + (LINE if next[0] > 0 else 0.0):
			c.hear(f.news[next[0]], t)
			next[0] += 1
		if c.last != null:
			_game.view.eyes = _game.eyes.call("choose")
			c.frame(t, dt)
		_client_us = Time.get_ticks_usec() - t0)
	report.fixes.append("%s: %d steps, put right %d times by at most %.2f m" % [name, _game.client.steps, _game.client.fixes, _game.client.fix_most])

## Lets `long` seconds go by under this name and writes down every frame. `step` gets the time since it began and since the last frame.
func section(name: String, long: float, step: Callable, keep: bool = true) -> BenchReport.Section:
	_s = BenchReport.Section.new()
	_s.name = name
	if keep:
		report.sections.append(_s)
		print("bench: %s, after %.1f s" % [name, _since()])
	var t := 0.0
	var pipes := _pipelines()
	_mem = 0.0
	step.call(0.0, 0.0)
	_prev = 0
	while t < long or _s.frames.size() < 3:
		await get_tree().process_frame
		var itself := _blind and _has
		if _blind and not _has:
			# Everything of the last frame has found its place by now.
			RenderingServer.force_draw(false, get_process_delta_time())
		# Although it was told not to, Godot draws by itself after every frame in which something new was made for the card (Main::iteration, has_pending_resources_for_processing).
		# Then the picture is there already, and a second one would count as the cost of whatever made something.
		# Where there is a window it does so anyway. But what is made takes room, and that can be counted.
		var mem := 0.0 if _apart else Performance.get_monitor(Performance.RENDER_BUFFER_MEM_USED) + Performance.get_monitor(Performance.RENDER_TEXTURE_MEM_USED)
		# Not in the first two pictures: there this bench brings people, hands and HUD back out of hiding, which no match does.
		if _s.frames.size() >= 2 and (itself or mem > _mem and _mem > 0.0):
			_s.made += 1
			_s.made_at.append(snappedf(t, 0.01))
		_mem = maxf(mem, _mem)
		_has = false
		var now := Time.get_ticks_usec()
		# What this frame has is what was asked for since the last time we were here.
		if _prev > 0:
			var all := _pipelines()
			_note(now, _vec_minus(all, pipes), t)
			pipes = all
		else:
			pipes = _pipelines()
			_stood = _waited()
		_prev = now
		var dt := minf(get_process_delta_time(), LONGEST)
		t += dt
		_client_us = 0
		step.call(t, dt)
	# What is drawn from here on, as the next match behind its loading screen, is not part of it.
	var done := _s
	_s = null
	return done

func _pipelines() -> PackedInt32Array:
	return [0, 0] if _apart else BenchReport.pipelines()

## For how long, in ms, the main thread has stood ready in all and no processor was free for it: then whatever else runs on the machine has made the frame longer. Linux says so, others do not.
static func _waited() -> float:
	var f := FileAccess.open("/proc/%d/task/%d/schedstat" % [OS.get_process_id(), OS.get_process_id()], FileAccess.READ) if OS.get_name() == "Linux" else null
	return float(f.get_line().get_slice(" ", 1)) / 1000000.0 if f != null else 0.0

static func _vec_minus(a: PackedInt32Array, b: PackedInt32Array) -> PackedInt32Array:
	var out := a.duplicate()
	for i in out.size():
		out[i] -= b[i]
	return out

func _note(now: int, pipes: PackedInt32Array, at: float) -> void:
	var s := _s
	s.frames.append((now - _prev) / 1000.0)
	s.at.append(at)
	var stood := _waited()
	s.stood.append(stood - _stood)
	_stood = stood
	s.pipes.append(pipes[0])
	s.late_pipes.append(pipes[1])
	s.add("the client", _client_us / 1000.0)
	var order := _marks.keys()
	order.sort_custom(func(a: String, b: String) -> bool: return _marks[a] < _marks[b])
	for i in range(1, order.size()):
		s.add(order[i], (_marks[order[i]] - _marks[order[i - 1]]) / 1000.0)
	var last: int = _marks[order[-1]] if not order.is_empty() else 0
	_marks.clear()
	if _pre > last and last > 0:
		# The physics step is in here too, and where the card has only one queue (software, some built into processors) a wait for it: then this is large.
		s.add("between scripts and drawing", (_pre - last) / 1000.0)
	if _apart:
		s.close()
		return
	var orders := RenderingServer.viewport_get_measured_render_time_cpu(_vp) + RenderingServer.get_frame_setup_time_cpu()
	s.draw_cpu += orders
	if _post > _pre:
		s.wait += maxf(0.0, (_post - _pre) / 1000.0 - orders)
		if _post < now:
			s.add("between two frames", (now - _post) / 1000.0)
	var gpu := RenderingServer.viewport_get_measured_render_time_gpu(_vp)
	s.gpu += gpu
	s.gpu_all.append(gpu)
	for k in BenchReport.Section.COUNTS.size():
		var c: Array = BenchReport.Section.COUNTS[k]
		var n := RenderingServer.viewport_get_render_info(_vp, c[1], c[2])
		s.sum[k] += n
		s.most[k] = maxi(s.most[k], n)
	s.close()
	s.video = maxf(s.video, Performance.get_monitor(Performance.RENDER_VIDEO_MEM_USED))
	_passes(s)

## With --gpu-profile Godot writes down the time on the card at each pass.
func _passes(s: BenchReport.Section) -> void:
	var rd := RenderingServer.get_rendering_device()
	if rd == null:
		return
	for i in rd.get_captured_timestamps_count() - 1:
		var name := rd.get_captured_timestamp_name(i)
		var took := (rd.get_captured_timestamp_gpu_time(i + 1) - rd.get_captured_timestamp_gpu_time(i)) / 1000000.0
		if took >= 0.0 and took < 1000.0:
			s.passes[name] = s.passes.get(name, 0.0) + took

func _end() -> void:
	var into: String = _args.get("into", "")
	if into == "":
		into = OS.get_user_data_dir()
	DirAccess.make_dir_recursive_absolute(into)
	var text := report.text()
	print(text)
	var ok := _write(into.path_join("bench.txt"), text) and _write(into.path_join("bench.json"), JSON.stringify(report.data(), "  "))
	DirAccess.remove_absolute(ProjectSettings.globalize_path(Settings.path))
	print("bench: %s" % into.path_join("bench.txt"))
	print("bench: %s" % into.path_join("bench.json"))
	Net.lobby = {}
	var bad := report.news()
	if _args.has("strict") and bad != "":
		print("bench: made in the middle of play: " + bad)
	get_tree().quit(1 if not ok else 3 if _args.has("strict") and bad != "" else 0)

static func _write(path: String, text: String) -> bool:
	var f := FileAccess.open(path, FileAccess.WRITE)
	if f == null:
		printerr("bench: cannot write %s" % path)
		return false
	f.store_string(text + "\n")
	return true
