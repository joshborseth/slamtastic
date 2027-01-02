class_name BotSquad
extends RefCounted
## The head of a side of bots: what one of them sees or hears the others soon know, and everybody has a job. `server/bots/squad.ts`.
## A few times a second it goes over the plan for the mode. The single player (bot_mind.gd) sees to how the job gets done.
##
## What it knows of the others it has from the eyes and ears of its own side, from the shots that show on the minimap, and from who hit or killed one of them. Nothing else here
## may read where an enemy is. How many of them are still up in a round, the bomb's clock, and the state of a hill or a zone are on everybody's screen.

const SEATS: int = SlamK.SEATS
## How fast somebody gets along, in metres a second.
const FULL: float = 7.0
## The kinds of a job. RUN gets there, PUSH goes in with the gun up, HOLD stays there and looks out over `watch`, WAIT stays out of sight until the others are there.
const RUN: int = 0
const PUSH: int = 1
const HOLD: int = 2
const WAIT: int = 3
const NOWHERE: Vector3 = Vector3.INF
## How many places may be chosen anew in one plan: each choice weighs up to fifty of them. Whoever gets none goes on as before until the next plan, a seventh of a second later.
const CHOICES: int = 2
## So many metres in front of a site goes whoever meets the attackers instead of waiting for them.
const MEETS: float = 15.0
## How many steps ahead of its own each step takes something thrown, in `Call`.
const AHEAD: int = 12

## What the side knows of one of the others: where they were, in which step, from which step on everybody has heard of it, and whether somebody has them in sight.
class Foe:
	extends RefCounted
	var seat: int = 0
	var at: Vector3
	var tick: int = 0
	var told: int = 0
	var seen: bool = false
	var works: bool = false
	var stand: int = -1

## With `hurry` fights can wait. `clear` is where somebody has to be got out of, `fear` the places somebody may sit at whom nobody has seen yet.
class Order:
	extends RefCounted
	var goal: Vector3
	var stand: int = 0
	var how: int = RUN
	var use: bool = false
	var hurry: bool = false
	var watch: PackedInt32Array = []
	var clear: Vector3 = NOWHERE
	var fear: PackedInt32Array = []

class Post:
	extends RefCounted
	var key: String
	var stand: int
	var till: int

## What somebody wants of a place. `watch` are stands the others come by, `see` those of the thing itself, `near` and `far` where and how far from there,
## `hide` how much cover counts, `alone` how far from the others of the side, and from `fear` they do not want to be seen.
class Wish:
	extends RefCounted
	var watch: PackedInt32Array = []
	var see: PackedInt32Array = []
	var near: Vector3 = NOWHERE
	var far: float = 0.0
	var hide: float = 1.0
	var alone: float = 3.2
	var fear: PackedInt32Array = []

## Somebody of ours has just gone down, and this is who did it.
class Trade:
	extends RefCounted
	var foe: int
	var at: Vector3
	var till: int
	var by: int = -1

## Something one of ours has thrown, where that hurts us too: they call it out, and everybody follows it with their eyes. It flies on ahead in `ghost` until it is clear
## where it goes off; from then on `stand` is there, and nobody stays within `reach` of it until step `till`. Before that it is -1.
class Call:
	extends RefCounted
	var ghost: SlamProj
	var at: Vector3
	var stand: int = -1
	var reach: float
	var till: int

var g: BotGround
var sights: BotSights
var skill: float
var team: int
var dice: RandomNumberGenerator = RandomNumberGenerator.new()
var foes: Dictionary[int, Foe] = {}
var orders: Array[Order] = []
var calls: Array[Call] = []
## What the others have left, by seat, as far as our own hits tell, and when we last hit them.
var left: PackedFloat32Array = []

var _hit: PackedInt32Array = []
var _m: SlamMatch
var _ps: Array[SlamPlayer]
## The seats of everybody of the side who is up, people too, and the place of each seat in its side, 0 to 3.
var _side: PackedInt32Array = []
var _place: PackedInt32Array = []
var _tick: int = -1
var _next: int = 0
var _round: int = -1
var _rounds: bool = false
var _posts: Array[Post] = []
## The way each seat takes across the map: what for, the stand it leads by, and at which cut.
var _lane_key: PackedStringArray = []
var _lane_via: PackedInt32Array = []
var _lane_cut: PackedFloat32Array = []
## When the side goes in together, and since when it has been waiting to.
var _going: int = -1
var _waiting: int = -1
var _pushed: String = ""
## Whether this round goes to the site it was not meant for.
var _other: bool = false
var _alarm: PackedInt32Array = [-1, -1]
var _trade: Trade = null
var _choices: int = CHOICES
## When one of ours last looked at a stand and saw that nobody was there.
var _looked: PackedInt32Array = []
var _hills: PackedInt32Array = []
var _sites: PackedInt32Array = []
var _zones: PackedInt32Array = []
var _homes: Array[PackedInt32Array] = []

func _init(ground: BotGround, eyes: BotSights, side: int, how_good: float, seed: int) -> void:
	g = ground
	sights = eyes
	team = side
	skill = how_good
	dice.seed = seed
	orders.resize(SEATS)
	_posts.resize(SEATS)
	_lane_key.resize(SEATS)
	_lane_via.resize(SEATS)
	_lane_cut.resize(SEATS)
	_place.resize(SEATS)
	left.resize(SEATS)
	_hit.resize(SEATS)
	_looked.resize(g.n)
	for s in g.map.spots.size():
		match g.map.spots[s].kind:
			SlamK.S_HILL:
				_hills.append(s)
			SlamK.S_SITE:
				_sites.append(s)
			SlamK.S_CONTROL:
				_zones.append(s)
	# Where each end begins: the places to come back at, and then those a round of Search and Destroy begins from.
	for kind: int in [SlamK.S_SPAWN, SlamK.S_ROUND_SPAWN]:
		for end in 2:
			var l: PackedInt32Array = []
			for q in g.map.spots:
				if q.kind == kind and q.team == end:
					l.append(g.stand(Vector3(q.x, q.y, q.z)))
			_homes.append(_some(l, 4))
	forget()

func forget() -> void:
	foes.clear()
	calls.clear()
	_tick = -1
	_next = 0
	_posts.fill(null)
	orders.fill(null)
	_lane_key.fill("")
	_trade = null
	_round = -1
	_looked.fill(-9999)
	left.fill(100.0)
	_hit.fill(-9999)

static func _flat(a: Vector3, b: Vector3) -> float:
	return sqrt((a.x - b.x) * (a.x - b.x) + (a.z - b.z) * (a.z - b.z))

static func _some(l: PackedInt32Array, most: int) -> PackedInt32Array:
	if l.size() <= most:
		return l
	var out: PackedInt32Array = []
	for i in most:
		out.append(l[i * l.size() / most])
	return out

static func _feet(p: SlamPlayer) -> Vector3:
	return Vector3(p.x, p.y, p.z)

func _mid(s: int) -> Vector3:
	var q := g.map.spots[s]
	return Vector3(q.x, q.y, q.z)

func _wide(s: int) -> float:
	return maxf(g.map.spots[s].sx, g.map.spots[s].sz)

# ---- What one knows ----

## `off` is how many steps the news takes to the others.
func _know(o: SlamPlayer, seat: int, seen: bool, off: int) -> void:
	var f: Foe = foes.get(seat)
	if f == null or _tick - f.tick > 90:
		f = Foe.new()
		f.seat = seat
		f.told = _tick + off
		foes[seat] = f
	f.at = _feet(o)
	f.tick = _tick
	f.seen = seen
	f.works = o.work > 0.0
	f.stand = sights.on[seat]

## What went on in a step. `bots` are the seats that do what they are told. People play beside bots: what they see the side knows, and they count as many as anybody, but nobody gives them a job.
func hear(m: SlamMatch, ps: Array[SlamPlayer], pr: Array[SlamProj], events: Array[SlamEvent], bots: PackedInt32Array) -> void:
	_m = m
	_ps = ps
	_tick = m.tick
	_rounds = m.mode == SlamK.M_FUSE
	var now := _tick
	for i in range(calls.size() - 1, -1, -1):
		if now > calls[i].till:
			calls.remove_at(i)
		elif calls[i].stand < 0:
			_follow(calls[i])
	if (now + team) & 1 == 0:
		_look()
	for e in events:
		match e.kind:
			SlamK.E_SHOT:
				# A shot shows on the minimap.
				var by := ps[e.a]
				if by.team != team and by.alive == 1:
					var f: Foe = foes.get(e.a)
					if (f == null or now - f.tick > 12) and _ours_within(_feet(by), 48.0):
						_know(by, e.a, false, 20)
			SlamK.E_HIT:
				var by := ps[e.a]
				if by.team != team and ps[e.b].team == team and by.alive == 1:
					_know(by, e.a, foes[e.a].seen if foes.has(e.a) else false, 24)
				elif by.team == team and ps[e.b].team != team:
					# Whoever was hit long ago is well again.
					if now - _hit[e.b] > 300:
						left[e.b] = 100.0
					left[e.b] = maxf(1.0, left[e.b] - e.v)
					_hit[e.b] = now
			SlamK.E_KILL:
				var by := ps[e.a]
				if ps[e.b].team == team and by.team != team and by.alive == 1:
					_know(by, e.a, false, 12)
					_trade = Trade.new()
					_trade.foe = e.a
					_trade.at = _feet(by)
					_trade.till = now + 170
			SlamK.E_THROW:
				# It may have gone off in the hand already.
				if m.ff == 1 and ps[e.a].team == team and (e.v == SlamK.T_FRAG or e.v == SlamK.T_STUN) and pr[e.b].on == 1:
					var c := Call.new()
					c.ghost = pr[e.b].clone()
					c.reach = SlamFight.FRAG_REACH if e.v == SlamK.T_FRAG else SlamFight.STUN_REACH
					c.till = now + ceili(c.ghost.t * 60.0) + 1
					calls.append(c)
			SlamK.E_SPAWN:
				_posts[e.a] = null
				_lane_key[e.a] = ""
				foes.erase(e.a)
				left[e.a] = 100.0
	if (now + team) % 6 == 0:
		_search()
	if now >= _next:
		_next = now + 9 + (team * 4 if _next == 0 else 0)
		_side.clear()
		var ours: PackedInt32Array = []
		var nth := 0
		for i in SEATS:
			if ps[i].active == 0 or ps[i].team != team:
				continue
			_place[i] = nth
			nth += 1
			if ps[i].alive == 1:
				_side.append(i)
				if bots.has(i):
					ours.append(i)
			if not bots.has(i):
				# A person has come and taken the seat: what the bot there was told is no longer where that body goes.
				orders[i] = null
		if not ours.is_empty():
			_plan(ours)

func _ours_within(p: Vector3, r: float) -> bool:
	for u in _ps:
		if u.active == 1 and u.alive == 1 and u.team == team and SlamK.len2(u.x - p.x, u.z - p.z) < r:
			return true
	return false

func _follow(c: Call) -> void:
	for _i in AHEAD:
		SlamFight.roll(c.ghost, g.w)
		if c.ghost.t <= 0.0:
			c.at = Vector3(c.ghost.x, c.ghost.y, c.ghost.z)
			c.stand = g.stand(c.at)
			return

## What each of ours sees and hears of the others.
func _look() -> void:
	var now := _tick
	for i in SEATS:
		var o := _ps[i]
		if o.active == 0 or o.team == team:
			continue
		if o.alive == 0:
			foes.erase(i)
			continue
		var f: Foe = foes.get(i)
		if f:
			f.seen = false
		var old := f == null or now - f.tick > 40
		var loud := o.ground == 1 and SlamK.len2(o.vx, o.vz) > 6.0
		for j in SEATS:
			var u := _ps[j]
			if u.active == 0 or u.alive == 0 or u.team != team:
				continue
			var dx := o.x - u.x
			var dz := o.z - u.z
			var d := SlamK.len2(dx, dz)
			if d < 2.5 or d < 70.0 and (dx * -sin(u.yaw + u.kick_y) + dz * -cos(u.yaw + u.kick_y)) / d > 0.55:
				if sights.sees(j, i):
					_know(o, i, true, 28)
					break
			# A bomb is loud under one's hands, and boots on a run carry a room far.
			if old and d < 12.0 and (o.work > 0.0 or loud and absf(o.y - u.y) < 5.0):
				_know(o, i, false, 45)
				break
		if f and now - f.tick > 60 * 8:
			foes.erase(i)

## Which of the places somebody may sit at have been looked at.
func _search() -> void:
	for i in SEATS:
		var u := _ps[i]
		if u.active == 0 or u.alive == 0 or u.team != team or sights.on[i] < 0 or orders[i] == null:
			continue
		var fx := -sin(u.yaw)
		var fz := -cos(u.yaw)
		for k in orders[i].fear:
			if g.sees(sights.on[i], k):
				var p := g.at[k]
				if ((p.x - u.x) * fx + (p.z - u.z) * fz) / maxf(0.1, SlamK.len2(p.x - u.x, p.z - u.z)) > 0.8:
					_looked[k] = _tick

## What everybody has heard by now of the others, the latest first.
func known(age: int = 300) -> Array[Foe]:
	var l: Array[Foe] = []
	for i: int in foes:
		var f := foes[i]
		if _tick < f.told or _tick - f.tick >= age:
			continue
		var at := l.size()
		while at > 0 and l[at - 1].tick < f.tick:
			at -= 1
		l.insert(at, f)
	return l

func _near(p: Vector3, r: float, age: int = 240) -> Array[Foe]:
	var l: Array[Foe] = []
	for f in known(age):
		if _flat(f.at, p) < r and absf(f.at.y - p.y) < 5.0:
			l.append(f)
	return l

## Whether nobody of ours has looked at a place lately.
func unsure(k: int) -> bool:
	return _tick - _looked[k] > 60 * 5

# ---- Where to be ----

func _approach(to: int, end: int) -> PackedInt32Array:
	return g.approach(to, end, _rounds)

func _corners(at: int, end: int) -> PackedInt32Array:
	return g.corners(at, end, _rounds)

## Keeps to a place until its time is up or the job is another one.
func _settle(seat: int, key: String, secs: float, pick: Callable) -> int:
	var p := _posts[seat]
	if p and p.key == key and _tick < p.till:
		return p.stand
	if _choices <= 0:
		return p.stand if p else maxi(0, sights.on[seat])
	_choices -= 1
	var q := Post.new()
	q.key = key
	q.stand = pick.call()
	q.till = _tick + int(secs * 60.0 * (0.7 + dice.randf() * 0.6))
	_posts[seat] = q
	return q.stand

## Which bits of which words of a row of `views` stand for these stands.
func _mask(l: PackedInt32Array) -> PackedInt32Array:
	var out: PackedInt32Array = []
	for o in l:
		out.append(o >> 5)
		out.append(o & 31)
	return out

func _count(k: int, mask: PackedInt32Array) -> int:
	var o := k * g.row
	var views := g.views
	var many := 0
	for i in range(0, mask.size(), 2):
		many += (views[o + mask[i]] >> mask[i + 1]) & 1
	return many

## The best of many stands for somebody who wants to see without being seen, away from where the others of the side already are.
func _best(list: PackedInt32Array, seat: int, w: Wish) -> int:
	if list.is_empty():
		return maxi(0, sights.on[seat])
	var watch := _mask(_some(w.watch, 16))
	var see := _mask(_some(w.see, 6))
	var foe := known(200)
	var loose := 0.25 + (1.0 - skill) * 1.6
	var mates: PackedVector3Array = []
	for i in SEATS:
		if i != seat and _posts[i]:
			mates.append(g.at[_posts[i].stand])
	var best := list[0]
	var most := -1.0e9
	for k in _some(list, 48):
		var at := g.at[k]
		var v := dice.randf() * loose - g.bare[k] * 2.6 * w.hide
		if not watch.is_empty():
			v += minf(0.6, _count(k, watch) * 2.0 / watch.size()) * 3.2
		if not see.is_empty():
			v += _count(k, see) * 2.0 / see.size() * 1.8
		if w.near != NOWHERE:
			v -= absf(_flat(at, w.near) - w.far) * 0.11
		for o in mates:
			var d := _flat(at, o) + absf(at.y - o.y) * 2.0
			if d < w.alone:
				v -= 2.4
			elif d < w.alone * 2.0:
				v -= 0.4
		for f in foe:
			if f.stand >= 0 and g.sees(f.stand, k):
				v -= 0.7
		if not w.fear.is_empty():
			var n := 0
			for o in w.fear:
				if g.sees(o, k):
					n += 1
			v -= minf(1.0, n / 3.0) * 3.0
		if v > most:
			most = v
			best = k
	return best

static func _wish(watch: PackedInt32Array, see: PackedInt32Array = [], near: Vector3 = NOWHERE, far: float = 0.0, alone: float = 3.2, hide: float = 1.0, fear: PackedInt32Array = []) -> Wish:
	var w := Wish.new()
	w.watch = watch
	w.see = see
	w.near = near
	w.far = far
	w.alone = alone
	w.hide = hide
	w.fear = fear
	return w

## Across the map there is more than one way. Each trip takes one of those that are not much longer, away from where the others are thought to be, and `apart` from where some of ours go.
## Returns the stand to go to now.
func _through(seat: int, goal: int, key: String, apart: int = -1) -> int:
	var me := _ps[seat]
	var here := sights.on[seat]
	var done := g.along_at(me.x, me.z)
	var ends := g.along[goal]
	if _lane_key[seat] != key:
		_lane_key[seat] = key
		_lane_via[seat] = -1
		_lane_cut[seat] = 0.0
		var cut := -1
		for c: int in [1, 0, 2]:
			var k := BotGround.CUTS[c]
			if (done - k) * (ends - k) < 0.0 and absf(done - k) > 0.05 and absf(ends - k) > 0.04:
				cut = c
				break
		if cut >= 0 and here >= 0:
			var all := g.lines[cut]
			var foe := known(200)
			var cost: PackedFloat32Array = []
			var least := BotGround.NEVER
			for k in all:
				var c := g.toll(here, k) + g.toll(k, goal)
				for f in foe:
					if f.stand >= 0 and (g.sees(f.stand, k) or g.gap(f.stand, k) < 8.0):
						c += 5.0
				if apart >= 0 and g.gap(apart, k) < 11.0:
					c += 12.0
				cost.append(c)
				least = minf(least, c)
			if least < 1.0e8:
				# The longer the way around, the fewer take it.
				var sum := 0.0
				for c in cost:
					sum += exp((least - c) / 5.0)
				var r := dice.randf() * sum
				for i in all.size():
					r -= exp((least - cost[i]) / 5.0)
					if r <= 0.0:
						_lane_via[seat] = all[i]
						break
				_lane_cut[seat] = BotGround.CUTS[cut]
	var via := _lane_via[seat]
	if via >= 0 and ((done - _lane_cut[seat]) * (ends - _lane_cut[seat]) > 0.0 or _flat(_feet(me), g.at[via]) < 2.2):
		_lane_via[seat] = -1
		via = -1
	return via if via >= 0 else goal

## The way somebody of ours has taken, for those who should take another.
func _via(seat: int) -> int:
	return _lane_via[seat] if _lane_key[seat] != "" else -1

## The last stand on somebody's way to a place from which those at the place do not see them.
func _stage(seat: int, to: int, from: PackedInt32Array, far: float = 15.0) -> int:
	var here := sights.on[seat]
	if here < 0:
		return to
	var at := here
	for k in g.trail(here, to):
		var t := g.toll(k, to)
		if t < far * 0.55:
			break
		if t < far * 1.6:
			var seen := false
			for f in from:
				if g.sees(f, k):
					seen = true
					break
			if seen:
				break
		at = k
	return at

# ---- What to do ----

func _give(seat: int, stand: int, how: int, watch: PackedInt32Array = [], clear: Vector3 = NOWHERE, fear: PackedInt32Array = []) -> Order:
	return _send(seat, g.at[stand], stand, how, watch, clear, fear)

## The same for a place that is not the middle of a stand.
func _send(seat: int, goal: Vector3, stand: int, how: int, watch: PackedInt32Array = [], clear: Vector3 = NOWHERE, fear: PackedInt32Array = []) -> Order:
	var o := Order.new()
	o.goal = goal
	o.stand = stand
	o.how = how
	o.watch = watch
	o.clear = clear
	o.fear = fear
	orders[seat] = o
	return o

## The seats by how far they have to a stand, the nearest first.
func _by_way(ours: PackedInt32Array, to: int) -> PackedInt32Array:
	var out: PackedInt32Array = []
	for i in ours:
		var at := out.size()
		while at > 0 and g.toll(sights.on[out[at - 1]], to) > g.toll(sights.on[i], to):
			at -= 1
		out.insert(at, i)
	return out

func _plan(ours: PackedInt32Array) -> void:
	_choices = CHOICES
	if _m.round != _round:
		_round = _m.round
		_posts.fill(null)
		_lane_key.fill("")
		_going = -1
		_waiting = -1
		_pushed = ""
		_other = false
		_trade = null
		_alarm.fill(-1)
		foes.clear()
		_looked.fill(-9999)
	match _m.mode:
		SlamK.M_ZONE:
			_hill(ours)
		SlamK.M_FUSE:
			if _m.attack == team:
				_attack(ours)
			else:
				_defend(ours)
		SlamK.M_CTRL:
			if _m.attack == team:
				_take(ours)
			else:
				_keep(ours)
		_:
			_hunt(ours)
	_avenge(ours)

## Nobody falls for nothing: whoever is nearest goes for the one who did it while that one is still busy.
func _avenge(ours: PackedInt32Array) -> void:
	if _trade == null:
		return
	var foe: Foe = foes.get(_trade.foe)
	if _tick > _trade.till or foe == null:
		_trade = null
		return
	if _trade.by < 0:
		var least := 11.0 if _rounds else 17.0 + skill * 4.0
		for i in ours:
			var d := _flat(_feet(_ps[i]), _trade.at)
			if d < least and _ps[i].hp > 45.0 and not (orders[i] and orders[i].use):
				least = d
				_trade.by = i
		if _trade.by < 0:
			_trade = null
			return
	# Not alone against three with a bomb to look after.
	if _rounds and _side.size() == 1 and _m.thing == 3 and _m.attack == team:
		return
	if ours.has(_trade.by):
		_send(_trade.by, foe.at, maxi(0, foe.stand), PUSH, [], foe.at)

## Goes in together. Whoever is there first waits out of sight for the others, though not forever. Returns whether it is on.
func _together(key: String, group: PackedInt32Array, to: int, from: PackedInt32Array, patience: float, secs: float = 7.0, fear: PackedInt32Array = []) -> bool:
	if _pushed == key and _tick < _going + secs * 60.0:
		return true
	if _pushed != key:
		_pushed = key
		_going = -9999
		_waiting = -1
	# The place to wait may be farther off than that: whoever has come to it is ready as well.
	var ready := 0
	for i in group:
		var here := sights.on[i]
		var p := _posts[i]
		if here >= 0 and (g.toll(here, to) < 24.0 or p and p.key == "stage " + key and g.toll(here, p.stand) < 2.5):
			ready += 1
	var want := mini(group.size(), 1 + roundi(1.0 + skill))
	if ready > 0 and _waiting < 0:
		_waiting = _tick
	if ready == 0:
		_waiting = -1
	if ready >= want or _waiting >= 0 and _tick - _waiting > patience * 60.0:
		_going = _tick
		_waiting = -1
		return true
	for i in group:
		var k := _settle(i, "stage " + key, 6.0, func() -> int: return _stage(i, to, from))
		_give(i, _through(i, k, key), WAIT, from, g.at[to], fear)
	return false

## Those who go for a place: the first ones in, the last ones for whoever comes to help.
func _storm(group: PackedInt32Array, key: String, q: int, end: int, within: int, open: Vector3, fear: PackedInt32Array = []) -> void:
	var at := _mid(q)
	var mid := g.stand(at)
	var inside := g.inside(q)
	var watch := _approach(mid, end)
	var nth := 0
	for i in _by_way(group, mid):
		if nth < within:
			var k := _settle(i, "in " + key, 5.0, func() -> int: return _best(inside, i, _wish(watch, [], NOWHERE, 0.0, 2.4)))
			var there := g.gap(sights.on[i], k) < 9.0
			_give(i, _through(i, k, key), PUSH if not there or not _near(at, 9.0).is_empty() else HOLD, watch, open, fear)
		else:
			var k := _settle(i, "by " + key, 7.0, func() -> int: return _best(g.around(at, 15.0, _wide(q)), i, _wish(watch, inside, at, 9.0)))
			_give(i, _through(i, k, key), HOLD, watch, open, fear)
		nth += 1

func _busy(s: int, but: PackedInt32Array = []) -> bool:
	var inside := g.inside(s)
	for i in _side:
		if not but.has(i) and inside.has(sights.on[i]):
			return true
	return false

func _hill(ours: PackedInt32Array) -> void:
	if _hills.is_empty():
		return
	var z := _m.zone % _hills.size()
	var then := (z + 1) % _hills.size()
	var q := _hills[z]
	var after := _hills[then]
	var at := _mid(q)
	var time := _m.zone_t if _m.phase == 1 else 60.0
	var inside := g.inside(q)
	var mid := g.stand(at)
	var end := 1 - team
	var next := g.stand(_mid(after))
	# One goes ahead to the next hill, another follows, and whoever would only come for the last seconds goes there right away.
	var stay: PackedInt32Array = []
	var go: PackedInt32Array = []
	var early := 13.0 + skill * 6.0
	var nth := 0
	for i in _by_way(ours, next):
		var there := g.toll(sights.on[i], mid) / FULL
		var in_it := inside.has(sights.on[i])
		if time < early and nth == 0 and not (in_it and ours.size() < 3) or time < early - 7.0 and nth == 1 and not in_it or there > time - 4.0 or time < 2.5:
			go.append(i)
		else:
			stay.append(i)
		nth += 1
	if not go.is_empty():
		var key := "hill %d" % then
		var w := _approach(next, end)
		for i in go:
			var k := _settle(i, key, 12.0, func() -> int: return _best(g.inside(after), i, _wish(w, [], NOWHERE, 0.0, 2.4)))
			_give(i, _through(i, k, key), HOLD if g.gap(sights.on[i], k) < 6.0 else RUN, w)
	if stay.is_empty():
		return
	var key := "hill %d" % z
	var foe := _near(at, _wide(q) + 3.0)
	var lost := _m.zone_team == end
	var theirs := lost or not foe.is_empty()
	var busy := _busy(q, go)
	var open := foe[0].at if not foe.is_empty() else (at if lost else NOWHERE)
	if lost and not busy and not _together(key + " break", stay, mid, _some(inside, 6), 4.0, 7.0, _corners(mid, team)):
		return
	# The anchor stays on our side of the hill, so that we keep coming back from there.
	var anchor := stay[0]
	for i in stay:
		anchor = maxi(anchor, i)
	if stay.size() > 2 and not theirs:
		var k := _settle(anchor, key + " anchor", 12.0, func() -> int: return _anchor(anchor, at, mid, end, inside))
		_give(anchor, _through(anchor, k, key), HOLD, _approach(mid, end))
		stay.remove_at(stay.find(anchor))
	_storm(stay, key, q, end, 3 if theirs else 2, open, _corners(mid, team) if lost and not busy else PackedInt32Array())

func _anchor(seat: int, at: Vector3, mid: int, end: int, inside: PackedInt32Array) -> int:
	var homes := _some(_homes[team], 3)
	var way := func(k: int) -> float:
		var least := BotGround.NEVER
		for h in homes:
			least = minf(least, g.gap(h, k))
		return least
	var far: float = way.call(mid)
	var list: PackedInt32Array = []
	for k in g.around(at, 20.0, 7.0):
		if way.call(k) < far:
			list.append(k)
	return _best(list if not list.is_empty() else g.around(at, 14.0), seat, _wish(_approach(mid, end), _some(inside, 6)))

## The same dice for everybody of the side: they come out of the match itself.
func _roll(k: int) -> float:
	var h := (_m.seed ^ (_m.round * 7919 + k * 104729 + team * 31)) & 0xFFFFFFFF
	h = ((h ^ (h >> 15)) * 2246822519) & 0xFFFFFFFF
	h = ((h ^ (h >> 13)) * 3266489917) & 0xFFFFFFFF
	return (h ^ (h >> 16)) / 4294967296.0

func _standing(side: int) -> int:
	var n := 0
	for p in _ps:
		if p.active == 1 and p.alive == 1 and p.team == side:
			n += 1
	return n

func _attack(ours: PackedInt32Array) -> void:
	var thing := Vector3(_m.thing_x, _m.thing_y, _m.thing_z)
	var clock := SlamK.ROUND - _m.clock
	if _m.thing == 3:
		_guard(ours, thing)
		return
	# The plan of the round: all at once, by two ways, or first the map and then the site.
	var way := _roll(1)
	var rush := way < 0.25
	var split := not rush and way < 0.55
	var start := 0.0 if rush else (7.0 + _roll(2) * 8.0 if split else 13.0 + _roll(2) * 16.0)
	var them := _standing(1 - team)
	var i := 0 if _roll(0) < 0.5 else 1
	# Where the others stand thick is not where one goes, if there is time for the other site.
	if not _other and clock < 55.0 and not rush and _near(_mid(_sites[i]), 14.0, 400).size() > _near(_mid(_sites[1 - i]), 14.0, 400).size() + 1:
		_other = true
	if _other:
		i = 1 - i
	# Where one of the people takes the bomb, the others go along.
	if _m.thing == 1 and _side.has(_m.thing_by) and not ours.has(_m.thing_by):
		var a := g.toll(sights.on[_m.thing_by], g.stand(_mid(_sites[0])))
		var b := g.toll(sights.on[_m.thing_by], g.stand(_mid(_sites[1])))
		if absf(a - b) > 6.0:
			i = 0 if a < b else 1
	var q := _sites[i]
	var at := _mid(q)
	var mid := g.stand(at)
	var inside := g.inside(q)
	var watch := _approach(mid, 1)
	var key := "site %d" % i
	var fear := _corners(mid, 0)
	var has := _m.thing == 1
	var carrier := _m.thing_by if has and ours.has(_m.thing_by) else -1
	if carrier < 0 and _m.thing == 2:
		var to := g.stand(thing)
		carrier = _by_way(ours, to)[0]
		_send(carrier, thing, to, RUN).hurry = _m.phase == 1 and _near(thing, 16.0).size() < 2
	var rest := ours.duplicate()
	if carrier >= 0:
		rest.remove_at(rest.find(carrier))
	var up := _side.size() - them
	var first := rest[0] if split and not rest.is_empty() else -1
	if not (_m.phase == 1 and (clock > start or up > 0 and them < 4 or _side.size() < 3 and clock > 20.0)):
		# Ground first: places with cover on this side of the site, one of them looking where the others might come around.
		for nth in rest.size():
			var u := rest[nth]
			var trail := g.trail(sights.on[u], mid)
			var stop := g.at[trail[int(trail.size() * (0.62 if split and nth == 0 else 0.55))]]
			var k := _settle(u, key + " ground", 14.0, func() -> int: return _best(g.around(stop, 13.0), u, _wish(watch, [], stop, 0.0, 3.2, 1.0, fear)))
			_give(u, _through(u, k, key, _via(first) if nth and first >= 0 else -1), HOLD if g.gap(sights.on[u], k) < 5.0 else RUN, watch, NOWHERE, fear)
		if carrier >= 0 and has:
			_behind(carrier, rest[-1] if not rest.is_empty() else carrier, key, 10.0, watch, [])
		return
	var foe := _near(at, 13.0)
	var open := foe[0].at if not foe.is_empty() else NOWHERE
	# Whoever still has to fetch the bomb does not wait outside with the others.
	var band := rest.duplicate()
	if carrier >= 0 and rest.size() < 2 and has:
		band.append(carrier)
	if not rush and clock < 55.0 and up < 2 and not band.is_empty() and not _busy(q) and not _together(key + " in", band, mid, _some(inside, 6), 2.0 if up > 0 else 5.0, 40.0, fear):
		if carrier >= 0 and has and rest.size() > 1:
			_behind(carrier, rest[0], key, 6.0, watch, fear)
		return
	for nth in rest.size():
		var u := rest[nth]
		var k := _settle(u, key + " clear", 6.0, func() -> int: return _best(inside if nth == 0 else g.around(at, 12.0), u, _wish(watch, _some(inside, 5), at, 6.0 if nth else 0.0)))
		_give(u, _through(u, k, key + " go", _via(first) if first >= 0 and u != first else -1), HOLD if g.gap(sights.on[u], k) < 4.0 else PUSH, watch, open, fear if foe.is_empty() else PackedInt32Array())
	if carrier < 0 or not has:
		return
	# The bomb goes in behind the first of them, to the corner of the site one is least seen in.
	var spot := g.map.spots[q]
	var k := _settle(carrier, key + " plant", 20.0, func() -> int:
		var deep: PackedInt32Array = []
		for o in inside:
			if _within(spot, g.at[o], 0.75):
				deep.append(o)
		return _best(deep if not deep.is_empty() else inside, carrier, _wish([], [], NOWHERE, 0.0, 0.5, 2.0)))
	var here := sights.on[carrier]
	var lead := rest.is_empty() or clock > 55.0 or up > 1
	for u in _side:
		if u != carrier and g.toll(sights.on[u], mid) < 13.0:
			lead = true
	var there := _within(spot, _feet(_ps[carrier]), 0.05) and (g.gap(here, k) < 1.8 or foe.is_empty() and g.gap(here, k) < 3.0)
	if not lead and g.toll(here, mid) < 20.0 and g.toll(here, mid) > 6.0:
		_give(carrier, here, WAIT, watch)
	else:
		var o := _give(carrier, _through(carrier, k, key + " go", _via(first) if first >= 0 else -1), PUSH, watch, NOWHERE, fear)
		o.use = there and _ps[carrier].ground == 1
		o.hurry = there

## Whoever has the bomb stays near one of the others.
func _behind(carrier: int, lead: int, key: String, secs: float, watch: PackedInt32Array, fear: PackedInt32Array) -> void:
	var k := _settle(carrier, key + " back", secs, func() -> int: return _best(g.around(_feet(_ps[lead]), 9.0), carrier, _wish(watch)))
	_give(carrier, k, HOLD, watch, NOWHERE, fear)

static func _within(q: SlamSpot, p: Vector3, by: float) -> bool:
	return absf(p.x - q.x) < q.sx - by and absf(p.z - q.z) < q.sz - by and p.y > q.y - 0.6 and p.y < q.y + q.sy

## The bomb is down: everybody has it in sight from somewhere else, and whoever kneels at it is the one to shoot.
func _guard(ours: PackedInt32Array, bomb: Vector3) -> void:
	var at := g.stand(bomb)
	var watch := _approach(at, 1)
	# One hears them at it, or sees them.
	var busy := false
	for f in known(60):
		if f.works:
			busy = true
	var look := _some(watch, 10)
	look.append(at)
	for i in ours:
		var here := sights.on[i]
		var k := _settle(i, "guard", 16.0, func() -> int: return _best(_over(at, g.around(bomb, 19.0, 5.0)), i, _wish(watch, [at], NOWHERE, 0.0, 6.0, 1.8 if _side.size() == 1 else 1.0)))
		if busy:
			_give(i, here if g.sees(here, at) else at, PUSH, [at], bomb)
			continue
		# Nobody stays to be blown up.
		if _m.thing_t < 2.5 and _flat(_feet(_ps[i]), bomb) < 12.0:
			k = _settle(i, "away", 4.0, func() -> int: return _best(g.around(bomb, 26.0, 13.0), i, _wish([], [], _feet(_ps[i]))))
		_give(i, k, HOLD if g.gap(here, k) < 2.0 else RUN, look)

## Those from which one sees a stand, or all of them if that leaves hardly any.
func _over(at: int, list: PackedInt32Array) -> PackedInt32Array:
	var out: PackedInt32Array = []
	for k in list:
		if g.sees(k, at):
			out.append(k)
	return out if out.size() > 5 else list

func _defend(ours: PackedInt32Array) -> void:
	var thing := Vector3(_m.thing_x, _m.thing_y, _m.thing_z)
	var them := _standing(1 - team)
	if _m.thing == 3:
		_retake(ours, thing, them)
		return
	# Two and two, three and one, or one of them in the middle.
	var set := _roll(3)
	var sit: Array = [0, 0, 1, 1] if set < 0.45 else ([0, 0, 0, 1] if set < 0.6 else ([0, 1, 1, 1] if set < 0.75 else [0, 1, 2, 0 if _roll(4) < 0.5 else 1]))
	var heat: Array[int] = []
	for i in 2:
		var at := _mid(_sites[i])
		var n := _near(at, 19.0, 420).size()
		# Where the bomb is one only knows from whoever has seen its carrier.
		if _m.thing == 1 and foes.has(_m.thing_by):
			var f := foes[_m.thing_by]
			if _tick >= f.told and _tick - f.tick < 120 and _flat(f.at, at) < 22.0:
				n += 2
		if n >= 2:
			_alarm[i] = _tick
		heat.append(n)
	var hot := 0 if heat[0] >= 2 and heat[0] > heat[1] else (1 if heat[1] >= 2 and heat[1] > heat[0] else -1)
	for u in ours:
		var here := sights.on[u]
		var i: int = sit[_place[u] % 4]
		# Help comes when it is clear where they are, but not everybody leaves.
		if hot >= 0 and i != hot:
			var others := false
			for o in ours:
				if o != u and sit[_place[o] % 4] == i:
					others = true
			if heat[hot] >= 3 or others or i == 2:
				i = hot
		if i == 2:
			var line := g.lines[1]
			var k := _settle(u, "middle", 18.0, func() -> int: return _best(_middle(), u, _wish(line, [], NOWHERE, 0.0, 3.2, 1.2)))
			var look := _some(g.lines[0], 6)
			look.append_array(_some(line, 8))
			_give(u, k, HOLD if g.gap(here, k) < 2.0 else RUN, look)
			continue
		var q := _sites[i]
		var at := _mid(q)
		var mid := g.stand(at)
		var watch := _approach(mid, 0)
		var foe := _near(at, 10.0)
		var mates := 0
		for o in _side:
			if _flat(_feet(_ps[o]), at) < 14.0:
				mates += 1
		# Nobody falls alone against three: the site is given up, and taken back together.
		if them > _side.size() + 1 or heat[i] > mates + 1 and mates < 2:
			var back := _settle(u, "off %d" % i, 12.0, func() -> int:
				return _best(_off_site(q), u, _wish(g.inside(q), [], at, 17.0, 3.2, 2.0, watch)))
			_give(u, back, HOLD if g.gap(here, back) < 2.5 else RUN, g.inside(q))
			continue
		# Whoever defends lets them come, but now and then somebody goes to meet them.
		var k := _settle(u, "site %d" % i, 20.0, func() -> int:
			return _best(_on_site(q, MEETS if _roll(10 + u) < 0.2 else 3.0), u, _wish(watch, _some(g.inside(q), 5), at, 7.0)))
		_give(u, k, HOLD if g.gap(here, k) < 2.5 else (PUSH if not foe.is_empty() and g.gap(here, k) < 14.0 else RUN), watch, foe[0].at if not foe.is_empty() else NOWHERE)

## Everything near the line across the middle of the map.
func _middle() -> PackedInt32Array:
	return g.once("middle", func() -> PackedInt32Array:
		var l: PackedInt32Array = []
		for o in g.lines[1]:
			l.append_array(g.around(g.at[o], 5.0))
		return l)

## Puts the lists together that are the same in every match, so that nobody waits for them during one.
static func warm(ground: BotGround) -> void:
	var q := BotSquad.new(ground, BotSights.new(ground), 0, 0.6, 1)
	q._middle()
	for s in q._sites:
		q._off_site(s)
		q._on_site(s, 3.0)
		q._on_site(s, MEETS)

## Where to wait for the others of the side once a site is given up, and where to hold it from.
func _off_site(s: int) -> PackedInt32Array:
	return _front(_mid(s), g.stand(_mid(s)), 26.0, 11.0, 3.0, 4)

func _on_site(s: int, far: float) -> PackedInt32Array:
	return _front(_mid(s), g.stand(_mid(s)), 15.0, 0.0, far, 6)

## Stands around a site that are no nearer to where the attackers come from than the site is, but for `far` metres. All of them where fewer than `least` are left.
func _front(at: Vector3, mid: int, r: float, from: float, far: float, least: int) -> PackedInt32Array:
	return g.once("front %d %d %d" % [mid, int(from), int(far)], func() -> PackedInt32Array: return _no_nearer(at, mid, r, from, far, least))

func _no_nearer(at: Vector3, mid: int, r: float, from: float, far: float, least: int) -> PackedInt32Array:
	var homes := _homes[2]
	var way := BotGround.NEVER
	for h in homes:
		way = minf(way, g.toll(h, mid))
	var all := g.around(at, r, from)
	var out: PackedInt32Array = []
	for k in all:
		var t := BotGround.NEVER
		for h in homes:
			t = minf(t, g.toll(h, k))
		if t > way - far:
			out.append(k)
	return out if out.size() > least else all

func _retake(ours: PackedInt32Array, thing: Vector3, them: int) -> void:
	var at := g.stand(thing)
	var time := _m.thing_t
	var group := _by_way(ours, at)
	var key := "retake"
	var fear := _corners(at, 1)
	var foe := _near(thing, 16.0)
	var clear := foe[0].at if not foe.is_empty() else thing
	var works := false
	for u in group:
		if _ps[u].work > 0.0:
			works = true
	if time < SlamK.DEFUSE - 0.3 and them > 0 and not works:
		for u in group:
			var k := _settle(u, "save", 8.0, func() -> int: return _best(g.around(thing, 30.0, 14.0), u, _wish([], [], _feet(_ps[u]), 0.0, 3.2, 2.0)))
			_give(u, k, HOLD, [at])
		return
	if them > 0 and not works and not _together(key, group, at, [at], minf(9.0, maxf(0.0, time - 20.0)), 60.0, fear):
		return
	var seen := false
	for f in foe:
		if f.seen:
			seen = true
	var about := _some(g.around(thing, 20.0, 8.0), 32)
	for nth in group.size():
		var u := group[nth]
		if nth == 0:
			var p := _ps[u]
			var here := SlamK.len2(p.x - thing.x, p.z - thing.z) < 1.25 and absf(p.y - thing.y) < 1.1
			var o: Order
			if here:
				o = _send(u, _feet(p), sights.on[u], HOLD, [], clear, fear)
			else:
				var k := _through(u, at, key)
				o = _send(u, thing if k == at else g.at[k], k, PUSH, [], clear, fear)
			o.use = here and (them == 0 or not seen or time < 13.0)
			o.hurry = them == 0
		else:
			var k := _settle(u, key, 6.0, func() -> int: return _best(g.around(thing, 13.0, 3.0), u, _wish(about, [at])))
			_give(u, _through(u, k, key, _via(group[0])), PUSH, about, clear, fear)

func _done(i: int) -> float:
	return _m.cap_a if i == 0 else _m.cap_b

func _take(ours: PackedInt32Array) -> void:
	if _zones.size() < 2 or _m.cap_a >= 1.0 and _m.cap_b >= 1.0:
		return
	# All of them at one zone, then at the other. When it is held too well they turn around.
	var both := _m.cap_a < 1.0 and _m.cap_b < 1.0
	var i := 0 if _roll(0) < 0.5 else 1
	if _done(i) >= 1.0:
		i = 1 - i
	if both and int((SlamK.ROUND - _m.clock) / 34.0) % 2 == 1 and fmod(_done(i), 1.0 / 3.0) < 0.02:
		i = 1 - i
	var q := _zones[i]
	var at := _mid(q)
	var mid := g.stand(at)
	var inside := g.inside(q)
	var key := "zone %d" % i
	var foe := _near(at, _wide(q) + 7.0)
	var held := _m.at_a if i == 0 else _m.at_b
	var busy := _busy(q)
	var rush := _m.clock < 14.0
	if not busy and not rush and not _together(key, ours, mid, _some(inside, 6), 5.0, 9.0, _corners(mid, 0)):
		return
	# One of them looks into the other zone, so nobody there can come and help.
	var rest := ours.duplicate()
	if ours.size() == 4 and both and not rush and _roll(5) < 0.5:
		for u in ours:
			if _place[u] != 2:
				continue
			var o := _zones[1 - i]
			var name := "lurk %d" % i
			var k := _settle(u, name, 12.0, func() -> int: return _best(g.around(_mid(o), 17.0, 5.0), u, _wish(_approach(g.stand(_mid(o)), 1), g.inside(o))))
			_give(u, _through(u, k, name), HOLD if g.gap(sights.on[u], k) < 3.0 else RUN, g.inside(o))
			rest.remove_at(rest.find(u))
	_storm(rest, key, q, 1, 4 if rush or not foe.is_empty() else (2 if held == team else 3), foe[0].at if not foe.is_empty() else (at if held == 1 - team else NOWHERE), _corners(mid, 0) if not busy and foe.is_empty() else PackedInt32Array())

func _keep(ours: PackedInt32Array) -> void:
	if _zones.size() < 2 or _m.cap_a >= 1.0 and _m.cap_b >= 1.0:
		return
	var both := _m.cap_a < 1.0 and _m.cap_b < 1.0
	var held: Array[int] = [_m.at_a, _m.at_b]
	var taken: Array[bool] = []
	var many: Array[int] = []
	for i in 2:
		taken.append(_done(i) < 1.0 and (held[i] == 1 - team or held[i] == 2))
		many.append(_near(_mid(_zones[i]), 14.0, 300).size())
	for u in ours:
		var i := _place[u] % 2 if both else (0 if _m.cap_a < 1.0 else 1)
		var o := 1 - i
		# The other half comes when a zone falls or many are at it, unless they have their own hands full.
		if both and not taken[i] and many[i] == 0 and (taken[o] and (fmod(_done(o), 1.0 / 3.0) > 0.05 or many[o] > 1) or many[o] > 2) and _place[u] % 4 != (2 if i == 0 else 3):
			i = o
		var q := _zones[i]
		var at := _mid(q)
		var inside := g.inside(q)
		var mid := g.stand(at)
		var watch := _approach(mid, 0)
		var foe := _near(at, _wide(q) + 2.0)
		var mates := 0
		for x in _side:
			if _flat(_feet(_ps[x]), at) < 17.0:
				mates += 1
		if taken[i] and (mates > 1 or held[i] == 2 or mates >= foe.size() or fmod(_done(i), 1.0 / 3.0) > 0.16):
			var name := "back %d" % i
			var k := _settle(u, name, 4.0, func() -> int: return _best(inside, u, _wish(watch, [], NOWHERE, 0.0, 2.0)))
			_give(u, _through(u, k, name), PUSH, watch, foe[0].at if not foe.is_empty() else at)
			continue
		# Two who see the zone from two sides, and neither of them in it.
		var name := "keep %d" % i
		var k := _settle(u, name, 14.0, func() -> int: return _best(g.around(at, 16.0, 3.0), u, _wish(watch, _some(inside, 6), at, 8.0, 6.0)))
		_give(u, _through(u, k, name), HOLD if g.gap(sights.on[u], k) < 2.5 else RUN, watch, foe[0].at if not foe.is_empty() else NOWHERE)

## Two and two over the map, from one good place to the next, and together at whoever is found.
func _hunt(ours: PackedInt32Array) -> void:
	# The end of the map the others come back at now.
	var own := SlamTeam.half(_m, team) if _m.mode == SlamK.M_TEAM else team
	for pair in 2:
		var two: PackedInt32Array = []
		var mid := Vector3.ZERO
		for u in ours:
			if _place[u] & 1 == pair:
				two.append(u)
				mid += _feet(_ps[u])
		if two.is_empty():
			continue
		mid /= two.size()
		var foe: Foe = null
		for f in known(260):
			if f.stand >= 0 and _flat(f.at, mid) < (_flat(foe.at, mid) if foe else 32.0):
				foe = f
		if foe:
			for u in two:
				var k := _settle(u, "on %d %d" % [foe.seat, foe.stand >> 4], 4.0, func() -> int: return _best(g.around(foe.at, 16.0, 4.0), u, _wish([], [foe.stand], _feet(_ps[u]), 0.0, 5.0)))
				_give(u, k, HOLD if g.gap(sights.on[u], k) < 2.0 else PUSH, [foe.stand], foe.at)
			continue
		var lead := two[0]
		var was := _posts[lead].stand if _posts[lead] else -1
		var stop := _settle(lead, "sweep %d" % pair, 9.0, func() -> int:
			var now := g.along_at(_ps[lead].x, _ps[lead].z)
			var to := 0.72 - dice.randf() * 0.5 if own else 0.28 + dice.randf() * 0.5
			var list: PackedInt32Array = []
			for k in range(0, g.n, 3):
				if absf(g.along[k] - to) < 0.09:
					list.append(k)
			return _best(list, lead, _wish(g.lines[(1 if now < 0.5 else 2) if own == 0 else (1 if now > 0.5 else 0)], [], NOWHERE, 0.0, 3.2, 1.2)))
		if was != stop:
			_lane_key[lead] = ""
		var watch := _approach(stop, 1 - own)
		for nth in two.size():
			var u := two[nth]
			var k := stop
			if nth:
				k = _settle(u, "with %d" % stop, 12.0, func() -> int: return _best(g.around(g.at[stop], 9.0, 2.0), u, _wish(watch)))
			_give(u, _through(u, k, "sweep %d" % stop), HOLD if g.gap(sights.on[u], k) < 2.0 else RUN, watch)
