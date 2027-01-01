extends MenuPage
## Who made what is in the game, and under which licence. The licences ask for this page. The text is CREDITS.md, brought here by tools/godot/menu_files.ts;
## Godot tells its own licence and those of the libraries in it.

var _text: RichTextLabel
var _tabs: Array[Button] = []
var _pages: Array = []
var _on: int = -1

func hints() -> Array:
	return [["tabs", "Tab"], ["read", "Read on"], ["cancel", "Back"]]

func build() -> void:
	picture("foundry.webp", 0.3)
	heading("Credits")
	_pages = MenuCredits.pages()
	var two := MenuKit.row(40)
	body(128).add_child(MenuKit.fill(two))
	var list := MenuKit.col(6)
	list.custom_minimum_size.x = 340
	for i in _pages.size():
		var b := MenuKit.button(_pages[i][0], func() -> void: pass)
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
		b.focus_entered.connect(_open.bind(i))
		list.add_child(b)
		_tabs.append(b)
	two.add_child(list)
	var p := MenuKit.slate()
	p.size_flags_horizontal = SIZE_EXPAND_FILL
	_text = RichTextLabel.new()
	_text.bbcode_enabled = true
	_text.focus_mode = FOCUS_ALL
	_text.selection_enabled = true
	_text.meta_clicked.connect(func(to: Variant) -> void:
		if str(to).begins_with("https://"):
			OS.shell_open(str(to)))
	p.add_child(_text)
	two.add_child(p)
	foot()
	first = _tabs[0]
	_open(0)

func _open(i: int) -> void:
	if i == _on:
		return
	_on = i
	_text.text = _pages[i][1]
	_text.scroll_to_line(0)
	for k in _tabs.size():
		var line := MenuKit.box(Color(1, 1, 1, 0.1) if k == i else Color(0.133, 0.133, 0.149, 0.6), UiKit.MINT)
		line.border_width_left = 4 if k == i else 0
		line.content_margin_left = 22
		line.content_margin_top = 12
		line.content_margin_bottom = 12
		_tabs[k].add_theme_stylebox_override("normal", line)

func _process(dt: float) -> void:
	# With a controller the right stick reads on.
	for d in Input.get_connected_joypads():
		var y := Input.get_joy_axis(d, JOY_AXIS_RIGHT_Y)
		if absf(y) > 0.2:
			_text.get_v_scroll_bar().value += y * dt * 1400.0

func key(e: InputEvent) -> bool:
	var by := 0
	if e is InputEventKey:
		by = -1 if e.keycode == KEY_Q else (1 if e.keycode == KEY_E else 0)
		if e.keycode in [KEY_PAGEUP, KEY_PAGEDOWN]:
			_text.get_v_scroll_bar().value += _text.size.y * (0.85 if e.keycode == KEY_PAGEDOWN else -0.85)
			return true
		if _text.has_focus() and e.keycode in [KEY_UP, KEY_DOWN]:
			_text.get_v_scroll_bar().value += 60.0 if e.keycode == KEY_DOWN else -60.0
			return true
	elif e is InputEventJoypadButton:
		by = -1 if e.button_index == JOY_BUTTON_LEFT_SHOULDER else (1 if e.button_index == JOY_BUTTON_RIGHT_SHOULDER else 0)
	if by == 0:
		return false
	_tabs[posmod(_on + by, _tabs.size())].grab_focus()
	return true
