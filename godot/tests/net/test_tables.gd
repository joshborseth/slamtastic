extends SlamTest
## The table at the end of matches that were played: three people and bots. In the middle one of them leaves for good, another one is gone for a while, twice, and a fourth comes late.
## Against what happened (tally.gd).

## Somebody in the process of the server whose moves a bot makes.
class Guest:
	extends RefCounted
	var line: NetServer.Link
	var mind: BotMind
	var id: int = -1
	var run: int = -1
	var results: Array[Dictionary] = []

	func _init(s: NetServer, name: String, key: String = "") -> void:
		line = s.local()
		tell({ "t": "hello", "v": NetServer.VERSION, "wire": MatchWire.VERSION, "made": ProjectSettings.get_setting("application/config/version"), "name": name, "gun": 0, "key": key })

	func tell(m: Dictionary) -> void:
		var b := PackedByteArray([NetServer.TALK])
		b.append_array(var_to_bytes(m))
		line.sent.append(b)

	func play(s: NetServer) -> void:
		for b in line.out:
			if b[0] != NetServer.TALK:
				continue
			var m: Dictionary = bytes_to_var(b.slice(1))
			match m.t:
				"you":
					id = m.id
				"load":
					run = m.run
					tell({ "t": "loaded", "run": run })
				"began":
					mind = BotMind.make(2, line.person.seat, s.map)
				"over":
					results.append(m.result)
		line.out.clear()
		if mind != null and s.phase == NetServer.MATCH and line.person != null:
			var c := mind.think(s.match_host)
			MatchWire.round_off(c)
			var b := PackedByteArray([NetServer.MOVES, run & 255])
			b.append_array(MatchWire.pack_commands([c] as Array[SlamCmd]))
			line.sent.append(b)

func _table(mode: int, limit: int, half: Callable) -> void:
	var s := NetServer.new()
	s.room.setup = NetModes.tidy(NetModes.usual(1), { "mode": mode, "limit": limit, "skill": 2 })
	s.room.plan()
	var books := NetTally.new()
	var ada := Guest.new(s, "Ada")
	var ben := Guest.new(s, "Ben", "the key of Ben, whoever that is")
	var dee := Guest.new(s, "Dee", "the key of Dee, whoever that is")
	s.step()
	ada.tell({ "t": "start" })
	var all: Array[Guest] = [ada, ben, dee]
	var cy: Guest = null
	# When Ben comes or goes next, and how often he was back.
	var turn := 0
	var back := 0
	var n := 0
	while ada.results.is_empty() and n < 60 * 60 * 30:
		n += 1
		for g in all:
			g.play(s)
		s.step()
		books.watch(s)
		if s.match_host == null:
			continue
		if cy == null and half.call(s.match_host):
			cy = Guest.new(s, "Cy")
			all.append(cy)
			dee.tell({ "t": "leave" })
			all.erase(dee)
			turn = n
		if cy != null and n == turn and back < 2:
			if all.has(ben):
				ben.tell({ "t": "leave" })
				all.erase(ben)
			else:
				ben = Guest.new(s, "Ben", "the key of Ben, whoever that is")
				all.append(ben)
				back += 1
			turn = n + 400
	if not ada.results.is_empty():
		var r := ada.results[0]
		eq(r, s.last_result, "what people hear")
		eq(books.wrong(r), [] as Array[String], "the table")
		for name: String in ["Ada", "Ben", "Cy", "Dee"]:
			var rows: Array = r.players.filter(func(p: Dictionary) -> bool: return p.name == name)
			eq(rows.size(), 1, "%s has one line" % name)
			eq(rows.size() == 1 and rows[0].left, name == "Dee" or (name == "Ben" and ben.mind == null), "and %s has left, or not" % name)
		ok(back > 0, "Ben was back")
		# In two rounds of Search and Destroy a bot may have done nothing at all.
		if mode != SlamK.M_FUSE:
			ok(r.players.any(func(p: Dictionary) -> bool: return p.bot and p.left), "a bot that stood in is in the table")
		ok(r.players.any(func(p: Dictionary) -> bool: return p.kills > 0 and p.damage > 0), "there is something in it")
		# A short match can go by without anybody planting, or end before a point falls. The hill is always held by somebody.
		if mode == SlamK.M_ZONE:
			ok(r.players.any(func(p: Dictionary) -> bool: return p.obj_a > 0), "also in what the mode has of its own")
		print("      %s %d:%d in %d steps%s" % [NetModes.NAMES[mode], r.score[0], r.score[1], n, NetTally.line(r)])
	else:
		ok(false, "it never ended")
	s.close()

func test_hardpoint() -> void:
	_table(SlamK.M_ZONE, 60, func(h: MatchHost) -> bool: return h.m.score_a + h.m.score_b > 30)

func test_search() -> void:
	_table(SlamK.M_FUSE, 3, func(h: MatchHost) -> bool: return h.m.round >= 2 and h.m.phase == 1)

func test_control() -> void:
	_table(SlamK.M_CTRL, 1, func(h: MatchHost) -> bool: return h.m.phase == 1 and (h.m.cap_a + h.m.cap_b > 0.4 or h.m.lives_a + h.m.lives_b < 54))

func test_team() -> void:
	_table(SlamK.M_TEAM, 25, func(h: MatchHost) -> bool: return h.m.score_a + h.m.score_b > 15)
