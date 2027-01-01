class_name SlamModes
extends SlamK
## The rules of each mode, and where people come back: core/modes.blood.
##
## Without Overload (`core_rules`, `pass`, `pass_core`, `ball_home`, `carried`, `running`) and the range (`range_rules`). What those two needed of `begin`, `finish` and `rules` is gone too.

## For how long a level overtime goes on after its time, in seconds. Whoever plays scores within that.
const LAST_WORD: float = 300.0
## How long somebody may put off coming back.
const SPAWN_HOLD_MAX: float = 10.0

## Minimum respawn wait in seconds for each mode before a player may come back. `_dummy` was for the targets of the range: nobody is one.
static func spawn_wait(mode: int, _dummy: int = 0) -> float:
	if mode == M_FUSE:
		return 9999.0
	# A kill has to leave a gap in their line long enough to walk through.
	if mode == M_ZONE:
		return 3.0
	if mode == M_CTRL:
		return 4.0
	if mode == M_TEAM:
		return 3.0
	return 1.0

## What a player comes back with.
static func dress(p: SlamPlayer) -> void:
	p.vx = 0.0
	p.vy = 0.0
	p.vz = 0.0
	p.height = 1.8
	p.ground = 1
	p.slide_t = 0.0
	p.slide_cd = 0.0
	p.mantle_t = 0.0
	p.coyote = 0.0
	p.slid = 0
	p.loose = 0.0
	p.snap_t = 0.0
	p.tired = 0.0
	p.knees = 0.0
	p.kick_p = 0.0
	p.kick_y = 0.0
	p.ads = 0.0
	p.sprint = 0.0
	p.slot = 0
	p.ammo_a = SlamGuns.gun(p.main).mag
	p.ammo_b = 0 if p.second == NO_GUN else SlamGuns.gun(p.second).mag
	p.fire_cd = 0.0
	p.bolt_t = 0.0
	p.reload_t = 0.0
	p.swap_t = 0.3
	p.melee_t = 0.0
	p.nades = p.nades_of
	p.nade_t = 0.0
	p.tacs = p.tacs_of
	p.tac_t = 0.0
	p.stun_t = 0.0
	p.want = 0
	p.want_t = 0.0
	p.hp = 100.0
	p.regen_t = 0.0
	p.alive = 1
	p.work = 0.0
	p.hurt_by = 0
	p.wet = 0.0
	p.deep_t = 0.0
	p.jam_t = 0.0
	p.hop_t = 0.0
	p.jolt_p = 0.0
	p.jolt_y = 0.0
	p.sore_p = 0.0
	p.sore_y = 0.0
	p.rest_t = 0.0
	p.jump_t = 0.0
	p.cook = 0.0
	p.fell = 0
	p.cut = 0

static func find(spots: Array[SlamSpot], kind: int, nth: int) -> int:
	var n := 0
	for s in spots.size():
		if spots[s].kind == kind:
			if n == nth:
				return s
			n += 1
	return 0

static func count(spots: Array[SlamSpot], kind: int) -> int:
	var n := 0
	for s in spots.size():
		if spots[s].kind == kind:
			n += 1
	return n

static func within_at(x: float, y: float, z: float, q: SlamSpot) -> bool:
	return absf(x - q.x) < q.sx and absf(z - q.z) < q.sz and y > q.y - 0.6 and y < q.y + q.sy

static func within(p: SlamPlayer, q: SlamSpot) -> bool:
	return within_at(p.x, p.y, p.z, q)

static func give(m: SlamMatch, team: int, n: int) -> void:
	if team == 0:
		m.score_a += n
	else:
		m.score_b += n

## Starts a round, or the match: everyone back, three seconds or more to look around.
static func begin(m: SlamMatch, ps: Array[SlamPlayer], pr: Array[SlamProj], spots: Array[SlamSpot], w: SlamWorld, log: SlamLog) -> void:
	m.phase = 0
	m.phase_t = 6.0 if m.round == 0 else 3.0
	m.zone_team = 3
	m.zone_last = 3
	for q in pr:
		q.on = 0
	for i in SEATS:
		if ps[i].active == 1:
			ps[i].alive = 0
	for i in SEATS:
		if ps[i].active == 1:
			SlamSpawns.place(m, ps, spots, w, i, log)
	if m.mode == M_FUSE:
		m.clock = ROUND
		m.thing = 2
		m.thing_by = 99
		m.worker = 99
		m.thing_t = 0.0
		m.thing_vx = 0.0
		m.thing_vy = 0.0
		m.thing_vz = 0.0
		# The bomb waits between the attackers.
		for q in spots:
			if q.kind == S_ROUND_SPAWN and q.team == 0:
				m.thing_x = q.x - sin(q.yaw) * 2.0
				m.thing_y = q.y + 0.2
				m.thing_z = q.z - cos(q.yaw) * 2.0
				break
	if m.mode == M_CTRL:
		m.clock = ROUND
		m.cap_a = 0.0
		m.cap_b = 0.0
		m.at_a = 3
		m.at_b = 3
		m.lives_a = LIVES
		m.lives_b = LIVES
	say(log, at(E_ROUND, m.round, m.attack, 0, 0.0, 0.0, 0.0))

static func round_won(m: SlamMatch, team: int, why: int, log: SlamLog) -> void:
	if m.phase != 1:
		return
	give(m, team, 1)
	m.phase = 2
	m.phase_t = 6.2
	m.winner = team
	say(log, at(E_SCORE, team, 99, why, 0.0, 0.0, 0.0))

## The match is over.
static func finish(m: SlamMatch, log: SlamLog) -> void:
	m.phase = 3
	m.phase_t = 0.0
	m.winner = 0 if m.score_a > m.score_b else (1 if m.score_b > m.score_a else 2)
	say(log, at(E_OVER, m.winner, 0, 0, 0.0, 0.0, 0.0))

## The hill moves on. They always come in the same order, so everybody can be at the next one before it opens.
static func next_hill(m: SlamMatch, spots: Array[SlamSpot], log: SlamLog) -> void:
	m.zone = (m.zone + 1) % count(spots, S_HILL)
	m.zone_t = HILL
	m.zone_acc = 0.0
	m.zone_team = 3
	m.zone_last = 3
	var q := spots[find(spots, S_HILL, m.zone)]
	say(log, at(E_ZONE, m.zone, 0, 0, q.x, q.y, q.z))

## Hardpoint: a point for every whole second a side has the hill to itself, down to the last one before it moves. While both are in it nobody scores, and what a side
## had of a second waits. Whoever takes the hill from the others begins a second of their own.
static func zone_rules(m: SlamMatch, ps: Array[SlamPlayer], spots: Array[SlamSpot], log: SlamLog) -> void:
	m.zone_t -= DT
	hill_points(m, ps, spots, log)
	if m.zone_t <= DT * 0.25:
		next_hill(m, spots, log)

static func hill_points(m: SlamMatch, ps: Array[SlamPlayer], spots: Array[SlamSpot], log: SlamLog) -> void:
	var q := spots[find(spots, S_HILL, m.zone)]
	# Bonus points for kills made while defending or attacking the active zone.
	for k in log.n():
		var e := log.list[k]
		if e.kind == E_KILL and e.a < 8 and e.b < 8 and ps[e.a].team != ps[e.b].team:
			if within(ps[e.a], q) or within_at(e.x, e.y, e.z, q):
				ps[e.a].score += 25
	var n0 := 0
	var n1 := 0
	for i in SEATS:
		if ps[i].active == 1 and ps[i].alive == 1 and within(ps[i], q):
			if ps[i].team == 0:
				n0 += 1
			else:
				n1 += 1
	var owner := 3
	if n0 > 0 and n1 > 0:
		owner = 2
	elif n0 > 0:
		owner = 0
	elif n1 > 0:
		owner = 1
	# The clock stops while one side holds the zone alone, so a team holding it can never be cut off by time.
	if owner >= 2:
		m.clock -= DT
	var captured := 1 if owner < 2 and owner != m.zone_last else 0
	if captured == 1:
		m.zone_last = owner
		m.zone_acc = 0.0
		for i in SEATS:
			if ps[i].active == 1 and ps[i].alive == 1 and ps[i].team == owner and within(ps[i], q):
				ps[i].score += 50
				ps[i].obj_b += 1
	if owner != m.zone_team:
		m.zone_team = owner
		say(log, at(E_HOLD, owner, m.zone, captured, q.x, q.y, q.z))
	if owner > 1:
		return
	m.zone_acc += DT
	if m.zone_acc < 1.0 - DT * 0.25:
		return
	m.zone_acc = 0.0
	give(m, owner, 1)
	for i in SEATS:
		if ps[i].alive == 1 and ps[i].team == owner and within(ps[i], q):
			ps[i].score += 10
			ps[i].obj_a += 1

## How much faster several take a zone than one alone.
static func together(n: int) -> float:
	if n < 2:
		return 1.0
	if n == 2:
		return 1.5
	if n == 3:
		return 1.85
	return 2.1

## How much of a zone nobody can take back any more: the parts of it that are finished.
static func held_part(done: float) -> int:
	return whole(done * PARTS + 0.001)

## Control: one side attacks two zones, the other holds them. A zone falls in parts, and a finished part stays.
static func control_rules(m: SlamMatch, ps: Array[SlamPlayer], spots: Array[SlamSpot], log: SlamLog) -> void:
	var pushing := false
	# Whoever goes down in a zone or shoots from it was at the work this mode is about.
	for n in log.n():
		var e := log.list[n]
		if e.kind != E_KILL or e.a == e.b or e.a > 7 or e.b > 7 or ps[e.a].team == ps[e.b].team:
			continue
		var by := e.a
		var close := false
		for k in 2:
			var q := spots[find(spots, S_CONTROL, k)]
			if (m.cap_a if k == 0 else m.cap_b) >= 1.0:
				continue
			var here := within_at(e.x, e.y, e.z, q)
			if here or within(ps[by], q):
				close = true
			if here and ps[by].team != m.attack:
				ps[by].obj_b += 1
		if close:
			ps[by].score += 25
	for k in 2:
		var q := spots[find(spots, S_CONTROL, k)]
		var done := m.cap_a if k == 0 else m.cap_b
		var was := m.at_a if k == 0 else m.at_b
		if done >= 1.0:
			continue
		var n := 0
		var foes := 0
		for i in SEATS:
			if ps[i].active == 0 or ps[i].alive == 0 or not within(ps[i], q):
				continue
			if ps[i].team == m.attack:
				n += 1
			else:
				foes += 1
		if n > 0:
			pushing = true
		var now := 3
		if n > 0 and foes > 0:
			now = 2
		elif n > 0:
			now = m.attack
		elif foes > 0:
			now = 1 - m.attack
		if now != was:
			say(log, at(E_HOLD, now, k, 0, q.x, q.y, q.z))
		var part := held_part(done)
		if n > 0 and foes == 0:
			done = lo(done + DT / CAPTURE * together(n), 1.0)
		elif n == 0:
			done = hi(done - DT / CAPTURE, float(part) / PARTS)
		var got := 3 if done >= 0.9999 else held_part(done)
		if got == 3:
			done = 1.0
			now = 3
		if k == 0:
			m.cap_a = done
			m.at_a = now
		else:
			m.cap_b = done
			m.at_b = now
		if got == part:
			continue
		if m.attack == 0:
			m.took_a += got - part
		else:
			m.took_b += got - part
		for i in SEATS:
			if ps[i].active == 1 and ps[i].alive == 1 and ps[i].team == m.attack and within(ps[i], q):
				ps[i].score += 50
				ps[i].obj_a += 1
		say(log, at(E_CAP, m.attack, k, got, q.x, q.y, q.z))
		if got == 3 and lo(m.cap_a, m.cap_b) < 1.0:
			m.clock += MORE_TIME
	if lo(m.cap_a, m.cap_b) >= 1.0:
		round_won(m, m.attack, 5, log)
		return
	# Do the last ones of both sides fall together, the zones are still the defenders'.
	for t: int in [m.attack, 1 - m.attack]:
		var alive := 0
		for i in SEATS:
			if ps[i].active == 1 and ps[i].alive == 1 and ps[i].team == t:
				alive += 1
		if alive == 0 and (m.lives_a if t == 0 else m.lives_b) == 0:
			round_won(m, 1 - t, 1, log)
			return
	# The last ones in a zone may finish what they are at.
	if m.clock > 0.0:
		return
	m.clock = 0.0
	if not pushing:
		round_won(m, 1 - m.attack, 4, log)

## The bomb falls where its carrier fell. Where there is no ground under it, it starts again at home.
static func drops(m: SlamMatch, spots: Array[SlamSpot], w: SlamWorld) -> void:
	var f := SlamFlight.new()
	f.x = m.thing_x
	f.y = m.thing_y
	f.z = m.thing_z
	f.vx = m.thing_vx
	f.vy = m.thing_vy
	f.vz = m.thing_vz
	SlamWorld.bounce(w, f, 0.12, 0.2)
	m.thing_x = f.x
	m.thing_y = f.y
	m.thing_z = f.z
	m.thing_vx = f.vx
	m.thing_vy = f.vy
	m.thing_vz = f.vz
	if sunk(w, m.thing_y):
		var q := spots[find(spots, S_ROUND_SPAWN, 0)]
		m.thing_x = q.x
		m.thing_y = q.y + 0.4
		m.thing_z = q.z

## Search and Destroy: the bomb on the ground (`thing` 2), in somebody's hands (1), planted (3), and defused or gone off (4).
static func fuse_rules(m: SlamMatch, ps: Array[SlamPlayer], cmds: PackedInt32Array, spots: Array[SlamSpot], w: SlamWorld, log: SlamLog) -> void:
	m.worker = 99
	var live0 := 0
	var live1 := 0
	for i in SEATS:
		if ps[i].active == 1 and ps[i].alive == 1:
			if ps[i].team == 0:
				live0 += 1
			else:
				live1 += 1
	var attackers := live0 if m.attack == 0 else live1
	var defenders := live1 if m.attack == 0 else live0

	if m.thing == 2:
		drops(m, spots, w)
		m.thing_t += DT
		for i in SEATS:
			var p := ps[i]
			if p.active == 1 and p.alive == 1 and p.team == m.attack and len2(p.x - m.thing_x, p.z - m.thing_z) < 1.1 and absf(p.y + 0.5 - m.thing_y) < 1.4 and m.thing_t > 0.4:
				m.thing = 1
				m.thing_by = i
				say(log, at(E_GRAB, i, 0, 0, p.x, p.y, p.z))
				break
	elif m.thing == 1:
		var i := m.thing_by
		var p := ps[i]
		if p.active == 0 or p.alive == 0:
			m.thing = 2
			m.thing_by = 99
			m.thing_t = 0.0
			m.thing_x = p.x
			m.thing_y = p.y + 0.6
			m.thing_z = p.z
			m.thing_vx = 0.0
			m.thing_vy = 1.0
			m.thing_vz = 0.0
			say(log, at(E_DROP, i, 0, 0, p.x, p.y, p.z))
		else:
			m.thing_x = p.x
			m.thing_y = p.y + 1.0
			m.thing_z = p.z
			var site := 9
			if within(p, spots[find(spots, S_SITE, 0)]):
				site = 0
			elif within(p, spots[find(spots, S_SITE, 1)]):
				site = 1
			if site < 2 and (cmds[i] & USE) != 0 and p.ground == 1:
				p.work += DT / PLANT
				m.worker = i
				if p.work >= 1.0:
					p.work = 0.0
					p.score += 100
					p.obj_a += 1
					m.thing = 3
					m.site = site
					m.thing_y = p.y + 0.12
					m.thing_t = BOMB
					m.thing_by = 99
					m.worker = 99
					say(log, at(E_PLANT, i, site, 0, p.x, p.y, p.z))
			else:
				p.work = 0.0
	elif m.thing == 3:
		m.thing_t -= DT
		for i in SEATS:
			var p := ps[i]
			if p.active == 0 or p.alive == 0 or p.team == m.attack:
				continue
			if (cmds[i] & USE) != 0 and len2(p.x - m.thing_x, p.z - m.thing_z) < 1.6 and absf(p.y - m.thing_y) < 1.2:
				p.work += DT / DEFUSE
				m.worker = i
				if p.work >= 1.0:
					p.work = 0.0
					p.score += 100
					p.obj_b += 1
					m.thing = 4
					m.worker = 99
					say(log, at(E_DEFUSE, i, m.site, 0, p.x, p.y, p.z))
					round_won(m, 1 - m.attack, 2, log)
					return
			else:
				p.work = 0.0
		if m.thing_t <= 0.0:
			m.thing = 4
			say(log, at(E_BOOM, m.site, 0, 0, m.thing_x, m.thing_y, m.thing_z))
			for i in SEATS:
				if ps[i].active == 1 and ps[i].alive == 1 and len2(ps[i].x - m.thing_x, ps[i].z - m.thing_z) < 11.0:
					SlamFight.hurt(m, ps, i, i, 200.0, HOW_BOMB, 1, ps[i].x, ps[i].y + 1.0, ps[i].z, log)
			round_won(m, m.attack, 3, log)
			return
	if m.phase != 1:
		return
	# Do the last two fall together, it is the bomb that says who has won.
	if attackers == 0 and m.thing != 3:
		round_won(m, 1 - m.attack, 1, log)
	elif defenders == 0:
		round_won(m, m.attack, 1, log)
	elif m.clock <= 0.0 and m.thing != 3:
		round_won(m, 1 - m.attack, 4, log)

## One round decides. In Search and Destroy the sides change once more. In Control whoever has taken more parts of zones so far attacks, so a part counts also in a round that was lost.
static func decide(m: SlamMatch) -> void:
	m.overtime = 1
	if m.mode == M_CTRL and m.took_a != m.took_b:
		m.attack = 0 if m.took_a > m.took_b else 1

## Whether something is gone for good: off the map, or on the bottom of deep water.
static func sunk(w: SlamWorld, y: float) -> bool:
	return y < w.bottom or w.water - y > SlamMove.DEEP

## One step of the match, after everyone has moved.
static func rules(m: SlamMatch, ps: Array[SlamPlayer], pr: Array[SlamProj], keys: PackedInt32Array, spots: Array[SlamSpot], w: SlamWorld, log: SlamLog) -> void:
	if m.phase == 3:
		return
	if m.phase != 1:
		if m.phase == 2:
			# Whoever dies last may have carried the bomb: it still falls while everybody looks at it.
			if m.mode == M_FUSE and m.thing == 2:
				drops(m, spots, w)
			# What is in the air comes down and goes off as ever, only that it hurts nobody any more.
			SlamFight.fly(m, ps, pr, w, log)
			# And whoever was at the bomb lets go of it.
			m.worker = 99
			for i in SEATS:
				ps[i].work = 0.0
		m.phase_t -= DT
		# A step has no exact length in these numbers, and every page counts down by itself: what is left over after the last step is nothing.
		if m.phase_t > DT * 0.25:
			return
		if m.phase == 0:
			m.phase = 1
			m.phase_t = 0.0
			say(log, at(E_LIVE, m.round, 0, 0, 0.0, 0.0, 0.0))
			return
		if m.score_a >= m.limit or m.score_b >= m.limit:
			finish(m, log)
			return
		m.round += 1
		m.attack = 1 - m.attack
		if m.score_a + 1 >= m.limit and m.score_b + 1 >= m.limit:
			decide(m)
		begin(m, ps, pr, spots, w, log)
		return
	if m.mode != M_ZONE:
		m.clock -= DT
	SlamFight.fly(m, ps, pr, w, log)
	for i in SEATS:
		var p := ps[i]
		if p.active == 0:
			continue
		if p.alive == 1:
			if p.y < w.bottom or p.deep_t > 1.5 or p.wet > 3.2:
				SlamFight.hurt(m, ps, i, i, 500.0, HOW_FALL, 1, p.x, p.y, p.z, log)
			if p.alive == 0:
				continue
			p.safe_t = down(p.safe_t)
			p.regen_t = down(p.regen_t)
			if p.regen_t <= 0.0 and p.hp < 100.0:
				p.hp = lo(p.hp + DT * 60.0, 100.0)
				if p.hp >= 100.0:
					p.hurt_by = 0
		elif m.mode != M_FUSE:
			p.spawn_t -= DT
			var hold := (keys[i] & WAIT) != 0 and p.spawn_t > 0.0 - SPAWN_HOLD_MAX
			# In Control everybody who comes back costs their side a life.
			var out := m.mode == M_CTRL and (m.lives_a if p.team == 0 else m.lives_b) == 0
			if p.spawn_t <= 0.0 and not hold and not out:
				if SlamSpawns.place(m, ps, spots, w, i, log) and m.mode == M_CTRL:
					if p.team == 0:
						m.lives_a -= 1
					else:
						m.lives_b -= 1
	match m.mode:
		M_ZONE:
			zone_rules(m, ps, spots, log)
		M_FUSE:
			fuse_rules(m, ps, keys, spots, w, log)
		M_TEAM:
			SlamTeam.team_rules(m, ps, spots)
		M_CTRL:
			control_rules(m, ps, spots, log)
	if m.phase != 1 or SlamSpawns.by_rounds(m.mode):
		return
	if m.score_a >= m.limit or m.score_b >= m.limit:
		finish(m, log)
	elif m.clock <= 0.0:
		m.clock = 0.0
		# Level after overtime as well: the next point decides. A match has a winner.
		if m.overtime == 1 and m.score_a == m.score_b and m.phase_t < LAST_WORD:
			m.phase_t += DT
			return
		m.phase_t = 0.0
		if m.score_a != m.score_b:
			finish(m, log)
		elif m.overtime == 0:
			# Level at the end: start fresh so it takes a real play to win.
			m.overtime = 1
			m.clock = 120.0
			if m.mode == M_ZONE:
				next_hill(m, spots, log)
				m.limit = m.score_a + 10
			elif m.mode == M_TEAM:
				m.limit = m.score_a + 1
		else:
			finish(m, log)
