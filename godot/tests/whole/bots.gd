extends Node
## Whole matches of bots, one after the other, as fast as they go, with a referee and somebody who watches how they play. One line of JSON for each match.
##   godot --headless --path godot res://tests/whole/bots.tscn -- --modes hp,snd,ctrl,tdm --skills 0,1,2,3 --seeds 2 [--first 100] [--swords]

var _args: Dictionary[String, String] = {}

func _ready() -> void:
	var all := OS.get_cmdline_user_args()
	for i in all.size():
		if all[i].begins_with("--"):
			_args[all[i].trim_prefix("--")] = all[i + 1] if i + 1 < all.size() and not all[i + 1].begins_with("--") else ""
	_go.call_deferred()

func _go() -> void:
	var map := SlamMapData.load_map("foundry")
	for mode: String in _args.get("modes", "hp,snd,ctrl,tdm").split(","):
		for skill: String in _args.get("skills", "2").split(","):
			for n in int(_args.get("seeds", "1")):
				_one(map, NetModes.SHORT[mode], int(skill), int(_args.get("first", "100")) + n)
				await get_tree().process_frame
	get_tree().quit(0)

func _one(map: SlamMapData, mode: int, skill: int, seed: int) -> void:
	var h := MatchHost.new(map)
	var bots: Array[BotMind] = []
	for i in SlamK.SEATS:
		h.sit(i, i / 4, MatchLoad.of(SlamK.HORNET if i & 1 else SlamK.RIPSAW), false)
		bots.append(BotMind.make(skill, i, map))
	h.start(mode, NetModes.LIMITS[mode], NetModes.MINUTES[mode] * 60.0 if NetModes.MINUTES[mode] else 3600.0, seed, true)
	var r := MatchReferee.new(h)
	var at: Array[Vector3] = []
	var since: PackedInt32Array = []
	var longest: Array = [0, ""]
	var still: Dictionary[int, int] = { 5: 0, 10: 0, 20: 0, 30: 0 }
	var alive_steps := 0
	var still_steps := 0
	var together := 0
	var pairs := 0
	var blind := 0
	var aimed := 0
	var nobody := 0
	var self_frags := 0
	var steps: PackedInt32Array = []
	var work := [0, 0]
	var throws: Array = []
	for i in SlamK.SEATS:
		at.append(Vector3.ZERO)
		since.append(0)
	while h.m.phase != 3 and h.m.tick < 60 * 60 * 40:
		for i in SlamK.SEATS:
			h.input(i, [bots[i].think(h)] as Array[SlamCmd])
		var t0 := Time.get_ticks_usec()
		h.tick()
		steps.append(Time.get_ticks_usec() - t0)
		r.look()
		for e in h.events:
			if e.kind == SlamK.E_SHOT:
				# Is there anybody near the line of the shot, and can they be seen?
				var p := h.ps[e.a]
				var eye := Vector3(p.x, p.y + p.height - SlamK.EYE, p.z)
				var dir := (Vector3(e.x, e.y, e.z) - eye).normalized()
				var best := 0
				for o in h.ps:
					if o.active == 0 or o.team == p.team or (o.alive == 0 and o.fell == 0 and o.spawn_t < 2.5):
						continue
					var to := Vector3(o.x, o.y + o.height * 0.6, o.z) - eye
					if dir.dot(to.normalized()) > 0.97:
						var b := SlamFight.pose(o)
						best = maxi(best, 2 if SlamFight.shows(map.world, eye.x, eye.y, eye.z, b) else 1)
				if best == 2:
					aimed += 1
				elif best == 1:
					blind += 1
				else:
					nobody += 1
		for i in SlamK.SEATS:
			var p := h.ps[i]
			if h.m.phase != 1 or p.alive == 0:
				since[i] = h.m.tick
				at[i] = Vector3(p.x, p.y, p.z)
				continue
			alive_steps += 1
			var here := Vector3(p.x, p.y, p.z)
			if here.distance_to(at[i]) > 1.0:
				at[i] = here
				since[i] = h.m.tick
			var long := h.m.tick - since[i]
			if long > 120:
				still_steps += 1
			for s: int in still:
				if long == s * 60:
					still[s] += 1
			if long > longest[0]:
				longest = [long, "seat %d at %.1f %.1f %.1f tick %d work %.2f zone %d" % [i, p.x, p.y, p.z, h.m.tick, p.work, h.m.zone]]
			for j in range(i + 1, SlamK.SEATS):
				var o := h.ps[j]
				if o.alive and o.team == p.team:
					pairs += 1
					if here.distance_to(Vector3(o.x, o.y, o.z)) < 0.6:
						together += 1
	for k in r.kills:
		if k[1] == k[2]:
			self_frags += 1
	var d := r.say()
	d.erase("rounds")
	d.skill = skill
	d.seed = seed
	d.winner = h.m.winner
	d.took = [h.m.took_a, h.m.took_b]
	d.longest = [longest[0] / 60.0, longest[1]]
	d.still = still
	d.still_part = snappedf(float(still_steps) / maxi(1, alive_steps), 0.001)
	d.together = snappedf(float(together) / maxi(1, pairs), 0.0001)
	d.shots_seen = aimed
	d.shots_behind = blind
	d.shots_nobody = nobody
	d.by_gun = {}
	for k in r.kills:
		d.by_gun[k[3]] = d.by_gun.get(k[3], 0) + 1
	d.why = {}
	for x in r.rounds:
		var key := "%d%s" % [x[2], "p" if x[3] else ""]
		d.why[key] = d.why.get(key, 0) + 1
	d.obj = h.ps.map(func(p: SlamPlayer) -> Array: return [p.kills, p.deaths, p.obj_a, p.obj_b])
	steps.sort()
	var sum := 0
	for t in steps:
		sum += t
	d.step_us = [sum / steps.size(), steps[steps.size() * 99 / 100], steps[steps.size() * 999 / 1000], steps[-1]]
	print("MATCH ", JSON.stringify(d))
