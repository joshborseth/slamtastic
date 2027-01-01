class_name SlamFight
extends SlamK
## Shooting, melee, grenades and getting hurt: core/fight.blood.
##
## Gone with what they served: Benny (`meow`, `roar`, `burn`), the semtex (`cling`), and the core of Overload (`toss`, `let_go`; the bomb of Search and
## Destroy never used that one). Nobody has a perk, nobody carries anything, and every shot takes one round.

## How far a frag reaches and what it does right where it goes off, and how far a stun reaches.
const FRAG_REACH: float = 6.2
const FRAG_MOST: float = 145.0
const STUN_REACH: float = 7.5
## How long a press waits for the gun to be ready, in seconds.
const EARLY: float = 0.2
## An empty gun needs its bolt pulled as well, so its rounds only count from this part of the reload on.
const BOLTED: float = 0.86
## How long the gun stays up after a shot before one runs on. Taps in a row do not bring it down in between.
const REST: float = 0.18
## How much of a blow is left out when it met somebody.
const FREED: float = 0.17
## How quickly the kick of an automatic gun fades while it goes on firing: hardly. What it climbs is for the hand to hold, and comes back once the trigger is let go.
const HANG: float = 0.4
## How quickly a flinch passes.
const SORE: float = 7.0
## The part of a kick that is chance.
const CHANCE: float = 0.13
## How much of the usual speed the sights come up at during a slide.
const SLID_AIM: float = 0.6
## The most a flinch lifts the sight, in radians, however many hits come at once.
const FLINCH: float = 0.009

const LEGS: float = 0.26
## Nothing of anybody is farther than this from the line they stand on: LEGS and a little more than SLIDE_LEGS.
const REACH: float = 0.9
## What `ray_body` says of a ray that meets nobody. Only for reading.
const PAST_BY: Array = [SlamWorld.FAR, 0]
## Added to the part that was hit when the bullet came through something.
const THROUGH: int = 4
const CUT: float = 65.0
## How long after its first touch of the ground a smoke goes off.
const DOWN: float = 0.2

## What one shot did to one body, where its last pellet went in, and how many of them came through something.
## A new one is Blood's NO_WOUND.
class Wound:
	extends RefCounted
	var much: float = 0.0
	var n: int = 0
	var heads: int = 0
	var trunks: int = 0
	var x: float = 0.0
	var y: float = 0.0
	var z: float = 0.0
	var walls: int = 0

## Eight times NO_WOUND: what `volley` fills in, one for each seat. Nothing at all stands for NO_WOUND, as making these takes longer than the shot itself.
static func no_wounds() -> Array[Wound]:
	var got: Array[Wound] = []
	got.resize(SEATS)
	return got

## Eight times Blood's NOBODY, which is nothing at all here. A body without height is not there either.
static func nobodies() -> Array[SlamPose]:
	var them: Array[SlamPose] = []
	them.resize(SEATS)
	return them

## Runs a player's hands for one step: swapping, reloading, aiming and firing. Returns 1 when a shot
## leaves the gun, 2 for a melee, 3 for a lethal and 6 for a tactical. (4 and 5 were the core.)
static func hands(p: SlamPlayer, c: SlamCmd, id: int, log: SlamLog) -> int:
	var g := p.gun()
	var press := c.keys & (c.keys ^ p.held)
	# A press that comes a moment too early still counts, as soon as it can.
	var fresh := press & (FIRE | RELOAD | SWAP | MELEE | NADE | TAC)
	# A shot asked for in a run waits until the gun is up, however long that takes, one whose trigger is still held until it can go, and a reload until the bolt is home.
	# Whatever else the hands are asked for while they are at something waits until that is done. Only the same thing once more has to be asked for near its end: two quick presses are not two blows.
	var loaded := p.ammo() > 0
	var throws := p.nade_t > 0.0 or p.cook > 0.0
	var waits := p.want != 0 and (p.want & FIRE != 0 and (loaded and p.sprint > 0.0 or (loaded or p.reload_t > 0.0) and c.keys & FIRE != 0)
		or p.want & RELOAD != 0 and (p.fire_cd > 0.0 or p.swap_t > 0.0)
		or p.want & (RELOAD | SWAP | NADE | TAC) != 0 and p.melee_t > 0.0
		or p.want & (RELOAD | SWAP | MELEE | TAC) != 0 and throws
		or p.want & (RELOAD | SWAP | MELEE | NADE) != 0 and p.tac_t > 0.0
		or p.want & (NADE | TAC) != 0 and p.swap_t > 0.0)
	if not waits:
		p.want_t = down(p.want_t)
	if fresh != 0:
		p.want = fresh
		p.want_t = EARLY
	elif p.want_t <= 0.0:
		p.want = 0
	# A guess goes on with what is under way and begins nothing. The move that is still to come does that, or it would be done twice.
	var ask := 0 if c.guess == 1 else p.want
	p.swap_t = down(p.swap_t)
	p.melee_t = down(p.melee_t)
	if p.fire_cd > 0.0:
		p.fire_cd -= DT
	p.bolt_t = down(p.bolt_t)

	# While an automatic gun goes on firing only what a wound did to the aim goes by itself.
	var goes := g.auto == 1 and p.streak > 0 and c.keys & FIRE != 0 and loaded and p.reload_t <= 0.0
	var calm: float = HANG if goes else (5.0 if p.fire_cd > 0.0 else 11.0)
	var sore: float = SORE if goes else calm
	p.kick_p -= ((p.kick_p - p.sore_p) * calm + p.sore_p * sore) * DT
	p.kick_y -= ((p.kick_y - p.sore_y) * calm + p.sore_y * sore) * DT
	p.sore_p -= p.sore_p * sore * DT
	p.sore_y -= p.sore_y * sore * DT
	# A flinch comes in over a few steps, so the eye can follow it.
	p.kick_p += p.jolt_p * 0.4
	p.kick_y += p.jolt_y * 0.4
	p.sore_p += p.jolt_p * 0.4
	p.sore_y += p.jolt_y * 0.4
	p.jolt_p *= 0.6
	p.jolt_y *= 0.6
	p.rest_t = REST if c.keys & FIRE != 0 and loaded else down(p.rest_t)
	if p.fire_cd <= 0.0 and c.keys & FIRE == 0:
		p.streak = 0
	# Whoever does something can be hurt.
	if c.keys & ADS != 0:
		p.safe_t = 0.0

	# A grenade stays in the hand for as long as its key is held, and burns all the while.
	p.nade_t = down(p.nade_t)
	if p.cook > 0.0 and c.guess == 1:
		# Only a real move lets go of it, even when its time is up.
		p.cook = hi(p.cook - DT, DT)
	elif p.cook > 0.0:
		p.cook = down(p.cook)
		if p.nade_t <= 0.0 and (c.keys & NADE == 0 or p.cook <= 0.0):
			p.nade_t = THROW
		if p.nade_t > 0.0 and p.nade_t <= OPEN or p.cook <= 0.0:
			p.cook = 0.0
			return 3

	# A tactical leaves the hand as soon as its key is down. A guess stops right before that.
	if p.tac_t > 0.0:
		var next := hi(p.tac_t - DT, OPEN + 0.001) if c.guess == 1 and p.tac_t > OPEN else down(p.tac_t)
		var now := p.tac_t > OPEN and next <= OPEN
		p.tac_t = next
		if now:
			return 6

	# A blow that met somebody lets go of the hands a little sooner.
	var cutting := p.melee_t > (FREED if p.cut == 1 else 0.0)

	var busy := p.swap_t > 0.0 or cutting or p.nade_t > 0.0 or p.cook > 0.0 or p.tac_t > 0.0
	# Two things asked for in the very same step: the shot goes first if the gun is up, and the other right after it. Nothing a hand asked for is lost.
	if ask & FIRE != 0 and not busy and loaded and p.reload_t <= 0.0 and p.fire_cd <= 0.0 and p.sprint <= 0.0:
		ask = FIRE
	if p.reload_t > 0.0:
		p.reload_t = down(p.reload_t)
		if g.each == 0:
			if p.reload_t <= g.reload * (1.0 - (BOLTED if p.ammo() == 0 else g.seat)):
				p.set_ammo(g.mag)
		elif p.reload_t <= 0.0:
			p.set_ammo(p.ammo() + 1)
			if p.ammo() < g.mag:
				p.reload_t = g.reload
				say(log, at(E_RELOAD, id, p.gun_id(), p.ammo(), p.x, p.y, p.z))
	if ask & SWAP != 0 and not cutting and p.cook <= 0.0 and p.tac_t <= 0.0:
		p.want = p.want & (p.want ^ SWAP)
		if p.second == NO_GUN:
			return 0
		p.slot = 1 - p.slot
		p.reload_t = 0.0
		p.swap_t = p.gun().raise
		var bolt := p.bolt_t
		p.bolt_t = hi(p.fire_cd, 0.0)
		p.fire_cd = bolt
		p.streak = 0
		say(log, at(E_SWAP, id, p.gun_id(), 0, p.x, p.y, p.z))
		return 0
	if ask & MELEE != 0 and not cutting and p.nade_t <= 0.0 and p.cook <= 0.0 and p.tac_t <= 0.0:
		p.want = p.want & (p.want ^ MELEE)
		p.melee_t = 0.62
		p.cut = 0
		p.reload_t = 0.0
		p.safe_t = 0.0
		say(log, at(E_MELEE, id, 0, 0, p.x, p.y, p.z))
		return 2
	if ask & NADE != 0 and not busy and p.nades > 0:
		p.want = p.want & (p.want ^ NADE)
		p.nades -= 1
		p.cook = FUSE
		p.reload_t = 0.0
		p.safe_t = 0.0
		return 0
	if ask & TAC != 0 and not busy and p.tacs > 0:
		p.want = p.want & (p.want ^ TAC)
		p.tacs -= 1
		p.tac_t = THROW
		p.reload_t = 0.0
		p.safe_t = 0.0
		return 0

	# Once the rounds are in, the rest of the move is for show: shooting, aiming or a slide cuts it short, as swapping, a blow and a throw do anyway.
	if g.each == 0 and p.reload_t > 0.0 and p.ammo() == g.mag and ((c.keys | ask) & (FIRE | ADS) != 0 or p.slide_t > 0.0):
		p.reload_t = 0.0
	var up := c.keys & ADS != 0 and not busy and p.reload_t <= 0.0
	# Down on the floor the sights come up more slowly: they are there when the slide ends.
	if up:
		p.ads = lo(p.ads + DT / g.ads * (SLID_AIM if p.slide_t > 0.0 else 1.0), 1.0)
	else:
		p.ads = hi(p.ads - DT / (g.ads * 0.8), 0.0)

	var empty := p.ammo() == 0
	# Pulling the trigger again breaks a reload off, but not in the last moment before the rounds are in: then the shot waits for them.
	var nearly := g.each == 0 and p.reload_t > 0.0 and p.ammo() < g.mag and p.reload_t - g.reload * (1.0 - g.seat) < EARLY - DT
	var pull := ask & FIRE != 0 or g.auto == 1 and c.keys & FIRE != 0 and p.reload_t <= 0.0
	if (ask & RELOAD != 0 and p.ammo() < g.mag or empty) and p.reload_t <= 0.0 and not busy and p.fire_cd <= 0.0:
		if empty and press & FIRE != 0:
			say(log, at(E_DRY, id, 0, 0, p.x, p.y, p.z))
		p.want = 0
		p.reload_t = g.reload
		# Whoever watches sees and hears the bolt being pulled as well when it was shot dry.
		var e := at(E_RELOAD, id, p.gun_id(), 0, p.x, p.y, p.z)
		e.nx = 1.0 if empty else 0.0
		say(log, e)
		return 0
	if pull and not busy and not nearly and p.fire_cd <= 0.0 and p.sprint <= 0.0 and not empty:
		p.want = p.want & (p.want ^ FIRE)
		p.reload_t = 0.0
		p.fire_cd = hi(p.fire_cd, 0.0 - DT) + g.gap
		p.set_ammo(p.ammo() - 1)
		p.safe_t = 0.0
		return 1
	return 0

## The kick of the shot that just went. Every gun has its own way, which can be learned: the first shots climb straight up, then it
## hangs there and swings, first to its own side, then back. A little of it is chance, so nobody can stop looking. Aiming takes a third off.
static func recoil(p: SlamPlayer) -> void:
	var g := p.gun()
	var steady := 1.0 - p.ads * 0.3
	p.kick_p += g.kick_p * steady * (1.2 if p.streak < 2 else (1.0 if p.streak < 9 else g.calm)) * (1.0 + CHANCE * dice(p.seq * 5 + 3))
	var n := float(p.streak) - 4.0
	var way: float = 0.12 if n < 0.0 else g.lean + (1.0 - g.lean) * sin(n * g.wave + 0.12)
	p.kick_y += g.kick_y * steady * (g.drift * way + CHANCE * dice(p.seq * 7 + 5))
	p.streak += 1

## Distance along a ray to an upright cylinder, or FAR.
static func ray_post(ox: float, oy: float, oz: float, dx: float, dy: float, dz: float, x: float, z: float, r: float, y0: float, y1: float) -> float:
	var fx := ox - x
	var fz := oz - z
	var a := dx * dx + dz * dz
	var c := fx * fx + fz * fz - r * r
	if a < 0.00001:
		return cap(y0 - oy, 0.0, SlamWorld.FAR) if c < 0.0 else SlamWorld.FAR
	var b := fx * dx + fz * dz
	var d := b * b - a * c
	if d < 0.0:
		return SlamWorld.FAR
	var s := sqrt(d)
	var near := hi((0.0 - b - s) / a, 0.0)
	var far := (0.0 - b + s) / a
	if far < 0.0:
		return SlamWorld.FAR
	var ya := oy + dy * near
	var yb := oy + dy * far
	if ya >= y0 and ya <= y1:
		return near
	if ya > y1 and yb <= y1:
		return (y1 - oy) / dy
	if ya < y0 and yb >= y0:
		return (y0 - oy) / dy
	return SlamWorld.FAR

static func ray_ball(ox: float, oy: float, oz: float, dx: float, dy: float, dz: float, x: float, y: float, z: float, r: float) -> float:
	var fx := ox - x
	var fy := oy - y
	var fz := oz - z
	var b := fx * dx + fy * dy + fz * dz
	var c := fx * fx + fy * fy + fz * fz - r * r
	var d := b * b - c
	if d < 0.0 or (b > 0.0 and c > 0.0):
		return SlamWorld.FAR
	return hi(0.0 - b - sqrt(d), 0.0)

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
	var b := SlamPose.new()
	stand(p, b)
	return b

## The same, into a pose there is already.
static func stand(p: SlamPlayer, b: SlamPose) -> void:
	b.x = p.x
	b.y = p.y
	b.z = p.z
	b.h = p.height
	b.lx = 0.0
	b.lz = 0.0
	var vx := p.vx
	var vz := p.vz
	var v := sqrt(vx * vx + vz * vz)
	if v < 0.01:
		return
	var far: float = SLIDE_LEGS if p.slide_t > 0.0 else 0.0 - lo(v * STRIDE, STRIDE_MOST)
	b.lx = vx / v * far
	b.lz = vz / v * far

## The legs: a post, drawn out to where a stride or a slide takes them.
static func ray_legs(b: SlamPose, ox: float, oy: float, oz: float, dx: float, dy: float, dz: float) -> float:
	var top := b.y + b.h * 0.44
	var l := len2(b.lx, b.lz)
	if l < 0.01:
		return ray_post(ox, oy, oz, dx, dy, dz, b.x, b.z, LEGS, b.y, top)
	var ux := b.lx / l
	var uz := b.lz / l
	# Squeezed along the stride it is round again. How far along the ray something lies stays the same.
	var k := LEGS / (LEGS + l * 0.5)
	var fx := ox - b.x - b.lx * 0.5
	var fz := oz - b.z - b.lz * 0.5
	return ray_post((fx * ux + fz * uz) * k, oy, fz * ux - fx * uz, (dx * ux + dz * uz) * k, dy, dz * ux - dx * uz, 0.0, 0.0, LEGS, b.y, top)

## Whether a ray goes past a body for certain: nearly every one goes past nearly everybody, and this is soon said.
static func goes_by(b: SlamPose, ox: float, oz: float, dx: float, dz: float) -> bool:
	var beside := (ox - b.x) * dz - (oz - b.z) * dx
	return beside * beside > (dx * dx + dz * dz) * REACH * REACH

## Where a ray meets a body, and whether that is the head (2), the trunk (1) or the legs (0): [float, int].
## Everyone has the same outline here, whatever their character looks like.
static func ray_body(b: SlamPose, ox: float, oy: float, oz: float, dx: float, dy: float, dz: float) -> Array:
	if goes_by(b, ox, oz, dx, dz):
		return PAST_BY
	var head := ray_ball(ox, oy, oz, dx, dy, dz, b.x, b.y + b.h - 0.2, b.z, 0.25)
	var trunk := ray_post(ox, oy, oz, dx, dy, dz, b.x, b.z, 0.33, b.y + b.h * 0.44, b.y + b.h - 0.38)
	var legs := ray_legs(b, ox, oy, oz, dx, dy, dz)
	var t := lo(head, lo(trunk, legs))
	return [t, 0 if t >= SlamWorld.FAR else (2 if t == head else (1 if t == trunk else 0))]

## Where everyone was at the moment the shooter saw. Always a pose of its own, never one of the ring.
static func seen(past: Array[SlamPose], j: int, view: float, last: int) -> SlamPose:
	var t := whole(view)
	var k := view - float(t)
	if t >= last:
		return past[(last % PAST) * SEATS + j].clone()
	var a := past[(t % PAST) * SEATS + j]
	var b := past[((t + 1) % PAST) * SEATS + j]
	if absf(a.x - b.x) + absf(a.y - b.y) + absf(a.z - b.z) > 3.0:
		return b.clone()
	var o := SlamPose.new()
	o.x = a.x + (b.x - a.x) * k
	o.y = a.y + (b.y - a.y) * k
	o.z = a.z + (b.z - a.z) * k
	o.h = a.h + (b.h - a.h) * k
	o.lx = a.lx + (b.lx - a.lx) * k
	o.lz = a.lz + (b.lz - a.lz) * k
	return o

## The same, or where they are now while the match is too young to remember.
static func where_was(m: SlamMatch, ps: Array[SlamPlayer], past: Array[SlamPose], j: int, view: float) -> SlamPose:
	# The step being played now is written when it is over.
	return seen(past, j, view, m.tick - 1) if m.tick > 30 else pose(ps[j])

## Whether anything of a body can be seen from (x, y, z): the head, or one side of the chest.
static func shows(w: SlamWorld, x: float, y: float, z: float, b: SlamPose) -> bool:
	var far := hi(len2(b.x - x, b.z - z), 0.1)
	var sx := (b.z - z) / far * 0.3
	var sz := (x - b.x) / far * 0.3
	var chest := b.y + b.h * 0.65
	# What hides the head mostly hides the rest too, so that is asked first.
	var n := SlamSight.blocker(w, x, y, z, b.x, b.y + b.h - 0.15, b.z, SlamSight.CLEAR, SlamSight.CLEAR)
	if n != SlamSight.CLEAR:
		n = SlamSight.blocker(w, x, y, z, b.x + sx, chest, b.z + sz, n, SlamSight.CLEAR)
	if n != SlamSight.CLEAR:
		n = SlamSight.blocker(w, x, y, z, b.x - sx, chest, b.z - sz, n, SlamSight.CLEAR)
	return n == SlamSight.CLEAR

## Everyone player `i` may hit, where they stood on that player's screen. Somebody who `shoots` cannot hit whom the line of the shot goes past, so nobody asks whether
## those are still in sight: that takes longer than all the rest.
static func aimed_at(m: SlamMatch, ps: Array[SlamPlayer], past: Array[SlamPose], w: SlamWorld, i: int, view: float, them: Array[SlamPose], shoots: bool = false) -> void:
	var now := float(m.tick)
	var when := cap(view, now - 26.0, now)
	var p := ps[i]
	var late := now - when > GRACE
	var line := late and shoots and p.gun().pellets == 1
	var way := SlamGuns.aim(p, p.gun(), 0) if line else Vector3.ZERO
	for j in SEATS:
		if j == i or ps[j].active == 0 or ps[j].alive == 0 or ps[j].team == p.team and m.ff == 0:
			continue
		var b := where_was(m, ps, past, j, when)
		if line and goes_by(b, p.x, p.z, way.x, way.z):
			continue
		if late and not shows(w, p.x, p.y + p.height - EYE, p.z, where_was(m, ps, past, j, now - GRACE)):
			continue
		them[j] = b

static func hurt(m: SlamMatch, ps: Array[SlamPlayer], by: int, j: int, much: float, how: int, zone: int, x: float, y: float, z: float, log: SlamLog) -> void:
	if ps[j].alive == 0 or m.phase != 1:
		return
	if ps[j].safe_t > 0.0:
		if by != j:
			say(log, at(E_SAFE, by, j, 0, x, y, z))
		return
	var dmg := much
	var took := lo(ps[j].hp, dmg)
	ps[j].hp -= dmg
	ps[j].regen_t = 4.0
	# Where bullets do not ask whose they are, one of ours is worth nothing.
	var foe := by != j and ps[by].team != ps[j].team
	if foe:
		ps[by].damage += whole(took)
		ps[j].hurt_by = ps[j].hurt_by | (1 << by)
	var dead := ps[j].hp <= 0.0
	# Whoever is hit flinches: up, and a little away from where it came from. Always the same for the same wound.
	if by != j:
		var d := hi(len2(ps[by].x - ps[j].x, ps[by].z - ps[j].z), 0.1)
		var right := ((ps[by].x - ps[j].x) * cos(ps[j].yaw) - (ps[by].z - ps[j].z) * sin(ps[j].yaw)) / d
		var k := lo(0.0028 + took * 0.00006, FLINCH - lo(ps[j].jolt_p, FLINCH))
		ps[j].jolt_p += k
		ps[j].jolt_y += k * 0.4 * right
	var e := at(E_HIT, by, j, whole(dmg), x, y, z)
	e.nx = float(zone & 3)
	e.ny = 1.0 if dead else 0.0
	e.nz = 1.0 if zone & THROUGH != 0 else 0.0
	say(log, e)
	if not dead:
		return
	ps[j].alive = 0
	ps[j].fell = 1
	ps[j].hp = 0.0
	ps[j].deaths += 1
	ps[j].run = 0
	if m.mode == M_TEAM:
		SlamTeam.fell(m, ps[j].team)
	ps[j].spawn_t = SlamModes.spawn_wait(m.mode)
	if by != j and not foe:
		ps[by].score -= least(ps[by].score, 50)
	if foe:
		ps[by].kills += 1
		ps[by].score += 100
		ps[by].run += 1
		for k in SEATS:
			if k != by and k != j and ps[j].hurt_by & (1 << k) != 0:
				ps[k].assists += 1
				ps[k].score += 25
	var n := at(E_KILL, by, j, how, ps[j].x, ps[j].y, ps[j].z)
	n.nx = float(zone & 3)
	n.ny = float(ps[by].run)
	n.nz = len2(ps[by].x - ps[j].x, ps[by].z - ps[j].z)
	say(log, n)

## The part that is told: the head (2), the trunk (1) or the legs (0).
static func part_of(b: Wound) -> int:
	return 2 if b.heads * 2 >= b.n else (1 if b.trunks > 0 else 0)

## How thick the soft thing `h` is along a shot, or FAR if it is hard or thicker than `most`.
static func thick(w: SlamWorld, h: SlamHit, x: float, y: float, z: float, dx: float, dy: float, dz: float, most: float) -> float:
	if most <= 0.0 or h.hit == 0 or h.brush >= ON_BODY or w.solid(h.brush).flags & SOFT == 0:
		return SlamWorld.FAR
	# Looking back from as far behind it as the bullet may get.
	var to := h.t + most
	var back := SlamWorld.cast(w, x + dx * to, y + dy * to, z + dz * to, 0.0 - dx, 0.0 - dy, 0.0 - dz, most, THIN | CLIP)
	return most - back.t if back.hit == 1 and back.brush == h.brush else SlamWorld.FAR

## Follows each pellet of a shot and adds up what it does to the bodies in `them`, one for each seat. One blast is one wound, however many pellets it takes.
## A bullet goes on through a body and through what is soft and thin, as far as its gun is good for it, and with less behind it each time: a Verdict takes down two who
## stand in line, a Hornet hardly scratches the second. The first thing it meets is told as the shot, what it meets after that like the pellets of a blast.
## The server and the page both ask this, so they agree on who is hit.
static func volley(p: SlamPlayer, i: int, them: Array[SlamPose], w: SlamWorld, got: Array[Wound], log: SlamLog) -> void:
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
				if done & (1 << j) != 0 or them[j] == null or them[j].h <= 0.0:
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
				if got[who] == null:
					got[who] = Wound.new()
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
				var deep := thick(w, wall, p.x + dx * from, oy + dy * from, p.z + dz * from, dx, dy, dz, g.pierce)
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
	aimed_at(m, ps, past, w, i, view, them, true)
	var got := no_wounds()
	volley(ps[i], i, them, w, got, log)
	for j in SEATS:
		var b := got[j]
		if b != null:
			hurt(m, ps, i, j, b.much, ps[i].gun_id(), part_of(b) + (THROUGH if b.walls > 0 else 0), b.x, b.y, b.z, log)

## Whom the knife reaches: whoever of `them` stands nearest in front. SEATS or more is nobody.
static func knifed(p: SlamPlayer, i: int, them: Array[SlamPose], w: SlamWorld) -> int:
	var fx := 0.0 - sin(p.yaw)
	var fz := 0.0 - cos(p.yaw)
	var best: float = 2.3
	var who: int = 99
	for j in them.size():
		var o := them[j]
		if j == i or o == null or o.h <= 0.0 or absf(o.y - p.y) > 1.5:
			continue
		var d := len2(o.x - p.x, o.z - p.z)
		if d < best and ((o.x - p.x) * fx + (o.z - p.z) * fz) / hi(d, 0.01) > 0.72 and SlamWorld.sees(w, p.x, p.y + 1.2, p.z, o.x, o.y + 1.0, o.z):
			best = d
			who = j
	return who

## What a blow does: whoever is met from behind is down.
static func blow(_p: SlamPlayer, behind: bool) -> float:
	return 150.0 if behind else CUT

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
	hurt(m, ps, i, who, blow(p, behind), HOW_BLOW, 1, o.x, o.y + 1.2, o.z, log)

## Throws what `did` stands for in `hands`: the lethal, which has `burns` seconds left, or the tactical.
## Something leaves the hand. Returns its place among `pr`, or how many there are when none is free.
static func lob(ps: Array[SlamPlayer], pr: Array[SlamProj], i: int, did: int, burns: float, log: SlamLog) -> int:
	var p := ps[i]
	var kind: int = T_FRAG
	var t: float = burns
	if did == 6:
		kind = T_SMOKE if p.tac == SMOKE else T_STUN
		t = SMOKE_FUSE if p.tac == SMOKE else TAC_FUSE
	var c := cos(p.pitch + 0.12)
	var dx := 0.0 - sin(p.yaw) * c
	var dy := sin(p.pitch + 0.12)
	var dz := 0.0 - cos(p.yaw) * c
	for k in pr.size():
		var q := pr[k]
		if q.on == 1:
			continue
		var y := p.y + p.height - 0.2
		q.on = 1
		q.by = i
		q.t = t
		q.x = p.x
		q.y = y
		q.z = p.z
		q.vx = dx * 18.5 + p.vx * 0.4
		q.vy = dy * 18.5 + 1.5
		q.vz = dz * 18.5 + p.vz * 0.4
		q.kind = kind
		q.stuck = 0
		say(log, at(E_THROW, i, k, kind, p.x, y, p.z))
		return k
	return pr.size()

## One step of the way of something thrown. Says how hard it hit something, or 0.
static func roll(q: SlamProj, w: SlamWorld) -> float:
	q.t -= DT
	if q.kind == T_CLOUD:
		return 0.0
	var keep: float = 0.2 if q.kind == T_SMOKE else 0.42
	var falls := q.vy < 0.0
	var f := SlamFlight.new()
	f.x = q.x
	f.y = q.y
	f.z = q.z
	f.vx = q.vx
	f.vy = q.vy
	f.vz = q.vz
	var hard := SlamWorld.bounce(w, f, 0.07, keep)
	q.x = f.x
	q.y = f.y
	q.z = f.z
	q.vx = f.vx
	q.vy = f.vy
	q.vz = f.vz
	# A smoke goes off where it comes down, so a throw can be learned.
	if q.kind == T_SMOKE and hard > 0.0 and falls and q.vy >= 0.0:
		q.t = lo(q.t, DOWN)
	return hard

## One step of the way of something. One whose fuse is down goes nowhere any more.
## (`m` and `ps` were for the semtex, which met people on its way.)
static func glide(_m: SlamMatch, _ps: Array[SlamPlayer], q: SlamProj, w: SlamWorld, k: int, log: SlamLog) -> void:
	if q.t <= 0.0:
		return
	var hard := roll(q, w)
	if hard > 1.5:
		say(log, at(E_BOUNCE, k, q.kind, whole(hard), q.x, q.y, q.z))

static func fly(m: SlamMatch, ps: Array[SlamPlayer], pr: Array[SlamProj], w: SlamWorld, log: SlamLog) -> void:
	for k in pr.size():
		var q := pr[k]
		if q.on == 0:
			continue
		glide(m, ps, q, w, k, log)
		if q.t > 0.0:
			continue
		var by := q.by
		if q.kind == T_SMOKE:
			q.kind = T_CLOUD
			q.t = SMOKE_TIME
			say(log, at(E_POP, q.by, T_SMOKE, 0, q.x, q.y, q.z))
		else:
			q.on = 0
			if q.kind == T_STUN:
				say(log, at(E_POP, q.by, T_STUN, 0, q.x, q.y, q.z))
				stun(m, ps, w, by, q.x, q.y + 0.1, q.z, log)
			elif q.kind == T_CLOUD:
				say(log, at(E_POP, q.by, T_CLOUD, 0, q.x, q.y, q.z))
			else:
				say(log, at(E_BLAST, q.by, q.kind, 0, q.x, q.y, q.z))
				blast(m, ps, w, by, q.x, q.y + 0.1, q.z, FRAG_REACH, FRAG_MOST, HOW_FRAG, log)

## How far (x, y, z) is from the middle of a body it can see, or FAR.
static func bare_to(o: SlamPlayer, w: SlamWorld, x: float, y: float, z: float) -> float:
	var mid := o.y + o.height * 0.55
	var n := SlamSight.blocker(w, x, y, z, o.x, mid, o.z, SlamSight.CLEAR, SlamSight.CLEAR)
	if n != SlamSight.CLEAR and SlamSight.blocker(w, x, y, z, o.x, o.y + o.height - 0.1, o.z, n, SlamSight.CLEAR) != SlamSight.CLEAR:
		return SlamWorld.FAR
	return sqrt((o.x - x) * (o.x - x) + (mid - y) * (mid - y) + (o.z - z) * (o.z - z))

## For how long a stun that goes off `d` metres away slows somebody down.
static func dazed(_o: SlamPlayer, d: float) -> float:
	return DAZE * (1.0 - 0.6 * d / STUN_REACH)

## How a blast `d` metres away throws somebody.
static func shove(o: SlamPlayer, x: float, z: float, reach: float, d: float) -> void:
	var k := 6.0 * (1.0 - d / reach) / hi(d, 0.3)
	o.vx += (o.x - x) * k
	o.vz += (o.z - z) * k
	o.vy += 3.0 * (1.0 - d / reach)

## What something that goes off at (x, y, z) does to the feet of whoever threw it, and nothing of how much it hurts. Says for how long it stuns them, 0 for a push, or below 0 when it does not reach them.
static func kicked(o: SlamPlayer, w: SlamWorld, kind: int, x: float, y: float, z: float) -> float:
	var d := bare_to(o, w, x, y + 0.1, z)
	if kind == T_STUN:
		if d > STUN_REACH or o.safe_t > 0.0:
			return -1.0
		var long := dazed(o, d)
		o.stun_t = hi(o.stun_t, long)
		return long
	if d > FRAG_REACH:
		return -1.0
	shove(o, x, z, FRAG_REACH, d)
	return 0.0

## Everybody near a stun who is not on the side of whoever threw it, and that player too: slow on their feet, and no running, for a while.
static func stun(m: SlamMatch, ps: Array[SlamPlayer], w: SlamWorld, by: int, x: float, y: float, z: float, log: SlamLog) -> void:
	for j in SEATS:
		var o := ps[j]
		if o.active == 0 or o.alive == 0 or o.safe_t > 0.0 or j != by and o.team == ps[by].team and m.ff == 0:
			continue
		var d := bare_to(o, w, x, y, z)
		if d > STUN_REACH:
			continue
		var long := dazed(o, d)
		o.stun_t = hi(o.stun_t, long)
		say(log, at(E_DAZE, by, j, whole(long * 100.0), o.x, o.y + 1.2, o.z))

static func blast(m: SlamMatch, ps: Array[SlamPlayer], w: SlamWorld, by: int, x: float, y: float, z: float, reach: float, most: float, how: int, log: SlamLog) -> void:
	for j in SEATS:
		var o := ps[j]
		if o.active == 0 or o.alive == 0 or j != by and o.team == ps[by].team and m.ff == 0:
			continue
		var d := bare_to(o, w, x, y, z)
		if d > reach:
			continue
		hurt(m, ps, by, j, most * (1.0 - 0.8 * d / reach), how, 1, o.x, o.y + o.height * 0.55, o.z, log)
		shove(o, x, z, reach, d)
