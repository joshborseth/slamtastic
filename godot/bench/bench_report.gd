class_name BenchReport
extends RefCounted
## What the benchmark found, as text for a person and as JSON for a script.
##
## How to read it:
##   fps         frames in a second, on average. "1% low" is the same for the slowest hundredth of the frames: what stutter feels like.
##   card        ms the card needs for a frame. If that is nearly the whole frame, only less work for the card helps: fewer pixels, passes, shadows, lights.
##   scripts     ms on the processor for all scripts and what Godot does around them. By part further down.
##   orders      ms on the processor to tell the card what to draw: goes with draw calls and objects.
##   waiting     ms in which the processor waits for the card or hands the picture to the screen. Scripts, orders and waiting are the whole frame. If waiting is most of it, the card
##               holds the game up, unless the frame is much longer than what the card needs: then it is the way to the screen (see --bench-no-window in bench.gd).
##   pipelines   what had to be made ready in the middle of it. "late" ones stopped the picture for it: none of them should be there. The others were made beside it, to go faster.

## The goal: this many frames a second on average, and never below the second number.
const GOAL: float = 100.0
const FLOOR: float = 60.0

class Section:
	extends RefCounted
	const VISIBLE := RenderingServer.VIEWPORT_RENDER_INFO_TYPE_VISIBLE
	const SHADOW := RenderingServer.VIEWPORT_RENDER_INFO_TYPE_SHADOW
	const CANVAS := RenderingServer.VIEWPORT_RENDER_INFO_TYPE_CANVAS
	const DRAWS := RenderingServer.VIEWPORT_RENDER_INFO_DRAW_CALLS_IN_FRAME
	const TRIS := RenderingServer.VIEWPORT_RENDER_INFO_PRIMITIVES_IN_FRAME
	const OBJECTS := RenderingServer.VIEWPORT_RENDER_INFO_OBJECTS_IN_FRAME
	const COUNTS: Array = [["draws", VISIBLE, DRAWS], ["triangles", VISIBLE, TRIS], ["objects", VISIBLE, OBJECTS], ["shadow_draws", SHADOW, DRAWS], ["shadow_triangles", SHADOW, TRIS], ["shadow_objects", SHADOW, OBJECTS], ["hud_draws", CANVAS, DRAWS]]

	var name: String
	var frames: PackedFloat32Array = []
	var at: PackedFloat32Array = []
	var pipes: PackedInt32Array = []
	var late_pipes: PackedInt32Array = []
	## Pictures drawn in it. One for each frame, or the report says so: then every time in it is wrong.
	var pictures: int = 0
	## Frames in which something new was made for the card, a shape or a picture, or an old one thrown away: seen by the memory it takes, and without a window also by Godot then drawing by itself.
	var made: int = 0
	var made_at: PackedFloat32Array = []
	## For each frame how long the main thread stood ready without a processor, in ms.
	var stood: PackedFloat32Array = []
	var gpu: float = 0.0
	var gpu_all: PackedFloat32Array = []
	var draw_cpu: float = 0.0
	var wait: float = 0.0
	var parts: Dictionary[String, float] = {}
	var passes: Dictionary[String, float] = {}
	var sum: PackedInt64Array = [0, 0, 0, 0, 0, 0, 0]
	var most: PackedInt64Array = [0, 0, 0, 0, 0, 0, 0]
	var video: float = 0.0

	## For each frame the part of it that took longest, and how long, as the worst ones are told with it.
	var blame: PackedStringArray = []
	var _dear: float = 0.0
	var _dearest: String = ""

	## The frame is over.
	func close() -> void:
		blame.append("%s %.0f" % [_dearest, _dear])
		_dear = 0.0

	func add(part: String, ms: float) -> void:
		if ms > _dear:
			_dear = ms
			_dearest = part
		parts[part] = parts.get(part, 0.0) + ms

	func mean(what: float) -> float:
		return what / maxi(1, frames.size())

	func seconds() -> float:
		var all := 0.0
		for f in frames:
			all += f
		return all / 1000.0

	func fps() -> float:
		return frames.size() / maxf(seconds(), 0.000001)

	## Frames a second of the slowest hundredth.
	func low() -> float:
		var l := frames.duplicate()
		l.sort()
		var n := ceili(l.size() / 100.0)
		var all := 0.0
		for i in n:
			all += l[l.size() - 1 - i]
		return 1000.0 * n / maxf(all, 0.000001)

	func worst(until: float = INF) -> float:
		var out := 0.0
		for i in frames.size():
			if at[i] <= until:
				out = maxf(out, frames[i])
		return out

	func over(ms: float) -> int:
		var n := 0
		for f in frames:
			if f > ms:
				n += 1
		return n

	func stands() -> float:
		var all := 0.0
		for x in stood:
			all += x
		return all

	static func total(l: PackedInt32Array) -> int:
		var n := 0
		for x in l:
			n += x
		return n

	func scripts() -> float:
		var all := 0.0
		for k in parts:
			all += parts[k]
		return mean(all)

	func middle() -> float:
		var l := frames.duplicate()
		l.sort()
		return l[l.size() / 2] if not l.is_empty() else 0.0

	func data() -> Dictionary:
		var d := { "name": name, "frames": frames.size(), "seconds": snappedf(seconds(), 0.001), "fps": snappedf(fps(), 0.1), "low_1": snappedf(low(), 0.1), "worst_ms": snappedf(worst(), 0.01), "worst_first_ms": snappedf(worst(Bench.FIRST), 0.01),
			"over_16_7": over(16.7), "over_33": over(33.3), "gpu_ms": snappedf(mean(gpu), 0.01), "scripts_ms": snappedf(scripts(), 0.01), "draw_cpu_ms": snappedf(mean(draw_cpu), 0.01), "waiting_ms": snappedf(mean(wait), 0.01),
			"pipelines": total(pipes), "late_pipelines": total(late_pipes), "pictures": pictures, "made": made, "stood_ms": snappedf(mean(stands()), 0.01), "video_mb": snappedf(video / 1048576.0, 0.1), "parts_ms": {}, "passes_ms": {} }
		for k in COUNTS.size():
			d[COUNTS[k][0]] = roundi(mean(sum[k]))
			d[COUNTS[k][0] + "_most"] = most[k]
		for k in parts:
			d.parts_ms[k] = snappedf(mean(parts[k]), 0.001)
		for k in passes:
			d.passes_ms[k] = snappedf(mean(passes[k]), 0.001)
		var all: Array = []
		for f in frames:
			all.append(snappedf(f, 0.01))
		d["frames_ms"] = all
		return d

var sections: Array[Section] = []
var costs: Array[Dictionary] = []
var fights: Array = []
var fixes: PackedStringArray = []
var card: String
var quality: int
var load_s: float = 0.0
var at_load: PackedInt32Array = [0, 0]
var video_load: float = 0.0
var kinds_load: String = ""
var blind: bool = false
## Drawn on a thread of its own.
var apart: bool = false
var _about: Dictionary = {}

const KINDS: Array = [["HUD", Performance.PIPELINE_COMPILATIONS_CANVAS], ["shape", Performance.PIPELINE_COMPILATIONS_MESH], ["surface", Performance.PIPELINE_COMPILATIONS_SURFACE], ["draw", Performance.PIPELINE_COMPILATIONS_DRAW], ["beside", Performance.PIPELINE_COMPILATIONS_SPECIALIZATION]]

## Pipelines made so far: all of them, and those for which the picture had to wait. Godot makes the last kind on another thread, while a slower one does its work.
static func pipelines() -> PackedInt32Array:
	var all := 0
	for k: Array in KINDS:
		all += int(Performance.get_monitor(k[1]))
	return [all, all - int(Performance.get_monitor(Performance.PIPELINE_COMPILATIONS_SPECIALIZATION))]

## The same by kind, for a person.
static func by_kind() -> String:
	return ", ".join(KINDS.map(func(k: Array) -> String: return "%s %d" % [k[0], int(Performance.get_monitor(k[1]))]))

func about(q: int, size: Vector2i, drawn: Vector2, seconds: float) -> void:
	quality = q
	card = RenderingServer.get_video_adapter_name()
	var driver := OS.get_video_adapter_driver_info()
	_about = { "card": card, "maker": RenderingServer.get_video_adapter_vendor(), "driver": " ".join(driver), "api": "%s %s" % [RenderingServer.get_current_rendering_driver_name(), RenderingServer.get_video_adapter_api_version()],
		"method": RenderingServer.get_current_rendering_method(), "processor": OS.get_processor_name(), "threads": OS.get_processor_count(), "system": "%s %s" % [OS.get_name(), OS.get_version()],
		"quality": q, "size": [size.x, size.y], "canvas": [drawn.x, drawn.y], "window": [DisplayServer.window_get_size().x, DisplayServer.window_get_size().y], "seconds": seconds,
		"version": ProjectSettings.get_setting("application/config/version", ""), "engine": Engine.get_version_info().string, "debug": OS.is_debug_build() }

func _worst() -> Array:
	var all: Array = []
	for s in sections:
		for i in s.frames.size():
			all.append([s.frames[i], s.name, s.at[i], s.pipes[i], s.late_pipes[i], s.blame[i]])
	all.sort_custom(func(a: Array, b: Array) -> bool: return a[0] > b[0])
	return all.slice(0, 8)

func _all() -> Section:
	var a := Section.new()
	a.name = "everything"
	for s in sections:
		a.frames.append_array(s.frames)
		a.at.append_array(s.at)
		a.pipes.append_array(s.pipes)
		a.late_pipes.append_array(s.late_pipes)
		a.gpu += s.gpu
		a.draw_cpu += s.draw_cpu
		a.wait += s.wait
		a.video = maxf(a.video, s.video)
		for k in s.parts:
			a.add(k, s.parts[k])
		for k in s.passes:
			a.passes[k] = a.passes.get(k, 0.0) + s.passes[k]
		for k in s.sum.size():
			a.sum[k] += s.sum[k]
			a.most[k] = maxi(a.most[k], s.most[k])
	return a

func data() -> Dictionary:
	var all := _all().data()
	all.erase("frames_ms")
	return { "about": _about, "load_s": snappedf(load_s, 0.01), "pipelines_at_load": at_load[0], "late_pipelines_at_load": at_load[1], "video_at_load_mb": snappedf(video_load / 1048576.0, 0.1),
		"all": all, "sections": sections.map(func(s: Section) -> Dictionary: return s.data()), "costs": costs,
		"worst": _worst().map(func(w: Array) -> Dictionary: return { "ms": snappedf(w[0], 0.01), "section": w[1], "at": snappedf(w[2], 0.01), "pipelines": w[3], "late": w[4], "dearest": w[5] }),
		"hosting_ms_a_step": fights.map(func(f: BenchFight) -> Array: return [snappedf(f.bots_ms, 0.01), snappedf(f.rules_ms, 0.01), snappedf(f.news_ms, 0.01)]) }

static func _k(n: float) -> String:
	return "%dk" % roundi(n / 1000.0)

func text() -> String:
	var l: PackedStringArray = []
	var a := _about
	l.append("")
	l.append("SLAMTASTIC BENCHMARK, version %s, quality %d (%s), %d x %d" % [a.version, quality, ["Low", "Medium", "High", "Ultra"][quality], a.size[0], a.size[1]])
	if a.window != a.size:
		l.append("  NOTE: the window got %d x %d. Ask for a size that fits the screen." % a.window)
	l.append("  card       %s (%s), driver %s" % [a.card, a.maker, a.driver])
	l.append("  drawn with %s, %s, Godot %s%s" % [a.method, a.api, a.engine, ", from source or a debug build" if a.debug else ""])
	l.append("  computer   %s, %d threads, %s" % [a.processor, a.threads, a.system])
	if card.containsn("llvmpipe"):
		l.append("  NOTE: this was drawn on the processor. The counts are right, every time and every frame rate means nothing.")
	if apart:
		l.append("  NOTE: drawn on a thread of its own (--render-thread separate). Only frames and scripts were measured.")
	if blind:
		l.append("  NOTE: no picture was handed to the screen (--bench-no-window).")
	l.append("  loading    %.1f s; %d pipelines made ready in it (by what asked for them: %s; now %s)" % [load_s, at_load[0], kinds_load, by_kind()])
	l.append("")
	l.append("%-11s %6s %6s %6s %6s %6s %5s | %6s | %7s %6s %7s | %11s %11s %10s %10s %4s | %9s %4s" % ["", "fps", "1% low", "worst", "first", ">16.7", ">33", "card", "scripts", "orders", "waiting", "draws", "triangles", "in shadows", "triangles", "HUD", "pipelines", "late"])
	l.append("%-11s %6s %6s %6s %6s %6s %5s | %6s | %7s %6s %7s | %11s %11s %10s %10s %4s | %9s %4s" % ["", "", "", "ms", "5 s", "", "", "ms", "ms", "ms", "ms", "mean/most", "mean/most", "mean/most", "mean/most", "", "", ""])
	var every := _all()
	for s: Section in sections + ([every] as Array[Section]):
		l.append("%-11s %6.1f %6.1f %6.1f %6s %6d %5d | %6.2f | %7.2f %6.2f %7.2f | %11s %11s %10s %10s %4d | %9d %4d" % [s.name, s.fps(), s.low(), s.worst(), "%.1f" % s.worst(Bench.FIRST) if s != every else "", s.over(16.7), s.over(33.3),
			s.mean(s.gpu), s.scripts(), s.mean(s.draw_cpu), s.mean(s.wait), "%d/%d" % [s.mean(s.sum[0]), s.most[0]], "%s/%s" % [_k(s.mean(s.sum[1])), _k(s.most[1])], "%d/%d" % [s.mean(s.sum[3]), s.most[3]], "%s/%s" % [_k(s.mean(s.sum[4])), _k(s.most[4])],
			s.mean(s.sum[6]), Section.total(s.pipes), Section.total(s.late_pipes)])
	l.append("")
	l.append("Video memory   %.0f MB at most (pictures %.0f MB, shapes and the like %.0f MB at the end)" % [every.video / 1048576.0, Performance.get_monitor(Performance.RENDER_TEXTURE_MEM_USED) / 1048576.0, Performance.get_monitor(Performance.RENDER_BUFFER_MEM_USED) / 1048576.0])
	l.append("Worst frames   " + "; ".join(_worst().map(func(w: Array) -> String: return "%.1f ms in %s at %.1f s (%s)%s" % [w[0], w[1], w[2], w[5], ", %d pipelines (%d late)" % [w[3], w[4]] if w[3] > 0 else ""])))
	l.append("")
	l.append("WHERE THE PROCESSOR'S TIME GOES, ms a frame")
	for s in sections:
		if s.name in ["fight", "bomb"]:
			var keys := s.parts.keys()
			keys.sort_custom(func(x: String, y: String) -> bool: return s.parts[x] > s.parts[y])
			l.append("  %-6s %s" % [s.name, "; ".join(keys.map(func(k: String) -> String: return "%s %.2f" % [k, s.mean(s.parts[k])]))])
	for f: BenchFight in fights:
		l.append("  Hosting %s with seven bots would add, sixty times a second: bots %.2f, rules %.2f, news for one %.2f" % [NetModes.NAMES[f.mode], f.bots_ms, f.rules_ms, f.news_ms])
	for f in fixes:
		l.append("  " + f)
	for s in sections:
		if s.name in ["fight", "bomb"] and not apart:
			l.append("  %s: something new was made for the card in %d of %d frames%s" % [s.name, s.made, s.frames.size(), ", at " + ", ".join(Array(s.made_at.slice(0, 12)).map(func(x: float) -> String: return "%.2f s" % x)) if s.made > 0 else ""])
		if s.stands() > 0.0:
			var long := Array(s.stood)
			long.sort()
			l.append("  %s: the game stood ready without a free processor for %.2f ms a frame, %.1f at most and more than 5 in %d frames. That is the other work on this machine" % [s.name, s.mean(s.stands()), long[-1], long.filter(func(x: float) -> bool: return x > 5.0).size()])
		if absi(s.pictures - s.frames.size()) > 2 and DisplayServer.get_name() != "headless":
			l.append("  WRONG: %s has %d frames and %d pictures. Believe none of its times." % [s.name, s.frames.size(), s.pictures])
	if not every.passes.is_empty():
		l.append("")
		l.append("WHERE THE CARD'S TIME GOES, ms a frame")
		for s: Section in sections:
			var keys := s.passes.keys()
			keys.sort_custom(func(x: String, y: String) -> bool: return s.passes[x] > s.passes[y])
			l.append("  %-11s %s" % [s.name, "; ".join(keys.slice(0, 12).map(func(k: String) -> String: return "%s %.2f" % [k, s.mean(s.passes[k])]))])
	if not costs.is_empty():
		l.append("")
		l.append("WHAT EACH THING COSTS, by taking it away from a still picture (ms a frame, more is dearer)")
		for c in costs:
			l.append("  %-11s %-44s card %6.2f   frame %6.2f   draws %5d   shadow draws %5d" % [c.view, c.what, c.gpu, c.frame, c.draws, c.shadow_draws])
	l.append("")
	l.append(verdict(every))
	return "\n".join(l)

## What was made in the fight and the bomb that should have been there before, or nothing.
func news() -> String:
	var out: PackedStringArray = []
	for s in sections:
		if s.name in ["fight", "bomb"]:
			if Section.total(s.late_pipes) > 0:
				out.append("%s: %d pipelines" % [s.name, Section.total(s.late_pipes)])
			if s.made > 0:
				out.append("%s: something for the card in %d frames" % [s.name, s.made])
	return "; ".join(out)

func verdict(every: Section) -> String:
	var bad: PackedStringArray = []
	for s in sections:
		if s.fps() < GOAL or s.worst() > 1000.0 / FLOOR:
			var busy := s.scripts() + s.mean(s.draw_cpu)
			var who := "the card" if s.mean(s.gpu) > busy else "the processor"
			if s.mean(s.wait) > s.mean(s.gpu) + 2.0:
				who = "the way to the screen"
			bad.append("%s (%.0f fps, worst frame %.0f ms; %s holds it up)" % [s.name, s.fps(), s.worst(), who])
	var late := Section.total(every.late_pipes)
	var out := "The goal is %.0f fps in every part and no frame longer than %.1f ms: " % [GOAL, 1000.0 / FLOOR]
	out += "reached." if bad.is_empty() else "missed in " + ", ".join(bad) + "."
	if late > 0:
		out += "\n%d pipelines were made late, in the middle of play: something is not drawn behind the loading screen." % late
	return out
