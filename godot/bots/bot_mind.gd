class_name BotMind
extends RefCounted
## Plays one seat of a match by itself: the bots of private matches, and the test players. `server/bots/brain.ts`.
## The squad (bot_squad.gd) says what there is to do, and this is how one player does it: finds the way, runs and slides like somebody who has practised, takes corners wide,
## throws what there is where it helps, and fights whoever comes in sight with the hands of a human (bot_aim.gd).
##
##     var bot := BotMind.make(2, seat, map)          # once for each seat
##     host.input(seat, [bot.think(host)])            # once for each step, before host.tick()
##
## A bot knows what somebody in its seat could know. Of the others it uses only those it has in sight, in front of its eyes and for long enough to have noticed them,
## and what its side has heard of (`BotSquad.known`).

## How good each of `NAMES` is. Each gets about half as many kills against the next one as that one gets; below 0 they only aim and react worse still.
const SKILLS: Array[float] = [-0.4, 0.2, 0.6, 0.9]
const NAMES: Array[String] = ["Recruit", "Regular", "Hardened", "Veteran"]

const RUN: int = BotSquad.RUN
const PUSH: int = BotSquad.PUSH
const HOLD: int = BotSquad.HOLD
const WAIT: int = BotSquad.WAIT
const NOWHERE: Vector3 = Vector3.INF
## The steps from letting go of the key until something has left the hand.
const HAND: int = ceili((SlamK.THROW - SlamK.OPEN) / SlamK.DT) + 2

## Something about to be thrown, and how.
class Throw:
	extends RefCounted
	var yaw: float
	var pitch: float
	var key: int
	var cook: int
	var till: int
	var held: int = 0
	# Where it must not catch one of ours: where it is to go off, how far it reaches, and how many seconds after it is begun.
	var at: Vector3
	var reach: float = 0.0
	var secs: float
	## For how many steps one still looks there once the key is up. The hand opens a little later, and whoever looks somewhere else by then throws it there.
	var after: int = 0

	func minds(where: Vector3, how_far: float, when: float) -> void:
		at = where
		reach = how_far
		secs = when
		after = HAND
		till += HAND

var skill: float
var seat: int
var g: BotGround
var aim: BotAim
var dice: RandomNumberGenerator = RandomNumberGenerator.new()

var _squad: BotSquad
var _seq: int = 0
var _lived: bool = false
var _sown: bool = false
# On the way: the next leg, the least that was ever left, since when one gets no nearer, and when to think it over.
var _leg: BotGround.Leg = BotGround.Leg.new()
var _least: float = 1.0e9
var _mark: int = 0
var _aimed: Vector3 = Vector3.ZERO
var _again: int = 0
var _wall: int = 0
## A way that leads nowhere: to this stand first, until then.
var _around: int = -1
var _around_till: int = 0
var _hop: int = -1
var _slide: int = 0
## Steps until the jump that finishes a slide cancel, 0 for none.
var _snap: int = 0
var _stuck: int = 0
var _lost: int = 0
var _was: Vector3 = Vector3.ZERO
var _run: int = 0
var _strafe: float = 1.0
var _flip: int = 0
# In a fight: whom, since when each of them is in sight, and where to get out of it.
var _prey: int = -1
var _since: int = 0
var _met: PackedInt32Array = []
var _last: PackedInt32Array = []
var _last_any: int = -9999
var _pause: float = 12.0
var _refuge: int = -1
var _refuge_till: int = 0
var _weigh: int = 0
## Who of ours is in the way of a shot, as `BotCare.in_line` says it, and for how many steps somebody has been.
var _blocked: int = 0
var _held: int = 0
# With nobody in sight: where to look, and until when. `_expect` is the stand somebody will show up at, and hot when somebody is known to be there.
var _dread: int = -1
var _gaze: float = 0.0
var _bored: int = 0
var _expect: int = -1
var _expect_till: int = 0
var _expect_hot: bool = false
var _think: int = 0
var _throw: Throw = null
var _poked: int = -999

## A bot for a seat. `strength` is 0 for a Recruit to 3 for a Veteran. The first one on a map takes a moment: see `prepare`.
static func make(strength: int, seat: int, map: SlamMapData) -> BotMind:
	var b := BotMind.new()
	b.skill = SKILLS[clampi(strength, 0, SKILLS.size() - 1)]
	b.seat = seat
	b.g = BotGround.of(map)
	b.aim = BotAim.new(b.skill, b.dice)
	b._met.resize(SlamK.SEATS)
	b._last.resize(SlamK.SEATS)
	return b

## Reads what the bots know about a map, which takes about a second the first time. A server calls it as it starts, and nobody has to wait for it later.
static func prepare(map: SlamMapData) -> void:
	BotGround.of(map)

## What a bot takes along. A side fills up in this order: the one who goes in first, two rifles, and only then somebody for the long ways. `nth` is how many bots the side has already.
static func outfit(nth: int) -> MatchLoad:
	return MatchLoad.of([SlamK.HORNET, SlamK.RIPSAW, SlamK.RIPSAW, SlamK.VERDICT][nth % 4])

static func _flat(a: Vector3, b: Vector3) -> float:
	return sqrt((a.x - b.x) * (a.x - b.x) + (a.z - b.z) * (a.z - b.z))

static func _toward(a: Vector3, b: Vector3) -> float:
	return atan2(a.x - b.x, a.z - b.z)

## One step of play.
func think(host: MatchHost) -> SlamCmd:
	var p := host.ps[seat]
	var now := host.m.tick
	if not _sown:
		# The same match is played the same way again.
		_sown = true
		dice.seed = host.m.seed * 16 + seat
	_seq = maxi(_seq, p.seq) + 1
	_squad = BotTable.at(host, g, skill).squad(host, seat, skill)
	var c := SlamCmd.new()
	c.seq = _seq
	c.view = float(now)
	if p.active == 0 or p.alive == 0:
		_lived = false
		c.yaw = aim.yaw
		c.pitch = aim.pitch
		return c
	if not _lived or now < _weigh - 600:
		_born(now, p.yaw)
	_play(host, p, now, c)
	c.yaw = aim.yaw
	c.pitch = aim.pitch
	return c

func _born(now: int, yaw: float) -> void:
	_lived = true
	aim.face(yaw)
	_prey = -1
	_refuge = -1
	_held = 0
	_expect = -1
	_throw = null
	_met.fill(-9999)
	_last.fill(-9999)
	_last_any = -9999
	_weigh = now + seat
	_think = now + seat
	_least = 1.0e9
	_mark = now
	_again = 0
	_around = -1
	_hop = -1
	_slide = 0
	_snap = 0
	_stuck = 0
	_lost = 0
	_run = 0
	_wall = 0
	_flip = now
	_bored = now

func _play(host: MatchHost, p: SlamPlayer, now: int, c: SlamCmd) -> void:
	var order := _squad.orders[seat]
	var at := Vector3(p.x, p.y, p.z)
	var here := _squad.sights.on[seat]
	if order == null:
		# Nobody has said anything yet.
		order = BotSquad.Order.new()
		order.goal = at
		order.stand = here
	var eye := p.eye()
	var gun := p.gun_id()
	var ammo := p.ammo()
	var use := order.use
	var keys := SlamK.USE if use else 0
	# How each gun likes to fight: the distance it wants, from where on it aims, and the steps between two pulls (0 holds the trigger).
	var likes := 16.0
	var aims := 6.0
	var pulls := 0
	match gun:
		SlamK.HORNET:
			likes = 7.0
			aims = 4.5
		SlamK.VERDICT:
			likes = 30.0
			aims = 5.0
			pulls = 24
		SlamK.SIDEKICK:
			likes = 9.0
			pulls = 9

	# Whom one sees, and whether it has sunk in yet.
	var prey := _spot(host, p, now, use)
	var near := SlamK.len2(prey.x - p.x, prey.z - p.z) if prey else 99.0
	var fight := prey != null and not use
	if prey:
		_expect = -1
	if now >= _weigh:
		_weigh = now + 7
		_decide(host, p, prey, near, order, here, ammo, now)

	# Where to go: the job, unless there is a grenade at one's feet or one has to get out of a fight.
	var flees := _dodge(host, p, now)
	var heeds := host.m.ff == 1 and not _squad.calls.is_empty() and not use
	if heeds and flees < 0:
		var call := BotCare.called(_squad, at, here)
		if call:
			flees = _away(p, call.at.x, call.at.z)
	var hiding := _refuge >= 0 and now < _refuge_till
	var goal := order.goal
	var goal_stand := order.stand
	if flees >= 0 or hiding:
		goal_stand = flees if flees >= 0 else _refuge
		goal = g.at[goal_stand]
	var leg := _route(now, at, goal, goal_stand)
	var away := _flat(leg.at, at)
	var there := leg.how == BotGround.THERE and away < 0.7 and _around < 0
	var climbs := leg.how == BotGround.CLIMB
	# What one of ours has called out goes off first, and then one goes on.
	var waits := heeds and flees < 0 and not climbs and BotCare.called(_squad, leg.at, g.stand(leg.at)) != null
	there = there or waits
	var way := _face(leg, at) if climbs else _toward(at, leg.at)

	# Where to look. A throw comes first, then whoever is in sight, then where somebody will come from, and else a few steps ahead.
	var hands := p.swap_t <= 0.0 and p.melee_t <= 0.0
	var wary := false
	if _throw and (now > _throw.till or prey and near < 9.0 and _throw.held == 0):
		_throw = null
	if _throw and host.m.ff == 1 and (now + seat) % 5 == 0:
		_mind_throw(host, p)
	if _throw:
		aim.to(_throw.yaw, _throw.pitch, 13.0, 9.0)
	elif fight:
		aim.on(prey, p, now - _since)
	else:
		if now >= _think:
			_think = now + 10
			_foresee(now, here, at, order, there)
		var hot := _expect >= 0 and _expect_hot
		var d := _flat(g.at[_expect], at) if _expect >= 0 else 99.0
		# Somebody may sit there whom nobody has seen yet: a look first, gun up, and then on.
		if (now + seat) % 6 == 0:
			_dread = _afraid(here, at, leg, order.fear) if not order.fear.is_empty() and not order.hurry else -1
		var fears := _dread >= 0 and not hot
		wary = fears or hot and (order.how != RUN or d < 11.0) and not order.hurry and not climbs
		if fears:
			var f := g.at[_dread]
			aim.to(_toward(at, f), atan2(f.y + 1.4 - eye.y, maxf(0.1, _flat(f, at))), 11.0, 7.0)
		elif _expect >= 0 and not climbs and (there or order.how == HOLD and away < 4.0 or wary or use) and d > 1.0:
			var x := g.at[_expect]
			aim.to(_toward(at, x), atan2(x.y + 1.35 - eye.y, d), 10.0 if hot else 6.0, 7.0 if hot else 5.0)
		elif there or use:
			aim.to(_watch(now, eye), 0.0, 4.0)
		else:
			var ahead := leg.eye if leg.how == BotGround.WALK else leg.at
			var far := _flat(ahead, at)
			var look := way if climbs else (_toward(at, ahead) if far > 1.0 else aim.yaw)
			# Nobody runs along with a wall in their face if the way itself is clear.
			if leg.how == BotGround.WALK:
				if (now + seat) % 8 == 0 and now >= _wall and absf(BotAim.turn(look - way)) > 0.15:
					_wall = now + 40 if g.look_far(eye, look) < 1.6 and g.look_far(eye, way) > 2.4 else 0
				if now < _wall:
					look = way
			aim.to(look, 0.0 if far < 1.0 else clampf(atan2(ahead.y + 1.4 - eye.y, maxf(3.0, far)), -0.45, 0.45), 8.0, 6.0)
	var hot := _expect >= 0 and _expect_hot
	var facing := absf(BotAim.turn(way - aim.yaw)) < 0.9

	# Nobody shoots at one of ours to get at one of them.
	_blocked = _in_the_way(host, p, prey, near) if fight and host.m.ff == 1 else 0
	_held = _held + 1 if _blocked else maxi(0, _held - 1)

	# What the hands do.
	if _throw:
		keys |= _toss()
	elif fight:
		var size := atan2(0.32, near) + 0.01
		var on := aim.off < size * (1.1 if pulls else 1.7) and aim.high < size * 2.4
		if near > aims and hands:
			keys |= SlamK.ADS
		if near < 1.9 and aim.off < 0.5:
			if host.m.ff == 0 or not BotCare.in_reach(host.ps, seat, aim.yaw, near):
				keys |= SlamK.MELEE
		elif on and ammo > 0 and not _blocked and (gun != SlamK.VERDICT or p.ads > 0.92 or near < 5.0):
			# Long shots go in short bursts, or the gun climbs away.
			if _seq % pulls < 2 if pulls else near < 26.0 or now % 40 < lerpf(30.0, 22.0, skill):
				keys |= SlamK.FIRE
		if hands and ammo == 0 and (p.main != SlamK.NO_GUN if p.slot else near < 16.0 and p.ammo_b > 0 and p.second != SlamK.NO_GUN):
			keys |= SlamK.SWAP
	elif not use:
		var calm := now - _last_any
		if p.slot and p.main != SlamK.NO_GUN and calm > 60 and hands and now % 30 == 0:
			keys |= SlamK.SWAP
		# The magazine goes in when nobody is about, or when there is nothing left to wait with.
		elif ammo < p.gun().mag * (0.7 if calm > 100 else (0.6 if hiding else 0.3)) and calm > lerpf(20.0, 45.0, skill) and p.reload_t <= 0.0 and hands and now % 15 == 0:
			keys |= SlamK.RELOAD
		if wary and _dread >= 0 and not hot and here >= 0 and g.sees(here, _dread) and g.gap(here, _dread) > aims:
			keys |= SlamK.ADS
		if hot and p.reload_t <= 0.0 and (there or wary and order.how != RUN) and _flat(g.at[_expect], at) > aims:
			keys |= SlamK.ADS
		elif there and order.how == HOLD and _expect >= 0 and not hot and gun == SlamK.VERDICT:
			keys |= SlamK.ADS

	# What the feet do.
	var mx := 0.0
	var my := 0.0
	if now > _flip:
		_flip = now + int(lerpf(34.0, 13.0, skill) + dice.randf() * lerpf(70.0, 26.0, skill))
		_strafe = -_strafe
	if not there and not use:
		mx = -sin(way - aim.yaw)
		my = cos(way - aim.yaw)
	if fight and not order.hurry and flees < 0 and leg.how == BotGround.WALK and near < 34.0:
		# From side to side, nearer or farther as the gun likes it, and on with the job by and by.
		var close := (0.1 if order.how == HOLD else 0.75) if near > likes + 4.0 else (-0.6 if near < likes - 3.0 else 0.0)
		var on := 1.0 if hiding else (0.45 if order.how == PUSH else (0.6 if order.how == HOLD and away > 1.6 else 0.2))
		# With one of ours in the way: to the side they are not on, until the line is free.
		mx = (-float(_blocked) if _blocked and not hiding else _strafe * (0.3 if hiding else 1.0)) + mx * on
		my = close + my * on
	elif fight and _blocked and flees < 0 and not order.hurry:
		mx = -float(_blocked)
	elif fight and not there:
		mx += _strafe * 0.5
	elif there and order.how == HOLD and hot and skill > 0.35:
		mx = _strafe * 0.55
	if waits:
		my = minf(my, 0.0)
	var corner := wary and _corner(here, at, leg)
	var sprint := not use and not there and facing and not _throw and (not fight or flees >= 0 or hiding and near > 6.0) and not (wary and not corner) and keys & (SlamK.ADS | SlamK.FIRE) == 0
	if sprint:
		keys |= SlamK.SPRINT
		_run += 1
	else:
		_run = 0
	var moved := at.distance_to(_was)
	_was = at
	# Before a round nobody gets anywhere, and that is nobody's fault.
	var free := host.m.phase == 1 and p.stun_t <= 0.0
	_stuck = _stuck + 1 if moved < 0.02 and free and not there and not use and Vector2(mx, my).length() > 0.4 else maxi(0, _stuck - 2)

	# Jumps and slides.
	var ground := p.ground == 1
	if climbs and ground and away < 1.5 and facing:
		_jump()
	if _stuck > 16:
		_jump()
	if fight or there or use or not free:
		_mark = now
	if _stuck > 60:
		_stuck = 0
		_lost = 40
		_strafe = -_strafe
	if _lost > 0:
		_lost -= 1
		mx = _strafe
		my = -1.0 if _lost > 20 else 0.4
	if ground and not use and _slide <= 0 and _hop < 0:
		var ready := p.slide_cd <= 0.0 and p.stun_t <= 0.0 and SlamK.len2(p.vx, p.vz) > SlamK.RUN + 0.3
		# On a long way: slide, cancel, jump, on the beat. The better they are, the more often and the cleaner.
		if ready and _run > 24 and leg.how == BotGround.WALK and away > 1.6 and dice.randf() < 0.02 + skill * skill * 0.35:
			_slide = 7 + roundi((1.0 - skill) * 5.0) if dice.randf() < 0.92 else 30
			if _slide < 30 and dice.randf() < 0.3 + skill * 0.65:
				_snap = _slide + 1 + roundi((1.0 - skill) * 6.0)
		# Around the corner on a slide, gun up as it ends.
		elif ready and corner and dice.randf() < 0.05 + skill * 0.12:
			_slide = 8
		elif ready and fight and near > 6.0 and near < 20.0 and p.sprint > 0.5 and dice.randf() < 0.05 + skill * 0.12:
			_slide = 8
		elif fight and near < 15.0 and near > 3.0 and p.tired < 0.2 and dice.randf() < 0.002 + maxf(skill, 0.0) * 0.006:
			_jump()
	if _slide > 0:
		_slide -= 1
		keys = (keys | SlamK.CROUCH) & ~SlamK.ADS
	if _snap > 0:
		_snap -= 1
		if _snap == 0:
			keys |= SlamK.JUMP
	if _hop >= 0:
		if _hop < 6:
			keys |= SlamK.JUMP
		_hop = -1 if _hop > 16 else _hop + 1
	c.keys = keys
	c.mx = clampf(mx, -1.0, 1.0)
	c.my = clampf(my, -1.0, 1.0)

func _jump() -> void:
	if _hop < 0:
		_hop = 0

# ---- Fights ----

## Whoever is in sight, in front of the eyes, for long enough to have been noticed. The nearest and weakest of them, and not another one every moment.
func _spot(host: MatchHost, p: SlamPlayer, now: int, busy: bool) -> SlamPlayer:
	var best := -1
	var least := 1.0e9
	for i in SlamK.SEATS:
		var o := host.ps[i]
		if o.alive == 0 or o.active == 0 or o.team == p.team or o.safe_t > 0.0:
			continue
		var dx := o.x - p.x
		var dz := o.z - p.z
		var d := SlamK.len2(dx, dz)
		if d > 72.0:
			continue
		var aside := absf(BotAim.turn(atan2(-dx, -dz) - aim.yaw))
		var told: BotSquad.Foe = _squad.foes.get(i)
		var warned := told != null and now >= told.told
		if aside > (1.25 if warned else 0.95) and d > 2.5 and i != _prey or not _squad.sights.sees(seat, i):
			continue
		if now - _last[i] > 24:
			_met[i] = now
			_pause = lerpf(23.0, 11.0, skill) + dice.randf() * lerpf(10.0, 4.0, skill)
		_last[i] = now
		_last_any = now
		# Who looks there already is quicker, and so is who has just been told.
		if now - _met[i] < _pause * (0.7 if aside < 0.12 else (1.3 if aside > 0.6 else 1.0)) * (0.85 if warned else 1.0):
			continue
		var v := d * (0.7 if i == _prey else 1.0) + aside * 6.0 + _left(i, now) / 25.0 + (5.0 if busy else 0.0)
		# Rather somebody one can shoot at, if one of ours stays in the way.
		if i == _prey and _held > 12:
			v += 12.0
		if v < least:
			least = v
			best = i
	if best < 0:
		_prey = -1
		return null
	if best != _prey:
		_prey = best
		_held = 0
		_since = now
		aim.fresh()
	return host.ps[best]

## Who of ours is in the way of a shot at `prey`, as `BotCare.in_line` says it.
func _in_the_way(host: MatchHost, p: SlamPlayer, prey: SlamPlayer, near: float) -> int:
	# The gun will follow them as they go.
	var dx := prey.x - p.x
	var dz := prey.z - p.z
	var turns := ((prey.vx - p.vx) * dz - (prey.vz - p.vz) * dx) / maxf(1.0, near * near)
	return BotCare.in_line(host.ps, seat, aim.yaw + p.kick_y, aim.pitch + p.kick_p, turns, near, g, _squad.sights.on)

## What one of the others has left, as far as our own hits tell.
func _left(i: int, now: int) -> float:
	return _squad.left[i] if now - _squad._hit[i] < 300 else 100.0

## A few times a second: whether to stay in a fight, and whether something should be thrown.
func _decide(host: MatchHost, p: SlamPlayer, prey: SlamPlayer, near: float, order: BotSquad.Order, here: int, ammo: int, now: int) -> void:
	var at := Vector3(p.x, p.y, p.z)
	if _refuge >= 0 and (p.hp > 88.0 and p.reload_t <= 0.0 and ammo > 3 or now > _refuge_till):
		_refuge = -1
	# Hurt worse than the other one, or with an empty gun: behind something, if there is something right here.
	if prey and _refuge < 0 and not order.use and not order.hurry and here >= 0:
		var dear := SlamSpawns.by_rounds(host.m.mode)
		var theirs := _left(_prey, now)
		var losing := near > 4.0 and (p.hp < 78.0 and theirs > p.hp - 5.0 if dear else p.hp < 66.0 and theirs > p.hp + 5.0)
		if (losing or ammo == 0 and near > 6.0) and dice.randf() < 0.15 + skill * 0.75:
			var foe := _squad.sights.on[_prey]
			var least := 5.2 if losing else 6.5
			if foe >= 0:
				for k in g.around(at, 6.5):
					if not g.sees(foe, k):
						var d := g.gap(here, k)
						if d < least:
							least = d
							_refuge = k
			if _refuge >= 0:
				_refuge_till = now + 290
	if _throw or order.use or p.swap_t > 0.0 or p.nade_t > 0.0 or p.tac_t > 0.0 or now - _poked < 80 or host.m.phase != 1:
		return
	if prey and near < 14.0 or p.nades == 0 and p.tacs == 0:
		return
	if order.clear == NOWHERE or order.how == RUN:
		return
	var to := order.clear
	var d := _flat(to, at)
	if d > 27.0 or d < 6.0:
		return
	var foe: BotSquad.Foe = null
	# Whoever kneels at the bomb cannot get away from it.
	var kneels := false
	for f in _squad.known(260):
		if _flat(f.at, to) < 5.0:
			if foe == null:
				foe = f
			if f.works and now - f.tick < 60:
				kneels = true
	var eye := Vector3(p.x, p.y + p.height - 0.2, p.z)
	# Stunned first, then hit. What is thrown at somebody who is not there any more is thrown away, so it goes to where they were just now.
	if p.tacs > 0 and p.tac == SlamK.STUN and foe and dice.randf() < 0.1 + skill * 0.25:
		var a := g.lob(eye, foe.at, p.vx, p.vz)
		if a != NOWHERE and not _catches(host, foe.at, SlamFight.STUN_REACH, a.z + SlamK.TAC_FUSE):
			_ready(a, SlamK.TAC, 0, now)
			if host.m.ff == 1:
				_throw.minds(foe.at, SlamFight.STUN_REACH, a.z + SlamK.TAC_FUSE)
			return
	if p.nades > 0 and d > 7.5 and (foe or kneels or order.how == WAIT or order.how == PUSH and d > 11.0) and dice.randf() < (0.25 + skill * 0.6 if kneels else 0.07 + skill * 0.13):
		# A little this side of them.
		var mark := foe.at if foe else to
		mark = Vector3(mark.x + (at.x - mark.x) / d, mark.y, mark.z + (at.z - mark.z) / d)
		var a := g.lob(eye, mark, p.vx, p.vz)
		# It is held until it goes off as it gets there.
		if a != NOWHERE and not _catches(host, mark, SlamFight.FRAG_REACH, SlamK.FUSE):
			_ready(a, SlamK.NADE, clampi(roundi((SlamK.FUSE - a.z - lerpf(0.75, 0.3, skill)) * 60.0), 0, 80), now)
			if host.m.ff == 1:
				_throw.minds(mark, SlamFight.FRAG_REACH, SlamK.FUSE)

## Whether something that goes off there would catch one of ours.
func _catches(host: MatchHost, at: Vector3, reach: float, secs: float) -> bool:
	return host.m.ff == 1 and BotCare.too_near(_squad, host.ps, seat, at, reach, secs)

func _ready(a: Vector3, key: int, cook: int, now: int) -> void:
	_throw = Throw.new()
	_throw.yaw = a.x
	_throw.pitch = a.y
	_throw.key = key
	_throw.cook = cook
	_throw.till = now + cook + 45
	_poked = now

## While something is in the hand: it is called off if one of ours has run there before the pin is pulled, and after that it still goes where it was meant to, wherever
## the legs have got to by then. It may be held for more than a second.
func _mind_throw(host: MatchHost, p: SlamPlayer) -> void:
	if _throw.held == 0 and _catches(host, _throw.at, _throw.reach, _throw.secs):
		_throw = null
		return
	var a := g.lob(Vector3(p.x, p.y + p.height - 0.2, p.z), _throw.at, p.vx, p.vz)
	if a != NOWHERE:
		_throw.yaw = a.x
		_throw.pitch = a.y

func _toss() -> int:
	if _throw.held == 0 and (aim.off > 0.05 or aim.high > 0.07):
		return 0
	var key := _throw.key
	_throw.held += 1
	var lets_go := _throw.held > _throw.cook + 4
	if _throw.held > _throw.cook + 3 + _throw.after:
		_throw = null
	return 0 if lets_go else key

## Away from what is about to go off, unless it is from one of ours and does nothing to us: the stand to run to, or -1.
func _dodge(host: MatchHost, p: SlamPlayer, now: int) -> int:
	for k in _squad.sights.frags:
		var q := host.pr[k]
		var d := SlamK.len2(q.x - p.x, q.z - p.z)
		var ours := q.by != seat and host.ps[q.by].team == p.team
		if d > (7.0 if ours else 5.5) or absf(q.y - p.y) > 3.0 or ours and host.m.ff == 0:
			continue
		# Not everybody notices one of theirs each time. Who throws one calls it out to their own side.
		if not ours and fmod(k * 7 + now / 90.0, 1.0) > 0.3 + skill * 0.7:
			continue
		return _away(p, q.x, q.z)
	return -1

## The stand six metres on, straight away from (x, z).
func _away(p: SlamPlayer, x: float, z: float) -> int:
	var d := maxf(0.3, SlamK.len2(p.x - x, p.z - z))
	return g.stand(Vector3(p.x + (p.x - x) / d * 6.0, p.y, p.z + (p.z - z) / d * 6.0))

# ---- Nobody in sight ----

## Where somebody will show up next: on the way from where one of them was last known to here, or on one of the ways the job is to watch.
func _foresee(now: int, here: int, at: Vector3, order: BotSquad.Order, there: bool) -> void:
	if here < 0:
		_expect = -1
		return
	for f in _squad.known(330 if there else 170):
		if f.stand >= 0 and _flat(f.at, at) < 34.0 and g.toll(f.stand, here) < 46.0:
			_expect = f.stand if g.sees(here, f.stand) else g.peek(here, f.stand)
			_expect_till = now + 20
			_expect_hot = true
			return
	if order.how == RUN and not there:
		_expect = -1
		return
	if _expect >= 0 and not _expect_hot and now < _expect_till:
		return
	_expect = -1
	var n := 0
	for k in order.watch:
		if g.sees(here, k) and g.gap(here, k) > 4.0:
			n += 1
			if dice.randi() % n == 0:
				_expect = k
	_expect_till = now + 60 + int(dice.randf() * 110.0)
	_expect_hot = false

## The place to look at first of those where somebody may sit, if one of them comes in sight within the next steps.
func _afraid(here: int, at: Vector3, leg: BotGround.Leg, fear: PackedInt32Array) -> int:
	if here < 0 or leg.how == BotGround.CLIMB:
		return -1
	var next := g.stand(at.lerp(Vector3(leg.at.x, at.y, leg.at.z), minf(1.0, 2.4 / maxf(0.1, _flat(leg.at, at)))))
	var best := -1
	var least := 1.0e9
	for o in fear:
		if not _squad.unsure(o) or not g.sees(here, o) and not g.sees(next, o):
			continue
		var far := g.gap(here, o)
		if far < 2.5 or far > 36.0:
			continue
		var v := far * 0.12 + absf(BotAim.turn(_toward(at, g.at[o]) - aim.yaw)) * 3.0
		if v < least:
			least = v
			best = o
	return best

## Whether the next steps lead into the sight of somebody who does not see us yet.
func _corner(here: int, at: Vector3, leg: BotGround.Leg) -> bool:
	if _expect < 0 or not _expect_hot or leg.how != BotGround.WALK or here < 0:
		return false
	var l := _squad.known(170)
	if l.is_empty() or l[0].stand < 0 or g.sees(l[0].stand, here):
		return false
	return g.sees(l[0].stand, g.stand(at.lerp(Vector3(leg.at.x, at.y, leg.at.z), minf(1.0, 2.6 / maxf(0.1, _flat(leg.at, at))))))

# ---- On the way ----

## The next leg, thought over again a few times a second.
func _route(now: int, at: Vector3, goal: Vector3, stand: int) -> BotGround.Leg:
	if _around >= 0 and (now > _around_till or _flat(g.at[_around], at) < 1.0):
		_around = -1
		_again = now
	if goal.distance_squared_to(_aimed) > 1.0:
		_least = 1.0e9
		_aimed = goal
		_again = now
	if now >= _again or _flat(_leg.at, at) < 0.6 and _leg.how != BotGround.THERE:
		_again = now + 8
		if _around >= 0:
			_leg = g.next(at, g.at[_around], _around)
		else:
			_leg = g.next(at, goal, stand)
			if _leg.left < _least - 1.0 or _leg.how == BotGround.THERE:
				_least = _leg.left
				_mark = now
	# A way that leads nowhere is left alone for a moment: first to some other place near by, and then again from there.
	if now - _mark > 150:
		_mark = now
		_least = 1.0e9
		var near := g.around(at, 8.0, 3.0)
		if not near.is_empty():
			_around = near[dice.randi() % near.size()]
			_around_till = now + 100
			_again = now
	return _leg

## Who stands around looks down the long ways, one after the other.
func _watch(now: int, eye: Vector3) -> float:
	if now > _bored:
		_bored = now + 70 + int(dice.randf() * 110.0)
		var best := 0.0
		for k in 5:
			var a := dice.randf() * TAU
			var far := g.look_far(eye, a) * (0.6 + dice.randf() * 0.4)
			if far > best:
				best = far
				_gaze = a
	return _gaze

## A climb goes straight at the ledge.
func _face(leg: BotGround.Leg, at: Vector3) -> float:
	var dx := leg.at.x - leg.from.x
	var dz := leg.at.z - leg.from.z
	var l := maxf(0.01, sqrt(dx * dx + dz * dz))
	dx /= l
	dz /= l
	var aside := clampf(((at.x - leg.from.x) * dz - (at.z - leg.from.z) * dx) * 1.2, -0.6, 0.6)
	return atan2(-(dx - dz * aside), -(dz + dx * aside))
