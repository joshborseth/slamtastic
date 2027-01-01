extends SlamTest
## That a match makes the sounds it should, when it should: events and soldiers in, names out.

const DT: float = 1.0 / 60.0
var view: MatchView
var sound: MatchSound
var log_: Array = []
var time: float = 0.0

func _begin(mode: int = SlamK.M_ZONE) -> bool:
	if not Sfx.bank.here:
		print("skip  no sounds here: run tools/godot/sounds.sh")
		return false
	Sfx.set_process(false)
	view = DemoView.make(mode)
	view.map = SlamMapData.load_map("foundry")
	view.m.phase = 1
	for i in SlamK.SEATS:
		_put(i, 20.0 + i, 2.0)
		view.seats[i].yaw = 0.0
		view.seats[i].vx = 0.0
		view.seats[i].vz = 0.0
	sound = (load("res://audio/match_sound.tscn") as PackedScene).instantiate()
	Sfx.add_child(sound)
	sound.set_process(false)
	sound.attach(view)
	Sfx.started.connect(_heard)
	_go(0.2)
	log_.clear()
	time = 0.0
	return true

func _end() -> void:
	Sfx.started.disconnect(_heard)
	sound.free()
	Sfx.clear()
	Sfx.set_process(true)

func _put(i: int, x: float, z: float) -> void:
	view.seats[i].x = x
	view.seats[i].y = 0.0
	view.seats[i].z = z

func _heard(w: Dictionary) -> void:
	log_.append([w.name, time, w])

func _go(secs: float, each: Callable = Callable()) -> void:
	for i in roundi(secs / DT):
		time += DT
		if each.is_valid():
			each.call()
		sound._process(DT)
		Sfx._process(DT)

func _all(name: String) -> Array:
	return log_.filter(func(x: Array) -> bool: return x[0] == name)

func test_reload_clicks_on_time() -> void:
	if not _begin():
		return
	var p := view.seats[view.eyes]
	var g := SlamGuns.gun(SlamK.RIPSAW)
	p.slot = 0
	p.main = SlamK.RIPSAW
	p.ammo_a = 0
	p.reload_t = g.reload
	_go(g.reload, func() -> void: p.reload_t = maxf(0.0, p.reload_t - DT))
	for beat: Array in SoundHands.MOVES[SlamK.RIPSAW].empty:
		var got := _all(beat[1])
		eq(got.size(), 1, beat[1])
		if got.size() == 1:
			near(got[0][1], beat[0] * g.reload, 2.5 * DT, beat[1] + " at")
	_end()

## One who runs is heard on his floor as often as in the original, one who stands not at all, and a friend much less than an enemy.
func test_feet() -> void:
	if not _begin():
		return
	var foe := 0
	while view.seats[foe].team == view.seats[view.me].team:
		foe += 1
	var p := view.seats[foe]
	_put(foe, 20.0, -14.0)
	p.vz = 5.0
	_go(3.0, func() -> void: p.z += 5.0 * DT)
	var steps := log_.filter(func(x: Array) -> bool: return str(x[0]).begins_with("step_") and x[2].side == SoundMix.FOE)
	near(steps.size(), 3.0 * MatchSound.pace(5.0), 1.5, "steps in three seconds")
	p.vz = 0.0
	_go(0.5)
	log_.clear()
	_go(1.0)
	eq(log_.filter(func(x: Array) -> bool: return str(x[0]).begins_with("step_")).size(), 0, "steps of people who stand")
	_end()

## Whoever is drawn is heard when a foot of theirs comes down, and not by the clock as well. Two at once, as when somebody lands, are one.
func test_drawn_feet() -> void:
	if not _begin():
		return
	var foe := 0
	while view.seats[foe].team == view.seats[view.me].team:
		foe += 1
	var p := view.seats[foe]
	_put(foe, 20.0, -14.0)
	p.vz = 5.0
	# The first one at once: until then steps are counted by the clock, from anywhere between two of them.
	var t := [0.4, 0]
	_go(3.0, func() -> void:
		p.z += 5.0 * DT
		t[0] += DT
		if t[0] >= 0.4:
			t[0] -= 0.4
			t[1] += 1
			sound.foot(foe)
			sound.foot(foe))
	var steps := log_.filter(func(x: Array) -> bool: return str(x[0]).begins_with("step_") and x[2].side == SoundMix.FOE)
	eq(steps.size(), t[1], "as many as were told of")
	_end()

## A slide, a climb and a reload of somebody else are heard from what the match says of them, which the server sends for every seat (match/wire.gd).
func test_others_slide_climb_and_reload() -> void:
	if not _begin():
		return
	for name: StringName in [&"slide_t", &"mantle_t", &"reload_t"]:
		ok(name in MatchWire.TIMERS, "%s goes over the wire" % name)
	var foe := 0
	while view.seats[foe].team == view.seats[view.me].team:
		foe += 1
	var p := view.seats[foe]
	_put(foe, 20.0, -2.0)
	p.slot = 0
	p.main = SlamK.RIPSAW
	p.mantle_t = 0.3
	_go(0.3, func() -> void: p.mantle_t = maxf(0.0, p.mantle_t - DT))
	eq(_all("mantle").size(), 1, "a climb")
	var long := SlamGuns.gun(SlamK.RIPSAW).reload
	p.reload_t = long
	log_.clear()
	_go(long + 0.1, func() -> void: p.reload_t = maxf(0.0, p.reload_t - DT))
	ok(log_.size() >= 2, "the clicks of a reload: %d" % log_.size())
	_end()

func test_hardpoint_is_told() -> void:
	if not _begin():
		return
	var words := []
	var said := func(w: String, _secs: float) -> void: words.append(w)
	Sfx.line.connect(said)
	var us := view.seats[view.me].team
	view.m.zone_team = us
	view.tell(SlamK.at(SlamK.E_HOLD, us, 0, 1, 0.0, 0.0, 0.0))
	_go(1.5)
	eq(_all("zone").size(), 1, "the sound of a hill won")
	eq(log_.filter(func(x: Array) -> bool: return str(x[0]).ends_with("hill_ours")).size(), 1, "the announcer on a hill won")
	eq(words.size(), 1, "lines for the screen")
	ok(words.size() == 1 and words[0] != "", "the line has words")
	Sfx.line.disconnect(said)
	_end()

func test_hits_and_kills() -> void:
	if not _begin():
		return
	var foe := 0
	while view.seats[foe].team == view.seats[view.me].team:
		foe += 1
	_put(foe, 20.0, -4.0)
	var e := SlamK.at(SlamK.E_HIT, view.me, foe, 34, 20.0, 1.3, -4.0)
	view.tell(e)
	_go(0.2)
	eq(_all("hit").size(), 1, "the mark of a hit")
	eq(_all("kill").size(), 0, "a kill before it")
	view.seats[foe].alive = 0
	e.ny = 1.0
	view.tell(e)
	view.tell(SlamK.at(SlamK.E_KILL, view.me, foe, SlamK.RIPSAW, 20.0, 0.0, -4.0))
	_go(0.8)
	eq(_all("kill").size(), 1, "the knock of a kill")
	ok(log_.any(func(x: Array) -> bool: return str(x[0]).begins_with("bodyfall_")), "the body falls")
	_end()

## Whatever goes on, there is an end to how much sounds at once, and an enemy near by is never what gives way.
func test_most_at_once() -> void:
	if not _begin():
		return
	var foe := 0
	while view.seats[foe].team == view.seats[view.me].team:
		foe += 1
	var most := [0]
	var stepped := [0]
	for i in 120:
		for s in SlamK.SEATS:
			var gun: int = [SlamK.RIPSAW, SlamK.HORNET, SlamK.VERDICT, SlamK.SIDEKICK][s % 4]
			if (i + s) % 6 == 0:
				view.tell(SlamK.at(SlamK.E_SHOT, s, gun, 0, 20.0 + s, 1.5, -10.0))
		if i % 15 == 0:
			log_.clear()
			Sfx.play("step_stone", { "as": "walk", "at": Vector3(24.0, 0.0, 4.0 + i % 2), "side": SoundMix.FOE })
			stepped[0] += _all("step_stone").size()
		_go(DT)
		most[0] = maxi(most[0], Sfx.count())
	ok(most[0] <= Sfx.MOST + 8, "%d sounds at once" % most[0])
	ok(most[0] > 12, "only %d sounds at once" % most[0])
	eq(stepped[0], 8, "steps of an enemy heard in the thick of it")
	_end()
