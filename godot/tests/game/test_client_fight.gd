extends SlamTest
## What the client tells of a fight: whom we hit, what we throw, how we fall and come back. Each of it once, over a bad line.

## Two who stand opposite each other on open ground, and we do not miss.
static func _duel(delay: float, loss: float, mode: int = SlamK.M_ZONE) -> ClientStage:
	var s := ClientStage.new(_field())
	s.host.sit(0, 0, MatchLoad.of(SlamK.RIPSAW), false)
	s.host.sit(4, 1, MatchLoad.of(SlamK.RIPSAW), false)
	s.delay = delay
	s.jitter = delay * 0.2
	s.loss = loss
	s.begin(mode)
	s.live()
	# Nobody is spared for having only just come.
	s.run(4.0)
	return s

static func _field() -> SlamMapData:
	var map := SlamMapData.new()
	map.id = "field"
	var b := SlamBrush.new()
	b.x0 = -30.0; b.y0 = -1.0; b.z0 = -30.0; b.x1 = 30.0; b.y1 = 0.0; b.z1 = 30.0
	b.cos = 1.0
	map.world = SlamWorld.pack([b] as Array[SlamBrush], PackedFloat32Array(), { x0 = -30.0, z0 = -30.0, x1 = 30.0, z1 = 30.0 })
	for r: Array in [[SlamK.S_SPAWN, 0, 0.0, 12.0, 0.0], [SlamK.S_SPAWN, 1, 0.0, -2.0, PI], [SlamK.S_HILL, 0, 25.0, 25.0, 0.0]]:
		var q := SlamSpot.new()
		q.kind = r[0]; q.team = r[1]; q.x = r[2]; q.z = r[3]; q.yaw = r[4]
		q.sx = 1.0; q.sy = 1.0; q.sz = 1.0
		map.spots.append(q)
	return map

## Looks at the chest of seat 4, as the picture shows them.
static func _look(s: ClientStage, c: SlamCmd) -> void:
	var p := s.client.own
	var o := s.view.seats[4]
	var d := Vector3(o.x - p.x, o.y + 1.15 - p.y - p.height + SlamK.EYE, o.z - p.z)
	c.yaw = atan2(-d.x, -d.z) - p.kick_y
	c.pitch = atan2(d.y, SlamK.len2(d.x, d.z)) - p.kick_p

func test_hits_and_a_kill() -> void:
	for line: Array in [[0.0, 0.0], [45.0, 4.0]]:
		var s := _duel(line[0], line[1])
		var made: Array[SlamEvent] = []
		s.on_server = func() -> void:
			for e in s.host.events:
				if e.a == 0 and (e.kind == SlamK.E_HIT or e.kind == SlamK.E_KILL):
					made.append(e.clone())
		s.hands.plan = func(_n: int, _p: SlamPlayer, c: SlamCmd) -> void:
			_look(s, c)
			if s.view.seats[4].alive:
				c.keys = SlamK.FIRE | SlamK.ADS
		s.told.clear()
		s.run(1.5)
		var hurt := made.filter(func(e: SlamEvent) -> bool: return e.kind == SlamK.E_HIT)
		var kills := made.size() - hurt.size()
		ok(kills == 1 and hurt.size() > 2, "%d ms: %d hits and %d kills" % [line[0], hurt.size(), kills])
		eq(s.count(SlamK.E_KILL, 0), kills, "%d ms: kills that were told" % line[0])
		var told := s.told.filter(func(t: Array) -> bool: return t[1].kind == SlamK.E_HIT and t[1].a == 0)
		var last := told.filter(func(t: Array) -> bool: return t[1].ny == 1.0).size()
		eq(last, 1, "%d ms: the one that killed" % line[0])
		# The last one was shown with its shot as well, unless the line wavered too much to know of it.
		ok(told.size() - last >= hurt.size() - 1 and told.size() - last <= hurt.size() + 1, "%d ms: %d shown with their shots, for %d" % [line[0], told.size() - last, hurt.size()])
		eq(s.view.seats[4].alive, 0, "and they lie there")
		s.hands.plan = Callable()
		s.close()

func test_a_throw() -> void:
	for line: Array in [[0.0, 0.0], [45.0, 4.0]]:
		var s := _duel(line[0], line[1])
		var made: Dictionary[int, int] = {}
		s.on_server = func() -> void:
			for e in s.host.events:
				made[e.kind] = made.get(e.kind, 0) + 1
		var least := [9.9]
		var frames := [0]
		s.on_frame = func() -> void:
			var n := 0
			for k in SlamK.NADES:
				var q := s.view.projs[k]
				if q.on == 1:
					n += 1
					eq(q.by, 0, "it is ours")
			frames[0] += 1 if n == 1 else 0
			ok(n <= 1, "one grenade in the air, not two")
		s.told.clear()
		var from := s.hands.n
		s.hands.plan = func(n: int, _p: SlamPlayer, c: SlamCmd) -> void:
			c.pitch = 0.6
			if n - from < 5:
				c.keys = SlamK.NADE
			if n - from >= 260 and n - from < 265:
				c.keys = SlamK.TAC
				c.pitch = -1.45
			if n - from >= 265:
				c.pitch = -1.45
		s.run(7.0)
		ok(frames[0] > 200, "%d ms: seen for %d frames" % [line[0], frames[0]])
		for kind: int in [SlamK.E_THROW, SlamK.E_BLAST, SlamK.E_POP, SlamK.E_DAZE]:
			ok(made.get(kind, 0) > 0, "%d ms: there was one of kind %d" % [line[0], kind])
			eq(s.count(kind), made.get(kind, 0), "%d ms: events of kind %d" % [line[0], kind])
		ok(absi(s.count(SlamK.E_BOUNCE) - made.get(SlamK.E_BOUNCE, 0)) <= 1, "%d ms: %d bounces for %d" % [line[0], s.count(SlamK.E_BOUNCE), made.get(SlamK.E_BOUNCE, 0)])
		for t in s.told:
			if t[1].kind == SlamK.E_THROW:
				ok(t[1].b >= ClientThrows.FROM and t[1].a == 0, "a place among the things in the picture")
		ok(s.client.fix_most < 0.05, "%d ms: the push of our own stun was ours to feel: %.3f m" % [line[0], s.client.fix_most])
		s.close()

## Somebody shoots us: we fall once, lie there, and come back where the server has us.
func test_down_and_back() -> void:
	var s := _duel(45.0, 4.0)
	s.on_server = func() -> void:
		var c := SlamCmd.new()
		var p := s.host.ps[4]
		c.seq = p.seq + 1 + s.host.seats[4].cmds.size()
		var d := s.host.ps[0]
		c.yaw = atan2(p.x - d.x, p.z - d.z)
		c.pitch = -0.02
		c.view = s.host.m.tick
		c.keys = SlamK.FIRE | SlamK.ADS if d.alive and d.deaths == 0 else 0
		var one: Array[SlamCmd] = [c]
		s.host.input(4, one)
	s.told.clear()
	s.run(2.0)
	eq(s.count(SlamK.E_KILL, 4), 1, "we fell once")
	eq(s.view.mine().alive, 0, "and are down")
	s.run(8.0)
	eq(s.view.mine().alive, 1, "and back")
	eq(s.told.filter(func(t: Array) -> bool: return t[1].kind == SlamK.E_SPAWN and t[1].a == 0).size(), 1, "once")
	s.hands.plan = func(_n: int, _p: SlamPlayer, c: SlamCmd) -> void: c.my = 1.0
	s.run(1.0)
	var p := s.host.ps[0]
	ok(Vector3(p.x, p.y, p.z).distance_to(Vector3(s.client.own.x, s.client.own.y, s.client.own.z)) < 1.2, "where the server has us")
	s.close()

## How everybody else walks in the picture: behind the server, but evenly, although packets are lost.
func test_the_others_are_smooth() -> void:
	var s := _duel(45.0, 5.0)
	var seq := [0]
	s.on_server = func() -> void:
		seq[0] += 1
		var c := SlamCmd.new()
		c.seq = s.host.ps[4].seq + 1 + s.host.seats[4].cmds.size()
		c.yaw = PI / 2.0
		c.my = 0.5
		var one: Array[SlamCmd] = [c]
		s.host.input(4, one)
	s.run(1.0)
	var ways: Array[float] = []
	var was := [s.view.seats[4].x]
	s.on_frame = func() -> void:
		ways.append(absf(s.view.seats[4].x - was[0]))
		was[0] = s.view.seats[4].x
	s.run(2.5)
	ways.sort()
	var middle := ways[ways.size() / 2]
	ok(middle > 0.005, "they go: %.4f m in a frame" % middle)
	ok(ways[int(ways.size() * 0.03)] > middle * 0.5 and ways[int(ways.size() * 0.97)] < middle * 1.6, "evenly: %.4f to %.4f m" % [ways[int(ways.size() * 0.03)], ways[int(ways.size() * 0.97)]])
	s.close()
