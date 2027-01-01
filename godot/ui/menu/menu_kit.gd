class_name MenuKit
extends RefCounted
## The small pieces every menu is put together from. The look itself is in ui/theme/slam_theme.tres.
##
## One thing at a time has the focus, and that one is white: whatever the mouse is over takes it, so mouse, keys and controller all move the same mark.

const PICS := "res://ui/menu/pics/"
const ON_LIT := Color("0a0a0b")
const ON_LIT_DIM := Color("505357")
## From the edge of the screen to whatever stands on it, on the 1920 by 1080 the menus are drawn for.
const GAP: float = 64.0
const ROUND: int = 6

## When the mouse was last moved. A page that appears under a resting mouse must not hand the focus to whatever happens to lie there.
static var moved: int = -1000

static func font(path: String) -> Font:
	return load(path)

static func pic(name: String) -> Texture2D:
	return load(PICS + name)

# ---- Sound: whoever makes it may not be there yet ----

static func sound(what: String) -> void:
	var s := _node("Sfx")
	if s != null and s.has_method("ui"):
		s.call("ui", what)

static func music(what: String) -> void:
	var s := _node("Sfx")
	if s != null and s.has_method("music"):
		s.call("music", what)

static func _node(name: String) -> Node:
	return (Engine.get_main_loop() as SceneTree).root.get_node_or_null(name)

static func setting(key: String, fallback: Variant = null) -> Variant:
	var s := _node("Settings")
	return s.call("value", key, fallback) if s != null else fallback

## The colour of a side as this player has it: 0 mine, 1 the other one.
static func side(theirs: int) -> Color:
	return setting("look/theirs", UiKit.THEIRS) if theirs else setting("look/ours", UiKit.OURS)

# ---- Words and boxes ----

static func words(text: String, kind: String = "", colour: Variant = null) -> Label:
	var l := Label.new()
	l.text = text
	l.theme_type_variation = kind
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	if colour != null:
		l.add_theme_color_override("font_color", colour)
	return l

## Words that go on in the next line. They need to be told how wide they may be.
static func prose(text: String, wide: float, kind: String = "Fine") -> Label:
	var l := words(text, kind)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.custom_minimum_size.x = wide
	return l

static func caps(text: String, colour: Variant = null) -> Label:
	return words(text.to_upper(), "Caps", colour)

## Words that are cut with three dots where the room ends.
static func cut(l: Label) -> Label:
	l.clip_text = true
	l.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	return l

static func col(gap: int = 10) -> VBoxContainer:
	var b := VBoxContainer.new()
	b.add_theme_constant_override("separation", gap)
	return b

static func row(gap: int = 10) -> HBoxContainer:
	var b := HBoxContainer.new()
	b.add_theme_constant_override("separation", gap)
	return b

static func space() -> Control:
	var c := Control.new()
	c.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	c.size_flags_vertical = Control.SIZE_EXPAND_FILL
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return c

static func slate(kind: String = "Slate") -> PanelContainer:
	var p := PanelContainer.new()
	p.theme_type_variation = kind
	return p

static func image(name: String, size: Vector2, colour: Color = Color.WHITE) -> TextureRect:
	var t := TextureRect.new()
	t.texture = pic(name)
	t.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	t.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	t.custom_minimum_size = size
	t.modulate = colour
	t.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return t

## Puts `c` somewhere on a page drawn for 1920 by 1080. `right` and `bottom` count from those edges, so that it holds on any shape of screen.
static func at(c: Control, left: float, top: float, size: Vector2 = Vector2.ZERO, right: bool = false, bottom: bool = false) -> Control:
	c.anchor_left = 1.0 if right else 0.0
	c.anchor_right = c.anchor_left
	c.anchor_top = 1.0 if bottom else 0.0
	c.anchor_bottom = c.anchor_top
	c.offset_left = -left - size.x if right else left
	c.offset_right = c.offset_left + size.x
	c.offset_top = -top - size.y if bottom else top
	c.offset_bottom = c.offset_top + size.y
	c.custom_minimum_size = size
	if right:
		c.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	if bottom:
		c.grow_vertical = Control.GROW_DIRECTION_BEGIN
	return c

static func fill(c: Control) -> Control:
	c.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	return c

static func box(colour: Color, edge: Color = Color.TRANSPARENT, line: int = 0) -> StyleBoxFlat:
	var b := StyleBoxFlat.new()
	b.bg_color = colour
	b.border_color = edge
	b.set_border_width_all(line)
	b.set_corner_radius_all(ROUND)
	return b

## Darkness that comes in from the edges, so that words can be read on a picture.
static func shade(from: Vector2, to: Vector2, dark: float, reach: float) -> TextureRect:
	var g := Gradient.new()
	g.set_color(0, Color(0.027, 0.027, 0.031, dark))
	g.set_color(1, Color(0.027, 0.027, 0.031, 0.0))
	g.set_offset(1, reach)
	var t := GradientTexture2D.new()
	t.gradient = g
	t.fill_from = from
	t.fill_to = to
	t.width = 128
	t.height = 128
	var r := TextureRect.new()
	r.texture = t
	r.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	r.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return fill(r)

static func backdrop(name: String, bright: float = 1.0) -> TextureRect:
	var t := TextureRect.new()
	t.texture = pic(name)
	t.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	t.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	t.modulate = Color(bright, bright, bright)
	t.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return fill(t)

# ---- Things to press ----

## Whatever can be chosen: the mouse gives it the focus, and the focus has a sound.
static func live(c: Control) -> Control:
	c.focus_mode = Control.FOCUS_ALL
	c.mouse_entered.connect(func() -> void:
		if Time.get_ticks_msec() - moved < 150 and c.focus_mode != Control.FOCUS_NONE and not c.has_focus() and not (c is BaseButton and c.disabled):
			c.grab_focus())
	c.focus_entered.connect(func() -> void: sound("hover"))
	return c

static func button(text: String, press: Callable, kind: String = "") -> Button:
	var b := Button.new()
	b.text = text.to_upper()
	b.theme_type_variation = kind
	b.pressed.connect(func() -> void:
		sound("select")
		press.call())
	live(b)
	return b

## A plain button can be told that it cannot be pressed now; then the focus passes over it.
static func able(b: Button, can: bool) -> void:
	if b.disabled == not can:
		return
	b.disabled = not can
	b.focus_mode = Control.FOCUS_ALL if can else Control.FOCUS_NONE

static func clear(c: Node) -> void:
	for k in c.get_children():
		c.remove_child(k)
		k.queue_free()
