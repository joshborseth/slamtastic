extends MenuPage
## Waits for the key that is to do something. args: action, slot (0 and 1 for keys and mouse, 2 for the controller), done.
## Escape, and Menu on a controller, always open the menu and are never given away. Here they call it off.

const LONG: float = 8.0

var _left: float = LONG
var _said: Label
var _armed: bool = false

func _init() -> void:
	over = true

func hints() -> Array:
	return []

func build() -> void:
	dim(0.8)
	var p := MenuKit.slate("Solid")
	p.set_anchors_and_offsets_preset(PRESET_CENTER)
	p.grow_horizontal = GROW_DIRECTION_BOTH
	p.grow_vertical = GROW_DIRECTION_BOTH
	var v := MenuKit.col(10)
	v.custom_minimum_size.x = 560
	v.add_child(MenuKit.caps(MenuBinds.label(args.action)))
	v.add_child(MenuKit.words("PRESS A BUTTON" if args.slot == 2 else "PRESS A KEY", "Title"))
	_said = MenuKit.words("", "Fine")
	v.add_child(_said)
	p.add_child(v)
	add_child(p)
	focus_mode = FOCUS_ALL
	first = self
	await get_tree().process_frame
	_armed = true

func _process(dt: float) -> void:
	_left -= dt
	_said.text = ("The controller, not the keyboard. " if args.slot == 2 else "") + "%s keeps what it was. %d s" % ["Menu" if args.slot == 2 and app.pad else "Escape", ceili(_left)]
	if _left <= 0.0:
		app.back()

func key(e: InputEvent) -> bool:
	# The press that opened this page is not the answer to it.
	if not _armed or e is InputEventAction:
		return true
	if (e is InputEventKey and e.physical_keycode == KEY_ESCAPE) or (e is InputEventJoypadButton and e.button_index == JOY_BUTTON_START):
		app.back()
		return true
	var fits: bool = (e is InputEventJoypadButton or (e is InputEventJoypadMotion and absf(e.axis_value) > 0.6)) if args.slot == 2 else ((e is InputEventKey and not e.echo) or e is InputEventMouseButton)
	if not fits:
		return true
	MenuBinds.put(args.action, args.slot, MenuBinds.plain(e))
	MenuKit.sound("select")
	app.back()
	args.done.call()
	return true
