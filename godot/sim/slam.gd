class_name Slam
extends SlamK
## What the host of a match calls: core/slam.blood.
##
## `ps` always has SEATS players, `past` has PAST * SEATS poses (row `tick % PAST`, then the seat), `pr` has NADES things, `keys` has SEATS words.
## Everything is worked on in place. Nothing given to these functions is kept, and a command is never changed.

## What hurts somebody. Between two rounds nobody does any of it.
const HARM: int = FIRE | MELEE | NADE | TAC

## `still` is 1 for whoever has to stand: before a round, after the match and at the bomb. It is 2 between two rounds, when everybody may walk around but nobody shoots.
static func act(p: SlamPlayer, c: SlamCmd, w: SlamWorld, id: int, still: int, log: SlamLog) -> int:
	p.yaw = c.yaw
	p.pitch = cap(c.pitch, -1.55, 1.55)
	p.seq = c.seq
	var d := c
	if still != 0:
		d = c.clone()
		if still == 1:
			d.mx = 0.0
			d.my = 0.0
			d.keys = c.keys & (CROUCH | ADS | SWAP)
		d.keys = d.keys & ~HARM
		p.want = p.want & ~HARM
	SlamMove.move_body(p, d, w, id, log)
	var did := SlamFight.hands(p, d, id, log)
	p.held = c.keys
	return did

## Sets up a match. The host has filled in `mode`, `limit`, `clock` and `seed`, and who sits where.
static func start(m: SlamMatch, ps: Array[SlamPlayer], pr: Array[SlamProj], spots: Array[SlamSpot], w: SlamWorld, log: SlamLog) -> void:
	m.zone_t = HILL
	m.zone_team = 3
	m.thing_by = 99
	m.worker = 99
	SlamModes.begin(m, ps, pr, spots, w, log)

## Someone who comes in while the match is on.
static func join(m: SlamMatch, ps: Array[SlamPlayer], spots: Array[SlamSpot], w: SlamWorld, who: int, log: SlamLog) -> void:
	if SlamSpawns.by_rounds(m.mode) and m.phase != 0:
		ps[who].alive = 0
		ps[who].spawn_t = SlamModes.spawn_wait(m.mode)
	else:
		SlamSpawns.place(m, ps, spots, w, who, log)

## One command of one player, with everything that follows from it. Only the server calls this.
static func drive(m: SlamMatch, ps: Array[SlamPlayer], past: Array[SlamPose], pr: Array[SlamProj], w: SlamWorld, c: SlamCmd, who: int, log: SlamLog) -> void:
	var p := ps[who]
	if p.active == 0:
		return
	# Two who shoot each other in the same step both go down: whoever fell in this one still does what they were about to do.
	if p.alive == 0 and p.fell == 0:
		p.seq = c.seq
		p.held = c.keys
		return
	var burns := down(p.cook)
	# Whoever plants or defuses stands still.
	var still := 0
	if m.phase == 0 or m.phase == 3 or p.work > 0.0 and (c.keys & USE) != 0:
		still = 1
	elif m.phase == 2:
		still = 2
	var did := act(p, c, w, who, still, log)
	if m.phase != 1 or c.guess == 1:
		return
	match did:
		1:
			SlamFight.shoot(m, ps, past, w, who, c.view, log)
			SlamFight.recoil(p)
		2:
			SlamFight.swing(m, ps, past, w, who, c.view, log)
		3, 6:
			# Thrown with a move that came late, it has been on its way since that move was due. So it goes off when whoever threw it sees it go off.
			var k := SlamFight.lob(ps, pr, who, did, burns, log)
			if k < pr.size():
				for _n in c.late:
					SlamFight.glide(m, ps, pr[k], w, k, log)
	if p.alive == 0:
		p.run = 0

## The same command, played ahead by a client for its own player `p`, who sits in seat `who`. `them` holds the bodies one could hit, one for each seat,
## with `h` 0 for nobody. Whom a shot would hit is told in `log`, but nobody is hurt. `still` is 1 for whoever has to stand and 2 between two rounds.
static func predict(p: SlamPlayer, w: SlamWorld, c: SlamCmd, who: int, still: int, them: Array[SlamPose], log: SlamLog) -> void:
	if p.alive == 0:
		return
	var did := act(p, c, w, who, 1 if p.work > 0.0 and (c.keys & USE) != 0 else still, log)
	if did == 1 and still == 0:
		var got: Array[SlamFight.Wound] = []
		for _n in SEATS:
			got.append(SlamFight.Wound.new())
		SlamFight.volley(p, who, them, w, got, log)
		for j in them.size():
			var b := got[j]
			if b.n == 0:
				continue
			var e := at(E_HIT, who, j, whole(b.much), b.x, b.y, b.z)
			e.nx = float(SlamFight.part_of(b))
			e.nz = 1.0 if b.walls > 0 else 0.0
			say(log, e)
		SlamFight.recoil(p)
	if (did == 3 or did == 6) and still == 0:
		say(log, at(E_THROW, who, did, 0, p.x, p.y, p.z))
	if did == 2 and still == 0:
		var j := SlamFight.knifed(p, who, them, w)
		if j < them.size():
			p.cut = 1
			var dmg := SlamFight.blow(p, false)
			var e := at(E_HIT, who, j, whole(dmg), them[j].x, them[j].y + 1.2, them[j].z)
			e.nx = 1.0
			say(log, e)

## A client's own throw, which leaves the hand in its own step and not when the server says so. `did` is 3 for the lethal and 6 for the tactical,
## and `cook` what the fuse of a frag had left before that step. `by` of what flies is then 0, whoever threw it, as in the original.
static func throw_out(p: SlamPlayer, did: int, cook: float, pr: Array[SlamProj], log: SlamLog) -> void:
	var one: Array[SlamPlayer] = [p]
	SlamFight.lob(one, pr, 0, did, down(cook), log)

## What a client's own throw does to its own player where it goes off, in the step in which it does. How much it hurts is for the server to say.
## Returns for how many seconds it stuns, 0 for a push, or below 0 when it does not reach.
static func burst(p: SlamPlayer, w: SlamWorld, kind: int, x: float, y: float, z: float) -> float:
	if p.alive == 0:
		return -1.0
	return SlamFight.kicked(p, w, kind, x, y, z)

## One step for everything in the air, as a client plays it ahead. When its fuse has burnt down one lies still: what comes of it is for the server to say.
static func roll_out(pr: Array[SlamProj], w: SlamWorld, log: SlamLog) -> void:
	for k in pr.size():
		var q := pr[k]
		if q.on == 0 or q.t <= 0.0:
			continue
		var hard := SlamFight.roll(q, w)
		if hard > 1.5:
			say(log, at(E_BOUNCE, k, q.kind, whole(hard), q.x, q.y, q.z))

## One step of the match itself, after everybody's commands of that step.
static func tick(m: SlamMatch, ps: Array[SlamPlayer], past: Array[SlamPose], pr: Array[SlamProj], keys: PackedInt32Array, spots: Array[SlamSpot], w: SlamWorld, log: SlamLog) -> void:
	m.tick += 1
	SlamModes.rules(m, ps, pr, keys, spots, w, log)
	var row := (m.tick % PAST) * SEATS
	for i in SEATS:
		ps[i].fell = 0
		past[row + i] = SlamFight.pose(ps[i])

## What is left of the help while the gun is thrown off by a slide or a jump of one's own, and how much of it somebody's slide takes away at its fastest.
const HELP_LOOSE: float = 0.55
const HELP_SLID: float = 0.6

## Help for a stick, which is slower to place and to follow with than a mouse: how much to slow the turn while the sight is on somebody, and how far to turn along with how
## they pass by. It is there for the fight, not for the find:
## It is strongest where most fights are, from 4 to 26 metres, a little more than half of that at arm's length and gone at 46. It fades as a strong scope comes up. It only knows whom the eyes at
## (x, y, z) can see, so not through a wall and not through smoke. Whoever is stunned has none, and whoever comes out of a slide or a jump has less until the gun has settled.
## Somebody who starts to slide gets away from most of it, until they slow down. And it never turns toward anybody: a sight that rests on someone who stands still is left alone.
## `me` is whose stick it is. `them` holds eight numbers for each body: x, y, z and height, then how far they moved since the last frame, seen from us, in metres; the last one is how fast they
## slide, 0 on their feet, and less than 0 for whoever smoke hides.
## Returns (how much of the turn is left, turn along yaw, turn along pitch).
static func assist(w: SlamWorld, me: SlamPlayer, x: float, y: float, z: float, yaw: float, pitch: float, zoom: float, busy: float, dt: float, them: PackedFloat32Array) -> Vector3:
	var out := Vector3(1.0, 0.0, 0.0)
	if me.stun_t > 0.0:
		return out
	var clear := (1.0 - cap((zoom - 1.8) / 2.0, 0.0, 1.0)) * (1.0 - me.loose * (1.0 - HELP_LOOSE))
	var best := 1.0
	for b in range(0, them.size() - 7, 8):
		var slides := them[b + 7]
		if slides < 0.0:
			continue
		var dx := them[b] - x
		var dz := them[b + 2] - z
		var flat := hi(len2(dx, dz), 0.1)
		if flat < 1.0 or flat > 46.0:
			continue
		# The part of the body that is nearest to the sight, from the hips to the head.
		var up := cap(flat * tan(cap(pitch, -1.2, 1.2)), them[b + 1] + them[b + 3] * 0.45 - y, them[b + 1] + them[b + 3] * 0.92 - y)
		var off_y := turn(atan2(-dx, -dz) - yaw)
		var off_p := atan2(up, flat) - pitch
		var size := atan2(0.5, flat) + 0.012 / zoom
		var miss := cap((sqrt(off_y * off_y + off_p * off_p) / size - 0.6) / 0.9, 0.0, 1.0)
		if miss >= best or not SlamFight.shows(w, x, y, z, SlamFight.upright(them[b], them[b + 1], them[b + 2], them[b + 3])):
			continue
		best = miss
		var far := cap(0.6 + (flat - 2.0) * 0.2, 0.6, 1.0) * cap((46.0 - flat) / 20.0, 0.0, 1.0)
		var on := (1.0 - miss * miss * (3.0 - 2.0 * miss)) * far * (1.0 - HELP_SLID * cap((slides - RUN) / (SLIDE_SPEED - RUN), 0.0, 1.0))
		out.x = 1.0 - on * (0.42 + me.ads * 0.1) * (0.35 + 0.65 * clear)
		# Turning along works only while the player does something, and never does all of it.
		var pull := on * busy * 0.6 * clear
		var side := (them[b + 4] * dz - them[b + 6] * dx) / (flat * flat)
		out.y = cap(side * pull, -2.4 * dt, 2.4 * dt)
		out.z = cap(them[b + 5] / flat * pull * 0.7, -1.2 * dt, 1.2 * dt)
	return out

static func turn(a: float) -> float:
	return fposmod(a + 3.1415927, 6.2831855) - 3.1415927
