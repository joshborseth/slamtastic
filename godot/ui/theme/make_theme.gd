extends SceneTree
## Writes slam_theme.tres, the look called Black Ice, from the colours in ui/kit.gd:
##   godot --headless --path godot -s res://ui/theme/make_theme.gd
## The theme is never edited by hand: change this and run it again.
##
## Kinds of words (`theme_type_variation` of a Label): Giant, Title, Head, Name, Caps, Fine, Small, Mono, Digits.
## Kinds of boxes (of a PanelContainer or a Panel): Slate (see-through), Solid, Lit (white), Bare (nothing).
## Kinds of buttons: Button (dark, white with black letters once it is chosen), Go (mint, the one thing to press), Plain (words with a line under them).

const FONTS := "res://ui/theme/fonts/"
const ON_LIT := Color("0a0a0b")
const ON_MINT := Color("04130f")
const ROUND := 6

var t := Theme.new()

func _init() -> void:
	t.default_font = font("text-500")
	t.default_font_size = 20
	words("Label", "text-500", 20, UiKit.INK)
	for row: Array in [
		["Giant", "slam-800", 150, UiKit.INK], ["Title", "slam-800", 64, UiKit.INK], ["Head", "slam-800", 34, UiKit.INK], ["Name", "text-700", 23, UiKit.INK],
		["Caps", "text-600", 16, UiKit.DIM], ["Fine", "text-500", 19, UiKit.DIM], ["Small", "text-500", 17, UiKit.DIM], ["Mono", "mono-500", 15, UiKit.FAINT], ["Digits", "digits-800", 40, UiKit.INK],
	]:
		t.set_type_variation(row[0], "Label")
		words(row[0], row[1], row[2], row[3])
	# Small print in capitals needs air between its letters.
	var airy := FontVariation.new()
	airy.base_font = font("text-600")
	airy.spacing_glyph = 2
	t.set_font("font", "Caps", airy)
	t.set_constant("line_spacing", "Title", -8)
	t.set_constant("line_spacing", "Giant", -20)

	boxes()
	buttons(airy)
	fields()
	bars()
	var err := ResourceSaver.save(t, UiKit.THEME)
	print("theme: ", UiKit.THEME, " err ", err)
	quit(0 if err == OK else 1)

func font(name: String) -> Font:
	return load(FONTS + name + ".woff2")

func words(kind: String, face: String, size: int, colour: Color) -> void:
	t.set_font("font", kind, font(face))
	t.set_font_size("font_size", kind, size)
	t.set_color("font_color", kind, colour)

func box(fill: Color, edge: Color = Color.TRANSPARENT, line: int = 0, x: float = 24.0, y: float = 20.0) -> StyleBoxFlat:
	var b := StyleBoxFlat.new()
	b.bg_color = fill
	b.border_color = edge
	b.set_border_width_all(line)
	b.set_corner_radius_all(ROUND)
	b.content_margin_left = x
	b.content_margin_right = x
	b.content_margin_top = y
	b.content_margin_bottom = y
	return b

func boxes() -> void:
	for kind: String in ["PanelContainer", "Panel"]:
		t.set_stylebox("panel", kind, box(UiKit.PANEL, UiKit.EDGE, 1))
	for row: Array in [["Slate", box(UiKit.PANEL, UiKit.EDGE, 1)], ["Solid", box(UiKit.PANEL_SOLID, UiKit.EDGE, 1)], ["Lit", box(UiKit.INK)], ["Bare", StyleBoxEmpty.new()]]:
		t.set_type_variation(row[0], "PanelContainer")
		t.set_stylebox("panel", row[0], row[1])

func buttons(airy: Font) -> void:
	t.set_font("font", "Button", airy)
	t.set_font_size("font_size", "Button", 20)
	var rest := box(Color(0.133, 0.133, 0.149, 0.88), UiKit.EDGE, 1, 26, 12)
	var lit := box(UiKit.INK, UiKit.INK, 1, 26, 12)
	for kind: String in ["Button", "OptionButton", "MenuButton"]:
		t.set_stylebox("normal", kind, rest)
		for s: String in ["hover", "focus", "pressed", "hover_pressed"]:
			t.set_stylebox(s, kind, lit)
		t.set_stylebox("disabled", kind, box(Color(0.1, 0.1, 0.11, 0.6), Color(1, 1, 1, 0.07), 1, 26, 12))
		t.set_color("font_color", kind, UiKit.INK)
		for s: String in ["font_hover_color", "font_focus_color", "font_pressed_color", "font_hover_pressed_color"]:
			t.set_color(s, kind, ON_LIT)
		t.set_color("font_disabled_color", kind, Color(UiKit.FAINT, 0.7))
	t.set_type_variation("Go", "Button")
	t.set_font("font", "Go", font("slam-800"))
	t.set_font_size("font_size", "Go", 38)
	t.set_stylebox("normal", "Go", box(UiKit.MINT, UiKit.MINT, 1, 40, 14))
	# White as everything chosen is, with the mint still around it.
	var ring := box(UiKit.INK, UiKit.MINT, 5, 40, 14)
	for s: String in ["hover", "focus", "pressed", "hover_pressed"]:
		t.set_stylebox(s, "Go", ring)
	t.set_stylebox("disabled", "Go", box(Color(0.1, 0.1, 0.11, 0.8), UiKit.EDGE, 1, 40, 14))
	t.set_color("font_color", "Go", ON_MINT)
	t.set_type_variation("Plain", "Button")
	t.set_font("font", "Plain", font("text-600"))
	t.set_stylebox("normal", "Plain", line_under(UiKit.EDGE, 1))
	for s: String in ["hover", "focus", "pressed", "hover_pressed"]:
		t.set_stylebox(s, "Plain", box(UiKit.INK, UiKit.INK, 0, 10, 6))
	t.set_color("font_color", "Plain", UiKit.DIM)

func line_under(colour: Color, width: int) -> StyleBoxFlat:
	var b := box(Color.TRANSPARENT, colour, 0, 10, 6)
	b.border_width_bottom = width
	b.set_corner_radius_all(0)
	return b

func fields() -> void:
	t.set_font("font", "LineEdit", font("text-600"))
	t.set_font_size("font_size", "LineEdit", 23)
	t.set_color("font_color", "LineEdit", UiKit.INK)
	t.set_color("font_placeholder_color", "LineEdit", UiKit.FAINT)
	t.set_color("caret_color", "LineEdit", UiKit.MINT)
	t.set_color("selection_color", "LineEdit", Color(UiKit.MINT, 0.35))
	t.set_stylebox("normal", "LineEdit", box(Color(0, 0, 0, 0.55), UiKit.EDGE, 1, 18, 12))
	# The focus is drawn over the field, so it is only a frame: one goes on reading what one types.
	t.set_stylebox("focus", "LineEdit", box(Color.TRANSPARENT, UiKit.INK, 3, 18, 12))
	t.set_stylebox("read_only", "LineEdit", box(Color(0, 0, 0, 0.3), Color(1, 1, 1, 0.07), 1, 18, 12))
	t.set_font("normal_font", "RichTextLabel", font("text-500"))
	t.set_font("bold_font", "RichTextLabel", font("text-700"))
	t.set_font_size("normal_font_size", "RichTextLabel", 20)
	t.set_font_size("bold_font_size", "RichTextLabel", 20)
	t.set_color("default_color", "RichTextLabel", UiKit.INK)
	t.set_stylebox("focus", "RichTextLabel", box(Color.TRANSPARENT, UiKit.INK, 3))
	t.set_stylebox("normal", "RichTextLabel", StyleBoxEmpty.new())

func bars() -> void:
	for kind: String in ["VScrollBar", "HScrollBar"]:
		t.set_stylebox("scroll", kind, box(Color(1, 1, 1, 0.05), Color.TRANSPARENT, 0, 4, 4))
		t.set_stylebox("grabber", kind, box(Color(1, 1, 1, 0.3), Color.TRANSPARENT, 0, 4, 4))
		t.set_stylebox("grabber_highlight", kind, box(UiKit.INK, Color.TRANSPARENT, 0, 4, 4))
		t.set_stylebox("grabber_pressed", kind, box(UiKit.MINT, Color.TRANSPARENT, 0, 4, 4))
	t.set_stylebox("panel", "ScrollContainer", StyleBoxEmpty.new())
	t.set_stylebox("focus", "ScrollContainer", StyleBoxEmpty.new())
	var groove := box(Color(1, 1, 1, 0.12), Color.TRANSPARENT, 0, 0, 0)
	var fill := box(UiKit.MINT, Color.TRANSPARENT, 0, 0, 0)
	groove.set_corner_radius_all(3)
	fill.set_corner_radius_all(3)
	t.set_stylebox("background", "ProgressBar", groove)
	t.set_stylebox("fill", "ProgressBar", fill)
	t.set_constant("separation", "VBoxContainer", 10)
	t.set_constant("separation", "HBoxContainer", 10)
