class_name SettingsList
extends RefCounted
## Every setting there is. The screens and `Settings` are both made from this list, so a new setting is one line here.
##
##   key       where it is kept, as others ask for it: Settings.value("mouse/sens")
##   label     what the row is called, help: what stands beneath the rows while this one is chosen
##   kind      number (from, to, step), flag (on or off), pick (one of `options`), text, or hidden (kept, but on no row)
##   options   pairs of [what the player reads, what is kept]
##   as        how a number is written: "%" of one, "%.2f", "deg", "fps", and so on (see `words`)
##   section   the tab, group: the heading within it

const SECTIONS: PackedStringArray = ["Mouse", "Controller", "Keys", "Video", "Sound", "Game"]

## The mouse is counted as most shooters do, 0.022 degrees at 1. Players know the number of the newest one, which is this much larger.
const SHOWN_SENS: float = 0.022 / 0.0066

static var _all: Array[Dictionary] = []
static var _by_key: Dictionary = {}

static func all() -> Array[Dictionary]:
	if _all.is_empty():
		_all = _list()
		for d in _all:
			_by_key[d.key] = d
	return _all

static func of(key: String) -> Dictionary:
	all()
	return _by_key.get(key, {})

static func in_section(section: String) -> Array[Dictionary]:
	return all().filter(func(d: Dictionary) -> bool: return d.section == section and d.kind != "hidden")

static func _list() -> Array[Dictionary]:
	return [
		_number("Mouse", "Aim", "mouse/sens", "Sensitivity", 2.01, 0.06, 6.0, 0.015, "sens", "The number you know from the newest ranked shooters, where people play around 6. At 800 counts an inch, 6.7 is 26 cm for a full turn."),
		_number("Mouse", "Aim", "mouse/ads_mult", "Sensitivity while aiming", 1.0, 0.3, 2.0, 0.05, "%", "On top of what the sight takes off by itself, so that your aim feels the same with every gun."),
		_number("Mouse", "Aim", "mouse/scope_mult", "Sensitivity with the sniper scope", 1.0, 0.3, 2.0, 0.05, "%", "On top of the one while aiming, only for the Verdict."),
		_number("Mouse", "Aim", "mouse/sens_y", "Vertical sensitivity", 1.0, 0.5, 1.5, 0.05, "%", "How fast you look up and down, compared with left and right."),
		_pick("Mouse", "Aim", "mouse/relative", "How a sight slows you", true, [["Relative", true], ["Legacy", false]], "Relative: the more a sight zooms, the slower it turns, so your aim feels the same with every sight. Legacy: aiming turns as fast as from the hip."),
		_flag("Mouse", "Aim", "mouse/invert_y", "Invert look", false, "Push forward to look down."),
		_pick("Mouse", "Hold or toggle", "input/ads_toggle", "Aim", false, [["Hold", false], ["Toggle", true]], "Toggle: press once to aim, again to lower the gun."),
		_pick("Mouse", "Hold or toggle", "input/crouch_toggle", "Crouch", true, [["Hold", false], ["Toggle", true]], "Toggle: press once to crouch, again to stand up. The slide cancel works with both."),
		_pick("Mouse", "Hold or toggle", "input/sprint_toggle", "Sprint", false, [["Hold", false], ["Toggle", true]], "Toggle: one press, and you run until you stop."),

		_pick("Mouse", "Hold or toggle", "input/use_toggle", "Plant and defuse", false, [["Hold", false], ["Press once", true]], "Press once: you go on until it is done, until you move, or until you press again. For keys and controller."),

		_pick("Controller", "Buttons", "pad/layout", "Button layout", 0, [["Default", 0], ["Tactical", 1], ["Bumper jumper", 2], ["Jumper tactical", 3], ["Claw", 4]], "Default: crouch and slide on B, melee on the right stick. Tactical: slide with the right stick, melee on B. Bumper jumper: jump on the left bumper, the stun on A. Jumper tactical: both. Claw: jump on Y, switch guns with A. Each button can be changed under Keys."),
		_flag("Controller", "Buttons", "pad/flip", "Flip bumpers and triggers", false, "Aim and fire with the bumpers, throw with the triggers."),
		_flag("Controller", "Buttons", "pad/southpaw", "Swap the sticks", false, "Look with the left stick and move with the right one."),
		_number("Controller", "Aim", "pad/sens_x", "Horizontal sensitivity", 6.0, 1.0, 20.0, 0.5, "%.1f", "How fast you turn left and right with the stick pushed all the way."),
		_number("Controller", "Aim", "pad/sens_y", "Vertical sensitivity", 5.0, 1.0, 20.0, 0.5, "%.1f", "How fast you look up and down. Most players set it a little lower than horizontal."),
		_number("Controller", "Aim", "pad/ads_mult", "Sensitivity while aiming", 0.85, 0.3, 2.0, 0.05, "%", "How much of it is left with the sight up. What the sight zooms comes off as well."),
		_number("Controller", "Aim", "pad/scope_mult", "Sensitivity with the sniper scope", 1.0, 0.3, 2.0, 0.05, "%", "On top of the one while aiming, only for the Verdict."),
		_pick("Controller", "Aim", "pad/curve", "Response curve", 2, [["Linear", 0], ["Standard", 1], ["Dynamic", 2]], "Linear turns exactly as far as the stick goes. Standard is slower near the middle. Dynamic is slower in the middle and faster at the edge."),
		_flag("Controller", "Aim", "pad/aim_assist", "Aim assist", true, "Slows the view a little over an enemy and follows them a little. Everyone with a controller can use it."),
		_flag("Controller", "Aim", "pad/invert_y", "Invert look", false, "Push up to look down."),
		_number("Controller", "Sticks", "pad/deadzone", "Dead zone", 0.08, 0.0, 0.3, 0.01, "%", "How far a stick has to move before it counts. Raise it if the view drifts by itself."),
		_number("Controller", "Sticks", "pad/trigger", "Trigger dead zone", 0.12, 0.02, 0.9, 0.02, "%", "How far a trigger has to be pulled. Low fires sooner."),
		_number("Controller", "Sticks", "pad/rumble", "Vibration", 1.0, 0.0, 1.0, 0.1, "%off", "Shots, landings and hits, felt in your hands."),

		_pick("Controller", "Hold or toggle", "pad/ads_toggle", "Aim", false, [["Hold", false], ["Toggle", true]], "Toggle: pull once to aim, again to lower the gun."),
		_pick("Controller", "Hold or toggle", "pad/crouch_toggle", "Crouch", true, [["Hold", false], ["Toggle", true]], "Toggle: press once to crouch, again to stand up."),
		_pick("Controller", "Hold or toggle", "pad/sprint", "Sprint", 2, [["Hold", 0], ["Toggle", 1], ["Automatic", 2]], "Automatic: push the stick all the way forward and you sprint."),

		_hidden("input/binds", {}),
		# The class one had last, and the addresses one joined, the newest first.
		_hidden("gun", 0),
		_hidden("net/recent", []),

		_pick("Video", "Screen", "video/mode", "Window", "borderless", [["Window", "window"], ["Borderless", "borderless"], ["Full screen", "fullscreen"]], "Borderless fills the screen and lets you change to another window at once. Full screen has the screen to itself."),
		_flag("Video", "Screen", "video/vsync", "Wait for the screen (V-Sync)", false, "No torn pictures, but the gun answers later. Off is best for aiming."),
		_pick("Video", "Screen", "video/max_fps", "Frame rate limit", 0, [["Off", 0], ["60", 60], ["75", 75], ["90", 90], ["120", 120], ["144", 144], ["165", 165], ["240", 240], ["360", 360]], "Off has the least delay. If the frame rate is uneven, choose one your computer always reaches."),
		_pick("Video", "Graphics", "video/quality", "Quality", 2, [["Low", 0], ["Medium", 1], ["High", 2], ["Ultra", 3]], "Low has the highest frame rate, Ultra the best picture. Nobody sees more or less of the enemy with either."),
		_number("Video", "Graphics", "video/scale", "Resolution of the world", 1.0, 0.5, 1.0, 0.05, "%", "Lower it for more frames a second. Words and the HUD stay sharp."),
		_number("Video", "Camera", "video/fov", "Field of view", 100.0, 65.0, 120.0, 1.0, "deg", "More shows you more to the sides and makes far things smaller."),

		_number("Video", "Camera", "video/bob", "Camera bob", 1.0, 0.0, 1.0, 0.1, "%off", "How much steps, landings and shots move the view."),
		_number("Video", "Camera", "video/shake", "Camera shake", 1.0, 0.0, 1.0, 0.1, "%off", "How much explosions shake the view."),

		_number("Sound", "Volume", "audio/master", "Master volume", 0.8, 0.0, 1.0, 0.05, "%off", "All sound of the game."),
		_number("Sound", "Volume", "audio/effects", "Effects", 1.0, 0.0, 1.0, 0.05, "%off", "Guns, footsteps, grenades: everything that happens in the world."),
		_number("Sound", "Volume", "audio/voice", "Announcer", 0.9, 0.0, 1.0, 0.05, "%off", "Calls the hill, the bomb and the score."),
		_number("Sound", "Volume", "audio/interface", "Hitmarkers and menus", 1.0, 0.0, 1.0, 0.05, "%off", "The sounds only you hear: your hits, points, the clock."),
		_number("Sound", "Volume", "audio/music", "Music", 0.45, 0.0, 1.0, 0.05, "%off", "Plays in the menus."),

		_text("Game", "You", "name", "Your name", "", "What the others read in the lobby and over your head. Up to 16 letters."),
		_pick("Game", "Colors", "look/ours", "Your team", UiKit.OURS, [["Blue", UiKit.OURS], ["Cyan", Color("3df0ff")], ["Green", Color("5ee87a")], ["White", Color("f2f5f8")]], "The names, marks and points of your team."),
		_pick("Game", "Colors", "look/theirs", "Enemies", UiKit.THEIRS, [["Red", UiKit.THEIRS], ["Orange", Color("ff9a1f")], ["Yellow", Color("ffe11a")], ["Pink", Color("ff5ec8")]], "The names and marks of the enemy. Orange and yellow stand out from blue for eyes that take red for green."),
		_flag("Game", "Colors", "look/dim_flashes", "Dim flashes", false, "A stun grenade lights up the screen far less, for eyes that bright light hurts."),
		# The codes are those of ui/hud/cross.gd, which are the ones players shared in the browser.
		_pick("Game", "On the screen", "hud/cross", "Crosshair", "", [["Cross", ""], ["Green cross", "X08241111A1"], ["Small, holds still", "X05220001A1"], ["Dot", "X26200101A1"], ["Green dot", "X26200111A1"], ["Circle", "X35241101A1"]], "All but the small one and the dots open up as far as your shots can stray."),
		_number("Game", "On the screen", "hud/size", "Size of the HUD", 1.0, 0.7, 1.4, 0.05, "%", "Health, ammunition, the map in the corner and the score."),
		_number("Game", "On the screen", "hud/edge", "Distance from the edge", 0.0, 0.0, 0.15, 0.01, "%", "Brings the HUD in from the edge of a wide or curved screen."),
		_number("Game", "On the screen", "hud/fade", "Brightness of the HUD", 1.0, 0.3, 1.0, 0.05, "%", "Lower it to see more of what is behind."),
		_flag("Game", "On the screen", "hud/map_turns", "Map turns with you", true, "Off: north is always up."),
		_flag("Game", "On the screen", "hud/stats", "Frame rate and ping", false, "Two small numbers in a corner."),
	]

static func _row(section: String, group: String, key: String, label: String, kind: String, normal: Variant, help: String) -> Dictionary:
	return { "section": section, "group": group, "key": key, "label": label, "kind": kind, "default": normal, "help": help }

static func _number(section: String, group: String, key: String, label: String, normal: float, from: float, to: float, step: float, as_: String, help: String) -> Dictionary:
	return _row(section, group, key, label, "number", normal, help).merged({ "from": from, "to": to, "step": step, "as": as_ })

static func _flag(section: String, group: String, key: String, label: String, normal: bool, help: String) -> Dictionary:
	return _row(section, group, key, label, "flag", normal, help)

static func _pick(section: String, group: String, key: String, label: String, normal: Variant, options: Array, help: String) -> Dictionary:
	return _row(section, group, key, label, "pick", normal, help).merged({ "options": options })

static func _text(section: String, group: String, key: String, label: String, normal: String, help: String) -> Dictionary:
	return _row(section, group, key, label, "text", normal, help)

static func _hidden(key: String, normal: Variant) -> Dictionary:
	return _row("", "", key, "", "hidden", normal, "")

## A number as the player reads it.
static func words(as_: String, v: float) -> String:
	match as_:
		"%": return "%d%%" % roundi(v * 100.0)
		"%off": return "Off" if v <= 0.0 else "%d%%" % roundi(v * 100.0)
		"deg": return "%d°" % roundi(v)
		"sens": return "%.2f" % (v * SHOWN_SENS)
		"": return str(snappedf(v, 0.01))
	return as_ % v

## What was kept, made into something that can be used: another kind of thing becomes the default, a number too large the largest.
static func tidy(key: String, v: Variant) -> Variant:
	var d := of(key)
	if d.is_empty():
		return v
	match d.kind:
		"number": return clampf(float(v), d.from, d.to) if (v is float or v is int) and is_finite(float(v)) else d.default
		"flag": return v if v is bool else d.default
		"pick":
			for o: Array in d.options:
				# 2 and 2.0 are the same choice, 1 and true are not.
				if (typeof(o[1]) == typeof(v) or ((o[1] is int) and (v is float))) and o[1] == v:
					return o[1]
			return d.default
		"text": return str(v).strip_edges().left(16) if v is String or v is StringName else d.default
	return v if typeof(v) == typeof(d.default) else d.default
