extends SlamTest
## The client's side of a match against the host of one, over lines of every kind. See client_stage.gd.

static func _stage(mode: int = SlamK.M_ZONE, others: int = 1) -> ClientStage:
	var s := ClientStage.new(SlamMapData.load_map("foundry"))
	s.host.sit(0, 0, MatchLoad.of(SlamK.RIPSAW), false)
	for i in others:
		s.host.sit(4 + i, 1, MatchLoad.of(SlamK.RIPSAW), false)
	s.begin(mode)
	return s

## Runs, turns, slides, cancels, jumps and shoots, as somebody does who is in a hurry.
static func _busy(n: int, _p: SlamPlayer, c: SlamCmd) -> void:
	c.my = 1.0
	c.mx = sin(n * 0.021) * 0.8
	c.yaw += sin(n * 0.013) * 0.04
	c.pitch = sin(n * 0.031) * 0.3
	c.keys = SlamK.SPRINT
	var k := n % 97
	if k >= 50 and k < 60:
		c.keys |= SlamK.CROUCH
	if k == 64 or k == 30:
		c.keys |= SlamK.JUMP
	if k >= 70 and k < 90:
		c.keys = SlamK.FIRE | SlamK.ADS
	if n % 400 == 399:
		c.keys |= SlamK.RELOAD

## How far apart both had me after the same move: [how many moves were compared, the farthest, how many were more than a millimetre].
static func _apart(s: ClientStage, from: int = 0) -> Array:
	var n := 0
	var most := 0.0
	var bad := 0
	for seq in s.theirs:
		if seq > from and s.mine.has(seq):
			n += 1
			var d := s.mine[seq].distance_to(s.theirs[seq])
			most = maxf(most, d)
			bad += 1 if d > 0.001 else 0
	return [n, most, bad]

func test_a_clean_line() -> void:
	var s := _stage()
	s.live()
	s.hands.plan = _busy
	s.run(12.0)
	var got := _apart(s)
	ok(got[0] > 650, "%d moves were compared" % got[0])
	ok(got[1] < 0.001, "the farthest apart for the same move: %.6f m" % got[1])
	eq(s.client.fixes, 0, "times the server put us right")
	var far := 0.0
	for seq in s.mine:
		far = maxf(far, s.mine[seq].distance_to(s.mine.values()[0]))
	ok(far > 4.0, "and we went somewhere: %.1f m" % far)
	s.close()

func test_a_long_clean_line() -> void:
	var s := _stage()
	s.delay = 60.0
	s.live()
	s.hands.plan = _busy
	s.run(12.0)
	var got := _apart(s)
	ok(got[0] > 650 and got[1] < 0.001, "%d moves, the farthest apart %.6f m" % [got[0], got[1]])
	eq(s.client.fixes, 0, "times the server put us right")
	s.close()

func test_a_bad_line() -> void:
	var s := _stage()
	s.delay = 40.0
	s.jitter = 15.0
	s.loss = 3.0
	s.live()
	s.hands.plan = _busy
	s.run(20.0)
	var got := _apart(s)
	ok(got[0] > 1000, "%d moves were compared" % got[0])
	ok(got[1] < 0.001, "the farthest apart for the same move: %.6f m, %d of %d beyond a millimetre, put right %d times" % [got[1], got[2], got[0], s.client.fixes])
	eq(s.client.deaf_steps, 0, "steps in which we stood still")
	s.close()

func test_at_any_frame_rate() -> void:
	for fps: float in [30.0, 60.0, 400.0]:
		var s := _stage()
		s.fps = fps
		s.delay = 20.0
		s.live()
		s.hands.plan = _busy
		s.run(4.0)
		var got := _apart(s)
		ok(got[0] > 200 and got[1] < 0.001, "%d frames a second: %d moves, the farthest apart %.6f m" % [fps, got[0], got[1]])
		s.close()

## What is drawn goes forward by as much as the time, whatever the frame rate: no frame stands still and none leaps.
func test_the_picture_is_smooth() -> void:
	var s := _stage()
	s.fps = 237.0
	s.delay = 30.0
	s.live()
	s.hands.plan = func(_n: int, _p: SlamPlayer, c: SlamCmd) -> void: c.my = 0.5
	s.run(1.0)
	var ways: Array[float] = []
	var was := [s.view.mine().x, s.view.mine().z]
	s.on_frame = func() -> void:
		var p := s.view.mine()
		ways.append(SlamK.len2(p.x - was[0], p.z - was[1]))
		was[0] = p.x
		was[1] = p.z
	s.run(0.6)
	ways.sort()
	var middle := ways[ways.size() / 2]
	ok(middle > 0.002, "we go: %.4f m in a frame" % middle)
	ok(ways[0] > middle * 0.9 and ways[-1] < middle * 1.1, "every frame as far as the next: %.5f to %.5f m" % [ways[0], ways[-1]])
	s.close()

func _shots(s: ClientStage, seconds: float) -> void:
	s.live()
	var before := s.host.ps[0].ammo_a
	s.hands.plan = func(n: int, _p: SlamPlayer, c: SlamCmd) -> void:
		if n % 40 == 20:
			c.keys = SlamK.FIRE
	var fired := [0]
	s.on_server = func() -> void: fired[0] += s.host.events.filter(func(e: SlamEvent) -> bool: return e.kind == SlamK.E_SHOT and e.a == 0).size()
	s.run(seconds)
	s.hands.plan = Callable()
	s.run(1.0)
	ok(fired[0] >= 4, "%d shots, with %d rounds before" % [fired[0], before])
	eq(s.count(SlamK.E_SHOT, 0), fired[0], "shots that were shown, for those the server made")
	s.close()

func test_a_shot_is_shown_once() -> void:
	_shots(_stage(), 6.0)
	var far := _stage()
	far.delay = 40.0
	far.jitter = 15.0
	far.loss = 3.0
	_shots(far, 6.0)

func test_a_shot_is_shown_at_once() -> void:
	var s := _stage()
	s.delay = 100.0
	s.live()
	var at := [0.0]
	s.hands.plan = func(n: int, _p: SlamPlayer, c: SlamCmd) -> void:
		if n == s.hands.get_meta("when", -1):
			c.keys = SlamK.FIRE
			at[0] = s.now
	s.hands.set_meta("when", s.hands.n + 10)
	s.run(1.0)
	var shots := s.told.filter(func(t: Array) -> bool: return t[1].kind == SlamK.E_SHOT)
	eq(shots.size(), 1, "one shot")
	if not shots.is_empty():
		near(shots[0][0], at[0], 0.0001, "in the very frame")
	s.close()

## Everybody else jumps, over and over, and half of all packets are lost: the server says everything several times.
func test_what_is_repeated_is_told_once() -> void:
	var s := _stage(SlamK.M_ZONE, 3)
	s.delay = 30.0
	s.loss = 40.0
	s.live()
	s.told.clear()
	var made := [0]
	var seq := [0]
	s.on_server = func() -> void:
		seq[0] += 1
		made[0] += s.host.events.filter(func(e: SlamEvent) -> bool: return e.kind == SlamK.E_JUMP and e.a == 5).size()
		for i: int in [4, 5, 6]:
			var c := SlamCmd.new()
			c.seq = 1000 + seq[0]
			c.keys = SlamK.JUMP if seq[0] % 50 < 5 and seq[0] < 600 else 0
			var one: Array[SlamCmd] = [c]
			s.host.input(i, one)
	s.run(12.0)
	ok(made[0] > 8, "%d jumps" % made[0])
	eq(s.count(SlamK.E_JUMP, 5), made[0], "jumps that were told, for those that were made")
	ok(s.client.last.events.size() < 40, "and the server hears that we know of them")
	s.close()

## Nothing gets through for a second and a half.
func test_a_stalled_line() -> void:
	var s := _stage()
	s.delay = 20.0
	s.live()
	s.hands.plan = func(_n: int, _p: SlamPlayer, c: SlamCmd) -> void: c.my = 0.5
	s.run(0.5)
	s.cut = true
	s.run(0.8)
	var at := Vector3(s.view.mine().x, s.view.mine().y, s.view.mine().z)
	s.run(0.7)
	var then := Vector3(s.view.mine().x, s.view.mine().y, s.view.mine().z)
	ok(at.distance_to(then) < 0.01, "we stand while nothing gets through: %.3f m" % at.distance_to(then))
	ok(s.client.stuck(), "and know why")
	s.cut = false
	var seq: int = s.mine.keys().max()
	s.run(1.5)
	ok(not s.client.stuck(), "it goes on")
	then = Vector3(s.view.mine().x, s.view.mine().y, s.view.mine().z)
	ok(at.distance_to(then) > 1.0, "and so do we: %.3f m" % at.distance_to(then))
	var got := _apart(s, seq + 30)
	ok(got[0] > 30 and got[1] < 0.001, "%d moves after it, the farthest apart %.6f m" % [got[0], got[1]])
	s.hands.plan = Callable()
	s.run(1.0)
	var p := s.host.ps[0]
	ok(Vector3(p.x, p.y, p.z).distance_to(Vector3(s.view.mine().x, s.view.mine().y, s.view.mine().z)) < 0.002, "both have me in the same place in the end")
	s.close()

## The server's record is not played on from where it says what we knew. So whatever a move of ours can depend on must be compared, also what somebody adds to the record later.
func test_every_field_of_a_record_is_compared() -> void:
	var a := SlamPlayer.new()
	var b := SlamPlayer.new()
	ok(ClientMatch.same(a, b), "the same")
	for f in SlamPlayer.FIELDS:
		b.copy_from(a)
		b.set(f, 1)
		eq(ClientMatch.same(a, b), ClientMatch.TOLD.has(StringName(f)), f)
	b.copy_from(a)
	b.x += 0.00001
	ok(ClientMatch.same(a, b), "what the line rounds off is no difference")
	b.x += 0.001
	ok(not ClientMatch.same(a, b), "a millimetre is one")

## The server moves us a hand's breadth: counted at once, and seen as a slide and not as a leap.
func test_put_right_softly() -> void:
	var s := _stage()
	s.delay = 20.0
	s.live()
	s.run(0.5)
	var from := Vector3(s.view.mine().x, s.view.mine().y, s.view.mine().z)
	var steps: Array[float] = []
	var was := [from]
	s.on_frame = func() -> void:
		var at := Vector3(s.view.mine().x, s.view.mine().y, s.view.mine().z)
		steps.append(at.distance_to(was[0]))
		was[0] = at
	s.host.ps[0].x += 0.4
	s.run(0.8)
	near(was[0].distance_to(from), 0.4, 0.02, "we are where the server has us")
	ok(s.client.fixes > 0, "and it is counted")
	ok(steps.max() < 0.1, "never more than a little in one frame: %.3f m" % steps.max())
	s.close()

func test_crouching_is_seen() -> void:
	var s := _stage()
	s.live()
	s.run(0.5)
	near(s.view.mine().height, 1.8, 0.01, "upright")
	s.hands.plan = func(_n: int, _p: SlamPlayer, c: SlamCmd) -> void: c.keys = SlamK.CROUCH
	s.run(1.5)
	near(s.view.mine().height, s.client.own.height, 0.001, "as tall as the body")
	ok(s.view.mine().height < 1.3, "and low")
	s.close()
