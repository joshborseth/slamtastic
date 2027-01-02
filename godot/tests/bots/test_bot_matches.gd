extends BotTest
## A minute or so of each mode, which is enough to see that the bots know what it is about. Whole matches: test_long_*.gd, and bot_test.gd says how to run them.

func test_hardpoint() -> void:
	var b := play(K.M_ZONE, 20, 600.0, 7)
	over(b)
	lively(b)

func test_search_and_destroy() -> void:
	var b := play(K.M_FUSE, 2, 90.0, 11)
	over(b)
	ok(b.kills[0] + b.kills[1] >= 4, "they met")

func test_control() -> void:
	var b := play(K.M_CTRL, 1, 90.0, 23, 60 * 60)
	lively(b)
	ok(b.count(K.E_HOLD) > 0, "somebody was in a zone")
	ok(b.count(K.E_CAP) > 0 or b.host.m.cap_a + b.host.m.cap_b > 0.1, "and took some of it")

## Veterans against Recruits.
func test_who_is_better_wins() -> void:
	var b := play(K.M_TEAM, 18, 600.0, 51, 200000, [3, 0])
	over(b)
	ok(b.kills[0] > b.kills[1] * 1.6, "Veterans %d, Recruits %d" % [b.kills[0], b.kills[1]])
