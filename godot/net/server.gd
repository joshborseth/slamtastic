class_name NetServer
extends RefCounted
## The server: who is connected, the lobby, one match at a time, and a series. It decides everything; what comes over a line is only ever a wish.
## Whoever owns it calls `step()` sixty times a second and `poll()` as often as they like. See `net.gd` for the other end. server/lobby.ts and server/arena.ts.
##
## Packets begin with one byte that says what they are:
##   TALK      a Dictionary as `var_to_bytes` writes it, with its kind in `t`. Reliable, in order.
##   MOVES     the number of the match (one byte), then what `MatchWire.pack_commands` wrote. Client to server.
##   NEWS      the number of the match (one byte), then what `MatchHost.news` wrote. Server to client.
##   PING      the time on the server, in ms, four bytes. The client sends the same back as PONG.

## Goes up when an old client can no longer talk to a server.
const VERSION: int = 1
enum { TALK = 16, MOVES = 17, NEWS = 18, PING = 19, PONG = 20 }

enum { LOBBY, LOADING, MATCH, RESULTS }
const PHASES: PackedStringArray = ["lobby", "loading", "match", "results"]

## How long everybody waits for whoever still loads the map, and how long the end is shown, in ms.
var load_ms: int = 25000
var shown_ms: int = 26000
## After this long without a word somebody is gone: in a match or the lobby, and while they load the map, which stops everything else on a slow machine.
var silent_ms: int = 10000
var loading_ms: int = 60000
## More ms than this between two steps: the server itself stood still.
const HELD_UP: int = 250
## Whoever connects has this long to say who they are.
const HELLO_MS: int = 8000
## The longest message a client may send, how many a second and at once, and how many loose packets.
const LONGEST: int = 2048
const TALKS: float = 20.0
const TALKS_MOST: float = 120.0
const PACKETS: float = 300.0
const PACKETS_MOST: float = 900.0
## Of the chat: letters in a line, and lines in five seconds.
const LINE: int = 160
const LINES: int = 6
## Somebody comes whose key a person in the match already has: if nothing at all is heard from that one for so many ms, it is their own old line, and they get their place from it.
const GHOST: int = 2000
## The lengths a key may have.
const KEY_LEAST: int = 16
const KEY_MOST: int = 64
## Nobody gets more help with their line than for so many ms.
const LONG_LINE: int = 300

## The line to one client. `pipe` is null for the one in this process.
class Link:
	extends RefCounted
	var id: int
	var pipe: NetPipe
	var peer: int
	## For the client in this process: what waits for it, and what it has sent.
	var out: Array[PackedByteArray] = []
	var sent: Array[PackedByteArray] = []
	var person: NetPerson
	var since: int
	var heard: int
	var ping: float = -1.0
	var talks: float = TALKS_MOST
	var packets: float = PACKETS_MOST
	var counted: int
	var lines: PackedInt64Array = []
	## They look at the pause menu.
	var pauses: bool = false
	## When it is cut off for good, after a last word, or 0.
	var closing: int = 0
	## What they said when they came, and when, while we listen whether the line that has their key is dead.
	var hello: Dictionary = {}
	var asked: int = 0

	func send(bytes: PackedByteArray, how: int = NetPipe.SURE) -> void:
		if pipe == null:
			out.append(bytes)
		else:
			pipe.send(peer, bytes, how)

	func talk(m: Dictionary) -> void:
		var bytes := PackedByteArray([TALK])
		bytes.append_array(var_to_bytes(m))
		send(bytes)

## Somebody who sat in this match and does not any more, as they stood when they went.
class Gone:
	extends RefCounted
	var key: String
	## Their line in the table. What clients get is made of it, so the key is not in there.
	var row: Dictionary
	var gun: int
	## The round in which they went, and whether they had their life in it still.
	var round: int
	var alive: bool

## Something for whoever runs a server without a window to print.
signal noted(line: String)

var room := NetRoom.new()
var phase: int = LOBBY
## The first who comes in is the host, and after them the next one. False in a game that somebody hosts themselves: there it is over when they leave.
var open_house: bool = false
## Begins by itself: "one" when the first person is ready, "all" when everybody is. "" only if the host says so.
var starts: String = ""
## Seats are filled up with bots until so many of them are here.
var most_bots: int = 8
## The match, or null in the lobby.
var match_host: MatchHost
var map: SlamMapData
## The matches this server has begun.
var run: int = 0
## What was told at the end of the last game, and how many were played to the end.
var last_result: Dictionary = {}
var finished: int = 0

var _pipes: Array[NetPipe] = []
var _links: Dictionary[int, Link] = {}
var _next_link: int = 1
## By seat: who plays it if the server does, the number of their last move, and who sits there in the match, or null. While somebody loads who came late, that is still the bot whose
## place they have in the room.
var _minds: Array[BotMind] = []
var _seqs: PackedInt64Array = []
var _who: Array[NetPerson] = []
## Those who sat in this match and have left it: people, and the bots that stood in for them. Whoever comes back is taken out again.
var _gone: Array[Gone] = []
var _until: int = 0
var _changed: bool = false
var _pinged: int = 0
var _looked: int = 0
## The match stands still, see `_stands`.
var _still: bool = false
## Something the host should know.
var _notice: String = ""

func _init() -> void:
	_clear_seats()

func _clear_seats() -> void:
	_minds.resize(SlamK.SEATS)
	_minds.fill(null)
	_seqs.resize(SlamK.SEATS)
	_seqs.fill(0)
	_who.resize(SlamK.SEATS)
	_who.fill(null)

# ---- Lines ----

## Takes connections on this port, by UDP and by WebSocket at once.
func listen(port: int) -> Error:
	var udp := NetPipe.serve(port, false)
	if udp == null:
		return ERR_ALREADY_IN_USE
	_add_pipe(udp)
	var web := NetPipe.serve(port, true)
	if web != null:
		_add_pipe(web)
	else:
		_notice = "Your lobby is open, and friends join with your address as always. Only addresses that begin with ws:// or wss:// do not work, because another program on this computer uses TCP port %d." % port
		noted.emit(_notice)
	return OK

func _add_pipe(p: NetPipe) -> void:
	_pipes.append(p)
	p.came.connect(func(peer: int) -> void: _add_link(p, peer))
	p.gone.connect(func(peer: int) -> void:
		var l := _link_of(p, peer)
		if l != null:
			_lose(l, "the line was closed"))
	p.got.connect(func(peer: int, bytes: PackedByteArray) -> void:
		var l := _link_of(p, peer)
		if l != null:
			_hear(l, bytes))

func _link_of(p: NetPipe, peer: int) -> Link:
	for l: Link in _links.values():
		if l.pipe == p and l.peer == peer:
			return l
	return null

func _add_link(p: NetPipe, peer: int) -> Link:
	var l := Link.new()
	l.id = _next_link
	_next_link += 1
	l.pipe = p
	l.peer = peer
	l.since = Time.get_ticks_msec()
	l.heard = l.since
	l.counted = l.since
	_links[l.id] = l
	return l

## The line of a client in this process.
func local() -> Link:
	return _add_link(null, 0)

## The line is gone, or somebody has hung up. `why` is for whoever runs the server, and empty for a proper goodbye.
func _lose(l: Link, why: String = "") -> void:
	if why != "" and l.person != null:
		noted.emit("%s is gone: %s." % [l.person.name, why])
	_links.erase(l.id)
	var p := l.person
	l.person = null
	if l.pipe != null:
		l.pipe.drop(l.peer)
	if p != null:
		_leave(p)

## A last word, and then the line is cut. The client hangs up by itself when it hears it.
func _bye(l: Link, why: String) -> void:
	if l.closing:
		return
	l.talk({ "t": "bye", "why": why })
	l.closing = Time.get_ticks_msec() + 1000
	var p := l.person
	l.person = null
	if p != null:
		_leave(p)

## Everybody goes home, and nobody new comes in. Keep calling `poll()` until `quiet()`, then `close()`.
func shut(why: String) -> void:
	for l: Link in _links.values():
		if not l.closing:
			l.person = null
			l.talk({ "t": "bye", "why": why })
			l.closing = Time.get_ticks_msec() + 1000
	for p in _pipes:
		p.peer.refuse_new_connections = true
		p.flush()
	room.people.clear()
	match_host = null
	phase = LOBBY

func quiet() -> bool:
	return _links.is_empty()

func close() -> void:
	for p in _pipes:
		p.close()
	_pipes.clear()
	_links.clear()
	match_host = null

func clients() -> int:
	return _links.size()

func poll() -> void:
	for p in _pipes:
		p.poll()
	for l: Link in _links.values():
		if l.pipe == null and not l.sent.is_empty():
			var sent := l.sent
			l.sent = []
			for bytes in sent:
				_hear(l, bytes)

func _hear(l: Link, bytes: PackedByteArray) -> void:
	if l.closing or bytes.is_empty():
		return
	var now := Time.get_ticks_msec()
	l.heard = now
	if l.pipe != null:
		var since := (now - l.counted) / 1000.0
		l.counted = now
		l.talks = minf(TALKS_MOST, l.talks + since * TALKS)
		l.packets = minf(PACKETS_MOST, l.packets + since * PACKETS)
		if bytes[0] == TALK:
			l.talks -= 1.0
			if l.talks < 0.0 or bytes.size() > LONGEST:
				return _bye(l, "The server closed the connection: too many messages.")
		else:
			l.packets -= 1.0
			if l.packets < 0.0:
				return
	match bytes[0]:
		TALK:
			if not NetTalk.fits(bytes, 1):
				return _bye(l, "The server closed the connection: it does not understand what your game says.")
			var m: Variant = bytes_to_var(bytes.slice(1))
			if m is Dictionary and m.get("t") is String:
				_talk(l, m)
		MOVES:
			if l.person != null and l.person.there and (phase == MATCH or phase == RESULTS) and bytes.size() > 2 and bytes[1] == run & 255:
				var cmds: Array[SlamCmd] = MatchWire.read_commands(bytes.slice(2))
				if not cmds.is_empty():
					match_host.input(l.person.seat, cmds)
		PONG:
			if bytes.size() == 5:
				var took := (now - bytes.decode_u32(1)) & 0xFFFFFFFF
				if took < 10000:
					_pong(l, took)

func _pong(l: Link, took: int) -> void:
	l.ping = float(took) if l.ping < 0.0 else lerpf(l.ping, took, 0.25)
	if l.person == null:
		return
	l.person.ping = roundi(l.ping)
	if match_host != null and l.person.there:
		_tell_line(l.person)

## How far back the shots of somebody may look hangs on this, and a client can answer a ping as late as it likes: so there is an end to what we believe.
func _tell_line(p: NetPerson) -> void:
	match_host.line(p.seat, mini(p.ping, LONG_LINE))

# ---- What they say ----

func _talk(l: Link, m: Dictionary) -> void:
	if l.person == null:
		if m.t == "hello":
			_hello(l, m)
		return
	var p := l.person
	match m.t:
		"name":
			room.rename(p, m.get("name"))
			_changed = true
		"team":
			if phase == LOBBY:
				_move(p, NetModes.number(m.get("team"), -1))
		"ready":
			p.ready = NetModes.yes(m.get("on"), false) and (phase == LOBBY or phase == RESULTS)
			_changed = true
		"gun":
			_arm(p, NetModes.number(m.get("gun"), -1))
		"loaded":
			if NetModes.number(m.get("run"), -1) == run:
				_loaded(p)
		"pause":
			l.pauses = NetModes.yes(m.get("on"), false)
		"chat":
			_chat(l, m.get("text"))
		"leave":
			_lose(l)
		_:
			if p.host:
				_host_says(p, m)

## What only the host can ask for. Nobody else gets here.
func _host_says(p: NetPerson, m: Dictionary) -> void:
	if m.t == "kick":
		var out: NetPerson = room.people.get(NetModes.number(m.get("id"), -1))
		if out != null and out != p and not out.bot:
			for l: Link in _links.values():
				if l.person == out:
					_bye(l, "The host has removed you from the lobby.")
			return
		if out != null and out.bot and phase == LOBBY:
			room.leave(out)
			_changed = true
		return
	if m.t == "stop":
		if phase != LOBBY:
			_home()
		return
	if phase != LOBBY:
		return
	match m.t:
		"setup":
			if m.get("changes") is Dictionary:
				room.setup = NetModes.tidy(room.setup, m.changes)
				room.plan()
		"bot":
			if room.enter_bot(clampi(NetModes.number(m.get("team"), 0), 0, 1), false) == null:
				_tell(p, "That side is full.")
		"unbot":
			var bot := room.at(NetModes.number(m.get("seat"), -1))
			if bot != null and bot.bot:
				room.leave(bot)
		"move":
			var who: NetPerson = room.people.get(NetModes.number(m.get("id"), -1))
			if who != null:
				_move(who, NetModes.number(m.get("team"), -1))
		"start":
			_play()
	_changed = true

func _hello(l: Link, m: Dictionary) -> void:
	var version: String = ProjectSettings.get_setting("application/config/version", "")
	if NetModes.number(m.get("v"), -1) != VERSION or NetModes.number(m.get("wire"), -1) != MatchWire.VERSION or str(m.get("made")) != version:
		return _bye(l, other_version(version, NetRoom.tidy_name(m.get("made"), "")))
	var key: String = m.key if m.get("key") is String and m.key.length() >= KEY_LEAST and m.key.length() <= KEY_MOST else ""
	# Two can be here with one key, as when the game runs twice on one computer. Nobody loses their seat to the other for that. But their own old line may be dead and nobody knows it yet.
	var now := Time.get_ticks_msec()
	if l.hello.is_empty():
		l.asked = now
	var ghost := _silent_with(key, l.asked)
	if ghost != null and now - l.asked < GHOST:
		l.hello = m
		return
	l.hello = {}
	if ghost != null:
		_lose(ghost, "they have come back on another line")
	var gone := _gone_with(key)
	var p := room.enter(m.get("name"), key, gone.row.seat if gone != null else -1)
	if p == null:
		return _bye(l, "The lobby is full.")
	l.person = p
	if l.ping >= 0.0:
		p.ping = roundi(l.ping)
	if gone != null:
		# Also if the game ends before they have the map: the line in the table is theirs.
		gone.row.id = p.id
		gone.row.name = p.name
	_arm(p, gone.gun if gone != null else NetModes.number(m.get("gun"), SlamK.RIPSAW))
	_crown()
	_changed = true
	l.talk({ "t": "you", "id": p.id })
	_speak("", "%s joined." % p.name, p)
	if l.pipe == null and _notice != "":
		_tell(p, _notice)
	match phase:
		LOADING:
			# It has not begun, so they are in it from the start, in the place of a bot or in an empty seat.
			_seat(p, false)
			_send_loading(l)
		MATCH:
			# The bot goes on until they have the map.
			_send_loading(l)
		RESULTS:
			# That game is no concern of theirs: nobody waits for them to have seen its end.
			p.ready = true

## The line of somebody with this key in the match of whom nothing was heard since then, or null. Whoever plays is heard sixty times a second, so that means something.
## Others need not say much: whoever loads, waits in the lobby or sits at this computer is taken for alive.
func _silent_with(key: String, since: int) -> Link:
	for l: Link in _links.values():
		if key != "" and phase == MATCH and l.pipe != null and l.person != null and l.person.there and l.person.key == key and l.heard <= since:
			return l
	return null

## Who went last of those with this key and is not back yet: while somebody loads, what is written down of them has their new number. Null if nobody did, or if it is too late.
func _gone_with(key: String) -> Gone:
	if key == "" or match_host == null or phase == RESULTS:
		return null
	for i in range(_gone.size() - 1, -1, -1):
		if _gone[i].key == key and not room.people.has(_gone[i].row.id):
			return _gone[i]
	return null

## What somebody is told whose game is not the one this server runs. Two that call themselves the same can still differ when they are run from source.
static func other_version(ours: String, theirs: String) -> String:
	var which := "" if theirs == "" or theirs == ours else " (%s, and you have %s)" % [ours, theirs]
	return "This server runs another version of the game%s. Both need the same one." % which

## Somebody is the host.
func _crown() -> void:
	var folk := room.folk()
	if folk.is_empty() or folk.any(func(p: NetPerson) -> bool: return p.host):
		return
	folk.sort_custom(func(a: NetPerson, b: NetPerson) -> bool: return a.id < b.id)
	folk[0].host = true
	if folk.size() > 1:
		_speak("", "%s is the host now." % folk[0].name)

func _move(p: NetPerson, team: int) -> void:
	if p.team == team or team < 0 or team > 1:
		return
	if not room.move(p, team):
		return _tell(p, "That side is full.")
	_one_sniper(p)
	_changed = true

func _arm(p: NetPerson, gun: int) -> void:
	if not NetModes.MAINS.has(gun):
		return
	p.gun = gun
	_one_sniper(p)
	_hand(p)
	_changed = true

## Gives somebody who is in the match the gun they have by now.
func _hand(p: NetPerson) -> void:
	if match_host != null and p.there and _who[p.seat] == p:
		match_host.arm(p.seat, MatchLoad.of(p.gun))

## One Verdict a side: whoever comes second has the Ripsaw. A bot gives it up for a person.
func _one_sniper(p: NetPerson) -> void:
	var other := room.sniper(p) if p.gun == SlamK.VERDICT else null
	if other != null and other.bot:
		other.gun = SlamK.RIPSAW
		_hand(other)
	elif other != null:
		p.gun = SlamK.RIPSAW
		_tell(p, "Your side already has a Verdict, and there is one for each side. You have the Ripsaw.")

func _chat(l: Link, text: Variant) -> void:
	var line := _clean(text) if text is String else ""
	if line == "":
		return
	var now := Time.get_ticks_msec()
	while not l.lines.is_empty() and now - l.lines[0] > 5000:
		l.lines.remove_at(0)
	if l.lines.size() >= LINES:
		return _tell(l.person, "Slow down a little.")
	l.lines.append(now)
	_speak(l.person.name, line)

static func _clean(text: String) -> String:
	var out := ""
	for ch in text.left(LINE * 2):
		var c := ch.unicode_at(0)
		out += ch if c >= 32 and c != 127 and not (c >= 0x202A and c <= 0x202E) else " "
	return out.strip_edges().left(LINE)

## A line of the chat for everybody, or from the server if `name` is empty.
func _speak(name: String, text: String, but: NetPerson = null) -> void:
	for l: Link in _links.values():
		if l.person != null and l.person != but:
			l.talk({ "t": "said", "name": name, "text": text })
	noted.emit("%s: %s" % [name, text] if name != "" else text)

func _tell(p: NetPerson, text: String) -> void:
	var l := _line_of(p)
	if l != null:
		l.talk({ "t": "said", "name": "", "text": text })

func _line_of(p: NetPerson) -> Link:
	for l: Link in _links.values():
		if l.person == p:
			return l
	return null

## Somebody is out, whatever the reason. A bot takes their seat if bots are on.
func _leave(p: NetPerson) -> void:
	var was_host := p.host
	p.host = false
	var seat := p.seat
	if match_host != null and _who[seat] == p and phase == MATCH:
		_keep(p)
	room.leave(p)
	_changed = true
	_speak("", "%s left." % p.name)
	if was_host and open_house:
		_crown()
	# A match does not go on without people, unless the server plays it for itself.
	if room.folk().is_empty() and phase != LOBBY and starts != "auto":
		return _home()
	if match_host == null:
		return
	if _who[seat] != null and _who[seat] != p:
		# They never got into the match: the bot whose seat they were to have still plays there.
		room.again(_who[seat])
		return
	if _who[seat] != null:
		match_host.stand(seat)
		_who[seat] = null
	if phase != RESULTS and room.setup.bots:
		var bot := _sit_bot(seat)
		if bot != null:
			_seat(bot, phase == MATCH)

## Writes down how somebody stands who gives up their seat in the middle of a match.
func _keep(p: NetPerson) -> void:
	# A bot that did nothing before somebody came for its seat, or somebody who never had the map, would only be a line of noughts.
	if (p.bot or not p.there) and not _did_something(p.seat):
		return
	var g := Gone.new()
	g.key = p.key
	g.row = _line_in_table(p, true)
	g.gun = p.gun
	g.round = match_host.m.round
	g.alive = match_host.ps[p.seat].alive == 1
	_gone.append(g)

func _did_something(seat: int) -> bool:
	return MatchHost.COUNTS.any(func(f: StringName) -> bool: return match_host.ps[seat].get(f) != 0)

## A bot in the lobby's list for exactly this seat.
func _sit_bot(seat: int) -> NetPerson:
	var bot := room.enter_bot(seat / NetRoom.SIDE, true)
	if bot != null:
		bot.seat = seat
	return bot

# ---- From the lobby into a match, and back ----

static var _task: int = -1
static var _prepared: bool = false

## Reads the map, and what the bots know of it: together well over a second, once in the life of a program. Done `aside`, on another thread, nobody notices.
## Otherwise everybody would wait for it when the first match begins.
static func prepare(aside: bool = false) -> void:
	if _prepared or _task >= 0:
		return
	var read := func() -> void: BotMind.prepare(SlamMapData.load_map(NetModes.usual().map))
	if aside:
		_task = WorkerThreadPool.add_task(read)
	else:
		read.call()
		_prepared = true

## Waits until that is done, if it was begun. What it fills is for one thread at a time, so nobody touches a map before.
static func prepared() -> void:
	if _task >= 0:
		WorkerThreadPool.wait_for_task_completion(_task)
		_task = -1
		_prepared = true

## Begins a series, or the one game there is.
func _play() -> void:
	if phase != LOBBY:
		return
	room.plan()
	_next_game()

## Loads the next game and waits for everybody to have the map.
func _next_game() -> void:
	room.take_ends()
	if room.setup.bots:
		var here := room.bots().size()
		for i in SlamK.SEATS:
			var team := 0 if room.count(0) <= room.count(1) else 1
			if here < most_bots and room.enter_bot(team, true) != null:
				here += 1
	prepared()
	map = SlamMapData.load_map(room.setup.map)
	match_host = MatchHost.new(map)
	run += 1
	_clear_seats()
	_gone.clear()
	for p in room.seated():
		p.ready = false
		_seat(p, false)
		p.there = p.bot
	phase = LOADING
	_until = Time.get_ticks_msec() + load_ms
	_tell_lobby()
	for l: Link in _links.values():
		if l.person != null:
			_send_loading(l)
	noted.emit("Game %d of %d: %s, %d people and %d bots" % [room.game + 1, room.modes.size(), NetModes.NAMES[room.mode()], room.folk().size(), room.bots().size()])

func _send_loading(l: Link) -> void:
	if _changed:
		_tell_lobby()
	l.talk({ "t": "load", "run": run, "map": room.setup.map, "mode": room.mode(), "limit": room.limit(), "minutes": room.minutes(), "ff": room.setup.ff, "game": room.game, "seat": l.person.seat, "team": l.person.team })

## Puts somebody into their seat of the match.
func _seat(p: NetPerson, late: bool) -> void:
	var stand_in_lives := false
	if _who[p.seat] != null:
		if late:
			_keep(_who[p.seat])
			stand_in_lives = match_host.ps[p.seat].alive == 1
		match_host.stand(p.seat)
	_who[p.seat] = p
	_seqs[p.seat] = 0
	_minds[p.seat] = BotMind.make(room.setup.skill, p.seat, map) if p.bot else null
	match_host.sit(p.seat, p.team, MatchLoad.of(p.gun), late)
	_tell_line(p)
	for g in _gone:
		if late and g.row.id == p.id:
			_gone.erase(g)
			_resume(p, g, stand_in_lives)
			return

func _resume(p: NetPerson, gone: Gone, stand_in_lives: bool) -> void:
	# A life is given out when a round begins. Whoever went in this one has theirs if they had not lost it. If it has begun without them, it went to the bot in their place, and they
	# have what that one left of it. In Control one comes back several times in a round, so there a living bot is as good as having lived oneself.
	var lives := stand_in_lives
	if gone.round == match_host.m.round:
		lives = gone.alive or (stand_in_lives and room.mode() != SlamK.M_FUSE)
	match_host.resume(p.seat, gone.row, lives)

func _loaded(p: NetPerson) -> void:
	if p.there or (phase != LOADING and phase != MATCH):
		return
	if phase == MATCH:
		# A seat they have sat in since the beginning is theirs already.
		if _who[p.seat] != p:
			_seat(p, true)
		_line_of(p).talk({ "t": "began", "run": run })
	p.there = true

func _begin() -> void:
	var seconds := room.minutes() * 60.0 if room.minutes() > 0 else 3600.0
	match_host.start(room.mode(), room.limit(), seconds, (randi() & 0x3FFFFFFF) * 2 + room.attack(), room.setup.ff)
	phase = MATCH
	_tell_lobby()
	for l: Link in _links.values():
		if l.person != null and l.person.there:
			l.talk({ "t": "began", "run": run })

## Nobody but the one at this computer is in the room, and they look at the pause menu: then the match waits for them. It goes on by itself when somebody else comes in.
## Whoever plays alone on a server somewhere else cannot stop it.
func _stands() -> bool:
	if phase != MATCH or room.folk().size() != 1:
		return false
	return _links.values().any(func(l: Link) -> bool: return l.pipe == null and l.pauses and l.person != null)

func _play_step() -> void:
	var events := _tick_match()
	for l: Link in _links.values():
		if l.person != null and l.person.there and not (l.pipe != null and l.pipe.full(l.peer)):
			var bytes := PackedByteArray([NEWS, run & 255])
			bytes.append_array(match_host.news(l.person.seat))
			l.send(bytes, NetPipe.NEWEST)
	# The picture of the last step goes first, then the word that it is over.
	if phase == MATCH and events.any(func(e: SlamEvent) -> bool: return e.kind == SlamK.E_OVER):
		_finish()

func _tick_match() -> Array[SlamEvent]:
	for seat in SlamK.SEATS:
		if _minds[seat] == null:
			continue
		var c: SlamCmd = _minds[seat].think(match_host)
		_seqs[seat] += 1
		c.seq = _seqs[seat]
		if c.view <= 0.0:
			c.view = match_host.m.tick
		var one: Array[SlamCmd] = [c]
		match_host.input(seat, one)
	match_host.tick()
	return match_host.events

func _line_in_table(p: NetPerson, left: bool) -> Dictionary:
	var s: SlamPlayer = match_host.ps[p.seat]
	return { "id": p.id, "seat": p.seat, "team": p.team, "name": p.name, "bot": p.bot, "left": left, "kills": s.kills, "deaths": s.deaths, "assists": s.assists, "score": s.score, "damage": s.damage, "obj_a": s.obj_a, "obj_b": s.obj_b }

func _finish() -> void:
	var m: SlamMatch = match_host.m
	var table: Array[Dictionary] = []
	for seat in SlamK.SEATS:
		var p := _who[seat]
		# The bot whose place belongs to somebody who still loads has stood in to the end.
		var out := p != null and room.at(seat) != p
		if p != null and (not out or _did_something(seat)):
			table.append(_line_in_table(p, out))
	for g in _gone:
		table.append(g.row)
	room.won(m.winner)
	finished += 1
	last_result = { "winner": m.winner, "score": [m.score_a, m.score_b], "players": table, "series": { "wins": Array(room.wins), "next": room.next() } }
	phase = RESULTS
	_until = Time.get_ticks_msec() + shown_ms
	for p in room.folk():
		p.ready = false
	_tell_lobby()
	for l: Link in _links.values():
		if l.person != null:
			l.talk({ "t": "over", "result": last_result })
	noted.emit("%s %d:%d %s, games %d:%d" % [room.team_names[0], m.score_a, m.score_b, room.team_names[1], room.wins[0], room.wins[1]])

## Back to the lobby, with everybody who is still here.
func _home() -> void:
	match_host = null
	_clear_seats()
	phase = LOBBY
	for p: NetPerson in room.people.values():
		p.there = p.bot
	room.home()
	_changed = true

# ---- Time ----

func _tell_lobby() -> void:
	_changed = false
	var state := room.state(PHASES[phase])
	for l: Link in _links.values():
		if l.person != null:
			l.talk({ "t": "lobby", "lobby": state })

## One sixtieth of a second.
func step() -> void:
	poll()
	var now := Time.get_ticks_msec()
	_look_after(now)
	var folk := room.folk()
	if _stands() != _still:
		_still = not _still
		for l: Link in _links.values():
			if l.person != null:
				l.talk({ "t": "still", "on": _still })
	match phase:
		LOBBY:
			if starts == "auto" or (not folk.is_empty() and ((starts == "one" and folk.any(_is_ready)) or (starts == "all" and folk.all(_is_ready)))):
				_play()
		LOADING:
			if now > _until or folk.all(func(p: NetPerson) -> bool: return p.there):
				_begin()
		MATCH:
			if not _still:
				_play_step()
		RESULTS:
			_play_step()
			if now > _until or folk.all(func(p: NetPerson) -> bool: return p.ready or not p.there):
				if room.next() >= 0:
					_next_game()
				else:
					_home()
	if _changed:
		_tell_lobby()
	for p in _pipes:
		p.flush()

static func _is_ready(p: NetPerson) -> bool:
	return p.ready

## Pings, and whoever has gone without a word.
func _look_after(now: int) -> void:
	# While this computer itself was held up nobody could have been heard, so that time is no silence of theirs.
	var gap := now - _looked
	_looked = now
	if gap > HELD_UP:
		for l: Link in _links.values():
			l.heard = mini(now, l.heard + gap)
			l.asked += gap
	for l: Link in _links.values():
		if l.closing:
			if now > l.closing:
				_lose(l)
		elif l.pipe == null:
			continue
		elif l.person == null:
			if not l.hello.is_empty():
				_hello(l, l.hello)
			elif now - l.since > HELLO_MS:
				_lose(l)
		elif now - l.heard > (loading_ms if match_host != null and not l.person.there else silent_ms):
			_lose(l, "not a word for %.1f s" % ((now - l.heard) / 1000.0))
	if now - _pinged < 1000:
		return
	_pinged = now
	var bytes := PackedByteArray([PING, 0, 0, 0, 0])
	bytes.encode_u32(1, now & 0xFFFFFFFF)
	var pings: Dictionary[int, int] = {}
	for p in room.folk():
		pings[p.id] = p.ping
	for l: Link in _links.values():
		if l.person != null and not l.closing:
			if l.pipe != null:
				l.send(bytes, NetPipe.ANY)
			l.talk({ "t": "pings", "ms": pings })
