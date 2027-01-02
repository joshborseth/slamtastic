extends "res://game/play_demo.gd"
## The robot of game/play_demo.gd with a notebook: every step of the match as this client was told it, and everything its picture told. With SLAM_NOTES=<file>.

var _out: FileAccess
var _run: int = 0
var _next: int = 0
## The table as it stood when this client first heard that the match is over. Later somebody may have left, and their line with them.
var _table: Array = []

func _ready() -> void:
	_out = FileAccess.open(OS.get_environment("SLAM_NOTES"), FileAccess.WRITE)
	Net.snapshot.connect(_snap)
	super()

func write(kind: String, what: Variant) -> void:
	_out.store_line("%s %s" % [kind, JSON.stringify(what)])

func _snap(bytes: PackedByteArray) -> void:
	# The number of the match is the server's own.
	var s := MatchWire.read_snapshot(bytes)
	if s == null:
		write("BAD", bytes.size())
		return
	# Not emptied in _say: steps of the finished game still come in after the result, and would be taken for the next one's.
	if s.m.phase != 3:
		_table = []
	elif _table.is_empty():
		_table = s.seen.map(func(p: SlamPlayer) -> Array: return [p.kills, p.deaths, p.assists, p.score])
	write("T", [Net._run, s.tick, s.m.phase, s.m.score_a, s.m.score_b, s.m.round, s.m.lives_a, s.m.lives_b, s.m.thing, s.m.zone])

func _heard(e: SlamEvent) -> void:
	super(e)
	if e.kind == SlamK.E_KILL:
		write("K", [Net._run, game.client.last.tick, e.a, e.b, e.v])
	elif MatchHost.LASTS.has(e.kind):
		write("E", [Net._run, game.client.last.tick, e.kind, e.a, e.b, e.v])

func _say(result: Dictionary) -> void:
	super(result)
	if game == null or game.client == null:
		return
	write("END", { "run": Net._run, "view": [game.view.m.score_a, game.view.m.score_b, game.view.m.winner], "said": result, "table": _table, "fixes": game.client.fixes, "far": game.client.far_fixes, "most": game.client.fix_most, "steps": game.client.steps, "ping": Net.ping })

func _process(dt: float) -> void:
	super(dt)
	if Time.get_ticks_msec() >= _next:
		_next = Time.get_ticks_msec() + 60000
		write("MIN", { "ms": Time.get_ticks_msec(), "rss": preload("res://tests/whole/server.gd").memory(), "objects": int(Performance.get_monitor(Performance.OBJECT_COUNT)), "nodes": int(Performance.get_monitor(Performance.OBJECT_NODE_COUNT)),
			"orphans": int(Performance.get_monitor(Performance.OBJECT_ORPHAN_NODE_COUNT)), "resources": int(Performance.get_monitor(Performance.OBJECT_RESOURCE_COUNT)) })

func _exit_tree() -> void:
	_out.close()
