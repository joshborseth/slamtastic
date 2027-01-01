extends SlamTest
## What goes wrong in a match, or differently: with the real `MatchHost` and the real rules. A whole series is in series_test.gd.

func test_who_comes_late_and_who_vanishes() -> void:
	var s := NetStage.new()
	await s.gather(["Ada", "Ben"])
	s.server().silent_ms = 1500
	s.host.net.set_setup({ "mode": SlamK.M_ZONE, "best": 1 })
	s.host.net.start()
	ok(await s.until(func() -> bool: return s.players.all(func(p: NetStage.Player) -> bool: return p.news > 10)), "it is on")
	await s.until(func() -> bool: return s.server().match_host.m.phase == 1, 30.0)
	var cy := s.player("Cy")
	cy.loads = false
	cy.net.join("127.0.0.1:%d" % s.port, "Cy")
	ok(await s.until(func() -> bool: return cy.infos.size() == 1), "a late one loads at once")
	eq([s.host.net.lobby.people.size(), cy.phase(), cy.news], [8, "match", 0], "in the seat of a bot, and hears nothing yet")
	var seat: int = cy.infos[0].seat
	ok(s.server().match_host.ps[seat].active == 1 and s.server()._minds[seat] != null, "the bot plays on meanwhile")
	cy.net.loaded()
	ok(await s.until(func() -> bool: return cy.news > 100), "then they are in")
	eq([cy.began, cy.bad, cy.last.seat], [1, 0, seat], "in that seat")
	ok(s.server()._minds[seat] == null, "and the bot is gone")
	ok(cy.last.ack > 20, "their moves count")
	# Cy's cable is pulled: no goodbye.
	cy.net.process_mode = Node.PROCESS_MODE_DISABLED
	cy.plays = false
	ok(await s.until(func() -> bool: return not s.host.net.lobby.people.any(func(p: Dictionary) -> bool: return p.name == "Cy")), "gone after a while without a word")
	eq([s.host.net.lobby.people.size(), s.server()._minds[seat] != null, s.server().match_host.ps[seat].active], [8, true, 1], "a bot has the seat")
	# Back again, on the side they were on.
	var back := s.join("Cy")
	ok(await s.until(func() -> bool: return back.news > 10), "back again")
	eq(back.infos[0].team, cy.infos[0].team, "on the same side")
	# Ben says goodbye, and there are no bots to take over.
	s.server().room.setup.bots = false
	var bens: int = s.players[1].infos[0].seat
	s.players[1].net.leave()
	ok(await s.until(func() -> bool: return s.host.net.lobby.people.size() == 7), "Ben is gone at once")
	eq([Array(s.players[1].lefts), s.server().match_host.ps[bens].active], [[""], 0], "and the seat is empty")
	ok(await s.run_out(9, 3), "it ends")
	await s.until(func() -> bool: return s.host.results.size() == 1)
	eq(s.host.results[0].players.filter(func(p: Dictionary) -> bool: return p.left).map(func(p: Dictionary) -> String: return p.name), ["Cy", "Ben"], "those who left are in the table")
	eq(s.host.results[0].series, { "wins": [1, 0], "next": -1 }, "one game is all")
	# The host goes, and everybody hears why.
	s.host.net.leave()
	ok(await s.until(func() -> bool: return back.lefts.size() == 1), "the others hear of it")
	eq([Array(back.lefts), back.net.lobby], [["The host has left, so the game is over."], {}], "and why")
	await s.close()

func test_the_server_falls_silent() -> void:
	var s := NetStage.new()
	await s.gather(["Ada", "Ben"])
	s.players[1].net.silent_ms = 1200
	s.host.net.process_mode = Node.PROCESS_MODE_DISABLED
	ok(await s.until(func() -> bool: return s.players[1].lefts.size() == 1), "Ben does not wait for ever")
	eq(Array(s.players[1].lefts), ["The connection to the server was lost."], "and hears it")
	s.host.net.process_mode = Node.PROCESS_MODE_ALWAYS
	await s.close()

func test_practice_and_breaking_off() -> void:
	var s := NetStage.new()
	var p := s.player("Ada")
	s.host = p
	eq(p.net.practice("Ada"), OK, "needs nothing")
	ok(await s.all_in("lobby"), "a lobby")
	eq([p.net.is_host, p.net.lobby.setup.best, p.net._server._pipes.size()], [true, 1, 0], "my own, without a line")
	p.net.start()
	ok(await s.until(func() -> bool: return p.news > 10), "a match")
	eq(p.net.lobby.people.filter(func(o: Dictionary) -> bool: return o.bot).size(), 7, "seven bots")
	p.net.stop()
	ok(await s.all_in("lobby"), "and out again")
	eq([p.net.lobby.people.size(), p.results.size()], [1, 0], "without the bots and without a result")
	p.net.leave()
	eq([Array(p.lefts), p.net.lobby], [[""], {}], "gone")
	await s.close()

func test_a_server_for_everybody() -> void:
	# As `--server` runs it: nobody in it owns it.
	var s := NetStage.new()
	var srv := NetServer.new()
	srv.open_house = true
	srv.starts = "one"
	for i in 20:
		s.port = randi_range(21000, 59000)
		if srv.listen(s.port) == OK:
			break
	var a := s.join("Ada")
	var step := func() -> void: srv.step()
	NetStage.tree().physics_frame.connect(step)
	ok(await s.until(func() -> bool: return a.net.is_host), "the first is the host")
	var b := s.join("Ben")
	ok(await s.until(func() -> bool: return b.phase() == "lobby"), "another one")
	a.net.leave()
	ok(await s.until(func() -> bool: return b.net.is_host), "the next one is the host then")
	b.net.set_ready(true)
	ok(await s.until(func() -> bool: return b.news > 10), "it begins as soon as one is ready")
	b.net.leave()
	ok(await s.until(func() -> bool: return srv.phase == NetServer.LOBBY and srv.room.people.is_empty()), "and does not go on for nobody")
	NetStage.tree().physics_frame.disconnect(step)
	srv.close()
	await s.close()
