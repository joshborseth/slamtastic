extends SlamTest
## A bot knows what somebody in its seat could know, and no more.

const K := preload("res://sim/k.gd")

## One bot in seat 0 that stands at `from`, and one of the others in seat 4 who does nothing at `to` but what `acts` says. Returns the yaw of the bot after each step.
func _run(from: Vector3, yaw: float, to: Vector3, steps: int, acts: Callable = Callable(), cloud: Vector3 = Vector3.INF) -> PackedFloat64Array:
	var map := SlamMapData.load_map("foundry")
	var h := MatchHost.new(map)
	h.sit(0, 0, MatchLoad.of(K.RIPSAW), false)
	h.sit(4, 1, MatchLoad.of(K.RIPSAW), false)
	h.start(K.M_TEAM, 75, 600.0, 7, false)
	var bot := BotMind.make(3, 0, map)
	var out: PackedFloat64Array = []
	while h.m.phase == 0:
		h.input(0, [bot.think(h)])
		h.tick()
	var p := h.ps[0]
	var o := h.ps[4]
	p.x = from.x; p.y = from.y; p.z = from.z
	bot.aim.face(yaw)
	p.yaw = yaw
	bot._weigh = h.m.tick
	o.safe_t = 0.0
	if cloud != Vector3.INF:
		h.pr[0].on = 1
		h.pr[0].kind = K.T_CLOUD
		h.pr[0].t = K.SMOKE_TIME - 1.0
		h.pr[0].x = cloud.x; h.pr[0].y = cloud.y; h.pr[0].z = cloud.z
	for t in steps:
		o.x = to.x; o.y = to.y; o.z = to.z
		o.vx = 0.0; o.vy = 0.0; o.vz = 0.0
		if acts.is_valid():
			acts.call(h, t)
		var c := bot.think(h)
		out.append(c.yaw)
		h.input(0, [c])
		h.tick()
	return out

static func _off(a: float, b: float) -> float:
	return absf(BotAim.turn(a - b))

## Two places some metres apart with a wall between them, and the yaw from the one to the other.
func _wall(g: BotGround, nth: int) -> Array:
	var found := 0
	for a in range(11, g.n, 53):
		for b in range(7, g.n, 31):
			if g.gap(a, b) < 14.0 and g.gap(a, b) > 6.0 and absf(g.at[a].y) < 0.2 and absf(g.at[b].y) < 0.2 and not g.could(a, b) and g.toll(a, b) > 24.0:
				if found == nth:
					return [g.at[a], g.at[b]]
				found += 1
				break
	return []

## Somebody who stands still behind a wall is not there for it: it does exactly what it does with them at the other end of the map.
func test_nobody_behind_a_wall() -> void:
	var g := BotGround.of(SlamMapData.load_map("foundry"))
	for nth in 4:
		var w := _wall(g, nth)
		var yaw := BotMind._toward(w[0], w[1]) + 0.7
		var far := Vector3(-31.0, 0.0, 14.0) if w[0].x > 0.0 else Vector3(31.0, 0.0, 14.0)
		var near := _run(w[0], yaw, w[1], 90)
		var away := _run(w[0], yaw, far, 90)
		eq(near, away, "the same steps, from %s with somebody at %s" % [w[0], w[1]])

## Shots give them away, and then it does turn.
func test_shots_are_heard() -> void:
	var g := BotGround.of(SlamMapData.load_map("foundry"))
	var w := _wall(g, 1)
	var yaw := BotMind._toward(w[0], w[1]) + 2.5
	var quiet := _run(w[0], yaw, w[1], 90)
	var loud := _run(w[0], yaw, w[1], 90, func(h: MatchHost, t: int) -> void:
		if t > 5 and t % 6 == 0:
			h.events.append(SlamK.at(K.E_SHOT, 4, K.RIPSAW, 0, w[1].x, 1.6, w[1].z)))
	ok(quiet != loud, "it does something else")

func _open(g: BotGround) -> Array:
	for a in range(3, g.n, 17):
		for b in range(5, g.n, 13):
			if absf(g.at[a].y) < 0.2 and absf(g.at[b].y) < 0.2 and g.gap(a, b) > 12.0 and g.gap(a, b) < 16.0 and g.sees(a, b) and g.sees(b, a):
				return [g.at[a], g.at[b]]
	return []

## In sight and before its eyes: it turns there, but no sooner than a human could, and not in one step.
func test_in_sight() -> void:
	var g := BotGround.of(SlamMapData.load_map("foundry"))
	var w := _open(g)
	var to := BotMind._toward(w[0], w[1])
	var got := _run(w[0], to + 0.6, w[1], 60)
	# It moves while it aims, so what it looks along at the end is no longer `to`.
	var least := 9.0
	for a in got:
		least = minf(least, _off(a, to))
	ok(least < 0.08, "aims at them, %.2f off at best" % least)
	var when := 0
	while when < 60 and _off(got[when], to) > 0.2:
		when += 1
	print("      on them after %d steps" % when)
	ok(when > 10, "after %d steps" % when)
	var most := 0.0
	for i in range(1, 60):
		most = maxf(most, _off(got[i], got[i - 1]))
	ok(most < 10.5 / 60.0, "turns by %.3f in one step" % most)

## Not behind its back, and not through smoke.
func test_out_of_sight() -> void:
	var g := BotGround.of(SlamMapData.load_map("foundry"))
	var w := _open(g)
	var to := BotMind._toward(w[0], w[1])
	var far := Vector3(-31.0, 0.0, 14.0) if w[0].x > 0.0 else Vector3(31.0, 0.0, 14.0)
	# As it walks on it may turn round and see them, so only what comes first counts.
	eq(_run(w[0], to + PI, w[1], 12), _run(w[0], to + PI, far, 12), "behind its back")
	var mid: Vector3 = (w[0] + w[1]) * 0.5
	eq(_run(w[0], to + 0.3, w[1], 40, Callable(), mid), _run(w[0], to + 0.3, far, 40, Callable(), mid), "behind smoke")
