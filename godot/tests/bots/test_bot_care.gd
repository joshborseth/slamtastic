extends BotTest
## With friendly fire on a bot looks out for its own side: with its gun, with what it throws, and for what the others of its side throw.

## A bot in seat 0, one of its own in seat 1 and one of the others in seat 4, in a match that has begun. Only the bot moves by itself.
class Stage:
	extends RefCounted
	const K := preload("res://sim/k.gd")
	var h: MatchHost
	var bot: BotMind
	var g: BotGround
	var shots: int = 0
	var blows: int = 0
	## How often the one of its own was hit.
	var hit: int = 0

	func _init(ff: bool, strength: int = 2) -> void:
		var map := SlamMapData.load_map("foundry")
		h = MatchHost.new(map)
		for i: int in [0, 1, 4]:
			h.sit(i, i / 4, MatchLoad.of(K.RIPSAW), false)
		h.start(K.M_TEAM, 75, 600.0, 7, ff)
		bot = BotMind.make(strength, 0, map)
		g = bot.g
		while h.m.phase == 0:
			step()

	func put(i: int, at: Vector3) -> void:
		var p := h.ps[i]
		p.x = at.x; p.y = at.y; p.z = at.z
		p.vx = 0.0; p.vy = 0.0; p.vz = 0.0
		p.hp = 100.0
		p.safe_t = 0.0

	func step() -> void:
		h.input(0, [bot.think(h)] as Array[SlamCmd])
		h.tick()
		for e in h.events:
			if e.a == 0 and e.kind == K.E_SHOT:
				shots += 1
			elif e.a == 0 and e.kind == K.E_MELEE:
				blows += 1
			elif e.a == 0 and e.b == 1 and e.kind == K.E_HIT:
				hit += 1

	## The bot at `from` looks at `to`, where one of the others stands, for so many steps. `mate` says where the one of its own stands in each of them.
	func fight(from: Vector3, to: Vector3, steps: int, mate: Callable) -> void:
		put(0, from)
		bot.aim.face(BotMind._toward(from, to))
		shots = 0
		blows = 0
		hit = 0
		for t in steps:
			put(4, to)
			put(1, mate.call(t))
			h.ps[0].hp = 100.0
			step()

## Two places on the floor some metres apart, each in sight of the other and with nothing between them.
func _open(g: BotGround, least: float, most: float) -> Array:
	for a in range(3, g.n, 17):
		for b in range(5, g.n, 13):
			if absf(g.at[a].y) < 0.2 and absf(g.at[b].y) < 0.2 and g.gap(a, b) > least and g.gap(a, b) < most and g.sees(a, b) and g.sees(b, a) and g.straight(g.at[a], g.at[b]):
				return [g.at[a], g.at[b]]
	return []

func test_holds_fire_while_one_of_ours_is_in_the_line() -> void:
	for strength in 4:
		var s := Stage.new(true, strength)
		var w := _open(s.g, 12.0, 16.0)
		# Wherever the bot steps to, somebody of its own goes along, right in the middle.
		s.fight(w[0], w[1], 180, func(_t: int) -> Vector3: return BotSquad._feet(s.h.ps[0]).lerp(w[1], 0.5))
		eq([s.shots, s.hit], [0, 0], "shots with one of ours in the line, and hits on them, level %d" % strength)
		# The line is clear: the one of its own stands four metres behind the bot.
		s = Stage.new(true, strength)
		s.fight(w[0], w[1], 180, func(_t: int) -> Vector3: return w[0] + (w[0] - w[1]).normalized() * 4.0)
		ok(s.shots > 5, "%d shots with the line clear, level %d" % [s.shots, strength])
		eq(s.hit, 0, "and nobody of ours hit")

## Where bullets do ask whose they are, nobody waits.
func test_shoots_on_without_friendly_fire() -> void:
	var s := Stage.new(false)
	var w := _open(s.g, 12.0, 16.0)
	s.fight(w[0], w[1], 180, func(_t: int) -> Vector3: return BotSquad._feet(s.h.ps[0]).lerp(w[1], 0.5))
	ok(s.shots > 5, "%d shots" % s.shots)

## Somebody who stays where they are is walked around, until there is a line again.
func test_steps_aside_for_a_line() -> void:
	var s := Stage.new(true)
	var w := _open(s.g, 12.0, 16.0)
	var mid: Vector3 = w[0].lerp(w[1], 0.4)
	s.fight(w[0], w[1], 300, func(_t: int) -> Vector3: return mid)
	ok(s.shots > 5, "%d shots past them" % s.shots)
	eq(s.hit, 0, "and none into them")

func test_knife_not_into_ones_own() -> void:
	var s := Stage.new(true)
	var w := _open(s.g, 12.0, 16.0)
	var way: Vector3 = (w[1] - w[0]).normalized()
	s.fight(w[0], w[0] + way * 1.5, 90, func(_t: int) -> Vector3: return BotSquad._feet(s.h.ps[0]).lerp(w[0] + way * 1.5, 0.5))
	eq([s.shots, s.blows, s.hit], [0, 0, 0], "neither shots nor blows nor hits")
	s = Stage.new(true)
	s.fight(w[0], w[0] + way * 1.5, 90, func(_t: int) -> Vector3: return w[0] - way * 4.0)
	ok(s.blows > 0, "a blow when nobody of ours is in reach")

## The line by itself, without a bot: somebody at the origin who looks along -z at somebody twenty metres off.
func test_who_is_in_the_line() -> void:
	var g := BotGround.of(SlamMapData.load_map("foundry"))
	var on: PackedInt32Array = [-1, -1, -1, -1, -1, -1, -1, -1]
	var ps: Array[SlamPlayer] = []
	for i in K.SEATS:
		var p := SlamPlayer.new()
		p.team = i / 4
		p.height = 1.8
		p.ads = 1.0
		ps.append(p)
	for i: int in [0, 1, 4]:
		ps[i].active = 1
		ps[i].alive = 1
	ps[4].z = -20.0
	var o := ps[1]
	var asks := func(x: float, y: float, z: float, vx: float = 0.0, pitch: float = 0.0, turns: float = 0.0) -> int:
		o.x = x; o.y = y; o.z = z; o.vx = vx
		return BotCare.in_line(ps, 0, 0.0, pitch, turns, 20.0, g, on)
	eq(asks.call(0.2, 0.0, -10.0), 1, "a little to the right")
	eq(asks.call(-0.2, 0.0, -10.0), -1, "a little to the left")
	eq(asks.call(1.5, 0.0, -10.0), 0, "clear of it")
	eq(asks.call(1.2, 0.0, -10.0, -7.0), 1, "about to run into it")
	eq(asks.call(1.2, 0.0, -10.0, 7.0), 0, "running away from it")
	eq(asks.call(1.2, 0.0, -10.0, 0.0, 0.0, -0.8), 1, "the line is about to get to them")
	eq(asks.call(0.0, 0.0, 3.0), 0, "behind the one who shoots")
	eq(asks.call(0.0, 0.0, -35.0), 0, "far behind the one who is shot at")
	eq(asks.call(0.0, -3.0, -10.0), 0, "on a floor below")
	eq(asks.call(0.0, 0.0, -10.0, 0.0, 0.12), 0, "the shot goes over their head")
	o.alive = 0
	eq(asks.call(0.0, 0.0, -10.0), 0, "down already")
	o.alive = 1
	o.team = 1
	eq(asks.call(0.0, 0.0, -10.0), 0, "one of the others")

## Somebody of the others is known to be somewhere, and the job is to get them out of there. Whether the bot begins a throw there within a hundred chances, `mate` being where one of its own is.
func _throws(s: Stage, from: Vector3, to: Vector3, mate: Vector3) -> bool:
	s.put(0, from)
	s.put(1, mate)
	s.put(4, to)
	s.step()
	s.put(0, from)
	s.put(1, mate)
	var squad := s.bot._squad
	squad._know(s.h.ps[4], 4, true, 0)
	var order := BotSquad.Order.new()
	order.how = BotSquad.PUSH
	order.clear = to
	for n in 100:
		s.bot._poked = -999
		s.bot._throw = null
		s.bot._decide(s.h, s.h.ps[0], null, 99.0, order, s.g.stand(from), 30, s.h.m.tick)
		if s.bot._throw != null:
			return true
	return false

func test_throws_nothing_at_ones_own() -> void:
	for tac: bool in [false, true]:
		var what := "stun" if tac else "frag"
		var s := Stage.new(true)
		var w := _open(s.g, 15.0, 20.0)
		var clear: Vector3 = w[0] + (w[0] - w[1]).normalized() * 3.0
		for i in 2:
			s.h.ps[i].nades = 0 if tac else 1
			s.h.ps[i].tacs = 1 if tac else 0
		ok(_throws(s, w[0], w[1], clear), "a %s where only they are" % what)
		ok(not _throws(s, w[0], w[1], w[1] + Vector3(0.5, 0.0, 0.5)), "no %s where one of ours is" % what)
		ok(_throws(s, w[0], w[1], clear), "and one again when they have gone")
		# One of ours who is on the way there. What one of our bots has set out to do the others know.
		var job := BotSquad.Order.new()
		job.goal = w[1]
		job.stand = s.g.stand(w[1])
		var mid: Vector3 = w[1].lerp(w[0], 0.55)
		s.put(1, mid)
		s.bot._squad.sights.on[1] = s.g.stand(mid)
		s.bot._squad.orders[1] = job
		ok(BotCare.too_near(s.bot._squad, s.h.ps, 0, w[1], SlamFight.FRAG_REACH, K.FUSE), "one of ours will be there by then")
		s.bot._squad.orders[1] = null
		ok(not BotCare.too_near(s.bot._squad, s.h.ps, 0, w[1], SlamFight.FRAG_REACH, K.FUSE), "and will not without that job")
		# Without friendly fire nobody asks.
		s.h.m.ff = 0
		ok(_throws(s, w[0], w[1], w[1] + Vector3(0.5, 0.0, 0.5)), "without friendly fire a %s goes there all the same" % what)

## One of ours runs there while the pin is still in: then nothing is thrown.
func test_calls_a_throw_off() -> void:
	var s := Stage.new(true)
	var w := _open(s.g, 15.0, 20.0)
	ok(_throws(s, w[0], w[1], w[0] + (w[0] - w[1]).normalized() * 3.0), "begins a throw")
	s.put(1, w[1])
	for t in 5:
		s.bot._mind_throw(s.h, s.h.ps[0])
		if s.bot._throw == null:
			break
	eq(s.bot._throw, null, "called off")

## A live frag at one's feet is one to get away from, whoever threw it.
func test_steps_away_from_any_frag() -> void:
	for ff: bool in [true, false]:
		for by: int in [1, 4]:
			var s := Stage.new(ff, 3)
			var w := _open(s.g, 12.0, 16.0)
			s.put(0, w[0])
			var q := s.h.pr[0]
			q.on = 1
			q.by = by
			q.kind = K.T_FRAG
			q.t = 1.5
			q.x = w[0].x + 1.5
			q.y = 0.1
			q.z = w[0].z
			s.bot._squad.sights.step(s.h.m.tick, s.h.ps, s.h.pr)
			var away := 0
			for now in 90:
				if s.bot._dodge(s.h, s.h.ps[0], now) >= 0:
					away += 1
			if ff or by == 4:
				ok(away > 60, "gets away from a frag of seat %d, in %d steps of 90" % [by, away])
			else:
				eq(away, 0, "one of ours does nothing to anybody without friendly fire")

## Something one of ours has thrown: the others know where it will go off while it still flies, and keep out of there until it has.
func test_stays_out_of_where_one_of_ours_goes_off() -> void:
	for there_is_one: bool in [true, false]:
		var s := Stage.new(true)
		var w := _open(s.g, 15.0, 20.0)
		var squad := s.bot._squad
		s.put(0, w[0])
		s.put(1, Vector3(31.0, 0.0, 14.0))
		s.put(4, Vector3(-31.0, 0.0, 14.0))
		s.h.events.clear()
		if there_is_one:
			# It drops down right there.
			var q := s.h.pr[3]
			q.on = 1
			q.by = 1
			q.kind = K.T_FRAG
			q.t = K.FUSE
			q.x = w[1].x
			q.y = 2.0
			q.z = w[1].z
			s.h.events.append(SlamK.at(K.E_THROW, 1, 3, K.T_FRAG, q.x, q.y, q.z))
		var least := 99.0
		var known := -1
		var went_off := Vector3.INF
		var meant := Vector3.INF
		for t in int(K.FUSE * 60.0) + 5:
			# Nobody else gives it anything to do.
			squad._next = s.h.m.tick + 100
			squad._give(0, s.g.stand(w[1]), BotSquad.RUN)
			s.put(4, Vector3(-31.0, 0.0, 14.0))
			s.step()
			if went_off == Vector3.INF:
				least = minf(least, BotSquad._flat(BotSquad._feet(s.h.ps[0]), w[1]))
			if known < 0 and not squad.calls.is_empty() and squad.calls[0].stand >= 0:
				known = t
			for e in s.h.events:
				if e.kind == K.E_BLAST:
					went_off = Vector3(e.x, e.y, e.z)
					ok(went_off.distance_to(meant) < 0.05, "where it was expected to: %s, %s" % [went_off, meant])
			if not squad.calls.is_empty():
				meant = squad.calls[0].at
		if there_is_one:
			ok(known >= 0 and known < 20, "known after %d steps" % known)
			ok(went_off != Vector3.INF, "and it went off")
			ok(least > SlamFight.FRAG_REACH - 0.7, "no nearer than %.1f m while it burns" % least)
			ok(squad.calls.is_empty(), "over")
		else:
			ok(least < 3.0, "there when there is nothing, %.1f m" % least)
