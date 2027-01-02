extends SlamTest
## What needs no line: addresses, names, sides, the order of a series, and the command line of a server.

func test_addresses() -> void:
	var r := NetPipe.read_address
	eq(r.call("192.168.1.5"), { "web": false, "host": "192.168.1.5", "port": 5290 }, "a bare address")
	eq(r.call(" play.example.com:6000 "), { "web": false, "host": "play.example.com", "port": 6000 }, "a name and a port")
	eq(r.call("[::1]:77"), { "web": false, "host": "::1", "port": 77 }, "IPv6 with a port")
	eq(r.call("fe80::1"), { "web": false, "host": "fe80::1", "port": 5290 }, "IPv6 without one")
	eq(r.call("ws://10.0.0.2").url, "ws://10.0.0.2:5290/", "ws has our port")
	eq(r.call("wss://a.example.com").url, "wss://a.example.com/", "wss has that of a tunnel")
	eq(r.call("https://a.example.com/game").url, "wss://a.example.com/game", "the link of a tunnel")
	eq(r.call("WSS://a.example.com:8443").url, "wss://a.example.com:8443/", "in capitals")
	for bad: String in ["", "  ", "a b", "host:", "host:99999", "host:x", ":5290", "ftp://x", "[::1", "ws://"]:
		eq(r.call(bad), {}, "no address: '%s'" % bad)

func test_setup_is_tidied() -> void:
	var s := NetModes.usual()
	eq([s.mode, s.limit, s.minutes, s.ff, s.best], [0, 250, 5, true, 5], "as usual")
	var snd := NetModes.tidy(s, { "mode": 1 })
	eq([snd.limit, snd.minutes], [6, 0], "another mode brings its length")
	eq([NetModes.tidy(s, { "mode": 5 }).limit, NetModes.tidy(s, { "mode": 4 }).limit, NetModes.tidy(s, { "mode": 4 }).minutes], [3, 50, 10], "Control and Team Deathmatch")
	eq(NetModes.tidy(s, { "mode": 2, "best": 4, "limit": -3, "minutes": 1e30, "ff": "no", "skill": 99, "map": "../x", "junk": [] }), { "map": "foundry", "mode": 0, "limit": 1, "minutes": 5, "ff": true, "best": 5, "bots": true, "skill": 3 }, "nonsense")
	eq(NetModes.tidy(s, { "mode": NAN, "limit": {}, "best": null }), s, "worse nonsense")

func test_names() -> void:
	eq(NetRoom.tidy_name("  Jo\nsh\u202e  "), "Josh", "what cannot be seen goes")
	eq(NetRoom.tidy_name("a".repeat(500)).length(), 16, "the length")
	eq(NetRoom.tidy_name(7), "Player", "no text")
	var r := NetRoom.new()
	eq([r.enter("Mara").name, r.enter("mara").name, r.enter("").name, r.enter("").name], ["Mara", "mara 2", "Player", "Player 2"], "nobody has the name of another")

func test_sides() -> void:
	var r := NetRoom.new()
	var a := r.enter("a")
	var b := r.enter("b")
	eq([a.team, b.team, a.seat, b.seat], [0, 1, 0, 4], "one on each side")
	for i in 3:
		r.enter_bot(1, false)
	ok(r.enter_bot(1, false) == null, "a full side takes no bot")
	ok(r.move(a, 1), "a bot makes room")
	eq([a.team, r.count(0), r.count(1)], [1, 1, 4], "and changes places with them")
	for i in 6:
		r.enter("p%d" % i)
	eq([r.count(0), r.count(1), r.bots().size()], [4, 4, 0], "people take the seats of bots")
	ok(r.enter("ninth") == null, "eight is all")
	ok(not r.move(a, 0), "people do not make room")
	var seats := {}
	for p: NetPerson in r.people.values():
		seats[p.seat] = true
		eq(p.seat / 4, p.team, "the seat says the side")
	eq(seats.size(), 8, "a seat each")

func test_who_comes_back() -> void:
	var r := NetRoom.new()
	var a := r.enter("Player", "a")
	var b := r.enter("Player", "b")
	r.leave(a)
	r.leave(b)
	eq([r.enter("Player", "b").team, r.enter("Player", "a").team], [1, 0], "the key says who it is, and not the name")
	var c := r.enter("c", "c")
	r.enter_bot(0, false)
	r.enter_bot(0, false)
	var seat := c.seat
	r.leave(c)
	var bot := r.enter_bot(0, true)
	eq(bot.seat, seat, "a bot has the seat")
	r.enter_bot(0, true)
	c = r.enter("c", "c", seat)
	eq([c.seat, r.people.has(bot.id)], [seat, false], "and gives it back")
	r.leave(c)
	r.again(bot)
	eq([r.at(seat), r.count(0)], [bot, 4], "or has it again")
	for p: NetPerson in r.people.values():
		ok(not str(p.state()).contains("key"), "nobody is told of a key")

func test_series() -> void:
	var r := NetRoom.new()
	var a := r.enter("a")
	r.enter("b")
	eq(Array(r.modes), [0, 1, 5, 0, 1], "a best of five")
	r.first = 0
	r.take_ends()
	eq([r.mode(), r.limit(), r.minutes(), a.team], [0, 250, 5, 0], "Hardpoint first")
	r.won(0)
	eq(Array(r.wins), [1, 0], "a's side leads")
	r.take_ends()
	eq([r.mode(), r.limit(), r.minutes(), a.team, a.seat], [1, 6, 0, 1, 4], "then Search and Destroy, with the sides changed")
	eq([Array(r.wins), Array(r.team_names)], [[0, 1], ["Redline", "Vanguard"]], "wins and names go along")
	eq(r.attack(), 1, "a's side attacks")
	r.won(7)
	eq([r.game, r.next()], [1, 1], "a draw is played again")
	r.take_ends()
	eq(a.team, 1, "from the same sides")
	r.won(0)
	r.take_ends()
	eq([r.mode(), r.limit(), a.team, Array(r.wins)], [5, 3, 0, [1, 1]], "Control, back again")
	eq(r.attack(), 1, "b's side attacks")
	r.won(0)
	r.take_ends()
	eq([r.mode(), a.team], [0, 1], "Hardpoint again")
	r.leave(a)
	var back := r.enter("a")
	eq(back.team, 1, "whoever comes back finds their side")
	r.won(1)
	eq(r.next(), -1, "three wins decide it")
	r.home()
	eq([back.team, r.crossed, Array(r.wins), Array(r.team_names), r.game], [0, false, [0, 0], ["Vanguard", "Redline"], 0], "and everybody is back")
	r.setup = NetModes.tidy(r.setup, { "mode": 5, "best": 3, "limit": 2 })
	r.plan()
	eq(Array(r.modes), [5, 0, 1], "a series goes on from the mode it begins with")
	eq(r.limit(), 2, "the host's limit is for the first mode")

func test_command_line() -> void:
	var o := NetService.read(["--server", "--port", "5300", "--mode", "snd", "--best", "5", "--bots", "8", "--skill", "2", "--auto"])
	eq(o, { "port": 5300, "auto": true, "bots": 8, "starts": "one", "setup": { "mode": 1, "best": 5, "bots": true, "skill": 2 }, "wrong": "" }, "all of it")
	eq(NetService.read(["--server", "--bots=0", "--ready=all"]).setup.bots, false, "without bots")
	for bad: Array in [["--mode", "ctf"], ["--port"], ["--best", "4"], ["--hello"]]:
		ok(NetService.read(PackedStringArray(bad)).wrong != "", "wrong: %s" % [bad])

func test_what_bots_take_along() -> void:
	var r := NetRoom.new()
	var guns := func(team: int) -> Array:
		var l: Array = r.seated().filter(func(p: NetPerson) -> bool: return p.team == team).map(func(p: NetPerson) -> int: return p.gun)
		l.sort()
		return l
	for i in 4:
		r.enter_bot(0, false)
	eq(guns.call(0), [SlamK.RIPSAW, SlamK.RIPSAW, SlamK.HORNET, SlamK.VERDICT], "four bots take along what a side needs")
	# Whoever goes is replaced by somebody with the same.
	for p in r.bots():
		var had := p.gun
		r.leave(p)
		eq(r.enter_bot(0, false).gun, had, "the next one has what is missing")
	var ada := r.enter("Ada")
	ada.gun = SlamK.VERDICT
	eq(ada.team, 1, "on the other side")
	for i in 3:
		r.enter_bot(1, false)
	eq(guns.call(1), [SlamK.RIPSAW, SlamK.RIPSAW, SlamK.HORNET, SlamK.VERDICT], "and nobody has a second Verdict")
