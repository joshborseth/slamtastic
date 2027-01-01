class_name BenchFight
extends RefCounted
## A fight for the benchmark, the same every time. It is played by the rules and the bots before anything is measured, and what one seat heard and did is kept: `news`, one
## for each step, and `moves`, the move of that seat for each step. Afterwards the client plays it back as if it came over a line, so a frame costs what it costs somebody
## who has joined a server: no bots and no rules for the others in it.
##
## Nothing is read from a file: a file with a fight in it would be wrong as soon as somebody changes a gun, and nobody would notice.
##
## The one whose eyes these are cannot be killed and the others are healed a little, or the picture would be of an empty hall. What everybody should see is put in by hand:
## a frag and a stun in front of the eyes, and the bomb.

const ME: int = 0
const NAMES: PackedStringArray = ["Bench", "Mara", "Dex", "Okoye", "Lena", "Rook", "Sable", "Finch"]
## The other side has no Verdict, for it would kill the one whose eyes these are with one round.
const GUNS: Array[int] = [SlamK.RIPSAW, SlamK.HORNET, SlamK.RIPSAW, SlamK.VERDICT, SlamK.HORNET, SlamK.RIPSAW, SlamK.RIPSAW, SlamK.RIPSAW]
const SEED: int = 20270
## Around the furnace: both sides see each other from the first step on.
const STANDS: Array[Vector3] = [Vector3(-9.5, 0, 6.8), Vector3(-7.6, 0, 4.7), Vector3(-10.5, 0, 3.0), Vector3(-6.0, 0, 7.4), Vector3(8.0, 0, 4.7), Vector3(9.4, 0, 7.0), Vector3(6.5, 0, 2.0), Vector3(3.0, 0, 7.2)]
## How often and how much of their health everybody gets back, so that they fall, but not all at once.
const HEAL: float = 30.0

var mode: int
var info: Dictionary
var people: Array[Dictionary] = []
var news: Array[PackedByteArray] = []
var moves: Array[SlamCmd] = []
## What happened, by kind, for the report.
var counts: Dictionary[int, int] = {}
## How long the rules and the bots took for one step, in ms: what whoever hosts pays on top, sixty times a second.
var rules_ms: float = 0.0
var bots_ms: float = 0.0
var news_ms: float = 0.0

var _host: MatchHost
var _minds: Array[Object] = []
var _bomb := Vector3.ZERO

## `seconds` of a fight in this mode.
func _init(map: SlamMapData, mode_: int, seconds: float) -> void:
	mode = mode_
	info = { "map": "foundry", "mode": mode, "limit": NetModes.LIMITS[mode], "minutes": NetModes.MINUTES[mode], "ff": true, "game": 0, "seat": ME, "team": 0 }
	_host = MatchHost.new(map)
	for i in SlamK.SEATS:
		people.append({ "id": i + 1, "name": NAMES[i], "team": i / 4, "seat": i, "ready": true, "gun": GUNS[i], "bot": i != ME, "host": i == ME, "ping": 0 })
		_minds.append(NetMinds.make(3, i, map))
		_host.sit(i, i / 4, MatchLoad.of(GUNS[i]), false)
	_host.start(mode, info.limit, maxf(60.0, info.minutes * 60.0), SEED, true)
	_host.m.phase_t = SlamK.DT
	for n in 4:
		_step(n, false)
	_place()
	var steps := ceili(seconds / SlamK.DT)
	if mode == SlamK.M_FUSE:
		_plant(seconds * 0.45)
	for n in steps:
		if mode != SlamK.M_FUSE:
			if n == int(steps * 0.25):
				_gift(SlamK.T_FRAG, 7.0)
			elif n == int(steps * 0.5):
				_gift(SlamK.T_STUN, 6.0)
			elif n == int(steps * 0.75):
				_gift(SlamK.T_FRAG, 9.0)
		_step(n, true)
	rules_ms /= steps
	bots_ms /= steps
	news_ms /= steps
	_host = null
	_minds.clear()

func _place() -> void:
	for i in SlamK.SEATS:
		var p := _host.ps[i]
		p.x = STANDS[i].x
		p.y = STANDS[i].y
		p.z = STANDS[i].z
		p.vx = 0.0
		p.vz = 0.0
		p.yaw = -PI / 2.0 if i < 4 else PI / 2.0

## The bomb lies in the hall and goes off after so many seconds.
func _plant(left: float) -> void:
	var m := _host.m
	_bomb = Vector3(5, 0.12, 4.2)
	m.thing = 3
	m.thing_by = 99
	m.thing_x = _bomb.x
	m.thing_y = _bomb.y
	m.thing_z = _bomb.z
	m.thing_t = left
	m.site = 0

## Something that goes off so many metres in front of the eyes.
func _gift(kind: int, far: float) -> void:
	var p := _host.ps[ME]
	for q in _host.pr:
		if q.on:
			continue
		q.copy_from(SlamProj.new())
		q.on = 1
		q.by = 4
		q.kind = kind
		q.t = 0.7
		var hit := SlamWorld.cast(_host.map.world, p.x, p.y + 1.5, p.z, -sin(p.yaw), 0.0, -cos(p.yaw), far, SlamK.CLIP)
		var on := maxf(0.5, (hit.t if hit.hit else far) - 0.5)
		q.x = p.x - sin(p.yaw) * on
		q.y = p.y + 1.5
		q.z = p.z - cos(p.yaw) * on
		return

func _step(n: int, keep: bool) -> void:
	var t0 := Time.get_ticks_usec()
	for i in SlamK.SEATS:
		var c: SlamCmd = _minds[i].call("think", _host)
		if c.view <= 0.0:
			c.view = _host.m.tick
		c.seq = _host.seats[i].last.seq + 1
		if i == ME:
			if mode == SlamK.M_FUSE:
				_watch(c)
			elif n % 90 == 80:
				c.keys |= SlamK.SWAP
			MatchWire.round_off(c)
			c.late = _host.seats[ME].told
			if keep:
				moves.append(c.clone())
		var one: Array[SlamCmd] = [c]
		_host.input(i, one)
		var p := _host.ps[i]
		if p.alive and i == ME:
			p.hp = maxf(p.hp, 100.0)
		elif p.alive:
			p.hp = minf(100.0, p.hp + HEAL * SlamK.DT)
	var t1 := Time.get_ticks_usec()
	_host.tick()
	var t2 := Time.get_ticks_usec()
	if not keep:
		return
	news.append(_host.news(ME))
	bots_ms += (t1 - t0) / 1000.0
	rules_ms += (t2 - t1) / 1000.0
	news_ms += (Time.get_ticks_usec() - t2) / 1000.0
	for e in _host.events:
		counts[e.kind] = counts.get(e.kind, 0) + 1

## Looks at the bomb and stays.
func _watch(c: SlamCmd) -> void:
	var p := _host.ps[ME]
	var to := _bomb + Vector3(0, 0.8, 0) - Vector3(p.x, p.y + 1.65, p.z)
	c.yaw = atan2(-to.x, -to.z)
	c.pitch = atan2(to.y, Vector2(to.x, to.z).length())
	c.keys = 0
	c.mx = 0.0
	c.my = 0.0

func lobby() -> Dictionary:
	return { "phase": "match", "setup": NetModes.usual(1), "series": { "wins": [0, 0], "game": 0, "modes": [mode] }, "people": people, "team_names": Array(NetModes.TEAMS) }

## The hands of the one who plays it back: move by move what was done then.
class Replay:
	extends RefCounted
	var body: SlamPlayer
	var _moves: Array[SlamCmd]
	# The first piece of news already has the first move in it.
	var _next: int = 1
	func _init(moves_: Array[SlamCmd]) -> void:
		_moves = moves_
	func sample(_view: MatchView) -> SlamCmd:
		var c := _moves[clampi(_next, 0, _moves.size() - 1)]
		_next += 1
		return c
