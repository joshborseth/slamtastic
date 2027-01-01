extends SlamTest
## The host against the original one: `tools/godot/match_oracle.ts` let eight seats play over lines of every kind and wrote down what came in, what each seat was told and what happened.
## Here the same comes in. What counts moves has to agree in every step; where somebody stands may drift by the last bits of a number, as the original reckons in 32 bits.

func test_hardpoint() -> void: _hold("hardpoint")
func test_search() -> void: _hold("search")
func test_deathmatch() -> void: _hold("deathmatch")

func _hold(name: String) -> void:
	var raw := FileAccess.get_file_as_bytes("res://tests/match/host_%s.bin.gz" % name).decompress_dynamic(-1, FileAccess.COMPRESSION_GZIP)
	var line := raw.find(10)
	var head: Dictionary = JSON.parse_string(raw.slice(0, line).get_string_from_utf8())
	var at := line + 1
	var cut := func(n: int) -> PackedByteArray:
		var out := raw.slice(at, at + n * 4)
		return out
	var inputs: PackedFloat32Array = cut.call(int(head.inputs)).to_float32_array()
	at += int(head.inputs) * 4
	var told: PackedInt32Array = raw.slice(at, at + int(head.told) * 4).to_int32_array()
	at += int(head.told) * 4
	var places: PackedFloat32Array = raw.slice(at, at + int(head.places) * 4).to_float32_array()
	at += int(head.places) * 4
	var events: PackedInt32Array = raw.slice(at, at + int(head.events) * 4).to_int32_array()
	var h := MatchHost.new(SlamMapData.load_map("foundry"))
	var calls: Array = head.calls
	var c := 0
	var i := 0
	var t := 0
	var p := 0
	var e := 0
	var worst := 0.0
	for n in range(0, int(head.steps) + 1):
		while c < calls.size() and int(calls[c][0]) == n:
			_call(h, calls[c])
			c += 1
		if n == 0:
			continue
		while i < inputs.size() and int(inputs[i]) == n:
			var m := SlamCmd.new()
			m.seq = int(inputs[i + 2])
			m.keys = int(inputs[i + 3])
			m.mx = inputs[i + 4]
			m.my = inputs[i + 5]
			m.yaw = inputs[i + 6]
			m.pitch = inputs[i + 7]
			m.view = inputs[i + 8]
			h.input(int(inputs[i + 1]), [m] as Array[SlamCmd])
			i += 9
		h.tick()
		for s in SlamK.SEATS:
			var x := MatchWire.read_snapshot(h.news(s))
			eq([x.ack, x.queued, x.owed] if x else [-1, 0, 0], Array(told.slice(t, t + 3)), "step %d seat %d ack, queued, owed" % [n, s])
			t += 3
		var mine := h.events.map(func(v: SlamEvent) -> Array: return [v.kind, v.a, v.b, v.v])
		var theirs := []
		while e < events.size() and events[e] == n:
			theirs.append(Array(events.slice(e + 1, e + 5)))
			e += 5
		eq(mine, theirs, "step %d what happened" % n)
		while p < places.size() and int(places[p]) == n:
			var s := int(places[p + 1])
			var x := MatchWire.read_snapshot(h.news(s)).own
			var body := h.ps[s]
			var got: Array[float] = [x.x, x.y, x.z, x.hp, x.alive, x.ammo_a, x.nades, x.seq, body.x, body.y, body.z]
			for k in got.size():
				var off := absf(got[k] - places[p + 2 + k])
				worst = maxf(worst, off)
				near(got[k], places[p + 2 + k], 0.01, "step %d seat %d, number %d" % [n, s, k])
			p += 13
		if not failed.is_empty():
			failed.append("stopped at step %d of %d" % [n, int(head.steps)])
			return
	print("      %s: %d steps as the original, never farther from it than %.5f" % [name, int(head.steps), worst])

func _call(h: MatchHost, c: Array) -> void:
	var a := c.slice(2).map(func(x: float) -> int: return int(x))
	match c[1]:
		"sit": h.sit(a[0], a[1], MatchLoad.of(a[2]), a[3] == 1)
		"stand": h.stand(a[0])
		"arm": h.arm(a[0], MatchLoad.of(a[1]))
		"line": h.line(a[0], a[1])
		"start": h.start(a[0], a[1], a[2], a[3], a[4] == 1)
		"still": h.still = a[0] == 1
		"hold": h.hold()
