class_name SlamFoundryPlay
extends RefCounted
## Four against four on Foundry with made-up commands, for tests that play whole matches: a match as the host holds it, and eight seats that walk, shoot and press the button as the test tells them.
## Seats 0 to 3 are team 0. Nobody is ever put anywhere: they walk from where the rules let them come back, by their own legs.

const K := preload("res://sim/k.gd")
## How wide a square of the paths is.
const CELL: float = 0.5

var map: SlamMapData
var w: SlamWorld
var m: SlamMatch = SlamMatch.new()
var ps: Array[SlamPlayer] = []
var past: Array[SlamPose] = []
var pr: Array[SlamProj] = []
var keys: PackedInt32Array = PackedInt32Array([0, 0, 0, 0, 0, 0, 0, 0])
var log: SlamLog = SlamLog.new()

## What each seat is told: where to go, whether to shoot whom it sees, whether to hold the button once it is there, whether to throw.
var goal: Array[Vector3] = []
var shoots: Array[bool] = []
var uses: Array[bool] = []
var throws: Array[bool] = []

## Called before and after each step, when somebody wants to write down what happens (steps_ask.gd): with the match, the commands, and whether it is over.
static var watcher: Callable

## What went wrong, in words.
var wrong: Array[String] = []
## How often each kind of event came, and the events of each kind that the tests read.
var told: Dictionary[int, int] = {}
var ended: Array[String] = []
var falls: int = 0
var spawns: int = 0
## What the steps took, in microseconds.
var took: PackedInt32Array = []
## And what of that `tick` took.
var took_tick: PackedInt32Array = []

var _nx: int
var _nz: int
## The height of the floor one can reach in each square, or NAN.
static var _land: PackedFloat64Array = []
static var _flows: Dictionary[int, PackedInt32Array] = {}
var _target: Array[int] = []
var _still: PackedInt32Array = PackedInt32Array([0, 0, 0, 0, 0, 0, 0, 0])
var _was: Array[Vector3] = []

func _init(mode: int, limit: int, minutes: float, guns: Array[int] = [K.RIPSAW, K.RIPSAW, K.HORNET, K.RIPSAW]) -> void:
	map = SlamMapData.load_map("foundry")
	w = map.world
	m.mode = mode
	m.limit = limit
	m.clock = minutes * 60.0
	m.seed = 7
	for i in K.SEATS:
		var p := SlamPlayer.new()
		p.active = 1
		p.team = 0 if i < 4 else 1
		p.main = guns[i % 4]
		p.second = K.SIDEARM
		p.lethal = K.FRAG
		p.nades_of = 1
		p.tac = K.STUN
		p.tacs_of = 1
		ps.append(p)
		goal.append(Vector3.ZERO)
		shoots.append(false)
		uses.append(false)
		throws.append(false)
		_target.append(-1)
		_was.append(Vector3.ZERO)
	for _n in K.PAST * K.SEATS:
		past.append(SlamPose.new())
	for _n in K.NADES:
		pr.append(SlamProj.new())
	_nx = int(map.bounds.size.x / CELL) + 1
	_nz = int(map.bounds.size.y / CELL) + 1
	Slam.start(m, ps, pr, map.spots, w, log)
	_listen()
	if _land.is_empty():
		_explore()

func spot(kind: int, nth: int) -> SlamSpot:
	return map.spots[SlamModes.find(map.spots, kind, nth)]

func at_spot(kind: int, nth: int) -> Vector3:
	var q := spot(kind, nth)
	return Vector3(q.x, q.y, q.z)

## Tells all four of a side.
func side(team: int, to: Vector3, shoot: bool, use: bool = false, throw: bool = false) -> void:
	for i in range(team * 4, team * 4 + 4):
		goal[i] = to
		shoots[i] = shoot
		uses[i] = use
		throws[i] = throw

func standing(team: int) -> int:
	var n := 0
	for i in range(team * 4, team * 4 + 4):
		n += ps[i].alive
	return n

func count(kind: int) -> int:
	return told.get(kind, 0)

## One step of the match, as the host does it: eight commands, then the match.
func step() -> void:
	var cmds: Array[SlamCmd] = []
	for i in K.SEATS:
		cmds.append(_think(i))
	if watcher.is_valid():
		watcher.call(self, cmds, false)
	log.clear()
	var began := Time.get_ticks_usec()
	for i in K.SEATS:
		Slam.drive(m, ps, past, pr, w, cmds[i], i, log)
	for i in K.SEATS:
		keys[i] = cmds[i].keys
	var half := Time.get_ticks_usec()
	Slam.tick(m, ps, past, pr, keys, map.spots, w, log)
	var now := Time.get_ticks_usec()
	took.append(now - began)
	took_tick.append(now - half)
	if watcher.is_valid():
		watcher.call(self, cmds, true)
	_listen()
	if m.tick % 10 == 0:
		for i in K.SEATS:
			var p := ps[i]
			if p.alive == 1 and not SlamWorld.fits(w, p.x, p.y + 0.01, p.z, p.height):
				wrong.append("seat %d is in a wall at %.2f %.2f %.2f in step %d" % [i, p.x, p.y, p.z, m.tick])
			if p.alive == 1 and p.y < -0.05:
				wrong.append("seat %d is under the floor at %.2f %.2f %.2f in step %d" % [i, p.x, p.y, p.z, m.tick])

func _listen() -> void:
	for e in log.list:
		told[e.kind] = told.get(e.kind, 0) + 1
		if e.kind == K.E_SPAWN:
			spawns += 1
			if not SlamWorld.fits(w, e.x, e.y, e.z, 1.8):
				wrong.append("seat %d comes back in a wall at %.2f %.2f %.2f" % [e.a, e.x, e.y, e.z])
			if SlamWorld.cast(w, e.x, e.y + 0.5, e.z, 0.0, -1.0, 0.0, 1.0, K.CLIP).hit == 0:
				wrong.append("seat %d comes back over nothing at %.2f %.2f %.2f" % [e.a, e.x, e.y, e.z])
		elif e.kind == K.E_KILL and e.v == K.HOW_FALL:
			wrong.append("seat %d has left the map at %.2f %.2f %.2f" % [e.b, e.x, e.y, e.z])
		elif e.kind == K.E_SCORE:
			ended.append("%d:%d" % [e.a, e.v])

## How long the steps took on average, one in a hundred at least, and the longest: in milliseconds.
func times() -> String:
	var all := took.duplicate()
	all.sort()
	var sum := 0
	var slow := 0
	for t in all:
		sum += t
		slow += 1 if t > 16000 else 0
	return "%d steps: %.2f ms on average, one in a hundred over %.2f ms, %d of them over 16 ms, the longest %.2f ms" % [all.size(), sum / 1000.0 / all.size(), all[all.size() * 99 / 100] / 1000.0, slow, all[-1] / 1000.0]

# ---- What the seats do ----

func _think(i: int) -> SlamCmd:
	var p := ps[i]
	var c := SlamCmd.new()
	c.seq = m.tick
	c.yaw = p.yaw
	c.view = float(m.tick)
	if p.alive == 0:
		return c
	if shoots[i]:
		if (m.tick + i) % 6 == 0 or _target[i] >= 0 and ps[_target[i]].alive == 0:
			_target[i] = _look(i)
		if _target[i] >= 0:
			var o := ps[_target[i]]
			var eye := p.eye()
			var dx := o.x - eye.x
			var dz := o.z - eye.z
			c.yaw = atan2(-dx, -dz) - p.kick_y
			c.pitch = atan2(o.y + o.height * 0.7 - eye.y, len2(dx, dz)) - p.kick_p
			c.keys = K.ADS
			if p.ammo() == 0:
				c.keys |= K.RELOAD if m.tick % 2 == 0 else 0
			elif p.ads > 0.9 or len2(dx, dz) < 6.0:
				c.keys |= K.FIRE
			if throws[i] and p.nades > 0 and len2(dx, dz) > 10.0:
				c.keys = K.NADE
				c.pitch += 0.2
			return c
	var dx := goal[i].x - p.x
	var dz := goal[i].z - p.z
	# A place of one's own around the middle of it, so four do not stand in each other.
	if len2(dx, dz) < 1.0 and absf(goal[i].y - p.y) < 1.0:
		c.yaw = p.yaw + 0.02
		if uses[i]:
			c.keys = K.USE
		elif p.ammo() < 10:
			c.keys = K.RELOAD
		return c
	var to := _way(p, goal[i])
	c.yaw = atan2(-(to.x - p.x), -(to.y - p.z))
	c.my = 1.0
	c.keys = K.SPRINT
	# Whoever gets no further tries it with a jump, and a step to the side.
	_still[i] = _still[i] + 1 if len2(p.x - _was[i].x, p.z - _was[i].z) < 0.02 else 0
	_was[i] = Vector3(p.x, p.y, p.z)
	if _still[i] > 20:
		c.mx = 1.0 if (_still[i] / 20) % 2 == 0 else -1.0
		c.keys = K.JUMP if _still[i] % 15 == 0 else 0
	return c

static func len2(x: float, z: float) -> float:
	return sqrt(x * x + z * z)

## The nearest enemy this seat can see, or -1.
func _look(i: int) -> int:
	var p := ps[i]
	var eye := p.eye()
	var best := 1000.0
	var who := -1
	for j in K.SEATS:
		var o := ps[j]
		if o.alive == 0 or o.active == 0 or o.team == p.team:
			continue
		var d := len2(o.x - p.x, o.z - p.z)
		if d < best and SlamWorld.sees(w, eye.x, eye.y, eye.z, o.x, o.y + o.height * 0.7, o.z):
			best = d
			who = j
	return who

# ---- Paths ----

func _cell(x: float, z: float) -> int:
	return clampi(roundi((z - map.bounds.position.y) / CELL), 0, _nz - 1) * _nx + clampi(roundi((x - map.bounds.position.x) / CELL), 0, _nx - 1)

func _mid(cell: int) -> Vector2:
	return Vector2(map.bounds.position.x + (cell % _nx) * CELL, map.bounds.position.y + (cell / _nx) * CELL)

## The floor one steps on at (x, z) coming from height `y`, or NAN where nobody can stand.
func _floor_at(x: float, z: float, y: float) -> float:
	var top := -INF
	for n in w.near(x, z):
		var b := w.solid(n)
		if b.flags & K.SHOT or not SlamWorld.over(b, x, z):
			continue
		var t := SlamWorld.top_at(b, x, z)
		if t <= y + 0.45 and t > top:
			top = t
	return top if absf(top - y) <= 0.45 and SlamWorld.fits(w, x, top + 0.01, z, 1.8) else NAN

const AROUND: Array[Vector2i] = [Vector2i(1, 0), Vector2i(-1, 0), Vector2i(0, 1), Vector2i(0, -1)]

## Walks all over the map once, from the first place to come back.
func _explore() -> void:
	_land.resize(_nx * _nz)
	_land.fill(NAN)
	var q := spot(K.S_SPAWN, 0)
	var open: Array[int] = [_cell(q.x, q.z)]
	_land[open[0]] = q.y
	while not open.is_empty():
		var next: Array[int] = []
		for c in open:
			for d in AROUND:
				var x := c % _nx + d.x
				var z := c / _nx + d.y
				var n := z * _nx + x
				if x < 0 or z < 0 or x >= _nx or z >= _nz or not is_nan(_land[n]):
					continue
				var mid := _mid(n)
				var y := _floor_at(mid.x, mid.y, _land[c])
				if not is_nan(y):
					_land[n] = y
					next.append(n)
		open = next

## From every square, the next one on the shortest way to `to`.
func _flow(to: Vector3) -> PackedInt32Array:
	var end := _cell(to.x, to.z)
	# The middle of a place may have something standing on it: then the nearest square beside it.
	if is_nan(_land[end]):
		var best := INF
		for c in _land.size():
			if not is_nan(_land[c]):
				var d := _mid(c).distance_to(Vector2(to.x, to.z)) + absf(_land[c] - to.y) * 2.0
				if d < best:
					best = d
					end = c
	if _flows.has(end):
		return _flows[end]
	var flow := PackedInt32Array()
	flow.resize(_land.size())
	flow.fill(-1)
	flow[end] = end
	var open: Array[int] = [end]
	while not open.is_empty():
		var next: Array[int] = []
		for c in open:
			for d in AROUND:
				var x := c % _nx + d.x
				var z := c / _nx + d.y
				var n := z * _nx + x
				if x < 0 or z < 0 or x >= _nx or z >= _nz or flow[n] >= 0 or is_nan(_land[n]) or absf(_land[n] - _land[c]) > 0.45:
					continue
				flow[n] = c
				next.append(n)
		open = next
	_flows[end] = flow
	return flow

func _way(p: SlamPlayer, to: Vector3) -> Vector2:
	var flow := _flow(to)
	var c := _cell(p.x, p.z)
	if flow[c] < 0:
		# Pushed off the paths: back to the nearest square of them.
		var best := INF
		var at := c
		for d in range(-3, 4):
			for e in range(-3, 4):
				var n := c + d + e * _nx
				if n >= 0 and n < flow.size() and flow[n] >= 0:
					var far := _mid(n).distance_to(Vector2(p.x, p.z)) + absf(_land[n] - p.y)
					if far < best:
						best = far
						at = n
		return _mid(at)
	return _mid(flow[flow[c]])
