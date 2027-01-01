extends SlamTest
## Whole matches on Foundry against the original: tools/godot/fight_oracle.ts played them with the compiled rules, eight players who shoot, stab, throw and come back,
## and wrote down everything after every step. Here each step is played from the original's own state, and everything has to come out the same.
## A longer one from somewhere else:  FIGHT_ORACLE=/abs/path/fight.bin.gz godot/tools/test.sh fight_oracle

const FILE := "res://tests/sim/fight.bin.gz"
## Numbers may differ in the last bits: the original computes in 32 bits. What lies far away differs more, and so does a place that a ray has met.
const WITHIN := 0.0002
const WITHIN_EVENT := 0.003
## In these `v` is a number with a point, cut off: 56.99999 is 56 here and may be 57 there.
const CUT_OFF: Array[int] = [SlamK.E_LAND, SlamK.E_BOUNCE, SlamK.E_HIT, SlamK.E_DAZE]

var m := SlamMatch.new()
var ps: Array[SlamPlayer] = []
var pr: Array[SlamProj] = []
var past: Array[SlamPose] = []
var apart: Dictionary = {}
var first: Array[String] = []

func test_every_step_comes_out_as_in_the_original() -> void:
	var path := OS.get_environment("FIGHT_ORACLE")
	var bytes := FileAccess.get_file_as_bytes(path if path != "" else FILE).decompress_dynamic(-1, FileAccess.COMPRESSION_GZIP)
	var line := bytes.find(10)
	var head: Dictionary = JSON.parse_string(bytes.slice(0, line).get_string_from_utf8())
	var words := int(head.words)
	var frames := int(head.frames)
	var at := line + 1
	var told := StreamPeerBuffer.new()
	told.data_array = bytes.slice(at + frames * words * 4)
	var map := SlamMapData.load_map(head.map)
	for i in SlamK.SEATS:
		ps.append(SlamPlayer.new())
	for k in SlamK.NADES:
		pr.append(SlamProj.new())
	var now := PackedInt32Array()
	now.resize(words)
	var log := SlamLog.new()
	var steps := 0
	var bad := 0
	var hits := 0
	for n in frames:
		var change := bytes.slice(at + n * words * 4, at + (n + 1) * words * 4).to_int32_array()
		for k in words:
			if change[k] != 0:
				now[k] = now[k] ^ change[k]
		var stream := StreamPeerBuffer.new()
		stream.data_array = now.to_byte_array()
		var kind := stream.get_u32()
		var events := stream.get_u32()
		var cmds: Array[SlamCmd] = []
		var keys := PackedInt32Array()
		for i in SlamK.SEATS:
			var c := SlamCmd.new()
			c.take(stream)
			cmds.append(c)
			keys.append(c.keys)
		var from := stream.get_position()
		if kind == 0:
			past.clear()
			for k in SlamK.PAST * SlamK.SEATS:
				past.append(SlamPose.new())
		elif kind == 1:
			log.clear()
			var tick := m.tick
			for i in SlamK.SEATS:
				Slam.drive(m, ps, past, pr, map.world, cmds[i], i, log)
			Slam.tick(m, ps, past, pr, keys, map.spots, map.world, log)
			steps += 1
			var said := "mode %d, step %d" % [m.mode, tick]
			var good := _same(now, from / 4, said)
			good = _heard(log, told, events, said) and good
			if not good:
				bad += 1
			hits += FightYard.told(log, SlamK.E_HIT)
		_load(stream)
		if kind == 1:
			for i in SlamK.SEATS:
				past[(m.tick % SlamK.PAST) * SlamK.SEATS + i] = SlamFight.pose(ps[i])
	for line_of in first:
		print("      ", line_of)
	print("      %d steps, %d of them not the same; what differs, and how often: %s" % [steps, bad, apart])
	ok(steps > 500 and hits > 20, "something happens: %d steps, %d hits" % [steps, hits])
	eq(bad, 0, "steps that come out otherwise")

func _load(stream: StreamPeerBuffer) -> void:
	m.take(stream)
	for p in ps:
		p.take(stream)
	for q in pr:
		q.take(stream)

func _differs(what: String, said: String) -> void:
	apart[what] = apart.get(what, 0) + 1
	if first.size() < 40:
		first.append("%s: %s" % [said, what + " "])

## Everything as it is now against the words of the original from place `at` on.
func _same(want: PackedInt32Array, at: int, said: String) -> bool:
	var out := StreamPeerBuffer.new()
	m.put(out)
	for p in ps:
		p.put(out)
	for q in pr:
		q.put(out)
	var got := out.data_array.to_int32_array()
	var theirs := want.slice(at)
	if got == theirs:
		return true
	var good := true
	good = _fields(got, theirs, 0, SlamMatch.FIELDS, SlamMatch.WHOLE, "match", said) and good
	var o := SlamMatch.FIELDS.size()
	for i in SlamK.SEATS:
		good = _fields(got, theirs, o, SlamPlayer.FIELDS, SlamPlayer.WHOLE, "player", "%s, seat %d" % [said, i]) and good
		o += SlamPlayer.FIELDS.size()
	for k in SlamK.NADES:
		good = _fields(got, theirs, o, SlamProj.FIELDS, SlamProj.WHOLE, "proj", "%s, thing %d" % [said, k]) and good
		o += SlamProj.FIELDS.size()
	return good

func _fields(got: PackedInt32Array, want: PackedInt32Array, o: int, names: PackedStringArray, whole: PackedStringArray, what: String, said: String) -> bool:
	var good := true
	for k in names.size():
		if got[o + k] == want[o + k]:
			continue
		if whole.has(names[k]):
			good = false
			_differs("%s.%s" % [what, names[k]], "%s: got %d, want %d" % [said, got[o + k], want[o + k]])
			continue
		var two := PackedInt32Array([got[o + k], want[o + k]]).to_byte_array().to_float32_array()
		if absf(two[0] - two[1]) > WITHIN:
			good = false
			_differs("%s.%s" % [what, names[k]], "%s: got %s, want %s" % [said, two[0], two[1]])
	return good

func _heard(log: SlamLog, told: StreamPeerBuffer, events: int, said: String) -> bool:
	var want: Array[SlamEvent] = []
	for n in events:
		var e := SlamEvent.new()
		e.take(told)
		want.append(e)
	var good := true
	if log.n() != events:
		_differs("events", "%s: got kinds %s, want %s" % [said, log.list.map(func(e: SlamEvent) -> int: return e.kind), want.map(func(e: SlamEvent) -> int: return e.kind)])
		return false
	for n in events:
		for f in SlamEvent.FIELDS:
			var a: float = log.list[n].get(f)
			var b: float = want[n].get(f)
			var most := WITHIN_EVENT
			if SlamEvent.WHOLE.has(f):
				most = 1.0 if f == "v" and CUT_OFF.has(want[n].kind) else 0.0
			if absf(a - b) > most:
				good = false
				_differs("event.%s" % f, "%s: event %d of kind %d: got %s, want %s" % [said, n, want[n].kind, a, b])
	return good
