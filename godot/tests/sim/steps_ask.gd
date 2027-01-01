extends SceneTree
## Plays one of the matches of test_foundry_*.gd and writes down single steps of them, for the original rules to say what comes of each:
##    for m in hardpoint search control team; do godot --headless --path godot --script res://tests/sim/steps_ask.gd -- $m /abs/path/$m.bin & done; wait
##    bun tools/godot/modes_oracle.ts /abs/path/{hardpoint,search,control,team}.bin        writes godot/tests/sim/steps.bin.gz, which test_steps_oracle.gd reads
## Of everything that can happen there are a few steps from each mode, and some in which nothing does.

const K := preload("res://sim/k.gd")
## How many steps for each kind of event in each mode, and how far apart those are that are taken for nothing in particular.
const EACH: int = 6
const APART: int = 300

var _out := StreamPeerBuffer.new()
var _count := 0
var _had: Dictionary[int, int] = {}
var _now: PackedByteArray = []
var _rnd := RandomNumberGenerator.new()

func _initialize() -> void:
	_rnd.seed = 7
	SlamFoundryPlay.watcher = _watch
	var args := OS.get_cmdline_user_args()
	var t: SlamTest = load("res://tests/sim/test_foundry_%s.gd" % args[0]).new()
	for method in t.get_script().get_script_method_list():
		if method.name.begins_with("test_"):
			t.call(method.name)
	SlamFoundryPlay.watcher = Callable()
	var f := FileAccess.open(args[1], FileAccess.WRITE)
	f.store_line(JSON.stringify({ count = _count, player = SlamPlayer.FIELDS, match = SlamMatch.FIELDS, proj = SlamProj.FIELDS, cmd = SlamCmd.FIELDS, event = SlamEvent.FIELDS }))
	f.store_buffer(_out.data_array)
	f.close()
	print("%s: %d steps, %s" % [args[0], _count, "all well" if t.failed.is_empty() else str(t.failed)])
	quit()

func _watch(g: SlamFoundryPlay, cmds: Array[SlamCmd], after: bool) -> void:
	if not after:
		_now = _put(g, cmds)
		return
	var keep := g.m.tick % APART == 0
	for e in g.log.list:
		var key := g.m.mode * 100 + e.kind
		if _had.get(key, 0) < EACH:
			_had[key] = _had.get(key, 0) + 1
			keep = true
	if keep:
		_out.put_data(_now)
		_count += 1

## The state before a step, the commands, and what else is asked about it: one seat that plays its command ahead, help for its stick, and something that goes off near it.
func _put(g: SlamFoundryPlay, cmds: Array[SlamCmd]) -> PackedByteArray:
	var s := StreamPeerBuffer.new()
	g.m.put(s)
	for p in g.ps:
		p.put(s)
	for q in g.pr:
		q.put(s)
	for c in cmds:
		c.put(s)
	var i := g.m.tick % K.SEATS
	var p := g.ps[i]
	var o := g.ps[(i + 4) % K.SEATS]
	s.put_u32(i)
	# Help: looking nearly at somebody of the other side.
	var eye := p.eye()
	var yaw := atan2(-(o.x - eye.x), -(o.z - eye.z)) + _rnd.randf_range(-0.05, 0.05)
	for v: float in [eye.x, eye.y, eye.z, yaw, _rnd.randf_range(-0.1, 0.05), _rnd.randf_range(1.0, 3.0), _rnd.randf(), K.DT]:
		s.put_float(v)
	# Who is down is left out, as smoke leaves somebody out.
	for q in g.ps:
		for v: float in [q.x, q.y, q.z, q.height, _rnd.randf_range(-0.1, 0.1), _rnd.randf_range(-0.05, 0.05), _rnd.randf_range(-0.1, 0.1), _rnd.randf_range(-1.0, 9.0) if q.alive == 1 else -1.0]:
			s.put_float(v)
	s.put_u32(K.T_STUN if g.m.tick % 2 == 0 else K.T_FRAG)
	for v: float in [p.x + _rnd.randf_range(-4.0, 4.0), p.y + 0.1, p.z + _rnd.randf_range(-4.0, 4.0)]:
		s.put_float(v)
	return s.data_array
