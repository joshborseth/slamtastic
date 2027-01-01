class_name NetSeriesTest
extends SlamTest
## A best of three from the lobby to the results and back, with the real `MatchHost` and the real rules, over whichever kind of line.

func through(web: bool) -> void:
	var s := NetStage.new()
	s.web = web
	await s.gather(["Ada", "Ben", "Cy"])
	eq(s.players[1].net._pipe.web, web, "the kind of line")
	var ada := s.host
	ada.net.set_setup({ "mode": SlamK.M_ZONE, "best": 3, "ff": false })
	await s.until(func() -> bool: return s.players[2].net.lobby.setup.best == 3)
	s.players[2].loads = false
	ada.net.start()
	ok(await s.all_in("loading"), "all load")
	await s.frames(40)
	eq(s.players.map(func(p: NetStage.Player) -> int: return p.began), [0, 0, 0], "and wait for the last one")
	s.players[2].net.loaded()
	s.players[2].loads = true
	ok(await s.until(func() -> bool: return s.players.all(func(p: NetStage.Player) -> bool: return p.news > 60)), "all get the match")
	for p in s.players:
		var info := p.infos[0]
		eq([info.map, info.mode, info.limit, info.minutes, info.ff, info.game], ["foundry", 0, 250, 5, false, 0], "what %s was told" % p.name)
		eq([info.seat, info.team], [p.me().seat, p.me().team], "where %s is" % p.name)
		eq([p.net.lobby.people.size(), p.bad, p.began], [8, 0, 1], "%s sees eight" % p.name)
		eq(p.last.seen.filter(func(o: SlamPlayer) -> bool: return o.active == 1).size(), 8, "%s sees eight in the match" % p.name)
	ok(await s.until(func() -> bool: return s.server().match_host.m.phase == 1, 30.0), "it goes live")
	var from := Vector3(ada.last.own.x, 0, ada.last.own.z)
	var ben := s.players[1]
	var ben_from := Vector3(ben.last.own.x, 0, ben.last.own.z)
	await s.frames(90)
	ok(from.distance_to(Vector3(ada.last.own.x, 0, ada.last.own.z)) > 0.5 or ada.last.own.deaths > 0, "Ada walks")
	ok(ben_from.distance_to(Vector3(ben.last.own.x, 0, ben.last.own.z)) > 0.5 or ben.last.own.deaths > 0, "Ben walks over the line")
	ok(ben.last.ack > 60, "the server takes Ben's moves: %d" % ben.last.ack)
	# Vanguard takes Hardpoint.
	ok(await s.run_out(120, 80), "it ends")
	await s.until(func() -> bool: return s.players.all(func(p: NetStage.Player) -> bool: return p.results.size() == 1))
	for p in s.players:
		eq(p.results[0], ada.results[0], "%s hears how it went" % p.name)
	var r := ada.results[0]
	eq([r.winner, r.score, r.series, r.players.size()], [0, [120, 80], { "wins": [1, 0], "next": 1 }, 8], "the result")
	eq(r.players.filter(func(x: Dictionary) -> bool: return not x.bot).map(func(x: Dictionary) -> String: return x.name), ["Ada", "Cy", "Ben"] if s.players[2].infos[0].team == 0 else ["Ada", "Ben", "Cy"], "who was in it")
	# Everybody has seen enough, so nobody waits.
	for p in s.players:
		p.net.set_ready(true)
	ok(await s.until(func() -> bool: return s.players.all(func(p: NetStage.Player) -> bool: return p.began == 2)), "the second game")
	for p in s.players:
		eq([p.infos[1].mode, p.infos[1].limit, p.infos[1].game], [1, 6, 1], "Search and Destroy")
		eq(p.infos[1].team, 1 - p.infos[0].team, "%s has changed sides" % p.name)
		eq([p.net.lobby.series.wins, p.net.lobby.team_names], [[0, 1], ["Redline", "Vanguard"]], "and so has what belongs to the sides")
	# The defenders win the last round when time runs out, whoever they are.
	var attack: int = s.server().room.attack()
	eq(s.server().match_host.m.attack, attack, "whose turn it is to attack first")
	ok(await s.run_out(5, 5), "it ends")
	await s.until(func() -> bool: return s.players.all(func(p: NetStage.Player) -> bool: return p.results.size() == 2))
	var winner: int = ada.results[1].winner
	eq(winner, 1 - attack, "the defenders have won")
	if winner == 0:
		eq(ada.results[1].series, { "wins": [1, 1], "next": 5 }, "one each, and Control decides")
		ok(await s.until(func() -> bool: return s.players.all(func(p: NetStage.Player) -> bool: return p.began == 3)), "the third game, when the time is up")
		eq([ada.infos[2].mode, ada.infos[2].team], [5, ada.infos[0].team], "Control, on the first sides")
		ok(await s.run_out(2, 2), "it ends")
		await s.until(func() -> bool: return s.players.all(func(p: NetStage.Player) -> bool: return p.results.size() == 3))
	eq(ada.results[-1].series.next, -1, "the series is decided")
	ok(await s.all_in("lobby"), "back to the lobby")
	eq([ada.net.lobby.people.size(), ada.net.lobby.series.wins, ada.net.lobby.team_names, ada.me().team], [3, [0, 0], ["Vanguard", "Redline"], ada.infos[0].team], "as it was")
	for p in s.players:
		eq([p.bad, p.lefts.size()], [0, 0], "%s had no trouble" % p.name)
		ok(p.kinds.get(SlamK.E_OVER, 0) == ada.results.size(), "%s saw every end once: %s" % [p.name, p.kinds.get(SlamK.E_OVER, 0)])
	await s.close()

## A best of five, to its end, as a team scrims it: whoever is behind takes the next Hardpoint, so it goes as far as it can.
func best_of_five() -> void:
	var s := NetStage.new()
	await s.gather(["Ada", "Ben"])
	s.host.net.start()
	var ben := s.players[1]
	var won := { "Vanguard": 0, "Redline": 0 }
	var side: String = s.host.net.lobby.team_names[s.host.me().team]
	var game := 0
	while true:
		if not await s.until(func() -> bool: return ben.began == game + 1, 20.0):
			ok(false, "game %d never began" % game)
			break
		var names: Array = ben.net.lobby.team_names
		eq([ben.infos[game].mode, ben.infos[game].game], [[0, 1, 5, 0, 1][game], game], "what is played")
		eq(names[s.host.infos[game].team], side, "Ada's side keeps its name")
		eq(s.host.infos[game].team, game % 2, "and changes its end")
		eq([won[names[0]], won[names[1]]], ben.net.lobby.series.wins, "the wins belong to the names")
		var hp: bool = ben.infos[game].mode == 0
		var last: int = ben.infos[game].limit - 1
		var ahead: bool = won[names[0]] > won[names[1]]
		ok(await s.run_out((10 if ahead else 20) if hp else last, (20 if ahead else 10) if hp else last), "game %d ends" % game)
		if not await s.until(func() -> bool: return ben.results.size() == game + 1 and s.host.results.size() == game + 1):
			ok(false, "nobody hears how game %d ended" % game)
			break
		var r := ben.results[game]
		eq(r, s.host.results[game], "both hear the same")
		won[names[r.winner]] += 1
		game += 1
		if r.series.next < 0:
			break
		for p in s.players:
			p.net.set_ready(true)
	eq(maxi(won.Vanguard, won.Redline), 3, "three wins: %s in %d games" % [won, game])
	ok(await s.all_in("lobby"), "and back to the lobby")
	eq(s.host.net.lobby.team_names, ["Vanguard", "Redline"], "as it was")
	await s.close()
