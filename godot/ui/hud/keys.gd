class_name HudKeys
extends RefCounted
## What a player has to press for something, in words short enough for a key cap. Follows whatever they held last: the keys or a controller.

const MOUSE: Dictionary = {MOUSE_BUTTON_LEFT: "LMB", MOUSE_BUTTON_RIGHT: "RMB", MOUSE_BUTTON_MIDDLE: "MMB", MOUSE_BUTTON_WHEEL_UP: "Wheel", MOUSE_BUTTON_WHEEL_DOWN: "Wheel", MOUSE_BUTTON_XBUTTON1: "M4", MOUSE_BUTTON_XBUTTON2: "M5"}
const PAD: Dictionary = {JOY_BUTTON_A: "A", JOY_BUTTON_B: "B", JOY_BUTTON_X: "X", JOY_BUTTON_Y: "Y", JOY_BUTTON_LEFT_SHOULDER: "LB", JOY_BUTTON_RIGHT_SHOULDER: "RB", JOY_BUTTON_LEFT_STICK: "L3", JOY_BUTTON_RIGHT_STICK: "R3",
	JOY_BUTTON_BACK: "View", JOY_BUTTON_DPAD_UP: "Up", JOY_BUTTON_DPAD_DOWN: "Down", JOY_BUTTON_DPAD_LEFT: "Left", JOY_BUTTON_DPAD_RIGHT: "Right"}
## The same on a PlayStation controller, where they have another name.
const SONY: Dictionary = {JOY_BUTTON_A: "Cross", JOY_BUTTON_B: "Circle", JOY_BUTTON_X: "Square", JOY_BUTTON_Y: "Triangle", JOY_BUTTON_LEFT_SHOULDER: "L1", JOY_BUTTON_RIGHT_SHOULDER: "R1", JOY_BUTTON_BACK: "Touchpad"}

static var pad: bool = false
static var device: int = 0
static var _known: Dictionary = {}

## Told of everything the player presses.
static func heard(e: InputEvent) -> void:
	var was := pad
	if e is InputEventJoypadButton or (e is InputEventJoypadMotion and absf((e as InputEventJoypadMotion).axis_value) > 0.5):
		pad = true
		device = e.device
	elif e is InputEventKey or e is InputEventMouseButton or (e is InputEventMouseMotion and (e as InputEventMouseMotion).relative.length_squared() > 9.0):
		pad = false
	if was != pad:
		_known.clear()

## Somebody has set other keys.
static func forget() -> void:
	_known.clear()

static func of(action: String) -> String:
	if not _known.has(action):
		var name := _find(action)
		# The actions may be set up only after the first picture.
		if name == "":
			return ""
		_known[action] = name
	return _known[action]

static func _find(action: String) -> String:
	if not InputMap.has_action(action):
		return ""
	for e in InputMap.action_get_events(action):
		if pad and e is InputEventJoypadButton:
			var b := (e as InputEventJoypadButton).button_index
			var name := Input.get_joy_name(device)
			if name.contains("PS") or name.contains("DualS") or name.contains("Sony"):
				return SONY.get(b, PAD.get(b, ""))
			return PAD.get(b, "")
		if pad and e is InputEventJoypadMotion:
			return {JOY_AXIS_TRIGGER_LEFT: "LT", JOY_AXIS_TRIGGER_RIGHT: "RT"}.get((e as InputEventJoypadMotion).axis, "")
		if not pad and e is InputEventMouseButton:
			return MOUSE.get((e as InputEventMouseButton).button_index, "")
		if not pad and e is InputEventKey:
			var k := e as InputEventKey
			var code := k.keycode if k.keycode != KEY_NONE or DisplayServer.get_name() == "headless" else DisplayServer.keyboard_get_keycode_from_physical(k.physical_keycode)
			if code == KEY_NONE:
				code = k.physical_keycode
			return OS.get_keycode_string(code)
	# On a controller the use button may be the one that reloads.
	return _find("reload") if pad and action == "use" else ""
