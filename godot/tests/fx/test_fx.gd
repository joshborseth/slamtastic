extends SlamTest
## Every kind of news makes the effect it should and no more, and nothing grows however long a fight lasts.

const FRAME := 1.0 / 60.0

var fx: Fx
var view: MatchView

func _begin(mode: int = SlamK.M_ZONE) -> void:
	seed(5)
	view = DemoView.make(mode)
	view.map = FxRoom.map()
	for i in SlamK.SEATS:
		var p := view.seats[i]
		p.x = -6.0 + i
		p.z = 2.0 if i % 2 == 0 else -2.0
		p.yaw = 0.0 if i % 2 == 0 else PI
	view.eyes = 2
	fx = (load("res://fx/fx.tscn") as PackedScene).instantiate()
	fx.runs = false
	# Under the scene that runs the tests: the root itself is busy while that gets ready.
	var root := (Engine.get_main_loop() as SceneTree).root
	root.get_child(root.get_child_count() - 1).add_child(fx)
	fx.attach(view)
	fx.advance(FRAME)

func _end() -> void:
	fx.free()

func _say(kind: int, a: int, b: int, v: int, at: Vector3, n := Vector3.ZERO) -> void:
	var e := SlamEvent.new()
	e.kind = kind
	e.a = a
	e.b = b
	e.v = v
	e.x = at.x
	e.y = at.y
	e.z = at.z
	e.nx = n.x
	e.ny = n.y
	e.nz = n.z
	view.tell(e)
	# The same object may carry the next news: what was told has to be kept as it was.
	e.kind = SlamK.E_BLAST
	e.x = 999.0

## How much of everything has been made so far.
func _put() -> Dictionary:
	var k := fx.kit
	return {"smoke": k.smoke.put, "glow": k.glow.put, "near_smoke": k.near_smoke.put, "near_glow": k.near_glow.put, "beams": k.beams.put, "chips": k.chips.put, "holes": k.holes.put_in, "stains": k.stains.put_in, "brass": k.brass.put}

## What a piece of news made within `seconds`. Only what is not nothing.
func _makes(seconds: float = 0.0) -> Dictionary:
	var was := _put()
	for i in maxi(1, roundi(seconds / FRAME)):
		fx.advance(FRAME)
	var now := _put()
	var out := {}
	for what: String in now:
		if now[what] != was[what]:
			out[what] = now[what] - was[what]
	return out

func _nodes(n: Node = fx) -> int:
	var many := 1
	for c in n.get_children(true):
		many += _nodes(c)
	return many

const WALL := Vector3(-8.0, 1.5, -8.0)

func test_nothing_happens_by_itself() -> void:
	_begin()
	eq(_makes(0.5), {}, "an idle match")
	_end()

func test_own_shot() -> void:
	_begin()
	_say(SlamK.E_SHOT, 2, SlamK.RIPSAW, 1, WALL, Vector3.BACK)
	var m := _makes()
	ok(m.get("near_glow", 0) >= 3, "the flash is at our own gun: %s" % m)
	eq(m.get("brass", 0), 1, "one case")
	eq(m.get("holes", 0), 1, "one hole")
	eq(m.get("beams", 0), 1, "one tracer")
	eq(m.get("stains", 0), 0, "no blood")
	_end()

func test_shot_on_the_sights_is_smaller_and_smokeless() -> void:
	_begin()
	_say(SlamK.E_SHOT, 2, SlamK.RIPSAW, SlamWorld.ON_NOTHING, Vector3(-4, 30, -60))
	var hip := _makes()
	view.seats[2].ads = 1.0
	_say(SlamK.E_SHOT, 2, SlamK.RIPSAW, SlamWorld.ON_NOTHING, Vector3(-4, 30, -60))
	var aimed := _makes()
	ok(hip.get("near_smoke", 0) >= 1, "smoke from the hip")
	eq(aimed.get("near_smoke", 0) + aimed.get("smoke", 0), 0, "no smoke on the sights")
	eq(aimed.get("holes", 0) + aimed.get("chips", 0), 0, "nothing is hit in the sky")
	_end()

func test_shot_of_another() -> void:
	_begin()
	_say(SlamK.E_SHOT, 1, SlamK.RIPSAW, 1, WALL, Vector3.BACK)
	var m := _makes()
	eq(m.get("near_glow", 0) + m.get("near_smoke", 0) + m.get("brass", 0), 0, "nothing at our own gun")
	ok(m.get("glow", 0) >= 3, "a flash at theirs")
	eq(m.get("beams", 0), 2, "the round and its afterglow")
	_end()

func test_verdict_leaves_a_trail() -> void:
	_begin()
	_say(SlamK.E_SHOT, 1, SlamK.VERDICT, SlamWorld.ON_NOTHING, Vector3(8, 3, -40))
	_makes()
	fx.kit.step(0.6)
	eq(fx.kit.beams.alive(fx.kit.now), 1, "the trail hangs there after the light is gone")
	_end()

func test_tracer_runs_from_the_muzzle_to_the_point() -> void:
	_begin()
	var gun := fx._muzzle(1)
	_say(SlamK.E_SHOT, 1, SlamK.RIPSAW, 1, WALL, Vector3.BACK)
	fx.advance(FRAME)
	var f := fx.kit.beams.f
	ok(Vector3(f[0], f[1], f[2]).distance_to(gun) < 0.001, "it starts at the muzzle")
	ok(Vector3(f[4], f[5], f[6]).distance_to(WALL) < 0.001, "it ends where the round did")
	_end()

func test_a_muzzle_that_is_given_is_used() -> void:
	_begin()
	var s := GDScript.new()
	s.source_code = "extends Node3D\nfunc muzzle(_i: int) -> Vector3:\n\treturn Vector3(-5.0, 1.31, -2.9)\n"
	s.reload()
	var soldiers := Node3D.new()
	soldiers.set_script(s)
	fx.add_child(soldiers)
	fx.soldiers = soldiers
	_say(SlamK.E_SHOT, 1, SlamK.RIPSAW, 1, WALL, Vector3.BACK)
	fx.advance(FRAME)
	var f := fx.kit.beams.f
	ok(Vector3(f[0], f[1], f[2]).distance_to(Vector3(-5.0, 1.31, -2.9)) < 0.001, "the tracer starts at the soldier's gun")
	_end()

## With the real hands and the real soldiers in the tree they are found without being told of.
func test_finds_the_real_guns() -> void:
	_begin()
	var root := fx.get_parent()
	var cam := Camera3D.new()
	root.add_child(cam)
	cam.position = view.seats[2].eye()
	cam.make_current()
	var hands: Hands = (load("res://actors/hands/hands.tscn") as PackedScene).instantiate()
	cam.add_child(hands)
	hands.attach(view)
	var soldiers: Soldiers = (load("res://actors/soldiers.tscn") as PackedScene).instantiate()
	root.add_child(soldiers)
	soldiers.attach(view)
	for i in 40:
		hands._process(FRAME)
		soldiers._process(FRAME)
		fx.advance(FRAME)
	ok(fx.hands == hands and fx.soldiers == soldiers, "both are found")
	ok(hands.muzzle().distance_to(cam.position) < 2.0, "the hands hold a gun")
	_say(SlamK.E_SHOT, 2, SlamK.RIPSAW, 1, WALL, Vector3.BACK)
	_say(SlamK.E_SHOT, 1, SlamK.RIPSAW, 1, WALL, Vector3.BACK)
	fx.advance(FRAME)
	ok(fx.kit.near_glow.node.global_position.distance_to(hands.muzzle()) < 0.001, "our own flash burns at the gun in the hands")
	var f := fx.kit.beams.f
	var o := fx.kit.beams._words
	ok(Vector3(f[o], f[o + 1], f[o + 2]).distance_to(soldiers.muzzle(1)) < 0.001, "theirs starts at the soldier's gun")
	soldiers.free()
	cam.free()
	_end()

func test_round_through_a_board() -> void:
	_begin()
	view.seats[1].x = 4.0
	view.seats[1].z = 3.0
	view.seats[1].yaw = 0.0
	var eye := view.seats[1].eye()
	_say(SlamK.E_SHOT, 1, SlamK.RIPSAW, 8, Vector3(eye.x, eye.y, -3.0), Vector3.BACK)
	_say(SlamK.E_PELLET, 1, SlamK.RIPSAW, 5, Vector3(eye.x, eye.y, -8.0), Vector3.BACK)
	var m := _makes()
	eq(m.get("holes", 0), 3, "in, out, and where it ended")
	_end()

func test_blood() -> void:
	_begin()
	_say(SlamK.E_HIT, 2, 1, 30, Vector3(-5, 1.2, -1.8), Vector3(1, 0, 0))
	var m := _makes()
	ok(m.get("smoke", 0) >= 8, "it sprays: %s" % m)
	eq(m.get("holes", 0) + m.get("brass", 0) + m.get("beams", 0), 0, "and nothing else")
	eq(m.get("stains", 0), 0, "what flies has not landed yet")
	ok(_makes(1.0).get("stains", 0) >= 1, "then it lands")
	_say(SlamK.E_HIT, 1, 2, 30, Vector3(-4, 1.2, 2), Vector3(1, 0, 0))
	eq(_makes(1.0), {}, "nothing before our own eyes")
	_end()

func test_kill_leaves_a_pool() -> void:
	_begin()
	_say(SlamK.E_KILL, 2, 1, 0, Vector3(-5, 0, -2))
	eq(_makes(0.5), {}, "not at once")
	eq(_makes(1.0), {"stains": 1}, "a pool")
	_end()

func test_blasts() -> void:
	_begin()
	for what: Array in [["frag", SlamK.E_BLAST, 0], ["stun", SlamK.E_POP, SlamK.T_STUN], ["bomb", SlamK.E_BOOM, 0]]:
		fx.kit.cut()
		_say(what[1], 1, what[2], 0, Vector3(0, 0.1, 0))
		var m := _makes(0.1)
		ok(m.get("glow", 0) > 10, "%s: it is bright: %s" % [what[0], m])
		eq(m.get("holes", 0) + m.get("brass", 0) + m.get("beams", 0) + m.get("near_glow", 0), 0, "%s: no more than that" % what[0])
		ok(fx.kit.smoke.alive(fx.kit.now) < 1536 and fx.kit.glow.alive(fx.kit.now) < 1536, "%s: room is left" % what[0])
	_say(SlamK.E_POP, 1, SlamK.T_CLOUD, 0, Vector3.ZERO)
	fx.kit.cut()
	eq(_makes(), {}, "the end of a smoke is nothing to see")
	_end()

func test_boots() -> void:
	_begin()
	_say(SlamK.E_LAND, 1, 0, 90, Vector3(-5, 0, -2))
	var m := _makes()
	eq(m.keys(), ["smoke"], "dust only")
	_say(SlamK.E_SLIDE, 1, 0, 0, Vector3(-5, 0, -2))
	eq(_makes(), {"smoke": 7}, "a slide")
	for kind: int in [SlamK.E_JUMP, SlamK.E_DAZE, SlamK.E_MELEE]:
		_say(kind, 1, 2, 0, Vector3(-5, 0, -2))
	eq(_makes(), {}, "what is not ours to show")
	_end()

func test_grenades_in_the_air() -> void:
	_begin()
	var q := view.projs[3]
	q.on = 1
	q.kind = SlamK.T_FRAG
	q.y = 2.0
	view.projs[4].on = 1
	view.projs[4].kind = SlamK.T_STUN
	view.projs[4].y = 1.0
	for i in 20:
		q.x += 0.15
		fx.advance(FRAME)
	eq(fx.nades.alive(), 2, "both are there")
	ok(fx.nades._model[3].position.distance_to(Vector3(q.x, 2.0, 0)) < 0.001, "where the match has it")
	q.on = 0
	view.projs[4].on = 0
	fx.advance(FRAME)
	eq(fx.nades.alive(), 0, "and then they are gone")
	for p in view.projs:
		p.on = 1
		p.kind = SlamK.T_FRAG
	fx.advance(FRAME)
	eq(fx.nades.alive(), FxNades.EACH, "no more than there are models")
	_end()

func test_bomb() -> void:
	_begin(SlamK.M_FUSE)
	eq(fx.sites.size(), 2, "two sites")
	eq(fx.hills.size() + fx.zones.size(), 0, "and nothing of the other modes")
	var m := view.m
	m.thing = 1
	m.thing_by = 1
	fx.advance(FRAME)
	ok(fx.bomb.visible, "on the back of whoever has it")
	m.thing_by = 2
	fx.advance(FRAME)
	ok(not fx.bomb.visible, "but not before our own eyes")
	m.thing = 2
	m.thing_x = 3.0
	m.thing_y = 0.1
	fx.advance(FRAME)
	ok(fx.bomb.visible and absf(fx.bomb.position.x - 3.0) < 0.01, "on the ground")
	ok(not fx.bomb._column.visible, "without a beam")
	m.thing = 3
	m.site = 1
	m.thing_t = 20.0
	var made := 0
	for i in 180:
		m.thing_t -= FRAME
		made += _makes().get("glow", 0)
	eq(made, 3, "a ring every second")
	ok(fx.bomb._column.visible, "the beam")
	ok(fx.sites[1].visible and not fx.sites[0].visible, "only its own site is marked")
	m.thing = 4
	fx.advance(FRAME)
	ok(not fx.bomb.visible, "gone")
	_end()

func test_places() -> void:
	_begin()
	eq([fx.hills.size(), fx.zones.size(), fx.sites.size()], [2, 0, 0], "hardpoint")
	view.m.zone = 1
	view.m.zone_t = 30.0
	view.m.zone_team = 1
	for i in 60:
		fx.advance(FRAME)
	ok(fx.hills[1].visible and not fx.hills[0].visible and not fx.nexts[0].visible, "the hill, and not yet the next")
	eq(fx.hills[1]._was, fx._theirs, "in the colour of whoever holds it")
	view.m.zone_t = 9.0
	fx.advance(FRAME)
	ok(fx.nexts[0].visible, "the next one shows ten seconds before")
	_end()
	_begin(SlamK.M_CTRL)
	eq([fx.hills.size(), fx.zones.size(), fx.sites.size()], [0, 2, 0], "control")
	_end()

## The caps: a thousand rounds and a few blasts make no more nodes than there were, and every store keeps its size.
func test_nothing_grows() -> void:
	_begin()
	var nodes := _nodes()
	var size := fx.kit.smoke.f.size() + fx.kit.glow.f.size() + fx.kit.chips.f.size() + fx.kit.beams.f.size()
	var spent := 0
	var worst := 0
	for i in 1000:
		var who := i % 8
		_say(SlamK.E_SHOT, who, [SlamK.RIPSAW, SlamK.HORNET, SlamK.VERDICT, SlamK.SIDEKICK][i % 4], 1 + i % 6, Vector3(-7.5 + 3.0 * (i % 6) + randf(), 0.5 + randf() * 2.0, -8.0), Vector3.BACK)
		if i % 5 == 0:
			_say(SlamK.E_HIT, who, (who + 1) % 8, 40, Vector3(-4, 1.2, 0), Vector3(1, 0, 0))
		if i % 100 == 0:
			_say(SlamK.E_BLAST, who, 0, 0, Vector3(randf() * 4.0, 0.1, 0))
		var at := Time.get_ticks_usec()
		fx.advance(FRAME)
		var took := Time.get_ticks_usec() - at
		spent += took
		worst = maxi(worst, took)
	eq(_nodes(), nodes, "nodes")
	eq(fx.kit.smoke.f.size() + fx.kit.glow.f.size() + fx.kit.chips.f.size() + fx.kit.beams.f.size(), size, "numbers kept")
	ok(fx.kit.holes.alive() <= 160 and fx.kit.stains.alive() <= 64 and fx.kit.brass.alive() <= 40, "marks and cases")
	ok(fx.kit.flares.nodes.size() == 8, "lamps")
	print("  fx: a frame with a shot in it takes %.2f ms here, the worst %.2f ms" % [spent / 1000000.0, worst / 1000.0])
	_end()
