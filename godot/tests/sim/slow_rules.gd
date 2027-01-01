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
		var side := SlamTeam.half(m, t)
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

## Eight times NO_WOUND: what `volley` fills in, one for each seat.
static func no_wounds() -> Array[SlamFight.Wound]:
	var got: Array[SlamFight.Wound] = []
	for j in SEATS:
		got.append(SlamFight.Wound.new())
	return got

## Eight times Blood's NOBODY: a body without height is not there.
static func nobodies() -> Array[SlamPose]:
	var them: Array[SlamPose] = []
	for j in SEATS:
		them.append(SlamPose.new())
	return them

## Somebody whose legs are under them.
static func upright(x: float, y: float, z: float, h: float) -> SlamPose:
	var b := SlamPose.new()
	b.x = x
	b.y = y
	b.z = z
	b.h = h
	return b

## A body as it stands, with its legs where one sees them: a runner's hind leg trails behind, a slide goes feet first.
static func pose(p: SlamPlayer) -> SlamPose:
	var b := upright(p.x, p.y, p.z, p.height)
	var v := len2(p.vx, p.vz)
	if v < 0.01:
		return b
	var far: float = SLIDE_LEGS if p.slide_t > 0.0 else 0.0 - lo(v * STRIDE, STRIDE_MOST)
	b.lx = p.vx / v * far
	b.lz = p.vz / v * far
	return b

## The legs: a post, drawn out to where a stride or a slide takes them.
static func ray_legs(b: SlamPose, ox: float, oy: float, oz: float, dx: float, dy: float, dz: float) -> float:
	var top := b.y + b.h * 0.44
	var l := len2(b.lx, b.lz)
	if l < 0.01:
		return SlamFight.ray_post(ox, oy, oz, dx, dy, dz, b.x, b.z, SlamFight.LEGS, b.y, top)
	var ux := b.lx / l
	var uz := b.lz / l
	# Squeezed along the stride it is round again. How far along the ray something lies stays the same.
	var k := SlamFight.LEGS / (SlamFight.LEGS + l * 0.5)
	var fx := ox - b.x - b.lx * 0.5
	var fz := oz - b.z - b.lz * 0.5
	return SlamFight.ray_post((fx * ux + fz * uz) * k, oy, fz * ux - fx * uz, (dx * ux + dz * uz) * k, dy, dz * ux - dx * uz, 0.0, 0.0, SlamFight.LEGS, b.y, top)

## Where a ray meets a body, and whether that is the head (2), the trunk (1) or the legs (0): [float, int].
## Everyone has the same outline here, whatever their character looks like.
static func ray_body(b: SlamPose, ox: float, oy: float, oz: float, dx: float, dy: float, dz: float) -> Array:
	var head := SlamFight.ray_ball(ox, oy, oz, dx, dy, dz, b.x, b.y + b.h - 0.2, b.z, 0.25)
	var trunk := SlamFight.ray_post(ox, oy, oz, dx, dy, dz, b.x, b.z, 0.33, b.y + b.h * 0.44, b.y + b.h - 0.38)
	var legs := ray_legs(b, ox, oy, oz, dx, dy, dz)
	var t := lo(head, lo(trunk, legs))
	return [t, 0 if t >= SlamWorld.FAR else (2 if t == head else (1 if t == trunk else 0))]

## Whether anything of a body can be seen from (x, y, z): the head, or one side of the chest.
static func shows(w: SlamWorld, x: float, y: float, z: float, b: SlamPose) -> bool:
	var far := hi(len2(b.x - x, b.z - z), 0.1)
	var sx := (b.z - z) / far * 0.3
	var sz := (x - b.x) / far * 0.3
	var chest := b.y + b.h * 0.65
	return (SlamWorld.sees(w, x, y, z, b.x, b.y + b.h - 0.15, b.z)
		or SlamWorld.sees(w, x, y, z, b.x + sx, chest, b.z + sz)
		or SlamWorld.sees(w, x, y, z, b.x - sx, chest, b.z - sz))

## Everyone player `i` may hit, where they stood on that player's screen.
static func aimed_at(m: SlamMatch, ps: Array[SlamPlayer], past: Array[SlamPose], w: SlamWorld, i: int, view: float, them: Array[SlamPose]) -> void:
	var now := float(m.tick)
	var when := cap(view, now - 26.0, now)
	var p := ps[i]
	for j in SEATS:
		if j == i or ps[j].active == 0 or ps[j].alive == 0 or ps[j].team == p.team and m.ff == 0:
			continue
		if now - when > GRACE and not shows(w, p.x, p.y + p.height - EYE, p.z, SlamFight.where_was(m, ps, past, j, now - GRACE)):
			continue
		them[j] = SlamFight.where_was(m, ps, past, j, when)

## Whom the knife reaches: whoever of `them` stands nearest in front. SEATS or more is nobody.
static func knifed(p: SlamPlayer, i: int, them: Array[SlamPose], w: SlamWorld) -> int:
	var fx := 0.0 - sin(p.yaw)
	var fz := 0.0 - cos(p.yaw)
	var best: float = 2.3
	var who: int = 99
	for j in them.size():
		var o := them[j]
		if j == i or o.h <= 0.0 or absf(o.y - p.y) > 1.5:
			continue
		var d := len2(o.x - p.x, o.z - p.z)
		if d < best and ((o.x - p.x) * fx + (o.z - p.z) * fz) / hi(d, 0.01) > 0.72 and SlamWorld.sees(w, p.x, p.y + 1.2, p.z, o.x, o.y + 1.0, o.z):
			best = d
			who = j
	return who

## How far (x, y, z) is from the middle of a body it can see, or FAR.
static func bare_to(o: SlamPlayer, w: SlamWorld, x: float, y: float, z: float) -> float:
	var mid := o.y + o.height * 0.55
	if not (SlamWorld.sees(w, x, y, z, o.x, mid, o.z) or SlamWorld.sees(w, x, y, z, o.x, o.y + o.height - 0.1, o.z)):
		return SlamWorld.FAR
	return sqrt((o.x - x) * (o.x - x) + (mid - y) * (mid - y) + (o.z - z) * (o.z - z))

## Follows each pellet of a shot and adds up what it does to the bodies in `them`, one for each seat. One blast is one wound, however many pellets it takes.
## A bullet goes on through a body and through what is soft and thin, as far as its gun is good for it, and with less behind it each time: a Verdict takes down two who
## stand in line, a Hornet hardly scratches the second. The first thing it meets is told as the shot, what it meets after that like the pellets of a blast.
## The server and the page both ask this, so they agree on who is hit.
static func volley(p: SlamPlayer, i: int, them: Array[SlamPose], w: SlamWorld, got: Array[SlamFight.Wound], log: SlamLog) -> void:
	var g := p.gun()
	var oy := p.y + p.height - EYE
	for k in g.pellets:
		var way := SlamGuns.aim(p, g, k)
		var dx := way.x
		var dy := way.y
		var dz := way.z
		var from: float = 0.0
		var force: float = 1.0
		var behind: int = 0
		var done: int = 1 << i
		for n in 4:
			var wall := SlamWorld.cast(w, p.x + dx * from, oy + dy * from, p.z + dz * from, dx, dy, dz, SlamWorld.FAR - from, THIN | CLIP)
			var best := from + wall.t
			var who: int = 99
			var zone: int = 0
			for j in them.size():
				if done & (1 << j) != 0 or them[j].h <= 0.0:
					continue
				var met := ray_body(them[j], p.x, oy, p.z, dx, dy, dz)
				var t: float = met[0]
				if t < best and t >= from:
					best = t
					who = j
					zone = met[1]
			var x := p.x + dx * best
			var y := oy + dy * best
			var z := p.z + dz * best
			var e := at(E_SHOT if k == 0 and n == 0 else E_PELLET, i, p.gun_id(), wall.brush, x, y, z)
			if who < SEATS:
				e.v = ON_BODY + who
				var b := got[who]
				b.much += SlamGuns.damage_at(g, best) * force * (g.head if zone == 2 else (g.legs if zone == 0 else 1.0))
				b.n += 1
				if zone == 2:
					b.heads += 1
				if zone == 1:
					b.trunks += 1
				b.x = x
				b.y = y
				b.z = z
				b.walls += behind
			else:
				e.nx = wall.nx
				e.ny = wall.ny
				e.nz = wall.nz
			say(log, e)
			if who < SEATS:
				force *= lo(g.pierce * 2.2, 1.0)
				done = done | (1 << who)
				from = best
			else:
				var deep := SlamFight.thick(w, wall, p.x + dx * from, oy + dy * from, p.z + dz * from, dx, dy, dz, g.pierce)
				if deep >= SlamWorld.FAR:
					break
				force *= 0.85 - 0.45 * deep / g.pierce
				behind = 1
				from = best + deep + 0.002
			if force < 0.15:
				break

## Fires one shot and hurts whoever is in the way of each pellet.
static func shoot(m: SlamMatch, ps: Array[SlamPlayer], past: Array[SlamPose], w: SlamWorld, i: int, view: float, log: SlamLog) -> void:
	var them := nobodies()
	aimed_at(m, ps, past, w, i, view, them)
	var got := no_wounds()
	volley(ps[i], i, them, w, got, log)
	for j in SEATS:
		var b := got[j]
		if b.n > 0:
			SlamFight.hurt(m, ps, i, j, b.much, ps[i].gun_id(), SlamFight.part_of(b) + (SlamFight.THROUGH if b.walls > 0 else 0), b.x, b.y, b.z, log)

## The knife. It reaches whoever stood in front of it on the attacker's screen, like a shot does.
static func swing(m: SlamMatch, ps: Array[SlamPlayer], past: Array[SlamPose], w: SlamWorld, i: int, view: float, log: SlamLog) -> void:
	var p := ps[i]
	var them := nobodies()
	aimed_at(m, ps, past, w, i, view, them)
	var who := knifed(p, i, them, w)
	if who >= SEATS:
		return
	p.cut = 1
	var o := ps[who]
	var behind := sin(p.yaw) * sin(o.yaw) + cos(p.yaw) * cos(o.yaw) > 0.5
	SlamFight.hurt(m, ps, i, who, SlamFight.blow(p, behind), HOW_BLOW, 1, o.x, o.y + 1.2, o.z, log)
