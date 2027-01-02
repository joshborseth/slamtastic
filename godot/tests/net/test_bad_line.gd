extends SlamTest
## Ben's line loses a tenth of everything, has a ping of 80 ms and wavers. The lobby must not notice, and nothing that happens in the match may be missing.

func test_a_bad_line() -> void:
	var s := NetStage.new()
	# At its real pace: a line is as long as it is, and a match that runs faster would make it longer.
	Engine.physics_ticks_per_second = 60
	s.open("Ada")
	var line := NetBadLine.new(s.port)
	var ben := s.player("Ben")
	ben.net.join("127.0.0.1:%d" % line.port, "Ben")
	ok(await s.until(func() -> bool: return ben.phase() == "lobby"), "Ben is in")
	s.host.net.set_setup({ "mode": SlamK.M_TEAM, "best": 1 })
	ok(await s.until(func() -> bool: return ben.net.lobby.setup.mode == SlamK.M_TEAM), "the setup arrives")
	s.host.net.start()
	ok(await s.until(func() -> bool: return ben.news > 30), "the match arrives")
	await s.until(func() -> bool: return ben.last.m.phase == 1)
	var ada := s.host
	for p: NetStage.Player in [ada, ben]:
		p.kinds.clear()
		p.since = ada.last.tick + 30
	var news := ben.news
	var told := ada.news
	var acked: int = ben.last.ack
	await s.frames(600)
	var share := float(ben.news - news) / float(ada.news - told)
	ok(share > 0.75 and share < 0.97, "some snapshots are missing: %.2f arrive" % share)
	ok(ben.last.ack - acked > 540, "hardly a move is missing: %d of 600 made" % (ben.last.ack - acked))
	ok(ben.net.ping > 60 and ben.net.ping < 250, "the ping is that of the line: %d" % ben.net.ping)
	ok(await s.run_out(7, 9), "it ends")
	ok(await s.until(func() -> bool: return ben.results.size() == 1), "Ben hears it")
	eq(ben.results[0], ada.results[0], "the same as Ada")
	await s.frames(30)
	for kind: int in [SlamK.E_SHOT, SlamK.E_KILL, SlamK.E_SPAWN, SlamK.E_OVER]:
		eq(ben.kinds.get(kind, 0), ada.kinds.get(kind, 0), "events of kind %d" % kind)
	ok(ada.kinds.get(SlamK.E_SHOT, 0) > 20, "there were some: %s" % ada.kinds)
	eq(ben.bad, 0, "and all of it could be read")
	ok(line.lost > 50, "%d of %d packets were lost" % [line.lost, line.carried])
	line.close()
	await s.close()
