class_name ChatLines
extends VBoxContainer
## The chat during a match: the last few lines above the place where one writes, each for a few seconds, and all of them while one writes.
## It stands over the health and clear of the middle, and never takes the mouse.

const MOST: int = 6
const WIDE: float = 620.0
## Seconds a line can be read, and then takes to go.
const STAYS: float = 7.0
const GOES: float = 0.6

## Somebody writes: everything stays.
var writing: bool = false

func _init() -> void:
	name = "ChatLines"
	mouse_filter = MOUSE_FILTER_IGNORE
	alignment = ALIGNMENT_END
	add_theme_constant_override("separation", 2)
	MenuKit.at(self, MenuKit.GAP, 276, Vector2(WIDE, 0), false, true)

func clear() -> void:
	MenuKit.clear(self)

## `who` is empty when the server says it.
func say(who: String, text: String, colour: Color) -> void:
	var l := RichTextLabel.new()
	l.bbcode_enabled = false
	l.fit_content = true
	l.scroll_active = false
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.custom_minimum_size.x = WIDE
	l.mouse_filter = MOUSE_FILTER_IGNORE
	for s: String in ["normal_font_size", "bold_font_size"]:
		l.add_theme_font_size_override(s, 20)
	l.add_theme_constant_override("outline_size", 6)
	l.add_theme_color_override("font_outline_color", Color(UiKit.NIGHT, 0.85))
	if who != "":
		l.push_bold()
		l.push_color(colour)
		l.add_text(who + "  ")
		l.pop()
		l.pop()
	l.push_color(UiKit.INK if who != "" else UiKit.DIM)
	l.add_text(text)
	l.pop()
	l.set_meta("age", 0.0)
	add_child(l)
	while get_child_count() > MOST:
		var old := get_child(0)
		remove_child(old)
		old.queue_free()

func _process(dt: float) -> void:
	for l: Control in get_children():
		var age: float = l.get_meta("age") + dt
		l.set_meta("age", age)
		l.modulate.a = 1.0 if writing else clampf(1.0 - (age - STAYS) / GOES, 0.0, 1.0)
