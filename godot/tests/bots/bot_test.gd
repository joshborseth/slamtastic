class_name BotTest
extends SlamTest
## What the whole matches of the bots have in common. Friendly fire is on in all of them, as in the game. Short ones by default; the long ones play every mode to its real end and take minutes:
##
##     TEST_TIMEOUT=1800 godot/tools/test.sh long                       all of them
##     TEST_TIMEOUT=1800 godot/tools/test.sh long_search                one mode, so several can run side by side

const K := preload("res://sim/k.gd")
## Nobody gets nowhere for longer than this, in steps.
const HELD: int = 60 * 6

static func long() -> bool:
	return Array(OS.get_cmdline_user_args()).any(func(a: String) -> bool: return a.contains("long"))

## Plays a match to its end, or for `most` steps.
func play(mode: int, limit: int, seconds: float, seed: int, most: int = 200000, strong: Array[int] = [2, 2], swapped: bool = false) -> BotMatch:
	var b := BotMatch.new(mode, limit, seconds, seed, strong, swapped)
	while b.step() and b.host.m.tick < most:
		pass
	b.say()
	ok(b.stuck < HELD, "held up for %.1f s: %s" % [b.stuck / 60.0, b.stuck_at])
	# Two may run into it in any match. What share of all it is over many of them: test_long_care.gd.
	var all_of_them := b.kills[0] + b.kills[1] + b.own
	ok(b.own <= 2 + all_of_them * 0.02, "%d of %d were brought down by their own side" % [b.own, all_of_them])
	# The step in the middle and the one in a hundred, and not the average and the longest: others work on the same machine.
	var all := b.thought.duplicate()
	all.sort()
	ok(all[all.size() / 2] < 4000, "half of the steps take over %d us to think" % all[all.size() / 2])
	ok(all[all.size() * 99 / 100] < 12000, "one step in a hundred takes over %d us to think" % all[all.size() * 99 / 100])
	return b

func over(b: BotMatch) -> void:
	eq(b.host.m.phase, 3, "over, at %d to %d" % [b.host.m.score_a, b.host.m.score_b])

## What a person would do in any match, the bots have done as well.
func lively(b: BotMatch) -> void:
	for what: String in ["sprint", "slide", "air", "aim", "reload"]:
		ok(b.did.get(what, 0) > 0, "nobody did this: %s" % what)
	ok(b.count(K.E_THROW) > 0, "nobody threw anything")
	ok(mini(b.kills[0], b.kills[1]) > 0, "one side never hit anybody")
