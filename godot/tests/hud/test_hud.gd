extends SlamTest
## What the HUD says has to be true: where the next shot goes, how long is left, whose score is whose, and nothing about an enemy that we could not know.

func _hud(v: MatchView) -> Hud:
	var tree := Engine.get_main_loop() as SceneTree
	# The first test runs while the tree is still being put together.
	await tree.process_frame
	var h: Hud = load("res://ui/hud/hud.tscn").instantiate()
	tree.root.add_child(h)
	h.set_process(false)
	h.attach(v)
	return h

func _event(kind: int, a: int, b: int = 0, v: int = 0) -> SlamEvent:
	var e := SlamEvent.new()
	e.kind = kind
	e.a = a
	e.b = b
	e.v = v
	return e

## An ink that remembers what it wrote, and in which colour.
class Ears:
	extends HudInk
	var said: Dictionary[String, Color] = {}
	func text(face: int, s: String, x: float, y: float, c: Color, a: float = 1.0, align: float = 0.0, scale: float = 1.0, shade: float = 0.85, pop: float = 1.0) -> float:
		said[s] = c
		return super(face, s, x, y, c, a, align, scale, shade, pop)

func test_crosshair_is_the_cone_of_the_next_shot() -> void:
	# tan(0.05) / tan(30 degrees) * 540
	near(HudCross.gap_of(0.05, 60.0, 1080.0), 46.806, 0.01, "60 degrees, 1080p")
	near(HudCross.gap_of(0.05, 60.0, 720.0), 31.204, 0.01, "60 degrees, 720p")
	near(HudCross.gap_of(0.0, 90.0, 1080.0), 0.0, 0.0001, "no spread")
	# The shots of the rules themselves fall within it, and some of them close to its edge.
	var v := DemoView.make()
	var p := v.seats[0]
	p.yaw = 0.0
	p.vx = 3.0
	p.loose = 0.5
	var gap := HudCross.gap_of(SlamGuns.cone(p, p.gun()), 60.0, 1080.0)
	var most := 0.0
	for i in 3000:
		p.seq = i
		var way := SlamGuns.aim(p, p.gun(), 0)
		var at := HudFrame.project(Transform3D.IDENTITY, tan(deg_to_rad(30.0)), 1.0, way * 50.0)
		most = maxf(most, Vector2(at.x, at.y).length() * 540.0)
	ok(most <= gap * 1.005, "a shot fell outside: %.2f of %.2f px" % [most, gap])
	ok(most > gap * 0.95, "the crosshair is wider than any shot: %.2f of %.2f px" % [most, gap])

func test_crosshair_codes() -> void:
	var c := HudCross.new()
	eq(HudCross.of(c.code()).code(), c.code(), "there and back")
	eq(HudCross.of("nonsense;;9,,x").code(), c.code(), "nonsense is the plain one")

func test_clock() -> void:
	for t: Array in [[300.0, "5:00"], [299.2, "5:00"], [61.0, "1:01"], [60.0, "1:00"], [9.01, "0:10"], [0.4, "0:01"], [0.0, "0:00"], [-3.0, "0:00"]]:
		eq(HudFrame.clock_of(t[0]), t[1], str(t[0]))

func test_planted_bomb_has_the_clock() -> void:
	var v := DemoView.make(SlamK.M_FUSE)
	v.m.clock = 80.0
	v.m.thing = 3
	v.m.thing_t = 12.0
	var f := HudFrame.new()
	f.read(v, null)
	eq(f.clock_text, "0:12")
	ok(f.bomb and f.urgent)

func test_my_side_stands_first() -> void:
	var v := DemoView.make()
	v.m.score_a = 31
	v.m.score_b = 77
	var f := HudFrame.new()
	f.read(v, null)
	eq([f.us, f.them, f.ours[0].seat, f.ours.size(), f.theirs.size()], [31, 77, 0, 4, 4], "as team 0")
	v.me = 3
	v.eyes = 3
	f.read(v, null)
	eq([f.us, f.them, f.ours[0].seat], [77, 31, 3], "as team 1")
	v.m.mode = SlamK.M_CTRL
	v.m.lives_a = 9
	v.m.lives_b = 20
	f.read(v, null)
	eq(f.lives, Vector2i(20, 9), "lives as team 1")
	v.me = -1
	f.read(v, null)
	eq([f.us, f.them], [31, 77], "whoever watches has team 0 first")

func test_marker_behind_me_is_on_the_edge() -> void:
	var half := tan(deg_to_rad(35.0))
	for at: Vector3 in [Vector3(0, 0, 20), Vector3(5, 1, 20), Vector3(-30, 9, 2), Vector3(0.1, -4, 0.1), Vector3(60, 0, -5), Vector3(0, 40, -3)]:
		var s := HudMarks.stick(HudFrame.project(Transform3D.IDENTITY, half, 16.0 / 9.0, at), 0.1)
		eq(s.z, 1.0, "%s sticks" % at)
		ok(absf(s.x) <= 0.931 and absf(s.y) <= 0.801, "%s is on the screen: %s" % [at, s])
		ok(absf(s.x) > 0.92 or absf(s.y) > 0.59, "%s is at the edge: %s" % [at, s])
		if at.x != 0.0 and absf(at.x) > 1.0:
			eq(signf(s.x), signf(at.x), "%s is on its side" % at)
	var ahead := HudMarks.stick(HudFrame.project(Transform3D.IDENTITY, half, 16.0 / 9.0, Vector3(1, 0, -10)), 0.0)
	eq(ahead.z, 0.0, "one ahead stands on its place")
	near(ahead.x, 0.1 / (half * 16.0 / 9.0), 0.001)

func test_silent_enemies_are_not_on_the_map() -> void:
	var v := DemoView.make()
	var h: Hud = await _hud(v)
	h._process(0.016)
	eq(h.radar.foes().size(), 0, "nobody has fired")
	v.tell(_event(SlamK.E_HIT, 3, 0, 20))
	v.tell(_event(SlamK.E_SHOT, 2))
	h._process(0.016)
	eq(h.radar.foes().size(), 0, "a friend fired, and an enemy hit me")
	v.tell(_event(SlamK.E_SHOT, 5))
	h._process(0.016)
	eq(Array(h.radar.foes()), [5], "only the one who fired")
	# Where they fired, not where they went.
	var was := h.news.shots[0].x
	v.seats[5].x += 9.0
	h._process(0.016)
	eq(h.news.shots[0].x, was, "the dot does not follow")
	h._process(HudRadar.LOUD)
	eq(h.radar.foes().size(), 0, "and it fades")
	h.free()

func test_enemy_bomb_is_a_secret() -> void:
	var v := DemoView.make(SlamK.M_FUSE)
	v.m.thing = 1
	v.m.thing_by = 3
	v.m.attack = 1
	var f := HudFrame.new()
	f.read(v, null)
	ok(f.marks.all(func(q: HudFrame.Mark) -> bool: return q.id != "bomb"), "no sign over them")
	ok(f.theirs.all(func(q: HudFrame.Mate) -> bool: return not q.carry), "nor beside the score")
	ok(not f.status.contains(v.names[3]), "nor in words")
	v.m.attack = 0
	v.m.thing_by = 2
	f.read(v, null)
	ok(f.marks.any(func(q: HudFrame.Mark) -> bool: return q.id == "bomb" and q.borne), "ours is shown")

func test_who_can_end_it() -> void:
	eq(HudFrame.stake_of(SlamK.M_FUSE, 5, 3, 6, false), "ours")
	eq(HudFrame.stake_of(SlamK.M_FUSE, 3, 5, 6, false), "theirs")
	eq(HudFrame.stake_of(SlamK.M_FUSE, 5, 5, 6, false), "final")
	eq(HudFrame.stake_of(SlamK.M_ZONE, 234, 100, 250, false), "")
	eq(HudFrame.stake_of(SlamK.M_ZONE, 235, 100, 250, false), "ours")

func test_words_of_a_round() -> void:
	var v := DemoView.make(SlamK.M_FUSE)
	# The server has told how it stands: before that the HUD says nothing.
	v.time = 1.0
	v.m.limit = 6
	var h: Hud = await _hud(v)
	h._process(0.016)
	v.tell(_event(SlamK.E_SCORE, 1, 0, 3))
	eq([h.ticker.title, h.ticker.under], ["Round lost", "Bomb exploded"])
	v.m.phase = 0
	v.m.phase_t = 5.0
	v.m.round = 1
	v.m.attack = 1
	h._process(0.016)
	eq([h.ticker.title, h.ticker.under], ["Round 2", "Sides changed. You defend"])
	v.m.phase = 3
	v.m.winner = 0
	h._process(0.016)
	eq(h.ticker.title, "Victory")
	h.free()

func test_points_and_the_feed() -> void:
	var v := DemoView.make(SlamK.M_TEAM)
	v.m.limit = 75
	var h: Hud = await _hud(v)
	h._process(0.016)
	var e := _event(SlamK.E_KILL, 0, 1, SlamK.RIPSAW)
	e.nx = 2.0
	v.tell(e)
	var l := h.ticker.lines[0]
	eq([l.by, l.who, l.how, l.head, l.by_ours, l.who_ours, l.mine], ["Josh", "Mara", SlamK.RIPSAW, true, true, false, true])
	eq(h.ticker._total, 100)
	v.tell(_event(SlamK.E_KILL, 0, 2, SlamK.RIPSAW))
	eq(h.ticker._total, 50, "a teammate costs points")
	h.free()

## Every state of the demo, drawn twice: nothing may trip over a seat, a map or a mode that is not there.
func test_every_state_draws() -> void:
	var tree := Engine.get_main_loop() as SceneTree
	await tree.process_frame
	var demo: Node = load("res://ui/hud/demo.tscn").instantiate()
	tree.root.add_child(demo)
	demo.set_process(false)
	for what: String in demo.STATES:
		demo.show_state(what)
		for i in 2:
			demo.hud._process(0.05)
			await tree.process_frame
		ok(demo.hud.frame.view == demo.view, what)
	demo.view.me = -1
	demo.view.eyes = -1
	demo.hud._process(0.05)
	await tree.process_frame
	demo.view.eyes = 4
	demo.hud._process(0.05)
	await tree.process_frame
	demo.free()

## Whose name is in whose colour, and when the number of rounds is a warning.
func test_colours_tell_the_truth() -> void:
	var tree := Engine.get_main_loop() as SceneTree
	var v := DemoView.make(SlamK.M_TEAM)
	var p := v.seats[0]
	p.slot = 0
	p.main = SlamK.RIPSAW
	p.reload_t = 0.0
	p.ammo_a = 29
	var h: Hud = await _hud(v)
	var feed := Ears.new(h.ticker)
	var hands := Ears.new(h.body)
	h.ticker.d = feed
	h.body.d = hands
	v.tell(_event(SlamK.E_KILL, 0, 1, SlamK.RIPSAW))
	for i in 3:
		h._process(0.1)
		await tree.process_frame
	eq([feed.said.get("Josh"), feed.said.get("Mara")], [HudInk.ours, HudInk.theirs], "ours kills theirs")
	eq(hands.said.get("29"), HudInk.INK, "plenty")
	p.ammo_a = 5
	for i in 3:
		h._process(0.1)
		await tree.process_frame
	eq(hands.said.get("5"), HudInk.BAD, "nearly empty")
	for seat in h.board.rows(true):
		eq(v.seats[seat].team, p.team, "our half of the table")
	eq(h.board.rows(true).size() + h.board.rows(false).size(), 8, "everybody is in it")
	h.free()
