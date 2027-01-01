extends SlamTest
## What only a client asks the rules for, against the original's answers: help for a stick, and its own throws from the hand to where they go off.

const THING: PackedStringArray = ["t", "x", "y", "z", "vx", "vy", "vz"]

var _rows: Dictionary = {}

func _read() -> void:
	var bytes := SlamReplay.open("res://tests/oracle/client.bin.gz")
	var at := bytes.find(10)
	var head: Dictionary = JSON.parse_string(bytes.slice(0, at).get_string_from_utf8())
	at += 1
	for kind: String in head:
		var many := int(head[kind][0])
		var wide := int(head[kind][1])
		var all := bytes.slice(at, at + many * wide * 4).to_float32_array()
		at += many * wide * 4
		var rows: Array[PackedFloat32Array] = []
		for i in many:
			rows.append(all.slice(i * wide, (i + 1) * wide))
		_rows[kind] = rows

func test_help_for_a_stick() -> void:
	_read()
	var w := SlamMapData.load_map("foundry").world
	var helped := 0
	for r: PackedFloat32Array in _rows.helps:
		var me := SlamPlayer.new()
		me.loose = r[0]
		me.ads = r[1]
		me.stun_t = r[2]
		var got := Slam.assist(w, me, r[3], r[4], r[5], r[6], r[7], r[8], r[9], r[10], r.slice(11, 35))
		near(got.x, r[35], 0.0005, "how much of the turn is left")
		near(got.y, r[36], 0.00005, "the turn along yaw")
		near(got.z, r[37], 0.00005, "the turn along pitch")
		helped += 1 if r[35] < 1.0 else 0
	ok(helped > 300, "somebody gets help")

func test_own_throws() -> void:
	_read()
	var w := SlamMapData.load_map("foundry").world
	var throws: Array[PackedFloat32Array] = _rows.throws
	var rolls: Array[PackedFloat32Array] = _rows.rolls
	var reached := 0
	for n in throws.size():
		var r := throws[n]
		var p := SlamPlayer.new()
		for i in 8:
			p.set(["x", "y", "z", "vx", "vy", "vz", "yaw", "pitch"][i], r[i])
		p.height = 1.8
		p.hp = 100.0
		p.alive = 1
		p.lethal = SlamK.FRAG
		p.tac = int(r[8])
		var pr: Array[SlamProj] = [SlamProj.new(), SlamProj.new(), SlamProj.new(), SlamProj.new()]
		var log := SlamLog.new()
		Slam.throw_out(p, int(r[9]), r[10], pr, log)
		_same(pr[0], r, 12, "throw %d out of the hand" % n)
		var end := int(throws[n + 1][11]) if n + 1 < throws.size() else rolls.size()
		for k in range(int(r[11]), end):
			var s := rolls[k]
			log.clear()
			Slam.roll_out(pr, w, log)
			_same(pr[0], s, 0, "throw %d, step %d" % [n, k - int(r[11])])
			eq(log.n() > 0, s[9] >= 0.0, "throw %d, step %d: a bounce" % [n, k - int(r[11])])
			if log.n() > 0:
				ok(absf(log.list[0].v - s[9]) <= 1.0, "how hard it bounced")
			var me := p.clone()
			near(Slam.burst(me, w, pr[0].kind, pr[0].x, pr[0].y, pr[0].z), s[10], 0.0005, "throw %d, step %d: for how long it stuns" % [n, k - int(r[11])])
			near(me.vx, s[11], 0.0005, "throw %d, step %d: the push" % [n, k - int(r[11])])
			near(me.vy, s[12], 0.0005, "the push up")
			near(me.vz, s[13], 0.0005, "the push")
			near(me.stun_t, s[14], 0.0005, "the stun")
			reached += 1 if s[10] >= 0.0 else 0
	ok(reached > 100, "some reach whoever threw them")

## Compares what flies and goes on from the original's numbers.
func _same(q: SlamProj, r: PackedFloat32Array, at: int, where: String) -> void:
	eq(q.on, int(r[at]), where + ": there")
	eq(q.kind, int(r[at + 8]), where + ": what it is")
	for i in THING.size():
		near(q.get(THING[i]), r[at + 1 + i], 0.0005, where + ": " + THING[i])
		q.set(THING[i], r[at + 1 + i])
