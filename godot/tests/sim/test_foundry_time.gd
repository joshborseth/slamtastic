extends SlamFoundryTest
## The dearest step there is: everybody runs through the middle, sees everybody and holds the trigger.

func test_time_of_a_step() -> void:
	var g := SlamFoundryPlay.new(K.M_TEAM, 100000, 60.0)
	var mid := g.at_spot(K.S_HILL, 4)
	g.side(0, mid, true, false, true)
	g.side(1, mid, true, false, true)
	for _n in 1800:
		g.step()
	g.took = g.took.slice(360)
	print("      half a minute of four against four, eight times `drive` and one `tick`: %s" % g.times())
	# The step in the middle and not the average: other work on the same machine holds single steps up.
	g.took.sort()
	ok(g.took[g.took.size() / 2] < 4000, "far below 16 ms")
	eq(g.wrong.slice(0, 5), [] as Array[String], "%d things went wrong" % g.wrong.size())
