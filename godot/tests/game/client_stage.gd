class_name ClientStage
extends RefCounted
## A server's match and one client of it, for the tests of `game/`, with a line between them that is as long and as bad as one likes. Time is made up, so a test says the same
## thing on a busy machine and on a quiet one.

## Who is at the keys: does what `plan` says for each step, and looks where it says.
class Fingers:
	extends RefCounted
	var yaw: float = 0.0
	var pitch: float = 0.0
	var body: SlamPlayer
	## func(n: int, body: SlamPlayer, c: SlamCmd) -> void, where `n` counts the steps from 0.
	var plan: Callable
	var n: int = 0
	func sample(_view: MatchView) -> SlamCmd:
		var c := SlamCmd.new()
		c.yaw = yaw
		c.pitch = pitch
		if plan.is_valid():
			plan.call(n, body, c)
		n += 1
		yaw = c.yaw
		pitch = c.pitch
		return c
	func face(y: float, p: float) -> void:
		yaw = y
		pitch = p

var map: SlamMapData
var host: MatchHost
var view := MatchView.new()
var client: ClientMatch
var hands := Fingers.new()
var me: int = 0
var now: float = 0.0
## Frames a second of the client, and the line: ms one way, how much that wavers, and how many of a hundred packets are lost.
var fps: float = 144.0
var delay: float = 0.0
var jitter: float = 0.0
var loss: float = 0.0
## Nothing gets through.
var cut: bool = false
## Everything that was told, as [time, event], and where the client and the server had me after each move.
var told: Array[Array] = []
var mine: Dictionary[int, Vector3] = {}
var theirs: Dictionary[int, Vector3] = {}
## Called before each step of the server.
var on_server: Callable
## Called after each frame of the client.
var on_frame: Callable

var _up: Array[Array] = []
var _down: Array[Array] = []
var _dice := RandomNumberGenerator.new()
var _due: float = 0.0

func _init(on: SlamMapData, seat: int = 0) -> void:
	map = on
	me = seat
	_dice.seed = 11
	host = MatchHost.new(map)

func begin(mode: int, limit: int = 250, seed: int = 7) -> void:
	host.start(mode, limit, 600.0, seed, true)
	view.map = map
	view.me = me
	view.eyes = me
	client = ClientMatch.new(view, map, me, hands, func(bytes: PackedByteArray) -> void: _put(_up, bytes))
	view.happened.connect(func(e: SlamEvent) -> void: told.append([now, e.clone()]))
	client.on_step = func(seq: int) -> void: mine[seq] = Vector3(client.own.x, client.own.y, client.own.z)
	host.line(me, int(delay * 2.0))

func _put(line: Array[Array], bytes: PackedByteArray) -> void:
	if cut or _dice.randf() * 100.0 < loss:
		return
	line.append([now + (delay + _dice.randf_range(-jitter, jitter)) / 1000.0, bytes])

func _came(line: Array[Array]) -> Array[PackedByteArray]:
	var out: Array[PackedByteArray] = []
	var i := 0
	while i < line.size():
		if line[i][0] <= now:
			out.append(line[i][1])
			line.remove_at(i)
		else:
			i += 1
	return out

func _serve() -> void:
	for bytes in _came(_up):
		host.input(me, MatchWire.read_commands(bytes))
	if on_server.is_valid():
		on_server.call()
	host.tick()
	var s := host.seats[me]
	var p := s.real if s.ahead else host.ps[me]
	if p.alive:
		theirs[s.last.seq] = Vector3(p.x, p.y, p.z)
	_put(_down, host.news(me))

func run(seconds: float) -> void:
	var end := now + seconds
	while now < end:
		var dt := 1.0 / fps
		now += dt
		while _due <= now:
			_serve()
			_due += SlamK.DT
		for bytes in _came(_down):
			client.hear(bytes, now)
		client.frame(now, dt)
		if on_frame.is_valid():
			on_frame.call()

## Until the round has begun for both of them.
func live() -> void:
	while host.m.phase != 1 or client.last == null or client.last.m.phase != 1:
		run(0.1)
	run(0.5)

func count(kind: int, by: int = -1) -> int:
	return told.filter(func(t: Array) -> bool: return t[1].kind == kind and (by < 0 or t[1].a == by)).size()

func close() -> void:
	client.close()
	hands.plan = Callable()
	on_server = Callable()
	on_frame = Callable()
	for c in view.happened.get_connections():
		view.happened.disconnect(c.callable)
