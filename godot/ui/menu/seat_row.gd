class_name SeatRow
extends Button
## One seat of a side: who sits there, with which gun, and whether they are ready. Only the host can press one.

var person: Dictionary = {}
var mine: bool = false
var colour: Color = UiKit.OURS
## What stands on a seat nobody has.
var empty: String = "Open"
## On the right side of the screen everything stands the other way round.
var flipped: bool = false
## Whether being ready means something here. On the loading screen it does not.
var with_ready: bool = true

static func make(press: Callable) -> SeatRow:
	var s := SeatRow.new()
	s.custom_minimum_size = Vector2(300, 72)
	s.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	for b: String in ["normal", "hover", "pressed", "focus", "disabled", "hover_pressed"]:
		s.add_theme_stylebox_override(b, StyleBoxEmpty.new())
	if press.is_valid():
		s.pressed.connect(func() -> void:
			MenuKit.sound("open")
			press.call(s))
		MenuKit.live(s)
	else:
		s.mouse_filter = Control.MOUSE_FILTER_IGNORE
	s.focus_mode = Control.FOCUS_NONE
	s.focus_entered.connect(s.queue_redraw)
	s.focus_exited.connect(s.queue_redraw)
	return s

func show_person(p: Dictionary, mine_: bool, colour_: Color) -> void:
	person = p.duplicate()
	mine = mine_
	colour = colour_
	queue_redraw()

func _draw() -> void:
	var on := has_focus()
	var r := Rect2(Vector2.ZERO, size)
	var text := MenuKit.font("res://ui/theme/fonts/text-500.woff2")
	var bold := MenuKit.font("res://ui/theme/fonts/text-700.woff2")
	if person.is_empty():
		draw_style_box(MenuKit.box(Color(0.03, 0.03, 0.035, 0.55), Color(1, 1, 1, 0.1), 1), r)
		var w := text.get_string_size(empty, HORIZONTAL_ALIGNMENT_LEFT, -1, 19).x
		draw_string(text, Vector2((size.x - w) / 2.0, size.y / 2.0 + 7.0), empty, HORIZONTAL_ALIGNMENT_LEFT, -1, 19, UiKit.FAINT)
		return
	var ink := MenuKit.ON_LIT if on else UiKit.INK
	var dim := MenuKit.ON_LIT_DIM if on else UiKit.DIM
	draw_style_box(MenuKit.box(UiKit.INK if on else (Color("242427") if mine else UiKit.PANEL_SOLID), Color(1, 1, 1, 0.32 if mine else 0.1), 1), r)
	var bar := MenuKit.box(colour)
	draw_style_box(bar, Rect2(size.x - 6.0 if flipped else 0.0, 0, 6, size.y))
	var ready_: bool = person.get("ready", false) and with_ready
	var note: String = "%s%s" % ["Bot, " if person.get("bot", false) else ("Host, " if person.get("host", false) else ""), MenuText.gun(int(person.get("gun", 0)))]
	var name_: String = str(person.get("name", ""))
	var room := size.x - 110.0
	var x := 22.0
	if flipped:
		x = size.x - 22.0 - minf(room, bold.get_string_size(name_, HORIZONTAL_ALIGNMENT_LEFT, -1, 24).x)
	_cut(bold, Vector2(x, 32), name_, room, 24, ink)
	draw_string(text, Vector2(22.0 if not flipped else size.x - 22.0 - text.get_string_size(note, HORIZONTAL_ALIGNMENT_LEFT, -1, 18).x, 57), note, HORIZONTAL_ALIGNMENT_LEFT, room, 18, dim)
	var edge := 30.0 if flipped else size.x - 30.0
	if ready_:
		var c := Vector2(edge, size.y / 2.0)
		draw_circle(c, 14.0, UiKit.MINT, true, -1.0, true)
		draw_polyline(PackedVector2Array([c + Vector2(-6, 0), c + Vector2(-2, 5), c + Vector2(6, -5)]), Color("04130f"), 3.0, true)
	elif with_ready and not person.get("bot", false) and not person.get("host", false):
		draw_arc(Vector2(edge, size.y / 2.0), 13.0, 0, TAU, 32, Color(dim, 0.6), 2.0, true)

func _cut(f: Font, at: Vector2, t: String, room: float, big: int, c: Color) -> void:
	var s := t
	while s.length() > 1 and f.get_string_size(s + ("…" if s != t else ""), HORIZONTAL_ALIGNMENT_LEFT, -1, big).x > room:
		s = s.left(-1)
	draw_string(f, at, s + ("…" if s != t else ""), HORIZONTAL_ALIGNMENT_LEFT, -1, big, c)
