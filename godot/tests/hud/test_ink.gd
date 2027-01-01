extends SlamTest
## The HUD draws without making anything new on the card, and does not draw again what stands still.

func _hud(v: MatchView) -> Hud:
	var tree := Engine.get_main_loop() as SceneTree
	await tree.process_frame
	var h: Hud = load("res://ui/hud/hud.tscn").instantiate()
	tree.root.add_child(h)
	h.set_process(false)
	h.attach(v)
	return h

func test_what_was_drawn_once_is_not_made_again() -> void:
	var v := DemoView.make()
	var h: Hud = await _hud(v)
	var tree := Engine.get_main_loop() as SceneTree
	for i in 40:
		v.seats[0].yaw += 0.01
		h._process(0.02)
		await tree.process_frame
	var made := HudInk.made
	for i in 40:
		v.seats[0].yaw += 0.01
		h._process(0.02)
		await tree.process_frame
	ok(HudInk.made - made < 5, "%d new shapes for forty pictures in which only the eye turns" % (HudInk.made - made))
	h.free()

func test_nothing_draws_polygons() -> void:
	# Each of them makes buffers on the card in every frame: see the top of ink.gd.
	for file in DirAccess.get_files_at("res://ui/hud"):
		if not file.ends_with(".gd") or file == "demo.gd" or file == "plan.gd":
			continue
		var text := FileAccess.get_file_as_string("res://ui/hud/" + file)
		for bad: String in ["draw_polygon", "draw_colored_polygon", "draw_polyline", "draw_arc", "draw_circle", "draw_style_box", "triangle_array"]:
			ok(not text.contains(bad + "("), "%s uses %s" % [file, bad])

func test_the_rounds_are_drawn_again_at_once_and_the_rest_rests() -> void:
	var v := DemoView.make()
	var h: Hud = await _hud(v)
	var b := h.body
	# Everything that comes and goes at the start is over after this.
	for i in 60:
		h._process(0.1)
		await (Engine.get_main_loop() as SceneTree).process_frame
	b._since = b.every
	ok(b.still(), "nothing happens, so nothing is drawn")
	v.seats[0].ammo_a -= 1
	ok(not b.still(), "a round is gone")
	ok(b.still(), "once told, it rests again")
	h.free()

func test_a_line_of_the_feed_begins_when_it_is_told() -> void:
	var v := DemoView.make()
	var h: Hud = await _hud(v)
	h.ticker._since = 0.19
	var l := HudTicker.Line.new()
	l.by = "A"
	l.who = "B"
	h.ticker.fell(l)
	near(l.age + 0.19, 0.0, 0.0001, "it is not older than it is, however long the feed stood still before")
	ok(not h.ticker.still(), "and is drawn at once")
	h.free()
