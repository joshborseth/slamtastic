class_name NetStage
extends RefCounted
## A server and its clients in one process, for the tests of `net/`: each of them is a `Net` of its own, as the autoload is one, and they talk over real sockets on the loopback address.

const NET := preload("res://net/net.gd")

## One player: a `Net`, what it has heard, and somebody at the keys who walks straight on.
class Player:
	extends RefCounted
	var net: NET
	var name: String
	var infos: Array[Dictionary] = []
	var began: int = 0
	var results: Array[Dictionary] = []
	var lefts: PackedStringArray = []
	var lines: Array[Array] = []
	var phases: PackedStringArray = []
	var news: int = 0
	var last: MatchSnapshot
	var bad: int = 0
	## Numbers of everything heard in the match, to see that nothing is missing or comes twice.
	var heard: int = 0
	var kinds: Dictionary[int, int] = {}
	## Only what happened in this step of the match or later is counted in `kinds`.
	var since: int = 0
	## Calls `loaded` by itself, and plays.
	var loads: bool = true
	var plays: bool = true
	var _seq: int = 0
	var _sent: Array[SlamCmd] = []

	func _init(as_: String) -> void:
		name = as_
		net = NET.new()
		net.key = "the key of %s, whoever that is" % as_
		# The first test runs while the tree is still being put up.
		(Engine.get_main_loop() as SceneTree).root.add_child.call_deferred(net)
		net.match_loading.connect(func(info: Dictionary) -> void:
			infos.append(info)
			last = null
			if loads:
				net.loaded())
		net.match_began.connect(func() -> void: began += 1)
		net.match_over.connect(func(r: Dictionary) -> void: results.append(r))
		net.left.connect(func(why: String) -> void: lefts.append(why))
		net.said.connect(func(who: String, text: String) -> void: lines.append([who, text]))
		net.lobby_changed.connect(func() -> void: phases.append(net.lobby.get("phase", "")))
		net.snapshot.connect(_on_snapshot)

	func _on_snapshot(bytes: PackedByteArray) -> void:
		news += 1
		var s := MatchWire.read_snapshot(bytes)
		if s == null or s.seat != me().seat:
			bad += 1
			return
		last = s
		for i in range(s.fresh(heard), s.events.size()):
			if s.ticks[i] >= since:
				kinds[s.events[i].kind] = kinds.get(s.events[i].kind, 0) + 1
		heard = s.last(heard)

	func play() -> void:
		if not plays or last == null:
			return
		_seq += 1
		var c := SlamCmd.new()
		c.seq = _seq
		c.my = 1.0
		c.view = last.tick
		c.late = heard
		_sent.append(c)
		if _sent.size() > MatchWire.REPEAT:
			_sent.pop_front()
		net.send_commands(MatchWire.pack_commands(_sent))

	func me() -> Dictionary:
		for p: Dictionary in net.lobby.get("people", []):
			if p.id == net.my_id:
				return p
		return {}

	func phase() -> String:
		return net.lobby.get("phase", "")

var players: Array[Player] = []
var host: Player
var port: int = 0
var web: bool = false
var _was_ticks: int

static func tree() -> SceneTree:
	return Engine.get_main_loop()

func _init() -> void:
	# A match goes on faster than the clock: everything in it counts steps.
	_was_ticks = Engine.physics_ticks_per_second
	Engine.physics_ticks_per_second = 240

func player(name: String) -> Player:
	var p := Player.new(name)
	players.append(p)
	return p

## A port that is probably free. Above 32768 the system gives them to whoever connects to somebody, so now and then one of those is taken for TCP and not for UDP.
static func a_port() -> int:
	return randi_range(12000, 32000)

## Somebody hosts, on whichever port is free, for both kinds of line.
func open(name: String = "Ada") -> Player:
	host = player(name)
	for i in 20:
		port = NetStage.a_port()
		if host.net.host(port, name) == OK and host.net._server._pipes.size() == 2:
			break
	host.net._server.shown_ms = 2000
	return host

func join(name: String) -> Player:
	var p := player(name)
	p.net.join(("ws://127.0.0.1:%d" if web else "127.0.0.1:%d") % port, name)
	return p

## Somebody hosts, and these are in.
func gather(names: Array) -> void:
	open(names[0])
	for n: String in names.slice(1):
		join(n)
	await until(func() -> bool: return players.all(func(p: Player) -> bool: return p.net.lobby.get("people", []).size() == names.size()))

func server() -> NetServer:
	return host.net._server

func frames(n: int) -> void:
	for i in n:
		for p in players:
			p.play()
		await tree().physics_frame

## Goes on until this is so, or for so many seconds. Says whether it came true.
func until(what: Callable, seconds: float = 15.0) -> bool:
	var end := Time.get_ticks_msec() + int(seconds * 1000.0)
	while not what.call():
		if Time.get_ticks_msec() > end:
			return false
		await frames(1)
	return true

func all_in(phase: String, seconds: float = 15.0) -> bool:
	return await until(func() -> bool: return players.all(func(p: Player) -> bool: return p.phase() == phase), seconds)

## Lets the match that is on run out with this score.
func run_out(a: int, b: int) -> bool:
	if not await until(func() -> bool: return server().match_host != null and server().match_host.m.phase == 1, 30.0):
		return false
	var h := server().match_host
	# The clock of Hardpoint stands while one side has the hill to itself, and in Control there is more time while somebody is at a zone. So a match that only has to run out went on
	# whenever a bot stood in the right place, and the side that was behind could still win it. Nobody stands in a place that is not there.
	for s in h.spots:
		if s.kind == SlamK.S_HILL or s.kind == SlamK.S_CONTROL:
			s.y -= 1000.0
	h.carry(a, b, 0.0)
	h.m.clock = 0.05
	return await until(func() -> bool: return server().phase == NetServer.RESULTS, 20.0)

func close() -> void:
	for p in players:
		p.net.leave()
	for p in players:
		p.net.queue_free()
	players.clear()
	Engine.physics_ticks_per_second = _was_ticks
	await tree().process_frame
