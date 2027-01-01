class_name PilotPads
extends RefCounted
## The buttons of a controller, what each layout has them do, and the state of the one in somebody's hands. client/input/layouts.ts and client/input/pads.ts.

## Every button by the name a layout uses, in the order of the original. `e1` is the share button or the touch pad, `e2` to `e5` are paddles.
const BUTTONS: PackedStringArray = ["a", "b", "x", "y", "lb", "rb", "lt", "rt", "back", "start", "l3", "r3", "up", "down", "left", "right", "e1", "e2", "e3", "e4", "e5"]
const BY_BUTTON: Dictionary = {
	JOY_BUTTON_A: "a", JOY_BUTTON_B: "b", JOY_BUTTON_X: "x", JOY_BUTTON_Y: "y", JOY_BUTTON_LEFT_SHOULDER: "lb", JOY_BUTTON_RIGHT_SHOULDER: "rb",
	JOY_BUTTON_BACK: "back", JOY_BUTTON_START: "start", JOY_BUTTON_LEFT_STICK: "l3", JOY_BUTTON_RIGHT_STICK: "r3",
	JOY_BUTTON_DPAD_UP: "up", JOY_BUTTON_DPAD_DOWN: "down", JOY_BUTTON_DPAD_LEFT: "left", JOY_BUTTON_DPAD_RIGHT: "right",
	JOY_BUTTON_MISC1: "e1", JOY_BUTTON_TOUCHPAD: "e1", JOY_BUTTON_PADDLE1: "e2", JOY_BUTTON_PADDLE2: "e3", JOY_BUTTON_PADDLE3: "e4", JOY_BUTTON_PADDLE4: "e5",
}
## What a player reads for each, on an Xbox controller.
const NAMES: Dictionary = {"a": "A", "b": "B", "x": "X", "y": "Y", "lb": "LB", "rb": "RB", "lt": "LT", "rt": "RT", "back": "View", "start": "Menu", "l3": "L3", "r3": "R3",
	"up": "D-pad up", "down": "D-pad down", "left": "D-pad left", "right": "D-pad right", "e1": "Share", "e2": "Paddle 1", "e3": "Paddle 2", "e4": "Paddle 3", "e5": "Paddle 4"}

## Plant and defuse are on the reload button, where there is something to do. `start` always opens the menu and is in no layout.
const _BASE: Dictionary = {"a": "jump", "b": "crouch", "x": "reload", "y": "swap", "lb": "tactical", "rb": "lethal", "lt": "aim", "rt": "fire", "l3": "sprint", "r3": "melee", "back": "scoreboard", "e1": "scoreboard"}
## What each button does in play, for each layout. Saved by number, so new ones come last. `but` is what differs from the first. The two layouts for one hand are left out.
const LAYOUTS: Array[Dictionary] = [
	{"name": "Default", "help": "Crouch and slide on B, melee on the right stick.", "but": {}},
	{"name": "Tactical", "help": "Slide with the right stick, so the thumb never leaves it. Melee on B.", "but": {"b": "melee", "r3": "crouch"}},
	{"name": "Bumper jumper", "help": "Jump on the left bumper, the tactical on A. The thumb stays on the right stick in the air.", "but": {"a": "tactical", "lb": "jump"}},
	{"name": "Bumper jumper tactical", "help": "Jump on the left bumper and slide with the right stick.", "but": {"a": "tactical", "b": "melee", "lb": "jump", "r3": "crouch"}},
	{"name": "Claw", "help": "For a finger on the face buttons: jump on Y and slide on B, the two it reaches best. Switch guns with A.", "but": {"y": "jump", "a": "swap"}},
	{"name": "Custom", "help": "Every button as you set it below.", "but": {}},
]
## The layout in which every button is as the player set it.
const OWN: int = 5
const _FLIP: Dictionary = {"lb": "lt", "lt": "lb", "rb": "rt", "rt": "rb"}

static func layout_of(w: PilotWays, i: int) -> Dictionary:
	if i == OWN:
		return w.buttons.duplicate()
	var l := _BASE.duplicate()
	l.merge(LAYOUTS[i if i >= 0 and i < LAYOUTS.size() else 0].but, true)
	return l

## What each button does right now.
static func binds(w: PilotWays) -> Dictionary:
	var l := layout_of(w, w.layout)
	if not w.flip:
		return l
	var out := {}
	for b: String in l:
		out[_FLIP.get(b, b)] = l[b]
	return out

## The button that does `action`, or "" for none. Use is on the reload button.
static func button_for(w: PilotWays, action: String) -> String:
	if action == "pause":
		return "start"
	var l := binds(w)
	var of := "reload" if action == "use" else action
	for b in BUTTONS:
		if l.get(b, "") == of:
			return b
	return ""

## Gives `b` something else to do, or nothing ("") . From then on the layout is the player's own. A button that did it before takes what this one had, so nothing gets lost.
static func rebind(w: PilotWays, b: String, action: String) -> void:
	var l := layout_of(w, w.layout)
	var swapped: String = _FLIP.get(b, b) if w.flip else b
	var had: String = l.get(swapped, "")
	if action != "":
		for k in BUTTONS:
			if k != swapped and l.get(k, "") == action:
				if had != "":
					l[k] = had
				else:
					l.erase(k)
				break
		l[swapped] = action
	else:
		l.erase(swapped)
	w.buttons = l
	w.layout = OWN
	PilotWays.store("buttons", l)
	PilotWays.store("layout", OWN)

## How far a trigger has to come back, or go down again, to count as a new pull.
const BACK: float = 0.1

## One trigger. Past its point it is down. With `quick` it is up again as soon as it comes back a little, and down again as soon as it goes on, wherever that is.
class Trigger:
	var down := false
	var _far := 0.0
	func read(value: float, point: float, quick: bool) -> bool:
		if value <= point:
			down = false
			_far = value
			return false
		if not quick:
			down = true
			return true
		if down:
			_far = maxf(_far, value)
			if value < _far - BACK:
				down = false
				_far = value
		else:
			_far = minf(_far, value)
			if value > _far + BACK or _far <= point:
				down = true
				_far = value
		return down

## One controller as it is right now: which buttons are down, and its sticks.
class State:
	var down: Dictionary = {}
	## Left x, left y, right x, right y, as the controller says them: right and down are above 0.
	var axes := PackedFloat64Array([0.0, 0.0, 0.0, 0.0])
	var _left := Trigger.new()
	var _right := Trigger.new()

	## Takes one event. Returns the button that went down with it, or "".
	func hear(e: InputEvent, w: PilotWays) -> String:
		if e is InputEventJoypadButton:
			var b: String = BY_BUTTON.get(e.button_index, "")
			return _set(b, e.pressed) if b != "" else ""
		var m := e as InputEventJoypadMotion
		if m.axis <= JOY_AXIS_RIGHT_Y:
			axes[m.axis] = m.axis_value
		elif m.axis == JOY_AXIS_TRIGGER_LEFT:
			return _set("lt", _left.read(m.axis_value, w.trigger_l, w.quick_trigger))
		elif m.axis == JOY_AXIS_TRIGGER_RIGHT:
			return _set("rt", _right.read(m.axis_value, w.trigger_r, w.quick_trigger))
		return ""

	func _set(b: String, on: bool) -> String:
		var was := down.has(b)
		if on:
			down[b] = true
		else:
			down.erase(b)
		return b if on and not was else ""

	## Whether a stick is further out than `far`, either way.
	func pushed(far: float) -> bool:
		for x in axes:
			if absf(x) > far:
				return true
		return false

	## Whether somebody has this one in their hands: a button down, or a stick well out of the middle. A stick that only trembles is no hand.
	func lively() -> bool:
		return not down.is_empty() or pushed(0.5)
