class_name SlamSpawns
extends SlamK
## Where people come back in Hardpoint and Control, and where a round begins: core/spawns.blood. The rule, for whoever wants to read a match:
##
## 1. A place is SHUT while an enemy is within 12 metres of it or has it in sight. Nobody comes back there. If every place is shut, one waits up to two seconds for the first to open.
## 2. A place is BLOCKED by an enemy who stands within 30 metres of it with none of ours nearer. The closer they stand the more, and more still while their side has the hill.
## 3. One of ours who stays back is an ANCHOR: the others come back within 20 metres of them, whichever end of the map that is. Whoever stands in the hill or next to it anchors nothing.
## 4. Without any of that a side comes back at its own end, never right beside the hill, and not where one just fell.
##
## So in Hardpoint a side that has the hill and sends one player out in front of the others' places turns the map round: the others come back at the far end.
## In Control nobody ever leaves their own end. There the rule only says which place of it. Team Deathmatch has a rule of its own, in team.gd.

const SHUT: float = 12.0
const BLOCK: float = 30.0
const ANCHOR: float = 20.0
## How long one waits for a place to open.
const PATIENCE: float = 2.0
## What a place is worth where nobody comes back at all, and below what it is shut.
const NEVER: float = -INF
const SHUT_BELOW: float = -500.0

## Whether a match is played in rounds in which the two sides change ends.
static func by_rounds(mode: int) -> bool:
	return mode == M_FUSE or mode == M_CTRL

## The end of the map a side starts from. Whoever attacks always comes from the first.
static func end_of(m: SlamMatch, team: int) -> int:
	if not by_rounds(m.mode):
		return team
	return 0 if team == m.attack else 1

## The first of those that are worth the most.
static func most(worth: PackedFloat64Array) -> int:
	var best := NEVER
	var pick := 0
	for s in worth.size():
		if worth[s] > best:
			best = worth[s]
			pick = s
	return pick

## The place for player `i`, and whether it is shut like all the others: [int, bool]. Whoever still `waits` when every place is shut does not care which one it is, and is not told.
##
## As in `SlamTeam.behind`, the place that is worth the most so far is asked about the next enemy until nothing is left to ask about it: the same place as in the original, which
## goes through all of them. An enemy keeps anybody from coming back where he is too near (rule 1), which is known without a ray, or where a place lies before his eyes.
static func come_back(m: SlamMatch, ps: Array[SlamPlayer], spots: Array[SlamSpot], w: SlamWorld, i: int, waits: bool = false) -> Array:
	var me := ps[i]
	var turns := m.mode == M_ZONE
	var own := end_of(m, me.team)
	var hill := spots[SlamModes.find(spots, S_HILL, m.zone)] if turns else spots[0]
	var block: float = 3.2 if turns and m.zone_team == 1 - me.team else 2.0
	var mates: Array[SlamPlayer] = []
	var foes: Array[SlamPlayer] = []
	# Which of ours are anchors.
	var holds: PackedInt32Array = []
	for j in SEATS:
		var o := ps[j]
		if j == i or o.active == 0 or o.alive == 0:
			continue
		if o.team == me.team:
			mates.append(o)
			holds.append(1 if not turns or len2(o.x - hill.x, o.z - hill.z) > 14.0 else 0)
		else:
			foes.append(o)
	var many := foes.size()
	var worth: PackedFloat64Array = []
	worth.resize(spots.size())
	worth.fill(NEVER)
	# How far each enemy is from each place.
	var far: PackedFloat64Array = []
	far.resize(spots.size() * many)
	for s in spots.size():
		var q := spots[s]
		# A few places lie a little further on than the others. They are for when those are shut or blocked.
		if q.kind != S_SPAWN and q.kind != S_FORWARD_SPAWN or not turns and q.team != own:
			continue
		var qx := q.x
		var qz := q.z
		var v := dice(m.tick * 31 + s * 7 + m.seed) * 2.0 - (14.0 if q.kind == S_FORWARD_SPAWN else 0.0)
		if turns:
			v += 24.0 if q.team == own else (8.0 if q.team > 1 else 0.0)
			v -= hi(20.0 - len2(hill.x - qx, hill.z - qz), 0.0) * 3.0
		if len2(me.x - qx, me.z - qz) < 13.0:
			v -= 12.0
		var mate: float = 99.0
		var anchor: float = 99.0
		for k in mates.size():
			var o := mates[k]
			var x := o.x - qx
			var z := o.z - qz
			var d := sqrt(x * x + z * z)
			if d < 1.3:
				v -= 500.0
			if d < mate:
				mate = d
			if d < anchor and holds[k] == 1:
				anchor = d
		if anchor < ANCHOR:
			v += 22.0
		for k in many:
			var o := foes[k]
			var x := o.x - qx
			var z := o.z - qz
			var d := sqrt(x * x + z * z)
			far[s * many + k] = d
			if d >= BLOCK:
				v -= 200.0 / d
				continue
			v -= 200.0 / (d if d > 4.0 else 4.0) + (BLOCK - d) * (block if d < mate else 0.8)
			if d < SHUT:
				v -= 1000.0
			if d < 1.3:
				v -= 500.0
		worth[s] = NEVER if waits and v < SHUT_BELOW else v
	if many > 0:
		_look(spots, w, foes, far, worth, waits)
	var pick := most(worth)
	return [pick, worth[pick] < SHUT_BELOW]

## Takes from what the places are worth what the eyes of the enemies take, as far as it has to be known to say which one is worth the most.
static func _look(spots: Array[SlamSpot], w: SlamWorld, foes: Array[SlamPlayer], far: PackedFloat64Array, worth: PackedFloat64Array, waits: bool) -> void:
	var many := foes.size()
	# For how many rounds of questions each place has been asked about: first whether each of them sees it, then whether they will where they are a second later.
	var asked: PackedInt32Array = []
	asked.resize(spots.size())
	# What was in the way of each enemy the last time, for this place and for any.
	var here: PackedInt32Array = []
	here.resize(spots.size() * many)
	here.fill(SlamSight.CLEAR)
	var last: PackedInt32Array = []
	last.resize(many)
	last.fill(SlamSight.CLEAR)
	while true:
		var s := most(worth)
		if worth[s] == NEVER:
			return
		var q := spots[s]
		var lost: float = 0.0
		while lost == 0.0:
			var n := asked[s]
			if n >= many * 2:
				return
			asked[s] = n + 1
			var k := n % many
			var at_ := s * many + k
			var d := far[at_]
			if d < SHUT or d > 80.0:
				continue
			var o := foes[k]
			var eye := o.y + o.height - EYE
			if n < many:
				var b := SlamSight.blocker(w, o.x, eye, o.z, q.x, q.y + 1.65, q.z, last[k], SlamSight.CLEAR)
				if b != SlamSight.CLEAR:
					b = SlamSight.blocker(w, o.x, eye, o.z, q.x, q.y + 1.0, q.z, b, SlamSight.CLEAR)
				here[at_] = b
				if b == SlamSight.CLEAR:
					lost = 1000.0
				else:
					last[k] = b
			elif d < 60.0 and here[at_] != SlamSight.CLEAR and SlamSight.blocker(w, o.x + o.vx, eye, o.z + o.vz, q.x, q.y + 1.4, q.z, here[at_], last[k]) == SlamSight.CLEAR:
				lost = 24.0
		worth[s] -= lost
		if waits and worth[s] < SHUT_BELOW:
			worth[s] = NEVER

## The place to begin a round or the match from: the own end, and nobody on top of anybody.
static func line_up(m: SlamMatch, ps: Array[SlamPlayer], spots: Array[SlamSpot], i: int) -> int:
	var own := end_of(m, ps[i].team)
	var best: float = -100000.0
	var pick: int = 0
	for s in spots.size():
		var q := spots[s]
		if q.kind != (S_ROUND_SPAWN if m.mode == M_FUSE else S_SPAWN):
			continue
		var v := dice(m.tick * 31 + s * 7 + m.seed) * 4.0 + (1000.0 if q.team == own else 0.0)
		for j in SEATS:
			var o := ps[j]
			if j == i or o.active == 0 or o.alive == 0:
				continue
			var d := len2(o.x - q.x, o.z - q.z)
			if d < 1.3:
				v -= 500.0
			elif o.team == ps[i].team and d < 16.0:
				v += 5.0
		if v > best:
			best = v
			pick = s
	return pick

## Puts a player back into the match. False when every place is shut and they still have the patience to wait.
static func place(m: SlamMatch, ps: Array[SlamPlayer], spots: Array[SlamSpot], w: SlamWorld, i: int, log: SlamLog) -> bool:
	var open := m.mode != M_FUSE and m.phase == 1
	var to: int = 0
	if not open:
		to = line_up(m, ps, spots, i)
	elif m.mode == M_TEAM:
		to = SlamTeam.behind(m, ps, spots, w, i)
	else:
		var waits := ps[i].spawn_t > 0.0 - PATIENCE
		var back := come_back(m, ps, spots, w, i, waits)
		if back[1] and waits:
			return false
		to = back[0]
	var q := spots[to]
	var me := ps[i]
	SlamModes.dress(me)
	me.x = q.x
	me.y = q.y
	me.z = q.z
	me.yaw = face_goal(m, spots, w, q)
	me.pitch = 0.0
	me.spawn_t = 0.0
	me.safe_t = 0.6 if open else 0.0
	say(log, at(E_SPAWN, i, 0, 0, q.x, q.y, q.z))
	return true

static func open_way(w: SlamWorld, q: SlamSpot, yaw: float) -> bool:
	var y := q.y + 1.62
	for k in 3:
		var a := yaw + (float(k) - 1.0) * 0.25
		var h := SlamWorld.cast(w, q.x, y, q.z, 0.0 - sin(a), 0.0, 0.0 - cos(a), 4.5, CLIP)
		if h.hit == 1 and h.t < 4.5:
			return false
	return true

## Turns a returning player toward the active zone when that way is clear.
static func face_goal(m: SlamMatch, spots: Array[SlamSpot], w: SlamWorld, q: SlamSpot) -> float:
	if m.mode != M_ZONE:
		return q.yaw
	var z := spots[SlamModes.find(spots, S_HILL, m.zone)]
	var dx := z.x - q.x
	var dz := z.z - q.z
	if len2(dx, dz) < 2.0:
		return q.yaw
	var goal := atan2(0.0 - dx, 0.0 - dz)
	if open_way(w, q, goal):
		return goal
	if open_way(w, q, goal + 0.4):
		return goal + 0.4
	if open_way(w, q, goal - 0.4):
		return goal - 0.4
	if open_way(w, q, goal + 0.8):
		return goal + 0.8
	if open_way(w, q, goal - 0.8):
		return goal - 0.8
	return q.yaw
