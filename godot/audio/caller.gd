class_name SoundCaller
extends RefCounted
## What the announcer says in a match, and when. Everything he says is decided here, so that he never says two things about the same moment, nor the same thing twice.
## He is short, and he is wrong to speak when it is late: whatever waits too long is not said at all. How urgent a line is decides how long that is.
## client/sound/caller.ts, and what client/match/calls.ts and medals.ts have him say about scores, clocks and our own kills.

## How urgent: nice to know, worth knowing, act on it, act now, and what decides a match.
const ASIDE: int = 0
const NEWS: int = 1
const ACT: int = 2
const NOW: int = 3
const END: int = 4
const LAST: int = 5
## The name of each mode.
const NAMES: Dictionary = { SlamK.M_ZONE: "hardpoint", SlamK.M_FUSE: "search", SlamK.M_TEAM: "team", SlamK.M_CTRL: "control" }
## What we did ourselves: how urgently it is said, and which of the three medal sounds goes with it.
const OWN: Dictionary = {
	"double": [NEWS, 1], "triple": [ACT, 2], "quad": [NOW, 3], "ace": [NOW, 3], "clutch": [END, 3], "first": [NEWS, 2], "break": [ASIDE, 2], "trade": [ASIDE, 1],
	"hold": [-1, 1], "cap": [-1, 2], "plant": [-1, 1], "safe": [-1, 2], "winner": [-1, 3],
}
## Seconds before the same thing is said again, when it can go back and forth all the time.
const AGAIN: Dictionary = { "hill_fight": 9.0, "trade": 25.0, "break": 12.0, "lead": 20.0, "behind": 20.0, "tied": 30.0 }
## Seconds a team has the hill before it is said. One that is taken back at once was never lost.
const HELD: float = 0.5
## With this much left on a hill it is said that it moves.
const MOVES: float = 10.0
## Steps of the rules within which a kill pays back another, and within which one follows another.
const TRADE: int = 240
const CHAIN: int = 270
## The knock of a kill is heard alone. What it was worth comes after it, one medal at a time.
const BEAT: float = 0.21

var view: MatchView
## Wins of team 0, wins of team 1 and how many matches are planned at most, before this one is over. Empty for a match by itself. The lobby knows it.
var series: PackedInt32Array = []
var hill: int = 3
var _hill_at: float = 0.0
var _told: int = 3
var _moving: bool = false
var _bomb_down: bool = false
var _at: Dictionary = {}
var _once: Dictionary = {}
var _time: float = 0.0
var _lead: int = 0
var _points: Array[bool] = [false, false]
var _soon: bool = false
var _over: bool = false
var _extra: bool = false
var _left: int = 0
var _count: int = 0
var _alone: int = 0
var _few: bool = false
## Team Deathmatch: who was said to be ahead, since when it is as it is, when something was last said, how near each side was to the end, and which end is ours.
var _said: int = 0
var _since: float = 0.0
var _spoke: float = -99.0
var _near: Array = []
var _end: int = 0
## Our own kills.
var _kill_at: int = -1000000
var _row: int = 0
var _in_round: int = 0
var _first: bool = false
## By whoever fell last to whose hand: [of, when].
var _debts: Dictionary = {}
var _due: Array = []
var _hill_was: int = 0

func team() -> int:
	return view.seats[view.me].team if view.me >= 0 else 0

func ours(t: int) -> bool:
	return t == team()

func side(seat: int) -> int:
	return view.seats[seat].team if seat >= 0 and seat < SlamK.SEATS else -1

static func in_rounds(mode: int) -> bool:
	return mode == SlamK.M_FUSE or mode == SlamK.M_CTRL

func say(name: String, rank: int = NEWS) -> bool:
	if _time - _at.get(name, -99.0) < AGAIN.get(name, 1.5):
		return false
	_at[name] = _time
	Sfx.say(name, rank)
	return true

## What is said of one side may be said of the other right after it.
func _of_side(name: String, mine: bool, rank: int) -> void:
	_at.erase("%s_%s" % [name, "theirs" if mine else "ours"])
	say("%s_%s" % [name, "ours" if mine else "theirs"], rank)

## Said once in a round.
func _only(name: String, rank: int) -> void:
	if not _once.has(name):
		_once[name] = true
		say(name, rank)

## Match point before or during a round: "final" when both sides can end it now or in overtime.
static func stake_of(mode: int, us: int, them: int, limit: int, overtime: bool) -> String:
	if overtime:
		return "final"
	if limit == 0:
		return ""
	var need := 15 if mode == SlamK.M_ZONE else 1
	var a := us >= limit - need
	var b := them >= limit - need
	return "final" if a and b else "ours" if a else "theirs" if b else ""

## A round, or the match, is about to start.
func intro() -> void:
	var m := view.m
	var stake := stake_of(m.mode, view.ours(), view.theirs(), m.limit, m.overtime > 0)
	hill = 3
	_told = 3
	_bomb_down = false
	_once.clear()
	_at.clear()
	_alone = 0
	_few = false
	_kill_at = -1000000
	_in_round = 0
	_debts.clear()
	if not in_rounds(m.mode) or m.round == 0:
		say(NAMES.get(m.mode, "team"), END)
	if not in_rounds(m.mode):
		return
	if stake != "":
		say("final" if stake == "final" else "match_" + stake, END)
		if stake != "theirs":
			_points[0] = true
		if stake != "ours":
			_points[1] = true
	var attack := ours(m.attack)
	if m.mode == SlamK.M_CTRL:
		say("take" if attack else "hold", NOW)
	else:
		say("attack" if attack else "defend", NOW)

func heard(e: SlamEvent) -> void:
	var m := view.m
	match e.kind:
		SlamK.E_LIVE:
			say("go", NEWS)
			_first = true
		SlamK.E_HOLD:
			if m.mode == SlamK.M_ZONE and e.a == 2:
				say("hill_fight", NEWS)
			elif m.mode == SlamK.M_ZONE and e.a != 3 and e.a != hill:
				hill = e.a
				_hill_at = _time
		SlamK.E_ZONE:
			hill = 3
			_told = 3
			say("hill_new", NOW)
		SlamK.E_GRAB:
			if _bomb_down and ours(side(e.a)):
				_bomb_down = false
				say("bomb_ours", ACT)
		SlamK.E_DROP:
			if m.mode == SlamK.M_FUSE and ours(m.attack):
				_bomb_down = true
				say("bomb_down", ACT)
		SlamK.E_PLANT:
			say("bomb_a" if e.b == 0 else "bomb_b", END)
			if e.a == view.me:
				won("plant")
		SlamK.E_DEFUSE:
			say("bomb_safe", END)
			if e.a == view.me:
				won("safe")
		SlamK.E_CAP:
			if e.v == int(SlamK.PARTS):
				# The second zone ends the round, which says enough.
				if (m.cap_a if e.b > 0 else m.cap_b) < 1.0:
					_of_side("zone_a" if e.b == 0 else "zone_b", ours(e.a), NOW)
				if ours(e.a) and _stands(SlamK.S_CONTROL, e.b):
					won("cap")
		SlamK.E_SCORE:
			_scored(e)
		SlamK.E_KILL:
			_fell(e)
		SlamK.E_OVER:
			over(e.a)

func _scored(e: SlamEvent) -> void:
	var m := view.m
	if not in_rounds(m.mode):
		return
	var good := ours(e.a)
	# The round that decides the match goes without: "Victory" says it all. The point is on the board once the round is no longer live.
	var n := (m.score_a if e.a == 0 else m.score_b) + (1 if m.phase == 1 else 0)
	if n < m.limit:
		say("round_win" if good else "round_lose", END)
	var p := view.mine()
	if good and _alone > 1 and p != null and p.alive == 1:
		won("clutch")

## The match is over. In a series it is the map, or all of it.
func over(winner: int) -> void:
	if _over:
		return
	_over = true
	var good := ours(winner)
	var whole := series.size() == 3 and series[2] > 1 and winner < 2
	if winner > 1:
		say("draw", LAST)
	elif not whole:
		say("win" if good else "lose", LAST)
	elif (series[winner] + 1) * 2 > series[2]:
		say("series_won" if good else "series_lost", LAST)
	else:
		say("map_won" if good else "map_lost", LAST)

func is_over() -> bool:
	return _over

## A medal of our own.
func won(what: String) -> void:
	if OWN[what][0] >= 0:
		say(what, OWN[what][0])
	var last: float = _due[-1][1] if not _due.is_empty() else 0.0
	_due.append([what, maxf(_time + BEAT, last + BEAT)])

func _spot(kind: int, nth: int) -> SlamSpot:
	if view.map == null:
		return null
	for s in view.map.spots:
		if s.kind == kind:
			if nth == 0:
				return s
			nth -= 1
	return null

func _within(kind: int, nth: int, x: float, y: float, z: float) -> bool:
	var s := _spot(kind, nth)
	return s != null and absf(x - s.x) < s.sx and absf(z - s.z) < s.sz and y > s.y - 0.6 and y < s.y + s.sy

func _stands(kind: int, nth: int) -> bool:
	var p := view.mine()
	return p != null and p.alive == 1 and _within(kind, nth, p.x, p.y, p.z)

## One of the players went down.
func _fell(e: SlamEvent) -> void:
	var m := view.m
	var now := m.tick
	var against := side(e.a) != side(e.b) and e.a < SlamK.SEATS
	var first := _first
	var trade: bool = against and _debts.has(e.b) and _debts[e.b][0] != e.a and now - _debts[e.b][1] <= TRADE
	if against:
		_first = false
		_debts[e.a] = [e.b, now]
	_debts.erase(e.b)
	if e.a != view.me or e.b == view.me or not against:
		return
	_row = _row + 1 if now - _kill_at <= CHAIN else 1
	_kill_at = now
	_in_round += 1
	var many := 0
	for p in view.seats:
		if p.active == 1 and p.team != team():
			many += 1
	var list: Array[String] = []
	if m.mode == SlamK.M_FUSE and many > 2 and _in_round == many:
		list.append("ace")
	elif _row > 1:
		list.append(["double", "triple", "quad"][mini(4, _row) - 2])
	if first:
		list.append("first")
	if trade:
		list.append("trade")
	# By now nobody may be left to hold it: what counts is who had the hill until this kill.
	if m.mode == SlamK.M_ZONE and hill < 2 and _within(SlamK.S_HILL, _hill_was, e.x, e.y, e.z):
		list.append("hold" if ours(hill) else "break")
	if m.mode == SlamK.M_TEAM and m.phase == 3:
		list.append("winner")
	list.sort_custom(func(a: String, b: String) -> bool: return OWN[a][1] > OWN[b][1])
	for what in list.slice(0, 3):
		won(what)

## What the clocks and the counts are worth saying, once a frame.
func frame(dt: float) -> void:
	_time += dt
	var m := view.m
	while not _due.is_empty() and _due[0][1] <= _time:
		Sfx.play("medal%d" % OWN[_due.pop_front()[0]][1])
	_hill_was = m.zone
	if m.phase == 0:
		var t := ceili(m.phase_t)
		if t != _count and t <= 3 and t > 0:
			Sfx.play("count")
		if t != _count and t == 3:
			say("ready", ASIDE)
		_count = t
	if m.phase != 1 or _over:
		return
	# A fight that changes nothing is over without a word.
	if hill != _told and _time - _hill_at >= HELD and say("hill_ours" if ours(hill) else "hill_lost" if ours(_told) else "hill_theirs", ACT):
		_told = hill
	if m.mode == SlamK.M_ZONE and (m.zone_t <= MOVES) != _moving:
		_moving = not _moving
		if _moving and m.clock > MOVES + 5.0:
			say("hill_soon", ACT)
	if m.mode == SlamK.M_CTRL:
		for t in 2:
			var n := m.lives_b if t == 1 else m.lives_a
			var who := "ours" if ours(t) else "theirs"
			if n <= 10 and n > 0:
				_only("lives_ten_" + who, ACT)
			elif n == 0:
				_only("lives_out_" + who, NOW)
	_score(view.ours(), view.theirs())
	if m.mode == SlamK.M_FUSE:
		_standing()

func _score(us: int, them: int) -> void:
	var m := view.m
	var mode := m.mode
	var extra := m.overtime > 0
	var lead := signi(us - them)
	if mode == SlamK.M_TEAM:
		_race(us, them, m.limit, extra, m.zone)
	elif lead != _lead and not in_rounds(mode):
		if _time > 8.0:
			say("lead" if lead > 0 else "behind" if lead < 0 else "tied", ASIDE)
		_lead = lead
	var point := 1000000000 if mode == SlamK.M_TEAM else m.limit - 15 if mode == SlamK.M_ZONE else m.limit - 1
	if us >= point and not _points[0]:
		_points[0] = true
		say("near_ours" if mode == SlamK.M_ZONE else "match_ours", NOW)
	if them >= point and not _points[1]:
		_points[1] = true
		say("near_theirs" if mode == SlamK.M_ZONE else "match_theirs", NOW)
	if extra and not _extra:
		_extra = true
		if not in_rounds(mode):
			say("overtime" if mode == SlamK.M_ZONE else "overtime_next", END)
	var left := 0 if mode == SlamK.M_FUSE and m.thing == 3 else ceili(m.clock)
	if left != _left:
		_left = left
		if left == 60:
			say("minute", ACT)
		if left == 10:
			say("ten", NOW)
		if left <= 10 and left > 0:
			Sfx.play("tick", { "gain": 1.2 - left / 16.0 })
	if m.clock < 30.0 and not in_rounds(mode) and not _soon:
		_soon = true
		say("soon", ACT)

## Team Deathmatch, where every kill moves the score: who is ahead, once it has stood for a moment, then ten to go, then the last one.
func _race(us: int, them: int, limit: int, extra: bool, end: int) -> void:
	var lead := signi(us - them)
	var now := [us, them].map(func(n: int) -> int: return 2 if n >= limit - 1 else 1 if limit >= 20 and n >= limit - 10 else 0)
	# Whoever comes in late hears nothing old.
	if _near.is_empty():
		_near = now
		_lead = lead
		_said = lead
		_end = end
	if end != _end:
		_end = end
		say("turned")
	for i: int in [1, 0]:
		if now[i] > _near[i]:
			_near[i] = now[i]
			_spoke = _time
			if extra:
				continue
			if now[i] == 2:
				say("last_theirs" if i == 1 else "last_ours", END)
			else:
				say("ten_theirs" if i == 1 else "ten_ours", NOW)
	if lead != _lead:
		_lead = lead
		_since = _time
	# The first kill has its own call.
	if maxi(us, them) > 2 and lead != _said and _time - _since > 1.0 and _time - _spoke > 9.0:
		_said = lead
		_spoke = _time
		say("lead" if lead > 0 else "behind" if lead < 0 else "tied")

## Search and Destroy: the only one of ours still standing, or one of theirs and more than one of ours.
func _standing() -> void:
	var up := [0, 0]
	var all := [0, 0]
	for p in view.seats:
		if p.active == 1:
			var i := 0 if ours(p.team) else 1
			all[i] += 1
			up[i] += p.alive
	var me := view.mine()
	if me != null and me.alive == 1 and up[0] == 1 and all[0] > 1 and up[1] > 0 and _alone == 0:
		_alone = up[1]
		say("last", ACT)
	elif up[1] == 1 and all[1] > 1 and up[0] > 1 and not _few:
		_few = true
		say("last_enemy", ACT)
