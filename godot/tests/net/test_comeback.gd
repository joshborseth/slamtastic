extends SlamTest
## Somebody drops out of a match and comes back: what they get, and what nobody may get that way. Whole matches with people who come and go are in test_tables.gd.

const Guest := preload("res://tests/net/test_tables.gd").Guest
const BEN := "the key of Ben, whoever that is"
const CY := "the key of Cy, whoever that is"
const DID: Dictionary = { "kills": 7, "deaths": 3, "assists": 2, "score": 900, "damage": 812, "obj_a": 11, "obj_b": 4 }

var _s: NetServer
var _all: Array[RefCounted] = []

## A game that is live: Ada on one side and Ben on the other, and after them whoever else, each with a key of their own. Bots have the rest.
func _live(mode: int, more: Array = [], bots: bool = true) -> Array:
	_s = NetServer.new()
	_s.room.setup = NetModes.tidy(NetModes.usual(1), { "mode": mode, "bots": bots })
	_s.room.plan()
	_all = []
	for name: String in ["Ada", "Ben"] + more:
		_come(name)
	_s.step()
	_all[0].tell({ "t": "start" })
	_until(func() -> bool: return _s.match_host != null and _s.match_host.m.phase == 1)
	for g in _all:
		g.mind = null
	return _all.duplicate()

func _come(name: String, key: String = "-") -> Guest:
	var g := Guest.new(_s, name, "the key of %s, whoever that is" % name if key == "-" else key)
	_all.append(g)
	return g

## One step. Nobody of ours moves, and the bots do not either: nothing happens but what the test does.
func _step() -> void:
	for g in _all:
		g.play(_s)
		g.mind = null
	if _s.phase == NetServer.MATCH and _s.match_host.m.phase == 1:
		for i in SlamK.SEATS:
			if _s._minds[i] != null:
				_s._minds[i] = Still.new()
	_s.step()

class Still:
	extends BotMind
	func think(_h: MatchHost) -> SlamCmd:
		return SlamCmd.new()

func _until(what: Callable, most: int = 3000) -> bool:
	for i in most:
		if what.call():
			return true
		_step()
	return false

func _go(g: Guest) -> void:
	g.tell({ "t": "leave" })
	_step()
	_all.erase(g)

## They are in the match again.
func _back(name: String, key: String = "-") -> Guest:
	var g := _come(name, key)
	ok(_until(func() -> bool: return g.line.person != null and g.line.person.there, 20), "%s is in" % name)
	return g

func _body(g: Guest) -> SlamPlayer:
	return _s.match_host.ps[g.line.person.seat]

func _numbers(p: SlamPlayer) -> Dictionary:
	var out := {}
	for f in MatchHost.COUNTS:
		out[str(f)] = p.get(f)
	return out

func _does(p: SlamPlayer, what: Dictionary) -> void:
	for f: String in what:
		p.set(f, what[f])

func _falls(p: SlamPlayer) -> void:
	p.safe_t = 0.0
	SlamFight.hurt(_s.match_host.m, _s.match_host.ps, _s.match_host.ps.find(p), _s.match_host.ps.find(p), 500.0, SlamK.HOW_FALL, 1, p.x, p.y, p.z, SlamLog.new())

## Ends the game as it stands, and gives back the lines with this name, or those of bots that stood in.
func _table() -> Array:
	for s in _s.match_host.spots:
		s.y -= 1000.0
	_s.match_host.m.score_a = 900
	_s.match_host.m.clock = 0.001
	ok(_until(func() -> bool: return _s.phase == NetServer.RESULTS, 1000), "it ends")
	return _s.last_result.players

func _of(table: Array, name: String) -> Array:
	return table.filter(func(r: Dictionary) -> bool: return r.name == name)

func _stood_in(table: Array) -> Array:
	return table.filter(func(r: Dictionary) -> bool: return r.bot and r.left)

func _some(r: Dictionary, what: Dictionary) -> Dictionary:
	var out := {}
	for f: String in what:
		out[f] = r[f]
	return out

func test_the_place_is_given_back() -> void:
	var ben: Guest = _live(SlamK.M_ZONE)[1]
	ben.tell({ "t": "gun", "gun": SlamK.HORNET })
	_step()
	_does(_body(ben), DID)
	var seat: int = ben.line.person.seat
	_go(ben)
	var bot := _s.room.at(seat)
	ok(bot != null and bot.bot, "a bot has the seat")
	eq(_numbers(_s.match_host.ps[seat]).values().max(), 0, "and begins at nothing")
	_does(_s.match_host.ps[seat], { "kills": 2, "deaths": 1, "score": 200 })
	ben = _back("Ben")
	eq([ben.line.person.seat, ben.line.person.gun, _body(ben).team], [seat, SlamK.HORNET, 1], "the same seat and gun")
	eq(_numbers(_body(ben)), DID, "and the numbers")
	# And a second time.
	_does(_body(ben), { "kills": 9 })
	_go(ben)
	_does(_s.match_host.ps[seat], { "deaths": 4 })
	ben = _back("Ben")
	eq(_body(ben).kills, 9, "also the second time")
	# A bot that did nothing leaves nothing behind.
	_go(ben)
	ben = _back("Ben")
	var table := _table()
	eq(_of(table, "Ben").size(), 1, "one line")
	eq([_of(table, "Ben")[0].kills, _of(table, "Ben")[0].left, _of(table, "Ben")[0].id], [9, false, ben.id], "with everything in it")
	eq(_stood_in(table).map(func(r: Dictionary) -> Array: return [r.team, r.kills, r.deaths, r.score]), [[1, 2, 1, 200], [1, 0, 4, 0]], "and a line for each bot that did something")
	ok(not str(table).contains(BEN) and not str(_s.room.state("match")).contains(BEN), "nobody hears the key")
	_s.close()

func test_somebody_new_takes_the_seat_of_a_bot() -> void:
	_live(SlamK.M_ZONE)
	var bot: NetPerson = _s.room.bots().filter(func(p: NetPerson) -> bool: return p.team == 0).back()
	_does(_s.match_host.ps[bot.seat], { "kills": 5 })
	var cy := _back("Cy")
	eq(_numbers(_body(cy)).values().max(), 0, "who begins at nothing")
	eq(_stood_in(_table()).map(func(r: Dictionary) -> Array: return [r.name, r.kills]), [[bot.name, 5]], "the bot has its line")
	_s.close()

func test_a_name_proves_nothing() -> void:
	var ben: Guest = _live(SlamK.M_ZONE)[1]
	_does(_body(ben), DID)
	_go(ben)
	for key: Variant in ["", "another key, also of some length", "short", "x".repeat(500), 7, null]:
		var other := Guest.new(_s, "Ben")
		other.line.sent.clear()
		other.tell({ "t": "hello", "v": NetServer.VERSION, "wire": MatchWire.VERSION, "made": ProjectSettings.get_setting("application/config/version"), "name": "Ben", "gun": 0, "key": key })
		_all.append(other)
		ok(_until(func() -> bool: return other.line.person != null and other.line.person.there, 20), "in with the key %s" % str(key).left(20))
		eq(_body(other).kills, 0, "but as somebody new")
		_go(other)
	eq(_body(_back("Another Ben", BEN)).kills, 7, "the key does, under any name")
	_s.close()

func test_the_verdict() -> void:
	var all := _live(SlamK.M_ZONE, ["Cy", "Dee"])
	var ben: Guest = all[1]
	var dee: Guest = all[3]
	eq([ben.line.person.team, dee.line.person.team], [1, 1], "both on one side")
	ben.tell({ "t": "gun", "gun": SlamK.VERDICT })
	_step()
	_go(ben)
	ben = _back("Ben")
	eq(ben.line.person.gun, SlamK.VERDICT, "it is kept, also if a bot had it meanwhile")
	_go(ben)
	dee.tell({ "t": "gun", "gun": SlamK.VERDICT })
	_step()
	ben = _back("Ben")
	eq([dee.line.person.gun, ben.line.person.gun], [SlamK.VERDICT, SlamK.RIPSAW], "but not if somebody else has it by now")
	_s.close()

func test_the_side_is_full() -> void:
	var cy: Guest = _live(SlamK.M_ZONE, ["Cy"])[2]
	eq(cy.line.person.team, 0, "on the first side")
	_does(_body(cy), DID)
	_go(cy)
	for name: String in ["Dee", "Eve", "Fay", "Gus", "Hal"]:
		_back(name)
	eq(_s.room.count(0, true), 4, "four others are there now")
	cy = _back("Cy")
	eq([cy.line.person.team, _numbers(_body(cy))], [1, DID], "so it is the other side, and the numbers come along")
	var ninth := _come("Ian")
	_step()
	_step()
	ok(ninth.line.person == null, "and there is no room for a ninth")
	_all.erase(ninth)
	eq(_of(_table(), "Cy").map(func(r: Dictionary) -> Array: return [r.team, r.kills, r.left]), [[1, 7, false]], "one line")
	_s.close()

func test_one_life_a_round() -> void:
	var ben: Guest = _live(SlamK.M_FUSE)[1]
	var h := _s.match_host
	var seat: int = ben.line.person.seat
	# Gone alive, and back in the same round.
	_go(ben)
	eq(h.ps[seat].alive, 0, "the bot that comes in the middle of a round waits for the next one")
	ben = _back("Ben")
	eq([_body(ben).alive, _body(ben).hp, h.m.round], [1, 100.0, 0], "but Ben had a life left")
	# Gone dead, and back in the same round.
	_falls(_body(ben))
	_go(ben)
	ben = _back("Ben")
	eq([_body(ben).alive, _body(ben).deaths, h.m.round], [0, 1, 0], "and now has none")
	_go(ben)
	ben = _back("Ben")
	eq(_body(ben).alive, 0, "however often Ben comes")
	_next_round(1)
	eq(_body(ben).alive, 1, "the next round is for everybody")
	# Gone in one round and back in the next, in which a bot has begun in their place.
	_falls(_body(ben))
	_go(ben)
	_next_round(2)
	eq([h.ps[seat].alive, _s._minds[seat] != null], [1, true], "the bot is alive")
	ben = _back("Ben")
	eq([_body(ben).alive, _body(ben).deaths], [1, 2], "and Ben has its life")
	_go(ben)
	_next_round(3)
	_falls(h.ps[seat])
	ben = _back("Ben")
	eq(_body(ben).alive, 0, "or has to wait if it has lost that")
	_s.close()

func _next_round(n: int) -> void:
	var h := _s.match_host
	h.m.clock = 0.001
	ok(_until(func() -> bool: return h.m.round == n and h.m.phase == 1), "round %d" % n)

func test_the_bomb_stays() -> void:
	var all := _live(SlamK.M_FUSE)
	var h := _s.match_host
	var one: Guest = all[h.m.attack]
	var seat: int = one.line.person.seat
	h.m.thing = 1
	h.m.thing_by = seat
	_step()
	eq([h.m.thing, h.m.thing_by], [1, seat], "they have the bomb")
	_go(one)
	eq([h.m.thing, h.m.thing_by], [2, 99], "it lies where they were")
	var at := Vector2(h.m.thing_x, h.m.thing_z)
	one = _come(["Ada", "Ben"][h.m.attack])
	ok(_until(func() -> bool: return one.line.person != null and one.line.person.there, 20), "back")
	ok(h.m.thing_by != seat or Vector2(_body(one).x, _body(one).z).distance_to(at) < 1.5, "and nobody is given it")
	_s.close()

func test_lives_in_control() -> void:
	var ben: Guest = _live(SlamK.M_CTRL)[1]
	var h := _s.match_host
	_go(ben)
	var lives: int = h.m.lives_b
	ben = _back("Ben")
	eq([_body(ben).alive, h.m.lives_b], [1, lives], "gone alive, back alive: that life was paid for")
	_falls(_body(ben))
	_go(ben)
	ben = _back("Ben")
	eq(_body(ben).alive, 0, "gone dead: back after the wait")
	ok(_until(func() -> bool: return _body(ben).alive == 1, 400), "like everybody")
	eq(h.m.lives_b, lives - 1, "and for a life of the side")
	_s.close()

func test_dead_where_one_comes_back_by_oneself() -> void:
	var ben: Guest = _live(SlamK.M_ZONE)[1]
	_falls(_body(ben))
	_go(ben)
	ben = _back("Ben")
	ok(_until(func() -> bool: return _body(ben).alive == 1, 400), "in Hardpoint one is simply back")
	eq(_body(ben).deaths, 1, "having died once")
	_s.close()

func test_it_ends_while_they_load() -> void:
	var ben: Guest = _live(SlamK.M_ZONE)[1]
	_does(_body(ben), DID)
	var seat: int = ben.line.person.seat
	_go(ben)
	_does(_s.match_host.ps[seat], { "kills": 3 })
	ben = _come("Ben")
	_step()
	# Came in, was told to load, and never says that it has.
	_all.erase(ben)
	var id: int = ben.line.person.id
	ok(not ben.line.person.there, "still loads")
	var table := _table()
	eq(_of(table, "Ben").map(func(r: Dictionary) -> Array: return [r.id, r.kills, r.left]), [[id, 7, true]], "their line is there, and is theirs")
	eq(_stood_in(table).map(func(r: Dictionary) -> int: return r.kills), [3], "and so is that of the bot")
	_s.close()

func test_gone_again_while_they_load() -> void:
	var ben: Guest = _live(SlamK.M_ZONE)[1]
	_does(_body(ben), DID)
	var seat: int = ben.line.person.seat
	_go(ben)
	var bot := _s.room.at(seat)
	_does(_s.match_host.ps[seat], { "kills": 3 })
	ben = _come("Ben")
	_step()
	_all.erase(ben)
	_s._lose(ben.line)
	_step()
	eq([_s.room.at(seat), _s.match_host.ps[seat].kills], [bot, 3], "the same bot goes on")
	eq(_numbers(_body(_back("Ben"))), DID, "and nothing is lost")
	_s.close()

func test_two_at_once_with_one_key() -> void:
	var ben: Guest = _live(SlamK.M_ZONE)[1]
	_does(_body(ben), DID)
	var seat: int = ben.line.person.seat
	var other := _back("Ben", BEN)
	ok(other.line.person.seat != seat and ben.line.person.seat == seat, "the second has another seat")
	eq([other.line.person.name, _body(other).kills, _body(ben).kills], ["Ben 2", 0, 7], "and is somebody else")
	# Both lose their line, and both come back.
	_does(_body(other), { "kills": 1 })
	_go(ben)
	_go(other)
	var kills := [_body(_back("Ben", BEN)).kills, _body(_back("Ben", BEN)).kills]
	kills.sort()
	eq(kills, [1, 7], "each of them has one of the two places")
	_s.close()

func test_the_next_game_begins_at_nothing() -> void:
	var ben: Guest = _live(SlamK.M_ZONE)[1]
	_s.room.setup.best = 3
	_s.room.plan()
	_does(_body(ben), DID)
	_go(ben)
	_table()
	ben = _come("Ben")
	_step()
	for g in _all:
		g.tell({ "t": "ready", "on": true })
	ok(_until(func() -> bool: return _s.run == 2 and _s.phase == NetServer.MATCH, 2000), "the next game")
	eq([_body(ben).team, _body(ben).kills], [0, 0], "on their side, which has changed ends, and from nothing")
	_s.close()

# ---- Over real lines ----

func test_their_old_line_is_dead() -> void:
	var s := NetStage.new()
	await s.gather(["Ada", "Ben"])
	s.host.net.set_setup({ "mode": SlamK.M_ZONE, "best": 1 })
	s.host.net.start()
	ok(await s.until(func() -> bool: return s.players.all(func(p: NetStage.Player) -> bool: return p.news > 10)), "it is on")
	var ben := s.players[1]
	var seat: int = ben.me().seat
	var h := s.server().match_host
	h.ps[seat].obj_a = 5
	await s.frames(5)
	# Somebody with the same key, while Ben plays.
	var twin := s.player("Ben")
	twin.net.join("127.0.0.1:%d" % s.port, "Ben")
	ok(await s.until(func() -> bool: return twin.news > 10), "the second is in")
	eq([twin.me().name, twin.me().seat != seat, ben.me().seat, ben.lefts.size()], ["Ben 2", true, seat, 0], "and Ben still sits there")
	twin.net.leave()
	# Ben's program dies without a word, and a new one comes before the server has given up on the old one.
	ben.net.process_mode = Node.PROCESS_MODE_DISABLED
	ben.plays = false
	var from := Time.get_ticks_msec()
	var back := s.player("Ben")
	back.net.join("127.0.0.1:%d" % s.port, "Ben")
	ok(await s.until(func() -> bool: return back.news > 10), "back")
	ok(Time.get_ticks_msec() - from < s.server().silent_ms, "long before that")
	eq([back.me().name, back.me().seat, h.ps[seat].obj_a], ["Ben", seat, 5], "in the same place")
	eq(s.host.net.lobby.people.filter(func(p: Dictionary) -> bool: return not p.bot).size(), 2, "and only once")
	await s.close()
