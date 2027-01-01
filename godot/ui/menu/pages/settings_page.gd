extends MenuPage
## All settings, made from app/settings_list.gd, and the keys. Also opens over a match.

var _tabs: Array[Button] = []
var _list: VBoxContainer
var _scroll: ScrollContainer
var _help: Label
var _about: Label
var _section: String = ""
var _rows: Dictionary = {}

func hints() -> Array:
	var h: Array = [["accept", "Change"], ["tabs", "Tab"]]
	h.append(["clear", "Clear"] if _section == "Keys" else ["reset", "Put back"])
	h.append(["cancel", "Back"])
	return h

func build() -> void:
	if app.at == "match":
		over = true
		dim(0.9)
	else:
		picture("foundry.webp", 0.22)
	heading("Settings")
	var b := body(118)
	var v := MenuKit.col(22)
	b.add_child(MenuKit.fill(v))
	var t := MenuKit.row(8)
	for s in SettingsList.SECTIONS:
		var k := MenuKit.button(s, _open.bind(s))
		k.name = "Tab" + s
		k.custom_minimum_size.x = 190
		t.add_child(k)
		_tabs.append(k)
	v.add_child(t)
	var two := MenuKit.row(44)
	two.size_flags_vertical = SIZE_EXPAND_FILL
	_scroll = ScrollContainer.new()
	_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	_scroll.follow_focus = true
	_scroll.custom_minimum_size.x = 1080
	_scroll.size_flags_vertical = SIZE_EXPAND_FILL
	_list = MenuKit.col(6)
	_list.size_flags_horizontal = SIZE_EXPAND_FILL
	var room := MarginContainer.new()
	room.add_theme_constant_override("margin_right", 20)
	room.size_flags_horizontal = SIZE_EXPAND_FILL
	room.add_child(_list)
	_scroll.add_child(room)
	var p := MenuKit.slate()
	p.add_child(_scroll)
	two.add_child(p)
	var side := MenuKit.col(14)
	side.size_flags_horizontal = SIZE_EXPAND_FILL
	_about = MenuKit.words("", "Head")
	_about.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	side.add_child(_about)
	_help = MenuKit.prose("", 300)
	_help.add_theme_font_size_override("font_size", 21)
	side.add_child(_help)
	two.add_child(side)
	v.add_child(two)
	foot()
	_open(args.get("section", SettingsList.SECTIONS[0]))

func _open(section: String) -> void:
	if section == _section:
		return
	_section = section
	for k in _tabs:
		var on := k.name == "Tab" + section
		var line := MenuKit.box(Color(1, 1, 1, 0.1) if on else Color(0.133, 0.133, 0.149, 0.6), UiKit.MINT if on else Color.TRANSPARENT)
		line.border_width_bottom = 3 if on else 0
		line.content_margin_top = 12
		line.content_margin_bottom = 12
		k.add_theme_stylebox_override("normal", line)
		k.add_theme_color_override("font_color", UiKit.INK if on else UiKit.DIM)
	MenuKit.clear(_list)
	_rows.clear()
	_about.text = section.to_upper()
	_help.text = ""
	first = null
	_scroll.scroll_vertical = 0
	if section == "Keys":
		_keys()
	else:
		var group := ""
		for d in SettingsList.in_section(section):
			if d.group != group:
				group = d.group
				_group(group)
			var r := _text(d) if d.kind == "text" else MenuRow.make(d, Settings.value(d.key), func(to: Variant) -> void: Settings.put(d.key, to))
			var target: Control = r.get_meta("field") if r.has_meta("field") else r
			target.focus_entered.connect(_tell.bind(d.label, d.help))
			_list.add_child(r)
			_rows[d.key] = target
			if first == null:
				first = target
	show_hints()
	if is_inside_tree() and not _tabs.any(func(k: Button) -> bool: return k.has_focus()) and app.page() == self:
		first.grab_focus()

func _group(name: String) -> void:
	var c := MenuKit.caps(name, UiKit.INK)
	c.custom_minimum_size.y = 34 if _list.get_child_count() == 0 else 50
	c.vertical_alignment = VERTICAL_ALIGNMENT_BOTTOM
	_list.add_child(c)

func _tell(label: String, help: String) -> void:
	_about.text = label.to_upper()
	_help.text = help

func _text(d: Dictionary) -> Control:
	var r := MenuKit.row(18)
	var l := MenuKit.words(d.label)
	l.custom_minimum_size.x = 300
	r.add_child(l)
	var f := MenuField.make(app, d.label, str(Settings.value(d.key)), "", 16, func(t: String) -> void: Settings.put(d.key, t))
	f.focus_exited.connect(func() -> void: Settings.put(d.key, f.text))
	f.size_flags_horizontal = SIZE_EXPAND_FILL
	r.add_child(f)
	r.set_meta("field", f)
	return r

# ---- Keys ----

func _keys() -> void:
	_about.text = "KEYS"
	var all := MenuBinds.actions()
	if all.is_empty():
		_list.add_child(MenuKit.prose("There is nothing to set here yet.", 600))
		first = _tabs[SettingsList.SECTIONS.find("Keys")]
		return
	var head := MenuKit.row(8)
	var a := MenuKit.words("", "Caps")
	a.size_flags_horizontal = SIZE_EXPAND_FILL
	head.add_child(a)
	for t: String in ["Key", "Second key", "Controller"]:
		var w := MenuKit.caps(t)
		w.custom_minimum_size.x = 220
		w.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		head.add_child(w)
	_list.add_child(head)
	for action in all:
		var r := MenuKit.row(8)
		var l := MenuKit.words(MenuBinds.label(action))
		l.size_flags_horizontal = SIZE_EXPAND_FILL
		r.add_child(l)
		for slot in 3:
			var e := MenuBinds.at(action, slot)
			var b := MenuKit.button("", func() -> void: _ask(action, slot))
			b.text = MenuPads.name_of(e) if e != null else "–"
			b.name = "%s_%d" % [action, slot]
			b.custom_minimum_size = Vector2(220, 46)
			b.clip_text = true
			b.add_theme_font_override("font", MenuKit.font(UiKit.FONT_TEXT))
			b.set_meta("bind", [action, slot])
			b.focus_entered.connect(_tell.bind(MenuBinds.label(action), "Click or press Enter, then the new key, mouse button or wheel." if slot < 2 else "Click, or press Enter or A, then the new button of the controller."))
			r.add_child(b)
			if first == null:
				first = b
		_list.add_child(r)
	_list.add_child(MenuKit.button("All keys back to normal", func() -> void:
		MenuBinds.reset()
		_again()))

func _ask(action: String, slot: int) -> void:
	app.show_page("bind", { "action": action, "slot": slot, "done": _again })

## The keys anew, with the focus where it was.
func _again() -> void:
	var f := get_viewport().gui_get_focus_owner()
	if f == null or not is_ancestor_of(f):
		f = last
	var was := str(f.name) if f != null and f.has_meta("bind") else ""
	var y := _scroll.scroll_vertical
	_section = ""
	_open("Keys")
	if was != "":
		var b := _list.find_child(was, true, false) as Control
		if b != null:
			last = b
			b.grab_focus()
	_scroll.set_deferred("scroll_vertical", y)

# ---- Keys of the page itself ----

func refresh() -> void:
	for k: String in _rows:
		var r: Control = _rows[k]
		if r is MenuRow:
			r.show_value(Settings.value(k))
		elif r is LineEdit and not r.is_editing():
			r.text = str(Settings.value(k))

func key(e: InputEvent) -> bool:
	var by := 0
	if e is InputEventKey and not e.echo:
		by = -1 if e.keycode == KEY_Q else (1 if e.keycode == KEY_E else 0)
	elif e is InputEventJoypadButton:
		by = -1 if e.button_index == JOY_BUTTON_LEFT_SHOULDER else (1 if e.button_index == JOY_BUTTON_RIGHT_SHOULDER else 0)
	if by != 0:
		MenuKit.sound("select")
		var on_tab := _tabs.any(func(k: Button) -> bool: return k.has_focus())
		_open(SettingsList.SECTIONS[posmod(SettingsList.SECTIONS.find(_section) + by, SettingsList.SECTIONS.size())])
		if on_tab:
			first.grab_focus()
		return true
	var f := get_viewport().gui_get_focus_owner()
	if f is MenuRow and ((e is InputEventKey and e.keycode == KEY_R) or (e is InputEventJoypadButton and e.button_index == JOY_BUTTON_X)):
		f.back_to_normal()
		return true
	if f != null and f.has_meta("bind") and ((e is InputEventKey and e.keycode in [KEY_DELETE, KEY_BACKSPACE]) or (e is InputEventJoypadButton and e.button_index == JOY_BUTTON_Y)):
		var b: Array = f.get_meta("bind")
		MenuBinds.put(b[0], b[1], null)
		MenuKit.sound("toggle")
		_again()
		return true
	return false
