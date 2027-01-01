class_name SlamSlowRules
extends SlamK
## The functions of the rules that have been made faster, as they were translated line for line from the original. Nobody plays by these:
## test_same_as_before.gd asks both the same and wants the same answers.

## Whether enemy `o` keeps anybody from coming back at `q`: too near, or it lies before his eyes.
static func shuts(o: SlamPlayer, q: SlamSpot, w: SlamWorld) -> bool:
	var d := len2(o.x - q.x, o.z - q.z)
	if d < SlamSpawns.SHUT:
		return true
	if d > 80.0:
		return false
	var eye := o.y + o.height - EYE
	return SlamWorld.sees(w, o.x, eye, o.z, q.x, q.y + 1.65, q.z) or SlamWorld.sees(w, o.x, eye, o.z, q.x, q.y + 1.0, q.z)

## The place for player `i`, and whether it is shut like all the others: [int, bool].
static func come_back(m: SlamMatch, ps: Array[SlamPlayer], spots: Array[SlamSpot], w: SlamWorld, i: int) -> Array:
	var me := ps[i]
	var turns := m.mode == M_ZONE
	var own := SlamSpawns.end_of(m, me.team)
	var hill := spots[SlamModes.find(spots, S_HILL, m.zone)] if turns else spots[0]
	var block: float = 3.2 if turns and m.zone_team == 1 - me.team else 2.0
	var best: float = -100000.0
	var pick: int = 0
	for s in spots.size():
		var q := spots[s]
		# A few places lie a little further on than the others. They are for when those are shut or blocked.
		if q.kind != S_SPAWN and q.kind != S_FORWARD_SPAWN or not turns and q.team != own:
			continue
		var v := dice(m.tick * 31 + s * 7 + m.seed) * 2.0 - (14.0 if q.kind == S_FORWARD_SPAWN else 0.0)
		if turns:
			v += 24.0 if q.team == own else (8.0 if q.team > 1 else 0.0)
			v -= hi(20.0 - len2(hill.x - q.x, hill.z - q.z), 0.0) * 3.0
		if len2(me.x - q.x, me.z - q.z) < 13.0:
			v -= 12.0
		var mate: float = 99.0
		var anchor: float = 99.0
		for j in SEATS:
			var o := ps[j]
			if j == i or o.active == 0 or o.alive == 0:
				continue
			var d := len2(o.x - q.x, o.z - q.z)
			if d < 1.3:
				v -= 500.0
			if o.team != me.team:
				continue
			mate = lo(mate, d)
			if not turns or len2(o.x - hill.x, o.z - hill.z) > 14.0:
				anchor = lo(anchor, d)
		if anchor < SlamSpawns.ANCHOR:
			v += 22.0
		for j in SEATS:
			if v <= best:
				break
			var o := ps[j]
			if o.active == 0 or o.alive == 0 or o.team == me.team:
				continue
			var d := len2(o.x - q.x, o.z - q.z)
			v -= 200.0 / hi(d, 4.0) + hi(SlamSpawns.BLOCK - d, 0.0) * (block if d < mate else 0.8)
			if shuts(o, q, w):
				v -= 1000.0
			elif d < 60.0 and SlamWorld.sees(w, o.x + o.vx, o.y + o.height - EYE, o.z + o.vz, q.x, q.y + 1.4, q.z):
				v -= 24.0
		if v > best:
			best = v
			pick = s
	return [pick, best < -500.0]

## Where to come back: at the own end or behind the own front, near somebody of ours, where no enemy sees it or will in a moment, nor the first steps
## away from it, and neither in anybody's back nor where we have just been shot.
static func behind(m: SlamMatch, ps: Array[SlamPlayer], spots: Array[SlamSpot], w: SlamWorld, i: int) -> int:
	var me := ps[i]
	var side := SlamTeam.half(m, me.team)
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
