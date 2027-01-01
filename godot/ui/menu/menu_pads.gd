class_name MenuPads
extends RefCounted
## What the menus know of controllers and keys: their names, and a direction that is held and so goes on.

const AFTER: float = 0.36
const EACH: float = 0.085
const _WAYS: Dictionary = { "ui_left": [JOY_BUTTON_DPAD_LEFT, JOY_AXIS_LEFT_X, -1.0], "ui_right": [JOY_BUTTON_DPAD_RIGHT, JOY_AXIS_LEFT_X, 1.0], "ui_up": [JOY_BUTTON_DPAD_UP, JOY_AXIS_LEFT_Y, -1.0], "ui_down": [JOY_BUTTON_DPAD_DOWN, JOY_AXIS_LEFT_Y, 1.0] }
const _BUTTONS: PackedStringArray = ["A", "B", "X", "Y", "View", "Guide", "Menu", "LS", "RS", "LB", "RB", "D-pad up", "D-pad down", "D-pad left", "D-pad right", "Share", "P1", "P2", "P3", "P4", "Touchpad"]
const _SONY: PackedStringArray = ["Cross", "Circle", "Square", "Triangle", "Create", "PS", "Options", "L3", "R3", "L1", "R1", "D-pad up", "D-pad down", "D-pad left", "D-pad right", "Mute", "P1", "P2", "P3", "P4", "Touchpad"]
const _MOUSE: Dictionary = { MOUSE_BUTTON_LEFT: "Mouse left", MOUSE_BUTTON_RIGHT: "Mouse right", MOUSE_BUTTON_MIDDLE: "Mouse middle", MOUSE_BUTTON_XBUTTON1: "Mouse 4", MOUSE_BUTTON_XBUTTON2: "Mouse 5", MOUSE_BUTTON_WHEEL_UP: "Wheel up", MOUSE_BUTTON_WHEEL_DOWN: "Wheel down" }

var _way: String = ""
var _left: float = 0.0

static func sony() -> bool:
	for d in Input.get_connected_joypads():
		var n := Input.get_joy_name(d).to_lower()
		return n.contains("ps4") or n.contains("ps5") or n.contains("dualsense") or n.contains("dualshock") or n.contains("sony") or n == "wireless controller"
	return false

## Godot sends a direction of a controller once. Held, it is to go on like a key. Returns the action to send again, or "".
func held(dt: float) -> String:
	var now := ""
	for d in Input.get_connected_joypads():
		for w: String in _WAYS:
			if Input.is_joy_button_pressed(d, _WAYS[w][0]) or Input.get_joy_axis(d, _WAYS[w][1]) * _WAYS[w][2] > 0.6:
				now = w
	if now != _way:
		_way = now
		_left = AFTER
		return ""
	if now == "":
		return ""
	_left -= dt
	if _left > 0.0:
		return ""
	_left = EACH
	return now

static func of_pad(e: InputEvent) -> bool:
	return e is InputEventJoypadButton or e is InputEventJoypadMotion

## What a player calls it.
static func name_of(e: InputEvent) -> String:
	if e is InputEventMouseButton:
		return _MOUSE.get(e.button_index, "Mouse %d" % e.button_index)
	if e is InputEventJoypadButton:
		var all := _SONY if sony() else _BUTTONS
		return all[e.button_index] if e.button_index < all.size() else "Button %d" % e.button_index
	if e is InputEventJoypadMotion:
		match e.axis:
			JOY_AXIS_TRIGGER_LEFT: return "L2" if sony() else "LT"
			JOY_AXIS_TRIGGER_RIGHT: return "R2" if sony() else "RT"
			JOY_AXIS_LEFT_X: return "Left stick " + ("left" if e.axis_value < 0 else "right")
			JOY_AXIS_LEFT_Y: return "Left stick " + ("up" if e.axis_value < 0 else "down")
			JOY_AXIS_RIGHT_X: return "Right stick " + ("left" if e.axis_value < 0 else "right")
			JOY_AXIS_RIGHT_Y: return "Right stick " + ("up" if e.axis_value < 0 else "down")
	if e is InputEventKey:
		var side := ""
		if e.location == KEY_LOCATION_RIGHT:
			side = "Right "
		elif e.location == KEY_LOCATION_LEFT:
			side = "Left "
		if e.physical_keycode != KEY_NONE:
			# The place on the board is what counts, and the letter printed there is what it is called.
			var own := KEY_NONE if DisplayServer.get_name() == "headless" else DisplayServer.keyboard_get_label_from_physical(e.physical_keycode)
			return side + OS.get_keycode_string(own if own != KEY_NONE else e.physical_keycode)
		return side + OS.get_keycode_string(e.keycode)
	return e.as_text() if e != null else ""
