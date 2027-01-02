extends SlamTest
## What a stranger says is looked at before it is read. What is refused must be refused without a word in the log: `test.sh` does not see those, so `fits` is asked here.

func test_everything_our_client_says() -> void:
	var typed: Dictionary[String, int] = { "mode": 1, "limit": 6 }
	var list: Array[int] = [1, 2, 3]
	for m: Variant in [null, true, 5, -5, 1 << 40, 0.5, 1e300, "", "a", "ab", "abc", "abcd", "Jürgen 名前 🎯", &"name", [], {}, list, typed,
			{ "t": "setup", "changes": typed }, { "t": "setup", "changes": { "mode": 1, "ff": true, "best": 5 } }, { "t": "ready", "on": false }, { "t": "chat", "text": "x".repeat(1500) },
			{ "t": "hello", "v": 1, "wire": 1, "made": "0.1.0", "name": "Ada", "gun": 0 }]:
		var b := var_to_bytes(m)
		ok(NetTalk.fits(b), "%s" % [m])
		ok(NetTalk.fits(PackedByteArray([16]) + b, 1), "behind something else")
		if b.size() > 4:
			ok(not NetTalk.fits(b.slice(0, -4)), "%s, cut off" % [m])
		ok(not NetTalk.fits(b + PackedByteArray([0, 0, 0, 0])), "%s, with something behind it" % [m])

func test_nonsense_is_not_read() -> void:
	var deep := PackedByteArray()
	for i in 120:
		deep.append_array(PackedByteArray([TYPE_ARRAY, 0, 0, 0, 1, 0, 0, 0]))
	var wide := PackedByteArray([TYPE_ARRAY, 0, 0, 0, 255, 255, 255, 127])
	var long := PackedByteArray([TYPE_STRING, 0, 0, 0, 255, 255, 255, 127, 65, 65, 65, 65])
	for b: PackedByteArray in [PackedByteArray(), PackedByteArray([1]), deep, wide, long, PackedByteArray([255, 0, 0, 0]), var_to_bytes(Vector3(1, 2, 3)), var_to_bytes(NodePath("a/b")), var_to_bytes(PackedByteArray([1, 2])),
			var_to_bytes([[[[[[[[1]]]]]]]]), PackedByteArray([TYPE_STRING, 0, 0, 0, 1, 0, 0, 0, 0xC0, 0, 0, 0]), PackedByteArray([TYPE_STRING, 0, 0, 0, 3, 0, 0, 0, 0xED, 0xA0, 0x80, 0])]:
		ok(not NetTalk.fits(b), "%s is taken" % b.slice(0, 16))
	# Nothing that is thrown together at random may get through that the engine then complains of.
	var dice := RandomNumberGenerator.new()
	dice.seed = 3
	for n in 3000:
		var b := var_to_bytes({ "t": "chat", "text": "héllo", "l": [1, { "a": 2.5 }, null, true] })
		for k in dice.randi_range(1, 3):
			b[dice.randi() % b.size()] = dice.randi() & 255
		if NetTalk.fits(b):
			ok(var_to_bytes(bytes_to_var(b)).size() > 0, "read")

## What the host may set in the lobby stays as it is while a match is on, whatever their client sends.
func test_the_host_sets_nothing_in_a_match() -> void:
	var s := NetServer.new()
	var l := s.local()
	var tell := func(m: Dictionary) -> void:
		var b := PackedByteArray([NetServer.TALK])
		b.append_array(var_to_bytes(m))
		l.sent.append(b)
	tell.call({ "t": "hello", "v": NetServer.VERSION, "wire": MatchWire.VERSION, "made": ProjectSettings.get_setting("application/config/version"), "name": "Ada", "gun": 0 })
	tell.call({ "t": "setup", "changes": { "mode": SlamK.M_TEAM, "limit": 25 } })
	s.step()
	eq([s.room.setup.mode, s.room.setup.limit, l.person.host], [SlamK.M_TEAM, 25, true], "in the lobby")
	tell.call({ "t": "start" })
	s.step()
	tell.call({ "t": "loaded", "run": s.run })
	for n in 5:
		s.step()
	eq(s.phase, NetServer.MATCH, "it is on")
	var was: Dictionary = s.room.setup.duplicate(true)
	var folk := s.room.seated().map(func(p: NetPerson) -> Array: return [p.id, p.seat, p.team])
	var bot := s.room.bots()[0]
	for m: Dictionary in [{ "t": "setup", "changes": { "mode": SlamK.M_ZONE, "limit": 100, "ff": false, "bots": false } }, { "t": "bot", "team": 0 }, { "t": "unbot", "seat": bot.seat }, { "t": "move", "id": bot.id, "team": 1 - bot.team }, { "t": "kick", "id": bot.id }, { "t": "team", "team": 1 }, { "t": "start" }]:
		tell.call(m)
	for n in 5:
		s.step()
	eq(s.room.setup, was, "the same rules")
	eq(s.room.seated().map(func(p: NetPerson) -> Array: return [p.id, p.seat, p.team]), folk, "the same people")
	eq([s.phase, s.run, s.match_host.m.mode], [NetServer.MATCH, 1, SlamK.M_TEAM], "the same match")
	s.close()
