class_name PilotWays
extends RefCounted
## What the player has set about their hands and their eyes, read from `Settings` once and again whenever one of them changes.
## What each one means and what it is at first is that of client/settings.ts. `read` says under which key it is kept; the keys without a row in the menus
## (app/settings_list.gd) keep what the original has at first until somebody gives them one.

## How one runs: while sprint is held, from one press until one stops, or always.
const HELD: int = 0
const PRESSED: int = 1
const ALWAYS: int = 2

# ---- Mouse. 2.01 is 26 cm for a whole turn at 800 counts an inch. ----
var sens: float = 2.01
var sens_y: float = 1.0
## On top of what `relative` does, for a sight that brings things a little closer, for one around 2x and for the sniper's scope.
var sens_ads: float = 1.0
var sens_mid: float = 1.0
var sens_far: float = 1.0
## A sight slows the hand by how much closer it brings things.
var relative: bool = true
## Where on the screen the same move of the hand reaches the same place with and without a sight: 0 the crosshair, 1.33 three quarters of the way out, 1.78 the edge.
var coef: float = 1.33
## When the speed of a sight counts: 0 gradually as it comes up, 1 at once, 2 once it is up.
var ads_timing: int = 0
var invert: bool = false
# ---- Held or switched, on the keys ----
var sprint: int = HELD
var aim_toggle: bool = false
var crouch_hold: bool = false
## One press plants and defuses.
var use_toggle: bool = false
## A jump gets one up from a crouch and does no more.
var stand_first: bool = true
# ---- Controller ----
var pad_x: float = 6.0
var pad_y: float = 5.0
var pad_ads: float = 0.85
var pad_mid: float = 0.85
var pad_far: float = 0.85
## How far a stick has to move before it counts, the one that looks and the one that moves, and how far out it counts as pushed all the way.
var dead: float = 0.08
var dead_move: float = 0.08
var edge: float = 0.98
## 0 linear, 1 standard, 2 dynamic.
var curve: int = 2
var trigger_l: float = 0.12
var trigger_r: float = 0.12
## A trigger counts as let go as soon as it moves back a little.
var quick_trigger: bool = false
## Which of `PilotPads.LAYOUTS`.
var layout: int = 0
## Bumpers and triggers change places.
var flip: bool = false
## The left stick looks and the right one moves.
var southpaw: bool = false
var pad_invert: bool = false
var assist: bool = true
var rumble: float = 1.0
var pad_sprint: int = ALWAYS
var pad_aim_toggle: bool = false
var pad_crouch_hold: bool = false
## On the shared button a press plants and a hold reloads, and not the other way round.
var use_first: bool = false
# ---- The camera ----
## Across a 16:9 screen, 65 to 120.
var fov: float = 100.0
## How much steps, landings and shots move the view, and how much explosions shake it.
var bob: float = 1.0
var shake: float = 1.0

func read() -> void:
	sens = value("mouse/sens", 2.01)
	sens_y = value("mouse/sens_y", 1.0)
	sens_ads = value("mouse/ads_mult", 1.0)
	sens_mid = sens_ads
	sens_far = sens_ads * float(value("mouse/scope_mult", 1.0))
	relative = value("mouse/relative", true)
	coef = value("mouse/coef", 1.33)
	ads_timing = value("mouse/ads_timing", 0)
	invert = value("mouse/invert_y", false)
	sprint = ALWAYS if value("input/sprint_always", false) else (PRESSED if value("input/sprint_toggle", false) else HELD)
	aim_toggle = value("input/ads_toggle", false)
	crouch_hold = not value("input/crouch_toggle", true)
	use_toggle = value("input/use_toggle", false)
	stand_first = value("input/stand_first", true)
	pad_x = value("pad/sens_x", 6.0)
	pad_y = value("pad/sens_y", 5.0)
	pad_ads = value("pad/ads_mult", 0.85)
	pad_mid = pad_ads
	pad_far = pad_ads * float(value("pad/scope_mult", 1.0))
	dead = value("pad/deadzone", 0.08)
	dead_move = dead
	edge = value("pad/edge", 0.98)
	curve = value("pad/curve", 2)
	trigger_l = value("pad/trigger", 0.12)
	trigger_r = trigger_l
	quick_trigger = value("pad/quick_trigger", false)
	layout = value("pad/layout", 0)
	flip = value("pad/flip", false)
	southpaw = value("pad/southpaw", false)
	pad_invert = value("pad/invert_y", false)
	assist = value("pad/aim_assist", true)
	rumble = value("pad/rumble", 1.0)
	pad_sprint = value("pad/sprint", ALWAYS)
	pad_aim_toggle = value("pad/ads_toggle", false)
	pad_crouch_hold = not value("pad/crouch_toggle", true)
	use_first = value("pad/use_first", false)
	fov = value("video/fov", 100.0)
	bob = value("video/bob", 1.0)
	shake = value("video/shake", 1.0)

## What `Settings` has for `key`, or `fallback` while it has nothing of that kind: a file somebody has edited may hold anything.
static func value(key: String, fallback: Variant) -> Variant:
	var s := _settings()
	if s == null or not s.has_method("value"):
		return fallback
	var v: Variant = s.call("value", key, fallback)
	var numbers := (v is float or v is int) and (fallback is float or fallback is int)
	return v if numbers or typeof(v) == typeof(fallback) else fallback

## Calls `f` with the key whenever a setting changes.
static func listen(f: Callable) -> void:
	var s: Node = _settings()
	if s != null and s.has_signal("changed") and not s.is_connected("changed", f):
		s.connect("changed", f)

static func _settings() -> Node:
	var tree := Engine.get_main_loop() as SceneTree
	return tree.root.get_node_or_null("Settings") if tree != null else null
