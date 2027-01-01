extends SlamTest
## Single steps of whole matches on Foundry against the original rules: eight times `drive` and one `tick`, then `predict`, `assist` and `burst`.
## tools/godot/modes_oracle.ts has written down what the compiled Blood rules made of each, from the same state and with the same commands (steps_ask.gd).

const K := preload("res://sim/k.gd")

var _w: SlamWorld
var _far := 0.0
var _where := ""

func test_steps() -> void:
	var map := SlamMapData.load_map("foundry")
	_w = map.world
	var bytes := FileAccess.get_file_as_bytes("res://tests/sim/steps.bin.gz").decompress_dynamic(-1, FileAccess.COMPRESSION_GZIP)
	var at := bytes.find(10)
	var head: Dictionary = JSON.parse_string(bytes.slice(0, at).get_string_from_utf8())
	eq([head.player, head.match, head.proj, head.cmd, head.event], [Array(SlamPlayer.FIELDS), Array(SlamMatch.FIELDS), Array(SlamProj.FIELDS), Array(SlamCmd.FIELDS), Array(SlamEvent.FIELDS)], "the records have changed since: ask again")
	var s := StreamPeerBuffer.new()
	s.data_array = bytes.slice(at + 1)
	var kinds: Dictionary[int, int] = {}
	var helped := 0
	for n in int(head.count):
		var m := SlamMatch.new()
		m.take(s)
		_where = "step %d of mode %d, tick %d" % [n, m.mode, m.tick]
		var ps := _players(s)
		var pr := _things(s)
		var cmds: Array[SlamCmd] = []
		var keys := PackedInt32Array()
		for _i in K.SEATS:
			var c := SlamCmd.new()
			c.take(s)
			cmds.append(c)
			keys.append(c.keys)
		var i := s.get_u32()
		var p := ps[i].clone()
		var q := ps[i].clone()
		# The newest row of the ring is the state itself, and nobody here looks further back.
		var past: Array[SlamPose] = []
		for k in K.PAST * K.SEATS:
			past.append(SlamFight.pose(ps[k % K.SEATS]))
		var them: Array[SlamPose] = []
		for j in K.SEATS:
			them.append(SlamFight.pose(ps[j]) if ps[j].alive == 1 and ps[j].team != p.team else SlamPose.new())
		var x: PackedFloat32Array = []
		for _k in 8:
			x.append(s.get_float())
		var bodies: PackedFloat32Array = []
		for _k in 64:
			bodies.append(s.get_float())
		var kind := s.get_u32()
		var bx := s.get_float()
		var by := s.get_float()
		var bz := s.get_float()
		var still := 0 if m.phase == 1 else (2 if m.phase == 2 else 1)
		var help := Slam.assist(_w, p, x[0], x[1], x[2], x[3], x[4], x[5], x[6], x[7], bodies)

		var log := SlamLog.new()
		for j in K.SEATS:
			Slam.drive(m, ps, past, pr, _w, cmds[j], j, log)
		Slam.tick(m, ps, past, pr, keys, map.spots, _w, log)
		for e in log.list:
			kinds[e.kind] = kinds.get(e.kind, 0) + 1
		_events(log, s, "the step")
		var m2 := SlamMatch.new()
		m2.take(s)
		_same(m, m2, "the match")
		var ps2 := _players(s)
		for j in K.SEATS:
			_same(ps[j], ps2[j], "seat %d" % j, 0.0002)
		var pr2 := _things(s)
		for j in K.NADES:
			if pr[j].on == 1 or pr2[j].on == 1:
				_same(pr[j], pr2[j], "thing %d" % j)

		log.clear()
		Slam.predict(p, _w, cmds[i], i, still, them, log)
		_events(log, s, "played ahead")
		var p2 := SlamPlayer.new()
		p2.take(s)
		_same(p, p2, "played ahead")

		for want: float in [s.get_float(), s.get_float(), s.get_float()]:
			helped += 1 if want != 0.0 and want != 1.0 else 0
		s.seek(s.get_position() - 12)
		for k in 3:
			_near(help[k], s.get_float(), "help %d" % k)

		_near(Slam.burst(q, _w, kind, bx, by, bz), s.get_float(), "burst")
		var q2 := SlamPlayer.new()
		q2.take(s)
		_same(q, q2, "after a burst")
	eq(s.get_position(), s.get_size(), "read to the end")
	for k: int in [K.E_SHOT, K.E_HIT, K.E_KILL, K.E_RELOAD, K.E_THROW, K.E_BLAST, K.E_SPAWN, K.E_ZONE, K.E_HOLD, K.E_PLANT, K.E_DEFUSE, K.E_BOOM, K.E_ROUND, K.E_LIVE, K.E_GRAB, K.E_SCORE, K.E_OVER, K.E_CAP]:
		ok(kinds.get(k, 0) > 0, "no step with an event of kind %d" % k)
	ok(helped > 20, "help in %d numbers" % helped)
	print("      %d steps, %d numbers of help, the farthest apart %s" % [head.count, helped, _far])

func _players(s: StreamPeerBuffer) -> Array[SlamPlayer]:
	var ps: Array[SlamPlayer] = []
	for _i in K.SEATS:
		var p := SlamPlayer.new()
		p.take(s)
		ps.append(p)
	return ps

func _things(s: StreamPeerBuffer) -> Array[SlamProj]:
	var pr: Array[SlamProj] = []
	for _i in K.NADES:
		var q := SlamProj.new()
		q.take(s)
		pr.append(q)
	return pr

func _near(got: float, want: float, what: String, within: float = 0.0001) -> void:
	checks += 1
	var d := absf(got - want)
	_far = maxf(_far, d)
	if d > within:
		failed.append("%s, %s: got %s, want %s" % [_where, what, got, want])

func _same(got: RefCounted, want: RefCounted, what: String, within: float = 0.0001) -> void:
	for f: String in got.FIELDS:
		if f in got.WHOLE:
			checks += 1
			if got.get(f) != want.get(f):
				failed.append("%s, %s: %s is %s, want %s" % [_where, what, f, got.get(f), want.get(f)])
		else:
			# Between near and far a bullet loses several points for each metre, so health is that much less exact than places are.
			_near(got.get(f), want.get(f), "%s: %s" % [what, f], 0.001 if f == "hp" else within)

func _events(log: SlamLog, s: StreamPeerBuffer, what: String) -> void:
	var n := s.get_u32()
	checks += 1
	if log.n() != n:
		failed.append("%s, %s: %d events, want %d" % [_where, what, log.n(), n])
	for k in n:
		var e := SlamEvent.new()
		e.take(s)
		if k < log.n():
			# A shot that goes across the whole map ends half a millimetre beside where 32 bits have it.
			_same(log.list[k], e, "%s, event %d" % [what, k], 0.001)
