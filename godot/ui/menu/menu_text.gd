class_name MenuText
extends RefCounted
## What the menus say about the match: the modes, the three classes, and one thing worth knowing while one waits. From shared/modes.ts, shared/classes.ts and client/ui/loading.ts.

const MAP_NAME := "Foundry"
const MODE_ORDER: PackedInt32Array = [0, 1, 5, 4]
## name, short, line (%s is the limit), limit, minutes (0 for rounds), what one plays for, and how far a host may move the limit.
const MODES: Dictionary = {
	0: { "name": "Hardpoint", "short": "HP", "line": "Hold the hill. It moves every minute. First to %s.", "limit": 250, "minutes": 5, "unit": "points", "one": "point", "from": 25, "to": 400, "step": 25 },
	1: { "name": "Search and Destroy", "short": "SND", "line": "One life. One bomb. First to %s rounds.", "limit": 6, "minutes": 0, "unit": "rounds", "one": "round", "from": 1, "to": 12, "step": 1 },
	5: { "name": "Control", "short": "CTRL", "line": "Two zones. Thirty lives. First to %s rounds.", "limit": 3, "minutes": 0, "unit": "rounds", "one": "round", "from": 1, "to": 6, "step": 1 },
	4: { "name": "Team Deathmatch", "short": "TDM", "line": "Every kill counts. First to %s.", "limit": 50, "minutes": 10, "unit": "kills", "one": "kill", "from": 5, "to": 100, "step": 5 },
}
## The modes of a series, one after the other. A series begins with the one the host has chosen.
const SERIES: PackedInt32Array = [0, 1, 5, 0, 1]
const SKILLS: PackedStringArray = ["Recruit", "Regular", "Hardened", "Veteran"]

## The three classes, by gun. All of them carry the Sidekick, one frag and one stun.
const GUNS: PackedInt32Array = [0, 1, 2]
const CLASSES: Dictionary = {
	0: { "gun": "Ripsaw", "kind": "Rifle", "role": "Holds the lanes and the hill. Steady at any range." },
	1: { "gun": "Hornet", "kind": "Submachine gun", "role": "First one in. Fast feet, best up close." },
	2: { "gun": "Verdict", "kind": "Sniper", "role": "Opens rounds from far away. One for each team." },
}
const ALSO := "Sidekick pistol, one frag, one stun"

const TIPS: Array[PackedStringArray] = [
	["Slide cancel", "Slide, crouch again, and jump at once. Your gun is ready and you keep the speed of the slide."],
	["Sprint", "Your gun takes a moment to come up after a sprint, so stop before the corner."],
	["Slide", "A slide round a corner makes you hard to hit. Do it before the shots, not after."],
	["Grenades", "Hold a frag and the fuse burns in your hand. Let go to throw."],
	["Trade", "Stay close enough to your teammate to kill whoever kills them."],
	["Aiming", "Your shots go where the sight points only once it is all the way up."],
	["Footsteps", "Enemies hear you run. Walk or crouch when they are close."],
	["Health", "It comes back after a few seconds without a hit. Break the line of sight first."],
	["Secondary", "Switching to it is faster than any reload."],
]
const MODE_TIPS: Dictionary = {
	0: [["Hardpoint", "The hill moves every minute. Rotate early: two of you leave for the next one before it does."], ["Hardpoint", "Nobody scores while both teams stand in it."]],
	1: [["Search and Destroy", "One life each round. Listen before you turn a corner."], ["Search and Destroy", "Defusing takes a while. Clear the site first."]],
	4: [["Team Deathmatch", "Stay near a teammate. Two guns beat one."], ["Team Deathmatch", "Push too far, and the enemy spawns behind you."]],
	5: [["Control", "Lives are shared. Trade kills when you attack, stay alive when you defend."], ["Control", "Two players capture a zone faster than one."]],
}

static func mode(m: int) -> Dictionary:
	return MODES.get(m, MODES[0])

static func line(m: int, limit: int) -> String:
	return mode(m).line % str(limit)

static func limit(m: int, n: int) -> String:
	return "%d %s" % [n, mode(m).one if n == 1 else mode(m).unit]

static func best(n: int) -> String:
	return "One match" if n < 2 else "Best of %d" % n

static func gun(g: int) -> String:
	return CLASSES[g].gun if CLASSES.has(g) else "Sidekick"

static func tip(m: int) -> Array:
	var all: Array = TIPS + Array(MODE_TIPS.get(m, []))
	# Every other time something about this very mode.
	var own: Array = MODE_TIPS.get(m, [])
	return own.pick_random() if not own.is_empty() and randf() < 0.5 else all.pick_random()
