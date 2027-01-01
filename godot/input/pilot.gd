class_name Pilot
extends Node
## Mouse, keyboard and controller, turned into the same few keys the rules know. client/input.ts.
##
## For whoever builds the client:
##   1. Put one `Pilot` into the scene of a match and set `playing = true` when the match begins: that takes the mouse. Set it to false for the pause menu, the chat's own
##      screen or the results: that frees the mouse and lets go of every key. Losing the window does the same and sends `pressed("pause")`.
##   2. Once per step of the rules:  `var c := pilot.sample(view)`, then set `c.seq` and `c.view`. If several steps fall into one frame, set `pilot.body` to the player
##      you play ahead (the object itself, as the last step left it); without it the one in `view` counts, which is only right once per frame.
##   3. After `Slam.predict` of that step:  `pilot.settle(c, kick_before, p)`. It gives the recoil back to a hand that held it down and returns by how much; see there.
##   4. After a round has begun anew:  `pilot.face(p.yaw)`. Coming back from death is seen here by itself.
##   5. `urgent` is true when something was pressed that should not wait for the next step: take one step at once and the next so much later (client/match/self.ts `frame`).
## The view turns in `_input` and `_process`, never with the steps, and `Eyes` reads `yaw` and `pitch` from here (`Pilot.now`).
## `Pilot.on_pad` says whether the controller is in use, and `Pilot.label("use")` what to call the key or button for something.
##
## Settings read, with their defaults (meanings in input/ways.gd, ranges as in client/ui/settings):
##   sens 2.01, sens_y 1.0, sens_ads 1.0, sens_mid 1.0, sens_far 1.0, relative true, coef 1.33, ads_timing 0, dpi 800, invert false,
##   sprint 0 (0 held, 1 pressed, 2 always), aim_toggle false, crouch_hold false, use_toggle false, stand_first true,
##   pad_x 6.0, pad_y 5.0, pad_ads 0.85, pad_mid 0.85, pad_far 0.85, dead 0.08, dead_move 0.08, edge 0.98, curve 2, trigger_l 0.12, trigger_r 0.12, quick_trigger false,
##   layout 0, buttons {}, flip false, southpaw false, pad_invert false, assist true, rumble 1.0, pad_sprint 2, pad_aim_toggle false, pad_crouch_hold false, use_first false,
##   fov 100.0, bob 1.0, shake 1.0 (these three for `Eyes`),
##   key_<action> and key2_<action>, the first and the second key of each of ACTIONS, as a String that `code_of` makes ("W", "Left Shift", "Mouse Left", "Wheel Down", "" for none).

## Something was pressed in play: one of ACTIONS. "pause" and "chat" are for the menus and the HUD; the rest is only news.
signal pressed(action: String)
## The other one is in use now: see `on_pad`.
signal switched(pad: bool)

## Every action, in the order a menu should list them: what a player reads, the first key and the second one.
const ACTIONS: Dictionary = {
	"forward": ["Forward", "W", ""], "back": ["Back", "S", ""], "left": ["Left", "A", ""], "right": ["Right", "D", ""],
	"jump": ["Jump, mantle", "Space", ""], "crouch": ["Crouch, slide", "C", ""], "sprint": ["Sprint", "Left Shift", ""],
	"fire": ["Fire", "Mouse Left", ""], "aim": ["Aim", "Mouse Right", ""], "reload": ["Reload", "R", ""],
	"swap": ["Switch gun", "Q", "Wheel Down"], "first": ["Primary", "1", "Wheel Up"], "second": ["Secondary", "2", ""],
	"melee": ["Melee", "V", "Mouse 4"], "lethal": ["Lethal, hold a frag to cook it", "G", "Mouse 5"], "tactical": ["Tactical", "F", ""], "use": ["Plant or defuse", "E", ""],
	"scoreboard": ["Scoreboard", "Tab", ""], "chat": ["Chat", "Enter", ""], "pause": ["Menu", "Escape", ""],
}
## What cannot wait for the next step of the rules.
const _AT_ONCE: PackedStringArray = ["fire", "jump", "crouch", "aim", "melee", "lethal", "tactical", "swap", "first", "second"]
## How long the reload button is held until it means to use something, in steps.
const _USES: int = 9
## One turn of a loose wheel is one press, for so many ms.
const _WHEEL: int = 160
const _SIDED: Dictionary = {KEY_SHIFT: "Shift", KEY_CTRL: "Ctrl", KEY_ALT: "Alt", KEY_META: "Meta"}
const _MOUSE: Dictionary = {MOUSE_BUTTON_LEFT: "Mouse Left", MOUSE_BUTTON_RIGHT: "Mouse Right", MOUSE_BUTTON_MIDDLE: "Mouse Middle", MOUSE_BUTTON_XBUTTON1: "Mouse 4", MOUSE_BUTTON_XBUTTON2: "Mouse 5",
	MOUSE_BUTTON_WHEEL_UP: "Wheel Up", MOUSE_BUTTON_WHEEL_DOWN: "Wheel Down"}

## The one that plays, if there is one.
static var now: Pilot
## Which one was played with last: the controller, or mouse and keys. Outlives a match.
static var on_pad: bool = false

var ways := PilotWays.new()
## Where the player looks right now, without the kick of the gun.
var yaw: float = 0.0
var pitch: float = 0.0
## In play: the mouse belongs to the view and keys do things. See the top.
var playing: bool = false: set = _set_playing
## Our own player as the last step of the rules left it, or null to read the one in the view.
var body: SlamPlayer = null
## Something was pressed that the next step should not have to wait for.
var urgent: bool = false
## Behind the loading screen nothing trembles.
var numb: bool = false

var _view: MatchView
var _keys: Dictionary = {}          # code -> the actions it does
var _pad_binds: Dictionary = {}     # button -> action
var _held: Dictionary = {}          # codes that are down
var _tapped: Dictionary = {}        # codes, and "pad:<action>", pressed since the last step
var _captured := false
var _pads: Dictionary = {}          # device -> PilotPads.State
var _mine := -1                     # the device in somebody's hands
var _legs := PilotLegs.new()
var _settle := PilotSettle.new()
var _f32 := PackedFloat32Array([0.0])

# What our own body does, as the hands have to know it: client/match/self.ts `tell`.
var _ads := 0.0
var _zoom := 1.0
var _aiming := false
var _sliding := false
var _grounded := true
var _speed := 0.0
var _slot := 0
var _daze := 0.0
var _was_alive := false
## Something here wants the use button, so the reload button does that instead.
var _near := false

var _push := Vector2.ZERO  # where the hands push: x to the right, y ahead
var _watch := 0
var _ahead := false     # the thumb pushes forward far enough to run
var _aimed := false     # aiming is switched on
var _holding := 0
var _working := false   # use holds itself
var _moved := 0.0       # how far the mouse went lately: a desk that trembles is no hand
var _spun := -1000000
var _shaken_until := 0
var _shaken_force := 0.0

# For aim assist: where my eyes and everybody's feet were a frame ago.
var _stood := Vector3.ZERO
var _last: Array[Vector3] = []
var _seen: PackedByteArray = []
var _smoke: Array[Dictionary] = []  # of blasts: { at, wide, till }

func _init() -> void:
	# The view turns before the client takes its steps and before the camera is placed.
	process_priority = -100
	_last.resize(SlamK.SEATS)
	_seen.resize(SlamK.SEATS)

func _enter_tree() -> void:
	now = self
	# Every move of the mouse arrives as it is, also several between two frames.
	Input.use_accumulated_input = false
	Input.ignore_joypad_on_unfocused_application = true
	refresh()
	PilotWays.listen(_changed)
	if not Input.joy_connection_changed.is_connected(_joy):
		Input.joy_connection_changed.connect(_joy)

func _exit_tree() -> void:
	_let_go()
	_capture(false)
	if now == self:
		now = null

func _changed(_key: Variant = null) -> void:
	refresh()

## Reads the settings again. Happens by itself when one changes.
func refresh() -> void:
	ways.read()
	rewire()

## After a change of the keys or the layout.
func rewire() -> void:
	_keys = {}
	_pad_binds = PilotPads.binds(ways)
	for action: String in ACTIONS:
		for slot in 2:
			var code := key_of(action, slot)
			if code != "":
				if not _keys.has(code):
					_keys[code] = PackedStringArray()
				_keys[code] = _keys[code] + PackedStringArray([action])
	define_actions(ways)

# ---- Keys: what they are called and what they do ----

## What a key or a button of the mouse is called in the settings, or "" for anything else. By its place on the keyboard, not by the letter on it.
static func code_of(e: InputEvent) -> String:
	if e is InputEventKey:
		var k: Key = e.physical_keycode if e.physical_keycode != KEY_NONE else e.keycode
		if _SIDED.has(k):
			return ("Right " if e.location == KEY_LOCATION_RIGHT else "Left ") + _SIDED[k]
		return OS.get_keycode_string(k)
	if e is InputEventMouseButton:
		return _MOUSE.get(e.button_index, "")
	return ""

## The other way round: an event for a code, or null.
static func event_of(code: String) -> InputEvent:
	var b: Variant = _MOUSE.find_key(code)
	if b != null:
		var m := InputEventMouseButton.new()
		m.button_index = b
		return m
	var right := code.begins_with("Right ")
	var k: Variant = _SIDED.find_key(code.trim_prefix("Right ").trim_prefix("Left "))
	var e := InputEventKey.new()
	if k != null:
		e.location = KEY_LOCATION_RIGHT if right else KEY_LOCATION_LEFT
	else:
		k = OS.find_keycode_from_string(code)
	if k == KEY_NONE:
		return null
	e.physical_keycode = k
	return e

## The key that does `action`: slot 0 the first, 1 the second. "" for none.
static func key_of(action: String, slot: int = 0) -> String:
	var v: Variant = PilotWays.value(("key_" if slot == 0 else "key2_") + action, ACTIONS[action][1 + slot])
	return v if v is String else ACTIONS[action][1 + slot]

## Gives `action` another key, or none with "". The pilot in play hears of it through `Settings`.
static func bind(action: String, code: String, slot: int = 0) -> void:
	PilotWays.store(("key_" if slot == 0 else "key2_") + action, code)

## What a player should press for `action` with what they have in their hands: the letter on their own keyboard, or the button of the controller.
static func label(action: String) -> String:
	if on_pad:
		var w := now.ways if now != null else PilotWays.new()
		if now == null:
			w.read()
		return PilotPads.NAMES.get(PilotPads.button_for(w, action), "")
	var code := key_of(action) if key_of(action) != "" else key_of(action, 1)
	var e := event_of(code) as InputEventKey
	if e == null or e.location != KEY_LOCATION_UNSPECIFIED:
		return code
	var own := DisplayServer.keyboard_get_label_from_physical(e.physical_keycode)
	return OS.get_keycode_string(own) if own != KEY_NONE else code

## Tells Godot of every action too, for menus and the HUD: `Input.is_action_pressed("scoreboard")`, `event.is_action_pressed("pause")`. The pilot itself does not ask there.
static func define_actions(w: PilotWays) -> void:
	for action: String in ACTIONS:
		if InputMap.has_action(action):
			InputMap.action_erase_events(action)
		else:
			InputMap.add_action(action, 0.5)
		for slot in 2:
			var e := event_of(key_of(action, slot))
			if e != null:
				InputMap.action_add_event(action, e)
		var b := PilotPads.button_for(w, action)
		if b == "lt" or b == "rt":
			var m := InputEventJoypadMotion.new()
			m.axis = JOY_AXIS_TRIGGER_LEFT if b == "lt" else JOY_AXIS_TRIGGER_RIGHT
			m.axis_value = 1.0
			InputMap.action_add_event(action, m)
		elif b != "":
			var j := InputEventJoypadButton.new()
			j.button_index = PilotPads.BY_BUTTON.find_key(b)
			InputMap.action_add_event(action, j)

# ---- The mouse, and letting go ----

func _set_playing(on: bool) -> void:
	if on == playing:
		return
	playing = on
	_let_go()
	_capture(on)

func _capture(on: bool) -> void:
	if on == _captured:
		return
	_captured = on
	Input.mouse_mode = Input.MOUSE_MODE_CAPTURED if on else Input.MOUSE_MODE_VISIBLE

## Nothing is down any more, whatever the hands still hold.
func _let_go() -> void:
	_held.clear()
	_tapped.clear()
	for p: PilotPads.State in _pads.values():
		p.down.clear()
	_still()
	urgent = false
	if _mine >= 0:
		Input.stop_joy_vibration(_mine)

func _still() -> void:
	_legs.still()
	_aimed = false
	_ahead = false
	_working = false
	_holding = 0
	_aiming = false

func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_FOCUS_OUT or what == NOTIFICATION_WM_WINDOW_FOCUS_OUT:
		_let_go()
		if playing and _captured:
			_capture(false)
			pressed.emit("pause")

func _joy(device: int, there: bool) -> void:
	if not there:
		_pads.erase(device)
		if _mine == device:
			_mine = -1

## From now on they look this way: after coming back, and when a round begins anew.
func face(to_yaw: float, to_pitch: float = 0.0) -> void:
	yaw = wrapf(to_yaw, -PI, PI)
	pitch = to_pitch

func turn(y: float, p: float) -> void:
	yaw = wrapf(yaw + y, -PI, PI)
	pitch = clampf(pitch + p, -1.5, 1.5)

# ---- What the hands do ----

func _input(e: InputEvent) -> void:
	if e is InputEventMouseMotion:
		# `relative` is stretched with the window. What the mouse itself counted is `screen_relative`.
		if playing and _captured:
			_mouse(e.screen_relative)
	elif e is InputEventJoypadMotion or e is InputEventJoypadButton:
		_pad(e)
	elif e is InputEventMouseButton:
		_button(e)
	elif e is InputEventKey:
		if not e.echo:
			_key(code_of(e), e.pressed, e.location == KEY_LOCATION_UNSPECIFIED)

func _mouse(by: Vector2) -> void:
	_moved = minf(30.0, _moved + absf(by.x) + absf(by.y))
	if _mousing():
		_take(false)
	var t := PilotAim.mouse_turn(ways, by.x, by.y, _ads, _zoom, _aiming) * _steady()
	turn(t.x, t.y)

func _mousing() -> bool:
	return _moved > 3.0

func _button(e: InputEventMouseButton) -> void:
	var code := code_of(e)
	if e.button_index == MOUSE_BUTTON_WHEEL_UP or e.button_index == MOUSE_BUTTON_WHEEL_DOWN:
		if playing and e.pressed:
			var t := Time.get_ticks_msec()
			if t - _spun > _WHEEL:
				_press(code)
			_spun = t
		return
	if e.pressed and playing and not _captured:
		# A click into the window takes the mouse back, and is no shot.
		_capture(true)
		return
	_key(code, e.pressed, false)

func _key(code: String, down: bool, sideless: bool) -> void:
	if code == "":
		return
	if not down:
		_held.erase(code)
		# Some systems do not say which Shift went up.
		if sideless and code.begins_with("Left "):
			_held.erase("Right " + code.trim_prefix("Left "))
		return
	if not playing or _typing():
		return
	_held[code] = true
	_take(false)
	_press(code)

func _typing() -> bool:
	var at := get_viewport().gui_get_focus_owner() if is_inside_tree() else null
	return at is LineEdit or at is TextEdit

## Whom to watch while we are down: 1 the next one, -1 the one before, 0 nobody asked. Once after each press.
func watched() -> int:
	var w := _watch
	_watch = 0
	return w

func _press(code: String) -> void:
	_tapped[code] = true
	if code == "Wheel Down": _watch = 1
	elif code == "Wheel Up": _watch = -1
	for action: String in _keys.get(code, PackedStringArray()):
		if action == "fire" or action == "right": _watch = 1
		elif action == "aim" or action == "left": _watch = -1
		_did(action)

func _did(action: String) -> void:
	if action in _AT_ONCE:
		urgent = true
	pressed.emit(action)

func _pad(e: InputEvent) -> void:
	var p: PilotPads.State = _pads.get(e.device)
	if p == null:
		p = PilotPads.State.new()
		_pads[e.device] = p
	var b := p.hear(e, ways)
	# The one in somebody's hands stays that until another one is used while it rests.
	if e.device != _mine and (not _pads.has(_mine) or (p.lively() and not (_pads[_mine] as PilotPads.State).lively())):
		_mine = e.device
	if b == "" or e.device != _mine:
		return
	_take(true)
	if not playing:
		return
	if b == "rb" or b == "a" or b == "right": _watch = 1
	elif b == "lb" or b == "left": _watch = -1
	var action: String = "pause" if b == "start" else _pad_binds.get(b, "")
	if action != "":
		_tapped["pad:" + action] = true
		_did(action)

func _state() -> PilotPads.State:
	return _pads.get(_mine)

## From now on they play with this.
func _take(pad: bool) -> void:
	if on_pad != pad:
		on_pad = pad
		switched.emit(pad)

# ---- Every frame ----

func _process(dt: float) -> void:
	_moved *= exp(-dt * 4.0)
	if _view != null:
		_tell(_view.mine(), true)
	poll(dt)
	_remember()

## Turns the view with the stick, and with it the help.
func poll(dt: float) -> void:
	var p := _state()
	if p == null:
		return
	if not _mousing() and p.pushed(0.35):
		_take(true)
	if not playing:
		return
	var move := _move_stick(p)
	var look := Vector2(p.axes[0], p.axes[1]) if ways.southpaw else Vector2(p.axes[2], p.axes[3])
	var help := Vector3(1.0, 0.0, 0.0)
	# Help is for a thumb. Whoever looks with the mouse has none, whatever the other hand holds.
	if ways.assist and on_pad and not _mousing():
		var busy := minf(1.0, PilotAim.stick(ways, look.x, look.y, true).length() * 1.4 + move.length() * 0.8)
		help = _help(busy, dt)
	var t := PilotAim.pad_turn(ways, look.x, look.y, _ads, _zoom, dt, help.x * _steady(), _aiming)
	turn(t.x + help.y, t.y + help.z)

func _move_stick(p: PilotPads.State) -> Vector2:
	return PilotAim.stick(ways, p.axes[2], p.axes[3], false) if ways.southpaw else PilotAim.stick(ways, p.axes[0], p.axes[1], false)

## How much of a turn is left to somebody who is stunned.
func _steady() -> float:
	return 1.0 - 0.55 * _daze

## What the hands have to know of the body. `between`: this is the player as drawn, good for what is mixed between two steps, but what the legs do counts by the steps.
func _tell(p: SlamPlayer, between: bool = false) -> void:
	if p == null:
		_was_alive = false
		return
	_ads = smoothstep(0.0, 1.0, p.ads)
	_zoom = p.gun().zoom
	_daze = minf(1.0, p.stun_t * 2.0) if p.alive == 1 else 0.0
	if between:
		return
	_sliding = p.slide_t > 0.0
	_grounded = p.ground != 0
	_speed = sqrt(p.vx * p.vx + p.vz * p.vz)
	_slot = p.slot
	if p.alive == 1 and not _was_alive:
		face(p.yaw)
	_was_alive = p.alive == 1

# ---- Aim assist ----

## What the rules' help for a stick needs to know: where the others are, and how they went by since the last frame, our own way included. client/game.ts `help`.
## Returns (how much of the turn is left, turn along yaw, turn along pitch).
func _help(busy: float, dt: float) -> Vector3:
	var none := Vector3(1.0, 0.0, 0.0)
	var p := _view.mine() if _view != null else null
	if p == null or p.alive == 0 or _view.map == null or _view.map.world == null or _seen[_view.me] == 0:
		return none
	var eye := p.eye()
	var way := Vector2(eye.x - _stood.x, eye.z - _stood.z)
	# After a leap of the picture nothing went by.
	if way.length_squared() > 1.0:
		return none
	var them := PackedFloat32Array()
	for i in SlamK.SEATS:
		var o := _view.seats[i]
		if i == _view.me or o.active == 0 or o.alive == 0 or o.team == p.team:
			continue
		var by := Vector3(o.x, o.y, o.z) - _last[i] - Vector3(way.x, p.vy * dt, way.y) if _seen[i] == 1 else Vector3.ZERO
		var slides := sqrt(o.vx * o.vx + o.vz * o.vz) if o.slide_t > 0.0 else 0.0
		if _veiled(eye, Vector3(o.x, o.y + o.height * 0.7, o.z)):
			slides = -1.0
		them.append_array(PackedFloat32Array([o.x, o.y, o.z, o.height, by.x, by.y, by.z, slides]))
	if them.is_empty():
		return none
	return Slam.assist(_view.map.world, p, eye.x, eye.y, eye.z, yaw + p.kick_y, pitch + p.kick_p, lerpf(1.0, _zoom, p.ads), busy, dt, them)

## Keeps where everybody is for the next frame.
func _remember() -> void:
	if _view == null:
		return
	for i in SlamK.SEATS:
		var o := _view.seats[i]
		_seen[i] = 1 if o.active == 1 and o.alive == 1 else 0
		_last[i] = Vector3(o.x, o.y, o.z)
		if i == _view.me:
			_stood = o.eye()

## Whether smoke hides a place from us: a cloud that stands, or what a blast leaves for a moment.
func _veiled(from: Vector3, to: Vector3) -> bool:
	for c in _view.projs:
		if c.on != 0 and c.kind == SlamK.T_CLOUD and _passes(from, to, Vector3(c.x, c.y + 1.0, c.z), SlamK.SMOKE_WIDE * 0.85):
			return true
	_smoke = _smoke.filter(func(s: Dictionary) -> bool: return s.till >= _view.time)
	for s in _smoke:
		if _passes(from, to, s.at, s.wide):
			return true
	return false

static func _passes(from: Vector3, to: Vector3, at: Vector3, wide: float) -> bool:
	return Geometry3D.get_closest_point_to_segment(at, from, to).distance_to(at) < wide

# ---- Every step of the rules ----

## Takes the view this pilot plays in. `sample` does it by itself.
func attach(view: MatchView) -> void:
	if _view == view:
		return
	if _view != null and _view.happened.is_connected(_happened):
		_view.happened.disconnect(_happened)
	_view = view
	_smoke.clear()
	_seen.fill(0)
	_was_alive = false
	if view != null:
		view.happened.connect(_happened)

## Once per step of the rules: what the hands ask for. The client sets `seq` and `view`.
func sample(view: MatchView) -> SlamCmd:
	attach(view)
	var p := body if body != null else view.mine()
	_tell(p)
	_near = _wants_use(view, p)
	var alive := p != null and p.alive == 1
	var c := SlamCmd.new()
	urgent = false
	if playing and alive:
		_watch = 0
		_push = _walk()
		c.keys = _step()
	else:
		_push = Vector2.ZERO
		_tapped.clear()
		_still()
		if not alive:
			c.keys = SlamK.IDLE
			# Whoever reads a menu while they are down comes back when they are done.
			if not playing and view.m.mode != SlamK.M_FUSE and view.m.phase != 3:
				c.keys |= SlamK.WAIT
	c.mx = round_stick(_push.x)
	c.my = round_stick(_push.y)
	# As the wire has them, so that the server and we work with the same numbers.
	c.yaw = _single(yaw)
	c.pitch = _single(pitch)
	return c

## The client rounds its sticks as the wire does before it plays ahead, so both sides walk the same way. shared/net.ts `roundStick`.
static func round_stick(x: float) -> float:
	return floorf(clampf(x, -1.0, 1.0) * 127.0 + 0.5) / 127.0

func _single(x: float) -> float:
	_f32[0] = x
	return _f32[0]

func _on(action: String) -> bool:
	for code: String in _held:
		if action in (_keys.get(code, PackedStringArray()) as PackedStringArray):
			return true
	return false

func _tapped_key(action: String) -> bool:
	for code: String in _tapped:
		if _keys.has(code) and action in (_keys[code] as PackedStringArray):
			return true
	return false

## Pressed since the last step, even if it is up again by now.
func _hit(action: String) -> bool:
	return _tapped.has("pad:" + action) or _tapped_key(action)

func _pad_down(action: String) -> bool:
	var p := _state()
	if p != null:
		for b: String in p.down:
			if _pad_binds.get(b, "") == action:
				return true
	return false

## Whether `action` is held right now, by either hand: for the scoreboard.
func holds(action: String) -> bool:
	return playing and (_on(action) or _pad_down(action))

func _any(action: String) -> bool:
	return _on(action) or _pad_down(action) or _hit(action)

func _leg(action: String) -> PilotLegs.Press:
	return PilotLegs.Press.new(_hit(action), _on(action) or _pad_down(action))

## Where the hands push, x to the right and y ahead. Keys go before the stick.
func _walk() -> Vector2:
	var s := _move_stick(_state()) if _state() != null else Vector2.ZERO
	var kx := float(_on("right")) - float(_on("left"))
	var ky := float(_on("forward")) - float(_on("back"))
	return Vector2(kx if kx != 0.0 else s.x, ky if ky != 0.0 else -s.y)

func _step() -> int:
	var k := 0
	if _any("fire"): k |= SlamK.FIRE
	if _any("melee"): k |= SlamK.MELEE
	if _any("lethal"): k |= SlamK.NADE
	if _any("tactical"): k |= SlamK.TAC
	if _any("swap") or (_hit("first") and _slot != 0) or (_hit("second") and _slot == 0): k |= SlamK.SWAP
	k |= _reload()

	# Aiming, held or switched. A run or another gun takes the sights down.
	if _hit("aim") and (ways.pad_aim_toggle if _tapped.has("pad:aim") else ways.aim_toggle):
		_aimed = not _aimed
	elif _hit("sprint") or k & SlamK.SWAP != 0:
		_aimed = false
	if _aimed or (not ways.aim_toggle and _on("aim")) or (not ways.pad_aim_toggle and _pad_down("aim")):
		k |= SlamK.ADS

	var tilt := _push.length()
	var busy := k & (SlamK.ADS | SlamK.FIRE) != 0
	# A thumb runs as far to the side as two keys do and a little further, and a run it is in it does not lose for a tremble.
	if on_pad:
		_ahead = tilt > (0.8 if ways.pad_sprint == PilotWays.ALWAYS else 0.6) - (0.08 if _ahead else 0.0) and _push.y > maxf(0.42, tilt * (0.5 if _ahead else 0.57))
	else:
		_ahead = _push.y > 0.0
	_legs.stand_first = ways.stand_first
	_legs.crouch_hold = ways.pad_crouch_hold if on_pad else ways.crouch_hold
	_legs.sprint_way = ways.pad_sprint if on_pad else ways.sprint
	_legs.pad = on_pad
	k |= _legs.step(_leg("crouch"), _leg("jump"), _leg("sprint"), _ahead, busy, _sliding, _grounded, _speed)
	# Whoever runs runs, however far the thumb pushes.
	if on_pad and k & SlamK.SPRINT != 0 and not busy and _ahead:
		_push /= tilt
	_tapped.clear()
	_aiming = k & SlamK.ADS != 0
	return k

## Reload and use. On a controller they share a button: where there is something to do a press reloads and a hold does it, or the other way round.
func _reload() -> int:
	var key := _on("reload") or _tapped_key("reload")
	var hold := _pad_down("reload")
	var hit := _tapped.has("pad:reload")
	var was := _holding
	if not _near or _push != Vector2.ZERO:
		_working = false
	if _hit("use"):
		_ask()
	var k := (SlamK.RELOAD if key else 0) | (SlamK.USE if _any("use") or _working else 0)
	if not _near:
		_holding = 0
		return k | SlamK.RELOAD if hold or hit else k
	_holding = was + 1 if hold else 0
	if (hold or hit) if ways.use_first else _holding > _USES:
		k |= SlamK.USE
		if hit if ways.use_first else _holding == _USES + 1:
			_ask()
	elif not ways.use_first and not hold and (hit or (was > 0 and was <= _USES)):
		k |= SlamK.RELOAD
	return k

## A press of use. Where one press is enough, it holds itself until the next one or a step.
func _ask() -> void:
	_working = ways.use_toggle and not _working

## Whether there is something to plant or to defuse right here. client/match/screen.ts `prompt`.
static func _wants_use(v: MatchView, p: SlamPlayer) -> bool:
	if p == null or p.alive == 0 or v.m.mode != SlamK.M_FUSE or v.m.phase != 1:
		return false
	if v.m.thing == 1 and v.m.thing_by == v.me and v.map != null:
		for s in v.map.spots:
			if s.kind == SlamK.S_SITE and absf(p.x - s.x) < s.sx and absf(p.z - s.z) < s.sz and p.y > s.y - 0.6 and p.y < s.y + s.sy:
				return true
	return v.m.thing == 3 and p.team != v.m.attack and Vector2(p.x - v.m.thing_x, p.z - v.m.thing_z).length() < 1.6

## After our own step: what the hand pulled against the recoil goes back to it while the kick fades. `c` is the command of the step, `was` the kick before it as
## Vector2(kick_y, kick_p), and `after` the player behind it. The view turns by what is returned, (yaw, pitch), and the kick has lost as much in the same moment. Whoever
## draws between two steps must take the same off the kick of the step before (`kick_y -= x`, `kick_p -= y` on it), or the picture jumps: client/match/self.ts `act`.
func settle(c: SlamCmd, was: Vector2, after: SlamPlayer) -> Vector2:
	var back := _settle.step(c.yaw, c.pitch, was, Vector2(after.kick_y, after.kick_p), PilotSettle.rests(after, c.keys))
	if back != Vector2.ZERO:
		turn(back.x, back.y)
	return back

# ---- What the controller lets one feel ----

## How each gun feels in the hand: strong, weak, milliseconds.
const _KICK: Dictionary = {SlamK.RIPSAW: [0.28, 0.38, 50], SlamK.HORNET: [0.16, 0.32, 38], SlamK.VERDICT: [0.95, 0.45, 180], SlamK.SIDEKICK: [0.32, 0.48, 55]}

## The controller trembles. Nothing weak cuts something strong short.
func tremble(strong: float, weak: float, ms: float) -> void:
	if numb or ways.rumble <= 0.0 or not on_pad or _mine < 0:
		return
	strong *= ways.rumble
	weak *= ways.rumble
	var t := Time.get_ticks_msec()
	var force := strong + weak * 0.5
	if t < _shaken_until and force < _shaken_force * 0.7:
		return
	_shaken_until = t + int(ms * 0.8)
	_shaken_force = force
	Input.start_joy_vibration(_mine, minf(1.0, weak), minf(1.0, strong), ms / 1000.0)

func _happened(e: SlamEvent) -> void:
	if _view.me < 0:
		return
	var me := _view.me
	var at := Vector3(e.x, e.y, e.z)
	match e.kind:
		SlamK.E_BLAST:
			_smoke.append({"at": at + Vector3.UP, "wide": 2.0, "till": _view.time + 0.9})
			var cam := get_viewport().get_camera_3d() if is_inside_tree() else null
			var d := at.distance_to(cam.global_position if cam != null else _view.mine().eye())
			if d < 14.0:
				tremble(1.0 - d / 14.0, 0.6, 260)
			return
		SlamK.E_BOOM:
			_smoke.append({"at": at + Vector3.UP * 1.5, "wide": 4.5, "till": _view.time + 3.5})
			tremble(1.0, 1.0, 600)
			return
		SlamK.E_HIT:
			if e.b == me:
				tremble(0.5, 0.6, 90)
			return
		SlamK.E_DAZE:
			if e.b == me:
				tremble(0.8, 0.5, 220)
			return
	if e.a != me:
		return
	match e.kind:
		SlamK.E_SHOT:
			var k: Array = _KICK.get(e.b, _KICK[SlamK.RIPSAW])
			tremble(k[0], k[1], k[2])
		SlamK.E_LAND: tremble(clampf(e.v / 200.0, 0.0, 1.0), clampf(e.v / 300.0, 0.0, 1.0), 70)
		SlamK.E_SLIDE: tremble(0.1, 0.35, 160)
		SlamK.E_CANCEL:
			if e.v == 2: tremble(0.12, 0.4, 45)
		SlamK.E_MELEE: tremble(0.3, 0.3, 80)
		SlamK.E_THROW: tremble(0.15, 0.3, 70)
		SlamK.E_DRY: tremble(0.0, 0.25, 30)
		SlamK.E_KILL:
			if not _view.friend(e.b): tremble(0.2, 0.7, 80)
