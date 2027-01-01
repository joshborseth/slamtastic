extends SlamTest
## A lobby over real lines: who sees what, who may do what.

func _people(p: NetStage.Player) -> Array:
	return p.net.lobby.people.map(func(o: Dictionary) -> Array: return [o.seat, o.name, o.team, o.bot, o.host, o.gun, o.ready])

func test_everybody_sees_the_same() -> void:
	var s := NetStage.new()
	await s.gather(["Ada", "Ben", "Cy"])
	var ada := s.players[0]
	var ben := s.players[1]
	var cy := s.players[2]
	eq([ada.net.is_host, ben.net.is_host, cy.net.is_host], [true, false, false], "who is the host")
	ben.net.set_class(SlamK.HORNET)
	ben.net.set_team(0)
	ben.net.set_ready(true)
	cy.net.set_team(1)
	cy.net.set_name("Cyan")
	ada.net.set_setup({ "mode": SlamK.M_FUSE, "best": 3 })
	ada.net.add_bot(1)
	cy.net.chat("  hello ")
	await s.until(func() -> bool: return cy.net.lobby.people.size() == 4 and ben.lines.any(func(l: Array) -> bool: return l == ["Cyan", "hello"]))
	await s.frames(20)
	eq(_people(ben), _people(ada), "Ben sees what Ada sees")
	eq(_people(cy), _people(ada), "and so does Cy")
	eq(ben.net.lobby.setup, ada.net.lobby.setup, "the same setup")
	eq(ben.net.lobby.series.modes, [1, 5, 0], "the same series")
	eq([ben.me().team, ben.me().gun, ben.me().ready, cy.me().name], [0, 1, true, "Cyan"], "what they asked for")
	ben.net.rename("B. Ender")
	ok(await s.until(func() -> bool: return ben.me().name == "B. Ender"), "and by the other way to a name")
	ok(cy.lines.has(["Cyan", "hello"]), "the chat, also for whoever says it")
	ok(ben.net.ping < 200, "a ping")
	# One Verdict a side.
	ada.net.set_class(SlamK.VERDICT)
	await s.until(func() -> bool: return ada.me().gun == SlamK.VERDICT)
	ben.net.set_class(SlamK.VERDICT)
	await s.until(func() -> bool: return ben.lines.any(func(l: Array) -> bool: return l[0] == "" and l[1].contains("Verdict")))
	await s.frames(10)
	eq([ada.me().gun, ben.me().gun], [SlamK.VERDICT, SlamK.RIPSAW], "the second one has the Ripsaw")
	cy.net.set_class(SlamK.VERDICT)
	await s.until(func() -> bool: return cy.me().gun == SlamK.VERDICT)
	eq(cy.me().gun, SlamK.VERDICT, "the other side has its own")
	cy.net.set_team(0)
	await s.until(func() -> bool: return cy.me().team == 0)
	eq([cy.me().team, cy.me().gun], [0, SlamK.RIPSAW], "and cannot bring it over")
	await s.close()

func test_only_the_host_is_the_host() -> void:
	var s := NetStage.new()
	await s.gather(["Ada", "Ben"])
	var ada := s.players[0]
	var ben := s.players[1]
	ben.net.start()
	ben.net.stop()
	ben.net.set_setup({ "mode": 4, "ff": false })
	ben.net.add_bot(0)
	ben.net.kick(ada.net.my_id)
	ben.net.move(ada.net.my_id, 1)
	await s.frames(60)
	eq([ada.phase(), ben.phase(), ben.net.lobby.people.size()], ["lobby", "lobby", 2], "nothing has begun")
	eq([ada.net.lobby.setup.mode, ada.net.lobby.setup.ff, ada.me().team], [0, true, 0], "nothing has changed")
	eq(ada.lefts.size(), 0, "nobody was sent away")
	# A client that has been taken apart says other things.
	for m: Variant in [{ "t": "start", "host": true, "id": ada.net.my_id }, { "t": "team", "team": "x" }, { "t": "team", "team": 77 }, { "t": "gun", "gun": 999 }, { "t": 5 }, [], null, { "t": "name", "name": { "a": 1 } }, { "t": "setup", "changes": 3 }, { "t": "loaded" }, { "t": "chat", "text": [1] }, { "t": "hello" }]:
		var bytes := PackedByteArray([NetServer.TALK])
		bytes.append_array(var_to_bytes(m))
		ben.net._send(bytes, NetPipe.SURE)
	for raw: PackedByteArray in [PackedByteArray([NetServer.MOVES, 0, 1, 255, 0]), PackedByteArray([NetServer.PONG]), PackedByteArray([200, 1]), PackedByteArray([NetServer.NEWS])]:
		ben.net._send(raw, NetPipe.ANY)
	await s.frames(60)
	eq([ada.phase(), ada.net.lobby.people.size(), ben.me().team, ben.me().gun, ben.lefts.size()], ["lobby", 2, 1, 0, 0], "and is not heard")
	ada.net.move(ben.net.my_id, 0)
	ok(await s.until(func() -> bool: return ben.me().get("team") == 0), "the host can move people")
	ada.net.kick(ben.net.my_id)
	ok(await s.until(func() -> bool: return ben.lefts.size() == 1), "and send them away")
	eq(Array(ben.lefts), ["The host has removed you from the lobby."], "with a word")
	eq([ben.net.lobby, ben.net.is_host], [{}, false], "they are in no lobby any more")
	eq(ada.net.lobby.people.size(), 1, "and gone")
	await s.close()

func test_too_much_is_cut_off() -> void:
	var s := NetStage.new()
	await s.gather(["Ada", "Mal"])
	var mal := s.players[1]
	for i in 400:
		mal.net.set_team(i % 2)
	ok(await s.until(func() -> bool: return mal.lefts.size() == 1), "whoever shouts is out")
	ok(await s.until(func() -> bool: return s.host.net.lobby.people.size() == 1), "the others stay")
	await s.close()

func test_nine_are_too_many() -> void:
	var s := NetStage.new()
	await s.gather(["a", "b", "c", "d", "e", "f", "g", "h"])
	eq(s.host.net.lobby.people.size(), 8, "eight are in")
	var ninth := s.join("i")
	ok(await s.until(func() -> bool: return ninth.lefts.size() == 1), "the ninth hears it")
	eq(Array(ninth.lefts), ["The lobby is full."], "why")
	await s.close()

## Everything a client says of itself when it comes in, but for what is changed here, and what the server answers.
func _hello(s: NetStage, changes: Dictionary) -> Array[Dictionary]:
	var pipe := NetPipe.reach("127.0.0.1:%d" % s.port)
	var got: Array[Dictionary] = []
	pipe.came.connect(func(_id: int) -> void:
		var hi := PackedByteArray([NetServer.TALK])
		var m := { "t": "hello", "v": NetServer.VERSION, "wire": MatchWire.VERSION, "made": ProjectSettings.get_setting("application/config/version"), "name": "Old" }
		m.merge(changes, true)
		hi.append_array(var_to_bytes(m))
		pipe.send(1, hi))
	pipe.got.connect(func(_id: int, b: PackedByteArray) -> void:
		if b[0] == NetServer.TALK:
			got.append(bytes_to_var(b.slice(1))))
	await s.until(func() -> bool:
		pipe.poll()
		return not got.is_empty())
	pipe.close()
	return got

func test_nobody_there() -> void:
	var s := NetStage.new()
	var p := s.player("Ada")
	p.net.join_ms = 600
	eq(p.net.join("not an address:"), ERR_INVALID_PARAMETER, "no address")
	p.net.join("127.0.0.1:%d" % NetStage.a_port())
	ok(await s.until(func() -> bool: return p.lefts.size() == 1), "nobody answers")
	ok(p.lefts[0].begins_with("Could not reach 127.0.0.1:"), "and they hear where: %s" % p.lefts)
	# A web server that is not there says so at once.
	p.net.join_ms = 12000
	var began := Time.get_ticks_msec()
	p.net.join("ws://127.0.0.1:%d" % NetStage.a_port())
	ok(await s.until(func() -> bool: return p.lefts.size() == 2), "nobody answers there either")
	# Windows knocks at a closed port again for some seconds before it says no (over 5 s on GitHub's machines), so only elsewhere is it at once.
	# There it must still come before our own patience ends, and the time is printed so that the log of a Windows run says what it is.
	var took := Time.get_ticks_msec() - began
	print("        a refused ws:// took %d ms on %s" % [took, OS.get_name()])
	ok(took < (p.net.join_ms + 1000 if OS.get_name() == "Windows" else 5000), "and nobody waits for that: %d ms" % took)
	await s.close()

func test_another_version() -> void:
	var s := NetStage.new()
	s.open("Ben")
	var right := await _hello(s, {})
	eq(right[0].t, "you", "the same version is let in")
	ok(await s.until(func() -> bool: return s.host.net.lobby.people.size() == 1), "and has gone again")
	var ours: String = ProjectSettings.get_setting("application/config/version")
	for other: Array in [
			[{ "made": "0.0.1" }, "This server runs another version of the game (%s, and you have 0.0.1). Both need the same one." % ours],
			[{ "v": NetServer.VERSION + 1 }, "This server runs another version of the game. Both need the same one."],
			[{ "wire": MatchWire.VERSION - 1 }, "This server runs another version of the game. Both need the same one."],
			[{ "wire": null, "made": { "a": 1 } }, "This server runs another version of the game. Both need the same one."]]:
		var got := await _hello(s, other[0])
		eq(got, [{ "t": "bye", "why": other[1] }], "%s" % [other[0]])
		eq(s.host.net.lobby.people.size(), 1, "is not let in")
	await s.close()

func test_taken_ports() -> void:
	var s := NetStage.new()
	s.open("Ada")
	var other := s.player("Ben")
	ok(other.net.host(s.port, "Ben") != OK, "a port that is taken")
	eq(other.net.lobby, {}, "and no lobby")
	s.host.net.leave()
	eq(s.host.net.host(s.port, "Ada"), OK, "but one can host again at once")
	s.host.net.leave()
	var tcp := TCPServer.new()
	var free := 0
	while free == 0 or tcp.listen(free) != OK:
		free = NetStage.a_port()
	eq(other.net.host(free, "Ben"), OK, "without TCP there is still UDP")
	ok(await s.until(func() -> bool: return other.lines.any(func(l: Array) -> bool: return l[1].contains("friends join with your address as always"))), "and the host is told")
	tcp.stop()
	s.host = other
	await s.close()
