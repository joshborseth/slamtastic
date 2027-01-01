class_name SlamTeam
extends SlamK
## Team Deathmatch: the score is who went down. core/team.blood.

## Every death counts for the other side, whoever or whatever did it: nobody jumps into the sea to keep a kill from them.
static func fell(m: SlamMatch, team: int) -> void:
	if team == 0:
		m.score_b += 1
	else:
		m.score_a += 1

## Where the two ends of the map are: the middle of each side's spawns. [x0, z0, x1, z1].
static func ends(spots: Array[SlamSpot]) -> Array:
	var x: PackedFloat64Array = [0.0, 0.0]
	var z: PackedFloat64Array = [0.0, 0.0]
	var n: PackedFloat64Array = [0.0, 0.0]
	for q in spots:
		if q.kind != S_SPAWN or q.team > 1:
			continue
		var t := q.team
		x[t] = x[t] + q.x
		z[t] = z[t] + q.z
		n[t] = n[t] + 1.0
	return [x[0] / hi(n[0], 1.0), z[0] / hi(n[0], 1.0), x[1] / hi(n[1], 1.0), z[1] / hi(n[1], 1.0)]

## Which end a side comes in at now. `SlamMatch.zone` is 1 while they have changed ends.
static func half(m: SlamMatch, team: int) -> int:
	return team if m.zone == 0 else 1 - team

## Runs before the score is looked at.
static func team_rules(m: SlamMatch, ps: Array[SlamPlayer], spots: Array[SlamSpot]) -> void:
	change_ends(m, ps, spots)
	var a := m.score_a
	var b := m.score_b
	if a < m.limit and b < m.limit:
		return
	# Two who took each other down with the last point to win: the next one decides.
	if a == b:
		m.limit = a + 1
		if m.overtime == 0:
			m.clock = 120.0
		m.overtime = 1
		return
	# One grenade can take two. The score still ends on the number everybody played for.
	if a > b and b < m.limit:
		m.score_a = m.limit
	if b > a and a < m.limit:
		m.score_b = m.limit

## Whoever is overrun at their own end does not come back into the arms of those who did it: the two sides change ends.
## `zone_acc` is for how long an end has been lost, `zone_t` how long until they may change again.
static func change_ends(m: SlamMatch, ps: Array[SlamPlayer], spots: Array[SlamSpot]) -> void:
	m.zone_t = down(m.zone_t)
	var of := ends(spots)
	var x0: float = of[0]
	var z0: float = of[1]
	var x1: float = of[2]
	var z1: float = of[3]
	var long := hi(len2(x1 - x0, z1 - z0), 1.0)
	# Of each side, how many stand before their own end and how many are deep in the other one's.
	var home: PackedInt32Array = [0, 0]
	var deep: PackedInt32Array = [0, 0]
	for i in SEATS:
		var p := ps[i]
		if p.active == 0 or p.alive == 0:
			continue
		# How far down the map from the first end, 0 to 1.
		var k := ((p.x - x0) * (x1 - x0) + (p.z - z0) * (z1 - z0)) / (long * long)
		var from_own := k if half(m, p.team) == 0 else 1.0 - k
		if from_own < 0.4:
			home[p.team] += 1
		var from_theirs := k if half(m, 1 - p.team) == 0 else 1.0 - k
		if from_theirs < 0.25:
			deep[p.team] += 1
	var lost := false
	for t in 2:
		if deep[1 - t] > 1 and deep[1 - t] > home[t]:
			lost = true
	m.zone_acc = m.zone_acc + DT if lost else 0.0
	if m.zone_acc < 0.7 or m.zone_t > 0.0:
		return
	m.zone = 1 - m.zone
	m.zone_acc = 0.0
	# Often enough to be safe, seldom enough to know where they are.
	m.zone_t = 20.0

## Where to come back: at the own end or behind the own front, near somebody of ours, where no enemy sees it or will in a moment, nor the first steps
## away from it, and neither in anybody's back nor where we have just been shot.
##
## The original goes through the places one after the other. Here each is first worth what it is without any ray, and every ray can only take something away:
## so the place that is worth the most so far is asked about the next ray, again and again, until one is worth the most with nothing left to ask. That is the same
## place, and most of the others never need a ray.
static func behind(m: SlamMatch, ps: Array[SlamPlayer], spots: Array[SlamSpot], w: SlamWorld, i: int) -> int:
	var me := ps[i]
	var side := half(m, me.team)
	# Everybody there is, side by side: who is down and ours, who stands and is ours, and the enemies.
	var fallen: Array[SlamPlayer] = []
	var mates: Array[SlamPlayer] = []
	var foes: Array[SlamPlayer] = []
	for j in SEATS:
		var o := ps[j]
		if j == i or o.active == 0:
			continue
		if o.alive == 0:
			if o.team == me.team:
				fallen.append(o)
		elif o.team == me.team:
			mates.append(o)
		else:
			foes.append(o)
	var many := foes.size()
	# Which way each enemy looks.
	var look_x: PackedFloat64Array = []
	var look_z: PackedFloat64Array = []
	for o in foes:
		look_x.append(0.0 - sin(o.yaw))
		look_z.append(0.0 - cos(o.yaw))
	var worth: PackedFloat64Array = []
	worth.resize(spots.size())
	worth.fill(SlamSpawns.NEVER)
	# How far each enemy is from each place.
	var far: PackedFloat64Array = []
	far.resize(spots.size() * many)
	for s in spots.size():
		var q := spots[s]
		if q.kind != S_SPAWN and q.kind != S_FORWARD_SPAWN:
			continue
		var qx := q.x
		var qz := q.z
		var v := dice(m.tick * 31 + s * 7 + m.seed) * 4.0
		if q.kind == S_FORWARD_SPAWN:
			v += 4.0
		v += 26.0 if q.team == side else (8.0 if q.team > 1 else 0.0)
		if len2(me.x - qx, me.z - qz) < 14.0:
			v -= 10.0
		var near: float = 99.0
		var mate: float = 99.0
		for o in fallen:
			if len2(o.x - qx, o.z - qz) < 10.0:
				v -= 6.0
		for o in mates:
			var x := qx - o.x
			var z := qz - o.z
			var d := sqrt(x * x + z * z)
			if d < 1.6:
				v -= 500.0
			# Somebody under fire is no company.
			if d < 14.0 and o.regen_t > 2.0:
				v -= 8.0
			elif d < mate:
				mate = d
		for k in many:
			var o := foes[k]
			var x := qx - o.x
			var z := qz - o.z
			var d := sqrt(x * x + z * z)
			far[s * many + k] = d
			if d < near:
				near = d
			if d >= 45.0:
				v -= 200.0 / d
				continue
			v -= 200.0 / (d if d > 4.0 else 4.0) + (32.0 - d if d < 32.0 else 0.0) * 2.5
			var close := d if d > 0.1 else 0.1
			# Nor right in the way of somebody who runs at it.
			var comes := (o.vx * x + o.vz * z) / close
			if comes > 2.0:
				v -= comes * 2.0
			# Behind somebody's back is a gift nobody has earned.
			if d < 26.0 and (x * look_x[k] + z * look_z[k]) / close < -0.2:
				v -= 14.0
		v += 9.0 if mate < 24.0 else (4.0 if mate < 36.0 else 0.0)
		# Not across the whole map from the fight either.
		if near < 90.0:
			v -= absf(near - 37.0) * 0.6
		worth[s] = v
	if many == 0:
		return SlamSpawns.most(worth)

	# What is left to ask about each place, enemy by enemy: whether they see it, whether they will where they are on their way to, and whether the first steps lead into their sights.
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
		var s := SlamSpawns.most(worth)
		var q := spots[s]
		var lost: float = 0.0
		while lost == 0.0:
			var n := asked[s]
			if n >= many * 3:
				return s
			asked[s] = n + 1
			var k := n % many
			var at_ := s * many + k
			var d := far[at_]
			if d > 75.0:
				continue
			var o := foes[k]
			var eye := o.y + o.height - 0.18
			if n < many:
				var b := SlamSight.blocker(w, o.x, eye, o.z, q.x, q.y + 1.6, q.z, last[k], SlamSight.CLEAR)
				if b != SlamSight.CLEAR:
					b = SlamSight.blocker(w, o.x, eye, o.z, q.x, q.y + 0.9, q.z, b, SlamSight.CLEAR)
				here[at_] = b
				if b == SlamSight.CLEAR:
					lost = 90.0
				else:
					last[k] = b
			elif n < many * 2:
				# Nor where they are on their way to.
				if here[at_] == SlamSight.CLEAR:
					continue
				if SlamSight.blocker(w, o.x + o.vx * 0.8, eye, o.z + o.vz * 0.8, q.x, q.y + 1.5, q.z, here[at_], SlamSight.CLEAR) == SlamSight.CLEAR:
					lost = 14.0
				if SlamSight.blocker(w, o.x + o.vx * 1.8, eye, o.z + o.vz * 1.8, q.x, q.y + 1.5, q.z, here[at_], SlamSight.CLEAR) == SlamSight.CLEAR:
					lost += 10.0
			# Nor where the first steps lead into their sights: where one is a second later, seven metres on.
			elif d < 45.0 and SlamSight.blocker(w, o.x, eye, o.z, q.x - sin(q.yaw) * 7.0, q.y + 1.6, q.z - cos(q.yaw) * 7.0, here[at_], last[k]) == SlamSight.CLEAR:
				lost = 20.0
		worth[s] -= lost
	return 0
