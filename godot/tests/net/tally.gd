class_name NetTally
extends RefCounted
## Keeps the books of a match a second time, from what happened in it, and holds the table at its end against them. It reads events and who stood where, and never the numbers
## the rules keep for the table. Call `watch` after every step of a server, and `wrong` when a match is over.

const K := preload("res://sim/k.gd")

## What somebody did while they sat in a seat, or in several, one after the other: whoever comes back with the same key goes on where they were.
class Part:
	extends RefCounted
	var id: int = -1
	var key: String
	var name: String
	var bot: bool
	var team: int
	## They had the map, and were in it.
	var played: bool = false
	## They came back to the other side, so the lines of neither add up.
	var moved: bool = false
	var seat: int
	var kills: int = 0
	var deaths: int = 0
	var assists: int = 0
	var score: int = 0
	var damage: int = 0
	var obj_a: int = 0
	var obj_b: int = 0
	## The last wound takes only what was left of somebody, which an event does not say to the last point.
	var ends: int = 0

	func idle() -> bool:
		return kills + deaths + assists + score + damage + obj_a + obj_b == 0

var _host: MatchHost
var _tick: int = -1
## The one who sits in each seat, and who they are to the host: whoever comes after them is somebody new to it.
var now: Array[Part] = []
var _sat: Array = []
var gone: Array[Part] = []
## How many of the others each side has brought down, and how many of its own have fallen, whoever it was.
var _killed: Array[int] = [0, 0]
var _fallen: Array[int] = [0, 0]
## By seat: who of the others has hurt them in this life, as bits, and what they had left.
var _hurt: PackedInt32Array = []
var _hp: PackedFloat64Array = []
var _zone: int = 0
var _caps: Array[float] = [0.0, 0.0]
var _points: Array[int] = [0, 0]
var _attack: int = 0

func watch(s: NetServer) -> void:
	var h := s.match_host
	if h == null or (s.phase != NetServer.MATCH and s.phase != NetServer.RESULTS):
		return
	if h != _host:
		_host = h
		_tick = -1
		now.clear()
		gone.clear()
		_sat.clear()
		_hurt.clear()
		_hp.clear()
		_points = [0, 0]
		_killed = [0, 0]
		_fallen = [0, 0]
		for i in K.SEATS:
			now.append(null)
			_sat.append(null)
			_hurt.append(0)
			_hp.append(100.0)
	if h.m.tick == _tick:
		return
	_tick = h.m.tick
	for i in K.SEATS:
		if h.seats[i] != _sat[i]:
			if now[i] != null:
				gone.append(now[i])
			_sat[i] = h.seats[i]
			now[i] = _sits(s._who[i]) if h.seats[i] != null else null
			for k in K.SEATS:
				_hurt[k] &= ~(1 << i)
		if now[i] != null:
			now[i].played = now[i].played or s._who[i].there
	# Whoever is back and still loads has their line already.
	for p in s.room.folk():
		if not p.there:
			var part := _known(p.key, p.id)
			if part != null:
				part.id = p.id
	_count(h)
	_zone = h.m.zone
	_caps = [h.m.cap_a, h.m.cap_b]
	_points = [h.m.score_a, h.m.score_b]
	_attack = h.m.attack
	for i in K.SEATS:
		_hp[i] = h.ps[i].hp
		if h.ps[i].hp >= 100.0:
			_hurt[i] = 0

## Whoever went with this key: who has this number already, or else the last one.
func _known(key: String, id: int) -> Part:
	var last: Part = null
	for p in gone:
		if key != "" and p.key == key and (last == null or last.id != id):
			last = p
	return last

func _sits(p: NetPerson) -> Part:
	var part := _known(p.key, p.id)
	if part != null:
		gone.erase(part)
		part.moved = part.moved or part.team != p.team
	else:
		part = Part.new()
	part.id = p.id
	part.key = p.key
	part.name = p.name
	part.bot = p.bot
	part.team = p.team
	part.seat = p.seat
	return part

func _spot(kind: int, nth: int) -> SlamSpot:
	return _host.spots[SlamModes.find(_host.spots, kind, nth)]

## Everybody of a side who stands there now.
func _in(team: int, q: SlamSpot) -> Array[Part]:
	var out: Array[Part] = []
	for i in K.SEATS:
		var p := _host.ps[i]
		if now[i] != null and p.alive == 1 and p.team == team and SlamModes.within(p, q):
			out.append(now[i])
	return out

func _count(h: MatchHost) -> void:
	var kills: Array[SlamEvent] = []
	for e in h.events:
		match e.kind:
			K.E_HIT:
				if h.ps[e.a].team != h.ps[e.b].team:
					_hurt[e.b] |= 1 << e.a
					now[e.a].damage += mini(e.v, int(_hp[e.b]))
					now[e.a].ends += 1 if e.ny == 1.0 else 0
				_hp[e.b] -= e.v
			K.E_KILL:
				now[e.b].deaths += 1
				_fallen[h.ps[e.b].team] += 1
				if h.ps[e.a].team != h.ps[e.b].team:
					kills.append(e)
					now[e.a].kills += 1
					_killed[h.ps[e.a].team] += 1
					now[e.a].score += 100
					for k in K.SEATS:
						if k != e.a and k != e.b and _hurt[e.b] & (1 << k):
							now[k].assists += 1
							now[k].score += 25
				elif e.a != e.b:
					now[e.a].score -= mini(now[e.a].score, 50)
				_hurt[e.b] = 0
	match h.m.mode:
		K.M_ZONE:
			_hill(h, kills)
		K.M_FUSE:
			for e in h.events:
				if e.kind == K.E_PLANT:
					now[e.a].obj_a += 1
					now[e.a].score += 100
				elif e.kind == K.E_DEFUSE:
					now[e.a].obj_b += 1
					now[e.a].score += 100
		K.M_CTRL:
			_zones(h, kills)

## A second on the hill for everybody of the side that gets a point for it, and a capture for everybody who is there when it falls to them.
func _hill(h: MatchHost, kills: Array[SlamEvent]) -> void:
	var q := _spot(K.S_HILL, _zone)
	for e in kills:
		if SlamModes.within(h.ps[e.a], q) or SlamModes.within_at(e.x, e.y, e.z, q):
			now[e.a].score += 25
	for e in h.events:
		if e.kind == K.E_HOLD and e.v == 1:
			for p in _in(e.a, q):
				p.obj_b += 1
				p.score += 50
	for team in 2:
		if [h.m.score_a, h.m.score_b][team] > _points[team]:
			for p in _in(team, q):
				p.obj_a += 1
				p.score += 10

func _zones(h: MatchHost, kills: Array[SlamEvent]) -> void:
	for e in kills:
		var close := false
		for k in 2:
			var q := _spot(K.S_CONTROL, k)
			if _caps[k] >= 1.0:
				continue
			var here := SlamModes.within_at(e.x, e.y, e.z, q)
			close = close or here or SlamModes.within(h.ps[e.a], q)
			if here and h.ps[e.a].team != _attack:
				now[e.a].obj_b += 1
		now[e.a].score += 25 if close else 0
	for e in h.events:
		if e.kind == K.E_CAP:
			for p in _in(e.a, _spot(K.S_CONTROL, e.b)):
				p.obj_a += 1
				p.score += 50

## Everything in the table that is not as it was, in words. Everybody has one line in it, however often they came and went, and so does every bot that stood in for somebody, if it did anything.
func wrong(result: Dictionary) -> Array[String]:
	var out: Array[String] = []
	var seen: Array[Part] = []
	for row: Dictionary in result.players:
		var part: Part = null
		for p: Part in now + gone:
			if p != null and p.id == row.id:
				part = p
		if part == null:
			out.append("%s (%d) is in the table and was not in the match" % [row.name, row.id])
			continue
		if seen.has(part):
			out.append("%s is in the table twice" % row.name)
		seen.append(part)
		# A bot whose place belongs to somebody who still loads is still there, and has only stood in.
		if row.left != gone.has(part) and not (part.bot and row.left):
			out.append("%s has %s" % [row.name, "not left" if row.left else "left"])
		if row.team != part.team or row.bot != part.bot:
			out.append("%s is on side %d, %s, and was on %d" % [row.name, row.team, "a bot" if row.bot else "no bot", part.team])
		for what: String in ["kills", "deaths", "assists", "score", "obj_a", "obj_b"]:
			if row[what] != part.get(what):
				out.append("%s%s: %s is %d, and it was %d" % [row.name, " (left)" if row.left else "", what, row[what], part.get(what)])
		if absi(row.damage - part.damage) > part.ends:
			out.append("%s: damage is %d, and it was %d, give or take %d" % [row.name, row.damage, part.damage, part.ends])
	for p: Part in now + gone:
		if p != null and not seen.has(p) and not (p.idle() and (p.bot or not p.played)):
			out.append("%s%s is not in the table" % [p.name, " has left and" if gone.has(p) else ""])
	if seen.any(func(p: Part) -> bool: return p.moved):
		return out
	for team in 2:
		var kills := 0
		var deaths := 0
		for row: Dictionary in result.players:
			kills += row.kills if row.team == team else 0
			deaths += row.deaths if row.team == team else 0
		if kills != _killed[team] or deaths != _fallen[team]:
			out.append("the lines of side %d say %d kills and %d deaths, and it had %d and %d" % [team, kills, deaths, _killed[team], _fallen[team]])
	return out

static func line(result: Dictionary) -> String:
	var out := ""
	for r: Dictionary in result.players:
		out += "\n      %-16s %s%s %5d points %3d kills %3d deaths %3d assists %5d damage %4d %3d" % [r.name, "bot" if r.bot else "   ", " left" if r.left else "     ", r.score, r.kills, r.deaths, r.assists, r.damage, r.obj_a, r.obj_b]
	return out
