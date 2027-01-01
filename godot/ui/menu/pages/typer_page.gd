extends MenuPage
## Letters on the screen, for whoever has only a controller. args: title, text, most, kind ("address" begins with digits), done(text).

const ROWS: Array[String] = ["1234567890", "qwertyuiop", "asdfghjkl-", "zxcvbnm.:_"]

var _text: String
var _shown: Label
var _keys: Array[Button] = []
var _large: bool = false

func _init() -> void:
	over = true

func hints() -> Array:
	if not app.pad:
		return [["accept", "Select"], ["cancel", "Cancel"]]
	return [["accept", "Select"], ["reset", "Delete"], ["clear", "Space"], ["start", "Done"], ["cancel", "Cancel"]]

func build() -> void:
	dim(0.8)
	_text = str(args.get("text", ""))
	_large = args.get("kind", "") == "" and _text == ""
	var p := MenuKit.slate("Solid")
	p.set_anchors_and_offsets_preset(PRESET_CENTER)
	p.grow_horizontal = GROW_DIRECTION_BOTH
	p.grow_vertical = GROW_DIRECTION_BOTH
	var v := MenuKit.col(14)
	v.add_child(MenuKit.caps(args.title, UiKit.INK))
	_shown = MenuKit.words("", "Head")
	_shown.custom_minimum_size = Vector2(0, 52)
	_shown.clip_text = true
	_shown.add_theme_font_override("font", MenuKit.font("res://ui/theme/fonts/text-700.woff2"))
	v.add_child(_shown)
	var g := GridContainer.new()
	g.columns = 10
	g.add_theme_constant_override("h_separation", 6)
	g.add_theme_constant_override("v_separation", 6)
	for line in ROWS:
		for c in line:
			var b := MenuKit.button("", func() -> void: pass)
			b.text = c
			b.set_meta("c", c)
			b.pressed.connect(func() -> void: _add(b.text))
			b.custom_minimum_size = Vector2(78, 66)
			g.add_child(b)
			_keys.append(b)
			if first == null:
				first = b
	v.add_child(g)
	var r := MenuKit.row(6)
	for what: Array in [["Shift", _shift], ["Space", _add.bind(" ")], ["Delete", _less], ["Cancel", app.back], ["Done", _done]]:
		var b := MenuKit.button(what[0], what[1])
		b.size_flags_horizontal = SIZE_EXPAND_FILL
		r.add_child(b)
	v.add_child(r)
	p.add_child(v)
	add_child(p)
	foot()
	_show()

func _add(c: String) -> void:
	if _text.length() < int(args.get("most", 64)):
		_text += c
		# After the first letter of a name come small ones.
		if _large and args.get("kind", "") == "":
			_large = false
	_show()

func _less() -> void:
	_text = _text.left(-1)
	_show()

func _shift() -> void:
	_large = not _large
	_show()

func _done() -> void:
	var done: Callable = args.done
	app.back()
	done.call(_text)

func _show() -> void:
	_shown.text = _text + "|"
	for b in _keys:
		var c: String = b.get_meta("c")
		b.text = c.to_upper() if _large else c

func key(e: InputEvent) -> bool:
	if e is InputEventJoypadButton:
		match e.button_index:
			JOY_BUTTON_X: _less()
			JOY_BUTTON_Y: _add(" ")
			JOY_BUTTON_START: _done()
			_: return false
		return true
	# Whoever has a keyboard after all may use it.
	if e is InputEventKey and e.keycode == KEY_BACKSPACE:
		_less()
		return true
	if e is InputEventKey and e.unicode > 32 and not e.ctrl_pressed:
		_add(char(e.unicode))
		return true
	return false
