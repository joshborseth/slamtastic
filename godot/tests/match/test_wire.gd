extends SlamTest
## The bytes on the line: what goes in comes out, in little enough space, and nothing from outside breaks it.

var _n: int = 1

func _dice() -> float:
	_n = _n * 48271 % 2147483647
	return _n / 2147483647.0

func _move(seq: int) -> SlamCmd:
	var c := SlamCmd.new()
	c.seq = seq
	c.keys = int(_dice() * 8191)
	c.mx = _dice() * 2.0 - 1.0
	c.my = _dice() * 2.0 - 1.0
	c.yaw = _dice() * 20.0 - 10.0
	c.pitch = _dice() * 3.0 - 1.5
	c.view = _dice() * 30000.0
	MatchWire.round_off(c)
	return c

## Somebody in the middle of a fight.
func _busy(seat: int) -> SlamPlayer:
	var p := SlamPlayer.new()
	for f in SlamPlayer.FIELDS:
		p.set(f, int(_dice() * 200.0) if SlamPlayer.WHOLE.has(f) else _dice() * 2.0)
	p.x = _dice() * 60.0 - 30.0
	p.y = _dice() * 6.0
	p.z = _dice() * 40.0 - 20.0
	p.yaw = _dice() * 30.0 - 15.0
	p.pitch = _dice() * 2.0 - 1.0
	p.vx = _dice() * 16.0 - 8.0
	p.team = seat & 1
	p.alive = 1
	p.active = 1
	p.ground = 1
	p.slot = seat >> 1 & 1
	p.ads = _dice()
	p.sprint = _dice()
	p.hp = 1.0 + _dice() * 99.0
	p.main = SlamK.VERDICT
	p.second = SlamK.SIDEKICK
	p.nades = 1
	p.tacs = 1
	p.lethal = SlamK.FRAG
	p.tac = SlamK.STUN
	p.work = _dice()
	p.loose = _dice()
	return p

func _same(a: Object, b: Object, fields: PackedStringArray, what: String) -> void:
	for f in fields:
		var x: float = a.get(f)
		var y: float = b.get(f)
		near(y, x, maxf(absf(x), 1.0) * 1e-6, "%s %s" % [what, f])

func test_moves_come_out_as_they_went_in() -> void:
	var list: Array[SlamCmd] = []
	for i in MatchWire.REPEAT:
		list.append(_move(70000 + i))
	list[-1].late = 4000000000
	var bytes := MatchWire.pack_commands(list)
	ok(bytes.size() < 200, "%d bytes for %d moves" % [bytes.size(), list.size()])
	var back := MatchWire.read_commands(bytes)
	eq(back.size(), list.size(), "how many")
	for i in list.size():
		for f in ["seq", "keys", "mx", "my", "yaw", "pitch", "view"]:
			# What `round_off` leaves is what the server reads, to the last bit: both ends walk the same way.
			eq(back[i].get(f), list[i].get(f), f)
		eq(back[i].late, 4000000000, "the last event heard")
	eq(MatchWire.read_commands(MatchWire.pack_commands([] as Array[SlamCmd])).size(), 0, "none")
	var many: Array[SlamCmd] = []
	for i in 90:
		many.append(_move(i))
	back = MatchWire.read_commands(MatchWire.pack_commands(many))
	eq(back.size(), MatchWire.MOST_MOVES, "no more than fit")
	eq(back[-1].seq, 89, "and those are the last ones")

func test_nonsense_is_no_move() -> void:
	var good := MatchWire.pack_commands([_move(1), _move(2)] as Array[SlamCmd])
	eq(MatchWire.read_commands(good).size(), 2, "good")
	eq(MatchWire.read_commands(PackedByteArray()).size(), 0, "nothing")
	eq(MatchWire.read_commands(good.slice(0, -1)).size(), 0, "too short")
	var bad := good.duplicate()
	bad.append(0)
	eq(MatchWire.read_commands(bad).size(), 0, "too long")
	bad = good.duplicate()
	bad[0] = 9
	eq(MatchWire.read_commands(bad).size(), 0, "another kind")
	for at: int in [14, 18, 22]:
		for x: float in [NAN, INF]:
			bad = good.duplicate()
			bad.encode_float(at, x)
			eq(MatchWire.read_commands(bad).size(), 0, "%s at %d" % [x, at])
	bad = good.duplicate()
	bad.encode_float(14, 1e6)
	eq(MatchWire.read_commands(bad).size(), 0, "turned too far")
	eq(MatchWire.read_snapshot(good), null, "no snapshot")
	eq(MatchWire.read_snapshot(PackedByteArray()), null, "nothing is no snapshot")

func _told(n: int, from: int, tick: int, e: SlamEvent) -> Array[MatchWire.Told]:
	var out: Array[MatchWire.Told] = []
	for i in n:
		out.append(MatchWire.pack_event(e, from + i, tick, false))
	return out

func test_a_snapshot_comes_out_as_it_went_in() -> void:
	var ps: Array[SlamPlayer] = []
	for i in SlamK.SEATS:
		ps.append(_busy(i))
	ps[6] = SlamPlayer.new()
	ps[5].second = SlamK.NO_GUN
	ps[5].reload_t = 0.0
	ps[5].slot = 0
	var pr: Array[SlamProj] = []
	for k in SlamK.NADES:
		pr.append(SlamProj.new())
	for k: int in [0, 23]:
		var q := pr[k]
		q.on = 1
		q.by = 7
		q.kind = SlamK.T_CLOUD if k else SlamK.T_FRAG
		q.t = 1.84
		q.x = -12.5
		q.y = 3.25
		q.z = 20.0
		q.vx = 0.0 if k else -18.5
		q.stuck = 0 if k else SlamK.STONE
	var m := SlamMatch.new()
	for f in SlamMatch.FIELDS:
		m.set(f, int(_dice() * 1e5) if SlamMatch.WHOLE.has(f) else _dice() * 300.0 - 90.0)
	m.seed = 4294967291
	var shot := SlamK.at(SlamK.E_SHOT, 3, 2, SlamK.ON_BODY + 7, 1.5, 2.25, -30.125)
	shot.nx = -1.0
	shot.nz = 0.5
	var events: Array[MatchWire.Told] = [MatchWire.pack_event(shot, 5000000, m.tick - 3, false), MatchWire.pack_event(SlamK.at(SlamK.E_CAP, 1, 0, 3, 0.0, 0.0, 0.0), 5000002, m.tick, true)]
	var bytes := MatchWire.pack_snapshot(2, 4000000001, 3, 14, ps[2], MatchWire.pack_scene(m, ps, pr), events)
	var s := MatchWire.read_snapshot(bytes)
	ok(s != null, "can be read")
	if s == null:
		return
	eq([s.seat, s.ack, s.queued, s.owed, s.tick], [2, 4000000001, 3, 14, m.tick], "head")
	_same(ps[2], s.own, SlamPlayer.FIELDS, "own")
	_same(ps[2], s.seen[2], SlamPlayer.FIELDS, "own among the others")
	_same(m, s.m, SlamMatch.FIELDS, "match")
	eq(s.seen[6].active, 0, "the empty seat")
	for i: int in [0, 1, 3, 4, 5, 7]:
		var p := ps[i]
		var q := s.seen[i]
		for f in ["active", "team", "alive", "ground", "slot", "main", "second", "nades", "tacs", "lethal", "tac", "kills", "deaths", "assists", "score", "damage", "obj_a", "obj_b"]:
			eq(q.get(f), p.get(f), "seat %d %s" % [i, f])
		eq(q.ammo(), p.ammo(), "rounds")
		for f in ["x", "y", "z"]:
			near(q.get(f), p.get(f), 0.002, f)
		near(q.vx, p.vx, 0.126, "vx")
		near(angle_difference(q.yaw, p.yaw + p.kick_y), 0.0, 0.0001, "yaw")
		near(q.pitch, p.pitch + p.kick_p, 0.0001, "pitch")
		near(q.height, p.height, 0.006, "height")
		near(q.ads, p.ads, 0.002, "ads")
		near(q.hp, p.hp, 1.0, "hp")
		for k in MatchWire.TIMERS.size():
			var f := MatchWire.TIMERS[k]
			near(q.get(f), p.get(f), 1.0 / MatchWire._PER[k] + 1e-6, "seat %d %s" % [i, f])
			eq(q.get(f) > 0.0, p.get(f) > 0.0, "seat %d whether %s runs" % [i, f])
	for k in SlamK.NADES:
		eq(s.projs[k].on, pr[k].on, "thing %d" % k)
		for f in ["by", "kind", "stuck", "x", "y", "z", "vx"]:
			eq(s.projs[k].get(f), pr[k].get(f), "thing %d %s" % [k, f])
		near(s.projs[k].t, pr[k].t, 0.021, "fuse")
	eq(s.events.size(), 2, "events")
	_same(shot, s.events[0], SlamEvent.FIELDS, "shot")
	eq([s.events[1].kind, s.events[1].a, s.events[1].b, s.events[1].v], [SlamK.E_CAP, 1, 0, 3], "the other event")
	eq(s.numbers, PackedInt64Array([5000000, 5000002]), "numbers")
	eq(s.ticks, PackedInt64Array([m.tick - 3, m.tick]), "when")
	eq([s.fresh(0), s.fresh(5000000), s.fresh(5000002), s.last(1), s.last(6000000)], [0, 1, 2, 5000002, 6000000], "what is new")
	for cut: int in [5, 30]:
		eq(MatchWire.read_snapshot(bytes.slice(0, -cut)) == null, true, "%d bytes short" % cut)

func test_a_snapshot_read_over_an_old_one_is_as_good_as_new() -> void:
	var fight := BenchFight.new(SlamMapData.load_map("foundry"), SlamK.M_ZONE, 3.0)
	var used: MatchSnapshot = null
	for bytes in fight.news:
		var fresh := MatchWire.read_snapshot(bytes)
		used = MatchWire.read_snapshot(bytes, used)
		_same(fresh.own, used.own, SlamPlayer.FIELDS, "own")
		_same(fresh.m, used.m, SlamMatch.FIELDS, "match")
		for i in SlamK.SEATS:
			_same(fresh.seen[i], used.seen[i], SlamPlayer.FIELDS, "seat %d" % i)
		for k in SlamK.NADES:
			_same(fresh.projs[k], used.projs[k], SlamProj.FIELDS, "thing %d" % k)
		eq([used.numbers, used.ticks, used.events.size()], [fresh.numbers, fresh.ticks, fresh.events.size()], "what happened")

func test_a_timer_in_whole_steps_stays_one() -> void:
	# A timer counts down by DT, never quite exactly. What is left is told in steps, so the client sees neither one too many nor one too few.
	var p := SlamPlayer.new()
	p.active = 1
	p.reload_t = SlamK.DT * 114.0
	for left in range(114, 0, -1):
		var ps: Array[SlamPlayer] = []
		for i in SlamK.SEATS:
			ps.append(SlamPlayer.new())
		ps[1] = p
		var s := MatchWire.read_snapshot(MatchWire.pack_snapshot(0, 0, 0, 0, ps[0], MatchWire.pack_scene(SlamMatch.new(), ps, [] as Array[SlamProj]), [] as Array[MatchWire.Told]))
		eq(roundi(s.seen[1].reload_t * 60.0), left, "steps left")
		p.reload_t = SlamK.down(p.reload_t)

func test_no_snapshot_is_longer_than_a_packet() -> void:
	# The worst there can be: eight in a fight with every timer running, everything in the air, and far more news than anybody can hear.
	var ps: Array[SlamPlayer] = []
	for i in SlamK.SEATS:
		ps.append(_busy(i))
	var pr: Array[SlamProj] = []
	for k in SlamK.NADES:
		pr.append(SlamProj.new())
		pr[k].on = 1
	var m := SlamMatch.new()
	for f in SlamMatch.FIELDS:
		m.set(f, 70001 if SlamMatch.WHOLE.has(f) else 0.1)
	var e := SlamK.at(SlamK.E_SHOT, 1, 1, 1, 1.0, 1.0, 1.0)
	e.nx = 1.0
	var bytes := MatchWire.pack_snapshot(0, 1, 0, 0, ps[0], MatchWire.pack_scene(m, ps, pr), _told(300, 1, m.tick, e))
	ok(bytes.size() <= MatchWire.MOST, "%d bytes at worst" % bytes.size())
	var s := MatchWire.read_snapshot(bytes)
	ok(s != null and s.events.size() > 0, "and it still brings news")
	ok(s.numbers[0] == 1 and s.numbers[-1] == s.events.size(), "the oldest first")
