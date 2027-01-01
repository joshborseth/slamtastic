extends BotTest
## Each mode once and each level once, to the end, with friendly fire on. Before the bots looked out for their own side 5 to 10 in a hundred fell to it;
## measure.gd plays as many matches as one likes of every mode at every level, and says how it came to that.

func test_hardly_anybody_falls_to_their_own_side() -> void:
	if not long():
		return
	var own := 0
	var all := 0
	for l: Array in [[K.M_TEAM, 50, 0], [K.M_ZONE, 250, 1], [K.M_CTRL, 3, 2], [K.M_FUSE, 6, 3]]:
		var b := play(l[0], l[1], 90.0 if NetModes.in_rounds(l[0]) else 600.0, 71, 200000, [l[2], l[2]])
		over(b)
		own += b.own
		all += b.own + b.kills[0] + b.kills[1]
	print("      %d of %d by their own side" % [own, all])
	ok(own < all * 0.02, "%d of %d were brought down by their own side" % [own, all])
