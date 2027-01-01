extends Node
## Measures how fair a fight is, with two scripted clients over lines of a fixed length. Prints tables.  -- --what ttk|aim|cover|all

var _args: Dictionary[String, String] = {}

func _ready() -> void:
	var all := OS.get_cmdline_user_args()
	for i in all.size():
		if all[i].begins_with("--"):
			_args[all[i].trim_prefix("--")] = all[i + 1] if i + 1 < all.size() else ""
	_go.call_deferred()

func _go() -> void:
	var what: String = _args.get("what", "all")
	if what == "ttk" or what == "all":
		for gun: int in ([SlamK.RIPSAW, SlamK.HORNET, SlamK.VERDICT, SlamK.SIDEKICK] if not _args.has("gun") else [int(_args.gun)]):
			for far: float in [3.0, 8.0, 12.0, 16.0, 20.0, 28.0, 36.0, 45.0, 60.0]:
				for trip: float in [0.0, 40.0, 120.0]:
					_ttk(gun, far, trip)
	if what == "aim" or what == "all":
		for gun: int in ([SlamK.RIPSAW, SlamK.VERDICT] if not _args.has("gun") else [int(_args.gun)]):
			for trip: float in [0.0, 40.0, 120.0, 240.0, 300.0, 360.0, 440.0, 600.0]:
				_aim(gun, trip, 0.0, 0.0)
		_aim(SlamK.RIPSAW, 80.0, 15.0, 3.0)
	if what == "cover" or what == "all":
		for a: float in ([0.0, 40.0, 120.0, 240.0, 440.0] if not _args.has("from") else [float(_args.from)]):
			for b: float in [0.0, 40.0, 120.0, 240.0]:
				_cover(a, b)
	get_tree().quit(0)

func _ttk(gun: int, far: float, trip: float) -> void:
	var s := LineStage.new(LineStage.field([], far / 2.0, -far / 2.0), SlamK.M_TEAM, { 0: gun if gun != SlamK.SIDEKICK else SlamK.RIPSAW, 4: SlamK.RIPSAW }, { 0: trip, 4: trip })
	s.live()
	var me := s.ends[0]
	var shots: Array[int] = []
	var hits: Array = []
	var killed := [-1]
	s.after = func() -> void:
		for e in s.host.events:
			if e.a == 0 and e.kind == SlamK.E_SHOT:
				shots.append(s.host.m.tick)
			if e.a == 0 and e.kind == SlamK.E_HIT:
				hits.append([e.v, e.nx])
			if e.a == 0 and e.kind == SlamK.E_KILL:
				killed[0] = s.host.m.tick
	me.hands.plan = func(n: int, p: SlamPlayer, c: SlamCmd) -> void:
		var o := me.view.seats[4]
		LineStage.look(me, c, Vector3(o.x, o.y + 1.12, o.z))
		c.keys = SlamK.ADS
		if gun == SlamK.SIDEKICK and p.slot == 0:
			c.keys = SlamK.SWAP if n % 2 else 0
			return
		# Somebody who clicks faster than the gun goes.
		if p.ads >= 1.0 and killed[0] < 0 and n % 2:
			c.keys |= SlamK.FIRE
		if SlamGuns.gun(gun).auto and p.ads >= 1.0 and killed[0] < 0:
			c.keys |= SlamK.FIRE
	s.run(8.0)
	var g := SlamGuns.gun(gun)
	# A body is a third of a metre thick, so the bullet goes that much less far.
	var dmg := SlamGuns.damage_at(g, far - 0.33)
	var need := ceili(100.0 / dmg - 0.0001)
	var want := (need - 1) * g.gap
	var got: float = (killed[0] - shots[0]) / 60.0 if killed[0] >= 0 and not shots.is_empty() else -1.0
	var flag := "" if absf(got - want) < 0.0251 and hits.size() == need else "   <<<<"
	print("TTK gun %d, %4.0f m, %3.0f ms: %.3f s, by the book %.3f s; %d hits for %d, %d shots, damage %.1f, hits %s%s" % [gun, far, trip, got, want, hits.size(), need, shots.size(), dmg, hits.slice(0, 2), flag])
	s.close()

## Somebody runs to and fro across the shooter's sight, and the shooter follows what their own screen shows. What was a hit there has to be one on the server.
func _aim(gun: int, trip: float, jitter: float, loss: float) -> void:
	var s := LineStage.new(LineStage.field([], 9.0, -9.0), SlamK.M_TEAM, { 0: gun, 4: SlamK.RIPSAW }, { 0: trip, 4: 40.0 })
	s.ends[0].jitter = jitter
	s.ends[0].loss = loss
	s.live()
	var me := s.ends[0]
	var guessed := [0]
	var got := [0]
	var shots := [0]
	var views: Array[float] = []
	s.before = func() -> void:
		s.host.ps[4].hp = 250.0
		s.host.ps[0].ammo_a = SlamGuns.gun(gun).mag
	s.after = func() -> void:
		for e in s.host.events:
			if e.a == 0 and e.kind == SlamK.E_HIT:
				got[0] += 1
			if e.a == 0 and e.kind == SlamK.E_SHOT:
				shots[0] += 1
				views.append(s.host.m.tick - s.host.seats[0].last.view)
	me.view.happened.connect(func(e: SlamEvent) -> void:
		if e.kind == SlamK.E_HIT and e.a == 0 and e.ny == 0.0:
			guessed[0] += 1)
	s.ends[1].hands.plan = func(n: int, _p: SlamPlayer, c: SlamCmd) -> void:
		# Sidesteps, and turns round at odd moments.
		c.yaw = PI
		c.mx = 1.0 if (n / 37) % 2 == 0 else -1.0
	me.hands.plan = func(_n: int, p: SlamPlayer, c: SlamCmd) -> void:
		var o := me.view.seats[4]
		LineStage.look(me, c, Vector3(o.x, o.y + 1.12, o.z))
		c.keys = SlamK.ADS
		if p.ads >= 1.0 and (SlamGuns.gun(gun).auto or p.fire_cd <= 0.0):
			c.keys |= SlamK.FIRE
	s.run(20.0)
	var end_shots: int = shots[0]
	views.sort()
	print("AIM gun %d, %3.0f ms (+-%.0f, %.0f%% lost): %d shots, %d hits shown, %d on the server (%.0f%%); looked back %.1f steps in the middle, %.1f at most; the server allows %d" % [gun, trip, jitter, loss, end_shots, guessed[0], got[0], 100.0 * got[0] / maxi(1, end_shots), views[views.size() / 2], views[-1], mini(26, s.host.seats[0].far)])
	s.close()

## Somebody runs behind a wall. How long, and how far behind it, can they still be hurt?
func _cover(trip_a: float, trip_b: float) -> void:
	# The wall begins at x 2, half way between them. The runner goes along z -9 from x -4 towards it.
	var s := LineStage.new(LineStage.field([[2.0, 0.0, -2.0, 30.0, 6.0, -1.0]], 9.0, -9.0), SlamK.M_TEAM, { 0: SlamK.HORNET, 4: SlamK.RIPSAW }, { 0: trip_a, 4: trip_b })
	s.live()
	var me := s.ends[0]
	var him := s.ends[1]
	var w := s.map.world
	var worst_server := 0
	var worst_screen := 0.0
	var worst_far := 0.0
	var late := 0
	var runs := 0
	for run in 12:
		for e: LineStage.End in s.ends:
			e.hands.plan = Callable()
		for p: SlamPlayer in [s.host.ps[0], s.host.ps[4]]:
			p.hp = 100.0
			p.safe_t = 0.0
		for side in 2:
			var seat := side * 4
			var q := s.host.ps[seat]
			q.x = 0.0 if side == 0 else -6.0 - run * 0.07
			q.z = 9.0 if side == 0 else -9.0
			q.vx = 0.0
			q.vz = 0.0
		s.run(0.8)
		# Since when the server has had him out of sight, and since when his own screen has.
		var hid := [-1, -1.0]
		var hit := [-1, -1.0, 0.0]
		s.before = func() -> void:
			s.host.ps[4].hp = 100.0
			s.host.ps[0].ammo_a = 36
		s.after = func() -> void:
			var a := s.host.ps[0]
			if SlamFight.shows(w, a.x, a.y + a.height - SlamK.EYE, a.z, SlamFight.pose(s.host.ps[4])):
				hid[0] = -1
			elif hid[0] < 0:
				hid[0] = s.host.m.tick
			for e in s.host.events:
				if e.kind == SlamK.E_HIT and e.b == 4 and hid[0] >= 0:
					hit[0] = s.host.m.tick - hid[0] + 1
		var hear := func(e: SlamEvent) -> void:
			if e.kind == SlamK.E_HIT and e.b == 4 and hid[1] >= 0.0:
				hit[1] = s.now - hid[1]
				hit[2] = him.client.own.x
		him.view.happened.connect(hear)
		him.hands.plan = func(_n: int, p: SlamPlayer, c: SlamCmd) -> void:
			c.yaw = -PI / 2.0
			c.my = 1.0
			c.keys = SlamK.SPRINT
			var a := me.client.own
			if SlamFight.shows(w, a.x, a.y + a.height - SlamK.EYE, a.z, SlamFight.pose(p)):
				hid[1] = -1.0
			elif hid[1] < 0.0:
				hid[1] = s.now
		me.hands.plan = func(_n: int, p: SlamPlayer, c: SlamCmd) -> void:
			var o := me.view.seats[4]
			LineStage.look(me, c, Vector3(o.x, o.y + 1.12, o.z))
			c.keys = SlamK.ADS | (SlamK.FIRE if p.ads >= 1.0 else 0)
		s.run(3.0)
		him.view.happened.disconnect(hear)
		runs += 1
		if hit[0] > 0:
			late += 1
		worst_server = maxi(worst_server, hit[0])
		worst_screen = maxf(worst_screen, hit[1])
		worst_far = maxf(worst_far, hit[2])
	s.before = Callable()
	s.after = Callable()
	print("COVER shooter %3.0f ms, runner %3.0f ms: last hit at most %d steps after the server had them out of sight, %.0f ms after their own screen did, %.2f m along (the edge hides them from about 3.1); in %d of %d runs" % [trip_a, trip_b, worst_server, worst_screen * 1000.0, worst_far, late, runs])
	s.close()
