extends SlamTest
## What the bots know about Foundry, and that it is about the Foundry there is.

func test_it_is_about_the_map_there_is() -> void:
	var ways: BotWays = load("res://maps/foundry/foundry.ways.tres")
	eq(ways.made_from, FileAccess.get_sha256("res://maps/foundry/foundry.sim.json"), "older than the map: run  bun tools/godot/ways.ts foundry  and commit what it writes")

func test_every_way_leads_there() -> void:
	var began := Time.get_ticks_usec()
	var g := BotGround.of(SlamMapData.load_map("foundry"))
	print("      %d stands, %d places, known after %d ms" % [g.n, g.many, (Time.get_ticks_usec() - began) / 1000])
	ok(g.n > 800, "stands all over the map")
	var bad := 0
	for a in range(0, g.n, 41):
		for b in range(0, g.n, 53):
			var l := g.trail(a, b)
			if l[0] != a or l[-1] != b or g.toll(a, b) > 200.0:
				bad += 1
	eq(bad, 0, "ways that lead nowhere")
	for q in g.map.spots:
		if q.kind == SlamK.S_SPAWN or q.kind == SlamK.S_ROUND_SPAWN:
			ok(g.gap(g.stand(Vector3(q.x, q.y, q.z)), g.stand(Vector3(q.x, q.y, q.z))) < 0.1 and g.at[g.stand(Vector3(q.x, q.y, q.z))].distance_to(Vector3(q.x, q.y, q.z)) < 2.0, "a stand next to where one comes back")

func test_what_one_sees_is_what_the_rules_see() -> void:
	var g := BotGround.of(SlamMapData.load_map("foundry"))
	var wrong := 0
	var seen := 0
	for a in range(0, g.n, 37):
		for b in range(1, g.n, 29):
			if a == b or Vector2(g.at[a].x - g.at[b].x, g.at[a].z - g.at[b].z).length() > 57.9:
				continue
			var yes := g.see(g.at[a] + Vector3(0, 1.64, 0), g.at[b] + Vector3(0, 1.05, 0))
			seen += 1 if yes else 0
			wrong += 1 if yes != g.sees(a, b) else 0
	ok(seen > 20, "%d in sight" % seen)
	ok(wrong <= 2, "%d of them otherwise" % wrong)

## Somebody who only does what the legs say, from home to everywhere.
func test_a_body_gets_there() -> void:
	var g := BotGround.of(SlamMapData.load_map("foundry"))
	var log := SlamLog.new()
	var lost := 0
	var climbs := 0
	var goals: Array = range(5, g.n, 47)
	# And some up on a crate.
	for k in g.n:
		if goals.size() < 32 and k % 3 == 0 and g.at[k].y > 0.9 and g.next(g.at[k] + Vector3(0, 0, 0), g.at[k], k).how == BotGround.THERE:
			goals.append(k)
	for goal: int in goals:
		var p := SlamPlayer.new()
		var from := g.at[(goal * 7) % g.n]
		p.x = from.x
		p.y = from.y
		p.z = from.z
		p.height = 1.8
		p.hp = 100.0
		p.alive = 1
		p.ground = 1
		var c := SlamCmd.new()
		var there := false
		var leg: BotGround.Leg
		for t in 60 * 40:
			var at := Vector3(p.x, p.y, p.z)
			if t % 5 == 0:
				leg = g.next(at, g.at[goal], goal)
			if leg.how == BotGround.THERE and Vector2(leg.at.x - p.x, leg.at.z - p.z).length() < 0.7:
				there = true
				break
			c.seq += 1
			c.yaw = atan2(-(leg.at.x - p.x), -(leg.at.z - p.z))
			c.my = 1.0
			c.keys = 0
			if leg.how == BotGround.CLIMB and p.ground == 1 and t % 20 < 6:
				c.keys = SlamK.JUMP
				climbs += 1 if t % 20 == 0 else 0
			log.clear()
			Slam.predict(p, g.w, c, 0, 0, [], log)
		if not there:
			lost += 1
			print("      not from %s to %s: stands at (%.2f, %.2f, %.2f)" % [from, g.at[goal], p.x, p.y, p.z])
	ok(climbs > 0, "some of it by climbing")
	eq(lost, 0, "got lost")

func test_time_of_a_way() -> void:
	var g := BotGround.of(SlamMapData.load_map("foundry"))
	var took: PackedInt32Array = []
	for i in 2000:
		var a := g.at[i * 17 % g.n]
		var b := i * 31 % g.n
		var began := Time.get_ticks_usec()
		g.next(a, g.at[b], b)
		took.append(Time.get_ticks_usec() - began)
	took.sort()
	print("      the next leg of a way: %d us, the longest %d" % [took[1000], took[-1]])
	ok(took[1000] < 1000, "cheap")
