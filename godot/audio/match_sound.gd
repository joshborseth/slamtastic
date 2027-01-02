class_name MatchSound
extends Node
## Everything heard in a match. Reads the MatchView and nothing else: what happens comes with `view.happened`, feet and hands from how the seats move.
## client/match/news.ts, people.ts, self.ts, eyes.ts and rounds.ts, as far as they make a sound.

## How many steps a second somebody takes at 0, 1, 2 ... 9 metres a second: counted on the feet of the original's soldiers (client/gfx/soldier/feet.ts), which are what one heard there.
## The soldiers here may set their feet down at other moments: `foot` tells this one when.
const STEPS: PackedFloat32Array = [0.0, 1.3, 2.2, 2.8, 3.24, 3.5, 3.8, 4.14, 4.4, 4.65]
## Slower than the first nobody hears it, slower than the second is careful, faster than the third a sprint: only that makes the kit rattle.
const CREEP: float = 2.0
const CAREFUL: float = 3.9
const SPRINT: float = 5.5
## Lower than this nobody's feet are heard.
const CROUCHED: float = 1.5
## A body lies on the ground so long after the kill.
const FALL: float = 0.52
## A spent case and a spent magazine take so long to the floor.
const DROP: float = 0.5

## What somebody did a frame ago.
class Body:
	var phase: float = randf()
	var sliding: bool = false
	## When their slide began: the news of it can come before the picture.
	var slid_at: float = -9.0
	var climbing: bool = false
	var working: bool = false
	var reload: float = -1.0
	var dry: bool = false
	var alive: bool = false
	var cried: float = -9.0
	var voice: RefCounted
	var slide: RefCounted
	var tap: float = 0.0
	## Where their last round met something, and when.
	var met: Vector3
	var met_at: float = -9.0
	## Whether whoever draws this body says itself when a foot comes down.
	## When a foot was last told of (`foot`). Whoever is drawn has their steps from there, all others by the clock.
	var told: float = -9.0

var view: MatchView
var caller := SoundCaller.new()
var places: SoundPlaces
var hands := SoundHands.new()
var _bodies: Array[Body] = []
var _map: SlamMapData
var _eyes: int = -2
var _round: int = -1
var _phase: int = -1
var _heart: float = 0.0
var _puff: float = 0.0
var _life: float = 0.0
var _mends: bool = false
var _beep: float = 0.0
var _ages: PackedFloat32Array = []
var _lit: Array[bool] = []
var _hot: float = 0.0

func _ready() -> void:
	places = SoundPlaces.new()
	add_child(places)
	hands.drops = _litter_own
	# After the camera has moved.
	process_priority = 100

func attach(v: MatchView) -> void:
	if view != null:
		view.happened.disconnect(heard)
		view.began.disconnect(begin)
	view = v
	caller.view = v
	view.happened.connect(heard)
	view.began.connect(begin)
	Sfx.warm()
	begin()

## A new match or a new map.
func begin() -> void:
	Sfx.clear()
	_map = view.map
	Sfx.space.world = _map.world if _map != null else null
	if places != null:
		places.enter(_map.id if _map != null else "")
	var was := caller.series
	caller = SoundCaller.new()
	caller.view = view
	caller.series = was
	_bodies.clear()
	for i in SlamK.SEATS:
		_bodies.append(Body.new())
	_ages.resize(SlamK.NADES)
	_ages.fill(0.0)
	_lit.resize(SlamK.NADES)
	_lit.fill(false)
	_eyes = -2
	_round = -1
	_phase = -1
	_hot = 0.0
	_life = 0.0

func _exit_tree() -> void:
	if view != null:
		view.happened.disconnect(heard)
		view.began.disconnect(begin)
		view = null
	places.leave()
	Sfx.clear()

## For the lobby, before the match begins: wins of team 0, wins of team 1, how many matches are planned at most.
func series(a: int, b: int, planned: int) -> void:
	caller.series = [a, b, planned]

# ---- Where things are ----

func _side(seat: int) -> int:
	return SoundMix.FOE if caller.side(seat) != caller.team() else SoundMix.OURS

func _place(seat: int, up: float = 0.0) -> Vector3:
	var p := view.seats[seat]
	return Vector3(p.x, p.y + up, p.z)

func _along(seat: int, up: float = 0.0) -> Callable:
	return _place.bind(seat, up)

## What the ground at a place sounds like.
func floor_at(x: float, y: float, z: float) -> String:
	return SoundMix.surface_of(_map.floor_mat(x, y, z)) if _map != null else "stone"

## The muzzle of somebody else's gun, near enough for ears.
func _muzzle(seat: int) -> Vector3:
	var p := view.seats[seat]
	return p.eye() + Vector3(-sin(p.yaw) * cos(p.pitch), sin(p.pitch), -cos(p.yaw) * cos(p.pitch)) * 0.7 + Vector3(0.0, -0.1, 0.0)

# ---- What happens ----

func heard(e: SlamEvent) -> void:
	if view == null or _bodies.is_empty():
		return
	caller.heard(e)
	_told(e)
	var mine := e.a == view.eyes
	var at := Vector3(e.x, e.y, e.z)
	var who := e.a if e.a >= 0 and e.a < SlamK.SEATS else -1
	var side := _side(who) if who >= 0 else SoundMix.NOBODY
	match e.kind:
		SlamK.E_SHOT:
			if who < 0:
				return
			if mine:
				var p := view.seats[who]
				shot_own(e.b, float(p.ammo()) / maxf(1.0, p.gun().mag) if who == view.me else 1.0)
				hands.fired()
			else:
				shot(e.b, _muzzle(who), side)
			_round_flies(e, who, mine, side, true)
		SlamK.E_PELLET:
			if who >= 0:
				_round_flies(e, who, mine, side, false)
		SlamK.E_HIT:
			_struck(e)
		SlamK.E_KILL:
			_killed(e)
		SlamK.E_JUMP:
			if mine:
				Sfx.play("jump")
			else:
				Sfx.play("jump", { "at": at, "side": side })
		SlamK.E_LAND:
			var hard := 0.3 + 0.7 * minf(1.0, e.v / (110.0 if mine else 100.0))
			_mine_or(mine, "land_" + floor_at(e.x, e.y, e.z), at, side, hard)
		SlamK.E_SLIDE:
			if who >= 0:
				_slid(who)
				var name: String = "slide_" + SoundMix.SLIDES[floor_at(e.x, e.y, e.z)]
				_bodies[who].slide = Sfx.play(name) if mine else Sfx.play(name, { "with": _along(who), "side": side })
				_bodies[who].slid_at = Sfx.now
		SlamK.E_CANCEL:
			if who >= 0:
				_slid(who)
				# Up again before the slide has run out: a short snap of cloth, sling and gun. 2 is the jump that finished a clean one.
				_mine_or(mine, "cancel", at, side, 1.0 if e.v == 2 else 0.3 if mine else 0.6)
		SlamK.E_SWAP:
			if mine:
				hands.swapped(view.seats[who])
		SlamK.E_DRY:
			if mine:
				Sfx.play("dry")
		SlamK.E_RELOAD:
			if who >= 0:
				_bodies[who].dry = e.nx > 0.0
		SlamK.E_MELEE:
			if who >= 0:
				if not mine:
					Sfx.play("knifeswing", { "at": at, "side": side })
				_cry(who, "effort")
		SlamK.E_THROW:
			# Our own is heard from the hands.
			if who >= 0 and not mine and who != view.me:
				Sfx.play("pin", { "at": at, "side": side })
				Sfx.play("throw", { "at": at, "side": side })
		SlamK.E_BOUNCE:
			_bounce(e, at)
		SlamK.E_BLAST:
			blast(at)
			var d := Sfx.away(at)
			if d < 9.0:
				Sfx.daze((9.0 - d) / 9.0)
		SlamK.E_BOOM:
			blast(at, true)
			Sfx.daze(0.7)
		SlamK.E_POP:
			if e.b == SlamK.T_STUN:
				_pop(at)
		SlamK.E_DAZE:
			if e.b == view.eyes:
				Sfx.stun(e.v / 100.0)
		SlamK.E_SPAWN:
			if who >= 0:
				_slid(who)
				_bodies[who].met_at = -9.0
			if mine:
				Sfx.stun(0.0)
				_life = 0.0
				if who == view.me:
					Sfx.play("spawn")
				hands.begin(view.m.phase == 0)

func _mine_or(mine: bool, name: String, at: Vector3, side: int, gain: float) -> void:
	if mine:
		Sfx.play(name, { "gain": gain })
	else:
		Sfx.play(name, { "at": at, "side": side, "gain": gain })

## What the match says without words: client/match/calls.ts.
func _told(e: SlamEvent) -> void:
	var m := view.m
	match e.kind:
		SlamK.E_LIVE:
			Sfx.play("go")
		SlamK.E_HOLD:
			if e.a != 3 and (m.mode != SlamK.M_CTRL or e.a == 2 or e.a == m.attack):
				Sfx.play("contest" if e.a == 2 else "zone" if caller.ours(e.a) else "enemypoint")
		SlamK.E_CAP:
			Sfx.play("zone" if caller.ours(e.a) else "enemypoint")
		SlamK.E_ZONE:
			Sfx.play("zone")
		SlamK.E_GRAB:
			Sfx.play("grab")
		SlamK.E_PLANT:
			Sfx.play("plant")
		SlamK.E_DEFUSE:
			Sfx.play("defuse")
		SlamK.E_SCORE:
			if SoundCaller.in_rounds(m.mode):
				Sfx.music("round_won" if caller.ours(e.a) else "round_lost", true)
			else:
				Sfx.play("score")
		SlamK.E_SAFE:
			# Our shot met somebody who has only just come back and cannot be hurt yet: a dull knock, or it would seem a miss.
			if e.a == view.me:
				Sfx.play("hit", { "rate": 0.5, "gain": 0.7 })
		SlamK.E_OVER:
			Sfx.music("win" if caller.ours(e.a) else "lose", true)

## The gun in our own hands. `left` is how much of its magazine is still there, 0 to 1.
var _ringing: RefCounted
func shot_own(gun: int, left: float = 1.0) -> void:
	if not SoundMix.GUN_SOUND.has(gun):
		return
	var more := Sfx.times(SoundMix.OWN[gun])
	Sfx.play(SoundMix.GUN_SOUND[gun], { "as": "gun", "gain": more })
	# Only the last shot rings out: the one before it is cut short by the next bang, as ears do.
	if _ringing != null:
		Sfx.hush(_ringing, 0.05)
	# It swells when no other follows: in the middle of a burst it would only hide who comes.
	_ringing = Sfx.play("tail_%s_%s" % [SoundMix.SIZE[gun], SoundSpace.PLACES[Sfx.space.most()]], { "gain": more, "swell": true })
	if left < 0.25:
		Sfx.play("dry", { "gain": 0.35 + (0.25 - left) * 2.4 })
	Sfx.fight()

## Somebody else's gun going off: from near by, from afar, and what the place gives back.
func shot(gun: int, at: Vector3, side: int) -> void:
	if not SoundMix.GUN_SOUND.has(gun):
		return
	var name: String = SoundMix.GUN_SOUND[gun]
	var more := Sfx.times(SoundMix.OWN[gun])
	var d := Sfx.away(at)
	var close := 1.0 - SoundEars.ramp(d, 12.0, 62.0)
	var who := "mate" if side == SoundMix.OURS else "gun"
	# The lines `gun_*` and `mate_*` say already who it is.
	if close > 0.04:
		Sfx.play(name + "_near", { "as": who + "_near", "at": at, "gain": more * sqrt(close) })
	if close < 0.96:
		Sfx.play(name + "_far", { "as": who + "_far", "at": at, "gain": more * sqrt(1.0 - close) })
	if d > 8.0 and side != SoundMix.OURS:
		Sfx.play("tail_%s_%s" % [SoundMix.SIZE[gun], SoundSpace.PLACES[Sfx.space.most()]], { "as": "tail_far", "at": at, "gain": more })
	if d < 25.0:
		Sfx.fight(0.3)

## A round on its way: what it meets, and whether it goes by close to us. After the first come those that the same bullet meets behind something it went through.
func _round_flies(e: SlamEvent, who: int, mine: bool, side: int, first: bool) -> void:
	var at := Vector3(e.x, e.y, e.z)
	var b := _bodies[who]
	var through := not first and Sfx.now - b.met_at < 0.05
	var from := b.met if through else _muzzle(who)
	b.met = at
	b.met_at = Sfx.now
	if first and _map != null and (e.nx != 0.0 or e.ny != 0.0 or e.nz != 0.0):
		var mat := _map.mat_of(e.v)
		if mat != "":
			wall(mat, at)
	if mine or side != SoundMix.FOE or not (first or through):
		return
	var way := at - from
	var far := way.length()
	if far < 0.01:
		return
	way /= far
	var k := clampf((Sfx.ear - from).dot(way), 0.0, far)
	var near := from + way * k
	var d := near.distance_to(Sfx.ear)
	if k > (0.3 if through else 2.0):
		if d < 1.3:
			Sfx.play("crack", { "at": near })
		elif d < 3.2:
			Sfx.play("whiz", { "at": near, "gain": 1.3 - d * 0.25 })

## A bullet meets a wall or a floor.
func wall(mat: String, at: Vector3) -> void:
	var on := SoundMix.surface_of(mat)
	var hard := on in ["metal", "grate", "stone", "tile"]
	Sfx.play("glass" if mat == "glass" else "steel" if on == "metal" or on == "grate" else "plank" if on == "wood" else "stone" if hard else "dirt", { "at": at })
	if hard and randf() < 0.12:
		Sfx.play("rico", { "at": at })

## A blast: the crack of it near by, only the thud from afar. `big` is the bomb.
func blast(at: Vector3, big: bool = false) -> void:
	var d := Sfx.away(at)
	var close := 1.0 - SoundEars.ramp(d, 25.0, 70.0)
	if big:
		Sfx.play("boom", { "at": at })
	else:
		if close > 0.04:
			Sfx.play("blast", { "at": at, "gain": sqrt(close) })
		if close < 0.96:
			Sfx.play("blastfar", { "at": at, "gain": sqrt(1.0 - close) })
	if d < 30.0 or big:
		Sfx.fight(0.9)
		Sfx.dip(&"Back", 9.0, 0.35, 0.5)

## A stun goes off: sharp from near by, a slap from afar.
func _pop(at: Vector3) -> void:
	var d := Sfx.away(at)
	var close := 1.0 - SoundEars.ramp(d, 18.0, 45.0)
	if close > 0.04:
		Sfx.play("stunpop", { "at": at, "gain": sqrt(close) })
	if close < 0.96:
		Sfx.play("stunfar", { "at": at, "gain": sqrt(1.0 - close) })
	if d < 14.0:
		Sfx.fight(0.7)
		Sfx.dip(&"Back", 7.0, 0.2, 0.4)

## A grenade, or the bomb, hits something on its way.
func _bounce(e: SlamEvent, at: Vector3) -> void:
	var on := floor_at(e.x, e.y, e.z)
	var hard := clampf(e.v / 9.0, 0.15, 1.0)
	var by := view.projs[e.a].by if e.a < view.projs.size() else -1
	var side := _side(by) if by >= 0 and by < SlamK.SEATS else SoundMix.NOBODY
	if SoundMix.FALLS[on] == "soft":
		Sfx.play("land_" + on, { "as": "clink", "at": at, "side": side, "gain": hard * 0.5, "rate": 1.25 })
	else:
		Sfx.play("can" if e.b == SlamK.T_STUN else "clink", { "at": at, "side": side, "gain": hard, "rate": 0.8 if on == "wood" else 1.0 })
	if on == "metal" or on == "grate":
		Sfx.play("steel", { "at": at, "gain": hard * 0.35, "rate": 0.8 })
	elif on == "wood":
		Sfx.play("land_wood", { "as": "clink", "at": at, "side": side, "gain": hard * 0.6, "rate": 1.3 })

## Somebody is hit. `nx` 2 is the head, `ny` 1 says that it was the end of them.
func _struck(e: SlamEvent) -> void:
	var dead := e.ny == 1.0
	var head := e.nx == 2.0
	if e.a == view.eyes and e.b != view.eyes:
		if caller.side(e.b) == caller.side(e.a):
			Sfx.play("friend")
		else:
			Sfx.play("head" if head else "hit")
			if dead:
				Sfx.play("headkill" if head else "kill")
			elif view.seats[e.a].melee_t > 0.0:
				Sfx.play("knifehit")
	if e.b == view.eyes:
		Sfx.play("hurt", { "gain": clampf(0.6 + e.v / 90.0, 0.6, 1.4) })
	else:
		Sfx.play("gore" if dead and head else "flesh", { "at": Vector3(e.x, e.y, e.z) })
	if not dead and e.b < SlamK.SEATS:
		_cry(e.b, "hurt", clampf(0.55 + e.v / 80.0, 0.6, 1.2))

func _killed(e: SlamEvent) -> void:
	if e.b >= SlamK.SEATS:
		return
	_slid(e.b)
	# A shot through the head leaves no time for it.
	if e.nx != 2.0:
		_cry(e.b, "die")
	if e.b == view.eyes:
		Sfx.play("down")
		hands.rest()
	var on := floor_at(e.x, e.y, e.z)
	Sfx.play("bodyfall_" + SoundMix.FALLS[on], { "at": Vector3(e.x, e.y, e.z), "delay": FALL })

## A soldier's own voice; the seat says how deep. A new cry cuts the last one short, and nobody cries out at every scratch.
func _cry(seat: int, what: String, gain: float = 1.0) -> void:
	var b := _bodies[seat]
	if what != "die" and Sfx.now - b.cried < 1.1:
		return
	if Sfx.alive(b.voice):
		Sfx.hush(b.voice, 0.02)
	b.cried = Sfx.now
	var o := { "as": "cry_" + what, "rate": 0.93 + float(seat * 5 % 8) * 0.02, "gain": gain }
	if seat == view.eyes:
		o.gain = gain * 0.6
	else:
		o.at = _place(seat, 1.6)
	b.voice = Sfx.play(what + "_m", o)

func _slid(seat: int) -> void:
	var b := _bodies[seat]
	b.sliding = false
	if b.slide != null:
		Sfx.hush(b.slide, 0.035)
		b.slide = null

## What our own hands let fall lands beside our feet, and bounces once.
func _litter_own(what: String) -> void:
	var p := view.seats[view.eyes]
	var right := Vector3(cos(p.yaw), 0.0, -sin(p.yaw))
	_litter(what, Vector3(p.x, p.y, p.z) + (right * 1.1 if what == "brass" else -right * 0.3))

func _litter(what: String, at: Vector3) -> void:
	var on := floor_at(at.x, at.y, at.z)
	var name: String = ("mag_soft" if SoundMix.FALLS[on] == "soft" else "mag_hard") if what == "mag" else "brass_" + SoundMix.BRASS[on]
	for i in 2:
		var hard := 4.2 if i == 0 else 1.6
		Sfx.play(name, { "at": at, "gain": minf(1.0, 0.25 + hard / 4.0), "delay": DROP + i * 0.28, "rate": 0.85 if what == "mag" and on == "wood" else 1.0 })

# ---- What goes on ----

func _process(dt: float) -> void:
	if view == null:
		return
	if view.map != _map:
		begin()
	_listen()
	if view.eyes != _eyes:
		_eyes = view.eyes
		hands.rest()
		_life = 0.0
	var m := view.m
	if m.phase == 0 and (_phase != 0 or m.round != _round):
		caller.intro()
	_phase = m.phase
	_round = m.round
	caller.frame(dt)
	for i in SlamK.SEATS:
		_body(i, dt)
	_grenades(dt)
	_bomb()
	_own(dt)
	_music()

## The ears are where the camera is. Without one they are at the eyes we look out of.
func _listen() -> void:
	var cam := get_viewport().get_camera_3d()
	if cam != null:
		Sfx.listen(cam.global_position, -cam.global_basis.z)
	elif view.eyes >= 0:
		var p := view.seats[view.eyes]
		Sfx.listen(p.eye(), Vector3(-sin(p.yaw) * cos(p.pitch), sin(p.pitch), -cos(p.yaw) * cos(p.pitch)))

## Steps a second at so many metres a second.
static func pace(speed: float) -> float:
	var f := clampf(speed, 0.0, STEPS.size() - 1.001)
	var i := int(f)
	return lerpf(STEPS[i], STEPS[i + 1], f - i)

func _body(i: int, dt: float) -> void:
	var p := view.seats[i]
	var b := _bodies[i]
	if p.active == 0 or p.alive == 0:
		if b.slide != null:
			_slid(i)
		b.alive = false
		b.reload = -1.0
		return
	var mine := i == view.eyes
	var side := _side(i)
	if not b.alive:
		b.alive = true
		b.climbing = p.mantle_t > 0.0
	# A slide that has run out, or that nobody has told us of any more.
	var sliding := p.slide_t > 0.0
	if not sliding and b.slide != null and (b.sliding or Sfx.now - b.slid_at > 0.2):
		_slid(i)
	b.sliding = sliding
	var speed := Vector2(p.vx, p.vz).length()
	if p.ground == 1 and not sliding and speed > 0.7 and (mine or Sfx.now - b.told > 1.0):
		b.phase += dt * pace(speed)
		if b.phase >= 1.0:
			b.phase = fmod(b.phase, 1.0)
			step(i)
	if mine:
		return
	var climbing := p.mantle_t > 0.0
	if climbing and not b.climbing:
		Sfx.play("mantle", { "at": _place(i, 1.0), "side": side })
	b.climbing = climbing
	# At the bomb.
	var working := p.work > 0.0
	if working and (not b.working or randf() < dt * 4.0):
		Sfx.play("key", { "at": _place(i, 0.5), "side": side })
	b.working = working
	if p.reload_t <= 0.0 and b.reload < 0.0:
		return
	var r := SoundHands._part(p.reload_t, p.gun().reload)
	if b.reload < 0.0 or r < b.reload:
		b.dry = b.dry or p.ammo() == 0
	SoundHands.others(p.gun_id(), b.dry, b.reload, r, side, _along(i, 1.2))
	if r >= SoundHands.SHED and b.reload < SoundHands.SHED and b.reload >= 0.0:
		_litter("mag", _place(i))
	if r < 0.0 and b.reload >= 0.0:
		b.dry = false
	b.reload = r

## A foot of somebody comes down. The floor says which sound it is, the speed how loud, how far it carries and how much kit rattles along.
func step(seat: int) -> void:
	var p := view.seats[seat]
	var speed := Vector2(p.vx, p.vz).length()
	if p.ground == 0 or p.height <= CROUCHED or p.slide_t > 0.0 or speed < CREEP or p.alive == 0:
		return
	var how := "soft" if speed < CAREFUL else "walk" if speed < SPRINT else "run"
	var o := { "as": how }
	if how == "run":
		o["and"] = ["rattle", -7.0]
	if seat != view.eyes:
		o.at = _place(seat)
		o.side = _side(seat)
	Sfx.play("step_" + floor_at(p.x, p.y, p.z), o)

## The soldiers say that a foot of this seat comes down now. For as long as they do, nobody here counts steps for it.
func foot(seat: int) -> void:
	if seat >= _bodies.size() or seat == view.eyes:
		return
	# Two feet at once, as after a jump or on the spot, are one step.
	if Sfx.now - _bodies[seat].told < 0.12:
		return
	_bodies[seat].told = Sfx.now
	_bodies[seat].phase = 0.0
	step(seat)

## One hears a grenade blink, so there is time to get away from it.
func _grenades(dt: float) -> void:
	for k in mini(view.projs.size(), _ages.size()):
		var q := view.projs[k]
		if q.on == 0 or q.kind != SlamK.T_FRAG:
			_ages[k] = 0.0
			_lit[k] = false
			continue
		_ages[k] += dt
		var a := _ages[k]
		var on := sin(a * a * 9.0 + a * 6.0) > 0.4
		if on and not _lit[k]:
			Sfx.play("fuse", { "at": Vector3(q.x, q.y, q.z), "side": _side(q.by) if q.by < SlamK.SEATS else SoundMix.NOBODY })
		_lit[k] = on

func _bomb() -> void:
	var m := view.m
	if m.mode != SlamK.M_FUSE or m.thing != 3 or m.phase > 1:
		_beep = 0.0
		return
	if Sfx.now > _beep or _beep - Sfx.now > 1.1:
		_beep = Sfx.now + (1.0 if m.thing_t > 10.0 else 0.5 if m.thing_t > 4.0 else 0.22)
		Sfx.play("beep", { "at": Vector3(m.thing_x, m.thing_y, m.thing_z) })

## Our own hands, heart and breath.
func _own(dt: float) -> void:
	if view.eyes < 0 or caller.is_over():
		return
	var p := view.seats[view.eyes]
	if p.alive == 0:
		_life = 0.0
		return
	hands.frame(dt, p)
	var b := _bodies[view.eyes]
	b.tap = b.tap - dt if p.work > 0.0 else 0.0
	if p.work > 0.0 and b.tap <= 0.0:
		b.tap = randf_range(0.2, 0.4)
		Sfx.play("key")
	var hp := p.hp
	_heart -= dt
	if hp < 40.0 and _heart < 0.0:
		_heart = 0.55 + hp / 90.0
		Sfx.play("heart", { "gain": 1.3 - hp / 50.0 })
	_puff -= dt
	if hp < 40.0 and _puff < 0.0:
		_puff = 1.7 + hp / 50.0
		Sfx.play("breath")
	# The moment it gets better is a breath, so nobody has to look at the number.
	if hp > _life and _life > 0.0 and hp < 92.0:
		if not _mends:
			Sfx.play("breath", { "gain": 1.5, "rate": 0.82 })
			_puff = 2.4
		_mends = true
	elif hp < _life or hp >= 100.0:
		_mends = false
	_life = hp

## The music keeps out of the match, for steps are heard in the quiet. It plays on the way in, and again in the last half minute of a match that goes by the clock.
func _music() -> void:
	var m := view.m
	var k := 0.0
	if not caller.is_over():
		if m.phase == 0 and m.round == 0:
			k = 0.42
		elif m.phase == 1 and not SoundCaller.in_rounds(m.mode) and m.overtime == 0 and m.clock < 30.0:
			k = 0.35 + 0.65 * (1.0 - clampf(m.clock / 30.0, 0.0, 1.0))
	if absf(k - _hot) > 0.02 or (k == 0.0) != (_hot == 0.0):
		_hot = k
		Sfx.score.heat(k)
