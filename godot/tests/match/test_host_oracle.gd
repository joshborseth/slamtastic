extends SlamTest
## The host against the original one: `tools/godot/match_oracle.ts` let eight seats play over lines of every kind and wrote down what came in, what each seat was told and what happened.
## Here the same comes in. What counts moves has to agree in every step; where somebody stands may drift by the last bits of a number, as the original reckons in 32 bits.

## The host with a memory as narrow as the original's, which keeps every number in 32 bits. Without it a fuse of 2.6 s, which is all but exactly 156 steps, goes off a step early or late.
class Narrow:
	extends MatchHost

	static func _round(r: RefCounted) -> void:
		var b := StreamPeerBuffer.new()
		r.put(b)
		b.seek(0)
		r.take(b)

	func _drive(seat: int, c: SlamCmd, guess: bool = false) -> void:
		super(seat, c, guess)
		_round(ps[seat])

	func tick() -> void:
		super()
		_round(m)
		for p in ps:
			_round(p)
		for q in pr:
			_round(q)
		for s in seats:
			if s:
				_round(s.real)
				_round(s.guess)

func test_hardpoint() -> void: _hold("hardpoint")
func test_search() -> void: _hold("search")
func test_deathmatch() -> void: _hold("deathmatch")
func test_control() -> void: _hold("control")

func _hold(name: String) -> void:
	var raw := FileAccess.get_file_as_bytes("res://tests/match/host_%s.bin.gz" % name).decompress_dynamic(-1, FileAccess.COMPRESSION_GZIP)
	var line := raw.find(10)
	var head: Dictionary = JSON.parse_string(raw.slice(0, line).get_string_from_utf8())
	var at := line + 1
	var inputs: PackedFloat32Array = raw.slice(at, at + int(head.inputs) * 4).to_float32_array()
	at += int(head.inputs) * 4
	var told: PackedInt32Array = raw.slice(at, at + int(head.told) * 4).to_int32_array()
	at += int(head.told) * 4
	var places: PackedFloat32Array = raw.slice(at, at + int(head.places) * 4).to_float32_array()
	at += int(head.places) * 4
	var events: PackedInt32Array = raw.slice(at, at + int(head.events) * 4).to_int32_array()
	var h := Narrow.new(SlamMapData.load_map("foundry"))
	var calls: Array = head.calls
	var c := 0
	var i := 0
	var t := 0
	var p := 0
	var e := 0
	var worst := 0.0
	var odd := {}
	# What happened and has not been found on the other side yet, and how much was found a step early or late.
	var mine: Array = []
	var yours: Array = []
	var shifted := 0
	# What was never found: the last shot of a burst that began a step late. One in a hundred is let pass.
	var alone: Array[String] = []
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
			var x := h.seats[s]
			eq([x.last.seq, x.cmds.size(), x.owed] if x else [-1, 0, 0], Array(told.slice(t, t + 3)), "step %d seat %d ack, queued, owed" % [n, s])
			t += 3
		var theirs := []
		while e < events.size() and events[e] == n:
			theirs.append(Array(events.slice(e + 1, e + 5)))
			e += 5
		for v in h.events:
			mine.append([n, [v.kind, v.a, v.b, v.v]])
		for v: Array in theirs:
			yours.append([n, v])
		shifted += _pair(mine, yours)
		for l: Array in [mine, yours]:
			while not l.is_empty() and l[0][0] < n - SLACK:
				alone.append("step %d: %s only %s" % [l[0][0], l[0][1], "here" if l == mine else "in the original"])
				l.remove_at(0)
		while p < places.size() and int(places[p]) == n:
			var s := int(places[p + 1])
			var x := MatchWire.read_snapshot(h.news(s)).own
			var body := h.ps[s]
			var got: Array[float] = [x.x, x.y, x.z, x.hp, x.alive, x.ammo_a, x.nades, x.seq, body.x, body.y, body.z]
			for k in got.size():
				var off := absf(got[k] - places[p + 2 + k])
				if k == 5 or k == 3:
					# Rounds and health follow from shots, and one a step late may fall on the other side of this moment. It must be right by the next one, but for one round
					# (the last of a burst, until the next magazine) and one step of getting well again.
					var was: float = odd.get(s * 16 + k, 0.0)
					odd[s * 16 + k] = off
					ok(minf(off, was) < 1.01, "step %d seat %d, %s: got %s, want %s" % [n, s, "rounds" if k == 5 else "health", got[k], places[p + 2 + k]])
					continue
				worst = maxf(worst, off)
				near(got[k], places[p + 2 + k], 0.01, "step %d seat %d, number %d" % [n, s, k])
			p += 13
		if not failed.is_empty():
			failed.append("stopped at step %d of %d" % [n, int(head.steps)])
			return
	ok(alone.size() * 100 < events.size() / 5, str(alone))
	ok(shifted * 20 < events.size() / 5, "%d events beside their step" % shifted)
	print("      %s: %d steps as the original, never farther from it than %.5f, %d of %d events a few steps or a number beside it, %d missing" % [name, int(head.steps), worst, shifted, events.size() / 5, alone.size()])

## As many steps as lie between two shots of the quickest gun: so much later the last one of a burst falls that began a step late.
const SLACK: int = 4

## Takes out of both lists what is in both, within so many steps and one of whatever `v` measures. Returns how many of them were not the same to the step and the number.
func _pair(mine: Array, yours: Array) -> int:
	var off := 0
	for exact: bool in [true, false]:
		for i in range(mine.size() - 1, -1, -1):
			var a: Array = mine[i]
			for k in yours.size():
				var b: Array = yours[k]
				var same: bool = a == b if exact else absi(a[0] - b[0]) <= SLACK and a[1].slice(0, 3) == b[1].slice(0, 3)
				if same:
					off += 0 if exact else 1
					mine.remove_at(i)
					yours.remove_at(k)
					break
	return off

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
