class_name MenuField
extends LineEdit
## A line to write in. One starts to write by writing, and with a controller on letters on the screen (pages/typer_page.gd).

signal done(text: String)

var title: String
var app: Node
## Letters the typer shows first: "" for a name, "address" for an address.
var kind: String = ""

static func make(app_: Node, title_: String, text_: String, hint: String, most: int, done_: Callable, kind_: String = "") -> MenuField:
	var f := MenuField.new()
	f.app = app_
	f.title = title_
	f.text = text_
	f.kind = kind_
	f.placeholder_text = hint
	f.max_length = most
	f.caret_blink = true
	f.select_all_on_focus = false
	f.context_menu_enabled = false
	f.done.connect(done_)
	f.text_submitted.connect(func(t: String) -> void: f.done.emit(t))
	MenuKit.live(f)
	return f

func _gui_input(e: InputEvent) -> void:
	if MenuPads.of_pad(e) and e.is_action_pressed("ui_accept"):
		accept_event()
		unedit()
		app.show_page("typer", { "title": title, "text": text, "most": max_length, "kind": kind, "done": func(t: String) -> void:
			text = t
			text_changed.emit(t)
			done.emit(t) })
	elif e is InputEventKey and e.pressed and not is_editing() and e.unicode > 32 and not e.ctrl_pressed and not e.alt_pressed:
		edit()
		caret_column = text.length()
