class_name NetTally
extends RefCounted
## Keeps the books of a match a second time, from what happened in it, and holds the table at its end against them. It reads events and who stood where, and never the numbers
## the rules keep for the table. Call `watch` after every step of a server, and `wrong` when a match is over.

const K := preload("res://sim/k.gd")

## What somebody did while they sat in a seat.
class Part:
	extends RefCounted
	var id: int = -1
	var name: String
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

var _host: MatchHost
var _tick: int = -1
## The one who sits in each seat, and who they are to the host: whoever comes after them is somebody new to it.
var now: Array[Part] = []
var _sat: Array = []
var gone: Array[Part] = []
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
			now[i] = Part.new() if h.seats[i] != null else null
			for k in K.SEATS:
				_hurt[k] &= ~(1 << i)
		var p := s.room.at(i)
		# Somebody who still loads has the seat in the lobby, and a bot has it in the match.
		if now[i] != null and p != null and p.there:
			now[i].id = p.id
			now[i].name = p.name
			now[i].seat = i
	_count(h)
	_zone = h.m.zone
	_caps = [h.m.cap_a, h.m.cap_b]
	_points = [h.m.score_a, h.m.score_b]
	_attack = h.m.attack
	for i in K.SEATS:
		_hp[i] = h.ps[i].hp
		if h.ps[i].hp >= 100.0:
			_hurt[i] = 0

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
				if h.ps[e.a].team != h.ps[e.b].team:
					kills.append(e)
					now[e.a].kills += 1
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

## Everything in the table that is not as it was, in words. `people` who have left have to be in it as well; of a bot who made room for somebody nothing is kept.
func wrong(result: Dictionary, people: Dictionary[int, String] = {}) -> Array[String]:
	var out: Array[String] = []
	var seen: Array[Part] = []
	for row: Dictionary in result.players:
		var part: Part = null
		for p: Part in (gone if row.left else now):
			if p != null and p.id == row.id:
				part = p
		if part == null:
			out.append("%s (%d) is in the table and was not in the match" % [row.name, row.id])
			continue
		seen.append(part)
		for what: String in ["kills", "deaths", "assists", "score", "obj_a", "obj_b"]:
			if row[what] != part.get(what):
				out.append("%s%s: %s is %d, and it was %d" % [row.name, " (left)" if row.left else "", what, row[what], part.get(what)])
		if absi(row.damage - part.damage) > part.ends:
			out.append("%s: damage is %d, and it was %d, give or take %d" % [row.name, row.damage, part.damage, part.ends])
	for p in now:
		if p != null and not seen.has(p):
			out.append("%s is not in the table" % p.name)
	for p in gone:
		if people.has(p.id) and not seen.has(p):
			out.append("%s has left and is not in the table" % p.name)
	return out

static func line(result: Dictionary) -> String:
	var out := ""
	for r: Dictionary in result.players:
		out += "\n      %-16s %s%s %5d points %3d kills %3d deaths %3d assists %5d damage %4d %3d" % [r.name, "bot" if r.bot else "   ", " left" if r.left else "     ", r.score, r.kills, r.deaths, r.assists, r.damage, r.obj_a, r.obj_b]
	return out
