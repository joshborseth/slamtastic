class_name MenuBinds
extends RefCounted
## Which key does what, as the screen for it sees it: the actions found in Godot's InputMap, and what the player changed in the setting `input/binds`,
## a dictionary from the action to the list of all its events. Whoever owns the InputMap reads that setting and puts it there.

const LABELS: Dictionary = { "forward": "Forward", "back": "Back", "left": "Left", "right": "Right", "jump": "Jump, mantle", "crouch": "Crouch, slide", "sprint": "Sprint", "fire": "Fire", "aim": "Aim", "ads": "Aim", "reload": "Reload",
	"swap": "Switch gun", "first": "Primary", "second": "Secondary", "melee": "Melee", "lethal": "Frag, hold to cook it", "nade": "Frag, hold to cook it", "tactical": "Stun", "tac": "Stun", "use": "Plant or defuse", "scoreboard": "Scoreboard", "scores": "Scoreboard", "chat": "Chat" }
## Always the same, so that one can never lock oneself out.
const FIXED: PackedStringArray = ["pause", "menu"]

static func actions() -> PackedStringArray:
	var out: PackedStringArray = []
	for a in InputMap.get_actions():
		if not a.begins_with("ui_") and not a.begins_with("spatial_editor") and not FIXED.has(a):
			out.append(a)
	# In the order of the list above, and what it does not know at the end.
	var order := LABELS.keys()
	var all := Array(out)
	all.sort_custom(func(a: String, b: String) -> bool:
		var i := order.find(a)
		var j := order.find(b)
		return (i if i >= 0 else 999) < (j if j >= 0 else 999))
	return PackedStringArray(all)

static func label(action: String) -> String:
	return LABELS.get(action, action.capitalize())

static func events(action: String) -> Array:
	var changed: Dictionary = MenuKit.setting("input/binds", {})
	return changed[action] if changed.has(action) else InputMap.action_get_events(action)

## The three places of an action: two for keys and mouse, one for the controller.
static func slots(action: String) -> Array:
	var out: Array = [null, null, null]
	for e: InputEvent in events(action):
		if MenuPads.of_pad(e):
			if out[2] == null:
				out[2] = e
		elif out[0] == null:
			out[0] = e
		elif out[1] == null:
			out[1] = e
	return out

static func at(action: String, slot: int) -> InputEvent:
	return slots(action)[slot]

## Gives this place of the action another key, or none for null. Whatever else had that key loses it.
static func put(action: String, slot: int, e: InputEvent) -> void:
	var changed: Dictionary = (MenuKit.setting("input/binds", {}) as Dictionary).duplicate()
	if e != null:
		for other in actions():
			var theirs := slots(other)
			var hit := false
			for i in 3:
				if theirs[i] != null and same(theirs[i], e):
					theirs[i] = null
					hit = true
			if hit:
				changed[other] = _packed(theirs)
	var mine: Array = []
	if changed.has(action):
		mine = _unpack(changed[action])
	else:
		mine = slots(action)
	mine[slot] = e
	changed[action] = _packed(mine)
	MenuKit._node("Settings").call("put", "input/binds", changed)

## Another layout of the controller moves its buttons also for the actions whose keys the player has changed, and keeps those keys.
static func another_layout(define: Callable) -> void:
	var s := MenuKit._node("Settings")
	var changed: Dictionary = s.call("value", "input/binds")
	if changed.is_empty():
		define.call()
		return
	s.call("put", "input/binds", {})
	define.call()
	var now: Dictionary = {}
	for action: String in changed:
		now[action] = changed[action].filter(func(e: Variant) -> bool: return not MenuPads.of_pad(e))
		if InputMap.has_action(action):
			now[action].append_array(InputMap.action_get_events(action).filter(MenuPads.of_pad))
	s.call("put", "input/binds", now)

static func reset() -> void:
	MenuKit._node("Settings").call("put", "input/binds", {})

static func _packed(s: Array) -> Array:
	return s.filter(func(e: Variant) -> bool: return e != null)

static func _unpack(list: Array) -> Array:
	var out: Array = [null, null, null]
	for e: InputEvent in list:
		if MenuPads.of_pad(e):
			out[2] = e
		elif out[0] == null:
			out[0] = e
		else:
			out[1] = e
	return out

static func same(a: InputEvent, b: InputEvent) -> bool:
	if a is InputEventKey and b is InputEventKey:
		return a.physical_keycode == b.physical_keycode and a.keycode == b.keycode if a.physical_keycode == KEY_NONE or b.physical_keycode == KEY_NONE else a.physical_keycode == b.physical_keycode
	if a is InputEventMouseButton and b is InputEventMouseButton:
		return a.button_index == b.button_index
	if a is InputEventJoypadButton and b is InputEventJoypadButton:
		return a.button_index == b.button_index
	if a is InputEventJoypadMotion and b is InputEventJoypadMotion:
		return a.axis == b.axis and signf(a.axis_value) == signf(b.axis_value)
	return false

## Only which key it is, without when and where it was pressed.
static func plain(e: InputEvent) -> InputEvent:
	if e is InputEventKey:
		var k := InputEventKey.new()
		k.physical_keycode = e.physical_keycode if e.physical_keycode != KEY_NONE else e.keycode
		if e.keycode in [KEY_SHIFT, KEY_CTRL, KEY_ALT]:
			k.location = e.location
		return k
	if e is InputEventMouseButton:
		var m := InputEventMouseButton.new()
		m.button_index = e.button_index
		return m
	if e is InputEventJoypadMotion:
		var j := InputEventJoypadMotion.new()
		j.axis = e.axis
		j.axis_value = signf(e.axis_value)
		return j
	var b := InputEventJoypadButton.new()
	b.button_index = (e as InputEventJoypadButton).button_index
	return b
