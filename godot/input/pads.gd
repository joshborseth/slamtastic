class_name PilotPads
extends RefCounted
## The buttons of a controller, what each layout has them do, and the state of the one in somebody's hands. client/input/layouts.ts and client/input/pads.ts.

## Every button by the name this port uses for it. The triggers are axes for Godot.
const BUTTONS: Dictionary = {
	"Pad A": JOY_BUTTON_A, "Pad B": JOY_BUTTON_B, "Pad X": JOY_BUTTON_X, "Pad Y": JOY_BUTTON_Y, "Pad LB": JOY_BUTTON_LEFT_SHOULDER, "Pad RB": JOY_BUTTON_RIGHT_SHOULDER,
	"Pad Back": JOY_BUTTON_BACK, "Pad Start": JOY_BUTTON_START, "Pad L3": JOY_BUTTON_LEFT_STICK, "Pad R3": JOY_BUTTON_RIGHT_STICK,
	"Pad Up": JOY_BUTTON_DPAD_UP, "Pad Down": JOY_BUTTON_DPAD_DOWN, "Pad Left": JOY_BUTTON_DPAD_LEFT, "Pad Right": JOY_BUTTON_DPAD_RIGHT,
	"Pad Share": JOY_BUTTON_MISC1, "Pad Touch": JOY_BUTTON_TOUCHPAD, "Pad P1": JOY_BUTTON_PADDLE1, "Pad P2": JOY_BUTTON_PADDLE2, "Pad P3": JOY_BUTTON_PADDLE3, "Pad P4": JOY_BUTTON_PADDLE4,
}
const TRIGGERS: Dictionary = {"Pad LT": JOY_AXIS_TRIGGER_LEFT, "Pad RT": JOY_AXIS_TRIGGER_RIGHT}

## Plant and defuse are on the reload button, where there is something to do.
const _BASE: Dictionary = {"Pad A": "jump", "Pad B": "crouch", "Pad X": "reload", "Pad Y": "swap", "Pad LB": "tactical", "Pad RB": "lethal", "Pad LT": "aim", "Pad RT": "fire",
	"Pad L3": "sprint", "Pad R3": "melee", "Pad Back": "scoreboard", "Pad Share": "scoreboard", "Pad Touch": "scoreboard", "Pad Start": "pause"}
## What each button does in play before the player changes any of them, for each layout. Saved by number, so new ones come last. `but` is what differs from the first.
## The two layouts for one hand are left out.
const LAYOUTS: Array[Dictionary] = [
	{"name": "Default", "help": "Crouch and slide on B, melee on the right stick.", "but": {}},
	{"name": "Tactical", "help": "Slide with the right stick, so the thumb never leaves it. Melee on B.", "but": {"Pad B": "melee", "Pad R3": "crouch"}},
	{"name": "Bumper jumper", "help": "Jump on the left bumper, the tactical on A. The thumb stays on the right stick in the air.", "but": {"Pad A": "tactical", "Pad LB": "jump"}},
	{"name": "Bumper jumper tactical", "help": "Jump on the left bumper and slide with the right stick.", "but": {"Pad A": "tactical", "Pad B": "melee", "Pad LB": "jump", "Pad R3": "crouch"}},
	{"name": "Claw", "help": "For a finger on the face buttons: jump on Y and slide on B, the two it reaches best. Switch guns with A.", "but": {"Pad Y": "jump", "Pad A": "swap"}},
]
const _FLIP: Dictionary = {"Pad LB": "Pad LT", "Pad LT": "Pad LB", "Pad RB": "Pad RT", "Pad RT": "Pad RB"}

## What each button does in the player's layout.
static func layout(w: PilotWays) -> Dictionary:
	var l := _BASE.merged(LAYOUTS[w.layout if w.layout >= 0 and w.layout < LAYOUTS.size() else 0].but, true)
	if not w.flip:
		return l
	var out := {}
	for b: String in l:
		out[_FLIP.get(b, b)] = l[b]
	return out

## What a button or a trigger is called, or "" for a stick.
static func code_of(e: InputEvent) -> String:
	var b: Variant = null
	if e is InputEventJoypadButton:
		b = BUTTONS.find_key(e.button_index)
	elif e is InputEventJoypadMotion:
		b = TRIGGERS.find_key(e.axis)
	return b if b != null else ""

static func event_of(code: String) -> InputEvent:
	if TRIGGERS.has(code):
		var m := InputEventJoypadMotion.new()
		m.axis = TRIGGERS[code]
		m.axis_value = 1.0
		return m
	if BUTTONS.has(code):
		var b := InputEventJoypadButton.new()
		b.button_index = BUTTONS[code]
		return b
	return null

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
		var code := PilotPads.code_of(e)
		if e is InputEventJoypadButton:
			return _mark(code, e.pressed) if code != "" else ""
		if code == "Pad LT":
			return _mark(code, _left.read(e.axis_value, w.trigger_l, w.quick_trigger))
		if code == "Pad RT":
			return _mark(code, _right.read(e.axis_value, w.trigger_r, w.quick_trigger))
		if e.axis <= JOY_AXIS_RIGHT_Y:
			axes[e.axis] = e.axis_value
		return ""

	func _mark(b: String, on: bool) -> String:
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
