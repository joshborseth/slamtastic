class_name PilotWays
extends RefCounted
## What the player has set about their hands and their eyes, read from `Settings` once and again whenever one of them changes.
## The names, the defaults and what each one means are those of client/settings.ts, in snake_case. pilot.gd lists them all.

## How one runs: while sprint is held, from one press until one stops, or always.
const HELD: int = 0
const PRESSED: int = 1
const ALWAYS: int = 2

const DEFAULTS: Dictionary = {
	# Mouse. 2.01 is 26 cm for a whole turn at 800 counts an inch.
	"sens": 2.01, "sens_y": 1.0, "sens_ads": 1.0, "sens_mid": 1.0, "sens_far": 1.0, "relative": true, "coef": 1.33, "ads_timing": 0, "dpi": 800, "invert": false,
	# Held or switched, on the keys.
	"sprint": HELD, "aim_toggle": false, "crouch_hold": false, "use_toggle": false, "stand_first": true,
	# Controller.
	"pad_x": 6.0, "pad_y": 5.0, "pad_ads": 0.85, "pad_mid": 0.85, "pad_far": 0.85, "dead": 0.08, "dead_move": 0.08, "edge": 0.98, "curve": 2,
	"trigger_l": 0.12, "trigger_r": 0.12, "quick_trigger": false, "layout": 0, "buttons": {}, "flip": false, "southpaw": false, "pad_invert": false,
	"assist": true, "rumble": 1.0, "pad_sprint": ALWAYS, "pad_aim_toggle": false, "pad_crouch_hold": false, "use_first": false,
	# The camera. `fov` is across a 16:9 screen, 65 to 120.
	"fov": 100.0, "bob": 1.0, "shake": 1.0,
}

var sens: float; var sens_y: float; var sens_ads: float; var sens_mid: float; var sens_far: float
## A sight slows the hand by how much closer it brings things.
var relative: bool
## Where on the screen the same move of the hand reaches the same place with and without a sight: 0 the crosshair, 1.33 three quarters of the way out, 1.78 the edge.
var coef: float
## When the speed of a sight counts: 0 gradually as it comes up, 1 at once, 2 once it is up.
var ads_timing: int
var dpi: int
var invert: bool
var sprint: int
var aim_toggle: bool
var crouch_hold: bool
## One press plants and defuses.
var use_toggle: bool
## A jump gets one up from a crouch and does no more.
var stand_first: bool
var pad_x: float; var pad_y: float; var pad_ads: float; var pad_mid: float; var pad_far: float
var dead: float; var dead_move: float; var edge: float
## 0 linear, 1 standard, 2 dynamic.
var curve: int
var trigger_l: float; var trigger_r: float
var quick_trigger: bool
var layout: int
## Every button as the player set it, for the layout of their own.
var buttons: Dictionary
## Bumpers and triggers change places.
var flip: bool
## The left stick looks and the right one moves.
var southpaw: bool
var pad_invert: bool
var assist: bool
var rumble: float
var pad_sprint: int
var pad_aim_toggle: bool
var pad_crouch_hold: bool
## On the shared button a press plants and a hold reloads, and not the other way round.
var use_first: bool
var fov: float
var bob: float
var shake: float

func _init() -> void:
	for key: String in DEFAULTS:
		_put(key, DEFAULTS[key])

func read() -> void:
	for key: String in DEFAULTS:
		_put(key, value(key, DEFAULTS[key]))

## What `Settings` has for `key`, or `fallback` while it has nothing.
static func value(key: String, fallback: Variant) -> Variant:
	var s: Node = _settings()
	return s.call("value", key, fallback) if s != null and s.has_method("value") else fallback

static func store(key: String, to: Variant) -> void:
	var s: Node = _settings()
	if s != null and s.has_method("put"):
		s.call("put", key, to)

## Calls `f` with the key whenever a setting changes.
static func listen(f: Callable) -> void:
	var s: Node = _settings()
	if s != null and s.has_signal("changed") and not s.is_connected("changed", f):
		s.connect("changed", f)

static func _settings() -> Node:
	var tree := Engine.get_main_loop() as SceneTree
	return tree.root.get_node_or_null("Settings") if tree != null else null

## A file somebody has edited may hold anything: what is of another kind than the default is left out.
func _put(key: String, to: Variant) -> void:
	var was: Variant = DEFAULTS[key]
	var number := typeof(to) == TYPE_INT or typeof(to) == TYPE_FLOAT
	if typeof(to) == typeof(was) or (number and (was is float or was is int)):
		set(key, (to as Dictionary).duplicate() if to is Dictionary else to)
