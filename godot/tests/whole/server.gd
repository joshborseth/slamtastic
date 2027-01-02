extends Node
## A real server (`-- --server ...`, as in net/service.gd) with a referee at its side, and a notebook of every step: tools/godot/whole.py compares it with what the clients saw.
##   godot --headless --path godot res://tests/whole/server.tscn -- --server --port 5290 ...      with SLAM_NOTES=<file>

var _out: FileAccess
var _r: MatchReferee
var _h: MatchHost
var _tick: int = -1
var _t0: int = 0
var _w0: int = 0
## Microseconds of each step of the server since the last word on it: of the clock, and of it what this thread had a core for.
var _took: PackedInt32Array = []
var _real: PackedInt32Array = []
## The longest steps, with what they did: [us, us without waiting, phase, tick, events].
var _long: Array[Array] = []
var _next: int = 0
var _said: int = 0

class First:
	extends Node
	var of: Node
	func _physics_process(_dt: float) -> void:
		of.call("begins")

func _ready() -> void:
	_out = FileAccess.open(OS.get_environment("SLAM_NOTES"), FileAccess.WRITE)
	# The server steps in `Net._physics_process` with priority -100. We look right before it and right after.
	var f := First.new()
	f.of = self
	f.process_physics_priority = -101
	add_child(f)
	process_physics_priority = -99
	Net.serve()

func write(kind: String, what: Variant) -> void:
	_out.store_line("%s %s" % [kind, JSON.stringify(what)])

static func waited() -> int:
	var f := FileAccess.open("/proc/thread-self/schedstat", FileAccess.READ)
	return int(f.get_line().get_slice(" ", 1)) / 1000 if f else 0

static func memory() -> int:
	var f := FileAccess.open("/proc/self/status", FileAccess.READ)
	while f and not f.eof_reached():
		var l := f.get_line()
		if l.begins_with("VmRSS"):
			return int(l.get_slice(":", 1).strip_edges().get_slice(" ", 0))
	return 0

func begins() -> void:
	_w0 = waited()
	_t0 = Time.get_ticks_usec()

func _physics_process(_dt: float) -> void:
	var took := Time.get_ticks_usec() - _t0
	var real := maxi(0, took - (waited() - _w0))
	var s := Net._service.server if Net._service != null else null
	if s == null:
		return
	if s.phase == NetServer.MATCH or s.phase == NetServer.RESULTS:
		_took.append(took)
		_real.append(real)
	if took > 8000:
		var kinds: Dictionary[int, int] = {}
		if s.match_host != null:
			for e in s.match_host.events:
				kinds[e.kind] = kinds.get(e.kind, 0) + 1
		_long.append([took, real, s.phase, s.match_host.m.tick if s.match_host != null else -1, kinds])
	if s.match_host != _h:
		_close()
		_h = s.match_host
		_r = null
		_tick = -1
	if _h != null and s.phase != NetServer.LOADING:
		if _r == null:
			_r = MatchReferee.new(_h)
			write("MATCH", { "run": s.run, "mode": _h.m.mode, "limit": _h.m.limit })
		if _h.m.tick != _tick:
			if _tick >= 0 and _h.m.tick != _tick + 1:
				write("SKIPPED", [_tick, _h.m.tick])
			_tick = _h.m.tick
			_r.look()
			_note(s)
			if _h.m.phase == 3 and _r.seen.get("closed", 0) == 0:
				_r.add("closed")
				_sum(s)
	# Whoever stops this program does not ask first.
	_out.flush()
	if Time.get_ticks_msec() >= _next:
		_next = Time.get_ticks_msec() + 60000
		_minute(s)

func _note(s: NetServer) -> void:
	var m := _h.m
	write("T", [s.run, m.tick, m.phase, m.score_a, m.score_b, m.round, m.lives_a, m.lives_b, m.thing, m.zone])
	for e in _h.events:
		if e.kind == SlamK.E_KILL:
			write("K", [s.run, m.tick, e.a, e.b, e.v])
		elif MatchHost.LASTS.has(e.kind):
			write("E", [s.run, m.tick, e.kind, e.a, e.b, e.v])

func _sum(s: NetServer) -> void:
	var d := _r.say()
	d.run = s.run
	d.winner = _h.m.winner
	d.table = _h.ps.map(func(p: SlamPlayer) -> Array: return [p.kills, p.deaths, p.assists, p.score])
	d.wins = Array(s.room.wins)
	d.next = s.room.next()
	write("END", d)
	print("END ", JSON.stringify(d))

func _close() -> void:
	if _r != null and _r.seen.get("closed", 0) == 0:
		write("BROKEN", _r.say())

static func times(l: PackedInt32Array) -> Array:
	if l.is_empty():
		return []
	var a := l.duplicate()
	a.sort()
	var sum := 0
	for t in a:
		sum += t
	return [a.size(), sum / a.size(), a[a.size() * 99 / 100], a[a.size() * 999 / 1000], a[-1]]

func _minute(s: NetServer) -> void:
	var d := { "ms": Time.get_ticks_msec(), "rss": memory(), "static": int(Performance.get_monitor(Performance.MEMORY_STATIC)) / 1024, "objects": int(Performance.get_monitor(Performance.OBJECT_COUNT)),
		"nodes": int(Performance.get_monitor(Performance.OBJECT_NODE_COUNT)), "orphans": int(Performance.get_monitor(Performance.OBJECT_ORPHAN_NODE_COUNT)), "resources": int(Performance.get_monitor(Performance.OBJECT_RESOURCE_COUNT)),
		"phase": s.phase, "run": s.run, "links": s.clients(), "took": times(_took), "real": times(_real), "long": _long }
	_took.clear()
	_real.clear()
	_long = []
	write("MIN", d)
	print("MIN ", JSON.stringify(d))

func _exit_tree() -> void:
	_close()
	_out.close()
