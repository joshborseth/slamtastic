class_name MatchReferee
extends RefCounted
## Looks on at a match as somebody with a notebook would, from the outside, and writes down whatever breaks the rules of the game as people know them.
## It counts for itself (scores, kills, rounds, lives, rounds of ammunition) and does not ask the rules what they think.
##
##     var r := MatchReferee.new(host)
##     after every `host.tick()`: r.look()
##     r.wrong                       # what was wrong, by kind: [how often, the first time]
##     r.seen                        # what there is to count
##
## Moves come late and in lumps over a real line, so between two looks somebody may have taken several steps: whatever is said of time is said over a stretch of it.

const K := preload("res://sim/k.gd")
const WHY_TIME: int = 4

var host: MatchHost
var wrong: Dictionary[String, Array] = {}
var seen: Dictionary[String, int] = {}
## Of everybody who came back while a round was on: [tick, seat, seconds until they fell or -1, metres to the nearest enemy, whether one had them in sight].
var lives: Array[Array] = []
## Of every kill: [tick, by, whom, how, metres].
var kills: Array[Array] = []
## How each round ended: [tick, who won, why, planted].
var rounds: Array[Array] = []

var _was: Array[SlamPlayer] = []
var _m: SlamMatch
var _score: Array[int] = [0, 0]
var _held: float = 0.0
var _holder: int = 3
var _shots: Array[PackedInt32Array] = []
var _deaths: PackedInt32Array = []
var _kills: PackedInt32Array = []
var _bursts: PackedInt32Array = []
var _lives: Array[int] = [K.LIVES, K.LIVES]
var _over: bool = false
var _planted: bool = false
var _still: PackedInt32Array = []
var _stood: Array[Vector3] = []
var _hill_time: Array[int] = [0, 0]

func _init(of: MatchHost) -> void:
	host = of
	for i in K.SEATS:
		_was.append(host.ps[i].clone())
		_shots.append(PackedInt32Array())
		_still.append(0)
		_stood.append(Vector3.ZERO)
	_deaths.resize(K.SEATS)
	_kills.resize(K.SEATS)
	_bursts.resize(K.SEATS)
	_m = host.m.clone()

func bad(what: String, more: String = "") -> void:
	if not wrong.has(what):
		wrong[what] = [0, "tick %d: %s" % [host.m.tick, more]]
	wrong[what][0] += 1

func add(what: String, n: int = 1) -> void:
	seen[what] = seen.get(what, 0) + n

## Once after every step.
func look() -> void:
	var m := host.m
	var ps := host.ps
	if _over:
		if m.score_a != _m.score_a or m.score_b != _m.score_b or m.winner != _m.winner:
			bad("the score changes after the end")
		for e in host.events:
			if e.kind == K.E_KILL or e.kind == K.E_SHOT or e.kind == K.E_HIT or e.kind == K.E_OVER:
				bad("something happens after the end", "kind %d by %d" % [e.kind, e.a])
		_keep()
		return
	_people()
	_events()
	_points()
	_ends()
	_keep()

func _keep() -> void:
	for i in K.SEATS:
		_was[i].copy_from(host.ps[i])
	_m.copy_from(host.m)

func _people() -> void:
	var verdicts: Array[int] = [0, 0]
	for i in K.SEATS:
		var p := host.ps[i]
		if p.active == 0:
			continue
		var g := SlamGuns.gun(p.main).mag if p.main != K.NO_GUN else 0
		if p.ammo_a < 0 or p.ammo_a > g:
			bad("rounds in the first gun", "seat %d has %d of %d in gun %d" % [i, p.ammo_a, g, p.main])
		if p.ammo_b < 0 or p.ammo_b > 12:
			bad("rounds in the second gun", "seat %d has %d" % [i, p.ammo_b])
		if p.nades < 0 or p.nades > 1 or p.tacs < 0 or p.tacs > 1:
			bad("grenades", "seat %d has %d and %d" % [i, p.nades, p.tacs])
		if p.hp < 0.0 or p.hp > 100.0 or p.alive == 1 and p.hp <= 0.0:
			bad("health", "seat %d has %s, alive %d" % [i, p.hp, p.alive])
		if not (is_finite(p.x) and is_finite(p.y) and is_finite(p.z) and is_finite(p.vx) and is_finite(p.vy) and is_finite(p.vz) and is_finite(p.yaw) and is_finite(p.pitch)):
			bad("a place that is no number", "seat %d" % i)
		if p.alive == 0:
			continue
		if p.main == K.VERDICT:
			verdicts[p.team] += 1
		var v := Vector2(p.vx, p.vz).length()
		if v > 15.0:
			bad("faster than anybody can be", "seat %d, %.1f m/s" % [i, v])
		if p.y < host.map.world.bottom:
			bad("under the map", "seat %d at %.1f %.1f %.1f" % [i, p.x, p.y, p.z])
	for t in 2:
		if verdicts[t] > 1:
			bad("two Verdicts on one side", "side %d" % t)

func _events() -> void:
	var m := host.m
	var began := m.phase == 1 or _m.phase == 1
	var fell: Dictionary[int, bool] = {}
	for e in host.events:
		match e.kind:
			K.E_SHOT:
				add("shots")
				if _m.phase != 1:
					bad("a shot outside of a round", "seat %d in phase %d" % [e.a, _m.phase])
				if _was[e.a].alive == 0:
					bad("a shot of somebody who is down", "seat %d" % e.a)
				_shots[e.a].append(m.tick)
			K.E_MELEE:
				if _was[e.a].alive == 0:
					bad("a blow of somebody who is down", "seat %d" % e.a)
				if _m.phase != 1:
					bad("a blow outside of a round", "seat %d" % e.a)
			K.E_THROW:
				add("throws")
				if _was[e.a].alive == 0:
					bad("a throw of somebody who is down", "seat %d" % e.a)
				if _m.phase != 1:
					bad("a throw outside of a round", "seat %d" % e.a)
			K.E_HIT:
				if e.a != e.b and host.ps[e.a].team == host.ps[e.b].team:
					add("hits on friends")
					if m.ff == 0:
						bad("a friend is hit although that is off")
				elif e.a != e.b:
					add("hits")
				if e.v <= 0 and e.a != e.b:
					add("hits of less than one")
			K.E_KILL:
				if not began:
					bad("a kill outside of a round")
				if e.a < 0 or e.a >= K.SEATS or e.b < 0 or e.b >= K.SEATS or host.ps[e.a].active == 0 or host.ps[e.b].active == 0:
					bad("a kill without somebody", "%d of %d" % [e.a, e.b])
					continue
				if not [K.RIPSAW, K.HORNET, K.VERDICT, K.SIDEKICK, K.HOW_BLOW, K.HOW_FRAG, K.HOW_BOMB, K.HOW_FALL].has(e.v):
					bad("a kill without a cause", "%d" % e.v)
				if fell.has(e.b):
					bad("somebody falls twice in one step", "seat %d" % e.b)
				if _was[e.b].alive == 0:
					bad("somebody who is down falls", "seat %d" % e.b)
				if _was[e.a].alive == 0 and e.v <= K.SIDEKICK:
					bad("a gun of somebody who is down kills", "seat %d" % e.a)
				if e.a == e.b and e.v <= K.HOW_BLOW:
					bad("somebody shoots themselves", "seat %d with %d" % [e.a, e.v])
				fell[e.b] = true
				_deaths[e.b] += 1
				if host.ps[e.a].team != host.ps[e.b].team:
					_kills[e.a] += 1
				elif e.a != e.b:
					add("friends killed by %d" % e.v)
				else:
					add("killed themselves, by %d" % e.v)
				add("kills")
				kills.append([m.tick, e.a, e.b, e.v, e.nz])
				for l in range(lives.size() - 1, -1, -1):
					if lives[l][1] == e.b:
						if lives[l][2] < 0.0:
							lives[l][2] = (m.tick - lives[l][0]) / 60.0
						break
			K.E_SPAWN:
				if _m.phase == 1 and m.phase == 1:
					_back(e.a)
			K.E_PLANT:
				add("plants")
				_planted = true
				if host.ps[e.a].team != m.attack:
					bad("a defender plants")
			K.E_DEFUSE:
				add("defusals")
				if host.ps[e.a].team == m.attack:
					bad("an attacker defuses")
			K.E_BOOM:
				add("booms")
			K.E_BLAST:
				add("blasts")
	for i in K.SEATS:
		var p := host.ps[i]
		if p.active == 0:
			continue
		# Somebody else sits there now, and begins with nothing. Their bot may not have fallen yet, so either number says it.
		if p.deaths < _was[i].deaths or p.kills < _was[i].kills:
			_deaths[i] = p.deaths
			_kills[i] = p.kills
		if p.deaths != _deaths[i] and _was[i].active == 1 and p.deaths >= _was[i].deaths:
			bad("deaths do not add up", "seat %d has %d, %d were told" % [i, p.deaths, _deaths[i]])
			_deaths[i] = p.deaths
		if p.kills != _kills[i] and _was[i].active == 1 and p.kills >= _was[i].kills:
			bad("kills do not add up", "seat %d has %d, %d were told" % [i, p.kills, _kills[i]])
			_kills[i] = p.kills
		if p.deaths < _was[i].deaths or _was[i].active == 0:
			# Somebody else sits there now.
			_deaths[i] = p.deaths
			_kills[i] = p.kills
			_shots[i].clear()
		if _was[i].alive == 1 and p.alive == 0 and not fell.has(i) and _was[i].active == 1 and m.phase == _m.phase:
			bad("somebody is down and nobody was told", "seat %d" % i)
		if _was[i].alive == 0 and p.alive == 1 and m.mode == K.M_FUSE and m.phase == 1 and _was[i].active == 1:
			bad("somebody comes back in the middle of a round", "seat %d" % i)
		_pace(i)

## Over a stretch of two seconds nobody gets off more shots than the gun allows, and the handful that a late lump of moves can bring.
func _pace(i: int) -> void:
	var l := _shots[i]
	while not l.is_empty() and l[0] < host.m.tick - 120:
		l.remove_at(0)
	_shots[i] = l
	# The fastest of their two guns, over the steps there were and a quarter of a second of moves that came late.
	var p := host.ps[i]
	var gap := minf(SlamGuns.gun(p.main).gap, SlamGuns.gun(p.second).gap if p.second != K.NO_GUN else 9.0)
	if l.size() > ceili((120.0 + 25.0) / 60.0 / gap) + 1:
		bad("more shots than the gun has", "seat %d, %d in two seconds" % [i, l.size()])

func _back(i: int) -> void:
	var p := host.ps[i]
	var near := 999.0
	var eyes := false
	for j in K.SEATS:
		var o := host.ps[j]
		if o.active == 0 or o.alive == 0 or o.team == p.team:
			continue
		near = minf(near, Vector2(o.x - p.x, o.z - p.z).length())
		if SlamWorld.sees(host.map.world, o.x, o.y + o.height - K.EYE, o.z, p.x, p.y + 1.65, p.z) or SlamWorld.sees(host.map.world, o.x, o.y + o.height - K.EYE, o.z, p.x, p.y + 1.0, p.z):
			eyes = true
	lives.append([host.m.tick, i, -1.0, near, eyes])

func _points() -> void:
	var m := host.m
	if m.round != _m.round or _m.phase == 0:
		_lives = [K.LIVES, K.LIVES]
		_planted = false
	match m.mode:
		K.M_ZONE:
			if _m.phase != 1:
				return
			# Somebody of one side alone on the hill, a whole second long, is a point.
			var q := _nth(K.S_HILL, _m.zone)
			var in_it: Array[int] = [0, 0]
			for p in host.ps:
				if p.active == 1 and p.alive == 1 and absf(p.x - q.x) < q.sx and absf(p.z - q.z) < q.sz and p.y > q.y - 0.6 and p.y < q.y + q.sy:
					in_it[p.team] += 1
			var alone := 0 if in_it[0] > 0 and in_it[1] == 0 else 1 if in_it[1] > 0 and in_it[0] == 0 else 3
			if in_it[0] > 0 and in_it[1] > 0:
				add("steps both are on the hill")
			elif alone == 3:
				add("steps nobody is on the hill")
			if alone < 2:
				_hill_time[alone] += 1
			for t in 2:
				var now: int = m.score_a if t == 0 else m.score_b
				var was: int = _m.score_a if t == 0 else _m.score_b
				if now - was > 1 or now < was:
					bad("a hill gives more than a point", "%d to %d" % [was, now])
				if now == was + 1 and alone != t:
					bad("a point for a hill nobody has alone", "side %d" % t)
				if absi(now) * 60 > _hill_time[t] + 30:
					bad("more points than seconds", "side %d: %d points, %d steps" % [t, now, _hill_time[t]])
		K.M_TEAM:
			var of: Array[int] = [0, 0]
			for e in host.events:
				if e.kind == K.E_KILL:
					of[1 - host.ps[e.b].team] += 1
			_score[0] += of[0]
			_score[1] += of[1]
			if _score[0] != m.score_a or _score[1] != m.score_b:
				if maxi(_score[0], _score[1]) < m.limit:
					bad("the score is not who fell", "%d:%d, %d:%d were told" % [m.score_a, m.score_b, _score[0], _score[1]])
				_score = [m.score_a, m.score_b]
		K.M_FUSE, K.M_CTRL:
			for e in host.events:
				if e.kind == K.E_SPAWN and _m.phase == 1 and m.phase == 1 and _was[e.a].active == 1:
					_lives[host.ps[e.a].team] -= 1
			if m.mode == K.M_CTRL and m.phase == 1 and _m.phase == 1:
				if m.lives_a != _lives[0] or m.lives_b != _lives[1]:
					bad("lives do not add up", "%d and %d, counted %d and %d" % [m.lives_a, m.lives_b, _lives[0], _lives[1]])
					_lives = [m.lives_a, m.lives_b]
				if m.lives_a < 0 or m.lives_b < 0:
					bad("fewer than no lives")

func _nth(kind: int, n: int) -> SlamSpot:
	for q in host.spots:
		if q.kind == kind:
			if n == 0:
				return q
			n -= 1
	return null

func _standing(team: int) -> int:
	return host.ps.filter(func(p: SlamPlayer) -> bool: return p.active == 1 and p.alive == 1 and p.team == team).size()

func _ends() -> void:
	var m := host.m
	var points := m.score_a + m.score_b - _m.score_a - _m.score_b
	if m.mode == K.M_FUSE or m.mode == K.M_CTRL:
		var told := host.events.filter(func(e: SlamEvent) -> bool: return e.kind == K.E_SCORE)
		if points != told.size() or points > 1:
			bad("a round and its point do not belong together", "%d points, %d told" % [points, told.size()])
		for e: SlamEvent in told:
			var won := e.a
			var why := e.v
			rounds.append([m.tick, won, why, _planted])
			add("rounds ended by %d" % why)
			var a := _standing(m.attack)
			var d := _standing(1 - m.attack)
			var right := -1
			if m.mode == K.M_FUSE:
				if host.events.any(func(x: SlamEvent) -> bool: return x.kind == K.E_BOOM):
					right = m.attack
				elif host.events.any(func(x: SlamEvent) -> bool: return x.kind == K.E_DEFUSE):
					right = 1 - m.attack
				elif a == 0 and not _planted:
					right = 1 - m.attack
				elif d == 0:
					right = m.attack
				elif m.clock <= 0.0 and not _planted:
					right = 1 - m.attack
			else:
				if m.cap_a >= 1.0 and m.cap_b >= 1.0:
					right = m.attack
				elif a == 0 and (m.lives_a if m.attack == 0 else m.lives_b) == 0:
					right = 1 - m.attack
				elif d == 0 and (m.lives_b if m.attack == 0 else m.lives_a) == 0:
					right = m.attack
				elif m.clock <= 0.0:
					right = 1 - m.attack
			if right != won:
				bad("the wrong side won a round", "side %d, for %d; attackers %d left, defenders %d, planted %s, clock %.2f" % [won, why, a, d, _planted, m.clock])
		if m.phase == 1 and _m.phase == 1:
			if m.mode == K.M_FUSE and ((_standing(m.attack) == 0 and not _planted) or _standing(1 - m.attack) == 0):
				bad("a round goes on without one side")
			if m.mode == K.M_FUSE and m.clock < -0.05 and not _planted:
				bad("a round goes on after its time")
	if m.phase != 3:
		if (m.score_a >= m.limit or m.score_b >= m.limit) and m.phase == 1:
			bad("a match goes on after its limit", "%d:%d to %d" % [m.score_a, m.score_b, m.limit])
		return
	_over = true
	var overs := host.events.filter(func(e: SlamEvent) -> bool: return e.kind == K.E_OVER).size()
	if overs != 1:
		bad("an end that is told %d times" % overs)
	var better := 0 if m.score_a > m.score_b else 1 if m.score_b > m.score_a else 2
	if m.winner != better:
		bad("the wrong side won the match", "%d:%d for %d" % [m.score_a, m.score_b, m.winner])
	if maxi(m.score_a, m.score_b) < m.limit and m.clock > 0.0:
		bad("the match ended too early", "%d:%d to %d, %.1f s left" % [m.score_a, m.score_b, m.limit, m.clock])

## Everything in one line for whoever reads it outside.
func say() -> Dictionary:
	var back := lives.size()
	var eyes := 0
	var soon := 0
	var close := 0
	for l in lives:
		eyes += 1 if l[4] else 0
		close += 1 if l[3] < 14.0 else 0
		soon += 1 if l[2] >= 0.0 and l[2] < 3.0 else 0
	return { "mode": host.m.mode, "score": [host.m.score_a, host.m.score_b], "limit": host.m.limit, "overtime": host.m.overtime, "tick": host.m.tick, "wrong": wrong, "seen": seen, "back": back, "back_seen": eyes, "back_near": close, "back_dead3": soon, "rounds": rounds }
