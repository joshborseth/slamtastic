extends SlamTest
## The host of a match: who sits where, and what becomes of moves that come late, in lumps or not at all. test/line.test.ts has the same for the original.

const STEP: float = SlamK.DT

static func _box(x0: float, y0: float, z0: float, x1: float, y1: float, z1: float) -> SlamBrush:
	var b := SlamBrush.new()
	b.x0 = x0; b.y0 = y0; b.z0 = z0; b.x1 = x1; b.y1 = y1; b.z1 = z1
	b.cos = 1.0
	return b

static func _spot(kind: int, team: int, x: float, y: float, z: float, yaw: float, size: float) -> SlamSpot:
	var s := SlamSpot.new()
	s.kind = kind; s.team = team; s.x = x; s.y = y; s.z = z; s.yaw = yaw; s.sx = size; s.sy = size; s.sz = size
	return s

## An open field: one side at one end, the other one on the other.
static func _field() -> SlamMapData:
	var map := SlamMapData.new()
	map.id = "field"
	map.world = SlamWorld.pack([_box(-30, -1, -30, 30, 0, 30)] as Array[SlamBrush], PackedFloat32Array(), { x0 = -30.0, z0 = -30.0, x1 = 30.0, z1 = 30.0 })
	map.spots = [_spot(SlamK.S_SPAWN, 0, 0, 0, 20, 0, 0), _spot(SlamK.S_SPAWN, 1, 0, 0, -4, 0, 0), _spot(SlamK.S_HILL, 0, 25, 1, 25, 0, 1)]
	return map

static func _move(seq: int, keys: int, my: float, yaw: float, pitch: float = 0.0, view: float = 0.0) -> SlamCmd:
	var c := SlamCmd.new()
	c.seq = seq; c.keys = keys; c.my = my; c.yaw = yaw; c.pitch = pitch; c.view = view
	return c

## Two at a match in which the round has begun.
static func _duel(gun: int = SlamK.RIPSAW) -> MatchHost:
	var h := MatchHost.new(_field())
	h.sit(0, 0, MatchLoad.of(gun), false)
	h.sit(1, 1, MatchLoad.of(SlamK.RIPSAW), false)
	h.start(SlamK.M_ZONE, 200, 480.0, 7, false)
	for n in 400:
		h.tick()
	return h

## Takes what has come over the line out of `made`, where the moves wait that have not.
static func _all(made: Array[SlamCmd]) -> Array[SlamCmd]:
	var out := made.duplicate()
	made.clear()
	return out

class Run:
	var host: MatchHost
	var own: Array[MatchSnapshot] = []
	var seen: Array[MatchSnapshot] = []
	## How far the others saw the runner go in each step.
	var steps: PackedFloat64Array = []

## The first of two runs in bends, and nothing of it arrives from step `from` to step `to`. The other only looks.
static func _run(many: int, from: int, to: int, bend: Callable = func(n: int) -> float: return sin(n * 0.04) * 0.5) -> Run:
	var r := Run.new()
	r.host = _duel()
	var turn := r.host.ps[0].yaw
	var made: Array[SlamCmd] = []
	for n in range(1, many + 1):
		made.append(_move(n, SlamK.SPRINT, 1.0, turn + bend.call(n)))
		if n < from or n >= to:
			r.host.input(0, _all(made))
		r.host.tick()
		r.own.append(MatchWire.read_snapshot(r.host.news(0)))
		r.seen.append(MatchWire.read_snapshot(r.host.news(1)))
	for i in range(1, many):
		var a := r.seen[i - 1].seen[0]
		var b := r.seen[i].seen[0]
		r.steps.append(SlamK.len2(b.x - a.x, b.z - a.z))
	return r

static func _at(s: MatchSnapshot) -> Array:
	return [s.own.x, s.own.y, s.own.z]

func test_moves_in_a_lump_bring_the_runner_where_they_are() -> void:
	var good := _run(120, 999, 999)
	var bad := _run(120, 60, 72)
	eq(_at(bad.own[-1]), _at(good.own[-1]), "the same place in the end")
	ok(good.steps[55] > 0.08, "the runner runs: %s a step" % good.steps[55])
	for s: MatchSnapshot in bad.own.slice(60, 70):
		# Before the lump comes, the runner's own client only hears of moves it has made.
		eq(s.ack, 59, "ack")
		eq(_at(s), _at(bad.own[58]), "where the line broke")
	var run := good.steps[55]
	for d: float in bad.steps.slice(50, 90):
		ok(d > run * 0.5 and d < run * 2.2, "the others see one run on: %s of %s" % [d, run])

func test_nobody_plays_on_behind_everybody_else() -> void:
	for gap: int in [30, 60, 200]:
		var r := _run(260 + gap, 60, 60 + gap)
		ok(r.own[60 + gap + 8].queued < 7, "soon after")
		var end := r.own[-1]
		eq([end.queued, end.ack], [0, 260 + gap], "a gap of %d" % gap)
		ok(end.owed < 2, "owed")

func test_whoever_turns_while_their_moves_are_late_does_not_leap() -> void:
	var back := func(n: int) -> float: return PI if n > 62 else 0.0
	var good := _run(120, 999, 999, back)
	var bad := _run(120, 60, 72, back)
	for d: float in bad.steps.slice(50, 110):
		ok(d < good.steps[55] * 3.5, "a step of %s" % d)
	var a := good.seen[-1].seen[0]
	var b := bad.seen[-1].seen[0]
	ok(SlamK.len2(a.x - b.x, a.z - b.z) < 0.03, "over at the right place")

func test_a_silent_second_makes_the_guess_the_truth() -> void:
	var r := _run(140, 60, 999)
	eq([r.own[73].owed, r.own[100].owed], [15, 15], "owes a quarter of a second")
	eq(_at(r.own[100]), _at(r.own[58]), "and is where the line broke for a second")
	eq(r.own[130].owed, 0, "then nobody waits any more")
	ok(_at(r.own[130]) != _at(r.own[58]), "and they are where the others saw them go")
	# After a quarter of a second they are only slowing down.
	ok(r.steps[62] > 0.08 and r.steps[120] < 0.001, "%s, %s" % [r.steps[62], r.steps[120]])

func test_whoever_is_hurt_while_their_moves_are_late_is_hurt_all_the_same() -> void:
	var h := _run(70, 60, 999).host
	ok(h.seats[0].owed > 5 and h.seats[0].ahead, "on a guess")
	h.ps[0].hp = 40.0
	h.ps[0].regen_t = 4.0
	h.tick()
	near(MatchWire.read_snapshot(h.news(0)).own.hp, 40.0, 0.001, "hurt")
	h.ps[0].alive = 0
	h.ps[0].spawn_t = 3.0
	h.tick()
	eq(MatchWire.read_snapshot(h.news(0)).own.alive, 0, "down")

func test_a_push_waits_for_the_moves_before_it() -> void:
	var h := _run(70, 60, 999).host
	h.ps[0].vx += 5.0
	h.ps[0].stun_t = 1.5
	h.tick()
	var s := h.seats[0]
	eq(s.blows.size(), 1, "one blow waits")
	near(s.blows[0].vx, 5.0, 0.0001, "as hard as it was")
	near(s.real.stun_t, 0.0, 0.0001, "the client is not stunned yet")
	var late: Array[SlamCmd] = []
	for n in range(60, 72):
		late.append(_move(n, 0, 0.0, 0.0))
	h.input(0, late)
	h.tick()
	eq(s.blows.size(), 0, "and has come once the moves are here")
	ok(h.ps[0].stun_t > 1.0, "stunned")

## What our player does (`keys` by step) against one who stands still a few metres ahead, while nothing arrives when `late` says so.
func _deed(gun: int, z: float, keys: Callable, late: Callable) -> Dictionary:
	var h := _duel(gun)
	var p := h.ps[0]
	var q := h.ps[1]
	p.x = 0.0
	p.y = 0.0
	p.z = z
	var kept: Array[SlamCmd] = []
	var told := {}
	var hurt := 0.0
	for n in range(1, 420):
		for f in ["x", "y", "z", "vx", "vy", "vz", "safe_t"]:
			q.set(f, 0.0)
		var had := q.hp
		var k: int = keys.call(n)
		kept.append(_move(n, k, 1.0 if n < 30 and k & SlamK.SPRINT else 0.0, 0.0, -0.05, 1e6))
		if not late.call(n):
			h.input(0, _all(kept))
		h.tick()
		hurt += maxf(0.0, had - q.hp)
		for e in h.events:
			told[e.kind] = told.get(e.kind, 0) + 1
	return { hurt = roundi(hurt), told = [SlamK.E_SHOT, SlamK.E_HIT, SlamK.E_KILL, SlamK.E_THROW, SlamK.E_BLAST, SlamK.E_MELEE].map(func(e: int) -> int: return told.get(e, 0)), left = [p.ammo_a, p.nades] }

func test_what_somebody_does_is_done_once() -> void:
	var never := func(_n: int) -> bool: return false
	var nade := func(n: int) -> int: return SlamK.NADE if n >= 20 and n < 150 else 0
	eq(_deed(0, 9.0, nade, never).told.slice(3, 5), [1, 1], "one throw, one blast")
	for size: int in [2, 5, 7, 10, 15]:
		var d := _deed(0, 9.0, nade, func(n: int) -> bool: return n % size != 0)
		eq([d.told[3], d.told[4], d.left[1]], [1, 1, 0], "a grenade in lumps of %d" % size)
	for gun: int in [0, 1]:
		var tap := func(n: int) -> int: return (SlamK.SPRINT if n < 80 else 0) | (SlamK.FIRE if n >= 30 and n < 33 else 0)
		var clean := _deed(gun, 6.0, tap, never)
		ok(clean.told[1] > 0, "gun %d hits" % gun)
		for steps: int in [6, 10, 15]:
			eq(_deed(gun, 6.0, tap, func(n: int) -> bool: return n >= 31 and n < 31 + steps), clean, "gun %d, a gap of %d" % [gun, steps])
	var twice := func(n: int) -> int: return SlamK.MELEE if n == 10 or n == 40 else 0
	var blows := _deed(0, 1.6, twice, never)
	eq(blows.told[5], 2, "two blows")
	eq(_deed(0, 1.6, twice, func(n: int) -> bool: return n >= 41 and n < 51), blows, "two blows over a gap")

func test_every_event_arrives_once_over_a_bad_line() -> void:
	# Every third packet down gets lost, some come twice, some late, and every fourth up is lost.
	var h := MatchHost.new(SlamMapData.load_map("foundry"))
	for i in SlamK.SEATS:
		h.sit(i, i & 1, MatchLoad.of(i % 3), false)
		h.line(i, 60)
	h.start(SlamK.M_TEAM, 100, 300.0, 3, true)
	var heard := 0
	var told: Array = []
	var got: Array = []
	var sent: Array[SlamCmd] = []
	var air: Array = []
	var most := 0
	var sizes := 0
	# The round itself was told before there was anybody to listen: `start` said it, and it waits.
	for e in h.events:
		told.append([e.kind, e.a, e.b, e.v])
	for n in range(1, 1600):
		for i in SlamK.SEATS:
			var c := _move(n, SlamK.ADS | SlamK.FIRE if n % 60 < 30 else SlamK.SPRINT, 1.0, n * 0.02 + i, 0.0, h.m.tick - 3)
			if i == 0:
				sent.append(c)
				c.late = heard
				if n % 4 and n < 1500 or n >= 1500:
					h.input(0, MatchWire.read_commands(MatchWire.pack_commands(sent.slice(-MatchWire.REPEAT) as Array[SlamCmd])))
			else:
				h.input(i, [c] as Array[SlamCmd])
		h.tick()
		if n < 1500:
			for e in h.events:
				told.append([e.kind, e.a, e.b, e.v])
		var bytes := h.news(0)
		most = maxi(most, bytes.size())
		sizes += bytes.size()
		if n % 3 or n >= 1500:
			air.append([n + 2 + (n * 7) % 4, bytes])
		if n % 11 == 0:
			air.append([n + 9, bytes])
		for a: Array in air.filter(func(a: Array) -> bool: return a[0] == n):
			var s := MatchWire.read_snapshot(a[1])
			for k in range(s.fresh(heard), s.events.size()):
				if s.ticks[k] <= h.m.tick and got.size() < told.size():
					var e := s.events[k]
					got.append([e.kind, e.a, e.b, e.v])
			heard = s.last(heard)
		air = air.filter(func(a: Array) -> bool: return a[0] > n)
	ok(told.size() > 300, "%d events" % told.size())
	eq(got.size(), told.size(), "as many as there were")
	ok(got == told, "and in their order")
	ok(most < 1200, "the longest snapshot has %d bytes" % most)
	print("      a snapshot of eight in a fight: %d bytes on average, %d at most, over a line that takes 60 to 90 ms and loses a third" % [sizes / 1599, most])

func test_what_lasts_waits_for_whoever_was_away() -> void:
	var h := _duel()
	h.events.clear()
	var began := h.seats[1].pending.size()
	h._log.clear()
	SlamK.say(h._log, SlamK.at(SlamK.E_KILL, 0, 1, 0, 0.0, 0.0, 0.0))
	SlamK.say(h._log, SlamK.at(SlamK.E_SHOT, 0, 0, 0, 0.0, 0.0, 0.0))
	h._spread()
	eq(h.seats[1].pending.size(), began + 2, "both wait")
	for n in 90:
		h.tick()
	var kinds := Array(MatchWire.read_snapshot(h.news(1)).events).map(func(e: SlamEvent) -> int: return e.kind)
	ok(kinds.has(SlamK.E_KILL), "a kill is still worth hearing")
	ok(not kinds.has(SlamK.E_SHOT), "a shot is not")

func test_who_sits_where() -> void:
	var h := MatchHost.new(SlamMapData.load_map("foundry"))
	for i in 7:
		h.sit(i, i & 1, MatchLoad.of(SlamK.HORNET), false)
	h.start(SlamK.M_ZONE, 250, 300.0, 9, false)
	eq(h.news(7).size(), 0, "nothing for an empty seat")
	h.arm(0, MatchLoad.of(SlamK.VERDICT))
	eq([h.ps[0].main, h.ps[0].ammo_a], [SlamK.VERDICT, 5], "another class at once before the start")
	for n in 10:
		h.hold()
		h.tick()
	near(h.m.phase_t, 6.0, 0.02, "the countdown waits")
	for n in 400:
		h.tick()
	eq(h.m.phase, 1, "it has begun")
	h.sit(7, 1, MatchLoad.of(SlamK.RIPSAW), true)
	eq([h.ps[7].alive, h.ps[7].active, h.ps[7].team, h.ps[7].ammo_a], [1, 1, 1, 32], "in it at once")
	ok(h.events.any(func(e: SlamEvent) -> bool: return e.kind == SlamK.E_SPAWN and e.a == 7), "and told")
	var from := Vector3(h.ps[7].x, 0, h.ps[7].z)
	for n in range(1, 60):
		h.input(7, [_move(n, 0, 1.0, h.ps[7].yaw)] as Array[SlamCmd])
		h.tick()
	ok(from.distance_to(Vector3(h.ps[7].x, 0, h.ps[7].z)) > 1.0, "and can walk")
	h.arm(0, MatchLoad.of(SlamK.RIPSAW))
	eq(h.ps[0].main, SlamK.VERDICT, "not in the middle of a life")
	h.ps[0].alive = 0
	h.ps[0].spawn_t = 0.1
	for n in 10:
		h.tick()
	eq([h.ps[0].alive, h.ps[0].main, h.ps[0].ammo_a], [1, SlamK.RIPSAW, 32], "but for the next one")
	h.stand(7)
	eq([h.ps[7].active, h.news(7).size()], [0, 0], "gone")
	h.start(SlamK.M_ZONE, 250, 300.0, 10, false)
	eq([h.ps[0].main, h.ps[0].active, h.ps[7].active, h.m.score_a], [SlamK.RIPSAW, 1, 0, 0], "what one carries outlasts a match")

func test_the_bomb_stays_where_its_carrier_left_and_rounds_go_on() -> void:
	var h := MatchHost.new(SlamMapData.load_map("foundry"))
	for i in 4:
		h.sit(i, i & 1, MatchLoad.of(SlamK.RIPSAW), false)
	h.start(SlamK.M_FUSE, 6, 100.0, 2, false)
	h.carry(2, 3, 0.0)
	eq([h.m.score_a, h.m.score_b, h.m.round], [2, 3, 5], "goes on from there")
	h.m.thing = 1
	h.m.thing_by = 0
	h.stand(0)
	eq([h.m.thing, h.m.thing_by], [2, 99], "lies there")
	for n in 400:
		h.tick()
	h.sit(0, 0, MatchLoad.of(SlamK.RIPSAW), true)
	eq(h.ps[0].alive, 0, "whoever comes in the middle of a round waits for the next")

func test_a_pause_stands_still() -> void:
	var r := _run(40, 999, 999)
	var h := r.host
	h.still = true
	var tick := h.m.tick
	var clock := h.m.clock
	h.input(0, [_move(41, SlamK.SPRINT, 1.0, 0.0), _move(42, SlamK.SPRINT, 1.0, 0.0)] as Array[SlamCmd])
	h.tick()
	var at := _at(MatchWire.read_snapshot(h.news(0)))
	for n in 50:
		h.input(0, [_move(43 + n, SlamK.IDLE, 0.0, 0.0)] as Array[SlamCmd])
		h.tick()
	var s := MatchWire.read_snapshot(h.news(0))
	eq(_at(s), at, "stands")
	eq([h.m.tick, h.m.clock], [tick + 51, clock], "only the steps are counted")
	eq([s.ack, s.queued, s.owed, s.own.vx, s.own.vz], [92, 0, 0, 0.0, 0.0], "nothing is made up for")

func test_eight_play_every_mode() -> void:
	for mode: int in [SlamK.M_ZONE, SlamK.M_FUSE, SlamK.M_CTRL, SlamK.M_TEAM]:
		var h := MatchHost.new(SlamMapData.load_map("foundry"))
		for i in SlamK.SEATS:
			h.sit(i, i & 1, MatchLoad.of(i % 3), false)
		h.start(mode, 6 if mode == SlamK.M_FUSE else 250, 300.0, 5, false)
		var kinds := {}
		var all: PackedInt64Array = []
		var news := 0
		for n in range(1, 1200):
			for i in SlamK.SEATS:
				var keys: int = [SlamK.SPRINT, SlamK.ADS | SlamK.FIRE, SlamK.SPRINT | SlamK.JUMP, SlamK.SPRINT | SlamK.CROUCH, SlamK.NADE, SlamK.FIRE, SlamK.RELOAD][(n / 45 + i) % 7]
				# Seat 3 comes in lumps of six.
				h.input(i, [_move(n, keys, 1.0, (n / 70 + i) * 2.4, 0.0, h.m.tick - 3)] as Array[SlamCmd] if i != 3 else ([] as Array[SlamCmd]))
			var began := Time.get_ticks_usec()
			h.tick()
			var ticked := Time.get_ticks_usec()
			for i in SlamK.SEATS:
				h.news(i)
			news += Time.get_ticks_usec() - ticked
			all.append(Time.get_ticks_usec() - began)
			for e in h.events:
				kinds[e.kind] = kinds.get(e.kind, 0) + 1
			for p in h.ps:
				if not (is_finite(p.x) and is_finite(p.y) and absf(p.x) < 60.0 and p.y > -5.0):
					ok(false, "somebody is at %s %s" % [p.x, p.y])
					return
		ok(kinds.has(SlamK.E_LIVE) and kinds.has(SlamK.E_SHOT) and kinds.has(SlamK.E_BLAST), "mode %d is played: %s" % [mode, kinds])
		all.sort()
		print("      mode %d: a step with all its news takes %.2f ms, one in a hundred %.2f ms or more; the news are %.2f ms of it" % [mode, all[all.size() / 2] / 1000.0, all[all.size() * 99 / 100] / 1000.0, news / 1000.0 / all.size()])

func test_nobody_comes_in_with_their_nose_at_a_crate() -> void:
	var map := SlamMapData.load_map("foundry")
	var h := MatchHost.new(map)
	var turned := 0
	for i in map.spots.size():
		var a := map.spots[i]
		var b := h.spots[i]
		if a.yaw == b.yaw:
			continue
		turned += 1
		ok([SlamK.S_SPAWN, SlamK.S_ROUND_SPAWN, SlamK.S_FORWARD_SPAWN].has(a.kind), "only where somebody comes in")
		ok(h._wide(b, b.yaw) > h._wide(a, a.yaw) + 0.5, "spot %d sees farther than before" % i)
	# And the map itself, which everybody shares, is as it was: another host turns as many.
	var again := MatchHost.new(map)
	for i in map.spots.size():
		eq(again.spots[i].yaw, h.spots[i].yaw, "spot %d the same for everybody" % i)
	print("      %d of %d places turned" % [turned, map.spots.size()])

func test_a_mark_finds_the_enemy_but_not_through_smoke() -> void:
	var h := _duel()
	var p := h.ps[0]
	var q := h.ps[1]
	p.x = 0.0; p.y = 0.0; p.z = 9.0
	q.x = 0.0; q.y = 0.0; q.z = -4.0
	var mark := h.cast_mark(0, 0.0, -0.03, false)
	ok(mark.get("danger", false) and mark.at.is_equal_approx(Vector3(0.0, q.height * 0.85, -4.0)), "the enemy: %s" % mark)
	mark = h.cast_mark(0, 0.0, -0.5, false)
	ok(not mark.danger and absf(mark.at.y - 0.35) < 0.01, "the ground: %s" % mark)
	eq(h.cast_mark(0, PI, 0.5, false), {}, "the open sky")
	var cloud := h.pr[0]
	cloud.on = 1
	cloud.kind = SlamK.T_CLOUD
	cloud.t = 5.0
	cloud.z = 2.0
	ok(h.veiled(Vector3(0, 1.6, 9), Vector3(0, 1.3, -4)), "smoke between them")
	ok(not h.veiled(Vector3(9, 1.6, 9), Vector3(9, 1.3, -4)), "none beside it")
	eq(h.cast_mark(0, 0.0, 0.0, false).get("danger", false), false, "nobody to be seen in it")
	p.alive = 0
	eq(h.cast_mark(0, 0.0, -0.5, false), {}, "the dead mark nothing")

## Somebody lays the Verdict down, which counts from their next life on, and somebody else of their side asks for it meanwhile and comes back first: there is one on the field, not two.
func test_one_verdict_on_the_field() -> void:
	var h := MatchHost.new(_field())
	h.sit(0, 0, MatchLoad.of(SlamK.VERDICT), false)
	h.sit(1, 0, MatchLoad.of(SlamK.RIPSAW), false)
	h.sit(4, 1, MatchLoad.of(SlamK.VERDICT), false)
	h.start(SlamK.M_TEAM, 200, 480.0, 7, true)
	while h.m.phase != 1:
		h.tick()
	h.arm(0, MatchLoad.of(SlamK.RIPSAW))
	h.arm(1, MatchLoad.of(SlamK.VERDICT))
	var down := func(seat: int) -> void:
		h.ps[seat].safe_t = 0.0
		SlamFight.hurt(h.m, h.ps, seat, seat, 500.0, SlamK.HOW_FALL, 1, 0.0, 0.0, 0.0, SlamLog.new())
		for n in 60 * 6:
			h.tick()
		eq(h.ps[seat].alive, 1, "back")
	down.call(1)
	eq([h.ps[0].main, h.ps[1].main], [SlamK.VERDICT, SlamK.RIPSAW], "the one who has it still has it")
	# Somebody new in the place of a bot, who was promised it as well.
	h.sit(2, 0, MatchLoad.of(SlamK.VERDICT), true)
	eq(h.ps[2].main, SlamK.RIPSAW, "and whoever comes late has to wait for it too")
	h.stand(2)
	down.call(0)
	eq([h.ps[0].main, h.ps[1].main], [SlamK.RIPSAW, SlamK.RIPSAW], "laid down")
	down.call(1)
	eq([h.ps[0].main, h.ps[1].main, h.ps[1].ammo_a], [SlamK.RIPSAW, SlamK.VERDICT, 5], "and taken up")
	# Between two matches everybody has what they asked for at once, whoever asked first.
	h.arm(1, MatchLoad.of(SlamK.HORNET))
	h.arm(0, MatchLoad.of(SlamK.VERDICT))
	h.start(SlamK.M_TEAM, 200, 480.0, 7, true)
	eq([h.ps[0].main, h.ps[1].main], [SlamK.VERDICT, SlamK.HORNET], "a new match")
	h.arm(1, MatchLoad.of(SlamK.VERDICT))
	h.arm(0, MatchLoad.of(SlamK.RIPSAW))
	eq([h.ps[0].main, h.ps[1].main], [SlamK.RIPSAW, SlamK.VERDICT], "and in the countdown")

## Somebody hurts a foe and leaves, and a bot takes their seat. Whoever finishes the foe gets the kill, and the bot had no part in it.
func test_help_does_not_pass_to_whoever_comes_after() -> void:
	var h := MatchHost.new(SlamMapData.load_map("foundry"))
	for i in SlamK.SEATS:
		h.sit(i, i / 4, MatchLoad.of(SlamK.RIPSAW), false)
	h.start(SlamK.M_TEAM, 50, 600.0, 7, true)
	while h.m.phase != 1:
		h.tick()
	for p in h.ps:
		p.safe_t = 0.0
	var log := SlamLog.new()
	var wound := func(by: int, much: float) -> void: SlamFight.hurt(h.m, h.ps, by, 4, much, 0, 1, h.ps[4].x, h.ps[4].y, h.ps[4].z, log)
	wound.call(0, 30.0)
	wound.call(1, 30.0)
	h.stand(0)
	h.sit(0, 0, MatchLoad.of(SlamK.RIPSAW), true)
	wound.call(2, 60.0)
	eq([h.ps[2].kills, h.ps[1].assists, h.ps[0].assists, h.ps[0].score], [1, 1, 0, 0], "the kill, the help, and nothing for the one who came after")

## Somebody runs across, and the other shoots at where the runner was `back` steps ago and says that this is what they saw. Whether that hits.
static func _shot_at_the_past(trip: int, back: int) -> bool:
	var h := _duel(SlamK.VERDICT)
	h.line(0, trip)
	var p := h.ps[0]
	var was: Dictionary[int, float] = {}
	var seq := 1000
	for n in 90:
		h.ps[1].x = -6.0 + 0.15 * n
		h.ps[1].safe_t = 0.0
		h.ps[1].hp = 250.0
		was[h.m.tick] = h.ps[1].x
		seq += 1
		var fire := n == 80
		var dx: float = was.get(h.m.tick - back, 0.0) - p.x
		var dz := h.ps[1].z - p.z
		var c := _move(seq, SlamK.ADS | (SlamK.FIRE if fire else 0), 0.0, atan2(-dx, -dz), atan2(1.1 - 1.64, absf(dz)), h.m.tick - back)
		h.input(0, [c] as Array[SlamCmd])
		h.tick()
		if h.ps[1].hp < 250.0:
			return true
	return false

## A shot counts where the shooter saw it, but nobody sees farther back than their line is long.
func test_nobody_shoots_farther_into_the_past_than_their_line_is_long() -> void:
	ok(_shot_at_the_past(0, 3), "a good line, a moment ago")
	ok(not _shot_at_the_past(0, 18), "a good line, and says it was a third of a second ago")
	ok(_shot_at_the_past(200, 18), "a bad line, a third of a second ago")
	ok(not _shot_at_the_past(400, 40), "two thirds of a second ago, whatever the line")

## Whoever says they have heard what they were never told still gets it.
func test_nobody_has_heard_what_they_were_not_told() -> void:
	var h := _duel()
	h.news(1)
	SlamFight.hurt(h.m, h.ps, 0, 1, 500.0, 0, 1, 0.0, 0.0, 0.0, h._log)
	h.tick()
	var s := h.seats[1]
	ok(not s.pending.is_empty(), "there is something to tell")
	var c := _move(1, 0, 0.0, 0.0)
	c.late = s.pending[-1].number + 50
	h.input(1, [c] as Array[SlamCmd])
	ok(not s.pending.is_empty(), "and it is still told")
	h.news(1)
	c = _move(2, 0, 0.0, 0.0)
	c.late = s.told
	h.input(1, [c] as Array[SlamCmd])
	ok(s.pending.is_empty(), "until they say so")
