class_name ClassCard
extends Button
## One of the three classes: its gun, what it is for in a line, and whether it can be had.

var gun: int
var chosen: bool = false
## Why it cannot be chosen: who of my team has the only one. Empty when it can.
var taken: String = ""
var _pic: Texture2D

static func make(gun_: int, press: Callable) -> ClassCard:
	var c := ClassCard.new()
	c.gun = gun_
	c.name = MenuText.gun(gun_)
	c.custom_minimum_size = Vector2(240, 226)
	c.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	c.clip_contents = true
	c.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	var path := MenuKit.PICS + "gun-%d.png" % gun_
	c._pic = load(path) if ResourceLoader.exists(path) else null
	for s: String in ["normal", "hover", "pressed", "focus", "disabled", "hover_pressed"]:
		c.add_theme_stylebox_override(s, StyleBoxEmpty.new())
	c.pressed.connect(func() -> void:
		if c.taken != "":
			MenuKit.sound("nope")
			return
		MenuKit.sound("select")
		press.call(c.gun))
	MenuKit.live(c)
	c.focus_entered.connect(c.queue_redraw)
	c.focus_exited.connect(c.queue_redraw)
	return c

func show_as(chosen_: bool, taken_: String) -> void:
	if chosen != chosen_ or taken != taken_:
		chosen = chosen_
		taken = taken_
		queue_redraw()

func _draw() -> void:
	var on := has_focus()
	var off := taken != ""
	var ink := MenuKit.ON_LIT if on else (UiKit.FAINT if off else UiKit.INK)
	var dim := MenuKit.ON_LIT_DIM if on else (UiKit.FAINT if off else UiKit.DIM)
	draw_style_box(MenuKit.box(UiKit.INK if on else Color(0.04, 0.04, 0.045, 0.9), UiKit.MINT if chosen else UiKit.EDGE, 3 if chosen else 1), Rect2(Vector2.ZERO, size))
	var head := MenuKit.font(UiKit.FONT_HEAD)
	var text := MenuKit.font("res://ui/theme/fonts/text-500.woff2")
	var bold := MenuKit.font(UiKit.FONT_TEXT)
	draw_string(head, Vector2(20, 46), MenuText.CLASSES[gun].gun.to_upper(), HORIZONTAL_ALIGNMENT_LEFT, -1, 36, ink)
	draw_string(bold, Vector2(20, 72), MenuText.CLASSES[gun].kind, HORIZONTAL_ALIGNMENT_LEFT, -1, 18, dim)
	# What it is for stands at the foot, and the gun has all the room between.
	var under: String = "%s has it" % taken if off else MenuText.CLASSES[gun].role
	var wide := size.x - 72.0
	var tall := text.get_multiline_string_size(under, HORIZONTAL_ALIGNMENT_LEFT, wide, 18, 2).y
	var foot := size.y - 14.0 - tall
	draw_multiline_string(text, Vector2(20, foot + text.get_ascent(18)), under, HORIZONTAL_ALIGNMENT_LEFT, wide, 18, 2, ink if on else dim)
	if _pic != null:
		var t := _pic.get_size()
		var room := Rect2(20, 84, size.x - 40.0, foot - 94.0)
		var s := t * minf(room.size.x / t.x, room.size.y / t.y)
		# The guns are dark and so is the card: a little more light than they were taken in, except on white.
		draw_texture_rect(_pic, Rect2(room.get_center() - s / 2.0, s), false, Color(1, 1, 1, 0.35) if off else (Color.WHITE if on else Color(1.45, 1.47, 1.5)))
	if chosen:
		# What is chosen has the mint sign, with the focus and without it.
		var c := Vector2(size.x - 22.0, size.y - 22.0)
		draw_circle(c, 13.0, UiKit.MINT, true, -1.0, true)
		draw_polyline(PackedVector2Array([c + Vector2(-6, 0), c + Vector2(-2, 5), c + Vector2(6, -5)]), Color("04130f"), 3.0, true)
