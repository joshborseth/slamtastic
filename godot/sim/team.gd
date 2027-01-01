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
	var x: Array[float] = [0.0, 0.0]
	var z: Array[float] = [0.0, 0.0]
	var n: Array[float] = [0.0, 0.0]
	for s in spots.size():
		var q := spots[s]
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
	var lost := false
	for t in 2:
		var side := half(m, t)
		var foes: int = 0
		var mates: int = 0
		for i in SEATS:
			var p := ps[i]
			if p.active == 0 or p.alive == 0:
				continue
			# How far down the map from this end, 0 to 1.
			var k := ((p.x - x0) * (x1 - x0) + (p.z - z0) * (z1 - z0)) / (long * long)
			var deep := k if side == 0 else 1.0 - k
			if p.team == t:
				if deep < 0.4:
					mates += 1
			elif deep < 0.25:
				foes += 1
		if foes > 1 and foes > mates:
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
static func behind(m: SlamMatch, ps: Array[SlamPlayer], spots: Array[SlamSpot], w: SlamWorld, i: int) -> int:
	var me := ps[i]
	var side := half(m, me.team)
	var best: float = -100000.0
	var pick: int = 0
	for s in spots.size():
		var q := spots[s]
		if q.kind != S_SPAWN and q.kind != S_FORWARD_SPAWN:
			continue
		var v := dice(m.tick * 31 + s * 7 + m.seed) * 4.0
		if q.kind == S_FORWARD_SPAWN:
			v += 4.0
		# Where one is a second later: seven metres on.
		var ax := q.x - sin(q.yaw) * 7.0
		var az := q.z - cos(q.yaw) * 7.0
		v += 26.0 if q.team == side else (8.0 if q.team > 1 else 0.0)
		if len2(me.x - q.x, me.z - q.z) < 14.0:
			v -= 10.0
		var near: float = 99.0
		var mate: float = 99.0
		for j in SEATS:
			var o := ps[j]
			if j == i or o.active == 0:
				continue
			var d := len2(o.x - q.x, o.z - q.z)
			if o.alive == 0:
				if o.team == me.team and d < 10.0:
					v -= 6.0
				continue
			if o.team == me.team:
				if d < 1.6:
					v -= 500.0
				# Somebody under fire is no company.
				if o.regen_t > 2.0 and d < 14.0:
					v -= 8.0
				else:
					mate = lo(mate, d)
				continue
			near = lo(near, d)
			v -= 200.0 / hi(d, 4.0) + hi(32.0 - d, 0.0) * 2.5
			# From here on a place only gets worse, and after this loop it gains 9 at most: one that cannot beat the best any more needs none of these rays.
			if d > 75.0 or v + 9.0 <= best:
				continue
			var eye := o.y + o.height - 0.18
			if SlamWorld.sees(w, o.x, eye, o.z, q.x, q.y + 1.6, q.z) or SlamWorld.sees(w, o.x, eye, o.z, q.x, q.y + 0.9, q.z):
				v -= 90.0
			else:
				# Nor where they are on their way to.
				if SlamWorld.sees(w, o.x + o.vx * 0.8, eye, o.z + o.vz * 0.8, q.x, q.y + 1.5, q.z):
					v -= 14.0
				if SlamWorld.sees(w, o.x + o.vx * 1.8, eye, o.z + o.vz * 1.8, q.x, q.y + 1.5, q.z):
					v -= 10.0
			# Nor where the first steps lead into his sights.
			if d < 45.0 and SlamWorld.sees(w, o.x, eye, o.z, ax, q.y + 1.6, az):
				v -= 20.0
			# Nor right in the way of somebody who runs at it.
			var comes := (o.vx * (q.x - o.x) + o.vz * (q.z - o.z)) / hi(d, 0.1)
			if d < 45.0 and comes > 2.0:
				v -= comes * 2.0
			# Behind somebody's back is a gift nobody has earned.
			var ahead := ((q.x - o.x) * (0.0 - sin(o.yaw)) + (q.z - o.z) * (0.0 - cos(o.yaw))) / hi(d, 0.1)
			if d < 26.0 and ahead < -0.2:
				v -= 14.0
		v += 9.0 if mate < 24.0 else (4.0 if mate < 36.0 else 0.0)
		# Not across the whole map from the fight either.
		if near < 90.0:
			v -= absf(near - 37.0) * 0.6
		if v > best:
			best = v
			pick = s
	return pick
