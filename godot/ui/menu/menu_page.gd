class_name MenuPage
extends Control
## One screen. The flow (app/app.gd) makes it, calls `build` once, then `refresh` whenever the lobby or a setting has changed.
## A page that is `over` another one leaves that one visible behind it, but out of reach.

var app: Node
## What it was opened with.
var args: Dictionary = {}
var over: bool = false
## What has the focus when the page opens, and what had it when something was laid over it.
var first: Control
var last: Control

var _hints: HBoxContainer

func build() -> void:
	pass

func refresh() -> void:
	pass

## Escape, or B.
func back() -> void:
	app.back()

## A key the page knows itself, before the focus sees it. True when it was used.
func key(_e: InputEvent) -> bool:
	return false

## [what is pressed, what it does], for the line at the bottom: "accept", "cancel", "tabs", "reset", or any word as it stands.
func hints() -> Array:
	return [["accept", "Select"], ["cancel", "Back"]]

## Whoever has the focus now says what a press of Enter would do here.
func take_focus() -> void:
	var c := last if last != null and is_instance_valid(last) and last.is_visible_in_tree() and last.focus_mode != FOCUS_NONE else first
	if c == null or not c.is_visible_in_tree() or c.focus_mode == FOCUS_NONE:
		c = find_next_valid_focus()
	if c != null:
		c.grab_focus()

## Out of reach while something lies over it.
func cover(on: bool, whole: bool) -> void:
	focus_behavior_recursive = FOCUS_BEHAVIOR_DISABLED if on else FOCUS_BEHAVIOR_INHERITED
	mouse_behavior_recursive = MOUSE_BEHAVIOR_DISABLED if on else MOUSE_BEHAVIOR_INHERITED
	visible = not (on and whole)
	if _hints != null:
		_hints.visible = not on

# ---- What most pages have ----

## The darkness behind a page that lies over a match or over another page.
func dim(how: float = 0.78) -> Control:
	var r := ColorRect.new()
	r.color = Color(UiKit.NIGHT, how)
	r.mouse_filter = MOUSE_FILTER_STOP
	add_child(MenuKit.fill(r))
	return r

func picture(name: String, bright: float = 1.0) -> void:
	var night := ColorRect.new()
	night.color = UiKit.NIGHT
	add_child(MenuKit.fill(night))
	add_child(MenuKit.backdrop(name, bright))
	add_child(MenuKit.shade(Vector2(0, 0), Vector2(0, 1), 0.85, 0.3))
	add_child(MenuKit.shade(Vector2(0, 1), Vector2(0, 0), 0.92, 0.34))

## The name of the page at the top left, with a line under it.
func heading(title: String, right: Control = null) -> void:
	var r := MenuKit.row(20)
	var t := MenuKit.words(title.to_upper(), "Title")
	t.add_theme_font_size_override("font_size", 52)
	r.add_child(t)
	r.add_child(MenuKit.space())
	if right != null:
		right.size_flags_vertical = SIZE_SHRINK_CENTER
		r.add_child(right)
	r.set_anchors_and_offsets_preset(PRESET_TOP_WIDE)
	r.offset_left = MenuKit.GAP
	r.offset_right = -MenuKit.GAP
	r.offset_top = 22
	r.offset_bottom = 92
	add_child(r)
	rule(100)

func rule(y: float) -> void:
	var l := ColorRect.new()
	l.color = Color(1, 1, 1, 0.16)
	l.mouse_filter = MOUSE_FILTER_IGNORE
	l.set_anchors_and_offsets_preset(PRESET_TOP_WIDE)
	l.offset_left = MenuKit.GAP
	l.offset_right = -MenuKit.GAP
	l.offset_top = y
	l.offset_bottom = y + 1
	add_child(l)

## The room between the heading and the hints.
func body(top: float = 128.0, bottom: float = 92.0) -> Control:
	var c := Control.new()
	c.mouse_filter = MOUSE_FILTER_IGNORE
	MenuKit.fill(c)
	c.offset_left = MenuKit.GAP
	c.offset_right = -MenuKit.GAP
	c.offset_top = top
	c.offset_bottom = -bottom
	add_child(c)
	return c

## The line at the bottom: what the keys do here.
func foot() -> void:
	_hints = MenuKit.row(30)
	_hints.set_anchors_and_offsets_preset(PRESET_BOTTOM_WIDE)
	_hints.offset_left = MenuKit.GAP
	_hints.offset_right = -MenuKit.GAP
	_hints.offset_top = -66
	_hints.offset_bottom = -30
	_hints.mouse_filter = MOUSE_FILTER_IGNORE
	add_child(_hints)
	show_hints()

func show_hints() -> void:
	if _hints == null:
		return
	MenuKit.clear(_hints)
	for h: Array in hints():
		var r := MenuKit.row(9)
		for cap in _caps(h[0]):
			var p := PanelContainer.new()
			var b := MenuKit.box(Color(1, 1, 1, 0.12), Color(1, 1, 1, 0.34), 1)
			b.content_margin_left = 9
			b.content_margin_right = 9
			b.content_margin_top = 2
			b.content_margin_bottom = 2
			p.add_theme_stylebox_override("panel", b)
			p.size_flags_vertical = SIZE_SHRINK_CENTER
			var w := MenuKit.words(cap, "Caps", UiKit.INK)
			w.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
			w.custom_minimum_size.x = 16
			p.add_child(w)
			p.mouse_filter = MOUSE_FILTER_IGNORE
			r.add_child(p)
		r.add_child(MenuKit.words(h[1], "Small"))
		r.mouse_filter = MOUSE_FILTER_IGNORE
		_hints.add_child(r)

func _caps(what: String) -> PackedStringArray:
	var ps: bool = app.pad and MenuPads.sony()
	match what:
		"accept": return ["ENTER"] if not app.pad else ["✕" if ps else "A"]
		"cancel": return ["ESC"] if not app.pad else ["◯" if ps else "B"]
		"tabs": return ["Q", "E"] if not app.pad else (["L1", "R1"] if ps else ["LB", "RB"])
		"reset": return ["R"] if not app.pad else ["□" if ps else "X"]
		"clear": return ["DEL"] if not app.pad else ["△" if ps else "Y"]
		"read": return ["PGDN"] if not app.pad else ["R" if ps else "RS"]
		"start": return ["F5"] if not app.pad else (["OPTIONS"] if ps else ["MENU"])
	return [what]
