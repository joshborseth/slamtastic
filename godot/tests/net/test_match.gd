extends SlamTest
## What goes wrong in a match, or differently: with the real `MatchHost` and the real rules. A whole series is in series_test.gd.

func test_who_comes_late_and_who_vanishes() -> void:
	var s := NetStage.new()
	await s.gather(["Ada", "Ben"])
	s.server().silent_ms = 1500
	var log: Array[String] = []
	s.server().noted.connect(func(line: String) -> void: log.append("%d ms: %s" % [Time.get_ticks_msec(), line]))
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
	ok(await s.until(func() -> bool: return cy.news > 100), "then they are in: %d news, %s, %s, now %d ms" % [cy.news, cy.lefts, log, Time.get_ticks_msec()])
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
	eq(s.host.results[0].players.filter(func(p: Dictionary) -> bool: return p.left and not p.bot).map(func(p: Dictionary) -> String: return p.name), ["Ben"], "whoever left for good is in the table as such")
	eq(s.host.results[0].players.filter(func(p: Dictionary) -> bool: return p.name.begins_with("Cy")).map(func(p: Dictionary) -> Array: return [p.id, p.left]), [[back.net.my_id, false]], "and whoever came back is in it once")
	eq(s.host.results[0].series, { "wins": [1, 0], "next": -1 }, "one game is all")
	# The host goes, and everybody hears why.
	s.host.net.leave()
	ok(await s.until(func() -> bool: return back.lefts.size() == 1), "the others hear of it")
	eq([Array(back.lefts), back.net.lobby], [["The host has left, so the game is over."], {}], "and why")
	await s.close()

## What the host has to do for a match, as far as the rules cannot do it themselves.
func test_what_the_server_gives_the_match() -> void:
	var s := NetStage.new()
	await s.gather(["Ada", "Ben"])
	s.host.net.start()
	ok(await s.until(func() -> bool: return s.players.all(func(p: NetStage.Player) -> bool: return p.news > 10)), "it is on")
	var h := s.server().match_host
	# Whoever comes in looks where there is something to see. The map itself is for everybody, and stays as it is.
	var turned := 0
	for i in h.spots.size():
		if h.spots[i].yaw != h.map.spots[i].yaw:
			turned += 1
			ok(h._wide(h.spots[i], h.spots[i].yaw) > h._wide(h.spots[i], h.map.spots[i].yaw) + 0.5, "place %d looks along a clearer way" % i)
	ok(turned > 0, "%d of %d places are turned" % [turned, h.spots.size()])
	# How far back their shots may look hangs on their line, and that is told whenever it is measured.
	var seat: int = s.players[1].infos[0].seat
	ok(await s.until(func() -> bool: return s.players[1].net.ping >= 0 and h.seats[seat].far != 99), "the line of Ben is known")
	for l: NetServer.Link in s.server()._links.values():
		if l.person != null and l.person.seat == seat:
			s.server()._pong(l, 200)
			s.server()._pong(l, 200)
			eq(h.seats[seat].far, ceili(l.person.ping * 1.5 * 0.06) + MatchHost.LOOSE, "and told again: ping %d" % l.person.ping)
	# Three rifles and guns for running in, and the Verdict only where four bots are a side by themselves.
	for team in 2:
		var guns: Array = s.host.net.lobby.people.filter(func(p: Dictionary) -> bool: return p.bot and p.team == team).map(func(p: Dictionary) -> int: return p.gun)
		guns.sort()
		eq(guns, [SlamK.RIPSAW, SlamK.RIPSAW, SlamK.HORNET], "the guns of the bots")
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

func test_the_server_is_held_up_itself() -> void:
	# As when the computer of the host has no time for the game for a while: what it did not listen to is not the silence of others.
	var s := NetStage.new()
	await s.gather(["Ada", "Ben"])
	s.server().silent_ms = 400
	for l: NetServer.Link in s.server()._links.values():
		l.heard = Time.get_ticks_msec()
	OS.delay_msec(900)
	s.server()._look_after(Time.get_ticks_msec())
	eq(s.server().room.people.size(), 2, "nobody is sent away for that")
	s.players[1].net.process_mode = Node.PROCESS_MODE_DISABLED
	ok(await s.until(func() -> bool: return s.server().room.people.size() == 1, 5.0), "but still whoever says nothing")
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

func test_the_match_waits_for_whoever_is_alone() -> void:
	var s := NetStage.new()
	s.open("Ada")
	var ada := s.host
	var still: Array[bool] = []
	ada.net.stood_still.connect(func(on: bool) -> void: still.append(on))
	await s.until(func() -> bool: return ada.phase() == "lobby")
	ada.net.start()
	await s.until(func() -> bool: return ada.news > 30)
	var h := s.server().match_host
	ada.net.pause(true)
	ok(await s.until(func() -> bool: return still == [true]), "it stands still")
	var at: int = h.m.tick
	var news := ada.news
	await s.frames(60)
	eq([h.m.tick, ada.news], [at, news], "nothing happens, and nothing is told")
	ada.net.pause(false)
	ok(await s.until(func() -> bool: return h.m.tick > at + 30), "it goes on")
	eq(still, [true, false], "and says so")
	ada.net.pause(true)
	await s.until(func() -> bool: return still.size() == 3)
	# Somebody comes in: nobody can hold them up.
	var ben := s.join("Ben")
	ok(await s.until(func() -> bool: return ben.news > 30), "it goes on by itself")
	eq(still, [true, false, true, false], "and says so again")
	ben.net.pause(true)
	at = h.m.tick
	await s.frames(60)
	ok(h.m.tick > at + 40, "also with both of them in the menu")
	ben.net.leave()
	ok(await s.until(func() -> bool: return still.size() == 5 and still[4]), "until the first one is alone again, and still there")
	ada.net.stop()
	ok(await s.until(func() -> bool: return ada.phase() == "lobby"), "it can be broken off as it stands")
	await s.close()

func test_nobody_stops_a_server_somewhere_else() -> void:
	var s := NetStage.new()
	var srv := NetServer.new()
	srv.open_house = true
	srv.starts = "one"
	while srv._pipes.size() < 2:
		srv.close()
		s.port = NetStage.a_port()
		srv.listen(s.port)
	var step := func() -> void: srv.step()
	NetStage.tree().physics_frame.connect(step)
	var a := s.join("Ada")
	await s.until(func() -> bool: return a.phase() == "lobby")
	a.net.set_ready(true)
	ok(await s.until(func() -> bool: return a.news > 10), "a match")
	a.net.pause(true)
	var news := a.news
	ok(await s.until(func() -> bool: return a.news > news + 60), "goes on")
	NetStage.tree().physics_frame.disconnect(step)
	srv.close()
	await s.close()

func test_a_server_for_everybody() -> void:
	# As `--server` runs it: nobody in it owns it.
	var s := NetStage.new()
	var srv := NetServer.new()
	srv.open_house = true
	srv.starts = "one"
	for i in 20:
		s.port = NetStage.a_port()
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
