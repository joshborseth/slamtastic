class_name SoundMix
extends RefCounted
## The mix: how loud everything is, how far it carries and what gives way to what. client/sound/mix.ts, number for number (tests/audio/test_mix.gd compares them).
## Change numbers here, nothing needs to be built again.

## Guns by id, as their sounds are called.
const GUN_SOUND: Dictionary = { SlamK.RIPSAW: "ripsaw", SlamK.HORNET: "hornet", SlamK.VERDICT: "verdict", SlamK.SIDEKICK: "sidekick" }
## How much air each gun moves, and how many dB louder it is than the first.
const SIZE: Dictionary = { SlamK.RIPSAW: "mid", SlamK.HORNET: "small", SlamK.VERDICT: "big", SlamK.SIDEKICK: "small" }
const OWN: Dictionary = { SlamK.RIPSAW: 0.0, SlamK.HORNET: -1.0, SlamK.VERDICT: 3.5, SlamK.SIDEKICK: 0.0 }

## Who makes a sound: nobody in particular, an enemy, a friend, ourselves.
const NOBODY: int = 0
const FOE: int = 1
const OURS: int = 2
const MINE: int = 3

## The line of one sound.
class Level:
	## LUFS over its loudest tenth of a second, in our own hands or `near` metres away.
	var loud: float = -24.0
	## Metres within which it is at its loudest, beyond which nobody hears it, and how fast it falls between: 1 is 6 dB each time the distance doubles.
	var near: float = 3.0
	var far: float = 40.0
	var fall: float = 1.0
	## 5 never gives way, 0 gives way first. No more than `most` of it at once.
	var rank: int = 2
	var most: int = 6
	## How much its pitch wanders from one time to the next.
	var vary: float = 0.03
	## What the room gets of it, in dB.
	var wet: float = -15.0
	## Told to the player, not heard in the world: nothing muffles it.
	var told: bool = false
	## How much a solid wall takes away, in dB, and how bright it is before there is any distance, 1 being as recorded.
	var wall: float = 9.0
	var bright: float = 1.0
	## Fights are won by hearing it: what does not matter steps back while it sounds.
	var cue: bool = false
	## One of the things that step back.
	var back: bool = false
	## It comes from the ground somebody stands on, so it tells which floor they are on.
	var feet: bool = false
	## It only makes a place a place.
	var scenery: bool = false

	func take(d: Dictionary) -> void:
		for k: String in d:
			if k != "foe" and k != "ours" and k != "mine":
				set(k, d[k])

## The competitive mix, which the settings switch on and off: enemy feet come forward. Scenery, one's own shells, what friends do and what bullets do to walls go back.
## `BEDS` is for what sounds all round.
static var competitive: bool = true
const BEDS: float = -10.0

static var _lines: Dictionary = {}
static var _known: Dictionary = {}

static func _with(a: Dictionary, b: Dictionary) -> Dictionary:
	return a.merged(b, true)

## Our own feet and kit: felt more than heard.
static func _mine(loud: float) -> Dictionary:
	return { "mine": { "loud": loud, "back": true } }

## Feet, for an enemy: how loud, how near one hears all of it, and where it ends.
static func _gait(loud: float, near: float, far: float) -> Dictionary:
	return _with({ "loud": loud, "near": near, "far": far, "fall": 1.0, "rank": 3, "most": 10, "vary": 0.05, "wet": -18.0, "feet": true, "foe": { "loud": loud, "near": near, "far": far, "fall": 0.85 } }, _mine(-34.0))

static func _told(loud: float, rank: int = 4, vary: float = 0.0) -> Dictionary:
	return { "loud": loud, "rank": rank, "vary": vary, "wet": -99.0, "told": true, "most": 2 }

static func _hand(loud: float, rank: int = 2) -> Dictionary:
	return { "loud": loud, "rank": rank, "near": 1.2, "far": 16.0, "wet": -19.0, "most": 4, "foe": { "near": 3.0, "far": 28.0 } }

static func _body(loud: float, far: float = 30.0) -> Dictionary:
	return { "loud": loud, "near": 2.5, "far": far, "wet": -17.0, "most": 5 }

static func _hitting(loud: float, far: float = 34.0) -> Dictionary:
	return { "loud": loud, "near": 2.5, "far": far, "rank": 1, "most": 6, "vary": 0.07, "wet": -14.0, "back": true }

static func _stray(loud: float, near: float, far: float) -> Dictionary:
	return { "loud": loud, "near": near, "far": far, "fall": 0.9, "rank": 1, "most": 2, "vary": 0.06, "wet": -10.0, "scenery": true }

static func _hum(loud: float, near: float, far: float, wet: float = -20.0) -> Dictionary:
	return { "loud": loud, "near": near, "far": far, "rank": 1, "wet": wet, "scenery": true }

static func lines() -> Dictionary:
	if _lines.is_empty():
		_lines = _table()
	return _lines

static func _table() -> Dictionary:
	return {
		# Guns: `shot` asks for these by name and size.
		"gun": {"loud": -11.5, "rank": 5, "most": 4, "vary": 0.012, "wet": -99.0},
		"gun_near": {"loud": -11.0, "near": 4.0, "far": 150.0, "fall": 0.95, "rank": 4, "most": 10, "vary": 0.015, "wet": -18.0},
		"gun_far": {"loud": -13.0, "near": 6.0, "far": 260.0, "fall": 0.85, "rank": 3, "most": 8, "vary": 0.03, "wet": -18.0},
		# A friend's gun is dull and further back: one knows that somebody helps, and need not turn round.
		"mate_near": {"loud": -17.0, "near": 4.0, "far": 110.0, "fall": 1.0, "rank": 3, "most": 8, "vary": 0.015, "wet": -17.0, "bright": 0.13, "back": true},
		"mate_far": {"loud": -19.0, "near": 6.0, "far": 200.0, "fall": 0.9, "rank": 2, "most": 6, "vary": 0.03, "wet": -17.0, "bright": 0.18, "back": true},
		# What the place gives back: under our own shots, and under everybody else's.
		"tail": {"loud": -19.0, "rank": 3, "most": 3, "vary": 0.02, "wet": -99.0, "back": true},
		"tail_far": {"loud": -29.0, "near": 10.0, "far": 240.0, "fall": 0.6, "rank": 1, "most": 3, "vary": 0.02, "wet": -99.0, "back": true},
		# Feet: how somebody moves decides how loud they are and how far one hears them. Enemies first of all, friends half as far and dull, our own hardly.
		"soft": _gait(-28.0, 2.5, 13.0),
		"walk": _gait(-21.0, 4.0, 27.0),
		"run": _gait(-17.5, 5.0, 37.0),
		"land": _with(_with(_gait(-16.5, 5.0, 38.0), {"vary": 0.04, "wet": -16.0}), _mine(-26.0)),
		"slide": _with(_with(_gait(-18.5, 5.0, 36.0), {"most": 3}), _mine(-29.0)),
		"cancel": _with(_with(_gait(-20.0, 4.5, 30.0), {"most": 3, "vary": 0.04}), _mine(-27.0)),
		"jump": _with(_gait(-24.0, 3.5, 24.0), _mine(-32.0)),
		"mantle": _with(_with(_gait(-21.0, 4.0, 28.0), {"most": 3}), _mine(-29.0)),
		"breath": _with(_hand(-33.0, 1), {"back": true}),
		"bodyfall": _with(_body(-21.0, 34.0), {"vary": 0.05}),
		# Hands.
		"magout": _hand(-26.0),
		"magin": _hand(-23.0),
		"maghit": _hand(-25.0),
		"boltback": _hand(-23.0),
		"boltfwd": _hand(-21.0),
		"boltup": _hand(-25.0),
		"boltpull": _hand(-23.0),
		"boltpush": _hand(-23.0),
		"boltdown": _hand(-22.0),
		"dry": _hand(-24.0, 3),
		"swap": _hand(-28.0),
		"raise": _hand(-28.0),
		"aim": _hand(-35.0, 1),
		"aimoff": _hand(-37.0, 1),
		"knifeout": _hand(-26.0),
		"knifeswing": _with(_hand(-22.0, 3), {"far": 20.0}),
		"knifehit": _with(_hand(-16.0, 4), {"near": 2.0, "far": 26.0}),
		"pin": _with(_hand(-22.0, 3), {"far": 24.0}),
		"throw": _hand(-25.0),
		"spoon": _hand(-27.0),
		"fuse": {"loud": -27.0, "near": 3.0, "far": 22.0, "vary": 0.0, "foe": {"loud": -20.0, "near": 4.0, "far": 26.0}},
		"clink": {"loud": -21.0, "near": 3.0, "far": 32.0, "rank": 4, "vary": 0.05, "foe": {"loud": -15.0, "near": 5.0, "far": 45.0, "fall": 0.7}},
		# What is thrown: each kind can be told by ear from where it touches down to where it goes off.
		"can": {"loud": -22.0, "near": 3.0, "far": 34.0, "rank": 3, "vary": 0.05, "wet": -15.0, "foe": {"loud": -18.0}},
		"stunpop": {"loud": -9.0, "near": 5.0, "far": 80.0, "rank": 4, "most": 3, "vary": 0.04, "wet": -13.0},
		"stunfar": {"loud": -17.0, "near": 14.0, "far": 170.0, "fall": 0.85, "rank": 3, "most": 2, "vary": 0.04, "wet": -14.0},
		"brass": {"loud": -35.0, "near": 1.4, "far": 12.0, "rank": 0, "most": 4, "vary": 0.08, "wet": -20.0, "back": true},
		"mag": {"loud": -25.0, "near": 1.6, "far": 20.0, "rank": 1, "most": 3, "vary": 0.07, "wet": -17.0, "back": true},
		# What we hit and what hits us.
		"hit": _told(-20.0, 4, 0.03),
		"friend": _told(-20.5),
		"head": _told(-18.5, 5, 0.015),
		"kill": _told(-15.0, 5),
		"headkill": _told(-14.0, 5),
		"hurt": _with(_told(-19.0, 5, 0.05), {"told": false}),
		"down": _told(-14.0, 5),
		"heart": _told(-24.0, 4),
		"ears": _told(-34.0, 3),
		"ringing": _told(-30.0, 5),
		# Soldiers' own voices. Nobody screams over a fight; one hears that somebody was hurt, and where.
		"cry_hurt": {"loud": -21.0, "near": 3.0, "far": 34.0, "most": 2, "wet": -15.0},
		"cry_die": {"loud": -18.0, "near": 3.5, "far": 48.0, "rank": 3, "most": 3, "wet": -13.0},
		"cry_effort": {"loud": -27.0, "near": 2.0, "far": 18.0, "rank": 1, "most": 2, "wet": -18.0},
		# The announcer.
		"v": {"loud": -14.5, "rank": 5, "vary": 0.0, "wet": -99.0, "told": true},
		"flesh": _with(_hitting(-20.0, 30.0), {"rank": 2}),
		"gore": _with(_hitting(-18.0, 34.0), {"rank": 3, "most": 3}),
		"crack": {"loud": -15.0, "near": 2.0, "far": 20.0, "rank": 4, "most": 4, "vary": 0.06, "wet": -13.0},
		"whiz": {"loud": -21.0, "near": 2.0, "far": 24.0, "rank": 3, "most": 4, "vary": 0.08, "wet": -15.0},
		"stone": _hitting(-22.0),
		"plank": _hitting(-22.0),
		"steel": _hitting(-21.0),
		"dirt": _hitting(-25.0),
		"glass": _hitting(-21.0),
		"rico": _with(_hitting(-23.0), {"most": 2}),
		"blast": {"loud": -4.0, "near": 6.0, "far": 130.0, "fall": 0.95, "rank": 5, "most": 4, "vary": 0.05, "wet": -12.0},
		"blastfar": {"loud": -12.0, "near": 14.0, "far": 300.0, "fall": 0.8, "rank": 4, "most": 3, "vary": 0.05, "wet": -14.0},
		"boom": {"loud": -3.5, "near": 14.0, "far": 500.0, "fall": 0.6, "rank": 5, "most": 2, "wet": -14.0},
		# The match.
		"count": _told(-22.0),
		"tick": _told(-24.0),
		"go": _told(-16.0),
		"zone": _told(-21.0),
		"enemypoint": _told(-20.0),
		"contest": _told(-21.0),
		"grab": _told(-23.0),
		"plant": _told(-19.0),
		"defuse": _told(-19.0),
		"score": _told(-15.5),
		"key": {"loud": -25.0, "near": 2.5, "far": 26.0, "rank": 4, "vary": 0.0},
		"beep": {"loud": -19.0, "near": 4.0, "far": 60.0, "rank": 4, "vary": 0.0},
		"spawn": _told(-24.0, 3),
		"medal1": _told(-18.5),
		"medal2": _told(-17.0),
		"medal3": _told(-15.5),
		"mark": _told(-28.0, 3, 0.02),
		"danger": _told(-24.0, 4, 0.01),
		# Places. Beds and hums are measured over their whole length, everything else over its loudest moment.
		"works": {"loud": -40.0},
		"genset": _hum(-32.0, 3.0, 28.0, -18.0),
		"furnace": _hum(-34.0, 5.0, 34.0, -18.0),
		"sizzle": _hum(-32.0, 2.5, 24.0, -15.0),
		"hiss": _hum(-36.0, 2.0, 18.0),
		"fan": _hum(-35.0, 4.0, 26.0),
		"lamp": {"loud": -43.0, "near": 1.4, "far": 7.0, "rank": 0, "wet": -24.0},
		"flap": _stray(-27.0, 6.0, 34.0),
		"clang": _stray(-25.0, 24.0, 140.0),
		"chain": _stray(-28.0, 14.0, 70.0),
		"steam": _stray(-27.0, 10.0, 60.0),
		"weld": _stray(-27.0, 7.0, 40.0),
		"grind": _stray(-28.0, 8.0, 50.0),
		"press": _stray(-25.0, 22.0, 100.0),
		"spit": _stray(-31.0, 4.0, 24.0),
		# Music, as loud as this with its slider all the way up; it stands at 45 percent to begin with, 7 dB below. `war` is all four layers together.
		"theme": {"loud": -14.0},
		"war": {"loud": -15.0},
		"win": {"loud": -7.0},
		"lose": {"loud": -9.0},
		"round_won": {"loud": -9.0},
		"round_lost": {"loud": -10.0},
		# The menu.
		"hover": _told(-38.0, 2),
		"select": _told(-28.0),
		"back": _told(-29.0),
		"toggle": _told(-29.0),
		"nope": _told(-29.0),
		"open": _told(-28.0),
	}

## `step_wood` is a `step` unless it has its own line. Do not change what comes back: everybody gets the same.
static func level(name: String, side: int = NOBODY) -> Level:
	var key := "%s %d %d" % [name, side, int(competitive)]
	var l: Level = _known.get(key)
	if l != null:
		return l
	l = Level.new()
	var line: Dictionary = lines().get(name, lines().get(name.get_slice("_", 0), {}))
	l.take(line)
	# Enemies are heard louder, further and through walls, for one can act on that. Friends are only there.
	if side == FOE:
		l.take({ "loud": l.loud + 3.0, "near": l.near * 1.5, "far": l.far * 1.2, "fall": l.fall * 0.8, "rank": 4, "wall": 5.0, "cue": true })
		l.take(line.get("foe", {}))
	elif side == OURS:
		l.take({ "loud": l.loud - 11.0, "far": l.far * 0.5, "fall": l.fall * 1.1, "rank": mini(2, l.rank), "bright": 0.4, "back": true })
		l.take(line.get("ours", {}))
	elif side == MINE:
		l.take(line.get("mine", {}))
	if competitive:
		l.loud += _forward(l, side)
	_known[key] = l
	return l

static func _forward(l: Level, side: int) -> float:
	if l.feet and side == FOE:
		return 2.5
	if l.scenery:
		return -11.0
	if side == OURS:
		return -3.0
	if l.told or l.rank > 2:
		return 0.0
	return -3.0 if l.back and side != MINE else 0.0

## How much is left of a sound at a distance, in dB.
static func lost(l: Level, d: float) -> float:
	var edge := clampf((l.far - d) / (l.far * 0.35), 0.0, 1.0)
	if edge == 0.0:
		return -200.0
	return -20.0 * l.fall * _log10(maxf(1.0, d / l.near)) + 20.0 * _log10(edge)

static func _log10(x: float) -> float:
	return log(x) / 2.302585092994046

## What a material sounds like underfoot: stone, tile, wood, metal, grate, sand, snow, grass, gravel or water. The first that fits wins.
const _MATS: Array = [
	["snow", "snow|frost|trodden"], ["tile", "^floor|(?<!roof)tile|marble|mosaic|terrazzo|lino|checker|zellij"], ["grate", "grate|tread|catwalk|mesh"],
	["metal", "container|corrugated|plate|metal|steel|painted|rust|shutter|iron"], ["wood", "plank|wood|crate|timber|deck|plastic|larch|parquet|^logs$"],
	["sand", "sand(?!stone)|dune|beach|canvas|cloth|bag|^ash$"], ["grass", "grass|turf|leaves|moss|forest|thatch"], ["gravel", "gravel|dirt|path|pebble|^ore$|mud|soil"], ["water", "water"],
]
static var _floors: Dictionary = {}

static func surface_of(mat: String) -> String:
	if not _floors.has(mat):
		var on := "stone"
		for row: Array in _MATS:
			if RegEx.create_from_string(row[1]).search(mat) != null:
				on = row[0]
				break
		_floors[mat] = on
	return _floors[mat]

## The same floors, as far as sliding, then falling, and then brass, tell them apart.
const SLIDES: Dictionary = { "stone": "stone", "tile": "stone", "gravel": "gravel", "metal": "metal", "grate": "grate", "wood": "wood", "sand": "soft", "snow": "soft", "grass": "soft", "water": "water" }
const FALLS: Dictionary = { "stone": "stone", "tile": "stone", "gravel": "stone", "metal": "metal", "grate": "metal", "wood": "wood", "sand": "soft", "snow": "soft", "grass": "soft", "water": "soft" }
const BRASS: Dictionary = { "stone": "hard", "tile": "hard", "gravel": "hard", "metal": "metal", "grate": "metal", "wood": "wood", "sand": "soft", "snow": "soft", "grass": "soft", "water": "soft" }
