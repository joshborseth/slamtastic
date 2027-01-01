class_name MenuRow
extends Control
## One line that can be set: its name on the left, what it is on the right. Left and right change it, pressing it goes to the next choice, and the mouse can take
## hold of the bar of a number. `spec` is an entry as in app/settings_list.gd: kind (number, flag, pick), label, from, to, step, as, options, default.

signal turned(to: Variant)

const TALL: float = 50.0
const HALF: float = 340.0

var spec: Dictionary
var value: Variant
## Nobody may change it here: it only says how things are.
var fixed: bool = false: set = _fix
## How much of the width belongs to the right side.
var half: float = HALF

var _dragging := false
var _before: Variant

static func make(spec_: Dictionary, value_: Variant, change: Callable, half_: float = HALF) -> MenuRow:
	var r := MenuRow.new()
	r.spec = spec_
	r.value = value_
	r.half = half_
	r.custom_minimum_size = Vector2(300, TALL)
	r.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	r.name = str(spec_.get("key", spec_.label)).replace("/", "_").replace(" ", "_")
	r.turned.connect(change)
	MenuKit.live(r)
	r.focus_entered.connect(r.queue_redraw)
	r.focus_exited.connect(r.queue_redraw)
	return r

func show_value(to: Variant) -> void:
	if not _dragging and (typeof(to) != typeof(value) or to != value):
		value = to
		queue_redraw()

func _fix(on: bool) -> void:
	fixed = on
	focus_mode = Control.FOCUS_NONE if on else Control.FOCUS_ALL
	queue_redraw()

func _set_to(to: Variant) -> void:
	if typeof(to) == typeof(value) and to == value:
		return
	value = to
	queue_redraw()
	turned.emit(to)

## One further in this direction. A number stops at its end, and choices go round when `round_` says so.
func step(by: int, round_: bool = false) -> void:
	if fixed:
		return
	var was: Variant = value
	match spec.kind:
		"number":
			_set_to(_snap(float(value) + by * spec.step))
		"flag":
			_set_to((by > 0) if not round_ else not value)
		"pick":
			var n: int = spec.options.size()
			var i := _which() + by
			_set_to(spec.options[posmod(i, n) if round_ else clampi(i, 0, n - 1)][1])
	MenuKit.sound("toggle" if was != value else "nope")

func back_to_normal() -> void:
	if not fixed and spec.has("default") and value != spec.default:
		_set_to(spec.default)
		MenuKit.sound("toggle")

func _which() -> int:
	for i: int in spec.options.size():
		if spec.options[i][1] == value:
			return i
	return 0

func _snap(v: float) -> float:
	return clampf(spec.from + snappedf(v - spec.from, spec.step), spec.from, spec.to)

func says() -> String:
	match spec.kind:
		"number": return spec.words.call(value) if spec.has("words") else SettingsList.words(spec.as, value)
		"flag": return "On" if value else "Off"
		"pick": return str(spec.options[_which()][0])
	return str(value)

func _gui_input(e: InputEvent) -> void:
	if fixed:
		return
	if e.is_action_pressed("ui_left", true):
		step(-1)
		accept_event()
	elif e.is_action_pressed("ui_right", true):
		step(1)
		accept_event()
	elif e.is_action_pressed("ui_accept"):
		if spec.kind != "number":
			step(1, true)
		accept_event()
	elif e is InputEventMouseButton and e.button_index == MOUSE_BUTTON_LEFT:
		if e.pressed and spec.kind == "number" and e.position.x > size.x - half:
			_dragging = true
			_drag(e.position.x)
		elif e.pressed and e.position.x < size.x - half:
			if spec.kind == "flag":
				step(1, true)
		elif e.pressed:
			# The left part of the right side goes back, the rest goes on.
			step(-1 if spec.kind == "pick" and e.position.x < size.x - half * 0.6 else 1, true)
		else:
			_dragging = false
		accept_event()
	elif e is InputEventMouseMotion and _dragging:
		_drag(e.position.x)
		accept_event()

func _bar() -> Rect2:
	return Rect2(size.x - half, size.y / 2.0 - 3.0, half - 130.0, 6.0)

func _drag(x: float) -> void:
	var b := _bar()
	_set_to(_snap(lerpf(spec.from, spec.to, clampf((x - b.position.x) / b.size.x, 0.0, 1.0))))

func _draw() -> void:
	var on := has_focus()
	var ink := MenuKit.ON_LIT if on else UiKit.INK
	var dim := MenuKit.ON_LIT_DIM if on else UiKit.DIM
	draw_style_box(MenuKit.box(UiKit.INK if on else Color(1, 1, 1, 0.055 if not fixed else 0.03)), Rect2(Vector2.ZERO, size))
	var f := MenuKit.font(UiKit.FONT_TEXT)
	var y := size.y / 2.0 + f.get_ascent(20) / 2.0 - f.get_descent(20) / 2.0
	draw_string(f, Vector2(18, y), spec.label, HORIZONTAL_ALIGNMENT_LEFT, size.x - half - 24.0, 20, ink)
	var said := says()
	var edge := size.x - 18.0
	match spec.kind:
		"number":
			var b := _bar()
			if not fixed:
				var k := inverse_lerp(float(spec.from), float(spec.to), float(value))
				draw_style_box(_pill(Color(0, 0, 0, 0.18) if on else Color(1, 1, 1, 0.16)), b)
				draw_style_box(_pill(ink if on else UiKit.MINT), Rect2(b.position, Vector2(maxf(b.size.x * k, 6.0), b.size.y)))
				draw_circle(b.position + Vector2(b.size.x * k, 3.0), 8.0, ink, true, -1.0, true)
			_right(f, said, edge, y, ink)
		"flag":
			var w := 50.0
			var r := Rect2(edge - w, size.y / 2.0 - 13.0, w, 26.0)
			if fixed:
				_right(f, said, edge, y, ink)
				return
			var track := MenuKit.box((UiKit.MINT if not on else MenuKit.ON_LIT) if value else Color(0.5, 0.5, 0.52, 0.45))
			track.set_corner_radius_all(13)
			draw_style_box(track, r)
			draw_circle(Vector2(r.end.x - 13.0 if value else r.position.x + 13.0, r.get_center().y), 9.0, (UiKit.MINT if on else Color("04130f")) if value else UiKit.INK, true, -1.0, true)
			_right(f, said, edge - w - 16.0, y, dim if not value else ink)
		"pick":
			if fixed:
				_right(f, said, edge, y, ink)
				return
			var left := size.x - half
			var i := _which()
			_chevron(Vector2(left + 6.0, size.y / 2.0), -1.0, dim if i > 0 else Color(dim, 0.35))
			_chevron(Vector2(edge, size.y / 2.0), 1.0, dim if i < spec.options.size() - 1 else Color(dim, 0.35))
			var c: Variant = spec.options[i][1]
			var wide := f.get_string_size(said, HORIZONTAL_ALIGNMENT_LEFT, -1, 20).x
			var mid := (left + edge) / 2.0
			if c is Color:
				draw_circle(Vector2(mid - wide / 2.0 - 8.0, size.y / 2.0), 9.0, c, true, -1.0, true)
				if on:
					draw_arc(Vector2(mid - wide / 2.0 - 8.0, size.y / 2.0), 9.5, 0, TAU, 32, MenuKit.ON_LIT, 1.5, true)
				mid += 10.0
			draw_string(f, Vector2(maxf(mid - wide / 2.0, left + 22.0), y), said, HORIZONTAL_ALIGNMENT_LEFT, edge - left - 44.0, 20, ink)

func _right(f: Font, text: String, edge: float, y: float, colour: Color) -> void:
	draw_string(f, Vector2(edge - f.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, 20).x, y), text, HORIZONTAL_ALIGNMENT_LEFT, -1, 20, colour)

func _pill(c: Color) -> StyleBoxFlat:
	var b := MenuKit.box(c)
	b.set_corner_radius_all(3)
	return b

func _chevron(p: Vector2, way: float, c: Color) -> void:
	draw_polyline(PackedVector2Array([p + Vector2(-7.0 * way, -7.0), p, p + Vector2(-7.0 * way, 7.0)]), c, 2.5, true)
