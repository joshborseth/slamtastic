class_name MenuPick
extends Button
## One of the large rows of the first page: a picture, a name, and what it is in a line. The picture rests a little quieter and is whole while the row has the focus.

var title: String
var line: String
var picture: Texture2D
## Which part of the picture's height is seen, 0 the top and 1 the bottom.
var high: float = 0.3
## What stands in the mint box at the end of the largest row.
var go: String = ""
var tall: float = 84.0
var _lit: float = 0.0

static func make(title_: String, line_: String, pic: String, press: Callable, tall_: float = 84.0, high_: float = 0.3, go_: String = "") -> MenuPick:
	var p := MenuPick.new()
	p.title = title_.to_upper()
	p.line = line_
	p.picture = MenuKit.pic(pic) if pic != "" else null
	p.high = high_
	p.go = go_
	p.tall = tall_
	p.name = title_.to_pascal_case()
	p.custom_minimum_size = Vector2(300, tall_)
	p.clip_contents = true
	for s: String in ["normal", "hover", "pressed", "focus", "disabled", "hover_pressed"]:
		p.add_theme_stylebox_override(s, StyleBoxEmpty.new())
	p.pressed.connect(func() -> void:
		MenuKit.sound("select")
		press.call())
	MenuKit.live(p)
	return p

func _process(dt: float) -> void:
	var to := 1.0 if has_focus() else 0.0
	if _lit != to:
		_lit = move_toward(_lit, to, dt * 9.0)
		queue_redraw()

func _draw() -> void:
	var on := has_focus()
	draw_style_box(MenuKit.box(UiKit.PANEL_SOLID), Rect2(Vector2.ZERO, size))
	var wide := size.x - (150.0 if go != "" else 0.0)
	if picture != null:
		var t := picture.get_size()
		var k := (1.0 + 0.04 * _lit) * wide / t.x
		var part := Vector2(wide, size.y) / k
		var from := Vector2((t.x - part.x) / 2.0, clampf((t.y - part.y) * high, 0.0, t.y - part.y))
		var v := lerpf(0.72, 1.0, _lit)
		draw_texture_rect_region(picture, Rect2(0, 0, wide, size.y), Rect2(from, part), Color(v, v, v))
		var dark := Color(0.04, 0.04, 0.047)
		draw_polygon(PackedVector2Array([Vector2.ZERO, Vector2(wide * 0.5, 0), Vector2(wide * 0.5, size.y), Vector2(0, size.y)]), PackedColorArray([Color(dark, 0.96), Color(dark, 0.7), Color(dark, 0.7), Color(dark, 0.96)]))
		draw_polygon(PackedVector2Array([Vector2(wide * 0.5, 0), Vector2(wide, 0), Vector2(wide, size.y), Vector2(wide * 0.5, size.y)]), PackedColorArray([Color(dark, 0.7), Color(dark, 0.05), Color(dark, 0.05), Color(dark, 0.7)]))
	# A row of words alone turns white, one with a picture gets a white frame and keeps its colours.
	var plain := picture == null
	if on and plain:
		draw_style_box(MenuKit.box(UiKit.INK), Rect2(Vector2.ZERO, size))
	var head := MenuKit.font(UiKit.FONT_HEAD)
	var text := MenuKit.font("res://ui/theme/fonts/text-500.woff2")
	var big := 58 if tall > 110.0 else (36 if tall > 70.0 else 28)
	var ink := MenuKit.ON_LIT if on and plain else UiKit.INK
	var high_ := head.get_ascent(big) * 0.72
	var all := high_ + (30.0 if line != "" else 0.0)
	var y := (size.y - all) / 2.0 + high_
	draw_string(head, Vector2(26, y), title, HORIZONTAL_ALIGNMENT_LEFT, -1, big, ink)
	if line != "":
		draw_string(text, Vector2(26, y + 28.0), line, HORIZONTAL_ALIGNMENT_LEFT, wide - 50.0, 19, UiKit.INK if on else UiKit.DIM)
	if go != "":
		var r := Rect2(wide, 0, size.x - wide, size.y)
		var b := MenuKit.box(UiKit.MINT)
		b.corner_radius_top_left = 0
		b.corner_radius_bottom_left = 0
		draw_style_box(b, r)
		var f := MenuKit.font("res://ui/theme/fonts/text-700.woff2")
		var words := go.to_upper().split(" ")
		for i in words.size():
			var w := f.get_string_size(words[i], HORIZONTAL_ALIGNMENT_LEFT, -1, 20).x
			draw_string(f, Vector2(r.get_center().x - w / 2.0, size.y / 2.0 + 7.0 + (i - (words.size() - 1) / 2.0) * 26.0), words[i], HORIZONTAL_ALIGNMENT_LEFT, -1, 20, Color("04130f"))
	elif not plain or on:
		var c := Vector2(size.x - 28.0, size.y / 2.0)
		draw_polyline(PackedVector2Array([c + Vector2(-7, -8), c + Vector2(1, 0), c + Vector2(-7, 8)]), Color(ink, 1.0 if on else 0.6), 2.5, true)
	var frame := MenuKit.box(Color.TRANSPARENT, UiKit.INK if on else UiKit.EDGE, 4 if on else 1)
	draw_style_box(frame, Rect2(Vector2.ZERO, size))
