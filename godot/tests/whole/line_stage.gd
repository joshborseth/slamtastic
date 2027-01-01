class_name LineStage
extends RefCounted
## Several clients of one match, each with a line of its own, in made-up time: what ClientStage has for one. So two can face each other, each as their own screen shows it.

var map: SlamMapData
var host: MatchHost
var now: float = 0.0
var fps: float = 120.0
var ends: Array[End] = []
var _due: float = 0.0
## Called before and after each step of the server.
var before: Callable
var after: Callable

class End:
	extends RefCounted
	var seat: int
	var view := MatchView.new()
	var client: ClientMatch
	var hands := ClientStage.Fingers.new()
	## There and back, in ms, and how much each way wavers, and how many of a hundred are lost.
	var trip: float
	var jitter: float = 0.0
	var loss: float = 0.0
	var up: Array[Array] = []
	var down: Array[Array] = []
	var dice := RandomNumberGenerator.new()
	## [time, event]
	var told: Array[Array] = []

func _init(on: SlamMapData, mode: int, guns: Dictionary[int, int], trips: Dictionary[int, float], seed: int = 8, ff: bool = true) -> void:
	map = on
	host = MatchHost.new(on)
	for seat: int in guns:
		host.sit(seat, seat / 4, MatchLoad.of(guns[seat]), false)
	host.start(mode, 200, 3000.0, seed, ff)
	for seat: int in trips:
		var e := End.new()
		e.seat = seat
		e.trip = trips[seat]
		e.dice.seed = 77 + seat
		e.view.map = on
		e.view.me = seat
		e.view.eyes = seat
		e.client = ClientMatch.new(e.view, on, seat, e.hands, func(bytes: PackedByteArray) -> void: _put(e, e.up, bytes))
		e.view.happened.connect(func(x: SlamEvent) -> void: e.told.append([now, x.clone()]))
		host.line(seat, int(e.trip))
		ends.append(e)

func _put(e: End, line: Array[Array], bytes: PackedByteArray) -> void:
	if e.dice.randf() * 100.0 < e.loss:
		return
	line.append([now + (e.trip / 2.0 + e.dice.randf_range(-e.jitter, e.jitter)) / 1000.0, bytes])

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

func run(seconds: float) -> void:
	var end := now + seconds
	while now < end:
		now += 1.0 / fps
		while _due <= now:
			for e in ends:
				for bytes in _came(e.up):
					host.input(e.seat, MatchWire.read_commands(bytes))
			if before.is_valid():
				before.call()
			host.tick()
			if after.is_valid():
				after.call()
			for e in ends:
				_put(e, e.down, host.news(e.seat))
			_due += SlamK.DT
		for e in ends:
			for bytes in _came(e.down):
				e.client.hear(bytes, now)
			e.client.frame(now, 1.0 / fps)

func live() -> void:
	while host.m.phase != 1:
		run(0.1)
	run(1.0)

func close() -> void:
	for e in ends:
		e.client.close()
		e.hands.plan = Callable()
		for c in e.view.happened.get_connections():
			e.view.happened.disconnect(c.callable)
	before = Callable()
	after = Callable()

## Turns the keys of somebody to a place as their own screen has it, with the kick of their gun taken off.
static func look(e: End, c: SlamCmd, at: Vector3) -> void:
	var p := e.client.own
	var d := at - Vector3(p.x, p.y + p.height - SlamK.EYE, p.z)
	c.yaw = atan2(-d.x, -d.z) - p.kick_y
	c.pitch = atan2(d.y, SlamK.len2(d.x, d.z)) - p.kick_p

## Open ground of 140 by 140 metres, with one spawn for each side and what else is asked for.
static func field(walls: Array, za: float, zb: float) -> SlamMapData:
	var out := SlamMapData.new()
	out.id = "field"
	var all: Array[SlamBrush] = []
	for w: Array in [[-70.0, -1.0, -70.0, 70.0, 0.0, 70.0]] + walls:
		var b := SlamBrush.new()
		b.x0 = w[0]; b.y0 = w[1]; b.z0 = w[2]; b.x1 = w[3]; b.y1 = w[4]; b.z1 = w[5]
		b.cos = 1.0
		all.append(b)
	out.world = SlamWorld.pack(all, PackedFloat32Array(), { x0 = -70.0, z0 = -70.0, x1 = 70.0, z1 = 70.0 })
	for r: Array in [[SlamK.S_SPAWN, 0, 0.0, za, 0.0], [SlamK.S_SPAWN, 1, 0.0, zb, PI], [SlamK.S_HILL, 0, 65.0, 65.0, 0.0]]:
		var q := SlamSpot.new()
		q.kind = r[0]; q.team = r[1]; q.x = r[2]; q.z = r[3]; q.yaw = r[4]
		q.sx = 1.0; q.sy = 1.0; q.sz = 1.0
		out.spots.append(q)
	return out
