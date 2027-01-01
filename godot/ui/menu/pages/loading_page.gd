extends MenuPage
## Between the lobby and the match: where, what, with whom, and one thing worth knowing.

var _bar: ProgressBar
var _far: Label
var _sides: Array[VBoxContainer] = []

func hints() -> Array:
	return []

func build() -> void:
	var i: Dictionary = app.info
	var mode := int(i.get("mode", 0))
	picture("foundry.webp", 0.92)
	add_child(MenuKit.shade(Vector2(0, 0), Vector2(1, 0), 0.85, 0.36))
	add_child(MenuKit.shade(Vector2(1, 0), Vector2(0, 0), 0.85, 0.36))
	add_child(MenuKit.shade(Vector2(0, 1), Vector2(0, 0), 0.96, 0.6))
	var mine := int(i.get("team", 0))
	for k in 2:
		var t := mine if k == 0 else 1 - mine
		var c := MenuKit.col(8)
		c.custom_minimum_size.x = 420
		var h := MenuKit.row(14)
		var crest := MenuKit.image(MenuPeople.crest(app, t), Vector2(56, 56), MenuKit.side(k))
		h.add_child(crest)
		var n := MenuKit.words(MenuPeople.team_name(app, t).to_upper(), "Head")
		n.add_theme_font_size_override("font_size", 44)
		h.add_child(n)
		if k == 1:
			h.move_child(crest, 1)
			h.alignment = BoxContainer.ALIGNMENT_END
		c.add_child(h)
		var people := MenuPeople.on_team(app, t)
		for j in 4:
			var s := SeatRow.make(Callable())
			s.flipped = k == 1
			s.with_ready = false
			s.empty = "Open"
			s.show_person(people[j] if j < people.size() else {}, j < people.size() and people[j].id == app.net.my_id, MenuKit.side(k))
			c.add_child(s)
		c.set_anchors_and_offsets_preset(PRESET_CENTER_LEFT if k == 0 else PRESET_CENTER_RIGHT)
		c.grow_vertical = GROW_DIRECTION_BOTH
		if k == 0:
			c.offset_left = MenuKit.GAP
		else:
			c.grow_horizontal = GROW_DIRECTION_BEGIN
			c.offset_right = -MenuKit.GAP
			c.offset_left = -MenuKit.GAP - 420
		c.offset_top -= 110
		c.offset_bottom -= 110
		add_child(c)
		_sides.append(c)
	var mid := MenuKit.col(6)
	mid.set_anchors_and_offsets_preset(PRESET_CENTER_BOTTOM)
	mid.grow_horizontal = GROW_DIRECTION_BOTH
	mid.grow_vertical = GROW_DIRECTION_BEGIN
	mid.offset_bottom = -170
	mid.offset_top = -170
	var frame := PanelContainer.new()
	frame.add_theme_stylebox_override("panel", MenuKit.box(Color.TRANSPARENT))
	frame.size_flags_horizontal = SIZE_SHRINK_CENTER
	var pic := TextureRect.new()
	pic.texture = MenuKit.pic("mode-%d.webp" % mode)
	pic.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	pic.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	pic.custom_minimum_size = Vector2(330, 396)
	frame.add_child(pic)
	var edge := Panel.new()
	edge.add_theme_stylebox_override("panel", MenuKit.box(Color.TRANSPARENT, Color(1, 1, 1, 0.5), 2))
	frame.add_child(edge)
	mid.add_child(frame)
	var place := MenuKit.words(MenuText.MAP_NAME.to_upper(), "Giant")
	place.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	mid.add_child(place)
	var what := MenuKit.row(14)
	what.alignment = BoxContainer.ALIGNMENT_CENTER
	what.add_child(MenuKit.image("mark-%d.svg" % mode, Vector2(38, 40)))
	what.add_child(MenuKit.words(MenuText.mode(mode).name.to_upper(), "Head"))
	mid.add_child(what)
	var l := MenuKit.words(MenuText.line(mode, int(i.get("limit", 0))), "Fine", UiKit.INK)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	mid.add_child(l)
	var best := int(app.net.lobby.get("setup", {}).get("best", 1))
	if best > 1:
		var g := MenuKit.caps("Match %d of a best of %d" % [int(i.get("game", 0)) + 1, best])
		g.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		mid.add_child(g)
	add_child(mid)

	var low := MenuKit.row(28)
	low.set_anchors_and_offsets_preset(PRESET_BOTTOM_WIDE)
	low.offset_left = MenuKit.GAP
	low.offset_right = -MenuKit.GAP
	low.offset_top = -100
	low.offset_bottom = -44
	low.alignment = BoxContainer.ALIGNMENT_CENTER
	var tip := MenuText.tip(mode)
	var words := MenuKit.col(2)
	words.custom_minimum_size.x = 860
	words.size_flags_vertical = SIZE_SHRINK_CENTER
	words.add_child(MenuKit.words(tip[0], "Name"))
	words.add_child(MenuKit.words(tip[1], "Fine"))
	low.add_child(words)
	_bar = ProgressBar.new()
	_bar.show_percentage = false
	_bar.max_value = 1.0
	_bar.step = 0.0
	_bar.custom_minimum_size.y = 6
	_bar.size_flags_horizontal = SIZE_EXPAND_FILL
	_bar.size_flags_vertical = SIZE_SHRINK_CENTER
	low.add_child(_bar)
	_far = MenuKit.words("0%", "Digits")
	_far.add_theme_font_size_override("font_size", 30)
	_far.custom_minimum_size.x = 84
	_far.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	low.add_child(_far)
	add_child(low)

func _process(dt: float) -> void:
	# Only ever forward, so it never seems to lose what it had.
	var to: float = maxf(app.progress, _bar.value)
	_bar.value = move_toward(_bar.value, to, dt * maxf(0.6, (to - _bar.value) * 6.0))
	_far.text = "%d%%" % int(_bar.value * 100.0) if app.progress < 1.0 else "Ready"

func back() -> void:
	app.ask("Leave the match?", "", [["Leave", app.leave], ["Stay", app.back]])
